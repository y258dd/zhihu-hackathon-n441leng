import {
  EXPORT_RULES,
  MARKET_RULES,
  MARKETS,
  marketOf,
  type ComplianceMarket,
  type ComplianceRule,
  type ComplianceSide,
} from "../data/compliance.ts";

export type FindingStatus = "covered" | "missing" | "check";

export interface ComplianceFinding {
  id: string;
  side: ComplianceSide;
  status: FindingStatus;
  title: string;
  detail: string;
  source: { name: string; url?: string };
}

export interface ComplianceReport {
  market: ComplianceMarket | null;
  marketName: string;
  findings: ComplianceFinding[];
  summary: { required: number; covered: number; missing: number; check: number };
  note: string;
}

/** 英文/数字按词边界匹配，中文按包含匹配，避免 "certificate" 命中 "CE"。 */
function hit(text: string, token: string): boolean {
  const t = token.trim();
  if (!t) return false;
  const s = text.toLowerCase();
  if (/^[a-z0-9 .&/-]+$/i.test(t)) {
    const escaped = t.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(s);
  }
  return s.includes(t.toLowerCase());
}

function evidenceHit(requested: string[], evidence?: string[]): boolean {
  if (!evidence || evidence.length === 0) return false;
  return evidence.some((token) => requested.some((item) => hit(item, token)));
}

function toFinding(rule: ComplianceRule, requested: string[]): ComplianceFinding {
  const covered = evidenceHit(requested, rule.evidence);
  const status: FindingStatus = covered ? "covered" : rule.level === "required" ? "missing" : "check";
  return {
    id: rule.id,
    side: rule.side,
    status,
    title: rule.title,
    detail: rule.detail,
    source: rule.source,
  };
}

/**
 * 生成合规体检清单。
 * 只回答「办没办、要不要人工确认」，不判定合法或违法。
 */
export function checkCompliance(input: {
  countryCode: string | null;
  product: string;
  rawText: string;
  requested: string[];
}): ComplianceReport {
  const market = marketOf(input.countryCode);
  const marketName = market ? MARKETS[market].name : "未收录市场";
  const productText = `${input.product}\n${input.rawText}`;

  const rules = [
    ...EXPORT_RULES,
    ...(market ? MARKET_RULES[market] : []),
  ].filter((rule) => !rule.appliesWhen || rule.appliesWhen.test(productText));

  const findings = rules.map((rule) => toFinding(rule, input.requested));
  const summary = {
    required: findings.filter((item) => item.status !== "check").length,
    covered: findings.filter((item) => item.status === "covered").length,
    missing: findings.filter((item) => item.status === "missing").length,
    check: findings.filter((item) => item.status === "check").length,
  };

  const note = market
    ? "清单按公开法规整理，不构成法律意见。HS 编码归类、最终适用的认证与税率，以报关行和认证机构确认为准。"
    : "目的国未收录（当前覆盖美国、欧盟、英国、沙特），下面只列出中国出口侧；目的国准入需按当地法规单独核对。";

  return { market, marketName, findings, summary, note };
}

export const SIDE_LABELS: Record<ComplianceSide, string> = {
  export: "中国出口侧",
  market: "目的国准入",
  circulation: "目的国流通与回收",
};
