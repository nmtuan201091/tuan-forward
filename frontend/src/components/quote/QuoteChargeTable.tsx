import type { QuoteInput, QuoteLineInput, RateCard } from "../../api/types";
import { formatVnd } from "../../lib/format";
import { useI18n } from "../../lib/i18n";
import { CURRENCIES, SEGMENTS } from "./constants";

export function QuoteChargeTable({
  lines, form, priceLibrary, onSetLine, onMoveLine, onRemoveLine, onAddLine, onAddFromLibrary, onUndo, canUndo,
}: {
  lines: QuoteLineInput[];
  form: QuoteInput;
  priceLibrary: RateCard[];
  onSetLine: (idx: number, patch: Partial<QuoteLineInput>) => void;
  onMoveLine: (idx: number, dir: -1 | 1) => void;
  onRemoveLine: (idx: number) => void;
  onAddLine: () => void;
  onAddFromLibrary: (cardId: string) => void;
  onUndo: () => void;
  canUndo: boolean;
}) {
  const { t } = useI18n();
  const segLabel: Record<string, string> = { origin: t("Điểm đi", "Origin"), freight: t("Cước biển / Freight", "Freight"), destination: t("Điểm đến", "Destination") };
  const fx: Record<string, number> = { VND: 1, USD: 25500, CNY: 3500, THB: 700, ...(form.fxRates ?? {}) };
  const groupTotals = Object.fromEntries(SEGMENTS.map((s) => [s.id, 0])) as Record<string, number>;
  let total = 0;
  lines.forEach((line) => {
    const amount = (Number(line.qty) || 0) * (Number(line.unitPrice) || 0) * (fx[line.currency] ?? 1);
    groupTotals[line.segment] = (groupTotals[line.segment] ?? 0) + amount;
    total += amount;
  });
  return (
    <div className="card no-print">
      <div className="card-head-row">
        <h2 className="sub-title">{t("Chi phí theo chặng", "Charge lines")}</h2>
        <div className="row-actions">
          <select className="input" aria-label={t("Thêm phí từ thư viện", "Add from price library")} value="" onChange={(e) => onAddFromLibrary(e.target.value)}>
            <option value="">{t("Thêm phí từ thư viện…", "Add from price library…")}</option>
            {priceLibrary.map((card) => <option key={card.id} value={card.id}>{card.mode} — {card.unit}</option>)}
          </select>
          <button type="button" className="btn btn-sm" disabled={!canUndo} onClick={onUndo}>{t("Hoàn tác", "Undo")}</button>
          <button type="button" className="btn btn-sm" onClick={onAddLine}>{t("Thêm dòng", "Add line")}</button>
        </div>
      </div>
      <div className="table-wrap">
        <table className="data-table quote-lines-table">
          <thead><tr><th>{t("Chặng", "Segment")}</th><th>{t("Mô tả", "Description")}</th><th>{t("SL", "Qty")}</th><th>{t("Đơn vị", "Unit")}</th><th>{t("Tiền tệ", "Currency")}</th><th>{t("Đơn giá", "Unit price")}</th><th>{t("Trách nhiệm", "Responsibility")}</th><th>{t("Tuỳ chọn", "Opt.")}</th><th /></tr></thead>
          <tbody>
            {lines.map((line, idx) => (
              <tr key={idx}>
                <td><select className="input" aria-label="Segment" value={line.segment} onChange={(e) => onSetLine(idx, { segment: e.target.value as QuoteLineInput["segment"] })}>{SEGMENTS.map((s) => <option key={s.id} value={s.id}>{"①②③"[["origin", "freight", "destination"].indexOf(s.id)]} {segLabel[s.id] ?? s.id}</option>)}</select></td>
                <td><input className="input" aria-label="Description" list="quote-price-options" value={line.description} onChange={(e) => onSetLine(idx, { description: e.target.value })} /></td>
                <td><input className="input qty" aria-label="Qty" type="number" min={0} value={line.qty} onChange={(e) => onSetLine(idx, { qty: Number(e.target.value) })} /></td>
                <td><input className="input" aria-label="Unit" value={line.unit} onChange={(e) => onSetLine(idx, { unit: e.target.value })} /></td>
                <td><select className="input" aria-label="Currency" value={line.currency} onChange={(e) => onSetLine(idx, { currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></td>
                <td><input className="input" aria-label="Unit price" type="number" min={0} value={line.unitPrice} onChange={(e) => onSetLine(idx, { unitPrice: Number(e.target.value) })} /></td>
                <td><select className="input" aria-label="Responsibility" value={line.responsibility} onChange={(e) => onSetLine(idx, { responsibility: e.target.value as QuoteLineInput["responsibility"] })}><option value="seller">Seller</option><option value="buyer">Buyer</option></select></td>
                <td><input type="checkbox" checked={line.optional} onChange={(e) => onSetLine(idx, { optional: e.target.checked })} aria-label={t("Tuỳ chọn", "Optional")} /></td>
                <td><div className="row-actions"><button type="button" className="btn btn-sm" aria-label="Move up" onClick={() => onMoveLine(idx, -1)}>↑</button><button type="button" className="btn btn-sm" aria-label="Move down" onClick={() => onMoveLine(idx, 1)}>↓</button><button type="button" className="btn btn-sm btn-danger" onClick={() => onRemoveLine(idx)}>{t("Xoá", "Remove")}</button></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <datalist id="quote-price-options">{priceLibrary.map((card) => <option key={card.id} value={card.mode} />)}</datalist>
      {lines.length === 0 && <p className="empty-note">{t("Chưa có dòng chi phí.", "No charge lines yet.")}</p>}
      {lines.length > 0 && (
        <div className="mini-stats charge-group-stats">
          {SEGMENTS.map((s) => (
            <div key={s.id}><span>{segLabel[s.id] ?? s.id}</span><strong>{formatVnd(groupTotals[s.id] ?? 0)}</strong><span className="cell-sub">{total > 0 ? `${(((groupTotals[s.id] ?? 0) / total) * 100).toFixed(1)}%` : "0%"}</span></div>
          ))}
          <div><span>{t("Tạm tính", "Subtotal")}</span><strong>{formatVnd(total)}</strong></div>
        </div>
      )}
    </div>
  );
}
