import { useState } from "react";
import type { CompanyRules } from "../core/types";
import {
  CompanyRuleFields,
  parseForm,
  toForm,
  type RuleForm,
} from "../ui/Settings";

export interface Conditions {
  fxRate: string;
  variant: "hk" | "sz";
}

export function StepConditions({
  value,
  rules,
  onChange,
  onRulesChange,
  onNext,
  onBack,
}: {
  value: Conditions;
  rules: CompanyRules;
  onChange: (value: Conditions) => void;
  onRulesChange: (rules: CompanyRules) => void;
  onNext: () => void;
  onBack: () => void;
}) {
  const rate = Number(value.fxRate);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<RuleForm>(() => toForm(rules));
  const [error, setError] = useState("");

  function startEdit() {
    setForm(toForm(rules));
    setError("");
    setEditing(true);
  }

  function apply() {
    const next = parseForm(form);
    if (typeof next === "string") {
      setError(next);
      return;
    }
    onRulesChange(next);
    setEditing(false);
    setError("");
  }

  const set = (key: keyof RuleForm, next: string) =>
    setForm((current) => ({ ...current, [key]: next }));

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
      </div>

      <div className="rules-head">
        <p className="hint">公司内规已经内置，默认不用动：</p>
        {!editing && (
          <button className="btn btn-sm" type="button" onClick={startEdit}>
            编辑
          </button>
        )}
      </div>

      {editing ? (
        <div className="rules-edit">
          <CompanyRuleFields form={form} onChange={set} />
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
          <div className="row-actions">
            <button className="btn btn-sm" type="button" onClick={() => setEditing(false)}>
              取消
            </button>
            <button className="btn btn-sm btn-primary" type="button" onClick={apply}>
              应用并重算
            </button>
          </div>
        </div>
      ) : (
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
      )}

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
