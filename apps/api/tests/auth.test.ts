import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { after, before, describe, it } from "node:test";
import { AccountTokenPurpose, Role, UserStatus } from "@prisma/client";
import { DevelopmentEmailProvider } from "../src/integrations/email/development.provider";
import { createEmailService } from "../src/integrations/email/email.client";
import { createAccountTokenService } from "../src/modules/auth/account-token.service";
import type {
  AtomicActivationResult,
  AtomicPasswordResetResult,
  AuthRepository,
  AuthUserRecord,
  SessionWithUserRecord
} from "../src/modules/auth/auth.types";
import { createInvitationService } from "../src/modules/auth/invitation.service";
import { FORGOT_PASSWORD_GENERIC_MESSAGE } from "../src/modules/auth/password-reset.service";
import { assertSelfOrAdmin, authorize } from "../src/middleware/authorize";
import { sendSuccess } from "../src/utils/api-response";
import { hashPassword, validatePasswordPolicy, verifyPassword } from "../src/utils/password";

process.env.DATABASE_URL ??= "postgresql://aspras:aspras_local@localhost:5432/aspras?schema=public";
process.env.APP_URL ??= "http://localhost:3000";
process.env.CORS_ALLOWED_ORIGINS ??= "http://localhost:3000";

interface InMemorySession {
  id: string;
  userId: string;
  tokenHash: string;
  userAgent: string | null;
  expiresAt: Date;
  lastActivityAt: Date;
  revokedAt: Date | null;
}

interface InMemoryToken {
  id: string;
  userId: string;
  purpose: AccountTokenPurpose;
  tokenHash: string;
  expiresAt: Date;
  consumedAt: Date | null;
}

