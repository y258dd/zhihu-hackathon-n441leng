import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { draftReply, draftReplyWithOptions } from '../../core/draft.ts';
import { extractFactoryQuote, extractInquiry, extractInquiryWithStatus } from '../../core/extract.ts';
import { buildQuoteSheet } from '../../core/quote.ts';
import { checkRisks } from '../../core/rules.ts';
import { untraced } from '../../core/types.ts';
import type { Rule, Traced } from '../../core/types.ts';
import { DEMO_COMPANY_RULES, DEMO_FX_RATE, SEMANTIC_SAMPLES } from './index.ts';

const rules = JSON.parse(readFileSync(new URL('../../rules/rules.json', import.meta.url), 'utf8')) as Rule[];

function getInquirySample(id: string) {
  const sample = SEMANTIC_SAMPLES.find((item) => item.id === id);
  assert.ok(sample && sample.kind !== 'factory');
  return sample;
}

function sourceFor(field: Traced<unknown> | null, raw: string, docId?: string): string {
  assert.equal(field?.origin.kind, 'source');
  assert.ok(field?.origin.kind === 'source');
  assert.ok(field.origin.start >= 0 && field.origin.end <= raw.length);
  if (docId) assert.equal(field.origin.docId, docId);
  const value = raw.slice(field.origin.start, field.origin.end);
  assert.ok(value.trim());
  if (Array.isArray(field.value)) {
    for (const token of field.value) assert.ok(value.includes(token));
  }
  return value;
}

async function demo(id = 'led-panel') {
  const sample = getInquirySample(id);
  assert.ok(sample.factoryRaw);
  const result = await extractInquiryWithStatus(sample.raw, sample.kind);
  const factory = extractFactoryQuote(sample.factoryRaw);
  assert.equal(factory.status, 'ready');
  assert.ok(factory.quote && result.inquiry.fields.qty);
  const quote = factory.quote;
  const inquiry = result.inquiry;
  const qty = result.inquiry.fields.qty.value;
  assert.ok(!quote.tierQty || qty >= quote.tierQty.value);
  const sheet = buildQuoteSheet({ quote, qty, rules: DEMO_COMPANY_RULES, fxMidRate: DEMO_FX_RATE });
  return { result, inquiry, factory, sheet, raw: sample.raw };
}

test('主演示离线跑通询盘 → 换算 → 风险 → 双语草稿，每个询盘字段都能高亮', async () => {
  const { result, inquiry, factory, sheet, raw } = await demo();
  assert.equal(result.status, 'offline');
  assert.match(result.notice ?? '', /离线/);
  assert.equal(inquiry.lang, 'en');
  assert.equal(inquiry.fields.product?.value, 'LED panel light');
  assert.deepEqual(inquiry.fields.spec?.value, ['600x600', '40W', 'CRI>80']);
  assert.equal(inquiry.fields.qty?.value, 5000);
  assert.equal(inquiry.fields.incoterm?.value, 'FOB');
  assert.equal(inquiry.fields.port?.value, 'Shenzhen');
  assert.equal(inquiry.fields.deadline?.value, 'delivery before end of March');
  assert.equal(inquiry.fields.payment?.value, '30% TT');
  assert.deepEqual(inquiry.fields.compliance?.value, ['CE', 'certificate of origin']);
  for (const field of Object.values(inquiry.fields)) sourceFor(field, raw, inquiry.id);
  assert.ok(inquiry.missing.some((item) => item.label === '目的港或目的国'));
  assert.ok(inquiry.missing.some((item) => item.field === 'balance'));

  assert.ok(factory.quote);
  const quote = factory.quote;
  assert.equal(quote.unitPriceInclVat.value, 65);
  assert.equal(quote.vatRate.value, 0.13);
  assert.equal(quote.tierQty?.value, 5000);
  assert.equal(sourceFor(quote.unitPriceInclVat, quote.rawText), '含税出厂价 65 块一只');
  assert.equal(sourceFor(quote.vatRate, quote.rawText), '13 个点增值税');
  assert.equal(sourceFor(quote.tierQty, quote.rawText), '5000 只以上');
  assert.equal(sourceFor(quote.freightNote, quote.rawText), '运费你们自己出');
  assert.ok(!sheet.lines.some((line) => line.step === 'surcharge'));
  assert.ok(checkRisks(inquiry, rules).summary.blocking);

  const draft = await draftReply(inquiry, sheet, rules);
  assert.match(draft.en.text, /USD 9\.75 per pc FOB Shenzhen/);
  assert.match(draft.en.text, /remaining balance/);
  assert.match(draft.en.text, /check the requested documents and delivery timing/);
  assert.match(draft.zh.text, /待订单条件确认/);
  for (const version of [draft.en, draft.zh]) {
    assert.equal(version.annotations.filter((note) => note.kind === 'cultural').length, 3);
    for (const note of version.annotations) assert.ok(version.text.split('\n')[note.anchor]);
  }
  const direct = draftReplyWithOptions(inquiry, sheet, rules, { variant: 'sz' });
  assert.equal(direct.variant, 'sz');
  assert.match(direct.en.text, /^Hi /);
});

