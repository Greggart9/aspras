import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  HealthPayload,
  ReadinessPayload
} from "@/types/api";

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL ?? "/api/v1").replace(/\/+$/, "");
const DEFAULT_TIMEOUT_MS = 8000;
const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;
  public readonly requestId?: string;
  public readonly payload?: unknown;

  constructor(options: {
    status: number;
    code: string;
    message: string;
    details?: unknown;
    requestId?: string;
    payload?: unknown;
  }) {
    super(options.message);
    this.name = "ApiError";
    this.status = options.status;
    this.code = options.code;
    this.details = options.details;
    this.requestId = options.requestId;
    this.payload = options.payload;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  timeoutMs?: number;
}

function isApiErrorEnvelope(value: unknown): value is ApiErrorResponse {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  if (record.success !== false || !record.error || typeof record.error !== "object") return false;
  const err = record.error as Record<string, unknown>;
  return typeof err.code === "string" && typeof err.message === "string";
}

function readBrowserCsrfCookie(): string | undefined {
  if (typeof document === "undefined" || !document.cookie) return undefined;
  const candidates = ["__Host-aspras_csrf", "aspras_csrf"];
  for (const part of document.cookie.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    if (candidates.includes(name)) {
      const value = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return undefined;
}

function composeSignal(externalSignal: AbortSignal | null | undefined, timeoutMs: number): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!externalSignal) return timeoutSignal;
  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any([externalSignal, timeoutSignal]);
  }
  return externalSignal;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, headers, signal, body, ...init } = options;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const method = (init.method ?? "GET").toUpperCase();

  const requestHeaders = new Headers(headers);
  requestHeaders.set("Accept", "application/json");

  if (MUTATION_METHODS.has(method) && !requestHeaders.has("X-CSRF-Token")) {
    const csrfToken = readBrowserCsrfCookie();
    if (csrfToken) {
      requestHeaders.set("X-CSRF-Token", csrfToken);
    }
  }

  let serializedBody: BodyInit | undefined;
  if (body !== undefined && body !== null) {
    if (
      typeof body === "string" ||
      body instanceof FormData ||
      body instanceof URLSearchParams ||
      body instanceof Blob
    ) {
      serializedBody = body;
    } else {
      if (!requestHeaders.has("Content-Type")) {
        requestHeaders.set("Content-Type", "application/json");
      }
      serializedBody = JSON.stringify(body);
    }
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
      ...init,
      method,
      headers: requestHeaders,
      body: serializedBody,
      credentials: init.credentials ?? "include",
      cache: "no-store",
      signal: composeSignal(signal, timeoutMs)
    });
  } catch (error) {
    const isAbort = error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
    throw new ApiError({
      status: 0,
      code: isAbort ? "REQUEST_ABORTED" : "NETWORK_ERROR",
      message: isAbort
        ? `Request to ${normalizedPath} was cancelled or timed out.`
        : "Unable to reach the server. Please check your connection and try again."
    });
  }

  const requestId = response.headers.get("x-request-id") ?? undefined;

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await response.json().catch(() => undefined) : undefined;

  if (!response.ok) {
    if (isApiErrorEnvelope(payload)) {
      throw new ApiError({
        status: response.status,
        code: payload.error.code,
        message: payload.error.message,
        details: payload.error.details,
        requestId,
        payload
      });
    }

    throw new ApiError({
      status: response.status,
      code: "HTTP_ERROR",
      message: `Request failed with status ${response.status}.`,
      requestId,
      payload
    });
  }

  return payload as T;
}

export const apiClient = {
  get<T>(path: string, options?: Omit<ApiRequestOptions, "method" | "body">) {
    return apiRequest<T>(path, { ...options, method: "GET" });
  },
  post<T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, "method" | "body">) {
    return apiRequest<T>(path, { ...options, method: "POST", body });
  },
  put<T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, "method" | "body">) {
    return apiRequest<T>(path, { ...options, method: "PUT", body });
  },
  patch<T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, "method" | "body">) {
    return apiRequest<T>(path, { ...options, method: "PATCH", body });
  },
  delete<T>(path: string, options?: Omit<ApiRequestOptions, "method" | "body">) {
    return apiRequest<T>(path, { ...options, method: "DELETE" });
  }
};

export async function fetchApiHealth(): Promise<HealthPayload> {
  const response = await apiClient.get<ApiSuccessResponse<HealthPayload>>("/health");
  return response.data;
}

export async function fetchApiReadiness(): Promise<{
  httpStatus: number;
  data: ReadinessPayload;
}> {
  try {
    const response = await apiClient.get<ApiSuccessResponse<ReadinessPayload>>("/ready");
    return { httpStatus: 200, data: response.data };
  } catch (error) {
    if (error instanceof ApiError && error.status === 503 && error.details && typeof error.details === "object") {
      return { httpStatus: 503, data: error.details as ReadinessPayload };
    }
    throw error;
  }
}
