import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { PublicationStatus, PublicationType, Role, UserStatus } from "@prisma/client";
import { createApp } from "../src/app";
import { createLocalProfilePhotoStorage } from "../src/integrations/storage/profile-photo.storage";
import type { AuthRepository, AuthUserRecord } from "../src/modules/auth/auth.types";
import {
  normalizePublicationSearchQuery,
  scoreConventionalPublicationMatch
} from "../src/modules/public/public-publication-search";
import {
  rankRelatedPublications,
  scoreConventionalRelatedPublication
} from "../src/modules/public/public-related-publications";
import { formatSafeDoiUrl } from "../src/modules/public/public.mapper";
import type {
  PublicPublicationDetailRow,
  PublicPublicationDirectoryParams,
  PublicPublicationRow,
  PublicRepository
} from "../src/modules/public/public.types";
import { buildStaffDisplayName } from "../src/modules/staff/staff.types";
import { hashPassword } from "../src/utils/password";

const ORIGIN = "http://localhost:3000";

describe("Phase 12 Unit: Publication search, DOI normalization, and related-publication heuristic", () => {
  it("normalizes DOI URLs/prefixes and ranks exact DOI and title matches highest", () => {
    const doiQ = normalizePublicationSearchQuery("https://doi.org/10.5555/ASPRAS.2025.001");
    assert.equal(doiQ.doiCandidate, "10.5555/aspras.2025.001");
    assert.equal(formatSafeDoiUrl("doi:10.5555/ASPRAS.2025.001"), "https://doi.org/10.5555/aspras.2025.001");
    assert.equal(formatSafeDoiUrl("javascript:alert(1)"), null);

    const exactDoiScore = scoreConventionalPublicationMatch(
      {
        title: "Distributed Campus Analytics",
        abstract: "Study of academic workflows.",
        venue: "Journal of Systems",
        doi: "10.5555/aspras.2025.001",
        keywords: ["analytics"],
        authorDisplayNames: ["Dr. David Adewale"],
        researchAreaNames: ["Software Engineering"]
      },
      doiQ
    );
    assert.equal(exactDoiScore, 1200);

    const titleQ = normalizePublicationSearchQuery("Dependable Systems");
    const titleMatch = scoreConventionalPublicationMatch(
      {
        title: "Dependable Systems",
        abstract: "Short summary.",
        venue: "IEEE",
        doi: null,
        keywords: [],
        authorDisplayNames: ["Dr. Amina Bello"],
        researchAreaNames: []
      },
      titleQ
    );
    const abstractOnlyMatch = scoreConventionalPublicationMatch(
      {
        title: "Campus Survey",
        abstract: "We discuss dependable systems in this university survey.",
        venue: "Annual Proceedings",
        doi: null,
        keywords: [],
        authorDisplayNames: ["Dr. Amina Bello"],
        researchAreaNames: []
      },
      titleQ
    );
    assert.ok(titleMatch > abstractOnlyMatch);
    assert.ok(titleMatch >= 1000);
  });

  it("ranks related verified publications by shared areas (3), keywords (2), and internal authors (1) and excludes self/unrelated", () => {
    const source = {
      id: "pub-source",
      researchAreaIds: ["area-1"],
      keywords: ["Distributed Systems", "Verification"],
      internalAuthorStaffIds: ["staff-1"]
    };

    const candidates = [
      {
        id: "pub-source", // self -> must be excluded (0)
        year: 2025,
        verifiedAt: new Date("2025-10-01T00:00:00Z"),
        researchAreaIds: ["area-1"],
        keywords: ["distributed systems"],
        internalAuthorStaffIds: ["staff-1"]
      },
      {
        id: "pub-strong", // area (3) + keyword (2) + author (1) = 6
        year: 2024,
        verifiedAt: new Date("2025-09-01T00:00:00Z"),
        researchAreaIds: ["area-1"],
        keywords: ["distributed systems"],
        internalAuthorStaffIds: ["staff-1"]
      },
      {
        id: "pub-keyword-only", // keyword (2) = 2
        year: 2025,
        verifiedAt: new Date("2025-10-02T00:00:00Z"),
        researchAreaIds: [],
        keywords: ["verification"],
        internalAuthorStaffIds: []
      },
      {
        id: "pub-unrelated", // 0 -> must be excluded
        year: 2025,
        verifiedAt: new Date("2025-10-03T00:00:00Z"),
        researchAreaIds: ["area-9"],
        keywords: ["botany"],
        internalAuthorStaffIds: ["staff-9"]
      }
    ];

    assert.equal(scoreConventionalRelatedPublication(source, candidates[0]!), 0);
    assert.equal(scoreConventionalRelatedPublication(source, candidates[1]!), 6);
    assert.equal(scoreConventionalRelatedPublication(source, candidates[3]!), 0);

    const ranked = rankRelatedPublications(source, candidates, 4);
    assert.deepEqual(
      ranked.map((r) => r.id),
      ["pub-strong", "pub-keyword-only"]
    );
  });
});

