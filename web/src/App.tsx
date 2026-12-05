import { useEffect, useRef, useState, type FormEvent } from "react";
import { extractFactoryQuote, extractInquiryWithStatus } from "./core/extract";
import { buildQuoteSheet } from "./core/quote";
import { checkRisks } from "./core/rules";
import { draftReplyWithOptions } from "./core/draft";
import {
  traced,
  type Inquiry,
  type Rule,
  type FactoryQuote,
  type QuoteSheet,
} from "./core/types";
import {
  DEMO_COMPANY_RULES as rules,
  DEMO_FX_RATE,
  SEMANTIC_SAMPLES,
} from "./data/samples";
import library from "./rules/rules.json";
import { Value, TracePanel, type Selection } from "./ui/Trace";
import { Scenario, money } from "./ui/Scenario";
import { Audit } from "./ui/Audit";

const rulebook = library as Rule[];
const first = SEMANTIC_SAMPLES[0];
const labels = {
  product: "品名",
  spec: "规格",
  qty: "订购数量",
  incoterm: "贸易术语",
  port: "港口",
  deadline: "交期",
  payment: "付款条件",
  compliance: "合规诉求",
};
interface Result {
  inquiry: Inquiry;
  quote: FactoryQuote | null;
  sheet: QuoteSheet | null;
  notice: string;
  reason: string;
  rate: number;
}
export default function App() {
  const [sample, setSample] = useState(first.id);
  const [buyer, setBuyer] = useState(first.raw);
  const [factory, setFactory] = useState(
    first.kind === "factory" ? "" : (first.factoryRaw ?? ""),
  );
  const [fx, setFx] = useState(String(DEMO_FX_RATE.value));
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [selection, inspect] = useState<Selection | null>(null);
  const [lang, setLang] = useState<"zh" | "en">("en");
  const [variant, setVariant] = useState<"hk" | "sz">("hk");
  const [notes, setNotes] = useState(false);
  const version = useRef(0);
  function invalidate() {
    version.current++;
    setResult(null);
    inspect(null);
    setBusy(false);
    setError("");
  }
  function choose(id: string) {
    invalidate();
    setSample(id);
    const s = SEMANTIC_SAMPLES.find((s) => s.id === id)!;
    setBuyer(s.kind === "factory" ? "" : s.raw);
    setFactory(s.kind === "factory" ? s.raw : (s.factoryRaw ?? ""));
  }
  async function generate(event?: FormEvent) {
    event?.preventDefault();
    invalidate();
    const current = version.current;
    if (!buyer.trim() && !factory.trim()) {
      setError("请先粘贴询盘或工厂报价。");
      return;
    }
    setBusy(true);
    try {
      const channel = SEMANTIC_SAMPLES.find((s) => s.id === sample)?.kind;
      const extracted = await extractInquiryWithStatus(
        buyer,
        channel === "wechat" ? "wechat" : "whatsapp",
      );
      const inquiry = extracted.inquiry;
      const parsed = extractFactoryQuote(factory);
      const quote = parsed.quote;
      const qty = inquiry.fields.qty;
      const rate = Number(fx);
      let reason = parsed.notice ?? "";
      if (!reason && (!qty || qty.origin.kind === "none"))
        reason = "请在买家询盘中补充明确的订购数量。";
      if (!reason && (!Number.isFinite(rate) || rate <= 0))
        reason = "请输入大于零的报价汇率。";
      if (!reason && quote?.tierQty && qty && qty.value < quote.tierQty.value)
        reason = "订购数量低于工厂阶梯报价门槛，请补充适用单价。";
      const sheet =
        !reason && quote && qty
          ? buildQuoteSheet({
              quote,
              rules,
              qty: qty.value,
              fxMidRate: traced(
                rate,
                {
                  kind: "user",
                  field: "公司参数 · 报价汇率 " + fx + " CNY/USD",
                },
                "medium",
                true,
              ),
            })
          : null;
      if (current === version.current)
        setResult({
          inquiry,
          quote,
          sheet,
          reason,
          rate,
          notice: extracted.notice ?? "",
        });
    } catch (err) {
      if (current === version.current)
        setError(err instanceof Error ? err.message : "处理失败，请重试。");
    } finally {
      if (current === version.current) setBusy(false);
    }
  }
  useEffect(() => {
    void generate();
  }, []);
  useEffect(() => {
    if (!selection) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") inspect(null);
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [selection]);
  const inquiry = result?.inquiry,
    sheet = result?.sheet,
    quote = result?.quote;
  const report = inquiry && checkRisks(inquiry, rulebook);
  const draft =
    inquiry &&
    sheet &&
    draftReplyWithOptions(inquiry, sheet, rulebook, { variant })[lang];
  return (
    <>
      <header>
        <div className="brand">
          <span aria-hidden="true">⇄</span> 跨制通
        </div>
        <div className="mode">
          <i /> 离线演示
        </div>
      </header>
      <main>
        <div className="intro">
          <div>
            <h1>出海报价工作台</h1>
            <p>从买家询盘到可追溯的美元报价</p>
          </div>
          <label className="picker">
            样例
            <select value={sample} onChange={(e) => choose(e.target.value)}>
              {SEMANTIC_SAMPLES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="grid">
          <section>
            <h2>报价输入</h2>
            <form onSubmit={generate}>
              <label>
                买家询盘
                <textarea
                  aria-label="买家询盘"
                  value={buyer}
                  placeholder="粘贴买家的询盘原文"
                  onChange={(e) => {
                    invalidate();
                    setBuyer(e.target.value);
                  }}
                />
              </label>
              <label>
                工厂报价
                <textarea
                  aria-label="工厂报价"
                  className="short"
                  value={factory}
                  placeholder="粘贴含税单价、增值税率和起订量"
                  onChange={(e) => {
                    invalidate();
                    setFactory(e.target.value);
                  }}
                />
              </label>
              <details>
                <summary>公司报价参数</summary>
                <label>
                  报价汇率（CNY/USD，演示初值）
                  <input
                    type="number"
                    step="any"
                    value={fx}
                    onChange={(e) => {
                      invalidate();
                      setFx(e.target.value);
                    }}
                  />
                </label>
                <p>
                  样例规则 · 毛利率 {rules.targetGrossMargin * 100}% ·
                  汇率安全垫 {rules.fxSafetyMargin * 100}% · 出口费用 ¥
                  {rules.exportCostPerUnit}/件 · 低于{" "}
                  {rules.smallOrderSurcharge?.threshold} 件加收{" "}
                  {(rules.smallOrderSurcharge?.rate ?? 0) * 100}%
                </p>
              </details>
              <button className="primary" disabled={busy}>
                {busy ? "生成中…" : "生成报价单 →"}
              </button>
              {error && (
                <p role="alert" className="warning">
                  {error}
                </p>
              )}
            </form>
          </section>
          <section>
            <h2>结构化线索</h2>
            {inquiry ? (
              <>
                <dl>
                  {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => {
                    const item = inquiry.fields[k];
                    return (
                      <div key={k}>
                        <dt>{labels[k]}</dt>
                        <dd>
                          {item ? (
                            <Value
                              label={labels[k]}
                              item={item}
                              inspect={inspect}
                            />
                          ) : (
                            "待补充"
                          )}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
                {quote && (
                  <dl>
                    {(
                      [
                        ["工厂含税单价", quote.unitPriceInclVat],
                        ["增值税率", quote.vatRate],
                        ["阶梯数量", quote.tierQty],
                        ["运费说明", quote.freightNote],
                      ] as const
                    ).map(
                      ([label, item]) =>
                        item && (
                          <div key={label}>
                            <dt>{label}</dt>
                            <dd>
                              <Value
                                {...{ label, item, inspect }}
                                display={
                                  label === "增值税率"
                                    ? Number(item.value) * 100 + "%"
                                    : undefined
                                }
                              />
                            </dd>
                          </div>
                        ),
                    )}
                  </dl>
                )}
                <details>
                  <summary>待补信息（{inquiry.missing.length}）</summary>
                  {inquiry.missing.map((m) => (
                    <p key={m.field}>
                      <strong>{m.label}</strong> · {m.why}
                    </p>
                  ))}
                </details>
                <p className="muted">{result?.notice}</p>
              </>
            ) : (
              <p>生成后查看原文字段与缺失项。</p>
            )}
          </section>
          <section>
            <h2>
              报价换算单 <small>FOB 口径</small>
            </h2>
            {sheet && quote && result ? (
              <>
                <div className="totals">
                  {(
                    [
                      ["建议单价", sheet.suggestedPriceUsd],
                      ["整单金额", sheet.totalAmountUsd],
                    ] as const
                  ).map(([label, item]) => (
                    <div key={label}>
                      <span>{label} · USD</span>
                      <Value
                        {...{ label, item, inspect }}
                        display={money(item.value)}
                      />
                    </div>
                  ))}
                </div>
                {sheet.lines.map((l) => (
                  <div className="line" key={l.step}>
                    <div>
                      <strong>{l.label}</strong>
                      <code>{l.formula}</code>
                    </div>
                    <Value
                      label={l.label}
                      item={l.traced}
                      display={l.unit + " " + money(l.value)}
                      inspect={inspect}
                    />
                  </div>
                ))}
                <p className="muted">
                  {sheet.margin.basis} · 实际{" "}
                  <Value
                    label="实际毛利率"
                    item={sheet.margin.actual}
                    display={(sheet.margin.actual.value * 100).toFixed(2) + "%"}
                    inspect={inspect}
                  />
                </p>
                <Scenario
                  key={version.current}
                  {...{ quote, rules, inspect }}
                  qty={sheet.qty}
                  rate={result.rate}
                />
                <Audit
                  inquiry={result.inquiry}
                  {...{ quote, sheet, rules }}
                  rate={result.rate}
                />
              </>
            ) : (
              <p role="status">
                {result?.reason || "生成后查看逐步换算及情景测算。"}
              </p>
            )}
          </section>
          <section>
            <h2>风险与回复</h2>
            {report ? (
              <>
                <details>
                  <summary>
                    风险清单 · {report.summary.needsConfirm} 项待确认
                  </summary>
                  {report.checks.map((c) => (
                    <article
                      key={c.status === "not-covered" ? c.topic : c.rule.id}
                    >
                      <b>
                        {c.status === "ok"
                          ? "已核"
                          : c.status === "needs-confirm"
                            ? "待确认"
                            : "规则未收录"}
                      </b>{" "}
                      · {c.status === "not-covered" ? c.topic : c.rule.title}
                      <p>
                        {c.status === "not-covered" ? c.note : c.rule.statement}
                      </p>
                      {c.status !== "not-covered" && (
                        <small>
                          来源 · {c.rule.source.name}{" "}
                          {c.rule.source.effectiveFrom}{" "}
                          {c.status === "needs-confirm" && c.note}
                        </small>
                      )}
                    </article>
                  ))}
                </details>
                {draft ? (
                  <>
                    <div className="toolbar">
                      <select
                        aria-label="草稿语言"
                        value={lang}
                        onChange={(e) => setLang(e.target.value as typeof lang)}
                      >
                        <option value="en">英文 · 买家回复</option>
                        <option value="zh">中文 · 内部核对</option>
                      </select>
                      <select
                        aria-label="草稿风格"
                        value={variant}
                        onChange={(e) =>
                          setVariant(e.target.value as typeof variant)
                        }
                      >
                        <option value="hk">港版</option>
                        <option value="sz">深版</option>
                      </select>
                      <label>
                        <input
                          type="checkbox"
                          checked={notes}
                          onChange={(e) => setNotes(e.target.checked)}
                        />{" "}
                        注释
                      </label>
                    </div>
                    <div className="letter" lang={lang}>
                      {draft.text.split("\n").map((line, i) => (
                        <div key={i}>
                          <p>{line}</p>
                          {notes &&
                            draft.annotations
                              .filter((a) => a.anchor === i)
                              .map((a, j) => (
                                <aside key={j} className={"note " + a.kind}>
                                  {a.text}
                                </aside>
                              ))}
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <p>补齐报价信息后生成双语草稿。</p>
                )}
              </>
            ) : (
              <p>生成后查看适用规则与双语草稿。</p>
            )}
          </section>
        </div>
        {selection && inquiry && (
          <TracePanel
            {...{ selection, factory }}
            inquiryId={inquiry.id}
            inquiry={inquiry.rawText}
            close={() => inspect(null)}
          />
        )}
      </main>
    </>
  );
}
