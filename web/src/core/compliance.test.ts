import test from 'node:test';
import assert from 'node:assert/strict';
import { checkCompliance } from './compliance.ts';
import { MARKET_RULES, EXPORT_RULES, marketOf } from '../data/compliance.ts';

const ledInquiry = 'LED panel light 600x600 40W, 5000 pcs, FOB Shanghai, to USA, CE and RoHS required';

test('美国：FCC 与 UL 已提到算已具备，DOE 与附加关税待确认', () => {
  const report = checkCompliance({
    countryCode: 'US',
    product: 'LED panel light',
    rawText: ledInquiry,
    requested: ['FCC', 'UL'],
  });
  assert.equal(report.market, 'US');
  const byId = Object.fromEntries(report.findings.map((f) => [f.id, f.status]));
  assert.equal(byId['market.us.fcc'], 'covered');
  assert.equal(byId['market.us.safety'], 'covered');
  assert.equal(byId['market.us.doe'], 'missing');
  assert.equal(byId['market.us.duty'], 'check');
  assert.ok(!('export.dual-use' in byId), '普通灯具不触发两用物项初筛');
});

test('欧盟：CE 已具备，ErP 与 WEEE 是待办', () => {
  const report = checkCompliance({
    countryCode: 'DE',
    product: 'LED panel light',
    rawText: 'LED panel light, CE, to Hamburg',
    requested: ['CE'],
  });
  assert.equal(report.market, 'EU');
  const byId = Object.fromEntries(report.findings.map((f) => [f.id, f.status]));
  assert.equal(byId['market.eu.ce'], 'covered');
  assert.equal(byId['market.eu.erp'], 'missing');
  assert.equal(byId['market.eu.weee'], 'missing');
  assert.equal(byId['market.eu.packaging'], 'check');
});

test('没有目的国：只出中国出口侧，并说明市场未收录', () => {
  const report = checkCompliance({
    countryCode: null,
    product: 'LED panel light',
    rawText: 'LED panel light 5000 pcs',
    requested: [],
  });
  assert.equal(report.market, null);
  assert.ok(report.findings.every((f) => f.side === 'export'));
  assert.match(report.note, /未收录/);
});

test('含锂电池：触发出口许可与危险品初筛', () => {
  const report = checkCompliance({
    countryCode: 'US',
    product: 'LED panel light with lithium battery',
    rawText: 'LED panel light with lithium battery, to USA',
    requested: [],
  });
  const ids = report.findings.map((f) => f.id);
  assert.ok(ids.includes('export.dual-use'));
  assert.ok(ids.includes('export.dangerous-goods'));
});

test('关键词匹配不误伤：certificate of origin 不会被当成 CE', () => {
  const report = checkCompliance({
    countryCode: 'US',
    product: 'LED panel light',
    rawText: 'need certificate of origin and packing list, to USA',
    requested: ['certificate of origin'],
  });
  const ce = report.findings.find((f) => f.id === 'market.us.fcc');
  assert.ok(!ce || ce.status !== 'covered', 'CE 不应该被 certificate 误命中');
});

test('沙特：SABER 是必办，阿拉伯语标签待确认', () => {
  const report = checkCompliance({
    countryCode: 'SA',
    product: 'LED panel light',
    rawText: 'LED panel light, to Jeddah',
    requested: [],
  });
  const byId = Object.fromEntries(report.findings.map((f) => [f.id, f.status]));
  assert.equal(byId['market.sa.saber'], 'missing');
  assert.equal(byId['market.sa.arabic'], 'check');
});

test('数据完整性：每个市场都有适用的必办项，id 不重复', () => {
  const all = [...EXPORT_RULES, ...Object.values(MARKET_RULES).flat()];
  const ids = all.map((rule) => rule.id);
  assert.equal(new Set(ids).size, ids.length, '规则 id 重复');
  for (const market of ['US', 'EU', 'GB', 'SA'] as const) {
    assert.ok(MARKET_RULES[market].some((rule) => rule.level === 'required'));
  }
  assert.equal(marketOf('IT'), 'EU');
  assert.equal(marketOf('GB'), 'GB');
  assert.equal(marketOf('JP'), null);
});
