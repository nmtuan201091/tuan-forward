import { mockGet } from "./mockApi";

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");
const USE_MOCK = (import.meta.env.VITE_USE_MOCK ?? "true") !== "false";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/**
 * GET JSON từ backend thật, hoặc mock API khi VITE_USE_MOCK !== "false".
 * Ném ApiError(status, message) để TanStack Query đưa vào trạng thái error.
 */
export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  if (USE_MOCK) return mockGet<T>(path);

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(0, "Không kết nối được tới máy chủ API.");
  }
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const body = (await res.json()) as { detail?: string; message?: string };
      message = body.detail || body.message || message;
    } catch {
      // body không phải JSON — giữ message mặc định
    }
    throw new ApiError(res.status, message);
  }
  return (await res.json()) as T;
}
