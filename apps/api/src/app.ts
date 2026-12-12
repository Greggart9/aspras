import express, { type Express, type RequestHandler } from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { env } from "./config/env";
import { createCorsOptions } from "./config/cors";
import { createApiRouterBundle, type ApiRouterDependencies } from "./routes";
import { createCsrfProtection } from "./middleware/csrf";
import { requestLogger } from "./middleware/request-logger";
import { notFoundHandler } from "./middleware/not-found";
import { errorHandler } from "./middleware/error-handler";

export interface CreateAppOptions {
  routerDeps?: ApiRouterDependencies;
  enableRateLimit?: boolean;
  mountExtraRoutes?: (apiApp: Express, helpers: { authenticate: RequestHandler }) => void;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const application = express();

  application.disable("x-powered-by");
  if (env.TRUST_PROXY) {
    application.set("trust proxy", 1);
  }

  application.use(helmet());
  application.use(cors(createCorsOptions(env.corsOrigins)));
  application.use(express.json({ limit: env.REQUEST_BODY_LIMIT }));
  application.use(requestLogger);

  const shouldRateLimit = options.enableRateLimit ?? env.NODE_ENV !== "test";
  if (shouldRateLimit) {
    application.use(
      "/api/v1",
      rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 300,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        skip: (req) => req.path === "/health",
        message: {
          success: false,
          error: {
            code: "RATE_LIMIT_EXCEEDED",
            message: "Too many requests. Please try again later."
          }
        }
      })
    );
  }

  application.use("/api/v1", createCsrfProtection());

  const bundle = createApiRouterBundle(options.routerDeps);
  application.use("/api/v1", bundle.router);

  if (options.mountExtraRoutes) {
    options.mountExtraRoutes(application, { authenticate: bundle.authenticate });
  }

  application.use(notFoundHandler);
  application.use(errorHandler);

  return application;
}

export const app = createApp();
