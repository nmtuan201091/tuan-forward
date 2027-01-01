// Mock API chạy trong trình duyệt (VITE_USE_MOCK=true, mặc định) — có state để
// create/update/delete như API thật. Khi nối backend, đặt VITE_USE_MOCK=false.

import {
  mockApprovalsByShip,
  mockCarriers,
  mockClaims,
  mockContacts,
  mockCutoffs,
  mockDebitNotes,
  mockDocumentsByShip,
  mockHistoryByShip,
  mockNotifications,
  mockOperations,
  mockQueue,
  mockRateCards,
  mockRisks,
  mockShipments,
  mockStages,
  mockTasksByShip,
  mockVisionFeeds,
  mockWorkflows,
} from "../data/mockData";
import { isValidHsCode, lookupMockHs, MOCK_HS_CATALOG } from "../data/hsCatalog";
import { mockRagAsk } from "../data/ragMock";
import type {
  AdminUser,
  Approval,
  ApprovalInput,
  AuditLog,
  Carrier,
  Claim,
  Contact,
  ContactInput,
  CutOffDeadline,
  DebitNote,
  DebitNoteReconcileResult,
  Operation,
  ContactImportResult,
  ChatAttachment,
  ChatContact,
  ChatContactsResult,
  ChatGroup,
  ChatGroupMessage,
  ChatGroupMessageInput,
  ChatMessage,
  ChatSendInput,
  DeadlineReminderResult,
  ShipmentDeadline,
  ShipmentDeadlinesResult,
  DebitNoteInput,
  DebitNoteItemInput,
  DebitNoteUpdateInput,
  NotificationItem,
  OcrField,
  Payment,
  PaymentInput,
  QueueShipment,
  RateCard,
  RateCardInput,
  Quote,
  QuoteInput,
  QuoteLine,
  QuoteVersion,
  FxRate,
  DocumentSuggestions,
  Risk,
  UserCreateInput,
  UserUpdateInput,
  Shipment,
  ShipmentDocument,
  ShipmentInput,
  ShipmentTask,
  ShipmentTaskInput,
  VisionFeed,
  Workflow,
  WorkflowRunDetail,
  WorkflowRunResult,
  EmailIntake,
  GmailStatus,
  GmailSyncResult,
  GmailSendResult,
  GmailTestResult,
} from "./types";

export class MockHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "MockHttpError";
    this.status = status;
  }
}

const delay = (ms = 110) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const state = {
  operations: structuredClone(mockOperations) as Operation[],
  queue: structuredClone(mockQueue) as QueueShipment[],
  cutoffs: structuredClone(mockCutoffs) as CutOffDeadline[],
  shipments: structuredClone(mockShipments) as Shipment[],
  contacts: structuredClone(mockContacts) as Contact[],
  carriers: structuredClone(mockCarriers) as Carrier[],
  claims: structuredClone(mockClaims) as Claim[],
  debitNotes: structuredClone(mockDebitNotes) as DebitNote[],
  workflows: structuredClone(mockWorkflows) as Workflow[],
  workflowRuns: [] as WorkflowRunDetail[],
  emailIntake: [
    {
      id: "em-mock-1",
      provider: "gmail",
      messageId: "<mock-gmail-1@example.com>",
      sender: "Khách hàng <khach@example.com>",
      subject: "Bộ chứng từ lô SHP-261204",
      shipmentId: "SHP-261204",
      status: "imported",
      attachments: ["invoice-gmail.pdf"],
      documents: ["doc-mock-gmail-1"],
      error: "",
      receivedAt: "27/12/2026 14:30",
      processedAt: "27/12/2026 14:31",
    },
    {
      id: "em-mock-2",
      provider: "gmail",
      messageId: "<mock-gmail-2@example.com>",
      sender: "Khách hàng <khach2@example.com>",
      subject: "Hóa đơn tháng 12 (chưa có mã lô)",
      shipmentId: "",
      status: "unmatched",
      attachments: ["hoa-don.pdf"],
      documents: [],
      error: "Không tìm thấy mã lô (SHP/IMP) trong tiêu đề/nội dung/tên tệp và chưa đặt GMAIL_DEFAULT_SHIPMENT.",
      receivedAt: "27/12/2026 14:00",
      processedAt: "27/12/2026 14:01",
    },
  ] as EmailIntake[],
  visionFeeds: structuredClone(mockVisionFeeds) as VisionFeed[],
  stages: structuredClone(mockStages) as { id: string; label: string }[],
  risks: structuredClone(mockRisks) as Risk[],
  tasks: structuredClone(mockTasksByShip) as Record<string, ShipmentTask[]>,
  approvals: structuredClone(mockApprovalsByShip) as Record<string, Approval[]>,
  documents: structuredClone(mockDocumentsByShip) as Record<string, ShipmentDocument[]>,
  history: structuredClone(mockHistoryByShip) as Record<string, AuditLog[]>,
  rateCards: structuredClone(mockRateCards) as RateCard[],
  notifications: structuredClone(mockNotifications) as NotificationItem[],
  users: [
    { id: "usr-001", username: "admin", name: "Trần Minh Quân", email: "quan.tran@tunforwarder.dev", employeeCode: "NV001", department: "Ban Điều hành", opsIds: [], role: "admin", active: true, createdAt: "27/12/2026", updatedAt: "27/12/2026", lastLoginAt: "", password: "123456" },
    { id: "usr-002", username: "user", name: "Nguyễn Thu Hà", email: "ha.nguyen@tunforwarder.dev", employeeCode: "NV002", department: "Phòng Vận hành", opsIds: ["ops-export"], role: "staff", active: true, createdAt: "27/12/2026", updatedAt: "27/12/2026", lastLoginAt: "", password: "123456" },
  ] as (AdminUser & { password: string })[],
};

function userOut(u: AdminUser & { password?: string }): AdminUser {
  const { password: _pw, ...rest } = u;
  void _pw;
  return { ...rest };
}

function requireMockAdmin(): void {
  if (currentDevRole() !== "admin") throw new MockHttpError(403, "Chỉ Quản trị (admin) được thực hiện thao tác này.");
}

let seq = 0;

// Chat nội bộ mock: tin nhắn 1-1 giữa 2 tài khoản demo
const mockChatMessages: ChatMessage[] = [
  { id: "chat-mock-1", senderId: "usr-001", recipientId: "usr-002", body: "Chào Hà, bộ chứng từ lô SHP-261201 đã nhập xong chưa?", attachmentId: "", attachment: null, createdAt: "28/12/2026 09:15", createdEpoch: 1000, readAt: "28/12/2026 09:20", mine: false },
  { id: "chat-mock-2", senderId: "usr-002", recipientId: "usr-001", body: "Dạ em kiểm tra xong rồi, OCR đã đủ ạ.", attachmentId: "", attachment: null, createdAt: "28/12/2026 09:22", createdEpoch: 2000, readAt: "", mine: false },
];
let chatSeq = 0;

const mockChatAttachments = new Map<string, ChatAttachment>();
let chatAttachSeq = 0;

type MockGroupBase = { id: string; name: string; createdBy: string; createdAt: string; memberIds: string[] };
const mockChatGroupsBase: MockGroupBase[] = [
  { id: "grp-mock-1", name: "Điều phối XNK", createdBy: "usr-001", createdAt: "28/12/2026", memberIds: ["usr-001", "usr-002"] },
];
const mockChatGroupMessages: ChatGroupMessage[] = [
  { id: "gmsg-mock-1", groupId: "grp-mock-1", senderId: "usr-002", senderName: "Nguyễn Thu Hà", body: "Nhóm ơi, lô SHP-261201 đã đủ chứng từ ạ.", attachmentId: "", attachment: null, createdAt: "28/12/2026 09:30", createdEpoch: 3000, mine: false },
];
const mockChatGroupRead = new Map<string, number>();
let chatGroupSeq = 0;
let chatGroupMsgSeq = 0;

function mockChatMe(): AdminUser {
  const meId = currentDevRole() === "staff" ? "usr-002" : "usr-001";
  return state.users.find((u) => u.id === meId) || state.users[0];
}

function mockChatUser(u: AdminUser) {
  return { id: u.id, username: u.username, name: u.name, role: u.role, employeeCode: u.employeeCode || "", department: u.department || "" };
}

function mockGroupOut(base: MockGroupBase, me: AdminUser): ChatGroup {
  const msgs = mockChatGroupMessages.filter((m) => m.groupId === base.id).sort((a, b) => a.createdEpoch - b.createdEpoch);
  const last = msgs[msgs.length - 1];
  const members = base.memberIds.map((id) => state.users.find((u) => u.id === id && u.active)).filter(Boolean) as AdminUser[];
  const readAt = mockChatGroupRead.get(`${base.id}:${me.id}`) || 0;
  return {
    id: base.id, name: base.name, createdBy: base.createdBy, createdAt: base.createdAt,
    members: members.map(mockChatUser), memberCount: members.length,
    lastMessage: last?.body || "", lastSenderName: last?.senderName || "", lastAt: last?.createdAt || "",
    lastAtEpoch: last?.createdEpoch || 0,
    unreadCount: msgs.filter((m) => m.senderId !== me.id && m.createdEpoch > readAt).length,
  };
}

function mockChatContent(body: { body?: string; attachmentId?: string }): { text: string; attachmentId: string; attachment: ChatAttachment | null } {
  const text = (body.body || "").trim();
  const attachmentId = (body.attachmentId || "").trim();
  if (!text && !attachmentId) throw new MockHttpError(422, "Tin nhắn cần có nội dung hoặc tệp/ảnh đính kèm.");
  if (text.length > 2000) throw new MockHttpError(422, "Tin nhắn tối đa 2000 ký tự.");
  const attachment = attachmentId ? mockChatAttachments.get(attachmentId) || null : null;
  if (attachmentId && !attachment) throw new MockHttpError(404, "Không tìm thấy tệp đính kèm.");
  return { text, attachmentId, attachment };
}

function mockDeadlineDate(raw: string): Date | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?$/.exec((raw || "").trim());
  if (!m) return null;
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), m[4] ? Number(m[4]) : 23, m[5] ? Number(m[5]) : 59, 59);
}

function mockDeadlineRecipient(ship: { owner?: string }, assignee: string, me: AdminUser): AdminUser | null {
  const active = state.users.filter((u) => u.active && u.id !== me.id);
  const key = (name: string) => (name || "").trim().toLowerCase();
  for (const name of [assignee, ship.owner || ""]) {
    const k = key(name);
    if (!k) continue;
    const hit = active.find((u) => [u.name, u.username, u.email].some((v) => (v || "").trim().toLowerCase() === k));
    if (hit) return hit;
  }
  const staff = active.filter((u) => u.role === "staff").sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  if (staff.length > 0) return staff[0];
  const others = [...active].sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  return others[0] || null;
}

