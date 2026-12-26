// Mock API chạy trong trình duyệt (VITE_USE_MOCK=true, mặc định) — có state để
// create/update/delete như API thật. Khi nối backend, đặt VITE_USE_MOCK=false.

import {
  mockCarriers,
  mockClaims,
  mockContacts,
  mockCutoffs,
  mockDebitNotes,
  mockOperations,
  mockQueue,
  mockRisks,
  mockShipments,
  mockStages,
  mockVisionFeeds,
  mockWorkflows,
} from "../data/mockData";
import type {
  Carrier,
  Claim,
  Contact,
  ContactInput,
  CutOffDeadline,
  DebitNote,
  DebitNoteReconcileResult,
  Operation,
  QueueShipment,
  Risk,
  Shipment,
  ShipmentInput,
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

export async function mockRequest<T>(method: string, path: string, body?: unknown): Promise<T> {
  await delay();
  const clean = path.split("?")[0].replace(/\/+$/, "");
  const seg = clean.split("/").filter(Boolean);
  const [root, id, action] = seg;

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
      if (!id) return state.shipments as T;
      const ship = state.shipments.find((s) => s.id === id);
      if (!ship) notFound(method, path);
      return ship as T;
    }
    if (root === "contacts") return state.contacts as T;
    if (root === "carriers") return state.carriers as T;
    if (root === "claims") return state.claims as T;
    if (root === "debit-notes") return state.debitNotes as T;
    if (root === "workflows") return state.workflows as T;
    if (root === "vision-feeds") return state.visionFeeds as T;
    if (root === "stages") return state.stages as T;
    notFound(method, path);
  }

  if (method === "POST") {
    if (root === "shipments") {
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
      };
      state.shipments.unshift(ship);
      return ship as T;
    }
    if (root === "contacts") {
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
    notFound(method, path);
  }

  if (method === "PATCH") {
    if (root === "shipments" && id) {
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
      const idx = state.contacts.findIndex((c) => c.id === id);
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
    if (root === "shipments" && id) {
      const idx = state.shipments.findIndex((s) => s.id === id);
      if (idx < 0) notFound(method, path);
      state.shipments.splice(idx, 1);
      return undefined as T;
    }
    if (root === "contacts" && id) {
      const idx = state.contacts.findIndex((c) => c.id === id);
      if (idx < 0) notFound(method, path);
      state.contacts.splice(idx, 1);
      return undefined as T;
    }
    notFound(method, path);
  }

  notFound(method, path);
}
