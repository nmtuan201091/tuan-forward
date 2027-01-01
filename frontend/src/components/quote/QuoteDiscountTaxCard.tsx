import type { QuoteInput } from "../../api/types";
import { useI18n } from "../../lib/i18n";

type SetField = <K extends keyof QuoteInput>(key: K, value: QuoteInput[K]) => void;

export function QuoteDiscountTaxCard({ form, setField }: { form: QuoteInput; setField: SetField }) {
  const { t } = useI18n();
  return (
    <div className="card no-print">
      <h2 className="sub-title">{t("Chiết khấu & VAT", "Discount & VAT")}</h2>
      <div className="form-grid">
        <label className="field"><span>{t("Loại chiết khấu", "Discount type")}</span><select className="input" aria-label="Discount type" value={form.discountType} onChange={(e) => setField("discountType", e.target.value as QuoteInput["discountType"])}><option value="percent">%</option><option value="amount">VND</option></select></label>
        <label className="field"><span>{t("Chiết khấu", "Discount")}</span><input className="input" aria-label="Discount" type="number" min={0} value={form.discountValue} onChange={(e) => setField("discountValue", Number(e.target.value))} /></label>
        <label className="field"><span>VAT %</span><input className="input" aria-label="VAT" type="number" min={0} max={100} value={form.vatRate} onChange={(e) => setField("vatRate", Number(e.target.value))} />
          <span className="quick-inline">{[0, 2, 5, 8, 10].map((v) => <button key={v} type="button" className="btn btn-sm" onClick={() => setField("vatRate", v)}>{v}%</button>)}</span>
        </label>
        <label className="field"><span>{t("Phạm vi VAT", "VAT scope")}</span><select className="input" aria-label="VAT scope" value={form.vatScope} onChange={(e) => setField("vatScope", e.target.value as QuoteInput["vatScope"])}><option value="all">{t("Tất cả", "All")}</option><option value="vnd">{t("Chỉ VND", "VND only")}</option></select></label>
      </div>
      <p className="cell-sub">{t("Thứ tự: chiết khấu trước thuế → VAT; tổng cuối do server tính.", "Order: discount before tax → VAT; server computes totals.")}</p>
    </div>
  );
}
