import { useEffect, useState } from "react";
import type { AdminUser, UserCreateInput, UserUpdateInput } from "../api/types";
import { useOperations } from "../api/hooks";
import { useI18n } from "../lib/i18n";
import { Field, Modal } from "./ui";

const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,39}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function UserFormModal({
  open,
  user,
  isSelf,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  open: boolean;
  user?: AdminUser | null;
  isSelf?: boolean;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: UserCreateInput | UserUpdateInput) => Promise<void>;
}) {
  const { t } = useI18n();
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [employeeCode, setEmployeeCode] = useState("");
  const [department, setDepartment] = useState("");
  const [opsIds, setOpsIds] = useState<string[]>([]);
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"admin" | "staff">("staff");
  const [active, setActive] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);
  const operationsQuery = useOperations();

  useEffect(() => {
    if (!open) return;
    setUsername(user?.username ?? "");
    setName(user?.name ?? "");
    setEmail(user?.email ?? "");
    setEmployeeCode(user?.employeeCode ?? "");
    setDepartment(user?.department ?? "");
    setOpsIds(user?.opsIds ?? []);
    setPassword("");
    setRole(user?.role ?? "staff");
    setActive(user?.active ?? true);
    setLocalError(null);
  }, [open, user]);

  const submit = async () => {
    setLocalError(null);
    if (!user) {
      const uname = username.trim().toLowerCase();
      if (!USERNAME_RE.test(uname)) {
        return setLocalError(t("Tên đăng nhập 3–40 ký tự, bắt đầu bằng chữ/số; chỉ gồm chữ, số, dấu . _ -", "Username must be 3–40 characters, start with a letter/number; only letters, numbers, . _ -"));
      }
      if (name.trim().length < 2) return setLocalError(t("Họ tên phải có ít nhất 2 ký tự", "Full name must be at least 2 characters"));
      if (!EMAIL_RE.test(email.trim())) return setLocalError(t("Email không hợp lệ", "Invalid email"));
      if (employeeCode.trim().length > 50) return setLocalError(t("Mã số nhân viên tối đa 50 ký tự", "Employee code must be at most 50 characters"));
      if (department.trim().length > 100) return setLocalError(t("Phòng ban tối đa 100 ký tự", "Department must be at most 100 characters"));
      if (password.length < 6) return setLocalError(t("Mật khẩu phải có ít nhất 6 ký tự", "Password must be at least 6 characters"));
      await onSubmit({
        username: uname,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        employeeCode: employeeCode.trim(),
        department: department.trim(),
        opsIds,
        password,
        role,
        active,
      });
    } else {
      if (name.trim().length < 2) return setLocalError(t("Họ tên phải có ít nhất 2 ký tự", "Full name must be at least 2 characters"));
      if (!EMAIL_RE.test(email.trim())) return setLocalError(t("Email không hợp lệ", "Invalid email"));
      if (employeeCode.trim().length > 50) return setLocalError(t("Mã số nhân viên tối đa 50 ký tự", "Employee code must be at most 50 characters"));
      if (department.trim().length > 100) return setLocalError(t("Phòng ban tối đa 100 ký tự", "Department must be at most 100 characters"));
      if (password && password.length < 6) return setLocalError(t("Mật khẩu mới phải có ít nhất 6 ký tự", "New password must be at least 6 characters"));
      const patch: UserUpdateInput = {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        employeeCode: employeeCode.trim(),
        department: department.trim(),
        opsIds,
        role,
        active,
      };
      if (password) patch.password = password;
      await onSubmit(patch);
    }
  };

  const shownError = localError || error;

  return (
    <Modal
      open={open}
      title={user ? t("Sửa người dùng — {username}", "Edit user — {username}", { username: user.username }) : t("Thêm người dùng", "Add user")}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={pending}>
            {t("Huỷ", "Cancel")}
          </button>
          <button type="button" className="btn btn-primary" disabled={pending} onClick={() => void submit()}>
            {pending ? t("Đang lưu…", "Saving…") : user ? t("Lưu thay đổi", "Save changes") : t("Tạo người dùng", "Create user")}
          </button>
        </>
      }
    >
      <div className="form-grid">
        {shownError && (
          <p className="form-error form-grid-full" role="alert">
            {shownError}
          </p>
        )}
        <Field label={t("Tên đăng nhập", "Username")} htmlFor="user-username">
          <input
            id="user-username"
            className="input mono"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            disabled={Boolean(user)}
            placeholder={t("vd: sales02", "e.g. sales02")}
            autoComplete="off"
            spellCheck={false}
            aria-label={t("Tên đăng nhập người dùng", "User username")}
          />
        </Field>
        <Field label={t("Họ tên", "Full name")} htmlFor="user-name">
          <input
            id="user-name"
            className="input"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nguyễn Văn A"
            aria-label={t("Họ tên người dùng", "User full name")}
          />
        </Field>
        <Field label={t("Mã số NV", "Employee code")} htmlFor="user-employee-code">
          <input
            id="user-employee-code"
            className="input mono"
            type="text"
            value={employeeCode}
            onChange={(e) => setEmployeeCode(e.target.value)}
            placeholder="NV003"
            maxLength={50}
            autoComplete="off"
            aria-label={t("Mã số nhân viên", "Employee code")}
          />
        </Field>
        <Field label={t("Phòng ban", "Department")} htmlFor="user-department">
          <input
            id="user-department"
            className="input"
            type="text"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            placeholder={t("vd: Phòng Vận hành", "e.g. Operations")}
            maxLength={100}
            autoComplete="off"
            aria-label={t("Phòng ban", "Department")}
          />
        </Field>
        <Field label="Email" htmlFor="user-email" className="form-grid-full">
          <input
            id="user-email"
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="user@tunforwarder.dev"
            autoComplete="off"
            aria-label={t("Email người dùng", "User email")}
          />
        </Field>
        <Field label={user ? t("Mật khẩu mới (tuỳ chọn)", "New password (optional)") : t("Mật khẩu", "Password")} htmlFor="user-password">
          <input
            id="user-password"
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={user ? t("Để trống nếu không đổi", "Leave blank to keep") : t("Tối thiểu 6 ký tự", "At least 6 characters")}
            autoComplete="new-password"
            aria-label={t("Mật khẩu người dùng", "User password")}
          />
        </Field>
        <Field label={t("Vai trò", "Role")} htmlFor="user-role">
          <select
            id="user-role"
            className="input"
            value={role}
            onChange={(e) => setRole(e.target.value as "admin" | "staff")}
            disabled={Boolean(isSelf)}
            aria-label={t("Vai trò người dùng", "User role")}
          >
            <option value="staff">{t("Nhân viên (staff)", "Staff")}</option>
            <option value="admin">{t("Quản trị (admin)", "Admin")}</option>
          </select>
        </Field>
        <div className="form-grid-full">
          <span className="field-label">{t("Mảng vận hành được phân công (Nhân viên)", "Assigned operations (Staff)")}</span>
          <div className="ops-scope-options" role="group" aria-label={t("Mảng vận hành được phân công", "Assigned operations")}>
            {(operationsQuery.data || []).map((op) => (
              <label key={op.id} className="checkbox-row">
                <input
                  type="checkbox"
                  checked={opsIds.includes(op.id)}
                  onChange={(e) => {
                    setOpsIds((prev) => (e.target.checked ? [...prev, op.id] : prev.filter((id) => id !== op.id)));
                  }}
                  aria-label={op.name}
                />
                <span><span className="mono">{op.code}</span> — {op.name}</span>
              </label>
            ))}
          </div>
          <p className="cell-sub">
            {t(
              "Nhân viên chỉ thấy/sửa lô thuộc mảng được chọn, lô có owner hoặc task/approval giao cho mình; Quản trị xem toàn bộ.",
              "Staff only see/edit shipments in selected operations, or shipments owned by / assigned to them; Admin sees everything.",
            )}
          </p>
        </div>
        <label className="checkbox-row form-grid-full user-active-row">
          <input
            type="checkbox"
            checked={active}
            disabled={Boolean(isSelf)}
            onChange={(e) => setActive(e.target.checked)}
            aria-label={t("Tài khoản hoạt động", "Account is active")}
          />
          <span>{t("Tài khoản đang hoạt động (bỏ tick = khoá đăng nhập)", "Account is active (uncheck = lock sign-in)")}</span>
        </label>
        {isSelf && (
          <p className="cell-sub form-grid-full">
            {t("Không thể tự hạ quyền hoặc tự khoá tài khoản đang đăng nhập. Vẫn có thể đổi họ tên, email hoặc mật khẩu.", "You cannot demote or lock your own signed-in account. You can still change your name, email, or password.")}
          </p>
        )}
        {!user && <p className="cell-sub form-grid-full">{t("Tài khoản mới đăng nhập bằng tên đăng nhập hoặc email ở trang /login (chế độ dev).", "New accounts sign in with their username or email on /login (dev mode).")}</p>}
      </div>
    </Modal>
  );
}
