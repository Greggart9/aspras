import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";
import { Role, UserStatus } from "@prisma/client";
import { createApp } from "../src/app";
import type { AnalyticsRepository } from "../src/modules/analytics/analytics.types";
import type { AuthRepository, AuthUserRecord } from "../src/modules/auth/auth.types";
import type { OrganizationRepository } from "../src/modules/departments/department.types";
import type { PublicationRepository } from "../src/modules/publications/publication.types";
import type { PublicRepository } from "../src/modules/public/public.types";
import type { ProfileRepository } from "../src/modules/staff/profile.types";
import type { StaffRepository } from "../src/modules/staff/staff.types";
import { notFound } from "../src/utils/api-error";
import { hashOpaqueToken } from "../src/utils/crypto";
import { hashPassword } from "../src/utils/password";

const ORIGIN = "http://localhost:3000";

function parseCookiePair(setCookies: string[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const raw of setCookies) {
    const first = raw.split(";")[0] ?? "";
    const eq = first.indexOf("=");
    if (eq > 0) map.set(first.slice(0, eq).trim(), first.slice(eq + 1).trim());
  }
  return map;
}

describe("Phase 18 Security & 5-Role Authorization Matrix", () => {
  it("enforces 5-role permissions, mass assignment rejection, CORS/CSRF/header controls, upload abuse protection, and object-level isolation", async () => {
    const password = "ValidPhase18SecurityPassword!";
    const passwordHash = await hashPassword(password);

    const staffAUserId = "81000000-0000-4000-8000-000000000001";
    const staffAId = "81000000-0000-4000-8000-000000000011";
    const staffBUserId = "81000000-0000-4000-8000-000000000002";
    const staffBId = "81000000-0000-4000-8000-000000000012";
    const invitedUserId = "81000000-0000-4000-8000-000000000003";
    const inactiveUserId = "81000000-0000-4000-8000-000000000004";
    const adminUserId = "81000000-0000-4000-8000-000000000005";

    const validUsers: AuthUserRecord[] = [
      {
        id: staffAUserId,
        email: "staff-a@example.edu",
        passwordHash,
        role: Role.STAFF,
        status: UserStatus.ACTIVE,
        staff: {
          id: staffAId,
          firstName: "Amina",
          lastName: "Bello",
          academicTitle: "Dr.",
          photoUrl: null
        }
      },
      {
        id: staffBUserId,
        email: "staff-b@example.edu",
        passwordHash,
        role: Role.STAFF,
        status: UserStatus.ACTIVE,
        staff: {
          id: staffBId,
          firstName: "Bala",
          lastName: "Musa",
          academicTitle: "Prof.",
          photoUrl: null
        }
      },
      {
        id: invitedUserId,
        email: "invited@example.edu",
        passwordHash,
        role: Role.STAFF,
        status: UserStatus.INVITED,
        staff: {
          id: "81000000-0000-4000-8000-000000000013",
          firstName: "Invited",
          lastName: "User",
          academicTitle: null,
          photoUrl: null
        }
      },
      {
        id: inactiveUserId,
        email: "inactive@example.edu",
        passwordHash,
        role: Role.STAFF,
        status: UserStatus.INACTIVE,
        staff: {
          id: "81000000-0000-4000-8000-000000000014",
          firstName: "Inactive",
          lastName: "User",
          academicTitle: null,
          photoUrl: null
        }
      },
      {
        id: adminUserId,
        email: "admin@example.edu",
        passwordHash,
        role: Role.ADMIN,
        status: UserStatus.ACTIVE,
        staff: null
      }
    ];

    const sessions = new Map<
      string,
      { id: string; userId: string; expiresAt: Date; lastActivityAt: Date; revokedAt: Date | null }
    >();

    const invitedRawToken = "invited-raw-session-token-1234567890abcdef";
    const inactiveRawToken = "inactive-raw-session-token-1234567890abcdef";
    sessions.set(hashOpaqueToken(invitedRawToken), {
      id: "sess-invited",
      userId: invitedUserId,
      expiresAt: new Date(Date.now() + 3_600_000),
      lastActivityAt: new Date(),
      revokedAt: null
    });
    sessions.set(hashOpaqueToken(inactiveRawToken), {
      id: "sess-inactive",
      userId: inactiveUserId,
      expiresAt: new Date(Date.now() + 3_600_000),
      lastActivityAt: new Date(),
      revokedAt: null
    });

    const authRepo: AuthRepository = {
      async findUserByEmail(email) {
        return validUsers.find((u) => u.email === email.toLowerCase()) ?? null;
      },
      async findUserById(id) {
        return validUsers.find((u) => u.id === id) ?? null;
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
        const user = validUsers.find((u) => u.id === rec.userId);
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

    const orgRepo: OrganizationRepository = {
      async getSummary() {
        return {
          totalFaculties: 1,
          activeFaculties: 1,
          archivedFaculties: 0,
          totalDepartments: 1,
          activeDepartments: 1,
          archivedDepartments: 0
        };
      },
      async listFaculties() {
        return { items: [], total: 0 };
      },
      async findFacultyById() {
        return null;
      },
      async createFaculty() {
        throw new Error("unused");
      },
      async updateFaculty() {
        throw new Error("unused");
      },
      async archiveFaculty() {
        throw new Error("unused");
      },
      async restoreFaculty() {
        throw new Error("unused");
      },
      async listDepartments() {
        return { items: [], total: 0 };
      },
      async findDepartmentById() {
        return null;
      },
      async createDepartment() {
        throw new Error("unused");
      },
      async updateDepartment() {
        throw new Error("unused");
      },
      async archiveDepartment() {
        throw new Error("unused");
      },
      async restoreDepartment() {
        throw new Error("unused");
      }
    };

    const staffRepo: StaffRepository = {
      async getSummary() {
        return { totalStaff: 2, activeAccounts: 2, invitedAccounts: 0, inactiveAccounts: 0 };
      },
      async listStaff() {
        return { items: [], total: 0 };
      },
      async findStaffById() {
        return null;
      },
      async createStaff() {
        throw new Error("unused");
      },
      async updateStaff() {
        throw new Error("unused");
      },
      async claimInvitationSend() {
        throw new Error("unused");
      },
      async recordInvitationOutcome() {},
      async deactivateStaff() {
        throw new Error("unused");
      },
      async reactivateStaff() {
        throw new Error("unused");
      }
    };

    const qualBId = "81000000-0000-4000-8000-000000000077";
    const pubBId = "81000000-0000-4000-8000-000000000088";

    const profileRepo: ProfileRepository = {
      async findProfileByUserId(uid) {
        const staffId = uid === staffBUserId ? staffBId : staffAId;
        return {
          id: staffId,
          userId: uid,
          staffCode: uid === staffBUserId ? "ASPRAS-B" : "ASPRAS-A",
          firstName: uid === staffBUserId ? "Bala" : "Amina",
          middleName: null,
          lastName: uid === staffBUserId ? "Musa" : "Bello",
          academicTitle: "Dr.",
          academicRank: "Senior Lecturer",
          biography: null,
          photoKey: "existing-photo.webp",
          specializations: [],
          teachingInterests: [],
          orcid: null,
          googleScholarUrl: null,
          websiteUrl: null,
          officeLocation: null,
          publicEmail: false,
          publicOfficeLocation: false,
          isProfilePublic: false,
          verifiedPublicationCount: 0,
          createdAt: new Date(),
          updatedAt: new Date(),
          user: { id: uid, email: "staff@example.edu", status: UserStatus.ACTIVE },
          department: {
            id: "d1",
            name: "CS",
            code: "CSC",
            isActive: true,
            faculty: { id: "f1", name: "Computing", code: "FOC", isActive: true }
          },
          qualifications: [],
          coursesTaught: [],
          experiences: [],
          achievements: [],
          interests: []
        };
      },
      async updateProfileFields() {
        throw new Error("unused");
      },
      async updatePreferences() {
        throw new Error("unused");
      },
      async getPhotoKeyByUserId() {
        return { staffId: staffAId, photoKey: "existing-photo.webp" };
      },
      async replacePhotoKey() {
        throw new Error("unused");
      },
      async listQualifications() {
        return [];
      },
      async createQualification() {
        throw new Error("unused");
      },
      async updateQualification() {
        throw notFound("Academic qualification record was not found.");
      },
      async deleteQualification() {
        throw notFound("Academic qualification record was not found.");
      },
      async listCourses() {
        return [];
      },
      async createCourse() {
        throw new Error("unused");
      },
      async updateCourse() {
        throw notFound("Course record was not found.");
      },
      async deleteCourse() {
        throw notFound("Course record was not found.");
      },
      async listExperiences() {
        return [];
      },
      async createExperience() {
        throw new Error("unused");
      },
      async updateExperience() {
        throw notFound("Experience record was not found.");
      },
      async deleteExperience() {
        throw notFound("Experience record was not found.");
      },
      async listAchievements() {
        return [];
      },
      async createAchievement() {
        throw new Error("unused");
      },
      async updateAchievement() {
        throw notFound("Achievement record was not found.");
      },
      async deleteAchievement() {
        throw notFound("Achievement record was not found.");
      },
      async listActiveResearchAreas() {
        return { items: [], total: 0 };
      },
      async listResearchInterests() {
        return [];
      },
      async replaceManualResearchInterests() {
        return [];
      }
    };

    const publicationRepo: PublicationRepository = {
      async resolveStaffIdForUser(uid) {
        return uid === staffBUserId ? staffBId : uid === staffAUserId ? staffAId : null;
      },
      async getStaffSummary() {
        return {
          totalAuthorized: 0,
          submittedByMe: 0,
          coAuthored: 0,
          drafts: 0,
          pendingReview: 0,
          verified: 0,
          rejected: 0
        };
      },
      async listStaffPublications() {
        return { items: [], total: 0 };
      },
      async findPublicationById() {
        return null;
      },
      async createDraft() {
        throw new Error("unused");
      },
      async updatePublication() {
        throw new Error("unused");
      },
      async deleteDraft() {
        throw new Error("unused");
      },
      async submitPublication() {
        throw new Error("unused");
      },
      async listInternalAuthorOptions() {
        return [];
      },
      async findDuplicateCandidates() {
        return [];
      },
      async getAdminSummary() {
        return { totalSubmitted: 0, pendingReview: 0, verified: 0, rejected: 0 };
      },
      async listAdminPublications() {
        return { items: [], total: 0 };
      },
      async reviewPublication() {
        throw new Error("unused");
      }
    };

    const publicRepo: PublicRepository = {
      async getHomepageData() {
        return {
          statistics: {
            publicAcademicStaff: 1,
            activeFaculties: 1,
            activeDepartments: 1,
            verifiedPublications: 0
          },
          academicStaff: [],
          faculties: [],
          expertiseAreas: [],
          researchAreas: [],
          recentPublications: []
        };
      },
      async findPublicStaffPhotoKey() {
        return null;
      },
      async searchPublicStaffDirectory() {
        return { items: [], total: 0, totalPublicStaff: 0 };
      },
      async getPublicStaffFilterOptions() {
        return {
          countScope: "overall_public_directory",
          faculties: [],
          departments: [],
          ranks: [],
          specializations: [],
          researchAreas: []
        };
      },
      async findPublicStaffProfileById() {
        return null;
      },
      async listPublicStaffPublications() {
        return null;
      },
      async searchPublicPublicationsDirectory() {
        return { items: [], total: 0, totalVerifiedPublications: 0, activeAuthor: null };
      },
      async getPublicPublicationFilterOptions() {
        return {
          countScope: "overall_verified_publications",
          types: [],
          years: [],
          faculties: [],
          departments: [],
          authors: [],
          researchAreas: []
        };
      },
      async findPublicPublicationById() {
        return null;
      },
      async findRelatedPublicPublications() {
        return null;
      }
    };

    const analyticsRepo: AnalyticsRepository = {
      async getStaffDashboardSummary() {
        return {
          identity: {
            staffId: staffAId,
            displayName: "Dr. Amina Bello",
            staffCode: "ASPRAS-A",
            academicRank: "Senior Lecturer",
            department: { id: "d1", name: "CS", code: "CSC" },
            faculty: { id: "f1", name: "Computing", code: "FOC" },
            isProfilePublic: false,
            isEligibleForPublicDirectory: false,
            publicProfileId: null
          },
          profileCompleteness: { score: 20, sections: [], missingSections: [], note: "Note" },
          academicHighlights: {
            specializationCount: 0,
            specializations: [],
            declaredResearchInterestCount: 0,
            declaredResearchInterests: [],
            qualificationCount: 0,
            courseCount: 0,
            experienceCount: 0,
            achievementCount: 0
          },
          researchSummary: {
            verifiedAuthoredPublications: 0,
            distinctInternalCoAuthors: 0,
            classifiedVerifiedPublications: 0,
            classificationCoverage: {
              classifiedPublications: 0,
              totalVerifiedPublications: 0,
              unclassifiedPublications: 0,
              coverageRatio: null,
              isApplicable: false
            }
          },
          submissionWorkflow: {
            draftCount: 0,
            pendingCount: 0,
            verifiedCount: 0,
            rejectedCount: 0,
            totalSubmittedByMe: 0
          },
          recentSubmissions: [],
          annualTrend: { startYear: 2022, endYear: 2026, points: [] },
          metadata: {
            attribution: "CURRENT_STAFF_AFFILIATION",
            reportingTimezone: "UTC",
            generatedAt: new Date().toISOString()
          }
        };
      },
      async getStaffAnalytics() {
        throw new Error("unused");
      },
      async getAdminDashboard() {
        return {
          population: {
            totalAcademicStaff: 2,
            activeAcademicStaff: 2,
            invitedAcademicStaff: 0,
            inactiveAcademicStaff: 0,
            publiclyDiscoverableStaff: 0,
            activeFaculties: 1,
            activeDepartments: 1
          },
          profileCompleteness: {
            eligibleStaffCount: 2,
            thresholdPercent: 80,
            meetingThresholdCount: 0,
            belowThresholdCount: 2,
            buckets: []
          },
          researchOverview: {
            uniqueVerifiedPublications: 0,
            staffWithVerifiedPublications: 0,
            staffWithZeroVerifiedPublications: 2,
            classifiedVerifiedPublications: 0,
            classificationCoverage: {
              classifiedPublications: 0,
              totalVerifiedPublications: 0,
              unclassifiedPublications: 0,
              coverageRatio: null,
              isApplicable: false
            },
            recentAnnualTrend: { startYear: 2022, endYear: 2026, points: [] }
          },
          workflowWorkload: {
            pendingPublicationSubmissions: 0,
            rejectedPublicationSubmissions: 0,
            draftPublicationSubmissions: 0,
            classificationRunsAwaitingReview: 0,
            invitedStaffAccounts: 0,
            incompleteProfilesCount: 2,
            failedIntelligenceJobs: 0
          },
          metadata: {
            attribution: "CURRENT_STAFF_AFFILIATION",
            reportingTimezone: "UTC",
            generatedAt: new Date().toISOString()
          }
        };
      },
      async getAdminStaffAnalytics() {
        throw new Error("unused");
      },
      async getAdminResearchAnalytics() {
        throw new Error("unused");
      },
      async getAdminResearchAreasAnalytics() {
        throw new Error("unused");
      },
      async getAdminCollaborationAnalytics() {
        throw new Error("unused");
      },
      async getAdminIntelligenceCoverage() {
        throw new Error("unused");
      },
      async getAdminFilterOptions() {
        throw new Error("unused");
      }
    };

    const app = createApp({
      enableRateLimit: false,
      routerDeps: {
        authRepository: authRepo,
        authRateLimitOptions: { enabled: false },
        organizationRepository: orgRepo,
        staffRepository: staffRepo,
        profileRepository: profileRepo,
        publicationRepository: publicationRepo,
        publicRepository: publicRepo,
        analyticsRepository: analyticsRepo
      }
    });

    const server = app.listen(0);
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}/api/v1`;

    async function signIn(email: string) {
      const res = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ email, password })
      });
      assert.equal(res.status, 200);
      const setCookies = res.headers.getSetCookie();
      const map = parseCookiePair(setCookies);
      const sessionCookieRaw = setCookies.find((c) => c.startsWith("aspras_session=")) ?? "";
      assert.ok(sessionCookieRaw.includes("HttpOnly"));
      assert.ok(sessionCookieRaw.includes("SameSite=Lax"));
      return {
        cookieHeader: Array.from(map.entries())
          .map(([k, v]) => `${k}=${v}`)
          .join("; "),
        csrfToken: map.get("aspras_csrf") ?? ""
      };
    }

    try {
      // Security headers & hidden X-Powered-By
      const healthRes = await fetch(`${baseUrl}/health`, { headers: { Origin: ORIGIN } });
      assert.equal(healthRes.status, 200);
      assert.equal(healthRes.headers.get("x-powered-by"), null);
      assert.equal(healthRes.headers.get("x-content-type-options"), "nosniff");
      assert.ok(healthRes.headers.get("x-frame-options"));

      // Disallowed CORS origin denied
      const badCors = await fetch(`${baseUrl}/health`, {
        headers: { Origin: "https://evil.example.com" }
      });
      assert.equal(badCors.status, 403);

      // Login denied for INVITED and INACTIVE users
      for (const email of ["invited@example.edu", "inactive@example.edu"]) {
        const res = await fetch(`${baseUrl}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: ORIGIN },
          body: JSON.stringify({ email, password })
        });
        assert.equal(res.status, 401);
      }

      const staffAuth = await signIn("staff-a@example.edu");
      const adminAuth = await signIn("admin@example.edu");

      // 5-Role Authorization Matrix checks
      const staffEndpoints = [
        "/staff/me",
        "/staff/me/dashboard",
        "/publications/me/summary"
      ];
      const adminEndpoints = [
        "/staff/summary",
        "/faculties",
        "/departments/summary",
        "/publications/admin/summary",
        "/admin/dashboard"
      ];

      for (const path of staffEndpoints) {
        assert.equal(
          (await fetch(`${baseUrl}${path}`, { headers: { Origin: ORIGIN } })).status,
          401
        );
        assert.equal(
          (
            await fetch(`${baseUrl}${path}`, {
              headers: { Origin: ORIGIN, Cookie: `aspras_session=${invitedRawToken}` }
            })
          ).status,
          401
        );
        assert.equal(
          (
            await fetch(`${baseUrl}${path}`, {
              headers: { Origin: ORIGIN, Cookie: `aspras_session=${inactiveRawToken}` }
            })
          ).status,
          401
        );
        assert.equal(
          (
            await fetch(`${baseUrl}${path}`, {
              headers: { Origin: ORIGIN, Cookie: adminAuth.cookieHeader }
            })
          ).status,
          403
        );
        assert.equal(
          (
            await fetch(`${baseUrl}${path}`, {
              headers: { Origin: ORIGIN, Cookie: staffAuth.cookieHeader }
            })
          ).status,
          200
        );
      }

      for (const path of adminEndpoints) {
        assert.equal(
          (await fetch(`${baseUrl}${path}`, { headers: { Origin: ORIGIN } })).status,
          401
        );
        assert.equal(
          (
            await fetch(`${baseUrl}${path}`, {
              headers: { Origin: ORIGIN, Cookie: `aspras_session=${invitedRawToken}` }
            })
          ).status,
          401
        );
        assert.equal(
          (
            await fetch(`${baseUrl}${path}`, {
              headers: { Origin: ORIGIN, Cookie: `aspras_session=${inactiveRawToken}` }
            })
          ).status,
          401
        );
        assert.equal(
          (
            await fetch(`${baseUrl}${path}`, {
              headers: { Origin: ORIGIN, Cookie: staffAuth.cookieHeader }
            })
          ).status,
          403
        );
        assert.equal(
          (
            await fetch(`${baseUrl}${path}`, {
              headers: { Origin: ORIGIN, Cookie: adminAuth.cookieHeader }
            })
          ).status,
          200
        );
      }

      // Cross-account object-level isolation
      const crossQual = await fetch(`${baseUrl}/staff/me/qualifications/${qualBId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffAuth.cookieHeader,
          "X-CSRF-Token": staffAuth.csrfToken
        },
        body: JSON.stringify({ degree: "PhD" })
      });
      assert.equal(crossQual.status, 404);

      const crossPub = await fetch(`${baseUrl}/publications/me/${pubBId}`, {
        headers: { Origin: ORIGIN, Cookie: staffAuth.cookieHeader }
      });
      assert.equal(crossPub.status, 404);

      // Mass assignment blocked on self-profile and publications
      const massAssignProfile = await fetch(`${baseUrl}/staff/me`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffAuth.cookieHeader,
          "X-CSRF-Token": staffAuth.csrfToken
        },
        body: JSON.stringify({ biography: "Valid bio", role: "ADMIN", academicRank: "Professor" })
      });
      assert.equal(massAssignProfile.status, 403);

      const massAssignPub = await fetch(`${baseUrl}/publications/me`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffAuth.cookieHeader,
          "X-CSRF-Token": staffAuth.csrfToken
        },
        body: JSON.stringify({ title: "Injected Status", status: "VERIFIED" })
      });
      assert.equal(massAssignPub.status, 400);

      // CSRF protection: missing X-CSRF-Token & untrusted Sec-Fetch-Site
      const missingCsrf = await fetch(`${baseUrl}/staff/me`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffAuth.cookieHeader
        },
        body: JSON.stringify({ biography: "Updated bio" })
      });
      assert.equal(missingCsrf.status, 403);

      const crossSiteCsrf = await fetch(`${baseUrl}/staff/me`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          "Sec-Fetch-Site": "cross-site",
          Cookie: staffAuth.cookieHeader,
          "X-CSRF-Token": staffAuth.csrfToken
        },
        body: JSON.stringify({ biography: "Updated bio" })
      });
      assert.equal(crossSiteCsrf.status, 403);

      // Malformed SVG/script upload rejected cleanly
      const form = new FormData();
      form.append(
        "photo",
        new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'], {
          type: "image/svg+xml"
        }),
        "../../evil.svg"
      );
      const badUpload = await fetch(`${baseUrl}/staff/me/photo`, {
        method: "PUT",
        headers: {
          Origin: ORIGIN,
          Cookie: staffAuth.cookieHeader,
          "X-CSRF-Token": staffAuth.csrfToken
        },
        body: form
      });
      assert.equal(badUpload.status, 400);

      // Invalid UUID returns clean 400 VALIDATION_ERROR
      const invalidUuid = await fetch(`${baseUrl}/publications/me/not-a-valid-uuid`, {
        headers: { Origin: ORIGIN, Cookie: staffAuth.cookieHeader }
      });
      assert.equal(invalidUuid.status, 400);
    } finally {
      server.close();
    }
  });
});
