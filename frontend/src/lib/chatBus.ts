export const CHAT_OPEN_EVENT = "tunforwarder:chat-open";

/** Mở panel chat nội bộ tới đúng user (vd. sau khi gửi nhắc deadline lô hàng). */
export function openChatWithUser(userId: string): void {
  if (typeof window === "undefined" || !userId) return;
  window.dispatchEvent(new CustomEvent(CHAT_OPEN_EVENT, { detail: { userId } }));
}
