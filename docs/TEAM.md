# 出海报价工作台 · 三人分工与协作手册

> 队伍：望天 + 队友甲 + 队友乙 + 我（鱼小满，AI 协作者）
> 目标：12/07 10:00 前提交一个「能点开、能跑、说得清」的出海报价工作台
> 一句话产品：把中国工厂的「含税出厂价 65 块/个」翻译成国际买家能直接采用的「FOB 深圳 USD 9.75/个」

---

## 0. 为什么先写这份文档

Vibecoding 三个人并行的最大风险不是写得慢，是**三个人各自发明一套数据结构**，合并时全线返工。

所以顺序是：**先钉契约 → 再切文件 → 最后才并行写代码**。

任何人想改 `types.ts` 里的字段，先停下，在群里说一句「我要加 X，影响谁」。改完立刻 commit，所有人 pull。

---

## 1. 角色与边界

| 角色 | 谁 | 一句话职责 | 不许做的事 |
|---|---|---|---|
| **队长 / 终审** | 望天 | 定产品边界、拍板、对外沟通（报名、提报、视频） | 不写核心引擎（防止把自己写进去没人 review） |
| **界面（A）** | 队友甲 | 四区布局、换算单渲染、溯源高亮、滑杆交互 | 不碰 `core/` 下的计算逻辑 |
| **语义（B）** | 队友乙 | 询盘抽取、双语回复草稿、样例数据 | 不碰 UI 组件 |
| **数据交付（C）** | 望天（兼） | 证据层、部署、演示视频、计划书素材 | 不碰 `core/quote.ts` 的计算 |
| **引擎 / review** | 我（AI） | 换算引擎、规则引擎、单测、代码审校、文档 | 不抢 A/B/C 的文件 |

> 为什么让队长兼 C：交付链路（部署 + 视频 + 提报）是**跨模块的收尾活**，只有队长有全局视角和对外权限。A/B 各自埋头做，C 负责把它们连起来并送出去。

---

## 2. 接口契约（锁死，不许改）

### 2.1 已实现，直接调用

```ts
// web/src/core/types.ts —— 全部类型，已定稿
import type { Inquiry, QuoteSheet, Rule, Draft, Traced, TracedValue } from './types.ts';

// web/src/core/quote.ts —— 换算引擎，7 条单测通过
export interface QuoteInput {
  quote: FactoryQuote;        // 工厂报价（含税出厂价 + 税率）
  rules: CompanyRules;        // 公司报价规矩（毛利率、汇率垫、出口费用）
  fxMidRate: Traced<number>;  // 当日中间价，如 7.20
  qty: number;                // 数量
}
export function buildQuoteSheet(input: QuoteInput): QuoteSheet;

// 情景测算：数量/汇率/毛利率三根滑杆用，只出单价与整单
export function scenarioPrice(
  quote: FactoryQuote,
  rules: CompanyRules,
  fxMidRate: number,
  qty: number,
  marginOverride?: number,
): { priceUsd: number; totalUsd: number };

// web/src/core/rules.ts —— 规则引擎，7 条单测通过
export function detectCountry(text: string): string | null;
export interface RiskReport { /* 见文件 */ }
export function checkRisks(inq: Inquiry, rules: Rule[]): RiskReport;
```

### 2.2 待实现，签名先定死

```ts
// web/src/core/extract.ts —— B 负责
export async function extractInquiry(
  raw: string,
  kind: 'wechat' | 'whatsapp',
): Promise<Inquiry>;

// web/src/core/draft.ts —— B 负责
export async function draftReply(
  inq: Inquiry,
  sheet: QuoteSheet,
  rules: Rule[],
): Promise<Draft>;

// web/src/data/evidence.ts —— C 负责，两个实现同签名
export interface Evidence {
  title: string;
  author: string;
  url: string;
  excerpt: string;
  votes: number;
  retrievedAt: string;
}
export async function loadEvidence(topic: string): Promise<Evidence[]>;  // live.ts / replay.ts
```

### 2.3 铁律

1. **任何对外展示的数字必须是 `Traced<T>`。** 没有 `origin` 的数，UI 层不允许渲染。
2. 新增字段可以，绕过溯源不行。
3. 接口失败、额度耗尽、空数据，**必须有降级提示**（这是官方提交检查项）。

---

## 3. 文件归属（一个文件只有一个 owner）

| 人 | Owner 范围 | 具体文件 |
|---|---|---|
| **A** | `web/src/ui/**`、`web/src/App.tsx`、`web/src/index.css` | 布局组件、换算单、溯源面板、滑杆、响应式 |
| **B** | `web/src/core/extract.ts`、`web/src/core/draft.ts`、`web/src/data/samples/**` | 抽取器 + prompt、双语草稿、8–10 份样例 |
| **C** | `web/src/data/live.ts`、`web/src/data/replay.ts`、`scripts/prefetch.mjs`、`server/**`、部署配置 | 证据层、预抓、公网部署、视频 |
| **我** | `web/src/core/quote.ts`、`web/src/core/rules.ts`、`web/src/rules/rules.json`、`docs/**` | 引擎、规则库、测试、文档、review |

