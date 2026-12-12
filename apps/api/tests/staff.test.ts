import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { after, before, describe, it } from "node:test";
import {
  AccountTokenPurpose,
  InvitationDeliveryStatus,
  Role,
  UserStatus
} from "@prisma/client";
import { DevelopmentEmailProvider } from "../src/integrations/email/development.provider";
import { createEmailService } from "../src/integrations/email/email.client";
import type { EmailProvider } from "../src/integrations/email/email.types";
import type {
  AuthRepository,
  AuthUserRecord,
  SessionWithUserRecord
} from "../src/modules/auth/auth.types";
import type { OrganizationRepository } from "../src/modules/departments/department.types";
import {
  buildStaffDisplayName,
  computeStaffEligibility,
  type StaffDetailDto,
  type StaffInvitationOutcome,
  type StaffListItemDto,
  type StaffRepository,
  type StaffSummaryDto
} from "../src/modules/staff/staff.types";
import { AppError } from "../src/utils/api-error";
import { hashPassword } from "../src/utils/password";

process.env.DATABASE_URL ??= "postgresql://aspras:aspras_local@localhost:5432/aspras?schema=public";
process.env.APP_URL ??= "http://localhost:3000";
process.env.CORS_ALLOWED_ORIGINS ??= "http://localhost:3000";

interface MemFaculty {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
}

interface MemDepartment {
  id: string;
  facultyId: string;
  name: string;
  code: string;
  isActive: boolean;
}

