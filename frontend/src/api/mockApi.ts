// Mock API chạy trong trình duyệt (VITE_USE_MOCK=true, mặc định).
// Cùng đường dẫn với API thật để khi nối backend chỉ cần đổi biến môi trường.

import { mockCutoffs, mockOperations, mockQueue } from "../data/mockData";
import type { CutOffDeadline, Operation, QueueShipment, Risk } from "./types";

const delay = (ms = 140) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class MockNotFoundError extends Error {
  constructor(path: string) {
    super(`Mock API 404: ${path}`);
    this.name = "MockNotFoundError";
  }
}

export async function mockGet<T>(path: string): Promise<T> {
  await delay();
  const clean = path.split("?")[0].replace(/\/+$/, "");
  if (clean === "/operations") return mockOperations as T;
  const m = clean.match(/^\/operations\/([^/]+)(?:\/(cutoffs|queue|risks))?$/);
  if (!m) throw new MockNotFoundError(clean);
  const op = mockOperations.find((o) => o.id === m[1]);
  if (!op) throw new MockNotFoundError(clean);
  if (!m[2]) return op as T;
  if (m[2] === "cutoffs") return mockCutoffs.filter((c) => c.opsId === op.id) as T;
  if (m[2] === "queue") return mockQueue.filter((q) => q.opsId === op.id) as T;
  return op.risks as T;
}

export type MockResponses = {
  operations: Operation[];
  cutoffs: CutOffDeadline[];
  queue: QueueShipment[];
  risks: Risk[];
};
