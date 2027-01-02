import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { useApproveDocumentOcr } from "../api/hooks";
import type { ShipmentDocument } from "../api/types";
import { errorText } from "./ui";
import { useI18n } from "../lib/i18n";

const schema = z.object({
  fields: z.array(z.object({
    label: z.string().trim().min(1, "Thiếu nhãn trường"),
    value: z.string().trim(),
    confidence: z.number().min(0).max(1),
  })).min(1, "Cần ít nhất một trường OCR"),
  applyToShipment: z.boolean(),
  note: z.string(),
});
type FormValues = z.infer<typeof schema>;

export function OcrApproveModal({
  shipmentId, doc, onClose, onDone,
}: { shipmentId: string; doc: ShipmentDocument | null; onClose: () => void; onDone: (docName: string) => void }) {
  const { t } = useI18n();
  const approve = useApproveDocumentOcr(shipmentId);
  const [error, setError] = useState<string | null>(null);
  const { register, control, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { fields: [], applyToShipment: true, note: "" },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "fields" });

  useEffect(() => {
    if (!doc) return;
    setError(null);
    reset({
      fields: doc.ocrFields.map((f) => ({ label: f.label, value: f.value, confidence: Math.min(1, Math.max(0, Number(f.confidence) || 0)) })),
      applyToShipment: true,
      note: "",
    });
  }, [doc, reset]);

  if (!doc) return null;
  const submit = handleSubmit(async (values) => {
    setError(null);
    try {
      await approve.mutateAsync({ docId: doc.id, fields: values.fields, applyToShipment: values.applyToShipment, note: values.note });
      onDone(doc.name);
    } catch (err) { setError(errorText(err)); }
  });

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label={t("Duyệt OCR tài liệu", "Approve document OCR")}>
      <div className="modal-box" style={{ width: "min(860px, 100%)" }}>
        <div className="modal-header">
          <h2 className="modal-title">{t("Duyệt OCR tài liệu", "Approve document OCR")} · {doc.name}</h2>
          <button type="button" className="btn btn-sm" onClick={onClose}>{t("Đóng", "Close")}</button>
        </div>
        <form onSubmit={submit}>
          <div className="modal-body">
            {error && <div className="banner banner-danger" role="alert">{error}</div>}
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>{t("Nhãn", "Label")}</th><th>{t("Giá trị", "Value")}</th><th>Confidence</th><th /></tr></thead>
                <tbody>
                  {fields.map((field, idx) => (
                    <tr key={field.id}>
                      <td><input className="input" aria-label={`OCR label ${idx + 1}`} {...register(`fields.${idx}.label` as const)} /></td>
                      <td><input className="input" aria-label={`OCR value ${idx + 1}`} {...register(`fields.${idx}.value` as const)} /></td>
                      <td><input className="input" aria-label={`OCR confidence ${idx + 1}`} type="number" step="0.01" min={0} max={1} {...register(`fields.${idx}.confidence` as const, { valueAsNumber: true })} /></td>
                      <td><button type="button" className="btn btn-sm btn-danger" onClick={() => remove(idx)}>{t("Xoá", "Remove")}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="page-actions"><button type="button" className="btn btn-sm" onClick={() => append({ label: "", value: "", confidence: 0.5 })}>{t("Thêm trường", "Add field")}</button></div>
            {errors.fields && <div className="cell-sub field-error">{errors.fields.message}</div>}
            <label className="field" style={{ marginTop: 10 }}><input type="checkbox" {...register("applyToShipment")} /> {t("Áp dụng các trường nhận diện vào lô sau khi duyệt", "Apply recognized fields to shipment after approval")}</label>
            <label className="field"><span>{t("Ghi chú", "Note")}</span><input className="input" {...register("note")} /></label>
            <p className="cell-sub">{t("Chỉ áp dụng các trường có nhãn phù hợp (Invoice No, Total, HS Code, Gross Weight, CBM, Description).", "Only recognized labels are applied (Invoice No, Total, HS Code, Gross Weight, CBM, Description).")}</p>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose}>{t("Huỷ", "Cancel")}</button>
            <button type="submit" className="btn btn-primary" disabled={isSubmitting}>{isSubmitting ? t("Đang lưu…", "Saving…") : t("Duyệt & điền lô", "Approve & apply")}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
