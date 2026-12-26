import { useState } from "react";
import { useRestoreContact, useRestoreShipment, useTrash } from "../api/hooks";
import type { Contact, Shipment } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Banner, LoadingCard, PageHeader, errorText } from "../components/ui";
import { formatVnd } from "../lib/format";
import { contactGroupLabel, stageBadgeClass, stageLabel } from "../lib/shipment";

export function TrashPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const trashQuery = useTrash();
  const restoreShipment = useRestoreShipment();
  const restoreContact = useRestoreContact();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleRestoreShipment = async (s: Shipment) => {
    setMessage(null);
    setError(null);
    setBusyId(s.id);
    try {
      await restoreShipment.mutateAsync(s.id);
      setMessage(`Đã khôi phục lô ${s.id} (${s.customer}).`);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleRestoreContact = async (c: Contact) => {
    setMessage(null);
    setError(null);
    setBusyId(c.id);
    try {
      await restoreContact.mutateAsync(c.id);
      setMessage(`Đã khôi phục liên hệ "${c.name}".`);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyId(null);
    }
  };

  if (trashQuery.isLoading) return <LoadingCard text="Đang tải thùng rác…" />;
  if (trashQuery.error && !trashQuery.data) {
    return (
      <div className="page">
        <Banner kind="error">{errorText(trashQuery.error)}</Banner>
        <button type="button" className="btn btn-outline" onClick={() => void trashQuery.refetch()}>
          Thử lại
        </button>
      </div>
    );
  }

  const shipments = trashQuery.data?.shipments ?? [];
  const contacts = trashQuery.data?.contacts ?? [];

  return (
    <div className="page">
      <PageHeader
        title="Thùng rác"
        subtitle="Lô hàng & liên hệ đã xoá mềm — dữ liệu (tài liệu, công việc, thanh toán, duyệt) vẫn được giữ để khôi phục."
        badge={<span className="badge badge-neutral">{shipments.length + contacts.length} mục</span>}
      />

      {!isAdmin && (
        <Banner kind="info">Bạn đang ở vai trò Nhân viên — chỉ xem được thùng rác, không được khôi phục.</Banner>
      )}
      {message && <Banner kind="success">{message}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}

      <section className="card" aria-labelledby="trashShipTitle">
        <header className="card-header">
          <h2 className="card-title" id="trashShipTitle">
            Lô hàng đã xoá <span className="badge badge-neutral">{shipments.length}</span>
          </h2>
        </header>
        {shipments.length === 0 ? (
          <p className="empty-note">Thùng rác không có lô hàng nào.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã lô</th>
                  <th>Khách hàng</th>
                  <th>Chặng</th>
                  <th>Hoá đơn</th>
                  <th>Xoá lúc</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {shipments.map((s) => (
                  <tr key={s.id} className="trash-ship-row">
                    <td className="mono fw-600">{s.id}</td>
                    <td>{s.customer}</td>
                    <td>
                      <span className={`badge ${stageBadgeClass(s.stage)}`}>{stageLabel(s.stage)}</span>
                    </td>
                    <td className="tabular">{formatVnd(s.invoiceAmount)}</td>
                    <td className="cell-sub">{s.deletedAt || "—"}</td>
                    <td>
                      {isAdmin ? (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={busyId === s.id}
                          onClick={() => void handleRestoreShipment(s)}
                        >
                          {busyId === s.id ? "Đang khôi phục…" : "Khôi phục"}
                        </button>
                      ) : (
                        <span className="cell-sub">Chỉ Quản trị</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card" aria-labelledby="trashContactTitle">
        <header className="card-header">
          <h2 className="card-title" id="trashContactTitle">
            Liên hệ đã xoá <span className="badge badge-neutral">{contacts.length}</span>
          </h2>
        </header>
        {contacts.length === 0 ? (
          <p className="empty-note">Thùng rác không có liên hệ nào.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tên</th>
                  <th>Nhóm</th>
                  <th>Liên hệ</th>
                  <th>Xoá lúc</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {contacts.map((c) => (
                  <tr key={c.id} className="trash-contact-row">
                    <td>
                      <div className="fw-600">{c.name}</div>
                      <div className="cell-sub">{c.contactName || "—"}</div>
                    </td>
                    <td>
                      <span className="badge badge-neutral">{contactGroupLabel(c.group)}</span>
                    </td>
                    <td>
                      <div>{c.phone || "—"}</div>
                      <div className="cell-sub">{c.email || "—"}</div>
                    </td>
                    <td className="cell-sub">{c.deletedAt || "—"}</td>
                    <td>
                      {isAdmin ? (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={busyId === c.id}
                          onClick={() => void handleRestoreContact(c)}
                        >
                          {busyId === c.id ? "Đang khôi phục…" : "Khôi phục"}
                        </button>
                      ) : (
                        <span className="cell-sub">Chỉ Quản trị</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="page-footnote">
        Xoá là xoá mềm (<code>deleted_at</code>); <code>GET /trash</code> · <code>POST /shipments/:id/restore</code> ·{" "}
        <code>POST /contacts/:id/restore</code> (Quản trị). Lịch sử xoá/khôi phục được ghi trong audit log.
      </p>
    </div>
  );
}
