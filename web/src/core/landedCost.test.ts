import assert from 'node:assert/strict';
import test from 'node:test';
import { DESTINATION_PROFILES, SCFI_LANES, SCFI_SNAPSHOT } from '../data/landedCost.ts';

function assertDate(value: string) {
  assert.match(value, /^\d{4}-\d{2}-\d{2}$/);
  const date = new Date(value);
  assert.ok(Number.isFinite(date.valueOf()), `无效日期：${value}`);
  assert.equal(date.toISOString().slice(0, 10), value);
}

function assertSource(value: string) {
  const url = new URL(value);
  assert.equal(url.protocol, 'https:');
  assert.ok(url.hostname.includes('.'));
}

test('至少覆盖 20 个目的地，国家代码唯一且税率、日期、来源格式合法', () => {
  const codes = new Set(DESTINATION_PROFILES.map(({ code }) => code));
  assert.ok(codes.size >= 20);
  assert.equal(codes.size, DESTINATION_PROFILES.length);
  for (const { code, name, nameEn, currency, vat, importDutyHint, compliance, source, guidanceSource, checkedAt } of DESTINATION_PROFILES) {
    assert.match(code, /^[A-Z]{2}$/);
    assert.match(currency, /^[A-Z]{3}$/);
    assert.ok(name.trim() && nameEn.trim() && importDutyHint.trim() && compliance.length > 0);
    if (vat) {
      assert.ok(Number.isFinite(vat.rate) && vat.rate > 0 && vat.rate < 0.5, code);
      assert.ok(vat.name.trim() && vat.note.trim(), code);
    }
    assertSource(source);
    if (guidanceSource) assertSource(guidanceSource);
    assertDate(checkedAt);
  }
});

test('主要市场标准税率按小数存储，无全国统一税率的市场保留 null', () => {
  const profiles = new Map(DESTINATION_PROFILES.map((profile) => [profile.code, profile]));
  for (const [code, rate] of [['DE', 0.19], ['GB', 0.20], ['JP', 0.10], ['AU', 0.10], ['AE', 0.05], ['SA', 0.15]] as const) {
    assert.equal(profiles.get(code)?.vat?.rate, rate, code);
  }
  assert.equal(profiles.get('US')?.vat, null);
  assert.equal(profiles.get('BR')?.vat, null);
});

test('SCFI 快照标明日期及来源，只接受带箱型单位的正数运价', () => {
  const { publishedAt, source, lanes } = SCFI_SNAPSHOT;
  assertDate(publishedAt);
  assertSource(source);
  assert.equal(new URL(source).hostname, 'www.chineseshipping.com.cn');
  assert.deepEqual(Object.keys(SCFI_LANES), ['USWC', 'USEC', 'EU', 'SEA']);
  assert.deepEqual(Object.values(SCFI_LANES).map(({ unit }) => unit), ['USD/FEU', 'USD/FEU', 'USD/FEU', 'USD/TEU']);
  assert.ok(lanes.length >= 3);
  assert.equal(new Set(lanes.map(({ lane }) => lane)).size, lanes.length);
  for (const { lane, unit, value } of lanes) {
    assert.ok(Object.values(SCFI_LANES).some((published) => published.lane === lane && published.unit === unit));
    assert.ok(Number.isFinite(value) && value > 0, lane);
  }
});

import { estimateDelivery, estimateFreight, estimateLanded, ledPriceBand } from './landedCost.ts';

test('交期估算：生产 + 认证排期 + 海运中位，不可行时列具体阻塞项', () => {
  const us = DESTINATION_PROFILES.find((p) => p.code === 'US')!;
  const de = DESTINATION_PROFILES.find((p) => p.code === 'DE')!;
  assert.equal(us.certifications?.[0]?.name, 'FCC SDoC（EMC）');
  assert.equal(de.certifications?.[0]?.name, 'CE（LVD/EMC）');

  const tight = estimateDelivery({ requestedDays: 45, productionDays: 15, lane: 'USWC', destination: us });
  assert.equal(tight.totalDays, 15 + 21 + 16);
  assert.equal(tight.feasible, false);
  assert.ok(tight.blockers.some((b) => b.includes('FCC SDoC')));

  const ok = estimateDelivery({ requestedDays: 90, productionDays: 15, lane: 'USWC', destination: us });
  assert.equal(ok.feasible, true);
  assert.deepEqual(ok.blockers, []);

  const eu = estimateDelivery({ requestedDays: 120, productionDays: 15, lane: 'EU', destination: de });
  assert.equal(eu.totalDays, 15 + 28 + 35);

  const noCert = estimateDelivery({ requestedDays: 60, productionDays: 15, lane: 'USWC', destination: { ...us, certifications: [] } });
  assert.equal(noCert.totalDays, 15 + 16);
  assert.match(noCert.note, /认证排期未收录/);

  assert.throws(() => estimateDelivery({ requestedDays: -1, productionDays: 15, lane: 'USWC', destination: us }));
  assert.throws(() => estimateDelivery({ requestedDays: NaN, productionDays: 15, lane: 'USWC', destination: us }));
  assert.throws(() => estimateDelivery({ requestedDays: 60, productionDays: -5, lane: 'USWC', destination: us }));
});

test('海运模型同时考虑毛重和材积，按整箱快照折算上下界', () => {
  const base = { weightKg: 1000, volumeCbm: 28, lane: 'USWC', mode: 'sea' } as const;
  const one = estimateFreight(base);
  assert.equal(one.chargeableKg, 4676);
  assert.equal(one.freightUsd, 6091);
  assert.equal(one.min, 6091 * 0.75);
  assert.equal(one.max, 6091 * 1.25);
  assert.equal(estimateFreight({ ...base, weightKg: 9352 }).freightUsd, 12182);
  assert.throws(() => estimateFreight({ ...base, weightKg: NaN }));
  assert.throws(() => estimateFreight({ ...base, lane: 'SEA' }), /货代实价/);
  const manual = estimateFreight({ ...base, weightKg: 0, volumeCbm: 0, lane: 'SEA', manualUsd: 750 });
  assert.deepEqual([manual.min, manual.max], [750, 750]);
  assert.match(manual.basis, /手动输入/);
});

test('落地总额按货值加运费计税；可谈空间随渠道条件变化', () => {
  assert.deepEqual(estimateLanded(900, { min: 100, max: 300 }, 0.25, 0.2), { min: 1500, max: 1800 });
  const band = ledPriceBand(8, 10, 7.2, 0.3, 0.1);
  assert.equal(band.anchor.min, 159.6 / 7.2);
  assert.ok(Math.abs(band.ceiling.max - 34.02) < 0.00001);
  assert.equal(band.headroom.min, band.ceiling.min - 8);
  assert.equal(band.suggested, (band.ceiling.min + band.ceiling.max) / 2);
  const overlap = ledPriceBand(30, 31, 7.2, 0.3, 0.1);
  assert.equal(overlap.suggested, (30 + overlap.ceiling.max) / 2);
  const lose = ledPriceBand(50, 55, 7.2, 0.3, 0.1);
  assert.ok(lose.headroom.max < 0);
  assert.equal(lose.suggested, null);
  assert.match(lose.comment, /放弃/);
  assert.throws(() => ledPriceBand(20, 25, 7.2, 1.5, 0.1));
});
