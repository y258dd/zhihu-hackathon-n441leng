# 模型代理后端

零依赖 Node 服务，把 `/api/extract` 的请求转给 OpenAI 兼容接口。

## 启动

```powershell
cd D:\知乎黑客松
Copy-Item server\.env.example server\.env   # 首次
# 编辑 server/.env 填 MODEL_BASE_URL / MODEL_API_KEY / MODEL_NAME
& 'C:\Program Files\nodejs\node.exe' --env-file=server/.env server/index.mjs
```

没配 key 也能起，`/api/health` 会显示 `model: false`；前端识别时会自动降级为规则版。

## 端点

- `GET /api/health` → `{ ok, model, modelName }`
- `POST /api/extract` → `{ raw, kind, prompt, schema }` → 模型返回的 JSON 对象

## 前端配套

`web/vite.config.ts` 里 `/api` 代理到 `127.0.0.1:8787`；
`web/src/core/model.ts` 是抓取适配器，抛错时 `extractInquiryWithStatus` 自动降级。
