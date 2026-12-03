/**
 * 换算引擎：含税出厂价 → FOB 美元报价。
 *
 * 纯函数、零依赖、必须 100% 正确 —— 这是整个产品唯一"算错就是真亏钱"的地方，
 * 所以它不调模型，且要能被单测覆盖所有边界。
 *
 * 精度约定：中间计算全精度，只在展示（UI）与落账（整单金额）时舍入。
 * 早舍入会累积误差，报价差一分钱就够客户拿来砍价。
 */
import type { CompanyRules, FactoryQuote, QuoteLine, QuoteSheet, Traced } from './types.ts';
import { traced } from './types.ts';

export interface QuoteInput {
  quote: FactoryQuote;
  rules: CompanyRules;
  /** 当日中间价 CNY per USD，如 7.20 */
  fxMidRate: Traced<number>;
  qty: number;
}

export function buildQuoteSheet(input: QuoteInput): QuoteSheet {
  const { quote, rules, fxMidRate } = input;
  const qty = input.qty;

  if (!Number.isFinite(qty) || qty <= 0) throw new Error('数量必须为正数');
  const vatRate = quote.vatRate.value;
  if (!(vatRate >= 0 && vatRate < 1)) throw new Error(`增值税率非法: ${vatRate}`);
  if (!(rules.targetGrossMargin >= 0 && rules.targetGrossMargin < 1)) {
    throw new Error(`目标毛利率非法: ${rules.targetGrossMargin}`);
  }
  if (!(fxMidRate.value > 0)) throw new Error(`汇率非法: ${fxMidRate.value}`);

  const lines: QuoteLine[] = [];
  const unitOrigin = quote.unitPriceInclVat.origin;

  // ① 剥离增值税：含税价 ÷ (1 + 税率)
  const netPerUnit = quote.unitPriceInclVat.value / (1 + vatRate);
  lines.push({
    step: 'strip-vat',
    label: '剥离增值税',
    formula: `${quote.unitPriceInclVat.value} ÷ (1 + ${vatRate})`,
    value: netPerUnit,
    unit: 'CNY',
    per: 'unit',
    traced: traced(netPerUnit, unitOrigin, 'high'),
  });

  // ② 分摊出口环节费用（内陆拖车 + 报关 + 港杂）
  const costCnyPerUnit = netPerUnit + rules.exportCostPerUnit;
  lines.push({
    step: 'export-cost',
    label: '加出口环节费用',
    formula: `${netPerUnit.toFixed(4)} + ${rules.exportCostPerUnit}（按 ${qty} 只分摊）`,
    value: costCnyPerUnit,
    unit: 'CNY',
    per: 'unit',
    traced: traced(costCnyPerUnit, { kind: 'user', field: 'rules.exportCostPerUnit' }, 'medium', true),
  });

  // ③ 换汇：按不利方向留安全垫 —— effRate = mid × (1 + safetyMargin)
  //    人民币贬值 → effRate 变大 → 同样人民币成本换到的美元更少 → 报价更保守
  const effRate = fxMidRate.value * (1 + rules.fxSafetyMargin);
  const usdPerCny = 1 / effRate;
  const costUsdPerUnit = costCnyPerUnit * usdPerCny;
  lines.push({
    step: 'fx',
    label: '换汇（含汇率安全垫）',
    formula: `${costCnyPerUnit.toFixed(4)} × (1 ÷ ${effRate.toFixed(4)})`,
    value: costUsdPerUnit,
    unit: 'USD',
    per: 'unit',
    traced: traced(costUsdPerUnit, fxMidRate.origin, 'medium', true),
  });

  // ④ 加毛利：售价 = 成本 ÷ (1 − 毛利率)
  //    口径写死在文案里：毛利率 = (售价 − 成本) ÷ 售价。另一种"成本加成"算法会差出几个点。
  let priceUsd = costUsdPerUnit / (1 - rules.targetGrossMargin);
  lines.push({
    step: 'margin',
    label: `加毛利 ${(rules.targetGrossMargin * 100).toFixed(0)}%`,
    formula: `${costUsdPerUnit.toFixed(4)} ÷ (1 − ${rules.targetGrossMargin})`,
    value: priceUsd,
    unit: 'USD',
    per: 'unit',
    traced: traced(priceUsd, { kind: 'rule', ruleId: 'company.target-margin' }, 'high'),
  });

  // ⑤ 小单附加
  const so = rules.smallOrderSurcharge;
  if (so && qty < so.threshold) {
    priceUsd = priceUsd * (1 + so.rate);
    lines.push({
      step: 'surcharge',
      label: `小单附加 +${(so.rate * 100).toFixed(0)}%`,
      formula: `数量 ${qty} < ${so.threshold}，单价 × ${1 + so.rate}`,
      value: priceUsd,
      unit: 'USD',
      per: 'unit',
      traced: traced(priceUsd, { kind: 'rule', ruleId: 'company.small-order' }, 'high'),
    });
  }

  const totalAmountUsd = round2(priceUsd * qty);
  const actualMargin = (priceUsd - costUsdPerUnit) / priceUsd;

  return {
    lines,
    costUsdPerUnit: lines[2].traced,
    suggestedPriceUsd: lines[lines.length - 1].traced,
    totalAmountUsd: traced(totalAmountUsd, { kind: 'model', note: '单价 × 数量' }, 'high'),
    margin: {
      target: rules.targetGrossMargin,
      actual: traced(actualMargin, { kind: 'model', note: '反算校验' }, 'high'),
      pass: actualMargin >= rules.targetGrossMargin - 1e-9,
      basis: '毛利率 =（售价 − 成本）÷ 售价',
    },
    qty,
  };
}

/** 情景测算：数量/汇率/毛利率 三根滑杆的实时结果，只算单价与整单，不重排明细 */
export function scenarioPrice(
  quote: FactoryQuote,
  rules: CompanyRules,
  fxMidRate: number,
  qty: number,
  marginOverride?: number,
): { priceUsd: number; totalUsd: number } {
  const r = { ...rules, targetGrossMargin: marginOverride ?? rules.targetGrossMargin };
  const sheet = buildQuoteSheet({
    quote,
    rules: r,
    fxMidRate: traced(fxMidRate, { kind: 'user', field: 'fx' }),
    qty,
  });
  return { priceUsd: sheet.suggestedPriceUsd.value, totalUsd: sheet.totalAmountUsd.value };
}

/** 只在落账时用的四舍五入 */
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
