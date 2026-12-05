# 乙的交付与联调

把交付包中的 `web/src/core/extract.ts`、`web/src/core/draft.ts` 和 `web/src/data/samples/` 合到团队仓库的同名路径。代码用交接版的 `types.ts`、`quote.ts`、`rules.ts` 和规则库。样例和核心流程可以离线运行，无需安装依赖。

## 接界面

| 场景 | 调用方式 | 界面怎么处理 |
| --- | --- | --- |
| 粘贴买家询盘 | `await extractInquiryWithStatus(raw, 'whatsapp')`，微信用 `'wechat'` | 用 `inquiry` 渲染字段和 `missing`，显示非空的 `notice` |
| 粘贴中文工厂报价 | `extractFactoryQuote(raw)` | 只有 `status === 'ready'` 才有 `quote`，其余情况显示 `notice` |
| 生成换算单 | `buildQuoteSheet({ quote, qty, rules: companyRules, fxMidRate })` | 数量需要明确且已确认。若有 `quote.tierQty`，低于该档位先找工厂确认价格。换算引擎当前按 FOB 口径计算 |
| 风险清单 | `checkRisks(inquiry, rules)` | 展示队里的规则结果 |
| 生成双语草稿 | `await draftReply(inquiry, sheet, rules)` | `en` 是给买家的草稿，`zh` 给内部或工厂。默认港版 |
| 切换风格或显示出处 | `draftReplyWithOptions(inquiry, sheet, rules, { variant: 'sz', evidence })` | 通过 `anchor` 将注释挂到 `text.split('\n')` 对应的零基行。关闭注释时只展示正文 |

询盘仍支持约定的 `extractInquiry(raw, kind): Promise<Inquiry>`。页面需要加载状态和降级提示时，使用表里的入口。工厂报价和买家询盘是两份独立原文。对于 `origin.kind === 'source'` 的字段，用 `docId` 找到对应原文，用 `raw.slice(start, end)` 高亮。规格和认证等列表用覆盖全部提及位置的一段原文。模型建议仍可能带 `needsHumanCheck: true`，由人核实后再用于报价。

`FOB Shenzhen` 中的深圳是装运港。缺目的港或目的国时会在 `missing` 单独提示。草稿只有在 FOB 装运港、产品、询盘数量和换算单价格都有可核对的来源，且数量一致时才写入美元单价。标准样例按交接版换算引擎显示 `USD 9.75 per pc FOB Shenzhen`。中文版用于内部核对，保留待确认的条件。

## 模型与文化注释

默认走本地规则并提示离线。团队服务端接好模型后，向 `extractInquiryWithStatus(raw, kind, { model })` 传入适配器。适配器接收原文、渠道、抽取提示、JSON Schema 和 `AbortSignal`，返回抽取对象或 JSON 字符串。模型只补充规则缺少的字段。超时、限额、无结果或格式错误时会回到本地规则，并返回降级文案。密钥由团队服务端管理。

两版草稿各附三条跨境商务沟通建议，规则提醒用现有规则库。队长拿到已核实的知乎证据后，可以把中英文注释、挂载位置和真实引用传给 `evidence`。三个挂载位置是 `introduction`、`quote`、`questions`。

## 演示与验收

`SEMANTIC_SAMPLES` 含 10 份样例。其中 `led-panel` 带买家原文和工厂原文。建议选该样例验证数量、高亮、询问目的港和余款，以及中英文草稿。另用 `factory-missing-vat` 演示缺关键数据时的提示。示例汇率和公司规则仅用于演示。

在团队仓库根目录用 Node.js 24 运行以下命令。

```powershell
node web/src/data/samples/semantic.test.ts
node web/src/core/quote.test.ts
node web/src/core/rules.test.ts
```
