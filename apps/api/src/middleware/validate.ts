import type { NextFunction, Request, Response } from "express";
import type { ZodTypeAny } from "zod";
import { formatZodIssues, validationError } from "../utils/api-error";

export interface ValidationSchemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

export interface ValidatedRequestData<
  TBody = unknown,
  TQuery = unknown,
  TParams = unknown
> {
  body?: TBody;
  query?: TQuery;
  params?: TParams;
}

/**
 * Express 5 defines `req.query` as a read-only getter, so parsed validation outputs
 * are exposed on `res.locals.validated` (and `req.body` is updated when a body schema is supplied).
 */
export function getValidated<
  TBody = unknown,
  TQuery = unknown,
  TParams = unknown
>(res: Response): ValidatedRequestData<TBody, TQuery, TParams> {
  return (res.locals.validated ?? {}) as ValidatedRequestData<TBody, TQuery, TParams>;
}

export function validateRequest(schemas: ValidationSchemas) {
  return (req: Request, res: Response, next: NextFunction) => {
    const validated: ValidatedRequestData = {};

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        next(validationError("Please check the submitted route parameters.", formatZodIssues(result.error, "params")));
        return;
      }
      validated.params = result.data;
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) {
        next(validationError("Please check the submitted query parameters.", formatZodIssues(result.error, "query")));
        return;
      }
      validated.query = result.data;
    }

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body);
      if (!result.success) {
        next(validationError("Please check the submitted request body.", formatZodIssues(result.error, "body")));
        return;
      }
      validated.body = result.data;
      req.body = result.data;
    }

    res.locals.validated = validated;
    next();
  };
}
