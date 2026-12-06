import { LandedCost } from "../ui/LandedCost";
import { useEffect, useMemo, useRef, useState } from "react";
import { draftReplyWithOptions } from "../core/draft";
import { exportWord } from "../core/export";
import { polishDraft, type PolishedDraft } from "../core/polish";
import { buildQuoteSheet } from "../core/quote";
import { checkRisks, detectCountry } from "../core/rules";
import {
  traced,
  type CompanyRules,
  type FactoryQuote,
  type Inquiry,
  type Rule,
} from "../core/types";
import { Audit } from "../ui/Audit";
import { ComplianceCard } from "../ui/Compliance";
import { useElapsed } from "../ui/ModelActivity";
import { money, Scenario } from "../ui/Scenario";
import { Value, type Inspect } from "../ui/Trace";
import { useCountUp } from "../ui/useCountUp";
import type { Step } from "../ui/Stepper";

export function StepPreview({
  inquiry,
  quote,
  rules,
  rulebook,
  conditions,
  buyer,
  onBuyer,
  onVariant,
  onJump,
  onInspect,
}: {
  inquiry: Inquiry | null;
  quote: FactoryQuote | null;
  rules: CompanyRules;
  rulebook: Rule[];
  conditions: { fxRate: string; variant: "hk" | "sz" };
  buyer: { name: string; detail: string };
  onBuyer: (buyer: { name: string; detail: string }) => void;
  onVariant: (variant: "hk" | "sz") => void;
  onJump: (step: Step) => void;
  onInspect: Inspect;
}) {
  const [lang, setLang] = useState<"en" | "zh">("en");
  const [notesOpen, setNotesOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [polish, setPolish] = useState<PolishedDraft | null>(null);
  const [polishing, setPolishing] = useState(false);
  const [polishMs, setPolishMs] = useState<number | null>(null);
  const polishingSecs = useElapsed(polishing);
  const [polishError, setPolishError] = useState("");
  // 买家信息询盘里基本没有，报价单默认 To be confirmed，这里允许人工补。
  const [buyerOpen, setBuyerOpen] = useState(false);
  const [buyerName, setBuyerName] = useState(buyer.name);
  const [buyerDetail, setBuyerDetail] = useState(buyer.detail);
  const sheetRef = useRef<HTMLElement>(null);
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
    [inquiry, rulebook],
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
    setPolishMs(null);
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
  const validUntil = new Date(Date.now() + 7 * 864e5).toLocaleDateString("en-GB");
  const incoterm = inquiry.fields.incoterm?.value ?? "待确认";
  const port = inquiry.fields.port?.value ?? "";

  const specs = inquiry.fields.spec?.value.join(" ") ?? "";
  const ledDemo = /LED\s*(panel|面板)|平板灯/i.test(inquiry.fields.product?.value ?? "")
    && /600\s*[x×*]\s*600/i.test(specs) && /\b40\s*W\b/i.test(specs);
  const letterText = draft ? (polish?.[lang] ?? draft[lang].text) : "";

  function copyDraft() {
    if (!letterText) return;
    void navigator.clipboard?.writeText(letterText).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  async function runPolish() {
    if (!draft || polishing) return;
    const startedAt = performance.now();
    setPolishing(true);
    setPolishError("");
    try {
      setPolish(await polishDraft(draft.zh.text, draft.en.text));
      setPolishMs(Math.round(performance.now() - startedAt));
    } catch (error) {
      setPolishError(error instanceof Error ? error.message : "润色失败");
    } finally {
      setPolishing(false);
    }
  }

  return (
    <section className="step preview">
      {/* ===== 区块 A：对外交付 ===== */}
      <div className="preview-bar no-print">
        <span className="eyebrow">对外交付 · 客户收到的单据</span>
        <div className="preview-actions">
          <button className="btn btn-primary" type="button" onClick={() => window.print()}>
            打印 / 存为 PDF
          </button>
          <button
            className="btn"
            type="button"
            onClick={() => {
              if (sheetRef.current) exportWord(sheetRef.current, quoteNo);
            }}
          >
            导出 Word
          </button>
        </div>
      </div>

      <article className="sheet" ref={sheetRef}>
        <header className="sheet-head">
          <div>
            <div className="sheet-title">
              QUOTATION <small>CrossTrade · 跨制通</small>
              <span className="sheet-stamp">Draft</span>
            </div>
            <div className="sheet-sub">Export quotation · prices in USD</div>
          </div>
          <dl>
            <div>
              <dt>Quote No.</dt>
              <dd>{quoteNo}</dd>
            </div>
            <div>
              <dt>Date</dt>
              <dd>{new Date().toLocaleDateString("en-GB")}</dd>
            </div>
            <div>
              <dt>Currency</dt>
              <dd>USD</dd>
            </div>
            <div>
              <dt>Valid until</dt>
              <dd>{validUntil}</dd>
            </div>
          </dl>
        </header>

        <div className="sheet-parties">
          <div>
            <span>Seller</span>
            <strong>CrossTrade Trading Co., Ltd</strong>
            <small>Shenzhen, Guangdong Province, China · sales@crosstrade.example</small>
          </div>
          <div className="party">
            <span>
              Buyer
              <button
                className="link party-edit-btn no-export"
                type="button"
                onClick={() => {
                  setBuyerName(buyer.name);
                  setBuyerDetail(buyer.detail);
                  setBuyerOpen(true);
                }}
              >
                编辑
              </button>
            </span>
            <strong>{buyer.name || "To be confirmed"}</strong>
            <small>{buyer.detail || "Company name and address as per the inquiry."}</small>
            {buyerOpen && (
              <div className="party-edit no-export">
                <input
                  value={buyerName}
                  placeholder="Buyer company name"
                  onChange={(event) => setBuyerName(event.target.value)}
                />
                <input
                  value={buyerDetail}
                  placeholder="Address / contact"
                  onChange={(event) => setBuyerDetail(event.target.value)}
                />
                <div className="row-actions">
                  <button
                    className="btn btn-primary"
                    type="button"
                    onClick={() => {
                      onBuyer({ name: buyerName.trim(), detail: buyerDetail.trim() });
                      setBuyerOpen(false);
                    }}
                  >
                    保存
                  </button>
                  <button className="link" type="button" onClick={() => setBuyerOpen(false)}>
                    取消
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <table className="lines">
          <thead>
            <tr>
              <th>Product &amp; Specifications</th>
              <th>Qty</th>
              <th className="num">Unit Price (USD)</th>
              <th className="num">Amount (USD)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <strong>
                  {inquiry.fields.product?.value ?? "Item to be confirmed"}
                </strong>
                {inquiry.fields.spec?.value?.length ? (
                  <small>{inquiry.fields.spec.value.join(" / ")}</small>
                ) : null}
              </td>
              <td>{qty.toLocaleString()} pcs</td>
              <td className="num">USD {money(sheet.suggestedPriceUsd.value)}</td>
              <td className="num">USD {money(sheet.totalAmountUsd.value)}</td>
            </tr>
          </tbody>
        </table>

        <div className="sheet-summary">
          <div>
            <span>Suggested unit price</span>
            <strong>USD {money(sheet.suggestedPriceUsd.value)}</strong>
          </div>
          <div>
            <span>Total amount</span>
            <strong>USD {money(sheet.totalAmountUsd.value)}</strong>
          </div>
        </div>

        <dl className="terms">
          <div>
            <dt>Trade Term</dt>
            <dd>
              {incoterm === "待确认" ? "To be confirmed" : incoterm}
              {port ? ` ${port}` : ""}
            </dd>
          </div>
          <div>
            <dt>Delivery</dt>
            <dd>{inquiry.fields.deadline?.value ?? "To be confirmed"}</dd>
          </div>
          <div>
            <dt>Payment</dt>
            <dd>{inquiry.fields.payment?.value ?? "To be confirmed"}</dd>
          </div>
        </dl>

        <p className="sheet-foot">
          This quotation is for reference only. Prices are subject to written
          confirmation on order.
        </p>
      </article>

      {/* 回复草稿：跟单据一起发出去的那封信 */}
      {draft && (
        <section className="surface-card reply-card no-print">
          <header className="card-head">
            <h3>回复草稿</h3>
            <div className="variant-switch" role="group" aria-label="回复语气">
              <button
                type="button"
                className={conditions.variant === "hk" ? "on" : ""}
                onClick={() => onVariant("hk")}
              >
                正式
              </button>
              <button
                type="button"
                className={conditions.variant === "sz" ? "on" : ""}
                onClick={() => onVariant("sz")}
              >
                简洁
              </button>
            </div>
            <button className="btn btn-sm" type="button" onClick={copyDraft}>
              {copied ? "已复制 ✓" : "复制草稿"}
            </button>
          </header>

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
              {polishing
                ? `模型润色中 ${polishingSecs.toFixed(1)}s`
                : polish
                  ? "重新润色"
                  : "AI 润色"}
            </button>
            {polish && (
              <button type="button" className="link" onClick={() => setPolish(null)}>
                还原模板
              </button>
            )}
          </div>
          {polishError && <p className="alert small">{polishError}</p>}
          {polish && (
            <p className="hint">
              模型润色版
              {polishMs !== null && ` · 用时 ${(polishMs / 1000).toFixed(1)}s`}
              {" · "}数字与条款已校验
            </p>
          )}
          <pre className={polishing ? "letter is-loading" : "letter"}>{letterText}</pre>
          {polishing && (
            <div className="polish-progress" role="status">
              <span className="scanbar" />
              <span className="polish-progress-text">
                模型正在重写语气，逐句比对数字与条款…
              </span>
            </div>
          )}
          {notesOpen && (
            <ul className="notes">
              {draft[lang].annotations.map((annotation, index) => (
                <li key={index} className={annotation.kind}>
                  {annotation.text}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* ===== 区块 B：内部复核 ===== */}
      <div className="review-zone no-print">
        <div className="zone-head">
          <span className="eyebrow">内部复核 · 不随单据发出</span>
        </div>

        <section className="surface-card">
          <header className="card-head">
            <h3>
              核算表 <small>含税出厂价换算成美元报价，每一步都能点开看依据</small>
            </h3>
          </header>
          <div className="cost-head">
            <span>
              含税出厂价 <b>CNY {money(quote.unitPriceInclVat.value)}</b> / 件
            </span>
            <span>
              增值税率 <b>{(quote.vatRate.value * 100).toFixed(0)}%</b>
            </span>
            <span>
              毛利率口径 <b>{sheet.margin.basis}</b> · 实际{" "}
              {(sheet.margin.actual.value * 100).toFixed(2)}%
            </span>
          </div>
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
              <Amount value={sheet.suggestedPriceUsd.value} />
            </div>
            <div>
              <span>整单金额（USD）</span>
              <Amount value={sheet.totalAmountUsd.value} />
            </div>
          </div>
        </section>

        {report && (
          <details className="fold-card">
            <summary>
              发货前核对
              <span className="chip">
                {report.summary.needsConfirm} 项待确认 · {report.summary.notCovered} 项未覆盖
              </span>
            </summary>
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
          </details>
        )}

        <ComplianceCard inquiry={inquiry} />

        <LandedCost
          sheet={sheet}
          fx={rate}
          demo={ledDemo}
          destination={detectCountry(inquiry.rawText)}
        />

        {report && <Scenario quote={quote} rules={rules} qty={qty} rate={rate} inspect={onInspect} />}
        {report && <Audit inquiry={inquiry} quote={quote} sheet={sheet} rate={rate} rules={rules} />}
      </div>

      <footer className="step-nav no-print">
        <button className="btn" type="button" onClick={() => onJump(3)}>
          ← 上一步
        </button>
        <span />
      </footer>
    </section>
  );
}

/** 金额滚动显示：从 0 数到目标值，减少动效时直接显示终值。 */
function Amount({ value }: { value: number }) {
  const shown = useCountUp(value);
  return <strong>{money(shown)}</strong>;
}
