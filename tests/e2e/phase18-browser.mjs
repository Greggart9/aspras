#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { dirname, resolve } from "node:path";
import { chromium } from "playwright-core";
import axe from "axe-core";

const require = createRequire(resolve("apps/api/package.json"));
const { PrismaClient, Role, UserStatus, PublicationStatus, PublicationType } = require("@prisma/client");
const argon2 = require("argon2");

const macChrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const chromePath = process.env.E2E_CHROME_PATH ?? (existsSync(macChrome) ? macChrome : undefined);
const WEB_PORT = process.env.E2E_WEB_PORT ?? "3300";
const API_PORT = process.env.E2E_API_PORT ?? "4400";
const INT_PORT = process.env.E2E_INTELLIGENCE_PORT ?? "8800";
const WEB_URL = `http://localhost:${WEB_PORT}`;
const API_URL = `http://127.0.0.1:${API_PORT}`;
const INT_URL = `http://127.0.0.1:${INT_PORT}`;

function resolveTestDatabaseUrl() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !/^\/[a-z\d_]+_test$/i.test(new URL(url).pathname)) {
    throw new Error("Set TEST_DATABASE_URL to a migrated, dedicated *_test database.");
  }
  return url;
}

function assertFreePort(port, host) {
  return new Promise((ok, reject) => {
    const server = createServer();
    server.on("error", () => reject(new Error(`E2E port ${port} is unavailable on ${host}.`)));
    server.listen(Number(port), host, () => server.close(ok));
  });
}

async function waitForHttp(url, child, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!child.pid || child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`E2E server exited before ${url} was ready.`);
    }
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function runAxe(page, label) {
  await page.evaluate(axe.source);
  const results = await page.evaluate(async () => {
    return await window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }
    });
  });
  return {
    label,
    url: page.url(),
    violationCount: results.violations.length,
    violations: results.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      description: v.description,
      helpUrl: v.helpUrl,
      nodes: v.nodes.slice(0, 3).map((n) => n.html.slice(0, 140))
    }))
  };
}

async function checkResponsiveOverflow(page, label, widths = [375, 768, 1024, 1280, 1440]) {
  const results = [];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(150);
    const dims = await page.evaluate(() => {
      const offenders = [];
      for (const el of document.querySelectorAll("*")) {
        const rect = el.getBoundingClientRect();
        if (rect.right > window.innerWidth + 1 && rect.width > 0) {
          offenders.push({
            tag: el.tagName,
            cls: String(el.className || "").slice(0, 80),
            right: Math.round(rect.right),
            width: Math.round(rect.width)
          });
          if (offenders.length >= 5) break;
        }
      }
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        offenders
      };
    });
    const overflowPx = Math.max(0, dims.scrollWidth - dims.innerWidth);
    results.push({ width, scrollWidth: dims.scrollWidth, innerWidth: dims.innerWidth, overflowPx, ok: overflowPx <= 1, offenders: dims.offenders });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  return { label, checks: results, allOk: results.every((r) => r.ok) };
}

