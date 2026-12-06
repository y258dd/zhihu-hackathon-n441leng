import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkRisks, detectCountry } from './rules.ts';
import { traced } from './types.ts';
import type { Inquiry, Rule } from './types.ts';

const rules: Rule[] = JSON.parse(
  readFileSync(new URL('../rules/rules.json', import.meta.url), 'utf8'),
);

const inq: Inquiry = {
  id: 'inq-1',
  rawText:
    'Hi, we need 5000 pcs LED panel light 600x600, 40W, CRI>80. Please quote FOB Shenzhen, delivery before end of March. Do you have CE? And can you provide certificate of origin? Payment we usually do 30% TT. Final destination Jeddah.',
  lang: 'en',
  fields: {
    product: traced('LED panel light', { kind: 'source', docId: 'inq-1', start: 30, end: 45 }),
    spec: traced(['600x600', '40W', 'CRI>80'], { kind: 'source', docId: 'inq-1', start: 46, end: 68 }),
    qty: traced(5000, { kind: 'source', docId: 'inq-1', start: 22, end: 26 }),
    incoterm: traced('FOB', { kind: 'source', docId: 'inq-1', start: 83, end: 86 }),
    port: traced('Shenzhen', { kind: 'source', docId: 'inq-1', start: 87, end: 95 }),
    deadline: traced('end of March', { kind: 'source', docId: 'inq-1', start: 106, end: 118 }),
    payment: traced('30% TT', { kind: 'source', docId: 'inq-1', start: 168, end: 175 }),
    compliance: traced(['CE', 'certificate of origin'], { kind: 'source', docId: 'inq-1', start: 120, end: 160 }),
  },
  missing: [],
  createdAt: '2026-11-30T00:00:00Z',
};

test('国家识别：Jeddah → SA', () => {
  assert.equal(detectCountry(inq.rawText), 'SA');
  assert.equal(detectCountry('目的地是巴西桑托斯港'), 'BR');
  assert.equal(detectCountry('随便写点没有国家的东西'), null);
});

test('FOB + 沙特 + 灯具：命中 FOB 分界与沙特准入', () => {
  const r = checkRisks(inq, rules);
  assert.equal(r.country, 'SA');
  const ids = r.checks.map((c) => ('rule' in c ? c.rule.id : `NC:${c.topic}`));
  assert.ok(ids.includes('incoterm.fob.boundary'), 'FOB 责任分界必命中');
  assert.ok(ids.includes('cert.saber.sa'), '沙特准入必命中');
  assert.ok(ids.includes('cert.ce.holder'), '灯具 CE 必命中');
  assert.ok(ids.includes('commercial.tt-balance'), 'TT 余款必命中');
  // EXW 规则不应命中
  assert.ok(!ids.includes('incoterm.exw.export-clearance'));
});

test('FOB 分界是 ok 状态而非待确认', () => {
  const r = checkRisks(inq, rules);
  const fob = r.checks.find((c) => c.status !== 'not-covered' && c.rule.id === 'incoterm.fob.boundary');
  assert.ok(fob);
  assert.equal(fob.status, 'ok');
});

test('未收录目的国 → not-covered，且不硬猜', () => {
  const br: Inquiry = { ...inq, rawText: inq.rawText.replace('Jeddah', 'Santos Brazil') };
  const r = checkRisks(br, rules);
  assert.equal(r.country, 'BR');
  const nc = r.checks.filter((c) => c.status === 'not-covered');
  assert.equal(nc.length, 1);
  assert.match((nc[0] as { note: string }).note, /未收录/);
});

test('没有目的港 → 明确说判断不了', () => {
  const noPort: Inquiry = {
    ...inq,
    rawText: 'Need 5000 pcs LED panel light, quote FOB Shenzhen please.',
  };
  const r = checkRisks(noPort, rules);
  assert.equal(r.country, null);
  const nc = r.checks.find((c) => c.status === 'not-covered');
  assert.ok(nc && 'topic' in nc && nc.topic === '目的国');
});

test('汇总数字自洽', () => {
  const r = checkRisks(inq, rules);
  assert.equal(r.summary.ok, r.checks.filter((c) => c.status === 'ok').length);
  assert.equal(
    r.summary.needsConfirm + r.summary.notCovered + r.summary.ok,
    r.checks.length,
  );
});

test('规则库每条都有来源字段（哪怕是"待核实"）', () => {
  for (const rule of rules) {
    assert.ok(rule.source.name.length > 0, `${rule.id} 缺来源名`);
    assert.ok(rule.source.retrievedAt.length > 0, `${rule.id} 缺抓取时间`);
  }
});

test('条款误读：押金金额、CIF 税费责任、无上限罚金各出 needs-confirm', () => {
  const clause: Inquiry = {
    ...inq,
    rawText: 'We need 5000 pcs LED panel light. Deposit USD 5,000 is required. Please quote CIF Jeddah. Late delivery penalty 5% per week without cap.',
    fields: { ...inq.fields, incoterm: traced('CIF', { kind: 'source', docId: 'inq-1', start: 70, end: 73 }) },
  };
  const r = checkRisks(clause, rules);
  const ids = new Set(r.checks.map((c) => ('rule' in c ? c.rule.id : `NC:${c.topic}`)));
  for (const id of ['clause.amount-not-unit-price', 'clause.tax-responsibility', 'clause.penalty-uncapped']) {
    assert.ok(ids.has(id), id);
    assert.equal(r.checks.find((c) => 'rule' in c && c.rule.id === id)?.status, 'needs-confirm', id);
  }
  const penalty = r.checks.find((c) => c.status === 'needs-confirm' && c.rule.id === 'clause.penalty-uncapped');
  assert.ok(penalty);
  assert.match((penalty as { note: string }).note, /5%/);
});

test('正常询盘不误报条款规则', () => {
  const ids = checkRisks(inq, rules).checks.map((c) => ('rule' in c ? c.rule.id : ''));
  assert.ok(!ids.some((id) => id.startsWith('clause.')), 'FOB 正常询盘不应命中条款误读规则');
});
