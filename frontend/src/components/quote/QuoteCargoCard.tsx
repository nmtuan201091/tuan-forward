import type { QuoteInput } from "../../api/types";
import { useI18n } from "../../lib/i18n";

type SetField = <K extends keyof QuoteInput>(key: K, value: QuoteInput[K]) => void;

export function QuoteCargoCard({ form, setField }: { form: QuoteInput; setField: SetField }) {
  const { t } = useI18n();
  return (
    <div className="card no-print">
      <h2 className="sub-title">{t("Hàng hoá / Phương tiện", "Cargo / equipment")}</h2>
      <div className="form-grid">
        <label className="field"><span>{t("Phương thức", "Mode")}</span><input className="input" aria-label="Quote mode" value={form.mode} onChange={(e) => setField("mode", e.target.value)} /></label>
        <label className="field"><span>{t("Trọng lượng (kg)", "Gross weight (kg)")}</span><input className="input" aria-label="Gross weight" type="number" min={0} value={form.grossWeight ?? 0} onChange={(e) => setField("grossWeight", Number(e.target.value))} /></label>
        <label className="field"><span>CBM</span><input className="input" aria-label="CBM" type="number" min={0} value={form.cbm ?? 0} onChange={(e) => setField("cbm", Number(e.target.value))} /></label>
        <label className="field"><span>{t("Xe tải / tài xế", "Truck / trucker")}</span><input className="input" aria-label="Quote truck" value={form.truck ?? ""} onChange={(e) => setField("truck", e.target.value)} /></label>
      </div>
    </div>
  );
}
