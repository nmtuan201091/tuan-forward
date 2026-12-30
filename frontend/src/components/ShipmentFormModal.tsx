import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { useAuth } from "../auth/AuthContext";
import { useCarriers, useContacts, usePorts, useUsers } from "../api/hooks";
import type { Operation, Shipment, ShipmentInput } from "../api/types";
import { useI18n } from "../lib/i18n";
import {
  CONTAINER_TYPES,
  INCOTERM_OPTIONS,
  MODE_OPTIONS,
  SERVICE_OPTIONS,
  STAGE_OPTIONS,
  stageLabel,
} from "../lib/shipment";
import { Field, Modal } from "./ui";

const datePattern = /^\d{2}\/\d{2}\/\d{4}$/;

function makeShipmentFormSchema(translate: (vi: string, en: string) => string) {
  return z.object({
    opsId: z.string().min(1, translate("Chọn mảng vận hành", "Select an operating area")),
    customer: z.string().trim().min(2, translate("Nhập tên khách hàng (≥ 2 ký tự)", "Enter customer name (≥ 2 characters)")),
    contactId: z.string(),
    origin: z.string().trim().min(2, translate("Nhập điểm đi (cảng/địa chỉ)", "Enter origin (port/address)")),
    destination: z.string().trim().min(2, translate("Nhập điểm đến (cảng/địa chỉ)", "Enter destination (port/address)")),
    originPortCode: z.string(),
    destinationPortCode: z.string(),
    mode: z.enum(["FCL", "LCL"]),
    containers: z.array(z.object({ type: z.string(), quantity: z.number().min(1, translate("Số lượng ≥ 1", "Quantity ≥ 1")).max(99) })),
    service: z.string(),
    incoterm: z.string(),
    carrier: z.string(),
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

function splitRoute(route: string): [string, string] {
  const parts = (route || "").split("→");
  return [(parts[0] || "").trim(), (parts[1] || "").trim()];
}

function defaultsFor(opsId: string, shipment: Shipment | null | undefined, staffOwner: string): ShipmentFormValues {
  if (shipment) {
    const [routeOrigin, routeDestination] = splitRoute(shipment.route);
    const mode = shipment.mode === "LCL" ? "LCL" : "FCL";
    const containers = shipment.containers && shipment.containers.length > 0
      ? shipment.containers.map((c) => ({ type: c.type, quantity: c.quantity }))
      : mode === "FCL" ? [{ type: "40HC", quantity: 1 }] : [];
    return {
      opsId: shipment.opsId,
      customer: shipment.customer,
      contactId: shipment.contactId || "",
      origin: shipment.origin || routeOrigin,
      destination: shipment.destination || routeDestination,
      originPortCode: shipment.originPortCode || "",
      destinationPortCode: shipment.destinationPortCode || "",
      mode,
      containers,
      service: shipment.service || (mode === "FCL" ? "FCL" : "LCL"),
      incoterm: shipment.incoterm || "FOB",
      carrier: shipment.carrier || "",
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
    contactId: "",
    origin: "",
    destination: "",
    originPortCode: "",
    destinationPortCode: "",
    mode: "FCL",
    containers: [{ type: "40HC", quantity: 1 }],
    service: "FCL",
    incoterm: "FOB",
    carrier: "",
    etd: "",
    eta: "",
    owner: staffOwner,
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
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const carriers = useCarriers().data ?? [];
  const ports = usePorts().data ?? [];
  const contacts = useContacts().data ?? [];
  const users = useUsers(isAdmin).data ?? [];
  const schema = useMemo(() => makeShipmentFormSchema(t), [t]);
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    watch,
    formState: { errors },
  } = useForm<ShipmentFormValues>({
    resolver: zodResolver(schema),
    defaultValues: defaultsFor(opsId, shipment, isAdmin ? "" : user?.name || ""),
  });
  const { fields: containerFields, append, remove } = useFieldArray({ control, name: "containers" });
  const mode = watch("mode");

  useEffect(() => {
    if (open) {
      reset(defaultsFor(opsId, shipment, isAdmin ? "" : user?.name || ""));
      if (!isAdmin && !shipment) setValue("owner", user?.name || "");
    }
  }, [open, opsId, shipment, reset, isAdmin, user?.name, setValue]);

  const submit = handleSubmit(async (values) => {
    const origin = values.origin.trim();
    const destination = values.destination.trim();
    await onSubmit({
      ...values,
      customer: values.customer.trim(),
      origin,
      destination,
      route: `${origin} → ${destination}`,
      service: values.service.trim(),
      incoterm: values.incoterm.trim(),
      carrier: values.carrier.trim(),
      owner: values.owner.trim(),
      containers: values.mode === "FCL" ? values.containers : [],
      contactId: values.contactId.trim(),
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
      {error && <p className="form-error">{error}</p>}
      <form id="shipmentForm" onSubmit={submit} noValidate>
        <div className="form-grid">
          <Field label={t("Mảng vận hành", "Operating area")} htmlFor="sf-ops" error={errors.opsId?.message}>
            <select id="sf-ops" {...register("opsId")}>
              <option value="">{t("— Chọn mảng —", "— Select —")}</option>
              {operations.map((o) => (
                <option key={o.id} value={o.id}>{o.shortName || o.name}</option>
              ))}
            </select>
          </Field>
          <Field label={t("Từ danh bạ (tuỳ chọn)", "From contacts (optional)")} htmlFor="sf-contact" className="form-grid-full">
            <select
              id="sf-contact"
              {...register("contactId", {
                onChange: (e) => {
                  const c = contacts.find((x) => x.id === e.target.value);
                  if (c) setValue("customer", c.name);
                },
              })}
            >
              <option value="">{t("— Nhập tay / không gắn danh bạ —", "— Manual / no contact link —")}</option>
              {contacts.filter((c) => !c.deletedAt && (c.group === "customer" || !c.group)).map((c) => (
                <option key={c.id} value={c.id}>{c.name}{c.contactName ? ` — ${c.contactName}` : ""}</option>
              ))}
            </select>
            <span className="cell-sub">{t("Chọn liên hệ để tự điền tên khách hàng; vẫn sửa tay được.", "Pick a contact to fill the customer name; you can still edit it.")}</span>
          </Field>
          <Field label={t("Khách hàng", "Customer")} htmlFor="sf-customer" error={errors.customer?.message} className="form-grid-full">
            <input id="sf-customer" type="text" {...register("customer")} placeholder={t("Ví dụ: Điện tử VinaTech Bắc Ninh", "e.g. VinaTech Electronics Bac Ninh")} />
          </Field>
          <Field label={t("Điểm đi", "Origin")} htmlFor="sf-origin" error={errors.origin?.message}>
            <select
              id="sf-origin-port"
              {...register("originPortCode", {
                onChange: (e) => {
                  const p = ports.find((x) => x.code === e.target.value);
                  if (p) setValue("origin", p.name);
                },
              })}
            >
              <option value="">{t("— Chọn cảng/địa điểm (tuỳ chọn) —", "— Pick a port/location (optional) —")}</option>
              {ports.map((p) => <option key={p.code} value={p.code}>{p.code} — {p.name}</option>)}
            </select>
            <input id="sf-origin" type="text" {...register("origin")} placeholder={t("Hải Phòng / địa chỉ kho", "Hai Phong / warehouse address")} />
          </Field>
          <Field label={t("Điểm đến", "Destination")} htmlFor="sf-destination" error={errors.destination?.message}>
            <select
              id="sf-destination-port"
              {...register("destinationPortCode", {
                onChange: (e) => {
                  const p = ports.find((x) => x.code === e.target.value);
                  if (p) setValue("destination", p.name);
                },
              })}
            >
              <option value="">{t("— Chọn cảng/địa điểm (tuỳ chọn) —", "— Pick a port/location (optional) —")}</option>
              {ports.map((p) => <option key={p.code} value={p.code}>{p.code} — {p.name}</option>)}
            </select>
            <input id="sf-destination" type="text" {...register("destination")} placeholder={t("Los Angeles / địa chỉ kho", "Los Angeles / warehouse address")} />
          </Field>
          <Field label={t("Phương thức", "Mode")} htmlFor="sf-mode" error={errors.mode?.message}>
            <select id="sf-mode" {...register("mode")}>
              {MODE_OPTIONS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </Field>
          <Field label={t("Dịch vụ", "Service")} htmlFor="sf-service" error={errors.service?.message}>
            <select id="sf-service" {...register("service")}>
              <option value="">{t("— Chọn dịch vụ —", "— Select service —")}</option>
              {SERVICE_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Incoterm" htmlFor="sf-incoterm" error={errors.incoterm?.message}>
            <select id="sf-incoterm" {...register("incoterm")}>
              {INCOTERM_OPTIONS.map((i) => <option key={i} value={i}>{i}</option>)}
            </select>
          </Field>
          <Field label={t("Hãng tàu (mã)", "Carrier code")} htmlFor="sf-carrier" error={errors.carrier?.message}>
            <input id="sf-carrier" type="text" list="sf-carrier-codes" {...register("carrier")} placeholder="MAEU" />
            <datalist id="sf-carrier-codes">
              {carriers.map((c) => <option key={c.id} value={c.code}>{c.name}</option>)}
            </datalist>
            <span className="cell-sub">{t("Chọn trong danh sách hoặc nhập mã thủ công", "Pick from the list or type a code manually")}</span>
          </Field>
          {mode === "FCL" && (
            <div className="form-grid-full">
              <div className="field">
                <span>{t("Container (loại × số lượng)", "Containers (type × quantity)")}</span>
                <div className="container-lines">
                  {containerFields.map((f, idx) => (
                    <div className="container-line" key={f.id}>
                      <select aria-label={t("Loại container", "Container type")} {...register(`containers.${idx}.type`)}>
                        {CONTAINER_TYPES.map((ct) => <option key={ct} value={ct}>{ct}</option>)}
                      </select>
                      <input aria-label={t("Số lượng container", "Container quantity")} type="number" min={1} max={99} {...register(`containers.${idx}.quantity`, { valueAsNumber: true })} />
                      <button type="button" className="btn btn-soft-danger btn-sm" disabled={containerFields.length <= 1} onClick={() => remove(idx)}>×</button>
                    </div>
                  ))}
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => append({ type: "40HC", quantity: 1 })}>+ {t("Thêm container", "Add container")}</button>
                </div>
              </div>
            </div>
          )}
          {mode === "LCL" && (
            <p className="cell-sub form-grid-full">{t("LCL: nhập số kiện, trọng lượng và CBM bên dưới; không chọn container.", "LCL: enter packages, weight and CBM below; no container selection.")}</p>
          )}
          <Field label="ETD (dd/mm/yyyy)" htmlFor="sf-etd" error={errors.etd?.message}>
            <input id="sf-etd" type="text" {...register("etd")} placeholder="14/12/2026" />
          </Field>
          <Field label="ETA (dd/mm/yyyy)" htmlFor="sf-eta" error={errors.eta?.message}>
            <input id="sf-eta" type="text" {...register("eta")} placeholder="06/01/2027" />
          </Field>
          <Field label={t("Người phụ trách", "Owner")} htmlFor="sf-owner" error={errors.owner?.message}>
            {isAdmin ? (
              <>
                <input id="sf-owner" type="text" list="sf-owner-users" {...register("owner")} placeholder="Nguyễn Thu Hà" />
                <datalist id="sf-owner-users">
                  {users.map((u) => <option key={u.id} value={u.name}>{u.employeeCode ? `${u.employeeCode}` : u.username}</option>)}
                </datalist>
              </>
            ) : (
              <>
                <input id="sf-owner" type="text" {...register("owner")} readOnly aria-readonly="true" />
                <span className="cell-sub">{t("Nhân viên tự động phụ trách lô mình tạo.", "Staff members are automatically the owner of their shipments.")}</span>
              </>
            )}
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
                  <option key={s.id} value={s.id}>{stageLabel(s.id)}</option>
                ))}
              </select>
            </Field>
          )}
          <Field label={t("Ghi chú", "Notes")} htmlFor="sf-note" error={errors.note?.message} className="form-grid-full">
            <textarea id="sf-note" rows={2} {...register("note")} placeholder={t("Ghi chú vận hành (không bắt buộc)", "Operating notes (optional)")} />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
