import assert from "node:assert/strict";
import test from "node:test";
import { buildPublicSearchHref } from "../src/config/navigation.ts";
import {
  buildLoginRedirectUrl,
  getSafeReturnPath,
  isSafeInternalPath
} from "../src/lib/redirect-safety.ts";
import { getServerApiBaseUrl } from "../src/lib/server-api-url.ts";

test("open-redirect guards reject external, protocol-relative, backslash, and cross-role paths", () => {
  assert.equal(isSafeInternalPath("/dashboard/analytics?startYear=2024"), true);
  assert.equal(isSafeInternalPath("//evil.example.com"), false);
  assert.equal(isSafeInternalPath("/\\evil.example.com"), false);
  assert.equal(isSafeInternalPath("https://evil.example.com"), false);
  assert.equal(isSafeInternalPath(""), false);

  const safeLogin = buildLoginRedirectUrl("http://localhost:3000/dashboard/profile", "/dashboard/profile", "?tab=bio");
  assert.equal(safeLogin.searchParams.get("next"), "/dashboard/profile?tab=bio");

  const blockedLogin = buildLoginRedirectUrl("http://localhost:3000", "/\\attacker.example", "");
  assert.equal(blockedLogin.searchParams.get("next"), null);

  assert.equal(getSafeReturnPath("/admin/analytics", "STAFF"), "/dashboard");
  assert.equal(getSafeReturnPath("/dashboard/profile", "ADMIN"), "/admin");
  assert.equal(getSafeReturnPath("https://evil.example", "ADMIN"), "/admin");
  assert.equal(getSafeReturnPath("/login?next=/admin", "ADMIN"), "/admin");
  assert.equal(getSafeReturnPath("/dashboard/analytics?startYear=2025", "STAFF"), "/dashboard/analytics?startYear=2025");
});

test("public search URL builder prevents javascript/CRLF control payloads", () => {
  const href = buildPublicSearchHref("staff", "  Dr. Bello\r\n<script>alert(1)</script>  ");
  assert.ok(href.startsWith("/staff?q="));
  assert.equal(href.includes("\r"), false);
  assert.equal(href.includes("\n"), false);
});

test("server API base URL trims trailing slashes and uses loopback fallback cleanly", () => {
  assert.equal(
    getServerApiBaseUrl({ API_INTERNAL_URL: "https://api.aspras.edu///" }),
    "https://api.aspras.edu"
  );
  assert.equal(
    getServerApiBaseUrl({ NODE_ENV: "development" }),
    "http://127.0.0.1:4000"
  );
});
