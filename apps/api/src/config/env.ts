import "dotenv/config";
import { z } from "zod";

const booleanStringSchema = z
  .union([z.boolean(), z.enum(["true", "false", "1", "0"])])
  .transform((value) => value === true || value === "true" || value === "1");

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().trim().min(1).default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_URL: z.string().url().optional(),
  WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
  CORS_ALLOWED_ORIGINS: z.string().optional(),
  DATABASE_URL: z.string().trim().min(1, "DATABASE_URL is required"),
  TEST_DATABASE_URL: z.string().trim().min(1).optional(),
  DB_HEALTH_TIMEOUT_MS: z.coerce.number().int().min(100).max(30000).default(3000),
  INTELLIGENCE_URL: z.string().url().default("http://127.0.0.1:8000"),
  INTELLIGENCE_SERVICE_URL: z.string().url().optional(),
  INTELLIGENCE_TIMEOUT_MS: z.coerce.number().int().min(100).max(30000).default(3000),
  INTELLIGENCE_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(500).max(120000).default(30000),
  INTELLIGENCE_INTERNAL_SECRET: z.string().trim().min(1).optional(),
  INTELLIGENCE_MODEL_ID: z
    .string()
    .trim()
    .min(1)
    .default("sentence-transformers/all-MiniLM-L6-v2"),
  INTELLIGENCE_MODEL_REVISION: z.string().trim().min(1).optional(),
  INTELLIGENCE_WORKER_ENABLED: booleanStringSchema.default(false),
  INTELLIGENCE_WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(4).default(1),
  INTELLIGENCE_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(3),
  INTELLIGENCE_CLASSIFICATION_THRESHOLD: z.coerce.number().min(-1).max(1).default(0.35),
  INTELLIGENCE_CLASSIFICATION_MAX_LABELS: z.coerce.number().int().min(1).max(10).default(3),
  INTELLIGENCE_KEYWORDS_MAX: z.coerce.number().int().min(1).max(15).default(8),
  INTELLIGENCE_KEYWORDS_MMR_LAMBDA: z.coerce.number().min(0).max(1).default(0.7),
  INTELLIGENCE_SEARCH_TIMEOUT_MS: z.coerce.number().int().min(200).max(30000).default(5000),
  INTELLIGENCE_SEARCH_PROFILE_THRESHOLD: z.coerce.number().min(-1).max(1).default(0.25),
  INTELLIGENCE_SEARCH_RESEARCH_THRESHOLD: z.coerce.number().min(-1).max(1).default(0.25),
  INTELLIGENCE_SEARCH_RRF_K: z.coerce.number().int().min(1).max(500).default(60),
  INTELLIGENCE_SEARCH_CANDIDATE_LIMIT: z.coerce.number().int().min(10).max(200).default(60),
  INTELLIGENCE_COLLAB_PROFILE_THRESHOLD: z.coerce.number().min(-1).max(1).default(0.25),
  INTELLIGENCE_COLLAB_RESEARCH_THRESHOLD: z.coerce.number().min(-1).max(1).default(0.25),
  INTELLIGENCE_COLLAB_MIN_SCORE: z.coerce.number().min(0).max(1).default(0.22),
  INTELLIGENCE_COLLAB_CANDIDATE_LIMIT: z.coerce.number().int().min(10).max(200).default(100),
  REQUEST_BODY_LIMIT: z
    .string()
    .trim()
    .regex(/^\d+(b|kb|mb)$/i, "REQUEST_BODY_LIMIT must look like 512kb or 1mb")
    .default("1mb"),
  TRUST_PROXY: booleanStringSchema.default(false),

  // Session & token configuration
  SESSION_COOKIE_NAME: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._-]+$/, "SESSION_COOKIE_NAME contains invalid characters")
    .default("aspras_session"),
  CSRF_COOKIE_NAME: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._-]+$/, "CSRF_COOKIE_NAME contains invalid characters")
    .default("aspras_csrf"),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(168),
  SESSION_IDLE_TIMEOUT_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  ACTIVATION_TOKEN_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(48),
  PASSWORD_RESET_TOKEN_TTL_MINUTES: z.coerce.number().int().min(5).max(180).default(30),

  // Email configuration
  EMAIL_PROVIDER: z.enum(["development", "resend"]).default("development"),
  RESEND_API_KEY: z.string().trim().min(1).optional(),
  EMAIL_FROM: z.string().trim().min(3).default("ASPRAS <no-reply@example.edu>"),
  DEV_MAIL_DIR: z.string().trim().min(1).optional(),

  // Profile photograph storage configuration ("local" for dev/volume, "cloudinary" for stateless hosting)
  PROFILE_IMAGE_STORAGE_PROVIDER: z.enum(["local", "cloudinary"]).default("local"),
  PROFILE_IMAGE_STORAGE_PATH: z
    .string()
    .trim()
    .min(1)
    .refine((value) => !value.includes("\0"), "PROFILE_IMAGE_STORAGE_PATH contains invalid characters")
    .default(".local-uploads/profile-photos"),
  PROFILE_IMAGE_MAX_BYTES: z.coerce
    .number()
    .int()
    .min(65_536)
    .max(10 * 1024 * 1024)
    .default(2 * 1024 * 1024),
  CLOUDINARY_CLOUD_NAME: z.string().trim().min(1).optional(),
  CLOUDINARY_API_KEY: z.string().trim().min(1).optional(),
  CLOUDINARY_API_SECRET: z.string().trim().min(1).optional(),
  CLOUDINARY_FOLDER: z
    .string()
    .trim()
    .min(1)
    .regex(/^[A-Za-z0-9/_-]+$/, "CLOUDINARY_FOLDER contains invalid characters")
    .default("aspras/profile-photos")
});

