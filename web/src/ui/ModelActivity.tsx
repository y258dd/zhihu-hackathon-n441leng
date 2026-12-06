import { useEffect, useState } from "react";

/** 运行中计时：active 期间每 100ms 更新一次，返回已用毫秒。 */
export function useElapsed(active: boolean): number {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    if (!active) {
      setMs(0);
      return;
    }
    const t0 = performance.now();
    const timer = window.setInterval(() => setMs(performance.now() - t0), 100);
    return () => window.clearInterval(timer);
  }, [active]);
  return ms;
}

export type ExtractStatus = "model" | "offline" | "fallback" | "empty" | "rules";

const LABELS: Record<ExtractStatus, string> = {
  model: "模型补全",
  offline: "本地规则",
  fallback: "模型不可用 · 已回退离线",
  empty: "空文本",
  rules: "本地规则解析",
};

/**
 * 识别结果的状态徽章：让用户知道这一版字段是谁出的、花了多久、有没有回退。
 * busy 时换成「识别中 · 计时」，把模型工作的那几秒变成看得见的东西。
 */
export function ExtractionBadge({
  status,
  ms,
  busy = false,
}: {
  status: ExtractStatus | null;
  ms: number | null;
  busy?: boolean;
}) {
  if (busy) return <BusyBadge />;
  if (!status || status === "empty") return null;
  const seconds = ms === null ? null : `${(ms / 1000).toFixed(1)}s`;
  return (
    <span className={`xbadge ${status}`}>
      <i className="xdot" />
      {LABELS[status]}
      {seconds && <span className="xbadge-time">{seconds}</span>}
    </span>
  );
}

function BusyBadge() {
  const ms = useElapsed(true);
  return (
    <span className="xbadge busy">
      <i className="xdot" />
      识别中 · {(ms / 1000).toFixed(1)}s
    </span>
  );
}
