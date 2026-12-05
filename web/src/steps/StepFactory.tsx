import { useEffect, useRef, useState } from "react";
import { extractFactoryQuote } from "../core/extract";
import type { FactoryQuote } from "../core/types";
import { SEMANTIC_SAMPLES } from "../data/samples";
import { makeFactoryQuote, quoteDraft, type FactoryDraft } from "../ui/edit";

const EXAMPLE_FACTORY =
  SEMANTIC_SAMPLES.flatMap((sample) =>
    "factoryRaw" in sample && sample.factoryRaw ? [sample.factoryRaw] : [],
  )[0] ?? "";

export function StepFactory({
  raw,
  onRaw,
  quote,
  notice,
  onResult,
  onQuote,
  onNext,
  onBack,
  onError,
}: {
  raw: string;
  onRaw: (value: string) => void;
  quote: FactoryQuote | null;
  notice: string;
  onResult: (quote: FactoryQuote | null, notice: string) => void;
  onQuote: (quote: FactoryQuote | null) => void;
  onNext: () => void;
  onBack: () => void;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [draft, setDraft] = useState<FactoryDraft>(() => quoteDraft(quote));
  const seq = useRef(0);
  const lastRaw = useRef("");

  useEffect(() => {
    if (quote) setDraft(quoteDraft(quote));
  }, [quote]);

  async function recognize() {
    const text = raw.trim();
    if (!text) {
      onError("把工厂发来的报价消息粘进来。");
      return;
    }
    const id = ++seq.current;
    setBusy(true);
    setStale(false);
    try {
      const result = extractFactoryQuote(text);
      if (id !== seq.current) return;
      lastRaw.current = text;
      if (result.status === "ready") {
        onResult(result.quote, "");
      } else {
        onResult(null, result.notice);
      }
    } catch (error) {
      onError(error instanceof Error ? error.message : "识别失败，请重试。");
    } finally {
      if (id === seq.current) setBusy(false);
    }
  }

  function commit(): FactoryQuote | null {
    const built = makeFactoryQuote(raw, draft);
    onQuote(built);
    return built;
  }

  function update(key: keyof FactoryDraft, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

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
            工厂报价原文
            {quote && stale && <em className="chip warn">原文已改，建议重新识别</em>}
          </span>
          <textarea
            value={raw}
            onChange={(event) => {
              onRaw(event.target.value);
              if (quote) setStale(event.target.value !== lastRaw.current);
            }}
            placeholder={
              "LED panel light 60x60, 含税出厂价 45 元/只，增值税 13%，起订量 200 只，不含运费。"
            }
          />
        </label>
        <div className="row-actions">
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? "识别中…" : quote ? "重新识别" : "识别工厂报价"}
          </button>
          {EXAMPLE_FACTORY && (
            <button
              className="link"
              type="button"
              onClick={() => {
                onRaw(EXAMPLE_FACTORY);
                setStale(Boolean(quote));
              }}
            >
              填入一段示例
            </button>
          )}
          <span className="hint">识别后，下面每个数字都能直接改。</span>
        </div>
      </form>

      <div className="result">
        <div className="result-head">
          <h2>工厂价格</h2>
          {quote ? (
            <span className="chip ok">已识别，可修改</span>
          ) : (
            <span className="chip warn">待补齐</span>
          )}
        </div>
        {notice && <p className="alert small">{notice}</p>}
        <div className="field-rows">
          <label className="field-row">
            <span>含税出厂价（CNY）</span>
            <input
              type="number"
              step="0.01"
              min="0"
              value={draft.unit}
              placeholder="例如 45"
              onChange={(event) => update("unit", event.target.value)}
              onBlur={commit}
            />
            <span className="src">{quote?.unitPriceInclVat ? "已填" : "必填"}</span>
          </label>
          <label className="field-row">
            <span>增值税率（%）</span>
            <input
              type="number"
              step="0.01"
              min="0"
              max="99"
              value={draft.vat}
              placeholder="例如 13"
              onChange={(event) => update("vat", event.target.value)}
              onBlur={commit}
            />
            <span className="src">{quote?.vatRate ? "已填" : "必填"}</span>
          </label>
          <label className="field-row">
            <span>起订量（只，可空）</span>
            <input
              type="number"
              min="0"
              value={draft.tier}
              placeholder="低于这个数量要重新询价"
              onChange={(event) => update("tier", event.target.value)}
              onBlur={commit}
            />
            <span className="src">{quote?.tierQty ? "已填" : "可空"}</span>
          </label>
          <label className="field-row">
            <span>运费 / 其他说明</span>
            <input
              type="text"
              value={draft.freight}
              placeholder="例如 含运费到深圳港"
              onChange={(event) => update("freight", event.target.value)}
              onBlur={commit}
            />
            <span className="src">{quote?.freightNote ? "已填" : "可空"}</span>
          </label>
        </div>
      </div>

      <footer className="step-nav">
        <button className="btn" type="button" onClick={onBack}>
          ← 上一步
        </button>
        <button
          className="btn btn-primary"
          type="button"
          onClick={() => {
            const built = commit();
            if (!built) {
              onError("还差含税出厂价和增值税率，请先补齐这两项。");
              return;
            }
            onNext();
          }}
        >
          下一步：换算条件 →
        </button>
      </footer>
    </section>
  );
}
