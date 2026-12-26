import { mockRequest } from "./mockApi";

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

type TokenGetter = () => string | null;
let getAuthToken: TokenGetter | null = null;

/** AuthProvider gọi hàm này để cấp token (dev token hoặc access token OIDC). */
export function setAuthTokenGetter(fn: TokenGetter | null) {
  getAuthToken = fn;
}

async function request<T>(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  if (USE_MOCK) return mockRequest<T>(method, path, body);

  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = getAuthToken?.() ?? null;
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(0, "Không kết nối được tới máy chủ API.");
  }

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { detail?: string | { msg?: string }[]; message?: string };
      if (typeof data.detail === "string") message = data.detail;
      else if (Array.isArray(data.detail)) message = data.detail.map((d) => d.msg || "").filter(Boolean).join("; ") || message;
      else if (data.message) message = data.message;
    } catch {
      // body không phải JSON — giữ message mặc định
    }
    throw new ApiError(res.status, message);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const apiGet = <T>(path: string, signal?: AbortSignal) => request<T>("GET", path, undefined, signal);
export const apiPost = <T>(path: string, body: unknown) => request<T>("POST", path, body);
export const apiPatch = <T>(path: string, body: unknown) => request<T>("PATCH", path, body);
export const apiDelete = <T = void>(path: string) => request<T>("DELETE", path);
export function isMockMode(): boolean {
  return USE_MOCK;
}
