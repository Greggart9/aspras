import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";
import { Role, UserStatus } from "@prisma/client";
import { createApp } from "../src/app";
import type { AuthRepository, AuthUserRecord } from "../src/modules/auth/auth.types";
import type {
  CollaboratorCandidateHydrationRow,
  CollaboratorRepository,
  CollaboratorSubjectRecord
} from "../src/modules/collaborators/collaborators.types";
import { computeJaccardSimilarity } from "../src/modules/collaborators/jaccard";
import { getCollaboratorRecommendationConfig } from "../src/modules/collaborators/recommendation-configuration";
import { buildCollaboratorMatchEvidence } from "../src/modules/collaborators/recommendation-evidence.service";
import {
  rankCollaboratorCandidates,
  scoreConventionalCollaboratorCandidate,
  scoreHybridCollaboratorCandidate,
  transformCosineSimilarity
} from "../src/modules/collaborators/recommendation-ranking";
import { hashPassword } from "../src/utils/password";

const ORIGIN = "http://localhost:3000";

describe("Phase 16 Unit: Jaccard similarity, hybrid ranking math, cold-start, and match evidence", () => {
  it("computes Jaccard similarity accurately across identical, partial, disjoint, duplicate, and empty sets", () => {
    const partial = computeJaccardSimilarity(
      ["AI", "Cybersecurity", "FinTech", "AI"],
      ["Cybersecurity", "FinTech", "Data Science"]
    );
    assert.equal(partial.available, true);
    assert.equal(partial.intersectionSize, 2);
    assert.equal(partial.unionSize, 4);
    assert.equal(partial.score, 0.5);
    assert.deepEqual(partial.sharedIds, ["Cybersecurity", "FinTech"]);

    const identical = computeJaccardSimilarity(["a", "b"], ["b", "a"]);
    assert.equal(identical.available, true);
    assert.equal(identical.score, 1);

    const disjoint = computeJaccardSimilarity(["a"], ["b"]);
    assert.equal(disjoint.available, true);
    assert.equal(disjoint.score, 0);
    assert.deepEqual(disjoint.sharedIds, []);

    const bothEmpty = computeJaccardSimilarity([], []);
    assert.equal(bothEmpty.available, false);
    assert.equal(bothEmpty.score, null);

    const oneEmpty = computeJaccardSimilarity(["a"], []);
    assert.equal(oneEmpty.available, false);
    assert.equal(oneEmpty.score, null);

    const caseInsensitive = computeJaccardSimilarity(
      ["  Cybersecurity "],
      ["cybersecurity"],
      { caseInsensitive: true }
    );
    assert.equal(caseInsensitive.available, true);
    assert.equal(caseInsensitive.score, 1);
  });

  it("evaluates exact complete weighted score (0.625), missing-signal semantic normalization, zero-preservation, and validation", () => {
    const config = getCollaboratorRecommendationConfig();

    // Section 99 exact mathematical fixture: 0.40*0.8 + 0.30*0.6 + 0.20*0.5 + 0.10*0.25 = 0.625
    const complete = scoreHybridCollaboratorCandidate(
      {
        staffId: "cand-1",
        researchSimilarity: 0.8,
        profileSimilarity: 0.6,
        subjectDeclaredInterestIds: ["i1", "i2"],
        candidateDeclaredInterestIds: ["i2", "i3"], // J = 1/3? wait: use 2/4 = 0.5
        subjectConfirmedAreaIds: ["a1", "a2"],
        candidateConfirmedAreaIds: ["a2", "a3", "a4"] // J = 1/4 = 0.25
      },
      config
    );
    // Re-test with exact J=0.5 (2/4) and J=0.25 (1/4)
    const exactFixture = scoreHybridCollaboratorCandidate(
      {
        staffId: "cand-exact",
        researchSimilarity: 0.8,
        profileSimilarity: 0.6,
        subjectDeclaredInterestIds: ["ai", "cyber", "fintech"],
        candidateDeclaredInterestIds: ["cyber", "fintech", "ds"], // 2/4 = 0.5
        subjectConfirmedAreaIds: ["a1", "a2"],
        candidateConfirmedAreaIds: ["a2", "a3", "a4"] // 1/4 = 0.25
      },
      config
    );
    assert.ok(complete.eligible);
    assert.equal(exactFixture.eligible, true);
    assert.ok(Math.abs(exactFixture.combinedScore - 0.625) < 1e-12);

    // Cold-start candidate (profileSimilarity only = 0.50, no research vector):
    // semantic budget 0.70 * 0.50 = 0.35 (does not inflate above multi-signal stronger match)
    const coldStart = scoreHybridCollaboratorCandidate(
      {
        staffId: "cand-cold",
        researchSimilarity: null,
        profileSimilarity: 0.5,
        subjectDeclaredInterestIds: ["ai"],
        candidateDeclaredInterestIds: [],
        subjectConfirmedAreaIds: ["a1"],
        candidateConfirmedAreaIds: []
      },
      config
    );
    assert.equal(coldStart.eligible, true);
    assert.ok(Math.abs(coldStart.combinedScore - 0.35) < 1e-12);
    assert.equal(coldStart.coverage.researchExpertiseAvailable, false);
    assert.equal(coldStart.coverage.academicProfileAvailable, true);

    // Available zero semantic signal MUST NOT be dropped from semantic denominator:
    // researchSimilarity = 0.0 (available), profileSimilarity = 0.60 -> 0.40*0 + 0.30*0.60 = 0.18 (< 0.22)
    const withAvailableZero = scoreHybridCollaboratorCandidate(
      {
        staffId: "cand-zero-res",
        researchSimilarity: 0.0,
        profileSimilarity: 0.6,
        subjectDeclaredInterestIds: [],
        candidateDeclaredInterestIds: [],
        subjectConfirmedAreaIds: [],
        candidateConfirmedAreaIds: []
      },
      config
    );
    assert.ok(Math.abs(withAvailableZero.combinedScore - 0.18) < 1e-12);
    assert.equal(withAvailableZero.eligible, false);

    // Negative cosine maps to 0; non-finite & out-of-range rejected
    assert.equal(transformCosineSimilarity(-0.42), 0);
    assert.throws(() => transformCosineSimilarity(Number.NaN));
    assert.throws(() => transformCosineSimilarity(1.5));

    // Invalid weights rejected
    assert.throws(() =>
      getCollaboratorRecommendationConfig({
        weights: {
          researchExpertise: -0.1,
          academicProfile: 0.3,
          declaredInterests: 0.2,
          confirmedResearchAreas: 0.1
        }
      })
    );

    // Self-exclusion, deduplication, and deterministic ranking
    const selfCandidate = scoreHybridCollaboratorCandidate(
      {
        staffId: "subject-self",
        researchSimilarity: 1.0,
        profileSimilarity: 1.0,
        subjectDeclaredInterestIds: ["ai"],
        candidateDeclaredInterestIds: ["ai"],
        subjectConfirmedAreaIds: ["a1"],
        candidateConfirmedAreaIds: ["a1"]
      },
      config
    );
    const ranked = rankCollaboratorCandidates("subject-self", [
      selfCandidate,
      coldStart,
      exactFixture,
      exactFixture // duplicate
    ]);
    assert.deepEqual(
      ranked.map((r) => r.staffId),
      ["cand-exact", "cand-cold"]
    );
  });

  it("scores conventional metadata-overlap fallback without fabricating department-only matches", () => {
    const config = getCollaboratorRecommendationConfig();
    const overlap = scoreConventionalCollaboratorCandidate(
      {
        staffId: "c1",
        researchSimilarity: null,
        profileSimilarity: null,
        subjectDeclaredInterestIds: ["ai", "cyber"],
        candidateDeclaredInterestIds: ["cyber"],
        subjectConfirmedAreaIds: [],
        candidateConfirmedAreaIds: [],
        subjectSpecializations: ["Cybersecurity"],
        candidateSpecializations: ["cybersecurity", "Cloud"]
      },
      config
    );
    assert.equal(overlap.eligible, true);
    assert.equal(overlap.mode, "conventional_fallback");

    const noOverlap = scoreConventionalCollaboratorCandidate(
      {
        staffId: "c2",
        researchSimilarity: null,
        profileSimilarity: null,
        subjectDeclaredInterestIds: ["ai"],
        candidateDeclaredInterestIds: ["law"],
        subjectConfirmedAreaIds: [],
        candidateConfirmedAreaIds: [],
        subjectSpecializations: ["Machine Learning"],
        candidateSpecializations: ["Constitutional Law"]
      },
      config
    );
    assert.equal(noOverlap.eligible, false);
  });

  it("constructs strictly evidence-grounded match explanations with zero fabricated publication claims", () => {
    const config = getCollaboratorRecommendationConfig();
    const coldScored = scoreHybridCollaboratorCandidate(
      {
        staffId: "cand-cold",
        researchSimilarity: null,
        profileSimilarity: 0.55,
        subjectDeclaredInterestIds: ["i-sec"],
        candidateDeclaredInterestIds: ["i-sec"],
        subjectConfirmedAreaIds: [],
        candidateConfirmedAreaIds: [],
        subjectSpecializations: ["Network Defense"],
        candidateSpecializations: ["Network Defense"]
      },
      config
    );

    const evidence = buildCollaboratorMatchEvidence({
      scored: coldScored,
      subject: {
        specializations: ["Network Defense"],
        teachingInterests: ["Security"]
      },
      candidate: {
        specializations: ["Network Defense"],
        teachingInterests: ["Security"],
        declaredInterestNamesById: new Map([["i-sec", "Cybersecurity"]]),
        confirmedAreaNamesById: new Map(),
        verifiedPublicationCount: 0,
        hasDeclaredResearchInterests: true
      },
      relationship: {
        sameDepartment: false,
        sameFaculty: true,
        sharedVerifiedPublicationCount: 0
      },
      config
    });

    assert.ok(evidence.some((e) => e.type === "SHARED_DECLARED_INTEREST"));
    assert.ok(evidence.some((e) => e.type === "RELATED_SPECIALIZATION"));
    assert.equal(
      evidence.some(
        (e) =>
          e.type === "SHARED_CONFIRMED_RESEARCH_AREA" ||
          e.type === "PREVIOUS_COAUTHORSHIP" ||
          e.type === "RELATED_RESEARCH_EXPERTISE"
      ),
      false
    );
    for (const item of evidence) {
      assert.equal(/%/.test(item.detail), false);
    }
  });
});

