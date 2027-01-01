import type { QuoteInput } from "../../api/types";
import { useI18n } from "../../lib/i18n";
import { addDays } from "./constants";

type SetField = <K extends keyof QuoteInput>(key: K, value: QuoteInput[K]) => void;

export function QuoteRouteCard({ form, setField }: { form: QuoteInput; setField: SetField }) {
  const { t } = useI18n();
  return (
    <div className="card no-print">
      <h2 className="sub-title">{t("Tuyến / Lịch trình", "Route / schedule")}</h2>
      <div className="form-grid">
        <label className="field"><span>{t("Điểm đi", "Origin")}</span><input className="input" aria-label="Origin" value={form.origin} onChange={(e) => setField("origin", e.target.value)} /></label>
        <label className="field"><span>{t("Cảng đi (code)", "Origin port code")}</span><input className="input" aria-label="Origin port code" value={form.originPortCode} onChange={(e) => setField("originPortCode", e.target.value.toUpperCase())} /></label>
        <label className="field"><span>{t("Điểm đến", "Destination")}</span><input className="input" aria-label="Destination" value={form.destination} onChange={(e) => setField("destination", e.target.value)} /></label>
        <label className="field"><span>{t("Cảng đến (code)", "Destination port code")}</span><input className="input" aria-label="Destination port code" value={form.destinationPortCode} onChange={(e) => setField("destinationPortCode", e.target.value.toUpperCase())} /></label>
        <label className="field"><span>{t("Hãng tàu / Carrier", "Carrier")}</span><input className="input" aria-label="Carrier" value={form.carrier} onChange={(e) => setField("carrier", e.target.value)} /></label>
        <label className="field"><span>{t("ETD", "ETD")}</span><input className="input" aria-label="ETD" placeholder="dd/mm/yyyy" value={form.etd} onChange={(e) => setField("etd", e.target.value)} /></label>
        <label className="field"><span>{t("Thời gian vận chuyển", "Transit")}</span><input className="input" aria-label="Transit" value={form.transitTime} onChange={(e) => setField("transitTime", e.target.value)} /></label>
        <label className="field"><span>{t("Free time", "Free time")}</span><input className="input" aria-label="Free time" value={form.freeTime} onChange={(e) => setField("freeTime", e.target.value)} /></label>
        <label className="field"><span>{t("Điều khoản thanh toán", "Payment terms")}</span><input className="input" aria-label="Payment terms" value={form.paymentTerms} onChange={(e) => setField("paymentTerms", e.target.value)} /></label>
        <label className="field"><span>{t("Hiệu lực", "Valid until")}</span><input className="input" aria-label="Valid until" placeholder="dd/mm/yyyy" value={form.validUntil} onChange={(e) => setField("validUntil", e.target.value)} />
          <span className="quick-inline">{[3, 7, 15].map((d) => <button key={d} type="button" className="btn btn-sm" onClick={() => setField("validUntil", addDays(d))}>{d}d</button>)}</span>
        </label>
      </div>
    </div>
  );
}
