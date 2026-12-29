import { useEffect, useMemo, useRef, useState } from "react";
import { useChatContacts, useChatMessages, useMarkChatRead, useSendChatMessage } from "../api/hooks";
import { useAuth } from "../auth/AuthContext";
import { useI18n } from "../lib/i18n";
import { errorText } from "./ui";

function initials(name: string): string {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function ChatWidget() {
  const { user } = useAuth();
  const { t } = useI18n();
  const enabled = Boolean(user);
  const [open, setOpen] = useState(false);
  const [peerId, setPeerId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const contactsQuery = useChatContacts(enabled);
  const messagesQuery = useChatMessages(peerId, enabled);
  const sendMessage = useSendChatMessage();
  const markRead = useMarkChatRead();
  const markedRef = useRef("");
  const endRef = useRef<HTMLDivElement | null>(null);

  const contacts = contactsQuery.data?.contacts ?? [];
  const unreadTotal = contacts.reduce((sum, c) => sum + c.unreadCount, 0);
  const peer = contacts.find((c) => c.id === peerId) ?? null;
  const messages = messagesQuery.data ?? [];

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) =>
      [c.name, c.username, c.department, c.employeeCode, c.role]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q)),
    );
  }, [contacts, search]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Đổi/đăng xuất tài khoản → đóng panel và reset hội thoại
  useEffect(() => {
    setOpen(false);
    setPeerId(null);
    setSearch("");
    setDraft("");
    setLocalError(null);
    markedRef.current = "";
  }, [user?.email]);

  // Tự đánh dấu đã đọc tin nhắn đến của hội thoại đang mở
  useEffect(() => {
    if (!open || !peerId) return;
    const unreadIncoming = messages.filter((m) => !m.mine && !m.readAt);
    if (unreadIncoming.length === 0) return;
    const key = `${peerId}:${unreadIncoming[unreadIncoming.length - 1].id}`;
    if (markedRef.current === key) return;
    markedRef.current = key;
    markRead.mutate(peerId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, peerId, messages]);

  useEffect(() => {
    if (open && peerId) endRef.current?.scrollIntoView({ block: "end" });
  }, [open, peerId, messages.length]);

  if (!user) return null;

  const openPeer = (id: string) => {
    setPeerId(id);
    setDraft("");
    setLocalError(null);
    markedRef.current = "";
  };

  const backToList = () => {
    setPeerId(null);
    setDraft("");
    setLocalError(null);
  };

  const send = async () => {
    const text = draft.trim();
    if (!peerId || !text) return;
    if (text.length > 2000) {
      setLocalError(t("Tin nhắn tối đa 2000 ký tự.", "Messages must be at most 2000 characters."));
      return;
    }
    setLocalError(null);
    try {
      await sendMessage.mutateAsync({ toUserId: peerId, body: text });
      setDraft("");
    } catch (err) {
      setLocalError(errorText(err));
    }
  };

  const error = localError || (contactsQuery.error ? errorText(contactsQuery.error) : null);


  return (
    <>
      <button
        type="button"
        className="chat-fab"
        aria-label={t("Chat nội bộ ({count} chưa đọc)", "Internal chat ({count} unread)", { count: unreadTotal })}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          <path d="M8 9h8M8 13h5" />
        </svg>
        {unreadTotal > 0 && <span className="chat-fab-badge">{unreadTotal > 99 ? "99+" : unreadTotal}</span>}
      </button>

      {open && (
        <section className="chat-panel" role="dialog" aria-label={t("Chat nội bộ", "Internal chat")}>
          <header className="chat-head">
            {peer ? (
              <>
                <button type="button" className="chat-back" aria-label={t("Quay lại danh sách", "Back to contacts")} onClick={backToList}>
                  ‹
                </button>
                <span className="chat-avatar" aria-hidden="true">{initials(peer.name)}</span>
                <div className="chat-peer-info">
                  <strong>{peer.name}</strong>
                  <span className="cell-sub">
                    {[peer.employeeCode, peer.department].filter(Boolean).join(" · ") || `@${peer.username}`}
                  </span>
                </div>
              </>
            ) : (
              <div className="chat-peer-info">
                <strong>{t("Chat nội bộ", "Internal chat")}</strong>
                <span className="cell-sub">{t("Nhắn tin trực tiếp với đồng nghiệp", "Direct messages with colleagues")}</span>
              </div>
            )}
            <button type="button" className="chat-close" aria-label={t("Đóng chat", "Close chat")} onClick={() => setOpen(false)}>
              ×
            </button>
          </header>

          {error && (
            <p className="form-error chat-error" role="alert">
              {error}
            </p>
          )}

          {!peer ? (
            <div className="chat-body">
              <label className="chat-search">
                <input
                  className="input"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("Tìm theo tên, mã NV, phòng ban…", "Search name, employee code, department…")}
                  aria-label={t("Tìm đồng nghiệp", "Search colleagues")}
                />
              </label>
              {contactsQuery.isLoading ? (
                <p className="empty-note">{t("Đang tải danh bạ…", "Loading contacts…")}</p>
              ) : filteredContacts.length === 0 ? (
                <p className="empty-note">
                  {contacts.length === 0
                    ? t("Chưa có đồng nghiệp nào khác để nhắn tin.", "No other colleagues to chat with yet.")
                    : t("Không tìm thấy đồng nghiệp phù hợp.", "No matching colleagues.")}
                </p>
              ) : (
                <ul className="chat-contacts">
                  {filteredContacts.map((c) => (
                    <li key={c.id}>
                      <button type="button" className="chat-contact" onClick={() => openPeer(c.id)}>
                        <span className="chat-avatar" aria-hidden="true">{initials(c.name)}</span>
                        <span className="chat-contact-body">
                          <span className="chat-contact-top">
                            <strong>{c.name}</strong>
                            {c.role === "admin" && <span className="badge badge-warning">{t("Quản trị", "Admin")}</span>}
                            {c.unreadCount > 0 && <span className="chat-unread">{c.unreadCount > 99 ? "99+" : c.unreadCount}</span>}
                          </span>
                          <span className="cell-sub chat-contact-meta">
                            {[c.employeeCode, c.department].filter(Boolean).join(" · ") || `@${c.username}`}
                          </span>
                          {c.lastMessage && (
                            <span className="chat-preview">
                              {c.lastFromMe ? `${t("Bạn", "You")}: ` : ""}
                              {c.lastMessage.replace(/\s+/g, " ").slice(0, 90)}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <>
              <div className="chat-messages" aria-live="polite">
                {messagesQuery.isLoading ? (
                  <p className="empty-note">{t("Đang tải tin nhắn…", "Loading messages…")}</p>
                ) : messages.length === 0 ? (
                  <p className="empty-note">{t("Chưa có tin nhắn. Hãy bắt đầu cuộc trò chuyện.", "No messages yet. Start the conversation.")}</p>
                ) : (
                  messages.map((m) => (
                    <div key={m.id} className={`chat-msg${m.mine ? " mine" : ""}`}>
                      <div className="chat-bubble">{m.body}</div>
                      <span className="chat-msg-time">
                        {m.createdAt}
                        {m.mine && m.readAt ? t(" · Đã xem", " · Seen") : ""}
                      </span>
                    </div>
                  ))
                )}
                <div ref={endRef} />
              </div>
              {messagesQuery.error && (
                <p className="form-error chat-error" role="alert">
                  {errorText(messagesQuery.error)}
                </p>
              )}
              <div className="chat-compose">
                <textarea
                  className="input chat-input"
                  rows={2}
                  maxLength={2000}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  placeholder={t("Nhập tin nhắn… (Enter để gửi, Shift+Enter xuống dòng)", "Type a message… (Enter to send, Shift+Enter for new line)")}
                  aria-label={t("Nội dung tin nhắn", "Message")}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm chat-send"
                  disabled={!draft.trim() || sendMessage.isPending}
                  onClick={() => void send()}
                >
                  {sendMessage.isPending ? "…" : t("Gửi", "Send")}
                </button>
              </div>
            </>
          )}
        </section>
      )}
    </>
  );
}
