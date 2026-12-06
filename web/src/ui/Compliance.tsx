import { useMemo } from "react";
import {
  checkCompliance,
  SIDE_LABELS,
  type ComplianceFinding,
  type FindingStatus,
} from "../core/compliance";
import { detectCountry } from "../core/rules";
import type { Inquiry } from "../core/types";

const MARKS: Record<FindingStatus, string> = {
  covered: "✓",
  missing: "!",
  check: "?",
};

const STATUS_TEXT: Record<FindingStatus, string> = {
  covered: "已具备",
  missing: "待办",
  check: "待确认",
};

const SIDES = ["export", "market", "circulation"] as const;

/**
 * 合规体检：中国出口侧 / 目的国准入 / 目的国流通，三组必办项与待确认项。
 * 这是清单，不是法律意见——每条都带来源，结论留给报关行和认证机构。
 */
export function ComplianceCard({ inquiry }: { inquiry: Inquiry }) {
  const report = useMemo(
    () =>
      checkCompliance({
        countryCode: detectCountry(inquiry.rawText),
        product: inquiry.fields.product?.value ?? "",
        rawText: inquiry.rawText,
        requested: inquiry.fields.compliance?.value ?? [],
      }),
    [inquiry],
  );

  const grouped = SIDES.map((side) => ({
    side,
    items: report.findings.filter((item) => item.side === side),
  })).filter((group) => group.items.length > 0);

  return (
    <section className="surface-card compliance">
      <header className="card-head">
        <h3>
          合规体检 <small>{report.marketName}</small>
        </h3>
        <span className={`xbadge ${report.summary.missing > 0 ? "fallback" : "offline"}`}>
          <i className="xdot" />
          {report.summary.missing} 项待办 · {report.summary.check} 项待确认 ·{" "}
          {report.summary.covered} 项已具备
        </span>
      </header>

      {grouped.length === 0 ? (
        <p className="hint">还没有识别到目的国，先从第一步补上客户在哪个市场。</p>
      ) : (
        grouped.map((group) => (
          <div className="cg-group" key={group.side}>
            <h4>{SIDE_LABELS[group.side]}</h4>
            <ul className="cg-list">
              {group.items.map((item) => (
                <Finding key={item.id} finding={item} />
              ))}
            </ul>
          </div>
        ))
      )}

      <p className="compliance-note">{report.note}</p>
    </section>
  );
}

function Finding({ finding }: { finding: ComplianceFinding }) {
  return (
    <li className={`cg-item ${finding.status}`}>
      <span className="cg-mark" aria-hidden="true">
        {MARKS[finding.status]}
      </span>
      <div className="cg-body">
        <b>
          {finding.title}
          <span className="cg-status">{STATUS_TEXT[finding.status]}</span>
        </b>
        <p>{finding.detail}</p>
        <small>
          来源：
          {finding.source.url ? (
            <a href={finding.source.url} target="_blank" rel="noreferrer">
              {finding.source.name}
            </a>
          ) : (
            finding.source.name
          )}
        </small>
      </div>
    </li>
  );
}
