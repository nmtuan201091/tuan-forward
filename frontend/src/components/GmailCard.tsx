import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useGmailIntake, useGmailSend, useGmailStatus, useGmailSync, useGmailTestConnection } from "../api/hooks";
import { useI18n } from "../lib/i18n";
import { Banner, errorText } from "./ui";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validEmailList(raw: string): boolean {
  const parts = raw.split(",").map((x) => x.trim()).filter(Boolean);
  return parts.length > 0 && parts.every((x) => EMAIL_RE.test(x));
}

const STATUS_LABEL: Record<string, { vi: string; en: string; cls: string }> = {
  imported: { vi: "Đã nhập", en: "Imported", cls: "badge-success" },
  unmatched: { vi: "Chưa gắn lô", en: "Unmatched", cls: "badge-warning" },
  ignored: { vi: "Bỏ qua", en: "Ignored", cls: "badge-neutral" },
  rejected: { vi: "Từ chối", en: "Rejected", cls: "badge-danger" },
  processing: { vi: "Đang xử lý", en: "Processing", cls: "badge-info" },
  failed: { vi: "Lỗi", en: "Failed", cls: "badge-danger" },
};

export function GmailCard({ provider = "gmail" }: { provider?: "gmail" | "outlook" }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const isOutlook = provider === "outlook";
  const providerName = isOutlook ? "Outlook" : "Gmail";
  const envPrefix = isOutlook ? "OUTLOOK" : "GMAIL";
  const docsPath = isOutlook ? "docs/OUTLOOK.md" : "docs/GMAIL.md";
  const statusQuery = useGmailStatus(provider);
  const intakeQuery = useGmailIntake(provider, 20, statusQuery.data?.intakeEnabled ? statusQuery.data.pollSeconds : 0);
  const sync = useGmailSync(provider);
  const testConnection = useGmailTestConnection(provider);
  const sendMail = useGmailSend(provider);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState(() => t("Test kết nối TunForwarder", "TunForwarder connection test"));
  const [body, setBody] = useState(() => t("Đây là email thử gửi từ TunForwarder.", "This is a test email sent from TunForwarder."));

  const status = statusQuery.data;
  const configured = Boolean(status?.configured);
  const authBlocked = Boolean(status?.authBlocked);
  const ready = configured && !authBlocked;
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
    const recipient = (to || status?.opsEmail || "").trim();
    if (!validEmailList(recipient)) {
      setError(t("Địa chỉ người nhận không hợp lệ (nhập email, nhiều địa chỉ cách nhau dấu phẩy).", "Invalid recipient (enter emails separated by commas)."));
      return;
    }
    if (subject.trim().length < 1 || subject.trim().length > 300) {
      setError(t("Tiêu đề phải từ 1 đến 300 ký tự.", "Subject must be 1–300 characters."));
      return;
    }
    if (body.trim().length < 1 || body.trim().length > 10000) {
      setError(t("Nội dung phải từ 1 đến 10000 ký tự.", "Body must be 1–10000 characters."));
      return;
    }
    try {
      const res = await sendMail.mutateAsync({ to: recipient, subject: subject.trim(), body });
      if (res.refused && Object.keys(res.refused).length > 0) {
        setError(res.message);
      } else {
        setMessage(res.message);
      }
    } catch (err) {
      setError(errorText(err));
    }
  };

  const authLabel = status?.authMode === "oauth2" ? "OAuth2 (XOAUTH2)" : status?.authMode === "app_password" ? "App Password" : "—";

  return (
    <section className="card gmail-card" data-provider={provider} aria-labelledby={`emailTitle-${provider}`}>
      <header className="card-header hs-head">
        <h2 className="card-title" id={`emailTitle-${provider}`}>
          {t(`Kết nối ${providerName} — nhận chứng từ & gửi email`, `${providerName} connection — receive documents & send email`)}{" "}
          <span className={`badge ${configured ? "badge-success" : "badge-warning"}`}>
            {configured ? t("Đã cấu hình", "Configured") : t("Chưa cấu hình", "Not configured")}
          </span>
        </h2>
        <span className="cell-sub">
          {t("IMAP đọc email UNSEEN → tệp đính kèm vào hồ sơ lô (theo mã SHP/IMP) → OCR + workflow. Hướng dẫn:", "IMAP reads UNSEEN emails → attachments go to shipment files (by SHP/IMP code) → OCR + workflow. Guide:")} <code>{docsPath}</code>. {isOutlook ? t("Microsoft 365 / Outlook.com dùng OAuth2 (bắt buộc).", "Microsoft 365 / Outlook.com uses OAuth2 (required).") : t("Không cần Outlook trên Linux.", "No Outlook needed on Linux.")}
        </span>
      </header>

      {statusQuery.isLoading && <p className="empty-note">{t(`Đang kiểm tra cấu hình ${providerName}…`, `Checking ${providerName} configuration…`)}</p>}
      {statusQuery.error && <Banner kind="error">{errorText(statusQuery.error)}</Banner>}
      {message && <Banner kind="success">{message}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}

      {status && !configured && (
        <Banner kind="info">
          {isOutlook ? (
            <>
              {t("Chưa cấu hình Outlook — thêm", "Outlook is not configured — add")} <code>OUTLOOK_ADDRESS</code> +{" "}
              <code>OUTLOOK_OAUTH_CLIENT_ID</code> / <code>OUTLOOK_OAUTH_CLIENT_SECRET</code> /{" "}
              <code>OUTLOOK_OAUTH_REFRESH_TOKEN</code> ({t("OAuth2 bắt buộc; Microsoft đã tắt basic auth/App Password", "OAuth2 is required; Microsoft disabled basic auth/App passwords")}){" "}
              {t("vào", "to")} <code>backend/.env</code> {t("rồi khởi động lại backend.", "and restart the backend.")}{" "}
              {t("Xem", "See")} <code>{docsPath}</code> {t("để tạo Azure app + refresh token.", "to create an Azure app + refresh token.")}
            </>
          ) : (
            <>
              {t("Chưa cấu hình Gmail — thêm", "Gmail is not configured — add")} <code>GMAIL_ADDRESS</code> + <code>GMAIL_APP_PASSWORD</code> ({t("hoặc", "or")}{" "}
              <code>GMAIL_OAUTH_CLIENT_ID/SECRET/REFRESH_TOKEN</code>) {t("vào", "to")} <code>backend/.env</code> {t("rồi khởi động lại backend.", "and restart the backend.")}
              {" "}{t("Xem", "See")} <code>{docsPath}</code> {t("để tạo App Password Gmail (không cần Outlook trên Linux).", "to create a Gmail App Password (no Outlook needed on Linux).")}
            </>
          )}
        </Banner>
      )}

      {status && authBlocked && (
        <Banner kind="error">
          {t(`${providerName} thật đang bị chặn vì backend chạy`, `Live ${providerName} is blocked because the backend runs`)} <code>AUTH_MODE=dev</code> {t("(token demo dễ đoán). Đặt", "(predictable demo tokens). Set")}{" "}
          <code>{envPrefix}_ALLOW_DEV_AUTH=true</code> {t("trong", "in")} <code>backend/.env</code> {t("nếu chỉ chạy local/kiểm thử rồi khởi động lại, hoặc dùng", "for local/testing only then restart, or use")}{" "}
          <code>AUTH_MODE=oidc</code>.
        </Banner>
      )}

      {status && configured && (
        <div className="gmail-meta">
          <span>
            {t("Tài khoản:", "Account:")} <strong>{status.address}</strong>
          </span>
          <span>
            {t("Xác thực:", "Authentication:")} <strong>{authLabel}</strong>
          </span>
          <span>
            {t("Tự động quét:", "Auto-scan:")} <strong>{status.intakeEnabled ? t("mỗi {seconds}s", "every {seconds}s", { seconds: status.pollSeconds }) : t("Tắt (quét tay)", "Off (manual sync)")}</strong>
          </span>
          <span>
            {t("Thư mục:", "Folder:")} <strong>{status.intakeFolder}</strong> · {t("tối đa", "up to")} <strong>{status.maxMessages}</strong> {t("email/lần", "emails/run")}
          </span>
          {status.defaultShipment && (
            <span>
              {t("Lô mặc định:", "Default shipment:")} <strong>{status.defaultShipment}</strong>
            </span>
          )}
          {status.opsEmail && (
            <span>
              {t("Email nhận cảnh báo workflow:", "Workflow alert email:")} <strong>{status.opsEmail}</strong>
            </span>
          )}
          <span>
            {t("Người gửi được phép:", "Allowed senders:")}{" "}
            <strong>
              {status.senderPolicy === "allowlist"
                ? `allowlist (${status.allowedSenders || "—"})`
                : status.senderPolicy === "contacts"
                  ? t("chỉ email trong Danh bạ", "only emails in Contacts")
                  : "—"}
            </strong>
          </span>
        </div>
      )}

      <div className="gmail-actions">
        <button type="button" className="btn btn-primary btn-sm" disabled={!ready || sync.isPending} onClick={() => void doSync()}>
          {sync.isPending ? t("Đang đồng bộ…", "Syncing…") : t("Đồng bộ hộp thư ngay", "Sync mailbox now")}
        </button>
        {isAdmin && (
          <button type="button" className="btn btn-outline btn-sm" disabled={!ready || testConnection.isPending} onClick={() => void doTest()}>
            {testConnection.isPending ? t("Đang kiểm tra…", "Testing…") : t("Kiểm tra kết nối", "Test connection")}
          </button>
        )}
        {!isAdmin && <span className="cell-sub">{t("Kiểm tra kết nối & gửi email thử yêu cầu vai trò Quản trị.", "Testing the connection & sending a test email require the Admin role.")}</span>}
      </div>

      {status && ready && isAdmin && (
        <div className="gmail-send">
          <h3 className="sub-title">{t("Gửi email thử (SMTP)", "Send test email (SMTP)")}</h3>
          <div className="gmail-send-grid">
            <div className="field">
              <label htmlFor={`gmail-to-${provider}`}>{t("Người nhận", "Recipient")}</label>
              <input id={`gmail-to-${provider}`} className="input" value={to} onChange={(e) => setTo(e.target.value)} placeholder={status.opsEmail || "ops@example.com"} />
            </div>
            <div className="field">
              <label htmlFor={`gmail-subject-${provider}`}>{t("Tiêu đề", "Subject")}</label>
              <input id={`gmail-subject-${provider}`} className="input" value={subject} onChange={(e) => setSubject(e.target.value)} />
            </div>
            <div className="field gmail-body-field">
              <label htmlFor={`gmail-body-${provider}`}>{t("Nội dung", "Body")}</label>
              <textarea id={`gmail-body-${provider}`} className="input" rows={2} value={body} onChange={(e) => setBody(e.target.value)} />
            </div>
            <button type="button" className="btn btn-primary btn-sm gmail-send-btn" disabled={sendMail.isPending || !subject.trim() || !body.trim()} onClick={() => void doSend()}>
              {sendMail.isPending ? t("Đang gửi…", "Sending…") : t("Gửi email thử", "Send test email")}
            </button>
          </div>
        </div>
      )}

      <div className="gmail-intake">
        <h3 className="sub-title">
          {t(`Email ${providerName} gần đây`, `Recent ${providerName} emails`)} <span className="badge badge-neutral">{intake.length}</span>
        </h3>
        {intakeQuery.isLoading && <p className="empty-note">{t("Đang tải nhật ký email…", "Loading email log…")}</p>}
        {intakeQuery.error && (
          <Banner kind="error">
            {errorText(intakeQuery.error)}{" "}
            <button type="button" className="link-btn" onClick={() => void intakeQuery.refetch()}>
              {t("Thử lại", "Retry")}
            </button>
          </Banner>
        )}
        {!intakeQuery.isLoading && !intakeQuery.error && intake.length === 0 && (
          <p className="empty-note">{configured ? t("Chưa có email nào được xử lý.", "No emails have been processed yet.") : t("Chưa có email nào được xử lý (cấu hình Gmail để bắt đầu).", "No emails have been processed yet (configure Gmail to start).")}</p>
        )}
        {intake.length > 0 && (
          <div className="table-wrap">
            <table className="data-table gmail-table">
              <thead>
                <tr>
                  <th>{t("Thời gian", "Time")}</th>
                  <th>{t("Người gửi / Tiêu đề", "Sender / Subject")}</th>
                  <th>{t("Lô", "Shipment")}</th>
                  <th>{t("Trạng thái", "Status")}</th>
                  <th>{t("Tệp / Tài liệu", "Files / Documents")}</th>
                </tr>
              </thead>
              <tbody>
                {intake.map((row) => {
                  const st = STATUS_LABEL[row.status];
                  return (
                    <tr key={row.id}>
                      <td className="mono">{row.processedAt || row.receivedAt || "—"}</td>
                      <td>
                        <strong>{row.subject || t("(không tiêu đề)", "(no subject)")}</strong>
                        <div className="cell-sub">{row.sender}</div>
                        {row.error && <div className="cell-sub gmail-error">{row.error}</div>}
                      </td>
                      <td className="mono">{row.shipmentId || "—"}</td>
                      <td>
                        <span className={`badge ${st?.cls ?? "badge-neutral"}`}>{st ? t(st.vi, st.en) : row.status}</span>
                      </td>
                      <td>
                        <div>{t("{n} tệp:", "{n} file(s):", { n: row.attachments.length })} {row.attachments.join(", ") || "—"}</div>
                        <div className="cell-sub">{t("{n} tài liệu đã lưu", "{n} documents saved", { n: row.documents.length })}</div>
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
