import test from 'node:test';
import assert from 'node:assert/strict';
import { extractInquiry } from './extract.ts';

test('自然语序目的地：到/发往/deliver to 能识别，到货不误判', async () => {
  const zh = await extractInquiry('产品：LED面板灯，5000件，FOB上海，到美国，交期30天', 'chat');
  assert.ok(!zh.missing.some((m) => m.label === '目的港或目的国'), '「到美国」应被识别为目的地');
  assert.equal(zh.fields.port?.value, '上海', '港口字段仍保留装运港');

  const en = await extractInquiry(
    'We need 5000 pcs LED panel lights, FOB Shanghai to USA, delivery within 30 days.', 'chat');
  assert.ok(!en.missing.some((m) => m.label === '目的港或目的国'), '英文 to USA 应被识别');
  assert.equal(en.fields.port?.value, 'Shanghai', '不能把 Shanghai to USA 整串当港口');

  const noDest = await extractInquiry('产品：LED面板灯，5000件，FOB上海，交期30天内到货', 'chat');
  assert.ok(noDest.missing.some((m) => m.label === '目的港或目的国'), '没有目的地时仍要提示缺');
});
