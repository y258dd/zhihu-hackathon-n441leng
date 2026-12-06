import { DELIVERY_MODEL, FREIGHT_MODEL, LED_US_REFERENCE, SCFI_LANES, SCFI_SNAPSHOT, type DestinationProfile } from '../data/landedCost.ts';

export type Lane = keyof typeof SCFI_LANES;
interface Range { min: number; max: number }

function nonnegative(value: number, label: string) {
  if (!Number.isFinite(value) || value < 0) throw new Error('请核对' + label + '，须为非负有限数。');
  return value;
}

function fraction(value: number, label: string) {
  if (nonnegative(value, label) > 1) throw new Error(label + '不可超过 100%。');
  return value;
}

export function estimateFreight(input: {
  weightKg: number; volumeCbm: number; lane: Lane; mode: 'sea'; manualUsd?: number;
}) {
  const { kgPerCbm, spread, effectiveCbm } = FREIGHT_MODEL;
  const chargeableKg = Math.max(nonnegative(input.weightKg, '整票毛重'),
    nonnegative(input.volumeCbm, '整票体积') * kgPerCbm);
  if (input.manualUsd !== undefined) {
    const freightUsd = nonnegative(input.manualUsd, '货代实价');
    return { chargeableKg, freightUsd, min: freightUsd, max: freightUsd, basis: '手动输入 · 整票货代实价（USD）' };
  }
  const route = SCFI_LANES[input.lane];
  const rate = SCFI_SNAPSHOT.lanes.find(row => row.lane === route.lane && row.unit === route.unit);
  if (!rate) throw new Error('该航线缺少美元运价，请填写整票货代实价。');
  if (!input.weightKg || !input.volumeCbm) throw new Error('请补齐整票毛重和体积，或填写货代实价。');
  // USD/kg = 每箱美元快照 /（每箱假设分摊 CBM × 167 kg/CBM）。
  const cbm = effectiveCbm[route.unit];
  const freightUsd = chargeableKg * rate.value / (cbm * kgPerCbm);
  return { chargeableKg, freightUsd, min: freightUsd * (1 - spread), max: freightUsd * (1 + spread),
    basis: `计费重取毛重与体积 × ${kgPerCbm} 的较大值。按 ${rate.value} ${rate.unit} ÷（${cbm} m³ × ${kgPerCbm} kg/m³）分摊，运费上下浮动 25%。有效装载量与浮幅为项目假设，体积重借用空运换算口径。` };
}

export function estimateLanded(goodsUsd: number, freight: Range, duty: number, vat: number) {
  nonnegative(goodsUsd, '货值');
  nonnegative(duty, '关税率');
  fraction(vat, '增值税率');
  const total = (ocean: number) => (goodsUsd + ocean) * (1 + duty) * (1 + vat);
  return { min: total(freight.min), max: total(freight.max) };
}

export interface DeliveryEstimate {
  totalDays: number;
  feasible: boolean;
  blockers: string[];
  note: string;
}

/**
 * 交期可行性：生产 + 目的地强制认证排期（取最大中位）+ 海运天数中位。
 * 只回答"按行业排期和公开船期，这条档期够不够"，不承诺船公司舱位。
 */
export function estimateDelivery(input: {
  requestedDays: number;
  productionDays: number;
  lane: Lane;
  destination: DestinationProfile;
}): DeliveryEstimate {
  const requestedDays = nonnegative(input.requestedDays, '客户要求交期');
  if (requestedDays === 0) throw new Error('请填写客户要求交期（天）。');
  const productionDays = nonnegative(input.productionDays, '生产周期');
  const sea = DELIVERY_MODEL[input.lane];
  const certs = (input.destination.certifications ?? []).filter((cert) => cert.mandatory);
  const certDays = certs.length === 0 ? 0 : Math.max(...certs.map((cert) => cert.leadTimeDays));
  const totalDays = productionDays + certDays + sea.median;
  const blockers: string[] = [];

  if (totalDays > requestedDays) {
    const gap = totalDays - requestedDays;
    const biting = certs.filter((cert) => productionDays + cert.leadTimeDays + sea.min > requestedDays);
    for (const cert of biting) {
      blockers.push(`客户要求 ${requestedDays} 天，但 ${cert.name} 排期约 ${cert.leadTimeDays} 天，仅认证一项就已压满档期。`);
    }
    if (blockers.length === 0) {
      const fastest = productionDays + certDays + sea.min;
      blockers.push(fastest > requestedDays
        ? `按中位估算超出 ${gap} 天；即使按最短海运 ${sea.min} 天，总时长仍为 ${fastest} 天，还需 ${fastest - requestedDays} 天。`
        : `按中位估算超出 ${gap} 天；若按最短海运 ${sea.min} 天可压到 ${fastest} 天，仍需客户给足余量。`);
    }
  }

  const parts = [
    `生产 ${productionDays} 天`,
    certDays > 0 ? `认证排期 ${certDays} 天` : null,
    `海运中位 ${sea.median} 天（区间 ${sea.min}–${sea.max} 天）`,
  ].filter(Boolean);
  const note = `总时长按 ${parts.join(' + ')} 估算，不含清关与末端配送。${sea.note}`
    + (certDays === 0 ? ' 目的地认证排期未收录，总时长只含生产与海运。' : ' 认证排期为行业中位，实际以认证机构报价为准。');

  return { totalDays, feasible: totalDays <= requestedDays, blockers, note };
}

export interface PriceBand {
  floor: number; ourFob: number;
  anchor: Range & { note: string }; ceiling: Range & { note: string };
  headroom: Range; suggested: number | null; comment: string;
}

export function ledPriceBand(floor: number, ourFob: number, fx: number, margin: number, importShare: number): PriceBand {
  nonnegative(floor, '底价');
  nonnegative(ourFob, '报价');
  if (!Number.isFinite(fx) || fx <= 0) throw new Error('请核对报价汇率。');
  const { domestic, retail } = LED_US_REFERENCE;
  const factor = (1 - fraction(margin, '渠道毛利率')) * (1 - fraction(importShare, '进口税费预留比例'));
  const ceiling = { min: retail.min * factor, max: retail.max * factor, note: retail.note };
  const anchor = { min: domestic.min / fx, max: domestic.max / fx, note: domestic.note };
  const headroom = { min: ceiling.min - floor, max: ceiling.max - floor };
  const suggested = headroom.max < 0 ? null : (Math.max(floor, ceiling.min) + ceiling.max) / 2;
  const comment = suggested === null ? '客户心理价大概率接不住，建议放弃或改方案（减配、换包装或换运输方式）。'
    : headroom.max === 0 ? '客户上限刚好覆盖底价，没有降价余地。'
    : '还有谈的余地，可从可行区间中点试报。';
  return { floor, ourFob, anchor, ceiling, headroom, suggested, comment };
}
