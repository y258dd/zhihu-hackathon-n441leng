/**
 * 模型接口基址。
 *
 * 默认走同源相对路径（本地 dev、Vercel 自身的 /api 函数）。
 * 部署到只做静态托管的平台（如知乎 AI Works）时，用构建参数
 * `VITE_MODEL_BASE=https://<vercel 域名>` 指到真正能跑函数的地址。
 */
export const API_BASE = (import.meta.env?.VITE_MODEL_BASE ?? "").replace(/\/+$/, "");

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}
