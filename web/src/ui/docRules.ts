import type { Incoterm, Rule, RuleCategory } from "../core/types";

/**
 * 把一份公司规则文档切成规则条目。
 * 只做启发式切分 + 粗分类，不承诺理解条款语义——
 * 每条都标 requiresConfirmation，让人逐条过一遍。
 */

const CATEGORIES: [RuleCategory, string[]][] = [
  ["tax", ["增值税", "退税", "税率", "发票", "关税", "价税", "税点", "税号"]],
  ["incoterm", ["FOB", "CIF", "CFR", "EXW", "DDP", "贸易术语", "装运港", "目的港", "运费", "保险", "交货"]],
  ["certification", ["认证", "CE", "RoHS", "UL", "FDA", "检测", "证书", "合格", "标准"]],
  ["origin", ["原产地", "产地证", "FORM", "自贸"]],
  ["fx", ["汇率", "结汇", "美元", "币种", "锁汇", "汇款"]],
];

const INCOTERMS: Incoterm[] = ["FOB", "CIF", "CFR", "EXW", "DDP"];

const NUMBERED = /^(?:[（(]?\d+[)）.、]|[一二三四五六七八九十]+[、.]|[-*•·]\s)/;

/** 按空行、编号行、Markdown 标题切段，丢掉太短的碎片。 */
export function splitDocument(text: string): string[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const chunks: string[] = [];
  let buffer: string[] = [];

  function flush() {
    const joined = buffer.join(" ").replace(/\s+/g, " ").trim();
    if (joined) chunks.push(joined);
    buffer = [];
  }

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flush();
      continue;
    }
    if (/^#{1,6}\s/.test(trimmed)) {
      flush();
      continue;
    }
    if (NUMBERED.test(trimmed)) flush();
    buffer.push(trimmed);
  }
  flush();

  return chunks.filter(
    (chunk) =>
      chunk.length >= 8 && chunk.length <= 800 && /[\u4e00-\u9fa5A-Za-z]/.test(chunk),
  );
}

function firstSentence(text: string): string {
  const match = text.match(/^(.{4,36}?)[。；！？.!?;]/);
  if (match) return match[1];
  return text.length > 34 ? `${text.slice(0, 34)}…` : text;
}

function categoryOf(text: string): RuleCategory {
  let best: RuleCategory = "commercial";
  let bestScore = 0;
  for (const [category, words] of CATEGORIES) {
    const score = words.filter((word) => text.includes(word)).length;
    if (score > bestScore) {
      best = category;
      bestScore = score;
    }
  }
  return best;
}

function hash(text: string): string {
  let value = 0;
  for (let index = 0; index < text.length; index += 1) {
    value = (value * 31 + text.charCodeAt(index)) >>> 0;
  }
  return value.toString(36);
}

export function rulesFromDocument(text: string): Rule[] {
  const seen = new Set<string>();
  const today = new Date().toISOString().slice(0, 10);
  const rules: Rule[] = [];

  for (const chunk of splitDocument(text)) {
    const key = chunk.slice(0, 60);
    if (seen.has(key)) continue;
    seen.add(key);

    const incoterms = INCOTERMS.filter((incoterm) => chunk.includes(incoterm));
    rules.push({
      id: `doc.${hash(chunk)}`,
      category: categoryOf(chunk),
      title: firstSentence(chunk),
      statement: chunk,
      appliesTo: incoterms.length > 0 ? { incoterm: incoterms } : { always: true },
      source: { name: "公司文档导入", effectiveFrom: "", retrievedAt: today },
      confidence: "medium",
      requiresConfirmation: true,
    });
  }

  return rules;
}
