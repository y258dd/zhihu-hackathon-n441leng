import type { Traced } from "../core/types";

export interface Selection {
  label: string;
  item: Traced<unknown>;
}
export type Inspect = (selection: Selection) => void;
const kinds = {
  source: "原文",
  rule: "规则",
  user: "参数",
  model: "推算",
  none: "无来源",
};

export function Value({
  label,
  item,
  inspect,
  display,
}: Selection & { inspect: Inspect; display?: string }) {
  const value = Array.isArray(item.value)
    ? item.value.join(" · ")
    : String(item.value);
  return (
    <button
      className={"value " + item.origin.kind}
      onClick={() => inspect({ label, item })}
      aria-label={label + "，查看来源"}
    >
      {item.origin.kind === "none" ? "待补来源" : (display ?? value)}
      <small>{kinds[item.origin.kind]}</small>
    </button>
  );
}

export function SourceTag({
  label,
  item,
  inspect,
}: {
  label: string;
  item: Traced<unknown>;
  inspect: Inspect;
}) {
  return (
    <button
      type="button"
      className={"src-tag " + item.origin.kind}
      onClick={() => inspect({ label, item })}
      aria-label={label + "，查看来源"}
    >
      {kinds[item.origin.kind]}
    </button>
  );
}

export function TracePanel({
  selection,
  inquiryId,
  inquiry,
  factory,
  close,
}: {
  selection: Selection;
  inquiryId: string;
  inquiry: string;
  factory: string;
  close: () => void;
}) {
  const { label, item } = selection;
  const origin = item.origin;
  const raw =
    origin.kind === "source" && origin.docId === inquiryId ? inquiry : factory;
  return (
    <aside className="trace" aria-label="来源详情">
      <div className="heading">
        <h2>{label} · 来源</h2>
        <button autoFocus onClick={close} aria-label="关闭来源详情">
          关闭 ×
        </button>
      </div>
      <p>
        {kinds[origin.kind]} ·{" "}
        {{ high: "高", medium: "中", low: "低" }[item.confidence]}置信度 ·{" "}
        {item.needsHumanCheck || origin.kind === "none"
          ? "需人工确认"
          : "无需额外确认"}
      </p>
      {origin.kind === "source" ? (
        <blockquote>
          {raw.slice(0, origin.start)}
          <mark>{raw.slice(origin.start, origin.end)}</mark>
          {raw.slice(origin.end)}
        </blockquote>
      ) : (
        <blockquote>
          {origin.kind === "model"
            ? origin.note
            : origin.kind === "user"
              ? origin.field
              : origin.kind === "rule"
                ? origin.ruleId
                : "缺少可验证的来源。"}
        </blockquote>
      )}
    </aside>
  );
}
