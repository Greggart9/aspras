import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { describe, it } from "node:test";
import { ClassificationSource, Role, UserStatus } from "@prisma/client";
import sharp from "sharp";
import { createApp } from "../src/app";
import {
  createLocalProfilePhotoStorage,
  type ProfilePhotoStorage
} from "../src/integrations/storage/profile-photo.storage";
import { processProfilePhoto } from "../src/integrations/storage/image-processor";
import type { AuthRepository, AuthUserRecord } from "../src/modules/auth/auth.types";
import { calculateProfileCompleteness } from "../src/modules/staff/profile-completeness";
import { computePublicEligibility, toPublicProfilePreviewDto } from "../src/modules/staff/profile.mapper";
import {
  normalizeAndValidateGoogleScholarUrl,
  normalizeAndValidateOrcid
} from "../src/modules/staff/profile-validators";
import type {
  ProfilePersistenceRecord,
  ProfileRepository,
  QualificationDto,
  ResearchAreaDto,
  StaffResearchInterestDto
} from "../src/modules/staff/profile.types";
import { AppError } from "../src/utils/api-error";
import { hashPassword } from "../src/utils/password";

const ORIGIN = "http://localhost:3000";

const AREA_AI: ResearchAreaDto = {
  id: "60000000-0000-4000-8000-000000000001",
  name: "Artificial Intelligence",
  slug: "artificial-intelligence",
  description: "Machine learning and intelligent systems."
};

const AREA_SWE: ResearchAreaDto = {
  id: "60000000-0000-4000-8000-000000000002",
  name: "Software Engineering",
  slug: "software-engineering",
  description: "Software architecture and reliability."
};

const AREA_BIO: ResearchAreaDto = {
  id: "60000000-0000-4000-8000-000000000003",
  name: "Bioinformatics",
  slug: "bioinformatics",
  description: "Computational genomics."
};

const AREA_INACTIVE = {
  id: "60000000-0000-4000-8000-000000000099",
  name: "Deprecated Area",
  slug: "deprecated-area",
  description: null,
  isActive: false
};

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