describe("Phase 12 HTTP Integration: Publication directory, details, authorship privacy & hidden-data protection", () => {
  it("enforces verified-only eligibility, org attribution privacy, author revocation, and hidden-data search safeguards", async () => {
    const tmpPhotoDir = await mkdtemp(path.join(os.tmpdir(), "aspras-phase12-photo-"));
    const photoStorage = createLocalProfilePhotoStorage(tmpPhotoDir);

    const facCompId = "10000000-0000-4000-8000-000000000001";
    const facEngId = "10000000-0000-4000-8000-000000000002";
    const deptSweId = "20000000-0000-4000-8000-000000000001";
    const deptElecId = "20000000-0000-4000-8000-000000000002";
    const areaAiId = "60000000-0000-4000-8000-000000000001";

    const staffPublicId = "40000000-0000-4000-8000-000000000001";
    const staffToggleableId = "40000000-0000-4000-8000-000000000002";
    const staffPrivateId = "40000000-0000-4000-8000-000000000003";

    const pubVerified1Id = "70000000-0000-4000-8000-000000000001";
    const pubVerified2Id = "70000000-0000-4000-8000-000000000002";
    const pubDraftId = "70000000-0000-4000-8000-000000000010";
    const pubPendingId = "70000000-0000-4000-8000-000000000011";
    const pubRejectedId = "70000000-0000-4000-8000-000000000012";

    let toggleableAuthorIsPublic = true;

    const makeStaff = (id: string) => {
      if (id === staffPublicId) {
        return {
          id: staffPublicId,
          academicTitle: "Dr.",
          firstName: "David",
          middleName: null,
          lastName: "Adewale",
          academicRank: "Senior Lecturer",
          photoUrl: null,
          isProfilePublic: true,
          user: { role: Role.STAFF, status: UserStatus.ACTIVE },
          department: {
            id: deptSweId,
            name: "Software Engineering",
            code: "SWE",
            faculty: { id: facCompId, name: "Faculty of Computing", code: "FC" }
          }
        };
      }
      if (id === staffToggleableId) {
        return {
          id: staffToggleableId,
          academicTitle: "Prof.",
          firstName: "Amara",
          middleName: null,
          lastName: "Okafor",
          academicRank: "Professor",
          photoUrl: null,
          isProfilePublic: toggleableAuthorIsPublic,
          user: { role: Role.STAFF, status: UserStatus.ACTIVE },
          department: {
            id: deptElecId,
            name: "Electrical Engineering",
            code: "EEE",
            faculty: { id: facEngId, name: "Faculty of Engineering", code: "FE" }
          }
        };
      }
      return {
        id: staffPrivateId,
        academicTitle: "Dr.",
        firstName: "Private",
        middleName: null,
        lastName: "Colleague",
        academicRank: "Lecturer I",
        photoUrl: null,
        isProfilePublic: false,
        user: { role: Role.STAFF, status: UserStatus.ACTIVE },
        department: {
          id: deptElecId,
          name: "Electrical Engineering",
          code: "EEE",
          faculty: { id: facEngId, name: "Faculty of Engineering", code: "FE" }
        }
      };
    };

    interface StoredPub {
      id: string;
      status: PublicationStatus;
      title: string;
      abstract: string | null;
      type: PublicationType;
      year: number | null;
      venue: string | null;
      doi: string | null;
      url: string | null;
      keywords: string[];
      verifiedAt: Date | null;
      reviewNote?: string;
      authors: Array<{
        name: string;
        affiliation: string | null;
        staffId: string | null;
        position: number;
        isCorresponding: boolean;
      }>;
      researchAreas: Array<{ area: { id: string; name: string; slug: string } }>;
    }

    const storedPubs: StoredPub[] = [
      {
        id: pubVerified1Id,
        status: PublicationStatus.VERIFIED,
        title: "Cross-Faculty Dependable Systems Architecture",
        abstract: "Verified collaborative work spanning computing and engineering.",
        type: PublicationType.JOURNAL_ARTICLE,
        year: 2025,
        venue: "Journal of University Systems",
        doi: "10.5555/aspras.2025.100",
        url: "https://publisher.example.org/100",
        keywords: ["Dependable Systems", "Architecture"],
        verifiedAt: new Date("2025-11-01T00:00:00Z"),
        reviewNote: "INTERNAL_REVIEW_NOTE_441",
        authors: [
          { name: "Dr. David Adewale", affiliation: null, staffId: staffPublicId, position: 1, isCorresponding: true },
          { name: "Prof. Amara Okafor", affiliation: null, staffId: staffToggleableId, position: 2, isCorresponding: false },
          { name: "Dr. External Scholar", affiliation: "Global Institute", staffId: null, position: 3, isCorresponding: false }
        ],
        researchAreas: [{ area: { id: areaAiId, name: "Artificial Intelligence", slug: "artificial-intelligence" } }]
      },
      {
        id: pubVerified2Id,
        status: PublicationStatus.VERIFIED,
        title: "Resilient Microgrid Architecture for Campuses",
        abstract: "Related verified publication sharing keywords and research area.",
        type: PublicationType.CONFERENCE_PAPER,
        year: 2024,
        venue: "IEEE Energy Conference",
        doi: null,
        url: null,
        keywords: ["Architecture", "Microgrids"],
        verifiedAt: new Date("2025-10-01T00:00:00Z"),
        authors: [
          { name: "Dr. Private Colleague", affiliation: null, staffId: staffPrivateId, position: 1, isCorresponding: true }
        ],
        researchAreas: [{ area: { id: areaAiId, name: "Artificial Intelligence", slug: "artificial-intelligence" } }]
      },
      {
        id: pubDraftId,
        status: PublicationStatus.DRAFT,
        title: "SECRET_DRAFT_TITLE_701",
        abstract: "SECRET_DRAFT_ABSTRACT_702",
        type: PublicationType.JOURNAL_ARTICLE,
        year: 2025,
        venue: "Draft Venue",
        doi: null,
        url: null,
        keywords: ["SECRET_DRAFT_KW_703"],
        verifiedAt: null,
        authors: [{ name: "Dr. David Adewale", affiliation: null, staffId: staffPublicId, position: 1, isCorresponding: true }],
        researchAreas: []
      },
      {
        id: pubPendingId,
        status: PublicationStatus.PENDING,
        title: "SECRET_PENDING_TITLE_704",
        abstract: "Pending abstract.",
        type: PublicationType.CONFERENCE_PAPER,
        year: 2025,
        venue: "Pending Conf",
        doi: null,
        url: null,
        keywords: [],
        verifiedAt: null,
        authors: [{ name: "Dr. David Adewale", affiliation: null, staffId: staffPublicId, position: 1, isCorresponding: true }],
        researchAreas: []
      },
      {
        id: pubRejectedId,
        status: PublicationStatus.REJECTED,
        title: "SECRET_REJECTED_TITLE_705",
        abstract: "Rejected abstract.",
        type: PublicationType.BOOK,
        year: 2025,
        venue: "Rejected Press",
        doi: null,
        url: null,
        keywords: ["SECRET_REJECTED_KW_706"],
        verifiedAt: null,
        reviewNote: "SECRET_REJECTION_REASON_707",
        authors: [{ name: "Dr. David Adewale", affiliation: null, staffId: staffPublicId, position: 1, isCorresponding: true }],
        researchAreas: []
      }
    ];

    const hydratePubRow = (p: StoredPub): PublicPublicationRow => ({
      id: p.id,
      title: p.title,
      type: p.type,
      year: p.year,
      venue: p.venue,
      doi: p.doi,
      url: p.url,
      abstract: p.abstract,
      keywords: p.keywords,
      verifiedAt: p.verifiedAt,
      authors: p.authors.map((a) => ({
        name: a.name,
        staffId: a.staffId,
        position: a.position,
        staff: a.staffId ? makeStaff(a.staffId) : null
      }))
    });

    const password = "phase12-admin-test-passphrase";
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
        return {
          statistics: { publicAcademicStaff: 2, activeFaculties: 2, activeDepartments: 2, verifiedPublications: 2 },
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
        return { countScope: "overall_public_directory", faculties: [], ranks: [], specializations: [], researchAreas: [] };
      },
      async findPublicStaffProfileById() {
        return null;
      },
      async listPublicStaffPublications() {
        return null;
      },

      async searchPublicPublicationsDirectory(params: PublicPublicationDirectoryParams) {
        const verified = storedPubs.filter((p) => p.status === PublicationStatus.VERIFIED);
        let activeAuthor = null;
        if (params.authorId) {
          const candidate = [staffPublicId, staffToggleableId, staffPrivateId]
            .map(makeStaff)
            .find((s) => s.id === params.authorId && s.isProfilePublic && s.user.status === UserStatus.ACTIVE);
          if (!candidate) {
            return { items: [], total: 0, totalVerifiedPublications: verified.length, activeAuthor: null };
          }
          activeAuthor = {
            id: candidate.id,
            displayName: buildStaffDisplayName(candidate),
            academicRank: candidate.academicRank
          };
        }

        let list = verified.filter((p) => {
          if (params.type && p.type !== params.type) return false;
          if (params.year !== undefined && p.year !== params.year) return false;
          if (params.fromYear !== undefined && (p.year === null || p.year < params.fromYear)) return false;
          if (params.toYear !== undefined && (p.year === null || p.year > params.toYear)) return false;
          if (params.authorId && !p.authors.some((a) => a.staffId === params.authorId)) return false;
          if (params.facultyId || params.departmentId) {
            const matchesSameEligibleAuthor = p.authors.some((a) => {
              if (!a.staffId) return false;
              const s = makeStaff(a.staffId);
              if (!s.isProfilePublic || s.user.status !== UserStatus.ACTIVE) return false;
              if (params.facultyId && s.department.faculty.id !== params.facultyId) return false;
              if (params.departmentId && s.department.id !== params.departmentId) return false;
              return true;
            });
            if (!matchesSameEligibleAuthor) return false;
          }
          if (params.researchArea && !p.researchAreas.some((r) => r.area.id === params.researchArea)) {
            return false;
          }
          return true;
        });

        const nq = params.q ? normalizePublicationSearchQuery(params.q) : null;
        if (nq && (nq.tokens.length > 0 || nq.doiCandidate)) {
          const scored = list
            .map((p) => ({
              pub: p,
              score: scoreConventionalPublicationMatch(
                {
                  title: p.title,
                  abstract: p.abstract,
                  venue: p.venue,
                  doi: p.doi,
                  keywords: p.keywords,
                  authorDisplayNames: p.authors.map((a) =>
                    a.staffId ? buildStaffDisplayName(makeStaff(a.staffId)) : a.name
                  ),
                  researchAreaNames: p.researchAreas.map((r) => r.area.name)
                },
                nq
              )
            }))
            .filter((e) => e.score > 0)
            .sort((a, b) => b.score - a.score || (b.pub.year ?? 0) - (a.pub.year ?? 0));
          list = scored.map((e) => e.pub);
        }

        const start = (params.page - 1) * params.limit;
        return {
          items: list.slice(start, start + params.limit).map(hydratePubRow),
          total: list.length,
          totalVerifiedPublications: verified.length,
          activeAuthor
        };
      },

      async getPublicPublicationFilterOptions() {
        return {
          countScope: "overall_verified_publications",
          types: [{ type: PublicationType.JOURNAL_ARTICLE, verifiedPublicationCount: 1 }],
          years: [
            { year: 2025, verifiedPublicationCount: 1 },
            { year: 2024, verifiedPublicationCount: 1 }
          ],
          faculties: [],
          researchAreas: [
            { id: areaAiId, name: "Artificial Intelligence", slug: "artificial-intelligence", verifiedPublicationCount: 2 }
          ]
        };
      },

      async findRelatedPublicPublications(publicationId: string) {
        const source = storedPubs.find((p) => p.id === publicationId && p.status === PublicationStatus.VERIFIED);
        if (!source) return null;
        const candidates = storedPubs
          .filter((p) => p.status === PublicationStatus.VERIFIED && p.id !== source.id)
          .map((p) => ({
            id: p.id,
            year: p.year,
            verifiedAt: p.verifiedAt,
            researchAreaIds: p.researchAreas.map((r) => r.area.id),
            keywords: p.keywords,
            internalAuthorStaffIds: p.authors.map((a) => a.staffId).filter((id): id is string => id !== null),
            pub: p
          }));
        const ranked = rankRelatedPublications(
          {
            id: source.id,
            researchAreaIds: source.researchAreas.map((r) => r.area.id),
            keywords: source.keywords,
            internalAuthorStaffIds: source.authors.map((a) => a.staffId).filter((id): id is string => id !== null)
          },
          candidates
        );
        return ranked.map((r) => hydratePubRow(r.pub));
      },

      async findPublicPublicationById(publicationId: string): Promise<PublicPublicationDetailRow | null> {
        const p = storedPubs.find((item) => item.id === publicationId && item.status === PublicationStatus.VERIFIED);
        if (!p) return null;
        const related = (await this.findRelatedPublicPublications(publicationId)) ?? [];
        return {
          id: p.id,
          title: p.title,
          abstract: p.abstract,
          type: p.type,
          year: p.year,
          venue: p.venue,
          doi: p.doi,
          url: p.url,
          keywords: p.keywords,
          verifiedAt: p.verifiedAt,
          authors: p.authors.map((a) => ({
            ...a,
            staff: a.staffId ? makeStaff(a.staffId) : null
          })),
          researchAreas: p.researchAreas,
          relatedPublications: related
        };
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
      // 1. Directory returns ONLY verified publications (2 unique, excluding DRAFT/PENDING/REJECTED)
      const listRes = await fetch(`${baseUrl}/api/v1/public/publications`);
      assert.equal(listRes.status, 200);
      assert.equal(listRes.headers.get("cache-control"), "no-store");
      const listData = (await listRes.json()).data;
      assert.equal(listData.meta.total, 2);

      // 2. DOI search matches via doi.org URL format
      const doiRes = await fetch(
        `${baseUrl}/api/v1/public/publications?q=${encodeURIComponent("https://doi.org/10.5555/ASPRAS.2025.100")}`
      );
      assert.equal(doiRes.status, 200);
      const doiData = (await doiRes.json()).data;
      assert.equal(doiData.meta.total, 1);
      assert.equal(doiData.items[0].id, pubVerified1Id);

      // 3. Cross-faculty uniqueness & conservative organizational attribution privacy:
      // pubVerified1 has Dr. David Adewale (Computing) & Prof. Amara Okafor (Engineering, public).
      // pubVerified2 has Dr. Private Colleague (Engineering, PRIVATE) -> MUST NOT match Engineering faculty filter!
      const engRes = await fetch(`${baseUrl}/api/v1/public/publications?facultyId=${facEngId}`);
      const engData = (await engRes.json()).data;
      assert.equal(engData.meta.total, 1);
      assert.equal(engData.items[0].id, pubVerified1Id);

      // Same pub also matches Computing faculty filter (overlapping participation, 1 unique record)
      const compRes = await fetch(`${baseUrl}/api/v1/public/publications?facultyId=${facCompId}`);
      const compData = (await compRes.json()).data;
      assert.equal(compData.meta.total, 1);
      assert.equal(compData.items[0].id, pubVerified1Id);

      // Inconsistent faculty+department pair (Computing + Electrical Engineering) MUST NOT match even though two different authors sit in those units!
      const crossPairRes = await fetch(
        `${baseUrl}/api/v1/public/publications?facultyId=${facCompId}&departmentId=${deptElecId}`
      );
      assert.equal((await crossPairRes.json()).data.meta.total, 0);

      // 4. authorId filter works for eligible public author and returns empty cleanly for private author
      const authorOk = (
        await (await fetch(`${baseUrl}/api/v1/public/publications?authorId=${staffPublicId}`)).json()
      ).data;
      assert.equal(authorOk.meta.total, 1);
      assert.equal(authorOk.activeAuthor.displayName, "Dr. David Adewale");

      const authorPrivate = (
        await (await fetch(`${baseUrl}/api/v1/public/publications?authorId=${staffPrivateId}`)).json()
      ).data;
      assert.equal(authorPrivate.meta.total, 0);
      assert.equal(authorPrivate.activeAuthor, null);

      // 5. Validation rejects invalid year range & unsupported sort
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/public/publications?fromYear=2025&toYear=2020`)).status,
        400
      );
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/public/publications?sort=citations_desc`)).status,
        400
      );

      // 6. CRITICAL Section 89 Hidden-Data Search Protection
      for (const secret of [
        "SECRET_DRAFT_TITLE_701",
        "SECRET_DRAFT_ABSTRACT_702",
        "SECRET_DRAFT_KW_703",
        "SECRET_PENDING_TITLE_704",
        "SECRET_REJECTED_TITLE_705",
        "SECRET_REJECTED_KW_706",
        "SECRET_REJECTION_REASON_707",
        "INTERNAL_REVIEW_NOTE_441"
      ]) {
        const res = await fetch(`${baseUrl}/api/v1/public/publications?q=${encodeURIComponent(secret)}`);
        assert.equal(res.status, 200);
        assert.equal((await res.json()).data.meta.total, 0, `Hidden token ${secret} must not match`);
      }

      // 7. Individual detail: DRAFT/PENDING/REJECTED/unknown return 404; VERIFIED returns full DTO + related
      for (const hiddenId of [pubDraftId, pubPendingId, pubRejectedId, randomUUID()]) {
        assert.equal((await fetch(`${baseUrl}/api/v1/public/publications/${hiddenId}`)).status, 404);
        assert.equal(
          (await fetch(`${baseUrl}/api/v1/public/publications/${hiddenId}/related`)).status,
          404
        );
      }

      const detailRes = await fetch(`${baseUrl}/api/v1/public/publications/${pubVerified1Id}`);
      assert.equal(detailRes.status, 200);
      assert.equal(detailRes.headers.get("cache-control"), "no-store");
      const detailJson = await detailRes.json();
      const detail = detailJson.data;
      assert.equal(detail.doiUrl, "https://doi.org/10.5555/aspras.2025.100");
      assert.equal(detail.authors.length, 3);
      assert.equal(detail.authors[1].publicProfileId, staffToggleableId);
      assert.equal(detail.authors[2].kind, "EXTERNAL");
      assert.equal(detail.authors[2].affiliation, "Global Institute");
      assert.equal(detail.relatedPublications.length, 1);
      assert.equal(detail.relatedPublications[0].id, pubVerified2Id);

      // Authenticated ADMIN gets identical public DTO
      const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ email: "admin@example.edu", password })
      });
      const cookie = (loginRes.headers.getSetCookie?.() ?? [])
        .map((c) => c.split(";")[0])
        .filter(Boolean)
        .join("; ");
      const adminDetailRes = await fetch(`${baseUrl}/api/v1/public/publications/${pubVerified1Id}`, {
        headers: { Cookie: cookie }
      });
      assert.deepEqual(await adminDetailRes.json(), detailJson);

      // 8. Journey F — Author privacy revocation preserves bibliographic credit while removing profile link/dept/rank
      toggleableAuthorIsPublic = false;
      const afterRevoke = (
        await (await fetch(`${baseUrl}/api/v1/public/publications/${pubVerified1Id}`)).json()
      ).data;
      assert.equal(afterRevoke.authors[1].displayName, "Prof. Amara Okafor");
      assert.equal(afterRevoke.authors[1].publicProfileId, null);
      assert.equal(afterRevoke.authors[1].department, null);
      assert.equal(afterRevoke.authors[1].academicRank, null);
      assert.equal(afterRevoke.authors[1].photoUrl, null);
    } finally {
      server.close();
      await rm(tmpPhotoDir, { recursive: true, force: true });
    }
  });
});
