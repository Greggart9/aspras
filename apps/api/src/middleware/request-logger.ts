import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";

export function requestLogger(req: Request, res: Response, next: NextFunction) {
  if (env.NODE_ENV === "test") {
    next();
    return;
  }

  const start = Date.now();
  res.on("finish", () => {
    const durationMs = Date.now() - start;
    console.log(
      `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} ${res.statusCode} ${durationMs}ms`
    );
  });

  next();
}
