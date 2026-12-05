import { useState } from "react";
import { scenarioPrice } from "../core/quote";
import { traced, type CompanyRules, type FactoryQuote } from "../core/types";
import { Value, type Inspect } from "./Trace";

export const money = (n: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export function Scenario({
  quote,
  rules,
  qty,
  rate,
  inspect,
}: {
  quote: FactoryQuote;
  rules: CompanyRules;
  qty: number;
  rate: number;
  inspect: Inspect;
}) {
  const [count, setCount] = useState(qty);
  const [fx, setFx] = useState(rate);
  const [margin, setMargin] = useState(
    Math.round(rules.targetGrossMargin * 100),
  );
  const result = scenarioPrice(quote, rules, fx, count, margin / 100);
  const note =
    "情景参数：数量 " +
    count +
    "，汇率 " +
    fx +
    "，目标毛利率 " +
    margin +
    "%。按当前工厂报价及公司规则换算。";
  return (
    <details className="scenario">
      <summary>情景测算</summary>
      <label>
        数量 <b>{count.toLocaleString()}</b>
        <input
          type="range"
          min="1"
          max={Math.max(10000, qty * 2)}
          value={count}
          onChange={(e) => setCount(+e.target.value)}
        />
      </label>
      <label>
        汇率（CNY/USD） <b>{fx.toFixed(2)}</b>
        <input
          type="range"
          min="0.01"
          max={Math.max(10, rate * 2)}
          step=".01"
          value={fx}
          onChange={(e) => setFx(+e.target.value)}
        />
      </label>
      <label>
        目标毛利率 <b>{margin}%</b>
        <input
          type="range"
          min="0"
          max="99"
          value={margin}
          onChange={(e) => setMargin(+e.target.value)}
        />
      </label>
      <p>
        测算单价{" "}
        <Value
          label="测算单价"
          item={traced(result.priceUsd, { kind: "model", note })}
          display={"$" + money(result.priceUsd)}
          inspect={inspect}
        />{" "}
        · 整单{" "}
        <Value
          label="测算整单"
          item={traced(result.totalUsd, { kind: "model", note })}
          display={"$" + money(result.totalUsd)}
          inspect={inspect}
        />
      </p>
      {quote.tierQty && count < quote.tierQty.value && (
        <p className="warning">
          低于工厂阶梯数量，此测算沿用原单价，请向工厂重新询价。
        </p>
      )}
    </details>
  );
}
