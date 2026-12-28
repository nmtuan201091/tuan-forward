import { useState } from "react";
import { useRestoreContact, useRestoreShipment, useTrash } from "../api/hooks";
import type { Contact, Shipment } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Banner, LoadingCard, PageHeader, errorText } from "../components/ui";
import { formatVnd } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { contactGroupLabel, stageBadgeClass, stageLabel } from "../lib/shipment";

export function TrashPage() {
  const { t } = useI18n();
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
      setMessage(t("Đã khôi phục lô {id} ({customer}).", "Shipment {id} restored ({customer}).", { id: s.id, customer: s.customer }));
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
      setMessage(t("Đã khôi phục liên hệ \"{name}\".", "Contact \"{name}\" restored.", { name: c.name }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyId(null);
    }
  };

  if (trashQuery.isLoading) return <LoadingCard text={t("Đang tải thùng rác…", "Loading trash…")} />;
  if (trashQuery.error && !trashQuery.data) {
    return (
      <div className="page">
        <Banner kind="error">{errorText(trashQuery.error)}</Banner>
        <button type="button" className="btn btn-outline" onClick={() => void trashQuery.refetch()}>
          {t("Thử lại", "Retry")}
        </button>
      </div>
    );
  }

  const shipments = trashQuery.data?.shipments ?? [];
  const contacts = trashQuery.data?.contacts ?? [];

  return (
    <div className="page">
      <PageHeader
        title={t("Thùng rác", "Trash")}
        subtitle={t("Lô hàng & liên hệ đã xoá mềm — dữ liệu (tài liệu, công việc, thanh toán, duyệt) vẫn được giữ để khôi phục.", "Soft-deleted shipments & contacts — data (documents, tasks, payments, approvals) is retained for restore.")}
        badge={<span className="badge badge-neutral">{shipments.length + contacts.length} {t("mục", "items")}</span>}
      />

      {!isAdmin && (
        <Banner kind="info">{t("Bạn đang ở vai trò Nhân viên — chỉ xem được thùng rác, không được khôi phục.", "You are in the Staff role — you can view trash, but cannot restore items.")}</Banner>
      )}
      {message && <Banner kind="success">{message}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}

      <section className="card" aria-labelledby="trashShipTitle">
        <header className="card-header">
          <h2 className="card-title" id="trashShipTitle">
            {t("Lô hàng đã xoá", "Deleted shipments")} <span className="badge badge-neutral">{shipments.length}</span>
          </h2>
        </header>
        {shipments.length === 0 ? (
          <p className="empty-note">{t("Thùng rác không có lô hàng nào.", "Trash has no shipments.")}</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t("Mã lô", "Shipment ID")}</th>
                  <th>{t("Khách hàng", "Customer")}</th>
                  <th>{t("Chặng", "Stage")}</th>
                  <th>{t("Hoá đơn", "Invoice")}</th>
                  <th>{t("Xoá lúc", "Deleted at")}</th>
                  <th>{t("Thao tác", "Action")}</th>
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
                          {busyId === s.id ? t("Đang khôi phục…", "Restoring…") : t("Khôi phục", "Restore")}
                        </button>
                      ) : (
                        <span className="cell-sub">{t("Chỉ Quản trị", "Admin only")}</span>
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
            {t("Liên hệ đã xoá", "Deleted contacts")} <span className="badge badge-neutral">{contacts.length}</span>
          </h2>
        </header>
        {contacts.length === 0 ? (
          <p className="empty-note">{t("Thùng rác không có liên hệ nào.", "Trash has no contacts.")}</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t("Tên", "Name")}</th>
                  <th>{t("Nhóm", "Group")}</th>
                  <th>{t("Liên hệ", "Contact")}</th>
                  <th>{t("Xoá lúc", "Deleted at")}</th>
                  <th>{t("Thao tác", "Action")}</th>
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
                          {busyId === c.id ? t("Đang khôi phục…", "Restoring…") : t("Khôi phục", "Restore")}
                        </button>
                      ) : (
                        <span className="cell-sub">{t("Chỉ Quản trị", "Admin only")}</span>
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
        {t("Xoá là xoá mềm", "Deletion is soft delete")} (<code>deleted_at</code>); <code>GET /trash</code> · <code>POST /shipments/:id/restore</code> ·{" "}
        <code>POST /contacts/:id/restore</code> ({t("Quản trị", "Admin")}). {t("Lịch sử xoá/khôi phục được ghi trong audit log.", "Delete/restore history is recorded in the audit log.")}
      </p>
    </div>
  );
}
