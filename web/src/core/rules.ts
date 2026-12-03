/**
 * 规则引擎。
 *
 * 设计原则（写进计划书就是加分项）：
 *   1. 查得到 → 给出结论 + 来源
 *   2. 查得到但需要人工确认 → needs-confirm，并告诉他找谁
 *   3. 查不到 → not-covered。**宁可承认没覆盖，也不猜。**
 * not-covered 在 UI 里是中性的灰，不是红色的错 —— 它代表诚实。
 */
import type { Inquiry, Incoterm, Rule, RuleCheck } from './types.ts';

const COUNTRY_HINTS: Array<[RegExp, string]> = [
  [/saudi|riyadh|jeddah|ksa|沙特/i, 'SA'],
  [/uae|dubai|abu dhabi|sharjah|阿联酋|迪拜/i, 'AE'],
  [/qatar|doha|卡塔尔/i, 'QA'],
  [/kuwait|科威特/i, 'KW'],
  [/oman|muscat|阿曼/i, 'OM'],
  [/germany|deutschland|hamburg|德国/i, 'DE'],
  [/netherlands|rotterdam|荷兰/i, 'NL'],
  [/france|le havre|法国/i, 'FR'],
  [/italy|genoa|意大利/i, 'IT'],
  [/spain|valencia|西班牙/i, 'ES'],
  [/poland|gdansk|波兰/i, 'PL'],
  [/\busa\b|united states|los angeles|new york|美国/i, 'US'],
  [/brazil|santos|巴西/i, 'BR'],
  [/mexico|manzanillo|墨西哥/i, 'MX'],
  [/chile|智利/i, 'CL'],
  [/vietnam|ho chi minh|越南/i, 'VN'],
  [/thailand|bangkok|泰国/i, 'TH'],
  [/indonesia|jakarta|印尼/i, 'ID'],
  [/philippines|manila|菲律宾/i, 'PH'],
  [/malaysia|port klang|马来西亚/i, 'MY'],
  [/india|nhava sheva|印度/i, 'IN'],
  [/japan|tokyo|osaka|日本/i, 'JP'],
  [/korea|busan|韩国/i, 'KR'],
  [/australia|sydney|melbourne|澳洲|澳大利亚/i, 'AU'],
  [/nigeria|lagos|尼日利亚/i, 'NG'],
  [/south africa|durban|南非/i, 'ZA'],
];

/** 从询盘原文粗判目的国。判不出就返回 null —— 不硬猜。 */
export function detectCountry(text: string): string | null {
  for (const [re, code] of COUNTRY_HINTS) {
    if (re.test(text)) return code;
  }
  return null;
}

/** 欧盟成员国集合（规则里 country 字段用 ['EU', ...] 表达"欧盟区"） */
const EU = new Set(['DE', 'NL', 'FR', 'IT', 'ES', 'PL']);

function matches(rule: Rule, inq: Inquiry, country: string | null): boolean {
  const a = rule.appliesTo;
  if (a.always) return true;

  let hit = false;
  if (a.incoterm?.length) {
    const inc = inq.fields.incoterm?.value ?? 'unknown';
    if (a.incoterm.includes(inc as Incoterm)) hit = true;
  }
  if (a.country?.length && country) {
    const want = a.country;
    const ok = want.includes(country) || (want.includes('EU') && EU.has(country));
    if (ok) hit = true;
  }
  if (a.productKeyword?.length) {
    const text = inq.rawText.toLowerCase();
    if (a.productKeyword.some((k) => text.includes(k.toLowerCase()))) hit = true;
  }
  return hit;
}

export interface RiskReport {
  checks: RuleCheck[];
  country: string | null;
  summary: {
    ok: number;
    needsConfirm: number;
    notCovered: number;
    /** true = 存在必须先解决的阻断项 */
    blocking: boolean;
  };
}

export function checkRisks(inq: Inquiry, rules: Rule[]): RiskReport {
  const country = detectCountry(inq.rawText);
  const checks: RuleCheck[] = [];

  for (const rule of rules) {
    if (!matches(rule, inq, country)) continue;
    if (rule.requiresConfirmation) {
      checks.push({
        status: 'needs-confirm',
        rule,
        note: rule.askWho ? `需向${rule.askWho}确认` : '需人工确认',
      });
    } else {
      checks.push({ status: 'ok', rule });
    }
  }

  // 目的国没识别出来 —— 合规类判断整块失效，必须明说
  if (!country) {
    checks.push({
      status: 'not-covered',
      topic: '目的国',
      note: '询盘里没有明确的目的港或目的国，无法判断适用哪一国的准入与认证要求。补齐后才能给出合规提示。',
    });
  }

  // 规则库里没有任何一条覆盖该国时，也明说
  if (country && !rules.some((r) => r.appliesTo.country?.includes(country))) {
    checks.push({
      status: 'not-covered',
      topic: `目的国 ${country} 的准入要求`,
      note: '本规则库尚未收录该目的国的准入与认证条目。建议咨询报关行或目的国进口商，不要按通用经验推断。',
    });
  }

  const ok = checks.filter((c) => c.status === 'ok').length;
  const needsConfirm = checks.filter((c) => c.status === 'needs-confirm').length;
  const notCovered = checks.filter((c) => c.status === 'not-covered').length;

  return {
    checks,
    country,
    summary: {
      ok,
      needsConfirm,
      notCovered,
      // 阻断 = 有「需确认」的合规/税费项，或目的国不明
      blocking: needsConfirm > 0 || notCovered > 0,
    },
  };
}
