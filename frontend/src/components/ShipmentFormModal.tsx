import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import type { Operation, Shipment, ShipmentInput } from "../api/types";
import { STAGE_OPTIONS } from "../lib/shipment";
import { Field, Modal } from "./ui";

const datePattern = /^\d{2}\/\d{2}\/\d{4}$/;

export const shipmentFormSchema = z.object({
  opsId: z.string().min(1, "Chọn mảng vận hành"),
  customer: z.string().trim().min(2, "Nhập tên khách hàng (≥ 2 ký tự)"),
  route: z.string().trim().min(3, "Nhập tuyến (ví dụ: Hải Phòng → Los Angeles)"),
  mode: z.string().trim().min(2, "Nhập phương thức (ví dụ: FCL 2×40'HC)"),
  service: z.string(),
  incoterm: z.string(),
  etd: z.string().regex(datePattern, "Định dạng dd/mm/yyyy"),
  eta: z.string().regex(datePattern, "Định dạng dd/mm/yyyy"),
  owner: z.string().trim().min(2, "Nhập người phụ trách"),
  cargo: z.string(),
  hsCode: z.string(),
  cartons: z.number({ error: "Nhập số kiện hợp lệ" }).min(0, "Số kiện ≥ 0"),
  grossKg: z.number({ error: "Nhập trọng lượng hợp lệ" }).min(0, "Trọng lượng ≥ 0"),
  cbm: z.number({ error: "Nhập CBM hợp lệ" }).min(0, "CBM ≥ 0"),
  note: z.string(),
  stage: z.string().min(1, "Chọn chặng hiện tại"),
});

export type ShipmentFormValues = z.infer<typeof shipmentFormSchema>;

function defaultsFor(opsId: string, shipment?: Shipment | null): ShipmentFormValues {
  if (shipment) {
    return {
      opsId: shipment.opsId,
      customer: shipment.customer,
      route: shipment.route,
      mode: shipment.mode,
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
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ShipmentFormValues>({
    resolver: zodResolver(shipmentFormSchema),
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
      title={shipment ? `Sửa lô ${shipment.id}` : "Thêm lô hàng mới"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={pending}>
            Huỷ
          </button>
          <button type="submit" form="shipmentForm" className="btn btn-primary" disabled={pending}>
            {pending ? "Đang lưu…" : shipment ? "Lưu thay đổi" : "Tạo lô hàng"}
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
        <Field label="Mảng vận hành" htmlFor="sf-ops" error={errors.opsId?.message}>
          <select id="sf-ops" {...register("opsId")}>
            {operations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.shortName}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Chặng hiện tại" htmlFor="sf-stage" error={errors.stage?.message}>
          <select id="sf-stage" {...register("stage")}>
            {STAGE_OPTIONS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Khách hàng" htmlFor="sf-customer" error={errors.customer?.message} className="form-grid-full">
          <input id="sf-customer" type="text" {...register("customer")} placeholder="Ví dụ: Điện tử VinaTech Bắc Ninh" />
        </Field>
        <Field label="Tuyến" htmlFor="sf-route" error={errors.route?.message}>
          <input id="sf-route" type="text" {...register("route")} placeholder="Hải Phòng → Los Angeles" />
        </Field>
        <Field label="Phương thức" htmlFor="sf-mode" error={errors.mode?.message}>
          <input id="sf-mode" type="text" {...register("mode")} placeholder="FCL 2×40'HC" />
        </Field>
        <Field label="Dịch vụ" htmlFor="sf-service" error={errors.service?.message}>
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
        <Field label="Người phụ trách" htmlFor="sf-owner" error={errors.owner?.message}>
          <input id="sf-owner" type="text" {...register("owner")} placeholder="Nguyễn Thu Hà" />
        </Field>
        <Field label="Mặt hàng" htmlFor="sf-cargo" error={errors.cargo?.message}>
          <input id="sf-cargo" type="text" {...register("cargo")} placeholder="Linh kiện điện tử" />
        </Field>
        <Field label="HS Code" htmlFor="sf-hs" error={errors.hsCode?.message}>
          <input id="sf-hs" type="text" {...register("hsCode")} placeholder="8544.42.00" />
        </Field>
        <Field label="Số kiện" htmlFor="sf-cartons" error={errors.cartons?.message}>
          <input id="sf-cartons" type="number" inputMode="numeric" min={0} {...register("cartons", { valueAsNumber: true })} />
        </Field>
        <Field label="Trọng lượng (kg)" htmlFor="sf-kg" error={errors.grossKg?.message}>
          <input id="sf-kg" type="number" inputMode="decimal" min={0} step="0.1" {...register("grossKg", { valueAsNumber: true })} />
        </Field>
        <Field label="Thể tích (CBM)" htmlFor="sf-cbm" error={errors.cbm?.message}>
          <input id="sf-cbm" type="number" inputMode="decimal" min={0} step="0.1" {...register("cbm", { valueAsNumber: true })} />
        </Field>
        <Field label="Ghi chú" htmlFor="sf-note" error={errors.note?.message} className="form-grid-full">
          <textarea id="sf-note" rows={2} {...register("note")} placeholder="Ghi chú vận hành (không bắt buộc)" />
        </Field>
      </form>
    </Modal>
  );
}

