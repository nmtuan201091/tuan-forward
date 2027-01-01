import type { Quote, QuoteInput } from "../../api/types";
import { formatVnd } from "../../lib/format";
import { useI18n } from "../../lib/i18n";

export function QuotePreviewSheet({ quote, form }: { quote?: Quote; form: QuoteInput }) {
  const { t } = useI18n();
  return (
    <div className="card quote-print">
      <div className="quote-print-head"><h2>BÁO GIÁ / QUOTATION</h2><div><strong>Ref:</strong> {quote?.id ?? "(chưa lưu)"}<br /><strong>Ngày / Date:</strong> {quote?.createdAt ?? "—"}<br /><strong>Hiệu lực / Valid until:</strong> {quote?.validUntil ?? form.validUntil ?? "—"}</div></div>
      <p><strong>Khách hàng / Customer:</strong> {quote?.customer ?? form.customer}<br /><strong>Sales:</strong> {quote?.salesName ?? form.salesName}<br /><strong>Tuyến / Route:</strong> {quote?.origin ?? form.origin} → {quote?.destination ?? form.destination}<br /><strong>Incoterm:</strong> {quote?.incoterm ?? form.incoterm} · <strong>Mode:</strong> {quote?.mode ?? form.mode} · <strong>Carrier:</strong> {quote?.carrier ?? form.carrier}</p>
      <table className="data-table"><thead><tr><th>#</th><th>{t("Hạng mục", "Description")}</th><th>Qty</th><th>Unit</th><th>Unit price</th><th>{t("Thành tiền", "Amount")}</th></tr></thead>
        <tbody>{(quote?.lines ?? []).map((line, i) => <tr key={line.id}><td>{i + 1}</td><td>{line.description}</td><td>{line.qty}</td><td>{line.unit}</td><td>{line.unitPrice.toLocaleString("vi-VN")} {line.currency}</td><td>{line.amount.toLocaleString("vi-VN")} {line.currency}</td></tr>)}</tbody></table>
      {quote && <p><strong>Subtotal:</strong> {formatVnd(quote.subtotalVnd)} · <strong>Discount:</strong> {formatVnd(quote.discountAmountVnd)} · <strong>VAT:</strong> {formatVnd(quote.vatAmountVnd)} · <strong>TỔNG / TOTAL:</strong> {formatVnd(quote.totalVnd)}</p>}
      <p><strong>Điều khoản / Terms:</strong> {quote?.paymentTerms || form.paymentTerms}<br /><strong>Ghi chú / Remarks:</strong> {quote?.remarks || form.remarks}</p>
      <p className="cell-sub">{t("Hiệu lực theo điều kiện báo giá; tỷ giá có thể thay đổi theo thời điểm.", "Subject to quote conditions; FX may change.")}</p>
    </div>
  );
}
