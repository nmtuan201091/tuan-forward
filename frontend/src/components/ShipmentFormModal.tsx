import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useCarriers } from "../api/hooks";
import type { Operation, Shipment, ShipmentInput } from "../api/types";
import { useI18n } from "../lib/i18n";
import { STAGE_OPTIONS, stageLabel } from "../lib/shipment";
import { Field, Modal } from "./ui";

const datePattern = /^\d{2}\/\d{2}\/\d{4}$/;

function makeShipmentFormSchema(translate: (vi: string, en: string) => string) {
  return z.object({
    opsId: z.string().min(1, translate("Chọn mảng vận hành", "Select an operating area")),
    customer: z.string().trim().min(2, translate("Nhập tên khách hàng (≥ 2 ký tự)", "Enter customer name (≥ 2 characters)")),
    route: z.string().trim().min(3, translate("Nhập tuyến (ví dụ: Hải Phòng → Los Angeles)", "Enter route (e.g. Hai Phong → Los Angeles)")),
    mode: z.string().trim().min(2, translate("Nhập phương thức (ví dụ: FCL 2×40'HC)", "Enter mode (e.g. FCL 2'40HC)")),
    carrier: z.string(),
    service: z.string(),
    incoterm: z.string(),
    etd: z.string().regex(datePattern, translate("Định dạng dd/mm/yyyy", "Format dd/mm/yyyy")),
    eta: z.string().regex(datePattern, translate("Định dạng dd/mm/yyyy", "Format dd/mm/yyyy")),
    owner: z.string().trim().min(2, translate("Nhập người phụ trách", "Enter owner")),
    cargo: z.string(),
    hsCode: z.string(),
    cartons: z.number({ error: translate("Nhập số kiện hợp lệ", "Enter a valid package count") }).min(0, translate("Số kiện ≥ 0", "Packages ≥ 0")),
    grossKg: z.number({ error: translate("Nhập trọng lượng hợp lệ", "Enter a valid weight") }).min(0, translate("Trọng lượng ≥ 0", "Weight ≥ 0")),
    cbm: z.number({ error: translate("Nhập CBM hợp lệ", "Enter a valid CBM") }).min(0, translate("CBM ≥ 0", "CBM ≥ 0")),
    note: z.string(),
    stage: z.string().min(1, translate("Chọn chặng hiện tại", "Select current stage")),
  });
}

export const shipmentFormSchema = makeShipmentFormSchema((vi) => vi);

export type ShipmentFormValues = z.infer<typeof shipmentFormSchema>;

function defaultsFor(opsId: string, shipment?: Shipment | null): ShipmentFormValues {
  if (shipment) {
    return {
      opsId: shipment.opsId,
      customer: shipment.customer,
      route: shipment.route,
      mode: shipment.mode,
      carrier: shipment.carrier || "",
      service: shipment.service,
      incoterm: shipment.incoterm,
      etd: shipment.etd,
      eta: shipment.eta,
      owner: shipment.owner,
      cargo: shipment.cargo,
      hsCode: shipment.hsCode,
      cartons: shipment.cartons,
      grossKg: shipment.grossKg,
      cbm: shipment.cbm,
      note: shipment.note,
      stage: shipment.stage,
    };
  }
  return {
    opsId,
    customer: "",
    route: "",
    mode: "",
    carrier: "",
    service: "FCL export",
    incoterm: "FOB",
    etd: "",
    eta: "",
    owner: "",
    cargo: "",
    hsCode: "",
    cartons: 0,
    grossKg: 0,
    cbm: 0,
    note: "",
    stage: "new",
  };
}

