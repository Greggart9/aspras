import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { after, before, describe, it } from "node:test";
import { Role, UserStatus } from "@prisma/client";
import type {
  AuthRepository,
  AuthUserRecord,
  SessionWithUserRecord
} from "../src/modules/auth/auth.types";
import type {
  DepartmentDto,
  OrganizationRepository,
  OrganizationSummaryDto
} from "../src/modules/departments/department.types";
import type { FacultyDto } from "../src/modules/faculties/faculty.types";
import { AppError } from "../src/utils/api-error";
import { hashPassword } from "../src/utils/password";

process.env.DATABASE_URL ??= "postgresql://aspras:aspras_local@localhost:5432/aspras?schema=public";
process.env.APP_URL ??= "http://localhost:3000";
process.env.CORS_ALLOWED_ORIGINS ??= "http://localhost:3000";

interface MemoryFaculty {
  id: string;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface MemoryDepartment {
  id: string;
  name: string;
  code: string;
  description: string | null;
  facultyId: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface MemoryStaffLink {
  departmentId: string;
  userStatus: UserStatus;
}

function createInMemoryOrganizationRepository() {
  const faculties = new Map<string, MemoryFaculty>();
  const departments = new Map<string, MemoryDepartment>();
  const staffLinks: MemoryStaffLink[] = [];

  function toFacultyDto(f: MemoryFaculty): FacultyDto {
    let totalDepartments = 0;
    let activeDepartments = 0;
    for (const d of departments.values()) {
      if (d.facultyId === f.id) {
        totalDepartments++;
        if (d.isActive) activeDepartments++;
      }
    }
    return {
      id: f.id,
      name: f.name,
      code: f.code,
      description: f.description,
      status: f.isActive ? "active" : "archived",
      totalDepartments,
      activeDepartments,
      createdAt: f.createdAt.toISOString(),
      updatedAt: f.updatedAt.toISOString()
    };
  }

  function toDepartmentDto(d: MemoryDepartment): DepartmentDto {
    const f = faculties.get(d.facultyId)!;
    let totalStaff = 0;
    let currentStaff = 0;
    for (const s of staffLinks) {
      if (s.departmentId === d.id) {
        totalStaff++;
        if (s.userStatus === UserStatus.ACTIVE || s.userStatus === UserStatus.INVITED) {
          currentStaff++;
        }
      }
    }
    return {
      id: d.id,
      name: d.name,
      code: d.code,
      description: d.description,
      status: d.isActive ? "active" : "archived",
      facultyId: d.facultyId,
      faculty: {
        id: f.id,
        name: f.name,
        code: f.code,
        status: f.isActive ? "active" : "archived"
      },
      totalStaff,
      currentStaff,
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString()
    };
  }

  const repo: OrganizationRepository = {
    async getSummary(): Promise<OrganizationSummaryDto> {
      const allFaculties = [...faculties.values()];
      const allDepartments = [...departments.values()];
      const activeFaculties = allFaculties.filter((f) => f.isActive).length;
      const activeDepartments = allDepartments.filter((d) => d.isActive).length;
      return {
        totalFaculties: allFaculties.length,
        activeFaculties,
        archivedFaculties: allFaculties.length - activeFaculties,
        totalDepartments: allDepartments.length,
        activeDepartments,
        archivedDepartments: allDepartments.length - activeDepartments
      };
    },

    async listFaculties(params) {
      let rows = [...faculties.values()];
      if (params.status === "active") rows = rows.filter((f) => f.isActive);
      if (params.status === "archived") rows = rows.filter((f) => !f.isActive);
      if (params.search) {
        const needle = params.search.toLowerCase();
        rows = rows.filter(
          (f) => f.name.toLowerCase().includes(needle) || f.code.toLowerCase().includes(needle)
        );
      }
      rows.sort((a, b) => {
        const valA = a[params.sortBy];
        const valB = b[params.sortBy];
        const cmp =
          valA instanceof Date && valB instanceof Date
            ? valA.getTime() - valB.getTime()
            : String(valA).localeCompare(String(valB));
        return params.sortOrder === "desc" ? -cmp : cmp;
      });
      const start = (params.page - 1) * params.limit;
      return {
        items: rows.slice(start, start + params.limit).map(toFacultyDto),
        total: rows.length
      };
    },

    async findFacultyById(id) {
      const f = faculties.get(id);
      return f ? toFacultyDto(f) : null;
    },

    async createFaculty(data) {
      for (const f of faculties.values()) {
        if (f.code.toUpperCase() === data.code.toUpperCase()) {
          throw new AppError(409, "FACULTY_CODE_EXISTS", "A faculty with this code already exists.");
        }
        if (f.name.toLowerCase() === data.name.toLowerCase()) {
          throw new AppError(409, "FACULTY_NAME_EXISTS", "A faculty with this name already exists.");
        }
      }
      const now = new Date();
      const created: MemoryFaculty = {
        id: randomUUID(),
        name: data.name,
        code: data.code,
        description: data.description,
        isActive: true,
        createdAt: now,
        updatedAt: now
      };
      faculties.set(created.id, created);
      return toFacultyDto(created);
    },

    async updateFaculty(id, data) {
      const target = faculties.get(id);
      if (!target) throw new AppError(404, "FACULTY_NOT_FOUND", "Faculty could not be found.");

      for (const f of faculties.values()) {
        if (f.id === id) continue;
        if (data.code && f.code.toUpperCase() === data.code.toUpperCase()) {
          throw new AppError(409, "FACULTY_CODE_EXISTS", "A faculty with this code already exists.");
        }
        if (data.name && f.name.toLowerCase() === data.name.toLowerCase()) {
          throw new AppError(409, "FACULTY_NAME_EXISTS", "A faculty with this name already exists.");
        }
      }

      if (data.name !== undefined) target.name = data.name;
      if (data.code !== undefined) target.code = data.code;
      if (data.description !== undefined) target.description = data.description;
      target.updatedAt = new Date();
      return toFacultyDto(target);
    },

    async archiveFaculty(id) {
      const target = faculties.get(id);
      if (!target) throw new AppError(404, "FACULTY_NOT_FOUND", "Faculty could not be found.");
      const hasActive = [...departments.values()].some((d) => d.facultyId === id && d.isActive);
      if (hasActive) {
        throw new AppError(
          409,
          "FACULTY_HAS_ACTIVE_DEPARTMENTS",
          "This faculty contains active departments. Archive or move those departments before archiving the faculty."
        );
      }
      target.isActive = false;
      target.updatedAt = new Date();
      return toFacultyDto(target);
    },

    async restoreFaculty(id) {
      const target = faculties.get(id);
      if (!target) throw new AppError(404, "FACULTY_NOT_FOUND", "Faculty could not be found.");
      target.isActive = true;
      target.updatedAt = new Date();
      return toFacultyDto(target);
    },

    async listDepartments(params) {
      let rows = [...departments.values()];
      if (params.status === "active") rows = rows.filter((d) => d.isActive);
      if (params.status === "archived") rows = rows.filter((d) => !d.isActive);
      if (params.facultyId) rows = rows.filter((d) => d.facultyId === params.facultyId);
      if (params.search) {
        const needle = params.search.toLowerCase();
        rows = rows.filter((d) => {
          const parent = faculties.get(d.facultyId);
          return (
            d.name.toLowerCase().includes(needle) ||
            d.code.toLowerCase().includes(needle) ||
            Boolean(parent?.name.toLowerCase().includes(needle))
          );
        });
      }
      rows.sort((a, b) => {
        const valA = a[params.sortBy];
        const valB = b[params.sortBy];
        const cmp =
          valA instanceof Date && valB instanceof Date
            ? valA.getTime() - valB.getTime()
            : String(valA).localeCompare(String(valB));
        return params.sortOrder === "desc" ? -cmp : cmp;
      });
      const start = (params.page - 1) * params.limit;
      return {
        items: rows.slice(start, start + params.limit).map(toDepartmentDto),
        total: rows.length
      };
    },

    async findDepartmentById(id) {
      const d = departments.get(id);
      return d ? toDepartmentDto(d) : null;
    },

    async createDepartment(data) {
      const parent = faculties.get(data.facultyId);
      if (!parent) throw new AppError(404, "FACULTY_NOT_FOUND", "Selected faculty could not be found.");
      if (!parent.isActive) {
        throw new AppError(
          409,
          "FACULTY_ARCHIVED",
          "The selected faculty is archived. Select or restore an active faculty first."
        );
      }

      for (const d of departments.values()) {
        if (d.code.toUpperCase() === data.code.toUpperCase()) {
          throw new AppError(409, "DEPARTMENT_CODE_EXISTS", "A department with this code already exists.");
        }
        if (d.facultyId === data.facultyId && d.name.toLowerCase() === data.name.toLowerCase()) {
          throw new AppError(
            409,
            "DEPARTMENT_NAME_EXISTS",
            "A department with this name already exists in the selected faculty."
          );
        }
      }

      const now = new Date();
      const created: MemoryDepartment = {
        id: randomUUID(),
        name: data.name,
        code: data.code,
        description: data.description,
        facultyId: data.facultyId,
        isActive: true,
        createdAt: now,
        updatedAt: now
      };
      departments.set(created.id, created);
      return toDepartmentDto(created);
    },

    async updateDepartment(id, data) {
      const target = departments.get(id);
      if (!target) throw new AppError(404, "DEPARTMENT_NOT_FOUND", "Department could not be found.");

      const nextFacultyId = data.facultyId ?? target.facultyId;
      if (data.facultyId !== undefined && data.facultyId !== target.facultyId) {
        const totalStaff = staffLinks.filter((s) => s.departmentId === id).length;
        if (totalStaff > 0) {
          throw new AppError(
            409,
            "DEPARTMENT_REASSIGNMENT_BLOCKED",
            "This department has linked academic staff records and cannot be reassigned to another faculty."
          );
        }
        const newParent = faculties.get(data.facultyId);
        if (!newParent) {
          throw new AppError(404, "FACULTY_NOT_FOUND", "Selected faculty could not be found.");
        }
        if (!newParent.isActive) {
          throw new AppError(
            409,
            "FACULTY_ARCHIVED",
            "The selected faculty is archived. Select or restore an active faculty first."
          );
        }
      }

      const nextName = data.name ?? target.name;
      const nextCode = data.code ?? target.code;

      for (const d of departments.values()) {
        if (d.id === id) continue;
        if (d.code.toUpperCase() === nextCode.toUpperCase()) {
          throw new AppError(409, "DEPARTMENT_CODE_EXISTS", "A department with this code already exists.");
        }
        if (d.facultyId === nextFacultyId && d.name.toLowerCase() === nextName.toLowerCase()) {
          throw new AppError(
            409,
            "DEPARTMENT_NAME_EXISTS",
            "A department with this name already exists in the selected faculty."
          );
        }
      }

      target.name = nextName;
      target.code = nextCode;
      target.facultyId = nextFacultyId;
      if (data.description !== undefined) target.description = data.description;
      target.updatedAt = new Date();
      return toDepartmentDto(target);
    },

    async archiveDepartment(id) {
      const target = departments.get(id);
      if (!target) throw new AppError(404, "DEPARTMENT_NOT_FOUND", "Department could not be found.");
      const hasCurrentStaff = staffLinks.some(
        (s) =>
          s.departmentId === id &&
          (s.userStatus === UserStatus.ACTIVE || s.userStatus === UserStatus.INVITED)
      );
      if (hasCurrentStaff) {
        throw new AppError(
          409,
          "DEPARTMENT_HAS_CURRENT_STAFF",
          "This department has active or invited academic staff assignments and cannot be archived."
        );
      }
      target.isActive = false;
      target.updatedAt = new Date();
      return toDepartmentDto(target);
    },

    async restoreDepartment(id) {
      const target = departments.get(id);
      if (!target) throw new AppError(404, "DEPARTMENT_NOT_FOUND", "Department could not be found.");
      const parent = faculties.get(target.facultyId);
      if (!parent || !parent.isActive) {
        throw new AppError(
          409,
          "FACULTY_ARCHIVED",
          "Restore the parent faculty before restoring this department."
        );
      }
      target.isActive = true;
      target.updatedAt = new Date();
      return toDepartmentDto(target);
    }
  };

  return { repo, faculties, departments, staffLinks };
}

function createAuthRepo(initialUsers: AuthUserRecord[]): AuthRepository {
  const users = new Map(initialUsers.map((u) => [u.id, { ...u }]));
  const sessions = new Map<
    string,
    {
      id: string;
      userId: string;
      tokenHash: string;
      expiresAt: Date;
      lastActivityAt: Date;
      revokedAt: Date | null;
    }
  >();

  return {
    async findUserByEmail(email) {
      for (const u of users.values()) {
        if (u.email.toLowerCase() === email) return { ...u };
      }
      return null;
    },
    async findUserById(id) {
      const u = users.get(id);
      return u ? { ...u } : null;
    },
    async updateLastLogin() {
      return;
    },
    async createSession({ userId, tokenHash, expiresAt, now }) {
      const id = randomUUID();
      sessions.set(id, { id, userId, tokenHash, expiresAt, lastActivityAt: now, revokedAt: null });
      return { id, expiresAt };
    },
    async findSessionWithUserByTokenHash(tokenHash): Promise<SessionWithUserRecord | null> {
      for (const s of sessions.values()) {
        if (s.tokenHash === tokenHash) {
          const user = users.get(s.userId);
          return user ? { ...s, user: { ...user } } : null;
        }
      }
      return null;
    },
    async touchSessionActivity() {
      return;
    },
    async revokeSessionById(id, at) {
      const s = sessions.get(id);
      if (s) s.revokedAt = at;
    },
    async revokeSessionByTokenHash(tokenHash, at) {
      for (const s of sessions.values()) {
        if (s.tokenHash === tokenHash) s.revokedAt = at;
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
    async replaceAccountToken() {
      throw new Error("Unused in org test");
    },
    async consumeActivationTokenAndActivateUser() {
      throw new Error("Unused in org test");
    },
    async consumeResetTokenAndUpdatePassword() {
      throw new Error("Unused in org test");
    },
    async updatePasswordAndRevokeSessions() {
      throw new Error("Unused in org test");
    },
    async cleanupExpiredRecords() {
      return { sessionsDeleted: 0, tokensDeleted: 0 };
    }
  };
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

describe("Faculty and Department Management API (Phase 06)", () => {
  const adminPassword = "org-admin-passphrase-2026!";
  const staffPassword = "org-staff-passphrase-2026!";
  let server: Server;
  let baseUrl: string;
  let orgStore: ReturnType<typeof createInMemoryOrganizationRepository>;
  let adminCookie: string;
  let adminCsrf: string;
  let staffCookie: string;
  let staffCsrf: string;

  before(async () => {
    const [adminHash, staffHash] = await Promise.all([
      hashPassword(adminPassword),
      hashPassword(staffPassword)
    ]);

    orgStore = createInMemoryOrganizationRepository();
    const authRepo = createAuthRepo([
      {
        id: "admin-1",
        email: "org.admin@example.edu",
        passwordHash: adminHash,
        role: Role.ADMIN,
        status: UserStatus.ACTIVE,
        staff: null
      },
      {
        id: "staff-1",
        email: "org.staff@example.edu",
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
      }
    ]);

    const { createApp } = await import("../src/app");
    const testApp = createApp({
      enableRateLimit: false,
      routerDeps: {
        authRepository: authRepo,
        organizationRepository: orgStore.repo,
        authRateLimitOptions: { enabled: false }
      }
    });

    server = await new Promise<Server>((resolve) => {
      const instance = testApp.listen(0, "127.0.0.1", () => resolve(instance));
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const adminRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({ email: "org.admin@example.edu", password: adminPassword })
    });
    const adminCookies = parseCookies(adminRes);
    adminCookie = `aspras_session=${adminCookies.aspras_session}; aspras_csrf=${adminCookies.aspras_csrf}`;
    adminCsrf = adminCookies.aspras_csrf;

    const staffRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({ email: "org.staff@example.edu", password: staffPassword })
    });
    const staffCookies = parseCookies(staffRes);
    staffCookie = `aspras_session=${staffCookies.aspras_session}; aspras_csrf=${staffCookies.aspras_csrf}`;
    staffCsrf = staffCookies.aspras_csrf;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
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

  it("enforces ADMIN authorization and CSRF protection across all organizational endpoints", async () => {
    assert.equal((await fetch(`${baseUrl}/api/v1/faculties`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/v1/departments`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/v1/departments/summary`)).status, 401);

    // STAFF gets 403 on read & write
    assert.equal((await fetch(`${baseUrl}/api/v1/faculties`, { headers: { Cookie: staffCookie } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/v1/departments`, { headers: { Cookie: staffCookie } })).status, 403);
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/faculties`, {
          method: "POST",
          headers: {
            Cookie: staffCookie,
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
            "X-CSRF-Token": staffCsrf
          },
          body: JSON.stringify({ name: "Unauthorized Faculty", code: "UNAUTH" })
        })
      ).status,
      403
    );

    // ADMIN mutation without CSRF token rejected
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/faculties`, {
          method: "POST",
          headers: {
            Cookie: adminCookie,
            "Content-Type": "application/json",
            Origin: "http://localhost:3000"
          },
          body: JSON.stringify({ name: "Missing CSRF", code: "NOCSRF" })
        })
      ).status,
      403
    );
  });

  it("handles faculty creation, normalization, duplicate prevention, editing, search, and lifecycle rules", async () => {
    // Create with whitespace & lowercase code -> normalized
    const createRes = await fetch(`${baseUrl}/api/v1/faculties`, {
      method: "POST",
      headers: adminHeaders(true),
      body: JSON.stringify({
        name: "  Faculty of   Computing  ",
        code: "  fc  ",
        description: "Computing disciplines."
      })
    });
    assert.equal(createRes.status, 201);
    const created = ((await createRes.json()) as { data: FacultyDto }).data;
    assert.equal(created.name, "Faculty of Computing");
    assert.equal(created.code, "FC");
    assert.equal(created.status, "active");

    // Rejects case-variant duplicate code & duplicate name
    const dupCode = await fetch(`${baseUrl}/api/v1/faculties`, {
      method: "POST",
      headers: adminHeaders(true),
      body: JSON.stringify({ name: "Other Faculty", code: "fc" })
    });
    assert.equal(dupCode.status, 409);
    assert.equal(((await dupCode.json()) as { error: { code: string } }).error.code, "FACULTY_CODE_EXISTS");

    const dupName = await fetch(`${baseUrl}/api/v1/faculties`, {
      method: "POST",
      headers: adminHeaders(true),
      body: JSON.stringify({ name: "faculty of computing", code: "FC2" })
    });
    assert.equal(dupName.status, 409);
    assert.equal(((await dupName.json()) as { error: { code: string } }).error.code, "FACULTY_NAME_EXISTS");

    // Rejects invalid code & empty update payload & undocumented fields
    const badCode = await fetch(`${baseUrl}/api/v1/faculties`, {
      method: "POST",
      headers: adminHeaders(true),
      body: JSON.stringify({ name: "Bad Code Faculty", code: "F!" })
    });
    assert.equal(badCode.status, 400);

    const emptyUpdate = await fetch(`${baseUrl}/api/v1/faculties/${created.id}`, {
      method: "PATCH",
      headers: adminHeaders(true),
      body: JSON.stringify({})
    });
    assert.equal(emptyUpdate.status, 400);

    // Editing without changing existing code succeeds (no false duplicate)
    const editRes = await fetch(`${baseUrl}/api/v1/faculties/${created.id}`, {
      method: "PATCH",
      headers: adminHeaders(true),
      body: JSON.stringify({ code: "FC", description: "Updated computing description." })
    });
    assert.equal(editRes.status, 200);
    assert.equal(((await editRes.json()) as { data: FacultyDto }).data.description, "Updated computing description.");

    // Create second faculty for multi-faculty tests
    const secondRes = await fetch(`${baseUrl}/api/v1/faculties`, {
      method: "POST",
      headers: adminHeaders(true),
      body: JSON.stringify({ name: "Faculty of Engineering", code: "ENG-01" })
    });
    assert.equal(secondRes.status, 201);
    const secondFaculty = ((await secondRes.json()) as { data: FacultyDto }).data;

    // Concurrent duplicate faculty creation -> exactly one 201 and one 409
    const [c1, c2] = await Promise.all([
      fetch(`${baseUrl}/api/v1/faculties`, {
        method: "POST",
        headers: adminHeaders(true),
        body: JSON.stringify({ name: "Faculty of Law", code: "LAW" })
      }),
      fetch(`${baseUrl}/api/v1/faculties`, {
        method: "POST",
        headers: adminHeaders(true),
        body: JSON.stringify({ name: "Faculty of Law", code: "law" })
      })
    ]);
    assert.deepEqual([c1.status, c2.status].sort(), [201, 409]);

    // List with search & pagination
    const listRes = await fetch(`${baseUrl}/api/v1/faculties?search=ENG-01&status=active&page=1&limit=10`, {
      headers: adminHeaders()
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as { data: FacultyDto[]; meta: { total: number } };
    assert.equal(listBody.meta.total, 1);
    assert.equal(listBody.data[0]?.id, secondFaculty.id);
  });

  it("enforces department creation, archival dependencies, faculty reassignment, restoration, and summary counts", async () => {
    const facultiesRes = await fetch(`${baseUrl}/api/v1/faculties?limit=10`, { headers: adminHeaders() });
    const faculties = ((await facultiesRes.json()) as { data: FacultyDto[] }).data;
    const fc = faculties.find((f) => f.code === "FC")!;
    const eng = faculties.find((f) => f.code === "ENG-01")!;

    // Create department under active faculty
    const deptRes = await fetch(`${baseUrl}/api/v1/departments`, {
      method: "POST",
      headers: adminHeaders(true),
      body: JSON.stringify({ name: "Software Engineering", code: "swe", facultyId: fc.id })
    });
    assert.equal(deptRes.status, 201);
    const swe = ((await deptRes.json()) as { data: DepartmentDto }).data;
    assert.equal(swe.code, "SWE");
    assert.equal(swe.faculty.code, "FC");

    // Duplicate code rejected; same name in same faculty rejected; same name in DIFFERENT faculty allowed
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/departments`, {
          method: "POST",
          headers: adminHeaders(true),
          body: JSON.stringify({ name: "Another Dept", code: "SWE", facultyId: eng.id })
        })
      ).status,
      409
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/departments`, {
          method: "POST",
          headers: adminHeaders(true),
          body: JSON.stringify({ name: "software engineering", code: "SWE2", facultyId: fc.id })
        })
      ).status,
      409
    );
    const sameNameOtherFaculty = await fetch(`${baseUrl}/api/v1/departments`, {
      method: "POST",
      headers: adminHeaders(true),
      body: JSON.stringify({ name: "Software Engineering", code: "ENG-SWE", facultyId: eng.id })
    });
    assert.equal(sameNameOtherFaculty.status, 201);

    // Faculty archival blocked while active department exists
    const blockedFacultyArchive = await fetch(`${baseUrl}/api/v1/faculties/${fc.id}/archive`, {
      method: "POST",
      headers: adminHeaders(true)
    });
    assert.equal(blockedFacultyArchive.status, 409);
    assert.equal(
      ((await blockedFacultyArchive.json()) as { error: { code: string } }).error.code,
      "FACULTY_HAS_ACTIVE_DEPARTMENTS"
    );

    // Empty department can be reassigned to another active faculty
    const reassignRes = await fetch(`${baseUrl}/api/v1/departments/${swe.id}`, {
      method: "PATCH",
      headers: adminHeaders(true),
      body: JSON.stringify({ facultyId: eng.id, name: "Systems Engineering" })
    });
    assert.equal(reassignRes.status, 200);
    assert.equal(((await reassignRes.json()) as { data: DepartmentDto }).data.facultyId, eng.id);

    // Reassign back to FC, then add INVITED staff -> blocks archival and reassignment
    await fetch(`${baseUrl}/api/v1/departments/${swe.id}`, {
      method: "PATCH",
      headers: adminHeaders(true),
      body: JSON.stringify({ facultyId: fc.id })
    });

    orgStore.staffLinks.push({ departmentId: swe.id, userStatus: UserStatus.INVITED });
    const invitedArchive = await fetch(`${baseUrl}/api/v1/departments/${swe.id}/archive`, {
      method: "POST",
      headers: adminHeaders(true)
    });
    assert.equal(invitedArchive.status, 409);
    assert.equal(
      ((await invitedArchive.json()) as { error: { code: string } }).error.code,
      "DEPARTMENT_HAS_CURRENT_STAFF"
    );

    const blockedReassign = await fetch(`${baseUrl}/api/v1/departments/${swe.id}`, {
      method: "PATCH",
      headers: adminHeaders(true),
      body: JSON.stringify({ facultyId: eng.id })
    });
    assert.equal(blockedReassign.status, 409);
    assert.equal(
      ((await blockedReassign.json()) as { error: { code: string } }).error.code,
      "DEPARTMENT_REASSIGNMENT_BLOCKED"
    );

    // Historical INACTIVE staff does NOT block archival and totalStaff is preserved
    orgStore.staffLinks[0].userStatus = UserStatus.INACTIVE;
    const archivedDeptRes = await fetch(`${baseUrl}/api/v1/departments/${swe.id}/archive`, {
      method: "POST",
      headers: adminHeaders(true)
    });
    assert.equal(archivedDeptRes.status, 200);
    const archivedDept = ((await archivedDeptRes.json()) as { data: DepartmentDto }).data;
    assert.equal(archivedDept.status, "archived");
    assert.equal(archivedDept.totalStaff, 1);
    assert.equal(archivedDept.currentStaff, 0);

    // Now FC has 0 active departments -> archival succeeds
    const archiveFc = await fetch(`${baseUrl}/api/v1/faculties/${fc.id}/archive`, {
      method: "POST",
      headers: adminHeaders(true)
    });
    assert.equal(archiveFc.status, 200);

    // Cannot create new department or restore department under archived faculty
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/departments`, {
          method: "POST",
          headers: adminHeaders(true),
          body: JSON.stringify({ name: "Blocked Dept", code: "BLK", facultyId: fc.id })
        })
      ).status,
      409
    );
    const blockedRestore = await fetch(`${baseUrl}/api/v1/departments/${swe.id}/restore`, {
      method: "POST",
      headers: adminHeaders(true)
    });
    assert.equal(blockedRestore.status, 409);

    // Restore FC -> does NOT auto-restore SWE; then explicit restore of SWE succeeds
    assert.equal(
      (await fetch(`${baseUrl}/api/v1/faculties/${fc.id}/restore`, { method: "POST", headers: adminHeaders(true) })).status,
      200
    );
    const sweStillArchived = ((await (await fetch(`${baseUrl}/api/v1/departments/${swe.id}`, { headers: adminHeaders() })).json()) as { data: DepartmentDto }).data;
    assert.equal(sweStillArchived.status, "archived");

    const restoredSwe = await fetch(`${baseUrl}/api/v1/departments/${swe.id}/restore`, {
      method: "POST",
      headers: adminHeaders(true)
    });
    assert.equal(restoredSwe.status, 200);
    assert.equal(((await restoredSwe.json()) as { data: DepartmentDto }).data.status, "active");

    // Summary endpoint reflects actual counts
    const summaryRes = await fetch(`${baseUrl}/api/v1/departments/summary`, { headers: adminHeaders() });
    assert.equal(summaryRes.status, 200);
    const summary = ((await summaryRes.json()) as { data: OrganizationSummaryDto }).data;
    assert.equal(summary.totalFaculties, 3);
    assert.equal(summary.activeFaculties, 3);
    assert.equal(summary.totalDepartments, 2);
    assert.equal(summary.activeDepartments, 2);
  });
});
