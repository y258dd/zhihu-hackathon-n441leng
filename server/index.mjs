// 跨制通 · 模型代理（最小实现，零依赖）
// 只做一件事：把网页里的抽取请求转发给 OpenAI 兼容接口。
// 没有配置同款接口时直接报错，前端自动降级回规则版。
import { createServer } from "node:http";

const PORT = Number(process.env.PORT ?? 8787);
const BASE_URL = (process.env.MODEL_BASE_URL ?? "").replace(/\/+$/, "");
const API_KEY = process.env.MODEL_API_KEY ?? "";
const MODEL = process.env.MODEL_NAME ?? "";

const MAX_BODY = 1_000_000;

function reply(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error("请求体太大"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new Error("请求体不是合法 JSON"));
      }
    });
    req.on("error", reject);
  });
}

async function chat(messages, { timeoutMs = 15_000 } = {}) {
  if (!BASE_URL || !API_KEY || !MODEL) {
    throw new Error("模型未配置：设置 MODEL_BASE_URL / MODEL_API_KEY / MODEL_NAME");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages,
        temperature: 0.1,
        response_format: { type: "json_object" },
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`模型接口 ${res.status}: ${text.slice(0, 300)}`);
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      throw new Error("模型返回空内容");
    }
    return content;
  } finally {
    clearTimeout(timer);
  }
}

function stripFence(text) {
  return text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
}

async function handlePolish(req, res) {
  const body = await readBody(req);
  const prompt = typeof body.prompt === "string" ? body.prompt : "";
  const en = typeof body.en === "string" ? body.en : "";
  const zh = typeof body.zh === "string" ? body.zh : "";
  if (!prompt || (!en && !zh)) {
    reply(res, 400, { error: "缺少 prompt 或草稿" });
    return;
  }
  const content = await chat([
    { role: "system", content: prompt },
    { role: "user", content: JSON.stringify({ en, zh }) },
  ]);
  let payload;
  try {
    payload = JSON.parse(stripFence(content));
  } catch {
    throw new Error("润色结果不是合法 JSON");
  }
  reply(res, 200, payload);
}

async function handleExtract(req, res) {
  const body = await readBody(req);
  const raw = typeof body.raw === "string" ? body.raw.trim() : "";
  const prompt = typeof body.prompt === "string" ? body.prompt : "";
  const schema = body.schema && typeof body.schema === "object" ? body.schema : null;
  if (!raw || !prompt) {
    reply(res, 400, { error: "缺少 raw 或 prompt" });
    return;
  }
  // 把字段 schema 直接写进系统提示：模型必须按这个键名和嵌套结构返回，
  // 前端 applyModel 只认这些键，键名漂移会导致整条结果被丢弃。
  const schemaText = schema
    ? `\n\nReturn exactly one JSON object that matches this JSON Schema. Include every top-level key (use null for absent). Do not invent other keys:\n${JSON.stringify(schema, null, 2)}`
    : "";
  const content = await chat([
    { role: "system", content: prompt + schemaText },
    { role: "user", content: raw },
  ]);
  let payload;
  try {
    payload = JSON.parse(content);
  } catch {
    throw new Error("模型没有返回合法 JSON");
  }
  reply(res, 200, payload);
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");

  if (req.method === "GET" && url.pathname === "/api/health") {
    reply(res, 200, {
      ok: true,
      model: Boolean(BASE_URL && API_KEY && MODEL),
      modelName: MODEL || null,
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/polish") {
    handlePolish(req, res).catch((error) => {
      reply(res, 502, { error: error instanceof Error ? error.message : "润色失败" });
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/extract") {
    handleExtract(req, res).catch((error) => {
      reply(res, 502, { error: error instanceof Error ? error.message : "抽取失败" });
    });
    return;
  }

  reply(res, 404, { error: "not found" });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[model-proxy] listening on http://127.0.0.1:${PORT}`);
  console.log(
    `[model-proxy] model ${BASE_URL && API_KEY && MODEL ? `已配置：${MODEL}` : "未配置（前端会自动降级为规则版）"}`,
  );
});
