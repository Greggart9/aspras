import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

process.env.DATABASE_URL ??= "postgresql://aspras:aspras_local@localhost:5432/aspras?schema=public";
process.env.INTELLIGENCE_URL ??= "http://127.0.0.1:8000";
process.env.INTELLIGENCE_TIMEOUT_MS ??= "500";

describe("ASPRAS API foundation", () => {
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
    const { prisma } = await import("../src/config/database");
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await prisma.$disconnect();
  });

  it("GET /api/v1/health returns HTTP 200 with ok status", async () => {
    const response = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(response.status, 200);
    const body = (await response.json()) as { status: string; service: string; success: boolean };
    assert.equal(body.success, true);
    assert.equal(body.status, "ok");
    assert.equal(body.service, "aspras-api");
  });

  it("GET /api/v1/ready returns JSON reporting database and intelligence status", async () => {
    const response = await fetch(`${baseUrl}/api/v1/ready`);
    assert.ok(response.status === 200 || response.status === 503);
    const body = (await response.json()) as {
      database: boolean;
      intelligence: boolean;
      status: string;
    };
    assert.equal(typeof body.database, "boolean");
    assert.equal(typeof body.intelligence, "boolean");
    if (body.database && body.intelligence) {
      assert.equal(response.status, 200);
      assert.equal(body.status, "ready");
    } else {
      assert.equal(response.status, 503);
      assert.equal(body.status, "degraded");
    }
  });

  it("returns standardized 404 JSON for unknown routes", async () => {
    const response = await fetch(`${baseUrl}/api/v1/does-not-exist`);
    assert.equal(response.status, 404);
    const body = (await response.json()) as { success: boolean; error: { code: string } };
    assert.equal(body.success, false);
    assert.equal(body.error.code, "NOT_FOUND");
  });
});
