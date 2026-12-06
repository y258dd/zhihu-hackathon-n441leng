# 跨制通 CrossCraft 前端设计评审报告

**结论先行**：整体方向（「深色克制工作台 + 纸面报价单据」）是对的，功能闭环与溯源设计也很扎实。当前**「差点感觉、有点廉价、不够简单易懂」并非缺特效，而是工程层与架构层的五类硬伤同时露馅**：

1. **`index.css` 五层增量覆盖留下大量样式断层与 Bug**：最后两段改造层直接覆盖了 `@media (max-width: 720px)` 移动端规则；圆角体系在 `12px / 8px / 2px / 0px` 之间撕裂；`--shadow` 变量拼写进 `box-shadow` 导致 `.trace` 阴影直接失效；`.segmented` 等死代码残留 40+ 行。
2. **多处控件/类名“裸奔”穿帮**：`.rules-read` 零样式导致 `<dd>` 默认缩进 `40px`；`DocToRules` 写了不存在的 `btn primary`、`.settings-input`、`.settings-error`；`.tabs button` 选择器权重反杀 `.btn.small`；全局没有一条 `<a>` 标签样式导致深色底上出现默认蓝紫下划线链接；原生 `<input type="file">` 与原生 checkbox 混在精修抽屉里。
3. **顶栏错位 + 字体/字号假层级**：`.theme-toggle` 被 `.topbar-settings { margin-left: auto }` 挤在左侧标语旁边且 `baseline` 对不齐；`--serif` 和 `--sans` 完全同值且未加载 `Inter`，Windows 下报价单直接回退到锯齿感极强的宋体 `SimSun`；正文与模块标题挤在 `11–15px` 之间拉不开贵气。
4. **色彩语义过曝 + 浅色模式穿帮**：`--green` 变量名实为紫蓝 `#6e7cff`；Step 1 同屏亮出 3 个纯白高光主按钮；浅色模式下 `.btn-primary:disabled` 被后置规则覆盖成实心深黑按钮，且白纸报价单（`#fdfdf9`）比外层工作台卡片（`#fffefb`）更暗，完全融化。
5. **Step 4 信息架构臃肿，白纸单据被“砍掉总价”**：7 个模块垂直堆在同一个 `.step.preview` 边框里，拉成 ~3000px 长卷；面向买家的白纸 `.sheet` 里甚至没有最终整单总价（`.sheet-totals` 被移进内部核算区），`复制回复草稿` 按钮挂在最顶端，草稿本体却在页面最底部。

---

## 一、问题清单与可执行改法（按 P0 / P1 / P2 排序）

### P0｜最影响整体观感与“成品度”（优先落地）

