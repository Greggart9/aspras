import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";
import {
  PublicationStatus,
  PublicationType,
  ReviewDecision,
  Role,
  UserStatus
} from "@prisma/client";
import { createApp } from "../src/app";
import type { AuthRepository, AuthUserRecord } from "../src/modules/auth/auth.types";
import {
  normalizePublicationKeywords,
  normalizeTitleForDuplicateMatch,
  validateAndNormalizeDoi,
  validateAndNormalizePublicationUrl
} from "../src/modules/publications/publication.constants";
import { evaluateDuplicateCandidates } from "../src/modules/publications/publication-duplicates.service";
import {
  countUniqueEligiblePublications,
  isPublicationOfficiallyEligible,
  isStaffCreditedOnVerifiedPublication
} from "../src/modules/publications/publication-eligibility";
import { validatePersistedPublicationForSubmission } from "../src/modules/publications/publication.repository";
import type {
  AdminPublicationSummaryDto,
  DuplicateCandidateRecord,
  InternalAuthorOptionDto,
  PublicationPersistenceRecord,
  PublicationRepository,
  StaffPublicationSummaryDto
} from "../src/modules/publications/publication.types";
import { AppError } from "../src/utils/api-error";
import { hashPassword } from "../src/utils/password";

const ORIGIN = "http://localhost:3000";

interface StoredUser {
  id: string;
  email: string;
  passwordHash: string | null;
  role: Role;
  status: UserStatus;
}

interface StoredSession {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  lastActivityAt: Date;
  revokedAt: Date | null;
}

