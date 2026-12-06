// 报价单导出：Word（.doc）直接下载；PDF 走浏览器的「打印 / 另存为 PDF」。
// 零依赖：Word 版是 Word 能直接识别的 HTML 文档，不引入 docx 压缩包和第三方库。

export function quotationFileName(quoteNo: string): string {
  const safe = quoteNo
    .trim()
    .replace(/[^\w.-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `Quotation-${safe || "draft"}.doc`;
}

// 报价单单据样式（与页面无关，保证 Word 打开后是一张能发的单子）
const EXPORT_STYLE = `
  @page { size: A4; margin: 18mm 16mm; }
  body { font-family: "Segoe UI", Arial, "Microsoft YaHei", sans-serif; color: #1f2a37; font-size: 12px; margin: 0; }
  article { border: 1px solid #d9d4c8; padding: 28px 32px; }
  header { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px;
    border-bottom: 2px solid #1f2a37; padding-bottom: 14px; margin-bottom: 18px; }
  .sheet-title { font-size: 22px; font-weight: 700; letter-spacing: 0.06em; }
  .sheet-title small { display: block; font-size: 11px; letter-spacing: 0.02em; color: #6b7a8c;
    font-weight: 400; margin-top: 4px; }
  .sheet-sub { font-size: 11px; color: #6b7a8c; margin-top: 6px; }
  header dl { display: grid; gap: 4px; margin: 0; text-align: right; }
  header dl div { display: flex; justify-content: flex-end; gap: 8px; }
  header dt { color: #6b7a8c; }
  header dd { margin: 0; font-weight: 600; }
  .sheet-parties { display: flex; gap: 32px; margin: 0 0 18px; }
  .sheet-parties div { flex: 1; }
  .sheet-parties span { display: block; font-size: 10px; letter-spacing: 0.08em; text-transform: uppercase; color: #6b7a8c; }
  .sheet-parties strong { display: block; margin-top: 2px; }
  .sheet-parties small { display: block; margin-top: 2px; color: #6b7a8c; }
  table { width: 100%; border-collapse: collapse; }
  .lines th { text-align: left; font-size: 10px; letter-spacing: 0.06em; text-transform: uppercase;
    color: #6b7a8c; border-bottom: 1px solid #d9d4c8; padding: 6px 8px; }
  .lines td { border-bottom: 1px solid #ece8dd; padding: 10px 8px; vertical-align: top; }
  .lines .num, .lines th.num { text-align: right; white-space: nowrap; }
  .lines small { display: block; color: #6b7a8c; margin-top: 2px; }
  .terms { display: grid; gap: 6px; margin: 18px 0 0; }
  .terms div { display: flex; gap: 12px; }
  .terms dt { min-width: 96px; color: #6b7a8c; margin: 0; }
  .terms dd { margin: 0; }
  .sheet-foot { margin-top: 22px; padding-top: 12px; border-top: 1px solid #d9d4c8;
    font-size: 11px; color: #6b7a8c; }
`;

export function wordDocumentHtml(sheetHtml: string): string {
  return [
    '<html xmlns:o="urn:schemas-microsoft-com:office:office"',
    ' xmlns:w="urn:schemas-microsoft-com:office:word"',
    ' xmlns="http://www.w3.org/TR/REC-html40">',
    '<head><meta charset="utf-8"><title>Quotation</title>',
    "<style>",
    EXPORT_STYLE,
    "</style></head><body>",
    sheetHtml,
    "</body></html>",
  ].join("");
}

export function downloadBlob(name: string, blob: Blob): void {
  if (typeof document === "undefined") return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** 把页面上那张报价单塞进 Word 版 HTML 并下载。 */
export function exportWord(sheetEl: HTMLElement, quoteNo: string): void {
  // 页面上有些控件（比如买家信息的编辑按钮和浮层）不该出现在单据里
  const clone = sheetEl.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(".no-export").forEach((node) => node.remove());
  downloadBlob(
    quotationFileName(quoteNo),
    new Blob([wordDocumentHtml(clone.outerHTML)], {
      type: "application/msword",
    }),
  );
}

/** PDF：浏览器打印对话框里选「另存为 PDF」，只打印报价单。 */
export function exportPdf(): void {
  if (typeof window !== "undefined") window.print();
}
