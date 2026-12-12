export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessResponse<T, M = Record<string, unknown>> {
  success: true;
  data: T;
  meta?: M;
}

export interface ApiPaginatedResponse<T> {
  success: true;
  data: T[];
  meta: PaginationMeta;
}

export interface ApiValidationErrorDetail {
  field: string;
  message: string;
  code: string;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorPayload;
}

export interface HealthPayload {
  status: "ok";
  service: "aspras-api";
  environment: string;
  timestamp: string;
}

export type DependencyStatus = "up" | "down";

export interface ReadinessChecks {
  database: { status: DependencyStatus };
  intelligence: { status: DependencyStatus };
}

export interface ReadinessPayload {
  status: "ready" | "degraded";
  service: "aspras-api";
  checks: ReadinessChecks;
  timestamp: string;
}