function mockShipmentDeadlines(shipId: string): ShipmentDeadlinesResult {
  const ship = state.shipments.find((s) => s.id === shipId && !s.deletedAt);
  if (!ship) throw new MockHttpError(404, "Không tìm thấy lô hàng.");
  const me = mockChatMe();
  const now = new Date();
  const items: ShipmentDeadline[] = [];
  const pushItem = (input: {
    key: string; kind: ShipmentDeadline["kind"]; refId: string; title: string; due: string;
    done: boolean; assignee: string; note: string;
  }) => {
    const dt = mockDeadlineDate(input.due);
    let daysLeft: number | null = null;
    let status: ShipmentDeadline["status"];
    if (!dt) status = input.done ? "done" : "no_due";
    else {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const end = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
      daysLeft = Math.round((end.getTime() - start.getTime()) / 86400000);
      if (input.done) status = "done";
      else if (dt.getTime() < now.getTime()) status = "overdue";
      else if (daysLeft <= 3) status = "due_soon";
      else status = "upcoming";
    }
    const remindable = Boolean(!input.done && dt && (status === "overdue" || (daysLeft !== null && daysLeft <= 3)));
    const recipient = remindable ? mockDeadlineRecipient(ship, input.assignee, me) : null;
    items.push({
      key: input.key, kind: input.kind, refId: input.refId, title: input.title, due: input.due,
      daysLeft, status, done: input.done, remindable,
      assignee: input.assignee, owner: ship.owner || "", note: input.note,
      recipient: recipient ? mockChatUser(recipient) : null,
    });
  };
  for (const t of state.tasks[ship.id] || []) {
    pushItem({ key: `task:${t.id}`, kind: "task", refId: t.id, title: t.title, due: t.due || "", done: Boolean(t.done), assignee: t.assignee || "", note: t.createdBy ? `Tạo bởi ${t.createdBy}` : "" });
  }
  for (const c of state.cutoffs.filter((x) => x.shipmentId === ship.id)) {
    for (const [field, kind, label] of [["cfsCutoff", "cutoff_cfs", "Cut-off CFS"], ["siCutoff", "cutoff_si", "Cut-off SI"]] as const) {
      const raw = String((c as unknown as Record<string, unknown>)[field] ?? "");
      if (!raw.trim()) continue;
      const done = kind === "cutoff_cfs" ? Boolean(c.cfsDone ?? c.docsUpdated) : Boolean(c.siDone ?? c.docsUpdated);
      pushItem({
        key: `cutoff:${c.id}:${kind === "cutoff_cfs" ? "cfs" : "si"}`, kind, refId: c.id,
        title: `${label} — ${c.mode || "lô hàng"}`, due: raw, done, assignee: "",
        note: [c.mode, done ? "Đã cập nhật chứng từ" : c.docsNote].filter(Boolean).join(" · "),
      });
    }
  }
  const order: Record<string, number> = { overdue: 0, due_soon: 1, upcoming: 2, no_due: 3, done: 4 };
  items.sort((a, b) => (order[a.status] - order[b.status]) || ((a.daysLeft ?? 9999) - (b.daysLeft ?? 9999)) || a.due.localeCompare(b.due));
  return {
    shipmentId: ship.id, stage: ship.stage, stageLabel: ship.stage,
    items, dueSoonCount: items.filter((x) => x.status === "due_soon").length,
    overdueCount: items.filter((x) => x.status === "overdue").length, reminderDays: 3,
  };
}

function todayStr(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

function notFound(method: string, path: string): never {
  throw new MockHttpError(404, `Mock API 404: ${method} ${path}`);
}

function bodyOf<T>(body: unknown): T {
  if (!body || typeof body !== "object") throw new MockHttpError(422, "Dữ liệu gửi lên không hợp lệ.");
  return body as T;
}

let auditSeq = 5000;

function nowStamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function addHistory(shipId: string, action: string, detail: Record<string, unknown> = {}): void {
  const entry: AuditLog = {
    id: ++auditSeq,
    time: nowStamp(),
    userName: "Người dùng mô phỏng",
    userRole: "staff",
    action,
    entityType: "shipment",
    entityId: shipId,
    detail,
  };
  state.history[shipId] = [entry, ...(state.history[shipId] ?? [])];
}

function kindFor(name: string): string {
  const ext = name.includes(".") ? (name.split(".").pop() ?? "").toLowerCase() : "";
  if (ext === "pdf") return "pdf";
  if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) return "img";
  if (["xls", "xlsx", "csv"].includes(ext)) return "xls";
  if (["doc", "docx"].includes(ext)) return "doc";
  return "file";
}

function currentDevRole(): string {
  try {
    return localStorage.getItem("logiai-frontend-dev-role") === "staff" ? "staff" : "admin";
  } catch {
    return "admin";
  }
}

function addNotification(title: string, detail: string, kind: string, role: string): void {
  const item: NotificationItem = {
    id: `ntf-m${(++seq).toString(36)}`,
    time: nowStamp(),
    title,
    detail,
    kind,
    read: false,
    role,
  };
  state.notifications = [item, ...state.notifications];
}

