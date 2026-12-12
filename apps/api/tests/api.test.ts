import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { Prisma } from "@prisma/client";
import { z } from "zod";

process.env.DATABASE_URL ??= "postgresql://aspras:aspras_local@localhost:5432/aspras?schema=public";
process.env.CORS_ALLOWED_ORIGINS ??= "http://localhost:3000";

async function startTestServer(options: Parameters<(typeof import("../src/app"))["createApp"]>[0]) {
  const { createApp } = await import("../src/app");
  const testApp = createApp(options);
  const server = await new Promise<Server>((resolve) => {
    const instance = testApp.listen(0, "127.0.0.1", () => resolve(instance));
  });
  const address = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      })
  };
}

describe("HTTP integration: validation, responses, error handling, and security headers", () => {
  let baseUrl: string;
  let close: () => Promise<void>;

  before(async () => {
    const { validateRequest, getValidated } = await import("../src/middleware/validate");
    const { calculatePagination, paginationQuerySchema } = await import("../src/utils/pagination");
    const { sendNoContent, sendPaginated, sendSuccess } = await import("../src/utils/api-response");
    const { conflict } = await import("../src/utils/api-error");

    const started = await startTestServer({
      enableRateLimit: false,
      mountExtraRoutes(apiApp) {
        apiApp.get(
          "/api/v1/_test/items",
          validateRequest({ query: paginationQuerySchema }),
          (_req, res) => {
            const { query } = getValidated<unknown, { page: number; limit: number }>(res);
            const { meta } = calculatePagination(query!.page, query!.limit, 42);
            sendPaginated(res, [{ id: "item-1", page: query!.page }], meta);
          }
        );

        apiApp.post(
          "/api/v1/_test/items/:id",
          validateRequest({
            params: z.object({ id: z.string().uuid() }),
            body: z.object({ title: z.string().trim().min(3) })
          }),
          (_req, res) => {
            const { params, body } = getValidated<{ title: string }, unknown, { id: string }>(res);
            sendSuccess(res, { id: params!.id, title: body!.title }, 201);
          }
        );

        apiApp.delete("/api/v1/_test/items/:id", (_req, res) => {
          sendNoContent(res);
        });

        apiApp.get("/api/v1/_test/async-error", async () => {
          throw new Error("Sensitive internal SQL detail: SELECT * FROM users");
        });

        apiApp.get("/api/v1/_test/app-conflict", () => {
          throw conflict("Email already registered", "EMAIL_CONFLICT");
        });

        apiApp.get("/api/v1/_test/prisma-unique", () => {
          throw new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
            code: "P2002",
            clientVersion: "6.19.0",
            meta: { target: ["email"] }
          });
        });

        apiApp.get("/api/v1/_test/prisma-fk", () => {
          throw new Prisma.PrismaClientKnownRequestError("Foreign key constraint failed", {
            code: "P2003",
            clientVersion: "6.19.0"
          });
        });

        apiApp.get("/api/v1/_test/prisma-missing", () => {
          throw new Prisma.PrismaClientKnownRequestError("Record not found", {
            code: "P2025",
            clientVersion: "6.19.0"
          });
        });
      }
    });

    baseUrl = started.baseUrl;
    close = started.close;
  });

  after(async () => {
    await close();
  });

  it("validates pagination query params and passes parsed numbers to downstream handler", async () => {
    const res = await fetch(`${baseUrl}/api/v1/_test/items?page=2&limit=15`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      success: boolean;
      data: Array<{ id: string; page: number }>;
      meta: { page: number; limit: number; total: number; totalPages: number };
    };
    assert.equal(body.success, true);
    assert.equal(body.data[0]?.page, 2);
    assert.deepEqual(body.meta, { page: 2, limit: 15, total: 42, totalPages: 3 });
  });

  it("rejects invalid pagination values with standardized 400 VALIDATION_ERROR", async () => {
    const res = await fetch(`${baseUrl}/api/v1/_test/items?page=-1&limit=500`);
    assert.equal(res.status, 400);
    const body = (await res.json()) as {
      success: boolean;
      error: { code: string; details: Array<{ field: string }> };
    };
    assert.equal(body.success, false);
    assert.equal(body.error.code, "VALIDATION_ERROR");
    assert.ok(Array.isArray(body.error.details));
    assert.ok(body.error.details.some((d) => d.field === "query.page"));
    assert.ok(body.error.details.some((d) => d.field === "query.limit"));
  });

  it("validates route params and JSON body and returns 201 Created", async () => {
    const id = "10000000-0000-4000-8000-000000000001";
    const okRes = await fetch(`${baseUrl}/api/v1/_test/items/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "  Valid Title  " })
    });
    assert.equal(okRes.status, 201);
    const okBody = (await okRes.json()) as { success: boolean; data: { id: string; title: string } };
    assert.deepEqual(okBody, { success: true, data: { id, title: "Valid Title" } });

    const badParamRes = await fetch(`${baseUrl}/api/v1/_test/items/not-a-uuid`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Valid Title" })
    });
    assert.equal(badParamRes.status, 400);
    const badParamBody = (await badParamRes.json()) as { error: { code: string } };
    assert.equal(badParamBody.error.code, "VALIDATION_ERROR");
  });

  it("returns 204 No Content with an empty response body", async () => {
    const res = await fetch(`${baseUrl}/api/v1/_test/items/123`, { method: "DELETE" });
    assert.equal(res.status, 204);
    assert.equal(await res.text(), "");
  });

  it("handles malformed JSON payloads with 400 INVALID_JSON", async () => {
    const res = await fetch(`${baseUrl}/api/v1/_test/items/10000000-0000-4000-8000-000000000001`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad json"
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { success: boolean; error: { code: string } };
    assert.equal(body.success, false);
    assert.equal(body.error.code, "INVALID_JSON");
  });

  it("catches rejected async errors without leaking internal messages or stack traces", async () => {
    const res = await fetch(`${baseUrl}/api/v1/_test/async-error`);
    assert.equal(res.status, 500);
    const text = await res.text();
    assert.equal(text.includes("SELECT * FROM users"), false);
    assert.equal(text.includes("at "), false);
    const body = JSON.parse(text) as { success: boolean; error: { code: string } };
    assert.equal(body.success, false);
    assert.equal(body.error.code, "INTERNAL_SERVER_ERROR");
  });

  it("maps AppError and Prisma errors to consistent HTTP status codes", async () => {
    const appConflict = await fetch(`${baseUrl}/api/v1/_test/app-conflict`);
    assert.equal(appConflict.status, 409);
    assert.equal(((await appConflict.json()) as { error: { code: string } }).error.code, "EMAIL_CONFLICT");

    const uniqueErr = await fetch(`${baseUrl}/api/v1/_test/prisma-unique`);
    assert.equal(uniqueErr.status, 409);
    assert.equal(((await uniqueErr.json()) as { error: { code: string } }).error.code, "CONFLICT");

    const fkErr = await fetch(`${baseUrl}/api/v1/_test/prisma-fk`);
    assert.equal(fkErr.status, 409);
    assert.equal(((await fkErr.json()) as { error: { code: string } }).error.code, "FOREIGN_KEY_CONFLICT");

    const missingErr = await fetch(`${baseUrl}/api/v1/_test/prisma-missing`);
    assert.equal(missingErr.status, 404);
    assert.equal(((await missingErr.json()) as { error: { code: string } }).error.code, "NOT_FOUND");
  });

  it("applies Helmet headers, CORS origin validation, and safe X-Request-Id correlation", async () => {
    const validRes = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { Origin: "http://localhost:3000", "X-Request-Id": "req-phase04.test_1" }
    });
    assert.equal(validRes.status, 200);
    assert.equal(validRes.headers.get("access-control-allow-origin"), "http://localhost:3000");
    assert.equal(validRes.headers.get("x-request-id"), "req-phase04.test_1");
    assert.equal(validRes.headers.get("x-powered-by"), null);
    assert.ok(validRes.headers.get("x-content-type-options"));

    const invalidIdRes = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { "X-Request-Id": "bad id with spaces\r\n" }
    });
    assert.notEqual(invalidIdRes.headers.get("x-request-id"), "bad id with spaces\r\n");

    const deniedCors = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { Origin: "https://untrusted.example.com" }
    });
    assert.equal(deniedCors.status, 403);
    const deniedBody = (await deniedCors.json()) as { error: { code: string } };
    assert.equal(deniedBody.error.code, "CORS_ORIGIN_DENIED");
  });
});

describe("HTTP integration: /api/v1/ready dependency failure scenarios", () => {
  it("returns 200 when both PostgreSQL and FastAPI checks succeed", async () => {
    const started = await startTestServer({
      routerDeps: {
        checkDatabase: async () => undefined,
        checkIntelligence: async () => ({ status: "ok", service: "aspras-intelligence", model_loaded: false })
      }
    });
    try {
      const res = await fetch(`${started.baseUrl}/api/v1/ready`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        success: boolean;
        data: { status: string; checks: { database: { status: string }; intelligence: { status: string } } };
      };
      assert.equal(body.success, true);
      assert.equal(body.data.status, "ready");
      assert.equal(body.data.checks.database.status, "up");
      assert.equal(body.data.checks.intelligence.status, "up");
    } finally {
      await started.close();
    }
  });

  it("returns 503 SERVICE_NOT_READY when PostgreSQL is unavailable", async () => {
    const started = await startTestServer({
      routerDeps: {
        checkDatabase: async () => {
          throw new Error("Connection refused");
        },
        checkIntelligence: async () => ({ status: "ok", service: "aspras-intelligence", model_loaded: false })
      }
    });
    try {
      const res = await fetch(`${started.baseUrl}/api/v1/ready`);
      assert.equal(res.status, 503);
      const body = (await res.json()) as {
        success: boolean;
        error: { code: string; details: { checks: { database: { status: string }; intelligence: { status: string } } } };
      };
      assert.equal(body.success, false);
      assert.equal(body.error.code, "SERVICE_NOT_READY");
      assert.equal(body.error.details.checks.database.status, "down");
      assert.equal(body.error.details.checks.intelligence.status, "up");
    } finally {
      await started.close();
    }
  });

  it("returns 503 SERVICE_NOT_READY when FastAPI is unavailable", async () => {
    const started = await startTestServer({
      routerDeps: {
        checkDatabase: async () => undefined,
        checkIntelligence: async () => {
          throw new Error("ECONNREFUSED");
        }
      }
    });
    try {
      const res = await fetch(`${started.baseUrl}/api/v1/ready`);
      assert.equal(res.status, 503);
      const body = (await res.json()) as {
        success: boolean;
        error: { code: string; details: { checks: { database: { status: string }; intelligence: { status: string } } } };
      };
      assert.equal(body.success, false);
      assert.equal(body.error.code, "SERVICE_NOT_READY");
      assert.equal(body.error.details.checks.database.status, "up");
      assert.equal(body.error.details.checks.intelligence.status, "down");
    } finally {
      await started.close();
    }
  });
});
