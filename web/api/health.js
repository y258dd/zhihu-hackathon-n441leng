import { configured, send } from "./_chat.js";

export default function handler(req, res) {
  if (req.method !== "GET") {
    send(res, 405, { error: "method not allowed" });
    return;
  }
  send(res, 200, {
    ok: true,
    model: configured(),
    modelName: configured() ? process.env.MODEL_NAME || "deepseek-chat" : "",
  });
}
