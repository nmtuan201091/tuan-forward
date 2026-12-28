import { useEffect, useState } from "react";
import {
  useCreateDebitNote,
  useCreateRateCard,
  useDebitNotes,
  useDeleteDebitNote,
  useDeleteRateCard,
  useRateCards,
  useReconcileDebitNote,
  useUpdateDebitNote,
  useUpdateRateCard,
} from "../api/hooks";
import type { DebitNote, DebitNoteInput, RateCard, RateCardInput } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { DebitNoteFormModal } from "../components/DebitNoteFormModal";
import { RateCardFormModal } from "../components/RateCardFormModal";
import { Banner, LoadingCard, Modal, PageHeader, errorText } from "../components/ui";
import { formatMoneyM, formatVnd } from "../lib/format";
import { t as globalT, useI18n } from "../lib/i18n";
import { riskBadgeClass } from "../lib/shipment";

function noteStatus(status: string): { cls: string; label: string } {
  if (status === "audited") return { cls: "badge-success", label: globalT("Đã đối soát", "Reconciled") };
  return { cls: "badge-warning", label: globalT("Chờ đối soát", "Pending reconciliation") };
}

type NoteFormState = { mode: "create" } | { mode: "edit"; note: DebitNote } | null;
type CardFormState = { mode: "create" } | { mode: "edit"; card: RateCard } | null;

