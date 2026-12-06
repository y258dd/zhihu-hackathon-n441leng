import { configured, preflight, send } from "./_chat.js";

export default function handler(req, res) {
  if (req.method === "OPTIONS") {
    preflight(req, res);
    return;
  }
  if (req.method !== "GET") {
    send(req, res, 405, { error: "method not allowed" });
    return;
  }
  send(req, res, 200, {
    ok: true,
    model: configured(),
    modelName: configured() ? process.env.MODEL_NAME || "deepseek-chat" : "",
  });
}
