# 部署：让评委随时能打开

前端是纯静态 SPA（Vite + React），构建产物 `web/dist` 即可托管。两条路并行，互为备份。

## 线上会发生什么（先知道这个）

线上没有 Node 服务，`web/src/core/model.ts` 请求的相对路径 `/api/extract`、`/api/polish` 会 404，
`extractInquiryWithStatus` 自动降级到离线规则版，界面显示「已回退离线」。

- 询盘识别仍可用：中/英/越/西/阿词表都在规则层（`web/src/core/extract.ts`）
- 报价、报价单、导出 Word/Excel 全部是本地计算，不受影响
- 要线上也走大模型，得换有 serverless 的托管（见文末）

## 路线 A：Vercel（最快，自动更新）

仓库已推 GitHub：`https://github.com/y258dd/zhihu-hackathon-n441leng.git`

1. Vercel → Add New → Project → 选这个仓库
2. Root Directory 填 `web`（重要，仓库根没有 package.json）
3. Framework 会自动认成 Vite；构建命令 `npm run build`，输出目录 `dist`（`web/vercel.json` 已写死，一般不用改）
4. Node 版本选 22.x（vite 7 要求 ≥ 20.19）
5. Deploy → 得到 `https://<项目名>.vercel.app`

之后每次 push 到 main 自动重新部署。手机直接开链接就能演示。

`web/vercel.json` 还做了两件事：SPA 回退到 index.html；`/assets/*` 走一年 immutable 缓存。

## 路线 B：知乎 AI Works（官方，要审核）

1. 登录 https://www.zhihu.com/project-square → 创建作品，填基础信息
2. 选「源码发布」，**把平台给出的提示词复制给本地 Agent**（不同批次提示词不一样，先给我看一眼再打包）
3. 源码包：当前已打好在 `tmp/跨制通-工作台-AIWorks源码.zip`（`web/` 源码，不含 node_modules 和 dist）
4. 平台构建 → 先生成带 `preview` 的链接（只有作者登录可见）→ 确认发布 → 审核通过后才是公网链接

注意：审核时间不可控，别把截止时间赌在这条路上，先用路线 A 保底。

密钥不用注入：线上不调模型，`server/.env` 也不进包（`.gitignore` 已排除）。

## 更新流程

```powershell
cd D:\知乎黑客松
npm --prefix web run build   # 可选，本地先验一遍
git add -A
git commit -m "feat: xxx"
git push origin main
```

Vercel 自动重新部署；AI Works 需要重新打包上传。
