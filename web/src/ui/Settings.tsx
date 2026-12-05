import { useEffect, useState } from "react";
import type { CompanyRules } from "../core/types";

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

interface Form {
  margin: string;
  safety: string;
  cost: string;
  threshold: string;
  surcharge: string;
}

function toForm(rules: CompanyRules): Form {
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

function parseForm(form: Form): CompanyRules | string {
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

export function Settings({
  open,
  rules,
  onSave,
  onClose,
}: {
  open: boolean;
  rules: CompanyRules;
  onSave: (rules: CompanyRules) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<Form>(() => toForm(rules));
  const [text, setText] = useState(() => JSON.stringify(rules, null, 2));
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(toForm(rules));
    setText(JSON.stringify(rules, null, 2));
    setError("");
    setCopied(false);
  }, [open, rules]);

  if (!open) return null;

  const set = (key: keyof Form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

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

  function save() {
    const result = parseForm(form);
    if (typeof result === "string") {
      setError(result);
      return;
    }
    onSave(result);
    onClose();
  }

  return (
    <>
      <div className="settings-mask" onClick={onClose} />
      <aside className="settings" role="dialog" aria-label="公司规则设置">
        <header>
          <div>
            <h2>公司规则</h2>
            <p className="hint">改完保存，报价换算立刻按新规则算。</p>
          </div>
          <button className="btn" type="button" onClick={onClose}>
            关闭 ×
          </button>
        </header>

        <section>
          <h3>报价参数</h3>
          <label className="settings-field">
            <span>目标毛利率（%）</span>
            <input
              type="number"
              step="0.1"
              min="0.1"
              max="99.9"
              value={form.margin}
              onChange={(event) => set("margin", event.target.value)}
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
              onChange={(event) => set("safety", event.target.value)}
            />
          </label>
          <label className="settings-field">
            <span>出口环节费用（元/件）</span>
            <input
              type="number"
              step="0.01"
              min="0"
              value={form.cost}
              onChange={(event) => set("cost", event.target.value)}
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
              onChange={(event) => set("threshold", event.target.value)}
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
              onChange={(event) => set("surcharge", event.target.value)}
            />
          </label>
        </section>

        <section>
          <h3>导入 / 导出</h3>
          <p className="hint">
            粘贴一段公司规则 JSON，点「从 JSON 导入」会填进上面的参数。
          </p>
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            spellCheck={false}
          />
          <div className="row-actions">
            <button className="btn" type="button" onClick={importJson}>
              从 JSON 导入
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(JSON.stringify(rules, null, 2));
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1600);
              }}
            >
              {copied ? "已复制 ✓" : "复制当前 JSON"}
            </button>
          </div>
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
