import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";
import { PublicationStatus, PublicationType, Role, UserStatus } from "@prisma/client";
import { createApp } from "../src/app";
import {
  buildCsvDocument,
  canonicalizeUndirectedPair,
  classifyCompletenessBucket,
  computeClassificationCoverage,
  escapeCsvCell,
  fillAnnualTrendSeries,
  summarizeIndividualCoAuthorship,
  summarizeInstitutionalCoAuthorship,
  type VerifiedInternalAuthorRow
} from "../src/modules/analytics/analytics-aggregations";
import {
  classifyQualificationDegree,
  computeHighestQualificationSummary
} from "../src/modules/analytics/qualification-hierarchy";
import type {
  AdminCollaborationAnalyticsDto,
  AdminDashboardDto,
  AdminIntelligenceCoverageDto,
  AdminResearchAnalyticsDto,
  AdminResearchAreasAnalyticsDto,
  AdminStaffAnalyticsDto,
  AnalyticsRepository,
  StaffAnalyticsDto,
  StaffDashboardSummaryDto
} from "../src/modules/analytics/analytics.types";
import type { AuthRepository, AuthUserRecord } from "../src/modules/auth/auth.types";
import { hashPassword } from "../src/utils/password";

const ORIGIN = "http://localhost:3000";

describe("Phase 17 Unit: Co-authorship, qualifications, completeness, coverage, and CSV safety", () => {
  it("satisfies Section 57 exact multi-author, multi-faculty, multi-department fixture", () => {
    const pubId = "pub-sec57";
    const rows: VerifiedInternalAuthorRow[] = [
      {
        publicationId: pubId,
        staffId: "staff-3",
        displayName: "Dr. Carol Bello",
        academicRank: "Senior Lecturer",
        departmentId: "dept-3",
        departmentName: "Physics",
        facultyId: "fac-b",
        facultyName: "Faculty B",
        isPubliclyDiscoverable: true
      },
      {
        publicationId: pubId,
        staffId: "staff-1",
        displayName: "Dr. Alice Okonkwo",
        academicRank: "Associate Professor",
        departmentId: "dept-1",
        departmentName: "Computer Science",
        facultyId: "fac-a",
        facultyName: "Faculty A",
        isPubliclyDiscoverable: true
      },
      {
        publicationId: pubId,
        staffId: "staff-2",
        displayName: "Dr. Bob Ibrahim",
        academicRank: "Lecturer I",
        departmentId: "dept-2",
        departmentName: "Mathematics",
        facultyId: "fac-a",
        facultyName: "Faculty A",
        isPubliclyDiscoverable: false
      },
      // Duplicate row defensively ignored
      {
        publicationId: pubId,
        staffId: "staff-1",
        displayName: "Dr. Alice Okonkwo",
        academicRank: "Associate Professor",
        departmentId: "dept-1",
        departmentName: "Computer Science",
        facultyId: "fac-a",
        facultyName: "Faculty A",
        isPubliclyDiscoverable: true
      }
    ];

    const inst = summarizeInstitutionalCoAuthorship(rows);
    assert.equal(inst.multiInternalAuthorPublications, 1);
    assert.equal(inst.distinctCoAuthorPairs, 3); // (1,2), (1,3), (2,3)
    assert.equal(inst.crossDepartmentPublications, 1);
    assert.equal(inst.crossFacultyPublications, 1);
    assert.equal(inst.distinctParticipatingStaff, 3);
    assert.equal(inst.crossFacultyUnitPairs.length, 1);
    assert.equal(inst.crossFacultyUnitPairs[0]?.sharedPublications, 1);
    assert.equal(inst.crossDepartmentUnitPairs.length, 3);

    // Individual co-author privacy check: staff-2 is NOT publicly discoverable => publicProfileId = null
    const indiv = summarizeIndividualCoAuthorship("staff-1", "dept-1", "fac-a", rows);
    assert.equal(indiv.distinctInternalCoAuthors, 2);
    assert.equal(indiv.multiInternalAuthorPublications, 1);
    assert.equal(indiv.crossDepartmentPublications, 1);
    assert.equal(indiv.crossFacultyPublications, 1);
    const bob = indiv.coAuthors.find((c) => c.staffId === "staff-2");
    const carol = indiv.coAuthors.find((c) => c.staffId === "staff-3");
    assert.equal(bob?.publicProfileId, null);
    assert.equal(carol?.publicProfileId, "staff-3");
    assert.equal(bob?.isCrossDepartment, true);
    assert.equal(bob?.isCrossFaculty, false);
    assert.equal(carol?.isCrossFaculty, true);
  });

  it("canonicalizes undirected co-author pairs regardless of ordering and ignores self-pairs", () => {
    assert.equal(canonicalizeUndirectedPair("a", "a"), null);
    const ab = canonicalizeUndirectedPair("staff-a", "staff-b");
    const ba = canonicalizeUndirectedPair("staff-b", "staff-a");
    assert.deepEqual(ab, ba);
    assert.equal(ab?.key, "staff-a:staff-b");
  });

  it("classifies highest qualification per staff member without inflating multi-degree records", () => {
    assert.equal(classifyQualificationDegree("Ph.D. in Computer Science"), "DOCTORATE");
    assert.equal(classifyQualificationDegree("MSc Software Engineering"), "MASTERS");
    assert.equal(
      classifyQualificationDegree("Postgraduate Diploma in Education"),
      "POSTGRADUATE_DIPLOMA_OR_FELLOWSHIP"
    );
    assert.equal(classifyQualificationDegree("B.Sc. Mathematics"), "BACHELORS");
    assert.equal(classifyQualificationDegree("Certificate in Teaching"), "OTHER_OR_UNCLASSIFIED");

    const summary = computeHighestQualificationSummary([
      {
        staffId: "s1",
        degrees: ["B.Sc. Computer Science", "M.Sc. Computer Science", "PhD Computer Science"]
      },
      {
        staffId: "s2",
        degrees: ["MSc Physics", "BSc Physics"]
      },
      {
        staffId: "s3",
        degrees: []
      },
      {
        staffId: "s4",
        degrees: ["Honorary Certificate"]
      }
    ]);

    assert.equal(summary.totalQualificationRecords, 6);
    assert.equal(summary.staffWithQualificationCount, 3);
    assert.equal(summary.staffWithoutQualificationCount, 1);
    const byCat = new Map(summary.distribution.map((d) => [d.category, d.staffCount]));
    assert.equal(byCat.get("DOCTORATE"), 1);
    assert.equal(byCat.get("MASTERS"), 1);
    assert.equal(byCat.get("BACHELORS"), 0);
    assert.equal(byCat.get("OTHER_OR_UNCLASSIFIED"), 1);
    assert.equal(byCat.get("NONE_RECORDED"), 1);
  });

  it("computes coverage ratios, completeness buckets, and zero-filled year trends accurately", () => {
    const emptyCov = computeClassificationCoverage(0, 0);
    assert.equal(emptyCov.isApplicable, false);
    assert.equal(emptyCov.coverageRatio, null);

    const cov = computeClassificationCoverage(3, 4);
    assert.equal(cov.isApplicable, true);
    assert.equal(cov.unclassifiedPublications, 1);
    assert.equal(cov.coverageRatio, 0.75);

    assert.equal(classifyCompletenessBucket(80), "80_100");
    assert.equal(classifyCompletenessBucket(79), "50_79");
    assert.equal(classifyCompletenessBucket(50), "50_79");
    assert.equal(classifyCompletenessBucket(49), "below_50");

    const series = fillAnnualTrendSeries(
      new Map([
        [2022, 2],
        [2025, 4]
      ]),
      2022,
      2025
    );
    assert.deepEqual(series, [
      { year: 2022, count: 2 },
      { year: 2023, count: 0 },
      { year: 2024, count: 0 },
      { year: 2025, count: 4 }
    ]);
  });

  it("escapes CSV delimiters/quotes and neutralizes spreadsheet formula injection", () => {
    assert.equal(escapeCsvCell('Title, "Quoted"'), '"Title, ""Quoted"""');
    assert.equal(escapeCsvCell("=SUM(A1:A5)"), "'=SUM(A1:A5)");
    assert.equal(escapeCsvCell("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
    assert.equal(escapeCsvCell("-1+1"), "'-1+1");
    assert.equal(escapeCsvCell("@SUM(1+1)"), "'@SUM(1+1)");
    assert.equal(escapeCsvCell(" =IMPORTXML()"), "' =IMPORTXML()");
    assert.equal(escapeCsvCell("  ＝1"), "'  ＝1");
    assert.equal(escapeCsvCell("\nHeading"), `"'\nHeading"`);
    assert.equal(escapeCsvCell(42), "42");

    const csv = buildCsvDocument(["Name", "Formula"], [['Alice, "Dr."', "=1+1"]]);
    assert.equal(csv, 'Name,Formula\r\n"Alice, ""Dr.""",\'=1+1\r\n');
  });
});

describe("Phase 17 HTTP Integration: Authorization, strict validation, and CSV export headers", () => {
  it("enforces role boundaries, rejects arbitrary staffId queries, validates years, and exports formula-safe CSV", async () => {
    const passwordHash = await hashPassword("ValidAnalyticsPassword!2026");
    const staffUserId = "71000000-0000-4000-8000-000000000001";
    const adminUserId = "71000000-0000-4000-8000-000000000002";
    const staffId = "71000000-0000-4000-8000-000000000011";
    const otherStaffId = "71000000-0000-4000-8000-000000000099";

    const sessions = new Map<
      string,
      { id: string; userId: string; expiresAt: Date; lastActivityAt: Date; revokedAt: Date | null }
    >();
    const users = new Map<string, AuthUserRecord>([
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

    const authRepo: AuthRepository = {
      async findUserByEmail(email) {
        return users.get(email.toLowerCase()) ?? null;
      },
      async findUserById(id) {
        return Array.from(users.values()).find((u) => u.id === id) ?? null;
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
        const s = sessions.get(tokenHash);
        if (!s) return null;
        const u = Array.from(users.values()).find((x) => x.id === s.userId);
        if (!u) return null;
        return {
          id: s.id,
          userId: s.userId,
          tokenHash,
          expiresAt: s.expiresAt,
          lastActivityAt: s.lastActivityAt,
          revokedAt: s.revokedAt,
          user: u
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

    let observedStaffUserId: string | null = null;
    const staffDashboardStub: StaffDashboardSummaryDto = {
      identity: {
        staffId,
        displayName: "Dr. Amina Bello",
        staffCode: "ASPRAS-100",
        academicRank: "Senior Lecturer",
        department: { id: "dept-1", name: "Computer Science", code: "CSC" },
        faculty: { id: "fac-1", name: "Faculty of Computing", code: "FOC" },
        isProfilePublic: true,
        isEligibleForPublicDirectory: true,
        publicProfileId: staffId
      },
      profileCompleteness: {
        score: 90,
        sections: [],
        missingSections: [],
        note: "Measures recorded academic profile information rather than academic performance."
      },
      academicHighlights: {
        specializationCount: 1,
        specializations: ["Machine Learning"],
        declaredResearchInterestCount: 1,
        declaredResearchInterests: [{ areaId: "area-1", name: "AI", slug: "ai" }],
        qualificationCount: 1,
        courseCount: 1,
        experienceCount: 1,
        achievementCount: 0
      },
      researchSummary: {
        verifiedAuthoredPublications: 1,
        distinctInternalCoAuthors: 0,
        classifiedVerifiedPublications: 1,
        classificationCoverage: computeClassificationCoverage(1, 1)
      },
      submissionWorkflow: {
        draftCount: 0,
        pendingCount: 0,
        verifiedCount: 1,
        rejectedCount: 0,
        totalSubmittedByMe: 1
      },
      recentSubmissions: [
        {
          id: "pub-1",
          title: "=HACK_TITLE",
          type: PublicationType.JOURNAL_ARTICLE,
          year: 2025,
          status: PublicationStatus.VERIFIED,
          submittedAt: "2025-01-01T00:00:00.000Z",
          verifiedAt: "2025-01-02T00:00:00.000Z",
          updatedAt: "2025-01-02T00:00:00.000Z"
        }
      ],
      annualTrend: {
        startYear: 2022,
        endYear: 2026,
        points: [{ year: 2025, count: 1 }]
      },
      metadata: {
        attribution: "CURRENT_STAFF_AFFILIATION",
        reportingTimezone: "UTC",
        generatedAt: "2026-12-15T10:00:00.000Z"
      }
    };

    const staffAnalyticsStub: StaffAnalyticsDto = {
      scope: {
        staffId,
        startYear: 2022,
        endYear: 2026,
        isCustomYearRange: false,
        publicationStatus: "VERIFIED"
      },
      summary: {
        verifiedAuthoredPublications: 1,
        classifiedPublications: 1,
        classificationCoverage: computeClassificationCoverage(1, 1),
        distinctInternalCoAuthors: 0,
        multiInternalAuthorPublications: 0,
        crossDepartmentPublications: 0,
        crossFacultyPublications: 0
      },
      annualTrend: [{ year: 2025, count: 1 }],
      publicationTypes: [{ type: PublicationType.JOURNAL_ARTICLE, count: 1 }],
      confirmedResearchAreas: [
        { areaId: "area-1", name: "Artificial Intelligence", slug: "ai", isActive: true, publicationCount: 1 }
      ],
      declaredResearchInterests: [{ areaId: "area-1", name: "Artificial Intelligence", slug: "ai" }],
      coAuthors: [],
      verifiedPublicationExportRows: [
        {
          publicationId: "pub-1",
          title: "=CMD|' /C calc'!A0",
          type: PublicationType.JOURNAL_ARTICLE,
          year: 2025,
          venue: "Journal of Computing",
          doi: "10.5555/test",
          verifiedAt: "2025-01-02T00:00:00.000Z",
          internalAuthorCount: 1,
          externalAuthorCount: 0,
          confirmedResearchAreas: ["Artificial Intelligence"]
        }
      ],
      metadata: {
        attribution: "CURRENT_STAFF_AFFILIATION",
        reportingTimezone: "UTC",
        generatedAt: "2026-12-15T10:00:00.000Z",
        researchAreaCountsMayOverlap: true
      }
    };

    const adminDashboardStub: AdminDashboardDto = {
      population: {
        totalAcademicStaff: 1,
        activeAcademicStaff: 1,
        invitedAcademicStaff: 0,
        inactiveAcademicStaff: 0,
        publiclyDiscoverableStaff: 1,
        activeFaculties: 1,
        activeDepartments: 1
      },
      profileCompleteness: {
        eligibleStaffCount: 1,
        thresholdPercent: 80,
        meetingThresholdCount: 1,
        belowThresholdCount: 0,
        buckets: [
          { key: "80_100", label: "80–100%", count: 1 },
          { key: "50_79", label: "50–79%", count: 0 },
          { key: "below_50", label: "Below 50%", count: 0 }
        ]
      },
      researchOverview: {
        uniqueVerifiedPublications: 1,
        staffWithVerifiedPublications: 1,
        staffWithZeroVerifiedPublications: 0,
        classifiedVerifiedPublications: 1,
        classificationCoverage: computeClassificationCoverage(1, 1),
        recentAnnualTrend: { startYear: 2022, endYear: 2026, points: [] }
      },
      workflowWorkload: {
        pendingPublicationSubmissions: 0,
        rejectedPublicationSubmissions: 0,
        draftPublicationSubmissions: 0,
        classificationRunsAwaitingReview: 0,
        invitedStaffAccounts: 0,
        incompleteProfilesCount: 0,
        failedIntelligenceJobs: 0
      },
      metadata: {
        attribution: "CURRENT_STAFF_AFFILIATION",
        reportingTimezone: "UTC",
        generatedAt: "2026-12-15T10:00:00.000Z"
      }
    };

    const analyticsRepo: AnalyticsRepository = {
      async getStaffDashboardSummary(uid) {
        observedStaffUserId = uid;
        return staffDashboardStub;
      },
      async getStaffAnalytics(uid) {
        observedStaffUserId = uid;
        return staffAnalyticsStub;
      },
      async getAdminDashboard() {
        return adminDashboardStub;
      },
      async getAdminStaffAnalytics(): Promise<AdminStaffAnalyticsDto> {
        throw new Error("unused");
      },
      async getAdminResearchAnalytics(): Promise<AdminResearchAnalyticsDto> {
        return {
          scope: {
            startYear: 2022,
            endYear: 2026,
            isCustomYearRange: false,
            facultyId: null,
            departmentId: null,
            rank: null,
            publicationType: null,
            researchAreaId: null,
            publicationStatus: "VERIFIED"
          },
          summary: {
            uniqueVerifiedPublications: 1,
            internalAuthorshipContributions: 1,
            classifiedPublications: 1,
            classificationCoverage: computeClassificationCoverage(1, 1),
            scopedStaffCount: 1,
            scopedStaffWithVerifiedPublications: 1,
            scopedStaffWithZeroVerifiedPublications: 0
          },
          annualTrend: [],
          publicationTypes: [],
          facultyParticipation: [],
          departmentParticipation: [],
          publicationExportRows: [],
          metadata: {
            attribution: "CURRENT_STAFF_AFFILIATION",
            reportingTimezone: "UTC",
            generatedAt: "2026-12-15T10:00:00.000Z"
          }
        };
      },
      async getAdminResearchAreasAnalytics(): Promise<AdminResearchAreasAnalyticsDto> {
        throw new Error("unused");
      },
      async getAdminCollaborationAnalytics(): Promise<AdminCollaborationAnalyticsDto> {
        throw new Error("unused");
      },
      async getAdminIntelligenceCoverage(): Promise<AdminIntelligenceCoverageDto> {
        throw new Error("unused");
      },
      async getAdminFilterOptions() {
        return {
          yearBounds: { minYear: 1900, maxYear: 2026, defaultStartYear: 2022, defaultEndYear: 2026 },
          faculties: [],
          departments: [],
          ranks: [],
          publicationTypes: [],
          researchAreas: []
        };
      }
    };

    const app = createApp({
      enableRateLimit: false,
      routerDeps: {
        authRepository: authRepo,
        authRateLimitOptions: { enabled: false },
        analyticsRepository: analyticsRepo
      }
    });

    const server = app.listen(0);
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}/api/v1`;

    async function signIn(email: string): Promise<string> {
      const res = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ email, password: "ValidAnalyticsPassword!2026" })
      });
      assert.equal(res.status, 200);
      return res.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; ");
    }

    try {
      // 1. Anonymous rejected on all private analytics routes
      for (const route of [
        "/staff/me/dashboard",
        "/staff/me/analytics",
        "/staff/me/analytics/export?reportType=verified_publications",
        "/admin/dashboard",
        "/admin/analytics/research",
        "/admin/analytics/export?reportType=verified_publications_summary"
      ]) {
        const res = await fetch(`${baseUrl}${route}`, { headers: { Origin: ORIGIN } });
        assert.equal(res.status, 401, `Expected 401 for anonymous GET ${route}`);
      }

      const staffCookie = await signIn("staff@example.edu");
      const adminCookie = await signIn("admin@example.edu");

      // 2. Role isolation: STAFF forbidden from /admin/*, ADMIN forbidden from /staff/me/*
      for (const adminRoute of [
        "/admin/dashboard",
        "/admin/analytics/staff",
        "/admin/analytics/research",
        "/admin/analytics/export?reportType=academic_staff_summary"
      ]) {
        const res = await fetch(`${baseUrl}${adminRoute}`, {
          headers: { Origin: ORIGIN, Cookie: staffCookie }
        });
        assert.equal(res.status, 403, `Expected 403 for STAFF GET ${adminRoute}`);
      }

      for (const staffRoute of [
        "/staff/me/dashboard",
        "/staff/me/analytics",
        "/staff/me/analytics/export?reportType=verified_publications"
      ]) {
        const res = await fetch(`${baseUrl}${staffRoute}`, {
          headers: { Origin: ORIGIN, Cookie: adminCookie }
        });
        assert.equal(res.status, 403, `Expected 403 for ADMIN GET ${staffRoute}`);
      }

      // 3. Strict validation rejects arbitrary staffId override and inverted year ranges
      const subjectOverride = await fetch(
        `${baseUrl}/staff/me/analytics?staffId=${otherStaffId}`,
        { headers: { Origin: ORIGIN, Cookie: staffCookie } }
      );
      assert.equal(subjectOverride.status, 400);

      const invertedYears = await fetch(
        `${baseUrl}/staff/me/analytics?startYear=2026&endYear=2022`,
        { headers: { Origin: ORIGIN, Cookie: staffCookie } }
      );
      assert.equal(invertedYears.status, 400);

      const excessiveSpan = await fetch(
        `${baseUrl}/admin/analytics/research?startYear=1920&endYear=2026`,
        { headers: { Origin: ORIGIN, Cookie: adminCookie } }
      );
      assert.equal(excessiveSpan.status, 400);

      // 4. Staff dashboard & analytics omit export-only rows and set Cache-Control: private, no-store
      const staffDash = await fetch(`${baseUrl}/staff/me/dashboard`, {
        headers: { Origin: ORIGIN, Cookie: staffCookie }
      });
      assert.equal(staffDash.status, 200);
      assert.equal(staffDash.headers.get("cache-control"), "private, no-store");
      assert.equal(observedStaffUserId, staffUserId);

      const staffStats = await fetch(`${baseUrl}/staff/me/analytics`, {
        headers: { Origin: ORIGIN, Cookie: staffCookie }
      });
      assert.equal(staffStats.status, 200);
      const staffStatsJson = (await staffStats.json()) as { data: Record<string, unknown> };
      assert.equal("verifiedPublicationExportRows" in staffStatsJson.data, false);

      // 5. Staff CSV export returns attachment headers and formula-neutralized cells
      const csvRes = await fetch(
        `${baseUrl}/staff/me/analytics/export?reportType=verified_publications`,
        { headers: { Origin: ORIGIN, Cookie: staffCookie } }
      );
      assert.equal(csvRes.status, 200);
      assert.equal(csvRes.headers.get("cache-control"), "private, no-store");
      assert.equal(csvRes.headers.get("x-content-type-options"), "nosniff");
      assert.ok(csvRes.headers.get("content-type")?.includes("text/csv"));
      assert.ok(
        csvRes.headers
          .get("content-disposition")
          ?.includes('attachment; filename="aspras-staff-verified_publications-')
      );
      const csvText = await csvRes.text();
      assert.ok(csvText.includes("'=CMD|' /C calc'!A0"));
    } finally {
      server.close();
    }
  });
});