export function ShipmentFormModal({
  open,
  opsId,
  operations,
  shipment,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  open: boolean;
  opsId: string;
  operations: Operation[];
  shipment?: Shipment | null;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (values: ShipmentInput) => Promise<void>;
}) {
  const { t } = useI18n();
  const carriersQuery = useCarriers();
  const carriers = carriersQuery.data ?? [];
  const schema = useMemo(() => makeShipmentFormSchema(t), [t]);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ShipmentFormValues>({
    resolver: zodResolver(schema),
    defaultValues: defaultsFor(opsId, shipment),
  });

  useEffect(() => {
    if (open) reset(defaultsFor(opsId, shipment));
  }, [open, opsId, shipment, reset]);

  const submit = handleSubmit(async (values) => {
    await onSubmit({
      ...values,
      customer: values.customer.trim(),
      route: values.route.trim(),
      mode: values.mode.trim(),
      owner: values.owner.trim(),
    });
  });

  return (
    <Modal
      open={open}
      title={shipment ? t("Sửa lô {id}", "Edit shipment {id}", { id: shipment.id }) : t("Thêm lô hàng mới", "Add new shipment")}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={pending}>
            {t("Huỷ", "Cancel")}
          </button>
          <button type="submit" form="shipmentForm" className="btn btn-primary" disabled={pending}>
            {pending ? t("Đang lưu…", "Saving…") : shipment ? t("Lưu thay đổi", "Save changes") : t("Tạo lô hàng", "Create shipment")}
          </button>
        </>
      }
    >
      <form id="shipmentForm" className="form-grid" onSubmit={(e) => void submit(e)} noValidate>
        {error && (
          <p className="form-error form-grid-full" role="alert">
            {error}
          </p>
        )}
        <Field label={t("Mảng vận hành", "Operating area")} htmlFor="sf-ops" error={errors.opsId?.message}>
          <select id="sf-ops" {...register("opsId")}>
            {operations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.shortName}
              </option>
            ))}
          </select>
        </Field>
        {!shipment ? (
          <>
            <input type="hidden" {...register("stage")} value="new" />
            <p className="cell-sub form-grid-full">{t("Lô mới luôn bắt đầu ở chặng “Mới tạo”. Chuyển chặng kế tiếp sau khi lưu.", "New shipments always start at “New”. Advance to the next stage after saving.")}</p>
          </>
        ) : shipment.stage === "closed" ? (
          <>
            <input type="hidden" {...register("stage")} value="closed" />
            <p className="cell-sub form-grid-full">{t("Lô đã đóng — chỉ có thể mở lại bằng chức năng mở lại lô (Quản trị, kèm lý do).", "This shipment is closed — only an Admin can reopen it with a reason.")}</p>
          </>
        ) : (
          <Field label={t("Chặng hiện tại", "Current stage")} htmlFor="sf-stage" error={errors.stage?.message}>
            <select id="sf-stage" {...register("stage")}>
              {STAGE_OPTIONS.filter((_, i) => i === STAGE_OPTIONS.findIndex((x) => x.id === shipment.stage) || i === STAGE_OPTIONS.findIndex((x) => x.id === shipment.stage) + 1).map((s) => (
                <option key={s.id} value={s.id}>
                  {stageLabel(s.id)}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label={t("Khách hàng", "Customer")} htmlFor="sf-customer" error={errors.customer?.message} className="form-grid-full">
          <input id="sf-customer" type="text" {...register("customer")} placeholder={t("Ví dụ: Điện tử VinaTech Bắc Ninh", "e.g. VinaTech Electronics Bac Ninh")} />
        </Field>
        <Field label={t("Hãng tàu (mã)", "Carrier code")} htmlFor="sf-carrier" error={errors.carrier?.message}>
          <input id="sf-carrier" type="text" list="sf-carrier-codes" {...register("carrier")} placeholder="MAEU" />
          <datalist id="sf-carrier-codes">
            {carriers.map((c) => (
              <option key={c.id} value={c.code}>{c.name}</option>
            ))}
          </datalist>
          <span className="cell-sub">{t("Chọn trong danh sách hoặc nhập mã thủ công", "Pick from the list or type a code manually")}</span>
        </Field>
        <Field label={t("Tuyến", "Route")} htmlFor="sf-route" error={errors.route?.message}>
          <input id="sf-route" type="text" {...register("route")} placeholder={t("Hải Phòng → Los Angeles", "Hai Phong → Los Angeles")} />
        </Field>
        <Field label={t("Phương thức", "Mode")} htmlFor="sf-mode" error={errors.mode?.message}>
          <input id="sf-mode" type="text" {...register("mode")} placeholder="FCL 2×40'HC" />
        </Field>
        <Field label={t("Dịch vụ", "Service")} htmlFor="sf-service" error={errors.service?.message}>
          <input id="sf-service" type="text" {...register("service")} placeholder="FCL export" />
        </Field>
        <Field label="Incoterm" htmlFor="sf-incoterm" error={errors.incoterm?.message}>
          <input id="sf-incoterm" type="text" {...register("incoterm")} placeholder="FOB" />
        </Field>
        <Field label="ETD (dd/mm/yyyy)" htmlFor="sf-etd" error={errors.etd?.message}>
          <input id="sf-etd" type="text" {...register("etd")} placeholder="14/12/2026" />
        </Field>
        <Field label="ETA (dd/mm/yyyy)" htmlFor="sf-eta" error={errors.eta?.message}>
          <input id="sf-eta" type="text" {...register("eta")} placeholder="06/01/2027" />
        </Field>
        <Field label={t("Người phụ trách", "Owner")} htmlFor="sf-owner" error={errors.owner?.message}>
          <input id="sf-owner" type="text" {...register("owner")} placeholder="Nguyễn Thu Hà" />
        </Field>
        <Field label={t("Mặt hàng", "Cargo")} htmlFor="sf-cargo" error={errors.cargo?.message}>
          <input id="sf-cargo" type="text" {...register("cargo")} placeholder={t("Linh kiện điện tử", "Electronic components")} />
        </Field>
        <Field label="HS Code" htmlFor="sf-hs" error={errors.hsCode?.message}>
          <input id="sf-hs" type="text" {...register("hsCode")} placeholder="8544.42.00" />
        </Field>
        <Field label={t("Số kiện", "Packages")} htmlFor="sf-cartons" error={errors.cartons?.message}>
          <input id="sf-cartons" type="number" inputMode="numeric" min={0} {...register("cartons", { valueAsNumber: true })} />
        </Field>
        <Field label={t("Trọng lượng (kg)", "Weight (kg)")} htmlFor="sf-kg" error={errors.grossKg?.message}>
          <input id="sf-kg" type="number" inputMode="decimal" min={0} step="0.1" {...register("grossKg", { valueAsNumber: true })} />
        </Field>
        <Field label={t("Thể tích (CBM)", "Volume (CBM)")} htmlFor="sf-cbm" error={errors.cbm?.message}>
          <input id="sf-cbm" type="number" inputMode="decimal" min={0} step="0.1" {...register("cbm", { valueAsNumber: true })} />
        </Field>
        <Field label={t("Ghi chú", "Notes")} htmlFor="sf-note" error={errors.note?.message} className="form-grid-full">
          <textarea id="sf-note" rows={2} {...register("note")} placeholder={t("Ghi chú vận hành (không bắt buộc)", "Operating notes (optional)")} />
        </Field>
      </form>
    </Modal>
  );
}
