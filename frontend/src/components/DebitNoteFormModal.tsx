import { useEffect, useState } from "react";
import type { DebitNote, DebitNoteInput } from "../api/types";
import { formatMoneyM } from "../lib/format";
import { useI18n } from "../lib/i18n";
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
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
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
  const { t } = useI18n();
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
    if (code.trim().length < 2) return setLocalError(t("Mã Debit Note phải có ít nhất 2 ký tự.", "Debit Note code must be at least 2 characters."));
    if (!vendor.trim()) return setLocalError(t("Nhập tên nhà cung cấp.", "Enter a vendor name."));
    const date = submittedDate.trim();
    if (date && !DATE_RE.test(date)) return setLocalError(t("Ngày gửi phải theo định dạng dd/mm/yyyy.", "Submission date must use dd/mm/yyyy format."));
    if (items.length === 0) return setLocalError(t("Cần ít nhất 1 dòng phí.", "At least 1 charge line is required."));
    const parsed = [];
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      if (!it.feeCode.trim()) return setLocalError(t("Dòng {n}: nhập mã phí.", "Line {n}: enter a fee code.", { n: i + 1 }));
      const q = num(it.qty);
      const c = num(it.contractRateM);
      const b = num(it.billedRateM);
      if (![q, c, b].every((x) => Number.isFinite(x) && x >= 0)) {
        return setLocalError(t("Dòng {n}: số lượng/đơn giá phải là số ≥ 0.", "Line {n}: quantity/unit price must be a number ≥ 0.", { n: i + 1 }));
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
      title={note ? t("Sửa Debit Note — {id}", "Edit Debit Note — {id}", { id: note.id }) : t("Thêm Debit Note", "Add Debit Note")}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={pending}>
            {t("Huỷ", "Cancel")}
          </button>
          <button type="button" className="btn btn-primary" disabled={pending} onClick={() => void submit()}>
            {pending ? t("Đang lưu…", "Saving…") : note ? t("Lưu thay đổi", "Save changes") : t("Tạo Debit Note", "Create Debit Note")}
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
        <Field label={t("Mã / tiêu đề Debit Note", "Debit Note code / title")} htmlFor="dn-code" className="form-grid-full">
          <input id="dn-code" className="input" type="text" value={code} onChange={(e) => setCode(e.target.value)} placeholder={t("Debit Note #090 — Tuyến CMT → SAV", "Debit Note #090 — Route CMT → SAV")} aria-label={t("Mã Debit Note", "Debit Note code")} />
        </Field>
        <Field label={t("Nhà cung cấp / hãng tàu", "Vendor / shipping line")} htmlFor="dn-vendor">
          <input id="dn-vendor" className="input" type="text" value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="CMA CGM Vietnam" aria-label={t("Nhà cung cấp Debit Note", "Debit Note vendor")} />
        </Field>
        <Field label={t("Lô liên quan", "Related shipment")} htmlFor="dn-shipment">
          <input id="dn-shipment" className="input" type="text" value={shipment} onChange={(e) => setShipment(e.target.value)} placeholder="SHP-261211 (An Cường Pro)" aria-label={t("Lô Debit Note", "Debit Note shipment")} />
        </Field>
        <Field label={t("Ngày gửi (dd/mm/yyyy)", "Submission date (dd/mm/yyyy)")} htmlFor="dn-date">
          <input id="dn-date" className="input" type="text" value={submittedDate} onChange={(e) => setSubmittedDate(e.target.value)} placeholder="20/12/2026" aria-label={t("Ngày gửi Debit Note", "Debit Note submission date")} />
        </Field>
        <div className="form-grid-full dn-preview">
          <span>{t("NCC đề nghị:", "Vendor quoted:")} <strong>{formatMoneyM(preview.billed)}</strong></span>
          <span>{t("Theo hợp đồng:", "Per contract:")} <strong>{formatMoneyM(preview.verified)}</strong></span>
          <span>{t("Chênh lệch:", "Difference:")} <strong className={diff > 0 ? "text-danger" : ""}>{formatMoneyM(diff)}</strong></span>
        </div>
        <div className="form-grid-full dn-items-head">
          <h3 className="sub-title">{t("Dòng phí ({n})", "Charge lines ({n})", { n: items.length })}</h3>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setItems((rows) => [...rows, emptyItem()])}>
            {t("+ Thêm dòng phí", "+ Add charge line")}
          </button>
        </div>
        {items.map((it, i) => (
          <div key={i} className="dn-item-row form-grid-full" role="group" aria-label={t("Dòng phí {n}", "Charge line {n}", { n: i + 1 })}>
            <div className="dn-item-grid">
              <Field label={t("Mã phí", "Fee code")}>
                <input className="input" type="text" value={it.feeCode} onChange={(e) => updateItem(i, "feeCode", e.target.value)} placeholder="OCF-40HC" aria-label={t("Mã phí dòng {n}", "Fee code line {n}", { n: i + 1 })} />
              </Field>
              <Field label={t("Mô tả", "Description")}>
                <input className="input" type="text" value={it.desc} onChange={(e) => updateItem(i, "desc", e.target.value)} placeholder={t("Cước biển Ocean Freight", "Ocean freight")} aria-label={t("Mô tả dòng {n}", "Description line {n}", { n: i + 1 })} />
              </Field>
              <Field label={t("SL", "Qty")}>
                <input className="input" type="number" min={0} step="0.01" value={it.qty} onChange={(e) => updateItem(i, "qty", e.target.value)} aria-label={t("Số lượng dòng {n}", "Quantity line {n}", { n: i + 1 })} />
              </Field>
              <Field label={t("Đơn vị", "Unit")}>
                <input className="input" type="text" value={it.unit} onChange={(e) => updateItem(i, "unit", e.target.value)} aria-label={t("Đơn vị dòng {n}", "Unit line {n}", { n: i + 1 })} />
              </Field>
              <Field label={t("Giá HĐ (Tr)", "Contract price (M)")}>
                <input className="input" type="number" min={0} step="0.01" value={it.contractRateM} onChange={(e) => updateItem(i, "contractRateM", e.target.value)} aria-label={t("Giá hợp đồng dòng {n}", "Contract price line {n}", { n: i + 1 })} />
              </Field>
              <Field label={t("Giá NCC ghi (Tr)", "Vendor price (M)")}>
                <input className="input" type="number" min={0} step="0.01" value={it.billedRateM} onChange={(e) => updateItem(i, "billedRateM", e.target.value)} aria-label={t("Giá NCC ghi dòng {n}", "Vendor price line {n}", { n: i + 1 })} />
              </Field>
              <Field label={t("Vấn đề", "Issue")} className="dn-item-issue">
                <input className="input" type="text" value={it.issue} onChange={(e) => updateItem(i, "issue", e.target.value)} placeholder={t("Tính trùng CIC…", "Double-counted CIC…")} aria-label={t("Vấn đề dòng {n}", "Issue line {n}", { n: i + 1 })} />
              </Field>
              <button
                type="button"
                className="btn btn-soft-danger btn-sm dn-item-remove"
                disabled={items.length <= 1}
                onClick={() => setItems((rows) => rows.filter((_, idx) => idx !== i))}
                aria-label={t("Xoá dòng phí {n}", "Delete charge line {n}", { n: i + 1 })}
              >
                {t("Xoá", "Delete")}
              </button>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