function createInMemoryAuthRepository(initialUsers: AuthUserRecord[]) {
  const users = new Map<string, AuthUserRecord>(initialUsers.map((u) => [u.id, { ...u }]));
  const sessions = new Map<string, InMemorySession>();
  const tokens = new Map<string, InMemoryToken>();

  const repo: AuthRepository = {
    async findUserByEmail(normalizedEmail) {
      for (const user of users.values()) {
        if (user.email.toLowerCase() === normalizedEmail) return { ...user };
      }
      return null;
    },
    async findUserById(userId) {
      const user = users.get(userId);
      return user ? { ...user } : null;
    },
    async updateLastLogin() {
      return;
    },
    async createSession({ userId, tokenHash, userAgent, expiresAt, now }) {
      const id = randomUUID();
      sessions.set(id, {
        id,
        userId,
        tokenHash,
        userAgent,
        expiresAt,
        lastActivityAt: now,
        revokedAt: null
      });
      return { id, expiresAt };
    },
    async findSessionWithUserByTokenHash(tokenHash): Promise<SessionWithUserRecord | null> {
      for (const session of sessions.values()) {
        if (session.tokenHash === tokenHash) {
          const user = users.get(session.userId);
          if (!user) return null;
          return { ...session, user: { ...user } };
        }
      }
      return null;
    },
    async touchSessionActivity(sessionId, at) {
      const s = sessions.get(sessionId);
      if (s) s.lastActivityAt = at;
    },
    async revokeSessionById(sessionId, at) {
      const s = sessions.get(sessionId);
      if (s && s.revokedAt === null) s.revokedAt = at;
    },
    async revokeSessionByTokenHash(tokenHash, at) {
      for (const s of sessions.values()) {
        if (s.tokenHash === tokenHash && s.revokedAt === null) s.revokedAt = at;
      }
    },
    async revokeAllUserSessions(userId, at) {
      let count = 0;
      for (const s of sessions.values()) {
        if (s.userId === userId && s.revokedAt === null) {
          s.revokedAt = at;
          count++;
        }
      }
      return count;
    },
    async replaceAccountToken({ userId, purpose, tokenHash, expiresAt, now }) {
      for (const t of tokens.values()) {
        if (t.userId === userId && t.purpose === purpose && t.consumedAt === null) {
          t.consumedAt = now;
        }
      }
      const id = randomUUID();
      tokens.set(id, { id, userId, purpose, tokenHash, expiresAt, consumedAt: null });
      return { id, expiresAt };
    },
    async consumeActivationTokenAndActivateUser({
      tokenHash,
      passwordHash,
      now
    }): Promise<AtomicActivationResult> {
      let found: InMemoryToken | undefined;
      for (const t of tokens.values()) {
        if (t.tokenHash === tokenHash) {
          found = t;
          break;
        }
      }
      if (!found || found.purpose !== AccountTokenPurpose.ACCOUNT_ACTIVATION || found.consumedAt !== null || found.expiresAt <= now) {
        return { ok: false, reason: "INVALID_TOKEN" };
      }
      const user = users.get(found.userId);
      if (!user || user.status !== UserStatus.INVITED) {
        return { ok: false, reason: "INELIGIBLE_ACCOUNT" };
      }
      found.consumedAt = now;
      user.passwordHash = passwordHash;
      user.status = UserStatus.ACTIVE;
      for (const t of tokens.values()) {
        if (t.userId === user.id && t.purpose === AccountTokenPurpose.ACCOUNT_ACTIVATION && t.consumedAt === null) {
          t.consumedAt = now;
        }
      }
      return { ok: true, userId: user.id };
    },
    async consumeResetTokenAndUpdatePassword({
      tokenHash,
      passwordHash,
      now
    }): Promise<AtomicPasswordResetResult> {
      let found: InMemoryToken | undefined;
      for (const t of tokens.values()) {
        if (t.tokenHash === tokenHash) {
          found = t;
          break;
        }
      }
      if (!found || found.purpose !== AccountTokenPurpose.PASSWORD_RESET || found.consumedAt !== null || found.expiresAt <= now) {
        return { ok: false, reason: "INVALID_TOKEN" };
      }
      const user = users.get(found.userId);
      if (!user || user.status !== UserStatus.ACTIVE) {
        return { ok: false, reason: "INELIGIBLE_ACCOUNT" };
      }
      found.consumedAt = now;
      user.passwordHash = passwordHash;
      for (const s of sessions.values()) {
        if (s.userId === user.id && s.revokedAt === null) s.revokedAt = now;
      }
      return { ok: true, userId: user.id };
    },
    async updatePasswordAndRevokeSessions({ userId, passwordHash, now }) {
      const user = users.get(userId);
      if (user) user.passwordHash = passwordHash;
      for (const s of sessions.values()) {
        if (s.userId === userId && s.revokedAt === null) s.revokedAt = now;
      }
      for (const t of tokens.values()) {
        if (t.userId === userId && t.purpose === AccountTokenPurpose.PASSWORD_RESET && t.consumedAt === null) {
          t.consumedAt = now;
        }
      }
    },
    async cleanupExpiredRecords(now) {
      let sessionsDeleted = 0;
      for (const [id, s] of sessions.entries()) {
        if (s.expiresAt <= now || s.revokedAt !== null) {
          sessions.delete(id);
          sessionsDeleted++;
        }
      }
      let tokensDeleted = 0;
      for (const [id, t] of tokens.entries()) {
        if (t.expiresAt <= now || t.consumedAt !== null) {
          tokens.delete(id);
          tokensDeleted++;
        }
      }
      return { sessionsDeleted, tokensDeleted };
    }
  };

  return { repo, users, sessions, tokens };
}

function parseSetCookies(response: Response): Record<string, { value: string; raw: string }> {
  const result: Record<string, { value: string; raw: string }> = {};
  const headers = response.headers.getSetCookie();
  for (const raw of headers) {
    const [pair] = raw.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) {
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      result[name] = { value, raw };
    }
  }
  return result;
}

describe("Password hashing and policy", () => {
  it("hashes with Argon2id, verifies accurately, and does not truncate long passwords", async () => {
    const p1 = "correct horse battery staple academic research 2026 " + "x".repeat(60) + "A";
    const p2 = "correct horse battery staple academic research 2026 " + "x".repeat(60) + "B";
    const hash = await hashPassword(p1);
    assert.ok(hash.startsWith("$argon2id$"));
    assert.equal(await verifyPassword(hash, p1), true);
    assert.equal(await verifyPassword(hash, p2), false);
    assert.equal(await verifyPassword("not-a-hash", p1), false);
  });

  it("enforces 15-128 char policy, permits spaces & Unicode, and rejects common phrases", () => {
    assert.equal(validatePasswordPolicy("short123456789").valid, false);
    assert.equal(validatePasswordPolicy("a".repeat(129)).valid, false);
    assert.equal(validatePasswordPolicy("password12345678").valid, false);
    assert.equal(validatePasswordPolicy("aaaaaaaaaaaaaaa").valid, false);
    assert.equal(
      validatePasswordPolicy("research.user@example.edu", { email: "research.user@example.edu" }).valid,
      false
    );
    assert.equal(validatePasswordPolicy("campus library café 2026!").valid, true);
  });
});

