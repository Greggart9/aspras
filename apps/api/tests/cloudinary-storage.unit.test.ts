import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import { parseEnv } from "../src/config/env";
import {
  createCloudinaryProfilePhotoStorage,
  signCloudinaryParams
} from "../src/integrations/storage/profile-photo.storage";

const BASE_ENV: NodeJS.ProcessEnv = {
  NODE_ENV: "development",
  DATABASE_URL: "postgresql://user:pass@localhost:5432/aspras",
  WEB_ORIGIN: "http://localhost:3000"
};

describe("Cloudinary environment validation", () => {
  it("accepts cloudinary storage when all credentials are provided", () => {
    const parsed = parseEnv({
      ...BASE_ENV,
      PROFILE_IMAGE_STORAGE_PROVIDER: "cloudinary",
      CLOUDINARY_CLOUD_NAME: "demo-cloud",
      CLOUDINARY_API_KEY: "1234567890",
      CLOUDINARY_API_SECRET: "super-secret-value",
      CLOUDINARY_FOLDER: "aspras/prod-avatars"
    });

    assert.equal(parsed.PROFILE_IMAGE_STORAGE_PROVIDER, "cloudinary");
    assert.equal(parsed.CLOUDINARY_CLOUD_NAME, "demo-cloud");
    assert.equal(parsed.CLOUDINARY_FOLDER, "aspras/prod-avatars");
  });

  it("rejects cloudinary storage when credentials are incomplete", () => {
    assert.throws(
      () =>
        parseEnv({
          ...BASE_ENV,
          PROFILE_IMAGE_STORAGE_PROVIDER: "cloudinary",
          CLOUDINARY_CLOUD_NAME: "demo-cloud"
        }),
      /CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET are required/
    );
  });
});

describe("Cloudinary profile photo storage adapter", () => {
  it("computes deterministic sorted SHA-1 signatures", () => {
    const sig = signCloudinaryParams(
      {
        timestamp: 1700000000,
        public_id: "aspras/profile-photos/abc",
        type: "private",
        file: "ignored",
        api_key: "ignored",
        signature: "ignored"
      },
      "my_secret"
    );

    const expected = createHash("sha1")
      .update("public_id=aspras/profile-photos/abc&timestamp=1700000000&type=private" + "my_secret")
      .digest("hex");
    assert.equal(sig, expected);
  });

  it("stores authenticated photos and supports reading and removing legacy private photos", async () => {
    const calls: Array<{ url: string; type: string | null }> = [];
    const sampleBytes = Buffer.from("RIFFxxxxWEBP", "utf8");
    const validKey = "11111111-2222-4333-8444-555555555555.webp";
    let storedType: string | null = null;

    const storage = createCloudinaryProfilePhotoStorage(
      {
        cloudName: "demo-cloud",
        apiKey: "key-123",
        apiSecret: "secret-456",
        folder: "/aspras/staff/"
      },
      async (input, init) => {
        const url = String(input);
        const body = init?.body;
        const type = body instanceof FormData || body instanceof URLSearchParams
          ? String(body.get("type"))
          : new URL(url).searchParams.get("type");
        calls.push({ url, type });

        if (url.endsWith("/image/upload")) {
          storedType = type;
          return new Response("{}", { status: 200 });
        }
        if (url.includes("/image/download")) {
          return type === storedType ? new Response(sampleBytes) : new Response(null, { status: 404 });
        }
        if (url.endsWith("/image/destroy")) {
          if (type !== storedType) return Response.json({ result: "not found" });
          storedType = null;
          return Response.json({ result: "ok" });
        }
        return new Response("Unexpected URL", { status: 500 });
      }
    );

    await storage.save(validKey, sampleBytes);
    assert.deepEqual(await storage.read(validKey), sampleBytes);
    storedType = "private";
    assert.deepEqual(await storage.read(validKey), sampleBytes);
    await storage.remove(validKey);
    assert.equal(await storage.read(validKey), null);
    assert.equal(calls[0]?.url, "https://api.cloudinary.com/v1_1/demo-cloud/image/upload");
    assert.match(calls[1]?.url ?? "", /public_id=aspras%2Fstaff%2F11111111-2222-4333-8444-555555555555/);
    assert.equal(calls[4]?.url, "https://api.cloudinary.com/v1_1/demo-cloud/image/destroy");
    assert.deepEqual(calls.map(({ type }) => type), [
      "authenticated", "authenticated", "authenticated", "private", "authenticated", "private", "authenticated", "private"
    ]);
  });

  it("rejects invalid storage keys consistently with local adapter", async () => {
    const storage = createCloudinaryProfilePhotoStorage({
      cloudName: "demo-cloud",
      apiKey: "key-123",
      apiSecret: "secret-456"
    });

    assert.equal(storage.isValidKey("../escape.webp"), false);
    assert.equal(await storage.read("../escape.webp"), null);
    await assert.rejects(() => storage.save("../escape.webp", Buffer.from("x")), /Invalid profile photograph/);
  });
});
