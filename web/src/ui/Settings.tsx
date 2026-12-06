import { useEffect, useState } from "react";
import type { CompanyRules, Rule, RuleCategory } from "../core/types";
import defaultRulebook from "../rules/rules.json";
import { DocToRules } from "./DocToRules";

export const DEFAULT_RISK_RULES = defaultRulebook as Rule[];

const CATEGORY_LABELS: Record<RuleCategory, string> = {
  tax: "税",
  incoterm: "贸易术语",
  certification: "认证",
  origin: "原产地",
  fx: "汇率",
  commercial: "商务",
};
const CONFIDENCE_LABELS = { high: "高置信", medium: "中置信", low: "低置信" } as const;
const CATEGORIES = Object.keys(CATEGORY_LABELS) as RuleCategory[];

/** 校验一份 JSON 是不是可用的公司规则；返回 null 表示不能用。 */
export function parseRules(input: unknown): CompanyRules | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const obj = input as Record<string, unknown>;
  const num = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) ? value : null;
  const margin = num(obj.targetGrossMargin);
  const safety = num(obj.fxSafetyMargin);
  const cost = num(obj.exportCostPerUnit);
  if (margin === null || safety === null || cost === null) return null;
  if (margin <= 0 || margin >= 1 || safety < 0 || safety >= 1 || cost < 0) {
    return null;
  }
  let surcharge: CompanyRules["smallOrderSurcharge"] = null;
  const raw = obj.smallOrderSurcharge;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const item = raw as Record<string, unknown>;
    const threshold = num(item.threshold);
    const rate = num(item.rate);
    if (
      threshold !== null &&
      rate !== null &&
      threshold >= 0 &&
      rate >= 0 &&
      rate < 1
    ) {
      surcharge = { threshold, rate };
    }
  }
  return {
    targetGrossMargin: margin,
    fxSafetyMargin: safety,
    smallOrderSurcharge: surcharge,
    exportCostPerUnit: cost,
  };
}

/** 校验并清洗一批风险规则；缺 id/title/statement 的条目直接判失败。 */
export function parseRiskRules(input: unknown): Rule[] | null {
  if (!Array.isArray(input)) return null;
  const seen = new Set<string>();
  const rules: Rule[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const raw = item as Record<string, unknown>;
    const id = typeof raw.id === "string" ? raw.id.trim() : "";
    const title = typeof raw.title === "string" ? raw.title.trim() : "";
    const statement = typeof raw.statement === "string" ? raw.statement.trim() : "";
    if (!id || !title || !statement || seen.has(id)) continue;
    seen.add(id);
    const category = CATEGORIES.includes(raw.category as RuleCategory)
      ? (raw.category as RuleCategory)
      : "commercial";
    const source =
      raw.source && typeof raw.source === "object"
        ? (raw.source as Rule["source"])
        : { name: "", effectiveFrom: "", retrievedAt: "" };
    rules.push({
      id,
      category,
      title,
      statement,
      appliesTo:
        raw.appliesTo && typeof raw.appliesTo === "object"
          ? (raw.appliesTo as Rule["appliesTo"])
          : { always: true },
      source: {
        name: source.name || "用户导入规则",
        url: source.url,
        effectiveFrom: source.effectiveFrom || "",
        retrievedAt: source.retrievedAt || "",
      },
      confidence:
        raw.confidence === "high" || raw.confidence === "low"
          ? raw.confidence
          : "medium",
      requiresConfirmation:
        typeof raw.requiresConfirmation === "boolean"
          ? raw.requiresConfirmation
          : true,
      askWho: typeof raw.askWho === "string" ? raw.askWho : undefined,
    });
  }
  return rules.length ? rules : null;
}

export interface RuleForm {
  margin: string;
  safety: string;
  cost: string;
  threshold: string;
  surcharge: string;
}

