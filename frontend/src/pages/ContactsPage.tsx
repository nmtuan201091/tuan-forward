import { useMemo, useRef, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { apiDownload } from "../api/client";
import { useContacts, useCreateContact, useDeleteContact, useImportContacts, useUpdateContact } from "../api/hooks";
import type { Contact, ContactInput } from "../api/types";
import { ContactFormModal } from "../components/ContactFormModal";
import { Banner, LoadingCard, Modal, PageHeader, errorText } from "../components/ui";
import { CONTACT_GROUPS, contactGroupLabel } from "../lib/shipment";

type FormState = { mode: "create" } | { mode: "edit"; contact: Contact } | null;

function groupBadgeClass(group: string): string {
  switch (group) {
    case "customer":
      return "badge-info";
    case "carrier":
      return "badge-warning";
    case "trucking":
      return "badge-warning";
    case "logistics":
      return "badge-success";
    default:
      return "badge-neutral";
  }
}

export function ContactsPage() {
  const { user } = useAuth();
  const role = user?.role ?? "staff";
  const contactsQuery = useContacts();
  const createContact = useCreateContact();
  const updateContact = useUpdateContact();
  const deleteContact = useDeleteContact();
  const importContacts = useImportContacts();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [formState, setFormState] = useState<FormState>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Contact | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const contacts = contactsQuery.data ?? [];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contacts.filter((c) => {
      if (group && c.group !== group) return false;
      if (!q) return true;
      return [c.name, c.contactName, c.title, c.phone, c.email, c.address, (c.tags ?? []).join(" "), c.notes]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [contacts, query, group]);

  if (contactsQuery.isLoading) return <LoadingCard text="Đang tải danh bạ…" />;
  if (contactsQuery.error) {
    return (
      <div className="page">
        <Banner kind="error">{errorText(contactsQuery.error)}</Banner>
        <button type="button" className="btn btn-outline" onClick={() => void contactsQuery.refetch()}>
          Thử lại
        </button>
      </div>
    );
  }

  const openCreate = () => {
    setFormError(null);
    setFormState({ mode: "create" });
  };

  const handleSubmit = async (input: ContactInput) => {
    setFormError(null);
    try {
      if (formState?.mode === "edit") {
        await updateContact.mutateAsync({ id: formState.contact.id, patch: input });
        setBanner(`Đã cập nhật liên hệ "${input.name}".`);
      } else {
        const created = await createContact.mutateAsync(input);
        setBanner(`Đã thêm liên hệ "${created.name}" (${created.id}).`);
      }
      setFormState(null);
    } catch (err) {
      setFormError(errorText(err));
    }
  };

  const handleExport = async () => {
    setActionError(null);
    try {
      const { blob, filename } = await apiDownload("/contacts/export");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename ?? "contacts.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setBanner(`Đã xuất danh bạ ra tệp ${filename}.`);
    } catch (err) {
      setActionError(errorText(err));
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setActionError(null);
    setBanner(null);
    try {
      const res = await importContacts.mutateAsync(file);
      setBanner(`Đã nhập CSV "${file.name}": ${res.created} thêm, ${res.updated} cập nhật, ${res.skipped} bỏ qua.`);
      if (res.errors.length > 0) {
        setActionError(`Dòng lỗi: ${res.errors.map((x) => `${x.row} (${x.message})`).join("; ")}`);
      }
    } catch (err) {
      setActionError(errorText(err));
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setActionError(null);
    try {
      const { id, name } = pendingDelete;
      await deleteContact.mutateAsync(id);
      setPendingDelete(null);
      setBanner(`Đã xoá liên hệ "${name}".`);
    } catch (err) {
      setActionError(errorText(err));
    }
  };

  const pending = createContact.isPending || updateContact.isPending;

  return (
    <div className="page">
      <PageHeader
        title="Danh bạ"
        subtitle="Khách hàng, hãng tàu, nhà xe và đại lý — thêm/sửa/xoá bằng form có kiểm tra dữ liệu (React Hook Form + Zod), lưu qua API."
        actions={
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              aria-label="Tệp CSV liên hệ"
              onChange={(e) => void handleImportFile(e)}
            />
            <button type="button" className="btn btn-outline" disabled={importContacts.isPending} onClick={() => fileInputRef.current?.click()}>
              {importContacts.isPending ? "Đang nhập…" : "Nhập CSV"}
            </button>
            <button type="button" className="btn btn-outline" onClick={() => void handleExport()}>
              Xuất CSV
            </button>
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              + Thêm liên hệ
            </button>
          </>
        }
      />

      {banner && <Banner kind="success">{banner}</Banner>}
      {actionError && <Banner kind="error">{actionError}</Banner>}

      <section className="card" aria-labelledby="contactsTitle">
        <header className="card-header">
          <h2 className="card-title" id="contactsTitle">
            Liên hệ <span className="badge badge-neutral">{filtered.length}/{contacts.length}</span>
          </h2>
        </header>
        <div className="toolbar">
          <input
            type="search"
            className="input toolbar-search"
            placeholder="Tìm tên, người liên hệ, điện thoại, email, ghi chú…"
            aria-label="Tìm liên hệ"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select className="input" aria-label="Lọc theo nhóm" value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">Tất cả nhóm</option>
            {CONTACT_GROUPS.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
          <span className="toolbar-note">Tổng {contacts.length} liên hệ</span>
        </div>
        <div className="table-wrap">
          <table className="data-table data-table-wide">
            <thead>
              <tr>
                <th>Liên hệ</th>
                <th>Nhóm</th>
                <th>Thông tin</th>
                <th>Khu vực / Địa chỉ</th>
                <th>Ghi chú</th>
                <th>Cập nhật</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="empty-cell">
                    Không có liên hệ phù hợp bộ lọc.
                  </td>
                </tr>
              )}
              {filtered.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div className="fw-600">{c.name}</div>
                    <div className="cell-sub">
                      {c.contactName || "—"}
                      {c.title ? ` · ${c.title}` : ""}
                    </div>
                    {(c.tags ?? []).length > 0 && (
                      <div className="tag-row">
                        {c.tags.map((t) => (
                          <span key={t} className="tag">
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td>
                    <span className={`badge ${groupBadgeClass(c.group)}`}>{contactGroupLabel(c.group)}</span>
                  </td>
                  <td>
                    <div>{c.phone || "—"}</div>
                    <div className="cell-sub">{c.email || "—"}</div>
                    {c.zalo && <div className="cell-sub">Zalo: {c.zalo}</div>}
                  </td>
                  <td className="cell-sub">{c.address || "—"}</td>
                  <td className="cell-sub cell-wrap">{c.notes || "—"}</td>
                  <td className="cell-sub">{c.updatedAt || "—"}</td>
                  <td>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          setFormError(null);
                          setFormState({ mode: "edit", contact: c });
                        }}
                      >
                        Sửa
                      </button>
                      {role === "admin" && (
                        <button
                          type="button"
                          className="btn btn-soft-danger btn-sm"
                          onClick={() => {
                            setActionError(null);
                            setPendingDelete(c);
                          }}
                        >
                          Xoá
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {role !== "admin" && <p className="empty-note">Vai trò Nhân viên được xem/sửa nhưng không được xoá liên hệ.</p>}
      </section>

      <ContactFormModal
        open={formState !== null}
        contact={formState?.mode === "edit" ? formState.contact : null}
        pending={pending}
        error={formError}
        onClose={() => setFormState(null)}
        onSubmit={handleSubmit}
      />

      <Modal
        open={pendingDelete !== null}
        title="Xoá liên hệ"
        onClose={() => setPendingDelete(null)}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setPendingDelete(null)} disabled={deleteContact.isPending}>
              Huỷ
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void handleDelete()} disabled={deleteContact.isPending}>
              {deleteContact.isPending ? "Đang xoá…" : "Xoá liên hệ"}
            </button>
          </>
        }
      >
        <p>
          Xoá liên hệ <strong>{pendingDelete?.name}</strong>? Hành động này không hoàn tác.
        </p>
        {actionError && (
          <p className="form-error" role="alert">
            {actionError}
          </p>
        )}
      </Modal>

      <p className="page-footnote">
        <code>GET/POST/PATCH/DELETE /contacts</code> — xoá yêu cầu vai trò Quản trị.
      </p>
    </div>
  );
}