async function main() {
  const testDbUrl = resolveTestDatabaseUrl();
  const ports = [WEB_PORT, API_PORT, INT_PORT];
  if (new Set(ports).size !== 3 || ports.some((port) => !/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535)) {
    throw new Error("E2E requires three distinct TCP ports in the range 1–65535.");
  }
  const manifest = JSON.parse(readFileSync(resolve("apps/web/.next/routes-manifest.json"), "utf8"));
  const proxy = manifest.rewrites.afterFiles.find((item) => item.source === "/api/v1/:path*");
  if (proxy?.destination !== `${API_URL}/api/v1/:path*`) {
    throw new Error(`Build the web app with API_INTERNAL_URL=${API_URL} before running E2E.`);
  }
  await Promise.all([
    assertFreePort(WEB_PORT, "localhost"),
    assertFreePort(API_PORT, "127.0.0.1"),
    assertFreePort(INT_PORT, "127.0.0.1")
  ]);
  const prisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });
  const suffix = randomUUID().slice(0, 8);
  const internalSecret = randomUUID();
  const passwordPlain = `E2E!${randomUUID()}`;
  const passwordHash = await argon2.hash(passwordPlain);

  const created = { userIds: [], staffIds: [], pubIds: [], deptIds: [], facultyIds: [] };
  const procs = [];

  try {
    // 1. Seed ephemeral E2E fixture records inside aspras_test
    const faculty = await prisma.faculty.create({
      data: {
        code: `E2EF${suffix.slice(0, 4).toUpperCase()}`,
        name: `E2E Faculty ${suffix}`,
        description: "Temporary Phase 18 E2E evaluation faculty.",
        isActive: true
      }
    });
    created.facultyIds.push(faculty.id);

    const dept = await prisma.department.create({
      data: {
        facultyId: faculty.id,
        code: `E2ED${suffix.slice(0, 4).toUpperCase()}`,
        name: `E2E Computing ${suffix}`,
        description: "Temporary Phase 18 E2E computing department.",
        isActive: true
      }
    });
    created.deptIds.push(dept.id);

    const adminEmail = `p18-admin-${suffix}@example.edu`;
    const adminUser = await prisma.user.create({
      data: { email: adminEmail, passwordHash, role: Role.ADMIN, status: UserStatus.ACTIVE }
    });
    created.userIds.push(adminUser.id);

    const staffEmail = `p18-staff-${suffix}@example.edu`;
    const staffUser = await prisma.user.create({
      data: { email: staffEmail, passwordHash, role: Role.STAFF, status: UserStatus.ACTIVE }
    });
    created.userIds.push(staffUser.id);

    const staffProfile = await prisma.academicStaff.create({
      data: {
        userId: staffUser.id,
        staffCode: `P18-${suffix.toUpperCase()}`,
        firstName: "Ngozi",
        lastName: `Okonkwo-${suffix}`,
        academicTitle: "Dr.",
        departmentId: dept.id,
        academicRank: "Senior Lecturer",
        biography: "Researches dependable distributed cloud computing, semantic search systems, and university analytics.",
        specializations: ["Distributed Systems", "Semantic Search"],
        teachingInterests: ["Cloud Architecture", "Databases"],
        publicEmail: true,
        isProfilePublic: true
      }
    });
    created.staffIds.push(staffProfile.id);

    const pub = await prisma.publication.create({
      data: {
        title: `Phase 18 E2E Verified Publication ${suffix}`,
        abstract:
          "An empirical investigation of semantic academic staff discovery engines and multi-label scholarly taxonomy classification in single-university portals.",
        type: PublicationType.JOURNAL_ARTICLE,
        year: 2025,
        venue: "African Journal of Computing Systems",
        doi: `10.9999/aspras.p18.${suffix}`,
        keywords: ["semantic search", "academic profiling", "pgvector"],
        status: PublicationStatus.VERIFIED,
        submissionRevision: 1,
        submittedAt: new Date(),
        verifiedAt: new Date(),
        submittedById: staffProfile.id,
        authors: {
          create: [{ staffId: staffProfile.id, name: `Dr. Ngozi Okonkwo-${suffix}`, position: 1 }]
        }
      }
    });
    created.pubIds.push(pub.id);

    // 2. Launch FastAPI intelligence service, Express API (test DB), and Next.js production server
    const intProc = spawn(
      resolve(process.cwd(), "apps/intelligence/.venv/bin/python"),
      ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", INT_PORT],
      {
        cwd: resolve(process.cwd(), "apps/intelligence"),
        env: { ...process.env, APP_ENV: "test", INTELLIGENCE_INTERNAL_SECRET: internalSecret, INTELLIGENCE_LOCAL_FILES_ONLY: "true" },
        detached: true,
        stdio: ["ignore", "ignore", "inherit"]
      }
    );
    procs.push(intProc);

    const apiProc = spawn(
      "node",
      ["dist/server.js"],
      {
        cwd: resolve(process.cwd(), "apps/api"),
        env: {
          ...process.env,
          NODE_ENV: "production",
          HOST: "127.0.0.1",
          PORT: API_PORT,
          DATABASE_URL: testDbUrl,
          APP_URL: WEB_URL,
          WEB_ORIGIN: WEB_URL,
          CORS_ALLOWED_ORIGINS: WEB_URL,
          EMAIL_PROVIDER: "resend",
          EMAIL_FROM: "ASPRAS E2E <no-reply@example.test>",
          RESEND_API_KEY: `re_test_${suffix}`,
          PROFILE_IMAGE_STORAGE_PROVIDER: "local",
          INTELLIGENCE_WORKER_ENABLED: "false",
          INTELLIGENCE_SERVICE_URL: INT_URL,
          INTELLIGENCE_INTERNAL_SECRET: internalSecret,
          SESSION_COOKIE_NAME: "aspras_session",
          CSRF_COOKIE_NAME: "aspras_csrf"
        },
        detached: true,
        stdio: ["ignore", "ignore", "inherit"]
      }
    );
    procs.push(apiProc);

    const webProc = spawn(
      resolve(process.cwd(), "apps/web/node_modules/.bin/next"),
      ["start", "--hostname", "localhost", "-p", WEB_PORT],
      {
        cwd: resolve(process.cwd(), "apps/web"),
        env: {
          ...process.env,
          NODE_ENV: "production",
          API_INTERNAL_URL: API_URL,
          SESSION_COOKIE_NAME: "__Host-aspras_session"
        },
        detached: true,
        stdio: ["ignore", "ignore", "inherit"]
      }
    );
    procs.push(webProc);

    await Promise.all([
      waitForHttp(`${INT_URL}/health`, intProc, 60000),
      waitForHttp(`${API_URL}/api/v1/health`, apiProc, 30000)
    ]);
    await waitForHttp(`${WEB_URL}/api/v1/health`, webProc, 30000);
    assert.equal((await fetch(`${WEB_URL}/favicon.ico`)).status, 200, "Expected the site icon to load");

    const browser = await chromium.launch({
      executablePath: chromePath,
      headless: true
    });

    const report = {
      generatedAt: new Date().toISOString(),
      browser: "Google Chrome (local system executable via playwright-core)",
      routesChecked: [],
      prodDevRouteCheck: {},
      journeys: [],
      accessibilityScans: [],
      responsiveChecks: []
    };

    try {
      const pageErrors = [];
      const consoleErrors = [];
      const unexpectedHttpErrors = [];
      let anonymousSessionResponses = 0;
      let collectErrors = false;

      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await context.newPage();
      page.on("pageerror", (err) => pageErrors.push(err.message));
      page.on("response", (res) => {
        if (!collectErrors || res.status() < 400) return;
        if (res.status() === 401 && new URL(res.url()).pathname === "/api/v1/auth/me") {
          anonymousSessionResponses += 1;
          return;
        }
        unexpectedHttpErrors.push(`${res.status()} ${res.url()}`);
      });
      page.on("console", (msg) => {
        if (collectErrors && msg.type() === "error") {
          consoleErrors.push(msg.text());
        }
      });

      // Verify dev-only routes return 404 in production
      for (const devPath of ["/dev/design-system", "/dev/layouts"]) {
        const res = await page.goto(`${WEB_URL}${devPath}`, { waitUntil: "domcontentloaded" });
        report.prodDevRouteCheck[devPath] = res?.status() ?? 0;
        assert.equal(res?.status(), 404, `Expected ${devPath} to return 404 in production`);
      }

      collectErrors = true;

      // Public routes
      const publicRoutes = [
        "/",
        "/staff",
        `/staff/${staffProfile.id}`,
        "/publications",
        `/publications/${pub.id}`,
        "/login",
        "/forgot-password",
        "/reset-password",
        "/activate-account"
      ];

      for (const path of publicRoutes) {
        const res = await page.goto(`${WEB_URL}${path}`, { waitUntil: "networkidle" });
        const status = res?.status() ?? 0;
        report.routesChecked.push({ path, role: "anonymous", status, finalUrl: page.url() });
        assert.equal(status, 200, `Expected 200 on ${path}`);
      }

      // Public search -> directory -> profile journey
      await page.goto(`${WEB_URL}/`, { waitUntil: "networkidle" });
      report.accessibilityScans.push(await runAxe(page, "public_home"));
      report.responsiveChecks.push(await checkResponsiveOverflow(page, "public_home"));

      const navbar = page.getByRole("navigation", { name: "Public navigation" });
      const staffLink = navbar.getByRole("link", { name: "Academic Staff" });
      const publicationsLink = navbar.getByRole("link", { name: "Research Publications" });
      const getLinkStyle = (link) => link.evaluate((element) => {
        const style = getComputedStyle(element);
        return [style.backgroundColor, style.textDecorationLine];
      });
      await staffLink.hover();
      assert.deepEqual(await getLinkStyle(staffLink), ["rgba(0, 0, 0, 0)", "none"]);

      await navbar.evaluate((element) => {
        element.querySelector('a[href="/staff"]').click();
        element.querySelector('a[href="/publications"]').click();
      });
      await page.waitForURL(`${WEB_URL}/publications`);
      await page.locator("[data-curtain-state]").waitFor({ state: "detached" });
      assert.equal(await publicationsLink.getAttribute("aria-current"), "page");
      assert.deepEqual(await getLinkStyle(publicationsLink), ["rgba(0, 0, 0, 0)", "none"]);
      await page.goBack();
      await page.waitForURL(`${WEB_URL}/`);
      await page.goForward();
      await page.waitForURL(`${WEB_URL}/publications`);
      await navbar.evaluate((element) => {
        element.querySelector('a[href="/staff"]').click();
        history.back();
      });
      await page.waitForURL(`${WEB_URL}/`);
      await page.locator("[data-curtain-state]").waitFor({ state: "detached" });
      report.journeys.push({ name: "curtain_rapid_navigation_and_history", ok: true });

      await page.setViewportSize({ width: 375, height: 900 });
      await page.getByRole("button", { name: "Open public navigation" }).click();
      const drawer = page.getByRole("dialog", { name: "Explore ASPRAS" });
      await drawer.getByRole("link", { name: "Academic Staff" }).click();
      await page.waitForURL(`${WEB_URL}/staff`);
      await drawer.waitFor({ state: "hidden" });
      await page.locator("[data-curtain-state]").waitFor({ state: "detached" });
      report.journeys.push({ name: "mobile_drawer_closes_on_navigation", ok: true });

      await page.setViewportSize({ width: 1280, height: 900 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.evaluate(() => {
        new MutationObserver(() => {
          if (document.querySelector("[data-curtain-state]")) document.body.dataset.curtainShown = "true";
        }).observe(document.body, { childList: true, subtree: true });
      });
      await publicationsLink.click();
      await page.waitForURL(`${WEB_URL}/publications`);
      assert.equal(await page.locator("body").getAttribute("data-curtain-shown"), null);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      report.journeys.push({ name: "reduced_motion_navigation", ok: true });

      await page.goto(`${WEB_URL}/staff?q=${encodeURIComponent(suffix)}`, { waitUntil: "networkidle" });
      await page.getByText(`Okonkwo-${suffix}`).first().waitFor({ timeout: 10000 });
      report.journeys.push({ name: "public_staff_search_filter", ok: true });
      report.accessibilityScans.push(await runAxe(page, "public_staff_directory"));
      report.responsiveChecks.push(await checkResponsiveOverflow(page, "public_staff_directory"));

      await page.goto(`${WEB_URL}/staff/${staffProfile.id}`, { waitUntil: "networkidle" });
      report.accessibilityScans.push(await runAxe(page, "public_staff_profile"));
      report.responsiveChecks.push(await checkResponsiveOverflow(page, "public_staff_profile"));

      await page.goto(`${WEB_URL}/publications`, { waitUntil: "networkidle" });
      report.accessibilityScans.push(await runAxe(page, "public_publications_directory"));
      await page.goto(`${WEB_URL}/publications/${pub.id}`, { waitUntil: "networkidle" });
      report.accessibilityScans.push(await runAxe(page, "public_publication_detail"));

      // Unauthenticated protected routes must redirect cleanly to /login
      for (const protectedPath of ["/dashboard", "/admin"]) {
        await page.goto(`${WEB_URL}${protectedPath}`, { waitUntil: "domcontentloaded" });
        assert.ok(new URL(page.url()).pathname === "/login", `Expected redirect to /login for ${protectedPath}`);
        report.routesChecked.push({ path: protectedPath, role: "anonymous_redirect", status: 307, finalUrl: page.url() });
      }

      await page.goto(`${WEB_URL}/login`, { waitUntil: "networkidle" });
      report.accessibilityScans.push(await runAxe(page, "auth_login"));
      report.responsiveChecks.push(await checkResponsiveOverflow(page, "auth_login"));

      // Staff Sign-in & Protected Staff Portal Routes (8 routes)
      await page.getByLabel(/Institutional email address/i).fill(staffEmail);
      await page.getByLabel(/^Password/i).fill(passwordPlain);
      await page.getByRole("button", { name: /sign in/i }).click();
      await page.waitForURL("**/dashboard", { timeout: 15000 });
      const sessionCookie = (await context.cookies()).find((cookie) => cookie.name === "__Host-aspras_session");
      assert.ok(sessionCookie?.secure && sessionCookie.httpOnly && sessionCookie.path === "/");
      report.journeys.push({ name: "staff_login_redirect", ok: true });

      const staffRoutes = [
        "/dashboard",
        "/dashboard/profile",
        "/dashboard/publications",
        "/dashboard/publications/new",
        `/dashboard/publications/${pub.id}/edit`,
        "/dashboard/collaborators",
        "/dashboard/analytics",
        "/dashboard/settings"
      ];
      for (const path of staffRoutes) {
        const res = await page.goto(`${WEB_URL}${path}`, { waitUntil: "networkidle" });
        const status = res?.status() ?? 0;
        assert.equal(status, 200, `Expected 200 on staff route ${path}`);
        assert.ok(!new URL(page.url()).pathname.startsWith("/login"), `Unexpected login redirect on ${path}`);
        report.routesChecked.push({ path, role: "STAFF", status, finalUrl: page.url() });
      }

      // Cross-role block: STAFF visiting /admin redirects away
      await page.goto(`${WEB_URL}/admin`, { waitUntil: "domcontentloaded" });
      assert.ok(!new URL(page.url()).pathname.startsWith("/admin"), "STAFF should not stay on /admin");
      report.journeys.push({ name: "staff_cannot_access_admin", ok: true });

      await page.goto(`${WEB_URL}/dashboard`, { waitUntil: "networkidle" });
      report.accessibilityScans.push(await runAxe(page, "staff_dashboard"));
      report.responsiveChecks.push(await checkResponsiveOverflow(page, "staff_dashboard"));

      await page.goto(`${WEB_URL}/dashboard/analytics`, { waitUntil: "networkidle" });
      report.accessibilityScans.push(await runAxe(page, "staff_analytics"));

      // Clear cookies cleanly (or test UI sign out if menu present) -> Admin context
      const adminContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const adminPage = await adminContext.newPage();
      await adminPage.goto(`${WEB_URL}/login`, { waitUntil: "networkidle" });
      await adminPage.getByLabel(/Institutional email address/i).fill(adminEmail);
      await adminPage.getByLabel(/^Password/i).fill(passwordPlain);
      await adminPage.getByRole("button", { name: /sign in/i }).click();
      await adminPage.waitForURL("**/admin", { timeout: 15000 });
      report.journeys.push({ name: "admin_login_redirect", ok: true });

      const adminRoutes = [
        "/admin",
        "/admin/departments",
        "/admin/staff",
        "/admin/staff/new",
        `/admin/staff/${staffProfile.id}`,
        "/admin/publications",
        `/admin/publications/${pub.id}`,
        "/admin/analytics",
        "/admin/settings"
      ];
      for (const path of adminRoutes) {
        const res = await adminPage.goto(`${WEB_URL}${path}`, { waitUntil: "networkidle" });
        const status = res?.status() ?? 0;
        assert.equal(status, 200, `Expected 200 on admin route ${path}`);
        assert.ok(new URL(adminPage.url()).pathname === path, `Expected to stay on ${path}, landed on ${adminPage.url()}`);
        report.routesChecked.push({ path, role: "ADMIN", status, finalUrl: adminPage.url() });
      }

      await adminPage.goto(`${WEB_URL}/admin`, { waitUntil: "networkidle" });
      report.accessibilityScans.push(await runAxe(adminPage, "admin_dashboard"));
      report.responsiveChecks.push(await checkResponsiveOverflow(adminPage, "admin_dashboard"));

      await adminPage.goto(`${WEB_URL}/admin/analytics`, { waitUntil: "networkidle" });
      report.accessibilityScans.push(await runAxe(adminPage, "admin_analytics"));

      // Verify interactive sign-out revokes session and returns to login/public
      await adminPage.getByRole("button", { name: /account menu/i }).click();
      await adminPage.getByRole("menuitem", { name: /sign out/i }).click();
      await adminPage.waitForURL((u) => u.pathname === "/login" || u.pathname === "/", { timeout: 10000 });
      await adminPage.goto(`${WEB_URL}/admin`, { waitUntil: "domcontentloaded" });
      assert.equal(new URL(adminPage.url()).pathname, "/login", "Signed-out user must redirect to /login");
      report.journeys.push({ name: "admin_signout_session_revocation", ok: true });

      report.runtimeErrors = { pageErrors, consoleErrors, unexpectedHttpErrors, anonymousSessionResponses };
      report.totalAxeViolations = report.accessibilityScans.reduce((acc, s) => acc + s.violationCount, 0);
      report.allResponsiveOk = report.responsiveChecks.every((r) => r.allOk);
      report.uniqueMvpRoutesVerified = new Set(
        report.routesChecked.filter((r) => r.status === 200).map((r) => r.path)
      ).size;

      const outPath = resolve(process.env.E2E_REPORT_PATH ?? "apps/intelligence/evaluation/results/phase18-e2e-a11y.json");
      mkdirSync(dirname(outPath), { recursive: true });
      writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n", "utf8");
      console.log(JSON.stringify({
        uniqueMvpRoutesVerified: report.uniqueMvpRoutesVerified,
        totalAxeViolations: report.totalAxeViolations,
        allResponsiveOk: report.allResponsiveOk,
        pageErrorCount: pageErrors.length,
        consoleErrorCount: consoleErrors.length,
        unexpectedHttpErrors,
        anonymousSessionResponses
      }, null, 2));

      assert.equal(report.totalAxeViolations, 0, "Expected 0 WCAG 2.2 AA axe-core violations");
      assert.equal(report.allResponsiveOk, true, "Expected 0 responsive horizontal overflows (375px-1440px)");
      assert.equal(pageErrors.length, 0, "Expected 0 uncaught runtime page errors");
      assert.deepEqual(unexpectedHttpErrors, [], "Expected only anonymous session checks to return HTTP errors");

      await adminContext.close();
      await context.close();
    } finally {
      await browser.close();
    }
  } finally {
    for (const p of procs) {
      try {
        if (p.pid) process.kill(-p.pid, "SIGTERM");
      } catch {
        try {
          p.kill("SIGTERM");
        } catch {
          // ignore
        }
      }
    }
    // Cleanup temporary fixture records
    try {
      await prisma.publication.deleteMany({ where: { id: { in: created.pubIds } } });
      await prisma.academicStaff.deleteMany({ where: { id: { in: created.staffIds } } });
      await prisma.session.deleteMany({ where: { userId: { in: created.userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: created.userIds } } });
      await prisma.department.deleteMany({ where: { id: { in: created.deptIds } } });
      await prisma.faculty.deleteMany({ where: { id: { in: created.facultyIds } } });
    } finally {
      await prisma.$disconnect();
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
