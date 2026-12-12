import { z } from "zod";
import { env } from "../config/env";

const intelligenceHealthSchema = z.object({
  status: z.string().min(1),
  service: z.string().min(1),
  model_loaded: z.boolean()
});

export type IntelligenceHealthResponse = z.infer<typeof intelligenceHealthSchema>;

export type IntelligenceErrorKind =
  | "TIMEOUT"
  | "UNREACHABLE"
  | "HTTP_ERROR"
  | "INVALID_RESPONSE";

export class IntelligenceClientError extends Error {
  public readonly kind: IntelligenceErrorKind;
  public readonly statusCode?: number;

  constructor(kind: IntelligenceErrorKind, message: string, statusCode?: number) {
    super(message);
    this.name = "IntelligenceClientError";
    this.kind = kind;
    this.statusCode = statusCode;
  }
}

export interface IntelligenceClientOptions {
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export async function intelligenceHealth(
  options: IntelligenceClientOptions = {}
): Promise<IntelligenceHealthResponse> {
  const baseUrl = (options.baseUrl ?? env.INTELLIGENCE_URL).replace(/\/+$/, "");
  const timeoutMs = options.timeoutMs ?? env.INTELLIGENCE_TIMEOUT_MS;
  const fetchFn = options.fetchImpl ?? fetch;

  let response: Response;
  try {
    response = await fetchFn(`${baseUrl}/health`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs)
    });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new IntelligenceClientError(
        "TIMEOUT",
        `Intelligence service health check timed out after ${timeoutMs}ms`
      );
    }
    throw new IntelligenceClientError("UNREACHABLE", "Unable to reach intelligence service");
  }

  if (!response.ok) {
    throw new IntelligenceClientError(
      "HTTP_ERROR",
      `Intelligence service responded with HTTP ${response.status}`,
      response.status
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new IntelligenceClientError("INVALID_RESPONSE", "Intelligence service returned invalid JSON");
  }

  const parsed = intelligenceHealthSchema.safeParse(payload);
  if (!parsed.success) {
    throw new IntelligenceClientError("INVALID_RESPONSE", "Intelligence service returned an unexpected health payload");
  }

  if (parsed.data.status !== "ok") {
    throw new IntelligenceClientError("INVALID_RESPONSE", "Intelligence service reported non-ok health status");
  }

  return parsed.data;
}
