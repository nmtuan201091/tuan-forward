import { useEffect, useState } from "react";
import { useDebitNotes, useReconcileDebitNote } from "../api/hooks";
import type { DebitNote } from "../api/types";
import { Banner, LoadingCard, PageHeader, errorText } from "../components/ui";
import { formatMoneyM } from "../lib/format";
import { riskBadgeClass } from "../lib/shipment";

function noteStatus(status: string): { cls: string; label: string } {
  if (status === "audited") return { cls: "badge-success", label: "Đã đối soát" };
  return { cls: "badge-warning", label: "Chờ đối soát" };
}

export function AuditPage() {
  const notesQuery = useDebitNotes();
  const reconcile = useReconcileDebitNote();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const notes = notesQuery.data ?? [];
  useEffect(() => {
    if (!selectedId && notes.length > 0) setSelectedId(notes[0].id);
  }, [notes, selectedId]);

  if (notesQuery.isLoading) return <LoadingCard text="Đang tải Debit Note…" />;
  if (notesQuery.error) {
    return (
      <div className="page">
        <Banner kind="error">{errorText(notesQuery.error)}</Banner>
        <button type="button" className="btn btn-outline" onClick={() => void notesQuery.refetch()}>
          Thử lại
        </button>
      </div>
    );
  }

  const selected: DebitNote | null = notes.find((n) => n.id === selectedId) ?? notes[0] ?? null;

  const runReconcile = async (n: DebitNote) => {
    setError(null);
    setMessage(null);
    try {
      const res = await reconcile.mutateAsync(n.id);
      setMessage(res.message);
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <div className="page">
      <PageHeader
        title="Kiểm soát bảng giá cước & Đối soát Debit Note"
        subtitle="Đối chiếu Debit Note của hãng tàu/nhà xe với Rate Card hợp đồng, phát hiện phụ phí tính thừa trước khi thanh toán."
      />

      {message && <Banner kind="success">{message}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}

      <div className="note-grid">
        {notes.map((n) => {
          const st = noteStatus(n.status);
          return (
            <button
              key={n.id}
              type="button"
              className={`card note-card${selected?.id === n.id ? " is-selected" : ""}`}
              aria-pressed={selected?.id === n.id}
              onClick={() => setSelectedId(n.id)}
            >
              <div className="note-card-top">
                <span className="mono fw-600">{n.id}</span>
                <span className={`badge ${st.cls}`}>{st.label}</span>
              </div>
              <div className="note-card-title">{n.code}</div>
              <div className="cell-sub">{n.vendor} · {n.shipment}</div>
              <div className="note-card-amounts">
                <div>
                  <span>NCC đề nghị thanh toán</span>
                  <strong>{formatMoneyM(n.billedAmountM)}</strong>
                </div>
                <div>
                  <span>Chênh lệch phát hiện</span>
                  <strong className={n.discrepancyM > 0 ? "text-danger" : ""}>{formatMoneyM(n.discrepancyM)}</strong>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {selected && (
        <section className="card" aria-labelledby="dnDetailTitle">
          <header className="card-header">
            <h2 className="card-title" id="dnDetailTitle">
              {selected.code}
            </h2>
            <button
              type="button"
              className="btn btn-primary"
              disabled={reconcile.isPending}
              onClick={() => void runReconcile(selected)}
            >
              {reconcile.isPending ? "Đang đối soát…" : "Chạy đối soát Rate Card"}
            </button>
          </header>
          <div className="card-body">
            <p className="cell-sub">
              Nhà cung cấp: <strong>{selected.vendor}</strong> · Lô: <strong>{selected.shipment}</strong> · Ngày gửi:{" "}
              {selected.submittedDate}
            </p>
            <div className="table-wrap">
              <table className="data-table data-table-wide">
                <thead>
                  <tr>
                    <th>Mã phí</th>
                    <th>Khoản mục cước &amp; phụ phí</th>
                    <th>SL</th>
                    <th>Đơn giá hợp đồng</th>
                    <th>Đơn giá NCC ghi</th>
                    <th>Chênh lệch</th>
                    <th>Kết luận đối soát</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.items.map((it) => (
                    <tr key={it.feeCode}>
                      <td className="mono fw-600">{it.feeCode}</td>
                      <td>
                        {it.desc}
                        {it.issue && <div className="cell-sub">{it.issue}</div>}
                      </td>
                      <td className="tabular">
                        {it.qty} {it.unit}
                      </td>
                      <td className="tabular">{formatMoneyM(it.contractRateM)}</td>
                      <td className="tabular">{formatMoneyM(it.billedRateM)}</td>
                      <td className="tabular fw-600">
                        {it.diffM > 0 ? `+${formatMoneyM(it.diffM)}` : "—"}
                      </td>
                      <td>
                        <span className={`badge ${riskBadgeClass(it.severity)}`}>
                          {it.severity === "high" ? "Sai lệch nghiêm trọng" : "Cần kiểm tra"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="dn-summary">
              <div>
                <span>NCC đề nghị</span>
                <strong>{formatMoneyM(selected.billedAmountM)}</strong>
              </div>
              <div>
                <span>Giá trị đúng theo hợp đồng</span>
                <strong>{formatMoneyM(selected.aiVerifiedAmountM)}</strong>
              </div>
              <div>
                <span>Chênh lệch cần xử lý</span>
                <strong className="text-danger">{formatMoneyM(selected.discrepancyM)}</strong>
              </div>
            </div>
          </div>
        </section>
      )}

      <p className="page-footnote">
        <code>GET /debit-notes</code>, <code>POST /debit-notes/:id/reconcile</code> — đối soát mô phỏng theo dữ liệu mẫu.
      </p>
    </div>
  );
}
