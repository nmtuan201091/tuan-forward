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
import { riskBadgeClass } from "../lib/shipment";

function noteStatus(status: string): { cls: string; label: string } {
  if (status === "audited") return { cls: "badge-success", label: "Đã đối soát" };
  return { cls: "badge-warning", label: "Chờ đối soát" };
}

type NoteFormState = { mode: "create" } | { mode: "edit"; note: DebitNote } | null;
type CardFormState = { mode: "create" } | { mode: "edit"; card: RateCard } | null;

export function AuditPage() {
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

  if (notesQuery.isLoading || cardsQuery.isLoading) return <LoadingCard text="Đang tải Debit Note & rate card…" />;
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
          Thử lại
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
        setMessage(`Đã cập nhật ${updated.id} — ${updated.code}.`);
        setSelectedId(updated.id);
      } else {
        const created = await createNote.mutateAsync(input);
        setMessage(`Đã tạo ${created.id} (lệch ${formatMoneyM(created.discrepancyM)}).`);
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
        setMessage(`Đã cập nhật rate card ${updated.id} (${updated.mode}).`);
      } else {
        const created = await createCard.mutateAsync(input);
        setMessage(`Đã thêm rate card ${created.id} (${created.mode}).`);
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
      setMessage(`Đã xoá Debit Note ${id}.`);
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
      setMessage(`Đã xoá rate card ${id} (${mode}).`);
    } catch (err) {
      setActionError(errorText(err));
    }
  };

  return (
    <div className="page">
      <PageHeader
        title="Kiểm soát bảng giá cước & Đối soát Debit Note"
        subtitle="Đối chiếu Debit Note của hãng tàu/nhà xe với Rate Card hợp đồng, phát hiện phụ phí tính thừa trước khi thanh toán."
        actions={
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setFormError(null);
              setNoteForm({ mode: "create" });
            }}
          >
            + Thêm Debit Note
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
                Sửa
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
                  Xoá
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                disabled={reconcile.isPending}
                onClick={() => void runReconcile(selected)}
              >
                {reconcile.isPending ? "Đang đối soát…" : "Chạy đối soát Rate Card"}
              </button>
            </div>
          </header>
          <div className="card-body">
            <p className="cell-sub">
              Nhà cung cấp: <strong>{selected.vendor}</strong> · Lô: <strong>{selected.shipment || "—"}</strong> · Ngày gửi:{" "}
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
                      <td className="tabular fw-600">{it.diffM > 0 ? `+${formatMoneyM(it.diffM)}` : "—"}</td>
                      <td>
                        <span className={`badge ${riskBadgeClass(it.severity)}`}>
                          {it.severity === "high" ? "Sai lệch nghiêm trọng" : it.severity === "medium" ? "Cần kiểm tra" : "Khớp"}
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

      <section className="card" aria-labelledby="rateCardsTitle">
        <header className="card-header">
          <h2 className="card-title" id="rateCardsTitle">
            Rate card hợp đồng <span className="badge badge-neutral">{cards.length}</span>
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
              + Thêm rate card
            </button>
          ) : (
            <span className="cell-sub">Chỉ Quản trị được thêm/sửa/xoá rate card</span>
          )}
        </header>
        <div className="table-wrap">
          <table className="data-table data-table-wide">
            <thead>
              <tr>
                <th>Chế độ</th>
                <th>Loại / Đơn vị</th>
                <th>Số cont</th>
                <th>Cước biển</th>
                <th>THC</th>
                <th>CFS</th>
                <th>Phí chứng từ</th>
                <th>Hiệu lực</th>
                <th>Ghi chú</th>
                {isAdmin && <th>Thao tác</th>}
              </tr>
            </thead>
            <tbody>
              {cards.length === 0 && (
                <tr>
                  <td colSpan={isAdmin ? 10 : 9} className="empty-cell">
                    Chưa có rate card nào.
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
                          Sửa
                        </button>
                        <button
                          type="button"
                          className="btn btn-soft-danger btn-sm"
                          onClick={() => {
                            setActionError(null);
                            setPendingDeleteCard(c);
                          }}
                        >
                          Xoá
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
        <code>GET/POST/PATCH/DELETE /rate-cards</code> (sửa/xoá rate card: Quản trị). Đối soát mô phỏng theo dữ liệu mẫu.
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
        title="Xoá Debit Note"
        onClose={() => setPendingDeleteNote(null)}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setPendingDeleteNote(null)} disabled={deleteNote.isPending}>
              Huỷ
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void confirmDeleteNote()} disabled={deleteNote.isPending}>
              {deleteNote.isPending ? "Đang xoá…" : "Xoá Debit Note"}
            </button>
          </>
        }
      >
        <p>
          Xoá Debit Note <strong>{pendingDeleteNote?.code}</strong> ({pendingDeleteNote?.id})? Hành động này không hoàn tác.
        </p>
        {actionError && (
          <p className="form-error" role="alert">
            {actionError}
          </p>
        )}
      </Modal>

      <Modal
        open={pendingDeleteCard !== null}
        title="Xoá rate card"
        onClose={() => setPendingDeleteCard(null)}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setPendingDeleteCard(null)} disabled={deleteCard.isPending}>
              Huỷ
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void confirmDeleteCard()} disabled={deleteCard.isPending}>
              {deleteCard.isPending ? "Đang xoá…" : "Xoá rate card"}
            </button>
          </>
        }
      >
        <p>
          Xoá rate card <strong>{pendingDeleteCard?.mode}</strong> ({pendingDeleteCard?.id})?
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
