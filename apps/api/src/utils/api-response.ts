import type { Response } from "express";
import type {
  ApiErrorResponse,
  ApiPaginatedResponse,
  ApiSuccessResponse,
  PaginationMeta
} from "../types/api";
export { AppError } from "./api-error";
export type { ApiErrorResponse, ApiPaginatedResponse, ApiSuccessResponse, PaginationMeta };

export function sendSuccess<T, M = Record<string, unknown>>(
  res: Response,
  data: T,
  statusCode = 200,
  meta?: M
) {
  const payload: ApiSuccessResponse<T, M> =
    meta !== undefined ? { success: true, data, meta } : { success: true, data };
  return res.status(statusCode).json(payload);
}

export function sendPaginated<T>(
  res: Response,
  data: T[],
  meta: PaginationMeta,
  statusCode = 200
) {
  const payload: ApiPaginatedResponse<T> = {
    success: true,
    data,
    meta
  };
  return res.status(statusCode).json(payload);
}

export function sendNoContent(res: Response) {
  return res.status(204).send();
}

export function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details?: unknown
) {
  const payload: ApiErrorResponse = {
    success: false,
    error: details !== undefined ? { code, message, details } : { code, message }
  };
  return res.status(statusCode).json(payload);
}