**公共文件**：`types.ts`、`package.json`、`vite.config.ts`、`tsconfig.json`。改之前群里说一句，改完立刻 commit。

**冲突处理**：两人都想改同一文件 → 停下来，由该文件 owner 改，另一人提需求。

---

## 4. 每日排期（今天 11/30 → 12/07）

### 11/30（今天，晚上）

| 时间 | 谁 | 干什么 | 产出 |
|---|---|---|---|
| 现在 | 全员 | 读这份文档，认领角色，有问题立刻提 | 群内确认 |
| 今晚 | 我 | 补 `rules.json` 待核实条目的来源；准备样例数据目录结构 | 规则库 v1.1 |
| 今晚 | A | 搭 Vite 脚手架 + 静态四区布局（用假数据） | 能跑的静态页 |
| 今晚 | B | 写抽取器 prompt，先用 3 份手写样例跑通 | `extract.ts` draft 版 |
| 今晚 | C | 建部署仓库 + 打通一条空页面的公网地址 | 可访问 URL |

**今晚的共同目标：三件事互不阻塞，各自能跑起来。**

### 12/01

| 谁 | 干什么 | 完成标志 |
|---|---|---|
| A | 四区布局接真数据（从 `data/samples` 读） | 页面能显示一份完整换算单 |
| B | 抽取器接 `Traced<T>`，输出带 `span` 定位 | 3 份样例抽取全对 |
| C | 用 `zhihu-cli` 预抓 5 个话题的证据，存 `replay.json` | 离线也能展示证据 |
| 我 | 审 A/B 的代码，补规则库到 20 条 | 单测全绿 |

### 12/02（联调日）

- A + B 对接：抽取结果 → 换算单 → 渲染
- C 部署一版到公网，A 用手机打开验证
- 我：跑全链路冒烟测试，记录所有「断点」

**当天验收：从粘贴一条询盘，到看见完整报价单 + 风险提示 + 回复草稿，全程无手填。**

### 12/03

- A：加滑杆（数量/汇率/毛利率）+ 审计视图（每个数字的出处）
- B：草稿的中英双版 + 文化注释层
- C：录演示视频（趁数据齐、UI 稳，先录一版备用）
- 我：写计划书骨架

### 12/04

- 上午：全员预演两遍，记录卡点
- 下午：修卡点，冻结功能（**不允许再加新功能**）
- 晚上：**确认报名在 23:59 前完成**（报名 11/05–12/04 23:59）
- 我：计划书成稿

### 12/05

- 10:00 作品提交开启 → **立刻提报占位**（先占位置，后续可替换到 12/07 10:00）
- 提交作品链接 + 测试账号（如有）+ 计划书
- 人气奖：当天发到广场，队友转发

### 12/06

- 视频剪辑定稿
- 计划书按官方必答题逐条核对（创作思路/目标用户/真实痛点、核心体验步骤、技术方案、知乎开放能力、社区契合度、实际价值）

### 12/07

- **09:00 前提交完毕**（系统截止 10:00，留一小时缓冲）
- 全链路最后验证一次：公网链接能开、测试账号能进、无密钥泄露

---

## 5. 每人 checklist

### A（界面）—— 队友甲

- [ ] `npm run dev` 能起，HMR 正常
- [ ] 四区布局：输入区 / 线索表 / 报价单 / 风险与草稿
- [ ] 换算单每行显示公式 + `Traced` 来源徽标
- [ ] 点击任一数字 → 右侧显示「来源 + 置信度 + 是否需人工确认」
- [ ] 三个滑杆实时更新单价与整单（调 `scenarioPrice`）
- [ ] `origin.kind === 'none'` 时该数字必须标红且不可提交
- [ ] 移动端 375px 宽能看（评委可能用手机看）
- [ ] 空数据/加载中/报错三种状态都有 UI

### B（语义）—— 队友乙

- [ ] 抽取器输入英文 WhatsApp 询盘，输出 `Inquiry` 全字段（缺的进 `missing`）
- [ ] 抽取器输入中文微信报价，输出 `FactoryQuote`
- [ ] 每个抽出的字段带 `origin: { kind: 'source', start, end }`，能在原文高亮
- [ ] 模型不确定的字段 → `confidence: 'low'` + `needsHumanCheck: true`
- [ ] 双语草稿：英文版给买家，中文版给内部/工厂
- [ ] 文化注释层：至少 3 条（如沙特周五不办公、德国人直接问价格、巴西人重关系）
- [ ] 8–10 份样例覆盖：英文询盘 / 中文微信 / 混杂 / 缺信息 / 超小单 / 大单
- [ ] 接口挂掉时有降级文案，不白屏

