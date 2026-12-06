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
  const prompt = typeof body.prompt === "string" ? body.prompt : "";
  const en = typeof body.en === "string" ? body.en : "";
  const zh = typeof body.zh === "string" ? body.zh : "";
  if (!prompt || (!en && !zh)) {
    send(req, res, 400, { error: "缺少 prompt 或草稿" });
    return;
  }
  try {
    const content = await chat([
      { role: "system", content: prompt },
      { role: "user", content: JSON.stringify({ en, zh }) },
    ]);
    let payload;
    try {
      payload = JSON.parse(stripFence(content));
    } catch {
      payload = JSON.parse(content);
    }
    send(req, res, 200, payload);
  } catch (error) {
    send(req, res, 502, { error: error instanceof Error ? error.message : "润色失败" });
  }
}
