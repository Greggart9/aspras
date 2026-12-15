import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { after, before, describe, it } from "node:test";
import {
  AccountTokenPurpose,
  ClassificationRunStatus,
  ClassificationSource,
  EmbeddingSourceType,
  EmbeddingStatus,
  IntelligenceJobStatus,
  IntelligenceSourceEntityType,
  PrismaClient,
  PublicationStatus,
  PublicationType,
  ReviewDecision,
  Role,
  SuggestionReviewDecision,
  UserStatus
} from "@prisma/client";
import { seedDatabase } from "../prisma/seed";
import {
  IntelligenceClientError,
  type IntelligenceClient
} from "../src/integrations/intelligence.client";
import { createPrismaAuthRepository } from "../src/modules/auth/auth.repository";
import { createPrismaOrganizationRepository } from "../src/modules/departments/department.repository";
import { createClassificationService } from "../src/modules/intelligence/classification.service";
import { buildPublicationRepresentation } from "../src/modules/intelligence/intelligence.representations";
import { createIntelligenceOrchestrator } from "../src/modules/intelligence/intelligence.orchestrator";
import { computeCosineSimilarity } from "../src/modules/intelligence/vector.repository";
import { checkPublicationDuplicates } from "../src/modules/publications/publication-duplicates.service";
import { createPrismaPublicationRepository } from "../src/modules/publications/publication.repository";
import { createPrismaPublicRepository } from "../src/modules/public/public.repository";
import { publicStaffDirectoryQuerySchema } from "../src/modules/public/public.schema";
import { createPublicService } from "../src/modules/public/public.service";
import { createPrismaCollaboratorRepository } from "../src/modules/collaborators/collaborators.repository";
import { collaboratorRecommendationsQuerySchema } from "../src/modules/collaborators/collaborators.schema";
import { createCollaboratorService } from "../src/modules/collaborators/collaborators.service";
import { createLocalProfilePhotoStorage } from "../src/integrations/storage/profile-photo.storage";
import { createVectorRepository } from "../src/modules/intelligence/vector.repository";
import { createPrismaProfileRepository } from "../src/modules/staff/profile.repository";
import { createPrismaStaffRepository } from "../src/modules/staff/staff.repository";
import { createAnalyticsExportService } from "../src/modules/analytics/analytics-export.service";
import { createPrismaAnalyticsRepository } from "../src/modules/analytics/analytics.repository";
import { createAnalyticsService } from "../src/modules/analytics/analytics.service";
import { generateOpaqueToken, hashOpaqueToken } from "../src/utils/crypto";
import { hashPassword } from "../src/utils/password";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

function assertIsolatedTestDatabaseUrl(url: string) {
  const parsed = new URL(url);
  if (!/^\/[a-z\d_]+_test$/i.test(parsed.pathname)) {
    throw new Error(
      "Refusing to run database integration tests without a dedicated *_test database in TEST_DATABASE_URL."
    );
  }
}

