import type { QuoteInput } from "../../api/types";
import { useI18n } from "../../lib/i18n";

export function QuoteRemarksCard({ form, setForm }: { form: QuoteInput; setForm: React.Dispatch<React.SetStateAction<QuoteInput>> }) {
  const { t } = useI18n();
  return (
    <div className="card no-print">
      <h2 className="sub-title">{t("Ghi chú báo giá", "Quote remarks")}</h2>
      <label className="field"><span>Remarks {form.remarksManual ? t("(đã sửa tay)", "(manual)") : t("(tự sinh)", "(auto)")}</span>
        <textarea className="input" aria-label="Remarks" rows={4} value={form.remarks} onChange={(e) => setForm((f) => ({ ...f, remarks: e.target.value, remarksManual: true }))} />
      </label>
      <div className="page-actions"><button type="button" className="btn btn-sm" onClick={() => setForm((f) => ({ ...f, remarks: "", remarksManual: false }))}>{t("Tạo lại remarks", "Regenerate remarks")}</button></div>
    </div>
  );
}
