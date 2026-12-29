import { useEffect, useMemo, useRef, useState } from "react";
import { apiDownload, isMockMode } from "../api/client";
import {
  useChatContacts,
  useChatGroupMessages,
  useChatGroups,
  useChatMessages,
  useChatStream,
  useCreateChatGroup,
  useMarkChatGroupRead,
  useMarkChatRead,
  useSendChatGroupMessage,
  useSendChatMessage,
  useUploadChatAttachment,
} from "../api/hooks";
import type { ChatAttachment, ChatGroupMessage, ChatMessage } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { CHAT_OPEN_EVENT } from "../lib/chatBus";
import { useI18n } from "../lib/i18n";
import { errorText } from "./ui";

function initials(name: string): string {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatBytes(size: number): string {
  if (!Number.isFinite(size) || size <= 0) return "0 KB";
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

function ChatAttachmentItem({ att }: { att: ChatAttachment }) {
  const { t } = useI18n();
  const mock = isMockMode();
  const isImage = (att.contentType || "").startsWith("image/");
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!isImage || mock) return;
    let alive = true;
    let objectUrl = "";
    setErr(null);
    apiDownload(`/chat/attachments/${encodeURIComponent(att.id)}`)
      .then((file) => {
        if (!alive) return;
        objectUrl = URL.createObjectURL(file.blob);
        setImgUrl(objectUrl);
      })
      .catch((e) => {
        if (alive) setErr(errorText(e));
      });
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [att.id, isImage, mock]);

  const download = async () => {
    setBusy(true);
    setErr(null);
    try {
      const file = await apiDownload(`/chat/attachments/${encodeURIComponent(att.id)}`);
      const url = URL.createObjectURL(file.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.filename || att.name || "tep-dinh-kem";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="chat-attach">
      {isImage && imgUrl && (
        <button type="button" className="chat-attach-preview" onClick={() => void download()} aria-label={t("Tải ảnh {name}", "Download image {name}", { name: att.name })}>
          <img src={imgUrl} alt={att.name} loading="lazy" />
        </button>
      )}
      <div className="chat-attach-row">
        <span className="chat-attach-name" title={att.name}>
          {isImage && !imgUrl ? "🖼" : "📎"} {att.name}
        </span>
        <span className="chat-attach-size">{formatBytes(att.size)}</span>
        <button type="button" className="link-btn chat-attach-dl" disabled={busy} onClick={() => void download()}>
          {busy ? "…" : t("Tải", "Download")}
        </button>
      </div>
      {isImage && !imgUrl && !mock && !err && <span className="cell-sub">{t("Đang tải ảnh…", "Loading image…")}</span>}
      {err && <span className="form-error chat-attach-error">{err}</span>}
    </div>
  );
}

function DirectMessageRow({ m }: { m: ChatMessage }) {
  const { t } = useI18n();
  return (
    <div className={`chat-msg${m.mine ? " mine" : ""}`}>
      {m.body.trim().length > 0 && <div className="chat-bubble">{m.body}</div>}
      {m.attachment && <ChatAttachmentItem att={m.attachment} />}
      <span className="chat-msg-time">
        {m.createdAt}
        {m.mine && m.readAt ? t(" · Đã xem", " · Seen") : ""}
      </span>
    </div>
  );
}

function GroupMessageRow({ m }: { m: ChatGroupMessage }) {
  return (
    <div className={`chat-msg${m.mine ? " mine" : ""}`}>
      {!m.mine && <span className="chat-msg-sender">{m.senderName}</span>}
      {m.body.trim().length > 0 && <div className="chat-bubble">{m.body}</div>}
      {m.attachment && <ChatAttachmentItem att={m.attachment} />}
      <span className="chat-msg-time">{m.createdAt}</span>
    </div>
  );
}

export function ChatWidget() {
  const { user } = useAuth();
  const { t } = useI18n();
  const enabled = Boolean(user);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"direct" | "group">("direct");
  const [peerId, setPeerId] = useState<string | null>(null);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [selectedMembers, setSelectedMembers] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const markedRef = useRef("");
  const markedGroupRef = useRef("");
  const endRef = useRef<HTMLDivElement | null>(null);

  const contactsQuery = useChatContacts(enabled);
  const groupsQuery = useChatGroups(enabled);
  const messagesQuery = useChatMessages(peerId, enabled);
  const groupMessagesQuery = useChatGroupMessages(groupId, enabled);
  const sendMessage = useSendChatMessage();
  const sendGroupMessage = useSendChatGroupMessage();
  const markRead = useMarkChatRead();
  const markGroupRead = useMarkChatGroupRead();
  const createGroup = useCreateChatGroup();
  const uploadAttachment = useUploadChatAttachment();
  // SSE chat chỉ mở khi panel chat đang mở (realtime trong hội thoại); khi đóng, badge dùng polling fallback.
  useChatStream(open && enabled, user?.token);

  const contacts = contactsQuery.data?.contacts ?? [];
  const groups = groupsQuery.data ?? [];
  const peer = contacts.find((c) => c.id === peerId) ?? null;
  const group = groups.find((g) => g.id === groupId) ?? null;
  const messages = messagesQuery.data ?? [];
  const groupMessages = groupMessagesQuery.data ?? [];
  const activePeerId = peer ? peer.id : null;
  const activeGroupId = group ? group.id : null;
  const unreadTotal = contacts.reduce((sum, c) => sum + c.unreadCount, 0) + groups.reduce((sum, g) => sum + g.unreadCount, 0);
  const sending = uploadAttachment.isPending || sendMessage.isPending || sendGroupMessage.isPending;

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) =>
      [c.name, c.username, c.department, c.employeeCode, c.role]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q)),
    );
  }, [contacts, search]);

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((g) => g.name.toLowerCase().includes(q));
  }, [groups, search]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    setOpen(false);
    setPeerId(null);
    setGroupId(null);
    setCreateGroupOpen(false);
    setGroupName("");
    setSelectedMembers({});
    setSearch("");
    setDraft("");
    setFile(null);
    setLocalError(null);
    markedRef.current = "";
    markedGroupRef.current = "";
  }, [user?.email]);

  // Mở chat tới user được yêu cầu (vd. click deadline → nhắc qua chat)
  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<{ userId?: string }>).detail || {};
      if (!detail.userId) return;
      setOpen(true);
      setTab("direct");
      setPeerId(detail.userId);
      setGroupId(null);
      setCreateGroupOpen(false);
      setDraft("");
      setFile(null);
      setLocalError(null);
      markedRef.current = "";
    };
    window.addEventListener(CHAT_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(CHAT_OPEN_EVENT, onOpen);
  }, []);

  // Tự đánh dấu đã đọc tin nhắn trực tiếp đang mở
  useEffect(() => {
    if (!open || !activePeerId) return;
    const unreadIncoming = messages.filter((m) => !m.mine && !m.readAt);
    if (unreadIncoming.length === 0) return;
    const key = `${activePeerId}:${unreadIncoming[unreadIncoming.length - 1].id}`;
    if (markedRef.current === key) return;
    markedRef.current = key;
    markRead.mutate(activePeerId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activePeerId, messages]);

  // Tự đánh dấu đã đọc tin nhắn nhóm đang mở
  useEffect(() => {
    if (!open || !activeGroupId || !group) return;
    if (group.unreadCount <= 0) return;
    const key = `${activeGroupId}:${group.lastAtEpoch}`;
    if (markedGroupRef.current === key) return;
    markedGroupRef.current = key;
    markGroupRead.mutate(activeGroupId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeGroupId, group]);

  useEffect(() => {
    if (open && (activePeerId || activeGroupId)) endRef.current?.scrollIntoView({ block: "end" });
  }, [open, activePeerId, activeGroupId, messages.length, groupMessages.length]);

  if (!user) return null;

  const openPeer = (id: string) => {
    setPeerId(id);
    setGroupId(null);
    setCreateGroupOpen(false);
    setDraft("");
    setFile(null);
    setLocalError(null);
    markedRef.current = "";
  };

  const openGroup = (id: string) => {
    setGroupId(id);
    setPeerId(null);
    setCreateGroupOpen(false);
    setDraft("");
    setFile(null);
    setLocalError(null);
    markedGroupRef.current = "";
  };

  const back = () => {
    if (createGroupOpen) {
      setCreateGroupOpen(false);
      setGroupName("");
      setSelectedMembers({});
      setLocalError(null);
      return;
    }
    setPeerId(null);
    setGroupId(null);
    setDraft("");
    setFile(null);
    setLocalError(null);
  };

  const pickFile = (f: File | null) => {
    setLocalError(null);
    if (!f) {
      setFile(null);
      return;
    }
    if (f.size <= 0) {
      setLocalError(t("Tệp rỗng.", "The file is empty."));
      return;
    }
    if (f.size > 10 * 1024 * 1024) {
      setLocalError(t("Tệp tối đa 10 MB.", "Files must be at most 10 MB."));
      return;
    }
    setFile(f);
  };

  const send = async () => {
    const text = draft.trim();
    if ((!text && !file) || (!activePeerId && !activeGroupId) || sending) return;
    if (text.length > 2000) {
      setLocalError(t("Tin nhắn tối đa 2000 ký tự.", "Messages must be at most 2000 characters."));
      return;
    }
    setLocalError(null);
    try {
      let attachmentId = "";
      if (file) {
        const uploaded = await uploadAttachment.mutateAsync(file);
        attachmentId = uploaded.id;
      }
      if (activeGroupId) {
        await sendGroupMessage.mutateAsync({ groupId: activeGroupId, input: { body: text, attachmentId } });
      } else if (activePeerId) {
        await sendMessage.mutateAsync({ toUserId: activePeerId, body: text, attachmentId });
      }
      setDraft("");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (e) {
      setLocalError(errorText(e));
    }
  };

  const submitCreateGroup = async () => {
    const name = groupName.trim();
    const memberIds = Object.keys(selectedMembers).filter((id) => selectedMembers[id]);
    if (!name) {
      setLocalError(t("Nhập tên nhóm.", "Enter a group name."));
      return;
    }
    if (memberIds.length === 0) {
      setLocalError(t("Chọn ít nhất 1 đồng nghiệp vào nhóm.", "Select at least one colleague."));
      return;
    }
    setLocalError(null);
    try {
      const created = await createGroup.mutateAsync({ name, memberIds });
      setCreateGroupOpen(false);
      setGroupName("");
      setSelectedMembers({});
      setTab("group");
      setPeerId(null);
      setGroupId(created.id);
    } catch (e) {
      setLocalError(errorText(e));
    }
  };

  const error =
    localError ||
    (contactsQuery.error ? errorText(contactsQuery.error) : null) ||
    (groupsQuery.error ? errorText(groupsQuery.error) : null) ||
    (activePeerId && messagesQuery.error ? errorText(messagesQuery.error) : null) ||
    (activeGroupId && groupMessagesQuery.error ? errorText(groupMessagesQuery.error) : null);

  const showingConversation = Boolean(peer || group);
  const headerTitle = createGroupOpen
    ? t("Tạo nhóm mới", "Create new group")
    : peer
      ? peer.name
      : group
        ? group.name
        : t("Chat nội bộ", "Internal chat");
  const headerSub = createGroupOpen
    ? t("Chọn đồng nghiệp để thêm vào nhóm", "Select colleagues to add to the group")
    : peer
      ? [peer.employeeCode, peer.department].filter(Boolean).join(" · ") || `@${peer.username}`
      : group
        ? `${group.memberCount} ${t("thành viên", "members")}`
        : t("Nhắn tin trực tiếp & theo nhóm với đồng nghiệp", "Direct & group messages with colleagues");

  const renderComposer = () => (
    <>
      {file && (
        <div className="chat-file-chip">
          <span className="chat-file-chip-name" title={file.name}>
            {file.type.startsWith("image/") ? "🖼" : "📎"} {file.name} · {formatBytes(file.size)}
          </span>
          <button
            type="button"
            className="chat-file-remove"
            aria-label={t("Bỏ tệp đính kèm", "Remove attachment")}
            onClick={() => {
              setFile(null);
              if (fileInputRef.current) fileInputRef.current.value = "";
            }}
          >
            ×
          </button>
        </div>
      )}
      <div className="chat-compose">
        <input
          ref={fileInputRef}
          type="file"
          className="chat-file-input"
          accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.zip"
          onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
          aria-label={t("Chọn tệp/ảnh đính kèm", "Choose attachment file/image")}
          tabIndex={-1}
        />
        <button
          type="button"
          className="chat-attach-btn"
          aria-label={t("Đính kèm tệp/ảnh", "Attach file/image")}
          title={t("Đính kèm tệp/ảnh", "Attach file/image")}
          disabled={sending}
          onClick={() => fileInputRef.current?.click()}
        >
          📎
        </button>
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
          disabled={(!draft.trim() && !file) || sending}
          onClick={() => void send()}
        >
          {sending ? "…" : t("Gửi", "Send")}
        </button>
      </div>
    </>
  );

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
            {(showingConversation || createGroupOpen) && (
              <button type="button" className="chat-back" aria-label={t("Quay lại", "Back")} onClick={back}>
                ‹
              </button>
            )}
            {(peer || group) && (
              <span className="chat-avatar chat-group-avatar" aria-hidden="true">
                {group ? "#" : initials(peer?.name || "?")}
              </span>
            )}
            <div className="chat-peer-info">
              <strong>{headerTitle}</strong>
              <span className="cell-sub">{headerSub}</span>
            </div>
            <button type="button" className="chat-close" aria-label={t("Đóng chat", "Close chat")} onClick={() => setOpen(false)}>
              ×
            </button>
          </header>

          {error && (
            <p className="form-error chat-error" role="alert">
              {error}
            </p>
          )}

          {!showingConversation && !createGroupOpen && (
            <div className="chat-tabs" role="tablist" aria-label={t("Loại chat", "Chat type")}>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "direct"}
                className={`chat-tab${tab === "direct" ? " active" : ""}`}
                onClick={() => {
                  setTab("direct");
                  setSearch("");
                }}
              >
                {t("Trực tiếp", "Direct")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "group"}
                className={`chat-tab${tab === "group" ? " active" : ""}`}
                onClick={() => {
                  setTab("group");
                  setSearch("");
                }}
              >
                {t("Nhóm", "Groups")} <span className="badge badge-neutral">{groups.length}</span>
              </button>
            </div>
          )}

          {createGroupOpen ? (
            <div className="chat-body chat-group-create">
              <label className="chat-group-name">
                <span className="cell-sub">{t("Tên nhóm", "Group name")}</span>
                <input
                  id="chat-group-name"
                  className="input"
                  type="text"
                  maxLength={120}
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder={t("vd: Điều phối XNK", "e.g. Import Ops")}
                  aria-label={t("Tên nhóm", "Group name")}
                />
              </label>
              <div className="chat-member-picker" aria-label={t("Chọn thành viên", "Choose members")}>
                {contacts.map((c) => (
                  <label key={c.id} className="chat-member-option">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedMembers[c.id])}
                      onChange={(e) => setSelectedMembers((prev) => ({ ...prev, [c.id]: e.target.checked }))}
                    />
                    <span className="chat-avatar chat-avatar-sm" aria-hidden="true">{initials(c.name)}</span>
                    <span className="chat-member-info">
                      <strong>{c.name}</strong>
                      <span className="cell-sub">{[c.employeeCode, c.department].filter(Boolean).join(" · ") || `@${c.username}`}</span>
                    </span>
                  </label>
                ))}
              </div>
              <div className="chat-group-create-actions">
                <button type="button" className="btn btn-outline btn-sm" onClick={back} disabled={createGroup.isPending}>
                  {t("Huỷ", "Cancel")}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={createGroup.isPending || !groupName.trim() || Object.values(selectedMembers).filter(Boolean).length === 0}
                  onClick={() => void submitCreateGroup()}
                >
                  {createGroup.isPending ? t("Đang tạo…", "Creating…") : t("Tạo nhóm", "Create group")}
                </button>
              </div>
            </div>
          ) : !showingConversation ? (
            <div className="chat-body">
              <label className="chat-search">
                <input
                  className="input"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tab === "direct" ? t("Tìm theo tên, mã NV, phòng ban…", "Search name, employee code, department…") : t("Tìm nhóm…", "Search groups…")}
                  aria-label={t("Tìm kiếm", "Search")}
                />
              </label>
              {tab === "direct" ? (
                contactsQuery.isLoading ? (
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
                )
              ) : groupsQuery.isLoading ? (
                <p className="empty-note">{t("Đang tải nhóm chat…", "Loading chat groups…")}</p>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm chat-new-group"
                    onClick={() => {
                      setGroupName("");
                      setSelectedMembers({});
                      setLocalError(null);
                      setCreateGroupOpen(true);
                    }}
                  >
                    + {t("Tạo nhóm", "New group")}
                  </button>
                  {filteredGroups.length === 0 ? (
                    <p className="empty-note">{t("Chưa có nhóm chat nào. Bấm “Tạo nhóm” để mời đồng nghiệp.", "No group chats yet. Click “New group” to invite colleagues.")}</p>
                  ) : (
                    <ul className="chat-contacts">
                      {filteredGroups.map((g) => (
                        <li key={g.id}>
                          <button type="button" className="chat-contact chat-group-item" onClick={() => openGroup(g.id)}>
                            <span className="chat-avatar chat-group-avatar" aria-hidden="true">#</span>
                            <span className="chat-contact-body">
                              <span className="chat-contact-top">
                                <strong>{g.name}</strong>
                                <span className="badge badge-neutral">{g.memberCount} {t("TV", "members")}</span>
                                {g.unreadCount > 0 && <span className="chat-unread">{g.unreadCount > 99 ? "99+" : g.unreadCount}</span>}
                              </span>
                              <span className="cell-sub chat-contact-meta">
                                {g.members.slice(0, 3).map((m) => m.name).join(", ")}
                                {g.memberCount > 3 ? ` +${g.memberCount - 3}` : ""}
                              </span>
                              {g.lastMessage && (
                                <span className="chat-preview">
                                  {g.lastSenderName ? `${g.lastSenderName}: ` : ""}
                                  {g.lastMessage.replace(/\s+/g, " ").slice(0, 90)}
                                </span>
                              )}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          ) : (
            <>
              <div className="chat-messages" aria-live="polite">
                {peer && messagesQuery.isLoading ? (
                  <p className="empty-note">{t("Đang tải tin nhắn…", "Loading messages…")}</p>
                ) : group && groupMessagesQuery.isLoading ? (
                  <p className="empty-note">{t("Đang tải tin nhắn nhóm…", "Loading group messages…")}</p>
                ) : (peer ? messages.length : groupMessages.length) === 0 ? (
                  <p className="empty-note">{t("Chưa có tin nhắn. Hãy bắt đầu cuộc trò chuyện.", "No messages yet. Start the conversation.")}</p>
                ) : peer ? (
                  messages.map((m) => <DirectMessageRow key={m.id} m={m} />)
                ) : (
                  groupMessages.map((m) => <GroupMessageRow key={m.id} m={m} />)
                )}
                <div ref={endRef} />
              </div>
              {renderComposer()}
            </>
          )}
        </section>
      )}
    </>
  );
}
