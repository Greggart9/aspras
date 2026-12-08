import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
  CORS_ALLOWED_ORIGINS: z.string().optional(),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  INTELLIGENCE_URL: z.string().url().default("http://127.0.0.1:8000"),
  INTELLIGENCE_TIMEOUT_MS: z.coerce.number().int().positive().default(3000)
});

const parsed = envSchema.parse(process.env);

const corsOrigins = (parsed.CORS_ALLOWED_ORIGINS ?? parsed.WEB_ORIGIN)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

export const env = {
  ...parsed,
  corsOrigins
};
