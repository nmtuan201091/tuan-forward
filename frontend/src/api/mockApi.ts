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
  mockOperations,
  mockQueue,
  mockRisks,
  mockShipments,
  mockStages,
  mockTasksByShip,
  mockVisionFeeds,
  mockWorkflows,
} from "../data/mockData";
import type {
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
  Payment,
  PaymentInput,
  QueueShipment,
  Risk,
  Shipment,
  ShipmentDocument,
  ShipmentInput,
  ShipmentTask,
  ShipmentTaskInput,
  VisionFeed,
  Workflow,
  WorkflowRunResult,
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
  visionFeeds: structuredClone(mockVisionFeeds) as VisionFeed[],
  stages: structuredClone(mockStages) as { id: string; label: string }[],
  risks: structuredClone(mockRisks) as Risk[],
  tasks: structuredClone(mockTasksByShip) as Record<string, ShipmentTask[]>,
  approvals: structuredClone(mockApprovalsByShip) as Record<string, Approval[]>,
  documents: structuredClone(mockDocumentsByShip) as Record<string, ShipmentDocument[]>,
  history: structuredClone(mockHistoryByShip) as Record<string, AuditLog[]>,
};

let seq = 0;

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

export async function mockRequest<T>(method: string, path: string, body?: unknown): Promise<T> {
  await delay();
  const [pathname, queryString = ""] = path.split("?");
  const params = new URLSearchParams(queryString);
  const clean = pathname.replace(/\/+$/, "");
  const seg = clean.split("/").filter(Boolean);
  const [root, id, action, subId] = seg;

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
    if (root === "cutoffs") return state.cutoffs as T;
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
    if (root === "contacts") return state.contacts.filter((c) => !c.deletedAt) as T;
    if (root === "carriers") return state.carriers as T;
    if (root === "claims") return state.claims as T;
    if (root === "debit-notes") return state.debitNotes as T;
    if (root === "workflows") return state.workflows as T;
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
    if (root === "contacts" && !action) {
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
      const result: WorkflowRunResult = {
        workflow: wf,
        message: `Đã chạy thử "${wf.name}" — ${wf.runsToday} lượt hôm nay (mô phỏng, chưa gửi thật).`,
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
      };
      state.approvals[id] = [...(state.approvals[id] ?? []), approval];
      addHistory(id, "Yêu cầu duyệt", { approvalId: approval.id, title: approval.title });
      return approval as T;
    }
    if (root === "shipments" && id && action === "documents") {
      if (!state.shipments.some((s) => s.id === id)) notFound(method, path);
      const up = bodyOf<{ mockUpload?: boolean; name?: string; size?: number; contentType?: string }>(body);
      const docId = `doc-${(++seq).toString(36)}${Date.now().toString(36).slice(-3)}`;
      const name = up.name || "tai-lieu";
      const doc: ShipmentDocument = {
        id: docId,
        shipmentId: id,
        name,
        kind: kindFor(name),
        size: Number(up.size) || 0,
        contentType: up.contentType || "application/octet-stream",
        uploadedAt: nowStamp(),
        uploadedBy: "Người dùng mô phỏng",
        downloadUrl: `/shipments/${id}/documents/${docId}/download`,
        presignedUrl: null,
      };
      state.documents[id] = [doc, ...(state.documents[id] ?? [])];
      addHistory(id, "Tải lên tài liệu", { documentId: docId, name, size: doc.size });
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
      const updated: Approval = {
        ...list[idx],
        status: patch.status,
        decidedBy: "Người dùng mô phỏng",
        decidedAt: nowStamp(),
        decisionNote: (patch.decisionNote ?? (patch.status === "withdrawn" ? "Thu hồi yêu cầu." : "")).trim(),
      };
      list[idx] = updated;
      state.approvals[id] = list;
      addHistory(
        id,
        patch.status === "approved" ? "Duyệt yêu cầu" : patch.status === "rejected" ? "Từ chối yêu cầu" : "Thu hồi yêu cầu duyệt",
        { approvalId: updated.id, status: updated.status },
      );
      return updated as T;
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
      const patch = bodyOf<{ docsUpdated: boolean }>(body);
      state.cutoffs[idx] = { ...state.cutoffs[idx], docsUpdated: Boolean(patch.docsUpdated) };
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
