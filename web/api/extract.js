import { stripFence, chat, preflight, send } from "./_chat.js";

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    preflight(req, res);
    return;
  }
  if (req.method !== "POST") {
    send(req, res, 405, { error: "method not allowed" });
    return;
  }
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const raw = typeof body.raw === "string" ? body.raw.trim() : "";
  const prompt = typeof body.prompt === "string" ? body.prompt : "";
  const schema = body.schema && typeof body.schema === "object" ? body.schema : null;
  if (!raw || !prompt) {
    send(req, res, 400, { error: "缺少 raw 或 prompt" });
    return;
  }
  try {
    const schemaText = schema
      ? `\n\nReturn exactly one JSON object that matches this JSON Schema. Include every top-level key (use null for absent). Do not invent other keys:\n${JSON.stringify(schema, null, 2)}`
      : "";
    const content = await chat([
      { role: "system", content: prompt + schemaText },
      { role: "user", content: raw },
    ]);
    let payload;
    try {
      payload = JSON.parse(stripFence(content));
    } catch {
      payload = JSON.parse(content);
    }
    send(req, res, 200, payload);
  } catch (error) {
    send(req, res, 502, { error: error instanceof Error ? error.message : "抽取失败" });
  }
}