describe("Phase 16 HTTP Integration: Collaborator authorization, validation, privacy, and rate limiting", () => {
  it("enforces STAFF-only authz, resolves subject strictly from session, validates params, sets private no-store, and rate limits", async () => {
    const passwordHash = await hashPassword("ValidStaffPassword!2026");
    const staffUserId = "60000000-0000-4000-8000-000000000001";
    const adminUserId = "60000000-0000-4000-8000-000000000002";
    const staffId = "60000000-0000-4000-8000-000000000011";
    const candId = "60000000-0000-4000-8000-000000000012";

    const usersByEmail = new Map<string, AuthUserRecord>([
      [
        "staff@example.edu",
        {
          id: staffUserId,
          email: "staff@example.edu",
          passwordHash,
          role: Role.STAFF,
          status: UserStatus.ACTIVE,
          staff: {
            id: staffId,
            firstName: "Amina",
            lastName: "Bello",
            academicTitle: "Dr.",
            photoUrl: null
          }
        }
      ],
      [
        "admin@example.edu",
        {
          id: adminUserId,
          email: "admin@example.edu",
          passwordHash,
          role: Role.ADMIN,
          status: UserStatus.ACTIVE,
          staff: null
        }
      ]
    ]);

    const sessions = new Map<
      string,
      { id: string; userId: string; expiresAt: Date; lastActivityAt: Date; revokedAt: Date | null }
    >();

    const authRepo: AuthRepository = {
      async findUserByEmail(email) {
        return usersByEmail.get(email.toLowerCase()) ?? null;
      },
      async findUserById(id) {
        return Array.from(usersByEmail.values()).find((u) => u.id === id) ?? null;
      },
      async updateLastLogin() {},
      async createSession(input) {
        const rec = {
          id: `sess-${sessions.size + 1}`,
          userId: input.userId,
          expiresAt: input.expiresAt,
          lastActivityAt: input.now,
          revokedAt: null
        };
        sessions.set(input.tokenHash, rec);
        return { id: rec.id, expiresAt: rec.expiresAt };
      },
      async findSessionWithUserByTokenHash(tokenHash) {
        const rec = sessions.get(tokenHash);
        if (!rec) return null;
        const user = Array.from(usersByEmail.values()).find((u) => u.id === rec.userId);
        if (!user) return null;
        return {
          id: rec.id,
          userId: rec.userId,
          tokenHash,
          expiresAt: rec.expiresAt,
          lastActivityAt: rec.lastActivityAt,
          revokedAt: rec.revokedAt,
          user
        };
      },
      async touchSessionActivity() {},
      async revokeSessionById() {},
      async revokeSessionByTokenHash() {},
      async revokeAllUserSessions() {
        return 0;
      },
      async replaceAccountToken() {
        throw new Error("unused");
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

    const subjectRecord: CollaboratorSubjectRecord = {
      id: staffId,
      userId: staffUserId,
      departmentId: "60000000-0000-4000-8000-000000000101",
      departmentName: "Computer Science",
      facultyId: "60000000-0000-4000-8000-000000000201",
      facultyName: "Faculty of Computing",
      isProfilePublic: true,
      biography: "Cybersecurity academic.",
      specializations: ["Cybersecurity"],
      teachingInterests: ["Network Security"],
      qualificationCount: 1,
      courseCount: 1,
      experienceCount: 1,
      declaredInterests: [
        { id: "60000000-0000-4000-8000-000000000301", name: "Cybersecurity", slug: "cybersecurity" }
      ],
      confirmedResearchAreas: [],
      verifiedPublicationCount: 0
    };

    const candRow: CollaboratorCandidateHydrationRow = {
      id: candId,
      academicTitle: "Dr.",
      firstName: "Fatima",
      middleName: null,
      lastName: "Abdullahi",
      academicRank: "Lecturer I",
      photoUrl: null,
      specializations: ["Cybersecurity"],
      teachingInterests: ["Network Security"],
      department: {
        id: "60000000-0000-4000-8000-000000000102",
        name: "Software Engineering",
        code: "SEN",
        faculty: {
          id: "60000000-0000-4000-8000-000000000201",
          name: "Faculty of Computing",
          code: "FOC"
        }
      },
      qualifications: [],
      interests: [
        {
          area: {
            id: "60000000-0000-4000-8000-000000000301",
            name: "Cybersecurity",
            slug: "cybersecurity"
          }
        }
      ],
      verifiedPublicationCount: 0,
      confirmedResearchAreas: []
    };

    let observedSubjectUserId: string | null = null;
    const collabRepo: CollaboratorRepository = {
      async findSubjectByUserId(uid) {
        observedSubjectUserId = uid;
        return uid === staffUserId ? subjectRecord : null;
      },
      async areOrgFiltersCompatible() {
        return true;
      },
      async getVerifiedCoAuthorCounts() {
        return new Map();
      },
      async findStructuredOverlapCandidateIds() {
        return { staffIds: [candId], truncated: false };
      },
      async hydrateEligibleCandidates(ids) {
        return ids.includes(candId) ? [candRow] : [];
      },
      async getFilterOptions() {
        return {
          countScope: "overall_public_directory",
          faculties: [],
          ranks: [],
          specializations: [],
          researchAreas: []
        };
      }
    };

    const app = createApp({
      enableRateLimit: false,
      routerDeps: {
        authRepository: authRepo,
        authRateLimitOptions: { enabled: false },
        collaboratorRepository: collabRepo,
        collaboratorRateLimitOptions: { enabled: true, windowMs: 60_000, limit: 2 }
      }
    });

    const server = app.listen(0);
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}/api/v1`;

    async function signIn(email: string): Promise<string> {
      const res = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ email, password: "ValidStaffPassword!2026" })
      });
      assert.equal(res.status, 200);
      const setCookies = res.headers.getSetCookie();
      return setCookies.map((c) => c.split(";")[0]).join("; ");
    }

    try {
      // 1. Anonymous denied (401)
      const anonRes = await fetch(`${baseUrl}/staff/me/collaborators`, {
        headers: { Origin: ORIGIN }
      });
      assert.equal(anonRes.status, 401);

      // 2. Admin without staff role denied (403)
      const adminCookie = await signIn("admin@example.edu");
      const adminRes = await fetch(`${baseUrl}/staff/me/collaborators`, {
        headers: { Origin: ORIGIN, Cookie: adminCookie }
      });
      assert.equal(adminRes.status, 403);

      // 3. Active STAFF succeeds (call 1 of 2), resolves subject from session even if staffId query passed
      const staffCookie = await signIn("staff@example.edu");
      const okRes = await fetch(
        `${baseUrl}/staff/me/collaborators?staffId=${candId}&category=cross_department`,
        { headers: { Origin: ORIGIN, Cookie: staffCookie } }
      );
      assert.equal(okRes.status, 200);
      assert.equal(okRes.headers.get("cache-control"), "private, no-store");
      assert.equal(observedSubjectUserId, staffUserId);
      const okBody = (await okRes.json()) as {
        data: {
          items: Array<{ id: string; relationship: { sameDepartment: boolean } }>;
          recommendation: { effectiveMethod: string; availability: string };
        };
      };
      assert.equal(okBody.data.items.length, 1);
      assert.equal(okBody.data.items[0]?.id, candId);
      assert.equal(okBody.data.items[0]?.relationship.sameDepartment, false);
      assert.equal(okBody.data.recommendation.effectiveMethod, "conventional_fallback");

      // 4. Invalid category rejected (400) — call 2 of 2
      const badCat = await fetch(`${baseUrl}/staff/me/collaborators?category=invalid_cat`, {
        headers: { Origin: ORIGIN, Cookie: staffCookie }
      });
      assert.equal(badCat.status, 400);

      // 5. Call 3 hits per-staff rate limiter (429); /filters remains accessible
      const limited = await fetch(`${baseUrl}/staff/me/collaborators`, {
        headers: { Origin: ORIGIN, Cookie: staffCookie }
      });
      assert.equal(limited.status, 429);

      const filtersRes = await fetch(`${baseUrl}/staff/me/collaborators/filters`, {
        headers: { Origin: ORIGIN, Cookie: staffCookie }
      });
      assert.equal(filtersRes.status, 200);
    } finally {
      server.close();
    }
  });
});
