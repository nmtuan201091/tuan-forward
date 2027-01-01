import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { usePublicPortal } from "../api/hooks";
import { errorText } from "../components/ui";
import { formatVnd } from "../lib/format";
import { useI18n } from "../lib/i18n";

export function PortalPage() {
  const { token } = useParams();
  const { t } = useI18n();
  const query = usePublicPortal(token ?? null);
  useEffect(() => { document.title = "TunForwarder — Không gian khách hàng"; }, []);
  const data = query.data;
  return (
    <div className="public-shell">
      <header className="public-header"><Link to="/site"><strong>TunForwarder</strong></Link><nav><Link to="/site">{t("Trang chủ", "Home")}</Link><Link to="/quote-request">{t("Yêu cầu báo giá", "Request a quote")}</Link></nav></header>
      <main className="public-main narrow">
        <h1 className="page-title">{t("Không gian khách hàng", "Customer portal")}</h1>
        {query.isLoading && <div className="card state-card">{t("Đang tải dữ liệu…", "Loading…")}</div>}
        {query.isError && <div className="banner banner-danger" role="alert">{errorText(query.error)}</div>}
        {data && data.kind === "shipment" && data.shipment && (
          <div className="card">
            <h2 className="sub-title">{data.shipment.id} · {data.shipment.customer}</h2>
            <div className="detail-grid">
              <div><span>{t("Tuyến", "Route")}</span><strong>{data.shipment.origin || "—"} → {data.shipment.destination || "—"}</strong></div>
              <div><span>{t("Chặng", "Stage")}</span><strong>{data.shipment.stage}</strong></div>
              <div><span>{t("Phương thức", "Mode")}</span><strong>{data.shipment.mode}</strong></div>
              <div><span>ETD / ETA</span><strong>{data.shipment.etd || "—"} → {data.shipment.eta || "—"}</strong></div>
              <div><span>{t("Hãng tàu", "Carrier")}</span><strong>{data.shipment.carrier || "—"}</strong></div>
              <div><span>{t("Tàu / Chuyến", "Vessel / Voyage")}</span><strong>{data.shipment.vessel || "—"} {data.shipment.voyage || ""}</strong></div>
              <div><span>Booking</span><strong>{data.shipment.bookingNo || "—"}</strong></div>
              <div><span>{t("Container", "Containers")}</span><strong>{data.shipment.containers.map((c) => `${c.quantity}×${c.type}`).join(", ") || "—"}</strong></div>
            </div>
            <h3 className="sub-title">{t("Chứng từ", "Documents")}</h3>
            {data.shipment.documents.length === 0 ? <p className="empty-note">{t("Chưa có chứng từ.", "No documents yet.")}</p> : <ul>{data.shipment.documents.map((d, i) => <li key={i}>{d.name} <span className="cell-sub">({d.kind})</span></li>)}</ul>}
            <p className="cell-sub">{t("Link hết hạn lúc", "Link expires at")}: {data.expiresAt}</p>
          </div>
        )}
        {data && data.kind === "quote" && data.quote && (
          <div className="card">
            <h2 className="sub-title">{data.quote.id} · {data.quote.customer}</h2>
            <div className="detail-grid">
              <div><span>{t("Tuyến", "Route")}</span><strong>{data.quote.origin || "—"} → {data.quote.destination || "—"}</strong></div>
              <div><span>Incoterm</span><strong>{data.quote.incoterm}</strong></div>
              <div><span>{t("Hiệu lực", "Valid until")}</span><strong>{data.quote.validUntil || "—"}</strong></div>
              <div><span>{t("Tổng", "Total")}</span><strong>{formatVnd(data.quote.totalVnd)}</strong></div>
            </div>
            <div className="table-wrap"><table className="data-table"><thead><tr><th>{t("Hạng mục", "Description")}</th><th>Qty</th><th>Unit</th><th>Unit price</th><th>{t("Thành tiền", "Amount")}</th></tr></thead>
              <tbody>{data.quote.lines.map((l) => <tr key={l.id}><td>{l.description}</td><td>{l.qty}</td><td>{l.unit}</td><td>{l.unitPrice.toLocaleString("vi-VN")} {l.currency}</td><td>{l.amount.toLocaleString("vi-VN")} {l.currency}</td></tr>)}</tbody></table></div>
            <p><strong>Subtotal:</strong> {formatVnd(data.quote.subtotalVnd)} · <strong>Discount:</strong> {formatVnd(data.quote.discountAmountVnd)} · <strong>VAT:</strong> {formatVnd(data.quote.vatAmountVnd)} · <strong>TOTAL:</strong> {formatVnd(data.quote.totalVnd)}</p>
            <p className="cell-sub">{t("Link hết hạn lúc", "Link expires at")}: {data.expiresAt}</p>
          </div>
        )}
      </main>
      <footer className="public-footer">© 2027 TunForwarder · {t("Liên kết có thời hạn; không chia sẻ công khai.", "Time-limited link; do not share publicly.")}</footer>
    </div>
  );
}
