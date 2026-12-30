import { mockDownload, mockRequest } from "./mockApi";
import { t } from "../lib/i18n";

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

async function request<T>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
  signal?: AbortSignal,
  extraHeaders?: Record<string, string>,
): Promise<T> {
  if (USE_MOCK) return mockRequest<T>(method, path, body);

  const headers: Record<string, string> = { Accept: "application/json", ...(extraHeaders || {}) };
  if (body !== undefined && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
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
    throw new ApiError(0, t("Không kết nối được tới máy chủ API.", "Could not connect to the API server."));
  }

  if (!res.ok) throw await errorFromResponse(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

async function errorFromResponse(res: Response): Promise<ApiError> {
  let message = `HTTP ${res.status}`;
  try {
    const data = (await res.json()) as { detail?: string | { msg?: string }[]; message?: string };
    if (typeof data.detail === "string") message = data.detail;
    else if (Array.isArray(data.detail)) message = data.detail.map((d) => d.msg || "").filter(Boolean).join("; ") || message;
    else if (data.message) message = data.message;
  } catch {
    // body không phải JSON — giữ message mặc định
  }
  return new ApiError(res.status, message);
}

export const apiGet = <T>(path: string, signal?: AbortSignal) => request<T>("GET", path, undefined, signal);
export const apiPost = <T>(path: string, body: unknown, headers?: Record<string, string>) => request<T>("POST", path, body, undefined, headers);
export const apiPatch = <T>(path: string, body: unknown, headers?: Record<string, string>) => request<T>("PATCH", path, body, undefined, headers);
export const apiDelete = <T = void>(path: string) => request<T>("DELETE", path);

/** Upload multipart (FormData có field "file") — dùng cho tài liệu lô hàng. */
export async function apiUpload<T>(path: string, form: FormData): Promise<T> {
  if (USE_MOCK) {
    const file = form.get("file");
    if (!(file instanceof File)) throw new ApiError(400, t("Thiếu tệp.", "Missing file."));
    const textLike = file.type.startsWith("text/") || /\.(txt|csv|md)$/i.test(file.name);
    const text = textLike ? await file.text() : "";
    return mockRequest<T>("POST", path, {
      mockUpload: true,
      name: file.name,
      size: file.size,
      contentType: file.type || "application/octet-stream",
      text,
    });
  }
  const headers: Record<string, string> = { Accept: "application/json" };
  const token = getAuthToken?.() ?? null;
  if (token) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, { method: "POST", headers, body: form });
  } catch {
    throw new ApiError(0, t("Không kết nối được tới máy chủ API.", "Could not connect to the API server."));
  }
  if (!res.ok) throw await errorFromResponse(res);
  return (await res.json()) as T;
}

export interface DownloadedFile {
  blob: Blob;
  filename: string | null;
  contentType: string | null;
}

/** Tải tệp kèm Bearer token; chế độ mock trả blob mô phỏng. */
export async function apiDownload(path: string): Promise<DownloadedFile> {
  if (USE_MOCK) {
    const result = await mockDownload(path);
    return { blob: new Blob([result.content], { type: result.contentType }), filename: result.filename, contentType: result.contentType };
  }
  const headers: Record<string, string> = {};
  const token = getAuthToken?.() ?? null;
  if (token) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, { headers });
  } catch {
    throw new ApiError(0, t("Không kết nối được tới máy chủ API.", "Could not connect to the API server."));
  }
  if (!res.ok) throw await errorFromResponse(res);
  const cd = res.headers.get("content-disposition") ?? "";
  const match = /filename\*=UTF-8''([^;]+)/i.exec(cd) ?? /filename="([^"]+)"/i.exec(cd);
  let filename: string | null = null;
  if (match) {
    try {
      filename = decodeURIComponent(match[1]);
    } catch {
      filename = match[1];
    }
  }
  return { blob: await res.blob(), filename, contentType: res.headers.get("content-type") };
}

export function isMockMode(): boolean {
  return USE_MOCK;
}


/** Token hiện tại (dùng cho SSE fetch stream cần Authorization header). */
export function getAuthTokenValue(): string | null {
  return getAuthToken?.() ?? null;
}

export function apiBaseUrl(): string {
  return BASE_URL;
}