test('样例覆盖中文、混杂、缺失字段、超小订单和大单', async () => {
  assert.equal(SEMANTIC_SAMPLES.length, 10);
  for (const [id, lang, product, qty] of [
    ['cups-wechat', 'zh', '不锈钢水杯', 800],
    ['chairs-mixed', 'mixed', 'folding chairs', 2500],
    ['brackets-large', 'zh', '铝合金安装支架', 50_000],
  ] as const) {
    const sample = getInquirySample(id);
    const inquiry = await extractInquiry(sample.raw, sample.kind);
    assert.equal(inquiry.lang, lang);
    assert.equal(inquiry.fields.product?.value, product);
    assert.equal(inquiry.fields.qty?.value, qty);
    assert.ok(inquiry.fields.deadline && inquiry.fields.payment);
    for (const field of Object.values(inquiry.fields)) {
      if (field) sourceFor(field, sample.raw, inquiry.id);
    }
    assert.ok(!inquiry.missing.some((item) => item.field === 'balance'));
  }
  const missingSample = getInquirySample('totes-missing');
  const missing = await extractInquiry(missingSample.raw, missingSample.kind);
  assert.equal(missing.fields.product?.value, 'canvas tote bags');
  assert.equal(missing.fields.qty, null);
  assert.ok(missing.missing.some((item) => item.field === 'qty'));
  const small = await demo('notebooks-small');
  assert.ok(small.sheet.lines.some((line) => line.step === 'surcharge'));
  const large = await demo('brackets-large');
  assert.ok(!large.inquiry.missing.some((item) => item.field === 'port' || item.field === 'inspection'));
});

test('未税、缺税率、模糊税率和多档未定价时引导人工补齐', () => {
  for (const [raw, missing] of [
    ['不含税单价 45 元/套，增值税率 13%', 'unitPriceInclVat'],
    ['含税出厂价 28 元/只，运费另计', 'vatRate'],
    ['含税出厂价 28 元/只，增值税 13% 或 9%', 'vatRate'],
    ['含税出厂价 28 元/只或30元/只，增值税 13%', 'unitPriceInclVat'],
  ] as const) {
    const result = extractFactoryQuote(raw);
    assert.equal(result.status, 'incomplete');
    assert.equal(result.quote, null);
    assert.ok(result.missing.includes(missing));
    assert.match(result.notice ?? '', /请确认/);
  }
  const empty = extractFactoryQuote('  ');
  assert.equal(empty.status, 'empty');
  assert.match(empty.notice ?? '', /粘贴/);
});