function createPhase09Fixture(passwordHash: string) {
  const adminUserId = "30000000-0000-4000-8000-000000000001";
  const admin2UserId = "30000000-0000-4000-8000-000000000002";
  const staffAUserId = "30000000-0000-4000-8000-000000000010";
  const staffBUserId = "30000000-0000-4000-8000-000000000020";
  const staffAId = "40000000-0000-4000-8000-000000000010";
  const staffBId = "40000000-0000-4000-8000-000000000020";

  const users = new Map<string, StoredUser>([
    [
      adminUserId,
      { id: adminUserId, email: "admin@example.edu", passwordHash, role: Role.ADMIN, status: UserStatus.ACTIVE }
    ],
    [
      admin2UserId,
      { id: admin2UserId, email: "admin2@example.edu", passwordHash, role: Role.ADMIN, status: UserStatus.ACTIVE }
    ],
    [
      staffAUserId,
      { id: staffAUserId, email: "staff.a@example.edu", passwordHash, role: Role.STAFF, status: UserStatus.ACTIVE }
    ],
    [
      staffBUserId,
      { id: staffBUserId, email: "staff.b@example.edu", passwordHash, role: Role.STAFF, status: UserStatus.ACTIVE }
    ]
  ]);

  const deptCsc = {
    id: "20000000-0000-4000-8000-000000000001",
    name: "Computer Science",
    code: "CSC",
    faculty: {
      id: "10000000-0000-4000-8000-000000000001",
      name: "Faculty of Computing",
      code: "FC"
    }
  };

  const staffRecords = new Map([
    [
      staffAId,
      {
        id: staffAId,
        userId: staffAUserId,
        academicTitle: "Dr.",
        firstName: "Amina",
        middleName: null,
        lastName: "Bello",
        academicRank: "Senior Lecturer",
        department: deptCsc
      }
    ],
    [
      staffBId,
      {
        id: staffBId,
        userId: staffBUserId,
        academicTitle: "Prof.",
        firstName: "Chidi",
        middleName: null,
        lastName: "Okafor",
        academicRank: "Professor",
        department: deptCsc
      }
    ]
  ]);

  const sessions = new Map<string, StoredSession>();
  const publications = new Map<string, PublicationPersistenceRecord>();
  let mutationLock = Promise.resolve();

  function withLock<T>(fn: () => Promise<T>): Promise<T> {
    const next = mutationLock.then(fn, fn);
    mutationLock = next.then(() => undefined, () => undefined);
    return next;
  }

  function toAuthRecord(user: StoredUser): AuthUserRecord {
    const staff = Array.from(staffRecords.values()).find((s) => s.userId === user.id) ?? null;
    return {
      id: user.id,
      email: user.email,
      passwordHash: user.passwordHash,
      role: user.role,
      status: user.status,
      staff: staff
        ? {
            id: staff.id,
            firstName: staff.firstName,
            lastName: staff.lastName,
            academicTitle: staff.academicTitle,
            photoUrl: null
          }
        : null
    };
  }

  const authRepository: AuthRepository = {
    async findUserByEmail(email) {
      const u = Array.from(users.values()).find((item) => item.email.toLowerCase() === email.toLowerCase());
      return u ? toAuthRecord(u) : null;
    },
    async findUserById(id) {
      const u = users.get(id);
      return u ? toAuthRecord(u) : null;
    },
    async updateLastLogin() {},
    async createSession({ userId, tokenHash, expiresAt, now }) {
      const id = randomUUID();
      sessions.set(id, { id, userId, tokenHash, expiresAt, lastActivityAt: now, revokedAt: null });
      return { id, expiresAt };
    },
    async findSessionWithUserByTokenHash(tokenHash) {
      const s = Array.from(sessions.values()).find((item) => item.tokenHash === tokenHash);
      if (!s) return null;
      const u = users.get(s.userId);
      if (!u) return null;
      return {
        id: s.id,
        userId: s.userId,
        tokenHash: s.tokenHash,
        expiresAt: s.expiresAt,
        lastActivityAt: s.lastActivityAt,
        revokedAt: s.revokedAt,
        user: toAuthRecord(u)
      };
    },
    async touchSessionActivity(sessionId, at) {
      const s = sessions.get(sessionId);
      if (s) s.lastActivityAt = at;
    },
    async revokeSessionById(sessionId, at) {
      const s = sessions.get(sessionId);
      if (s) s.revokedAt = at;
    },
    async revokeSessionByTokenHash(tokenHash, at) {
      const s = Array.from(sessions.values()).find((item) => item.tokenHash === tokenHash);
      if (s) s.revokedAt = at;
    },
    async revokeAllUserSessions() {
      return 0;
    },
    async replaceAccountToken() {
      return { id: randomUUID(), expiresAt: new Date(Date.now() + 3600_000) };
    },
    async consumeActivationTokenAndActivateUser() {
      return { ok: false, reason: "INVALID_TOKEN" };
    },
    async consumeResetTokenAndUpdatePassword() {
      return { ok: false, reason: "INVALID_TOKEN" };
    },
    async updatePasswordAndRevokeSessions() {},
    async cleanupExpiredRecords() {
      return { sessionsDeleted: 0, tokensDeleted: 0 };
    }
  };

  function checkDoiConflict(doi: string | null | undefined, excludeId?: string) {
    if (!doi) return;
    const normalized = doi.toLowerCase();
    for (const pub of publications.values()) {
      if (pub.id !== excludeId && pub.doi && pub.doi.toLowerCase() === normalized) {
        throw new AppError(
          409,
          "PUBLICATION_DOI_EXISTS",
          "A publication with this DOI already exists in the system."
        );
      }
    }
  }

  function buildAuthorRows(
    authors: Parameters<PublicationRepository["createDraft"]>[1]["authors"]
  ): PublicationPersistenceRecord["authors"] {
    return authors.map((a, idx) => {
      if (a.kind === "INTERNAL") {
        const staff = staffRecords.get(a.academicStaffId);
        if (!staff) {
          throw new AppError(400, "INVALID_PUBLICATION_AUTHOR", "Unknown internal staff author.");
        }
        return {
          id: randomUUID(),
          staffId: staff.id,
          name: `${staff.academicTitle ?? ""} ${staff.firstName} ${staff.lastName}`.trim(),
          affiliation: null,
          position: idx + 1,
          isCorresponding: Boolean(a.isCorresponding),
          staff: {
            id: staff.id,
            academicTitle: staff.academicTitle,
            firstName: staff.firstName,
            middleName: staff.middleName,
            lastName: staff.lastName,
            academicRank: staff.academicRank,
            department: { name: staff.department.name }
          }
        };
      }
      return {
        id: randomUUID(),
        staffId: null,
        name: a.displayName,
        affiliation: a.affiliation ?? null,
        position: idx + 1,
        isCorresponding: Boolean(a.isCorresponding),
        staff: null
      };
    });
  }

  const publicationRepository: PublicationRepository = {
    async resolveStaffIdForUser(userId) {
      const staff = Array.from(staffRecords.values()).find((s) => s.userId === userId);
      return staff?.id ?? null;
    },

    async getStaffSummary(staffId): Promise<StaffPublicationSummaryDto> {
      const all = Array.from(publications.values());
      const authorized = all.filter(
        (p) =>
          p.submittedById === staffId ||
          (p.status !== PublicationStatus.DRAFT && p.authors.some((a) => a.staffId === staffId))
      );
      return {
        totalAuthorized: authorized.length,
        submittedByMe: all.filter((p) => p.submittedById === staffId).length,
        coAuthored: all.filter(
          (p) =>
            p.submittedById !== staffId &&
            p.status !== PublicationStatus.DRAFT &&
            p.authors.some((a) => a.staffId === staffId)
        ).length,
        drafts: all.filter((p) => p.submittedById === staffId && p.status === PublicationStatus.DRAFT)
          .length,
        pendingReview: authorized.filter((p) => p.status === PublicationStatus.PENDING).length,
        verified: authorized.filter((p) => p.status === PublicationStatus.VERIFIED).length,
        rejected: all.filter(
          (p) => p.submittedById === staffId && p.status === PublicationStatus.REJECTED
        ).length
      };
    },

    async listStaffPublications(staffId, params) {
      let items = Array.from(publications.values()).filter((p) => {
        if (params.relationship === "submitted") return p.submittedById === staffId;
        if (params.relationship === "coauthored") {
          return (
            p.submittedById !== staffId &&
            p.status !== PublicationStatus.DRAFT &&
            p.authors.some((a) => a.staffId === staffId)
          );
        }
        return (
          p.submittedById === staffId ||
          (p.status !== PublicationStatus.DRAFT && p.authors.some((a) => a.staffId === staffId))
        );
      });

      if (params.status !== "all") items = items.filter((p) => p.status === params.status);
      if (params.publicationType) items = items.filter((p) => p.type === params.publicationType);
      if (params.publicationYear !== undefined) {
        items = items.filter((p) => p.year === params.publicationYear);
      }
      if (params.search) {
        const term = params.search.toLowerCase();
        items = items.filter(
          (p) =>
            p.title.toLowerCase().includes(term) ||
            (p.venue?.toLowerCase().includes(term) ?? false) ||
            (p.doi?.toLowerCase().includes(term) ?? false)
        );
      }

      const start = (params.page - 1) * params.limit;
      return { items: items.slice(start, start + params.limit), total: items.length };
    },

    async findPublicationById(id) {
      return publications.get(id) ?? null;
    },

    async createDraft(staffId, data) {
      return withLock(async () => {
        checkDoiConflict(data.doi);
        const submitter = staffRecords.get(staffId)!;
        const now = new Date();
        const record: PublicationPersistenceRecord = {
          id: randomUUID(),
          title: data.title,
          abstract: data.abstract,
          type: data.publicationType,
          year: data.publicationYear,
          venue: data.venue,
          doi: data.doi,
          url: data.publicationUrl,
          keywords: data.keywords,
          status: PublicationStatus.DRAFT,
          submissionRevision: 0,
          submittedAt: null,
          verifiedAt: null,
          submittedById: staffId,
          createdAt: now,
          updatedAt: now,
          submittedBy: submitter,
          authors: buildAuthorRows(data.authors),
          reviews: []
        };
        publications.set(record.id, record);
        return record;
      });
    },

    async updatePublication(staffId, publicationId, data) {
      return withLock(async () => {
        const current = publications.get(publicationId);
        if (!current) throw new AppError(404, "PUBLICATION_NOT_FOUND", "Publication not found.");
        if (current.submittedById !== staffId) {
          throw new AppError(403, "PUBLICATION_ACCESS_DENIED", "Only the submitter can edit.");
        }
        if (
          current.status !== PublicationStatus.DRAFT &&
          current.status !== PublicationStatus.REJECTED
        ) {
          throw new AppError(409, "PUBLICATION_NOT_EDITABLE", "Publication is not editable.");
        }
        if (data.doi !== undefined) checkDoiConflict(data.doi, publicationId);

        if (data.title !== undefined) current.title = data.title;
        if (data.abstract !== undefined) current.abstract = data.abstract;
        if (data.publicationType !== undefined) current.type = data.publicationType;
        if (data.publicationYear !== undefined) current.year = data.publicationYear;
        if (data.venue !== undefined) current.venue = data.venue;
        if (data.doi !== undefined) current.doi = data.doi;
        if (data.publicationUrl !== undefined) current.url = data.publicationUrl;
        if (data.keywords !== undefined) current.keywords = data.keywords;
        if (data.authors !== undefined) current.authors = buildAuthorRows(data.authors);
        current.updatedAt = new Date();
        return current;
      });
    },

    async deleteDraft(staffId, publicationId) {
      return withLock(async () => {
        const current = publications.get(publicationId);
        if (!current) throw new AppError(404, "PUBLICATION_NOT_FOUND", "Publication not found.");
        if (current.submittedById !== staffId) {
          throw new AppError(403, "PUBLICATION_ACCESS_DENIED", "Only submitter can delete.");
        }
        if (current.status !== PublicationStatus.DRAFT) {
          throw new AppError(409, "PUBLICATION_NOT_DELETABLE", "Only drafts can be deleted.");
        }
        publications.delete(publicationId);
      });
    },

    async submitPublication(staffId, publicationId, now) {
      return withLock(async () => {
        const current = publications.get(publicationId);
        if (!current) throw new AppError(404, "PUBLICATION_NOT_FOUND", "Publication not found.");
        if (current.submittedById !== staffId) {
          throw new AppError(403, "PUBLICATION_ACCESS_DENIED", "Only submitter can submit.");
        }
        if (
          current.status !== PublicationStatus.DRAFT &&
          current.status !== PublicationStatus.REJECTED
        ) {
          throw new AppError(409, "PUBLICATION_NOT_SUBMITTABLE", "Not submittable.");
        }
        validatePersistedPublicationForSubmission(current, now);
        current.status = PublicationStatus.PENDING;
        current.submissionRevision += 1;
        current.submittedAt = now;
        current.updatedAt = now;
        return current;
      });
    },

    async listInternalAuthorOptions(params) {
      let options: InternalAuthorOptionDto[] = Array.from(staffRecords.values()).map((s) => ({
        academicStaffId: s.id,
        displayName: `${s.academicTitle ?? ""} ${s.firstName} ${s.lastName}`.trim(),
        academicRank: s.academicRank,
        departmentName: s.department.name,
        departmentCode: s.department.code
      }));
      if (params.search) {
        const term = params.search.toLowerCase();
        options = options.filter(
          (o) =>
            o.displayName.toLowerCase().includes(term) ||
            o.departmentName.toLowerCase().includes(term)
        );
      }
      return options.slice(0, params.limit);
    },

    async findDuplicateCandidates(input) {
      const results: DuplicateCandidateRecord[] = [];
      for (const pub of publications.values()) {
        if (input.excludePublicationId && pub.id === input.excludePublicationId) continue;
        const matchesDoi = Boolean(
          input.doi && pub.doi && pub.doi.toLowerCase() === input.doi.toLowerCase()
        );
        const canSeeTitle = input.viewerRole === "ADMIN"
          ? pub.status !== PublicationStatus.DRAFT
          : pub.status === PublicationStatus.VERIFIED || pub.submittedById === input.viewerStaffId;
        const matchesTitle = canSeeTitle && input.publicationYear != null && pub.year === input.publicationYear
          && input.normalizedTitle.length >= 5 && normalizeTitleForDuplicateMatch(pub.title) === input.normalizedTitle;
        if (matchesDoi || matchesTitle) {
          results.push({
            id: pub.id,
            title: pub.title,
            year: pub.year,
            venue: pub.venue,
            doi: pub.doi,
            status: pub.status,
            submittedById: pub.submittedById
          });
        }
      }
      return results;
    },

    async getAdminSummary(): Promise<AdminPublicationSummaryDto> {
      const submitted = Array.from(publications.values()).filter(
        (p) => p.status !== PublicationStatus.DRAFT
      );
      const pendingReview = submitted.filter((p) => p.status === PublicationStatus.PENDING).length;
      const verified = submitted.filter((p) => p.status === PublicationStatus.VERIFIED).length;
      const rejected = submitted.filter((p) => p.status === PublicationStatus.REJECTED).length;
      return { totalSubmitted: submitted.length, pendingReview, verified, rejected };
    },

    async listAdminPublications(params) {
      let items = Array.from(publications.values()).filter(
        (p) => p.status !== PublicationStatus.DRAFT
      );
      if (params.status !== "all") items = items.filter((p) => p.status === params.status);
      if (params.publicationType) items = items.filter((p) => p.type === params.publicationType);
      if (params.departmentId) {
        items = items.filter((p) => p.submittedBy.department.id === params.departmentId);
      }
      if (params.facultyId) {
        items = items.filter((p) => p.submittedBy.department.faculty.id === params.facultyId);
      }
      const start = (params.page - 1) * params.limit;
      return { items: items.slice(start, start + params.limit), total: items.length };
    },

    async reviewPublication(input) {
      return withLock(async () => {
        const current = publications.get(input.publicationId);
        if (!current || current.status === PublicationStatus.DRAFT) {
          throw new AppError(404, "PUBLICATION_NOT_FOUND", "Submitted publication not found.");
        }
        if (current.status !== PublicationStatus.PENDING) {
          throw new AppError(
            409,
            "PUBLICATION_ALREADY_REVIEWED",
            "This publication has already been reviewed."
          );
        }
        if (current.submissionRevision !== input.expectedRevision) {
          throw new AppError(
            409,
            "PUBLICATION_REVISION_CONFLICT",
            "This publication has changed since you opened it. Refresh the record before continuing."
          );
        }

        const reviewer = users.get(input.reviewerUserId)!;
        current.reviews.push({
          id: randomUUID(),
          submissionRevision: current.submissionRevision,
          decision: input.decision,
          notes: input.decision === ReviewDecision.VERIFIED ? input.notes : null,
          reason: input.decision === ReviewDecision.REJECTED ? input.reason : null,
          reviewedAt: input.now,
          reviewer: { id: reviewer.id, role: reviewer.role, staff: null }
        });
        current.status =
          input.decision === ReviewDecision.VERIFIED
            ? PublicationStatus.VERIFIED
            : PublicationStatus.REJECTED;
        current.verifiedAt = input.decision === ReviewDecision.VERIFIED ? input.now : null;
        current.updatedAt = input.now;
        return current;
      });
    }
  };

  return {
    users,
    publications,
    authRepository,
    publicationRepository,
    ids: { adminUserId, admin2UserId, staffAUserId, staffBUserId, staffAId, staffBId }
  };
}

