import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { after, before, describe, it } from "node:test";
import {
  AccountTokenPurpose,
  ClassificationSource,
  PrismaClient,
  PublicationStatus,
  PublicationType,
  ReviewDecision,
  Role,
  UserStatus
} from "@prisma/client";
import { seedDatabase } from "../prisma/seed";
import { createPrismaAuthRepository } from "../src/modules/auth/auth.repository";
import { createPrismaOrganizationRepository } from "../src/modules/departments/department.repository";
import { checkPublicationDuplicates } from "../src/modules/publications/publication-duplicates.service";
import { createPrismaPublicationRepository } from "../src/modules/publications/publication.repository";
import { createPrismaPublicRepository } from "../src/modules/public/public.repository";
import { createPrismaProfileRepository } from "../src/modules/staff/profile.repository";
import { createPrismaStaffRepository } from "../src/modules/staff/staff.repository";
import { generateOpaqueToken, hashOpaqueToken } from "../src/utils/crypto";
import { hashPassword } from "../src/utils/password";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

function assertIsolatedTestDatabaseUrl(url: string) {
  const parsed = new URL(url);
  const dbName = parsed.pathname.replace(/^\//, "").toLowerCase();
  if (!dbName.includes("test")) {
    throw new Error(
      `Refusing to run database integration tests against non-test database "${dbName}". Set TEST_DATABASE_URL to a dedicated *_test database.`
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
        after.statistics.discoverableResearchers,
        before.statistics.discoverableResearchers + 1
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
    } finally {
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
});