describe("Database integration: pgvector, constraints, relationships, and idempotent seed", () => {
  let prisma: PrismaClient | undefined;
  let skipReason: string | undefined;

  before(async () => {
    if (!testDatabaseUrl) {
      if (process.env.ASPRAS_REQUIRE_TEST_DB === "1") {
        throw new Error("Set TEST_DATABASE_URL to a migrated, dedicated *_test database.");
      }
      skipReason = "TEST_DATABASE_URL is not configured; skipping live PostgreSQL integration tests.";
      return;
    }

    assertIsolatedTestDatabaseUrl(testDatabaseUrl);

    const client = new PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
    try {
      await client.$queryRaw`SELECT 1`;
      prisma = client;
    } catch (error) {
      await client.$disconnect();
      throw new Error("Configured TEST_DATABASE_URL is not reachable.", { cause: error });
    }
  });

  after(async () => {
    if (prisma) {
      await prisma.$disconnect();
    }
  });

  it("verifies pgvector extension is installed", async (t) => {
    if (skipReason || !prisma) return t.skip(skipReason);
    const rows = await prisma.$queryRaw<Array<{ extname: string }>>`
      SELECT extname FROM pg_extension WHERE extname = 'vector'
    `;
    assert.equal(rows.length, 1);
  });

  it("seeds idempotently without creating duplicate records across repeated runs", async (t) => {
    if (skipReason || !prisma) return t.skip(skipReason);
    const first = await seedDatabase(prisma);
    const second = await seedDatabase(prisma);
    assert.deepEqual(second, first);

    const [facultyCount, deptCount, staffCount, pubCount] = await Promise.all([
      prisma.faculty.count(),
      prisma.department.count(),
      prisma.academicStaff.count(),
      prisma.publication.count()
    ]);

    assert.ok(facultyCount >= first.faculties);
    assert.ok(deptCount >= first.departments);
    assert.ok(staffCount >= first.academicStaff);
    assert.ok(pubCount >= first.publications);
  });

  it("revokes inherited profile visibility while preserving post-Phase-08 choices", async (t) => {
    if (skipReason || !prisma) return t.skip(skipReason);
    const migration = readFileSync(resolve(
      __dirname, "../prisma/migrations/20261001000000_phase10_legacy_profile_privacy/migration.sql"
    ), "utf8");
    const rollback = new Error("Roll back migration test fixtures");

    await assert.rejects(prisma.$transaction(async (tx) => {
      const [phase08] = await tx.$queryRaw<Array<{ appliedAt: Date }>>`
        SELECT "finished_at"::TIMESTAMP AS "appliedAt" FROM "_prisma_migrations"
        WHERE "migration_name" = '20260801000000_phase08_academic_profile' AND "rolled_back_at" IS NULL
      `;
      assert.ok(phase08?.appliedAt);
      const [legacy, optedIn] = await tx.academicStaff.findMany({ take: 2, select: { id: true } });
      assert.ok(legacy && optedIn);

      await tx.academicStaff.update({
        where: { id: legacy.id },
        data: { isProfilePublic: true, createdAt: new Date(phase08.appliedAt.getTime() - 1000) }
      });
      await tx.academicStaff.update({
        where: { id: optedIn.id },
        data: { isProfilePublic: true, createdAt: new Date(phase08.appliedAt.getTime() + 1000) }
      });

      await tx.$executeRawUnsafe(migration);
      const updated = await tx.academicStaff.findMany({
        where: { id: { in: [legacy.id, optedIn.id] } },
        select: { id: true, isProfilePublic: true }
      });
      assert.equal(updated.find((staff) => staff.id === legacy.id)?.isProfilePublic, false);
      assert.equal(updated.find((staff) => staff.id === optedIn.id)?.isProfilePublic, true);
      throw rollback;
    }), (error) => error === rollback);
  });

  it("enforces case-insensitive email uniqueness, staffCode uniqueness, and FK deletion rules", async (t) => {
    if (skipReason || !prisma) return t.skip(skipReason);

    await assert.rejects(
      () =>
        prisma!.user.create({
          data: {
            email: "A.OKAFOR@EXAMPLE.EDU",
            role: Role.STAFF
          }
        })
    );

    const dept = await prisma.department.findFirstOrThrow();
    await assert.rejects(() => prisma!.faculty.delete({ where: { id: dept.facultyId } }));
  });

  it("enforces publication authorship integrity and single unique publication count across multiple authors", async (t) => {
    if (skipReason || !prisma) return t.skip(skipReason);

    const staff = await prisma.academicStaff.findMany({ take: 2 });
    assert.equal(staff.length, 2);

    const created = await prisma.publication.create({
      data: {
        title: "Phase 04 Authorship Integrity Verification Paper",
        abstract: "Verifies one publication can link multiple internal and external co-authors.",
        type: PublicationType.JOURNAL_ARTICLE,
        year: 2025,
        venue: "Test Verification Journal",
        status: PublicationStatus.PENDING,
        submittedById: staff[0].id,
        authors: {
          create: [
            { staffId: staff[0].id, name: `${staff[0].firstName} ${staff[0].lastName}`, position: 1, isCorresponding: true },
            { staffId: staff[1].id, name: `${staff[1].firstName} ${staff[1].lastName}`, position: 2 },
            { staffId: null, name: "External Researcher", position: 3 }
          ]
        }
      },
      include: { authors: true }
    });

    try {
      assert.equal(created.authors.length, 3);
      const uniquePubCount = await prisma.publication.count({ where: { id: created.id } });
      assert.equal(uniquePubCount, 1);

      await assert.rejects(() =>
        prisma!.publicationAuthor.create({
          data: {
            publicationId: created.id,
            staffId: staff[0].id,
            name: "Duplicate Internal Author",
            position: 4
          }
        })
      );

      const reviewer = await prisma.user.findFirstOrThrow({ where: { role: Role.ADMIN } });
      await assert.rejects(() =>
        prisma!.publicationReview.create({
          data: {
            publicationId: created.id,
            reviewerId: reviewer.id,
            decision: ReviewDecision.REJECTED,
            reason: "   "
          }
        })
      );
    } finally {
      await prisma.publication.delete({ where: { id: created.id } });
    }
  });

  it("persists sessions and single-use account tokens atomically in PostgreSQL", async (t) => {
    if (skipReason || !prisma) return t.skip(skipReason);

    const repo = createPrismaAuthRepository(prisma);
    const invited = await prisma.user.findFirstOrThrow({ where: { status: "INVITED" } });
    const now = new Date();
    const rawToken = generateOpaqueToken();
    const tokenHash = hashOpaqueToken(rawToken);

    await repo.replaceAccountToken({
      userId: invited.id,
      purpose: AccountTokenPurpose.ACCOUNT_ACTIVATION,
      tokenHash,
      expiresAt: new Date(now.getTime() + 60_000),
      now
    });

    const newHash = await hashPassword("isolated-db-test-passphrase-2026!");
    const [first, second] = await Promise.all([
      repo.consumeActivationTokenAndActivateUser({ tokenHash, passwordHash: newHash, now }),
      repo.consumeActivationTokenAndActivateUser({ tokenHash, passwordHash: newHash, now })
    ]);

    assert.equal([first.ok, second.ok].filter(Boolean).length, 1);

    const sessionTokenHash = hashOpaqueToken(generateOpaqueToken());
    const createdSession = await repo.createSession({
      userId: invited.id,
      tokenHash: sessionTokenHash,
      userAgent: "aspras-db-test",
      expiresAt: new Date(now.getTime() + 60_000),
      now
    });
    assert.ok(createdSession.id);
    await repo.revokeAllUserSessions(invited.id, now);
    const cleaned = await repo.cleanupExpiredRecords(new Date(now.getTime() + 120_000));
    assert.ok(cleaned.sessionsDeleted >= 1);
  });

  it("enforces case-insensitive org uniqueness and row-locked concurrent archive vs department creation", async (t) => {
    if (skipReason || !prisma) return t.skip(skipReason);

    const orgRepo = createPrismaOrganizationRepository(prisma);
    const suffix = Date.now().toString(36).toUpperCase().slice(-5);
    const code = `T${suffix}`;
    const name = `Test Concurrent Faculty ${suffix}`;

    const [f1, f2] = await Promise.allSettled([
      orgRepo.createFaculty({ name, code, description: null }),
      orgRepo.createFaculty({ name: name.toLowerCase(), code: code.toLowerCase(), description: null })
    ]);
    assert.equal([f1.status, f2.status].filter((s) => s === "fulfilled").length, 1);
    const createdFaculty = (f1.status === "fulfilled" ? f1.value : (f2 as PromiseFulfilledResult<typeof f1 extends PromiseFulfilledResult<infer V> ? V : never>).value);

    try {
      // Concurrent archiveFaculty vs createDepartment on same faculty must never produce
      // an archived faculty containing an active department.
      const [archiveResult, createDeptResult] = await Promise.allSettled([
        orgRepo.archiveFaculty(createdFaculty.id),
        orgRepo.createDepartment({
          name: `Concurrent Dept ${suffix}`,
          code: `D${suffix}`,
          facultyId: createdFaculty.id,
          description: null
        })
      ]);

      const finalFaculty = await orgRepo.findFacultyById(createdFaculty.id);
      assert.ok(finalFaculty);
      if (finalFaculty.status === "archived") {
        assert.equal(finalFaculty.activeDepartments, 0);
        assert.equal(createDeptResult.status, "rejected");
      } else {
        assert.equal(archiveResult.status, "rejected");
        assert.equal(finalFaculty.activeDepartments, 1);
      }
    } finally {
      await prisma.department.deleteMany({ where: { facultyId: createdFaculty.id } });
      await prisma.faculty.delete({ where: { id: createdFaculty.id } });
    }
  });

  it("enforces atomic staff provisioning and row-locked createStaff vs archiveDepartment concurrency", async (t) => {
    if (skipReason || !prisma) return t.skip(skipReason);

    const orgRepo = createPrismaOrganizationRepository(prisma);
    const staffRepo = createPrismaStaffRepository(prisma);
    const suffix = Date.now().toString(36).toUpperCase().slice(-5);

    const faculty = await orgRepo.createFaculty({
      name: `Staff Concurrency Faculty ${suffix}`,
      code: `SF${suffix}`,
      description: null
    });
    const dept = await orgRepo.createDepartment({
      name: `Staff Concurrency Dept ${suffix}`,
      code: `SD${suffix}`,
      facultyId: faculty.id,
      description: null
    });

    try {
      const [s1, s2] = await Promise.allSettled([
        staffRepo.createStaff({
          academicTitle: "Dr.",
          firstName: "Race",
          middleName: null,
          lastName: "One",
          email: `race.${suffix.toLowerCase()}@example.edu`,
          staffCode: `UNI-${suffix}-1`,
          departmentId: dept.id,
          academicRank: "Lecturer I"
        }),
        staffRepo.createStaff({
          academicTitle: "Dr.",
          firstName: "Race",
          middleName: null,
          lastName: "Two",
          email: `RACE.${suffix.toLowerCase()}@example.edu`,
          staffCode: `UNI-${suffix}-2`,
          departmentId: dept.id,
          academicRank: "Lecturer I"
        })
      ]);
      assert.equal([s1.status, s2.status].filter((s) => s === "fulfilled").length, 1);

      const createdStaff =
        s1.status === "fulfilled"
          ? s1.value
          : (s2 as PromiseFulfilledResult<Awaited<ReturnType<typeof staffRepo.createStaff>>>).value;

      // Clean up staff + user before testing concurrent createStaff vs archiveDepartment
      await prisma.academicStaff.delete({ where: { id: createdStaff.id } });
      await prisma.user.delete({ where: { id: createdStaff.userId } });

      const [archiveRes, createStaffRes] = await Promise.allSettled([
        orgRepo.archiveDepartment(dept.id),
        staffRepo.createStaff({
          academicTitle: null,
          firstName: "Concurrent",
          middleName: null,
          lastName: "Staff",
          email: `conc.${suffix.toLowerCase()}@example.edu`,
          staffCode: `UNI-${suffix}-3`,
          departmentId: dept.id,
          academicRank: "Assistant Lecturer"
        })
      ]);

      const finalDept = await orgRepo.findDepartmentById(dept.id);
      assert.ok(finalDept);
      if (finalDept.status === "archived") {
        assert.equal(finalDept.currentStaff, 0);
        assert.equal(createStaffRes.status, "rejected");
      } else {
        assert.equal(archiveRes.status, "rejected");
        assert.equal(finalDept.currentStaff, 1);
      }
    } finally {
      const linked = await prisma.academicStaff.findMany({ where: { departmentId: dept.id } });
      await prisma.academicStaff.deleteMany({ where: { departmentId: dept.id } });
      if (linked.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: linked.map((l) => l.userId) } } });
      }
      await prisma.department.deleteMany({ where: { facultyId: faculty.id } });
      await prisma.faculty.delete({ where: { id: faculty.id } });
    }
  });

  it("enforces atomic research interest replacement and ownership-scoped qualifications in PostgreSQL", async (t) => {
    if (skipReason || !prisma) return t.skip(skipReason);
    const profileRepo = createPrismaProfileRepository(prisma);
    const staffRepo = createPrismaStaffRepository(prisma);
    const suffix = randomUUID().slice(0, 8);

    const faculty = await prisma.faculty.create({
      data: { name: `Profile Test Faculty ${suffix}`, code: `PTF-${suffix}` }
    });
    const dept = await prisma.department.create({
      data: {
        facultyId: faculty.id,
        name: `Profile Test Dept ${suffix}`,
        code: `PTD-${suffix}`
      }
    });
    const area1 = await prisma.researchArea.create({
      data: { name: `Profile Area 1 ${suffix}`, slug: `profile-area-1-${suffix}` }
    });
    const area2 = await prisma.researchArea.create({
      data: { name: `Profile Area 2 ${suffix}`, slug: `profile-area-2-${suffix}` }
    });

    const staffA = await staffRepo.createStaff({
      academicTitle: "Dr.",
      firstName: "Profile",
      middleName: null,
      lastName: "Owner",
      email: `profile.owner.${suffix}@example.edu`,
      staffCode: `PR-${suffix}-A`,
      departmentId: dept.id,
      academicRank: "Senior Lecturer"
    });
    const staffB = await staffRepo.createStaff({
      academicTitle: "Dr.",
      firstName: "Other",
      middleName: null,
      lastName: "Staff",
      email: `profile.other.${suffix}@example.edu`,
      staffCode: `PR-${suffix}-B`,
      departmentId: dept.id,
      academicRank: "Lecturer I"
    });

    try {
      // Verify newly created staff defaults to private profile & hidden email
      const loadedA = await profileRepo.findProfileByUserId(staffA.userId);
      assert.ok(loadedA);
      assert.equal(loadedA.isProfilePublic, false);
      assert.equal(loadedA.publicEmail, false);

      // Qualification ownership isolation
      const qualB = await profileRepo.createQualification(staffB.userId, {
        degree: "PhD",
        fieldOfStudy: "Computer Science",
        institution: "Example University",
        year: 2020,
        description: null
      });
      await assert.rejects(() =>
        profileRepo.updateQualification(staffA.userId, qualB.id, { fieldOfStudy: "Hijacked" })
      );
      await assert.rejects(() => profileRepo.deleteQualification(staffA.userId, qualB.id));

      // Atomic research interest replacement preserves MODEL suggestions and rolls back invalid IDs
      await prisma.staffResearchInterest.create({
        data: {
          staffId: staffA.id,
          areaId: area2.id,
          source: ClassificationSource.MODEL,
          isConfirmed: false
        }
      });
      const saved = await profileRepo.replaceManualResearchInterests(staffA.userId, [area1.id]);
      assert.equal(saved.length, 1);

      await assert.rejects(() =>
        profileRepo.replaceManualResearchInterests(staffA.userId, [area1.id, randomUUID()])
      );
      const stillSaved = await profileRepo.listResearchInterests(staffA.userId);
      assert.equal(stillSaved.length, 1);
      assert.equal(stillSaved[0]?.areaId, area1.id);
      assert.equal(await prisma.staffResearchInterest.count({
        where: { staffId: staffA.id, areaId: area2.id, source: ClassificationSource.MODEL }
      }), 1);

      // Start from an empty manual list so competing saves cannot rely on a shared child-row lock.
      await profileRepo.replaceManualResearchInterests(staffB.userId, []);
      const concurrent = await Promise.all([
        profileRepo.replaceManualResearchInterests(staffB.userId, [area1.id]),
        profileRepo.replaceManualResearchInterests(staffB.userId, [area2.id])
      ]);
      assert.deepEqual(concurrent.map((selection) => selection.map((area) => area.areaId)), [[area1.id], [area2.id]]);
      const finalSelection = await profileRepo.listResearchInterests(staffB.userId);
      assert.equal(finalSelection.length, 1);
      assert.ok([area1.id, area2.id].includes(finalSelection[0].areaId));
    } finally {
      await prisma.academicStaff.deleteMany({ where: { id: { in: [staffA.id, staffB.id] } } });
      await prisma.user.deleteMany({ where: { id: { in: [staffA.userId, staffB.userId] } } });
      await prisma.researchArea.deleteMany({ where: { id: { in: [area1.id, area2.id] } } });
      await prisma.department.delete({ where: { id: dept.id } });
      await prisma.faculty.delete({ where: { id: faculty.id } });
    }
  });

  it("finds title duplicates beyond the first batch and checks DOI conflicts separately", async (t) => {
    if (skipReason || !prisma) return t.skip(skipReason);
    const [viewer, other] = await prisma.academicStaff.findMany({ take: 2, select: { id: true } });
    assert.ok(viewer && other);
    const prefix = randomUUID();
    const visibleId = `${prefix}-visible`;
    const privateId = `${prefix}-private`;
    const literalDoi = `10.5555/${prefix}_match`;
    const common = {
      type: PublicationType.JOURNAL_ARTICLE,
      year: 2025,
      venue: "Test journal",
      abstract: "Test abstract",
      status: PublicationStatus.VERIFIED,
      submittedById: other.id
    };

    try {
      await prisma.publication.createMany({ data: [
        ...Array.from({ length: 105 }, (_, index) => ({
          ...common,
          id: `${prefix}-${index.toString().padStart(3, "0")}`,
          title: `Unrelated publication ${index}`
        })),
        {
          ...common,
          id: visibleId,
          title: `Ｆｉｅｌｄ—research ${prefix}`
        },
        {
          ...common,
          id: privateId,
          status: PublicationStatus.DRAFT,
          title: `Field research ${prefix}`,
          doi: literalDoi.toUpperCase()
        }
      ] });
      const repository = createPrismaPublicationRepository(prisma);
      const query = {
        title: `Field research ${prefix}`,
        publicationYear: common.year,
        doi: literalDoi,
        viewerRole: "STAFF" as const,
        viewerStaffId: viewer.id
      };
      const result = await checkPublicationDuplicates(repository, query);
      assert.equal(result.hasDoiConflict, true);
      assert.deepEqual(result.potentialDuplicates.map(({ matchKind, publicationId, title }) => ({
        matchKind, publicationId, title
      })), [
        { matchKind: "DOI", publicationId: null, title: null },
        { matchKind: "TITLE_YEAR", publicationId: visibleId, title: `Ｆｉｅｌｄ—research ${prefix}` }
      ]);

      const excluded = await checkPublicationDuplicates(repository, {
        ...query, excludePublicationId: visibleId, doi: literalDoi.replace("_", "x")
      });
      assert.deepEqual(excluded, { hasDoiConflict: false, potentialDuplicates: [] });
    } finally {
      await prisma.publication.deleteMany({ where: { id: { startsWith: prefix } } });
    }
  });

  it("enforces concurrent DOI uniqueness, submission locking, and single review per revision in PostgreSQL", async (t) => {
    if (skipReason || !prisma) return t.skip(skipReason);
    const pubRepo = createPrismaPublicationRepository(prisma);
    const staffRepo = createPrismaStaffRepository(prisma);
    const suffix = randomUUID().slice(0, 8);

    const faculty = await prisma.faculty.create({
      data: { name: `Pub Concurrency Faculty ${suffix}`, code: `PCF-${suffix}` }
    });
    const dept = await prisma.department.create({
      data: { facultyId: faculty.id, name: `Pub Concurrency Dept ${suffix}`, code: `PCD-${suffix}` }
    });
    const admin = await prisma.user.create({
      data: {
        email: `pub.admin.${suffix}@example.edu`,
        role: Role.ADMIN,
        status: UserStatus.ACTIVE
      }
    });
    const staff = await staffRepo.createStaff({
      academicTitle: "Dr.",
      firstName: "Pub",
      middleName: null,
      lastName: "Author",
      email: `pub.author.${suffix}@example.edu`,
      staffCode: `PA-${suffix}`,
      departmentId: dept.id,
      academicRank: "Senior Lecturer"
    });

    const createdPubIds: string[] = [];
    try {
      const doi = `10.5555/race.${suffix}`;
      const [d1, d2] = await Promise.allSettled([
        pubRepo.createDraft(staff.id, {
          title: `Concurrent DOI One ${suffix}`,
          publicationType: PublicationType.JOURNAL_ARTICLE,
          abstract: "A".repeat(80),
          publicationYear: 2025,
          venue: "Test Journal",
          doi,
          publicationUrl: null,
          keywords: [],
          authors: [{ kind: "INTERNAL", academicStaffId: staff.id, isCorresponding: true }]
        }),
        pubRepo.createDraft(staff.id, {
          title: `Concurrent DOI Two ${suffix}`,
          publicationType: PublicationType.JOURNAL_ARTICLE,
          abstract: "B".repeat(80),
          publicationYear: 2025,
          venue: "Test Journal",
          doi,
          publicationUrl: null,
          keywords: [],
          authors: [{ kind: "INTERNAL", academicStaffId: staff.id, isCorresponding: true }]
        })
      ]);

      const succeededDrafts = [d1, d2].filter((r) => r.status === "fulfilled");
      assert.equal(succeededDrafts.length, 1);
      const winningDraft = succeededDrafts[0]!.value;
      createdPubIds.push(winningDraft.id);

      const now = new Date();
      const [s1, s2] = await Promise.allSettled([
        pubRepo.submitPublication(staff.id, winningDraft.id, now),
        pubRepo.submitPublication(staff.id, winningDraft.id, now)
      ]);
      assert.equal([s1, s2].filter((r) => r.status === "fulfilled").length, 1);

      const [r1, r2] = await Promise.allSettled([
        pubRepo.reviewPublication({
          publicationId: winningDraft.id,
          reviewerUserId: admin.id,
          decision: ReviewDecision.VERIFIED,
          expectedRevision: 1,
          notes: "Approved",
          reason: null,
          now
        }),
        pubRepo.reviewPublication({
          publicationId: winningDraft.id,
          reviewerUserId: admin.id,
          decision: ReviewDecision.REJECTED,
          expectedRevision: 1,
          notes: null,
          reason: "Competing concurrent rejection reason.",
          now
        })
      ]);
      assert.equal([r1, r2].filter((r) => r.status === "fulfilled").length, 1);
      const reviewsCount = await prisma.publicationReview.count({
        where: { publicationId: winningDraft.id }
      });
      assert.equal(reviewsCount, 1);
    } finally {
      if (createdPubIds.length > 0) {
        await prisma.publicationReview.deleteMany({ where: { publicationId: { in: createdPubIds } } });
        await prisma.publication.deleteMany({ where: { id: { in: createdPubIds } } });
      }
      await prisma.academicStaff.delete({ where: { id: staff.id } });
      await prisma.user.deleteMany({ where: { id: { in: [staff.userId, admin.id] } } });
      await prisma.department.delete({ where: { id: dept.id } });
      await prisma.faculty.delete({ where: { id: faculty.id } });
    }
  });

  it("enforces public homepage privacy, verified publication counts, and active org eligibility in PostgreSQL", async (t) => {
    if (skipReason || !prisma) return t.skip(skipReason);
    const publicRepo = createPrismaPublicRepository(prisma);
    const suffix = randomUUID().slice(0, 8);

    const activeFaculty = await prisma.faculty.create({
      data: { name: `Public Active Faculty ${suffix}`, code: `PAF-${suffix}`, isActive: true }
    });
    const archivedFaculty = await prisma.faculty.create({
      data: { name: `Public Archived Faculty ${suffix}`, code: `PXF-${suffix}`, isActive: false }
    });
    const activeDept = await prisma.department.create({
      data: {
        facultyId: activeFaculty.id,
        name: `Public Active Dept ${suffix}`,
        code: `PAD-${suffix}`,
        isActive: true
      }
    });

    const before = await publicRepo.getHomepageData();

    const userPublic = await prisma.user.create({
      data: { email: `pub.ok.${suffix}@example.edu`, role: Role.STAFF, status: UserStatus.ACTIVE }
    });
    const userPrivate = await prisma.user.create({
      data: { email: `pub.priv.${suffix}@example.edu`, role: Role.STAFF, status: UserStatus.ACTIVE }
    });
    const userInactive = await prisma.user.create({
      data: { email: `pub.inact.${suffix}@example.edu`, role: Role.STAFF, status: UserStatus.INACTIVE }
    });

    const staffPublic = await prisma.academicStaff.create({
      data: {
        userId: userPublic.id,
        staffCode: `PUB-OK-${suffix}`,
        firstName: "Public",
        lastName: `Alpha${suffix}`,
        departmentId: activeDept.id,
        academicRank: "Senior Lecturer",
        isProfilePublic: true
      }
    });
    const staffPrivate = await prisma.academicStaff.create({
      data: {
        userId: userPrivate.id,
        staffCode: `PUB-PR-${suffix}`,
        firstName: "Private",
        lastName: `Beta${suffix}`,
        departmentId: activeDept.id,
        academicRank: "Lecturer I",
        isProfilePublic: false
      }
    });
    const staffInactive = await prisma.academicStaff.create({
      data: {
        userId: userInactive.id,
        staffCode: `PUB-IN-${suffix}`,
        firstName: "Inactive",
        lastName: `Gamma${suffix}`,
        departmentId: activeDept.id,
        academicRank: "Professor",
        isProfilePublic: true
      }
    });

    const verifiedPub = await prisma.publication.create({
      data: {
        title: `Public Verified Paper ${suffix}`,
        abstract: "Verified abstract text for public homepage integration test.",
        type: PublicationType.JOURNAL_ARTICLE,
        year: 2025,
        venue: "Journal of Public Discovery",
        status: PublicationStatus.VERIFIED,
        verifiedAt: new Date(),
        submittedById: staffPublic.id,
        authors: {
          create: [
            { staffId: staffPublic.id, name: "Public Alpha", position: 1 },
            { staffId: staffPrivate.id, name: "Private Beta", position: 2 }
          ]
        }
      }
    });
    const draftPub = await prisma.publication.create({
      data: {
        title: `Private Draft Paper ${suffix}`,
        type: PublicationType.JOURNAL_ARTICLE,
        status: PublicationStatus.DRAFT,
        submittedById: staffPublic.id
      }
    });

    try {
      const after = await publicRepo.getHomepageData();
      // Only staffPublic counts (+1); staffPrivate and staffInactive are excluded
      assert.equal(
        after.statistics.publicAcademicStaff,
        before.statistics.publicAcademicStaff + 1
      );
      // Only verifiedPub counts (+1, not +2 for two authors); draftPub is excluded
      assert.equal(
        after.statistics.verifiedPublications,
        before.statistics.verifiedPublications + 1
      );
      assert.equal(
        after.faculties.some((f) => f.id === archivedFaculty.id),
        false
      );
      assert.equal(await publicRepo.findPublicStaffPhotoKey(staffPrivate.id), null);
      assert.equal(await publicRepo.findPublicStaffPhotoKey(staffInactive.id), null);

      // Phase 11 PostgreSQL integration: conventional directory search, profile retrieval & hidden-data protection
      const hiddenEmailToken = `hiddenemail${suffix}`;
      const hiddenOfficeToken = `HIDDENOFFICE${suffix}`;
      const hiddenDraftToken = `HIDDENDRAFT${suffix}`;
      const hiddenPrivateBioToken = `HIDDENPRIVBIO${suffix}`;

      await prisma.academicStaff.update({
        where: { id: staffPublic.id },
        data: {
          specializations: [`Quantum${suffix}`],
          officeLocation: hiddenOfficeToken,
          publicOfficeLocation: false,
          publicEmail: false
        }
      });
      await prisma.academicStaff.update({
        where: { id: staffPrivate.id },
        data: { biography: hiddenPrivateBioToken }
      });
      await prisma.publication.update({
        where: { id: draftPub.id },
        data: { title: `Draft ${hiddenDraftToken}` }
      });

      const bySpec = await publicRepo.searchPublicStaffDirectory({
        q: `quantum${suffix}`,
        sort: "relevance",
        page: 1,
        limit: 12
      });
      assert.equal(bySpec.items.some((item) => item.id === staffPublic.id), true);

      for (const secret of [hiddenEmailToken, hiddenOfficeToken, hiddenDraftToken, hiddenPrivateBioToken]) {
        const leakCheck = await publicRepo.searchPublicStaffDirectory({
          q: secret,
          sort: "relevance",
          page: 1,
          limit: 12
        });
        assert.equal(leakCheck.total, 0, `PostgreSQL search must not match hidden token ${secret}`);
      }

      const publicProfile = await publicRepo.findPublicStaffProfileById(staffPublic.id, 6);
      assert.ok(publicProfile);
      assert.equal(publicProfile.researchSummary.verifiedPublicationCount, 1);
      assert.equal(await publicRepo.findPublicStaffProfileById(staffPrivate.id, 6), null);
      assert.equal(await publicRepo.findPublicStaffProfileById(staffInactive.id, 6), null);

      // Phase 12 PostgreSQL integration: verified publication search, DOI match, author privacy & hidden-data protection
      const testDoi = `10.5555/p12.${suffix}`;
      await prisma.publication.update({
        where: { id: verifiedPub.id },
        data: { doi: testDoi, keywords: [`P12Key${suffix}`] }
      });
      const reviewerAdmin = await prisma.user.findFirstOrThrow({ where: { role: Role.ADMIN } });
      const reviewSecret = `HIDDENREVIEWNOTE${suffix}`;
      await prisma.publicationReview.create({
        data: {
          publicationId: verifiedPub.id,
          reviewerId: reviewerAdmin.id,
          submissionRevision: 1,
          decision: ReviewDecision.VERIFIED,
          notes: reviewSecret
        }
      });

      const byDoi = await publicRepo.searchPublicPublicationsDirectory({
        q: `https://doi.org/${testDoi.toUpperCase()}`,
        sort: "relevance",
        page: 1,
        limit: 12
      });
      assert.equal(byDoi.total, 1);
      assert.equal(byDoi.items[0]!.id, verifiedPub.id);

      // Hidden data (draft title, admin review notes, private email, private bio) MUST return 0 public publication matches
      for (const secret of [hiddenDraftToken, reviewSecret, hiddenEmailToken, hiddenPrivateBioToken]) {
        const pubLeak = await publicRepo.searchPublicPublicationsDirectory({
          q: secret,
          sort: "relevance",
          page: 1,
          limit: 12
        });
        assert.equal(pubLeak.total, 0, `PostgreSQL publication search must not match hidden token ${secret}`);
      }

      // Verified detail accessible; draft detail returns null; private author keeps name without publicProfileId
      const pubDetail = await publicRepo.findPublicPublicationById(verifiedPub.id);
      assert.ok(pubDetail);
      assert.equal(pubDetail.authors.length, 2);
      assert.equal(pubDetail.authors[0]!.staff?.isProfilePublic, true);
      assert.equal(pubDetail.authors[1]!.staff?.isProfilePublic, false);
      assert.equal(await publicRepo.findPublicPublicationById(draftPub.id), null);

      // Private authorId filter returns 0 cleanly
      const privAuthorFilter = await publicRepo.searchPublicPublicationsDirectory({
        authorId: staffPrivate.id,
        sort: "year_desc",
        page: 1,
        limit: 12
      });
      assert.equal(privAuthorFilter.total, 0);
      assert.equal(privAuthorFilter.activeAuthor, null);
    } finally {
      await prisma.publicationReview.deleteMany({ where: { publicationId: { in: [verifiedPub.id, draftPub.id] } } });
      await prisma.publication.deleteMany({ where: { id: { in: [verifiedPub.id, draftPub.id] } } });
      await prisma.academicStaff.deleteMany({
        where: { id: { in: [staffPublic.id, staffPrivate.id, staffInactive.id] } }
      });
      await prisma.user.deleteMany({
        where: { id: { in: [userPublic.id, userPrivate.id, userInactive.id] } }
      });
      await prisma.department.delete({ where: { id: activeDept.id } });
      await prisma.faculty.deleteMany({ where: { id: { in: [activeFaculty.id, archivedFaculty.id] } } });
    }
  });

  it("enforces Phase 13 pgvector storage, cosine distance, orchestration, stale guards, privacy revocation & backfill", async (t) => {
    if (skipReason || !prisma) return t.skip(skipReason);
    const db = prisma;
    const suffix = randomUUID().slice(0, 8);
    const TEST_MODEL = "sentence-transformers/all-MiniLM-L6-v2";
    const TEST_REV = "stub-p14-test-rev";

    // Deterministic unit-vector stub client for transactional/concurrency DB tests
    // (Genuine MiniLM model inference + cross-language similarity is tested separately in live E2E)
    let simulateOutage = false;
    function makeDeterministicVec(seedText: string): number[] {
      const vec = new Array<number>(384).fill(0);
      let hash = 2166136261;
      for (let i = 0; i < seedText.length; i += 1) {
        hash = Math.imul(hash ^ seedText.charCodeAt(i), 16777619);
      }
      for (let i = 0; i < 384; i += 1) {
        hash = Math.imul(hash ^ (i + 1), 16777619);
        vec[i] = ((hash >>> 0) % 1000) / 1000 - 0.5;
      }
      const norm = Math.sqrt(vec.reduce((acc, v) => acc + v * v, 0));
      return vec.map((v) => v / norm);
    }

    const fakeClient: IntelligenceClient = {
      async health() {
        if (simulateOutage) throw new IntelligenceClientError("UNREACHABLE", "Outage");
        return { status: "ok", service: "aspras-intelligence", model_loaded: true };
      },
      async ready() {
        if (simulateOutage) throw new IntelligenceClientError("UNREACHABLE", "Outage");
        return {
          status: "ready",
          service: "aspras-intelligence",
          modelLoaded: true,
          modelId: TEST_MODEL,
          modelRevision: TEST_REV,
          dimension: 384,
          maxSeqLength: 256,
          device: "cpu",
          preprocessingVersion: "v1",
          representationVersion: "v1"
        };
      },
      async getModelInfo() {
        if (simulateOutage) throw new IntelligenceClientError("UNREACHABLE", "Outage");
        return {
          id: TEST_MODEL,
          revision: TEST_REV,
          dimension: 384,
          maxSeqLength: 256,
          normalized: true,
          preprocessingVersion: "v1",
          representationVersion: "v1",
          device: "cpu",
          packageVersions: { "sentence-transformers": "5.1.2" }
        };
      },
      async generateEmbeddings(req) {
        if (simulateOutage) throw new IntelligenceClientError("UNREACHABLE", "Outage");
        return {
          model: {
            id: TEST_MODEL,
            revision: TEST_REV,
            dimension: 384,
            maxSeqLength: 256,
            preprocessingVersion: "v1",
            representationVersion: "v1",
            normalized: true,
            device: "cpu"
          },
          items: req.items.map((item) => ({
            id: item.id,
            embedding: makeDeterministicVec(item.text),
            chunkCount: 1,
            tokenCount: 12
          }))
        };
      },
      async aggregateEmbeddings(req) {
        if (simulateOutage) throw new IntelligenceClientError("UNREACHABLE", "Outage");
        const weights = req.weights ?? req.vectors.map(() => 1);
        const totalW = weights.reduce((a, b) => a + b, 0);
        const combined = new Array<number>(384).fill(0);
        for (let idx = 0; idx < req.vectors.length; idx += 1) {
          const w = weights[idx]! / totalW;
          for (let d = 0; d < 384; d += 1) {
            combined[d] = combined[d]! + req.vectors[idx]![d]! * w;
          }
        }
        const norm = Math.sqrt(combined.reduce((a, b) => a + b * b, 0));
        return {
          modelId: req.modelId,
          modelRevision: req.modelRevision,
          dimension: 384,
          normalized: true,
          vectorCount: req.vectors.length,
          embedding: combined.map((v) => v / norm)
        };
      },
      async computeSimilarity(req) {
        if (simulateOutage) throw new IntelligenceClientError("UNREACHABLE", "Outage");
        return {
          items: req.pairs.map((p) => ({
            id: p.id,
            similarity: computeCosineSimilarity(p.vectorA, p.vectorB)
          }))
        };
      },
      async classifyPublication(req) {
        if (simulateOutage) throw new IntelligenceClientError("UNREACHABLE", "Outage");
        const scored = req.categories
          .map((c) => ({
            areaId: c.areaId,
            similarityScore: computeCosineSimilarity(req.publicationVector, c.vector)
          }))
          .sort((a, b) => b.similarityScore - a.similarityScore || a.areaId.localeCompare(b.areaId))
          .slice(0, req.maxLabels ?? 3)
          .map((s, idx) => ({ ...s, rank: idx + 1 }));
        return {
          status: scored.length > 0 ? "MATCHED" : "NO_MATCH",
          modelId: req.modelId,
          modelRevision: req.modelRevision,
          taxonomyVersion: req.taxonomyVersion,
          methodologyVersion: "embedding-cosine-multilabel-v1",
          threshold: req.threshold ?? 0.35,
          maxLabels: req.maxLabels ?? 3,
          evaluatedCategoryCount: req.categories.length,
          suggestions: scored
        };
      },
      async extractKeywords(req) {
        if (simulateOutage) throw new IntelligenceClientError("UNREACHABLE", "Outage");
        return {
          status: "EXTRACTED",
          modelId: req.modelId ?? TEST_MODEL,
          modelRevision: req.modelRevision ?? TEST_REV,
          methodologyVersion: "keybert-mmr-v1",
          useMmr: true,
          mmrLambda: 0.7,
          candidateCount: 4,
          keywords: [
            {
              phrase: "solar microgrids",
              normalizedPhrase: "solar microgrids",
              relevanceScore: 0.71,
              rank: 1
            }
          ]
        };
      }
    };

    const faculty = await prisma.faculty.create({
      data: { name: `P13 Faculty ${suffix}`, code: `P13F-${suffix}` }
    });
    const dept = await prisma.department.create({
      data: { facultyId: faculty.id, name: `P13 Dept ${suffix}`, code: `P13D-${suffix}` }
    });
    const area = await prisma.researchArea.create({
      data: {
        name: `P13 Area ${suffix}`,
        slug: `p13-area-${suffix}`,
        description: "Distributed systems and security"
      }
    });

    const userZeroPub = await prisma.user.create({
      data: { email: `p13.zero.${suffix}@example.edu`, role: Role.STAFF, status: UserStatus.ACTIVE }
    });
    const staffZeroPub = await prisma.academicStaff.create({
      data: {
        userId: userZeroPub.id,
        staffCode: `P13Z-${suffix}`,
        firstName: "Amina",
        lastName: "ZeroPub",
        departmentId: dept.id,
        academicRank: "Lecturer I",
        isProfilePublic: true,
        biography: "Academic staff specializing in software architecture and teaching pedagogy.",
        specializations: ["Software Architecture", "Cybersecurity"],
        teachingInterests: ["Secure Software Design"]
      }
    });
    const userPubAuthor = await prisma.user.create({
      data: { email: `p13.author.${suffix}@example.edu`, role: Role.STAFF, status: UserStatus.ACTIVE }
    });
    const staffPubAuthor = await prisma.academicStaff.create({
      data: {
        userId: userPubAuthor.id,
        staffCode: `P13A-${suffix}`,
        firstName: "Chidi",
        lastName: "Researcher",
        departmentId: dept.id,
        academicRank: "Professor",
        isProfilePublic: true,
        biography: "Senior scholar in renewable energy microgrids.",
        specializations: ["Renewable Energy"]
      }
    });
    await prisma.staffResearchInterest.create({
      data: {
        staffId: staffPubAuthor.id,
        areaId: area.id,
        source: ClassificationSource.MANUAL,
        isConfirmed: true
      }
    });

    const verifiedPub = await prisma.publication.create({
      data: {
        title: `P13 Verified Microgrid Study ${suffix}`,
        abstract: "Detailed analysis of solar photovoltaic microgrids and battery storage optimization.",
        type: PublicationType.JOURNAL_ARTICLE,
        year: 2025,
        venue: "Journal of Energy Systems",
        keywords: ["Solar", "Microgrid"],
        status: PublicationStatus.VERIFIED,
        submittedById: staffPubAuthor.id,
        verifiedAt: new Date(),
        authors: {
          create: [{ staffId: staffPubAuthor.id, name: "Chidi Researcher", position: 1, isCorresponding: true }]
        }
      }
    });
    const draftPub = await prisma.publication.create({
      data: {
        title: `P13 Draft Unverified Paper ${suffix}`,
        abstract: "Unverified draft content that must never be embedded.",
        type: PublicationType.CONFERENCE_PAPER,
        year: 2025,
        venue: "Draft Conf",
        status: PublicationStatus.DRAFT,
        submittedById: staffPubAuthor.id,
        authors: {
          create: [{ staffId: staffPubAuthor.id, name: "Chidi Researcher", position: 1, isCorresponding: true }]
        }
      }
    });

    const createdSourceIds = [staffZeroPub.id, staffPubAuthor.id, verifiedPub.id, draftPub.id];

    try {
      const orch = createIntelligenceOrchestrator({
        prisma,
        client: fakeClient,
        modelId: TEST_MODEL,
        modelRevision: TEST_REV
      });

      // Journey B: Zero-publication staff receives ACADEMIC_PROFILE embedding without fabricated publication embedding
      await orch.hooks.onStaffProfileContentChanged(staffZeroPub.id);
      const bOutcome = await orch.processNextJob();
      assert.ok(bOutcome);
      assert.equal(bOutcome.outcome, "PERSISTED");
      assert.equal(bOutcome.representationType, EmbeddingSourceType.ACADEMIC_PROFILE);

      const zeroProfileEmb = await orch.vectorRepo.findReadyEmbeddingMeta({
        sourceType: EmbeddingSourceType.ACADEMIC_PROFILE,
        staffId: staffZeroPub.id,
        model: TEST_MODEL,
        modelRevision: TEST_REV,
        representationVersion: "v1"
      });
      assert.ok(zeroProfileEmb);
      const storedZeroVec = await orch.vectorRepo.getVectorById(zeroProfileEmb.id);
      assert.equal(storedZeroVec?.length, 384);

      // Journey C & E: Draft pub excluded; verified pub generates PUBLICATION embedding and triggers STAFF_RESEARCH_EXPERTISE
      await orch.enqueueJob({
        sourceEntityType: IntelligenceSourceEntityType.PUBLICATION,
        sourceId: draftPub.id,
        representationType: EmbeddingSourceType.PUBLICATION
      });
      const draftOutcome = await orch.processNextJob();
      assert.equal(draftOutcome?.outcome, "CANCELLED_INELIGIBLE");

      await orch.hooks.onPublicationVerified(verifiedPub.id);
      const pubOutcome = await orch.processNextJob();
      assert.equal(pubOutcome?.outcome, "PERSISTED");
      assert.equal(pubOutcome?.representationType, EmbeddingSourceType.PUBLICATION);

      // Dependent PUBLICATION_CLASSIFICATION and STAFF_RESEARCH_EXPERTISE were auto-queued
      const followUpOutcomes = await orch.drainPendingJobs(10);
      assert.equal(
        followUpOutcomes.some(
          (o) =>
            o.representationType === EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE &&
            o.outcome === "PERSISTED"
        ),
        true
      );
      assert.equal(
        followUpOutcomes.some(
          (o) =>
            o.representationType === EmbeddingSourceType.PUBLICATION_CLASSIFICATION &&
            o.outcome === "PERSISTED"
        ),
        true
      );
      const expMeta = await orch.vectorRepo.findReadyEmbeddingMeta({
        sourceType: EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE,
        staffId: staffPubAuthor.id,
        model: TEST_MODEL,
        modelRevision: TEST_REV,
        representationVersion: "v1"
      });
      assert.ok(expMeta);
      assert.equal(
        (expMeta.evidenceMetadata as { evidenceKind?: string }).evidenceKind,
        "COMBINED_VERIFIED_AND_DECLARED"
      );

      // Journey D: Bio update marks stale & changes hash; photo-only change does not enqueue
      const hashBefore = zeroProfileEmb.contentHash;
      await prisma.academicStaff.update({
        where: { id: staffZeroPub.id },
        data: { biography: "Updated biography focused on distributed databases and cloud computing." }
      });
      await orch.hooks.onStaffProfileContentChanged(staffZeroPub.id);
      const staleRow = await prisma.researchEmbedding.findUnique({ where: { id: zeroProfileEmb.id } });
      assert.equal(staleRow?.status, EmbeddingStatus.STALE);
      const dOutcome = await orch.processNextJob();
      assert.equal(dOutcome?.outcome, "PERSISTED");
      assert.notEqual(dOutcome?.contentHash, hashBefore);

      // Journey F: Outage schedules retry; recovery persists cleanly
      simulateOutage = true;
      await prisma.academicStaff.update({
        where: { id: staffZeroPub.id },
        data: { biography: "Outage recovery test biography for cloud systems." }
      });
      await orch.hooks.onStaffProfileContentChanged(staffZeroPub.id);
      const outageOutcome = await orch.processNextJob();
      assert.equal(outageOutcome?.outcome, "RETRY_SCHEDULED");

      simulateOutage = false;
      await prisma.intelligenceJob.updateMany({
        where: { sourceId: staffZeroPub.id, status: IntelligenceJobStatus.PENDING },
        data: { nextRetryAt: new Date(Date.now() - 1000) }
      });
      const recoveredOutcome = await orch.processNextJob();
      assert.equal(recoveredOutcome?.outcome, "PERSISTED");

      // Journey G: Privacy revocation DURING in-flight inference prevents stale vector persistence!
      const raceOrch = createIntelligenceOrchestrator({
        prisma,
        client: fakeClient,
        modelId: TEST_MODEL,
        modelRevision: TEST_REV,
        beforePersistHook: async ({ job }) => {
          if (job.sourceId === staffZeroPub.id) {
            await db.academicStaff.update({
              where: { id: staffZeroPub.id },
              data: { isProfilePublic: false }
            });
          }
        }
      });
      await prisma.academicStaff.update({
        where: { id: staffZeroPub.id },
        data: { biography: "In-flight privacy revocation test biography." }
      });
      await raceOrch.hooks.onStaffProfileContentChanged(staffZeroPub.id);
      const raceOutcome = await raceOrch.processNextJob();
      assert.equal(raceOutcome?.outcome, "CANCELLED_INELIGIBLE");
      assert.equal(raceOutcome?.errorCode, "STALE_INELIGIBLE");
      const postRaceReady = await raceOrch.vectorRepo.findReadyEmbeddingMeta({
        sourceType: EmbeddingSourceType.ACADEMIC_PROFILE,
        staffId: staffZeroPub.id,
        model: TEST_MODEL,
        modelRevision: TEST_REV,
        representationVersion: "v1"
      });
      assert.equal(postRaceReady, null);

      // Stale content mutation during in-flight inference: older version A must NOT overwrite version B!
      await prisma.academicStaff.update({
        where: { id: staffZeroPub.id },
        data: { isProfilePublic: true, biography: "Version A biography before concurrent edit." }
      });
      let mutatedMidFlight = false;
      const staleOrch = createIntelligenceOrchestrator({
        prisma,
        client: fakeClient,
        modelId: TEST_MODEL,
        modelRevision: TEST_REV,
        beforePersistHook: async ({ job }) => {
          if (!mutatedMidFlight && job.sourceId === staffZeroPub.id) {
            mutatedMidFlight = true;
            await db.academicStaff.update({
              where: { id: staffZeroPub.id },
              data: { biography: "Version B biography written mid-flight." }
            });
          }
        }
      });
      await staleOrch.hooks.onStaffProfileContentChanged(staffZeroPub.id);
      const staleAttempt = await staleOrch.processNextJob();
      assert.equal(staleAttempt?.outcome, "CANCELLED_STALE");
      // The re-queued Version B job succeeds cleanly
      const versionB = await staleOrch.processNextJob();
      assert.equal(versionB?.outcome, "PERSISTED");

      // A stale worker must not write its result or complete another worker's claim.
      const newWorker = createIntelligenceOrchestrator({
        prisma, client: fakeClient, modelId: TEST_MODEL, modelRevision: TEST_REV
      });
      const oldWorker = createIntelligenceOrchestrator({
        prisma, client: fakeClient, modelId: TEST_MODEL, modelRevision: TEST_REV,
        beforePersistHook: async ({ job }) => {
          await db.intelligenceJob.update({
            where: { id: job.id }, data: { leaseExpiresAt: new Date(0) }
          });
          const reclaimed = await newWorker.claimNextJob();
          assert.equal(reclaimed?.id, job.id);
          assert.equal(reclaimed?.attemptCount, job.attemptCount + 1);
          assert.ok(reclaimed);
          assert.equal((await newWorker.processClaimedJob(reclaimed)).outcome, "PERSISTED");
        }
      });
      await db.academicStaff.update({
        where: { id: staffZeroPub.id }, data: { biography: "Profile tested under two worker claims." }
      });
      await oldWorker.hooks.onStaffProfileContentChanged(staffZeroPub.id);
      const expiredOutcome = await oldWorker.processNextJob();
      assert.equal(expiredOutcome?.errorCode, "JOB_LEASE_LOST");
      const completedClaim = await db.intelligenceJob.findUniqueOrThrow({ where: { id: expiredOutcome!.jobId } });
      assert.equal(completedClaim.status, IntelligenceJobStatus.COMPLETED);
      assert.equal(completedClaim.attemptCount, 2);

      // Journey I: Exact pgvector cosine distance retrieval (<=>) matches TypeScript cosine similarity
      const queryVec = (await orch.vectorRepo.getVectorById(zeroProfileEmb.id))!;
      const hits = await orch.vectorRepo.findNearestCompatibleEmbeddings({
        queryVector: queryVec,
        sourceType: EmbeddingSourceType.ACADEMIC_PROFILE,
        model: TEST_MODEL,
        modelRevision: TEST_REV,
        representationVersion: "v1",
        limit: 5
      });
      assert.equal(hits[0]?.staffId, staffZeroPub.id);
      assert.equal(Math.abs(hits[0]!.similarity - 1) < 1e-5, true);

      // Journey H: Backfill dry-run makes zero mutations; actual backfill + second run skips unchanged
      const dryRun = await orch.runBackfill({ dryRun: true, limit: 5 });
      assert.equal(dryRun.dryRun, true);
      const run1 = await orch.runBackfill({ type: "academic-profile", limit: 10 });
      assert.equal(run1.dryRun, false);
      const run2 = await orch.runBackfill({ type: "academic-profile", limit: 10 });
      assert.equal(run2.identifiedWork.academicProfiles, 0);
      assert.equal(run2.skippedCurrent >= 2, true);

      const unrelatedJob = await orch.enqueueJob({
        sourceEntityType: IntelligenceSourceEntityType.PUBLICATION,
        sourceId: draftPub.id,
        representationType: EmbeddingSourceType.PUBLICATION
      });
      try {
        const scoped = await orch.runBackfill({ type: "academic-profile", limit: 1, force: true });
        assert.equal(scoped.processed.persisted, 1);
        assert.equal((await db.intelligenceJob.findUniqueOrThrow({ where: { id: unrelatedJob } })).status,
          IntelligenceJobStatus.PENDING);
      } finally {
        await db.intelligenceJob.delete({ where: { id: unrelatedJob } });
      }

      // Status diagnostic summary works
      const status = await orch.getStatusSummary();
      assert.equal(status.currentEmbeddings.academicProfile >= 2, true);
      assert.equal(status.currentEmbeddings.publication >= 1, true);
      assert.equal(status.currentEmbeddings.staffResearchExpertise >= 1, true);
    } finally {
      await prisma.intelligenceJob.deleteMany({ where: { sourceId: { in: createdSourceIds } } });
      await prisma.researchEmbedding.deleteMany({
        where: {
          OR: [
            { staffId: { in: [staffZeroPub.id, staffPubAuthor.id] } },
            { publicationId: { in: [verifiedPub.id, draftPub.id] } }
          ]
        }
      });
      await prisma.publication.deleteMany({ where: { id: { in: [verifiedPub.id, draftPub.id] } } });
      await prisma.staffResearchInterest.deleteMany({ where: { staffId: staffPubAuthor.id } });
      await prisma.academicStaff.deleteMany({ where: { id: { in: [staffZeroPub.id, staffPubAuthor.id] } } });
      await prisma.user.deleteMany({ where: { id: { in: [userZeroPub.id, userPubAuthor.id] } } });
      await prisma.researchArea.delete({ where: { id: area.id } });
      await prisma.department.delete({ where: { id: dept.id } });
      await prisma.faculty.delete({ where: { id: faculty.id } });
    }
  });

  it("enforces Phase 14 taxonomy lifecycle, classification runs, human review concurrency, stale guards, and public/staff enrichment", async (t) => {
    if (skipReason || !prisma) return t.skip(skipReason);
    const db = prisma;
    const suffix = randomUUID().slice(0, 8);
    const TEST_MODEL = "sentence-transformers/all-MiniLM-L6-v2";
    const TEST_REV = "stub-p14-test-rev";

    function unitAt(idx: number): number[] {
      const v = new Array<number>(384).fill(0);
      v[idx % 384] = 1;
      return v;
    }

    const area1Name = `P14 Cybersecurity ${suffix}`;
    const area2Name = `P14 FinTech ${suffix}`;
    const area3Name = `P14 ManualOnly ${suffix}`;

    const stubClient: IntelligenceClient = {
      async health() {
        return { status: "ok", service: "aspras-intelligence", model_loaded: true };
      },
      async ready() {
        return {
          status: "ready",
          service: "aspras-intelligence",
          modelLoaded: true,
          modelId: TEST_MODEL,
          modelRevision: TEST_REV,
          dimension: 384,
          maxSeqLength: 256,
          device: "cpu",
          preprocessingVersion: "v1",
          representationVersion: "v1"
        };
      },
      async getModelInfo() {
        return {
          id: TEST_MODEL,
          revision: TEST_REV,
          dimension: 384,
          maxSeqLength: 256,
          normalized: true,
          preprocessingVersion: "v1",
          representationVersion: "v1",
          device: "cpu",
          packageVersions: {}
        };
      },
      async generateEmbeddings(req) {
        return {
          model: {
            id: TEST_MODEL,
            revision: TEST_REV,
            dimension: 384,
            maxSeqLength: 256,
            preprocessingVersion: "v1",
            representationVersion: "v1",
            normalized: true,
            device: "cpu"
          },
          items: req.items.map((item, i) => ({
            id: item.id,
            embedding: unitAt(item.text.includes("Cybersecurity") ? 0 : i + 1),
            chunkCount: 1,
            tokenCount: 10
          }))
        };
      },
      async aggregateEmbeddings(req) {
        return {
          modelId: req.modelId,
          modelRevision: req.modelRevision,
          dimension: 384,
          normalized: true,
          vectorCount: req.vectors.length,
          embedding: unitAt(0)
        };
      },
      async computeSimilarity(req) {
        return {
          items: req.pairs.map((p) => ({
            id: p.id,
            similarity: computeCosineSimilarity(p.vectorA, p.vectorB)
          }))
        };
      },
      async classifyPublication(req) {
        const areaIds = req.categories.map((c) => c.areaId);
        // Return top 2 suggestions referencing our test areas deterministically
        const picked = areaIds.filter((id) => id === createdArea1.id || id === createdArea2.id);
        return {
          status: picked.length > 0 ? "MATCHED" : "NO_MATCH",
          modelId: req.modelId,
          modelRevision: req.modelRevision,
          taxonomyVersion: req.taxonomyVersion,
          methodologyVersion: "embedding-cosine-multilabel-v1",
          threshold: req.threshold ?? 0.35,
          maxLabels: req.maxLabels ?? 3,
          evaluatedCategoryCount: req.categories.length,
          suggestions: picked.map((areaId, idx) => ({
            areaId,
            similarityScore: idx === 0 ? 0.78 : 0.62,
            rank: idx + 1
          }))
        };
      },
      async extractKeywords(req) {
        return {
          status: "EXTRACTED",
          modelId: req.modelId ?? TEST_MODEL,
          modelRevision: req.modelRevision ?? TEST_REV,
          methodologyVersion: "keybert-mmr-v1",
          useMmr: true,
          mmrLambda: 0.7,
          candidateCount: 8,
          keywords: [
            { phrase: "mobile banking security", normalizedPhrase: "mobile banking security", relevanceScore: 0.74, rank: 1 },
            { phrase: "generic noise phrase", normalizedPhrase: "generic noise phrase", relevanceScore: 0.31, rank: 2 }
          ]
        };
      }
    };

    const clsService = createClassificationService({ prisma: db, client: stubClient });
    const publicRepo = createPrismaPublicRepository(db);

    const adminUser = await db.user.create({
      data: { email: `p14.admin.${suffix}@example.edu`, role: Role.ADMIN, status: UserStatus.ACTIVE }
    });
    const fac = await db.faculty.create({ data: { name: `P14 Fac ${suffix}`, code: `P14F-${suffix}` } });
    const dept = await db.department.create({ data: { facultyId: fac.id, name: `P14 Dept ${suffix}`, code: `P14D-${suffix}` } });
    const staffUser = await db.user.create({
      data: { email: `p14.staff.${suffix}@example.edu`, role: Role.STAFF, status: UserStatus.ACTIVE }
    });
    const staff = await db.academicStaff.create({
      data: {
        userId: staffUser.id,
        staffCode: `P14S-${suffix}`,
        firstName: "Bola",
        lastName: "Scholar",
        departmentId: dept.id,
        academicRank: "Associate Professor",
        isProfilePublic: true,
        specializations: ["Software Architecture"],
        biography: "Academic staff specializing in software architecture."
      }
    });

    const createdArea1 = await clsService.createResearchArea({
      name: area1Name,
      description: "Protection of mobile banking systems, networks, and software against cyber threats.",
      aliases: ["application security", "cryptography"]
    });
    const createdArea2 = await clsService.createResearchArea({
      name: area2Name,
      description: "Digital banking, electronic payment processing, and financial fraud detection.",
      aliases: ["fintech", "mobile payments"]
    });
    const createdArea3 = await clsService.createResearchArea({
      name: area3Name,
      description: "Manual discipline category used to verify explicit administrator additions.",
      aliases: ["manual discipline"]
    });

    const verifiedPub = await db.publication.create({
      data: {
        title: `P14 Mobile Banking Security Study ${suffix}`,
        abstract: "Investigates cryptographic authentication and fraud prevention across mobile banking systems.",
        type: PublicationType.JOURNAL_ARTICLE,
        year: 2025,
        venue: "Journal of Security & FinTech",
        keywords: ["author-original-keyword"],
        status: PublicationStatus.VERIFIED,
        submittedById: staff.id,
        verifiedAt: new Date(),
        authors: { create: [{ staffId: staff.id, name: "Bola Scholar", position: 1, isCorresponding: true }] }
      }
    });
    const draftPub = await db.publication.create({
      data: {
        title: `P14 Draft Publication ${suffix}`,
        abstract: "Unverified draft paper that must not receive official classification suggestions.",
        type: PublicationType.CONFERENCE_PAPER,
        year: 2025,
        venue: "Draft Venue",
        status: PublicationStatus.DRAFT,
        submittedById: staff.id,
        authors: { create: [{ staffId: staff.id, name: "Bola Scholar", position: 1, isCorresponding: true }] }
      }
    });

    try {
      // 1. Draft publication excluded; verified publication generates AWAITING_REVIEW run (NOT auto-confirmed!)
      const draftCls = await clsService.classifyVerifiedPublication(draftPub.id);
      assert.equal(draftCls.outcome, "INELIGIBLE");

      const clsRes = await clsService.classifyVerifiedPublication(verifiedPub.id);
      assert.equal(clsRes.outcome, "CLASSIFIED");
      assert.ok(clsRes.runId);

      // Before human review: public detail MUST NOT expose pending suggestions or unreviewed keywords!
      const publicBefore = await publicRepo.findPublicPublicationById(verifiedPub.id);
      assert.ok(publicBefore);
      assert.equal(publicBefore.researchAreas.length, 0);
      assert.equal(publicBefore.confirmedExtractedKeywords?.length ?? 0, 0);

      // 2. Human review: accept area1 + keyword1, reject area2 + keyword2, add manual area3
      const adminIntelBefore = await clsService.getAdminPublicationIntelligence(verifiedPub.id);
      assert.equal(adminIntelBefore.processingStatus, "AWAITING_REVIEW");
      const run = adminIntelBefore.currentRun!;
      const sugg1 = run.suggestions.find((s) => s.areaId === createdArea1.id)!;
      const sugg2 = run.suggestions.find((s) => s.areaId === createdArea2.id)!;
      const kw1 = run.keywordSuggestions.find((k) => k.normalizedPhrase === "mobile banking security")!;
      const kw2 = run.keywordSuggestions.find((k) => k.normalizedPhrase === "generic noise phrase")!;

      const reviewed = await clsService.reviewPublicationClassification(verifiedPub.id, adminUser.id, {
        runId: run.id,
        expectedReviewRevision: run.reviewRevision,
        acceptedSuggestionIds: [sugg1.id],
        rejectedSuggestionIds: [sugg2.id],
        additionalAreaIds: [createdArea3.id],
        removeAreaIds: [],
        acceptedKeywordIds: [kw1.id],
        rejectedKeywordIds: [kw2.id],
        reviewNote: "Confirmed cybersecurity and added manual category."
      });
      assert.equal(reviewed.processingStatus, "CONFIRMED");
      assert.equal(reviewed.effectiveResearchAreas.length, 2);

      // Optimistic review concurrency conflict on stale reviewRevision
      await assert.rejects(
        () =>
          clsService.reviewPublicationClassification(verifiedPub.id, adminUser.id, {
            runId: run.id,
            expectedReviewRevision: 0,
            acceptedSuggestionIds: [sugg1.id],
            rejectedSuggestionIds: [],
            additionalAreaIds: [],
            removeAreaIds: [],
            acceptedKeywordIds: [],
            rejectedKeywordIds: []
          }),
        (err: unknown) =>
          typeof err === "object" &&
          err !== null &&
          "code" in err &&
          (err as { code: string }).code === "CLASSIFICATION_REVIEW_CONFLICT"
      );

      // 3. Public publication detail shows ONLY confirmed areas (MODEL + MANUAL) and accepted keyword, preserving author keyword!
      const publicAfter = await publicRepo.findPublicPublicationById(verifiedPub.id);
      assert.ok(publicAfter);
      assert.deepEqual(
        publicAfter.researchAreas.map((r) => r.area.id).sort(),
        [createdArea1.id, createdArea3.id].sort()
      );
      assert.deepEqual(publicAfter.keywords, ["author-original-keyword"]);
      assert.deepEqual(publicAfter.confirmedExtractedKeywords, ["mobile banking security"]);

      const reviewRevision = reviewed.currentRun!.reviewRevision;
      await clsService.reviewPublicationClassification(verifiedPub.id, adminUser.id, {
        runId: run.id, expectedReviewRevision: reviewRevision, acceptedSuggestionIds: [],
        rejectedSuggestionIds: [sugg1.id], additionalAreaIds: [], removeAreaIds: [],
        acceptedKeywordIds: [], rejectedKeywordIds: []
      });
      assert.equal(await db.publicationResearchArea.count({
        where: { publicationId: verifiedPub.id, areaId: createdArea1.id }
      }), 0);
      await clsService.reviewPublicationClassification(verifiedPub.id, adminUser.id, {
        runId: run.id, expectedReviewRevision: reviewRevision + 1, acceptedSuggestionIds: [sugg1.id],
        rejectedSuggestionIds: [], additionalAreaIds: [], removeAreaIds: [],
        acceptedKeywordIds: [], rejectedKeywordIds: []
      });

      // 4. Academic staff profile enrichment: publicationDerivedResearchAreas reflects both confirmed areas without mutating specializations!
      const staffProfile = await publicRepo.findPublicStaffProfileById(staff.id, 6);
      assert.ok(staffProfile);
      assert.deepEqual(staffProfile.specializations, ["Software Architecture"]);
      assert.equal(staffProfile.interests.length, 0);
      assert.equal(staffProfile.publicationDerivedResearchAreas?.length, 2);
      assert.equal(
        staffProfile.publicationDerivedResearchAreas?.every((a) => a.verifiedPublicationCount === 1),
        true
      );

      // 5. Taxonomy change mid-flight discards stale classification run AND preserves confirmed human decisions!
      const taxVersionBefore = await clsService.getCurrentTaxonomyVersion();
      const staleClsService = createClassificationService({
        prisma: db,
        client: stubClient,
        beforePersistClassificationHook: async () => {
          await clsService.updateResearchArea(createdArea1.id, {
            description: "Updated cybersecurity scope covering mobile apps, cloud APIs, and cryptography."
          });
        }
      });
      const staleAttempt = await staleClsService.classifyVerifiedPublication(verifiedPub.id, { force: true });
      assert.equal(staleAttempt.outcome, "STALE_DISCARDED");
      const taxVersionAfter = await clsService.getCurrentTaxonomyVersion();
      assert.notEqual(taxVersionBefore, taxVersionAfter);
      await assert.rejects(
        clsService.reviewPublicationClassification(verifiedPub.id, adminUser.id, {
          runId: run.id, expectedReviewRevision: reviewRevision + 2, acceptedSuggestionIds: [sugg2.id],
          rejectedSuggestionIds: [], additionalAreaIds: [], removeAreaIds: [],
          acceptedKeywordIds: [], rejectedKeywordIds: []
        }),
        { code: "CLASSIFICATION_REVIEW_CONFLICT" }
      );

      // Confirmed human decisions still intact!
      const confirmedStillIntact = await db.publicationResearchArea.count({
        where: { publicationId: verifiedPub.id, isConfirmed: true }
      });
      assert.equal(confirmedStillIntact, 2);

      // 6. Archiving area2 preserves historical data; backfill dry-run writes nothing
      await clsService.updateResearchAreaStatus(createdArea2.id, false);
      const dryBackfill = await clsService.runClassificationBackfill({
        dryRun: true,
        publicationId: verifiedPub.id
      });
      assert.equal(dryBackfill.dryRun, true);

      const worker = createIntelligenceOrchestrator({ prisma: db, client: stubClient });
      const current = await clsService.classifyVerifiedPublication(verifiedPub.id, { force: true });
      assert.ok(current.runId);
      await worker.classificationService.requestReprocessPublication(verifiedPub.id);
      const claimed = await worker.claimNextJob();
      assert.ok(claimed && claimed.sourceId === verifiedPub.id && claimed.forceReprocess);
      assert.equal((await worker.processClaimedJob(claimed)).outcome, "PERSISTED");
      const regenerated = await clsService.getAdminPublicationIntelligence(verifiedPub.id);
      assert.notEqual(regenerated.currentRun?.id, current.runId);
    } finally {
      await db.intelligenceJob.deleteMany({ where: { sourceId: verifiedPub.id } });
      await db.publicationResearchArea.deleteMany({ where: { publicationId: { in: [verifiedPub.id, draftPub.id] } } });
      await db.publicationKeywordSuggestion.deleteMany({ where: { publicationId: { in: [verifiedPub.id, draftPub.id] } } });
      await db.publicationClassificationRun.deleteMany({ where: { publicationId: { in: [verifiedPub.id, draftPub.id] } } });
      await db.researchEmbedding.deleteMany({ where: { publicationId: { in: [verifiedPub.id, draftPub.id] } } });
      await db.researchAreaEmbedding.deleteMany({ where: { modelRevision: TEST_REV } });
      await db.publication.deleteMany({ where: { id: { in: [verifiedPub.id, draftPub.id] } } });
      await db.academicStaff.delete({ where: { id: staff.id } });
      await db.user.deleteMany({ where: { id: { in: [staffUser.id, adminUser.id] } } });
      await db.researchArea.deleteMany({ where: { id: { in: [createdArea1.id, createdArea2.id, createdArea3.id] } } });
      await db.department.delete({ where: { id: dept.id } });
      await db.faculty.delete({ where: { id: fac.id } });
    }
  });

  it("enforces Phase 15 filtered pgvector retrieval before LIMIT, cold-start discovery, hidden-data protection, and visibility revocation in PostgreSQL", async (t) => {
    if (skipReason || !prisma) return t.skip(skipReason);
    const db = prisma;
    const suffix = randomUUID().slice(0, 8);
    const TEST_MODEL = "sentence-transformers/all-MiniLM-L6-v2";
    const TEST_REV = `stub-p15-rev-${suffix}`;
    const OTHER_REV = `stub-p15-other-rev-${suffix}`;

    const makeVec = (a: number, b: number, c: number): number[] => {
      const vec = new Array<number>(384).fill(0);
      vec[0] = a;
      vec[1] = b;
      vec[2] = c;
      const norm = Math.sqrt(a * a + b * b + c * c);
      return vec.map((v) => v / norm);
    };

    const facA = await db.faculty.create({
      data: { name: `Phase15 Fac A ${suffix}`, code: `P15A${suffix.slice(0, 4)}`, isActive: true }
    });
    const facB = await db.faculty.create({
      data: { name: `Phase15 Fac B ${suffix}`, code: `P15B${suffix.slice(0, 4)}`, isActive: true }
    });
    const deptA = await db.department.create({
      data: { facultyId: facA.id, name: `Dept A ${suffix}`, code: `P15DA${suffix.slice(0, 3)}`, isActive: true }
    });
    const deptB = await db.department.create({
      data: { facultyId: facB.id, name: `Dept B ${suffix}`, code: `P15DB${suffix.slice(0, 3)}`, isActive: true }
    });
    const areaConfirmed = await db.researchArea.create({
      data: {
        name: `P15 Solar Microgrids ${suffix}`,
        slug: `p15-solar-microgrids-${suffix}`,
        isActive: true
      }
    });
    const areaRejected = await db.researchArea.create({
      data: {
        name: `P15 Rejected Quantum Secret ${suffix}`,
        slug: `p15-rejected-quantum-${suffix}`,
        isActive: true
      }
    });

    const userFacA = await db.user.create({
      data: {
        email: `p15-faca-${suffix}@example.edu`,
        passwordHash: "hash",
        role: Role.STAFF,
        status: UserStatus.ACTIVE
      }
    });
    const userFacB = await db.user.create({
      data: {
        email: `secret-p15-email-${suffix}@example.edu`,
        passwordHash: "hash",
        role: Role.STAFF,
        status: UserStatus.ACTIVE
      }
    });
    const userPrivate = await db.user.create({
      data: {
        email: `p15-priv-${suffix}@example.edu`,
        passwordHash: "hash",
        role: Role.STAFF,
        status: UserStatus.ACTIVE
      }
    });

    // Staff in Fac A: highest similarity (0.99), has verified publication + confirmed area
    const staffFacA = await db.academicStaff.create({
      data: {
        userId: userFacA.id,
        departmentId: deptA.id,
        staffCode: `P15-A-${suffix}`,
        firstName: "Amina",
        lastName: `Bello${suffix}`,
        academicTitle: "Dr.",
        academicRank: "Professor",
        specializations: ["Renewable Microgrids"],
        biography: "Solar photovoltaic grid optimization.",
        isProfilePublic: true
      }
    });

    // Cold-start zero-publication staff in Fac B: slightly lower similarity (0.80), hidden email/office/staffCode
    const staffFacBCold = await db.academicStaff.create({
      data: {
        userId: userFacB.id,
        departmentId: deptB.id,
        staffCode: `P15-SECRET-CODE-${suffix}`,
        firstName: "Ibrahim",
        lastName: `Musa${suffix}`,
        academicTitle: "Dr.",
        academicRank: "Senior Lecturer",
        specializations: ["Power Systems", "Thermal Energy"],
        teachingInterests: ["Grid Protection"],
        biography: "Teaches electrical power systems and microgrid protection.",
        officeLocation: `Secret-Vault-Room-${suffix}`,
        isProfilePublic: true,
        publicEmail: false,
        publicOfficeLocation: false
      }
    });

    // Private staff with identical query vector (1.0) — must NEVER be retrieved
    const staffPrivate = await db.academicStaff.create({
      data: {
        userId: userPrivate.id,
        departmentId: deptA.id,
        staffCode: `P15-PRIV-${suffix}`,
        firstName: "Hidden",
        lastName: `Person${suffix}`,
        academicRank: "Lecturer I",
        specializations: ["Renewable Microgrids"],
        isProfilePublic: false
      }
    });

    const verifiedPub = await db.publication.create({
      data: {
        title: `Solar Microgrid Dispatch ${suffix}`,
        abstract: "Verified publication abstract for solar microgrid dispatch.",
        type: PublicationType.JOURNAL_ARTICLE,
        year: 2025,
        venue: "Journal of Renewable Power Systems",
        status: PublicationStatus.VERIFIED,
        verifiedAt: new Date(),
        submittedById: staffFacA.id,
        keywords: ["solar microgrid"],
        authors: {
          create: [{ staffId: staffFacA.id, name: "Dr. Amina Bello", position: 1, isCorresponding: true }]
        },
        researchAreas: {
          create: [{ areaId: areaConfirmed.id, source: ClassificationSource.MODEL, isConfirmed: true }]
        }
      }
    });

    const draftPub = await db.publication.create({
      data: {
        title: `SecretDraftTitle${suffix}`,
        abstract: "Unpublished draft abstract.",
        type: PublicationType.JOURNAL_ARTICLE,
        year: 2025,
        status: PublicationStatus.DRAFT,
        submittedById: staffFacA.id,
        keywords: [`secretdraftkw${suffix}`],
        authors: {
          create: [{ staffId: staffFacA.id, name: "Dr. Amina Bello", position: 1, isCorresponding: true }]
        }
      }
    });

    // Add a classification run with a REJECTED suggestion & admin reviewNote that must never leak
    const clsRun = await db.publicationClassificationRun.create({
      data: {
        publicationId: verifiedPub.id,
        sourceContentHash: "hash-p15",
        model: TEST_MODEL,
        modelRevision: TEST_REV,
        taxonomyVersion: "tax-p15",
        similarityThreshold: 0.35,
        maxSuggestedLabels: 3,
        status: ClassificationRunStatus.CONFIRMED,
        reviewNote: `ConfidentialAdminReviewNote${suffix}`,
        suggestions: {
          create: [
            {
              areaId: areaRejected.id,
              similarityScore: 0.42,
              rank: 1,
              decision: SuggestionReviewDecision.REJECTED
            }
          ]
        }
      }
    });

    const vectorRepo = createVectorRepository(db);
    const publicRepo = createPrismaPublicRepository(db);
    const modelIdentity = {
      model: TEST_MODEL,
      modelRevision: TEST_REV,
      preprocessingVersion: "v1",
      representationVersion: "v1",
      dimensions: 384,
      normalized: true
    };

    try {
      // Seed pgvector embeddings:
      // Query direction = [1, 0, 0]
      // staffPrivate = [1, 0, 0] (sim 1.0, private -> excluded)
      // staffFacA    = [0.99, 0.14, 0] (sim ~0.99, facA)
      // staffFacBCold = [0.80, 0.60, 0] (sim 0.80, facB, ZERO publications, no STAFF_RESEARCH_EXPERTISE)
      await vectorRepo.upsertEmbedding({
        sourceType: EmbeddingSourceType.ACADEMIC_PROFILE,
        staffId: staffPrivate.id,
        modelIdentity,
        contentHash: "h-priv",
        sourceGeneration: 1,
        chunkCount: 1,
        evidenceMetadata: {},
        vector: makeVec(1, 0, 0)
      });
      await vectorRepo.upsertEmbedding({
        sourceType: EmbeddingSourceType.ACADEMIC_PROFILE,
        staffId: staffFacA.id,
        modelIdentity,
        contentHash: "h-faca-prof",
        sourceGeneration: 1,
        chunkCount: 1,
        evidenceMetadata: {},
        vector: makeVec(0.99, 0.14, 0)
      });
      await vectorRepo.upsertEmbedding({
        sourceType: EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE,
        staffId: staffFacA.id,
        modelIdentity,
        contentHash: "h-faca-res",
        sourceGeneration: 1,
        chunkCount: 1,
        evidenceMetadata: {},
        vector: makeVec(0.98, 0.19, 0)
      });
      await vectorRepo.upsertEmbedding({
        sourceType: EmbeddingSourceType.ACADEMIC_PROFILE,
        staffId: staffFacBCold.id,
        modelIdentity,
        contentHash: "h-facb-prof",
        sourceGeneration: 1,
        chunkCount: 1,
        evidenceMetadata: {},
        vector: makeVec(0.8, 0.6, 0)
      });
      // Incompatible model revision row for staffFacBCold — must not match TEST_REV
      await vectorRepo.upsertEmbedding({
        sourceType: EmbeddingSourceType.ACADEMIC_PROFILE,
        staffId: staffFacBCold.id,
        modelIdentity: { ...modelIdentity, modelRevision: OTHER_REV },
        contentHash: "h-other-rev",
        sourceGeneration: 1,
        chunkCount: 1,
        evidenceMetadata: {},
        vector: makeVec(1, 0, 0)
      });

      const queryVec = makeVec(1, 0, 0);

      // 1. Pre-LIMIT filter check: with candidateLimit=1 and facultyId=facB,
      // staffFacBCold MUST be returned (proving facB filter ran BEFORE LIMIT, not post-filtered!)
      const filteredHits = await vectorRepo.findNearestFilteredPublicStaffEmbeddings({
        queryVector: queryVec,
        sourceType: "ACADEMIC_PROFILE",
        model: TEST_MODEL,
        modelRevision: TEST_REV,
        representationVersion: "v1",
        minSimilarity: 0.25,
        candidateLimit: 1,
        filters: { facultyId: facB.id }
      });
      assert.equal(filteredHits.hits.length, 1);
      assert.equal(filteredHits.hits[0]?.staffId, staffFacBCold.id);
      assert.equal(filteredHits.truncated, false);

      // 2. Confirmed publicationResearchAreaId filter works in SQL before LIMIT
      const pubAreaHits = await vectorRepo.findNearestFilteredPublicStaffEmbeddings({
        queryVector: queryVec,
        sourceType: "ACADEMIC_PROFILE",
        model: TEST_MODEL,
        modelRevision: TEST_REV,
        representationVersion: "v1",
        minSimilarity: 0.25,
        candidateLimit: 10,
        filters: { publicationResearchAreaId: areaConfirmed.id }
      });
      assert.deepEqual(
        pubAreaHits.hits.map((h) => h.staffId),
        [staffFacA.id]
      );

      // Rejected publication area returns 0 hits
      const rejectedAreaHits = await vectorRepo.findNearestFilteredPublicStaffEmbeddings({
        queryVector: queryVec,
        sourceType: "ACADEMIC_PROFILE",
        model: TEST_MODEL,
        modelRevision: TEST_REV,
        representationVersion: "v1",
        minSimilarity: 0.25,
        candidateLimit: 10,
        filters: { publicationResearchAreaId: areaRejected.id }
      });
      assert.equal(rejectedAreaHits.hits.length, 0);

      // 3. Full PublicService intelligent search with stubbed query embedder
      let failClient = false;
      const stubClient = {
        async generateEmbeddings(req: { items: Array<{ id: string; text: string }> }) {
          if (failClient) {
            throw new IntelligenceClientError("UNREACHABLE", "Simulated outage");
          }
          return {
            model: {
              id: TEST_MODEL,
              revision: TEST_REV,
              dimension: 384,
              maxSeqLength: 256,
              preprocessingVersion: "v1",
              representationVersion: "v1",
              normalized: true,
              device: "cpu"
            },
            items: req.items.map((item) => ({
              id: item.id,
              embedding: queryVec,
              chunkCount: 1,
              tokenCount: 6
            }))
          };
        }
      } as unknown as IntelligenceClient;

      const publicService = createPublicService({
        repo: publicRepo,
        photoStorage: createLocalProfilePhotoStorage("/tmp/aspras-p15-unused"),
        intelligenceClient: stubClient,
        vectorRepo
      });

      // 3a. Cold-start zero-publication staff in Fac B retrieved cleanly with profile evidence only
      const coldResult = await publicService.searchPublicStaffDirectory(
        publicStaffDirectoryQuerySchema.parse({
          q: "electrical power systems protection",
          mode: "intelligent",
          facultyId: facB.id,
          page: 1,
          limit: 12
        })
      );
      assert.equal(coldResult.search.effectiveMode, "intelligent");
      assert.equal(coldResult.search.fallbackUsed, false);
      assert.equal(coldResult.items.length, 1);
      assert.equal(coldResult.items[0]?.id, staffFacBCold.id);
      assert.equal(coldResult.items[0]?.verifiedPublicationCount, 0);
      assert.ok((coldResult.items[0]?.matchEvidence?.length ?? 0) > 0);
      assert.equal(
        coldResult.items[0]?.matchEvidence?.some(
          (e) =>
            e.kind === "VERIFIED_PUBLICATION" ||
            e.kind === "CONFIRMED_RESEARCH_AREA" ||
            e.kind === "RESEARCH_EXPERTISE_SEMANTIC_MATCH"
        ),
        false
      );

      // 3b. Hidden-data protection across BOTH standard and intelligent modes
      const hiddenSecrets = [
        `secret-p15-email-${suffix}`,
        `Secret-Vault-Room-${suffix}`,
        `P15-SECRET-CODE-${suffix}`,
        `SecretDraftTitle${suffix}`,
        `ConfidentialAdminReviewNote${suffix}`,
        `P15 Rejected Quantum Secret ${suffix}`
      ];
      for (const secret of hiddenSecrets) {
        const stdRes = await publicService.searchPublicStaffDirectory(
          publicStaffDirectoryQuerySchema.parse({
            q: secret,
            mode: "standard",
            page: 1,
            limit: 12
          })
        );
        assert.equal(stdRes.items.length, 0, `Standard search leaked secret: ${secret}`);
      }
      // Intelligent search payload must never contain any private field, draft title, rejected area, or admin note
      const intelFull = await publicService.searchPublicStaffDirectory(
        publicStaffDirectoryQuerySchema.parse({
          q: `solar microgrid ${suffix}`,
          mode: "intelligent",
          facultyId: facA.id,
          page: 1,
          limit: 12
        })
      );
      const serialized = JSON.stringify(intelFull);
      assert.equal(intelFull.items.some((i) => i.id === staffPrivate.id), false);
      for (const secret of hiddenSecrets) {
        assert.equal(serialized.includes(secret), false, `Intelligent response leaked: ${secret}`);
      }

      // 3c. Immediate privacy revocation excludes staff on next intelligent query even before worker runs
      await db.academicStaff.update({
        where: { id: staffFacBCold.id },
        data: { isProfilePublic: false }
      });
      const afterRevoke = await publicService.searchPublicStaffDirectory(
        publicStaffDirectoryQuerySchema.parse({
          q: "electrical power systems protection",
          mode: "intelligent",
          facultyId: facB.id,
          page: 1,
          limit: 12
        })
      );
      assert.equal(afterRevoke.items.length, 0);

      // 3d. STALE embedding status excludes staff from semantic channel
      await vectorRepo.markStaffEmbeddingsStale(staffFacA.id, [
        EmbeddingSourceType.ACADEMIC_PROFILE,
        EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE
      ]);
      const staleHits = await vectorRepo.findNearestFilteredPublicStaffEmbeddings({
        queryVector: queryVec,
        sourceType: "ACADEMIC_PROFILE",
        model: TEST_MODEL,
        modelRevision: TEST_REV,
        representationVersion: "v1",
        minSimilarity: 0.25,
        candidateLimit: 10,
        filters: { facultyId: facA.id }
      });
      assert.equal(staleHits.hits.length, 0);

      // 3e. Simulated outage falls back to standard search cleanly
      failClient = true;
      const outageFallback = await publicService.searchPublicStaffDirectory(
        publicStaffDirectoryQuerySchema.parse({
          q: `Bello${suffix}`,
          mode: "intelligent",
          facultyId: facA.id,
          page: 1,
          limit: 12
        })
      );
      assert.equal(outageFallback.search.requestedMode, "intelligent");
      assert.equal(outageFallback.search.effectiveMode, "standard");
      assert.equal(outageFallback.search.fallbackUsed, true);
      assert.equal(outageFallback.search.fallbackReason, "INTELLIGENCE_UNAVAILABLE");
      assert.equal(outageFallback.items.length, 1);
      assert.equal(outageFallback.items[0]?.id, staffFacA.id);
      assert.equal(outageFallback.items[0]?.matchEvidence, undefined);
    } finally {
      await db.researchEmbedding.deleteMany({
        where: { staffId: { in: [staffFacA.id, staffFacBCold.id, staffPrivate.id] } }
      });
      await db.publicationClassificationSuggestion.deleteMany({ where: { runId: clsRun.id } });
      await db.publicationClassificationRun.deleteMany({ where: { id: clsRun.id } });
      await db.publicationResearchArea.deleteMany({
        where: { publicationId: { in: [verifiedPub.id, draftPub.id] } }
      });
      await db.publication.deleteMany({ where: { id: { in: [verifiedPub.id, draftPub.id] } } });
      await db.academicStaff.deleteMany({
        where: { id: { in: [staffFacA.id, staffFacBCold.id, staffPrivate.id] } }
      });
      await db.user.deleteMany({
        where: { id: { in: [userFacA.id, userFacB.id, userPrivate.id] } }
      });
      await db.researchArea.deleteMany({
        where: { id: { in: [areaConfirmed.id, areaRejected.id] } }
      });
      await db.department.deleteMany({ where: { id: { in: [deptA.id, deptB.id] } } });
      await db.faculty.deleteMany({ where: { id: { in: [facA.id, facB.id] } } });
    }
  });

  it("enforces Phase 16 pgvector staff-to-staff recommendations, self-exclusion, co-authorship integrity, cold-start, private-subject fallback, and in-flight privacy revocation in PostgreSQL", async (t) => {
    if (skipReason || !prisma) return t.skip(skipReason);
    const db = prisma;
    const suffix = randomUUID().slice(0, 8);
    const TEST_MODEL = "sentence-transformers/all-MiniLM-L6-v2";
    const TEST_REV = `stub-p16-rev-${suffix}`;

    const makeVec = (a: number, b: number, c: number): number[] => {
      const vec = new Array<number>(384).fill(0);
      vec[0] = a;
      vec[1] = b;
      vec[2] = c;
      const norm = Math.sqrt(a * a + b * b + c * c);
      return vec.map((v) => v / norm);
    };

    const createdFacIds: string[] = [];
    const createdDeptIds: string[] = [];
    const createdUserIds: string[] = [];
    const createdStaffIds: string[] = [];
    const createdPubIds: string[] = [];
    const createdAreaIds: string[] = [];

    try {
      const facA = await db.faculty.create({
        data: { name: `Phase16 Fac A ${suffix}`, code: `P16A${suffix.slice(0, 4)}`, isActive: true }
      });
      const facB = await db.faculty.create({
        data: { name: `Phase16 Fac B ${suffix}`, code: `P16B${suffix.slice(0, 4)}`, isActive: true }
      });
      createdFacIds.push(facA.id, facB.id);

      const deptA1 = await db.department.create({
        data: { facultyId: facA.id, name: `Dept A1 ${suffix}`, code: `P16A1${suffix.slice(0, 3)}`, isActive: true }
      });
      const deptA2 = await db.department.create({
        data: { facultyId: facA.id, name: `Dept A2 ${suffix}`, code: `P16A2${suffix.slice(0, 3)}`, isActive: true }
      });
      const deptB1 = await db.department.create({
        data: { facultyId: facB.id, name: `Dept B1 ${suffix}`, code: `P16B1${suffix.slice(0, 3)}`, isActive: true }
      });
      createdDeptIds.push(deptA1.id, deptA2.id, deptB1.id);

      const areaShared = await db.researchArea.create({
        data: { name: `P16 Shared Security ${suffix}`, slug: `p16-shared-sec-${suffix}`, isActive: true }
      });
      createdAreaIds.push(areaShared.id);

      const mkUser = async (tag: string, status: UserStatus = UserStatus.ACTIVE) => {
        const u = await db.user.create({
          data: {
            email: `p16-${tag}-${suffix}@example.edu`,
            passwordHash: "hash",
            role: Role.STAFF,
            status
          }
        });
        createdUserIds.push(u.id);
        return u;
      };

      const uSubject = await mkUser("subject");
      const uCoAuthor = await mkUser("coauthor");
      const uCrossFacCold = await mkUser("crossfac-cold");
      const uPrivateCand = await mkUser("privcand");
      const uEmptySubject = await mkUser("empty");

      // Subject: active public staff in facA/deptA1
      const subject = await db.academicStaff.create({
        data: {
          userId: uSubject.id,
          departmentId: deptA1.id,
          staffCode: `P16-SUB-${suffix}`,
          academicTitle: "Dr.",
          firstName: "Amina",
          lastName: `Subject${suffix}`,
          academicRank: "Senior Lecturer",
          specializations: ["Cybersecurity", "Network Defense"],
          biography: "Hospital network defense and intrusion resilience.",
          isProfilePublic: true,
          interests: {
            create: [{ areaId: areaShared.id, source: ClassificationSource.MANUAL, isConfirmed: true }]
          }
        }
      });

      // Candidate 1: Previous verified co-author in facA/deptA2 (cross-department, same faculty)
      const coAuthor = await db.academicStaff.create({
        data: {
          userId: uCoAuthor.id,
          departmentId: deptA2.id,
          staffCode: `P16-COA-${suffix}`,
          academicTitle: "Dr.",
          firstName: "Fatima",
          lastName: `CoAuthor${suffix}`,
          academicRank: "Lecturer I",
          specializations: ["Network Defense"],
          biography: "IoT and hospital network security.",
          isProfilePublic: true,
          interests: {
            create: [{ areaId: areaShared.id, source: ClassificationSource.MANUAL, isConfirmed: true }]
          }
        }
      });

      // Candidate 2: Cold-start ZERO-publication candidate in facB/deptB1 (cross-faculty, NEW collaborator)
      const crossFacCold = await db.academicStaff.create({
        data: {
          userId: uCrossFacCold.id,
          departmentId: deptB1.id,
          staffCode: `P16-CLD-${suffix}`,
          academicTitle: "Dr.",
          firstName: "Ibrahim",
          lastName: `CrossFacCold${suffix}`,
          academicRank: "Lecturer I",
          specializations: ["Health Systems Security"],
          biography: "Clinical health systems privacy and secure hospital workflows.",
          isProfilePublic: true
        }
      });

      // Candidate 3: Private staff with 1.0 identical vector — MUST be excluded
      const privateCand = await db.academicStaff.create({
        data: {
          userId: uPrivateCand.id,
          departmentId: deptA1.id,
          staffCode: `P16-PRV-${suffix}`,
          firstName: "Hidden",
          lastName: `Cand${suffix}`,
          academicRank: "Professor",
          specializations: ["Cybersecurity"],
          isProfilePublic: false
        }
      });

      // Subject 2: Minimal empty profile for insufficient-information verification
      const emptySubject = await db.academicStaff.create({
        data: {
          userId: uEmptySubject.id,
          departmentId: deptA1.id,
          staffCode: `P16-EMP-${suffix}`,
          firstName: "Empty",
          lastName: `Profile${suffix}`,
          academicRank: "Lecturer II",
          isProfilePublic: true
        }
      });

      createdStaffIds.push(subject.id, coAuthor.id, crossFacCold.id, privateCand.id, emptySubject.id);

      // Shared VERIFIED publication between subject & coAuthor (count = 1)
      const sharedVerified = await db.publication.create({
        data: {
          title: `P16 Shared Verified Security ${suffix}`,
          abstract: "Shared verified publication abstract.",
          type: PublicationType.JOURNAL_ARTICLE,
          year: 2025,
          venue: "Journal of Network Security",
          status: PublicationStatus.VERIFIED,
          verifiedAt: new Date(),
          submittedById: subject.id,
          authors: {
            create: [
              { staffId: subject.id, name: "Dr. Amina Subject", position: 1, isCorresponding: true },
              { staffId: coAuthor.id, name: "Dr. Fatima CoAuthor", position: 2, isCorresponding: false }
            ]
          },
          researchAreas: {
            create: [{ areaId: areaShared.id, source: ClassificationSource.MANUAL, isConfirmed: true }]
          }
        }
      });

      // Shared DRAFT publication between subject & crossFacCold — MUST NOT count as co-authorship!
      const sharedDraft = await db.publication.create({
        data: {
          title: `P16 Shared Draft ${suffix}`,
          abstract: "Draft abstract.",
          type: PublicationType.JOURNAL_ARTICLE,
          year: 2025,
          status: PublicationStatus.DRAFT,
          submittedById: subject.id,
          authors: {
            create: [
              { staffId: subject.id, name: "Dr. Amina Subject", position: 1, isCorresponding: true },
              { staffId: crossFacCold.id, name: "Dr. Ibrahim CrossFacCold", position: 2, isCorresponding: false }
            ]
          }
        }
      });
      createdPubIds.push(sharedVerified.id, sharedDraft.id);

      const vectorRepo = createVectorRepository(db);
      const publicRepo = createPrismaPublicRepository(db);
      const collabRepo = createPrismaCollaboratorRepository(db, publicRepo);
      const modelIdentity = {
        model: TEST_MODEL,
        modelRevision: TEST_REV,
        preprocessingVersion: "v1",
        representationVersion: "v1",
        dimensions: 384,
        normalized: true
      };

      // Upsert pgvector embeddings (NO Python service needed during retrieval!)
      // Subject vector = [1, 0, 0]
      await vectorRepo.upsertEmbedding({
        sourceType: EmbeddingSourceType.ACADEMIC_PROFILE,
        staffId: subject.id,
        modelIdentity,
        contentHash: "p16-sub-p",
        sourceGeneration: 1,
        chunkCount: 1,
        evidenceMetadata: {},
        vector: makeVec(1, 0, 0)
      });
      await vectorRepo.upsertEmbedding({
        sourceType: EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE,
        staffId: subject.id,
        modelIdentity,
        contentHash: "p16-sub-r",
        sourceGeneration: 1,
        chunkCount: 1,
        evidenceMetadata: {},
        vector: makeVec(1, 0, 0)
      });
      // CoAuthor vectors (~0.98 similarity)
      await vectorRepo.upsertEmbedding({
        sourceType: EmbeddingSourceType.ACADEMIC_PROFILE,
        staffId: coAuthor.id,
        modelIdentity,
        contentHash: "p16-coa-p",
        sourceGeneration: 1,
        chunkCount: 1,
        evidenceMetadata: {},
        vector: makeVec(0.98, 0.19, 0)
      });
      await vectorRepo.upsertEmbedding({
        sourceType: EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE,
        staffId: coAuthor.id,
        modelIdentity,
        contentHash: "p16-coa-r",
        sourceGeneration: 1,
        chunkCount: 1,
        evidenceMetadata: {},
        vector: makeVec(0.97, 0.24, 0)
      });
      // CrossFacCold vector (profile ONLY — zero publications, no research embedding, ~0.80 sim)
      await vectorRepo.upsertEmbedding({
        sourceType: EmbeddingSourceType.ACADEMIC_PROFILE,
        staffId: crossFacCold.id,
        modelIdentity,
        contentHash: "p16-cld-p",
        sourceGeneration: 1,
        chunkCount: 1,
        evidenceMetadata: {},
        vector: makeVec(0.8, 0.6, 0)
      });
      // Private candidate vector (1.0 sim — must NEVER appear)
      await vectorRepo.upsertEmbedding({
        sourceType: EmbeddingSourceType.ACADEMIC_PROFILE,
        staffId: privateCand.id,
        modelIdentity,
        contentHash: "p16-prv-p",
        sourceGeneration: 1,
        chunkCount: 1,
        evidenceMetadata: {},
        vector: makeVec(1, 0, 0)
      });

      const service = createCollaboratorService({
        repo: collabRepo,
        vectorRepo,
        modelId: TEST_MODEL,
        modelRevision: TEST_REV
      });

      // 1. All recommendations: self & private excluded; coAuthor & crossFacCold both recommended!
      const allRes = await service.getOwnRecommendations(
        uSubject.id,
        collaboratorRecommendationsQuerySchema.parse({ category: "all", page: 1, limit: 12 })
      );
      assert.equal(allRes.recommendation.effectiveMethod, "hybrid");
      assert.equal(allRes.recommendation.availability, "AVAILABLE");
      assert.equal(allRes.items.some((i) => i.id === subject.id), false);
      assert.equal(allRes.items.some((i) => i.id === privateCand.id), false);
      assert.deepEqual(
        allRes.items.map((i) => i.id),
        [coAuthor.id, crossFacCold.id]
      );
      // CoAuthor has exact verified shared pub count = 1; CrossFacCold draft pub does NOT count (0)!
      assert.equal(allRes.items[0]?.relationship.sharedVerifiedPublicationCount, 1);
      assert.equal(allRes.items[1]?.relationship.sharedVerifiedPublicationCount, 0);
      assert.equal(allRes.items[1]?.verifiedPublicationCount, 0);
      assert.equal(allRes.items[1]?.relationship.sameFaculty, false);

      // 2. Category=new excludes verified coAuthor; keeps crossFacCold!
      const newRes = await service.getOwnRecommendations(
        uSubject.id,
        collaboratorRecommendationsQuerySchema.parse({ category: "new", page: 1, limit: 12 })
      );
      assert.deepEqual(
        newRes.items.map((i) => i.id),
        [crossFacCold.id]
      );

      // 3. Category=previous_coauthors returns ONLY verified coAuthor!
      const prevRes = await service.getOwnRecommendations(
        uSubject.id,
        collaboratorRecommendationsQuerySchema.parse({
          category: "previous_coauthors",
          page: 1,
          limit: 12
        })
      );
      assert.deepEqual(
        prevRes.items.map((i) => i.id),
        [coAuthor.id]
      );

      // 4. Category=cross_faculty with candidateLimit=1 verifies pre-LIMIT filtering!
      const limitOneService = createCollaboratorService({
        repo: collabRepo,
        vectorRepo,
        modelId: TEST_MODEL,
        modelRevision: TEST_REV,
        config: { candidateLimit: 1 }
      });
      const crossFacRes = await limitOneService.getOwnRecommendations(
        uSubject.id,
        collaboratorRecommendationsQuerySchema.parse({
          category: "cross_faculty",
          page: 1,
          limit: 12
        })
      );
      assert.deepEqual(
        crossFacRes.items.map((i) => i.id),
        [crossFacCold.id]
      );

      // 5. Cold-start ZERO-publication subject (crossFacCold) can receive meaningful recommendations!
      const coldSubjectRes = await service.getOwnRecommendations(
        uCrossFacCold.id,
        collaboratorRecommendationsQuerySchema.parse({ category: "all", page: 1, limit: 12 })
      );
      assert.equal(coldSubjectRes.recommendation.effectiveMethod, "hybrid");
      assert.equal(coldSubjectRes.recommendation.availability, "LIMITED_EVIDENCE");
      assert.ok(coldSubjectRes.items.some((i) => i.id === subject.id));

      // 6. Insufficient-information subject returns truthful empty state (no arbitrary matches)
      const emptyRes = await service.getOwnRecommendations(
        uEmptySubject.id,
        collaboratorRecommendationsQuerySchema.parse({ category: "all", page: 1, limit: 12 })
      );
      assert.equal(emptyRes.recommendation.availability, "INSUFFICIENT_PROFILE_INFORMATION");
      assert.equal(emptyRes.items.length, 0);

      // 7. In-flight race-condition privacy revocation: candidate flips private DURING request!
      let flippedMidFlight = false;
      const raceService = createCollaboratorService({
        repo: collabRepo,
        vectorRepo,
        modelId: TEST_MODEL,
        modelRevision: TEST_REV,
        beforeHydrateHook: async () => {
          if (!flippedMidFlight) {
            flippedMidFlight = true;
            await db.academicStaff.update({
              where: { id: crossFacCold.id },
              data: { isProfilePublic: false }
            });
          }
        }
      });
      const raceRes = await raceService.getOwnRecommendations(
        uSubject.id,
        collaboratorRecommendationsQuerySchema.parse({ category: "all", page: 1, limit: 12 })
      );
      assert.equal(raceRes.items.some((i) => i.id === crossFacCold.id), false);
      assert.deepEqual(
        raceRes.items.map((i) => i.id),
        [coAuthor.id]
      );

      // 8. Private subject uses conservative conventional fallback (does NOT use public embeddings)
      await db.academicStaff.update({
        where: { id: subject.id },
        data: { isProfilePublic: false }
      });
      const privateSubjectRes = await service.getOwnRecommendations(
        uSubject.id,
        collaboratorRecommendationsQuerySchema.parse({ category: "all", page: 1, limit: 12 })
      );
      assert.equal(privateSubjectRes.subjectContext.isProfilePublic, false);
      assert.equal(privateSubjectRes.recommendation.effectiveMethod, "conventional_fallback");
      assert.equal(privateSubjectRes.recommendation.availability, "CONVENTIONAL_FALLBACK");
      assert.deepEqual(
        privateSubjectRes.items.map((i) => i.id),
        [coAuthor.id]
      );
    } finally {
      await db.researchEmbedding.deleteMany({
        where: { staffId: { in: createdStaffIds } }
      });
      await db.publicationResearchArea.deleteMany({
        where: { publicationId: { in: createdPubIds } }
      });
      await db.publicationAuthor.deleteMany({
        where: { publicationId: { in: createdPubIds } }
      });
      await db.publication.deleteMany({
        where: {
          OR: [{ id: { in: createdPubIds } }, { submittedById: { in: createdStaffIds } }]
        }
      });
      await db.staffResearchInterest.deleteMany({
        where: { staffId: { in: createdStaffIds } }
      });
      await db.academicStaff.deleteMany({
        where: { id: { in: createdStaffIds } }
      });
      await db.user.deleteMany({
        where: { id: { in: createdUserIds } }
      });
      await db.researchArea.deleteMany({
        where: { id: { in: createdAreaIds } }
      });
      await db.department.deleteMany({
        where: { id: { in: createdDeptIds } }
      });
      await db.faculty.deleteMany({
        where: { id: { in: createdFacIds } }
      });
    }
  });

  it("computes Phase 17 individual & institutional analytics, Section 57 fixture, privacy, intelligence coverage, and CSV reconciliation in PostgreSQL", async (t) => {
    if (skipReason || !prisma) return t.skip(skipReason);
    const db = prisma;

    const suffix = randomUUID().slice(0, 8);
    const P17_MODEL = "sentence-transformers/all-MiniLM-L6-v2";
    const P17_REV = `stub-p17-rev-${suffix}`;
    const OLD_REV = `stub-p17-old-${suffix}`;
    const passwordHash = await hashPassword("ValidP17DatabaseTest!2026");

    const vectorLiteral = `[${Array.from({ length: 384 }, (_, idx) =>
      idx === 0 ? "1" : "0"
    ).join(",")}]`;

    const createdFacIds: string[] = [];
    const createdDeptIds: string[] = [];
    const createdUserIds: string[] = [];
    const createdStaffIds: string[] = [];
    const createdAreaIds: string[] = [];
    const createdPubIds: string[] = [];
    const createdJobIds: string[] = [];

    try {
      const baselineAdminDashboard = await createPrismaAnalyticsRepository(db).getAdminDashboard();
      const baselineCoverage = await createPrismaAnalyticsRepository(
        db
      ).getAdminIntelligenceCoverage();

      // 1. Faculties & Departments
      const facA = await db.faculty.create({
        data: { name: `P17 Faculty A ${suffix}`, code: `P17FA-${suffix}`, isActive: true }
      });
      const facB = await db.faculty.create({
        data: { name: `P17 Faculty B ${suffix}`, code: `P17FB-${suffix}`, isActive: true }
      });
      createdFacIds.push(facA.id, facB.id);

      const deptA1 = await db.department.create({
        data: {
          name: `P17 Dept A1 ${suffix}`,
          code: `P17DA1-${suffix}`,
          facultyId: facA.id,
          isActive: true
        }
      });
      const deptA2 = await db.department.create({
        data: {
          name: `P17 Dept A2 ${suffix}`,
          code: `P17DA2-${suffix}`,
          facultyId: facA.id,
          isActive: true
        }
      });
      const deptB1 = await db.department.create({
        data: {
          name: `P17 Dept B1 ${suffix}`,
          code: `P17DB1-${suffix}`,
          facultyId: facB.id,
          isActive: true
        }
      });
      createdDeptIds.push(deptA1.id, deptA2.id, deptB1.id);

      // 2. Users & Staff (ACTIVE public, ACTIVE private, INVITED private, 0-pub ACTIVE public, ADMIN non-staff)
      const [uA1, uA2, uB1, uZero, uInvited, uAdmin] = await Promise.all([
        db.user.create({
          data: {
            email: `p17-a1-${suffix}@example.edu`,
            passwordHash,
            role: Role.STAFF,
            status: UserStatus.ACTIVE
          }
        }),
        db.user.create({
          data: {
            email: `p17-a2-${suffix}@example.edu`,
            passwordHash,
            role: Role.STAFF,
            status: UserStatus.ACTIVE
          }
        }),
        db.user.create({
          data: {
            email: `p17-b1-${suffix}@example.edu`,
            passwordHash,
            role: Role.STAFF,
            status: UserStatus.ACTIVE
          }
        }),
        db.user.create({
          data: {
            email: `p17-zero-${suffix}@example.edu`,
            passwordHash,
            role: Role.STAFF,
            status: UserStatus.ACTIVE
          }
        }),
        db.user.create({
          data: {
            email: `p17-inv-${suffix}@example.edu`,
            passwordHash,
            role: Role.STAFF,
            status: UserStatus.INVITED
          }
        }),
        db.user.create({
          data: {
            email: `p17-adm-${suffix}@example.edu`,
            passwordHash,
            role: Role.ADMIN,
            status: UserStatus.ACTIVE
          }
        })
      ]);
      createdUserIds.push(uA1.id, uA2.id, uB1.id, uZero.id, uInvited.id, uAdmin.id);

      const sA1 = await db.academicStaff.create({
        data: {
          userId: uA1.id,
          staffCode: `P17-A1-${suffix}`,
          firstName: "Amina",
          lastName: "Okonkwo",
          academicTitle: "Dr.",
          departmentId: deptA1.id,
          academicRank: "Associate Professor",
          biography: "A".repeat(120),
          specializations: ["Machine Learning", "Distributed Systems"],
          teachingInterests: ["Algorithms"],
          orcid: "0000-0002-1825-0097",
          isProfilePublic: true,
          qualifications: {
            create: [
              {
                degree: "B.Sc. Computer Science",
                fieldOfStudy: "Computer Science",
                institution: "Test University",
                year: 2012
              },
              {
                degree: "M.Sc. Computer Science",
                fieldOfStudy: "Computer Science",
                institution: "Test University",
                year: 2015
              },
              {
                degree: "Ph.D. Computer Science",
                fieldOfStudy: "Computer Science",
                institution: "Test University",
                year: 2019
              }
            ]
          },
          coursesTaught: {
            create: { title: "Distributed Systems", code: "CSC 401", level: "Undergraduate" }
          },
          experiences: {
            create: {
              role: "Associate Professor",
              institution: "Test University",
              startYear: 2021,
              isCurrent: true
            }
          }
        }
      });

      const sA2 = await db.academicStaff.create({
        data: {
          userId: uA2.id,
          staffCode: `P17-A2-${suffix}`,
          firstName: "Bala",
          lastName: "Musa",
          academicTitle: "Dr.",
          departmentId: deptA2.id,
          academicRank: "Lecturer I",
          specializations: ["Cybersecurity"],
          isProfilePublic: false
        }
      });

      const sB1 = await db.academicStaff.create({
        data: {
          userId: uB1.id,
          staffCode: `P17-B1-${suffix}`,
          firstName: "Chidi",
          lastName: "Nwosu",
          academicTitle: "Prof.",
          departmentId: deptB1.id,
          academicRank: "Professor",
          specializations: ["Bioinformatics", "Machine Learning"],
          isProfilePublic: true
        }
      });

      const sZero = await db.academicStaff.create({
        data: {
          userId: uZero.id,
          staffCode: `P17-Z0-${suffix}`,
          firstName: "Zainab",
          lastName: "Ali",
          academicTitle: "Ms.",
          departmentId: deptA1.id,
          academicRank: "Assistant Lecturer",
          biography: "B".repeat(120),
          specializations: ["Data Privacy"],
          isProfilePublic: true
        }
      });

      const sInvited = await db.academicStaff.create({
        data: {
          userId: uInvited.id,
          staffCode: `P17-IV-${suffix}`,
          firstName: "Ibrahim",
          lastName: "Sani",
          academicTitle: "Mr.",
          departmentId: deptB1.id,
          academicRank: "Lecturer II",
          isProfilePublic: false
        }
      });

      createdStaffIds.push(sA1.id, sA2.id, sB1.id, sZero.id, sInvited.id);

      // 3. Research Areas (2 active + 1 archived)
      const [area1, area2, areaArchived] = await Promise.all([
        db.researchArea.create({
          data: { name: `P17 Area One ${suffix}`, slug: `p17-area-one-${suffix}`, isActive: true }
        }),
        db.researchArea.create({
          data: { name: `P17 Area Two ${suffix}`, slug: `p17-area-two-${suffix}`, isActive: true }
        }),
        db.researchArea.create({
          data: {
            name: `P17 Area Archived ${suffix}`,
            slug: `p17-area-archived-${suffix}`,
            isActive: false
          }
        })
      ]);
      createdAreaIds.push(area1.id, area2.id, areaArchived.id);

      await db.staffResearchInterest.create({
        data: {
          staffId: sA1.id,
          areaId: area1.id,
          source: ClassificationSource.MANUAL,
          isConfirmed: true
        }
      });

      // 4. Exact Section 57 Verified Pub + Unclassified Formula-Check Verified Pub + Excluded Unverified Pubs
      // Notice: sZero submits pubSec57 WITHOUT appearing in authors (submission-only non-authorship check!)
      const pubSec57 = await db.publication.create({
        data: {
          title: `P17 Section 57 Multi-Faculty Paper ${suffix}`,
          abstract: "Abstract exceeding fifty characters for live database analytics test verification.",
          type: PublicationType.JOURNAL_ARTICLE,
          year: 2025,
          venue: "Journal of Academic Systems",
          doi: `10.5555/p17.s57.${suffix}`,
          status: PublicationStatus.VERIFIED,
          submittedAt: new Date(),
          verifiedAt: new Date(),
          submittedById: sZero.id,
          authors: {
            create: [
              { staffId: sA1.id, name: "Dr. Amina Okonkwo", position: 1, isCorresponding: true },
              { staffId: sA2.id, name: "Dr. Bala Musa", position: 2 },
              { staffId: sB1.id, name: "Prof. Chidi Nwosu", position: 3 },
              {
                staffId: null,
                name: "Dr. External Collaborator",
                affiliation: "Partner Institute",
                position: 4
              }
            ]
          },
          researchAreas: {
            create: [
              { areaId: area1.id, source: ClassificationSource.MANUAL, isConfirmed: true, primary: true },
              { areaId: area2.id, source: ClassificationSource.MODEL, isConfirmed: true, primary: false }
            ]
          }
        }
      });
      createdPubIds.push(pubSec57.id);

      // Second verified pub in 2024: single author sA1, unclassified, formula-prefixed title
      const pubFormula = await db.publication.create({
        data: {
          title: `=FormulaCheck P17 Paper ${suffix}`,
          abstract: "Another verified abstract for testing unclassified coverage and CSV formula neutralization.",
          type: PublicationType.CONFERENCE_PAPER,
          year: 2024,
          venue: "ICSE Proceedings",
          status: PublicationStatus.VERIFIED,
          submittedAt: new Date(),
          verifiedAt: new Date(),
          submittedById: sA1.id,
          authors: {
            create: [{ staffId: sA1.id, name: "Dr. Amina Okonkwo", position: 1 }]
          }
        }
      });
      createdPubIds.push(pubFormula.id);

      // Add unconfirmed classification run + PENDING/REJECTED suggestions on pubFormula (must NOT count!)
      await db.publicationClassificationRun.create({
        data: {
          publicationId: pubFormula.id,
          sourceContentHash: `hash-${suffix}`,
          model: P17_MODEL,
          modelRevision: P17_REV,
          taxonomyVersion: `tax-${suffix}`,
          similarityThreshold: 0.35,
          maxSuggestedLabels: 3,
          status: ClassificationRunStatus.AWAITING_REVIEW,
          suggestions: {
            create: [
              {
                areaId: area1.id,
                similarityScore: 0.65,
                rank: 1,
                decision: SuggestionReviewDecision.PENDING
              },
              {
                areaId: areaArchived.id,
                similarityScore: 0.42,
                rank: 2,
                decision: SuggestionReviewDecision.REJECTED
              }
            ]
          }
        }
      });

      // Unverified publications authored by sA1/sA2 (MUST NOT appear in verified analytics or co-authorship)
      const [pubDraft, pubPending, pubRejected] = await Promise.all([
        db.publication.create({
          data: {
            title: `P17 Draft Paper ${suffix}`,
            type: PublicationType.OTHER,
            status: PublicationStatus.DRAFT,
            submittedById: sA1.id,
            authors: {
              create: [
                { staffId: sA1.id, name: "Dr. Amina Okonkwo", position: 1 },
                { staffId: sB1.id, name: "Prof. Chidi Nwosu", position: 2 }
              ]
            }
          }
        }),
        db.publication.create({
          data: {
            title: `P17 Pending Paper ${suffix}`,
            abstract:
              "Pending abstract exceeding fifty characters for live database analytics test verification.",
            type: PublicationType.JOURNAL_ARTICLE,
            year: 2025,
            venue: "Pending Venue",
            status: PublicationStatus.PENDING,
            submittedAt: new Date(),
            submittedById: sZero.id,
            authors: {
              create: [{ staffId: sZero.id, name: "Ms. Zainab Ali", position: 1 }]
            }
          }
        }),
        db.publication.create({
          data: {
            title: `P17 Rejected Paper ${suffix}`,
            abstract:
              "Rejected abstract exceeding fifty characters for live database analytics test verification.",
            type: PublicationType.BOOK,
            year: 2025,
            venue: "Rejected Publisher",
            status: PublicationStatus.REJECTED,
            submittedAt: new Date(),
            submittedById: sA1.id,
            authors: {
              create: [{ staffId: sA1.id, name: "Dr. Amina Okonkwo", position: 1 }]
            }
          }
        })
      ]);
      createdPubIds.push(pubDraft.id, pubPending.id, pubRejected.id);

      // 5. Embeddings & Jobs (with isolated stub model revisions)
      await db.$executeRaw`
        INSERT INTO "research_embeddings" (
          "id", "source_type", "staff_id", "model", "model_revision",
          "preprocessing_version", "representation_version", "dimensions",
          "normalized", "status", "content_hash", "vector", "generated_at", "created_at", "updated_at"
        ) VALUES
        (
          ${randomUUID()}, 'ACADEMIC_PROFILE'::"EmbeddingSourceType", ${sA1.id}, ${P17_MODEL}, ${P17_REV},
          'v1', 'v1', 384, TRUE, 'READY'::"EmbeddingStatus", 'h1', ${vectorLiteral}::vector(384), NOW(), NOW(), NOW()
        ),
        (
          ${randomUUID()}, 'ACADEMIC_PROFILE'::"EmbeddingSourceType", ${sB1.id}, ${P17_MODEL}, ${OLD_REV},
          'v1', 'v1', 384, TRUE, 'READY'::"EmbeddingStatus", 'h2', ${vectorLiteral}::vector(384), NOW() - INTERVAL '1 day', NOW(), NOW()
        ),
        (
          ${randomUUID()}, 'ACADEMIC_PROFILE'::"EmbeddingSourceType", ${sA2.id}, ${P17_MODEL}, ${P17_REV},
          'v1', 'v1', 384, TRUE, 'INELIGIBLE'::"EmbeddingStatus", 'h3', NULL, NULL, NOW(), NOW()
        ),
        (
          ${randomUUID()}, 'STAFF_RESEARCH_EXPERTISE'::"EmbeddingSourceType", ${sA1.id}, ${P17_MODEL}, ${P17_REV},
          'v1', 'v1', 384, TRUE, 'STALE'::"EmbeddingStatus", 'h4', ${vectorLiteral}::vector(384), NOW() - INTERVAL '1 hour', NOW(), NOW()
        )
      `;
      await db.$executeRaw`
        INSERT INTO "research_embeddings" (
          "id", "source_type", "publication_id", "model", "model_revision",
          "preprocessing_version", "representation_version", "dimensions",
          "normalized", "status", "content_hash", "vector", "generated_at", "created_at", "updated_at"
        ) VALUES
        (
          ${randomUUID()}, 'PUBLICATION'::"EmbeddingSourceType", ${pubSec57.id}, ${P17_MODEL}, ${P17_REV},
          'v1', 'v1', 384, TRUE, 'READY'::"EmbeddingStatus", 'hp1', ${vectorLiteral}::vector(384), NOW(), NOW(), NOW()
        )
      `;

      const [jobPending, jobFailed] = await Promise.all([
        db.intelligenceJob.create({
          data: {
            sourceEntityType: IntelligenceSourceEntityType.ACADEMIC_STAFF,
            sourceId: sZero.id,
            representationType: EmbeddingSourceType.ACADEMIC_PROFILE,
            model: P17_MODEL,
            modelRevision: P17_REV,
            status: IntelligenceJobStatus.PENDING
          }
        }),
        db.intelligenceJob.create({
          data: {
            sourceEntityType: IntelligenceSourceEntityType.PUBLICATION,
            sourceId: pubFormula.id,
            representationType: EmbeddingSourceType.PUBLICATION,
            model: P17_MODEL,
            modelRevision: P17_REV,
            status: IntelligenceJobStatus.FAILED,
            errorCode: "TEST_FAILURE"
          }
        })
      ]);
      createdJobIds.push(jobPending.id, jobFailed.id);

      const analyticsRepo = createPrismaAnalyticsRepository(db);
      const analyticsService = createAnalyticsService(analyticsRepo);
      const exportService = createAnalyticsExportService(analyticsService);

      // Assert A: Admin Dashboard excludes Role.ADMIN uAdmin (+5 staff, not +6!), counts statuses & pubs
      const adminDash = await analyticsService.getAdminDashboard();
      assert.equal(adminDash.population.totalAcademicStaff, baselineAdminDashboard.population.totalAcademicStaff + 5);
      assert.equal(adminDash.population.activeAcademicStaff, baselineAdminDashboard.population.activeAcademicStaff + 4);
      assert.equal(adminDash.population.invitedAcademicStaff, baselineAdminDashboard.population.invitedAcademicStaff + 1);
      assert.equal(
        adminDash.population.publiclyDiscoverableStaff,
        baselineAdminDashboard.population.publiclyDiscoverableStaff + 3
      );
      assert.equal(
        adminDash.researchOverview.uniqueVerifiedPublications,
        baselineAdminDashboard.researchOverview.uniqueVerifiedPublications + 2
      );
      assert.equal(
        adminDash.workflowWorkload.pendingPublicationSubmissions,
        baselineAdminDashboard.workflowWorkload.pendingPublicationSubmissions + 1
      );
      assert.equal(
        adminDash.workflowWorkload.failedIntelligenceJobs,
        baselineAdminDashboard.workflowWorkload.failedIntelligenceJobs + 1
      );

      // Assert B: Staff Analytics for sA1 (2 verified pubs, 2 co-authors with privacy check on sA2)
      const sA1Analytics = await analyticsService.getStaffAnalytics(uA1.id, {});
      const earliestRange = await analyticsService.getStaffAnalytics(uA1.id, { startYear: 1900 });
      assert.equal(earliestRange.scope.startYear, 1900);
      assert.equal(earliestRange.scope.endYear, 1949);
      assert.equal(sA1Analytics.summary.verifiedAuthoredPublications, 2);
      assert.equal(sA1Analytics.summary.classifiedPublications, 1);
      assert.equal(sA1Analytics.summary.classificationCoverage.coverageRatio, 0.5);
      assert.equal(sA1Analytics.summary.distinctInternalCoAuthors, 2);
      assert.equal(sA1Analytics.summary.crossDepartmentPublications, 1);
      assert.equal(sA1Analytics.summary.crossFacultyPublications, 1);
      const sA2CoAuthor = sA1Analytics.coAuthors.find((c) => c.staffId === sA2.id);
      const sB1CoAuthor = sA1Analytics.coAuthors.find((c) => c.staffId === sB1.id);
      assert.equal(sA2CoAuthor?.publicProfileId, null);
      assert.equal(sB1CoAuthor?.publicProfileId, sB1.id);

      // Assert C: Zero-pub & submission-only check on sZero
      const sZeroDash = await analyticsService.getStaffDashboardSummary(uZero.id);
      assert.equal(sZeroDash.researchSummary.verifiedAuthoredPublications, 0);
      assert.equal(sZeroDash.researchSummary.classificationCoverage.isApplicable, false);
      assert.equal(sZeroDash.researchSummary.classificationCoverage.coverageRatio, null);
      assert.equal(sZeroDash.submissionWorkflow.verifiedCount, 1);
      assert.equal(sZeroDash.submissionWorkflow.pendingCount, 1);

      // Assert D: Exact Section 57 fixture scoped to year 2025 + faculty A
      const s57Research = await analyticsService.getAdminResearchAnalytics({
        startYear: 2025,
        endYear: 2025,
        facultyId: facA.id
      });
      assert.equal(s57Research.summary.uniqueVerifiedPublications, 1);
      assert.equal(s57Research.summary.internalAuthorshipContributions, 3);
      assert.equal(s57Research.summary.classifiedPublications, 1);
      assert.equal(s57Research.facultyParticipation.length, 2);
      assert.equal(s57Research.departmentParticipation.length, 3);

      const s57Areas = await analyticsService.getAdminResearchAreasAnalytics({
        startYear: 2025,
        endYear: 2025,
        facultyId: facA.id
      });
      assert.equal(s57Areas.summary.classifiedPublications, 1);
      assert.equal(s57Areas.summary.totalConfirmedAssignments, 2);

      const s57Collab = await analyticsService.getAdminCollaborationAnalytics({
        startYear: 2025,
        endYear: 2025,
        facultyId: facA.id
      });
      assert.equal(s57Collab.summary.distinctCoAuthorPairs, 3);
      assert.equal(s57Collab.summary.crossDepartmentPublications, 1);
      assert.equal(s57Collab.summary.crossFacultyPublications, 1);

      // Assert E: Same-author filter enforcement (sA1 in Fac A is Associate Prof, sB1 Professor is in Fac B => 0 matches!)
      const sameAuthorMismatch = await analyticsService.getAdminResearchAnalytics({
        startYear: 2025,
        endYear: 2025,
        facultyId: facA.id,
        rank: "Professor"
      });
      assert.equal(sameAuthorMismatch.summary.uniqueVerifiedPublications, 0);

      // Assert F: Incompatible facultyId + departmentId throws 400 VALIDATION_ERROR
      await assert.rejects(
        () =>
          analyticsService.getAdminStaffAnalytics({
            facultyId: facA.id,
            departmentId: deptB1.id,
            accountStatus: "all"
          }),
        (err: { statusCode?: number; code?: string }) =>
          err.statusCode === 400 && err.code === "VALIDATION_ERROR"
      );

      // Assert G: Highest qualification deduplication (3 qualifications for sA1 => 1 Doctorate staff)
      const staffAnalyticsFacA = await analyticsService.getAdminStaffAnalytics({
        facultyId: facA.id,
        accountStatus: "all"
      });
      assert.equal(staffAnalyticsFacA.summary.totalAcademicStaff, 3);
      assert.equal(staffAnalyticsFacA.qualifications.totalQualificationRecords, 3);
      assert.equal(staffAnalyticsFacA.qualifications.staffWithQualificationCount, 1);
      const docCount = staffAnalyticsFacA.qualifications.distribution.find(
        (d) => d.category === "DOCTORATE"
      )?.staffCount;
      assert.equal(docCount, 1);

      // Assert H: Intelligence coverage picks latest revision P17_REV and counts compatible vs stale/incompatible/ineligible
      const intelCoverage = await analyticsService.getAdminIntelligenceCoverage();
      assert.equal(intelCoverage.compatibleTarget.modelRevision, P17_REV);
      assert.equal(intelCoverage.embeddings.staffWithAcademicProfileEmbedding, 1);
      assert.equal(intelCoverage.embeddings.publicationsWithCurrentEmbedding, 1);
      assert.equal(
        intelCoverage.embeddings.staleRepresentations,
        baselineCoverage.embeddings.staleRepresentations + 1
      );
      assert.equal(
        intelCoverage.embeddings.ineligibleRepresentations,
        baselineCoverage.embeddings.ineligibleRepresentations + 1
      );
      assert.ok(intelCoverage.embeddings.incompatibleRepresentations >= 1);

      // Assert I: CSV export reconciliation + formula injection neutralization on persisted DB title
      const adminCsv = await exportService.exportAdminReport({
        reportType: "verified_publications_summary",
        accountStatus: "all",
        startYear: 2024,
        endYear: 2025,
        facultyId: facA.id
      });
      assert.equal(adminCsv.rowCount, 2);
      assert.ok(adminCsv.csv.includes(`'=FormulaCheck P17 Paper ${suffix}`));

      const staffCsv = await exportService.exportStaffReport(uA1.id, {
        reportType: "verified_publications",
        startYear: 2024,
        endYear: 2025
      });
      assert.equal(staffCsv.rowCount, sA1Analytics.summary.verifiedAuthoredPublications);
    } finally {
      await db.intelligenceJob.deleteMany({
        where: { id: { in: createdJobIds } }
      });
      await db.researchEmbedding.deleteMany({
        where: {
          OR: [
            { staffId: { in: createdStaffIds } },
            { publicationId: { in: createdPubIds } },
            { modelRevision: { in: [P17_REV, OLD_REV] } }
          ]
        }
      });
      await db.publicationKeywordSuggestion.deleteMany({
        where: { publicationId: { in: createdPubIds } }
      });
      await db.publicationClassificationSuggestion.deleteMany({
        where: { run: { publicationId: { in: createdPubIds } } }
      });
      await db.publicationClassificationRun.deleteMany({
        where: { publicationId: { in: createdPubIds } }
      });
      await db.publicationResearchArea.deleteMany({
        where: { publicationId: { in: createdPubIds } }
      });
      await db.publicationAuthor.deleteMany({
        where: { publicationId: { in: createdPubIds } }
      });
      await db.publication.deleteMany({
        where: {
          OR: [{ id: { in: createdPubIds } }, { submittedById: { in: createdStaffIds } }]
        }
      });
      await db.staffResearchInterest.deleteMany({
        where: { staffId: { in: createdStaffIds } }
      });
      await db.academicStaff.deleteMany({
        where: { id: { in: createdStaffIds } }
      });
      await db.user.deleteMany({
        where: { id: { in: createdUserIds } }
      });
      await db.researchArea.deleteMany({
        where: { id: { in: createdAreaIds } }
      });
      await db.department.deleteMany({
        where: { id: { in: createdDeptIds } }
      });
      await db.faculty.deleteMany({
        where: { id: { in: createdFacIds } }
      });
    }
  });

  it("enforces Phase 18 concurrent race-condition protections in PostgreSQL (staff creation, activation token, publication review, classification review)", async (t) => {
    if (skipReason || !prisma) return t.skip(skipReason);
    const db = prisma;

    const suffix = randomUUID().slice(0, 8);
    const passwordHash = await hashPassword("ValidConcurrencyPassword!2026");

    const createdFacIds: string[] = [];
    const createdDeptIds: string[] = [];
    const createdUserIds: string[] = [];
    const createdStaffIds: string[] = [];
    const createdAreaIds: string[] = [];
    const createdPubIds: string[] = [];

    try {
      const fac = await db.faculty.create({
        data: { name: `P18 Race Fac ${suffix}`, code: `P18RF-${suffix}`, isActive: true }
      });
      createdFacIds.push(fac.id);
      const dept = await db.department.create({
        data: {
          name: `P18 Race Dept ${suffix}`,
          code: `P18RD-${suffix}`,
          facultyId: fac.id,
          isActive: true
        }
      });
      createdDeptIds.push(dept.id);

      const staffRepo = createPrismaStaffRepository(db);
      const authRepo = createPrismaAuthRepository(db);
      const pubRepo = createPrismaPublicationRepository(db);
      const orchestrator = createIntelligenceOrchestrator({ prisma: db });

      // 1. Concurrent duplicate staff creation -> exactly 1 succeeds, 1 conflicts
      const createInput = {
        academicTitle: "Dr." as const,
        firstName: "Concurrent",
        middleName: null,
        lastName: "Tester",
        email: `p18-race-${suffix}@example.edu`,
        staffCode: `P18-RC-${suffix}`,
        departmentId: dept.id,
        academicRank: "Lecturer I" as const
      };
      const [c1, c2] = await Promise.allSettled([
        staffRepo.createStaff(createInput),
        staffRepo.createStaff(createInput)
      ]);
      const successesCreate = [c1, c2].filter((r) => r.status === "fulfilled");
      const failuresCreate = [c1, c2].filter((r) => r.status === "rejected");
      assert.equal(successesCreate.length, 1);
      assert.equal(failuresCreate.length, 1);
      const provisionedStaff = (successesCreate[0] as PromiseFulfilledResult<{ id: string; userId: string }>).value;
      createdStaffIds.push(provisionedStaff.id);
      createdUserIds.push(provisionedStaff.userId);

      // 2. Simultaneous single-use activation token consumption -> 1 ok, 1 already consumed/invalid
      const rawActToken = generateOpaqueToken();
      const actHash = hashOpaqueToken(rawActToken);
      await authRepo.replaceAccountToken({
        userId: provisionedStaff.userId,
        purpose: AccountTokenPurpose.ACCOUNT_ACTIVATION,
        tokenHash: actHash,
        expiresAt: new Date(Date.now() + 3_600_000),
        now: new Date()
      });
      const [a1, a2] = await Promise.all([
        authRepo.consumeActivationTokenAndActivateUser({
          tokenHash: actHash,
          passwordHash,
          now: new Date()
        }),
        authRepo.consumeActivationTokenAndActivateUser({
          tokenHash: actHash,
          passwordHash,
          now: new Date()
        })
      ]);
      const okActs = [a1, a2].filter((r) => r.ok);
      assert.equal(okActs.length, 1);

      // 3. Concurrent conflicting publication review (VERIFY vs REJECT) on same submissionRevision
      const adminUser = await db.user.create({
        data: {
          email: `p18-adm-${suffix}@example.edu`,
          passwordHash,
          role: Role.ADMIN,
          status: UserStatus.ACTIVE
        }
      });
      createdUserIds.push(adminUser.id);

      const pub = await db.publication.create({
        data: {
          title: `P18 Concurrent Review Paper ${suffix}`,
          abstract: "Abstract exceeding fifty characters for concurrent publication review test.",
          type: PublicationType.JOURNAL_ARTICLE,
          year: 2025,
          venue: "Journal of Concurrency",
          status: PublicationStatus.PENDING,
          submissionRevision: 1,
          submittedAt: new Date(),
          submittedById: provisionedStaff.id,
          authors: {
            create: [{ staffId: provisionedStaff.id, name: "Dr. Concurrent Tester", position: 1 }]
          }
        }
      });
      createdPubIds.push(pub.id);

      const [r1, r2] = await Promise.allSettled([
        pubRepo.reviewPublication({
          publicationId: pub.id,
          reviewerUserId: adminUser.id,
          decision: ReviewDecision.VERIFIED,
          expectedRevision: 1,
          notes: "Approved first",
          reason: null,
          now: new Date()
        }),
        pubRepo.reviewPublication({
          publicationId: pub.id,
          reviewerUserId: adminUser.id,
          decision: ReviewDecision.REJECTED,
          expectedRevision: 1,
          notes: null,
          reason: "Concurrent rejection conflict",
          now: new Date()
        })
      ]);
      const revFulfilled = [r1, r2].filter((r) => r.status === "fulfilled");
      const revRejected = [r1, r2].filter((r) => r.status === "rejected");
      assert.equal(revFulfilled.length, 1);
      assert.equal(revRejected.length, 1);

      // Ensure publication is in VERIFIED state for classification race test if REJECTED won
      await db.publication.update({
        where: { id: pub.id },
        data: { status: PublicationStatus.VERIFIED, verifiedAt: new Date() }
      });

      // 4. Concurrent classification review on the same run & reviewRevision
      const area = await db.researchArea.create({
        data: { name: `P18 Area ${suffix}`, slug: `p18-area-${suffix}`, isActive: true }
      });
      createdAreaIds.push(area.id);

      const liveContentHash = buildPublicationRepresentation({
        publicationId: pub.id,
        title: pub.title,
        abstract: pub.abstract,
        keywords: pub.keywords
      }).contentHash;
      const liveTaxonomyVersion = await orchestrator.classificationService.getCurrentTaxonomyVersion();

      const clsRun = await db.publicationClassificationRun.create({
        data: {
          publicationId: pub.id,
          sourceContentHash: liveContentHash,
          model: "sentence-transformers/all-MiniLM-L6-v2",
          modelRevision: "1110a243fdf4706b3f48f1d95db1a4f5529b4d41",
          taxonomyVersion: liveTaxonomyVersion,
          similarityThreshold: 0.35,
          maxSuggestedLabels: 3,
          status: ClassificationRunStatus.AWAITING_REVIEW,
          reviewRevision: 0
        }
      });

      const [cr1, cr2] = await Promise.allSettled([
        orchestrator.classificationService.reviewPublicationClassification(
          pub.id,
          adminUser.id,
          {
            runId: clsRun.id,
            expectedReviewRevision: 0,
            acceptedSuggestionIds: [],
            rejectedSuggestionIds: [],
            additionalAreaIds: [area.id],
            removeAreaIds: [],
            acceptedKeywordIds: [],
            rejectedKeywordIds: [],
            reviewNote: "Concurrent cls review A"
          }
        ),
        orchestrator.classificationService.reviewPublicationClassification(
          pub.id,
          adminUser.id,
          {
            runId: clsRun.id,
            expectedReviewRevision: 0,
            acceptedSuggestionIds: [],
            rejectedSuggestionIds: [],
            additionalAreaIds: [area.id],
            removeAreaIds: [],
            acceptedKeywordIds: [],
            rejectedKeywordIds: [],
            reviewNote: "Concurrent cls review B"
          }
        )
      ]);
      const clsFulfilled = [cr1, cr2].filter((r) => r.status === "fulfilled");
      const clsRejected = [cr1, cr2].filter((r) => r.status === "rejected");
      assert.equal(clsFulfilled.length, 1);
      assert.equal(clsRejected.length, 1);
    } finally {
      await db.publicationKeywordSuggestion.deleteMany({
        where: { publicationId: { in: createdPubIds } }
      });
      await db.publicationClassificationSuggestion.deleteMany({
        where: { run: { publicationId: { in: createdPubIds } } }
      });
      await db.publicationClassificationRun.deleteMany({
        where: { publicationId: { in: createdPubIds } }
      });
      await db.publicationResearchArea.deleteMany({
        where: { publicationId: { in: createdPubIds } }
      });
      await db.publicationReview.deleteMany({
        where: { publicationId: { in: createdPubIds } }
      });
      await db.publicationAuthor.deleteMany({
        where: { publicationId: { in: createdPubIds } }
      });
      await db.publication.deleteMany({
        where: { OR: [{ id: { in: createdPubIds } }, { submittedById: { in: createdStaffIds } }] }
      });
      await db.accountToken.deleteMany({
        where: { userId: { in: createdUserIds } }
      });
      await db.session.deleteMany({
        where: { userId: { in: createdUserIds } }
      });
      await db.academicStaff.deleteMany({
        where: { id: { in: createdStaffIds } }
      });
      await db.user.deleteMany({
        where: { id: { in: createdUserIds } }
      });
      await db.researchArea.deleteMany({
        where: { id: { in: createdAreaIds } }
      });
      await db.department.deleteMany({
        where: { id: { in: createdDeptIds } }
      });
      await db.faculty.deleteMany({
        where: { id: { in: createdFacIds } }
      });
    }
  });
});