function extractCookies(response: Response): Record<string, string> {
  const cookies: Record<string, string> = {};
  const setCookies = response.headers.getSetCookie?.() ?? [];
  for (const header of setCookies) {
    const first = header.split(";")[0] ?? "";
    const idx = first.indexOf("=");
    if (idx > 0) {
      cookies[first.slice(0, idx).trim()] = first.slice(idx + 1).trim();
    }
  }
  return cookies;
}

async function loginAs(baseUrl: string, email: string, password: string) {
  const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: ORIGIN },
    body: JSON.stringify({ email, password })
  });
  assert.equal(res.status, 200);
  const cookies = extractCookies(res);
  return {
    cookieHeader: `aspras_session=${cookies.aspras_session}; aspras_csrf=${cookies.aspras_csrf}`,
    csrfToken: cookies.aspras_csrf
  };
}

describe("Phase 09 Unit: Normalization, eligibility, and privacy-safe duplicates", () => {
  it("normalizes DOIs, HTTPS publication URLs, and deduplicated keywords", () => {
    assert.deepEqual(validateAndNormalizeDoi("https://doi.org/10.5555/TEST.2026.01"), {
      ok: true,
      value: "10.5555/test.2026.01"
    });
    assert.deepEqual(validateAndNormalizeDoi("doi: 10.5555/TEST.2026.01"), {
      ok: true,
      value: "10.5555/test.2026.01"
    });
    assert.equal(validateAndNormalizeDoi("not-a-doi").ok, false);

    assert.equal(validateAndNormalizePublicationUrl("https://example.edu/paper").ok, true);
    assert.equal(validateAndNormalizePublicationUrl("http://example.edu/paper").ok, false);
    assert.equal(validateAndNormalizePublicationUrl("javascript:alert(1)").ok, false);

    const kw = normalizePublicationKeywords([" AI ", "ai", "Distributed Systems", ""]);
    assert.deepEqual(kw, { ok: true, value: ["AI", "Distributed Systems"] });
  });

  it("computes verified-publication eligibility without duplicating multi-author counts", () => {
    assert.equal(isPublicationOfficiallyEligible(PublicationStatus.DRAFT), false);
    assert.equal(isPublicationOfficiallyEligible(PublicationStatus.PENDING), false);
    assert.equal(isPublicationOfficiallyEligible(PublicationStatus.REJECTED), false);
    assert.equal(isPublicationOfficiallyEligible(PublicationStatus.VERIFIED), true);

    const count = countUniqueEligiblePublications([
      { id: "p1", status: PublicationStatus.VERIFIED },
      { id: "p1", status: PublicationStatus.VERIFIED },
      { id: "p2", status: PublicationStatus.PENDING },
      { id: "p3", status: PublicationStatus.DRAFT }
    ]);
    assert.equal(count, 1);

    assert.equal(
      isStaffCreditedOnVerifiedPublication(
        { status: PublicationStatus.VERIFIED, authors: [{ staffId: "s1" }, { staffId: null }] },
        "s1"
      ),
      true
    );
    assert.equal(
      isStaffCreditedOnVerifiedPublication(
        { status: PublicationStatus.PENDING, authors: [{ staffId: "s1" }] },
        "s1"
      ),
      false
    );
  });

  it("redacts private draft/rejected metadata when evaluating duplicate candidates for another staff member", () => {
    const result = evaluateDuplicateCandidates({
      title: "Private Draft Paper",
      publicationYear: 2026,
      doi: "10.5555/private.01",
      viewerRole: "STAFF",
      viewerStaffId: "staff-viewer",
      candidates: [
        {
          id: "pub-private",
          title: "Private Draft Paper",
          year: 2026,
          venue: "Secret Venue",
          doi: "10.5555/private.01",
          status: PublicationStatus.REJECTED,
          submittedById: "other-staff"
        }
      ]
    });
    assert.equal(result.hasDoiConflict, true);
    assert.equal(result.potentialDuplicates.length, 1);
    assert.equal(result.potentialDuplicates[0]!.publicationId, null);
    assert.equal(result.potentialDuplicates[0]!.title, null);
  });
});

