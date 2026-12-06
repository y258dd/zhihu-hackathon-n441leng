/**
 * 模型接口基址。
 *
 * 默认走同源相对路径（本地 dev、Vercel 自身的 /api 函数）。
 * 生产构建默认指向已经部署好的 Vercel 函数——知乎 AI Works 这类只做静态托管的平台
 * 靠这个指针跨域调模型；要换地址，构建时给 `VITE_MODEL_BASE` 覆盖。
 */
const OVERRIDE = (import.meta.env?.VITE_MODEL_BASE ?? "").replace(/\/+$/, "");
const PRODUCTION_DEFAULT = "https://kuazhitong-workbench.vercel.app";

export const API_BASE = OVERRIDE || (import.meta.env?.PROD ? PRODUCTION_DEFAULT : "");

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}