interface MemUser {
  id: string;
  email: string;
  passwordHash: string | null;
  role: Role;
  status: UserStatus;
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  invitationStatus: InvitationDeliveryStatus;
  lastInvitedAt: Date | null;
  lastInvitationAcceptedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MemStaff {
  id: string;
  userId: string;
  staffCode: string;
  academicTitle: string | null;
  firstName: string;
  middleName: string | null;
  lastName: string;
  departmentId: string;
  academicRank: string;
  biography: string | null;
  photoUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MemSession {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  lastActivityAt: Date;
  revokedAt: Date | null;
}

interface MemToken {
  id: string;
  userId: string;
  purpose: AccountTokenPurpose;
  tokenHash: string;
  expiresAt: Date;
  consumedAt: Date | null;
}

function createSharedTestStore(initial: {
  faculties: MemFaculty[];
  departments: MemDepartment[];
  users: MemUser[];
  staff: MemStaff[];
}) {
  const faculties = new Map(initial.faculties.map((f) => [f.id, { ...f }]));
  const departments = new Map(initial.departments.map((d) => [d.id, { ...d }]));
  const users = new Map(initial.users.map((u) => [u.id, { ...u }]));
  const staff = new Map(initial.staff.map((s) => [s.id, { ...s }]));
  const sessions = new Map<string, MemSession>();
  const tokens = new Map<string, MemToken>();

  function findStaffByUserId(userId: string): MemStaff | null {
    for (const s of staff.values()) {
      if (s.userId === userId) return s;
    }
    return null;
  }

  function toAuthRecord(u: MemUser): AuthUserRecord {
    const s = findStaffByUserId(u.id);
    return {
      id: u.id,
      email: u.email,
      passwordHash: u.passwordHash,
      role: u.role,
      status: u.status,
      staff: s
        ? {
            id: s.id,
            firstName: s.firstName,
            lastName: s.lastName,
            academicTitle: s.academicTitle,
            photoUrl: s.photoUrl
          }
        : null
    };
  }

  function toStaffDetail(s: MemStaff): StaffDetailDto {
    const u = users.get(s.userId)!;
    const d = departments.get(s.departmentId)!;
    const f = faculties.get(d.facultyId)!;
    const eligibility = computeStaffEligibility({
      status: u.status,
      emailVerifiedAt: u.emailVerifiedAt,
      hasPasswordHash: Boolean(u.passwordHash),
      departmentActive: d.isActive,
      facultyActive: f.isActive
    });

    return {
      id: s.id,
      userId: s.userId,
      staffCode: s.staffCode,
      academicTitle: s.academicTitle,
      firstName: s.firstName,
      middleName: s.middleName,
      lastName: s.lastName,
      displayName: buildStaffDisplayName(s),
      email: u.email,
      academicRank: s.academicRank,
      department: { id: d.id, name: d.name, code: d.code, status: d.isActive ? "active" : "archived" },
      faculty: { id: f.id, name: f.name, code: f.code, status: f.isActive ? "active" : "archived" },
      status: u.status,
      invitationStatus: u.invitationStatus,
      avatarUrl: s.photoUrl,
      eligibility,
      emailVerifiedAt: u.emailVerifiedAt?.toISOString() ?? null,
      lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
      lastInvitedAt: u.lastInvitedAt?.toISOString() ?? null,
      lastInvitationAcceptedAt: u.lastInvitationAcceptedAt?.toISOString() ?? null,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString()
    };
  }

  const authRepo: AuthRepository = {
    async findUserByEmail(email) {
      for (const u of users.values()) {
        if (u.email.toLowerCase() === email.toLowerCase()) return toAuthRecord(u);
      }
      return null;
    },
    async findUserById(id) {
      const u = users.get(id);
      return u ? toAuthRecord(u) : null;
    },
    async updateLastLogin(userId, at) {
      const u = users.get(userId);
      if (u) u.lastLoginAt = at;
    },
    async createSession({ userId, tokenHash, expiresAt, now }) {
      const id = randomUUID();
      sessions.set(id, { id, userId, tokenHash, expiresAt, lastActivityAt: now, revokedAt: null });
      return { id, expiresAt };
    },
    async findSessionWithUserByTokenHash(tokenHash): Promise<SessionWithUserRecord | null> {
      for (const sess of sessions.values()) {
        if (sess.tokenHash === tokenHash) {
          const u = users.get(sess.userId);
          return u ? { ...sess, user: toAuthRecord(u) } : null;
        }
      }
      return null;
    },
    async touchSessionActivity(id, at) {
      const s = sessions.get(id);
      if (s) s.lastActivityAt = at;
    },
    async revokeSessionById(id, at) {
      const s = sessions.get(id);
      if (s && !s.revokedAt) s.revokedAt = at;
    },
    async revokeSessionByTokenHash(tokenHash, at) {
      for (const s of sessions.values()) {
        if (s.tokenHash === tokenHash && !s.revokedAt) s.revokedAt = at;
      }
    },
    async revokeAllUserSessions(userId, at) {
      let c = 0;
      for (const s of sessions.values()) {
        if (s.userId === userId && !s.revokedAt) {
          s.revokedAt = at;
          c++;
        }
      }
      return c;
    },
    async replaceAccountToken({ userId, purpose, tokenHash, expiresAt, now }) {
      for (const t of tokens.values()) {
        if (t.userId === userId && t.purpose === purpose && !t.consumedAt) t.consumedAt = now;
      }
      const id = randomUUID();
      tokens.set(id, { id, userId, purpose, tokenHash, expiresAt, consumedAt: null });
      return { id, expiresAt };
    },
    async consumeActivationTokenAndActivateUser({ tokenHash, passwordHash, now }) {
      let found: MemToken | undefined;
      for (const t of tokens.values()) {
        if (t.tokenHash === tokenHash) {
          found = t;
          break;
        }
      }
      if (!found || found.purpose !== AccountTokenPurpose.ACCOUNT_ACTIVATION || found.consumedAt || found.expiresAt <= now) {
        return { ok: false, reason: "INVALID_TOKEN" };
      }
      const u = users.get(found.userId);
      if (!u || u.status !== UserStatus.INVITED) return { ok: false, reason: "INELIGIBLE_ACCOUNT" };
      found.consumedAt = now;
      u.passwordHash = passwordHash;
      u.status = UserStatus.ACTIVE;
      u.emailVerifiedAt = now;
      return { ok: true, userId: u.id };
    },
    async consumeResetTokenAndUpdatePassword() {
      return { ok: false, reason: "INVALID_TOKEN" };
    },
    async updatePasswordAndRevokeSessions() {
      return;
    },
    async cleanupExpiredRecords() {
      return { sessionsDeleted: 0, tokensDeleted: 0 };
    }
  };

  const staffRepo: StaffRepository = {
    async getSummary(): Promise<StaffSummaryDto> {
      const list = [...staff.values()].map((s) => users.get(s.userId)!).filter((u) => u.role === Role.STAFF);
      return {
        totalStaff: list.length,
        activeAccounts: list.filter((u) => u.status === UserStatus.ACTIVE).length,
        invitedAccounts: list.filter((u) => u.status === UserStatus.INVITED).length,
        inactiveAccounts: list.filter((u) => u.status === UserStatus.INACTIVE).length
      };
    },

    async listStaff(params) {
      let rows = [...staff.values()].filter((s) => users.get(s.userId)?.role === Role.STAFF);
      if (params.status !== "all") {
        rows = rows.filter((s) => users.get(s.userId)?.status === params.status);
      }
      if (params.departmentId) {
        rows = rows.filter((s) => s.departmentId === params.departmentId);
      }
      if (params.facultyId) {
        rows = rows.filter((s) => departments.get(s.departmentId)?.facultyId === params.facultyId);
      }
      if (params.academicRank) {
        rows = rows.filter((s) => s.academicRank === params.academicRank);
      }
      if (params.search) {
        const terms = params.search.toLowerCase().split(/\s+/).filter(Boolean);
        rows = rows.filter((s) => {
          const u = users.get(s.userId)!;
          const haystack = `${s.firstName} ${s.middleName ?? ""} ${s.lastName} ${s.staffCode} ${u.email}`.toLowerCase();
          return terms.every((t) => haystack.includes(t));
        });
      }
      rows.sort((a, b) => {
        const cmp =
          params.sortBy === "staffCode"
            ? a.staffCode.localeCompare(b.staffCode)
            : params.sortBy === "academicRank"
              ? a.academicRank.localeCompare(b.academicRank)
              : params.sortBy === "status"
                ? users.get(a.userId)!.status.localeCompare(users.get(b.userId)!.status)
                : `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`);
        return params.sortOrder === "desc" ? -cmp : cmp;
      });
      const start = (params.page - 1) * params.limit;
      return {
        items: rows.slice(start, start + params.limit).map(toStaffDetail),
        total: rows.length
      };
    },

    async findStaffById(id) {
      const s = staff.get(id);
      if (!s || users.get(s.userId)?.role !== Role.STAFF) return null;
      return toStaffDetail(s);
    },

    async createStaff(data) {
      const d = departments.get(data.departmentId);
      if (!d) throw new AppError(404, "DEPARTMENT_NOT_FOUND", "Selected department could not be found.");
      const f = faculties.get(d.facultyId)!;
      if (!d.isActive || !f.isActive) {
        throw new AppError(409, "DEPARTMENT_NOT_ELIGIBLE", "Selected department is not eligible.");
      }

      for (const u of users.values()) {
        if (u.email.toLowerCase() === data.email.toLowerCase()) {
          throw new AppError(409, "EMAIL_EXISTS", "An account with this institutional email address already exists.");
        }
      }
      for (const s of staff.values()) {
        if (s.staffCode.toUpperCase() === data.staffCode.toUpperCase()) {
          throw new AppError(409, "STAFF_ID_EXISTS", "An academic staff record with this staff identifier already exists.");
        }
      }

      const now = new Date();
      const userId = randomUUID();
      const staffId = randomUUID();
      users.set(userId, {
        id: userId,
        email: data.email,
        passwordHash: null,
        role: Role.STAFF,
        status: UserStatus.INVITED,
        emailVerifiedAt: null,
        lastLoginAt: null,
        invitationStatus: InvitationDeliveryStatus.NOT_SENT,
        lastInvitedAt: null,
        lastInvitationAcceptedAt: null,
        createdAt: now,
        updatedAt: now
      });
      const created: MemStaff = {
        id: staffId,
        userId,
        staffCode: data.staffCode,
        academicTitle: data.academicTitle,
        firstName: data.firstName,
        middleName: data.middleName,
        lastName: data.lastName,
        departmentId: data.departmentId,
        academicRank: data.academicRank,
        biography: null,
        photoUrl: null,
        createdAt: now,
        updatedAt: now
      };
      staff.set(staffId, created);
      return toStaffDetail(created);
    },

    async updateStaff(id, data, now) {
      const target = staff.get(id);
      if (!target) throw new AppError(404, "STAFF_NOT_FOUND", "Academic staff record could not be found.");
      const u = users.get(target.userId)!;
      if (u.role !== Role.STAFF) throw new AppError(404, "STAFF_NOT_FOUND", "Academic staff record could not be found.");

      if (data.departmentId && data.departmentId !== target.departmentId) {
        const dest = departments.get(data.departmentId);
        if (!dest) throw new AppError(404, "DEPARTMENT_NOT_FOUND", "Selected department could not be found.");
        const parent = faculties.get(dest.facultyId)!;
        if (!dest.isActive || !parent.isActive) {
          throw new AppError(409, "DEPARTMENT_NOT_ELIGIBLE", "Selected department is archived.");
        }
      }

      if (data.staffCode) {
        for (const s of staff.values()) {
          if (s.id !== id && s.staffCode.toUpperCase() === data.staffCode.toUpperCase()) {
            throw new AppError(409, "STAFF_ID_EXISTS", "An academic staff record with this staff identifier already exists.");
          }
        }
      }

      if (data.email && data.email.toLowerCase() !== u.email.toLowerCase()) {
        if ((u.emailVerifiedAt && u.passwordHash) || u.status === UserStatus.ACTIVE) {
          throw new AppError(409, "STAFF_EMAIL_CHANGE_RESTRICTED", "Institutional email cannot be edited after activation.");
        }
        for (const other of users.values()) {
          if (other.id !== u.id && other.email.toLowerCase() === data.email.toLowerCase()) {
            throw new AppError(409, "EMAIL_EXISTS", "An account with this institutional email address already exists.");
          }
        }
        u.email = data.email;
        u.invitationStatus = InvitationDeliveryStatus.NOT_SENT;
        u.lastInvitedAt = null;
        u.lastInvitationAcceptedAt = null;
        for (const t of tokens.values()) {
          if (t.userId === u.id && t.purpose === AccountTokenPurpose.ACCOUNT_ACTIVATION && !t.consumedAt) {
            t.consumedAt = now;
          }
        }
      }

      if (data.academicTitle !== undefined) target.academicTitle = data.academicTitle;
      if (data.firstName !== undefined) target.firstName = data.firstName;
      if (data.middleName !== undefined) target.middleName = data.middleName;
      if (data.lastName !== undefined) target.lastName = data.lastName;
      if (data.staffCode !== undefined) target.staffCode = data.staffCode;
      if (data.departmentId !== undefined) target.departmentId = data.departmentId;
      if (data.academicRank !== undefined) target.academicRank = data.academicRank;
      target.updatedAt = now;
      return toStaffDetail(target);
    },

    async claimInvitationSend(staffId, cooldownMs, now) {
      const target = staff.get(staffId);
      if (!target) throw new AppError(404, "STAFF_NOT_FOUND", "Academic staff record could not be found.");
      const u = users.get(target.userId)!;
      if (u.status !== UserStatus.INVITED) {
        throw new AppError(409, "STAFF_INVITATION_NOT_ALLOWED", "Activation invitations can only be sent to invited accounts.");
      }
      if (u.lastInvitedAt && now.getTime() - u.lastInvitedAt.getTime() < cooldownMs) {
        throw new AppError(429, "INVITATION_RATE_LIMITED", "An invitation was recently sent.");
      }
      u.lastInvitedAt = now;
      return { staffId: target.id, userId: u.id };
    },

    async recordInvitationOutcome({ userId, status, attemptedAt, acceptedAt }) {
      const u = users.get(userId);
      if (!u) return;
      u.invitationStatus = status;
      u.lastInvitedAt = attemptedAt;
      if (acceptedAt) u.lastInvitationAcceptedAt = acceptedAt;
    },

    async deactivateStaff(staffId, now) {
      const target = staff.get(staffId);
      if (!target) throw new AppError(404, "STAFF_NOT_FOUND", "Academic staff record could not be found.");
      const u = users.get(target.userId)!;
      if (u.status === UserStatus.INACTIVE) {
        throw new AppError(409, "STAFF_ACCOUNT_STATE_CONFLICT", "Already inactive.");
      }
      u.status = UserStatus.INACTIVE;
      for (const sess of sessions.values()) {
        if (sess.userId === u.id && !sess.revokedAt) sess.revokedAt = now;
      }
      for (const tok of tokens.values()) {
        if (tok.userId === u.id && !tok.consumedAt) tok.consumedAt = now;
      }
      return toStaffDetail(target);
    },

    async reactivateStaff(staffId) {
      const target = staff.get(staffId);
      if (!target) throw new AppError(404, "STAFF_NOT_FOUND", "Academic staff record could not be found.");
      const u = users.get(target.userId)!;
      if (u.status !== UserStatus.INACTIVE) {
        throw new AppError(409, "STAFF_ACCOUNT_STATE_CONFLICT", "Only inactive accounts can be reactivated.");
      }
      const d = departments.get(target.departmentId)!;
      const f = faculties.get(d.facultyId)!;
      if (!d.isActive || !f.isActive) {
        throw new AppError(409, "STAFF_REACTIVATION_BLOCKED", "Department or faculty is archived.");
      }
      u.status = u.emailVerifiedAt && u.passwordHash ? UserStatus.ACTIVE : UserStatus.INVITED;
      return toStaffDetail(target);
    }
  };

  // Minimal org repo hook to test Journey F (archiving department when current staff exist vs after deactivation)
  const orgRepo = {
    async archiveDepartment(id: string) {
      const d = departments.get(id)!;
      const hasCurrent = [...staff.values()].some((s) => {
        const u = users.get(s.userId)!;
        return s.departmentId === id && (u.status === UserStatus.ACTIVE || u.status === UserStatus.INVITED);
      });
      if (hasCurrent) {
        throw new AppError(409, "DEPARTMENT_HAS_CURRENT_STAFF", "Department has current staff.");
      }
      d.isActive = false;
      const f = faculties.get(d.facultyId)!;
      return {
        id: d.id,
        name: d.name,
        code: d.code,
        description: null,
        status: "archived" as const,
        facultyId: d.facultyId,
        faculty: { id: f.id, name: f.name, code: f.code, status: f.isActive ? ("active" as const) : ("archived" as const) },
        totalStaff: [...staff.values()].filter((s) => s.departmentId === id).length,
        currentStaff: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
    },
    async restoreDepartment(id: string) {
      const d = departments.get(id)!;
      d.isActive = true;
      const f = faculties.get(d.facultyId)!;
      return {
        id: d.id,
        name: d.name,
        code: d.code,
        description: null,
        status: "active" as const,
        facultyId: d.facultyId,
        faculty: { id: f.id, name: f.name, code: f.code, status: f.isActive ? ("active" as const) : ("archived" as const) },
        totalStaff: [...staff.values()].filter((s) => s.departmentId === id).length,
        currentStaff: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
    }
  } as unknown as OrganizationRepository;

  return { authRepo, staffRepo, orgRepo, faculties, departments, users, staff, sessions, tokens };
}

function parseCookies(response: Response) {
  const map: Record<string, string> = {};
  for (const raw of response.headers.getSetCookie()) {
    const [pair] = raw.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) map[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
  }
  return map;
}

describe("Academic Staff Management API (Phase 07 — Journeys A–F & Security)", () => {
  const adminPassword = "staff-mgmt-admin-passphrase-2026!";
  const fciId = "10000000-0000-4000-8000-000000000101";
  const cscId = "20000000-0000-4000-8000-000000000101";
  const ifsId = "20000000-0000-4000-8000-000000000102";
  const archivedDeptId = "20000000-0000-4000-8000-000000000103";

  let currentTime = new Date("2026-07-01T10:00:00.000Z");
  let failEmailNext = false;
  let mailDir: string;
  let server: Server;
  let baseUrl: string;
  let store: ReturnType<typeof createSharedTestStore>;
  let adminCookie: string;
  let adminCsrf: string;

  before(async () => {
    mailDir = await mkdtemp(path.join(os.tmpdir(), "aspras-staff-mail-"));
    const adminHash = await hashPassword(adminPassword);
    const now = new Date("2026-07-01T09:00:00.000Z");

    store = createSharedTestStore({
      faculties: [{ id: fciId, name: "Faculty of Computing", code: "FCI", isActive: true }],
      departments: [
        { id: cscId, facultyId: fciId, name: "Computer Science", code: "CSC", isActive: true },
        { id: ifsId, facultyId: fciId, name: "Information Systems", code: "IFS", isActive: true },
        { id: archivedDeptId, facultyId: fciId, name: "Legacy Systems", code: "LEG", isActive: false }
      ],
      users: [
        {
          id: "admin-user-1",
          email: "admin.staff@example.edu",
          passwordHash: adminHash,
          role: Role.ADMIN,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: now,
          lastLoginAt: null,
          invitationStatus: InvitationDeliveryStatus.NOT_SENT,
          lastInvitedAt: null,
          lastInvitationAcceptedAt: null,
          createdAt: now,
          updatedAt: now
        }
      ],
      staff: []
    });

    const devProvider = new DevelopmentEmailProvider(mailDir);
    const controllableProvider: EmailProvider = {
      name: "development",
      async send(message) {
        if (failEmailNext) {
          throw new Error("Simulated upstream email provider outage");
        }
        return devProvider.send(message);
      }
    };

    const { createApp } = await import("../src/app");
    const testApp = createApp({
      enableRateLimit: false,
      routerDeps: {
        authRepository: store.authRepo,
        organizationRepository: store.orgRepo,
        staffRepository: store.staffRepo,
        emailService: createEmailService(controllableProvider),
        authClock: () => new Date(currentTime.getTime()),
        authRateLimitOptions: { enabled: false },
        invitationResendCooldownMs: 60_000
      }
    });

    server = await new Promise<Server>((resolve) => {
      const instance = testApp.listen(0, "127.0.0.1", () => resolve(instance));
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({ email: "admin.staff@example.edu", password: adminPassword })
    });
    const cookies = parseCookies(loginRes);
    adminCookie = `aspras_session=${cookies.aspras_session}; aspras_csrf=${cookies.aspras_csrf}`;
    adminCsrf = cookies.aspras_csrf;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await rm(mailDir, { recursive: true, force: true });
  });

  function adminHeaders(mutation = false): Record<string, string> {
    return {
      Cookie: adminCookie,
      ...(mutation
        ? {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
            "X-CSRF-Token": adminCsrf
          }
        : {})
    };
  }

  async function readLatestActivationToken(email: string): Promise<string> {
    const files = (await readdir(mailDir)).filter((f) => f.includes("account-activation")).sort().reverse();
    for (const file of files) {
      const payload = JSON.parse(await readFile(path.join(mailDir, file), "utf8")) as {
        to: string;
        text: string;
      };
      if (payload.to === email) {
        const match = payload.text.match(/token=([a-f0-9]{64})/);
        if (match?.[1]) return match[1];
      }
    }
    throw new Error(`No activation token captured for ${email}`);
  }

  it("Journey A & security: creates staff with invitation, activates via Phase 05, signs in, enforces ADMIN-only authz & CSRF", async () => {
    assert.equal((await fetch(`${baseUrl}/api/v1/staff`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/v1/staff/summary`)).status, 401);

    // Rejects forbidden fields (role escalation, password, biography) and archived department
    const badRole = await fetch(`${baseUrl}/api/v1/staff`, {
      method: "POST",
      headers: adminHeaders(true),
      body: JSON.stringify({
        firstName: "Bad",
        lastName: "Actor",
        email: "bad@example.edu",
        staffCode: "UNI-BAD-1",
        departmentId: cscId,
        academicRank: "Lecturer I",
        role: "ADMIN"
      })
    });
    assert.equal(badRole.status, 400);

    const archivedDeptAttempt = await fetch(`${baseUrl}/api/v1/staff`, {
      method: "POST",
      headers: adminHeaders(true),
      body: JSON.stringify({
        firstName: "Ada",
        lastName: "Adeyemi",
        email: "ada@example.edu",
        staffCode: "UNI-CSC-001",
        departmentId: archivedDeptId,
        academicRank: "Senior Lecturer"
      })
    });
    assert.equal(archivedDeptAttempt.status, 409);

    // Create valid staff with invitation enabled
    const createRes = await fetch(`${baseUrl}/api/v1/staff`, {
      method: "POST",
      headers: adminHeaders(true),
      body: JSON.stringify({
        academicTitle: "Dr.",
        firstName: "Ada",
        middleName: "Ngozi",
        lastName: "Adeyemi",
        email: "ADA@EXAMPLE.EDU",
        staffCode: "UNI-CSC-001",
        departmentId: cscId,
        academicRank: "Senior Lecturer",
        sendInvitation: true
      })
    });
    assert.equal(createRes.status, 201);
    const createdPayload = (await createRes.json()) as {
      data: { staff: StaffDetailDto; invitation: StaffInvitationOutcome };
    };
    const { staff, invitation } = createdPayload.data;
    assert.equal(staff.email, "ada@example.edu");
    assert.equal(staff.status, "INVITED");
    assert.equal(invitation.status, "ACCEPTED");
    assert.equal(JSON.stringify(createdPayload).includes("passwordHash"), false);
    assert.equal(JSON.stringify(createdPayload).includes("token="), false);

    // Activate via real Phase 05 endpoint & sign in as newly activated STAFF
    const token = await readLatestActivationToken("ada@example.edu");
    const staffPassword = "ada-academic-passphrase-2026!";
    const activateRes = await fetch(`${baseUrl}/api/v1/auth/activate-account`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({ token, password: staffPassword, confirmPassword: staffPassword })
    });
    assert.equal(activateRes.status, 200);

    const staffLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({ email: "ada@example.edu", password: staffPassword })
    });
    assert.equal(staffLogin.status, 200);
    const staffCookies = parseCookies(staffLogin);
    const staffCookieHeader = `aspras_session=${staffCookies.aspras_session}; aspras_csrf=${staffCookies.aspras_csrf}`;

    // STAFF is denied on admin staff endpoints (403)
    assert.equal(
      (await fetch(`${baseUrl}/api/v1/staff`, { headers: { Cookie: staffCookieHeader } })).status,
      403
    );

    // Admin sees ACTIVE status and cannot send activation invite to ACTIVE user
    const detail = ((await (await fetch(`${baseUrl}/api/v1/staff/${staff.id}`, { headers: adminHeaders() })).json()) as { data: StaffDetailDto }).data;
    assert.equal(detail.status, "ACTIVE");
    assert.equal(detail.eligibility.canEditEmail, false);
    assert.equal(
      (await fetch(`${baseUrl}/api/v1/staff/${staff.id}/invite`, { method: "POST", headers: adminHeaders(true) })).status,
      409
    );
  });

  it("Journey B & C: create without invitation, email failure preserves account, cooldown, resend recovery, and email correction invalidates old token", async () => {
    // Journey B: create without invitation
    const noInviteRes = await fetch(`${baseUrl}/api/v1/staff`, {
      method: "POST",
      headers: adminHeaders(true),
      body: JSON.stringify({
        academicTitle: "Prof.",
        firstName: "Musa",
        lastName: "Ibrahim",
        email: "musa@example.edu",
        staffCode: "UNI-IFS-002",
        departmentId: ifsId,
        academicRank: "Professor",
        sendInvitation: false
      })
    });
    assert.equal(noInviteRes.status, 201);
    const noInviteData = ((await noInviteRes.json()) as {
      data: { staff: StaffDetailDto; invitation: StaffInvitationOutcome };
    }).data;
    assert.equal(noInviteData.invitation.status, "NOT_SENT");
    assert.equal(noInviteData.staff.status, "INVITED");

    // Send manually -> accepted; immediate resend -> 429 cooldown
    const manualInvite = await fetch(`${baseUrl}/api/v1/staff/${noInviteData.staff.id}/invite`, {
      method: "POST",
      headers: adminHeaders(true)
    });
    assert.equal(manualInvite.status, 200);
    const oldToken = await readLatestActivationToken("musa@example.edu");

    const tooSoon = await fetch(`${baseUrl}/api/v1/staff/${noInviteData.staff.id}/invite`, {
      method: "POST",
      headers: adminHeaders(true)
    });
    assert.equal(tooSoon.status, 429);
    assert.equal(((await tooSoon.json()) as { error: { code: string } }).error.code, "INVITATION_RATE_LIMITED");

    // Correcting invited staff email invalidates old activation token
    const emailFix = await fetch(`${baseUrl}/api/v1/staff/${noInviteData.staff.id}`, {
      method: "PATCH",
      headers: adminHeaders(true),
      body: JSON.stringify({ email: "musa.ibrahim@example.edu" })
    });
    assert.equal(emailFix.status, 200);
    const oldTokenAttempt = await fetch(`${baseUrl}/api/v1/auth/activate-account`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({
        token: oldToken,
        password: "musa-new-passphrase-2026!",
        confirmPassword: "musa-new-passphrase-2026!"
      })
    });
    assert.equal(oldTokenAttempt.status, 400);

    // Journey C: simulated email failure during creation still creates staff record (no duplicate!)
    failEmailNext = true;
    const failedEmailCreate = await fetch(`${baseUrl}/api/v1/staff`, {
      method: "POST",
      headers: adminHeaders(true),
      body: JSON.stringify({
        firstName: "Chidi",
        lastName: "Okafor",
        email: "chidi@example.edu",
        staffCode: "UNI-CSC-003",
        departmentId: cscId,
        academicRank: "Lecturer II",
        sendInvitation: true
      })
    });
    failEmailNext = false;
    assert.equal(failedEmailCreate.status, 201);
    const failedBody = ((await failedEmailCreate.json()) as {
      data: { staff: StaffDetailDto; invitation: StaffInvitationOutcome };
    }).data;
    assert.equal(failedBody.staff.status, "INVITED");
    assert.equal(failedBody.invitation.status, "FAILED");

    // Advance past 60s cooldown and recover with resend
    currentTime = new Date(currentTime.getTime() + 65_000);
    const recoveredInvite = await fetch(`${baseUrl}/api/v1/staff/${failedBody.staff.id}/invite`, {
      method: "POST",
      headers: adminHeaders(true)
    });
    assert.equal(recoveredInvite.status, 200);
    assert.equal(
      ((await recoveredInvite.json()) as { data: { invitation: StaffInvitationOutcome } }).data.invitation.status,
      "ACCEPTED"
    );
  });

  it("Journeys D, E, F & listing: editing, reassignment, deactivation session revocation, reactivation rules, and org dependency protection", async () => {
    const listRes = await fetch(`${baseUrl}/api/v1/staff?search=Ada&departmentId=${cscId}`, {
      headers: adminHeaders()
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as { data: StaffListItemDto[]; meta: { total: number } };
    assert.equal(listBody.meta.total, 1);
    const ada = listBody.data[0];

    // Preserves staff-managed biography on official edit; blocks email change on ACTIVE account
    store.staff.get(ada.id)!.biography = "Existing staff-authored biography.";
    const blockedEmailEdit = await fetch(`${baseUrl}/api/v1/staff/${ada.id}`, {
      method: "PATCH",
      headers: adminHeaders(true),
      body: JSON.stringify({ email: "ada.changed@example.edu" })
    });
    assert.equal(blockedEmailEdit.status, 409);
    assert.equal(
      ((await blockedEmailEdit.json()) as { error: { code: string } }).error.code,
      "STAFF_EMAIL_CHANGE_RESTRICTED"
    );

    const officialEdit = await fetch(`${baseUrl}/api/v1/staff/${ada.id}`, {
      method: "PATCH",
      headers: adminHeaders(true),
      body: JSON.stringify({ academicRank: "Associate Professor", departmentId: ifsId })
    });
    assert.equal(officialEdit.status, 200);
    assert.equal(store.staff.get(ada.id)!.biography, "Existing staff-authored biography.");

    // Journey E: sign in as Ada, deactivate -> revokes session immediately -> reactivate returns ACTIVE (old session stays revoked)
    const adaLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({ email: "ada@example.edu", password: "ada-academic-passphrase-2026!" })
    });
    const adaCookies = parseCookies(adaLogin);
    const adaSessionCookie = `aspras_session=${adaCookies.aspras_session}`;
    assert.equal((await fetch(`${baseUrl}/api/v1/auth/me`, { headers: { Cookie: adaSessionCookie } })).status, 200);

    const deactRes = await fetch(`${baseUrl}/api/v1/staff/${ada.id}/deactivate`, {
      method: "POST",
      headers: adminHeaders(true)
    });
    assert.equal(deactRes.status, 200);
    assert.equal(((await deactRes.json()) as { data: StaffDetailDto }).data.status, "INACTIVE");
    assert.equal((await fetch(`${baseUrl}/api/v1/auth/me`, { headers: { Cookie: adaSessionCookie } })).status, 401);
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
          body: JSON.stringify({ email: "ada@example.edu", password: "ada-academic-passphrase-2026!" })
        })
      ).status,
      401
    );

    const reactRes = await fetch(`${baseUrl}/api/v1/staff/${ada.id}/reactivate`, {
      method: "POST",
      headers: adminHeaders(true)
    });
    assert.equal(reactRes.status, 200);
    assert.equal(((await reactRes.json()) as { data: StaffDetailDto }).data.status, "ACTIVE");
    // Old session remains revoked after reactivation
    assert.equal((await fetch(`${baseUrl}/api/v1/auth/me`, { headers: { Cookie: adaSessionCookie } })).status, 401);

    // Journey F: Deactivate never-activated staff in CSC, archive CSC, confirm reactivation is blocked, restore CSC, reactivate -> INVITED!
    const chidiList = ((await (await fetch(`${baseUrl}/api/v1/staff?search=UNI-CSC-003`, { headers: adminHeaders() })).json()) as { data: StaffListItemDto[] }).data;
    const chidi = chidiList[0];

    // CSC cannot be archived while Chidi is INVITED
    assert.equal(
      (await fetch(`${baseUrl}/api/v1/departments/${cscId}/archive`, { method: "POST", headers: adminHeaders(true) })).status,
      409
    );

    // Deactivate Chidi -> now CSC has 0 current staff -> archive CSC succeeds
    await fetch(`${baseUrl}/api/v1/staff/${chidi.id}/deactivate`, { method: "POST", headers: adminHeaders(true) });
    assert.equal(
      (await fetch(`${baseUrl}/api/v1/departments/${cscId}/archive`, { method: "POST", headers: adminHeaders(true) })).status,
      200
    );

    // Reactivating Chidi while CSC is archived is blocked
    const blockedReact = await fetch(`${baseUrl}/api/v1/staff/${chidi.id}/reactivate`, {
      method: "POST",
      headers: adminHeaders(true)
    });
    assert.equal(blockedReact.status, 409);
    assert.equal(
      ((await blockedReact.json()) as { error: { code: string } }).error.code,
      "STAFF_REACTIVATION_BLOCKED"
    );

    // Restore CSC -> reactivating never-activated Chidi returns INVITED (not ACTIVE!)
    await fetch(`${baseUrl}/api/v1/departments/${cscId}/restore`, { method: "POST", headers: adminHeaders(true) });
    const reactChidi = await fetch(`${baseUrl}/api/v1/staff/${chidi.id}/reactivate`, {
      method: "POST",
      headers: adminHeaders(true)
    });
    assert.equal(reactChidi.status, 200);
    assert.equal(((await reactChidi.json()) as { data: StaffDetailDto }).data.status, "INVITED");

    // Summary excludes ADMIN and matches 3 staff accounts (1 ACTIVE, 2 INVITED, 0 INACTIVE)
    const summaryRes = await fetch(`${baseUrl}/api/v1/staff/summary`, { headers: adminHeaders() });
    assert.equal(summaryRes.status, 200);
    const summary = ((await summaryRes.json()) as { data: StaffSummaryDto }).data;
    assert.deepEqual(summary, {
      totalStaff: 3,
      activeAccounts: 1,
      invitedAccounts: 2,
      inactiveAccounts: 0
    });
  });
});