describe("Phase 09 HTTP Integration: Research Publication Journeys A–F & Concurrency", () => {
  it("verifies draft/submit, admin verify, rejection/resubmit, duplicates, ownership, and concurrent reviews", async () => {
    const password = "publication-test-secure-passphrase";
    const passwordHash = await hashPassword(password);
    const fixture = createPhase09Fixture(passwordHash);

    const app = createApp({
      enableRateLimit: false,
      routerDeps: {
        authRepository: fixture.authRepository,
        publicationRepository: fixture.publicationRepository
      }
    });

    const server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}`;

    const validAbstract =
      "This research paper investigates dependable distributed indexing pipelines for university academic publication repositories across heterogeneous faculties.";

    try {
      // Unauthenticated rejected
      assert.equal((await fetch(`${baseUrl}/api/v1/publications/me`)).status, 401);
      assert.equal((await fetch(`${baseUrl}/api/v1/publications/admin`)).status, 401);

      const admin1 = await loginAs(baseUrl, "admin@example.edu", password);
      const admin2 = await loginAs(baseUrl, "admin2@example.edu", password);
      const staffA = await loginAs(baseUrl, "staff.a@example.edu", password);
      const staffB = await loginAs(baseUrl, "staff.b@example.edu", password);

      // Role enforcement & CSRF
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/publications/me`, { headers: { Cookie: admin1.cookieHeader } })).status,
        403
      );
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/publications/admin`, { headers: { Cookie: staffA.cookieHeader } })).status,
        403
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/api/v1/publications/me`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Origin: ORIGIN, Cookie: staffA.cookieHeader },
            body: JSON.stringify({ title: "Blocked by CSRF Check" })
          })
        ).status,
        403
      );

      // Forbidden status / submittedById fields rejected
      const forbiddenStatusRes = await fetch(`${baseUrl}/api/v1/publications/me`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffA.cookieHeader,
          "X-CSRF-Token": staffA.csrfToken
        },
        body: JSON.stringify({ title: "Attempt Fake Verified", status: "VERIFIED" })
      });
      assert.equal(forbiddenStatusRes.status, 400);

      // Internal author lookup exposes only minimal attribution data (never email or admin)
      const optionsRes = await fetch(`${baseUrl}/api/v1/publications/authors/options?search=Chidi`, {
        headers: { Cookie: staffA.cookieHeader }
      });
      assert.equal(optionsRes.status, 200);
      const options = (await optionsRes.json()).data;
      assert.equal(options.length, 1);
      assert.equal(options[0].academicStaffId, fixture.ids.staffBId);
      assert.equal("email" in options[0], false);

      // Journey A + E: Create incomplete draft including Staff B as co-author
      const createDraftRes = await fetch(`${baseUrl}/api/v1/publications/me`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffA.cookieHeader,
          "X-CSRF-Token": staffA.csrfToken
        },
        body: JSON.stringify({
          title: "Dependable Distributed Indexing for Campus Research Catalogs",
          publicationType: PublicationType.JOURNAL_ARTICLE,
          authors: [
            { kind: "INTERNAL", academicStaffId: fixture.ids.staffBId, isCorresponding: false },
            { kind: "INTERNAL", academicStaffId: fixture.ids.staffAId, isCorresponding: true },
            { kind: "EXTERNAL", displayName: "Dr. Claire Moreau", affiliation: "Harborview Institute" }
          ]
        })
      });
      assert.equal(createDraftRes.status, 201);
      const draft1 = (await createDraftRes.json()).data;
      assert.equal(draft1.status, PublicationStatus.DRAFT);
      assert.equal(draft1.authors[0].position, 1);
      assert.equal(draft1.authors[1].academicStaffId, fixture.ids.staffAId);

      // Staff B CANNOT view Staff A's private draft even though listed as co-author
      const coauthorDraftRes = await fetch(`${baseUrl}/api/v1/publications/me/${draft1.id}`, {
        headers: { Cookie: staffB.cookieHeader }
      });
      assert.equal(coauthorDraftRes.status, 404);

      // Admin review queue excludes private drafts
      const adminQueueEmpty = (
        await (await fetch(`${baseUrl}/api/v1/publications/admin`, { headers: { Cookie: admin1.cookieHeader } })).json()
      ).data;
      assert.equal(adminQueueEmpty.length, 0);

      // Incomplete draft cannot be submitted
      const incompleteSubmitRes = await fetch(`${baseUrl}/api/v1/publications/me/${draft1.id}/submit`, {
        method: "POST",
        headers: { Origin: ORIGIN, Cookie: staffA.cookieHeader, "X-CSRF-Token": staffA.csrfToken }
      });
      assert.equal(incompleteSubmitRes.status, 400);

      // Complete metadata and test submitter-required guard
      await fetch(`${baseUrl}/api/v1/publications/me/${draft1.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffA.cookieHeader,
          "X-CSRF-Token": staffA.csrfToken
        },
        body: JSON.stringify({
          abstract: validAbstract,
          publicationYear: 2025,
          venue: "Journal of Reliable Academic Systems",
          doi: "https://doi.org/10.5555/ASPRAS.P09.001",
          publicationUrl: "https://example.edu/papers/p09-001",
          keywords: ["Indexing", "Distributed Systems", "indexing"],
          authors: [{ kind: "INTERNAL", academicStaffId: fixture.ids.staffBId, isCorresponding: true }]
        })
      });
      const missingSubmitterRes = await fetch(`${baseUrl}/api/v1/publications/me/${draft1.id}/submit`, {
        method: "POST",
        headers: { Origin: ORIGIN, Cookie: staffA.cookieHeader, "X-CSRF-Token": staffA.csrfToken }
      });
      assert.equal(missingSubmitterRes.status, 400);
      assert.equal((await missingSubmitterRes.json()).error.code, "SUBMITTER_AUTHOR_REQUIRED");

      // Restore submitter (in position 2 — not forced to position 1!) and submit concurrently (only 1 succeeds)
      await fetch(`${baseUrl}/api/v1/publications/me/${draft1.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffA.cookieHeader,
          "X-CSRF-Token": staffA.csrfToken
        },
        body: JSON.stringify({
          authors: [
            { kind: "INTERNAL", academicStaffId: fixture.ids.staffBId, isCorresponding: false },
            { kind: "INTERNAL", academicStaffId: fixture.ids.staffAId, isCorresponding: true },
            { kind: "EXTERNAL", displayName: "Dr. Claire Moreau", affiliation: "Harborview Institute" }
          ]
        })
      });

      const [sub1, sub2] = await Promise.all([
        fetch(`${baseUrl}/api/v1/publications/me/${draft1.id}/submit`, {
          method: "POST",
          headers: { Origin: ORIGIN, Cookie: staffA.cookieHeader, "X-CSRF-Token": staffA.csrfToken }
        }),
        fetch(`${baseUrl}/api/v1/publications/me/${draft1.id}/submit`, {
          method: "POST",
          headers: { Origin: ORIGIN, Cookie: staffA.cookieHeader, "X-CSRF-Token": staffA.csrfToken }
        })
      ]);
      assert.deepEqual([sub1.status, sub2.status].sort(), [200, 409]);

      // Pending publication cannot be edited or deleted by Staff A, nor edited by co-author Staff B
      const editPendingRes = await fetch(`${baseUrl}/api/v1/publications/me/${draft1.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffA.cookieHeader,
          "X-CSRF-Token": staffA.csrfToken
        },
        body: JSON.stringify({ title: "Attempt Edit While Pending" })
      });
      assert.equal(editPendingRes.status, 409);

      const deletePendingRes = await fetch(`${baseUrl}/api/v1/publications/me/${draft1.id}`, {
        method: "DELETE",
        headers: { Origin: ORIGIN, Cookie: staffA.cookieHeader, "X-CSRF-Token": staffA.csrfToken }
      });
      assert.equal(deletePendingRes.status, 409);

      const staffBEditRes = await fetch(`${baseUrl}/api/v1/publications/me/${draft1.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffB.cookieHeader,
          "X-CSRF-Token": staffB.csrfToken
        },
        body: JSON.stringify({ title: "Co-Author Hijack Attempt" })
      });
      assert.equal(staffBEditRes.status, 403);

      // Journey B + F: Concurrent admin verify vs reject — exactly ONE succeeds!
      const [verifyRace, rejectRace] = await Promise.all([
        fetch(`${baseUrl}/api/v1/publications/admin/${draft1.id}/verify`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: ORIGIN,
            Cookie: admin1.cookieHeader,
            "X-CSRF-Token": admin1.csrfToken
          },
          body: JSON.stringify({ expectedRevision: 1, notes: "Metadata verified." })
        }),
        fetch(`${baseUrl}/api/v1/publications/admin/${draft1.id}/reject`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: ORIGIN,
            Cookie: admin2.cookieHeader,
            "X-CSRF-Token": admin2.csrfToken
          },
          body: JSON.stringify({
            expectedRevision: 1,
            reason: "Competing concurrent rejection reason for testing."
          })
        })
      ]);
      assert.deepEqual([verifyRace.status, rejectRace.status].sort(), [200, 409]);
      assert.equal(fixture.publications.get(draft1.id)!.reviews.length, 1);

      // Co-author Staff B can now inspect the submitted publication read-only (reviews hidden)
      const staffBViewRes = await fetch(`${baseUrl}/api/v1/publications/me/${draft1.id}`, {
        headers: { Cookie: staffB.cookieHeader }
      });
      assert.equal(staffBViewRes.status, 200);
      const staffBView = (await staffBViewRes.json()).data;
      assert.equal(staffBView.relationship, "CO_AUTHOR");
      assert.equal(staffBView.eligibility.canEdit, false);
      assert.deepEqual(staffBView.reviews, []);

      // Journey D: Equivalent normalized DOI conflict prevented
      const dupDoiRes = await fetch(`${baseUrl}/api/v1/publications/me`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffB.cookieHeader,
          "X-CSRF-Token": staffB.csrfToken
        },
        body: JSON.stringify({
          title: "Duplicate DOI Attempt",
          doi: "doi:10.5555/aspras.p09.001"
        })
      });
      assert.equal(dupDoiRes.status, 409);
      assert.equal((await dupDoiRes.json()).error.code, "PUBLICATION_DOI_EXISTS");

      // Journey C: Rejection without reason fails, rejection with reason -> correction -> resubmission -> stale revision rejected -> verify
      const pub2Res = await fetch(`${baseUrl}/api/v1/publications/me`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffA.cookieHeader,
          "X-CSRF-Token": staffA.csrfToken
        },
        body: JSON.stringify({
          title: "Adaptive Governance Models for Institutional Data Stewardship",
          publicationType: PublicationType.CONFERENCE_PAPER,
          abstract: validAbstract,
          publicationYear: 2025,
          venue: "Symposium on Academic Informatics",
          doi: null
        })
      });
      assert.equal(pub2Res.status, 201);
      const pub2 = (await pub2Res.json()).data;

      assert.equal(
        (
          await fetch(`${baseUrl}/api/v1/publications/me/${pub2.id}/submit`, {
            method: "POST",
            headers: { Origin: ORIGIN, Cookie: staffA.cookieHeader, "X-CSRF-Token": staffA.csrfToken }
          })
        ).status,
        200
      );

      // Rejection without reason fails
      assert.equal(
        (
          await fetch(`${baseUrl}/api/v1/publications/admin/${pub2.id}/reject`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Origin: ORIGIN,
              Cookie: admin1.cookieHeader,
              "X-CSRF-Token": admin1.csrfToken
            },
            body: JSON.stringify({ expectedRevision: 1, reason: "short" })
          })
        ).status,
        400
      );

      // Valid rejection
      const rejectRes = await fetch(`${baseUrl}/api/v1/publications/admin/${pub2.id}/reject`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: admin1.cookieHeader,
          "X-CSRF-Token": admin1.csrfToken
        },
        body: JSON.stringify({
          expectedRevision: 1,
          reason: "Please provide the complete conference proceedings name and year."
        })
      });
      assert.equal(rejectRes.status, 200);

      // Staff A sees rejection reason, corrects metadata (keeps same id), resubmits -> revision 2
      const rejectedDetail = (
        await (await fetch(`${baseUrl}/api/v1/publications/me/${pub2.id}`, { headers: { Cookie: staffA.cookieHeader } })).json()
      ).data;
      assert.equal(rejectedDetail.status, PublicationStatus.REJECTED);
      assert.match(rejectedDetail.latestRejectionReason, /conference proceedings/i);

      await fetch(`${baseUrl}/api/v1/publications/me/${pub2.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffA.cookieHeader,
          "X-CSRF-Token": staffA.csrfToken
        },
        body: JSON.stringify({ venue: "International Conference on Academic Informatics 2025" })
      });

      const resubmitRes = await fetch(`${baseUrl}/api/v1/publications/me/${pub2.id}/submit`, {
        method: "POST",
        headers: { Origin: ORIGIN, Cookie: staffA.cookieHeader, "X-CSRF-Token": staffA.csrfToken }
      });
      assert.equal(resubmitRes.status, 200);
      const resubmitted = (await resubmitRes.json()).data;
      assert.equal(resubmitted.id, pub2.id);
      assert.equal(resubmitted.submissionRevision, 2);

      // Stale revision (expectedRevision: 1) rejected with 409 PUBLICATION_REVISION_CONFLICT
      const staleVerifyRes = await fetch(`${baseUrl}/api/v1/publications/admin/${pub2.id}/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: admin1.cookieHeader,
          "X-CSRF-Token": admin1.csrfToken
        },
        body: JSON.stringify({ expectedRevision: 1, notes: "Stale approval" })
      });
      assert.equal(staleVerifyRes.status, 409);
      assert.equal((await staleVerifyRes.json()).error.code, "PUBLICATION_REVISION_CONFLICT");

      // Current revision (expectedRevision: 2) succeeds and retains both historical reviews
      const finalVerifyRes = await fetch(`${baseUrl}/api/v1/publications/admin/${pub2.id}/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: admin1.cookieHeader,
          "X-CSRF-Token": admin1.csrfToken
        },
        body: JSON.stringify({ expectedRevision: 2, notes: "Corrected proceedings verified." })
      });
      assert.equal(finalVerifyRes.status, 200);
      const finalPub2 = (await finalVerifyRes.json()).data;
      assert.equal(finalPub2.status, PublicationStatus.VERIFIED);
      assert.equal(finalPub2.reviews.length, 2);

      // Potential non-DOI duplicate check flags matching title + year on verified pub2
      const dupCheckRes = await fetch(`${baseUrl}/api/v1/publications/me/duplicate-check`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffB.cookieHeader,
          "X-CSRF-Token": staffB.csrfToken
        },
        body: JSON.stringify({
          title: "adaptive governance models for institutional data stewardship",
          publicationYear: 2025
        })
      });
      assert.equal(dupCheckRes.status, 200);
      const dupCheck = (await dupCheckRes.json()).data;
      assert.equal(dupCheck.hasDoiConflict, false);
      assert.equal(dupCheck.potentialDuplicates.length, 1);
      assert.equal(dupCheck.potentialDuplicates[0].matchKind, "TITLE_YEAR");

      // Owned draft deletion succeeds cleanly
      const tempDraft = (
        await (
          await fetch(`${baseUrl}/api/v1/publications/me`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Origin: ORIGIN,
              Cookie: staffA.cookieHeader,
              "X-CSRF-Token": staffA.csrfToken
            },
            body: JSON.stringify({ title: "Temporary Draft To Delete" })
          })
        ).json()
      ).data;
      const deleteDraftRes = await fetch(`${baseUrl}/api/v1/publications/me/${tempDraft.id}`, {
        method: "DELETE",
        headers: { Origin: ORIGIN, Cookie: staffA.cookieHeader, "X-CSRF-Token": staffA.csrfToken }
      });
      assert.equal(deleteDraftRes.status, 204);
    } finally {
      server.close();
    }
  });
});
