import { useState } from "react";
import { useRemindDeadline, useShipmentDeadlines } from "../api/hooks";
import type { ShipmentDeadline } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { openChatWithUser } from "../lib/chatBus";
import { useI18n } from "../lib/i18n";
import { Banner, errorText } from "./ui";

function statusClass(status: ShipmentDeadline["status"]): string {
  if (status === "overdue") return "badge-danger";
  if (status === "due_soon") return "badge-warning";
  if (status === "upcoming") return "badge-info";
  if (status === "done") return "badge-success";
  return "badge-neutral";
}

export function ShipmentDeadlineCard({ shipmentId }: { shipmentId: string }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const query = useShipmentDeadlines(shipmentId);
  const remind = useRemindDeadline(shipmentId);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const statusLabel = (item: ShipmentDeadline): string => {
    if (item.status === "done") return t("Đã xong", "Done");
    if (item.status === "no_due") return t("Chưa có hạn", "No due date");
    if (item.status === "overdue") {
      if (item.daysLeft !== null && item.daysLeft < 0) return t("Quá hạn {n} ngày", "Overdue {n} days", { n: Math.abs(item.daysLeft) });
      return t("Quá hạn hôm nay", "Overdue today");
    }
    if (item.daysLeft === 0) return t("Hạn hôm nay", "Due today");
    return t("Còn {n} ngày", "{n} days left", { n: item.daysLeft ?? 0 });
  };

  const remindItem = async (item: ShipmentDeadline) => {
    if (!item.recipient) return;
    setBusyKey(item.key);
    setError(null);
    setFeedback(null);
    try {
      const res = await remind.mutateAsync({ key: item.key });
      setFeedback(t("Đã gửi nhắc nhở tới {name} qua chat.", "Reminder sent to {name} via chat.", { name: res.recipient.name }));
      openChatWithUser(res.recipient.id);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusyKey(null);
    }
  };

  const data = query.data;
  const items = data?.items ?? [];

  return (
    <section className="deadline-card" aria-labelledby={`deadline-title-${shipmentId}`}>
      <div className="deadline-head">
        <div>
          <h3 className="sub-title" id={`deadline-title-${shipmentId}`}>
            ⏰ {t("Quá trình & deadline sắp đến hạn", "Processes & upcoming deadlines")}{" "}
            {data && data.dueSoonCount > 0 && (
              <span className="badge badge-warning">{t("Còn ≤{n} ngày", "≤{n} days left", { n: data.reminderDays })}: {data.dueSoonCount}</span>
            )}
            {data && data.overdueCount > 0 && (
              <span className="badge badge-danger">{t("Quá hạn", "Overdue")}: {data.overdueCount}</span>
            )}
          </h3>
          <span className="cell-sub">
            {isAdmin
              ? t("Nhấn vào quá trình còn ≤3 ngày hoặc đã quá hạn để gửi nhắc qua chat cho nhân viên phụ trách lô.", "Click a process due within 3 days or overdue to send a chat reminder to the shipment owner.")
              : t("Chỉ Quản trị (admin) được gửi nhắc việc qua chat; bạn vẫn xem được tiến độ & deadline.", "Only Admins can send chat reminders; you can still view progress & deadlines.")}
          </span>
        </div>
      </div>

      {query.isLoading && <p className="empty-note">{t("Đang tải tiến độ & deadline…", "Loading progress & deadlines…")}</p>}
      {query.error && (
        <Banner kind="error">
          {errorText(query.error)}{" "}
          <button type="button" className="link-btn" onClick={() => void query.refetch()}>
            {t("Thử lại", "Retry")}
          </button>
        </Banner>
      )}
      {feedback && <Banner kind="success">{feedback}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}

      {!query.isLoading && !query.error && items.length === 0 && (
        <p className="empty-note">{t("Lô này chưa có công việc hoặc deadline nào.", "This shipment has no tasks or deadlines yet.")}</p>
      )}

      {items.length > 0 && (
        <ul className="deadline-list">
          {items.map((item) => {
            const clickable = isAdmin && item.remindable && Boolean(item.recipient);
            const main = (
              <div className="deadline-main">
                <div className="deadline-title-row">
                  <span className={`badge ${statusClass(item.status)}`}>{statusLabel(item)}</span>
                  <strong>{item.title}</strong>
                </div>
                <span className="cell-sub deadline-meta">
                  {t("Hạn", "Due")} {item.due || "—"}
                  {item.owner ? ` · ${t("Chủ lô", "Owner")}: ${item.owner}` : ""}
                  {item.assignee ? ` · ${t("Người làm", "Assignee")}: ${item.assignee}` : ""}
                  {item.recipient ? ` · → ${item.recipient.name}` : ""}
                </span>
                {item.note && <span className="cell-sub deadline-note">{item.note}</span>}
              </div>
            );
            return (
              <li key={item.key} className={`deadline-item ${item.status}${item.remindable ? " is-urgent" : ""}`}>
                {clickable ? (
                  <button type="button" className="deadline-hit" disabled={busyKey === item.key} onClick={() => void remindItem(item)}>
                    {main}
                    <span className="deadline-action">
                      {busyKey === item.key ? t("Đang gửi…", "Sending…") : t("Nhắc qua chat →", "Remind via chat →")}
                    </span>
                  </button>
                ) : (
                  <div className="deadline-hit static">
                    {main}
                    {item.remindable && !item.recipient && isAdmin && (
                      <span className="deadline-action cell-sub">{t("Chưa có nhân viên khớp để nhắc", "No matching staff to remind")}</span>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
