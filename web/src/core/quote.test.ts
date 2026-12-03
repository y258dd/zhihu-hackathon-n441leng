import test from 'node:test';
import assert from 'node:assert/strict';
import { buildQuoteSheet, scenarioPrice } from './quote.ts';
import { traced } from './types.ts';
import type { CompanyRules, FactoryQuote } from './types.ts';

const quote: FactoryQuote = {
  rawText: '600×600 平板灯 40W，含税出厂价 65 块一只，5000 只以上这个价，13 个点增值税',
  unitPriceInclVat: traced(65, { kind: 'source', docId: 'factory-1', start: 18, end: 32 }, 'high'),
  vatRate: traced(0.13, { kind: 'source', docId: 'factory-1', start: 40, end: 46 }, 'high'),
  tierQty: traced(5000, { kind: 'source', docId: 'factory-1', start: 33, end: 39 }, 'high'),
  freightNote: traced('运费你们自己出', { kind: 'source', docId: 'factory-1', start: 47, end: 55 }, 'high'),
  currency: 'CNY',
};

const rules: CompanyRules = {
  targetGrossMargin: 0.18,
  fxSafetyMargin: 0.015,
  smallOrderSurcharge: { threshold: 5000, rate: 0.08 },
  exportCostPerUnit: 0.9,
};

const fx = traced(7.2, { kind: 'user', field: 'fx.mid' }, 'medium');

const close = (a: number, b: number, tol = 0.002) =>
  assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b} (tol ${tol})`);

test('标准单：65 含税 / 13% / 5000 只', () => {
  const s = buildQuoteSheet({ quote, rules, fxMidRate: fx, qty: 5000 });
  // 手算基准：65/1.13=57.5221 → +0.9=58.4221 → ÷7.308=7.9943 → ÷0.82=9.7491
  close(s.lines[0].value, 57.5221, 0.001);
  close(s.lines[1].value, 58.4221, 0.001);
  close(s.lines[2].value, 7.9943, 0.001);
  close(s.suggestedPriceUsd.value, 9.7491, 0.001);
  close(s.totalAmountUsd.value, 48745.54, 0.1);
  assert.equal(s.margin.pass, true);
  close(s.margin.actual.value, 0.18, 1e-6);
  // 5000 刚好等于阈值，附加费不触发
  assert.ok(!s.lines.some((l) => l.step === 'surcharge'));
});

test('小单触发附加费', () => {
  const s = buildQuoteSheet({ quote, rules, fxMidRate: fx, qty: 1000 });
  assert.ok(s.lines.some((l) => l.step === 'surcharge'));
  const noSurcharge = buildQuoteSheet({ quote, rules: { ...rules, smallOrderSurcharge: null }, fxMidRate: fx, qty: 1000 });
  close(s.suggestedPriceUsd.value, noSurcharge.suggestedPriceUsd.value * 1.08, 1e-6);
});

test('毛利率口径：actual 反算后正好等于目标', () => {
  const s = buildQuoteSheet({ quote, rules, fxMidRate: fx, qty: 5000 });
  const recomputed = (s.suggestedPriceUsd.value - s.costUsdPerUnit.value) / s.suggestedPriceUsd.value;
  close(s.margin.actual.value, recomputed, 1e-9);
  assert.match(s.margin.basis, /售价/);
});

test('零税率（全额退税情形）不炸', () => {
  const q0: FactoryQuote = { ...quote, vatRate: traced(0, { kind: 'rule', ruleId: 'tax.zero' }) };
  const s = buildQuoteSheet({ quote: q0, rules, fxMidRate: fx, qty: 5000 });
  close(s.lines[0].value, 65);
});

test('边界：非法输入必须抛出', () => {
  assert.throws(() => buildQuoteSheet({ quote, rules, fxMidRate: fx, qty: 0 }));
  assert.throws(() => buildQuoteSheet({ quote, rules, fxMidRate: fx, qty: -5 }));
  assert.throws(() => buildQuoteSheet({ quote, rules: { ...rules, targetGrossMargin: 1 }, fxMidRate: fx, qty: 100 }));
  assert.throws(() => buildQuoteSheet({ quote, rules, fxMidRate: traced(0, { kind: 'user', field: 'fx' }), qty: 100 }));
  const badVat: FactoryQuote = { ...quote, vatRate: traced(1.5, { kind: 'user', field: 'vat' }) };
  assert.throws(() => buildQuoteSheet({ quote: badVat, rules, fxMidRate: fx, qty: 100 }));
});

test('情景测算：汇率贬值推高美元报价', () => {
  const a = scenarioPrice(quote, rules, 7.2, 5000);
  const b = scenarioPrice(quote, rules, 7.5, 5000);
  assert.ok(b.priceUsd < a.priceUsd, '人民币贬值 → 同样人民币成本换更少美元 → 美元报价下降');
});

test('每个数字都带溯源', () => {
  const s = buildQuoteSheet({ quote, rules, fxMidRate: fx, qty: 5000 });
  for (const l of s.lines) {
    assert.notEqual(l.traced.origin.kind, 'none', `明细 ${l.step} 缺来源`);
  }
});
