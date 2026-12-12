import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  AchievementCategory,
  ExperienceCategory,
  PublicationStatus,
  PublicationType,
  Role,
  UserStatus
} from "@prisma/client";
import sharp from "sharp";
import { createApp } from "../src/app";
import { createLocalProfilePhotoStorage } from "../src/integrations/storage/profile-photo.storage";
import type { AuthRepository, AuthUserRecord } from "../src/modules/auth/auth.types";
import {
  escapeLikePattern,
  normalizeConventionalSearchQuery,
  scoreConventionalStaffMatch,
  type SearchablePublicStaffDocument
} from "../src/modules/public/public-staff-search";
import { computePublicStaffResearchSummary } from "../src/modules/public/public-staff-statistics";
import type {
  PublicAcademicStaffRow,
  PublicPublicationRow,
  PublicRepository,
  PublicStaffDirectoryParams,
  PublicStaffProfileRow
} from "../src/modules/public/public.types";
import { ACADEMIC_RANKS } from "../src/modules/staff/staff.constants";
import { hashPassword } from "../src/utils/password";

const ORIGIN = "http://localhost:3000";

describe("Phase 11 Unit: Conventional search normalization, relevance ranking & research statistics", () => {
  it("normalizes queries with leading academic titles, Unicode, punctuation, and LIKE escaping", () => {
    const q = normalizeConventionalSearchQuery("  Dr.   Chidinma   O'Connor-Bello  ");
    assert.equal(q.withoutTitle, "chidinma o'connor-bello");
    assert.deepEqual(q.tokens, ["chidinma", "o'connor-bello"]);

    const bounded = normalizeConventionalSearchQuery("one two three four five six seven eight nine ten");
    assert.equal(bounded.tokens.length, 8);

    assert.equal(escapeLikePattern("100%_test\\path"), "100\\%\\_test\\\\path");
  });

  it("ranks exact full-name matches above partial name, specialization, biography, and publication matches", () => {
    const query = normalizeConventionalSearchQuery("Dr. David Adewale");

    const exactPerson: SearchablePublicStaffDocument = {
      academicTitle: "Dr.",
      firstName: "David",
      middleName: null,
      lastName: "Adewale",
      academicRank: "Senior Lecturer",
      biography: null,
      specializations: ["Embedded Systems"],
      teachingInterests: [],
      departmentName: "Computer Engineering",
      facultyName: "Faculty of Engineering",
      qualifications: [],
      coursesTaught: [],
      experiences: [],
      researchInterestNames: [],
      verifiedPublications: [] // Zero publications must still rank #1 for exact name!
    };

    const bioMention: SearchablePublicStaffDocument = {
      academicTitle: "Prof.",
      firstName: "Kemi",
      middleName: null,
      lastName: "Salami",
      academicRank: "Professor",
      biography: "Collaborated with David Adewale on university curriculum development.",
      specializations: ["Higher Education Policy"],
      teachingInterests: [],
      departmentName: "Education",
      facultyName: "Faculty of Education",
      qualifications: [],
      coursesTaught: [],
      experiences: [],
      researchInterestNames: [],
      verifiedPublications: [
        { title: "Study citing David Adewale methods", keywords: ["david", "adewale"] }
      ]
    };

    const exactScore = scoreConventionalStaffMatch(exactPerson, query);
    const incidentalScore = scoreConventionalStaffMatch(bioMention, query);
    assert.ok(exactScore >= 1000);
    assert.ok(incidentalScore > 0);
    assert.ok(exactScore > incidentalScore);
  });

  it("computes basic verified research summary with deduplication, filled year gaps, and privacy-safe co-authors", () => {
    const selfId = "40000000-0000-4000-8000-000000000001";
    const publicCoAuthorId = "40000000-0000-4000-8000-000000000002";
    const privateCoAuthorId = "40000000-0000-4000-8000-000000000003";
    const inactiveCoAuthorId = "40000000-0000-4000-8000-000000000004";

    const pub1 = {
      id: "p1",
      year: 2022,
      type: PublicationType.JOURNAL_ARTICLE,
      authors: [
        {
          staffId: selfId,
          staff: { id: selfId, isProfilePublic: true, user: { role: Role.STAFF, status: UserStatus.ACTIVE } }
        },
        {
          staffId: publicCoAuthorId,
          staff: { id: publicCoAuthorId, isProfilePublic: true, user: { role: Role.STAFF, status: UserStatus.ACTIVE } }
        },
        {
          staffId: privateCoAuthorId,
          staff: { id: privateCoAuthorId, isProfilePublic: false, user: { role: Role.STAFF, status: UserStatus.ACTIVE } }
        },
        {
          staffId: inactiveCoAuthorId,
          staff: { id: inactiveCoAuthorId, isProfilePublic: true, user: { role: Role.STAFF, status: UserStatus.INACTIVE } }
        }
      ]
    };

    const pub2 = {
      id: "p2",
      year: 2025,
      type: PublicationType.CONFERENCE_PAPER,
      authors: [
        {
          staffId: selfId,
          staff: { id: selfId, isProfilePublic: true, user: { role: Role.STAFF, status: UserStatus.ACTIVE } }
        },
        {
          staffId: publicCoAuthorId,
          staff: { id: publicCoAuthorId, isProfilePublic: true, user: { role: Role.STAFF, status: UserStatus.ACTIVE } }
        }
      ]
    };

    // Pass pub1 twice to confirm deduplication by publication id
    const summary = computePublicStaffResearchSummary({
      staffId: selfId,
      declaredResearchInterestCount: 2,
      verifiedPublications: [pub1, pub1, pub2]
    });

    assert.equal(summary.verifiedPublicationCount, 2);
    assert.equal(summary.publicCoAuthorCount, 1); // Only publicCoAuthorId, deduplicated, excluding self/private/inactive
    assert.equal(summary.declaredResearchInterestCount, 2);
    assert.deepEqual(summary.publicationsByYear, [
      { year: 2022, count: 1 },
      { year: 2023, count: 0 },
      { year: 2024, count: 0 },
      { year: 2025, count: 1 }
    ]);
    assert.equal(summary.publicationsByType.length, 2);

    const emptySummary = computePublicStaffResearchSummary({
      staffId: selfId,
      declaredResearchInterestCount: 0,
      verifiedPublications: []
    });
    assert.equal(emptySummary.verifiedPublicationCount, 0);
    assert.deepEqual(emptySummary.publicationsByYear, []);
    assert.equal(emptySummary.publicCoAuthorCount, 0);
  });
});