export function parseEnv(raw: NodeJS.ProcessEnv) {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const fields = result.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid API environment configuration (${fields})`);
  }

  const parsed = result.data;
  const appUrl = (parsed.APP_URL ?? parsed.WEB_ORIGIN).replace(/\/+$/, "");

  const corsOrigins = (parsed.CORS_ALLOWED_ORIGINS ?? parsed.WEB_ORIGIN)
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (corsOrigins.length === 0) {
    throw new Error(
      "Invalid API environment configuration (CORS_ALLOWED_ORIGINS must include at least one origin)"
    );
  }

  if (corsOrigins.includes("*")) {
    throw new Error(
      "Invalid API environment configuration (CORS_ALLOWED_ORIGINS cannot contain wildcard '*' when credentials are enabled)"
    );
  }

  for (const origin of corsOrigins) {
    const validOrigin = z.string().url().safeParse(origin);
    if (!validOrigin.success) {
      throw new Error(
        "Invalid API environment configuration (CORS_ALLOWED_ORIGINS contains invalid URL origin)"
      );
    }
  }

  if (parsed.EMAIL_PROVIDER === "resend" && !parsed.RESEND_API_KEY) {
    throw new Error(
      "Invalid API environment configuration (RESEND_API_KEY is required when EMAIL_PROVIDER=resend)"
    );
  }

  if (parsed.NODE_ENV === "production") {
    if (parsed.EMAIL_PROVIDER === "development") {
      throw new Error(
        "Invalid API environment configuration (EMAIL_PROVIDER=development is not allowed in production)"
      );
    }

    if (parsed.EMAIL_PROVIDER === "resend" && /@example\.edu>?$/i.test(parsed.EMAIL_FROM.trim())) {
      throw new Error(
        "Invalid API environment configuration (EMAIL_FROM cannot use placeholder @example.edu in production; configure a Resend-verified sender domain)"
      );
    }

    const secret = parsed.INTELLIGENCE_INTERNAL_SECRET?.trim() ?? "";
    if (secret.length < 16 || secret.startsWith("replace-with-")) {
      throw new Error(
        "Invalid API environment configuration (INTELLIGENCE_INTERNAL_SECRET must be a real >= 16 character secret in production)"
      );
    }
  }

  if (parsed.PROFILE_IMAGE_STORAGE_PROVIDER === "cloudinary") {
    if (!parsed.CLOUDINARY_CLOUD_NAME || !parsed.CLOUDINARY_API_KEY || !parsed.CLOUDINARY_API_SECRET) {
      throw new Error(
        "Invalid API environment configuration (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET are required when PROFILE_IMAGE_STORAGE_PROVIDER=cloudinary)"
      );
    }
  }

  const sessionCookieName =
    parsed.NODE_ENV === "production" && !parsed.SESSION_COOKIE_NAME.startsWith("__Host-")
      ? `__Host-${parsed.SESSION_COOKIE_NAME}`
      : parsed.SESSION_COOKIE_NAME;

  const csrfCookieName =
    parsed.NODE_ENV === "production" && !parsed.CSRF_COOKIE_NAME.startsWith("__Host-")
      ? `__Host-${parsed.CSRF_COOKIE_NAME}`
      : parsed.CSRF_COOKIE_NAME;

  const intelligenceUrl = (parsed.INTELLIGENCE_SERVICE_URL ?? parsed.INTELLIGENCE_URL).replace(
    /\/+$/,
    ""
  );

  return {
    ...parsed,
    APP_URL: appUrl,
    INTELLIGENCE_URL: intelligenceUrl,
    INTELLIGENCE_SERVICE_URL: intelligenceUrl,
    SESSION_COOKIE_NAME: sessionCookieName,
    CSRF_COOKIE_NAME: csrfCookieName,
    corsOrigins
  };
}

export const env = parseEnv(process.env);
export type AppEnv = typeof env;
