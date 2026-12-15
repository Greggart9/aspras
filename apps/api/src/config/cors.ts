import type { CorsOptions } from "cors";
import { env } from "./env";
import { AppError } from "../utils/api-error";

export function createCorsOptions(allowedOrigins: readonly string[] = env.corsOrigins): CorsOptions {
  const allowedSet = new Set(allowedOrigins);

  return {
    origin(origin, callback) {
      // Allow server-to-server, curl, and same-origin requests without an Origin header
      if (!origin || allowedSet.has(origin)) {
        callback(null, true);
        return;
      }

      callback(new AppError(403, "CORS_ORIGIN_DENIED", "Origin is not allowed by CORS policy"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id", "X-CSRF-Token"],
    exposedHeaders: [
      "X-Request-Id",
      "Content-Disposition",
      "X-Export-Row-Count",
      "X-Export-Truncated"
    ]
  };
}
