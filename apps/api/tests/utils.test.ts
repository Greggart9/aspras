import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { z } from "zod";
import {
  calculatePagination,
  createSortSchema,
  DEFAULT_LIMIT,
  DEFAULT_PAGE,
  MAX_LIMIT,
  paginationQuerySchema,
  searchQuerySchema
} from "../src/utils/pagination";
import { normalizeDoi, normalizeEmail } from "../src/utils/normalization";
import { formatZodIssues, conflict, notFound } from "../src/utils/api-error";
import {
  IntelligenceClientError,
  intelligenceHealth
} from "../src/integrations/intelligence.client";
import { parseEnv } from "../src/config/env";

describe("Pagination and query utilities", () => {
  it("applies default page and limit when omitted", () => {
    const parsed = paginationQuerySchema.parse({});
    assert.deepEqual(parsed, { page: DEFAULT_PAGE, limit: DEFAULT_LIMIT });
  });

  it("coerces valid numeric query strings and computes skip/take/meta", () => {
    const parsed = paginationQuerySchema.parse({ page: "3", limit: "25" });
    assert.deepEqual(parsed, { page: 3, limit: 25 });

    const calc = calculatePagination(parsed.page, parsed.limit, 60);
    assert.equal(calc.skip, 50);
    assert.equal(calc.take, 25);
    assert.deepEqual(calc.meta, { page: 3, limit: 25, total: 60, totalPages: 3 });

    const emptyCalc = calculatePagination(1, 20, 0);
    assert.equal(emptyCalc.meta.totalPages, 0);
  });

  it("rejects negative, zero, non-numeric, and over-max pagination values", () => {
    assert.equal(paginationQuerySchema.safeParse({ page: "0" }).success, false);
    assert.equal(paginationQuerySchema.safeParse({ page: "-2" }).success, false);
    assert.equal(paginationQuerySchema.safeParse({ page: "abc" }).success, false);
    assert.equal(paginationQuerySchema.safeParse({ limit: String(MAX_LIMIT + 1) }).success, false);
    assert.equal(paginationQuerySchema.safeParse({ limit: "1.5" }).success, false);
  });

  it("restricts sort fields strictly to the declared allowlist", () => {
    const sortSchema = createSortSchema(["year", "title", "createdAt"], "year", "desc");
    assert.deepEqual(sortSchema.parse({}), { sortBy: "year", sortOrder: "desc" });
    assert.deepEqual(sortSchema.parse({ sortBy: "title", sortOrder: "asc" }), {
      sortBy: "title",
      sortOrder: "asc"
    });
    assert.equal(sortSchema.safeParse({ sortBy: "password_hash" }).success, false);
    assert.equal(sortSchema.safeParse({ sortOrder: "sideways" }).success, false);
  });

  it("trims search queries and normalizes empty strings to undefined", () => {
    assert.deepEqual(searchQuerySchema.parse({ q: "  machine learning  " }), {
      q: "machine learning"
    });
    assert.deepEqual(searchQuerySchema.parse({ q: "   " }), { q: undefined });
    assert.equal(searchQuerySchema.safeParse({ q: "a".repeat(201) }).success, false);
  });
});

describe("Normalization and error utilities", () => {
  it("normalizes account email addresses consistently", () => {
    assert.equal(normalizeEmail("  Dr.Okafor@Example.EDU  "), "dr.okafor@example.edu");
  });

  it("normalizes DOI prefixes and casing consistently", () => {
    assert.equal(normalizeDoi("https://doi.org/10.5555/ASPRAS.2024.01"), "10.5555/aspras.2024.01");
    assert.equal(normalizeDoi("http://dx.doi.org/10.5555/ASPRAS.2024.01"), "10.5555/aspras.2024.01");
    assert.equal(normalizeDoi("DOI: 10.5555/ASPRAS.2024.01 "), "10.5555/aspras.2024.01");
  });

  it("formats Zod issues with field paths and creates typed AppErrors", () => {
    const result = z.object({ email: z.string().email() }).safeParse({ email: "invalid" });
    assert.equal(result.success, false);
    const formatted = formatZodIssues(result.error, "body");
    assert.equal(formatted[0]?.field, "body.email");
    assert.equal(notFound().statusCode, 404);
    assert.equal(conflict("Duplicate record").statusCode, 409);
  });
});

