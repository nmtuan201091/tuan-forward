import { useState } from "react";
import { useCreateUser, useDeleteUser, useUpdateUser, useUsers } from "../api/hooks";
import type { AdminUser, UserCreateInput, UserUpdateInput } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { UserFormModal } from "../components/UserFormModal";
import { Banner, LoadingCard, Modal, PageHeader, errorText } from "../components/ui";
import { t as globalT, useI18n } from "../lib/i18n";

type FormState = { mode: "create" } | { mode: "edit"; user: AdminUser } | null;

function roleLabel(role: string): string {
  return role === "admin" ? globalT("Quản trị", "Admin") : globalT("Nhân viên", "Staff");
}

type PermItem = { label: string; labelEn: string; admin: boolean; staff: boolean };
type PermGroup = { group: string; groupEn: string; items: PermItem[] };

const PERMISSION_MATRIX: PermGroup[] = [
  {
    group: "Vận hành lô hàng",
    groupEn: "Shipment operations",
    items: [
      { label: "Xem Dashboard, lô hàng, chứng từ, hãng tàu, danh bạ", labelEn: "View Dashboard, shipments, documents, carriers, contacts", admin: true, staff: true },
      { label: "Thêm/sửa lô hàng, thanh toán, công việc, ghi chú", labelEn: "Add/edit shipments, payments, tasks, notes", admin: true, staff: true },
      { label: "Upload/xoá tài liệu, chạy OCR tài liệu", labelEn: "Upload/delete documents, run document OCR", admin: true, staff: true },
      { label: "Yêu cầu duyệt & thu hồi yêu cầu duyệt của mình", labelEn: "Request approval & withdraw own approval requests", admin: true, staff: true },
      { label: "Duyệt / từ chối yêu cầu duyệt", labelEn: "Approve / reject approval requests", admin: true, staff: false },
      { label: "Xoá lô hàng / liên hệ, khôi phục thùng rác", labelEn: "Delete shipments / contacts, restore from trash", admin: true, staff: false },
    ],
  },
  {
    group: "Cước & quy trình",
    groupEn: "Charges & workflows",
    items: [
      { label: "Xem Debit Note, chạy đối soát, xem rate card", labelEn: "View Debit Notes, run reconciliation, view rate cards", admin: true, staff: true },
      { label: "Thêm/sửa Debit Note", labelEn: "Add/edit Debit Notes", admin: true, staff: true },
      { label: "Xoá Debit Note", labelEn: "Delete Debit Notes", admin: true, staff: false },
      { label: "Thêm / sửa / xoá rate card hợp đồng", labelEn: "Add / edit / delete contract rate cards", admin: true, staff: false },
      { label: "Chạy thử quy trình tự động hoá", labelEn: "Test-run automation workflows", admin: true, staff: true },
      { label: "Bật / tắt quy trình tự động hoá", labelEn: "Enable / disable automation workflows", admin: true, staff: false },
    ],
  },
  {
    group: "Dữ liệu & hệ thống",
    groupEn: "Data & system",
    items: [
      { label: "Danh bạ: thêm/sửa/xoá, nhập/xuất CSV", labelEn: "Contacts: add/edit/delete, import/export CSV", admin: true, staff: true },
      { label: "Theo dõi container (Traqo Ocean)", labelEn: "Container tracking (Traqo Ocean)", admin: true, staff: true },
      { label: "Xem thông báo, đánh dấu đã đọc", labelEn: "View notifications, mark as read", admin: true, staff: true },
      { label: "Xem lịch sử thao tác / audit log trong hồ sơ", labelEn: "View activity history / audit log in profiles", admin: true, staff: true },
      { label: "Quản lý người dùng, cấp vai trò, khoá tài khoản (trang này)", labelEn: "Manage users, assign roles, lock accounts (this page)", admin: true, staff: false },
    ],
  },
];

