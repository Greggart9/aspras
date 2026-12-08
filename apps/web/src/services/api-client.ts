const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1"
).replace(/\/$/, "");

const DEFAULT_TIMEOUT_MS = 5000;

export class ApiError extends Error {
  public readonly status: number;
  public readonly payload?: unknown;

  constructor(status: number, message: string, payload?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

export interface ApiRequestOptions extends RequestInit {
  timeoutMs?: number;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, headers, signal, ...init } = options;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;

  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    ...init,
    headers: {
      Accept: "application/json",
      ...headers
    },
    cache: "no-store",
    signal: signal ?? AbortSignal.timeout(timeoutMs)
  });

  const contentType = response.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await response.json().catch(() => undefined) : undefined;

  if (!response.ok) {
    throw new ApiError(
      response.status,
      `API request to ${normalizedPath} failed with status ${response.status}`,
      payload
    );
  }

  return payload as T;
}

export interface HealthResponse {
  status: string;
  service: string;
  timestamp?: string;
}

export interface ReadinessResponse {
  status: "ready" | "degraded";
  database: boolean;
  intelligence: boolean;
  timestamp?: string;
}

export function fetchApiHealth(): Promise<HealthResponse> {
  return apiRequest<HealthResponse>("/health");
}

export async function fetchApiReadiness(): Promise<{
  httpStatus: number;
  data: ReadinessResponse;
}> {
  const response = await fetch(`${API_BASE_URL}/ready`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS)
  });
  const data = (await response.json()) as ReadinessResponse;
  return { httpStatus: response.status, data };
}
