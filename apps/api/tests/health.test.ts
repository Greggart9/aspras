import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

process.env.DATABASE_URL ??= "postgresql://aspras:aspras_local@localhost:5432/aspras?schema=public";
process.env.INTELLIGENCE_URL ??= "http://127.0.0.1:8000";
process.env.INTELLIGENCE_TIMEOUT_MS ??= "500";
process.env.DB_HEALTH_TIMEOUT_MS ??= "500";

describe("ASPRAS API default app endpoints", () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    const { app } = await import("../src/app");
    server = await new Promise<Server>((resolve) => {
      const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    const { disconnectDatabase } = await import("../src/config/database");
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await disconnectDatabase();
  });

  it("GET /api/v1/health returns HTTP 200 with standardized envelope and X-Request-Id", async () => {
    const response = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(response.status, 200);
    assert.ok(response.headers.get("x-request-id"));
    const body = (await response.json()) as {
      success: boolean;
      data: { status: string; service: string; environment: string; timestamp: string };
    };
    assert.equal(body.success, true);
    assert.equal(body.data.status, "ok");
    assert.equal(body.data.service, "aspras-api");
    assert.equal(typeof body.data.timestamp, "string");
  });

  it("GET /api/v1/ready returns standardized 200 or 503 response reporting dependency status", async () => {
    const response = await fetch(`${baseUrl}/api/v1/ready`);
    assert.ok(response.status === 200 || response.status === 503);
    const body = (await response.json()) as {
      success: boolean;
      data?: { status: string; checks: { database: { status: string }; intelligence: { status: string } } };
      error?: { code: string; details?: { status: string; checks: { database: { status: string }; intelligence: { status: string } } } };
    };

    if (response.status === 200) {
      assert.equal(body.success, true);
      assert.equal(body.data?.status, "ready");
      assert.equal(body.data?.checks.database.status, "up");
      assert.equal(body.data?.checks.intelligence.status, "up");
    } else {
      assert.equal(body.success, false);
      assert.equal(body.error?.code, "SERVICE_NOT_READY");
      assert.equal(body.error?.details?.status, "degraded");
    }
  });

  it("returns standardized 404 JSON for unknown routes without echoing query strings", async () => {
    const response = await fetch(`${baseUrl}/api/v1/does-not-exist?secret=should-not-echo`);
    assert.equal(response.status, 404);
    const body = (await response.json()) as {
      success: boolean;
      error: { code: string; message: string };
    };
    assert.equal(body.success, false);
    assert.equal(body.error.code, "NOT_FOUND");
    assert.equal(body.error.message.includes("should-not-echo"), false);
  });
});
