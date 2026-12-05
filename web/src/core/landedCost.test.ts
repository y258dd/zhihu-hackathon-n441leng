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
