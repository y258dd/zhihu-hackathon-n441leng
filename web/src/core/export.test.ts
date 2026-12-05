import assert from "node:assert/strict";
import { test } from "node:test";

import { quotationFileName, wordDocumentHtml } from "./export.ts";

test("导出文件名带单号且去掉非法字符", () => {
  assert.equal(quotationFileName("QT-20261205-ABCD"), "Quotation-QT-20261205-ABCD.doc");
  assert.equal(quotationFileName("  a/b:c d  "), "Quotation-a-b-c-d.doc");
});

test("空单号也要能下载成一个文件", () => {
  assert.equal(quotationFileName("   "), "Quotation-draft.doc");
});

test("Word 版 HTML 有编码声明、样式和单据本体", () => {
  const html = wordDocumentHtml('<article class="sheet">QUOTATION</article>');
  assert.ok(html.includes("<article class=\"sheet\">QUOTATION</article>"));
  assert.ok(html.includes('charset="utf-8"'));
  assert.ok(html.includes("@page"));
  assert.ok(html.includes("sheet-parties"));
});
