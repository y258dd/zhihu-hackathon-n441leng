import assert from 'node:assert/strict';
import test from 'node:test';
import { extractFactoryQuote, extractInquiry, extractInquiryWithStatus } from './extract.ts';
import { buildQuoteSheet } from './quote.ts';
import type { Traced } from './types.ts';
import { DEMO_COMPANY_RULES, DEMO_FX_RATE, SEMANTIC_SAMPLES } from '../data/samples/index.ts';

function sampleOf(id: string) {
  const sample = SEMANTIC_SAMPLES.find((item) => item.id === id);
  assert.ok(sample && sample.kind !== 'factory');
  return sample;
}

function sourceFor(field: Traced<unknown> | null, raw: string): string {
  assert.equal(field?.origin.kind, 'source');
  assert.ok(field?.origin.kind === 'source');
  assert.ok(field.origin.start >= 0 && field.origin.end <= raw.length);
  const value = raw.slice(field.origin.start, field.origin.end);
  assert.ok(value.trim());
  return value;
}

test('越南语询盘按原文识别，字段能定位回原文', async () => {
  const sample = sampleOf('led-panel-vi');
  const inquiry = await extractInquiry(sample.raw, 'whatsapp');
  assert.equal(inquiry.lang, 'vi');
  assert.equal(inquiry.fields.product?.value, 'đèn LED panel');
  assert.deepEqual(inquiry.fields.spec?.value, ['600x600', '40W', 'CRI>80']);
  assert.equal(inquiry.fields.qty?.value, 5000);
  assert.equal(inquiry.fields.incoterm?.value, 'FOB');
  assert.equal(inquiry.fields.port?.value, 'Hồ Chí Minh');
  assert.match(String(inquiry.fields.deadline?.value), /tháng 3/);
  assert.equal(inquiry.fields.payment?.value, '30% T/T');
  assert.deepEqual(inquiry.fields.compliance?.value, ['CE']);
  for (const field of Object.values(inquiry.fields)) sourceFor(field, sample.raw);
});

test('西班牙语询盘按原文识别，字段能定位回原文', async () => {
  const sample = sampleOf('purifiers-es');
  const inquiry = await extractInquiry(sample.raw, 'whatsapp');
  assert.equal(inquiry.lang, 'es');
  assert.equal(inquiry.fields.product?.value, 'purificadores de aire');
  assert.deepEqual(inquiry.fields.spec?.value, ['220V']);
  assert.equal(inquiry.fields.qty?.value, 1200);
  assert.equal(inquiry.fields.incoterm?.value, 'CIF');
  assert.equal(inquiry.fields.port?.value, 'Hamburg');
  assert.match(String(inquiry.fields.deadline?.value), /15 de abril/);
  assert.equal(inquiry.fields.payment?.value, '30% T/T');
  assert.deepEqual(inquiry.fields.compliance?.value, ['CE', 'RoHS']);
  for (const field of Object.values(inquiry.fields)) sourceFor(field, sample.raw);
});

test('多语言询盘同样能走完换算，不因语言卡在第一步', async () => {
  for (const id of ['led-panel-vi', 'purifiers-es']) {
    const sample = sampleOf(id);
    assert.ok(sample.factoryRaw);
    const result = await extractInquiryWithStatus(sample.raw, sample.kind);
    assert.equal(result.status, 'offline');
    const factory = extractFactoryQuote(sample.factoryRaw);
    assert.equal(factory.status, 'ready');
    assert.ok(factory.quote && result.inquiry.fields.qty);
    const sheet = buildQuoteSheet({
      quote: factory.quote,
      qty: result.inquiry.fields.qty.value,
      rules: DEMO_COMPANY_RULES,
      fxMidRate: DEMO_FX_RATE,
    });
    assert.ok(sheet.suggestedPriceUsd.value > 0, `${id} 应能算出建议报价`);
  }
});
