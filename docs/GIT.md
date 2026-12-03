# 仓库使用约定

> 仓库地址：`[待填：建好后贴这里]`
> 建仓人：望天 ｜ 最后更新：2026-12-03

## 0. 建仓要求（建之前先看一眼）

- **私有仓库**（同于提交前不能公开代码）
- **不要勾选** "Add a README" / .gitignore / license，空仓库最好，我们本地已经有初始 commit
- 建完把队友加进 collaborator，权限给 Write 就够

## 1. 首次拉取

```powershell
git clone <仓库地址> D:\知乎黑客松
cd D:\知乎黑客松
```

已经有本地目录、只差连远程的：

```powershell
git remote add origin <仓库地址>
git push -u origin main
```

## 2. 分支（三人并行不打架）

| 分支 | 谁 | 内容 |
|---|---|---|
| `main` | 只接受合并 | 永远可跑，永远能 build |
| `feat/ui` | A 队友甲 | `web/src/ui/**`、`App.tsx`、`index.css` |
| `feat/semantics` | B 队友乙 | `extract.ts`、`draft.ts`、`samples/**` |
| `feat/delivery` | C 望天 | `data/**`、`server/**`、部署配置 |
| `chore/docs` | 我（AI） | `docs/**`、`rules.json`、引擎、review 意见 |

规矩：**不直接往 main commit**。做完一个能跑的小块就 push 自己的分支，由队长或我合并。合并前先在群里说「我要合 X」，负责人 pull、跑测试、再 fast-forward。

## 3. 文件归属（和 TEAM.md §3 一致，冲突以这里为准）

一个文件只有一个 owner。两个人想改同一个文件 → 停下，由 owner 改，另一个人提需求。

公共文件：`types.ts`、`package.json`、`vite.config.ts`、`tsconfig.json`。改之前群里有话说一句，改完立刻 push。

**`types.ts` 的任何字段变更，必须先找我确认。** 这是三个人并行唯一的公共底座。

## 4. commit 规范

```
<范围>: <改了什么>

<为什么>（可选，一行就够）
```

范围用 `ui` / `core` / `extract` / `data` / `docs`。例：

- `core: 换算单新增港杂分摊行`
- `ui: 溯源面板接上 Traced.origin`
- `extract: 英文询盘补 span 定位`

一次 commit 一件事。宁可四个小 commit，不要一个「update」。

## 5. 冲突处理

1. `git pull --rebase` 再 push，别用 merge 提交污染历史
2. 冲突文件如果跨 owner → 不要自己硬改，喊对方一起看
3. 实在解不开：`git stash`，在群里说清楚，先不 push

## 6. 不进仓库的东西

`.gitignore` 已经挡掉了：`node_modules/`、`dist/`、`tmp/`、`techguide/图片和附件/`（几十 MB 的官方图）、`*.zip`、`.env`。

**密钥永远不进仓库。** Access Secret 只放 `server/.env`（已忽略）。提交前 grep 一遍：

```powershell
git grep -i -E "secret|d074|authorization" -- ':!docs' ':!*.md'
```

## 7. 每天两次同步（同 TEAM.md §7）

- 早 10:00：push 自己的分支 + 群里说「今天做 X」
- 晚 22:00：push + 群里说「做完 Y，卡在 Z」
- 卡住超过 30 分钟就喊人，不要硬扛到晚上
