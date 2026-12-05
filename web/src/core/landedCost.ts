import { FREIGHT_MODEL, LED_US_REFERENCE, SCFI_LANES, SCFI_SNAPSHOT } from '../data/landedCost.ts';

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