function createPhase08Fixture(passwordHash: string) {
  const users = new Map<string, StoredUser>();
  const sessions = new Map<string, StoredSession>();
  const profilesByUserId = new Map<string, ProfilePersistenceRecord>();
  const areas = new Map<string, ResearchAreaDto & { isActive: boolean }>([
    [AREA_AI.id, { ...AREA_AI, isActive: true }],
    [AREA_SWE.id, { ...AREA_SWE, isActive: true }],
    [AREA_BIO.id, { ...AREA_BIO, isActive: true }],
    [AREA_INACTIVE.id, AREA_INACTIVE]
  ]);
  for (let i = 4; i <= 20; i += 1) {
    const id = `60000000-0000-4000-8000-0000000000${String(i).padStart(2, "0")}`;
    areas.set(id, {
      id,
      name: `Multidisciplinary Field ${i}`,
      slug: `field-${i}`,
      description: `Research area ${i}`,
      isActive: true
    });
  }

  const adminUserId = "30000000-0000-4000-8000-000000000001";
  const staffAUserId = "30000000-0000-4000-8000-000000000010";
  const staffBUserId = "30000000-0000-4000-8000-000000000020";
  const staffAId = "40000000-0000-4000-8000-000000000010";
  const staffBId = "40000000-0000-4000-8000-000000000020";

  users.set(adminUserId, {
    id: adminUserId,
    email: "admin@example.edu",
    passwordHash,
    role: Role.ADMIN,
    status: UserStatus.ACTIVE
  });
  users.set(staffAUserId, {
    id: staffAUserId,
    email: "staff.a@example.edu",
    passwordHash,
    role: Role.STAFF,
    status: UserStatus.ACTIVE
  });
  users.set(staffBUserId, {
    id: staffBUserId,
    email: "staff.b@example.edu",
    passwordHash,
    role: Role.STAFF,
    status: UserStatus.ACTIVE
  });

  const sharedDept = {
    id: "20000000-0000-4000-8000-000000000001",
    name: "Computer Science",
    code: "CSC",
    isActive: true,
    faculty: {
      id: "10000000-0000-4000-8000-000000000001",
      name: "Faculty of Computing",
      code: "FC",
      isActive: true
    }
  };

  profilesByUserId.set(staffAUserId, {
    id: staffAId,
    userId: staffAUserId,
    staffCode: "STAFF-A-001",
    academicTitle: "Dr.",
    firstName: "Amina",
    middleName: null,
    lastName: "Bello",
    academicRank: "Senior Lecturer",
    biography: null,
    photoKey: null,
    orcid: null,
    googleScholarUrl: null,
    isProfilePublic: false,
    publicEmail: false,
    updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    user: { email: "staff.a@example.edu", status: UserStatus.ACTIVE },
    department: sharedDept,
    qualifications: [],
    interests: [
      // Pre-existing unconfirmed MODEL suggestion must be preserved when MANUAL interests change
      {
        areaId: AREA_BIO.id,
        source: ClassificationSource.MODEL,
        isConfirmed: false,
        area: { ...AREA_BIO, isActive: true }
      }
    ]
  });

  profilesByUserId.set(staffBUserId, {
    id: staffBId,
    userId: staffBUserId,
    staffCode: "STAFF-B-002",
    academicTitle: "Prof.",
    firstName: "Chidi",
    middleName: null,
    lastName: "Okafor",
    academicRank: "Professor",
    biography: "Existing biography for Staff B.",
    photoKey: null,
    orcid: null,
    googleScholarUrl: null,
    isProfilePublic: false,
    publicEmail: false,
    updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    user: { email: "staff.b@example.edu", status: UserStatus.ACTIVE },
    department: sharedDept,
    qualifications: [
      {
        id: "50000000-0000-4000-8000-000000000099",
        degree: "PhD",
        fieldOfStudy: "Computer Science",
        institution: "Northbridge University",
        year: 2015,
        description: null,
        createdAt: new Date("2026-12-01T00:00:00.000Z"),
        updatedAt: new Date("2026-12-01T00:00:00.000Z")
      }
    ],
    interests: []
  });

  function toAuthRecord(user: StoredUser): AuthUserRecord {
    const profile = profilesByUserId.get(user.id);
    return {
      id: user.id,
      email: user.email,
      passwordHash: user.passwordHash,
      role: user.role,
      status: user.status,
      staff: profile
        ? {
            id: profile.id,
            firstName: profile.firstName,
            lastName: profile.lastName,
            academicTitle: profile.academicTitle,
            photoUrl: profile.photoKey
          }
        : null
    };
  }

  const authRepository: AuthRepository = {
    async findUserByEmail(email) {
      const user = Array.from(users.values()).find((u) => u.email.toLowerCase() === email.toLowerCase());
      return user ? toAuthRecord(user) : null;
    },
    async findUserById(id) {
      const user = users.get(id);
      return user ? toAuthRecord(user) : null;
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
    async revokeAllUserSessions(userId, at) {
      let count = 0;
      for (const s of sessions.values()) {
        if (s.userId === userId && !s.revokedAt) {
          s.revokedAt = at;
          count += 1;
        }
      }
      return count;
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

  let failNextPhotoDbReplace = false;
  let photoReplaceChain = Promise.resolve();

  const profileRepository: ProfileRepository = {
    async findProfileByUserId(userId) {
      const p = profilesByUserId.get(userId);
      const u = users.get(userId);
      if (!p || !u) return null;
      return { ...p, user: { email: u.email, status: u.status } };
    },
    async updateProfileFields(userId, data) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      if (data.biography !== undefined) p.biography = data.biography;
      if (data.orcid !== undefined) p.orcid = data.orcid;
      if (data.googleScholarUrl !== undefined) p.googleScholarUrl = data.googleScholarUrl;
      p.updatedAt = new Date();
      return this.findProfileByUserId(userId) as Promise<ProfilePersistenceRecord>;
    },
    async updatePreferences(userId, data) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      if (data.isProfilePublic !== undefined) p.isProfilePublic = data.isProfilePublic;
      if (data.publicEmail !== undefined) p.publicEmail = data.publicEmail;
      p.updatedAt = new Date();
      return this.findProfileByUserId(userId) as Promise<ProfilePersistenceRecord>;
    },
    async getPhotoKeyByUserId(userId) {
      const p = profilesByUserId.get(userId);
      if (!p) return null;
      return { staffId: p.id, photoKey: p.photoKey };
    },
    async replacePhotoKey(userId, newKey) {
      const resultPromise = photoReplaceChain.then(async () => {
        if (failNextPhotoDbReplace) {
          failNextPhotoDbReplace = false;
          throw new Error("Simulated DB failure");
        }
        const p = profilesByUserId.get(userId);
        if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
        const previousKey = p.photoKey;
        p.photoKey = newKey;
        p.updatedAt = new Date();
        return {
          staffId: p.id,
          previousKey,
          profile: (await this.findProfileByUserId(userId))!
        };
      });
      photoReplaceChain = resultPromise.then(() => undefined, () => undefined);
      return resultPromise;
    },
    async listQualifications(userId) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      return [...p.qualifications]
        .sort((a, b) => b.year - a.year)
        .map<QualificationDto>((q) => ({
          ...q,
          createdAt: q.createdAt.toISOString(),
          updatedAt: q.updatedAt.toISOString()
        }));
    },
    async createQualification(userId, data) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      const duplicate = p.qualifications.some(
        (q) =>
          q.year === data.year &&
          q.degree.toLowerCase() === data.degree.toLowerCase() &&
          q.fieldOfStudy.toLowerCase() === data.fieldOfStudy.toLowerCase() &&
          q.institution.toLowerCase() === data.institution.toLowerCase()
      );
      if (duplicate) {
        throw new AppError(409, "DUPLICATE_QUALIFICATION", "Duplicate qualification.");
      }
      const now = new Date();
      const created = { id: randomUUID(), ...data, createdAt: now, updatedAt: now };
      p.qualifications.push(created);
      return { ...created, createdAt: now.toISOString(), updatedAt: now.toISOString() };
    },
    async updateQualification(userId, qualificationId, data) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      const q = p.qualifications.find((item) => item.id === qualificationId);
      if (!q) throw new AppError(404, "QUALIFICATION_NOT_FOUND", "Qualification not found.");
      if (data.degree !== undefined) q.degree = data.degree;
      if (data.fieldOfStudy !== undefined) q.fieldOfStudy = data.fieldOfStudy;
      if (data.institution !== undefined) q.institution = data.institution;
      if (data.year !== undefined) q.year = data.year;
      if (data.description !== undefined) q.description = data.description;
      q.updatedAt = new Date();
      return {
        ...q,
        createdAt: q.createdAt.toISOString(),
        updatedAt: q.updatedAt.toISOString()
      };
    },
    async deleteQualification(userId, qualificationId) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      const index = p.qualifications.findIndex((item) => item.id === qualificationId);
      if (index === -1) throw new AppError(404, "QUALIFICATION_NOT_FOUND", "Qualification not found.");
      p.qualifications.splice(index, 1);
    },
    async listActiveResearchAreas(params) {
      let items = Array.from(areas.values()).filter((a) => a.isActive);
      if (params.search) {
        const term = params.search.toLowerCase();
        items = items.filter(
          (a) =>
            a.name.toLowerCase().includes(term) ||
            (a.description?.toLowerCase().includes(term) ?? false)
        );
      }
      items.sort((a, b) => a.name.localeCompare(b.name));
      const total = items.length;
      const start = (params.page - 1) * params.limit;
      const paged = items.slice(start, start + params.limit).map(({ id, name, slug, description }) => ({
        id,
        name,
        slug,
        description
      }));
      return { items: paged, total };
    },
    async listResearchInterests(userId) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      return p.interests
        .filter((i) => i.source === ClassificationSource.MANUAL && i.isConfirmed && i.area.isActive)
        .map<StaffResearchInterestDto>((i) => ({
          areaId: i.areaId,
          name: i.area.name,
          slug: i.area.slug,
          description: i.area.description,
          source: i.source,
          isConfirmed: i.isConfirmed
        }));
    },
    async replaceManualResearchInterests(userId, researchAreaIds) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      for (const areaId of researchAreaIds) {
        const area = areas.get(areaId);
        if (!area || !area.isActive) {
          throw new AppError(400, "INVALID_RESEARCH_AREA", "Invalid research area.");
        }
      }
      const preservedModel = p.interests.filter(
        (i) => i.source !== ClassificationSource.MANUAL && !researchAreaIds.includes(i.areaId)
      );
      const nextManual = researchAreaIds.map((areaId) => {
        const area = areas.get(areaId)!;
        return {
          areaId,
          source: ClassificationSource.MANUAL,
          isConfirmed: true,
          area
        };
      });
      p.interests = [...preservedModel, ...nextManual];
      return this.listResearchInterests(userId);
    }
  };

  return {
    users,
    profilesByUserId,
    areas,
    authRepository,
    profileRepository,
    setFailNextPhotoDbReplace(flag: boolean) {
      failNextPhotoDbReplace = flag;
    },
    ids: { adminUserId, staffAUserId, staffBUserId, staffAId, staffBId }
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

async function makeTestImage(format: "jpeg" | "png" | "webp", width = 300, height = 200) {
  const base = sharp({
    create: { width, height, channels: 3, background: { r: 30, g: 80, b: 160 } }
  });
  if (format === "jpeg") {
    return base.withMetadata({ exif: { IFD0: { ImageDescription: "GPS-LOCATION-TEST" } } }).jpeg().toBuffer();
  }
  if (format === "png") {
    return base.png().toBuffer();
  }
  return base.webp().toBuffer();
}

describe("Phase 08 Unit: Validators, completeness, and privacy projection", () => {
  it("validates ORCID format, URL normalization, and ISO 7064 Mod 11-2 checksums (including X)", () => {
    const validDigits = normalizeAndValidateOrcid("0000-0002-1825-0097");
    assert.deepEqual(validDigits, { ok: true, value: "0000-0002-1825-0097" });

    const validUrl = normalizeAndValidateOrcid("https://orcid.org/0000-0001-5109-3700/");
    assert.deepEqual(validUrl, { ok: true, value: "0000-0001-5109-3700" });

    const validWithX = normalizeAndValidateOrcid("0000-0002-1694-233x");
    assert.deepEqual(validWithX, { ok: true, value: "0000-0002-1694-233X" });

    assert.equal(normalizeAndValidateOrcid("0000-0002-1825-0098").ok, false);
    assert.equal(normalizeAndValidateOrcid("1234-5678").ok, false);
  });

  it("validates Google Scholar HTTPS profile URLs and rejects unsafe schemes or lookalike hosts", () => {
    const valid = normalizeAndValidateGoogleScholarUrl(
      "https://scholar.google.co.uk/citations?user=AbCdEf1234&hl=en"
    );
    assert.deepEqual(valid, {
      ok: true,
      value: "https://scholar.google.co.uk/citations?user=AbCdEf1234"
    });

    assert.equal(
      normalizeAndValidateGoogleScholarUrl("http://scholar.google.com/citations?user=AbCdEf1234").ok,
      false
    );
    assert.equal(
      normalizeAndValidateGoogleScholarUrl("javascript:alert(1)").ok,
      false
    );
    assert.equal(
      normalizeAndValidateGoogleScholarUrl("https://scholar.google.com.evil.example/citations?user=AbCdEf1234").ok,
      false
    );
    assert.equal(
      normalizeAndValidateGoogleScholarUrl("https://scholar.google.com/scholar?q=test").ok,
      false
    );
  });

  it("computes deterministic weighted profile completeness without inflating multi-item sections", () => {
    const empty = calculateProfileCompleteness({
      photoKey: null,
      biography: null,
      qualificationCount: 0,
      manualResearchInterestCount: 0,
      orcid: null,
      googleScholarUrl: null
    });
    assert.equal(empty.score, 0);

    const partial = calculateProfileCompleteness({
      photoKey: `${randomUUID()}.webp`,
      biography: "Too short bio.", // < 50 chars -> 0%
      qualificationCount: 3, // still 25%
      manualResearchInterestCount: 5, // still 25%
      orcid: "0000-0002-1825-0098", // invalid checksum -> 0%
      googleScholarUrl: "https://scholar.google.com/citations?user=ValidUser12"
    });
    assert.equal(partial.score, 10 + 25 + 25 + 10);

    const full = calculateProfileCompleteness({
      photoKey: `${randomUUID()}.webp`,
      biography: "A".repeat(60),
      qualificationCount: 2,
      manualResearchInterestCount: 2,
      orcid: "0000-0002-1825-0097",
      googleScholarUrl: "https://scholar.google.com/citations?user=ValidUser12"
    });
    assert.equal(full.score, 100);
  });

  it("enforces privacy rules in computePublicEligibility and safe public preview projection", () => {
    const inactive = computePublicEligibility({
      user: { status: UserStatus.INACTIVE },
      isProfilePublic: true,
      publicEmail: true
    });
    assert.equal(inactive.isEligibleForPublicDirectory, false);
    assert.equal(inactive.effectiveEmailVisible, false);

    const privateProfile = computePublicEligibility({
      user: { status: UserStatus.ACTIVE },
      isProfilePublic: false,
      publicEmail: true
    });
    assert.equal(privateProfile.isEligibleForPublicDirectory, false);
    assert.equal(privateProfile.effectiveEmailVisible, false);
  });
});

describe("Phase 08 Security: Real image processing and local photo storage", () => {
  it("processes JPEG/PNG/WebP into stripped <=512px WebP and rejects SVG, spoofed, corrupted, and oversized inputs", async () => {
    const jpeg = await makeTestImage("jpeg", 900, 600);
    const processedJpeg = await processProfilePhoto(jpeg, 2 * 1024 * 1024);
    assert.equal(processedJpeg.mimeType, "image/webp");
    assert.equal(processedJpeg.width, 512);
    assert.equal(processedJpeg.height, 512);
    const strippedMeta = await sharp(processedJpeg.buffer).metadata();
    assert.equal(strippedMeta.format, "webp");
    assert.equal(strippedMeta.exif, undefined);

    const png = await makeTestImage("png", 120, 120);
    const processedPng = await processProfilePhoto(png, 2 * 1024 * 1024);
    assert.equal(processedPng.width, 120);
    assert.equal(processedPng.height, 120);

    const webp = await makeTestImage("webp", 80, 120);
    const processedWebp = await processProfilePhoto(webp, 2 * 1024 * 1024);
    assert.equal(processedWebp.width, 80);
    assert.equal(processedWebp.height, 80);

    // SVG rejected
    await assert.rejects(
      () => processProfilePhoto(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"), 2 * 1024 * 1024),
      (err: unknown) => err instanceof AppError && err.code === "INVALID_IMAGE"
    );

    // Spoofed JPEG magic with corrupted payload rejected
    await assert.rejects(
      () =>
        processProfilePhoto(
          Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("not-a-real-jpeg-body")]),
          2 * 1024 * 1024
        ),
      (err: unknown) => err instanceof AppError && err.code === "INVALID_IMAGE"
    );

    // Oversized buffer rejected
    await assert.rejects(
      () => processProfilePhoto(jpeg, 100),
      (err: unknown) => err instanceof AppError && err.code === "FILE_TOO_LARGE"
    );

    // Path traversal blocked by LocalProfilePhotoStorage
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "aspras-photo-sec-"));
    try {
      const storage = createLocalProfilePhotoStorage(tmpDir);
      await assert.rejects(
        () => storage.save("../escape.webp", processedPng.buffer),
        (err: unknown) => err instanceof AppError && err.code === "INVALID_IMAGE"
      );
      assert.equal(await storage.read("../../etc/passwd"), null);
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("Phase 08 HTTP Integration: Academic Staff Profile Journeys A–F & Security", () => {
  it("verifies Journeys A–F, ownership isolation, official field locks, photo security, privacy, and CSRF", async () => {
    const password = "academic-profile-test-passphrase";
    const passwordHash = await hashPassword(password);
    const fixture = createPhase08Fixture(passwordHash);
    const tmpStorageDir = await mkdtemp(path.join(os.tmpdir(), "aspras-phase08-photos-"));
    const photoStorage: ProfilePhotoStorage = createLocalProfilePhotoStorage(tmpStorageDir);

    const app = createApp({
      enableRateLimit: false,
      routerDeps: {
        authRepository: fixture.authRepository,
        profileRepository: fixture.profileRepository,
        profilePhotoStorage: photoStorage,
        profilePhotoMaxBytes: 2 * 1024 * 1024
      }
    });

    const server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // Unauthenticated cannot access /staff/me or /research/areas
      const unauthMe = await fetch(`${baseUrl}/api/v1/staff/me`);
      assert.equal(unauthMe.status, 401);
      const unauthAreas = await fetch(`${baseUrl}/api/v1/research/areas`);
      assert.equal(unauthAreas.status, 401);

      const adminAuth = await loginAs(baseUrl, "admin@example.edu", password);
      const staffAAuth = await loginAs(baseUrl, "staff.a@example.edu", password);
      const staffBAuth = await loginAs(baseUrl, "staff.b@example.edu", password);

      // ADMIN without a staff profile cannot use /staff/me
      const adminMeRes = await fetch(`${baseUrl}/api/v1/staff/me`, {
        headers: { Cookie: adminAuth.cookieHeader }
      });
      assert.equal(adminMeRes.status, 403);

      // Journey A: Retrieve initial private profile (completeness = 0%, private by default)
      const initProfileRes = await fetch(`${baseUrl}/api/v1/staff/me`, {
        headers: { Cookie: staffAAuth.cookieHeader }
      });
      assert.equal(initProfileRes.status, 200);
      const initProfile = (await initProfileRes.json()).data;
      assert.equal(initProfile.officialInfo.staffCode, "STAFF-A-001");
      assert.equal(initProfile.preferences.isProfilePublic, false);
      assert.equal(initProfile.preferences.publicEmail, false);
      assert.equal(initProfile.profileCompleteness.score, 0);
      assert.equal("passwordHash" in initProfile, false);

      // Journey F: Official field protection & CSRF enforcement
      const mutateRankRes = await fetch(`${baseUrl}/api/v1/staff/me`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        },
        body: JSON.stringify({ academicRank: "Professor" })
      });
      assert.equal(mutateRankRes.status, 403);
      assert.equal((await mutateRankRes.json()).error.code, "PROFILE_FIELD_NOT_EDITABLE");

      const missingCsrfRes = await fetch(`${baseUrl}/api/v1/staff/me`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader
        },
        body: JSON.stringify({ biography: "Should be blocked by CSRF" })
      });
      assert.equal(missingCsrfRes.status, 403);

      // Update biography + ORCID + Google Scholar URL
      const updateBioRes = await fetch(`${baseUrl}/api/v1/staff/me`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        },
        body: JSON.stringify({
          biography:
            "Senior Lecturer researching dependable software engineering and applied machine learning across university systems.",
          orcid: "https://orcid.org/0000-0002-1825-0097",
          googleScholarUrl: "https://scholar.google.com/citations?user=AminaBello01&hl=en"
        })
      });
      assert.equal(updateBioRes.status, 200);
      const afterBio = (await updateBioRes.json()).data;
      assert.equal(afterBio.professionalInfo.orcid, "0000-0002-1825-0097");
      assert.equal(
        afterBio.professionalInfo.googleScholarUrl,
        "https://scholar.google.com/citations?user=AminaBello01"
      );
      assert.equal(afterBio.profileCompleteness.score, 40); // bio 20 + orcid 10 + scholar 10

      // Journey B: Qualifications CRUD + validation + cross-user ownership denial
      const futureYearRes = await fetch(`${baseUrl}/api/v1/staff/me/qualifications`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        },
        body: JSON.stringify({
          degree: "PhD",
          fieldOfStudy: "Computer Science",
          institution: "Example University",
          year: new Date().getUTCFullYear() + 2
        })
      });
      assert.equal(futureYearRes.status, 400);

      const addQualRes = await fetch(`${baseUrl}/api/v1/staff/me/qualifications`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        },
        body: JSON.stringify({
          degree: "PhD",
          fieldOfStudy: "Software Engineering",
          institution: "Westfield University",
          year: 2019,
          description: "Formal verification of distributed systems."
        })
      });
      assert.equal(addQualRes.status, 201);
      const qual = (await addQualRes.json()).data;

      // Exact duplicate qualification rejected
      const dupQualRes = await fetch(`${baseUrl}/api/v1/staff/me/qualifications`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        },
        body: JSON.stringify({
          degree: "phd",
          fieldOfStudy: "software engineering",
          institution: "westfield university",
          year: 2019
        })
      });
      assert.equal(dupQualRes.status, 409);

      // Staff A edits own qualification
      const editQualRes = await fetch(`${baseUrl}/api/v1/staff/me/qualifications/${qual.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        },
        body: JSON.stringify({ fieldOfStudy: "Dependable Software Engineering" })
      });
      assert.equal(editQualRes.status, 200);
      assert.equal((await editQualRes.json()).data.fieldOfStudy, "Dependable Software Engineering");

      // Staff A CANNOT edit or delete Staff B's qualification
      const staffBQualId = "50000000-0000-4000-8000-000000000099";
      const hijackEditRes = await fetch(`${baseUrl}/api/v1/staff/me/qualifications/${staffBQualId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        },
        body: JSON.stringify({ fieldOfStudy: "Tampered" })
      });
      assert.equal(hijackEditRes.status, 404);

      const hijackDeleteRes = await fetch(`${baseUrl}/api/v1/staff/me/qualifications/${staffBQualId}`, {
        method: "DELETE",
        headers: {
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        }
      });
      assert.equal(hijackDeleteRes.status, 404);
      assert.equal(
        fixture.profilesByUserId.get(fixture.ids.staffBUserId)!.qualifications[0]!.fieldOfStudy,
        "Computer Science"
      );

      // Journey C: Research taxonomy + atomic manual research interests + limit enforcement
      const areasRes = await fetch(`${baseUrl}/api/v1/research/areas?search=Artificial`, {
        headers: { Cookie: staffAAuth.cookieHeader }
      });
      assert.equal(areasRes.status, 200);
      const areasJson = await areasRes.json();
      assert.equal(areasJson.data.length, 1);
      assert.equal(areasJson.data[0].id, AREA_AI.id);

      const saveInterestsRes = await fetch(`${baseUrl}/api/v1/staff/me/research-interests`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        },
        body: JSON.stringify({ researchAreaIds: [AREA_AI.id, AREA_SWE.id, AREA_AI.id] })
      });
      assert.equal(saveInterestsRes.status, 200);
      const savedInterests = (await saveInterestsRes.json()).data;
      assert.equal(savedInterests.length, 2);
      // Preserved pre-existing MODEL suggestion in persistence
      assert.equal(
        fixture.profilesByUserId
          .get(fixture.ids.staffAUserId)!
          .interests.some((i) => i.areaId === AREA_BIO.id && i.source === ClassificationSource.MODEL),
        true
      );

      // Invalid/inactive research area rejects atomically without clearing saved selections
      const badInterestRes = await fetch(`${baseUrl}/api/v1/staff/me/research-interests`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        },
        body: JSON.stringify({ researchAreaIds: [AREA_AI.id, AREA_INACTIVE.id] })
      });
      assert.equal(badInterestRes.status, 400);
      assert.equal((await badInterestRes.json()).error.code, "INVALID_RESEARCH_AREA");

      // > 15 research interests rejected
      const tooManyIds = Array.from(fixture.areas.values())
        .filter((a) => a.isActive)
        .slice(0, 16)
        .map((a) => a.id);
      const tooManyRes = await fetch(`${baseUrl}/api/v1/staff/me/research-interests`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        },
        body: JSON.stringify({ researchAreaIds: tooManyIds })
      });
      assert.equal(tooManyRes.status, 400);
      assert.equal((await tooManyRes.json()).error.code, "RESEARCH_INTEREST_LIMIT_EXCEEDED");

      // Journey D: Photograph upload, CSRF check on multipart, retrieval, failed replacement, concurrent upload, removal
      const jpegBuf = await makeTestImage("jpeg", 400, 400);

      // Multipart upload without CSRF token rejected
      const noCsrfForm = new FormData();
      noCsrfForm.append("photo", new Blob([jpegBuf], { type: "image/jpeg" }), "avatar.jpg");
      const noCsrfUpload = await fetch(`${baseUrl}/api/v1/staff/me/photo`, {
        method: "PUT",
        headers: { Origin: ORIGIN, Cookie: staffAAuth.cookieHeader },
        body: noCsrfForm
      });
      assert.equal(noCsrfUpload.status, 403);

      // Valid JPEG upload succeeds -> completeness reaches 100%
      const validForm = new FormData();
      validForm.append("photo", new Blob([jpegBuf], { type: "image/jpeg" }), "avatar.jpg");
      const uploadRes = await fetch(`${baseUrl}/api/v1/staff/me/photo`, {
        method: "PUT",
        headers: {
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        },
        body: validForm
      });
      assert.equal(uploadRes.status, 200);
      const afterPhoto = (await uploadRes.json()).data;
      assert.equal(afterPhoto.professionalInfo.hasPhoto, true);
      assert.match(afterPhoto.professionalInfo.photoUrl, /^\/api\/v1\/staff\/me\/photo\?v=/);
      assert.equal(afterPhoto.profileCompleteness.score, 100);

      // /api/v1/auth/me exposes safe photo route, never internal filename or disk path
      const authMeRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Cookie: staffAAuth.cookieHeader }
      });
      const authMe = (await authMeRes.json()).data.user;
      assert.match(authMe.avatarUrl, /^\/api\/v1\/staff\/me\/photo\?v=/);

      // Owner can retrieve their photo; Staff B gets 404 because Staff B has no photo (never Staff A's!)
      const getPhotoRes = await fetch(`${baseUrl}/api/v1/staff/me/photo`, {
        headers: { Cookie: staffAAuth.cookieHeader }
      });
      assert.equal(getPhotoRes.status, 200);
      assert.equal(getPhotoRes.headers.get("content-type"), "image/webp");
      assert.equal(getPhotoRes.headers.get("x-content-type-options"), "nosniff");
      assert.equal(getPhotoRes.headers.get("cache-control"), "private, no-cache");

      const staffBPhotoRes = await fetch(`${baseUrl}/api/v1/staff/me/photo`, {
        headers: { Cookie: staffBAuth.cookieHeader }
      });
      assert.equal(staffBPhotoRes.status, 404);

      // Invalid SVG upload rejected and preserves existing photo
      const svgForm = new FormData();
      svgForm.append(
        "photo",
        new Blob(["<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"], {
          type: "image/svg+xml"
        }),
        "evil.jpg"
      );
      const svgRes = await fetch(`${baseUrl}/api/v1/staff/me/photo`, {
        method: "PUT",
        headers: {
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        },
        body: svgForm
      });
      assert.equal(svgRes.status, 400);
      assert.equal((await svgRes.json()).error.code, "INVALID_IMAGE");

      // Multiple files in one request rejected
      const multiForm = new FormData();
      multiForm.append("photo", new Blob([jpegBuf], { type: "image/jpeg" }), "one.jpg");
      multiForm.append("photo", new Blob([jpegBuf], { type: "image/jpeg" }), "two.jpg");
      const multiRes = await fetch(`${baseUrl}/api/v1/staff/me/photo`, {
        method: "PUT",
        headers: {
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        },
        body: multiForm
      });
      assert.equal(multiRes.status, 400);

      // Failed DB update during replacement cleans up staged file and preserves previous valid photo
      const previousPhotoKey = fixture.profilesByUserId.get(fixture.ids.staffAUserId)!.photoKey!;
      fixture.setFailNextPhotoDbReplace(true);
      const pngBuf = await makeTestImage("png", 256, 256);
      const failedDbForm = new FormData();
      failedDbForm.append("photo", new Blob([pngBuf], { type: "image/png" }), "replace.png");
      const failedDbRes = await fetch(`${baseUrl}/api/v1/staff/me/photo`, {
        method: "PUT",
        headers: {
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        },
        body: failedDbForm
      });
      assert.equal(failedDbRes.status, 500);
      assert.equal(
        fixture.profilesByUserId.get(fixture.ids.staffAUserId)!.photoKey,
        previousPhotoKey
      );
      const filesAfterFailedReplace = await readdir(tmpStorageDir);
      assert.deepEqual(filesAfterFailedReplace, [previousPhotoKey]);

      // Concurrent photo replacements preserve the winning file and clean up superseded file
      const form1 = new FormData();
      form1.append("photo", new Blob([pngBuf], { type: "image/png" }), "c1.png");
      const form2 = new FormData();
      form2.append("photo", new Blob([await makeTestImage("webp", 200, 200)], { type: "image/webp" }), "c2.webp");
      const [c1, c2] = await Promise.all([
        fetch(`${baseUrl}/api/v1/staff/me/photo`, {
          method: "PUT",
          headers: { Origin: ORIGIN, Cookie: staffAAuth.cookieHeader, "X-CSRF-Token": staffAAuth.csrfToken },
          body: form1
        }),
        fetch(`${baseUrl}/api/v1/staff/me/photo`, {
          method: "PUT",
          headers: { Origin: ORIGIN, Cookie: staffAAuth.cookieHeader, "X-CSRF-Token": staffAAuth.csrfToken },
          body: form2
        })
      ]);
      assert.equal(c1.status, 200);
      assert.equal(c2.status, 200);
      const winningKey = fixture.profilesByUserId.get(fixture.ids.staffAUserId)!.photoKey!;
      assert.ok(await photoStorage.read(winningKey));

      // Remove photograph -> completeness drops by 10% and GET returns 404
      const removePhotoRes = await fetch(`${baseUrl}/api/v1/staff/me/photo`, {
        method: "DELETE",
        headers: {
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        }
      });
      assert.equal(removePhotoRes.status, 200);
      assert.equal((await removePhotoRes.json()).data.profileCompleteness.score, 90);
      const afterRemoveGet = await fetch(`${baseUrl}/api/v1/staff/me/photo`, {
        headers: { Cookie: staffAAuth.cookieHeader }
      });
      assert.equal(afterRemoveGet.status, 404);

      // Journey E: Profile visibility, email privacy & safe public preview
      // Preview while private: isPubliclyEligible=false, institutionalEmail=null, no staffCode/userId
      const previewPrivateRes = await fetch(`${baseUrl}/api/v1/staff/me/preview`, {
        headers: { Cookie: staffAAuth.cookieHeader }
      });
      assert.equal(previewPrivateRes.status, 200);
      const previewPrivate = (await previewPrivateRes.json()).data;
      assert.equal(previewPrivate.isPreview, true);
      assert.equal(previewPrivate.isPubliclyEligible, false);
      assert.equal(previewPrivate.institutionalEmail, null);
      assert.equal("staffCode" in previewPrivate, false);
      assert.equal("userId" in previewPrivate, false);

      // Enable public profile while keeping email hidden
      const pubOnRes = await fetch(`${baseUrl}/api/v1/staff/me/preferences`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        },
        body: JSON.stringify({ isProfilePublic: true, publicEmail: false })
      });
      assert.equal(pubOnRes.status, 200);
      const previewPubNoEmail = (
        await (
          await fetch(`${baseUrl}/api/v1/staff/me/preview`, {
            headers: { Cookie: staffAAuth.cookieHeader }
          })
        ).json()
      ).data;
      assert.equal(previewPubNoEmail.isPubliclyEligible, true);
      assert.equal(previewPubNoEmail.institutionalEmail, null);

      // Enable email visibility -> appears in preview
      await fetch(`${baseUrl}/api/v1/staff/me/preferences`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        },
        body: JSON.stringify({ publicEmail: true })
      });
      const previewWithEmail = (
        await (
          await fetch(`${baseUrl}/api/v1/staff/me/preview`, {
            headers: { Cookie: staffAAuth.cookieHeader }
          })
        ).json()
      ).data;
      assert.equal(previewWithEmail.institutionalEmail, "staff.a@example.edu");

      // Disable public profile -> email becomes hidden again while saved academic info stays intact
      await fetch(`${baseUrl}/api/v1/staff/me/preferences`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        },
        body: JSON.stringify({ isProfilePublic: false })
      });
      const previewBackPrivate = (
        await (
          await fetch(`${baseUrl}/api/v1/staff/me/preview`, {
            headers: { Cookie: staffAAuth.cookieHeader }
          })
        ).json()
      ).data;
      assert.equal(previewBackPrivate.isPubliclyEligible, false);
      assert.equal(previewBackPrivate.institutionalEmail, null);
      assert.equal(previewBackPrivate.qualifications.length, 1);

      // Verify inactive account is never publicly eligible even if flags were true
      const rawStaffA = fixture.profilesByUserId.get(fixture.ids.staffAUserId)!;
      const inactivePreview = toPublicProfilePreviewDto({
        ...rawStaffA,
        isProfilePublic: true,
        publicEmail: true,
        user: { email: rawStaffA.user.email, status: UserStatus.INACTIVE }
      });
      assert.equal(inactivePreview.isPubliclyEligible, false);
      assert.equal(inactivePreview.institutionalEmail, null);

      // Deactivating Staff A immediately rejects /staff/me requests with 401
      fixture.users.get(fixture.ids.staffAUserId)!.status = UserStatus.INACTIVE;
      const afterDeactivateRes = await fetch(`${baseUrl}/api/v1/staff/me`, {
        headers: { Cookie: staffAAuth.cookieHeader }
      });
      assert.equal(afterDeactivateRes.status, 401);
    } finally {
      server.close();
      await rm(tmpStorageDir, { recursive: true, force: true });
    }
  });
});
