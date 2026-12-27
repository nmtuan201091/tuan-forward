import { useState } from "react";
import { useCreateUser, useDeleteUser, useUpdateUser, useUsers } from "../api/hooks";
import type { AdminUser, UserCreateInput, UserUpdateInput } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { UserFormModal } from "../components/UserFormModal";
import { Banner, LoadingCard, Modal, PageHeader, errorText } from "../components/ui";

type FormState = { mode: "create" } | { mode: "edit"; user: AdminUser } | null;

function roleLabel(role: string): string {
  return role === "admin" ? "Quản trị" : "Nhân viên";
}

const PERMISSION_MATRIX: { group: string; items: { label: string; admin: boolean; staff: boolean }[] }[] = [
  {
    group: "Vận hành lô hàng",
    items: [
      { label: "Xem Dashboard, lô hàng, chứng từ, hãng tàu, danh bạ", admin: true, staff: true },
      { label: "Thêm/sửa lô hàng, thanh toán, công việc, ghi chú", admin: true, staff: true },
      { label: "Upload/xoá tài liệu, chạy OCR tài liệu", admin: true, staff: true },
      { label: "Yêu cầu duyệt & thu hồi yêu cầu duyệt của mình", admin: true, staff: true },
      { label: "Duyệt / từ chối yêu cầu duyệt", admin: true, staff: false },
      { label: "Xoá lô hàng / liên hệ, khôi phục thùng rác", admin: true, staff: false },
    ],
  },
  {
    group: "Cước & quy trình",
    items: [
      { label: "Xem Debit Note, chạy đối soát, xem rate card", admin: true, staff: true },
      { label: "Thêm/sửa Debit Note", admin: true, staff: true },
      { label: "Xoá Debit Note", admin: true, staff: false },
      { label: "Thêm / sửa / xoá rate card hợp đồng", admin: true, staff: false },
      { label: "Chạy thử quy trình tự động hoá", admin: true, staff: true },
      { label: "Bật / tắt quy trình tự động hoá", admin: true, staff: false },
    ],
  },
  {
    group: "Dữ liệu & hệ thống",
    items: [
      { label: "Danh bạ: thêm/sửa/xoá, nhập/xuất CSV", admin: true, staff: true },
      { label: "Theo dõi container (Traqo Ocean)", admin: true, staff: true },
      { label: "Xem thông báo, đánh dấu đã đọc", admin: true, staff: true },
      { label: "Xem lịch sử thao tác / audit log trong hồ sơ", admin: true, staff: true },
      { label: "Quản lý người dùng, cấp vai trò, khoá tài khoản (trang này)", admin: true, staff: false },
    ],
  },
];

