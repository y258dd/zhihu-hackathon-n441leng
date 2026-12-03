# 技术设计 · 跨制通

> 配套 `PRD.md` ｜ v0.1 ｜ 2026-11-30

---

## 1. 架构总览

```
┌─────────────────────────────────────────────┐
│  前端 SPA（Vite + React + TS，纯静态）        │
│                                             │
│  ┌────────┐ ┌────────┐ ┌────────┐ ┌───────┐ │
│  │抽取器  │→│换算引擎│→│规则引擎│→│草稿器 │ │
│  └────────┘ └────────┘ └────────┘ └───────┘ │
│        ↓ 全部结果带溯源节点                   │
│  ┌─────────────────────────────────────────┐│
│  │ 证据层（DataSource 接口）                ││
│  │  LiveAdapter  |  ReplayAdapter          ││
│  └─────────────────────────────────────────┘│
└─────────────────────────────────────────────┘
                    │
        本地开发时：Node 代理（保 key）
        线上演示时：ReplayAdapter 读打包进 bundle 的 JSON
```

**核心决策：证据层抽象成接口，Live 和 Replay 两个实现。**

- `LiveAdapter`：开发期用，走 Node 代理调 zhihu-cli / 知乎 HTTP API，结果落盘缓存
- `ReplayAdapter`：线上用，读 `src/replay/*.json`（构建期预抓的数据）

这样解决三个问题：
1. 线上**没有 key**，天然满足「密钥不得出现在前端响应」
2. 线上**不消耗额度**，评委随便点
3. 接口全挂，Demo 照样跑

前端启动时探测：有 `VITE_API_BASE` 则 Live，否则 Replay。**同一个接口，界面上只是角落标一个「实时 / 缓存 11-30」的区别，功能完全一致。**

---

## 2. 技术栈

| 层 | 选型 | 理由 |
|---|---|---|
| 框架 | Vite + React 18 + TypeScript | 纯静态产物，任何静态托管都能上；无数据库依赖 |
| 样式 | Tailwind CSS | 信息密度高的界面写得快 |
| 状态 | Zustand | 比 Redux 轻，够用 |
| 后端 | Node + Fastify（**仅本地开发**） | 只做知乎接口代理 + 缓存落盘 |
| 存储 | 全部 JSON 文件 | 官方 AI Works 部署不支持独立数据库 |
| 规则库 | JSON + Zod 校验 | 结构化、可标注来源与生效日期 |
| 部署 | 静态托管（Demo 用 Replay 模式） | 公网可访问、无 key、无限流风险 |

---

## 3. 数据模型

### 3.1 核心类型

```ts
// 一切数字都带溯源，这是整个产品的骨头
export type Origin =
  | { kind: 'source'; docId: string; span: [number, number] }  // 来自原文，可高亮
  | { kind: 'rule';   ruleId: string }                          // 来自规则库
  | { kind: 'user';   field: string }                           // 用户输入
  | { kind: 'model';  note: string }                            // 模型推算/假设
  | { kind: 'none' };                                           // 无来源 → 必须标红

export type Confidence = 'high' | 'medium' | 'low';

export interface Traced<T> {
  value: T;
  origin: Origin;
  confidence: Confidence;
  needsHumanCheck: boolean;
}
```

**规定：界面上任何对外输出的数字，必须是 `Traced<T>`。** 没有 origin 的数不允许渲染——用类型系统强制「不许瞎编」。

### 3.2 询盘与报价

