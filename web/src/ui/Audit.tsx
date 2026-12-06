import type {
  CompanyRules,
  FactoryQuote,
  Inquiry,
  QuoteSheet,
} from "../core/types";

export function Audit({
  inquiry,
  quote,
  sheet,
  rate,
  rules,
}: {
  inquiry: Inquiry;
  quote: FactoryQuote;
  sheet: QuoteSheet;
  rate: number;
  rules: CompanyRules;
}) {
  const audit = {
    inquiry,
    factory: quote,
    companyRules: rules,
    fxCnyPerUsd: rate,
    calculations: sheet.lines,
    suggestedUnitPriceUsd: sheet.suggestedPriceUsd,
    totalUsd: sheet.totalAmountUsd,
    margin: sheet.margin,
  };
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(audit, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "报价审计-" + inquiry.id + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <details className="panel-fold">
      <summary>报价审计</summary>
      <p>单价显示两位小数。整单按未舍入单价乘以订购数量计算，最后保留两位小数。</p>
      <details><summary>查看原文、公式与来源记录</summary><pre>{JSON.stringify(audit, null, 2)}</pre></details>
      <button type="button" className="btn btn-sm" onClick={download}>导出审计记录</button>
    </details>
  );
}
