import { env } from "../config/env";

export interface IntelligenceHealthResponse {
  status: string;
  service: string;
  model_loaded: boolean;
}

export async function intelligenceHealth(): Promise<IntelligenceHealthResponse> {
  const response = await fetch(`${env.INTELLIGENCE_URL}/health`, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(env.INTELLIGENCE_TIMEOUT_MS)
  });

  if (!response.ok) {
    throw new Error(`Intelligence service responded with HTTP ${response.status}`);
  }

  return (await response.json()) as IntelligenceHealthResponse;
}