function splitMulti(value: string): string[] {
  return value
    .replace(/;/g, ",")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

function mockOcr(name: string, contentType: string, text: string): { confidence: number; fields: OcrField[] } {
  const lower = name.toLowerCase();
  if (text) {
    const fields: OcrField[] = [];
    const find = (patterns: RegExp[], label: string, confidence: number) => {
      for (const pat of patterns) {
        const m = pat.exec(text);
        if (m) {
          fields.push({ label, value: (m[1] || "").trim().slice(0, 180), confidence });
          return;
        }
      }
    };
    find([/Invoice\s*(?:No|Number|#):?\s*([A-Z0-9][A-Z0-9\-/]+)/i], "Số hoá đơn", 0.94);
    find([/HS\s*Code:?\s*([0-9.]+)/i], "HS Code", 0.93);
    find([/(?:Gross\s*Weight|G\.?W\.?|Trọng lượng):?\s*([0-9.,]+\s*(?:kg|KGS?)?)/i], "Trọng lượng gộp", 0.9);
    find([/(?:Total\s*Value|Tổng\s*giá trị|Amount):?\s*([A-Z]{0,3}\s*[0-9.,]+)/i], "Tổng giá trị", 0.9);
    find([/(?:Cartons|Số kiện|Packages):?\s*([0-9.,]+)/i], "Số kiện", 0.9);
    if (fields.length === 0) fields.push({ label: "Loại tài liệu", value: name.slice(0, 120), confidence: 0.72 });
    return { confidence: fields.length >= 2 ? 0.94 : 0.82, fields };
  }
  if (lower.endsWith(".pdf") || contentType === "application/pdf") {
    if (/(invoice|hoa-don|inv)/.test(lower)) {
      return {
        confidence: 0.76,
        fields: [
          { label: "Loại tài liệu", value: "Commercial Invoice (mô phỏng)", confidence: 0.92 },
          { label: "Tổng giá trị", value: "— cần người xác nhận", confidence: 0.55 },
          { label: "HS Code", value: "— cần người xác nhận", confidence: 0.55 },
        ],
      };
    }
    if (/(packing|pl)/.test(lower)) {
      return {
        confidence: 0.76,
        fields: [
          { label: "Loại tài liệu", value: "Packing List (mô phỏng)", confidence: 0.92 },
          { label: "Số kiện", value: "— cần người xác nhận", confidence: 0.6 },
        ],
      };
    }
    return { confidence: 0.72, fields: [{ label: "Loại tài liệu", value: "PDF — cần người kiểm tra", confidence: 0.72 }] };
  }
  if (contentType.startsWith("image/")) {
    return {
      confidence: 0.76,
      fields: [
        { label: "Loại tài liệu", value: "Ảnh chứng từ / POD (mô phỏng)", confidence: 0.8 },
        { label: "Nội dung nhận dạng", value: "— OCR mô phỏng, chưa đọc ảnh thật", confidence: 0.5 },
      ],
    };
  }
  return { confidence: 0.65, fields: [{ label: "Loại tài liệu", value: "Tệp đính kèm — cần người kiểm tra", confidence: 0.65 }] };
}

function computeDebitItems(items: DebitNoteInput["items"]): { items: DebitNoteItemInput[]; billed: number; verified: number; discrepancy: number } {
  let billed = 0;
  let verified = 0;
  const mapped = items.map((it) => {
    billed += it.qty * it.billedRateM;
    verified += it.qty * it.contractRateM;
    return { ...it, feeCode: it.feeCode.trim(), desc: (it.desc || "").trim(), unit: (it.unit || "Cont").trim(), issue: (it.issue || "").trim() };
  });
  billed = Math.round(billed * 100) / 100;
  verified = Math.round(verified * 100) / 100;
  return { items: mapped, billed, verified, discrepancy: Math.round((billed - verified) * 100) / 100 };
}

/* ---------------- Quote engine mock (parity với backend P0) ---------------- */
const mockFxRatesData: FxRate[] = [
  { code: "VND", name: "Việt Nam Đồng", rateToVnd: 1, updatedAt: "01/01/2027 08:00" },
  { code: "USD", name: "US Dollar", rateToVnd: 25500, updatedAt: "01/01/2027 08:00" },
  { code: "CNY", name: "Chinese Yuan", rateToVnd: 3500, updatedAt: "01/01/2027 08:00" },
  { code: "THB", name: "Thai Baht", rateToVnd: 700, updatedAt: "01/01/2027 08:00" },
];
const mockQuotes: Quote[] = [];
const mockQuoteVersions: QuoteVersion[] = [];
let mockQuoteSeq = 0;

function mockNow(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function mockQuoteId(initials: string): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  mockQuoteSeq += 1;
  const code = (initials || "QT").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 4) || "QT";
  return `QT-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${code}-${String(mockQuoteSeq).padStart(3, "0")}`;
}
function mockIncMatrix(incoterm: string) {
  const code = (incoterm || "FOB").toUpperCase();
  const seller: Record<string, string[]> = { EXW: [], FCA: ["origin"], FAS: ["origin"], FOB: ["origin"], CPT: ["origin", "freight"], CFR: ["origin", "freight"], CIP: ["origin", "freight"], CIF: ["origin", "freight"], DAP: ["origin", "freight", "destination"], DPU: ["origin", "freight", "destination"], DDP: ["origin", "freight", "destination"] };
  const pays = seller[code] ?? ["origin"];
  return { incoterm: code, seller: pays, buyer: ["origin", "freight", "destination"].filter((x) => !pays.includes(x)), insurance: ["CIF", "CIP", "DDP"].includes(code) ? "seller" : "buyer", riskTransfer: `Theo ${code}` } as unknown as Quote["incotermMatrix"];
}
function recalcMockQuote(q: Quote): Quote {
  const fx: Record<string, number> = { VND: 1, USD: 25500, CNY: 3500, THB: 700, ...(q.fxRates || {}) };
  q.fxRates = fx;
  let subtotalVnd = 0; let vndLines = 0; const byCurrency: Record<string, number> = {};
  q.lines.forEach((l) => {
    l.amount = Math.round((Number(l.qty) || 0) * (Number(l.unitPrice) || 0) * 100) / 100;
    byCurrency[l.currency] = (byCurrency[l.currency] || 0) + l.amount;
    const amountVnd = l.amount * (fx[l.currency] ?? 1);
    subtotalVnd += amountVnd;
    if (l.currency === "VND") vndLines += amountVnd;
  });
  const discount = q.discountType === "percent" ? subtotalVnd * (Number(q.discountValue) || 0) / 100 : Math.max(0, Number(q.discountValue) || 0);
  const after = Math.max(0, subtotalVnd - Math.min(discount, subtotalVnd));
  const ratio = subtotalVnd > 0 ? after / subtotalVnd : 0;
  const vatBase = q.vatScope === "vnd" ? vndLines * ratio : after;
  const vat = Math.max(0, vatBase) * (Number(q.vatRate) || 0) / 100;
  q.subtotalByCurrency = Object.fromEntries(Object.entries(byCurrency).map(([k, v]) => [k, Math.round(v * 100) / 100]));
  q.subtotalVnd = Math.round(subtotalVnd * 100) / 100;
  q.discountAmountVnd = Math.round(Math.min(discount, subtotalVnd) * 100) / 100;
  q.vatBaseVnd = Math.round(vatBase * 100) / 100;
  q.vatAmountVnd = Math.round(vat * 100) / 100;
  q.totalVnd = Math.round((after + vat) * 100) / 100;
  q.incotermMatrix = mockIncMatrix(q.incoterm);
  q.warnings = [];
  if (!q.customer.trim()) q.warnings.push("Thiếu tên khách hàng.");
  if (!q.lines.length) q.warnings.push("Báo giá chưa có dòng chi phí.");
  if (["CIF", "CIP"].includes(q.incoterm) && !q.lines.some((l) => /insurance|bảo hiểm|bao hiem/i.test(l.description))) q.warnings.push("CIF/CIP nên có dòng chi phí bảo hiểm.");
  return q;
}
function mockQuoteFromInput(input: QuoteInput, id?: string): Quote {
  const now = mockNow();
  const initials = (input.salesInitials || "QT").toUpperCase();
  const lines: QuoteLine[] = (input.lines || []).map((l, idx) => ({ ...l, id: `QL-MOCK-${Date.now()}-${idx}`, amount: 0, sortOrder: l.sortOrder ?? idx }));
  const q: Quote = {
    id: id ?? mockQuoteId(initials), shipmentId: input.shipmentId ?? null, customer: input.customer || "", contactId: input.contactId ?? "",
    salesName: input.salesName ?? "", salesInitials: initials, incoterm: (input.incoterm || "FOB").toUpperCase(), mode: input.mode || "FCL",
    containers: input.containers ?? [], truck: input.truck ?? "", grossWeight: input.grossWeight ?? 0, cbm: input.cbm ?? 0,
    origin: input.origin || "", originPortCode: input.originPortCode || "", destination: input.destination || "", destinationPortCode: input.destinationPortCode || "",
    carrier: input.carrier || "", etd: input.etd || "", transitTime: input.transitTime || "", schedule: input.schedule || "", freeTime: input.freeTime || "",
    paymentTerms: input.paymentTerms || "", validUntil: input.validUntil || "", currency: input.currency || "VND", fxRates: { VND: 1, USD: 25500, CNY: 3500, THB: 700, ...(input.fxRates || {}) },
    discountType: input.discountType || "percent", discountValue: input.discountValue ?? 0, vatRate: input.vatRate ?? 0, vatScope: input.vatScope || "all",
    remarks: input.remarks ?? "", remarksManual: input.remarksManual ?? false, status: input.status || "draft", version: 1, createdAt: now, updatedAt: now, createdBy: "mock-user",
    lines, subtotalByCurrency: {}, subtotalVnd: 0, discountAmountVnd: 0, vatBaseVnd: 0, vatAmountVnd: 0, totalVnd: 0, warnings: [], incotermMatrix: mockIncMatrix(input.incoterm || "FOB"),
  };
  return recalcMockQuote(q);
}
function mockQuoteRouteDocs(q: Quote): DocumentSuggestions {
  const o = (q.origin || "").toLowerCase(); const d = (q.destination || "").toLowerCase();
  const suggestions: DocumentSuggestions["suggested"] = [];
  const bothAsean = /việt nam|vietnam|singapore|thái lan|thailand|malaysia|indonesia|philippines/.test(o) && /việt nam|vietnam|singapore|thái lan|thailand|malaysia|indonesia|philippines/.test(d);
  const china = /trung quốc|china/.test(o) || /trung quốc|china/.test(d);
  if (china && (bothAsean || /việt nam|vietnam/.test(o + d))) suggestions.push({ code: "CO_FORM_E", name: "C/O Form E (ACFTA)", reason: "Tuyến Trung Quốc ↔ ASEAN/Việt Nam.", priority: 1 });
  else if (bothAsean) suggestions.push({ code: "CO_FORM_D", name: "C/O Form D (ATIGA)", reason: "Tuyến nội khối ASEAN.", priority: 1 });
  suggestions.push({ code: "INVOICE", name: "Commercial Invoice", reason: "Chứng từ bắt buộc.", priority: 2 });
  suggestions.push({ code: "PACKING_LIST", name: "Packing List", reason: "Đối chiếu kiện hàng.", priority: 2 });
  return { originCountry: "", destinationCountry: "", suggested: suggestions, warnings: [] };
}
function findMockQuote(id: string): Quote {
  const q = mockQuotes.find((x) => x.id === id);
  if (!q) throw new MockHttpError(404, "Không tìm thấy báo giá.");
  return q;
}

export async function mockRequest<T>(method: string, path: string, body?: unknown): Promise<T> {
  await delay();
  const [pathname, queryString = ""] = path.split("?");
  const params = new URLSearchParams(queryString);
  const clean = pathname.replace(/\/+$/, "");
  const seg = clean.split("/").filter(Boolean);
  const [root, id, action, subId, subAction] = seg;

  if (root === "fx-rates") {
    if (method === "GET") return mockFxRatesData as T;
    if (method === "PATCH" && id) {
      const row = mockFxRatesData.find((x) => x.code === id.toUpperCase());
      if (!row) throw new MockHttpError(404, "Không tìm thấy tỷ giá.");
      const patch = (body || {}) as { rateToVnd?: number; name?: string };
      if (patch.rateToVnd) row.rateToVnd = patch.rateToVnd;
      if (patch.name) row.name = patch.name;
      row.updatedAt = mockNow();
      return row as T;
    }
    notFound(method, path);
  }
  if (root === "quotes") {
    if (!id) {
      if (method === "GET") {
        const statusFilter = params.get("status") || "";
        const keyword = (params.get("q") || "").toLowerCase();
        return mockQuotes.filter((q) => (!statusFilter || q.status === statusFilter) && (!keyword || `${q.id} ${q.customer} ${q.salesName}`.toLowerCase().includes(keyword))) as T;
      }
      if (method === "POST") {
        const q = mockQuoteFromInput(body as QuoteInput);
        recalcMockQuote(q);
        mockQuotes.unshift(q);
        mockQuoteVersions.unshift({ id: mockQuoteVersions.length + 1, version: q.version, snapshot: JSON.parse(JSON.stringify(q)), note: "Tạo mới (mock)", createdAt: mockNow(), createdBy: q.createdBy });
        return q as T;
      }
      notFound(method, path);
    }
    if (method === "GET" && !action) return findMockQuote(id) as T;
    if (method === "GET" && action === "versions") return mockQuoteVersions.filter((v) => mockQuotes.some((q) => q.id === id) && v.snapshot && (v.snapshot as Quote).id === id).sort((a, b) => b.version - a.version) as T;
    if (method === "GET" && action === "document-suggestions") return mockQuoteRouteDocs(findMockQuote(id)) as T;
    if (method === "POST" && action === "send") { const q = findMockQuote(id); q.status = "sent"; q.version += 1; q.updatedAt = mockNow(); recalcMockQuote(q); mockQuoteVersions.unshift({ id: mockQuoteVersions.length + 1, version: q.version, snapshot: JSON.parse(JSON.stringify(q)), note: "Gửi khách (mock)", createdAt: mockNow(), createdBy: q.createdBy }); return q as T; }
    if (method === "POST" && action === "duplicate") { const src = findMockQuote(id); const copy = mockQuoteFromInput({ ...src, customer: src.customer, salesName: src.salesName, salesInitials: src.salesInitials, validUntil: src.validUntil, lines: src.lines.map((l) => ({ ...l, sortOrder: l.sortOrder })) }); recalcMockQuote(copy); mockQuotes.unshift(copy); mockQuoteVersions.unshift({ id: mockQuoteVersions.length + 1, version: 1, snapshot: JSON.parse(JSON.stringify(copy)), note: `Nhân bản từ ${src.id} (mock)`, createdAt: mockNow(), createdBy: copy.createdBy }); return copy as T; }
    if (method === "POST" && action === "email") throw new MockHttpError(503, "Chưa cấu hình Gmail/Outlook trong mock mode.");
    if (method === "PATCH") {
      const q = findMockQuote(id); const patch = (body || {}) as Partial<QuoteInput>;
      if (patch.expectedVersion !== undefined && patch.expectedVersion !== q.version) throw new MockHttpError(409, "Báo giá đã được người khác cập nhật; hãy tải lại.");
      const lines = patch.lines;
      Object.entries(patch).forEach(([key, value]) => { if (key === "expectedVersion" || key === "lines" || value === undefined) return; (q as unknown as Record<string, unknown>)[key] = value; });
      if (lines) q.lines = lines.map((l, idx) => ({ ...l, id: `QL-MOCK-${Date.now()}-${idx}`, amount: 0, sortOrder: l.sortOrder ?? idx }));
      q.version += 1; q.updatedAt = mockNow(); recalcMockQuote(q);
      mockQuoteVersions.unshift({ id: mockQuoteVersions.length + 1, version: q.version, snapshot: JSON.parse(JSON.stringify(q)), note: "Cập nhật (mock)", createdAt: mockNow(), createdBy: q.createdBy });
      return q as T;
    }
    if (method === "DELETE") { const idx = mockQuotes.findIndex((q) => q.id === id); if (idx < 0) throw new MockHttpError(404, "Không tìm thấy báo giá."); mockQuotes.splice(idx, 1); return undefined as T; }
    notFound(method, path);
  }

  if (method === "GET") {
    if (root === "operations") {
      if (!id) return state.operations as T;
      const op = state.operations.find((o) => o.id === id);
      if (!op) notFound(method, path);
      if (!action) return op as T;
      if (action === "cutoffs") return state.cutoffs.filter((c) => c.opsId === id) as T;
      if (action === "queue") return state.queue.filter((q) => q.opsId === id) as T;
      if (action === "risks") return state.risks.filter((r) => r.opsId === id) as T;
      notFound(method, path);
    }
    if (root === "tracking" && id === "containers" && action) {
      const number = action.toUpperCase();
      if (!/^[A-Z]{4}\d{7}$/.test(number)) {
        throw new MockHttpError(422, "Số container phải theo chuẩn ISO 6346: 4 chữ cái + 7 chữ số (vd MRSU6859427).");
      }
      const sealine = (params.get("sealine") || "MAEU").trim().toUpperCase();
      if (sealine && !/^[A-Z]{4}$/.test(sealine)) {
        throw new MockHttpError(422, "Mã hãng tàu (sealine/SCAC) phải gồm 4 chữ cái, vd MAEU.");
      }
      const names: Record<string, string> = {
        MAEU: "Maersk", MSCU: "MSC", CMDU: "CMA CGM", HLCU: "Hapag-Lloyd", COSU: "COSCO",
        EGLV: "Evergreen", ONEY: "ONE", YMLU: "Yang Ming", HDMU: "HMM", ZIMU: "ZIM",
      };
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const fmt = (d: Date) =>
        `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
      const eta = new Date(now.getTime() + 18 * 86400000);
      const legDate = (daysAgo: number) => fmt(new Date(now.getTime() - daysAgo * 86400000));
      return {
        containerNumber: number,
        sealine,
        sealineName: names[sealine] || sealine || "Không xác định",
        status: "IN_TRANSIT",
        origin: "Port of Hai Phong, Vietnam",
        destination: "Port of Los Angeles, United States",
        eta: fmt(eta),
        ata: "",
        totalDays: 30,
        remainingDays: 18,
        isActive: true,
        isDelayed: false,
        lastUpdatedAt: fmt(now),
        mode: "mock",
        source: "mock",
        note: "Dữ liệu mô phỏng (mock mode) — bật backend thật để gọi Traqo sandbox/live.",
        cached: false,
        containers: [
          { containerNumber: number, isoCode: "45G1", sizeType: "40HC", status: "IN_TRANSIT", description: "40ft High Cube General Purpose" },
        ],
        locations: [
          { name: "Port of Hai Phong", country: "Vietnam", locode: "VNHPH", lat: 20.856, lng: 106.724 },
          { name: "Port of Singapore", country: "Singapore", locode: "SGSIN", lat: 1.264, lng: 103.84 },
          { name: "Port of Los Angeles", country: "United States", locode: "USLAX", lat: 33.7395, lng: -118.2597 },
        ],
        voyagePlan: [
          { port: "Port of Hai Phong", locode: "VNHPH", vessel: "MAERSK SAMPLE", voyage: "000E", atd: legDate(12), leg: "pol", date: legDate(12) },
          { port: "Port of Singapore", locode: "SGSIN", vessel: "MAERSK SAMPLE", voyage: "000E", atd: legDate(5), leg: "t/s", date: legDate(5) },
          { port: "Port of Los Angeles", locode: "USLAX", vessel: "MAERSK SAMPLE", voyage: "000E", atd: fmt(eta), leg: "pod", date: fmt(eta) },
        ],
      } as T;
    }
    if (root === "hs-codes") {
      if (!id) return MOCK_HS_CATALOG as T;
      let rawId = id;
      try {
        rawId = decodeURIComponent(id);
      } catch {
        rawId = id;
      }
      if (!isValidHsCode(rawId)) {
        throw new MockHttpError(422, "Mã HS phải gồm 6–8 chữ số (vd 6201.92.00 hoặc 62019200).");
      }
      return lookupMockHs(rawId) as T;
    }
    if (root === "cutoffs") return state.cutoffs as T;
    if (root === "shipments" && id && action === "deadlines") {
      return mockShipmentDeadlines(id) as T;
    }
    if (root === "shipments") {
      if (id) {
        const ship = state.shipments.find((s) => s.id === id);
        if (!ship || ship.deletedAt) notFound(method, path);
        return {
          ...ship,
          tasks: state.tasks[id] ?? [],
          approvals: state.approvals[id] ?? [],
          documents: state.documents[id] ?? [],
          history: state.history[id] ?? [],
        } as T;
      }
      // Phân trang/lọc/sort giống backend (GET /shipments?page&pageSize&opsId&stage&q&sort&order)
      const opsId = params.get("opsId") ?? "";
      const stage = params.get("stage") ?? "";
      const q = (params.get("q") ?? "").trim().toLowerCase();
      const sort = params.get("sort") ?? "id";
      const order = params.get("order") === "asc" ? "asc" : "desc";
      const page = Math.max(1, Number(params.get("page") ?? 1) || 1);
      const pageSize = Math.min(200, Math.max(1, Number(params.get("pageSize") ?? 30) || 30));
      const allowed = ["id", "customer", "route", "etd", "eta", "stage", "invoiceAmount", "owner"];
      if (!allowed.includes(sort)) throw new MockHttpError(422, "Trường sắp xếp không hợp lệ.");
      const dateKey = (v: string) => {
        const [d, m, y] = v.split("/");
        return `${y ?? ""}${m ?? ""}${d ?? ""}`;
      };
      const list = state.shipments.filter((s) => {
        if (s.deletedAt) return false;
        if (opsId && s.opsId !== opsId) return false;
        if (stage && s.stage !== stage) return false;
        if (!q) return true;
        return [s.id, s.customer, s.route, s.owner, s.cargo, s.bookingNo, s.invoiceNo].join(" ").toLowerCase().includes(q);
      });
      const keyOf = (s: Shipment): string | number => {
        switch (sort) {
          case "customer":
            return s.customer.toLowerCase();
          case "route":
            return s.route.toLowerCase();
          case "owner":
            return s.owner.toLowerCase();
          case "etd":
            return dateKey(s.etd);
          case "eta":
            return dateKey(s.eta);
          case "stage":
            return s.stage;
          case "invoiceAmount":
            return s.invoiceAmount;
          default:
            return s.id;
        }
      };
      list.sort((a, b) => {
        const ka = keyOf(a);
        const kb = keyOf(b);
        if (ka < kb) return order === "asc" ? -1 : 1;
        if (ka > kb) return order === "asc" ? 1 : -1;
        if (sort === "id") return 0;
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      });
      const total = list.length;
      const pages = total ? Math.ceil(total / pageSize) : 0;
      const items = list.slice((page - 1) * pageSize, page * pageSize);
      return { items, total, page, pageSize, pages } as T;
    }
    if (root === "chat") {
      const me = mockChatMe();
      if (id === "contacts") {
        const others = state.users.filter((u) => u.active && u.id !== me.id);
        const contacts: ChatContact[] = others.map((u) => {
          const msgs = mockChatMessages.filter((m) => (m.senderId === me.id && m.recipientId === u.id) || (m.senderId === u.id && m.recipientId === me.id));
          const last = msgs[msgs.length - 1];
          return {
            ...mockChatUser(u),
            lastMessage: last?.body || (last?.attachment ? `[Tệp] ${last.attachment.name}` : ""),
            lastAt: last?.createdAt || "",
            lastAtEpoch: last?.createdEpoch || 0,
            unreadCount: msgs.filter((m) => m.recipientId === me.id && !m.readAt).length,
            lastFromMe: Boolean(last && last.senderId === me.id),
          };
        });
        contacts.sort((a, b) => b.lastAtEpoch - a.lastAtEpoch || a.name.localeCompare(b.name));
        return { me: mockChatUser(me), contacts } as ChatContactsResult as T;
      }
      if (id === "messages") {
        const peerId = params.get("userId") || "";
        if (!peerId) throw new MockHttpError(422, "Thiếu userId.");
        if (peerId === me.id) throw new MockHttpError(400, "Không thể nhắn tin cho chính mình.");
        if (!state.users.some((u) => u.id === peerId && u.active)) throw new MockHttpError(404, "Không tìm thấy người dùng nhận tin nhắn.");
        const limit = Math.min(200, Math.max(1, Number(params.get("limit")) || 100));
        return mockChatMessages
          .filter((m) => (m.senderId === me.id && m.recipientId === peerId) || (m.senderId === peerId && m.recipientId === me.id))
          .sort((a, b) => a.createdEpoch - b.createdEpoch || a.id.localeCompare(b.id))
          .slice(-limit)
          .map((m) => ({ ...m, mine: m.senderId === me.id })) as T;
      }
      if (id === "groups") {
        if (!action) {
          return mockChatGroupsBase
            .filter((g) => g.memberIds.includes(me.id))
            .map((g) => mockGroupOut(g, me))
            .sort((a, b) => b.lastAtEpoch - a.lastAtEpoch || a.name.localeCompare(b.name)) as T;
        }
        const base = mockChatGroupsBase.find((g) => g.id === action);
        if (!base) throw new MockHttpError(404, "Không tìm thấy nhóm chat.");
        if (!base.memberIds.includes(me.id)) throw new MockHttpError(403, "Bạn không phải thành viên của nhóm chat này.");
        if (subId === "messages") {
          const limit = Math.min(200, Math.max(1, Number(params.get("limit")) || 100));
          return mockChatGroupMessages
            .filter((m) => m.groupId === base.id)
            .sort((a, b) => a.createdEpoch - b.createdEpoch || a.id.localeCompare(b.id))
            .slice(-limit)
            .map((m) => {
              const sender = state.users.find((u) => u.id === m.senderId);
              return { ...m, senderName: sender?.name || m.senderName, mine: m.senderId === me.id, attachment: m.attachmentId ? mockChatAttachments.get(m.attachmentId) || m.attachment : null };
            }) as T;
        }
      }
    }
    if (root === "users") {
      requireMockAdmin();
      return state.users.map(userOut) as T;
    }
    if (root === "contacts") return state.contacts.filter((c) => !c.deletedAt) as T;
    if (root === "carriers") return state.carriers as T;
    if (root === "claims") return state.claims as T;
    if (root === "debit-notes") return state.debitNotes as T;
    if (root === "rate-cards") return state.rateCards as T;
    if (root === "notifications") {
      const role = currentDevRole();
      return state.notifications.filter((n) => n.role === "all" || n.role === role) as T;
    }
    if (root === "outlook") {
      if (id === "status") {
        const mockOutlook: GmailStatus = {
          provider: "outlook",
          configured: false,
          address: "",
          authMode: "",
          imapHost: "outlook.office365.com",
          smtpHost: "smtp.office365.com",
          intakeFolder: "INBOX",
          pollSeconds: 0,
          intakeEnabled: false,
          defaultShipment: "",
          opsEmail: "",
          maxMessages: 10,
          allowDevAuth: false,
          authBlocked: false,
          senderPolicy: "",
          allowedSenders: "",
        };
        return mockOutlook as T;
      }
      if (id === "intake") return [] as T;
      notFound(method, path);
    }
    if (root === "email") {
      if (id === "status") {
        const mockStatus: GmailStatus = {
          provider: "gmail",
          configured: true,
          address: "docs.tunforwarder@gmail.com",
          authMode: "app_password",
          imapHost: "imap.gmail.com",
          smtpHost: "smtp.gmail.com",
          intakeFolder: "INBOX",
          pollSeconds: 60,
          intakeEnabled: true,
          defaultShipment: "",
          opsEmail: "ops@tunforwarder.dev",
          maxMessages: 10,
          allowDevAuth: true,
          authBlocked: false,
          senderPolicy: "allowlist",
          allowedSenders: "khach@example.com",
        };
        return mockStatus as T;
      }
      if (id === "intake") {
        const limit = Math.max(1, Math.min(100, Number(params.get("limit")) || 20));
        return state.emailIntake.slice(0, limit) as T;
      }
      notFound(method, path);
    }
    if (root === "workflow-runs") {
      const limit = Math.max(1, Math.min(100, Number(params.get("limit")) || 20));
      return state.workflowRuns.slice(0, limit) as T;
    }
    if (root === "workflows") {
      if (!id) {
        return state.workflows.map((w) => ({ ...w, event: w.event || "manual", steps: w.steps || [] })) as T;
      }
      if (action === "runs") {
        const limit = Math.max(1, Math.min(50, Number(params.get("limit")) || 10));
        return state.workflowRuns.filter((r) => r.workflowId === id).slice(0, limit) as T;
      }
      notFound(method, path);
    }
    if (root === "vision-feeds") return state.visionFeeds as T;
    if (root === "stages") return state.stages as T;
    if (root === "trash") {
      return {
        shipments: state.shipments.filter((s) => s.deletedAt),
        contacts: state.contacts.filter((c) => c.deletedAt),
      } as T;
    }
    if (root === "audit-logs") {
      const et = params.get("entityType");
      const eid = params.get("entityId");
      const limit = Math.min(500, Math.max(1, Number(params.get("limit") ?? 100) || 100));
      let logs = Object.values(state.history).flat();
      if (et) logs = logs.filter((l) => l.entityType === et);
      if (eid) logs = logs.filter((l) => l.entityId === eid);
      logs.sort((a, b) => b.id - a.id);
      return logs.slice(0, limit) as T;
    }
    notFound(method, path);
  }

  if (method === "POST") {
    if (root === "shipments" && !action) {
      const input = bodyOf<ShipmentInput>(body);
      const prefix = input.opsId === "ops-import" ? "IMP" : input.opsId === "ops-domestic" ? "DOM" : "SHP";
      let newId = "";
      do {
        seq += 1;
        newId = `${prefix}-26${String(7000 + seq).padStart(4, "0")}`;
      } while (state.shipments.some((s) => s.id === newId));
      const now = todayStr();
      const ship: Shipment = {
        id: newId,
        opsId: input.opsId,
        customer: input.customer,
        route: input.route,
        mode: input.mode,
        service: input.service || "",
        incoterm: input.incoterm || "",
        etd: input.etd,
        eta: input.eta,
        owner: input.owner,
        cargo: input.cargo || "",
        hsCode: input.hsCode || "",
        cartons: Number(input.cartons) || 0,
        grossKg: Number(input.grossKg) || 0,
        cbm: Number(input.cbm) || 0,
        note: input.note || "",
        stage: input.stage || "new",
        createdAt: now,
        updatedAt: now,
        bookingNo: "",
        carrier: "",
        vessel: "",
        voyage: "",
        quoteStatus: "draft",
        quoteAmount: 0,
        customsStatus: "pending",
        customsDecl: "",
        invoiceNo: "",
        invoiceAmount: 0,
        paidAmount: 0,
        quoteItems: [],
        payments: [],
      };
      state.shipments.unshift(ship);
      state.tasks[newId] = [];
      state.approvals[newId] = [];
      state.documents[newId] = [];
      state.history[newId] = [
        {
          id: ++auditSeq,
          time: nowStamp(),
          userName: "Người dùng mô phỏng",
          userRole: "staff",
          action: "Tạo lô hàng",
          entityType: "shipment",
          entityId: newId,
          detail: { stage: ship.stage, customer: ship.customer },
        },
      ];
      return ship as T;
    }
    if (root === "notifications" && id === "read-all" && !action) {
      const role = currentDevRole();
      let updated = 0;
      for (const n of state.notifications) {
        if ((n.role === "all" || n.role === role) && !n.read) { n.read = true; updated += 1; }
      }
      return { updated } as T;
    }
    if (root === "contacts" && id === "import" && !action) {
      const up = bodyOf<{ mockUpload?: boolean; name?: string; text?: string }>(body);
      const csv = (up.text || "").replace(/^\ufeff/, "");
      const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length === 0) throw new MockHttpError(400, "Tệp CSV rỗng.");
      const splitLine = (line: string): string[] => {
        const out: string[] = [];
        let cur = "";
        let quoted = false;
        for (let i = 0; i < line.length; i += 1) {
          const ch = line[i];
          if (ch === '"') {
            if (quoted && line[i + 1] === '"') { cur += '"'; i += 1; } else quoted = !quoted;
          } else if (ch === "," && !quoted) { out.push(cur); cur = ""; } else cur += ch;
        }
        out.push(cur);
        return out;
      };
      const header = splitLine(lines[0]).map((h) => h.trim());
      if (!header.includes("name")) throw new MockHttpError(400, "CSV thiếu cột bắt buộc: name.");
      let created = 0;
      let updated = 0;
      let skipped = 0;
      const errors: { row: number; message: string }[] = [];
      for (let li = 1; li < lines.length; li += 1) {
        const cells = splitLine(lines[li]);
        const row: Record<string, string> = {};
        header.forEach((h, i) => { row[h] = (cells[i] ?? "").trim(); });
        const name = row.name || "";
        const email = row.email || "";
        if (name.length < 2 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
          skipped += 1;
          if (errors.length < 50) errors.push({ row: li + 1, message: name.length < 2 ? "Tên phải có ít nhất 2 ký tự" : "Email không hợp lệ" });
          continue;
        }
        const group = row.group || "customer";
        const payload = {
          name,
          group,
          contactName: row.contactName || "",
          title: row.title || "",
          phone: row.phone || "",
          email,
          zalo: row.zalo || "",
          address: row.address || "",
          tags: splitMulti(row.tags || ""),
          notes: row.notes || "",
          relatedShipments: splitMulti(row.relatedShipments || ""),
        };
        const existing = email ? state.contacts.find((c) => !c.deletedAt && c.email.toLowerCase() === email.toLowerCase()) : undefined;
        if (existing) {
          Object.assign(existing, payload, { updatedAt: todayStr() });
          updated += 1;
        } else {
          let newId = "";
          do { seq += 1; newId = `ct-${String(100 + seq).padStart(3, "0")}`; } while (state.contacts.some((c) => c.id === newId));
          state.contacts.unshift({ id: newId, ...payload, updatedAt: todayStr() });
          created += 1;
        }
      }
      const result: ContactImportResult = { created, updated, skipped, errors };
      return result as T;
    }
    if (root === "contacts" && id !== "import" && !action) {
      const input = bodyOf<ContactInput>(body);
      let newId = "";
      do {
        seq += 1;
        newId = `ct-${String(100 + seq).padStart(3, "0")}`;
      } while (state.contacts.some((c) => c.id === newId));
      const contact: Contact = {
        id: newId,
        name: input.name,
        group: input.group,
        contactName: input.contactName || "",
        title: input.title || "",
        phone: input.phone || "",
        email: input.email || "",
        zalo: input.zalo || "",
        address: input.address || "",
        tags: input.tags || [],
        notes: input.notes || "",
        relatedShipments: input.relatedShipments || [],
        updatedAt: todayStr(),
      };
      state.contacts.unshift(contact);
      return contact as T;
    }
    if (root === "email" && id === "sync" && !action) {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const stamp = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
      const docId = `doc-mock-gmail-${(++seq).toString(36)}`;
      const doc: ShipmentDocument = {
        id: docId,
        shipmentId: "SHP-261204",
        name: "invoice-gmail.pdf",
        kind: "pdf",
        size: 1024,
        contentType: "application/pdf",
        uploadedAt: stamp,
        uploadedBy: "Gmail (tự động)",
        downloadUrl: "#",
        presignedUrl: null,
        ocrStatus: "done",
        ocrConfidence: 0.91,
        ocrFields: [{ label: "Loại tài liệu", value: "Commercial Invoice (mock Gmail)", confidence: 0.9 }],
        ocrProvider: "mock",
      };
      const docs = state.documents["SHP-261204"] ?? (state.documents["SHP-261204"] = []);
      docs.unshift(doc);
      const row: EmailIntake = {
        id: `em-mock-${(++seq).toString(36)}`,
        provider: "gmail",
        messageId: `<mock-sync-${Date.now()}@example.com>`,
        sender: "Khách hàng <khach@example.com>",
        subject: "Bộ chứng từ lô SHP-261204",
        shipmentId: "SHP-261204",
        status: "imported",
        attachments: ["invoice-gmail.pdf"],
        documents: [docId],
        error: "",
        receivedAt: stamp,
        processedAt: stamp,
      };
      state.emailIntake.unshift(row);
      const result: GmailSyncResult = {
        configured: true,
        processed: 1,
        imported: 1,
        unmatched: 0,
        rejected: 0,
        ignored: 0,
        duplicates: 0,
        failed: 0,
        skipped: 0,
        messages: [row],
        message: "Đã quét 1 email: 1 nhập chứng từ, 0 chưa gắn lô, 0 bị từ chối, 0 bỏ qua, 0 trùng, 0 lỗi. (mock)",
      };
      return result as T;
    }
    if (root === "email" && id === "test-connection" && !action) {
      requireMockAdmin();
      const result: GmailTestResult = {
        imap: "ok",
        smtp: "ok",
        authMode: "app_password",
        address: "docs.tunforwarder@gmail.com",
        message: "Kết nối Gmail IMAP/SMTP thành công. (mock)",
      };
      return result as T;
    }
    if (root === "email" && id === "send" && !action) {
      requireMockAdmin();
      const input = bodyOf<{ to?: string; subject?: string; body?: string; cc?: string }>(body);
      const to = (input.to || "").trim();
      const cc = (input.cc || "").trim();
      const subject = (input.subject || "").trim();
      const text = (input.body || "").trim();
      const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
      const list = to.split(",").map((x) => x.trim()).filter(Boolean);
      if (list.length === 0 || !list.every(emailOk)) throw new MockHttpError(422, "Địa chỉ email không hợp lệ.");
      if (cc && !cc.split(",").map((x) => x.trim()).filter(Boolean).every(emailOk)) throw new MockHttpError(422, "Địa chỉ email không hợp lệ.");
      if (subject.length < 1 || subject.length > 300) throw new MockHttpError(422, "Tiêu đề phải từ 1 đến 300 ký tự.");
      if (text.length < 1 || text.length > 10000) throw new MockHttpError(422, "Nội dung phải từ 1 đến 10000 ký tự.");
      const result: GmailSendResult = {
        messageId: `<mock-mail-${Date.now()}@tunforwarder.local>`,
        to,
        cc,
        subject,
        authMode: "app_password",
        refused: {},
        message: `Đã gửi email tới ${to}. (mock)`,
      };
      return result as T;
    }
    if (root === "outlook" && ["sync", "test-connection", "send"].includes(id || "") && !action) {
      throw new MockHttpError(503, "Chưa cấu hình Outlook. Điền OUTLOOK_ADDRESS + OUTLOOK_OAUTH_CLIENT_ID/SECRET/REFRESH_TOKEN (OAuth2 bắt buộc) trong backend/.env rồi khởi động lại backend.");
    }
    if (root === "shipments" && id && action === "deadlines" && subId === "remind") {
      requireMockAdmin();
      const me = mockChatMe();
      const input = bodyOf<{ key?: string }>(body);
      const key = (input.key || "").trim();
      const deadlines = mockShipmentDeadlines(id);
      const item = deadlines.items.find((x) => x.key === key);
      if (!item) throw new MockHttpError(404, "Không tìm thấy công việc/deadline trong lô hàng.");
      if (item.done) throw new MockHttpError(409, "Công việc/deadline này đã hoàn thành.");
      if (item.daysLeft === null) throw new MockHttpError(422, "Công việc/deadline chưa có hạn.");
      if (!item.remindable) throw new MockHttpError(422, "Chỉ gửi nhắc khi deadline còn tối đa 3 ngày hoặc đã quá hạn.");
      if (!item.recipient) throw new MockHttpError(422, "Không tìm thấy nhân viên đang quản lý lô hàng có tài khoản chat.");
      const peer = state.users.find((u) => u.id === item.recipient?.id);
      if (!peer || !peer.active) throw new MockHttpError(422, "Người nhận nhắc không còn hoạt động.");
      const due = mockDeadlineDate(item.due);
      let when = "hạn hôm nay";
      if (due && due.getTime() < Date.now()) {
        when = item.daysLeft !== null && item.daysLeft < 0 ? `đã quá hạn ${Math.abs(item.daysLeft)} ngày` : "đã quá hạn trong hôm nay";
      } else if (item.daysLeft !== null && item.daysLeft > 0) {
        when = `còn ${item.daysLeft} ngày`;
      }
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const msg: ChatMessage = {
        id: `chat-mock-${(++chatSeq).toString(36)}${Date.now().toString(36).slice(-3)}`,
        senderId: me.id, recipientId: peer.id, attachmentId: "", attachment: null,
        body: `[Nhắc hạn] Lô ${id} · ${item.title} — ${when} (hạn ${item.due || "—"}). Vui lòng kiểm tra và cập nhật tiến độ.`,
        createdAt: `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`,
        createdEpoch: now.getTime(), readAt: "", mine: true,
      };
      mockChatMessages.push(msg);
      const result: DeadlineReminderResult = {
        ok: true, shipmentId: id, key: item.key, title: item.title, due: item.due, daysLeft: item.daysLeft,
        recipient: mockChatUser(peer), message: msg.body, chatMessageId: msg.id,
      };
      return result as T;
    }
    if (root === "chat" && id === "attachments" && !action) {
      const input = bodyOf<{ mockUpload?: boolean; name?: string; size?: number; contentType?: string; text?: string }>(body);
      if (!input.mockUpload) throw new MockHttpError(400, "Thiếu tệp.");
      const att: ChatAttachment = {
        id: `catt-mock-${(++chatAttachSeq).toString(36)}`,
        name: (input.name || "tep-dinh-kem").slice(0, 255),
        contentType: input.contentType || "application/octet-stream",
        size: Number(input.size) || 0,
        createdAt: todayStr(),
      };
      mockChatAttachments.set(att.id, att);
      return att as T;
    }
    if (root === "chat" && id === "messages" && !action) {
      const me = mockChatMe();
      const input = bodyOf<ChatSendInput>(body);
      const toUserId = (input.toUserId || "").trim();
      const content = mockChatContent(input);
      if (!toUserId) throw new MockHttpError(422, "Thiếu người nhận.");
      if (toUserId === me.id) throw new MockHttpError(400, "Không thể nhắn tin cho chính mình.");
      if (!state.users.some((u) => u.id === toUserId && u.active)) throw new MockHttpError(404, "Không tìm thấy người dùng nhận tin nhắn.");
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const msg: ChatMessage = {
        id: `chat-mock-${(++chatSeq).toString(36)}${Date.now().toString(36).slice(-3)}`,
        senderId: me.id, recipientId: toUserId, body: content.text,
        attachmentId: content.attachmentId, attachment: content.attachment,
        createdAt: `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`,
        createdEpoch: now.getTime(), readAt: "", mine: true,
      };
      mockChatMessages.push(msg);
      return msg as T;
    }
    if (root === "chat" && id === "read" && !action) {
      const me = mockChatMe();
      const input = bodyOf<{ userId?: string }>(body);
      const peerId = (input.userId || "").trim();
      if (!peerId) throw new MockHttpError(422, "Thiếu userId.");
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const stamp = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
      let updated = 0;
      for (const m of mockChatMessages) {
        if (m.senderId === peerId && m.recipientId === me.id && !m.readAt) {
          m.readAt = stamp;
          updated += 1;
        }
      }
      return { updated } as T;
    }
    if (root === "chat" && id === "groups" && !action) {
      const me = mockChatMe();
      const input = bodyOf<{ name?: string; memberIds?: string[] }>(body);
      const name = (input.name || "").trim();
      if (!name) throw new MockHttpError(422, "Tên nhóm không được để trống.");
      const memberIds = [me.id, ...(input.memberIds || []).map((x) => String(x || "").trim()).filter(Boolean)];
      const unique = Array.from(new Set(memberIds));
      if (unique.length < 2) throw new MockHttpError(422, "Nhóm cần ít nhất 2 thành viên (bạn và ít nhất 1 đồng nghiệp).");
      if (!unique.every((id) => state.users.some((u) => u.id === id && u.active))) throw new MockHttpError(404, "Một số người dùng không tồn tại hoặc đã bị khoá.");
      const base: MockGroupBase = {
        id: `grp-mock-${(++chatGroupSeq).toString(36)}${Date.now().toString(36).slice(-3)}`,
        name, createdBy: me.id, createdAt: todayStr(), memberIds: unique,
      };
      mockChatGroupsBase.push(base);
      for (const uid of unique) mockChatGroupRead.set(`${base.id}:${uid}`, Date.now());
      return mockGroupOut(base, me) as T;
    }
    if (root === "chat" && id === "groups" && action && subId === "messages") {
      const me = mockChatMe();
      const base = mockChatGroupsBase.find((g) => g.id === action);
      if (!base) throw new MockHttpError(404, "Không tìm thấy nhóm chat.");
      if (!base.memberIds.includes(me.id)) throw new MockHttpError(403, "Bạn không phải thành viên của nhóm chat này.");
      const content = mockChatContent(bodyOf<ChatGroupMessageInput>(body));
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const msg: ChatGroupMessage = {
        id: `gmsg-mock-${(++chatGroupMsgSeq).toString(36)}${Date.now().toString(36).slice(-3)}`,
        groupId: base.id, senderId: me.id, senderName: me.name, body: content.text,
        attachmentId: content.attachmentId, attachment: content.attachment,
        createdAt: `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`,
        createdEpoch: now.getTime(), mine: true,
      };
      mockChatGroupMessages.push(msg);
      return msg as T;
    }
    if (root === "chat" && id === "groups" && action && subId === "read") {
      const me = mockChatMe();
      const base = mockChatGroupsBase.find((g) => g.id === action);
      if (!base) throw new MockHttpError(404, "Không tìm thấy nhóm chat.");
      if (!base.memberIds.includes(me.id)) throw new MockHttpError(403, "Bạn không phải thành viên của nhóm chat này.");
      const old = mockChatGroupRead.get(`${base.id}:${me.id}`) || 0;
      const msgs = mockChatGroupMessages.filter((m) => m.groupId === base.id);
      const updated = msgs.filter((m) => m.senderId !== me.id && m.createdEpoch > old).length;
      mockChatGroupRead.set(`${base.id}:${me.id}`, Date.now());
      return { updated } as T;
    }
    if (root === "knowledge" && id === "ask" && !action) {
      const input = bodyOf<{ question?: string; topK?: number; lang?: string }>(body);
      const q = (input.question || "").trim();
      if (q.length < 2 || q.length > 500) throw new MockHttpError(422, "Câu hỏi phải từ 2 đến 500 ký tự.");
      const topK = Math.min(8, Math.max(1, Number(input.topK) || 4));
      const lang = input.lang === "en" ? "en" : "vi";
      return mockRagAsk(q, topK, lang) as T;
    }
    if (root === "auth" && id === "login" && !action) {
      const input = bodyOf<{ username?: string; password?: string }>(body);
      const key = (input.username || "").trim().toLowerCase();
      const p = input.password || "";
      const alias =
        key === "staff" || key === "user@tunforwarder.dev"
          ? "user"
          : key === "admin@tunforwarder.dev"
            ? "admin"
            : key;
      const found = state.users.find((u) => u.username.toLowerCase() === alias || u.email.toLowerCase() === key);
      if (!found || !found.active || found.password !== p) throw new MockHttpError(401, "Sai tài khoản hoặc mật khẩu.");
      found.lastLoginAt = nowStamp();
      return {
        token: `dev-${found.id}`,
        user: { name: found.name, email: found.email, role: found.role, mode: "dev" },
      } as T;
    }
    if (root === "users" && !id) {
      const input = bodyOf<UserCreateInput>(body);
      requireMockAdmin();
      const username = (input.username || "").trim().toLowerCase();
      const email = (input.email || "").trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username)) throw new MockHttpError(422, "Tên đăng nhập 3–40 ký tự, bắt đầu bằng chữ/số; chỉ gồm chữ, số, dấu . _ -");
      if ((input.name || "").trim().length < 2) throw new MockHttpError(422, "Họ tên phải có ít nhất 2 ký tự");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new MockHttpError(422, "Email không hợp lệ");
      if ((input.password || "").length < 6) throw new MockHttpError(422, "Mật khẩu phải có ít nhất 6 ký tự");
      if (input.role !== "admin" && input.role !== "staff") throw new MockHttpError(422, "Vai trò không hợp lệ");
      if (state.users.some((u) => u.username.toLowerCase() === username)) throw new MockHttpError(409, `Tên đăng nhập '${username}' đã tồn tại.`);
      if (state.users.some((u) => u.email.toLowerCase() === email)) throw new MockHttpError(409, `Email '${email}' đã được sử dụng.`);
      const employeeCode = (input.employeeCode || "").trim();
      const department = (input.department || "").trim();
      if (employeeCode && state.users.some((u) => (u.employeeCode || "").toLowerCase() === employeeCode.toLowerCase())) {
        throw new MockHttpError(409, `Mã số nhân viên '${employeeCode}' đã tồn tại.`);
      }
      const user: AdminUser & { password: string } = {
        id: `usr-${(100 + (++seq)).toString(36)}${Date.now().toString(36).slice(-3)}`,
        username,
        name: (input.name || "").trim(),
        email,
        employeeCode,
        department,
        opsIds: (input.opsIds || []).map((id) => id.trim()).filter((id, idx, arr) => id && arr.indexOf(id) === idx),
        role: input.role,
        active: input.active !== false,
        createdAt: todayStr(),
        updatedAt: todayStr(),
        lastLoginAt: "",
        password: input.password,
      };
      state.users = [...state.users, user];
      return userOut(user) as T;
    }
    if (root === "rate-cards" && !id) {
      const input = bodyOf<RateCardInput>(body);
      if (!input.mode || !input.mode.trim()) throw new MockHttpError(422, "Chế độ (mode) không được để trống.");
      const card: RateCard = { id: `rc-${(++seq).toString(36)}${Date.now().toString(36).slice(-2)}`, ...input, mode: input.mode.trim() };
      state.rateCards = [...state.rateCards, card];
      return card as T;
    }
    if (root === "debit-notes" && !id) {
      const input = bodyOf<DebitNoteInput>(body);
      if (!input.code || input.code.trim().length < 2) throw new MockHttpError(422, "Mã Debit Note phải có ít nhất 2 ký tự.");
      if (!input.items || input.items.length === 0) throw new MockHttpError(422, "Cần ít nhất 1 dòng phí.");
      const computed = computeDebitItems(input.items);
      const seqNo = 900 + state.debitNotes.length + 1 + seq;
      const newId = `DN-2026-${String(seqNo).padStart(4, "0")}`;
      const note: DebitNote = {
        id: newId,
        code: input.code.trim(),
        vendor: input.vendor.trim(),
        shipment: (input.shipment || "").trim(),
        submittedDate: (input.submittedDate || "").trim() || todayStr(),
        billedAmountM: computed.billed,
        aiVerifiedAmountM: computed.verified,
        discrepancyM: computed.discrepancy,
        status: "pending_audit",
        items: computed.items.map((it) => ({
          feeCode: it.feeCode,
          desc: it.desc,
          unit: it.unit,
          qty: it.qty,
          contractRateM: it.contractRateM,
          billedRateM: it.billedRateM,
          issue: it.issue,
          severity: it.qty * (it.billedRateM - it.contractRateM) >= 10 ? "high" : it.qty * (it.billedRateM - it.contractRateM) > 0 ? "medium" : "low",
          diffM: Math.round(it.qty * (it.billedRateM - it.contractRateM) * 100) / 100,
        })),
      };
      state.debitNotes.unshift(note);
      return note as T;
    }
    if (root === "debit-notes" && id && action === "reconcile") {
      const note = state.debitNotes.find((n) => n.id === id);
      if (!note) notFound(method, path);
      const already = note.status === "audited";
      note.status = "audited";
      const result: DebitNoteReconcileResult = {
        note,
        message: already
          ? `${note.code} đã được đối soát trước đó.`
          : `Đã đối soát ${note.code} — phát hiện chênh lệch ${note.discrepancyM.toLocaleString("vi-VN")} Tr cần điều chỉnh.`,
      };
      return result as T;
    }
    if (root === "workflows" && id && action === "run") {
      const wf = state.workflows.find((w) => w.id === id);
      if (!wf) notFound(method, path);
      wf.runsToday += 1;
      const stepsDef = wf.steps && wf.steps.length ? wf.steps : [{ action: "log_history" }, { action: "create_task" }, { action: "notify" }];
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const stamp = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
      const steps = stepsDef.map((step, i) => ({
        index: i + 1,
        action: step.action,
        status: "success",
        message: `Đã thực thi ${step.action} (mock)`,
        detail: {},
        durationMs: 3 + i,
      }));
      const logs = steps.map(
        (st) => `[${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}] Bước ${st.index} (${st.action}) — success: ${st.message}`,
      );
      const run: WorkflowRunDetail = {
        id: `wfr-mock-${(++seq).toString(36)}${Date.now().toString(36).slice(-4)}`,
        workflowId: wf.id,
        workflowName: wf.name,
        triggerEvent: "manual",
        entityType: "shipment",
        entityId: "SHP-261204",
        status: "success",
        triggeredBy: "Demo (mock)",
        startedAt: stamp,
        finishedAt: stamp,
        durationMs: 12,
        steps,
        logs,
        summary: `${steps.length} bước: ${steps.length} thành công, 0 bỏ qua, 0 lỗi`,
      };
      state.workflowRuns.unshift(run);
      const result: WorkflowRunResult = {
        workflow: { ...wf, event: wf.event || "manual", steps: wf.steps || [] },
        message: `Đã chạy thử "${wf.name}" — ${wf.runsToday} lượt hôm nay (thực thi ${steps.length} bước, trạng thái success) (mock).`,
        run,
      };
      return result as T;
    }
    if (root === "shipments" && id && action === "payments") {
      const ship = state.shipments.find((s) => s.id === id);
      if (!ship) notFound(method, path);
      const input = bodyOf<PaymentInput>(body);
      const payment: Payment = {
        id: `pay-${(++seq).toString(36)}${Date.now().toString(36).slice(-3)}`,
        date: input.date?.trim() || todayStr(),
        amount: Number(input.amount) || 0,
        method: (input.method || "").trim(),
        ref: (input.ref || "").trim(),
      };
      ship.payments = [...(ship.payments ?? []), payment];
      ship.paidAmount = ship.payments.reduce((sum, p) => sum + p.amount, 0);
      ship.updatedAt = todayStr();
      addHistory(id, "Ghi nhận thanh toán", { paymentId: payment.id, amount: payment.amount, method: payment.method, paidAmount: ship.paidAmount });
      return payment as T;
    }
    if (root === "shipments" && id && action === "tasks") {
      if (!state.shipments.some((s) => s.id === id)) notFound(method, path);
      const input = bodyOf<ShipmentTaskInput>(body);
      if (!input.title || !input.title.trim()) throw new MockHttpError(422, "Tiêu đề công việc không được để trống.");
      const task: ShipmentTask = {
        id: `tk-${(++seq).toString(36)}`,
        shipmentId: id,
        title: input.title.trim(),
        assignee: (input.assignee ?? "").trim(),
        due: (input.due ?? "").trim(),
        done: false,
        createdAt: nowStamp(),
        createdBy: "Người dùng mô phỏng",
      };
      state.tasks[id] = [...(state.tasks[id] ?? []), task];
      addHistory(id, "Thêm công việc", { taskId: task.id, title: task.title });
      return task as T;
    }
    if (root === "shipments" && id && action === "approvals") {
      if (!state.shipments.some((s) => s.id === id)) notFound(method, path);
      const input = bodyOf<ApprovalInput>(body);
      if (!input.title || !input.title.trim()) throw new MockHttpError(422, "Tiêu đề yêu cầu duyệt không được để trống.");
      const approval: Approval = {
        id: `ap-${(++seq).toString(36)}`,
        shipmentId: id,
        title: input.title.trim(),
        level: Number(input.level) || 1,
        status: "pending",
        requestedBy: "Người dùng mô phỏng",
        note: (input.note ?? "").trim(),
        createdAt: nowStamp(),
        decidedBy: "",
        decidedAt: "",
        decisionNote: "",
        approvedLevel: 0,
        decisions: [],
      };
      state.approvals[id] = [...(state.approvals[id] ?? []), approval];
      addHistory(id, "Yêu cầu duyệt", { approvalId: approval.id, title: approval.title });
      const ship = state.shipments.find((s) => s.id === id);
      addNotification("Yêu cầu duyệt mới", `${ship?.customer ?? id} — ${approval.title} (cần ${approval.level} cấp)`, "approval", "admin");
      return approval as T;
    }
    if (root === "shipments" && id && action === "documents" && !subId) {
      if (!state.shipments.some((s) => s.id === id)) notFound(method, path);
      const up = bodyOf<{ mockUpload?: boolean; name?: string; size?: number; contentType?: string; text?: string }>(body);
      const docId = `doc-${(++seq).toString(36)}${Date.now().toString(36).slice(-3)}`;
      const name = up.name || "tai-lieu";
      const contentType = up.contentType || "application/octet-stream";
      const ocrRes = mockOcr(name, contentType, up.text || "");
      const doc: ShipmentDocument = {
        id: docId,
        shipmentId: id,
        name,
        kind: kindFor(name),
        size: Number(up.size) || 0,
        contentType,
        uploadedAt: nowStamp(),
        uploadedBy: "Người dùng mô phỏng",
        downloadUrl: `/shipments/${id}/documents/${docId}/download`,
        presignedUrl: null,
        ocrStatus: "done",
        ocrConfidence: ocrRes.confidence,
        ocrFields: ocrRes.fields,
        ocrProvider: "mock",
      };
      state.documents[id] = [doc, ...(state.documents[id] ?? [])];
      addHistory(id, "Tải lên tài liệu", { documentId: docId, name, size: doc.size, ocrConfidence: doc.ocrConfidence });
      return doc as T;
    }
    if (root === "shipments" && id && action === "documents" && subId && subAction === "ocr") {
      if (!state.shipments.some((s) => s.id === id)) notFound(method, path);
      const list = state.documents[id] ?? [];
      const doc = list.find((d) => d.id === subId);
      if (!doc) notFound(method, path);
      const ocrRes = mockOcr(doc.name, doc.contentType, "");
      doc.ocrStatus = "done";
      doc.ocrConfidence = ocrRes.confidence;
      doc.ocrFields = ocrRes.fields;
      doc.ocrProvider = "mock";
      state.documents[id] = list;
      addHistory(id, "Chạy OCR tài liệu", { documentId: doc.id, confidence: doc.ocrConfidence });
      return doc as T;
    }
    if (root === "shipments" && id && action === "restore") {
      const ship = state.shipments.find((s) => s.id === id);
      if (!ship) notFound(method, path);
      if (!ship.deletedAt) throw new MockHttpError(409, "Lô hàng không nằm trong thùng rác.");
      ship.deletedAt = null;
      ship.updatedAt = todayStr();
      addHistory(id, "Khôi phục lô hàng", { customer: ship.customer });
      return ship as T;
    }
    if (root === "contacts" && id && action === "restore") {
      const contact = state.contacts.find((c) => c.id === id);
      if (!contact) notFound(method, path);
      if (!contact.deletedAt) throw new MockHttpError(409, "Liên hệ không nằm trong thùng rác.");
      contact.deletedAt = null;
      contact.updatedAt = todayStr();
      return contact as T;
    }
    notFound(method, path);
  }

  if (method === "PATCH") {
    if (root === "shipments" && id && action === "tasks" && subId) {
      if (!state.shipments.some((s) => s.id === id)) notFound(method, path);
      const list = state.tasks[id] ?? [];
      const idx = list.findIndex((t) => t.id === subId);
      if (idx < 0) notFound(method, path);
      const patch = bodyOf<Partial<ShipmentTaskInput> & { done?: boolean }>(body);
      const wasDone = list[idx].done;
      const updated: ShipmentTask = {
        ...list[idx],
        title: patch.title !== undefined ? patch.title.trim() : list[idx].title,
        assignee: patch.assignee !== undefined ? patch.assignee.trim() : list[idx].assignee,
        due: patch.due !== undefined ? patch.due.trim() : list[idx].due,
        done: patch.done !== undefined ? Boolean(patch.done) : list[idx].done,
      };
      list[idx] = updated;
      state.tasks[id] = list;
      const action = patch.done !== undefined && updated.done !== wasDone ? (updated.done ? "Hoàn thành công việc" : "Mở lại công việc") : "Cập nhật công việc";
      addHistory(id, action, { taskId: updated.id, done: updated.done });
      return updated as T;
    }
    if (root === "shipments" && id && action === "approvals" && subId) {
      if (!state.shipments.some((s) => s.id === id)) notFound(method, path);
      const list = state.approvals[id] ?? [];
      const idx = list.findIndex((a) => a.id === subId);
      if (idx < 0) notFound(method, path);
      if (list[idx].status !== "pending") throw new MockHttpError(409, "Yêu cầu này đã được xử lý.");
      const patch = bodyOf<{ status: string; decisionNote?: string }>(body);
      const cur = list[idx];
      const at = nowStamp();
      const note = (patch.decisionNote ?? (patch.status === "withdrawn" ? "Thu hồi yêu cầu." : "")).trim();
      const role = currentDevRole();
      let nextStatus = cur.status;
      let approvedLevel = cur.approvedLevel ?? 0;
      const decisions = [...(cur.decisions ?? [])];
      const ship = state.shipments.find((s) => s.id === id);
      const customer = ship?.customer ?? id;
      if (patch.status === "withdrawn") {
        nextStatus = "withdrawn";
        decisions.push({ level: approvedLevel + 1, by: "Người dùng mô phỏng", at, status: "withdrawn", note });
        addNotification("Yêu cầu duyệt đã thu hồi", `${customer} — ${cur.title} (thu hồi)`, "approval", "admin");
      } else if (patch.status === "rejected") {
        if (role !== "admin") throw new MockHttpError(403, "Chỉ Quản trị (admin) được duyệt/từ chối yêu cầu.");
        nextStatus = "rejected";
        decisions.push({ level: approvedLevel + 1, by: "Người dùng mô phỏng", at, status: "rejected", note });
        addNotification("Yêu cầu duyệt bị từ chối", `${customer} — ${cur.title} (từ chối ở cấp ${approvedLevel + 1}/${cur.level})`, "approval", "all");
      } else {
        if (role !== "admin") throw new MockHttpError(403, "Chỉ Quản trị (admin) được duyệt/từ chối yêu cầu.");
        approvedLevel = Math.min(cur.level, approvedLevel + 1);
        decisions.push({ level: approvedLevel, by: "Người dùng mô phỏng", at, status: "approved", note });
        if (approvedLevel >= cur.level) {
          nextStatus = "approved";
          addNotification("Yêu cầu đã được duyệt", `${customer} — ${cur.title} (đã duyệt đủ ${cur.level} cấp)`, "approval", "all");
        } else {
          addNotification(`Đã duyệt cấp ${approvedLevel}/${cur.level}`, `${customer} — ${cur.title} (chờ duyệt cấp ${approvedLevel + 1}/${cur.level})`, "approval", "admin");
        }
      }
      const updated: Approval = { ...cur, status: nextStatus, approvedLevel, decisions, decidedBy: "Người dùng mô phỏng", decidedAt: at, decisionNote: note };
      list[idx] = updated;
      state.approvals[id] = list;
      addHistory(
        id,
        patch.status === "approved" ? "Duyệt yêu cầu" : patch.status === "rejected" ? "Từ chối yêu cầu" : "Thu hồi yêu cầu duyệt",
        { approvalId: updated.id, status: updated.status, approvedLevel: updated.approvedLevel, requiredLevels: updated.level },
      );
      return updated as T;
    }
    if (root === "users" && id) {
      requireMockAdmin();
      const idx = state.users.findIndex((u) => u.id === id);
      if (idx < 0) notFound(method, path);
      const patch = bodyOf<UserUpdateInput>(body);
      const cur = { ...state.users[idx] };
      if (patch.email !== undefined) {
        const email = patch.email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new MockHttpError(422, "Email không hợp lệ");
        if (state.users.some((u) => u.id !== id && u.email.toLowerCase() === email)) throw new MockHttpError(409, `Email '${email}' đã được sử dụng.`);
        cur.email = email;
      }
      if (patch.name !== undefined) {
        if (patch.name.trim().length < 2) throw new MockHttpError(422, "Họ tên phải có ít nhất 2 ký tự");
        cur.name = patch.name.trim();
      }
      if (patch.employeeCode !== undefined) {
        const code = patch.employeeCode.trim();
        if (code && state.users.some((u) => u.id !== id && (u.employeeCode || "").toLowerCase() === code.toLowerCase())) {
          throw new MockHttpError(409, `Mã số nhân viên '${code}' đã tồn tại.`);
        }
        cur.employeeCode = code;
      }
      if (patch.department !== undefined) {
        cur.department = patch.department.trim();
      }
      if (patch.opsIds !== undefined) {
        cur.opsIds = patch.opsIds.map((id) => id.trim()).filter((id, idx, arr) => id && arr.indexOf(id) === idx);
      }
      if (patch.password !== undefined) {
        if (patch.password.length < 6) throw new MockHttpError(422, "Mật khẩu phải có ít nhất 6 ký tự");
        cur.password = patch.password;
      }
      const newRole = patch.role !== undefined ? patch.role : cur.role;
      const newActive = patch.active !== undefined ? patch.active : cur.active;
      if (cur.role === "admin" && cur.active && (newRole !== "admin" || !newActive)) {
        const others = state.users.filter((u) => u.id !== id && u.role === "admin" && u.active).length;
        if (others === 0) throw new MockHttpError(409, "Phải còn ít nhất một Quản trị đang hoạt động.");
      }
      cur.role = newRole;
      cur.active = newActive;
      cur.updatedAt = todayStr();
      state.users[idx] = cur;
      return userOut(cur) as T;
    }
    if (root === "rate-cards" && id) {
      const idx = state.rateCards.findIndex((c) => c.id === id);
      if (idx < 0) notFound(method, path);
      const patch = bodyOf<Partial<RateCardInput>>(body);
      state.rateCards[idx] = { ...state.rateCards[idx], ...patch };
      return state.rateCards[idx] as T;
    }
    if (root === "debit-notes" && id) {
      const idx = state.debitNotes.findIndex((n) => n.id === id);
      if (idx < 0) notFound(method, path);
      const patch = bodyOf<DebitNoteUpdateInput>(body);
      const cur = state.debitNotes[idx];
      const updated = { ...cur };
      if (patch.code !== undefined) updated.code = patch.code.trim();
      if (patch.vendor !== undefined) updated.vendor = patch.vendor.trim();
      if (patch.shipment !== undefined) updated.shipment = patch.shipment.trim();
      if (patch.submittedDate !== undefined && patch.submittedDate.trim()) updated.submittedDate = patch.submittedDate.trim();
      if (patch.items !== undefined) {
        const computed = computeDebitItems(patch.items);
        updated.items = computed.items.map((it) => ({
          feeCode: it.feeCode,
          desc: it.desc,
          unit: it.unit,
          qty: it.qty,
          contractRateM: it.contractRateM,
          billedRateM: it.billedRateM,
          issue: it.issue,
          severity: it.qty * (it.billedRateM - it.contractRateM) >= 10 ? "high" : it.qty * (it.billedRateM - it.contractRateM) > 0 ? "medium" : "low",
          diffM: Math.round(it.qty * (it.billedRateM - it.contractRateM) * 100) / 100,
        }));
        updated.billedAmountM = computed.billed;
        updated.aiVerifiedAmountM = computed.verified;
        updated.discrepancyM = computed.discrepancy;
        updated.status = "pending_audit";
      }
      state.debitNotes[idx] = updated;
      return updated as T;
    }
    if (root === "notifications" && id) {
      const role = currentDevRole();
      const notif = state.notifications.find((n) => n.id === id && (n.role === "all" || n.role === role));
      if (!notif) notFound(method, path);
      const patch = bodyOf<{ read: boolean }>(body);
      notif.read = Boolean(patch.read);
      return notif as T;
    }
    if (root === "shipments" && id && !action) {
      const idx = state.shipments.findIndex((s) => s.id === id);
      if (idx < 0) notFound(method, path);
      const patch = bodyOf<Partial<ShipmentInput>>(body);
      const updated: Shipment = { ...state.shipments[idx], ...patch, updatedAt: todayStr() };
      state.shipments[idx] = updated;
      return updated as T;
    }
    if (root === "cutoffs" && id) {
      const idx = state.cutoffs.findIndex((c) => c.id === id);
      if (idx < 0) notFound(method, path);
      const patch = bodyOf<{ docsUpdated?: boolean; cfsDone?: boolean; siDone?: boolean }>(body);
      const cur = state.cutoffs[idx];
      const nextCfs = patch.cfsDone !== undefined ? Boolean(patch.cfsDone) : patch.docsUpdated !== undefined ? Boolean(patch.docsUpdated) : Boolean(cur.cfsDone ?? cur.docsUpdated);
      const nextSi = patch.siDone !== undefined ? Boolean(patch.siDone) : patch.docsUpdated !== undefined ? Boolean(patch.docsUpdated) : Boolean(cur.siDone ?? cur.docsUpdated);
      state.cutoffs[idx] = { ...cur, cfsDone: nextCfs, siDone: nextSi, docsUpdated: nextCfs && nextSi };
      return state.cutoffs[idx] as T;
    }
    if (root === "contacts" && id) {
      const idx = state.contacts.findIndex((c) => c.id === id && !c.deletedAt);
      if (idx < 0) notFound(method, path);
      const patch = bodyOf<Partial<ContactInput>>(body);
      const updated: Contact = { ...state.contacts[idx], ...patch, updatedAt: todayStr() };
      state.contacts[idx] = updated;
      return updated as T;
    }
    if (root === "claims" && id) {
      const idx = state.claims.findIndex((c) => c.id === id);
      if (idx < 0) notFound(method, path);
      const patch = bodyOf<{ status: string }>(body);
      state.claims[idx] = { ...state.claims[idx], status: patch.status };
      return state.claims[idx] as T;
    }
    if (root === "workflows" && id) {
      const idx = state.workflows.findIndex((w) => w.id === id);
      if (idx < 0) notFound(method, path);
      const patch = bodyOf<{ active: boolean }>(body);
      state.workflows[idx] = { ...state.workflows[idx], active: Boolean(patch.active) };
      return state.workflows[idx] as T;
    }
    notFound(method, path);
  }

  if (method === "DELETE") {
    if (root === "users" && id) {
      requireMockAdmin();
      const idx = state.users.findIndex((u) => u.id === id);
      if (idx < 0) notFound(method, path);
      const target = state.users[idx];
      if (target.role === "admin" && target.active && state.users.filter((u) => u.id !== id && u.role === "admin" && u.active).length === 0) {
        throw new MockHttpError(409, "Phải còn ít nhất một Quản trị đang hoạt động.");
      }
      state.users.splice(idx, 1);
      return undefined as T;
    }
    if (root === "rate-cards" && id) {
      const idx = state.rateCards.findIndex((c) => c.id === id);
      if (idx < 0) notFound(method, path);
      state.rateCards.splice(idx, 1);
      return undefined as T;
    }
    if (root === "debit-notes" && id) {
      const idx = state.debitNotes.findIndex((n) => n.id === id);
      if (idx < 0) notFound(method, path);
      state.debitNotes.splice(idx, 1);
      return undefined as T;
    }
    if (root === "shipments" && id && action === "tasks" && subId) {
      const list = state.tasks[id] ?? [];
      const idx = list.findIndex((t) => t.id === subId);
      if (idx < 0) notFound(method, path);
      const [removed] = list.splice(idx, 1);
      state.tasks[id] = list;
      addHistory(id, "Xoá công việc", { taskId: removed.id, title: removed.title });
      return undefined as T;
    }
    if (root === "shipments" && id && action === "documents" && subId) {
      const list = state.documents[id] ?? [];
      const idx = list.findIndex((d) => d.id === subId);
      if (idx < 0) notFound(method, path);
      const [removed] = list.splice(idx, 1);
      state.documents[id] = list;
      addHistory(id, "Xoá tài liệu", { documentId: removed.id, name: removed.name });
      return undefined as T;
    }
    if (root === "shipments" && id && !action) {
      const ship = state.shipments.find((s) => s.id === id && !s.deletedAt);
      if (!ship) notFound(method, path);
      ship.deletedAt = nowStamp();
      ship.updatedAt = todayStr();
      addHistory(id, "Xoá lô hàng", { customer: ship.customer, softDelete: true, deletedAt: ship.deletedAt });
      return undefined as T;
    }
    if (root === "contacts" && id) {
      const contact = state.contacts.find((c) => c.id === id && !c.deletedAt);
      if (!contact) notFound(method, path);
      contact.deletedAt = nowStamp();
      contact.updatedAt = todayStr();
      return undefined as T;
    }
    notFound(method, path);
  }

  notFound(method, path);
}


export async function mockDownload(path: string): Promise<{ content: string; filename: string; contentType: string }> {
  await delay(80);
  if (path.startsWith("/contacts/export")) {
    const header = ["id", "name", "group", "contactName", "title", "phone", "email", "zalo", "address", "tags", "notes", "relatedShipments", "updatedAt"];
    const esc = (v: unknown) => {
      const str = String(v ?? "");
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const lines = [header.join(",")];
    for (const c of state.contacts.filter((x) => !x.deletedAt)) {
      lines.push([c.id, c.name, c.group, c.contactName, c.title, c.phone, c.email, c.zalo, c.address, (c.tags || []).join(";"), c.notes, (c.relatedShipments || []).join(";"), c.updatedAt].map(esc).join(","));
    }
    return { content: "\ufeff" + lines.join("\r\n"), filename: "contacts.csv", contentType: "text/csv; charset=utf-8" };
  }
  if (path.startsWith("/chat/attachments/")) {
    const id = path.slice("/chat/attachments/".length);
    const att = mockChatAttachments.get(id);
    return {
      content: att ? `Tệp mô phỏng (mock) ${att.name}` : "Tệp chat mô phỏng (mock)",
      filename: att?.name || "chat-attachment.txt",
      contentType: att?.contentType || "text/plain",
    };
  }
  return { content: `Tệp mô phỏng (mock) cho ${path}`, filename: "mock-file.txt", contentType: "text/plain" };
}
