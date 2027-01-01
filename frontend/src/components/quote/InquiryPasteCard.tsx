import { useState } from "react";
import { useParseInquiry } from "../../api/hooks";
import { errorText } from "../ui";
import { useI18n } from "../../lib/i18n";

export function InquiryPasteCard({ onApply }: { onApply: (fields: Record<string, unknown>) => void }) {
  const { t } = useI18n();
  const parse = useParseInquiry();
  const [text, setText] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setError(null); setWarnings([]);
    if (!text.trim()) { setError(t("Dán nội dung inquiry trước.", "Paste inquiry text first.")); return; }
    try {
      const res = await parse.mutateAsync(text);
      onApply(res.fields);
      setWarnings(res.warnings);
    } catch (err) { setError(errorText(err)); }
  };
  return (
    <div className="card no-print">
      <h2 className="sub-title">{t("Dán inquiry → điền form", "Paste inquiry → prefill")}</h2>
      <label className="field"><span>{t("Email / tin nhắn khách", "Customer email / message")}</span>
        <textarea className="input" rows={4} aria-label="Inquiry text" value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="page-actions"><button type="button" className="btn btn-sm" disabled={parse.isPending} onClick={() => void run()}>{t("Phân tích & điền", "Parse & prefill")}</button></div>
      {error && <div className="banner banner-danger">{error}</div>}
      {warnings.map((w) => <div key={w} className="banner banner-warn">{w}</div>)}
    </div>
  );
}
