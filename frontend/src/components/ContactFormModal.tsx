import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import type { Contact, ContactInput } from "../api/types";
import { useI18n } from "../lib/i18n";
import { CONTACT_GROUPS, contactGroupLabel } from "../lib/shipment";
import { Field, Modal } from "./ui";

const emailOk = (v: string) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

function makeContactFormSchema(translate: (vi: string, en: string) => string) {
  return z.object({
    name: z.string().trim().min(2, translate("Nhập tên tổ chức/cá nhân (≥ 2 ký tự)", "Enter organization/person name (≥ 2 characters)")),
    group: z.string().min(1, translate("Chọn nhóm", "Select a group")),
    contactName: z.string(),
    title: z.string(),
    phone: z.string(),
    email: z.string().trim().refine(emailOk, translate("Email không hợp lệ", "Invalid email")),
    zalo: z.string(),
    address: z.string(),
    tagsText: z.string(),
    notes: z.string(),
    relatedText: z.string(),
  });
}

export const contactFormSchema = makeContactFormSchema((vi) => vi);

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
  const { t } = useI18n();
  const schema = useMemo(() => makeContactFormSchema(t), [t]);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(schema),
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
      title={contact ? t("Sửa liên hệ — {name}", "Edit contact — {name}", { name: contact.name }) : t("Thêm liên hệ mới", "Add new contact")}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={pending}>
            {t("Huỷ", "Cancel")}
          </button>
          <button type="submit" form="contactForm" className="btn btn-primary" disabled={pending}>
            {pending ? t("Đang lưu…", "Saving…") : contact ? t("Lưu thay đổi", "Save changes") : t("Thêm liên hệ", "Add contact")}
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
        <Field label={t("Tên tổ chức / cá nhân", "Organization / person name")} htmlFor="cf-name" error={errors.name?.message} className="form-grid-full">
          <input id="cf-name" type="text" {...register("name")} placeholder={t("Ví dụ: Công ty Điện tử VinaTech Bắc Ninh", "e.g. VinaTech Electronics Bac Ninh")} />
        </Field>
        <Field label={t("Nhóm", "Group")} htmlFor="cf-group" error={errors.group?.message}>
          <select id="cf-group" {...register("group")}>
            {CONTACT_GROUPS.map((g) => (
              <option key={g.id} value={g.id}>
                {contactGroupLabel(g.id)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("Người liên hệ", "Contact person")} htmlFor="cf-contactName" error={errors.contactName?.message}>
          <input id="cf-contactName" type="text" {...register("contactName")} placeholder="Đỗ Minh Trí" />
        </Field>
        <Field label={t("Chức vụ", "Title")} htmlFor="cf-title" error={errors.title?.message}>
          <input id="cf-title" type="text" {...register("title")} placeholder={t("Trưởng phòng Xuất nhập khẩu", "Import/Export Manager")} />
        </Field>
        <Field label={t("Điện thoại", "Phone")} htmlFor="cf-phone" error={errors.phone?.message}>
          <input id="cf-phone" type="tel" {...register("phone")} placeholder="0900 000 101" />
        </Field>
        <Field label="Email" htmlFor="cf-email" error={errors.email?.message}>
          <input id="cf-email" type="email" {...register("email")} placeholder="xnk@vinatech-demo.vn" />
        </Field>
        <Field label="Zalo" htmlFor="cf-zalo" error={errors.zalo?.message}>
          <input id="cf-zalo" type="text" {...register("zalo")} placeholder="0900 000 101" />
        </Field>
        <Field label={t("Địa chỉ / Khu vực", "Address / Area")} htmlFor="cf-address" error={errors.address?.message} className="form-grid-full">
          <input id="cf-address" type="text" {...register("address")} placeholder={t("KCN Quế Võ, Bắc Ninh", "Que Vo Industrial Park, Bac Ninh")} />
        </Field>
        <Field label={t("Thẻ (cách nhau bởi dấu phẩy)", "Tags (comma-separated)")} htmlFor="cf-tags" error={errors.tagsText?.message}>
          <input id="cf-tags" type="text" {...register("tagsText")} placeholder={t("Khách hàng XK, Tuyến US", "Export customer, US route")} />
        </Field>
        <Field label={t("Lô liên quan (cách nhau bởi dấu phẩy)", "Related shipments (comma-separated)")} htmlFor="cf-related" error={errors.relatedText?.message}>
          <input id="cf-related" type="text" {...register("relatedText")} placeholder="SHP-261201, IMP-261202" />
        </Field>
        <Field label={t("Ghi chú", "Notes")} htmlFor="cf-notes" error={errors.notes?.message} className="form-grid-full">
          <textarea id="cf-notes" rows={2} {...register("notes")} placeholder={t("Ghi chú chăm sóc / ưu tiên", "Account care / priority notes")} />
        </Field>
      </form>
    </Modal>
  );
}