export function toForm(rules: CompanyRules): RuleForm {
  return {
    margin: String(Number((rules.targetGrossMargin * 100).toFixed(2))),
    safety: String(Number((rules.fxSafetyMargin * 100).toFixed(2))),
    cost: String(rules.exportCostPerUnit),
    threshold: rules.smallOrderSurcharge
      ? String(rules.smallOrderSurcharge.threshold)
      : "",
    surcharge: rules.smallOrderSurcharge
      ? String(Number((rules.smallOrderSurcharge.rate * 100).toFixed(2)))
      : "",
  };
}

export function parseForm(form: RuleForm): CompanyRules | string {
  const margin = Number(form.margin);
  const safety = Number(form.safety);
  const cost = Number(form.cost);
  if (!(margin > 0 && margin < 100)) return "目标毛利率要落在 0 到 100% 之间。";
  if (!(safety >= 0 && safety < 100)) return "汇率安全垫要落在 0 到 100% 之间。";
  if (!(cost >= 0)) return "出口环节费用不能是负数。";
  const threshold = form.threshold.trim();
  const rate = form.surcharge.trim();
  let surcharge: CompanyRules["smallOrderSurcharge"] = null;
  if (threshold || rate) {
    const t = Number(threshold);
    const r = Number(rate);
    if (!(t >= 0) || !(r >= 0 && r < 100)) {
      return "小单的阈值和附加比例要么都填有效数字，要么都留空。";
    }
    surcharge = { threshold: t, rate: r / 100 };
  }
  return {
    targetGrossMargin: margin / 100,
    fxSafetyMargin: safety / 100,
    smallOrderSurcharge: surcharge,
    exportCostPerUnit: cost,
  };
}

/** 报价参数表单：设置抽屉和第 3 步「换算条件」共用同一套字段和校验。 */
export function CompanyRuleFields({
  form,
  onChange,
}: {
  form: RuleForm;
  onChange: (key: keyof RuleForm, value: string) => void;
}) {
  return (
    <>
      <label className="settings-field">
        <span>目标毛利率（%）</span>
        <input
          type="number"
          step="0.1"
          min="0.1"
          max="99.9"
          value={form.margin}
          onChange={(event) => onChange("margin", event.target.value)}
        />
      </label>
      <label className="settings-field">
        <span>汇率安全垫（%）</span>
        <input
          type="number"
          step="0.1"
          min="0"
          max="99"
          value={form.safety}
          onChange={(event) => onChange("safety", event.target.value)}
        />
      </label>
      <label className="settings-field">
        <span>出口环节费用（元/件）</span>
        <input
          type="number"
          step="0.01"
          min="0"
          value={form.cost}
          onChange={(event) => onChange("cost", event.target.value)}
        />
      </label>
      <label className="settings-field">
        <span>小单阈值（件，可空）</span>
        <input
          type="number"
          step="1"
          min="0"
          placeholder="低于这个数量加收"
          value={form.threshold}
          onChange={(event) => onChange("threshold", event.target.value)}
        />
      </label>
      <label className="settings-field">
        <span>小单附加（%，可空）</span>
        <input
          type="number"
          step="0.1"
          min="0"
          max="99"
          placeholder="空着表示不加收"
          value={form.surcharge}
          onChange={(event) => onChange("surcharge", event.target.value)}
        />
      </label>
    </>
  );
}