export function UsersPage() {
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
          title="Người dùng & phân quyền"
          subtitle="Chỉ Quản trị (admin) được quản lý tài khoản, cấp vai trò và khoá tài khoản."
        />
        <div className="card state-card">
          <h2 className="card-title">Không có quyền truy cập</h2>
          <p className="page-subtitle">
            Tài khoản hiện tại là <strong>Nhân viên (staff)</strong>. Hãy đăng nhập bằng tài khoản Quản trị (vd <code>admin</code>) để
            quản lý người dùng.
          </p>
        </div>
      </div>
    );
  }

  if (usersQuery.isLoading) return <LoadingCard text="Đang tải danh sách người dùng…" />;
  if (usersQuery.error) {
    return (
      <div className="page">
        <Banner kind="error">{errorText(usersQuery.error)}</Banner>
        <button type="button" className="btn btn-outline" onClick={() => void usersQuery.refetch()}>
          Thử lại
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
        setBanner(`Đã cập nhật người dùng "${updated.username}" (${updated.name}) — ${roleLabel(updated.role)} · ${updated.active ? "Hoạt động" : "Đã khoá"}.`);
      } else {
        const created = await createUser.mutateAsync(input as UserCreateInput);
        setBanner(`Đã tạo người dùng "${created.username}" (${created.name}) — ${roleLabel(created.role)}.`);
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
      setBanner(`Đã ${updated.active ? "mở khoá" : "khoá"} tài khoản "${updated.username}".`);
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
      setBanner(`Đã xoá người dùng "${target.username}".`);
    } catch (err) {
      setActionError(errorText(err));
    }
  };

  return (
    <div className="page">
      <PageHeader
        title="Người dùng & phân quyền"
        subtitle="Tạo tài khoản đăng nhập cục bộ (AUTH_MODE=dev), cấp vai trò Quản trị / Nhân viên, khoá/mở khoá và đặt lại mật khẩu. Thay đổi có hiệu lực ngay với token hiện có."
        actions={
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            + Thêm người dùng
          </button>
        }
      />

      {banner && <Banner kind="success">{banner}</Banner>}
      {actionError && <Banner kind="error">{actionError}</Banner>}

      <div className="users-stats" aria-label="Thống kê tài khoản">
        <span className="badge badge-neutral">Tổng: {users.length}</span>
        <span className="badge badge-warning">Quản trị hoạt động: {activeAdmins}</span>
        <span className="badge badge-info">Nhân viên hoạt động: {activeStaff}</span>
        <span className="badge badge-danger">Đã khoá: {lockedCount}</span>
      </div>

      <section className="card" aria-labelledby="usersTitle">
        <header className="card-header">
          <h2 className="card-title" id="usersTitle">
            Tài khoản <span className="badge badge-neutral">{users.length}</span>
          </h2>
          <span className="cell-sub">Mật khẩu được băm PBKDF2 — không hiển thị/không trả về API</span>
        </header>
        <div className="table-wrap">
          <table className="data-table data-table-wide">
            <thead>
              <tr>
                <th>Tài khoản</th>
                <th>Họ tên</th>
                <th>Email</th>
                <th>Vai trò</th>
                <th>Trạng thái</th>
                <th>Đăng nhập gần nhất</th>
                <th>Ngày tạo</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 && (
                <tr>
                  <td colSpan={8} className="empty-cell">
                    Chưa có người dùng nào.
                  </td>
                </tr>
              )}
              {users.map((u) => {
                const self = isSelf(u);
                return (
                  <tr key={u.id} className="user-row">
                    <td>
                      <span className="mono fw-600">{u.username}</span>
                      {self && <span className="badge badge-info user-self">Bạn</span>}
                    </td>
                    <td>{u.name}</td>
                    <td className="cell-wrap">{u.email}</td>
                    <td>
                      <span className={`badge ${u.role === "admin" ? "badge-warning" : "badge-info"}`}>{roleLabel(u.role)}</span>
                    </td>
                    <td>
                      <span className={`badge ${u.active ? "badge-success" : "badge-danger"}`}>{u.active ? "Hoạt động" : "Đã khoá"}</span>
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
                          Sửa
                        </button>
                        {!self && (
                          <>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={busyId === u.id}
                              onClick={() => void toggleActive(u)}
                            >
                              {busyId === u.id ? "Đang xử lý…" : u.active ? "Khoá" : "Mở khoá"}
                            </button>
                            <button
                              type="button"
                              className="btn btn-soft-danger btn-sm"
                              onClick={() => {
                                setActionError(null);
                                setPendingDelete(u);
                              }}
                            >
                              Xoá
                            </button>
                          </>
                        )}
                        {self && <span className="cell-sub">Không thể tự khoá/xoá</span>}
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
            Phân quyền theo vai trò
          </h2>
          <span className="cell-sub">Backend thực thi RBAC: Nhân viên gọi API quản trị → 403</span>
        </header>
        <div className="table-wrap">
          <table className="data-table perm-matrix">
            <thead>
              <tr>
                <th>Quyền / chức năng</th>
                <th className="perm-col">Quản trị (admin)</th>
                <th className="perm-col">Nhân viên (staff)</th>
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
          Ghi chú: Quản trị có toàn quyền, không thể tự hạ quyền/tự khoá/tự xoá; hệ thống luôn giữ ít nhất một Quản trị đang hoạt động. Tài
          khoản bị khoá sẽ bị từ chối đăng nhập (401) và token hiện có bị vô hiệu hoá ngay. Tài khoản tại đây dùng cho đăng nhập cục bộ
          chế độ dev; khi bật <code>AUTH_MODE=oidc</code>, người dùng được quản lý trên Keycloak/IdP.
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
        title="Xoá người dùng"
        onClose={() => setPendingDelete(null)}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setPendingDelete(null)} disabled={deleteUser.isPending}>
              Huỷ
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void confirmDelete()} disabled={deleteUser.isPending}>
              {deleteUser.isPending ? "Đang xoá…" : "Xoá người dùng"}
            </button>
          </>
        }
      >
        <p>
          Xoá tài khoản <strong>{pendingDelete?.username}</strong> ({pendingDelete?.name})? Người dùng này sẽ không đăng nhập được nữa và
          token hiện có bị từ chối. Hành động không hoàn tác.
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

function PermissionGroup({ group }: { group: { group: string; items: { label: string; admin: boolean; staff: boolean }[] } }) {
  return (
    <>
      <tr className="perm-group-row">
        <td colSpan={3}>
          <strong>{group.group}</strong>
        </td>
      </tr>
      {group.items.map((item) => (
        <tr key={item.label}>
          <td>{item.label}</td>
          <td className="perm-col">
            <span className={item.admin ? "perm-yes" : "perm-no"} aria-label={item.admin ? "Được phép" : "Không được phép"}>
              {item.admin ? "✓" : "—"}
            </span>
          </td>
          <td className="perm-col">
            <span className={item.staff ? "perm-yes" : "perm-no"} aria-label={item.staff ? "Được phép" : "Không được phép"}>
              {item.staff ? "✓" : "—"}
            </span>
          </td>
        </tr>
      ))}
    </>
  );
}