#### P0-1：顶栏主题按钮位置错位、基线不齐，窄屏挤压
- **位置**：[App.tsx](file:///D:/知乎黑客松/web/src/App.tsx#L137-L167)、[index.css](file:///D:/知乎黑客松/web/src/index.css#L75-L106)、[index.css](file:///D:/知乎黑客松/web/src/index.css#L1022-L1024)
- **问题与原因**：
  1. `.topbar` 使用 `align-items: baseline`（`77` 行），且 `margin-left: auto` 写在**第 4 个子元素** `.topbar-settings` 上，导致第 3 个元素 `.theme-toggle`（图标按钮）和左边的品牌、标语挤在一起，和右边的「公司规则」隔着一大片空白；同时 `inline-flex` 图标按钮按基线对齐会偏上/偏下错位。
  2. `720px` 以下没有收起 `.topbar-note` 和收缩水平内边距，窄屏会直接挤乱顶栏。
- **可执行改法**：把右侧两个按钮装进 `.topbar-actions` 并整体 `margin-left: auto`，`.topbar` 改 `align-items: center`、固定高度 `56px`。

```tsx
// App.tsx
<header className="topbar">
  <div className="brand">
    跨制通 <span>CrossCraft</span>
  </div>
  <div className="topbar-note">工厂含税价 → 买家能签的美元报价</div>
  <div className="topbar-actions">
    <button
      className="theme-toggle"
      type="button"
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      title={theme === "dark" ? "切换浅色模式" : "切换深色模式"}
      aria-label="切换界面主题"
    >
      {/* svg */}
    </button>
    <button className="btn" type="button" onClick={() => setSettingsOpen(true)}>
      公司规则
    </button>
  </div>
</header>
```

```css
/* index.css */
.topbar {
  height: 56px;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 0 28px;
}
.topbar-note {
  font-size: 12px;
  color: var(--muted);
  padding-left: 16px;
  border-left: 1px solid var(--line);
}
.topbar-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 10px;
}
@media (max-width: 720px) {
  .topbar { padding: 0 16px; }
  .topbar-note { display: none; }
}
```

---

#### P0-2：CSS 覆盖层打架导致移动端响应式失效、圆角系统撕裂
- **位置**：[index.css](file:///D:/知乎黑客松/web/src/index.css#L196-L980) vs [index.css](file:///D:/知乎黑客松/web/src/index.css#L984-L1019) vs [index.css](file:///D:/知乎黑客松/web/src/index.css#L1636-L1662)
- **问题与原因**：
  1. **移动端布局崩溃**：`989–995` 行的 `@media (max-width: 720px)` 写了 `.step { padding: 18px }` 和 `.field-row { grid-template-columns: 1fr }`，但 `1636–1658` 行（位于媒体查询之后，同权重 `(0,1,0)`）重新声明了 `.step { padding: 40px 44px }` 和 `.field-row { grid-template-columns: 140px 1fr 76px }`。**手机端直接被后者覆盖**，`375px` 屏幕里表单硬塞 `140px + 76px` 与 `88px` 左右内边距，输入框被挤成一条缝。
  2. **圆角撕裂（廉价“拼凑感”主要来源）**：外层卡片改了 `12px`，按钮/输入框改了 `8px`，但内层组件停在老版单据风的 `2px` 或 `0px`：
     - `2px` 残留：`.alert`（196）、`.missing`（382）、`.gap-box`（413）、`.cost-sheet`（660）、`.checks li`（713）、`.letter`（774）、`.scenario`（808）、`.value small`（861）、`.src-tag`（877）、`.trace .heading button`（944）、`details pre / button`（971/980）、`.calc code`（584）。
     - `0px` 残留：`.landed`（1140）、`.doc-rule`（1193）。
- **可执行改法**：定义同心圆角阶梯，把所有 `@media (max-width: 720px)` 规则统一迁至 `index.css` 文件末尾，并全量替换残余 `2px` / `0px`。

```css
:root {
  --radius-lg: 14px;  /* 步骤主卡、白纸报价单、Stepper 容器 */
  --radius-md: 10px;  /* 内嵌模块：cost-sheet、landed、letter、missing、scenario */
  --radius-sm: 8px;   /* 输入框、下拉框、按钮、checks 条目 */
  --radius-xs: 6px;   /* 源码 tag、code、小徽章 */
}
/* 将所有 @media (max-width: 720px) 统一放在 index.css 最底部 */
@media (max-width: 720px) {
  .page { padding: 20px 16px 64px; }
  .page .step { padding: 20px 18px; }
  .field-row { grid-template-columns: 1fr; gap: 6px; padding: 12px 0; }
  .src { text-align: left; }
}
```

---

#### P0-3：清理 6 处“裸奔 HTML / 失效类名 / 报错 CSS”穿帮点
这 6 处会在页面上直接暴露出浏览器默认丑样式，必须逐一清理：

1. **`StepConditions.tsx` 的 `<dl className="rules-read">` 零样式**
   - **位置**：[StepConditions.tsx](file:///D:/知乎黑客松/web/src/steps/StepConditions.tsx#L52-L72)
   - **现状**：`index.css` 里完全没有 `.rules-read` 定义，浏览器按默认 `<dl>` 渲染，`<dd>` 左侧自带 `40px` 缩进，像未做完的骨架屏。
   - **改法**：做成 2×2 参数只读网格卡片，`tabular-nums` 对齐。
   ```css
   .rules-read {
     display: grid;
     grid-template-columns: repeat(2, minmax(0, 1fr));
     gap: 10px;
     margin: 12px 0 0;
   }
   .rules-read > div {
     padding: 12px 14px;
     border: 1px solid var(--line-soft);
     border-radius: var(--radius-md);
     background: var(--surface-soft);
   }
   .rules-read dt { font-size: 11px; color: var(--muted); }
   .rules-read dd {
     margin: 4px 0 0;
     font-size: 14px;
     font-weight: 600;
     font-variant-numeric: tabular-nums;
   }
   @media (max-width: 720px) { .rules-read { grid-template-columns: 1fr; } }
   ```

2. **`StepPreview.tsx` 的 `.tabs button` 选择器反杀 `AI 润色` 按钮与 `还原模板` 链接**
   - **位置**：[StepPreview.tsx](file:///D:/知乎黑客松/web/src/steps/StepPreview.tsx#L376-L412)、[index.css](file:///D:/知乎黑客松/web/src/index.css#L741-L754)
   - **现状**：`.tabs button`（权重 `(0,1,1)`）优先级高于 `.btn`（`(0,1,0)`）和 `.link`（`(0,1,0)`），直接抹掉了 `<button className="btn small">AI 润色</button>` 的边框、圆角、渐变背景，也抹掉了 `还原模板` 的下划线；`.small` 本身也无定义。
   - **改法**：用 `.tabs-bar` 分离左右区域，Tab 样式只命中 `.tabs-nav button`；补定义 `.btn-sm { padding: 5px 12px; font-size: 12px; }`；`.notes-toggle` 内复选框复用统一自定义复选框。

3. **`DocToRules.tsx` 存在 5 个无效类名 + 原生 `file` 输入框 + 原生 checkbox**
   - **位置**：[DocToRules.tsx](file:///D:/知乎黑客松/web/src/ui/DocToRules.tsx#L69-L127)、[Settings.tsx](file:///D:/知乎黑客松/web/src/ui/Settings.tsx#L358-L376)
   - **现状**：
     - `92` 行写了 `className="btn primary"`（系统里只有 `.btn-primary`），主操作按钮退化成普通次级按钮；
     - `.settings-input`（`80` 行）、`.settings-error`（`98` 行）、`.settings-note`（`124` 行）、`.chip-${rule.category}`（`113` 行）在 `index.css` **均未定义**；
     - `<input type="file">` 是 Windows 原生灰框“选择文件 未选择任何文件”；
     - `104` 行 `<input type="checkbox">` 没命中 `.rule-list input[type="checkbox"]`，同一抽屉里上面是精修紫蓝圆角复选框，下面是浏览器原生方框。
   - **改法**：
     - `btn primary` → `btn btn-primary`；`settings-error` → `alert small`；`settings-note` → `hint`；
     - 抽取全局 `.ui-check`（或直接用 `input[type="checkbox"]` 全局样式，替换 `.rule-list input[type="checkbox"]`），让 `Settings`、`DocToRules`、`StepPreview` 注释开关保持一致；
     - 用 `<label className="btn btn-sm file-trigger">` 包裹隐藏的 `<input type="file" className="sr-only">` 替换丑陋的原生文件控件。

4. **全局未定义 `<a>` 链接样式 + `LandedCost.tsx` 内部字段后缀污染**
   - **位置**：[LandedCost.tsx](file:///D:/知乎黑客松/web/src/ui/LandedCost.tsx#L13-L35)、[index.css](file:///D:/知乎黑客松/web/src/index.css#L1140-L1147)
   - **现状**：`index.css` 没有任何 `a` 标签样式，导致 `LandedCost` 里的「税费来源」「合规依据」「上海航运交易所周报」直接以浏览器默认 `#0000EE` / `#551A8B` 刺眼蓝紫链接渲染（可在 [landed-cost-demo.png](file:///D:/知乎黑客松/docs/landed-cost-demo.png) 中清晰看到）。此外 `NumberField` 用 `<small>` 当右侧标签，被 `1144` 行 `.landed small { font-size: 13px }` 放大且不右对齐（和主工作台 `.src` 的 `11px` 右对齐规范脱节）。
   - **改法**：补充全局 `a` 样式；将 `NumberField` 右侧 `<small>` 改为 `<span className="src">`。
   ```css
   a {
     color: var(--accent-ink, #8e9aff);
     text-decoration: underline;
     text-decoration-color: rgba(110, 124, 255, 0.4);
     text-underline-offset: 3px;
     transition: color var(--dur) var(--ease), text-decoration-color var(--dur) var(--ease);
   }
   a:hover {
     color: var(--ink-strong);
     text-decoration-color: currentColor;
   }
   [data-theme="light"] a { color: #3c46bd; }
   ```

5. **`Audit.tsx` 全裸组件**
   - **位置**：[Audit.tsx](file:///D:/知乎黑客松/web/src/ui/Audit.tsx#L41-L48)、[index.css](file:///D:/知乎黑客松/web/src/index.css#L974-L981)
   - **现状**：`<details>` 无任何类名无边框间距，`<button>` 无 `className="btn"` 且命中 `974` 行遗产样式 `details button { border-radius: 2px; padding: 5px 10px }`。
   - **改法**：给外层 `<details className="panel-fold">`（统一收纳 `Audit`、`Scenario`、`LandedCost` 的折叠外壳），按钮改为 `<button type="button" className="btn btn-sm">`。

6. **`.trace` 抽屉 `box-shadow` 语法报错失效**
   - **位置**：[index.css](file:///D:/知乎黑客松/web/src/index.css#L31)、[index.css](file:///D:/知乎黑客松/web/src/index.css#L922)、[Trace.tsx](file:///D:/知乎黑客松/web/src/ui/Trace.tsx#L75-L82)
   - **现状**：`--shadow` 定义为完整简写 `0 1px 0 rgba(255, 255, 255, 0.03)`，`922` 行写了 `box-shadow: -8px 0 24px var(--shadow)`，展开后不合法被浏览器直接丢弃；且 `.trace` 没有遮罩、没有滑入动画、`close` 按钮带 `autoFocus` 一打开就亮着紫色 focus 框。
   - **改法**：`.trace` 共用 `.settings-mask`（改名为 `.drawer-mask`）、`panelIn` 动画与 `-24px 0 64px rgba(0,0,0,0.65)` 阴影；移除 `autoFocus` 改为容器 `tabIndex={-1}` + `Escape` 关闭。

---

#### P0-4：重塑 Step 4（预览导出）的叙事结构，让“白纸报价单”重新成为视觉主角
- **位置**：[StepPreview.tsx](file:///D:/知乎黑客松/web/src/steps/StepPreview.tsx#L176-L441)、[LandedCost.tsx](file:///D:/知乎黑客松/web/src/ui/LandedCost.tsx#L30-L110)、[index.css](file:///D:/知乎黑客松/web/src/index.css#L449-L733)
- **问题与原因**：
  1. **外框嵌套导致视觉窒息**：在 Step 4，`<section className="step preview">` 作为一个带渐变和阴影的大黑框，把 7 个异构模块（工具栏、白纸 `.sheet`、`.cost-sheet`、`.landed`、`.preview-extra` 里的核对清单+回复草稿+情景测算+审计）全部框在一起。里面各模块表面色互掐（`.cost-sheet` 用 `#17191f`，`.landed` / `.checks li` / `.scenario` 用 `#101216`，`.letter` 用 `#14161b`，`Audit` 透明）。
  2. **白纸报价单“失血”**：`.sheet` 本应是整个产品最惊艳的交付物，但之前的拆分把 `.sheet-totals`（`26px` 建议单价 & 整单金额）移到了 `.cost-sheet` 里，**导致纸面报价单上连一行突出的 Total Summary 都没有**；同时纸面抬头写的 `跨制通 · CrossTrade` 和顶栏 `跨制通 CrossCraft` 品牌名不一致。
  3. **操作与视线分离**：`复制回复草稿` 按钮悬在最顶部的 `.preview-bar`，但回复草稿正文在 1500px 以下；`Scenario` 和 `Audit` 被包在 `{report && ...}` 条件里，与风险报告错误耦合。
  4. **`LandedCost` 内嵌堆砌文字墙**：`目的国` 和 `参考航线` 两个下拉框之间夹着两大段深灰说明和蓝链接，4 个内部计算子块全靠原生 `<details>` 黑色小三角硬堆，数值（如 `底价 7.99 · 当前报价 9.75`、`可谈空间 16.86–26.03`）埋在 `summary` 句子里完全看不出利润空间与交期红绿状态。
- **可执行改法**：
  - **1) 取消 Step 4 的外层 `.step` 黑框容器感**：给 `.step.preview` 取消背景/边框/阴影/内边距（`background: none; border: none; box-shadow: none; padding: 0;`），将页面宽屏上限在 Step 4 放宽到 `1040px`（`main.page.is-preview`），分成两大清晰区块：
    - **区块 A（对外交付）**：精简 `.preview-bar`（仅保留 `打印 / 存为 PDF`、`导出 Word`）→ **白纸单据 `.sheet`**（品牌统一为 `CrossCraft`；在 `<table>` 下方加回纸面专属的 `.sheet-summary` 右对齐总金额栏：`Subtotal / Total Amount: USD 48,745.54`；右上角补充柔和印章/状态标 `DRAFT · FOR BUYER`）→ **独立卡片「回复邮件 / 消息草稿」**（右上角放 `English / 中文` 分段器、`注释` 开关、`AI 润色`、`复制草稿`）。
    - **区块 B（内部复核与决策）**：统一采用 `.surface-card`（一致的 `--paper` 底 + `--radius-md` + `20px 24px` 内边距），内部核算表默认可浏览且用 `CountUp`；`发货前核对` 把 `ok` 折叠、突出 `needs-confirm` 与 `not-covered`；`LandedCost` 把“运费区间 / 落地总成本 / 交期可行性 / 报价回旋空间”做成 2×2 指标卡（含 `可行/缺口` 状态色与简化的一维回旋空间刻度条），来源链接全部收进卡片底角微字行。

```css
/* Step 4 独立卡片与白纸汇总块 */
.step.preview {
  background: none !important;
  border: none !important;
  box-shadow: none !important;
  padding: 0 !important;
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.sheet-summary {
  display: flex;
  justify-content: flex-end;
  gap: 36px;
  padding: 16px 0 18px;
  margin-bottom: 18px;
  border-bottom: 1px solid var(--line-soft);
}
.sheet-summary span { display: block; font-size: 10px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
.sheet-summary strong { font-size: 24px; font-weight: 700; color: var(--ink-strong); font-variant-numeric: tabular-nums; }
```

---

#### P0-5：修复假 `--serif`、Windows 回退宋体 `SimSun` 与字号阶梯压缩
- **位置**：[index.css](file:///D:/知乎黑客松/web/src/index.css#L39-L40)、[index.css](file:///D:/知乎黑客松/web/src/index.css#L1415)、[index.css](file:///D:/知乎黑客松/web/src/index.css#L1619-L1663)、[StepPreview.tsx](file:///D:/知乎黑客松/web/src/steps/StepPreview.tsx#L258)
- **问题与原因**：
  1. `39–40` 行 `--serif` 与 `--sans` 值完全一致，且 `web/index.html` 与本地都没加载 `Inter`；
  2. `.sheet` 在 `1415` 行把 `--serif` 改成了 `"Songti SC", "Noto Serif SC", "SimSun", Georgia, serif`——Windows 环境下前两个字体普遍缺失，**`QUOTATION 跨制通` 直接落到中易宋体 `SimSun`**，放大到 `24px` + `letter-spacing: 2px` 后锯齿感极强，极具“老式行政表格”廉价感；
  3. 字号在工作台内压缩：`h2` 18px、`h3` 13–15px、正文 13px、表单 13px、label 12px、chip 10px（`1217` 行覆盖了 `293` 行的 `11px`，10px 汉字在 Windows 屏显发虚）；
  4. **数字对齐漏网之鱼**：`input[type="number"]`、`.lines` 的数量列 `5,000 pcs`（`StepPreview.tsx:258`）、`.rules-read dd`、`LandedCost` 摘要数字均缺少 `tabular-nums`，且 `<input type="number">` 在深色下带着灰色原生微调箭头。
- **可执行改法**：
  1. `.sheet` 改用现代 Stripe Invoice 风无衬线排版（移除 `SimSun`）；工作台数字使用 `-apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`，`chip` 下限提到 `11px`（中文字不再发虚）。
  2. 全局补 `tabular-nums` 与隐藏原生 number spinner：

```css
/* 统一字号阶梯与数字表格式对齐 */
.sheet {
  --serif: "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
}
.sheet-title {
  font-weight: 700;
  font-size: 22px;
  letter-spacing: 0.06em;
}
.page-head h1 {
  font-size: clamp(26px, 3vw, 34px); /* 压掉 46px 过大标题，释放首屏工作台高度 */
}
.chip { font-size: 11px; line-height: 18px; padding: 1px 8px; }
input[type="number"],
.lines td:nth-child(2),
.rules-read dd,
.landed summary {
  font-variant-numeric: tabular-nums;
  font-feature-settings: "tnum" 1;
}
input[type="number"]::-webkit-inner-spin-button,
input[type="number"]::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
input[type="number"] { -moz-appearance: textfield; }
```

---

### P1｜显著拉升“高端专业感”与“简单易懂度”

#### P1-1：解耦“主题紫蓝”与“成功绿”语义，限制主按钮过曝并修复禁用态 Bug
- **位置**：[index.css](file:///D:/知乎黑客松/web/src/index.css#L14-L17)、[index.css](file:///D:/知乎黑客松/web/src/index.css#L1359-L1376)、[index.css](file:///D:/知乎黑客松/web/src/index.css#L1544-L1553)、[index.css](file:///D:/知乎黑客松/web/src/index.css#L1729-L1740)、[StepInquiry.tsx](file:///D:/知乎黑客松/web/src/steps/StepInquiry.tsx#L131-L245)、[index.html](file:///D:/知乎黑客松/web/index.html#L6)
- **问题与原因**：
  1. `--green` 变量名实为 `#6e7cff` 紫蓝，导致 `.chip.ok`（「可逐项修改」「已识别」）也显示紫蓝色，无法直观区分“状态成功”和“交互高亮”。
  2. Step 1 同屏有 3 个刺眼的纯白 `.btn-primary`（`识别询盘`、`追加并重新识别`、`下一步`）。
  3. **禁用态样式 Bug**：`.btn-primary:disabled`（`1372` 行）未清理 `1549` 行声明的白色投影 `box-shadow: 0 6px 20px -8px rgba(255,255,255,0.22)`；**在浅色模式下**，`[data-theme="light"] .btn-primary`（`1729` 行，权重同样是 `(0,2,0)` 且写在更后面）直接覆盖了 `.btn-primary:disabled`，导致浅色下禁用主按钮依然是深黑底；且 `.btn:hover` / `.btn:active` 没加 `:not(:disabled)`，禁用按钮点下去还会往下抖 `1px`！
  4. `web/index.html` 第 6 行 `<meta name="theme-color" content="#103d38" />` 仍为废弃的旧墨绿。
- **可执行改法**：
  - 拆分语义 Token：`--accent: #6e7cff`（交互高亮）、`--ok: #34d399`（成功态，浅色 `#15803d`）；
  - Step 1 已有识别结果后，`重新识别` 和 `追加并重新识别` 降级为次级按钮 `.btn`，全屏始终保持**仅 1 个纯白主推进按钮**；
  - 用 `:not(:disabled)` 护住所有 hover/active，重修 disabled 样式（含浅色模式）：

```css
.btn:hover:not(:disabled) { /* 原 hover 样式 */ }
.btn:active:not(:disabled) { transform: translateY(1px); }
.btn-primary:disabled,
[data-theme="light"] .btn-primary:disabled {
  background: var(--surface);
  border-color: var(--line);
  color: var(--muted);
  box-shadow: none;
  opacity: 0.55;
  cursor: not-allowed;
}
```

---

#### P1-2：浅色模式不能只是“变量替换”，必须重构明暗阶梯
- **位置**：[index.css](file:///D:/知乎黑客松/web/src/index.css#L1665-L1764)
- **问题与原因**：
  1. 浅色模式下 `.step`（`--paper: #fffdfa` 叠加渐变 `#fffefb -> #fdfcf7`）比嵌套在里面的报价单 `.sheet`（`--sheet-bg: #fdfdf9`）**还更白**，造成“白纸贴在更白的纸上”，失去深色模式里“暗黑工作台托起一张白纸”的高级分层；
  2. `.stepper button:hover:not(:disabled)` 在 `1295` 行写死了 `background: rgba(255, 255, 255, 0.03)`，在浅色白底 `#fffdfa` 上完全隐形；
  3. `input::placeholder` 写死 `#5d636d` 冷蓝灰，放在浅色暖纸 `#f7f4ee` 输入框里色调不协调。
- **可执行改法**：浅色下把工作台容器设为柔和暖灰纸 `#f7f4ee`，让报价单 `.sheet` 独享纯白 `#ffffff` + crisp 边框：

```css
[data-theme="light"] {
  --bg: #efece5;
  --paper: #f8f6f0;
  --surface: #ffffff;
  --surface-soft: #f0ede4;
  --sheet-bg: #ffffff;
}
[data-theme="light"] .page .step {
  background: linear-gradient(180deg, #faf8f3 0%, #f5f2ea 100%);
  border-color: rgba(29, 28, 25, 0.09);
}
[data-theme="light"] .sheet {
  background: #ffffff;
  border-color: #d6d0c4;
}
[data-theme="light"] .stepper button:hover:not(:disabled) {
  background: rgba(29, 28, 25, 0.04);
}
[data-theme="light"] input::placeholder,
[data-theme="light"] textarea::placeholder {
  color: #8f8a80;
}
```

---

#### P1-3：Stepper 步骤圆点文字反色 Bug 与移动端溢出
- **位置**：[Stepper.tsx](file:///D:/知乎黑客松/web/src/ui/Stepper.tsx#L23-L39)、[index.css](file:///D:/知乎黑客松/web/src/index.css#L177-L187)、[index.css](file:///D:/知乎黑客松/web/src/index.css#L1272-L1314)
- **问题与原因**：
  1. `180` 行 `.stepper .current .dot` 把字色写成了 `var(--surface)`（深色下是 `#17191f` 黑灰），而 `1307` 行 `.done .dot` 是 `#fff` 白字——同样是紫蓝底 `#6e7cff`，当前步骤号是发黑的灰字，完成勾却是白字；
  2. 且在 `Stepper.tsx:35`，当前页一旦 `done[item.id]` 为 true，当前激活态也会变成 `✓`（暗黑字）而不是清晰的当前步骤号；
  3. 窄屏下 4 个 `flex: 1; white-space: nowrap; padding: 9px 16px` 会撑破 `390px` 屏幕触发横向滚动条。
- **可执行改法**：当前步始终展示数字序号、仅已离开且完成的步骤展示 `✓`；圆点高对比白字；移动端改为 `2×2` 网格或紧凑内边距 `padding: 8px 6px`。

```tsx
// Stepper.tsx:34-36
<span className="dot" aria-hidden="true">
  {item.id !== current && done[item.id] ? "✓" : item.id}
</span>
```

```css
.stepper .current .dot,
.stepper button.done .dot {
  color: #ffffff;
}
@media (max-width: 720px) {
  .stepper { display: grid; grid-template-columns: repeat(2, 1fr); }
  .stepper button { padding: 8px 10px; font-size: 12px; }
}
```

---

#### P1-4：梳理前 3 步交互路径，消除“不简单易懂”的卡点
- **位置**：[App.tsx](file:///D:/知乎黑客松/web/src/App.tsx#L60-L68)、[StepInquiry.tsx](file:///D:/知乎黑客松/web/src/steps/StepInquiry.tsx#L192-L234)、[StepFactory.tsx](file:///D:/知乎黑客松/web/src/steps/StepFactory.tsx#L119-L130)、[StepConditions.tsx](file:///D:/知乎黑客松/web/src/steps/StepConditions.tsx#L36-L72)
- **问题与原因**：
  1. **首次进入空白门槛高**：虽然交接文档说明有 LED 面板灯演示链路，但代码里 `buyerRaw` 和 `factoryRaw` 默认为空 `""`，第一次打开看到的是空白框 + 禁用的「下一步」；进到第 2 步还没操作就先看到黄色警告 chip `待补齐`，给人压迫感；
  2. **关键状态提示放错位置**：`StepInquiry.tsx:192` 的 `notice`（「当前使用离线规则提取...」或模型提取结果）放在 8 行表单**最下方**以 `12px` 灰字显示，完全不像状态提示；
  3. **多轮对话区抢占主视觉**：识别完立刻在底部摊开一个巨大的 `.append` 文本框，把「下一步」推到视野外；
  4. **第 3 步定位割裂**：第 3 步只有 2 个控件，却把「回复语气（港版/深版）」绑在“换算条件”里（用户看不到草稿，根本不懂港版深版差在哪），而且 `.rules-read` 下面没有快捷入口告诉用户“点右上角「公司规则」可改”。
- **可执行改法**：
  1. **页头或 Step 1 空白态提供「一键载入 LED 演示全流程」按钮**（或在点击「填入一段示例」后直接触发 `recognize(example)`）；Step 2 未填数据前把 `待补齐` 改为中性提示 `等待输入`（去掉黄色告警色）。
  2. `notice` 移到 `result-head` 紧下方，做成轻量状态条（区分 `model` 绿/紫、 `offline/fallback` 中性灰）。
  3. `.append` 改成默认折叠的轻量条（`+ 追加客户最新消息（多轮合并）`），点击展开。
  4. **把「回复语气（港版/深版）」从 Step 3 移到 Step 4 的回复草稿卡片上**（切换立刻见效，所见即所得）；Step 3 标题旁加 `<button className="link" onClick={openSettings}>修改公司内规 →</button>`，顺便删掉 `.hint` 冗余废话。

---

### P2｜动效节奏统一与精细度抛光

#### P2-1：修复死掉的表格行动画，去掉糊成一团的 `filter: blur()` 重绘
- **位置**：[index.css](file:///D:/知乎黑客松/web/src/index.css#L1461-L1616)、[useCountUp.ts](file:///D:/知乎黑客松/web/src/ui/useCountUp.ts#L7-L45)
- **问题与原因**：
  1. `@keyframes stepIn` 在 `1462` 行与 `1566` 行重复定义了两次；后一次给整张 `.step` 大卡片加了 `480ms` + `filter: blur(6px)`，切步骤时内部大表格与高阴影一起重绘极易卡顿，同时子级 `.field-row` 也在播 `260ms` stagger，父子动作糊在一起；
  2. `1486` 行的 `.sheet .calc tbody tr` stagger 动画**已完全失效**——因为核算表已移出 `.sheet` 到 `.cost-sheet` 中；
  3. `useCountUp` 挂载立刻跑 `420ms`，正好被 `.step` `480ms` 的模糊进场遮住；且只挂在了内部核算表，没挂在白纸单据汇总数字上。
- **可执行改法**：删去 `stepIn` 的 `filter: blur()` 与重复定义，收敛为 `220ms` 轻量位移淡入；把 `.sheet .calc` 修正为 `.cost-sheet .calc`；把主纸面的 `.sheet-summary` 单价/总额也接入 `useCountUp`。

```css
@keyframes stepIn {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: none; }
}
.page .step {
  animation: stepIn 220ms var(--ease) both;
}
.cost-sheet .calc tbody tr {
  animation: rowIn 240ms var(--ease) both;
}
```

---

#### P2-2：微交互降噪与组件对齐细节
- **位置**：[StepInquiry.tsx](file:///D:/知乎黑客松/web/src/steps/StepInquiry.tsx#L153)、[StepFactory.tsx](file:///D:/知乎黑客松/web/src/steps/StepFactory.tsx#L119-L127)、[Trace.tsx](file:///D:/知乎黑客松/web/src/ui/Trace.tsx#L25-L34)、[Settings.tsx](file:///D:/知乎黑客松/web/src/ui/Settings.tsx#L263-L265)
- **问题与原因**：
  1. 删文字留下的尾巴：`StepInquiry` 的 `<span className="chip ok">可逐项修改</span>`、`StepFactory` 的 `<span className="hint">识别后，下面每个数字都能直接改。</span>` 和 `已识别，可修改` 纯属“在解释显而易见的事情”，且行内 `hint` 在按钮旁显得杂乱；
  2. `.cost-sheet` 表格右对齐列的 `.value` 按钮把 `<small>原文</small>` 缀在数字后面、还加了虚线底线，视觉噪音大；
  3. `Settings` 头部关闭按钮还是文本方块 `关闭 ×`，在 Linear/Stripe 系抽屉里标准做法是 `32×32` 无边框/极淡边框的图标按钮 `×`。
- **可执行改法**：删去上述冗余解释 chip；`.value` 取消虚线底线，改为左侧小圆点或前置固定宽度的极简 tag，保持数字右端小数点垂直一线；抽屉右上角改为 `32×32` 图标关闭钮。

---

## 二、重点观察点专项复核（含对原预设的修正）

| 观察维度 | 实测代码现状与诊断 |
|---|---|
| **信息密度与留白** | Step 1–3 在 `940px` 容器 + `40px 44px` 内边距下留白合适；但 Step 4 全塞在一列大框里，7 块功能叠加无优先级，**应当放宽容器到 `1040px` 并拆出“对外单据 vs 内部测算”两层**。此外 Step 1 识别后默认展开的 `.missing` 与 `.append` 过度拉长首屏。 |
| **字体与数字排版** | **重要纠偏**：`--serif` 是假的（等于 `--sans`），`.sheet` 用 `"Songti SC"` 在 Windows 上会回退到粗糙的 `SimSun`。另外 `10px` 中文 `.chip` 偏小发虚；数字输入控件、`LandedCost` 摘要、`.lines` 数量列、`.rules-read` 缺 `tabular-nums`。 |
| **颜色与强调色** | `--green` 实为 `#6e7cff` 紫蓝，与成功态语义打架；Step 1 出现 3 个高亮纯白主按钮过曝；`--shadow` 变量传错导致 `.trace` 零阴影；`<a>` 标签零样式在深底刺眼。 |
| **动效节奏** | `stepIn` 重复定义且 `blur(6px)` 偏重；父子动画叠加；`.sheet .calc` 动画选择器已经失效；`.trace` 抽屉零动画而 `.settings` 抽屉有滑入动画，体感不统一。 |
| **组件细节** | 穿帮集中在：`Rules-read` 无样式、`Audit` 无样式、`DocToRules` 类名错配 + 原生文件框/checkbox、`.tabs button` 盖掉 `AI 润色` 按钮、`.btn-primary:disabled` 悬停/点击仍反馈且浅色模式下不变灰。 |
| **浅色模式** | **推翻“只是变量替换没问题”**：存在 4 处独立缺陷——① 禁用主按钮在浅色被覆盖成深黑；② 外层步卡 `#fffefb` 比里面报价单 `#fdfdf9` 还白，单据立体感消失；③ Stepper hover 的 `rgba(255,255,255,0.03)` 隐形；④ 冷灰 placeholder 贴在暖纸底上不协调。 |
| **页面叙事与单据** | 前 3 步推进逻辑成立，但首屏空态缺乏一键体验入口、第 3 步夹杂“回复语气”打断语境；**第 4 步的白纸单据没有总金额区**，削弱了“最终成品”的仪式感与可信度。 |

---

## 三、建议执行顺序（2 轮收口）

1. **第一轮（修穿帮与结构，立刻提升一个档次）**：按 **P0-1 → P0-2 → P0-3 → P0-5 → P0-4** 清理 `index.css` 覆盖层、补齐 6 处裸样式与顶栏布局、重做 Step 4 的两段式容器与白纸单据汇总栏。
2. **第二轮（做精细度与心智减负）**：按 **P1-1 → P1-2 → P1-3 → P1-4 → P2-1 → P2-2** 修好浅色模式与禁用按钮、拆出语义色、将回复语气迁往第 4 步草稿卡并收敛动效。
