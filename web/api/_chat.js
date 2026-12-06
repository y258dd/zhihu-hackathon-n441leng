// 共享的模型调用工具：Vercel Functions 版（Node 20+，ESM）。
// 环境变量与 server/index.mjs 一致：MODEL_BASE_URL / MODEL_API_KEY / MODEL_NAME。

export function configured() {
  return Boolean(process.env.MODEL_API_KEY && process.env.MODEL_BASE_URL);
}

export function stripFence(text) {
  return String(text)
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
}

export async function chat(messages, { timeoutMs = 15_000, jsonMode = true } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${process.env.MODEL_BASE_URL.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.MODEL_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.MODEL_NAME || "deepseek-chat",
        messages,
        temperature: 0,
        ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: controller.signal,
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`模型返回 HTTP ${response.status}`);
    const payload = JSON.parse(text);
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) throw new Error("模型返回为空");
    return content;
  } finally {
    clearTimeout(timer);
  }
}

export function send(res, status, payload) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}
