import { useState } from "react";
import { useQuoteRequests, useUpdateQuoteRequest } from "../api/hooks";
import type { QuoteRequest } from "../api/types";
import { errorText } from "../components/ui";
import { useI18n } from "../lib/i18n";

const STATUS = ["new", "contacted", "quoted", "closed"];

export function LeadsPage() {
  const { t } = useI18n();
  const query = useQuoteRequests();
  const update = useUpdateQuoteRequest();
  const [error, setError] = useState<string | null>(null);
  const rows = query.data ?? [];
  const patch = async (row: QuoteRequest, patchData: { status?: string; assignedTo?: string; notes?: string }) => {
    setError(null);
    try { await update.mutateAsync({ id: row.id, patch: patchData }); } catch (err) { setError(errorText(err)); }
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1 className="page-title">{t("Yêu cầu báo giá", "Quote requests")}</h1><p className="page-sub">{t("Lead từ form công khai", "Leads from public form")}</p></div></div>
      {error && <div className="banner banner-danger">{error}</div>}
      {query.isLoading && <div className="card state-card">{t("Đang tải…", "Loading…")}</div>}
      {!query.isLoading && rows.length === 0 && <div className="card state-card">{t("Chưa có yêu cầu.", "No requests yet.")}</div>}
      {rows.length > 0 && (
        <div className="card table-wrap"><table className="data-table">
          <thead><tr><th>ID</th><th>{t("Công ty", "Company")}</th><th>{t("Tuyến", "Route")}</th><th>{t("Liên hệ", "Contact")}</th><th>{t("Trạng thái", "Status")}</th><th>{t("Phụ trách", "Assigned")}</th><th>{t("Ghi chú", "Notes")}</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td>{r.id}<div className="cell-sub">{r.createdAt}</div></td>
              <td>{r.company}<div className="cell-sub">{r.mode} · {r.incoterm}</div></td>
              <td>{r.origin || "—"} → {r.destination || "—"}<div className="cell-sub">{r.cargo}</div></td>
              <td>{r.contactName}<div className="cell-sub">{r.email} · {r.phone}</div></td>
              <td><select className="input" aria-label="Lead status" value={r.status} onChange={(e) => void patch(r, { status: e.target.value })}>{STATUS.map((s) => <option key={s}>{s}</option>)}</select></td>
              <td><input className="input" aria-label="Assigned to" defaultValue={r.assignedTo} onBlur={(e) => { if (e.target.value !== r.assignedTo) void patch(r, { assignedTo: e.target.value }); }} /></td>
              <td><input className="input" aria-label="Lead notes" defaultValue={r.notes} onBlur={(e) => { if (e.target.value !== r.notes) void patch(r, { notes: e.target.value }); }} /></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </div>
  );
}
