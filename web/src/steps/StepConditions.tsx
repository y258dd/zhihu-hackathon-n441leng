import { DEMO_COMPANY_RULES } from "../data/samples";

export interface Conditions {
  fxRate: string;
  variant: "hk" | "sz";
}

const rules = DEMO_COMPANY_RULES;

export function StepConditions({
  value,
  onChange,
  onNext,
  onBack,
}: {
  value: Conditions;
  onChange: (value: Conditions) => void;
  onNext: () => void;
  onBack: () => void;
}) {
  const rate = Number(value.fxRate);
  return (
    <section className="step">
      <div className="field-rows">
        <label className="field-row">
          <span>报价汇率（CNY / USD）</span>
          <input
            type="number"
            step="0.01"
            min="0.01"
            value={value.fxRate}
            onChange={(event) => onChange({ ...value, fxRate: event.target.value })}
          />
          <span className="src">行情中间价</span>
        </label>
        <label className="field-row">
          <span>回复语气</span>
          <select
            value={value.variant}
            onChange={(event) =>
              onChange({ ...value, variant: event.target.value as "hk" | "sz" })
            }
          >
            <option value="hk">港版 · 正式商务</option>
            <option value="sz">深版 · 直接简洁</option>
          </select>
          <span className="src">可改</span>
        </label>
      </div>

      <p className="hint">公司内规已经内置，默认不用动：</p>
      <dl className="rules-read">
        <div>
          <dt>目标毛利率</dt>
          <dd>{(rules.targetGrossMargin * 100).toFixed(0)}%（按售价倒扣）</dd>
        </div>
        <div>
          <dt>汇率安全垫</dt>
          <dd>{(rules.fxSafetyMargin * 100).toFixed(1)}%</dd>
        </div>
        <div>
          <dt>出口环节费用</dt>
          <dd>¥{rules.exportCostPerUnit}/件</dd>
        </div>
        <div>
          <dt>小单附加</dt>
          <dd>
            低于 {rules.smallOrderSurcharge?.threshold ?? 0} 件加收{" "}
            {((rules.smallOrderSurcharge?.rate ?? 0) * 100).toFixed(0)}%
          </dd>
        </div>
      </dl>

      <footer className="step-nav">
        <button className="btn" type="button" onClick={onBack}>
          ← 上一步
        </button>
        <button
          className="btn btn-primary"
          type="button"
          disabled={!(rate > 0)}
          onClick={onNext}
        >
          下一步：预览报价单 →
        </button>
      </footer>
    </section>
  );
}