describe("FastAPI intelligence client", () => {
  it("parses valid /health responses", async () => {
    const result = await intelligenceHealth({
      baseUrl: "http://127.0.0.1:8000",
      fetchImpl: async () =>
        new Response(JSON.stringify({ status: "ok", service: "aspras-intelligence", model_loaded: false }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        })
    });
    assert.equal(result.status, "ok");
    assert.equal(result.model_loaded, false);
  });

  it("classifies non-2xx responses, invalid JSON, unreachable, and timeout failures", async () => {
    await assert.rejects(
      () =>
        intelligenceHealth({
          fetchImpl: async () => new Response("Service error", { status: 502 })
        }),
      (err: unknown) => err instanceof IntelligenceClientError && err.kind === "HTTP_ERROR" && err.statusCode === 502
    );

    await assert.rejects(
      () =>
        intelligenceHealth({
          fetchImpl: async () => new Response("not-json", { status: 200 })
        }),
      (err: unknown) => err instanceof IntelligenceClientError && err.kind === "INVALID_RESPONSE"
    );

    await assert.rejects(
      () =>
        intelligenceHealth({
          fetchImpl: async () => {
            throw new TypeError("fetch failed");
          }
        }),
      (err: unknown) => err instanceof IntelligenceClientError && err.kind === "UNREACHABLE"
    );

    await assert.rejects(
      () =>
        intelligenceHealth({
          timeoutMs: 25,
          fetchImpl: async (_url, init) =>
            new Promise<Response>((_resolve, reject) => {
              const keepAlive = setTimeout(() => {
                reject(new Error("Expected AbortSignal timeout to trigger first"));
              }, 500);
              init?.signal?.addEventListener("abort", () => {
                clearTimeout(keepAlive);
                const abortErr = new Error("Timed out");
                abortErr.name = "TimeoutError";
                reject(abortErr);
              });
            })
        }),
      (err: unknown) => err instanceof IntelligenceClientError && err.kind === "TIMEOUT"
    );
  });
});

describe("Environment validation (Phase 18.5)", () => {
  it("enforces production guards for email provider, sender domain, and intelligence secret", () => {
    const baseProdEnv: NodeJS.ProcessEnv = {
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://user:pass@db.example.com:5432/aspras?sslmode=require",
      WEB_ORIGIN: "https://aspras.example.edu",
      EMAIL_PROVIDER: "resend",
      RESEND_API_KEY: "re_test_live_example_key",
      EMAIL_FROM: "ASPRAS <no-reply@mail.university.org>",
      INTELLIGENCE_INTERNAL_SECRET: "a".repeat(32)
    };

    const valid = parseEnv(baseProdEnv);
    assert.equal(valid.SESSION_COOKIE_NAME, "__Host-aspras_session");
    assert.equal(valid.CSRF_COOKIE_NAME, "__Host-aspras_csrf");

    assert.throws(
      () => parseEnv({ ...baseProdEnv, EMAIL_FROM: "ASPRAS <no-reply@example.edu>" }),
      /EMAIL_FROM cannot use placeholder @example\.edu/
    );

    assert.throws(
      () => parseEnv({ ...baseProdEnv, INTELLIGENCE_INTERNAL_SECRET: "replace-with-local-dev-secret-at-least-16-chars" }),
      /INTELLIGENCE_INTERNAL_SECRET must be a real/
    );

    assert.throws(
      () => parseEnv({ ...baseProdEnv, INTELLIGENCE_INTERNAL_SECRET: "short" }),
      /INTELLIGENCE_INTERNAL_SECRET must be a real/
    );
  });
});