```ts
export interface Inquiry {
  id: string;
  rawText: string;
  lang: 'en' | 'zh' | 'mixed';
  fields: {
    product: Traced<string>;
    spec: Traced<string[]>;
    qty: Traced<number>;
    incoterm: Traced<'FOB' | 'CIF' | 'EXW' | 'DDP' | 'unknown'>;
    port: Traced<string> | null;
    deadline: Traced<string> | null;
    payment: Traced<string> | null;
    compliance: Traced<string[]>;
  };
  missing: MissingField[];        // 系统判定的缺失项
  risks: RiskItem[];
}

export interface FactoryQuote {
  unitPriceInclVat: Traced<number>;   // 含税出厂价
  vatRate: Traced<number>;            // 13%
  currency: 'CNY';
  tierQty: Traced<number>;
  freightNote: Traced<string>;
}

export interface QuoteLine {
  label: string;
  formula: string;        // 人类可读的公式串，展示用
  value: number;
  unit: 'CNY' | 'USD' | 'rate';
  per: 'unit' | 'total';
  traced: Traced<number>;
}

export interface QuoteSheet {
  lines: QuoteLine[];
  suggestedPrice: Traced<number>;
  totalAmount: Traced<number>;
  marginCheck: { target: number; actual: Traced<number>; pass: boolean };
}
```

### 3.3 规则库格式

```ts
export interface Rule {
  id: string;                     // 如 'tax.export-rebate.vat.general-trade'
  category: 'tax' | 'incoterm' | 'certification' | 'origin' | 'fx';
  title: string;
  statement: string;              // 规则正文（人话）
  appliesTo: {                    // 何时触发
    incoterm?: string[];
    country?: string[];
    productKeyword?: string[];
  };
  source: { name: string; url?: string; effectiveFrom: string; retrievedAt: string };
  confidence: Confidence;
  requiresConfirmation: boolean;  // 默认 true —— 宁可多提示
  verificationNote?: string;      // 提示用户该找谁核（报关行/工厂/货代）
}
```

**规则库的编辑原则（写进计划书，是加分项）**
1. 每条必须有 `source` 和 `effectiveFrom`
2. 拿不准的一律 `requiresConfirmation: true`
3. **宁可输出「规则未收录」，也不输出猜测**——`RuleEngine` 查不到时返回 `not-covered` 状态，UI 明确显示「此情形规则库未覆盖，建议咨询报关行」

---

## 4. 核心模块

### 4.1 抽取器 `src/core/extract.ts`

输入：一段任意文本（中/英/混杂）。输出：`Inquiry` 或 `FactoryQuote`。

做法：单次 LLM 调用 + JSON Schema 约束输出 + 原文偏移量回填。每条字段要求模型返回 `span`（在原文字符区间），前端用它做高亮联动。

```ts
async function extractInquiry(text: string): Promise<Inquiry>
```

关键约束：模型返回的 `span` 必须能在原文里校验通过（`text.slice(start, end)` 非空且包含关键 token），校验失败则该字段降级为 `origin: {kind:'model'}` 并标 `needsHumanCheck: true`。

### 4.2 换算引擎 `src/core/quote.ts`

纯函数，可单测，不调模型：

```ts
export function buildQuoteSheet(
  q: FactoryQuote,
  rules: CompanyRules,
  fx: Traced<number>,
  qty: number,
): QuoteSheet
```

步骤固定（与 PRD §4 的换算单一一对应）：剥增值税 → 分摊出口费用 → 换汇 → 加毛利。每一步产生一条 `QuoteLine`，`formula` 字段存人类可读公式。

**为什么纯函数**：这是唯一需要「绝对正确」的部分，必须能写单测覆盖边界（税率为 0、汇率异常、数量为 0）。

### 4.3 规则引擎 `src/core/rules.ts`

```ts
export type RuleCheck =
  | { status: 'ok'; rule: Rule }
  | { status: 'needs-confirm'; rule: Rule; note: string }
  | { status: 'not-covered'; note: string };

export function checkRisks(inq: Inquiry, quote: QuoteSheet, rules: Rule[]): RuleCheck[]
```

`not-covered` 是一等公民，UI 里显示为中性灰而不是红色警告——因为它代表诚实，不代表风险。

### 4.4 草稿器 `src/core/draft.ts`

输入：`Inquiry + QuoteSheet + RuleCheck[]`。输出：中英双语草稿 + 注释数组。

注释的来源分两类：`{kind:'cultural', text}`（来自知乎从业者经验，带引用）和 `{kind:'compliance', text}`（来自规则库）。UI 上两类用不同颜色，可一键关闭全部注释。

