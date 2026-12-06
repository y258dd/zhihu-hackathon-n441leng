import { useRef, useState } from "react";
import type { Rule } from "../core/types";
import { rulesFromDocument } from "./docRules";

const CATEGORY_LABELS: Record<string, string> = {
  tax: "税务",
  incoterm: "贸易术语",
  certification: "认证",
  origin: "原产地",
  fx: "汇率",
  commercial: "商务",
};

export function DocToRules({ onImport }: { onImport: (rules: Rule[]) => void }) {
  const [doc, setDoc] = useState("");
  const [parsed, setParsed] = useState<Rule[]>([]);
  const [checked, setChecked] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [fileName, setFileName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  function loadFile(file: File | undefined) {
    if (!file) return;
    setFileName(file.name);
    setError("");
    const reader = new FileReader();
    reader.onload = () => setDoc(String(reader.result ?? ""));
    reader.onerror = () => setError("文件读不出来，换一份 .txt 或 .md 试试。");
    reader.readAsText(file);
  }

  function parse() {
    if (!doc.trim()) {
      setError("先把规则文档粘进来，或者选一个 .txt / .md 文件。");
      return;
    }
    const rules = rulesFromDocument(doc);
    if (rules.length === 0) {
      setError("没切出可用的条款，试试按条款分行或分条粘贴。");
      return;
    }
    setParsed(rules);
    setChecked(rules.map((rule) => rule.id));
    setError("");
  }

  function toggle(id: string) {
    setChecked((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  function add() {
    const picked = parsed.filter((rule) => checked.includes(rule.id));
    if (picked.length === 0) {
      setError("至少勾一条再导入。");
      return;
    }
    onImport(picked);
    setParsed([]);
    setChecked([]);
    setDoc("");
    setFileName("");
    setError("");
  }

  return (
    <div className="doc-tools">
      <label className="doc-file">
        <span className="btn btn-sm">上传规则文档（.txt / .md）</span>
        <input
          ref={fileRef}
          className="sr-only"
          type="file"
          accept=".txt,.md,text/plain,text/markdown"
          onChange={(event) => loadFile(event.target.files?.[0])}
        />
        {fileName && <small>已读取：{fileName}</small>}
      </label>
      <textarea
        className="settings-input doc-textarea"
        value={doc}
        placeholder={"或直接粘贴规则原文，例如：\n1. 所有出口报价按 13% 增值税核算……\n2. 发往欧盟的灯具必须……"}
        rows={6}
        onChange={(event) => setDoc(event.target.value)}
      />

      <div className="doc-actions">
        <button className="btn" type="button" onClick={parse}>
          解析成规则
        </button>
        {parsed.length > 0 && (
          <button className="btn btn-primary" type="button" onClick={add}>
            把勾选的 {checked.length} 条加入规则库
          </button>
        )}
      </div>

      {error && <p className="alert small">{error}</p>}

      {parsed.length > 0 && (
        <ul className="doc-rules">
          {parsed.map((rule) => (
            <li key={rule.id} className="doc-rule">
              <input
                type="checkbox"
                checked={checked.includes(rule.id)}
                onChange={() => toggle(rule.id)}
                aria-label={`选择：${rule.title}`}
              />
              <div>
                <div className="doc-rule-head">
                  <strong>{rule.title}</strong>
                  <span className={`chip chip-${rule.category}`}>
                    {CATEGORY_LABELS[rule.category] ?? rule.category}
                  </span>
                </div>
                <p className="doc-rule-body">{rule.statement}</p>
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="hint">
        解析是启发式的：按空行、编号和标题切段，分类靠关键词。每一条都会标“待确认”，导入后请逐条看一遍再用。
      </p>
    </div>
  );
}
