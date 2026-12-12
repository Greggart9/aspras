import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { PublicationStatus, PublicationType, Role, UserStatus } from "@prisma/client";
import sharp from "sharp";
import { createApp } from "../src/app";
import { createLocalProfilePhotoStorage } from "../src/integrations/storage/profile-photo.storage";
import type { AuthRepository, AuthUserRecord } from "../src/modules/auth/auth.types";
import { isStaffPubliclyDiscoverable } from "../src/modules/public/public-eligibility";
import {
  buildAbstractExcerpt,
  toPublicPublicationCardDto,
  toPublicResearcherCardDto
} from "../src/modules/public/public.mapper";
import type {
  PublicFacultyCardDto,
  PublicPublicationRow,
  PublicRepository,
  PublicResearchAreaDto,
  PublicResearcherRow
} from "../src/modules/public/public.types";
import { hashPassword } from "../src/utils/password";

const ORIGIN = "http://localhost:3000";

describe("Phase 10 Unit: Public eligibility, researcher/publication mappers & privacy", () => {
  it("enforces strict public staff discoverability and omits private/admin fields from public DTOs", () => {
    assert.equal(
      isStaffPubliclyDiscoverable({
        isProfilePublic: true,
        user: { role: Role.STAFF, status: UserStatus.ACTIVE }
      }),
      true
    );
    assert.equal(
      isStaffPubliclyDiscoverable({
        isProfilePublic: false,
        user: { role: Role.STAFF, status: UserStatus.ACTIVE }
      }),
      false
    );
    assert.equal(
      isStaffPubliclyDiscoverable({
        isProfilePublic: true,
        user: { role: Role.STAFF, status: UserStatus.INACTIVE }
      }),
      false
    );
    assert.equal(
      isStaffPubliclyDiscoverable({
        isProfilePublic: true,
        user: { role: Role.STAFF, status: UserStatus.INVITED }
      }),
      false
    );
    assert.equal(
      isStaffPubliclyDiscoverable({
        isProfilePublic: true,
        user: { role: Role.ADMIN, status: UserStatus.ACTIVE }
      }),
      false
    );

    const photoKey = `${randomUUID()}.webp`;
    const researcherDto = toPublicResearcherCardDto({
      id: "40000000-0000-4000-8000-000000000001",
      academicTitle: "Dr.",
      firstName: "Amina",
      middleName: null,
      lastName: "Bello",
      academicRank: "Senior Lecturer",
      photoUrl: photoKey,
      department: {
        id: "20000000-0000-4000-8000-000000000001",
        name: "Computer Science",
        code: "CSC",
        faculty: {
          id: "10000000-0000-4000-8000-000000000001",
          name: "Faculty of Computing",
          code: "FC"
        }
      },
      interests: [
        { area: { id: "a1", name: "Software Engineering", slug: "software-engineering" } },
        { area: { id: "a2", name: "Artificial Intelligence", slug: "artificial-intelligence" } },
        { area: { id: "a3", name: "Cybersecurity", slug: "cybersecurity" } },
        { area: { id: "a4", name: "Data Science", slug: "data-science" } }
      ],
      verifiedPublicationCount: 3
    });

    assert.equal(researcherDto.researchInterests.length, 3);
    assert.equal(researcherDto.additionalInterestCount, 1);
    assert.match(
      researcherDto.photoUrl ?? "",
      /^\/api\/v1\/public\/staff\/40000000-0000-4000-8000-000000000001\/photo\?v=/
    );
    assert.equal("email" in researcherDto, false);
    assert.equal("staffCode" in researcherDto, false);
    assert.equal("userId" in researcherDto, false);
  });

  it("preserves bibliographic author credit on verified publications while withholding links to private/inactive profiles", () => {
    const pubDto = toPublicPublicationCardDto({
      id: "70000000-0000-4000-8000-000000000001",
      title: "Dependable Distributed University Systems",
      type: PublicationType.JOURNAL_ARTICLE,
      year: 2025,
      venue: "Journal of Reliable Computing",
      abstract: "A ".repeat(200),
      keywords: ["k1", "k2", "k3", "k4", "k5"],
      verifiedAt: new Date("2025-10-01T10:00:00.000Z"),
      authors: [
        {
          name: "Public Author",
          staffId: "40000000-0000-4000-8000-000000000001",
          position: 1,
          staff: {
            id: "40000000-0000-4000-8000-000000000001",
            academicTitle: "Prof.",
            firstName: "Amara",
            middleName: null,
            lastName: "Okafor",
            isProfilePublic: true,
            user: { role: Role.STAFF, status: UserStatus.ACTIVE }
          }
        },
        {
          name: "Private Author",
          staffId: "40000000-0000-4000-8000-000000000002",
          position: 2,
          staff: {
            id: "40000000-0000-4000-8000-000000000002",
            academicTitle: "Dr.",
            firstName: "Private",
            middleName: null,
            lastName: "Researcher",
            isProfilePublic: false,
            user: { role: Role.STAFF, status: UserStatus.ACTIVE }
          }
        },
        {
          name: "Dr. External Collaborator",
          staffId: null,
          position: 3,
          staff: null
        }
      ]
    });

    assert.equal(pubDto.keywords.length, 4);
    assert.ok(pubDto.abstractExcerpt && pubDto.abstractExcerpt.length <= 225);
    assert.equal(pubDto.authors[0]!.publicProfileId, "40000000-0000-4000-8000-000000000001");
    assert.equal(pubDto.authors[1]!.displayName, "Dr. Private Researcher");
    assert.equal(pubDto.authors[1]!.publicProfileId, null);
    assert.equal(pubDto.authors[2]!.kind, "EXTERNAL");
    assert.equal(pubDto.authors[2]!.publicProfileId, null);
    assert.equal("reviews" in pubDto, false);
    assert.equal("reason" in pubDto, false);
    assert.equal(buildAbstractExcerpt("   "), null);
  });
});