describe("Authentication, authorization, sessions, tokens, CSRF, and rate limiting", () => {
  const adminPassword = "campus-admin-passphrase-2026!";
  const staffPassword = "academic-staff-passphrase-2026!";
  let currentTime = new Date("2026-06-01T12:00:00.000Z");
  let mailDir: string;
  let server: Server;
  let baseUrl: string;
  let store: ReturnType<typeof createInMemoryAuthRepository>;

  before(async () => {
    mailDir = await mkdtemp(path.join(os.tmpdir(), "aspras-mail-test-"));
    const adminHash = await hashPassword(adminPassword);
    const staffHash = await hashPassword(staffPassword);

    store = createInMemoryAuthRepository([
      {
        id: "user-admin-1",
        email: "admin@example.edu",
        passwordHash: adminHash,
        role: Role.ADMIN,
        status: UserStatus.ACTIVE,
        staff: null
      },
      {
        id: "user-staff-1",
        email: "staff.active@example.edu",
        passwordHash: staffHash,
        role: Role.STAFF,
        status: UserStatus.ACTIVE,
        staff: {
          id: "staff-profile-1",
          firstName: "Amara",
          lastName: "Okafor",
          academicTitle: "Prof.",
          photoUrl: null
        }
      },
      {
        id: "user-staff-invited",
        email: "staff.invited@example.edu",
        passwordHash: null,
        role: Role.STAFF,
        status: UserStatus.INVITED,
        staff: {
          id: "staff-profile-2",
          firstName: "Daniel",
          lastName: "Mensah",
          academicTitle: "Dr.",
          photoUrl: null
        }
      },
      {
        id: "user-staff-inactive",
        email: "staff.inactive@example.edu",
        passwordHash: staffHash,
        role: Role.STAFF,
        status: UserStatus.INACTIVE,
        staff: {
          id: "staff-profile-3",
          firstName: "Olumide",
          lastName: "Balogun",
          academicTitle: "Dr.",
          photoUrl: null
        }
      }
    ]);

    const emailSvc = createEmailService(new DevelopmentEmailProvider(mailDir));
    const { createApp } = await import("../src/app");
    const testApp = createApp({
      enableRateLimit: false,
      routerDeps: {
        authRepository: store.repo,
        emailService: emailSvc,
        authClock: () => new Date(currentTime.getTime()),
        authRateLimitOptions: { enabled: false }
      },
      mountExtraRoutes(apiApp, { authenticate }) {
        apiApp.get("/api/v1/_test/admin-only", authenticate, authorize(Role.ADMIN), (req, res) => {
          sendSuccess(res, { ok: true, role: req.auth?.user.role });
        });
        apiApp.get("/api/v1/_test/staff-only", authenticate, authorize(Role.STAFF), (req, res) => {
          sendSuccess(res, { ok: true, role: req.auth?.user.role });
        });
        apiApp.get<{ staffId: string }>("/api/v1/_test/staff-record/:staffId", authenticate, (req, res) => {
          assertSelfOrAdmin(req, req.params.staffId);
          sendSuccess(res, { ok: true, staffId: req.params.staffId });
        });
      }
    });

    server = await new Promise<Server>((resolve) => {
      const instance = testApp.listen(0, "127.0.0.1", () => resolve(instance));
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await rm(mailDir, { recursive: true, force: true });
  });

  async function loginAs(email: string, password: string) {
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({ email, password })
    });
    const cookies = parseSetCookies(res);
    const body = (await res.json()) as Record<string, unknown>;
    return { res, cookies, body };
  }

  it("authenticates ACTIVE admin & staff, sets HttpOnly session cookie, and rejects invalid/invited/inactive accounts", async () => {
    const adminLogin = await loginAs("ADMIN@EXAMPLE.EDU", adminPassword);
    assert.equal(adminLogin.res.status, 200);
    assert.ok(adminLogin.cookies.aspras_session?.raw.includes("HttpOnly"));
    assert.ok(adminLogin.cookies.aspras_session?.raw.includes("SameSite=Lax"));
    assert.ok(adminLogin.cookies.aspras_csrf?.value);
    assert.equal(JSON.stringify(adminLogin.body).includes("passwordHash"), false);
    assert.equal(JSON.stringify(adminLogin.body).includes(adminLogin.cookies.aspras_session.value), false);

    // Rejects wrong password, unknown email, invited, and inactive with identical 401 code
    for (const [email, pwd] of [
      ["admin@example.edu", "wrong-password-123456"],
      ["nobody@example.edu", adminPassword],
      ["staff.invited@example.edu", staffPassword],
      ["staff.inactive@example.edu", staffPassword]
    ]) {
      const attempt = await loginAs(email, pwd);
      assert.equal(attempt.res.status, 401);
      assert.equal((attempt.body.error as { code: string }).code, "INVALID_CREDENTIALS");
    }

    // Rejects client-supplied role field
    const roleAttempt = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({ email: "staff.active@example.edu", password: staffPassword, role: "ADMIN" })
    });
    assert.equal(roleAttempt.status, 400);
  });

  it("enforces session validation, expiry, idle timeout, deactivation denial, and logout revocation", async () => {
    const { cookies } = await loginAs("staff.active@example.edu", staffPassword);
    const cookieHeader = `aspras_session=${cookies.aspras_session.value}; aspras_csrf=${cookies.aspras_csrf.value}`;

    const meOk = await fetch(`${baseUrl}/api/v1/auth/me`, { headers: { Cookie: cookieHeader } });
    assert.equal(meOk.status, 200);
    assert.ok(meOk.headers.get("cache-control")?.includes("no-store"));
    const meBody = (await meOk.json()) as { data: { user: { role: string; displayName: string } } };
    assert.equal(meBody.data.user.role, "STAFF");
    assert.equal(meBody.data.user.displayName, "Prof. Amara Okafor");

    // Missing & tampered tokens fail closed
    assert.equal((await fetch(`${baseUrl}/api/v1/auth/me`)).status, 401);
    assert.equal(
      (await fetch(`${baseUrl}/api/v1/auth/me`, { headers: { Cookie: `aspras_session=${"0".repeat(64)}` } })).status,
      401
    );

    // Idle timeout (> 24h) expires session
    const savedTime = currentTime;
    currentTime = new Date(savedTime.getTime() + 25 * 60 * 60 * 1000);
    const expiredRes = await fetch(`${baseUrl}/api/v1/auth/me`, { headers: { Cookie: cookieHeader } });
    assert.equal(expiredRes.status, 401);
    assert.equal(((await expiredRes.json()) as { error: { code: string } }).error.code, "SESSION_EXPIRED");
    currentTime = savedTime;

    // Fresh session revoked on logout
    const second = await loginAs("staff.active@example.edu", staffPassword);
    const secondCookie = `aspras_session=${second.cookies.aspras_session.value}; aspras_csrf=${second.cookies.aspras_csrf.value}`;
    const logoutRes = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: "POST",
      headers: {
        Cookie: secondCookie,
        Origin: "http://localhost:3000",
        "X-CSRF-Token": second.cookies.aspras_csrf.value
      }
    });
    assert.equal(logoutRes.status, 200);
    assert.equal((await fetch(`${baseUrl}/api/v1/auth/me`, { headers: { Cookie: secondCookie } })).status, 401);

    // Deactivating account immediately denies existing session
    const third = await loginAs("staff.active@example.edu", staffPassword);
    const thirdCookie = `aspras_session=${third.cookies.aspras_session.value}`;
    store.users.get("user-staff-1")!.status = UserStatus.INACTIVE;
    assert.equal((await fetch(`${baseUrl}/api/v1/auth/me`, { headers: { Cookie: thirdCookie } })).status, 401);
    store.users.get("user-staff-1")!.status = UserStatus.ACTIVE;
  });

  it("enforces role-based authorization, record ownership, and CSRF protection", async () => {
    const admin = await loginAs("admin@example.edu", adminPassword);
    const staff = await loginAs("staff.active@example.edu", staffPassword);
    const adminCookie = `aspras_session=${admin.cookies.aspras_session.value}; aspras_csrf=${admin.cookies.aspras_csrf.value}`;
    const staffCookie = `aspras_session=${staff.cookies.aspras_session.value}; aspras_csrf=${staff.cookies.aspras_csrf.value}`;

    assert.equal((await fetch(`${baseUrl}/api/v1/_test/admin-only`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/v1/_test/admin-only`, { headers: { Cookie: adminCookie } })).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/v1/_test/admin-only`, { headers: { Cookie: staffCookie } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/v1/_test/staff-only`, { headers: { Cookie: staffCookie } })).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/v1/_test/staff-only`, { headers: { Cookie: adminCookie } })).status, 403);

    // Ownership checks
    assert.equal((await fetch(`${baseUrl}/api/v1/_test/staff-record/staff-profile-1`, { headers: { Cookie: staffCookie } })).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/v1/_test/staff-record/staff-profile-2`, { headers: { Cookie: staffCookie } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/v1/_test/staff-record/staff-profile-2`, { headers: { Cookie: adminCookie } })).status, 200);

    // CSRF checks: missing X-CSRF-Token on authenticated mutation rejected
    const missingCsrf = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: "POST",
      headers: { Cookie: staffCookie, Origin: "http://localhost:3000" }
    });
    assert.equal(missingCsrf.status, 403);
    assert.equal(((await missingCsrf.json()) as { error: { code: string } }).error.code, "CSRF_TOKEN_INVALID");

    // Cross-site Fetch Metadata rejected
    const crossSite = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: "POST",
      headers: {
        Cookie: staffCookie,
        "Sec-Fetch-Site": "cross-site",
        "X-CSRF-Token": staff.cookies.aspras_csrf.value
      }
    });
    assert.equal(crossSite.status, 403);
  });

  it("handles invitation generation, development email capture (0600), and single-use atomic account activation", async () => {
    const tokenSvc = createAccountTokenService(store.repo, () => currentTime);
    const emailSvc = createEmailService(new DevelopmentEmailProvider(mailDir));
    const invitationSvc = createInvitationService(store.repo, tokenSvc, emailSvc);

    const inviteResult = await invitationSvc.createAndSendInvitation("user-staff-invited");
    assert.ok(inviteResult.delivery.capturePath);

    // Verify captured file exists with owner-only permissions (0600)
    const fileStat = await stat(inviteResult.delivery.capturePath);
    assert.equal(fileStat.mode & 0o777, 0o600);
    const captured = JSON.parse(await readFile(inviteResult.delivery.capturePath, "utf8")) as {
      to: string;
      text: string;
    };
    assert.equal(captured.to, "staff.invited@example.edu");
    const match = captured.text.match(/token=([a-f0-9]{64})/);
    assert.ok(match?.[1], "Captured activation email should contain 64-hex token URL");
    const activationToken = match[1];

    // Wrong purpose: activation token cannot be used for password reset
    const wrongPurpose = await fetch(`${baseUrl}/api/v1/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({
        token: activationToken,
        password: "new-invited-staff-password-2026!",
        confirmPassword: "new-invited-staff-password-2026!"
      })
    });
    assert.equal(wrongPurpose.status, 400);

    // Concurrent activation submissions: exactly one succeeds
    const activationPassword = "newly-activated-staff-passphrase-2026!";
    const [r1, r2] = await Promise.all([
      fetch(`${baseUrl}/api/v1/auth/activate-account`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({
          token: activationToken,
          password: activationPassword,
          confirmPassword: activationPassword
        })
      }),
      fetch(`${baseUrl}/api/v1/auth/activate-account`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({
          token: activationToken,
          password: activationPassword,
          confirmPassword: activationPassword
        })
      })
    ]);
    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [200, 400]);

    // Newly activated account can now sign in explicitly
    const activatedLogin = await loginAs("staff.invited@example.edu", activationPassword);
    assert.equal(activatedLogin.res.status, 200);
  });

  it("handles forgot-password without enumeration, single-use reset revoking sessions, and change-password", async () => {
    const activeSession = await loginAs("staff.active@example.edu", staffPassword);
    const activeCookie = `aspras_session=${activeSession.cookies.aspras_session.value}; aspras_csrf=${activeSession.cookies.aspras_csrf.value}`;

    // Unknown and inactive emails return identical generic response
    for (const email of ["unknown@example.edu", "staff.inactive@example.edu"]) {
      const res = await fetch(`${baseUrl}/api/v1/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ email })
      });
      assert.equal(res.status, 200);
      assert.equal(
        ((await res.json()) as { data: { message: string } }).data.message,
        FORGOT_PASSWORD_GENERIC_MESSAGE
      );
    }

    // Active account gets reset token email
    const forgotRes = await fetch(`${baseUrl}/api/v1/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({ email: "staff.active@example.edu" })
    });
    assert.equal(forgotRes.status, 200);

    // Find the captured reset email
    const { readdir } = await import("node:fs/promises");
    const files = (await readdir(mailDir)).filter((f) => f.includes("password-reset")).sort();
    assert.ok(files.length >= 1);
    const resetCapture = JSON.parse(
      await readFile(path.join(mailDir, files[files.length - 1]), "utf8")
    ) as { text: string };
    const resetToken = resetCapture.text.match(/token=([a-f0-9]{64})/)?.[1];
    assert.ok(resetToken);

    // Complete password reset
    const resetPassword = "reset-academic-staff-passphrase-2026!";
    const resetRes = await fetch(`${baseUrl}/api/v1/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({
        token: resetToken,
        password: resetPassword,
        confirmPassword: resetPassword
      })
    });
    assert.equal(resetRes.status, 200);

    // Reusing consumed token fails
    const replayRes = await fetch(`${baseUrl}/api/v1/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({
        token: resetToken,
        password: resetPassword,
        confirmPassword: resetPassword
      })
    });
    assert.equal(replayRes.status, 400);

    // Old session revoked & old password fails
    assert.equal((await fetch(`${baseUrl}/api/v1/auth/me`, { headers: { Cookie: activeCookie } })).status, 401);
    assert.equal((await loginAs("staff.active@example.edu", staffPassword)).res.status, 401);

    // New password works, then change-password works and revokes session
    const afterReset = await loginAs("staff.active@example.edu", resetPassword);
    assert.equal(afterReset.res.status, 200);
    const newCookie = `aspras_session=${afterReset.cookies.aspras_session.value}; aspras_csrf=${afterReset.cookies.aspras_csrf.value}`;

    const finalPassword = "changed-academic-staff-passphrase-2026!";
    const changeRes = await fetch(`${baseUrl}/api/v1/auth/change-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:3000",
        Cookie: newCookie,
        "X-CSRF-Token": afterReset.cookies.aspras_csrf.value
      },
      body: JSON.stringify({
        currentPassword: resetPassword,
        newPassword: finalPassword,
        confirmPassword: finalPassword
      })
    });
    assert.equal(changeRes.status, 200);
    assert.equal((await fetch(`${baseUrl}/api/v1/auth/me`, { headers: { Cookie: newCookie } })).status, 401);
    assert.equal((await loginAs("staff.active@example.edu", finalPassword)).res.status, 200);
  });

  it("enforces endpoint-specific rate limiting on login and forgot-password", async () => {
    const { createApp } = await import("../src/app");
    const rlApp = createApp({
      enableRateLimit: false,
      routerDeps: {
        authRepository: store.repo,
        authRateLimitOptions: { enabled: true, loginLimit: 2, forgotLimit: 2 }
      }
    });
    const rlServer = await new Promise<Server>((resolve) => {
      const instance = rlApp.listen(0, "127.0.0.1", () => resolve(instance));
    });
    const rlBase = `http://127.0.0.1:${(rlServer.address() as AddressInfo).port}`;

    try {
      for (let i = 0; i < 2; i++) {
        const res = await fetch(`${rlBase}/api/v1/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
          body: JSON.stringify({ email: "rate@example.edu", password: "wrong-password-123456" })
        });
        assert.equal(res.status, 401);
      }
      const blockedLogin = await fetch(`${rlBase}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ email: "rate@example.edu", password: "wrong-password-123456" })
      });
      assert.equal(blockedLogin.status, 429);

      for (let i = 0; i < 2; i++) {
        const res = await fetch(`${rlBase}/api/v1/auth/forgot-password`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
          body: JSON.stringify({ email: "rate@example.edu" })
        });
        assert.equal(res.status, 200);
      }
      const blockedForgot = await fetch(`${rlBase}/api/v1/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ email: "rate@example.edu" })
      });
      assert.equal(blockedForgot.status, 429);
    } finally {
      await new Promise<void>((resolve, reject) => {
        rlServer.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });
});