describe("Phase 11 HTTP Integration: Directory search, filters, profiles, privacy & hidden-data protection", () => {
  it("enforces eligibility, conventional search, hidden-data protection, privacy toggles, and publication pagination", async () => {
    const tmpPhotoDir = await mkdtemp(path.join(os.tmpdir(), "aspras-phase11-photo-"));
    const photoStorage = createLocalProfilePhotoStorage(tmpPhotoDir);
    const photoKey = photoStorage.generateKey();
    await photoStorage.save(
      photoKey,
      await sharp({
        create: { width: 64, height: 64, channels: 3, background: { r: 24, g: 100, b: 170 } }
      })
        .webp()
        .toBuffer()
    );

    const facultyCompId = "10000000-0000-4000-8000-000000000001";
    const facultyEngId = "10000000-0000-4000-8000-000000000002";
    const deptSweId = "20000000-0000-4000-8000-000000000001";
    const deptElecId = "20000000-0000-4000-8000-000000000002";
    const areaAiId = "60000000-0000-4000-8000-000000000001";

    const staffPublicWithPubsId = "40000000-0000-4000-8000-000000000001";
    const staffZeroPubsId = "40000000-0000-4000-8000-000000000002";
    const staffPrivateId = "40000000-0000-4000-8000-000000000003";
    const staffInactiveId = "40000000-0000-4000-8000-000000000004";

    interface FixtureStaff {
      id: string;
      academicTitle: string | null;
      firstName: string;
      middleName: string | null;
      lastName: string;
      academicRank: string;
      biography: string | null;
      photoUrl: string | null;
      specializations: string[];
      teachingInterests: string[];
      orcid: string | null;
      scholarUrl: string | null;
      websiteUrl: string | null;
      officeLocation: string | null;
      isProfilePublic: boolean;
      publicEmail: boolean;
      publicOfficeLocation: boolean;
      user: { email: string; role: Role; status: UserStatus };
      department: {
        id: string;
        name: string;
        code: string;
        faculty: { id: string; name: string; code: string };
      };
      qualifications: PublicStaffProfileRow["qualifications"];
      coursesTaught: PublicStaffProfileRow["coursesTaught"];
      experiences: PublicStaffProfileRow["experiences"];
      achievements: PublicStaffProfileRow["achievements"];
      interests: PublicStaffProfileRow["interests"];
    }

    const staffRecords: FixtureStaff[] = [
      {
        id: staffPublicWithPubsId,
        academicTitle: "Dr.",
        firstName: "David",
        middleName: null,
        lastName: "Adewale",
        academicRank: "Senior Lecturer",
        biography: "Focuses on resilient distributed software systems and formal verification.",
        photoUrl: photoKey,
        specializations: ["Cybersecurity", "Software Architecture"],
        teachingInterests: ["Database Systems", "Software Engineering"],
        orcid: "0000-0002-1825-0097",
        scholarUrl: "https://scholar.google.com/citations?user=DavidAdewale1",
        websiteUrl: "https://computing.university.edu/david-adewale",
        officeLocation: "SECRET_OFFICE_TOKEN_889",
        isProfilePublic: true,
        publicEmail: false,
        publicOfficeLocation: false,
        user: { email: "secret.email.token.774@example.edu", role: Role.STAFF, status: UserStatus.ACTIVE },
        department: {
          id: deptSweId,
          name: "Software Engineering",
          code: "SWE",
          faculty: { id: facultyCompId, name: "Faculty of Computing", code: "FC" }
        },
        qualifications: [
          {
            id: "q1",
            degree: "PhD",
            fieldOfStudy: "Software Engineering",
            institution: "Westfield University",
            year: 2019,
            description: "Formal methods in enterprise systems."
          }
        ],
        coursesTaught: [
          {
            id: "c1",
            title: "Database Management Systems",
            code: "SWE 301",
            level: "Undergraduate",
            description: "Relational design and query processing."
          }
        ],
        experiences: [
          {
            id: "e1",
            role: "Senior Lecturer",
            institution: "University of Example",
            category: ExperienceCategory.ACADEMIC,
            startYear: 2020,
            endYear: null,
            isCurrent: true,
            description: null
          }
        ],
        achievements: [
          {
            id: "a1",
            title: "Best Academic Mentor",
            issuer: "Faculty of Computing",
            category: AchievementCategory.AWARD,
            year: 2024,
            description: null
          }
        ],
        interests: [{ area: { id: areaAiId, name: "Artificial Intelligence", slug: "artificial-intelligence" } }]
      },
      {
        id: staffZeroPubsId,
        academicTitle: "Ms.",
        firstName: "Zainab",
        middleName: null,
        lastName: "Musa",
        academicRank: "Assistant Lecturer",
        biography: "Teaches power electronics and sustainable solar microgrids.",
        photoUrl: null,
        specializations: ["Renewable Energy"],
        teachingInterests: ["Circuit Analysis"],
        orcid: null,
        scholarUrl: null,
        websiteUrl: null,
        officeLocation: "Room 108, Engineering Annex",
        isProfilePublic: true,
        publicEmail: true,
        publicOfficeLocation: true,
        user: { email: "z.musa@example.edu", role: Role.STAFF, status: UserStatus.ACTIVE },
        department: {
          id: deptElecId,
          name: "Electrical Engineering",
          code: "EEE",
          faculty: { id: facultyEngId, name: "Faculty of Engineering", code: "FE" }
        },
        qualifications: [
          {
            id: "q2",
            degree: "MSc",
            fieldOfStudy: "Renewable Energy Engineering",
            institution: "Northbridge University",
            year: 2023,
            description: null
          }
        ],
        coursesTaught: [],
        experiences: [],
        achievements: [],
        interests: []
      },
      {
        id: staffPrivateId,
        academicTitle: "Prof.",
        firstName: "Private",
        middleName: null,
        lastName: "HiddenPerson",
        academicRank: "Professor",
        biography: "PRIVATE_BIO_TOKEN_551",
        photoUrl: photoKey,
        specializations: ["PRIVATE_SPEC_TOKEN_552"],
        teachingInterests: [],
        orcid: null,
        scholarUrl: null,
        websiteUrl: null,
        officeLocation: null,
        isProfilePublic: false,
        publicEmail: true,
        publicOfficeLocation: true,
        user: { email: "private.hidden@example.edu", role: Role.STAFF, status: UserStatus.ACTIVE },
        department: {
          id: deptSweId,
          name: "Software Engineering",
          code: "SWE",
          faculty: { id: facultyCompId, name: "Faculty of Computing", code: "FC" }
        },
        qualifications: [],
        coursesTaught: [],
        experiences: [],
        achievements: [],
        interests: []
      },
      {
        id: staffInactiveId,
        academicTitle: "Dr.",
        firstName: "Former",
        middleName: null,
        lastName: "InactiveStaff",
        academicRank: "Senior Lecturer",
        biography: "INACTIVE_BIO_TOKEN_663",
        photoUrl: photoKey,
        specializations: ["Legacy Systems"],
        teachingInterests: [],
        orcid: null,
        scholarUrl: null,
        websiteUrl: null,
        officeLocation: null,
        isProfilePublic: true,
        publicEmail: true,
        publicOfficeLocation: true,
        user: { email: "former@example.edu", role: Role.STAFF, status: UserStatus.INACTIVE },
        department: {
          id: deptSweId,
          name: "Software Engineering",
          code: "SWE",
          faculty: { id: facultyCompId, name: "Faculty of Computing", code: "FC" }
        },
        qualifications: [],
        coursesTaught: [],
        experiences: [],
        achievements: [],
        interests: []
      }
    ];

    // 7 verified publications authored by David Adewale (to verify pagination > 6) + 1 DRAFT publication with hidden token
    const allPubs: Array<PublicPublicationRow & { status: PublicationStatus; reviewNote?: string }> = [
      ...Array.from({ length: 7 }, (_, i) => ({
        id: `70000000-0000-4000-8000-00000000000${i + 1}`,
        title: `Verified Distributed Systems Study ${i + 1}`,
        type: i % 2 === 0 ? PublicationType.JOURNAL_ARTICLE : PublicationType.CONFERENCE_PAPER,
        year: 2025 - (i % 3),
        venue: "Journal of Reliable Software",
        doi: `10.5555/aspras.2025.${i + 1}`,
        url: `https://publisher.example.org/paper-${i + 1}`,
        abstract: "Verified abstract content for academic staff profile.",
        keywords: ["distributed", "resilience"],
        verifiedAt: new Date(`2025-10-0${i + 1}T12:00:00.000Z`),
        status: PublicationStatus.VERIFIED,
        authors: [
          {
            name: "Dr. David Adewale",
            staffId: staffPublicWithPubsId,
            position: 1,
            staff: {
              id: staffPublicWithPubsId,
              academicTitle: "Dr.",
              firstName: "David",
              middleName: null,
              lastName: "Adewale",
              isProfilePublic: true,
              user: { role: Role.STAFF, status: UserStatus.ACTIVE }
            }
          },
          {
            name: "Prof. Private HiddenPerson",
            staffId: staffPrivateId,
            position: 2,
            staff: {
              id: staffPrivateId,
              academicTitle: "Prof.",
              firstName: "Private",
              middleName: null,
              lastName: "HiddenPerson",
              isProfilePublic: false,
              user: { role: Role.STAFF, status: UserStatus.ACTIVE }
            }
          }
        ]
      })),
      {
        id: "70000000-0000-4000-8000-000000000099",
        title: "UNVERIFIED_DRAFT_TOKEN_991",
        type: PublicationType.JOURNAL_ARTICLE,
        year: 2025,
        venue: "Draft Venue",
        doi: null,
        url: null,
        abstract: "Unverified draft should never appear or influence search.",
        keywords: ["DRAFT_KEYWORD_TOKEN_992"],
        verifiedAt: null,
        status: PublicationStatus.DRAFT,
        reviewNote: "PRIVATE_ADMIN_NOTE_TOKEN_993",
        authors: [
          {
            name: "Dr. David Adewale",
            staffId: staffPublicWithPubsId,
            position: 1,
            staff: {
              id: staffPublicWithPubsId,
              academicTitle: "Dr.",
              firstName: "David",
              middleName: null,
              lastName: "Adewale",
              isProfilePublic: true,
              user: { role: Role.STAFF, status: UserStatus.ACTIVE }
            }
          }
        ]
      }
    ];

    const isEligible = (s: FixtureStaff) =>
      s.isProfilePublic && s.user.role === Role.STAFF && s.user.status === UserStatus.ACTIVE;

    const toCardRow = (s: FixtureStaff): PublicAcademicStaffRow => ({
      id: s.id,
      academicTitle: s.academicTitle,
      firstName: s.firstName,
      middleName: s.middleName,
      lastName: s.lastName,
      academicRank: s.academicRank,
      photoUrl: s.photoUrl,
      specializations: s.specializations,
      department: s.department,
      qualifications: s.qualifications.slice(0, 2),
      interests: s.interests,
      verifiedPublicationCount: allPubs.filter(
        (p) => p.status === PublicationStatus.VERIFIED && p.authors.some((a) => a.staffId === s.id)
      ).length
    });

    const password = "phase11-admin-test-passphrase";
    const passwordHash = await hashPassword(password);
    const adminUserId = "30000000-0000-4000-8000-000000000001";
    const adminRecord: AuthUserRecord = {
      id: adminUserId,
      email: "admin@example.edu",
      passwordHash,
      role: Role.ADMIN,
      status: UserStatus.ACTIVE,
      staff: null
    };
    const sessions = new Map<
      string,
      { id: string; userId: string; tokenHash: string; expiresAt: Date; lastActivityAt: Date; revokedAt: Date | null }
    >();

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
        return s ? { ...s, user: adminRecord } : null;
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
        const eligible = staffRecords.filter(isEligible);
        return {
          statistics: {
            publicAcademicStaff: eligible.length,
            activeFaculties: 2,
            activeDepartments: 2,
            verifiedPublications: allPubs.filter((p) => p.status === PublicationStatus.VERIFIED).length
          },
          academicStaff: eligible.map(toCardRow),
          faculties: [],
          expertiseAreas: [],
          researchAreas: [],
          recentPublications: []
        };
      },

      async findPublicStaffPhotoKey(staffId: string) {
        const s = staffRecords.find((item) => item.id === staffId && isEligible(item));
        return s?.photoUrl ?? null;
      },

      async searchPublicStaffDirectory(params: PublicStaffDirectoryParams) {
        const eligible = staffRecords.filter(isEligible);
        // Validate incompatible faculty + department pair
        if (
          params.facultyId &&
          params.departmentId &&
          !staffRecords.some(
            (s) => s.department.id === params.departmentId && s.department.faculty.id === params.facultyId
          )
        ) {
          return { items: [], total: 0, totalPublicStaff: eligible.length };
        }

        let filtered = eligible.filter((s) => {
          if (params.facultyId && s.department.faculty.id !== params.facultyId) return false;
          if (params.departmentId && s.department.id !== params.departmentId) return false;
          if (params.rank && s.academicRank !== params.rank) return false;
          if (
            params.specialization &&
            !s.specializations.some((sp) => sp.toLowerCase() === params.specialization!.toLowerCase())
          ) {
            return false;
          }
          if (params.researchArea && !s.interests.some((i) => i.area.id === params.researchArea)) {
            return false;
          }
          return true;
        });

        const normalizedQuery = params.q ? normalizeConventionalSearchQuery(params.q) : null;
        if (normalizedQuery && normalizedQuery.tokens.length > 0) {
          const scored = filtered
            .map((s) => {
              const verifiedPubs = allPubs.filter(
                (p) =>
                  p.status === PublicationStatus.VERIFIED &&
                  p.authors.some((a) => a.staffId === s.id)
              );
              const score = scoreConventionalStaffMatch(
                {
                  academicTitle: s.academicTitle,
                  firstName: s.firstName,
                  middleName: s.middleName,
                  lastName: s.lastName,
                  academicRank: s.academicRank,
                  biography: s.biography,
                  specializations: s.specializations,
                  teachingInterests: s.teachingInterests,
                  departmentName: s.department.name,
                  facultyName: s.department.faculty.name,
                  qualifications: s.qualifications,
                  coursesTaught: s.coursesTaught,
                  experiences: s.experiences,
                  researchInterestNames: s.interests.map((i) => i.area.name),
                  verifiedPublications: verifiedPubs.map((p) => ({
                    title: p.title,
                    keywords: p.keywords
                  }))
                },
                normalizedQuery
              );
              return { staff: s, score };
            })
            .filter((entry) => entry.score > 0);

          if (params.sort === "relevance") {
            scored.sort(
              (a, b) =>
                b.score - a.score ||
                a.staff.lastName.localeCompare(b.staff.lastName) ||
                a.staff.firstName.localeCompare(b.staff.firstName)
            );
          } else if (params.sort === "name_desc") {
            scored.sort((a, b) => b.staff.lastName.localeCompare(a.staff.lastName));
          } else {
            scored.sort((a, b) => a.staff.lastName.localeCompare(b.staff.lastName));
          }

          filtered = scored.map((entry) => entry.staff);
        } else {
          filtered.sort((a, b) =>
            params.sort === "name_desc"
              ? b.lastName.localeCompare(a.lastName)
              : a.lastName.localeCompare(b.lastName)
          );
        }

        const start = (params.page - 1) * params.limit;
        return {
          items: filtered.slice(start, start + params.limit).map(toCardRow),
          total: filtered.length,
          totalPublicStaff: eligible.length
        };
      },

      async getPublicStaffFilterOptions() {
        const eligible = staffRecords.filter(isEligible);
        return {
          countScope: "overall_public_directory",
          faculties: [
            {
              id: facultyCompId,
              name: "Faculty of Computing",
              code: "FC",
              discoverableStaffCount: eligible.filter((s) => s.department.faculty.id === facultyCompId).length,
              departments: [
                {
                  id: deptSweId,
                  name: "Software Engineering",
                  code: "SWE",
                  facultyId: facultyCompId,
                  discoverableStaffCount: eligible.filter((s) => s.department.id === deptSweId).length
                }
              ]
            },
            {
              id: facultyEngId,
              name: "Faculty of Engineering",
              code: "FE",
              discoverableStaffCount: eligible.filter((s) => s.department.faculty.id === facultyEngId).length,
              departments: [
                {
                  id: deptElecId,
                  name: "Electrical Engineering",
                  code: "EEE",
                  facultyId: facultyEngId,
                  discoverableStaffCount: eligible.filter((s) => s.department.id === deptElecId).length
                }
              ]
            }
          ],
          ranks: ACADEMIC_RANKS.map((rank) => ({
            rank,
            discoverableStaffCount: eligible.filter((s) => s.academicRank === rank).length
          })),
          specializations: [
            { name: "Cybersecurity", discoverableStaffCount: eligible.filter((s) => s.specializations.includes("Cybersecurity")).length },
            { name: "Renewable Energy", discoverableStaffCount: eligible.filter((s) => s.specializations.includes("Renewable Energy")).length }
          ],
          researchAreas: [
            {
              id: areaAiId,
              name: "Artificial Intelligence",
              slug: "artificial-intelligence",
              description: null,
              discoverableStaffCount: eligible.filter((s) => s.interests.some((i) => i.area.id === areaAiId)).length
            }
          ]
        };
      },

      async findPublicStaffProfileById(staffId: string, initialLimit: number) {
        const s = staffRecords.find((item) => item.id === staffId && isEligible(item));
        if (!s) return null;
        const verifiedPubs = allPubs
          .filter((p) => p.status === PublicationStatus.VERIFIED && p.authors.some((a) => a.staffId === s.id))
          .sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.id.localeCompare(b.id));

        return {
          ...s,
          researchSummary: computePublicStaffResearchSummary({
            staffId: s.id,
            declaredResearchInterestCount: s.interests.length,
            verifiedPublications: verifiedPubs
          }),
          initialPublications: {
            items: verifiedPubs.slice(0, initialLimit),
            total: verifiedPubs.length
          }
        };
      },

      async listPublicStaffPublications(staffId: string, page: number, limit: number) {
        const s = staffRecords.find((item) => item.id === staffId && isEligible(item));
        if (!s) return null;
        const verifiedPubs = allPubs
          .filter((p) => p.status === PublicationStatus.VERIFIED && p.authors.some((a) => a.staffId === s.id))
          .sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.id.localeCompare(b.id));
        const start = (page - 1) * limit;
        return {
          items: verifiedPubs.slice(start, start + limit),
          total: verifiedPubs.length
        };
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
      // 1. Directory lists ONLY eligible staff (including zero-publication Zainab Musa), excludes private & inactive
      const listRes = await fetch(`${baseUrl}/api/v1/public/staff`);
      assert.equal(listRes.status, 200);
      assert.equal(listRes.headers.get("cache-control"), "no-store");
      const listJson = (await listRes.json()).data;
      assert.equal(listJson.meta.total, 2);
      assert.equal(listJson.items.some((s: { id: string }) => s.id === staffZeroPubsId), true);
      assert.equal(listJson.items.some((s: { id: string }) => s.id === staffPrivateId), false);
      assert.equal(listJson.items.some((s: { id: string }) => s.id === staffInactiveId), false);

      // 2. Known-person search with title prefix
      const nameSearchRes = await fetch(
        `${baseUrl}/api/v1/public/staff?q=${encodeURIComponent("Dr. David Adewale")}`
      );
      assert.equal(nameSearchRes.status, 200);
      const nameSearch = (await nameSearchRes.json()).data;
      assert.equal(nameSearch.meta.total, 1);
      assert.equal(nameSearch.items[0].id, staffPublicWithPubsId);

      // 3. Expertise / specialization search finds zero-publication staff
      const specSearch = (
        await (await fetch(`${baseUrl}/api/v1/public/staff?q=Renewable+Energy`)).json()
      ).data;
      assert.equal(specSearch.meta.total, 1);
      assert.equal(specSearch.items[0].id, staffZeroPubsId);
      assert.equal(specSearch.items[0].verifiedPublicationCount, 0);

      // 4. CRITICAL: Hidden-data search protection (private bio, hidden email, hidden office, draft pub, admin notes)
      for (const secretTerm of [
        "PRIVATE_BIO_TOKEN_551",
        "PRIVATE_SPEC_TOKEN_552",
        "INACTIVE_BIO_TOKEN_663",
        "secret.email.token.774",
        "SECRET_OFFICE_TOKEN_889",
        "UNVERIFIED_DRAFT_TOKEN_991",
        "DRAFT_KEYWORD_TOKEN_992",
        "PRIVATE_ADMIN_NOTE_TOKEN_993"
      ]) {
        const res = await fetch(`${baseUrl}/api/v1/public/staff?q=${encodeURIComponent(secretTerm)}`);
        assert.equal(res.status, 200);
        const data = (await res.json()).data;
        assert.equal(data.meta.total, 0, `Hidden term "${secretTerm}" must NOT return public results`);
        assert.equal(data.items.length, 0);
      }

      // 5. Incompatible faculty + department combination returns 0 results cleanly
      const mismatchRes = await fetch(
        `${baseUrl}/api/v1/public/staff?facultyId=${facultyCompId}&departmentId=${deptElecId}`
      );
      assert.equal(mismatchRes.status, 200);
      assert.equal((await mismatchRes.json()).data.meta.total, 0);

      // 6. Invalid query params rejected with 400
      assert.equal((await fetch(`${baseUrl}/api/v1/public/staff?limit=999`)).status, 400);
      assert.equal((await fetch(`${baseUrl}/api/v1/public/staff?sort=publications_desc`)).status, 400);
      assert.equal((await fetch(`${baseUrl}/api/v1/public/staff?facultyId=not-a-uuid`)).status, 400);

      // 7. Filter options endpoint returns overall eligible counts
      const filtersRes = await fetch(`${baseUrl}/api/v1/public/staff/filters`);
      assert.equal(filtersRes.status, 200);
      const filtersData = (await filtersRes.json()).data;
      assert.equal(filtersData.countScope, "overall_public_directory");
      assert.equal(filtersData.faculties[0].discoverableStaffCount, 1);

      // 8. Individual profile: hidden email & office omitted, private co-author link omitted, 6 initial pubs + page 2
      const profileRes = await fetch(`${baseUrl}/api/v1/public/staff/${staffPublicWithPubsId}`);
      assert.equal(profileRes.status, 200);
      assert.equal(profileRes.headers.get("cache-control"), "no-store");
      const profileJson = await profileRes.json();
      const profile = profileJson.data;
      assert.equal(profile.contact.institutionalEmail, null);
      assert.equal(profile.contact.officeLocation, null);
      assert.equal("staffCode" in profile, false);
      assert.equal("profileCompleteness" in profile, false);
      assert.equal(profile.researchSummary.verifiedPublicationCount, 7);
      assert.equal(profile.publications.items.length, 6);
      assert.equal(profile.publications.meta.hasNextPage, true);
      // Private co-author keeps bibliographic name without profile link
      assert.equal(profile.publications.items[0].authors[1].displayName, "Prof. Private HiddenPerson");
      assert.equal(profile.publications.items[0].authors[1].publicProfileId, null);

      // Authenticated ADMIN receives identical public DTO (no privilege escalation on public endpoint)
      const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ email: "admin@example.edu", password })
      });
      const cookie = (loginRes.headers.getSetCookie?.() ?? [])
        .map((c) => c.split(";")[0])
        .filter(Boolean)
        .join("; ");
      const adminProfileRes = await fetch(`${baseUrl}/api/v1/public/staff/${staffPublicWithPubsId}`, {
        headers: { Cookie: cookie }
      });
      assert.deepEqual(await adminProfileRes.json(), profileJson);

      // Page 2 of verified publications
      const page2Res = await fetch(
        `${baseUrl}/api/v1/public/staff/${staffPublicWithPubsId}/publications?page=2&limit=6`
      );
      assert.equal(page2Res.status, 200);
      const page2 = (await page2Res.json()).data;
      assert.equal(page2.items.length, 1);
      assert.equal(page2.meta.hasNextPage, false);
      assert.equal(page2.meta.hasPreviousPage, true);

      // 9. Public profile with permitted contact info exposes email & office cleanly
      const zeroPubProfile = (
        await (await fetch(`${baseUrl}/api/v1/public/staff/${staffZeroPubsId}`)).json()
      ).data;
      assert.equal(zeroPubProfile.contact.institutionalEmail, "z.musa@example.edu");
      assert.equal(zeroPubProfile.contact.officeLocation, "Room 108, Engineering Annex");
      assert.equal(zeroPubProfile.researchSummary.verifiedPublicationCount, 0);

      // 10. Private, inactive, and unknown profile IDs return generic 404
      assert.equal((await fetch(`${baseUrl}/api/v1/public/staff/${staffPrivateId}`)).status, 404);
      assert.equal((await fetch(`${baseUrl}/api/v1/public/staff/${staffInactiveId}`)).status, 404);
      assert.equal((await fetch(`${baseUrl}/api/v1/public/staff/${randomUUID()}`)).status, 404);
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/public/staff/${staffPrivateId}/publications`)).status,
        404
      );

      // 11. Visibility revocation immediately hides profile, publications, and photo
      staffRecords[0]!.isProfilePublic = false;
      assert.equal((await fetch(`${baseUrl}/api/v1/public/staff/${staffPublicWithPubsId}`)).status, 404);
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/public/staff/${staffPublicWithPubsId}/publications`)).status,
        404
      );
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/public/staff/${staffPublicWithPubsId}/photo`)).status,
        404
      );
    } finally {
      server.close();
      await rm(tmpPhotoDir, { recursive: true, force: true });
    }
  });
});
