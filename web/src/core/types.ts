/**
 * 全项目的数据契约。这是三人并行开发的地基 —— 先锁死这里，之后各写各的互不阻塞。
 *
 * 铁律：任何对外展示的数字都必须是 Traced<T>。
 * 没有 origin 的数在 UI 层渲染不出来（见 ui/traced.tsx 的断言）。
 * 这条不是洁癖：外贸报价错一位数就是真金白银，产品必须能回答"这个数哪来的"。
 */

export type Origin =
  | { kind: 'source'; docId: string; start: number; end: number } // 来自原文，可高亮回溯
  | { kind: 'rule'; ruleId: string }                              // 来自规则库
  | { kind: 'user'; field: string }                               // 用户手填
  | { kind: 'model'; note: string }                               // 模型推断/假设
  | { kind: 'none' };                                             // 无来源 → UI 必须标红

export type Confidence = 'high' | 'medium' | 'low';

export interface Traced<T> {
  value: T;
  origin: Origin;
  confidence: Confidence;
  /** true = 界面上必须出现"需人工确认"标记 */
  needsHumanCheck: boolean;
}

export const traced = <T>(
  value: T,
  origin: Origin,
  confidence: Confidence = 'medium',
  needsHumanCheck = false,
): Traced<T> => ({ value, origin, confidence, needsHumanCheck });

/** 无来源的占位值。UI 必须把它渲染成醒目的未确认态。 */
export const untraced = <T>(value: T): Traced<T> =>
  traced(value, { kind: 'none' }, 'low', true);

// ───────────────────────────── 询盘 ─────────────────────────────

export type Incoterm = 'FOB' | 'CIF' | 'CFR' | 'EXW' | 'DDP' | 'unknown';

export interface InquiryFields {
  product: Traced<string> | null;
  spec: Traced<string[]> | null;
  qty: Traced<number> | null;
  incoterm: Traced<Incoterm> | null;
  port: Traced<string> | null;
  deadline: Traced<string> | null;
  payment: Traced<string> | null;
  compliance: Traced<string[]> | null;
}

/** 询盘语言。买家可能用母语发询盘，规则层先认得出是哪一门，再决定要不要人工复核。 */
export type InquiryLang = 'en' | 'zh' | 'mixed' | 'vi' | 'es' | 'ar' | 'other';

export interface Inquiry {
  id: string;
  rawText: string;
  lang: InquiryLang;
  fields: InquiryFields;
  /** 系统判定的缺失项 —— 这是"我们敢说不知道"的地方 */
  missing: MissingField[];
  createdAt: string;
}

export interface MissingField {
  field: keyof InquiryFields | 'balance' | 'packing' | 'inspection';
  label: string;
  why: string;
  suggestedQuestion: string;
}

// ───────────────────────────── 工厂报价 ─────────────────────────────

export interface FactoryQuote {
  rawText: string;
  /** 含税出厂单价 */
  unitPriceInclVat: Traced<number>;
  vatRate: Traced<number>;
  tierQty: Traced<number> | null;
  freightNote: Traced<string> | null;
  currency: 'CNY';
}

/** 公司自己的报价规矩（老板 Excel 里那几条） */
export interface CompanyRules {
  targetGrossMargin: number;  // 毛利率（相对售价），0.18 = 18%
  fxSafetyMargin: number;     // 汇率安全垫，0.015 = 按 1.5% 不利方向折算
  smallOrderSurcharge: { threshold: number; rate: number } | null;
  /** 出口环节按只分摊的费用（内陆拖车+报关+港杂），CNY/只 */
  exportCostPerUnit: number;
}

// ───────────────────────────── 换算单 ─────────────────────────────

export type QuoteStep =
  | 'strip-vat'        // 剥离增值税
  | 'export-cost'      // 分摊出口费用
  | 'fx'               // 换汇
  | 'margin'           // 加毛利
  | 'surcharge';       // 小单附加

export interface QuoteLine {
  step: QuoteStep;
  label: string;
  /** 人类可读公式，直接渲染在界面右侧 */
  formula: string;
  value: number;
  unit: 'CNY' | 'USD' | 'CNY/USD';
  per: 'unit' | 'total';
  traced: Traced<number>;
}

export interface QuoteSheet {
  lines: QuoteLine[];
  costUsdPerUnit: Traced<number>;
  suggestedPriceUsd: Traced<number>;
  totalAmountUsd: Traced<number>;
  margin: {
    target: number;
    actual: Traced<number>;
    pass: boolean;
    /** 口径说明，必须显示在界面上 —— 毛利率有两种算法，含糊会死人 */
    basis: string;
  };
  qty: number;
}

// ───────────────────────────── 规则库 ─────────────────────────────

export type RuleCategory = 'tax' | 'incoterm' | 'certification' | 'origin' | 'fx' | 'commercial';

export interface Rule {
  id: string;
  category: RuleCategory;
  title: string;
  /** 规则正文（人话，不含数字断言除非有把握） */
  statement: string;
  appliesTo: {
    incoterm?: Incoterm[];
    country?: string[];
    productKeyword?: string[];
    always?: boolean;
  };
  source: {
    name: string;
    url?: string;
    /** 规则生效起始. 空串表示需人工核实 */
    effectiveFrom: string;
    retrievedAt: string;
  };
  confidence: Confidence;
  /** 默认 true：一律提示人工确认，宁可烦不可错 */
  requiresConfirmation: boolean;
  /** 该找谁核 */
  askWho?: string;
}

export type RuleCheck =
  | { status: 'ok'; rule: Rule }
  | { status: 'needs-confirm'; rule: Rule; note: string }
  | { status: 'not-covered'; topic: string; note: string };

// ───────────────────────────── 草稿 ─────────────────────────────

export type AnnotationKind = 'cultural' | 'compliance' | 'evidence';

export interface Annotation {
  /** 挂在草稿的哪一段（按句子索引） */
  anchor: number;
  kind: AnnotationKind;
  text: string;
  /** 仅 evidence 类有：知乎来源 */
  citation?: { title: string; author: string; url: string; votes: number };
}

export interface Draft {
  zh: { text: string; annotations: Annotation[] };
  en: { text: string; annotations: Annotation[] };
  /** 'hk' = 港版商务函格式, 'sz' = 深版更直接 */
  variant: 'hk' | 'sz';
}
