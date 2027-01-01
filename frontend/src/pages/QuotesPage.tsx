import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuotes } from "../api/hooks";
import type { Quote } from "../api/types";
import { formatVnd } from "../lib/format";
import { useI18n } from "../lib/i18n";

const STATUS_VI: Record<string, string> = { draft: "Nháp", sent: "Đã gửi", accepted: "Chấp nhận", rejected: "Từ chối", expired: "Hết hạn" };
const STATUS_EN: Record<string, string> = { draft: "Draft", sent: "Sent", accepted: "Accepted", rejected: "Rejected", expired: "Expired" };

export function QuotesPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const quotesQuery = useQuotes();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const quotes = useMemo(() => {
    const rows = quotesQuery.data ?? [];
    const keyword = q.trim().toLowerCase();
    return rows.filter((x) => (!status || x.status === status) && (!keyword || [x.id, x.customer, x.salesName, x.origin, x.destination].join(" ").toLowerCase().includes(keyword)));
  }, [quotesQuery.data, q, status]);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">{t("Báo giá", "Quotations")}</h1>
          <p className="page-sub">{t("Báo giá đa tiền tệ, Incoterms, chiết khấu/VAT, lưu phiên bản server-side.", "Multi-currency quotes, Incoterms, discount/VAT, server-side versions.")}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => navigate("/quotes/new")}>
          {t("Tạo báo giá", "New quote")}
        </button>
      </div>
      <div className="card toolbar-card">
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Tìm số báo giá, khách, sales, tuyến…", "Search quote no., customer, sales, route…")} aria-label={t("Tìm báo giá", "Search quotes")} />
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t("Lọc trạng thái", "Filter status")}>
          <option value="">{t("Tất cả trạng thái", "All statuses")}</option>
          {Object.keys(STATUS_VI).map((s) => <option key={s} value={s}>{t(STATUS_VI[s], STATUS_EN[s])}</option>)}
        </select>
      </div>
      {quotesQuery.isLoading && <div className="card state-card">{t("Đang tải báo giá…", "Loading quotes…")}</div>}
      {quotesQuery.isError && <div className="card state-card error-text">{t("Không tải được báo giá.", "Could not load quotes.")}</div>}
      {!quotesQuery.isLoading && !quotesQuery.isError && quotes.length === 0 && (
        <div className="card state-card">{t("Chưa có báo giá. Bấm “Tạo báo giá” để bắt đầu.", "No quotes yet. Click “New quote” to start.")}</div>
      )}
      {quotes.length > 0 && (
        <div className="card table-wrap">
          <table className="data-table">
            <thead><tr>
              <th>{t("Số báo giá", "Quote no.")}</th><th>{t("Khách", "Customer")}</th><th>{t("Tuyến", "Route")}</th><th>Incoterm</th><th>{t("Tổng (VND)", "Total (VND)")}</th><th>{t("Trạng thái", "Status")}</th><th>{t("Hiệu lực", "Valid until")}</th>
            </tr></thead>
            <tbody>
              {quotes.map((qte: Quote) => (
                <tr key={qte.id}>
                  <td><Link to={`/quotes/${qte.id}`} className="link-like fw-600">{qte.id}</Link></td>
                  <td>{qte.customer}<div className="cell-sub">{qte.salesName}</div></td>
                  <td>{qte.origin || "—"} → {qte.destination || "—"}</td>
                  <td>{qte.incoterm}</td>
                  <td className="tabular fw-600">{formatVnd(qte.totalVnd)}</td>
                  <td><span className={`badge ${qte.status === "accepted" ? "badge-ok" : qte.status === "rejected" ? "badge-danger" : "badge-info"}`}>{t(STATUS_VI[qte.status] ?? qte.status, STATUS_EN[qte.status] ?? qte.status)}</span></td>
                  <td>{qte.validUntil || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