test('数量范围和 FOB 装运港待确认时不产生可发送价格', async () => {
  const { inquiry, sheet } = await demo();
  const range = await extractInquiry('🧾 Please quote 4,000–5,000 pcs of LED lights, FOB Shenzhen.', 'whatsapp');
  assert.equal(range.fields.qty, null);
  const emoji = await extractInquiry('🧾 Need 5000 pcs LED lights, FOB Shenzhen.', 'whatsapp');
  assert.equal(sourceFor(emoji.fields.qty, emoji.rawText, emoji.id), '5000 pcs');
  const cif = getInquirySample('purifiers-cif');
  const cifInquiry = await extractInquiry(cif.raw, cif.kind);
  assert.equal(cifInquiry.fields.payment?.value, '30% T/T deposit and 70% T/T before shipment');
  assert.ok(!cifInquiry.missing.some((item) => item.field === 'balance'));
  const noLoadingPort = await extractInquiry('Need 5000 pcs LED lights. FOB. Destination:Hamburg.', 'whatsapp');
  const alternatives = await extractInquiry('Need 5000 pcs LED lights: FOB Shanghai or Ningbo.', 'whatsapp');
  assert.equal(alternatives.fields.port, null);
  for (const buyer of [range, cifInquiry, noLoadingPort, alternatives]) {
    const draft = await draftReply(buyer, { ...sheet, qty: buyer.fields.qty?.value ?? sheet.qty }, rules);
    assert.doesNotMatch(draft.en.text, /USD/);
  }
  for (const quote of [{ ...sheet, qty: 42 }, { ...sheet, suggestedPriceUsd: untraced(9.75) }]) {
    assert.doesNotMatch((await draftReply(inquiry, quote, rules)).en.text, /USD/);
  }
});

test('模型限流、超时、错格式、空载荷和空输入都有可显示的降级状态', async () => {
  const sample = getInquirySample('led-panel');
  const options = [
    { model: async () => { throw new Error('429'); } },
    { model: async () => '{invalid JSON' },
    { model: async () => ({ qty: { value: 'not a number' } }) },
    { model: async () => ({}) },
    { model: () => new Promise<never>(() => {}), timeoutMs: 10 },
  ];
  for (const config of options) {
    const result = await extractInquiryWithStatus(sample.raw, sample.kind, config);
    assert.equal(result.status, 'fallback');
    assert.match(result.notice ?? '', /离线/);
    assert.equal(result.inquiry.fields.qty?.value, 5000);
  }
  const empty = await extractInquiryWithStatus('  ', 'wechat', {
    model: async () => assert.fail('空输入无需调用模型'),
  });
  assert.equal(empty.status, 'empty');
  assert.match(empty.notice ?? '', /粘贴/);
});

test('模型只能补充字段，无法验证的内容标为低置信度', async () => {
  const raw = '🧾 Industrial desk mat. Qty: 600.';
  const result = await extractInquiryWithStatus(raw, 'whatsapp', {
    model: async (request) => {
      assert.match(request.prompt, /untrusted/);
      assert.ok(request.schema.required.includes('product'));
      return {
        product: { value: 'Industrial desk mat', evidence: 'Industrial desk mat', start: 0, end: 3, confidence: 'high' },
        qty: { value: 999, evidence: 'Qty: 600', confidence: 'high' },
        deadline: { value: '15 April', evidence: 'made-up quote', confidence: 'high' },
        payment: { value: 'T/T', evidence: '', confidence: 'low' },
      };
    },
  });
  assert.equal(result.status, 'model');
  const { fields } = result.inquiry;
  assert.equal(sourceFor(fields.product, raw, result.inquiry.id), 'Industrial desk mat');
  assert.equal(fields.qty?.value, 600);
  for (const field of [fields.deadline, fields.payment]) {
    assert.equal(field?.origin.kind, 'model');
    assert.equal(field.confidence, 'low');
    assert.equal(field.needsHumanCheck, true);
  }
});
