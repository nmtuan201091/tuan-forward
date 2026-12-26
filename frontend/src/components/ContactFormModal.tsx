import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import type { Contact, ContactInput } from "../api/types";
import { CONTACT_GROUPS } from "../lib/shipment";
import { Field, Modal } from "./ui";

const emailOk = (v: string) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export const contactFormSchema = z.object({
  name: z.string().trim().min(2, "Nhập tên tổ chức/cá nhân (≥ 2 ký tự)"),
  group: z.string().min(1, "Chọn nhóm"),
  contactName: z.string(),
  title: z.string(),
  phone: z.string(),
  email: z.string().trim().refine(emailOk, "Email không hợp lệ"),
  zalo: z.string(),
  address: z.string(),
  tagsText: z.string(),
  notes: z.string(),
  relatedText: z.string(),
});

type ContactFormValues = z.infer<typeof contactFormSchema>;

function splitCsv(value: string): string[] {
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function defaultsFor(contact?: Contact | null): ContactFormValues {
  if (contact) {
    return {
      name: contact.name,
      group: contact.group,
      contactName: contact.contactName,
      title: contact.title,
      phone: contact.phone,
      email: contact.email,
      zalo: contact.zalo,
      address: contact.address,
      tagsText: (contact.tags ?? []).join(", "),
      notes: contact.notes,
      relatedText: (contact.relatedShipments ?? []).join(", "),
    };
  }
  return {
    name: "",
    group: "customer",
    contactName: "",
    title: "",
    phone: "",
    email: "",
    zalo: "",
    address: "",
    tagsText: "",
    notes: "",
    relatedText: "",
  };
}

export function ContactFormModal({
  open,
  contact,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  open: boolean;
  contact?: Contact | null;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: ContactInput) => Promise<void>;
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactFormSchema),
    defaultValues: defaultsFor(contact),
  });

  useEffect(() => {
    if (open) reset(defaultsFor(contact));
  }, [open, contact, reset]);

  const submit = handleSubmit(async (v) => {
    await onSubmit({
      name: v.name.trim(),
      group: v.group,
      contactName: v.contactName.trim(),
      title: v.title.trim(),
      phone: v.phone.trim(),
      email: v.email.trim(),
      zalo: v.zalo.trim(),
      address: v.address.trim(),
      tags: splitCsv(v.tagsText),
      notes: v.notes.trim(),
      relatedShipments: splitCsv(v.relatedText),
    });
  });

  return (
    <Modal
      open={open}
      title={contact ? `Sửa liên hệ — ${contact.name}` : "Thêm liên hệ mới"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={pending}>
            Huỷ
          </button>
          <button type="submit" form="contactForm" className="btn btn-primary" disabled={pending}>
            {pending ? "Đang lưu…" : contact ? "Lưu thay đổi" : "Thêm liên hệ"}
          </button>
        </>
      }
    >
      <form id="contactForm" className="form-grid" onSubmit={(e) => void submit(e)} noValidate>
        {error && (
          <p className="form-error form-grid-full" role="alert">
            {error}
          </p>
        )}
        <Field label="Tên tổ chức / cá nhân" htmlFor="cf-name" error={errors.name?.message} className="form-grid-full">
          <input id="cf-name" type="text" {...register("name")} placeholder="Ví dụ: Công ty Điện tử VinaTech Bắc Ninh" />
        </Field>
        <Field label="Nhóm" htmlFor="cf-group" error={errors.group?.message}>
          <select id="cf-group" {...register("group")}>
            {CONTACT_GROUPS.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Người liên hệ" htmlFor="cf-contactName" error={errors.contactName?.message}>
          <input id="cf-contactName" type="text" {...register("contactName")} placeholder="Đỗ Minh Trí" />
        </Field>
        <Field label="Chức vụ" htmlFor="cf-title" error={errors.title?.message}>
          <input id="cf-title" type="text" {...register("title")} placeholder="Trưởng phòng Xuất nhập khẩu" />
        </Field>
        <Field label="Điện thoại" htmlFor="cf-phone" error={errors.phone?.message}>
          <input id="cf-phone" type="tel" {...register("phone")} placeholder="0900 000 101" />
        </Field>
        <Field label="Email" htmlFor="cf-email" error={errors.email?.message}>
          <input id="cf-email" type="email" {...register("email")} placeholder="xnk@vinatech-demo.vn" />
        </Field>
        <Field label="Zalo" htmlFor="cf-zalo" error={errors.zalo?.message}>
          <input id="cf-zalo" type="text" {...register("zalo")} placeholder="0900 000 101" />
        </Field>
        <Field label="Địa chỉ / Khu vực" htmlFor="cf-address" error={errors.address?.message} className="form-grid-full">
          <input id="cf-address" type="text" {...register("address")} placeholder="KCN Quế Võ, Bắc Ninh" />
        </Field>
        <Field label="Thẻ (cách nhau bởi dấu phẩy)" htmlFor="cf-tags" error={errors.tagsText?.message}>
          <input id="cf-tags" type="text" {...register("tagsText")} placeholder="Khách hàng XK, Tuyến US" />
        </Field>
        <Field label="Lô liên quan (cách nhau bởi dấu phẩy)" htmlFor="cf-related" error={errors.relatedText?.message}>
          <input id="cf-related" type="text" {...register("relatedText")} placeholder="SHP-261201, IMP-261202" />
        </Field>
        <Field label="Ghi chú" htmlFor="cf-notes" error={errors.notes?.message} className="form-grid-full">
          <textarea id="cf-notes" rows={2} {...register("notes")} placeholder="Ghi chú chăm sóc / ưu tiên" />
        </Field>
      </form>
    </Modal>
  );
}
