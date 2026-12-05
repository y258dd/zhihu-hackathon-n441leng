import { test } from "node:test";
import assert from "node:assert/strict";
import { rulesFromDocument, splitDocument } from "./docRules.ts";

test("splitDocument 按编号和空行切段，丢掉 Markdown 标题", () => {
  const chunks = splitDocument(`# 公司报价规范

1. 所有出口报价按 13% 增值税核算。
2. 发往欧盟的产品需要 CE 认证。

口头约定不算数。
`);
  assert.equal(chunks.length, 3);
  assert.match(chunks[0], /增值税/);
  assert.match(chunks[1], /CE 认证/);
  assert.match(chunks[2], /口头约定/);
});

test("rulesFromDocument 按关键词分类并保留出处", () => {
  const rules = rulesFromDocument(
    "所有出口报价按 13% 增值税核算。\n\n发往欧盟的灯具必须 CE 认证。\n\nFOB 报价的装运港必须在单据里写明。",
  );
  assert.equal(rules.length, 3);
  assert.equal(rules[0].category, "tax");
  assert.equal(rules[1].category, "certification");
  assert.equal(rules[2].category, "incoterm");
  assert.deepEqual(rules[2].appliesTo, { incoterm: ["FOB"] });
  for (const rule of rules) {
    assert.ok(rule.id.startsWith("doc."));
    assert.equal(rule.requiresConfirmation, true);
    assert.equal(rule.source.name, "公司文档导入");
  }
});

test("rulesFromDocument 去重相同段落", () => {
  const rules = rulesFromDocument("必须确认增值税率。\n\n必须确认增值税率。");
  assert.equal(rules.length, 1);
});