### C（数据与交付）—— 队长

- [ ] 静态部署能跑（Vite build → 任意静态托管）
- [ ] `replay.json` 预抓至少 3 个话题的证据，断网可展示
- [ ] 公网 URL 稳定，测试账号（如需要）可用
- [ ] 演示视频 3–5 分钟：痛点 → 操作 → 结果 → 技术说明
- [ ] 提报材料齐：作品链接、计划书、团队信息
- [ ] 构建产物 grep `secret`、`d074`、`Authorization` 为空
- [ ] 提交检查项逐条打勾（尤其第 7 条降级提示）

### 我（引擎 / review）

- [ ] `rules.json` 每条有 `source`，待核实的标 `confidence: 'low'`
- [ ] 单测覆盖：换算 7 条 + 规则 7 条 + 新增边界
- [ ] 每天 review 一次 A/B 的 diff，只提意见不直接改
- [ ] 计划书成稿（我主笔，队长终审）
- [ ] 最后一天做提交前 checklist 复核

---

## 6. 验收口径（每个模块自己先过）

| 模块 | 验收标准 |
|---|---|
| 换算引擎 | `node web/src/core/quote.test.ts` 全绿；改公式必须同时改测试 |
| 规则引擎 | `node web/src/core/rules.test.ts` 全绿；新增规则不用改代码 |
| 抽取器 | 3 份样例抽取全对，`span` 能在原文里定位成功 |
| 界面 | 每条数字点开都能看到「来源 + 置信度 + 是否需确认」 |
| 数据层 | 断网（Replay 模式）主流程完整可走 |

> 本地跑测试注意：**不要用 `node --test`**，沙箱里会 `spawn EPERM`。直接 `node <file>.test.ts`。

---

## 7. 协作规则

1. **每天两次同步**：早 10:00 报「今天做什么」，晚 22:00 报「做完了什么 + 卡在哪」。
2. **接口变更先找我**：`types.ts` 和 2.2 节的签名由我维护，改之前群里确认。
3. **小步提交**：一次 commit 一件事，message 写清「改了什么 + 为什么」。
4. **不编事实**：规则库每条要有 `source`；没把握就标 low confidence + 需人工确认。评审看得懂「诚实」。
5. **git 约定见 `docs/GIT.md`**：不直接往 main commit，各走各的分支；`types.ts` 改动先确认。
5. **密钥不进前端**：Access Secret 只在 `server/.env`（.gitignore）。构建产物 grep 必须为空。
6. **降级优先**：接口失败、额度耗尽、空数据，都要有兜底 UI。这是提交硬性检查项。

---

## 8. 风险与应对

| 风险 | 概率 | 应对 |
|---|---|---|
| 抽取器准确率不达标 | 高 | 先做规则版（关键词 + 正则）兜底，模型只做补充；样例先跑通再谈泛化 |
| 知乎 API 额度不够 | 中 | 已实测直答 2 次/日、PDF 2 次/日 → 证据层必须用 replay，线上不调 |
| 部署踩坑 | 中 | 11/30 当晚就打通空页面部署，别拖到最后 |
| 三人合并冲突 | 中 | 文件归属表 + 公共文件先沟通 |
| 时间不够 | 高 | 12/04 功能冻结；宁可少一个功能，不可少一次完整演示 |
| 评委问「这跟普通翻译工具有什么区别」 | 必答 | 答案：翻译管语言，我们管**制度**——增值税、汇率、贸易术语、原产地规则，四道墙一次算清 |

---

## 9. 待拍板（今晚必须定）

- [ ] 产品名（暂用「跨制通·出海报价工作台」，可换）
- [ ] 用的哪个大模型做抽取（看山工作台 Token 已可领，但账号侧还在等开通）
- [ ] 部署平台（任选静态托管，Replay 模式已兜住）
- [ ] 三人具体认领：A / B / C 谁归谁

---

## 10. 评审权重对照（为什么这么排期）

| 维度 | 权重 | 我们的对应动作 |
|---|---|---|
| AI 场景价值 | 40% | 询盘抽取 + 报价换算 + 风险校验，解决真实痛点 |
| 创新度 | 25% | 「跨制度翻译器」定位 + 审计视图（每个数字可追溯） |
| 完成度 | 25% | 12/04 冻结，保一次完整可演示 |
| 产品体验与设计感 | 10% | 四区布局 + 滑杆 + 来源徽标 |

**结论：优先保「场景价值 + 完成度」，设计感够用就行，不要为了好看拖垮排期。**
