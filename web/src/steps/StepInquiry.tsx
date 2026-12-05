import { useRef, useState } from "react";
import { extractInquiryWithStatus } from "../core/extract";
import { createBackendModel } from "../core/model";
import type { Inquiry, InquiryFields } from "../core/types";
import { SEMANTIC_SAMPLES } from "../data/samples";
import { FIELD_HINTS, FIELD_LABELS, parseInquiryInput } from "../ui/edit";
import { SourceTag, type Inspect } from "../ui/Trace";

const ORDER: (keyof InquiryFields)[] = [
  "product",
  "spec",
  "qty",
  "incoterm",
  "port",
  "deadline",
  "payment",
  "compliance",
];
const INCOTERMS = ["FOB", "CIF", "CFR", "EXW", "DDP", "unknown"] as const;

const EXAMPLE_INQUIRY = SEMANTIC_SAMPLES[0]?.raw ?? "";

export function StepInquiry({
  raw,
  onRaw,
  inquiry,
  notice,
  onResult,
  onNext,
  onInspect,
  onError,
}: {
  raw: string;
  onRaw: (value: string) => void;
  inquiry: Inquiry | null;
  notice: string;
  onResult: (inquiry: Inquiry, notice: string) => void;
  onNext: () => void;
  onInspect: Inspect;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const seq = useRef(0);
  const lastRaw = useRef("");

  async function recognize() {
    const text = raw.trim();
    if (!text) {
      onError("先把客户的消息粘进来，中英文都行。");
      return;
    }
    const id = ++seq.current;
    setBusy(true);
    setStale(false);
    try {
      const result = await extractInquiryWithStatus(text, "whatsapp", {
        model: createBackendModel(),
        timeoutMs: 12_000,
      });
      if (id !== seq.current) return;
      lastRaw.current = text;
      onResult(result.inquiry, result.notice ?? "");
    } catch (error) {
      onError(error instanceof Error ? error.message : "识别失败，请重试。");
    } finally {
      if (id === seq.current) setBusy(false);
    }
  }

  function change(key: keyof InquiryFields, text: string) {
    if (!inquiry) return;
    const parsed = parseInquiryInput(key, text);
    if (!parsed.valid) return;
    const fields = Object.assign({}, inquiry.fields, {
      [key]: parsed.value,
    }) as InquiryFields;
    onResult(
      {
        ...inquiry,
        fields,
        missing: inquiry.missing.filter((m) => m.field !== key),
      },
      notice,
    );
  }

  function value(key: keyof InquiryFields): string {
    const item = inquiry?.fields[key];
    if (!item) return "";
    if (Array.isArray(item.value)) return item.value.join("、");
    return String(item.value);
  }

  const example = EXAMPLE_INQUIRY;

  return (
    <section className="step">
      <form
        className="raw"
        onSubmit={(event) => {
          event.preventDefault();
          void recognize();
        }}
      >
        <label>
          <span className="label-line">
            客户询盘原文
            {inquiry && stale && <em className="chip warn">原文已改，建议重新识别</em>}
          </span>
          <textarea
            value={raw}
            onChange={(event) => {
              onRaw(event.target.value);
              if (inquiry) setStale(event.target.value !== lastRaw.current);
            }}
            placeholder={
              "Hi, we need 500 pcs LED panel lights, 60x60cm, CIF Dubai, target USD 8/pc. Do you have CE? Shipment within 30 days."
            }
          />
        </label>
        <div className="row-actions">
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? "识别中…" : inquiry ? "重新识别" : "识别询盘"}
          </button>
          {example && (
            <button
              className="link"
              type="button"
              onClick={() => {
                onRaw(example);
                setStale(Boolean(inquiry));
              }}
            >
              填入一段示例
            </button>
          )}
          <span className="hint">离线规则引擎在本机运行，识别结果逐项可改。</span>
        </div>
      </form>

      {inquiry ? (
        <div className="result">
          <div className="result-head">
            <h2>识别结果</h2>
            <span className="chip ok">可逐项修改</span>
          </div>
          <div className="field-rows">
            {ORDER.map((key) => {
              const item = inquiry.fields[key];
              return (
                <label className="field-row" key={key}>
                  <span>{FIELD_LABELS[key]}</span>
                  {key === "incoterm" ? (
                    <select
                      value={value(key) || "unknown"}
                      onChange={(event) => change(key, event.target.value)}
                    >
                      {INCOTERMS.map((term) => (
                        <option key={term} value={term}>
                          {term}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={key === "qty" ? "number" : "text"}
                      min={key === "qty" ? 1 : undefined}
                      value={value(key)}
                      placeholder={FIELD_HINTS[key]}
                      onChange={(event) => change(key, event.target.value)}
                    />
                  )}
                  <span className="src">
                    {item ? (
                      <SourceTag label={FIELD_LABELS[key]} item={item} inspect={onInspect} />
                    ) : (
                      <em>未识别</em>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
          {notice && <p className="hint">{notice}</p>}
          {inquiry.missing.length > 0 && (
            <details className="missing" open>
              <summary>还缺 {inquiry.missing.length} 项信息</summary>
              {inquiry.missing.map((item) => (
                <p key={item.field}>
                  <strong>{item.label}</strong>：{item.why}
                  <br />
                  <small>可以直接问客户：{item.suggestedQuestion}</small>
                </p>
              ))}
            </details>
          )}
        </div>
      ) : (
        <p className="empty-hint">
          粘贴客户的消息后点「识别询盘」，系统会先把品名、数量、贸易术语这些关键项拎出来，缺什么也一并标出。
        </p>
      )}

      <footer className="step-nav">
        <span />
        <button
          className="btn btn-primary"
          type="button"
          disabled={!inquiry}
          onClick={onNext}
        >
          下一步：填写工厂货源 →
        </button>
      </footer>
    </section>
  );
}