export function Settings({
  open,
  company,
  riskRules,
  disabled,
  onSave,
  onClose,
}: {
  open: boolean;
  company: CompanyRules;
  riskRules: Rule[];
  disabled: string[];
  onSave: (company: CompanyRules, riskRules: Rule[], disabled: string[]) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<RuleForm>(() => toForm(company));
  const [text, setText] = useState(() => JSON.stringify(company, null, 2));
  const [riskText, setRiskText] = useState(() =>
    JSON.stringify(riskRules, null, 2),
  );
  const [rules, setRules] = useState<Rule[]>(riskRules);
  const [off, setOff] = useState<string[]>(disabled);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(toForm(company));
    setText(JSON.stringify(company, null, 2));
    setRules(riskRules);
    setOff(disabled);
    setRiskText(JSON.stringify(riskRules, null, 2));
    setError("");
    setCopied(false);
  }, [open, company, riskRules, disabled]);

  if (!open) return null;

  const set = (key: keyof RuleForm, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  function toggle(id: string, enabled: boolean) {
    setOff((current) =>
      enabled ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  function importJson() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      setError("JSON 格式不对，检查一下括号和引号。");
      return;
    }
    const next = parseRules(parsed);
    if (!next) {
      setError("JSON 里缺少 targetGrossMargin、fxSafetyMargin、exportCostPerUnit 这些数字，或者数值越界了。");
      return;
    }
    setForm(toForm(next));
    setText(JSON.stringify(next, null, 2));
    setError("");
  }

  function importRiskJson() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(riskText);
    } catch {
      setError("风险规则 JSON 格式不对，检查一下括号和引号。");
      return;
    }
    const next = parseRiskRules(parsed);
    if (!next) {
      setError("风险规则要是一个数组，每条至少带 id、title、statement。");
      return;
    }
    setRules(next);
    setOff([]);
    setRiskText(JSON.stringify(next, null, 2));
    setError("");
  }

  function resetRisk() {
    setRules(DEFAULT_RISK_RULES);
    setOff([]);
    setRiskText(JSON.stringify(DEFAULT_RISK_RULES, null, 2));
    setError("");
  }

  function save() {
    const result = parseForm(form);
    if (typeof result === "string") {
      setError(result);
      return;
    }
    onSave(result, rules, off);
    onClose();
  }

  return (
    <>
      <div className="settings-mask" onClick={onClose} />
      <aside className="settings" role="dialog" aria-label="公司规则设置">
        <header>
          <div>
            <h2>公司规则</h2>
            <p className="hint">改完保存，报价换算和发货前核对立刻按新规则走。</p>
          </div>
          <button className="drawer-close" type="button" aria-label="关闭设置" onClick={onClose}>
            ×
          </button>
        </header>

                <section>
          <h3>报价参数</h3>
          <CompanyRuleFields form={form} onChange={set} />
          <div className="row-actions">
            <button
              className="btn"
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(JSON.stringify(company, null, 2));
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1600);
              }}
            >
              {copied ? "已复制 ✓" : "复制当前参数 JSON"}
            </button>
          </div>
          <details>
            <summary>批量导入参数（JSON）</summary>
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              spellCheck={false}
            />
            <div className="row-actions">
              <button className="btn" type="button" onClick={importJson}>
                从 JSON 导入
              </button>
            </div>
          </details>
        </section>

        <section>
          <h3>风险规则</h3>
          <p className="hint">
            第 4 步「发货前核对」按这些规则查。取消勾选的条目不参与核对，导入的规则同样可以逐条停用。
          </p>
          <ul className="rule-list">
            {rules.map((rule) => (
              <li key={rule.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={!off.includes(rule.id)}
                    onChange={(event) => toggle(rule.id, event.target.checked)}
                  />
                  <span>
                    {rule.title}
                    <small className="cat">
                      {CATEGORY_LABELS[rule.category]} · {CONFIDENCE_LABELS[rule.confidence]}
                    </small>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <details>
            <summary>批量导入风险规则（JSON）</summary>
            <textarea
              value={riskText}
              onChange={(event) => setRiskText(event.target.value)}
              spellCheck={false}
            />
            <div className="row-actions">
              <button className="btn" type="button" onClick={importRiskJson}>
                从 JSON 导入
              </button>
              <button className="btn" type="button" onClick={resetRisk}>
                恢复默认规则
              </button>
            </div>
          </details>

          <DocToRules
            onImport={(incoming) => {
              setRules((current) => [
                ...incoming.filter(
                  (rule) => !current.some((item) => item.id === rule.id),
                ),
                ...current,
              ]);
              setOff((current) =>
                current.filter((id) => !incoming.some((rule) => rule.id === id)),
              );
              setRiskText("");
            }}
          />
        </section>

        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}

        <footer>
          <button className="btn" type="button" onClick={onClose}>
            取消
          </button>
          <button className="btn btn-primary" type="button" onClick={save}>
            保存并应用
          </button>
        </footer>
      </aside>
    </>
  );
}
