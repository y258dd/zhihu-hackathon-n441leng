import { useEffect, useMemo, useState } from "react";
import { draftReplyWithOptions } from "../core/draft";
import { polishDraft, type PolishedDraft } from "../core/polish";
import { buildQuoteSheet } from "../core/quote";
import { checkRisks } from "../core/rules";
import {
  traced,
  type CompanyRules,
  type FactoryQuote,
  type Inquiry,
  type Rule,
} from "../core/types";
import { Audit } from "../ui/Audit";
import { money, Scenario } from "../ui/Scenario";
import { Value, type Inspect } from "../ui/Trace";
import type { Step } from "../ui/Stepper";

export function StepPreview({
  inquiry,
  quote,
  rules,
  rulebook,
  conditions,
  onJump,
  onInspect,
}: {
  inquiry: Inquiry | null;
  quote: FactoryQuote | null;
  rules: CompanyRules;
  rulebook: Rule[];
  conditions: { fxRate: string; variant: "hk" | "sz" };
  onJump: (step: Step) => void;
  onInspect: Inspect;
}) {
  const [lang, setLang] = useState<"en" | "zh">("en");
  const [notesOpen, setNotesOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [polish, setPolish] = useState<PolishedDraft | null>(null);
  const [polishing, setPolishing] = useState(false);
  const [polishError, setPolishError] = useState("");
  const rate = Number(conditions.fxRate);
  const qtyItem = inquiry?.fields.qty;
  const qty = qtyItem?.value ?? 0;

  const built = useMemo(() => {
    if (!inquiry || !quote || !(qty > 0) || !(rate > 0)) return null;
    try {
      const sheet = buildQuoteSheet({
        quote,
        rules,
        qty,
        fxMidRate: traced(
          rate,
          { kind: "user", field: `报价汇率 ${rate} CNY/USD` },
          "medium",
          true,
        ),
      });
      return { sheet, failure: "" };
    } catch (error) {
      return {
        sheet: null,
        failure: error instanceof Error ? error.message : "换算失败",
      };
    }
  }, [inquiry, quote, qty, rate, rules]);

  const report = useMemo(
    () => (inquiry ? checkRisks(inquiry, rulebook) : null),
    [inquiry],
  );
  const draft = useMemo(
    () =>
      inquiry && built?.sheet
        ? draftReplyWithOptions(inquiry, built.sheet, rulebook, {
            variant: conditions.variant,
          })
        : null,
    [inquiry, built, conditions.variant],
  );

  // 询盘/报价/语气变了，旧的润色版就不再对应，回到模板版。
  useEffect(() => {
    setPolish(null);
    setPolishError("");
  }, [draft]);

  const gaps: { step: Step; text: string }[] = [];
  if (!inquiry) gaps.push({ step: 1, text: "还没有识别客户询盘" });
  if (!quote) gaps.push({ step: 2, text: "还没有确认工厂含税价和增值税率" });
  if (!(rate > 0)) gaps.push({ step: 3, text: "报价汇率无效" });
  if (
    inquiry &&
    (!qtyItem || qtyItem.origin.kind === "none" || !(qtyItem.value > 0))
  ) {
    gaps.push({ step: 1, text: "询盘里没有可用的订购数量" });
  }

  if (gaps.length) {
    return (
      <section className="step">
        <div className="gap-box">
          <h2>报价单还差几项</h2>
          <p>补齐之后，这里的单据会自动生成。</p>
          <ul>
            {gaps.map((gap) => (
              <li key={gap.step + gap.text}>
                {gap.text}
                <button className="link" type="button" onClick={() => onJump(gap.step)}>
                  去第 {gap.step} 步补充 →
                </button>
              </li>
            ))}
          </ul>
        </div>
        <footer className="step-nav">
          <button className="btn" type="button" onClick={() => onJump(3)}>
            ← 上一步
          </button>
        </footer>
      </section>
    );
  }

  if (!inquiry || !quote || !built?.sheet) {
    return (
      <section className="step">
        <p className="alert small">{built?.failure || "换算没有生成，请检查前面的输入。"}</p>
        <footer className="step-nav">
          <button className="btn" type="button" onClick={() => onJump(3)}>
            ← 上一步
          </button>
        </footer>
      </section>
    );
  }

  const sheet = built.sheet;
  const quoteNo = `QT-${new Date()
    .toISOString()
    .slice(0, 10)
    .replace(/-/g, "")}-${(inquiry.id ?? "0000").slice(-4).toUpperCase()}`;
  const incoterm = inquiry.fields.incoterm?.value ?? "待确认";
  const port = inquiry.fields.port?.value ?? "";

  const letterText = draft ? (polish?.[lang] ?? draft[lang].text) : "";

  function copyDraft() {
    if (!letterText) return;
    void navigator.clipboard?.writeText(letterText).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  async function runPolish() {
    if (!draft || polishing) return;
    setPolishing(true);
    setPolishError("");
    try {
      setPolish(await polishDraft(draft.zh.text, draft.en.text));
    } catch (error) {
      setPolishError(error instanceof Error ? error.message : "润色失败");
    } finally {
      setPolishing(false);
    }
  }

  return (
    <section className="step preview">
      <div className="preview-bar no-print">
        <button className="btn" type="button" onClick={() => window.print()}>
          打印 / 存为 PDF
        </button>
        {draft && (
          <button className="btn" type="button" onClick={copyDraft}>
            {copied ? "已复制 ✓" : "复制回复草稿"}
          </button>
        )}
      </div>

      <article className="sheet">
        <header className="sheet-head">
          <div>
            <div className="sheet-title">
              报价单 <small>QUOTATION</small>
            </div>
            <div className="sheet-sub">跨制通 · 含税出厂价换成买家能直接用的美元报价</div>
          </div>
          <dl>
            <div>
              <dt>单号</dt>
              <dd>{quoteNo}</dd>
            </div>
            <div>
              <dt>日期</dt>
              <dd>{new Date().toLocaleDateString("zh-CN")}</dd>
            </div>
            <div>
              <dt>币种</dt>
              <dd>USD</dd>
            </div>
          </dl>
        </header>

        <table className="lines">
          <thead>
            <tr>
              <th>产品 / 规格</th>
              <th>数量</th>
              <th className="num">含税出厂价</th>
              <th className="num">建议单价</th>
              <th className="num">整单金额</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <strong>{inquiry.fields.product?.value ?? "未命名产品"}</strong>
                {inquiry.fields.spec?.value?.length ? (
                  <small>{inquiry.fields.spec.value.join(" / ")}</small>
                ) : null}
              </td>
              <td>{qty.toLocaleString()} 件</td>
              <td className="num">CNY {money(quote.unitPriceInclVat.value)}</td>
              <td className="num">USD {money(sheet.suggestedPriceUsd.value)}</td>
              <td className="num">USD {money(sheet.totalAmountUsd.value)}</td>
            </tr>
          </tbody>
        </table>

        <h3>
          换算过程 <small>每个数字都能点开看依据</small>
        </h3>
        <table className="calc">
          <thead>
            <tr>
              <th>步骤</th>
              <th>公式</th>
              <th className="num">结果</th>
            </tr>
          </thead>
          <tbody>
            {sheet.lines.map((line) => (
              <tr key={line.step}>
                <td>{line.label}</td>
                <td>
                  <code>{line.formula}</code>
                </td>
                <td className="num">
                  <Value
                    label={line.label}
                    item={line.traced}
                    inspect={onInspect}
                    display={`${line.unit} ${money(line.value)}`}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="sheet-totals">
          <div>
            <span>建议单价（USD / 件）</span>
            <strong>{money(sheet.suggestedPriceUsd.value)}</strong>
          </div>
          <div>
            <span>整单金额（USD）</span>
            <strong>{money(sheet.totalAmountUsd.value)}</strong>
          </div>
        </div>

        <dl className="terms">
          <div>
            <dt>贸易术语</dt>
            <dd>
              {incoterm}
              {port ? ` ${port}` : ""}
            </dd>
          </div>
          <div>
            <dt>交期</dt>
            <dd>{inquiry.fields.deadline?.value ?? "待确认"}</dd>
          </div>
          <div>
            <dt>付款</dt>
            <dd>{inquiry.fields.payment?.value ?? "待确认"}</dd>
          </div>
          <div>
            <dt>增值税率</dt>
            <dd>{(quote.vatRate.value * 100).toFixed(0)}%</dd>
          </div>
          <div>
            <dt>毛利率口径</dt>
            <dd>
              {sheet.margin.basis} · 实际{" "}
              {(sheet.margin.actual.value * 100).toFixed(2)}%
            </dd>
          </div>
        </dl>
      </article>

      {report && (
        <section className="preview-extra no-print">
          <h3>
            发货前核对 · {report.summary.needsConfirm} 项待确认 ·{" "}
            {report.summary.notCovered} 项未覆盖
          </h3>
          <ul className="checks">
            {report.checks.map((check) => (
              <li key={check.status === "not-covered" ? check.topic : check.rule.id}>
                <b>
                  {check.status === "ok"
                    ? "已核"
                    : check.status === "needs-confirm"
                      ? "待确认"
                      : "未收录"}
                </b>
                {" · "}
                {check.status === "not-covered" ? check.topic : check.rule.title}
                <p>
                  {check.status === "not-covered" ? check.note : check.rule.statement}
                </p>
                {check.status !== "not-covered" && (
                  <small>来源：{check.rule.source.name}</small>
                )}
              </li>
            ))}
          </ul>

          {draft && (
            <>
              <div className="tabs">
                <button
                  type="button"
                  className={lang === "en" ? "on" : ""}
                  onClick={() => setLang("en")}
                >
                  English · 发给买家
                </button>
                <button
                  type="button"
                  className={lang === "zh" ? "on" : ""}
                  onClick={() => setLang("zh")}
                >
                  中文 · 内部核对
                </button>
                <label className="notes-toggle">
                  <input
                    type="checkbox"
                    checked={notesOpen}
                    onChange={(event) => setNotesOpen(event.target.checked)}
                  />{" "}
                  注释
                </label>
                <button
                  type="button"
                  className="btn small"
                  onClick={() => void runPolish()}
                  disabled={polishing}
                >
                  {polishing ? "润色中…" : polish ? "重新润色" : "AI 润色"}
                </button>
                {polish && (
                  <button type="button" className="link" onClick={() => setPolish(null)}>
                    还原模板
                  </button>
                )}
              </div>
              {polishError && <p className="alert small">{polishError}</p>}
              {polish && <p className="hint">模型润色版 · 数字与条款已校验</p>}
              <pre className="letter">{letterText}</pre>
              {notesOpen && (
                <ul className="notes">
                  {draft[lang].annotations.map((annotation, index) => (
                    <li key={index} className={annotation.kind}>
                      {annotation.text}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          <Scenario quote={quote} rules={rules} qty={qty} rate={rate} inspect={onInspect} />
          <Audit inquiry={inquiry} quote={quote} sheet={sheet} rate={rate} rules={rules} />
        </section>
      )}

      <footer className="step-nav no-print">
        <button className="btn" type="button" onClick={() => onJump(3)}>
          ← 上一步
        </button>
        <span />
      </footer>
    </section>
  );
}