export function UsersPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const usersQuery = useUsers(isAdmin);
  const createUser = useCreateUser();
  const updateUser = useUpdateUser();
  const deleteUser = useDeleteUser();
  const [formState, setFormState] = useState<FormState>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<AdminUser | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!isAdmin) {
    return (
      <div className="page">
        <PageHeader
          title={t("Người dùng & phân quyền", "Users & permissions")}
          subtitle={t("Chỉ Quản trị (admin) được quản lý tài khoản, cấp vai trò và khoá tài khoản.", "Only Admins can manage accounts, assign roles, and lock accounts.")}
        />
        <div className="card state-card">
          <h2 className="card-title">{t("Không có quyền truy cập", "No access permission")}</h2>
          <p className="page-subtitle">
            {t("Tài khoản hiện tại là", "The current account is")} <strong>{t("Nhân viên (staff)", "Staff")}</strong>. {t("Hãy đăng nhập bằng tài khoản Quản trị (vd", "Sign in with an Admin account (e.g.")} <code>admin</code>{t(") để quản lý người dùng.", ") to manage users.")}
          </p>
        </div>
      </div>
    );
  }

  if (usersQuery.isLoading) return <LoadingCard text={t("Đang tải danh sách người dùng…", "Loading users…")} />;
  if (usersQuery.error) {
    return (
      <div className="page">
        <Banner kind="error">{errorText(usersQuery.error)}</Banner>
        <button type="button" className="btn btn-outline" onClick={() => void usersQuery.refetch()}>
          {t("Thử lại", "Retry")}
        </button>
      </div>
    );
  }

  const users = usersQuery.data ?? [];
  const activeAdmins = users.filter((u) => u.role === "admin" && u.active).length;
  const activeStaff = users.filter((u) => u.role === "staff" && u.active).length;
  const lockedCount = users.filter((u) => !u.active).length;

  const isSelf = (u: AdminUser) => (user?.email ?? "").toLowerCase() === u.email.toLowerCase();

  const openCreate = () => {
    setFormError(null);
    setFormState({ mode: "create" });
  };

  const handleSubmit = async (input: UserCreateInput | UserUpdateInput) => {
    setFormError(null);
    try {
      if (formState?.mode === "edit") {
        const updated = await updateUser.mutateAsync({ id: formState.user.id, patch: input as UserUpdateInput });
        setBanner(
          t(
            "Đã cập nhật người dùng \"{username}\" ({name}) — {role} · {status}.",
            "User \"{username}\" ({name}) updated — {role} · {status}.",
            { username: updated.username, name: updated.name, role: roleLabel(updated.role), status: updated.active ? t("Hoạt động", "Active") : t("Đã khoá", "Locked") },
          ),
        );
      } else {
        const created = await createUser.mutateAsync(input as UserCreateInput);
        setBanner(
          t("Đã tạo người dùng \"{username}\" ({name}) — {role}.", "User \"{username}\" ({name}) created — {role}.", {
            username: created.username,
            name: created.name,
            role: roleLabel(created.role),
          }),
        );
      }
      setFormState(null);
      setActionError(null);
    } catch (err) {
      setFormError(errorText(err));
    }
  };

  const toggleActive = async (u: AdminUser) => {
    setActionError(null);
    setBanner(null);
    setBusyId(u.id);
    try {
      const updated = await updateUser.mutateAsync({ id: u.id, patch: { active: !u.active } });
      setBanner(
        t("Đã {action} tài khoản \"{username}\".", "Account \"{username}\" {action}.", {
          action: updated.active ? t("mở khoá", "unlocked") : t("khoá", "locked"),
          username: updated.username,
        }),
      );
    } catch (err) {
      setActionError(errorText(err));
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setActionError(null);
    setFormError(null);
    try {
      const target = pendingDelete;
      await deleteUser.mutateAsync(target.id);
      setPendingDelete(null);
      setBanner(t("Đã xoá người dùng \"{username}\".", "User \"{username}\" deleted.", { username: target.username }));
    } catch (err) {
      setActionError(errorText(err));
    }
  };

  return (
    <div className="page">
      <PageHeader
        title={t("Người dùng & phân quyền", "Users & permissions")}
        subtitle={t(
          "Tạo tài khoản đăng nhập cục bộ (AUTH_MODE=dev), cấp vai trò Quản trị / Nhân viên, khoá/mở khoá và đặt lại mật khẩu. Thay đổi có hiệu lực ngay với token hiện có.",
          "Create local sign-in accounts (AUTH_MODE=dev), grant Admin / Staff roles, lock/unlock and reset passwords. Changes take effect immediately for existing tokens.",
        )}
        actions={
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            {t("+ Thêm người dùng", "+ Add user")}
          </button>
        }
      />

      {banner && <Banner kind="success">{banner}</Banner>}
      {actionError && <Banner kind="error">{actionError}</Banner>}

      <div className="users-stats" aria-label={t("Thống kê tài khoản", "Account statistics")}>
        <span className="badge badge-neutral">{t("Tổng:", "Total:")} {users.length}</span>
        <span className="badge badge-warning">{t("Quản trị hoạt động:", "Active admins:")} {activeAdmins}</span>
        <span className="badge badge-info">{t("Nhân viên hoạt động:", "Active staff:")} {activeStaff}</span>
        <span className="badge badge-danger">{t("Đã khoá:", "Locked:")} {lockedCount}</span>
      </div>

      <section className="card" aria-labelledby="usersTitle">
        <header className="card-header">
          <h2 className="card-title" id="usersTitle">
            {t("Tài khoản", "Accounts")} <span className="badge badge-neutral">{users.length}</span>
          </h2>
          <span className="cell-sub">{t("Mật khẩu được băm PBKDF2 — không hiển thị/không trả về API", "Passwords are PBKDF2-hashed — never displayed or returned by the API")}</span>
        </header>
        <div className="table-wrap">
          <table className="data-table data-table-wide">
            <thead>
              <tr>
                <th>{t("Tài khoản", "Account")}</th>
                <th>{t("Họ tên", "Full name")}</th>
                <th>{t("Mã số NV", "Employee code")}</th>
                <th>{t("Phòng ban", "Department")}</th>
                <th>Email</th>
                <th>{t("Vai trò", "Role")}</th>
                <th>{t("Trạng thái", "Status")}</th>
                <th>{t("Đăng nhập gần nhất", "Last sign-in")}</th>
                <th>{t("Ngày tạo", "Created")}</th>
                <th>{t("Thao tác", "Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 && (
                <tr>
                  <td colSpan={10} className="empty-cell">
                    {t("Chưa có người dùng nào.", "No users yet.")}
                  </td>
                </tr>
              )}
              {users.map((u) => {
                const self = isSelf(u);
                return (
                  <tr key={u.id} className="user-row">
                    <td>
                      <span className="mono fw-600">{u.username}</span>
                      {self && <span className="badge badge-info user-self">{t("Bạn", "You")}</span>}
                    </td>
                    <td>{u.name}</td>
                    <td className="mono">{u.employeeCode || "—"}</td>
                    <td>{u.department || "—"}</td>
                    <td className="cell-wrap">{u.email}</td>
                    <td>
                      <span className={`badge ${u.role === "admin" ? "badge-warning" : "badge-info"}`}>{roleLabel(u.role)}</span>
                    </td>
                    <td>
                      <span className={`badge ${u.active ? "badge-success" : "badge-danger"}`}>{u.active ? t("Hoạt động", "Active") : t("Đã khoá", "Locked")}</span>
                    </td>
                    <td className="cell-sub">{u.lastLoginAt || "—"}</td>
                    <td className="cell-sub">{u.createdAt || "—"}</td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            setFormError(null);
                            setFormState({ mode: "edit", user: u });
                          }}
                        >
                          {t("Sửa", "Edit")}
                        </button>
                        {!self && (
                          <>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={busyId === u.id}
                              onClick={() => void toggleActive(u)}
                            >
                              {busyId === u.id ? t("Đang xử lý…", "Processing…") : u.active ? t("Khoá", "Lock") : t("Mở khoá", "Unlock")}
                            </button>
                            <button
                              type="button"
                              className="btn btn-soft-danger btn-sm"
                              onClick={() => {
                                setActionError(null);
                                setPendingDelete(u);
                              }}
                            >
                              {t("Xoá", "Delete")}
                            </button>
                          </>
                        )}
                        {self && <span className="cell-sub">{t("Không thể tự khoá/xoá", "You cannot lock/delete yourself")}</span>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" aria-labelledby="permTitle">
        <header className="card-header">
          <h2 className="card-title" id="permTitle">
            {t("Phân quyền theo vai trò", "Permissions by role")}
          </h2>
          <span className="cell-sub">{t("Backend thực thi RBAC: Nhân viên gọi API quản trị → 403", "The backend enforces RBAC: Staff calling admin APIs → 403")}</span>
        </header>
        <div className="table-wrap">
          <table className="data-table perm-matrix">
            <thead>
              <tr>
                <th>{t("Quyền / chức năng", "Permission / feature")}</th>
                <th className="perm-col">{t("Quản trị (admin)", "Admin")}</th>
                <th className="perm-col">{t("Nhân viên (staff)", "Staff")}</th>
              </tr>
            </thead>
            <tbody>
              {PERMISSION_MATRIX.map((group) => (
                <PermissionGroup key={group.group} group={group} />
              ))}
            </tbody>
          </table>
        </div>
        <p className="page-footnote">
          {t(
            "Ghi chú: Quản trị có toàn quyền, không thể tự hạ quyền/tự khoá/tự xoá; hệ thống luôn giữ ít nhất một Quản trị đang hoạt động. Tài khoản bị khoá sẽ bị từ chối đăng nhập (401) và token hiện có bị vô hiệu hoá ngay. Tài khoản tại đây dùng cho đăng nhập cục bộ chế độ dev; khi bật ",
            "Note: Admins have full access but cannot demote, lock, or delete themselves; the system always keeps at least one active Admin. Locked accounts are denied sign-in (401) and existing tokens are invalidated immediately. Accounts here are for local dev sign-in; when ",
          )}<code>AUTH_MODE=oidc</code>{t(", người dùng được quản lý trên Keycloak/IdP.", " is enabled, users are managed in Keycloak/IdP.")}
        </p>
      </section>

      <UserFormModal
        open={formState !== null}
        user={formState?.mode === "edit" ? formState.user : null}
        isSelf={formState?.mode === "edit" ? isSelf(formState.user) : false}
        pending={createUser.isPending || updateUser.isPending}
        error={formError}
        onClose={() => setFormState(null)}
        onSubmit={handleSubmit}
      />

      <Modal
        open={pendingDelete !== null}
        title={t("Xoá người dùng", "Delete user")}
        onClose={() => setPendingDelete(null)}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setPendingDelete(null)} disabled={deleteUser.isPending}>
              {t("Huỷ", "Cancel")}
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void confirmDelete()} disabled={deleteUser.isPending}>
              {deleteUser.isPending ? t("Đang xoá…", "Deleting…") : t("Xoá người dùng", "Delete user")}
            </button>
          </>
        }
      >
        <p>
          {t("Xoá tài khoản", "Delete account")} <strong>{pendingDelete?.username}</strong> ({pendingDelete?.name})? {t(
            "Người dùng này sẽ không đăng nhập được nữa và token hiện có bị từ chối. Hành động không hoàn tác.",
            "This user won't be able to sign in anymore and existing tokens will be rejected. This action cannot be undone.",
          )}
        </p>
        {actionError && (
          <p className="form-error" role="alert">
            {actionError}
          </p>
        )}
      </Modal>
    </div>
  );
}

function PermissionGroup({ group }: { group: PermGroup }) {
  const { t } = useI18n();
  return (
    <>
      <tr className="perm-group-row">
        <td colSpan={3}>
          <strong>{t(group.group, group.groupEn)}</strong>
        </td>
      </tr>
      {group.items.map((item) => (
        <tr key={item.label}>
          <td>{t(item.label, item.labelEn)}</td>
          <td className="perm-col">
            <span className={item.admin ? "perm-yes" : "perm-no"} aria-label={item.admin ? t("Được phép", "Allowed") : t("Không được phép", "Not allowed")}>
              {item.admin ? "✓" : "—"}
            </span>
          </td>
          <td className="perm-col">
            <span className={item.staff ? "perm-yes" : "perm-no"} aria-label={item.staff ? t("Được phép", "Allowed") : t("Không được phép", "Not allowed")}>
              {item.staff ? "✓" : "—"}
            </span>
          </td>
        </tr>
      ))}
    </>
  );
}
