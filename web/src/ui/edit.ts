import { traced } from "../core/types";
import type { FactoryQuote, Incoterm, Inquiry, InquiryFields } from "../core/types";

/**
 * 表单层的编辑工具：把用户在输入框里的文本翻回 Traced 字段。
 * 用户亲手改过的字段一律记成 origin: user —— 不能再挂原文偏移，
 * 否则高亮会错位，那是比不给来源更糟的谎。
 */

export const FIELD_LABELS: Record<keyof InquiryFields, string> = {
  product: "品名",
  spec: "规格",
  qty: "订购数量",
  incoterm: "贸易术语",
  port: "港口",
  deadline: "交期",
  payment: "付款条件",
  compliance: "合规诉求",
};

export const FIELD_HINTS: Record<keyof InquiryFields, string> = {
  product: "客户要的产品，例如 LED panel light",
  spec: "型号、尺寸、色温，多项用顿号分隔",
  qty: "订购数量，例如 500",
  incoterm: "买家要求的贸易术语",
  port: "目的港或交货地，例如 Dubai",
  deadline: "期望交期，例如 30 天后出货",
  payment: "付款条件，例如 30% 预付",
  compliance: "认证或单证，例如 CE、RoHS",
};

const INCOTERMS: Incoterm[] = ["FOB", "CIF", "CFR", "EXW", "DDP", "unknown"];

export interface ParsedField {
  valid: boolean;
  value: InquiryFields[keyof InquiryFields];
}

/** 空字符串 = 清掉这个字段；非法数字/术语 = valid:false，界面保持原值不动。 */
export function parseInquiryInput(
  key: keyof InquiryFields,
  raw: string,
): ParsedField {
  const text = raw.trim();
  const label = FIELD_LABELS[key];
  if (!text) return { valid: true, value: null };
  if (key === "qty") {
    const n = Number(text);
    if (!Number.isFinite(n) || n <= 0) return { valid: false, value: null };
    return { valid: true, value: traced(Math.round(n), { kind: "user", field: label }) };
  }
  if (key === "spec" || key === "compliance") {
    const parts = text
      .split(/[，、,;；\n]/)
      .map((part) => part.trim())
      .filter(Boolean);
    return {
      valid: true,
      value: parts.length ? traced(parts, { kind: "user", field: label }) : null,
    };
  }
  if (key === "incoterm") {
    if (!INCOTERMS.includes(text as Incoterm)) return { valid: false, value: null };
    return { valid: true, value: traced(text as Incoterm, { kind: "user", field: label }) };
  }
  return { valid: true, value: traced(text, { kind: "user", field: label }) };
}

export interface FactoryDraft {
  unit: string;
  vat: string;
  tier: string;
  freight: string;
}

export function quoteDraft(quote: FactoryQuote | null): FactoryDraft {
  if (!quote) return { unit: "", vat: "", tier: "", freight: "" };
  return {
    unit: String(quote.unitPriceInclVat.value),
    vat: String(Number((quote.vatRate.value * 100).toFixed(2))),
    tier: quote.tierQty ? String(quote.tierQty.value) : "",
    freight: quote.freightNote?.value ?? "",
  };
}

/** 含税单价和增值税率是报价的硬前提，缺一个就返回 null，界面会拦住下一步。 */
export function makeFactoryQuote(
  raw: string,
  draft: FactoryDraft,
): FactoryQuote | null {
  const unit = Number(draft.unit);
  if (!Number.isFinite(unit) || unit <= 0) return null;
  const vat = parseVat(draft.vat);
  if (vat === null || vat < 0 || vat >= 1) return null;
  const tier = Number(draft.tier);
  const tierQty =
    draft.tier.trim() && Number.isFinite(tier) && tier > 0
      ? traced(Math.round(tier), { kind: "user", field: "工厂起订量" })
      : null;
  const freight = draft.freight.trim();
  return {
    rawText: raw,
    unitPriceInclVat: traced(unit, { kind: "user", field: "工厂含税出厂价" }, "high"),
    vatRate: traced(vat, { kind: "user", field: "增值税率" }, "high"),
    tierQty,
    freightNote: freight
      ? traced(freight, { kind: "user", field: "工厂运费说明" })
      : null,
    currency: "CNY",
  };
}

/** 接受 13、13%、0.13 三种写法，统一成小数。 */
function parseVat(text: string): number | null {
  const t = text.trim().replace(/[%％]/g, "");
  if (!t) return null;
  const n = Number(t);
  if (!Number.isFinite(n)) return null;
  return n >= 1 ? n / 100 : n;
}
