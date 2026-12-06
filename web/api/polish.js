import { stripFence, chat, send } from "./_chat.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    send(res, 405, { error: "method not allowed" });
    return;
  }
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const prompt = typeof body.prompt === "string" ? body.prompt : "";
  const en = typeof body.en === "string" ? body.en : "";
  const zh = typeof body.zh === "string" ? body.zh : "";
  if (!prompt || (!en && !zh)) {
    send(res, 400, { error: "缺少 prompt 或草稿" });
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
    send(res, 200, payload);
  } catch (error) {
    send(res, 502, { error: error instanceof Error ? error.message : "润色失败" });
  }
}