describe("Phase 10 HTTP Integration: Public homepage API, privacy boundaries & public photo security", () => {
  it("serves anonymous & admin homepage safely, enforces visibility & verification toggles, and protects public photo access", async () => {
    const tmpPhotoDir = await mkdtemp(path.join(os.tmpdir(), "aspras-public-photo-"));
    const photoStorage = createLocalProfilePhotoStorage(tmpPhotoDir);
    const publicPhotoKey = photoStorage.generateKey();
    const privatePhotoKey = photoStorage.generateKey();

    const sampleWebp = await sharp({
      create: { width: 64, height: 64, channels: 3, background: { r: 20, g: 90, b: 180 } }
    })
      .webp()
      .toBuffer();
    await photoStorage.save(publicPhotoKey, sampleWebp);
    await photoStorage.save(privatePhotoKey, sampleWebp);

    const password = "public-homepage-admin-passphrase";
    const passwordHash = await hashPassword(password);
    const adminUserId = "30000000-0000-4000-8000-000000000001";
    const publicStaffId = "40000000-0000-4000-8000-000000000001";
    const privateStaffId = "40000000-0000-4000-8000-000000000002";

    let isPublicStaffVisible = true;
    let isPublicationVerified = false;
    let simulateEmpty = false;
    let simulateDbFailure = false;

    const sessions = new Map<
      string,
      { id: string; userId: string; tokenHash: string; expiresAt: Date; lastActivityAt: Date; revokedAt: Date | null }
    >();

    const adminRecord: AuthUserRecord = {
      id: adminUserId,
      email: "admin@example.edu",
      passwordHash,
      role: Role.ADMIN,
      status: UserStatus.ACTIVE,
      staff: null
    };

    const authRepository: AuthRepository = {
      async findUserByEmail(email) {
        return email.toLowerCase() === adminRecord.email ? adminRecord : null;
      },
      async findUserById(id) {
        return id === adminUserId ? adminRecord : null;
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
        return { ...s, user: adminRecord };
      },
      async touchSessionActivity() {},
      async revokeSessionById() {},
      async revokeSessionByTokenHash() {},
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

    const publicRepository: PublicRepository = {
      async getHomepageData() {
        if (simulateDbFailure) {
          throw new Error("Simulated PostgreSQL connection drop: secret://internal");
        }
        if (simulateEmpty) {
          return {
            statistics: {
              discoverableResearchers: 0,
              verifiedPublications: 0,
              activeFaculties: 0,
              activeDepartments: 0
            },
            researchAreas: [],
            featuredResearchers: [],
            recentPublications: [],
            faculties: []
          };
        }

        const researchers: PublicResearcherRow[] = isPublicStaffVisible
          ? [
              {
                id: publicStaffId,
                academicTitle: "Prof.",
                firstName: "Amara",
                middleName: null,
                lastName: "Okafor",
                academicRank: "Professor",
                photoUrl: publicPhotoKey,
                department: {
                  id: "20000000-0000-4000-8000-000000000001",
                  name: "Computer Science",
                  code: "CSC",
                  faculty: {
                    id: "10000000-0000-4000-8000-000000000001",
                    name: "Faculty of Computing",
                    code: "FC"
                  }
                },
                interests: [
                  {
                    area: {
                      id: "60000000-0000-4000-8000-000000000001",
                      name: "Artificial Intelligence",
                      slug: "artificial-intelligence"
                    }
                  }
                ],
                verifiedPublicationCount: isPublicationVerified ? 1 : 0
              }
            ]
          : [];

        const publications: PublicPublicationRow[] = isPublicationVerified
          ? [
              {
                id: "70000000-0000-4000-8000-000000000001",
                title: "Verified Campus Computing Study",
                type: PublicationType.JOURNAL_ARTICLE,
                year: 2025,
                venue: "Journal of Computing",
                abstract: "Detailed verified abstract for public discovery.",
                keywords: ["computing"],
                verifiedAt: new Date("2025-11-01T00:00:00.000Z"),
                authors: [
                  {
                    name: "Amara Okafor",
                    staffId: publicStaffId,
                    position: 1,
                    staff: {
                      id: publicStaffId,
                      academicTitle: "Prof.",
                      firstName: "Amara",
                      middleName: null,
                      lastName: "Okafor",
                      isProfilePublic: isPublicStaffVisible,
                      user: { role: Role.STAFF, status: UserStatus.ACTIVE }
                    }
                  }
                ]
              }
            ]
          : [];

        const researchAreas: PublicResearchAreaDto[] = [
          {
            id: "60000000-0000-4000-8000-000000000001",
            name: "Artificial Intelligence",
            slug: "artificial-intelligence",
            description: "Machine learning and reasoning.",
            discoverableResearcherCount: researchers.length
          }
        ];

        const faculties: PublicFacultyCardDto[] = [
          {
            id: "10000000-0000-4000-8000-000000000001",
            name: "Faculty of Computing",
            code: "FC",
            description: "Computing disciplines.",
            activeDepartmentCount: 1,
            discoverableResearcherCount: researchers.length
          }
        ];

        return {
          statistics: {
            discoverableResearchers: researchers.length,
            verifiedPublications: publications.length,
            activeFaculties: 1,
            activeDepartments: 1
          },
          researchAreas,
          featuredResearchers: researchers,
          recentPublications: publications,
          faculties
        };
      },

      async findPublicStaffPhotoKey(staffId: string) {
        if (staffId === publicStaffId && isPublicStaffVisible) {
          return publicPhotoKey;
        }
        return null;
      }
    };

    const app = createApp({
      enableRateLimit: false,
      routerDeps: {
        authRepository,
        publicRepository,
        profilePhotoStorage: photoStorage
      }
    });

    const server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // Journey A: Anonymous homepage succeeds without auth and excludes unverified publications
      const anonRes = await fetch(`${baseUrl}/api/v1/public/home`);
      assert.equal(anonRes.status, 200);
      assert.equal(anonRes.headers.get("cache-control"), "no-store");
      const anonJson = await anonRes.json();
      assert.equal(anonJson.success, true);
      assert.equal(anonJson.data.statistics.discoverableResearchers, 1);
      assert.equal(anonJson.data.statistics.verifiedPublications, 0);
      assert.equal(anonJson.data.featuredResearchers.length, 1);
      assert.equal(anonJson.data.recentPublications.length, 0);

      // Journey E: Authenticated ADMIN receives identical privacy-safe public boundary
      const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ email: "admin@example.edu", password })
      });
      assert.equal(loginRes.status, 200);
      const setCookies = loginRes.headers.getSetCookie?.() ?? [];
      const sessionCookie = setCookies
        .map((c) => c.split(";")[0])
        .filter(Boolean)
        .join("; ");
      const adminHomeRes = await fetch(`${baseUrl}/api/v1/public/home`, {
        headers: { Cookie: sessionCookie }
      });
      assert.equal(adminHomeRes.status, 200);
      assert.deepEqual(await adminHomeRes.json(), anonJson);

      // Public photo security: eligible public photo streams safely; private/invalid/traversal rejected
      const okPhotoRes = await fetch(`${baseUrl}/api/v1/public/staff/${publicStaffId}/photo`);
      assert.equal(okPhotoRes.status, 200);
      assert.equal(okPhotoRes.headers.get("content-type"), "image/webp");
      assert.equal(okPhotoRes.headers.get("x-content-type-options"), "nosniff");
      assert.equal(okPhotoRes.headers.get("cache-control"), "no-cache, max-age=0");

      const privatePhotoRes = await fetch(`${baseUrl}/api/v1/public/staff/${privateStaffId}/photo`);
      assert.equal(privatePhotoRes.status, 404);

      const invalidIdPhotoRes = await fetch(`${baseUrl}/api/v1/public/staff/..%2Fsecret/photo`);
      assert.equal(invalidIdPhotoRes.status, 400);

      // Journey B: Disabling profile visibility immediately excludes researcher & revokes public photo access
      isPublicStaffVisible = false;
      const hiddenHome = (await (await fetch(`${baseUrl}/api/v1/public/home`)).json()).data;
      assert.equal(hiddenHome.statistics.discoverableResearchers, 0);
      assert.equal(hiddenHome.featuredResearchers.length, 0);
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/public/staff/${publicStaffId}/photo`)).status,
        404
      );

      // Journey C: Verifying publication makes it eligible & increments unique verified count by 1
      isPublicationVerified = true;
      const verifiedHome = (await (await fetch(`${baseUrl}/api/v1/public/home`)).json()).data;
      assert.equal(verifiedHome.statistics.verifiedPublications, 1);
      assert.equal(verifiedHome.recentPublications.length, 1);
      // Author is currently private -> bibliographic displayName preserved, publicProfileId is null
      assert.equal(verifiedHome.recentPublications[0].authors[0].displayName, "Prof. Amara Okafor");
      assert.equal(verifiedHome.recentPublications[0].authors[0].publicProfileId, null);

      // Journey F: Empty state returns genuine zeroes & empty collections; DB error returns safe 500
      simulateEmpty = true;
      const emptyHome = (await (await fetch(`${baseUrl}/api/v1/public/home`)).json()).data;
      assert.deepEqual(emptyHome.statistics, {
        discoverableResearchers: 0,
        verifiedPublications: 0,
        activeFaculties: 0,
        activeDepartments: 0
      });
      assert.deepEqual(emptyHome.featuredResearchers, []);
      assert.deepEqual(emptyHome.recentPublications, []);

      simulateDbFailure = true;
      const failedRes = await fetch(`${baseUrl}/api/v1/public/home`);
      assert.equal(failedRes.status, 500);
      const failedText = await failedRes.text();
      assert.equal(failedText.includes("secret://internal"), false);
      assert.equal(PublicationStatus.VERIFIED, "VERIFIED");
    } finally {
      server.close();
      await rm(tmpPhotoDir, { recursive: true, force: true });
    }
  });
});
