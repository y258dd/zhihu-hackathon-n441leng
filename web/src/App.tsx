import { useState } from "react";
import type { CompanyRules, FactoryQuote, Inquiry, Rule } from "./core/types";
import { DEMO_COMPANY_RULES, DEMO_FX_RATE } from "./data/samples";
import { StepConditions, type Conditions } from "./steps/StepConditions";
import { StepFactory } from "./steps/StepFactory";
import { StepInquiry } from "./steps/StepInquiry";
import { StepPreview } from "./steps/StepPreview";
import {
  DEFAULT_RISK_RULES,
  parseRiskRules,
  parseRules,
  Settings,
} from "./ui/Settings";
import { Stepper, type Step } from "./ui/Stepper";
import { TracePanel, type Selection } from "./ui/Trace";

const STORAGE_KEY = "crosscraft.companyRules.v1";
const RISK_KEY = "crosscraft.riskRules.v1";

function loadCompanyRules(): CompanyRules {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEMO_COMPANY_RULES;
    return parseRules(JSON.parse(raw)) ?? DEMO_COMPANY_RULES;
  } catch {
    return DEMO_COMPANY_RULES;
  }
}

function loadRiskState(): { rules: Rule[]; disabled: string[] } {
  try {
    const raw = window.localStorage.getItem(RISK_KEY);
    if (!raw) return { rules: DEFAULT_RISK_RULES, disabled: [] };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const rules = parseRiskRules(parsed.rules) ?? DEFAULT_RISK_RULES;
    const disabled = Array.isArray(parsed.disabled)
      ? parsed.disabled.filter((item): item is string => typeof item === "string")
      : [];
    return { rules, disabled };
  } catch {
    return { rules: DEFAULT_RISK_RULES, disabled: [] };
  }
}

export default function App() {
  const [step, setStep] = useState<Step>(1);
  const [reached, setReached] = useState<Step>(1);
  const [buyerRaw, setBuyerRaw] = useState("");
  const [inquiry, setInquiry] = useState<Inquiry | null>(null);
  const [inquiryNotice, setInquiryNotice] = useState("");
  const [factoryRaw, setFactoryRaw] = useState("");
  const [factory, setFactory] = useState<FactoryQuote | null>(null);
  const [factoryNotice, setFactoryNotice] = useState("");
  const [conditions, setConditions] = useState<Conditions>({
    fxRate: String(DEMO_FX_RATE.value),
    variant: "hk",
  });
  const [selection, setSelection] = useState<Selection | null>(null);
  const [error, setError] = useState("");
  const [companyRules, setCompanyRules] = useState<CompanyRules>(loadCompanyRules);
  const [riskState, setRiskState] = useState(loadRiskState);
  const [settingsOpen, setSettingsOpen] = useState(false);

  function saveSettings(
    company: CompanyRules,
    riskRules: Rule[],
    disabled: string[],
  ) {
    setCompanyRules(company);
    setRiskState({ rules: riskRules, disabled });
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(company));
      window.localStorage.setItem(
        RISK_KEY,
        JSON.stringify({ rules: riskRules, disabled }),
      );
    } catch {
      // 浏览器不让存就只在本次会话生效
    }
  }

  function go(target: Step) {
    setStep(target);
    setReached((current) => (target > current ? target : current));
    setError("");
  }

  function handleInquiry(next: Inquiry, notice: string) {
    setInquiry(next);
    setInquiryNotice(notice);
    setError("");
  }

  function handleFactory(next: FactoryQuote | null, notice: string) {
    setFactory(next);
    setFactoryNotice(notice);
    setError("");
  }

  const activeRiskRules = riskState.rules.filter(
    (rule) => !riskState.disabled.includes(rule.id),
  );

  const done: Record<Step, boolean> = {
    1: Boolean(inquiry),
    2: Boolean(factory),
    3: Number(conditions.fxRate) > 0,
    4: false,
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          跨制通 <span>CrossCraft</span>
        </div>
        <div className="topbar-note">工厂含税价 → 买家能签的美元报价</div>
        <button
          className="btn topbar-settings"
          type="button"
          onClick={() => setSettingsOpen(true)}
        >
          公司规则
        </button>
      </header>

      <main className="page">
        <div className="page-head">
          <h1>算一份能发出去的报价单</h1>
          <p>
            四步：粘客户询盘、对工厂价、定汇率、出单据。每一步写清楚了要填什么，错了当场能改。
          </p>
        </div>

        <Stepper current={step} reached={reached} done={done} onJump={go} />

        {error && (
          <p className="alert top-alert" role="alert">
            {error}
          </p>
        )}

        {step === 1 && (
          <StepInquiry
            raw={buyerRaw}
            onRaw={setBuyerRaw}
            inquiry={inquiry}
            notice={inquiryNotice}
            onResult={handleInquiry}
            onNext={() => go(2)}
            onInspect={setSelection}
            onError={setError}
          />
        )}

        {step === 2 && (
          <StepFactory
            raw={factoryRaw}
            onRaw={setFactoryRaw}
            quote={factory}
            notice={factoryNotice}
            onResult={handleFactory}
            onQuote={setFactory}
            onNext={() => go(3)}
            onBack={() => go(1)}
            onError={setError}
          />
        )}

        {step === 3 && (
          <StepConditions
            value={conditions}
            rules={companyRules}
            onChange={setConditions}
            onNext={() => go(4)}
            onBack={() => go(2)}
          />
        )}

        {step === 4 && (
          <StepPreview
            inquiry={inquiry}
            quote={factory}
            rules={companyRules}
            rulebook={activeRiskRules}
            conditions={conditions}
            onJump={go}
            onInspect={setSelection}
          />
        )}
      </main>

      {selection && (
        <TracePanel
          selection={selection}
          inquiryId={inquiry?.id ?? "buyer"}
          inquiry={buyerRaw}
          factory={factoryRaw}
          close={() => setSelection(null)}
        />
      )}

      <Settings
        open={settingsOpen}
        company={companyRules}
        riskRules={riskState.rules}
        disabled={riskState.disabled}
        onSave={saveSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
