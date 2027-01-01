import type { Quote, QuoteInput } from "../../api/types";
import { useI18n } from "../../lib/i18n";
import { CURRENCIES, INCOTERMS } from "./constants";

type SetField = <K extends keyof QuoteInput>(key: K, value: QuoteInput[K]) => void;

export function QuoteHeaderCard({ form, setField, quote }: { form: QuoteInput; setField: SetField; quote?: Quote }) {
  const { t } = useI18n();
  return (
    <div className="card no-print">
      <h2 className="sub-title">{t("Thông tin báo giá", "Quote header")}</h2>
      <div className="form-grid">
        <label className="field"><span>{t("Khách hàng", "Customer")} *</span><input className="input" aria-label={t("Khách hàng", "Customer")} value={form.customer} onChange={(e) => setField("customer", e.target.value)} /></label>
        <label className="field"><span>{t("Sales", "Sales")}</span><input className="input" aria-label={t("Sales", "Sales")} value={form.salesName ?? ""} onChange={(e) => setField("salesName", e.target.value)} /></label>
        <label className="field"><span>{t("Viết tắt sales", "Sales initials")}</span><input className="input" aria-label="Initials" maxLength={8} value={form.salesInitials ?? ""} onChange={(e) => setField("salesInitials", e.target.value.toUpperCase())} /></label>
        <label className="field"><span>{t("Incoterm", "Incoterm")}</span><select className="input" aria-label={t("Incoterm", "Incoterm")} value={form.incoterm} onChange={(e) => setField("incoterm", e.target.value)}>{INCOTERMS.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="field"><span>{t("Phương thức", "Mode")}</span><input className="input" aria-label={t("Phương thức", "Mode")} value={form.mode} onChange={(e) => setField("mode", e.target.value)} /></label>
        <label className="field"><span>{t("Tiền tệ hiển thị", "Display currency")}</span><select className="input" aria-label={t("Tiền tệ hiển thị", "Display currency")} value={form.currency} onChange={(e) => setField("currency", e.target.value)}>{CURRENCIES.map((x) => <option key={x}>{x}</option>)}</select></label>
      </div>
      {quote && quote.warnings.length > 0 && <div className="banner banner-warn">{quote.warnings.join(" ")}</div>}
    </div>
  );
}
