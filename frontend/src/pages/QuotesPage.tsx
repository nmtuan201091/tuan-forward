import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuotes } from "../api/hooks";
import type { Quote } from "../api/types";
import { formatVnd } from "../lib/format";
import { useI18n } from "../lib/i18n";

const STATUS_VI: Record<string, string> = { draft: "Nháp", sent: "Đã gửi", accepted: "Chấp nhận", rejected: "Từ chối", expired: "Hết hạn" };
const STATUS_EN: Record<string, string> = { draft: "Draft", sent: "Sent", accepted: "Accepted", rejected: "Rejected", expired: "Expired" };
const STATUS_ORDER = ["draft", "sent", "accepted", "rejected", "expired"];

export function QuotesPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const quotesQuery = useQuotes();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [view, setView] = useState<"list" | "board">("list");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [compareOpen, setCompareOpen] = useState(false);
  const quotes = useMemo(() => {
    const rows = quotesQuery.data ?? [];
    const keyword = q.trim().toLowerCase();
    return rows.filter((x) => (!status || x.status === status) && (!keyword || [x.id, x.customer, x.salesName, x.origin, x.destination].join(" ").toLowerCase().includes(keyword)));
  }, [quotesQuery.data, q, status]);
  const compareRows = useMemo(() => (quotesQuery.data ?? []).filter((x) => selected.has(x.id)), [quotesQuery.data, selected]);
  const toggle = (id: string) => setSelected((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else if (next.size < 3) next.add(id); return next; });

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">{t("Báo giá", "Quotations")}</h1>
          <p className="page-sub">{t("Báo giá đa tiền tệ, Incoterms, chiết khấu/VAT, lưu phiên bản server-side.", "Multi-currency quotes, Incoterms, discount/VAT, server-side versions.")}</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn" disabled={selected.size < 2} onClick={() => setCompareOpen(true)}>{t("So sánh", "Compare")} ({selected.size})</button>
          <button type="button" className="btn" onClick={() => setView((v) => (v === "list" ? "board" : "list"))}>{view === "list" ? t("Bảng theo dõi", "Follow-up board") : t("Danh sách", "List")}</button>
          <button type="button" className="btn btn-primary" onClick={() => navigate("/quotes/new")}>{t("Tạo báo giá", "New quote")}</button>
        </div>
      </div>
      <div className="card toolbar-card">
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Tìm số báo giá, khách, sales, tuyến…", "Search quote no., customer, sales, route…")} aria-label={t("Tìm báo giá", "Search quotes")} />
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t("Lọc trạng thái", "Filter status")}>
          <option value="">{t("Tất cả trạng thái", "All statuses")}</option>
          {STATUS_ORDER.map((s) => <option key={s} value={s}>{t(STATUS_VI[s], STATUS_EN[s])}</option>)}
        </select>
      </div>
      {quotesQuery.isLoading && <div className="card state-card">{t("Đang tải báo giá…", "Loading quotes…")}</div>}
      {quotesQuery.isError && <div className="card state-card error-text">{t("Không tải được báo giá.", "Could not load quotes.")}</div>}
      {!quotesQuery.isLoading && !quotesQuery.isError && quotes.length === 0 && (
        <div className="card state-card">{t("Chưa có báo giá. Bấm “Tạo báo giá” để bắt đầu.", "No quotes yet. Click “New quote” to start.")}</div>
      )}
      {view === "board" && quotes.length > 0 && (
        <div className="quote-board">
          {STATUS_ORDER.map((s) => (
            <div className="quote-board-col" key={s}>
              <h3 className="sub-title">{t(STATUS_VI[s], STATUS_EN[s])} <span className="cell-sub">({quotes.filter((x) => x.status === s).length})</span></h3>
              {quotes.filter((x) => x.status === s).map((qte) => (
                <Link key={qte.id} to={`/quotes/${qte.id}`} className="quote-board-card">
                  <strong>{qte.customer || "—"}</strong>
                  <span>{qte.id}</span>
                  <span>{qte.origin || "—"} → {qte.destination || "—"}</span>
                  <span>{formatVnd(qte.totalVnd)}</span>
                  <span className="cell-sub">{t("Hiệu lực", "Valid")}: {qte.validUntil || "—"}</span>
                </Link>
              ))}
            </div>
          ))}
        </div>
      )}
      {view === "list" && quotes.length > 0 && (
        <div className="card table-wrap">
          <table className="data-table">
            <thead><tr>
              <th>{t("Chọn", "Select")}</th><th>{t("Số báo giá", "Quote no.")}</th><th>{t("Khách", "Customer")}</th><th>{t("Tuyến", "Route")}</th><th>Incoterm</th><th>{t("Tổng (VND)", "Total (VND)")}</th><th>{t("Trạng thái", "Status")}</th><th>{t("Hiệu lực", "Valid until")}</th>
            </tr></thead>
            <tbody>
              {quotes.map((qte: Quote) => (
                <tr key={qte.id}>
                  <td><input type="checkbox" aria-label={`Select ${qte.id}`} checked={selected.has(qte.id)} onChange={() => toggle(qte.id)} /></td>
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
      {compareOpen && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label={t("So sánh báo giá", "Compare quotes")}>
          <div className="modal-box">
            <div className="modal-header"><h2 className="modal-title">{t("So sánh báo giá", "Compare quotes")}</h2><button type="button" className="btn btn-sm" onClick={() => setCompareOpen(false)}>{t("Đóng", "Close")}</button></div>
            <div className="modal-body table-wrap">
              <table className="data-table">
                <thead><tr><th>{t("Tiêu chí", "Criteria")}</th>{compareRows.map((c) => <th key={c.id}>{c.id}</th>)}</tr></thead>
                <tbody>
                  <tr><td>{t("Khách", "Customer")}</td>{compareRows.map((c) => <td key={c.id}>{c.customer}</td>)}</tr>
                  <tr><td>{t("Tuyến", "Route")}</td>{compareRows.map((c) => <td key={c.id}>{c.origin} → {c.destination}</td>)}</tr>
                  <tr><td>Incoterm</td>{compareRows.map((c) => <td key={c.id}>{c.incoterm}</td>)}</tr>
                  <tr><td>{t("Tạm tính", "Subtotal")}</td>{compareRows.map((c) => <td key={c.id}>{formatVnd(c.subtotalVnd)}</td>)}</tr>
                  <tr><td>{t("Chiết khấu", "Discount")}</td>{compareRows.map((c) => <td key={c.id}>{formatVnd(c.discountAmountVnd)}</td>)}</tr>
                  <tr><td>VAT</td>{compareRows.map((c) => <td key={c.id}>{formatVnd(c.vatAmountVnd)}</td>)}</tr>
                  <tr><td>{t("Tổng", "Total")}</td>{compareRows.map((c) => <td key={c.id}><strong>{formatVnd(c.totalVnd)}</strong></td>)}</tr>
                  <tr><td>{t("Hiệu lực", "Valid")}</td>{compareRows.map((c) => <td key={c.id}>{c.validUntil}</td>)}</tr>
                  <tr><td>{t("Trạng thái", "Status")}</td>{compareRows.map((c) => <td key={c.id}>{t(STATUS_VI[c.status] ?? c.status, STATUS_EN[c.status] ?? c.status)}</td>)}</tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
