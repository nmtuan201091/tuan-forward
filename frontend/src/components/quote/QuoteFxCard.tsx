import type { FxRate, Quote, QuoteInput } from "../../api/types";
import { formatVnd } from "../../lib/format";
import { useI18n } from "../../lib/i18n";

type SetField = <K extends keyof QuoteInput>(key: K, value: QuoteInput[K]) => void;

export function QuoteFxCard({ form, setField, fxRates, quote }: { form: QuoteInput; setField: SetField; fxRates?: FxRate[]; quote?: Quote }) {
  const { t } = useI18n();
  const setRate = (code: string, value: number) => setField("fxRates", { ...(form.fxRates ?? {}), [code]: value });
  const merged: Record<string, number> = { VND: 1, USD: 25500, CNY: 3500, THB: 700, ...(form.fxRates ?? {}) };
  return (
    <div className="card no-print">
      <h2 className="sub-title">{t("Tỷ giá & quy đổi", "FX & conversion")}</h2>
      <div className="form-grid">
        {(["USD", "CNY", "THB"] as const).map((code) => (
          <label className="field" key={code}><span>{code} → VND</span><input className="input" aria-label={`${code} to VND`} type="number" min={1} value={form.fxRates?.[code] ?? merged[code]} onChange={(e) => setRate(code, Number(e.target.value))} /></label>
        ))}
      </div>
      {quote && (
        <div className="fx-converted">
          <strong>{t("Tổng theo nguyên tệ (server)", "Subtotal by currency (server)")}:</strong>{" "}
          {Object.entries(quote.subtotalByCurrency).map(([code, amount]) => (
            <span key={code} className="fx-pill">{code} {amount.toLocaleString("vi-VN")} → {formatVnd(amount * (merged[code] ?? 1))}</span>
          ))}
          <div className="cell-sub">{t("Quy đổi VND với tỷ giá đang nhập; tổng chính thức do server chốt khi lưu.", "VND conversion uses current inputs; server finalizes on save.")}</div>
        </div>
      )}
      {fxRates && <p className="cell-sub">{t("Tỷ giá hệ thống", "System FX")}: {fxRates.map((r) => `${r.code}=${r.rateToVnd.toLocaleString("vi-VN")}`).join(" · ")}</p>}
    </div>
  );
}
