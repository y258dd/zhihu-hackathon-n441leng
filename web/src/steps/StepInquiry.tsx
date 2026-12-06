import { useRef, useState } from "react";
import { extractInquiryWithStatus } from "../core/extract";
import { createBackendModel } from "../core/model";
import { detectCountry } from "../core/rules";
import type { Inquiry, InquiryFields, InquiryLang } from "../core/types";
import { DESTINATION_PROFILES } from "../data/landedCost";
import { SEMANTIC_SAMPLES } from "../data/samples";
import { FIELD_HINTS, FIELD_LABELS, parseInquiryInput } from "../ui/edit";
import { ExtractionBadge } from "../ui/ModelActivity";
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

// 询盘可以是任何语言；这里只负责告诉用户「这段是哪种话」，方便判断要不要人工核。
const LANG_LABELS: Record<InquiryLang, string> = {
  en: "英文",
  zh: "中文",
  mixed: "中英混杂",
  vi: "越南语",
  es: "西班牙语",
  ar: "阿拉伯语",
  other: "其他语言",
};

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
  const [extra, setExtra] = useState("");
  const [lastStatus, setLastStatus] = useState<
    "model" | "offline" | "fallback" | "empty" | null
  >(null);
  const [tookMs, setTookMs] = useState<number | null>(null);
  const seq = useRef(0);
  const lastRaw = useRef("");

  async function recognize(override?: string) {
    const text = (override ?? raw).trim();
    if (!text) {
      onError("先把客户的消息粘进来，中英文都行。");
      return;
    }
    const id = ++seq.current;
    const startedAt = performance.now();
    setBusy(true);
    setStale(false);
    try {
      const result = await extractInquiryWithStatus(text, "whatsapp", {
        model: createBackendModel(),
        timeoutMs: 12_000,
      });
      if (id !== seq.current) return;
      lastRaw.current = text;
      setLastStatus(result.status);
      setTookMs(Math.round(performance.now() - startedAt));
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

  const destCode = inquiry ? detectCountry(inquiry.rawText) : null;
  const destProfile = destCode
    ? DESTINATION_PROFILES.find((item) => item.code === destCode)
    : undefined;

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
        </div>
      </form>

      {busy && !inquiry && (
        <div className="processing">
          <span className="scanbar" />
          <p>模型正在读这段询盘，逐项对齐原文…</p>
        </div>
      )}

      {inquiry ? (
        <div className="result">
          <div className="result-head">
            <h2>
              识别结果
              <em className="chip">{LANG_LABELS[inquiry.lang]}</em>
            </h2>
            <ExtractionBadge status={lastStatus} ms={tookMs} busy={busy} />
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
          <p className="hint dest-hint">
            目的地（推断）：{destProfile ? `${destProfile.name}（${destProfile.code}）` : "未识别，下一步落地成本里可手动选目的国"}
          </p>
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
          <div className="append">
            <span className="label-line">
              追加客户最新一条消息
              <em className="chip">多轮对话合并识别</em>
            </span>
            <textarea
              value={extra}
              onChange={(event) => setExtra(event.target.value)}
              placeholder="价格、数量、包装常要谈几轮。把客户最新回复粘到这里，会和上面的原文合起来重新识别，新出现的字段覆盖旧值。"
            />
            <div className="row-actions">
              <button
                className="btn btn-primary"
                type="button"
                disabled={busy || !extra.trim()}
                onClick={() => {
                  const merged = [raw.trim(), extra.trim()].filter(Boolean).join("\n");
                  onRaw(merged);
                  setExtra("");
                  void recognize(merged);
                }}
              >
                {busy ? "识别中…" : "追加并重新识别"}
              </button>
            </div>
          </div>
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
