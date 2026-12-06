import type { InquiryModel } from "./extract";
import { apiUrl } from "./apiBase.ts";

/**
 * 后端模型抽取适配器�? * 调不通或超时时抛错，�?extractInquiryWithStatus 自动降级回规则版�? */
export function createBackendModel(): InquiryModel {
  return async ({ raw, kind, prompt, schema, signal }) => {
    const response = await fetch(apiUrl("/api/extract"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ raw, kind, prompt, schema }),
      signal,
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(`模型服务 ${response.status}${detail ? `�?{detail.slice(0, 120)}` : ""}`);
    }
    return response.json();
  };
}