### 4.5 证据层 `src/data/`

```ts
export interface EvidenceItem {
  questionTitle: string;
  answerExcerpt: string;
  author: string;
  votes: number;
  url: string;
  fetchedAt: string;
}

export interface EvidenceProvider {
  search(query: string, opts?: { count?: number }): Promise<EvidenceItem[]>;
  quota(): Promise<Record<string, number>>;
}
```

两个实现：`live.ts`（fetch 到本地代理）、`replay.ts`（读 bundle JSON）。工厂函数 `getProvider()` 按环境变量二选一。

---

## 5. 目录结构

```
D:\知乎黑客松\
├── docs\                  PRD.md / TECH.md / 计划书.md
├── web\                   Vite 前端
│   ├── src\
│   │   ├── core\          extract / quote / rules / draft（纯逻辑，可单测）
│   │   ├── data\          live.ts / replay.ts / cache\
│   │   ├── rules\         *.json 规则库
│   │   ├── replay\        预抓知乎证据 JSON
│   │   ├── ui\            四个功能区组件
│   │   └── App.tsx
│   └── package.json
├── server\                本地开发代理（Fastify）
│   └── src\index.ts       调 zhihu-cli / 知乎 HTTP，key 只在这里
├── scripts\
│   └── prefetch.mjs       预抓证据与规则，产出 web/src/replay/*.json
└── techguide\             官方技术指南（已有）
```

---

## 6. 密钥与安全（直接对应提交检查项 6）

- Access Secret 只存在于 `server\.env`（**加进 .gitignore**）和 Windows 凭据管理器
- 前端 `import.meta.env` 里**没有任何 secret**
- 代理层只转发白名单 query，不转发 Authorization 给浏览器
- 构建产物里 grep 一遍 `d074`、`secret`、`Authorization` 必须为空
- 演示视频录制前，清空日志与 DevTools 面板

---

## 7. 额度预算（额度极紧，见 PRD §6）

当前账号今日额度实测量级：搜索 10、全网搜索 10、直答 **2**、PDF 小工具 **2**、知识库 10、热榜 2。

开发期策略：
1. 所有调用过一层 `cache`（参数哈希 → JSON），命中不发请求
2. 预抓脚本 `scripts/prefetch.mjs` 一次性抓完 demo 所需的证据，落进 `web/src/replay/`
3. **预抓之后，开发与演示都走缓存**，把真实额度全留给现场和视频录制
4. 每天的额度在 00:00 重置，需要真实调用时集中在一天一次跑完

---

## 8. 排期（到 12/07 10:00）

| 日期 | 事项 |
|---|---|
| 11/30（今天） | PRD + 技术设计定稿（**当前**） |
| 12/01 | 换算引擎 + 规则库 10–15 条 + 单测；抽取器跑通三种样例 |
| 12/02 | 前端四区布局 + 换算单渲染 + 溯源高亮 |
| 12/03 | 风险清单 + 草稿器 + 情景滑杆 |
| 12/04 | 预抓证据 + Replay 模式 + 部署到公网；**当天 23:59 报名截止，别忘** |
| 12/05 10:00 | **提交入口一开就提报占位**（人气奖靠曝光时长） |
| 12/06 | 打磨 UI、录演示视频、写计划书 |
| 12/07 09:00 | 最终提交，留 1 小时缓冲 |

**风险点：4 天写四个模块 + 部署，没有余量。** 如果 12/03 晚上主链路没跑通，立刻砍 P1（情景滑杆、证据面板、审计视图），保 P0 四件套。

---

## 9. 待确认

1. 部署平台是否支持服务端函数？若支持，Live 模式可上线；若只支持静态，「预抓 + Replay」就是唯一路线（已在设计上兜住）
2. 用的哪个大模型做抽取（看山工作台 Token 已可领，800 美元/人）
3. 团队分工：四个人怎么分前端/规则/计划书/视频
