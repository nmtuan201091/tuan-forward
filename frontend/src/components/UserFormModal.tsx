import { useEffect, useState } from "react";
import type { AdminUser, UserCreateInput, UserUpdateInput } from "../api/types";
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
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"admin" | "staff">("staff");
  const [active, setActive] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setUsername(user?.username ?? "");
    setName(user?.name ?? "");
    setEmail(user?.email ?? "");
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
        return setLocalError("Tên đăng nhập 3–40 ký tự, bắt đầu bằng chữ/số; chỉ gồm chữ, số, dấu . _ -");
      }
      if (name.trim().length < 2) return setLocalError("Họ tên phải có ít nhất 2 ký tự");
      if (!EMAIL_RE.test(email.trim())) return setLocalError("Email không hợp lệ");
      if (password.length < 6) return setLocalError("Mật khẩu phải có ít nhất 6 ký tự");
      await onSubmit({
        username: uname,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        role,
        active,
      });
    } else {
      if (name.trim().length < 2) return setLocalError("Họ tên phải có ít nhất 2 ký tự");
      if (!EMAIL_RE.test(email.trim())) return setLocalError("Email không hợp lệ");
      if (password && password.length < 6) return setLocalError("Mật khẩu mới phải có ít nhất 6 ký tự");
      const patch: UserUpdateInput = { name: name.trim(), email: email.trim().toLowerCase(), role, active };
      if (password) patch.password = password;
      await onSubmit(patch);
    }
  };

  const shownError = localError || error;

  return (
    <Modal
      open={open}
      title={user ? `Sửa người dùng — ${user.username}` : "Thêm người dùng"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={pending}>
            Huỷ
          </button>
          <button type="button" className="btn btn-primary" disabled={pending} onClick={() => void submit()}>
            {pending ? "Đang lưu…" : user ? "Lưu thay đổi" : "Tạo người dùng"}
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
        <Field label="Tên đăng nhập" htmlFor="user-username">
          <input
            id="user-username"
            className="input mono"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            disabled={Boolean(user)}
            placeholder="vd: sales02"
            autoComplete="off"
            spellCheck={false}
            aria-label="Tên đăng nhập người dùng"
          />
        </Field>
        <Field label="Họ tên" htmlFor="user-name">
          <input
            id="user-name"
            className="input"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nguyễn Văn A"
            aria-label="Họ tên người dùng"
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
            aria-label="Email người dùng"
          />
        </Field>
        <Field label={user ? "Mật khẩu mới (tuỳ chọn)" : "Mật khẩu"} htmlFor="user-password">
          <input
            id="user-password"
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={user ? "Để trống nếu không đổi" : "Tối thiểu 6 ký tự"}
            autoComplete="new-password"
            aria-label="Mật khẩu người dùng"
          />
        </Field>
        <Field label="Vai trò" htmlFor="user-role">
          <select
            id="user-role"
            className="input"
            value={role}
            onChange={(e) => setRole(e.target.value as "admin" | "staff")}
            disabled={Boolean(isSelf)}
            aria-label="Vai trò người dùng"
          >
            <option value="staff">Nhân viên (staff)</option>
            <option value="admin">Quản trị (admin)</option>
          </select>
        </Field>
        <label className="checkbox-row form-grid-full user-active-row">
          <input
            type="checkbox"
            checked={active}
            disabled={Boolean(isSelf)}
            onChange={(e) => setActive(e.target.checked)}
            aria-label="Tài khoản hoạt động"
          />
          <span>Tài khoản đang hoạt động (bỏ tick = khoá đăng nhập)</span>
        </label>
        {isSelf && (
          <p className="cell-sub form-grid-full">
            Không thể tự hạ quyền hoặc tự khoá tài khoản đang đăng nhập. Vẫn có thể đổi họ tên, email hoặc mật khẩu.
          </p>
        )}
        {!user && <p className="cell-sub form-grid-full">Tài khoản mới đăng nhập bằng tên đăng nhập hoặc email ở trang /login (chế độ dev).</p>}
      </div>
    </Modal>
  );
}