export function AuditPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const notesQuery = useDebitNotes();
  const cardsQuery = useRateCards();
  const reconcile = useReconcileDebitNote();
  const createNote = useCreateDebitNote();
  const updateNote = useUpdateDebitNote();
  const deleteNote = useDeleteDebitNote();
  const createCard = useCreateRateCard();
  const updateCard = useUpdateRateCard();
  const deleteCard = useDeleteRateCard();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noteForm, setNoteForm] = useState<NoteFormState>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [cardForm, setCardForm] = useState<CardFormState>(null);
  const [cardFormError, setCardFormError] = useState<string | null>(null);
  const [pendingDeleteNote, setPendingDeleteNote] = useState<DebitNote | null>(null);
  const [pendingDeleteCard, setPendingDeleteCard] = useState<RateCard | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const notes = notesQuery.data ?? [];
  useEffect(() => {
    if (!selectedId && notes.length > 0) setSelectedId(notes[0].id);
  }, [notes, selectedId]);

  if (notesQuery.isLoading || cardsQuery.isLoading) return <LoadingCard text={t("Đang tải Debit Note & rate card…", "Loading Debit Notes & rate cards…")} />;
  if (notesQuery.error || cardsQuery.error) {
    return (
      <div className="page">
        <Banner kind="error">{errorText(notesQuery.error ?? cardsQuery.error)}</Banner>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => {
            void notesQuery.refetch();
            void cardsQuery.refetch();
          }}
        >
          {t("Thử lại", "Retry")}
        </button>
      </div>
    );
  }

  const cards = cardsQuery.data ?? [];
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

  const handleNoteSubmit = async (input: DebitNoteInput) => {
    setFormError(null);
    try {
      if (noteForm?.mode === "edit") {
        const updated = await updateNote.mutateAsync({ id: noteForm.note.id, patch: input });
        setMessage(t("Đã cập nhật {id} — {code}.", "Updated {id} — {code}.", { id: updated.id, code: updated.code }));
        setSelectedId(updated.id);
      } else {
        const created = await createNote.mutateAsync(input);
        setMessage(t("Đã tạo {id} (lệch {amount}).", "Created {id} (difference {amount}).", { id: created.id, amount: formatMoneyM(created.discrepancyM) }));
        setSelectedId(created.id);
      }
      setNoteForm(null);
    } catch (err) {
      setFormError(errorText(err));
    }
  };

  const handleCardSubmit = async (input: RateCardInput) => {
    setCardFormError(null);
    try {
      if (cardForm?.mode === "edit") {
        const updated = await updateCard.mutateAsync({ id: cardForm.card.id, patch: input });
        setMessage(t("Đã cập nhật rate card {id} ({mode}).", "Rate card {id} updated ({mode}).", { id: updated.id, mode: updated.mode }));
      } else {
        const created = await createCard.mutateAsync(input);
        setMessage(t("Đã thêm rate card {id} ({mode}).", "Rate card {id} added ({mode}).", { id: created.id, mode: created.mode }));
      }
      setCardForm(null);
    } catch (err) {
      setCardFormError(errorText(err));
    }
  };

  const confirmDeleteNote = async () => {
    if (!pendingDeleteNote) return;
    setActionError(null);
    try {
      const { id } = pendingDeleteNote;
      await deleteNote.mutateAsync(id);
      if (selectedId === id) setSelectedId(null);
      setPendingDeleteNote(null);
      setMessage(t("Đã xoá Debit Note {id}.", "Debit Note {id} deleted.", { id }));
    } catch (err) {
      setActionError(errorText(err));
    }
  };

  const confirmDeleteCard = async () => {
    if (!pendingDeleteCard) return;
    setActionError(null);
    try {
      const { id, mode } = pendingDeleteCard;
      await deleteCard.mutateAsync(id);
      setPendingDeleteCard(null);
      setMessage(t("Đã xoá rate card {id} ({mode}).", "Rate card {id} deleted ({mode}).", { id, mode }));
    } catch (err) {
      setActionError(errorText(err));
    }
  };

  return (
    <div className="page">
      <PageHeader
        title={t("Kiểm soát bảng giá cước & Đối soát Debit Note", "Freight Rate Control & Debit Note Reconciliation")}
        subtitle={t("Đối chiếu Debit Note của hãng tàu/nhà xe với Rate Card hợp đồng, phát hiện phụ phí tính thừa trước khi thanh toán.", "Reconcile carrier/trucking Debit Notes against contract Rate Cards and catch overcharges before payment.")}
        actions={
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setFormError(null);
              setNoteForm({ mode: "create" });
            }}
          >
            {t("+ Thêm Debit Note", "+ Add Debit Note")}
          </button>
        }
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
                  <span>{t("NCC đề nghị thanh toán", "Vendor billed")}</span>
                  <strong>{formatMoneyM(n.billedAmountM)}</strong>
                </div>
                <div>
                  <span>{t("Chênh lệch phát hiện", "Detected difference")}</span>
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
              {selected.code} <span className={`badge ${noteStatus(selected.status).cls}`}>{noteStatus(selected.status).label}</span>
            </h2>
            <div className="row-actions">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setFormError(null);
                  setNoteForm({ mode: "edit", note: selected });
                }}
              >
                {t("Sửa", "Edit")}
              </button>
              {isAdmin && (
                <button
                  type="button"
                  className="btn btn-soft-danger btn-sm"
                  onClick={() => {
                    setActionError(null);
                    setPendingDeleteNote(selected);
                  }}
                >
                  {t("Xoá", "Delete")}
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                disabled={reconcile.isPending}
                onClick={() => void runReconcile(selected)}
              >
                {reconcile.isPending ? t("Đang đối soát…", "Reconciling…") : t("Chạy đối soát Rate Card", "Reconcile against Rate Card")}
              </button>
            </div>
          </header>
          <div className="card-body">
            <p className="cell-sub">
              {t("Nhà cung cấp:", "Vendor:")} <strong>{selected.vendor}</strong> · {t("Lô:", "Shipment:")} <strong>{selected.shipment || "—"}</strong> · {t("Ngày gửi:", "Submitted:")}{" "}
              {selected.submittedDate}
            </p>
            <div className="table-wrap">
              <table className="data-table data-table-wide">
                <thead>
                  <tr>
                    <th>{t("Mã phí", "Charge code")}</th>
                    <th>{t("Khoản mục cước & phụ phí", "Freight & surcharge item")}</th>
                    <th>{t("SL", "Qty")}</th>
                    <th>{t("Đơn giá hợp đồng", "Contract rate")}</th>
                    <th>{t("Đơn giá NCC ghi", "Vendor billed rate")}</th>
                    <th>{t("Chênh lệch", "Difference")}</th>
                    <th>{t("Kết luận đối soát", "Reconciliation result")}</th>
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
                      <td className="tabular fw-600">{it.diffM > 0 ? `+${formatMoneyM(it.diffM)}` : "—"}</td>
                      <td>
                        <span className={`badge ${riskBadgeClass(it.severity)}`}>
                          {it.severity === "high" ? t("Sai lệch nghiêm trọng", "Critical discrepancy") : it.severity === "medium" ? t("Cần kiểm tra", "Needs review") : t("Khớp", "Matched")}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="dn-summary">
              <div>
                <span>{t("NCC đề nghị", "Vendor requested")}</span>
                <strong>{formatMoneyM(selected.billedAmountM)}</strong>
              </div>
              <div>
                <span>{t("Giá trị đúng theo hợp đồng", "Contract-valid amount")}</span>
                <strong>{formatMoneyM(selected.aiVerifiedAmountM)}</strong>
              </div>
              <div>
                <span>{t("Chênh lệch cần xử lý", "Difference to resolve")}</span>
                <strong className="text-danger">{formatMoneyM(selected.discrepancyM)}</strong>
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="card" aria-labelledby="rateCardsTitle">
        <header className="card-header">
          <h2 className="card-title" id="rateCardsTitle">
            {t("Rate card hợp đồng", "Contract rate cards")} <span className="badge badge-neutral">{cards.length}</span>
          </h2>
          {isAdmin ? (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                setCardFormError(null);
                setCardForm({ mode: "create" });
              }}
            >
              {t("+ Thêm rate card", "+ Add rate card")}
            </button>
          ) : (
            <span className="cell-sub">{t("Chỉ Quản trị được thêm/sửa/xoá rate card", "Only Admins can add/edit/delete rate cards")}</span>
          )}
        </header>
        <div className="table-wrap">
          <table className="data-table data-table-wide">
            <thead>
              <tr>
                <th>{t("Chế độ", "Mode")}</th>
                <th>{t("Loại / Đơn vị", "Type / Unit")}</th>
                <th>{t("Số cont", "Containers")}</th>
                <th>{t("Cước biển", "Ocean freight")}</th>
                <th>THC</th>
                <th>CFS</th>
                <th>{t("Phí chứng từ", "Document fee")}</th>
                <th>{t("Hiệu lực", "Effective")}</th>
                <th>{t("Ghi chú", "Notes")}</th>
                {isAdmin && <th>{t("Thao tác", "Action")}</th>}
              </tr>
            </thead>
            <tbody>
              {cards.length === 0 && (
                <tr>
                  <td colSpan={isAdmin ? 10 : 9} className="empty-cell">
                    {t("Chưa có rate card nào.", "No rate cards yet.")}
                  </td>
                </tr>
              )}
              {cards.map((c) => (
                <tr key={c.id} className="rate-card-row">
                  <td>
                    <div className="fw-600">{c.mode}</div>
                    <div className="cell-sub mono">{c.id}</div>
                  </td>
                  <td>
                    {c.kind} / {c.unit || "—"}
                  </td>
                  <td className="tabular">{c.containers}</td>
                  <td className="tabular">{formatVnd(c.oceanUnitPrice)}</td>
                  <td className="tabular">{formatVnd(c.thcUnitPrice)}</td>
                  <td className="tabular">{formatVnd(c.cfsUnitPrice)}</td>
                  <td className="tabular">{formatVnd(c.docsFee)}</td>
                  <td>{c.effective || "—"}</td>
                  <td className="cell-sub cell-wrap">{c.note || "—"}</td>
                  {isAdmin && (
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            setCardFormError(null);
                            setCardForm({ mode: "edit", card: c });
                          }}
                        >
                          {t("Sửa", "Edit")}
                        </button>
                        <button
                          type="button"
                          className="btn btn-soft-danger btn-sm"
                          onClick={() => {
                            setActionError(null);
                            setPendingDeleteCard(c);
                          }}
                        >
                          {t("Xoá", "Delete")}
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="page-footnote">
        <code>GET/POST/PATCH/DELETE /debit-notes</code> · <code>POST /debit-notes/:id/reconcile</code> ·{" "}
        <code>GET/POST/PATCH/DELETE /rate-cards</code> ({t("sửa/xoá rate card: Quản trị", "edit/delete rate card: Admin")}). {t("Đối soát mô phỏng theo dữ liệu mẫu.", "Reconciliation is simulated on sample data.")}
      </p>

      <DebitNoteFormModal
        open={noteForm !== null}
        note={noteForm?.mode === "edit" ? noteForm.note : null}
        pending={createNote.isPending || updateNote.isPending}
        error={formError}
        onClose={() => setNoteForm(null)}
        onSubmit={handleNoteSubmit}
      />
      <RateCardFormModal
        open={cardForm !== null}
        card={cardForm?.mode === "edit" ? cardForm.card : null}
        pending={createCard.isPending || updateCard.isPending}
        error={cardFormError}
        onClose={() => setCardForm(null)}
        onSubmit={handleCardSubmit}
      />

      <Modal
        open={pendingDeleteNote !== null}
        title={t("Xoá Debit Note", "Delete Debit Note")}
        onClose={() => setPendingDeleteNote(null)}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setPendingDeleteNote(null)} disabled={deleteNote.isPending}>
              {t("Huỷ", "Cancel")}
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void confirmDeleteNote()} disabled={deleteNote.isPending}>
              {deleteNote.isPending ? t("Đang xoá…", "Deleting…") : t("Xoá Debit Note", "Delete Debit Note")}
            </button>
          </>
        }
      >
        <p>
          {t("Xoá Debit Note", "Delete Debit Note")} <strong>{pendingDeleteNote?.code}</strong> ({pendingDeleteNote?.id})? {t("Hành động này không hoàn tác.", "This action cannot be undone.")}
        </p>
        {actionError && (
          <p className="form-error" role="alert">
            {actionError}
          </p>
        )}
      </Modal>

      <Modal
        open={pendingDeleteCard !== null}
        title={t("Xoá rate card", "Delete rate card")}
        onClose={() => setPendingDeleteCard(null)}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setPendingDeleteCard(null)} disabled={deleteCard.isPending}>
              {t("Huỷ", "Cancel")}
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void confirmDeleteCard()} disabled={deleteCard.isPending}>
              {deleteCard.isPending ? t("Đang xoá…", "Deleting…") : t("Xoá rate card", "Delete rate card")}
            </button>
          </>
        }
      >
        <p>
          {t("Xoá rate card", "Delete rate card")} <strong>{pendingDeleteCard?.mode}</strong> ({pendingDeleteCard?.id})?
        </p>
        {actionError && (
          <p className="form-error" role="alert">
            {actionError}
          </p>
        )}
      </Modal>
    </div>
  );
}
