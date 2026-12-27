import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useGmailIntake, useGmailSend, useGmailStatus, useGmailSync, useGmailTestConnection } from "../api/hooks";
import { Banner, errorText } from "./ui";

const STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  imported: { label: "Đã nhập", cls: "badge-success" },
  unmatched: { label: "Chưa gắn lô", cls: "badge-warning" },
  ignored: { label: "Bỏ qua", cls: "badge-neutral" },
  failed: { label: "Lỗi", cls: "badge-danger" },
};

export function GmailCard() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const statusQuery = useGmailStatus();
  const intakeQuery = useGmailIntake(20);
  const sync = useGmailSync();
  const testConnection = useGmailTestConnection();
  const sendMail = useGmailSend();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("Test kết nối TunForwarder");
  const [body, setBody] = useState("Đây là email thử gửi từ TunForwarder.");

  const status = statusQuery.data;
  const configured = Boolean(status?.configured);
  const intake = intakeQuery.data ?? [];

  const doSync = async () => {
    setMessage(null);
    setError(null);
    try {
      const res = await sync.mutateAsync();
      setMessage(res.message);
    } catch (err) {
      setError(errorText(err));
    }
  };

  const doTest = async () => {
    setMessage(null);
    setError(null);
    try {
      const res = await testConnection.mutateAsync();
      setMessage(res.message);
    } catch (err) {
      setError(errorText(err));
    }
  };

  const doSend = async () => {
    setMessage(null);
    setError(null);
    try {
      const res = await sendMail.mutateAsync({ to: to || status?.opsEmail || "", subject, body });
      setMessage(res.message);
    } catch (err) {
      setError(errorText(err));
    }
  };

  const authLabel = status?.authMode === "oauth2" ? "OAuth2 (XOAUTH2)" : status?.authMode === "app_password" ? "App Password" : "—";

  return (
    <section className="card gmail-card" aria-labelledby="gmailTitle">
      <header className="card-header hs-head">
        <h2 className="card-title" id="gmailTitle">
          Kết nối Gmail — nhận chứng từ &amp; gửi email{" "}
          <span className={`badge ${configured ? "badge-success" : "badge-warning"}`}>
            {configured ? "Đã cấu hình" : "Chưa cấu hình"}
          </span>
        </h2>
        <span className="cell-sub">
          IMAP đọc email UNSEEN → tệp đính kèm vào hồ sơ lô (theo mã SHP/IMP) → OCR + workflow. Hướng dẫn tạo App Password: <code>docs/GMAIL.md</code>. Không cần Outlook trên Linux.
        </span>
      </header>

      {statusQuery.isLoading && <p className="empty-note">Đang kiểm tra cấu hình Gmail…</p>}
      {statusQuery.error && <Banner kind="error">{errorText(statusQuery.error)}</Banner>}
      {message && <Banner kind="success">{message}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}

      {status && !configured && (
        <Banner kind="info">
          Chưa cấu hình Gmail — thêm <code>GMAIL_ADDRESS</code> + <code>GMAIL_APP_PASSWORD</code> (hoặc{" "}
          <code>GMAIL_OAUTH_CLIENT_ID/SECRET/REFRESH_TOKEN</code>) vào <code>backend/.env</code> rồi khởi động lại backend.
          Xem <code>docs/GMAIL.md</code> để tạo App Password Gmail (không cần Outlook trên Linux).
        </Banner>
      )}

      {status && configured && (
        <div className="gmail-meta">
          <span>
            Tài khoản: <strong>{status.address}</strong>
          </span>
          <span>
            Xác thực: <strong>{authLabel}</strong>
          </span>
          <span>
            Tự động quét: <strong>{status.intakeEnabled ? `mỗi ${status.pollSeconds}s` : "Tắt (quét tay)"}</strong>
          </span>
          <span>
            Thư mục: <strong>{status.intakeFolder}</strong> · tối đa <strong>{status.maxMessages}</strong> email/lần
          </span>
          {status.defaultShipment && (
            <span>
              Lô mặc định: <strong>{status.defaultShipment}</strong>
            </span>
          )}
          {status.opsEmail && (
            <span>
              Email nhận cảnh báo workflow: <strong>{status.opsEmail}</strong>
            </span>
          )}
        </div>
      )}

      <div className="gmail-actions">
        <button type="button" className="btn btn-primary btn-sm" disabled={!configured || sync.isPending} onClick={() => void doSync()}>
          {sync.isPending ? "Đang đồng bộ…" : "Đồng bộ hộp thư ngay"}
        </button>
        {isAdmin && (
          <button type="button" className="btn btn-outline btn-sm" disabled={!configured || testConnection.isPending} onClick={() => void doTest()}>
            {testConnection.isPending ? "Đang kiểm tra…" : "Kiểm tra kết nối"}
          </button>
        )}
        {!isAdmin && <span className="cell-sub">Kiểm tra kết nối &amp; gửi email thử yêu cầu vai trò Quản trị.</span>}
      </div>

      {status && configured && isAdmin && (
        <div className="gmail-send">
          <h3 className="sub-title">Gửi email thử (SMTP)</h3>
          <div className="gmail-send-grid">
            <div className="field">
              <label htmlFor="gmail-to">Người nhận</label>
              <input id="gmail-to" className="input" value={to} onChange={(e) => setTo(e.target.value)} placeholder={status.opsEmail || "ops@example.com"} />
            </div>
            <div className="field">
              <label htmlFor="gmail-subject">Tiêu đề</label>
              <input id="gmail-subject" className="input" value={subject} onChange={(e) => setSubject(e.target.value)} />
            </div>
            <div className="field gmail-body-field">
              <label htmlFor="gmail-body">Nội dung</label>
              <textarea id="gmail-body" className="input" rows={2} value={body} onChange={(e) => setBody(e.target.value)} />
            </div>
            <button type="button" className="btn btn-primary btn-sm gmail-send-btn" disabled={sendMail.isPending || !subject.trim() || !body.trim()} onClick={() => void doSend()}>
              {sendMail.isPending ? "Đang gửi…" : "Gửi email thử"}
            </button>
          </div>
        </div>
      )}

      <div className="gmail-intake">
        <h3 className="sub-title">
          Email Gmail gần đây <span className="badge badge-neutral">{intake.length}</span>
        </h3>
        {intakeQuery.isLoading && <p className="empty-note">Đang tải nhật ký email…</p>}
        {!intakeQuery.isLoading && intake.length === 0 && (
          <p className="empty-note">{configured ? "Chưa có email nào được xử lý." : "Chưa có email nào được xử lý (cấu hình Gmail để bắt đầu)."}</p>
        )}
        {intake.length > 0 && (
          <div className="table-wrap">
            <table className="data-table gmail-table">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Người gửi / Tiêu đề</th>
                  <th>Lô</th>
                  <th>Trạng thái</th>
                  <th>Tệp / Tài liệu</th>
                </tr>
              </thead>
              <tbody>
                {intake.map((row) => {
                  const st = STATUS_LABEL[row.status] ?? { label: row.status, cls: "badge-neutral" };
                  return (
                    <tr key={row.id}>
                      <td className="mono">{row.processedAt || row.receivedAt || "—"}</td>
                      <td>
                        <strong>{row.subject || "(không tiêu đề)"}</strong>
                        <div className="cell-sub">{row.sender}</div>
                        {row.error && <div className="cell-sub gmail-error">{row.error}</div>}
                      </td>
                      <td className="mono">{row.shipmentId || "—"}</td>
                      <td>
                        <span className={`badge ${st.cls}`}>{st.label}</span>
                      </td>
                      <td>
                        <div>{row.attachments.length} tệp: {row.attachments.join(", ") || "—"}</div>
                        <div className="cell-sub">{row.documents.length} tài liệu đã lưu</div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
