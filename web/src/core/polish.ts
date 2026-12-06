/**
 * 回复草稿的模型润色�? *
 * 原则：草稿里的金额、数量、术语、承诺全部来自计算引擎和规则库，
 * 模型只能改语气和连接，不能动数字。润色结果回来先做数字校验，
 * 校验不过就整段丢弃，保留模板版�? */
import { apiUrl } from "./apiBase.ts";

export const POLISH_PROMPT = `You rewrite business reply drafts for a Hong Kong trading company.
You will receive JSON with "en" (English draft) and "zh" (Chinese draft).
Rewrite both to sound natural, professional and warm, but obey these rules strictly:

1. Preserve EVERY number exactly: do not round, convert, add, remove or reformat digits,
   decimals, percentages, thousands separators, dates, durations, quantities or prices.
2. Preserve every trade term verbatim: Incoterms (FOB, CIF, CFR, EXW, DDP), currencies (USD, CNY),
   units (pcs, sets, kg, CBM), certificate names (CE, RoHS, UL), payment terms and lead times.
3. Do not invent facts, prices, discounts, certifications, guarantees or delivery promises.
4. Keep every sentence's meaning; only improve tone, flow and professionalism.
5. Keep "en" English and "zh" Chinese. Do not merge or swap them.

Return one JSON object: {"en": "...", "zh": "..."}. No markdown fences, no commentary.`;

/** 把文本里的数字抽出来（千分位归一，排序后用于多集比较）�?*/
export function numberTokens(text: string): string[] {
  const normalized = text.replace(/(\d),(\d{3})/g, "$1$2");
  return (normalized.match(/\d+(?:\.\d+)?/g) ?? []).sort();
}

/** 润色前后数字集合必须完全一致：不能多、不能少、不能改写法�?*/
export function numbersPreserved(before: string, after: string): boolean {
  const a = numberTokens(before);
  const b = numberTokens(after);
  return a.length === b.length && a.every((token, index) => token === b[index]);
}

export interface PolishedDraft {
  en: string;
  zh: string;
}

export async function polishDraft(zh: string, en: string): Promise<PolishedDraft> {
  const response = await fetch(apiUrl("/api/polish"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: POLISH_PROMPT, zh, en }),
  });
  if (!response.ok) {
    throw new Error(`润色服务 ${response.status}`);
  }
  const payload: unknown = await response.json();
  if (
    typeof payload !== "object" || payload === null ||
    typeof (payload as Record<string, unknown>).en !== "string" ||
    typeof (payload as Record<string, unknown>).zh !== "string"
  ) {
    throw new Error("润色结果格式不对");
  }
  const result = payload as { en: string; zh: string };
  if (!result.en.trim() || !result.zh.trim()) throw new Error("润色结果为空");
  if (!numbersPreserved(en, result.en) || !numbersPreserved(zh, result.zh)) {
    throw new Error("润色后数字和原稿不一致，已保留模板版");
  }
  return result;
}
