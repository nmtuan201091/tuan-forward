import { useEffect, useState } from "react";
import type { DebitNote, DebitNoteInput } from "../api/types";
import { formatMoneyM } from "../lib/format";
import { Field, Modal } from "./ui";

interface ItemRow {
  feeCode: string;
  desc: string;
  unit: string;
  qty: string;
  contractRateM: string;
  billedRateM: string;
  issue: string;
}

const DATE_RE = /^\d{2}\/\d{2}\/\d{4}$/;

function todayVi(): string {
  return new Date().toLocaleDateString("vi-VN");
}

function emptyItem(): ItemRow {
  return { feeCode: "", desc: "", unit: "Cont", qty: "1", contractRateM: "0", billedRateM: "0", issue: "" };
}

function rowsFrom(note?: DebitNote | null): ItemRow[] {
  if (!note) return [emptyItem()];
  return note.items.map((it) => ({
    feeCode: it.feeCode,
    desc: it.desc,
    unit: it.unit,
    qty: String(it.qty),
    contractRateM: String(it.contractRateM),
    billedRateM: String(it.billedRateM),
    issue: it.issue,
  }));
}

function num(v: string): number {
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
}

export function DebitNoteFormModal({
  open,
  note,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  open: boolean;
  note?: DebitNote | null;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: DebitNoteInput) => Promise<void>;
}) {
  const [code, setCode] = useState("");
  const [vendor, setVendor] = useState("");
  const [shipment, setShipment] = useState("");
  const [submittedDate, setSubmittedDate] = useState(todayVi());
  const [items, setItems] = useState<ItemRow[]>([emptyItem()]);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCode(note?.code ?? "");
    setVendor(note?.vendor ?? "");
    setShipment(note?.shipment ?? "");
    setSubmittedDate(note ? note.submittedDate || todayVi() : todayVi());
    setItems(rowsFrom(note));
    setLocalError(null);
  }, [open, note]);

  const preview = items.reduce(
    (acc, it) => {
      const q = num(it.qty);
      const c = num(it.contractRateM);
      const b = num(it.billedRateM);
      if (Number.isFinite(q) && Number.isFinite(c) && Number.isFinite(b)) {
        acc.billed += q * b;
        acc.verified += q * c;
      }
      return acc;
    },
    { billed: 0, verified: 0 },
  );
  const diff = preview.billed - preview.verified;

  const updateItem = (idx: number, key: keyof ItemRow, value: string) => {
    setItems((rows) => rows.map((r, i) => (i === idx ? { ...r, [key]: value } : r)));
  };

  const submit = async () => {
    setLocalError(null);
    if (code.trim().length < 2) return setLocalError("Mã Debit Note phải có ít nhất 2 ký tự.");
    if (!vendor.trim()) return setLocalError("Nhập tên nhà cung cấp.");
    const date = submittedDate.trim();
    if (date && !DATE_RE.test(date)) return setLocalError("Ngày gửi phải theo định dạng dd/mm/yyyy.");
    if (items.length === 0) return setLocalError("Cần ít nhất 1 dòng phí.");
    const parsed = [];
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      if (!it.feeCode.trim()) return setLocalError(`Dòng ${i + 1}: nhập mã phí.`);
      const q = num(it.qty);
      const c = num(it.contractRateM);
      const b = num(it.billedRateM);
      if (![q, c, b].every((x) => Number.isFinite(x) && x >= 0)) {
        return setLocalError(`Dòng ${i + 1}: số lượng/đơn giá phải là số ≥ 0.`);
      }
      parsed.push({
        feeCode: it.feeCode.trim(),
        desc: it.desc.trim(),
        unit: (it.unit || "Cont").trim(),
        qty: q,
        contractRateM: c,
        billedRateM: b,
        issue: it.issue.trim(),
      });
    }
    await onSubmit({
      code: code.trim(),
      vendor: vendor.trim(),
      shipment: shipment.trim(),
      submittedDate: date || todayVi(),
      items: parsed,
    });
  };

  return (
    <Modal
      open={open}
      title={note ? `Sửa Debit Note — ${note.id}` : "Thêm Debit Note"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={pending}>
            Huỷ
          </button>
          <button type="button" className="btn btn-primary" disabled={pending} onClick={() => void submit()}>
            {pending ? "Đang lưu…" : note ? "Lưu thay đổi" : "Tạo Debit Note"}
          </button>
        </>
      }
    >
      <div className="form-grid">
        {(localError || error) && (
          <p className="form-error form-grid-full" role="alert">
            {localError || error}
          </p>
        )}
        <Field label="Mã / tiêu đề Debit Note" htmlFor="dn-code" className="form-grid-full">
          <input id="dn-code" className="input" type="text" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Debit Note #090 — Tuyến CMT → SAV" aria-label="Mã Debit Note" />
        </Field>
        <Field label="Nhà cung cấp / hãng tàu" htmlFor="dn-vendor">
          <input id="dn-vendor" className="input" type="text" value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="CMA CGM Vietnam" aria-label="Nhà cung cấp Debit Note" />
        </Field>
        <Field label="Lô liên quan" htmlFor="dn-shipment">
          <input id="dn-shipment" className="input" type="text" value={shipment} onChange={(e) => setShipment(e.target.value)} placeholder="SHP-261211 (An Cường Pro)" aria-label="Lô Debit Note" />
        </Field>
        <Field label="Ngày gửi (dd/mm/yyyy)" htmlFor="dn-date">
          <input id="dn-date" className="input" type="text" value={submittedDate} onChange={(e) => setSubmittedDate(e.target.value)} placeholder="20/12/2026" aria-label="Ngày gửi Debit Note" />
        </Field>
        <div className="form-grid-full dn-preview">
          <span>NCC đề nghị: <strong>{formatMoneyM(preview.billed)}</strong></span>
          <span>Theo hợp đồng: <strong>{formatMoneyM(preview.verified)}</strong></span>
          <span>Chênh lệch: <strong className={diff > 0 ? "text-danger" : ""}>{formatMoneyM(diff)}</strong></span>
        </div>
        <div className="form-grid-full dn-items-head">
          <h3 className="sub-title">Dòng phí ({items.length})</h3>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setItems((rows) => [...rows, emptyItem()])}>
            + Thêm dòng phí
          </button>
        </div>
        {items.map((it, i) => (
          <div key={i} className="dn-item-row form-grid-full" role="group" aria-label={`Dòng phí ${i + 1}`}>
            <div className="dn-item-grid">
              <Field label="Mã phí">
                <input className="input" type="text" value={it.feeCode} onChange={(e) => updateItem(i, "feeCode", e.target.value)} placeholder="OCF-40HC" aria-label={`Mã phí dòng ${i + 1}`} />
              </Field>
              <Field label="Mô tả">
                <input className="input" type="text" value={it.desc} onChange={(e) => updateItem(i, "desc", e.target.value)} placeholder="Cước biển Ocean Freight" aria-label={`Mô tả dòng ${i + 1}`} />
              </Field>
              <Field label="SL">
                <input className="input" type="number" min={0} step="0.01" value={it.qty} onChange={(e) => updateItem(i, "qty", e.target.value)} aria-label={`Số lượng dòng ${i + 1}`} />
              </Field>
              <Field label="Đơn vị">
                <input className="input" type="text" value={it.unit} onChange={(e) => updateItem(i, "unit", e.target.value)} aria-label={`Đơn vị dòng ${i + 1}`} />
              </Field>
              <Field label="Giá HĐ (Tr)">
                <input className="input" type="number" min={0} step="0.01" value={it.contractRateM} onChange={(e) => updateItem(i, "contractRateM", e.target.value)} aria-label={`Giá hợp đồng dòng ${i + 1}`} />
              </Field>
              <Field label="Giá NCC ghi (Tr)">
                <input className="input" type="number" min={0} step="0.01" value={it.billedRateM} onChange={(e) => updateItem(i, "billedRateM", e.target.value)} aria-label={`Giá NCC ghi dòng ${i + 1}`} />
              </Field>
              <Field label="Vấn đề" className="dn-item-issue">
                <input className="input" type="text" value={it.issue} onChange={(e) => updateItem(i, "issue", e.target.value)} placeholder="Tính trùng CIC…" aria-label={`Vấn đề dòng ${i + 1}`} />
              </Field>
              <button
                type="button"
                className="btn btn-soft-danger btn-sm dn-item-remove"
                disabled={items.length <= 1}
                onClick={() => setItems((rows) => rows.filter((_, idx) => idx !== i))}
                aria-label={`Xoá dòng phí ${i + 1}`}
              >
                Xoá
              </button>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
