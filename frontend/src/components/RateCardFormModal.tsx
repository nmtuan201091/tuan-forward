import { useEffect, useState } from "react";
import type { RateCard, RateCardInput } from "../api/types";
import { useI18n } from "../lib/i18n";
import { Field, Modal } from "./ui";

const KINDS: { id: string; label: string; labelEn?: string }[] = [
  { id: "fcl", label: "FCL" },
  { id: "lcl", label: "LCL" },
  { id: "air", label: "Air" },
  { id: "other", label: "Khác", labelEn: "Other" },
];

function num(v: string): number {
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
}

export function RateCardFormModal({
  open,
  card,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  open: boolean;
  card?: RateCard | null;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: RateCardInput) => Promise<void>;
}) {
  const { t } = useI18n();
  const [mode, setMode] = useState("FCL 40'HC");
  const [kind, setKind] = useState("fcl");
  const [unit, setUnit] = useState("40'HC");
  const [containers, setContainers] = useState("1");
  const [ocean, setOcean] = useState("46000000");
  const [thc, setThc] = useState("2800000");
  const [cfs, setCfs] = useState("1200000");
  const [docsFee, setDocsFee] = useState("1500000");
  const [effective, setEffective] = useState("Q4/2026");
  const [note, setNote] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(card?.mode ?? "FCL 40'HC");
    setKind(card?.kind ?? "fcl");
    setUnit(card?.unit ?? "40'HC");
    setContainers(card ? String(card.containers) : "1");
    setOcean(card ? String(card.oceanUnitPrice) : "46000000");
    setThc(card ? String(card.thcUnitPrice) : "2800000");
    setCfs(card ? String(card.cfsUnitPrice) : "1200000");
    setDocsFee(card ? String(card.docsFee) : "1500000");
    setEffective(card?.effective ?? "Q4/2026");
    setNote(card?.note ?? "");
    setLocalError(null);
  }, [open, card]);

  const submit = async () => {
    setLocalError(null);
    if (!mode.trim()) return setLocalError(t("Nhập chế độ (mode), ví dụ: FCL 40'HC.", "Enter a mode, e.g. FCL 40'HC."));
    const cont = num(containers);
    const values = [ocean, thc, cfs, docsFee].map(num);
    if (!Number.isFinite(cont) || cont < 1) return setLocalError(t("Số container phải ≥ 1.", "Container count must be ≥ 1."));
    if (values.some((v) => !Number.isFinite(v) || v < 0)) return setLocalError(t("Các đơn giá phải là số ≥ 0.", "Unit prices must be numbers ≥ 0."));
    await onSubmit({
      mode: mode.trim(),
      kind: kind.trim() || "fcl",
      unit: unit.trim(),
      containers: cont,
      oceanUnitPrice: values[0],
      thcUnitPrice: values[1],
      cfsUnitPrice: values[2],
      docsFee: values[3],
      effective: effective.trim(),
      note: note.trim(),
    });
  };

  return (
    <Modal
      open={open}
      title={card ? t("Sửa rate card — {id}", "Edit rate card — {id}", { id: card.id }) : t("Thêm rate card", "Add rate card")}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={pending}>
            {t("Huỷ", "Cancel")}
          </button>
          <button type="button" className="btn btn-primary" disabled={pending} onClick={() => void submit()}>
            {pending ? t("Đang lưu…", "Saving…") : card ? t("Lưu thay đổi", "Save changes") : t("Tạo rate card", "Create rate card")}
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
        <Field label={t("Chế độ (mode)", "Mode")} htmlFor="rc-mode">
          <input id="rc-mode" className="input" type="text" value={mode} onChange={(e) => setMode(e.target.value)} placeholder="FCL 40'HC" aria-label={t("Chế độ rate card", "Rate card mode")} />
        </Field>
        <Field label={t("Loại", "Type")} htmlFor="rc-kind">
          <select id="rc-kind" className="input" value={kind} onChange={(e) => setKind(e.target.value)} aria-label={t("Loại rate card", "Rate card type")}>
            {KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.labelEn ? t(k.label, k.labelEn) : k.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("Đơn vị", "Unit")} htmlFor="rc-unit">
          <input id="rc-unit" className="input" type="text" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="40'HC" aria-label={t("Đơn vị rate card", "Rate card unit")} />
        </Field>
        <Field label={t("Số container", "Containers")} htmlFor="rc-cont">
          <input id="rc-cont" className="input" type="number" min={1} value={containers} onChange={(e) => setContainers(e.target.value)} aria-label={t("Số container rate card", "Rate card container count")} />
        </Field>
        <Field label={t("Cước biển (VNĐ)", "Ocean freight (VND)")} htmlFor="rc-ocean">
          <input id="rc-ocean" className="input" type="number" min={0} value={ocean} onChange={(e) => setOcean(e.target.value)} aria-label={t("Cước biển rate card", "Rate card ocean freight")} />
        </Field>
        <Field label={t("THC (VNĐ)", "THC (VND)")} htmlFor="rc-thc">
          <input id="rc-thc" className="input" type="number" min={0} value={thc} onChange={(e) => setThc(e.target.value)} aria-label={t("THC rate card", "Rate card THC")} />
        </Field>
        <Field label={t("CFS (VNĐ)", "CFS (VND)")} htmlFor="rc-cfs">
          <input id="rc-cfs" className="input" type="number" min={0} value={cfs} onChange={(e) => setCfs(e.target.value)} aria-label={t("CFS rate card", "Rate card CFS")} />
        </Field>
        <Field label={t("Phí chứng từ (VNĐ)", "Document fee (VND)")} htmlFor="rc-docs">
          <input id="rc-docs" className="input" type="number" min={0} value={docsFee} onChange={(e) => setDocsFee(e.target.value)} aria-label={t("Phí chứng từ rate card", "Rate card document fee")} />
        </Field>
        <Field label={t("Hiệu lực", "Effective")} htmlFor="rc-effective">
          <input id="rc-effective" className="input" type="text" value={effective} onChange={(e) => setEffective(e.target.value)} placeholder="Q4/2026" aria-label={t("Hiệu lực rate card", "Rate card effective date")} />
        </Field>
        <Field label={t("Ghi chú", "Notes")} htmlFor="rc-note" className="form-grid-full">
          <textarea id="rc-note" className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("Ghi chú rate card (không bắt buộc)", "Rate card notes (optional)")} aria-label={t("Ghi chú rate card", "Rate card notes")} />
        </Field>
      </div>
    </Modal>
  );
}
