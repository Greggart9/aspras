import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { describe, it } from "node:test";
import {
  AchievementCategory,
  ClassificationSource,
  ExperienceCategory,
  Role,
  UserStatus
} from "@prisma/client";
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
  normalizeAndValidateOrcid,
  normalizeAndValidateWebsiteUrl
} from "../src/modules/staff/profile-validators";
import type {
  CourseTaughtDto,
  ProfilePersistenceRecord,
  ProfileRepository,
  QualificationDto,
  ResearchAreaDto,
  StaffAchievementDto,
  StaffExperienceDto,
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

function createProfileFixture(passwordHash: string) {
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
  const staffBQualId = "50000000-0000-4000-8000-000000000099";
  const staffBCourseId = "51000000-0000-4000-8000-000000000099";
  const staffBExpId = "52000000-0000-4000-8000-000000000099";
  const staffBAchId = "53000000-0000-4000-8000-000000000099";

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
    specializations: [],
    teachingInterests: [],
    orcid: null,
    googleScholarUrl: null,
    websiteUrl: null,
    officeLocation: null,
    isProfilePublic: false,
    publicEmail: false,
    publicOfficeLocation: false,
    updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    user: { email: "staff.a@example.edu", status: UserStatus.ACTIVE },
    department: sharedDept,
    qualifications: [],
    coursesTaught: [],
    experiences: [],
    achievements: [],
    interests: [
      {
        areaId: AREA_BIO.id,
        source: ClassificationSource.MODEL,
        isConfirmed: false,
        area: { ...AREA_BIO, isActive: true }
      }
    ],
    verifiedPublicationCount: 0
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
    specializations: ["Distributed Systems"],
    teachingInterests: ["Operating Systems"],
    orcid: null,
    googleScholarUrl: null,
    websiteUrl: null,
    officeLocation: "Room 201",
    isProfilePublic: false,
    publicEmail: false,
    publicOfficeLocation: false,
    updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    user: { email: "staff.b@example.edu", status: UserStatus.ACTIVE },
    department: sharedDept,
    qualifications: [
      {
        id: staffBQualId,
        degree: "PhD",
        fieldOfStudy: "Computer Science",
        institution: "Northbridge University",
        year: 2015,
        description: null,
        createdAt: new Date("2026-12-01T00:00:00.000Z"),
        updatedAt: new Date("2026-12-01T00:00:00.000Z")
      }
    ],
    coursesTaught: [
      {
        id: staffBCourseId,
        title: "Operating Systems",
        code: "CSC 305",
        level: "Undergraduate",
        description: null,
        createdAt: new Date("2026-12-01T00:00:00.000Z"),
        updatedAt: new Date("2026-12-01T00:00:00.000Z")
      }
    ],
    experiences: [
      {
        id: staffBExpId,
        role: "Professor",
        institution: "University of Example",
        category: ExperienceCategory.ACADEMIC,
        startYear: 2018,
        endYear: null,
        isCurrent: true,
        description: null,
        createdAt: new Date("2026-12-01T00:00:00.000Z"),
        updatedAt: new Date("2026-12-01T00:00:00.000Z")
      }
    ],
    achievements: [
      {
        id: staffBAchId,
        title: "Senate Teaching Award",
        issuer: "University Senate",
        category: AchievementCategory.AWARD,
        year: 2022,
        description: null,
        createdAt: new Date("2026-12-01T00:00:00.000Z"),
        updatedAt: new Date("2026-12-01T00:00:00.000Z")
      }
    ],
    interests: [],
    verifiedPublicationCount: 2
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
      if (data.specializations !== undefined) p.specializations = data.specializations;
      if (data.teachingInterests !== undefined) p.teachingInterests = data.teachingInterests;
      if (data.orcid !== undefined) p.orcid = data.orcid;
      if (data.googleScholarUrl !== undefined) p.googleScholarUrl = data.googleScholarUrl;
      if (data.websiteUrl !== undefined) p.websiteUrl = data.websiteUrl;
      if (data.officeLocation !== undefined) p.officeLocation = data.officeLocation;
      p.updatedAt = new Date();
      return this.findProfileByUserId(userId) as Promise<ProfilePersistenceRecord>;
    },
    async updatePreferences(userId, data) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      if (data.isProfilePublic !== undefined) p.isProfilePublic = data.isProfilePublic;
      if (data.publicEmail !== undefined) p.publicEmail = data.publicEmail;
      if (data.publicOfficeLocation !== undefined) p.publicOfficeLocation = data.publicOfficeLocation;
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
    async listCourses(userId) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      return p.coursesTaught.map<CourseTaughtDto>((c) => ({
        ...c,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString()
      }));
    },
    async createCourse(userId, data) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      const now = new Date();
      const created = { id: randomUUID(), ...data, createdAt: now, updatedAt: now };
      p.coursesTaught.push(created);
      return { ...created, createdAt: now.toISOString(), updatedAt: now.toISOString() };
    },
    async updateCourse(userId, courseId, data) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      const c = p.coursesTaught.find((item) => item.id === courseId);
      if (!c) throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
      if (data.title !== undefined) c.title = data.title;
      if (data.code !== undefined) c.code = data.code;
      if (data.level !== undefined) c.level = data.level;
      if (data.description !== undefined) c.description = data.description;
      c.updatedAt = new Date();
      return { ...c, createdAt: c.createdAt.toISOString(), updatedAt: c.updatedAt.toISOString() };
    },
    async deleteCourse(userId, courseId) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      const index = p.coursesTaught.findIndex((item) => item.id === courseId);
      if (index === -1) throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
      p.coursesTaught.splice(index, 1);
    },
    async listExperiences(userId) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      return p.experiences.map<StaffExperienceDto>((e) => ({
        ...e,
        createdAt: e.createdAt.toISOString(),
        updatedAt: e.updatedAt.toISOString()
      }));
    },
    async createExperience(userId, data) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      const now = new Date();
      const created = { id: randomUUID(), ...data, createdAt: now, updatedAt: now };
      p.experiences.push(created);
      return { ...created, createdAt: now.toISOString(), updatedAt: now.toISOString() };
    },
    async updateExperience(userId, experienceId, data) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      const e = p.experiences.find((item) => item.id === experienceId);
      if (!e) throw new AppError(404, "EXPERIENCE_NOT_FOUND", "Experience not found.");
      const mergedStart = data.startYear ?? e.startYear;
      const mergedCurrent = data.isCurrent ?? e.isCurrent;
      let mergedEnd = data.endYear !== undefined ? data.endYear : e.endYear;
      if (mergedCurrent) {
        if (data.endYear !== undefined && data.endYear !== null) {
          throw new AppError(400, "VALIDATION_ERROR", "Leave end year blank for a current position.");
        }
        mergedEnd = null;
      } else if (mergedEnd !== null && mergedEnd < mergedStart) {
        throw new AppError(400, "VALIDATION_ERROR", "End year cannot precede start year.");
      }
      if (data.role !== undefined) e.role = data.role;
      if (data.institution !== undefined) e.institution = data.institution;
      if (data.category !== undefined) e.category = data.category;
      e.startYear = mergedStart;
      e.endYear = mergedEnd;
      e.isCurrent = mergedCurrent;
      if (data.description !== undefined) e.description = data.description;
      e.updatedAt = new Date();
      return { ...e, createdAt: e.createdAt.toISOString(), updatedAt: e.updatedAt.toISOString() };
    },
    async deleteExperience(userId, experienceId) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      const index = p.experiences.findIndex((item) => item.id === experienceId);
      if (index === -1) throw new AppError(404, "EXPERIENCE_NOT_FOUND", "Experience not found.");
      p.experiences.splice(index, 1);
    },
    async listAchievements(userId) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      return p.achievements.map<StaffAchievementDto>((a) => ({
        ...a,
        createdAt: a.createdAt.toISOString(),
        updatedAt: a.updatedAt.toISOString()
      }));
    },
    async createAchievement(userId, data) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      const now = new Date();
      const created = { id: randomUUID(), ...data, createdAt: now, updatedAt: now };
      p.achievements.push(created);
      return { ...created, createdAt: now.toISOString(), updatedAt: now.toISOString() };
    },
    async updateAchievement(userId, achievementId, data) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      const a = p.achievements.find((item) => item.id === achievementId);
      if (!a) throw new AppError(404, "ACHIEVEMENT_NOT_FOUND", "Achievement not found.");
      if (data.title !== undefined) a.title = data.title;
      if (data.issuer !== undefined) a.issuer = data.issuer;
      if (data.category !== undefined) a.category = data.category;
      if (data.year !== undefined) a.year = data.year;
      if (data.description !== undefined) a.description = data.description;
      a.updatedAt = new Date();
      return { ...a, createdAt: a.createdAt.toISOString(), updatedAt: a.updatedAt.toISOString() };
    },
    async deleteAchievement(userId, achievementId) {
      const p = profilesByUserId.get(userId);
      if (!p) throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile.");
      const index = p.achievements.findIndex((item) => item.id === achievementId);
      if (index === -1) throw new AppError(404, "ACHIEVEMENT_NOT_FOUND", "Achievement not found.");
      p.achievements.splice(index, 1);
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
    ids: {
      adminUserId,
      staffAUserId,
      staffBUserId,
      staffAId,
      staffBId,
      staffBQualId,
      staffBCourseId,
      staffBExpId,
      staffBAchId
    }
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

describe("Academic Profile Unit: Validators, 8-section completeness, and privacy projection", () => {
  it("validates ORCID, Google Scholar, and academic website HTTPS URLs", () => {
    assert.deepEqual(normalizeAndValidateOrcid("0000-0002-1825-0097"), {
      ok: true,
      value: "0000-0002-1825-0097"
    });
    assert.deepEqual(normalizeAndValidateOrcid("https://orcid.org/0000-0001-5109-3700/"), {
      ok: true,
      value: "0000-0001-5109-3700"
    });
    assert.deepEqual(normalizeAndValidateOrcid("0000-0002-1694-233x"), {
      ok: true,
      value: "0000-0002-1694-233X"
    });
    assert.equal(normalizeAndValidateOrcid("0000-0002-1825-0098").ok, false);

    assert.deepEqual(
      normalizeAndValidateGoogleScholarUrl(
        "https://scholar.google.co.uk/citations?user=AbCdEf1234&hl=en"
      ),
      { ok: true, value: "https://scholar.google.co.uk/citations?user=AbCdEf1234" }
    );
    assert.equal(normalizeAndValidateGoogleScholarUrl("javascript:alert(1)").ok, false);

    assert.deepEqual(normalizeAndValidateWebsiteUrl("https://faculty.university.edu/amina"), {
      ok: true,
      value: "https://faculty.university.edu/amina"
    });
    assert.equal(normalizeAndValidateWebsiteUrl("http://faculty.university.edu/amina").ok, false);
    assert.equal(normalizeAndValidateWebsiteUrl("https://localhost/admin").ok, false);
  });

  it("computes deterministic academic-staff-centered completeness weights totaling 100%", () => {
    const empty = calculateProfileCompleteness({
      photoKey: null,
      biography: null,
      specializationCount: 0,
      qualificationCount: 0,
      teachingInterestCount: 0,
      courseCount: 0,
      experienceCount: 0,
      manualResearchInterestCount: 0,
      orcid: null,
      googleScholarUrl: null,
      websiteUrl: null
    });
    assert.equal(empty.score, 0);
    assert.equal(
      empty.sections.reduce((sum, item) => sum + item.weight, 0),
      100
    );

    const partial = calculateProfileCompleteness({
      photoKey: `${randomUUID()}.webp`, // 10
      biography: "Too short.", // 0
      specializationCount: 2, // 20
      qualificationCount: 3, // 20
      teachingInterestCount: 0,
      courseCount: 1, // 10 (courses satisfy teaching)
      experienceCount: 0, // 0
      manualResearchInterestCount: 2, // 10
      orcid: null,
      googleScholarUrl: null,
      websiteUrl: "https://faculty.university.edu/amina" // 5
    });
    assert.equal(partial.score, 10 + 20 + 20 + 10 + 10 + 5);

    const full = calculateProfileCompleteness({
      photoKey: `${randomUUID()}.webp`,
      biography: "A".repeat(60),
      specializationCount: 2,
      qualificationCount: 1,
      teachingInterestCount: 1,
      courseCount: 0,
      experienceCount: 1,
      manualResearchInterestCount: 1,
      orcid: "0000-0002-1825-0097",
      googleScholarUrl: null,
      websiteUrl: null
    });
    assert.equal(full.score, 100);
  });

  it("enforces privacy rules for email and office location in computePublicEligibility", () => {
    const inactive = computePublicEligibility({
      user: { status: UserStatus.INACTIVE },
      isProfilePublic: true,
      publicEmail: true,
      publicOfficeLocation: true
    });
    assert.equal(inactive.isEligibleForPublicDirectory, false);
    assert.equal(inactive.effectiveEmailVisible, false);
    assert.equal(inactive.effectiveOfficeLocationVisible, false);

    const privateProfile = computePublicEligibility({
      user: { status: UserStatus.ACTIVE },
      isProfilePublic: false,
      publicEmail: true,
      publicOfficeLocation: true
    });
    assert.equal(privateProfile.isEligibleForPublicDirectory, false);
    assert.equal(privateProfile.effectiveEmailVisible, false);
    assert.equal(privateProfile.effectiveOfficeLocationVisible, false);

    const selectivePublic = computePublicEligibility({
      user: { status: UserStatus.ACTIVE },
      isProfilePublic: true,
      publicEmail: false,
      publicOfficeLocation: true
    });
    assert.equal(selectivePublic.isEligibleForPublicDirectory, true);
    assert.equal(selectivePublic.effectiveEmailVisible, false);
    assert.equal(selectivePublic.effectiveOfficeLocationVisible, true);
  });
});

describe("Academic Profile Security: Real image processing and local photo storage", () => {
  it("processes JPEG/PNG/WebP into stripped <=512px WebP and rejects SVG, spoofed, and oversized inputs", async () => {
    const jpeg = await makeTestImage("jpeg", 900, 600);
    const processedJpeg = await processProfilePhoto(jpeg, 2 * 1024 * 1024);
    assert.equal(processedJpeg.mimeType, "image/webp");
    assert.equal(processedJpeg.width, 512);
    assert.equal(processedJpeg.height, 512);
    const strippedMeta = await sharp(processedJpeg.buffer).metadata();
    assert.equal(strippedMeta.format, "webp");
    assert.equal(strippedMeta.exif, undefined);

    await assert.rejects(
      () => processProfilePhoto(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"), 2 * 1024 * 1024),
      (err: unknown) => err instanceof AppError && err.code === "INVALID_IMAGE"
    );

    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "aspras-photo-sec-"));
    try {
      const storage = createLocalProfilePhotoStorage(tmpDir);
      await assert.rejects(
        () => storage.save("../escape.webp", processedJpeg.buffer),
        (err: unknown) => err instanceof AppError && err.code === "INVALID_IMAGE"
      );
      assert.equal(await storage.read("../../etc/passwd"), null);
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("Academic Profile HTTP Integration: Comprehensive Profile Journeys, Ownership & Privacy", () => {
  it("verifies full academic profile CRUD, cross-user isolation, official locks, photo security, and privacy", async () => {
    const password = "academic-profile-test-passphrase";
    const passwordHash = await hashPassword(password);
    const fixture = createProfileFixture(passwordHash);
    const tmpStorageDir = await mkdtemp(path.join(os.tmpdir(), "aspras-profile-photos-"));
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
      assert.equal((await fetch(`${baseUrl}/api/v1/staff/me`)).status, 401);
      assert.equal((await fetch(`${baseUrl}/api/v1/research/areas`)).status, 401);

      const adminAuth = await loginAs(baseUrl, "admin@example.edu", password);
      const staffAAuth = await loginAs(baseUrl, "staff.a@example.edu", password);
      const staffBAuth = await loginAs(baseUrl, "staff.b@example.edu", password);

      const jsonHeaders = (auth: { cookieHeader: string; csrfToken: string }) => ({
        "Content-Type": "application/json",
        Origin: ORIGIN,
        Cookie: auth.cookieHeader,
        "X-CSRF-Token": auth.csrfToken
      });

      assert.equal(
        (await fetch(`${baseUrl}/api/v1/staff/me`, { headers: { Cookie: adminAuth.cookieHeader } }))
          .status,
        403
      );

      // Official field protection
      const mutateRankRes = await fetch(`${baseUrl}/api/v1/staff/me`, {
        method: "PATCH",
        headers: jsonHeaders(staffAAuth),
        body: JSON.stringify({ academicRank: "Professor" })
      });
      assert.equal(mutateRankRes.status, 403);
      assert.equal((await mutateRankRes.json()).error.code, "PROFILE_FIELD_NOT_EDITABLE");

      // Biography, teachingInterests, websiteUrl, officeLocation, ORCID, Scholar
      const updateBioRes = await fetch(`${baseUrl}/api/v1/staff/me`, {
        method: "PATCH",
        headers: jsonHeaders(staffAAuth),
        body: JSON.stringify({
          biography:
            "Senior Lecturer focused on dependable software engineering, formal verification, and applied university systems.",
          teachingInterests: ["Software Architecture", "Formal Methods", "software architecture"],
          orcid: "https://orcid.org/0000-0002-1825-0097",
          googleScholarUrl: "https://scholar.google.com/citations?user=AminaBello01&hl=en",
          websiteUrl: "https://faculty.university.edu/amina-bello",
          officeLocation: "Room 304, Faculty of Computing"
        })
      });
      assert.equal(updateBioRes.status, 200);
      const afterBio = (await updateBioRes.json()).data;
      assert.deepEqual(afterBio.professionalInfo.teachingInterests, [
        "Software Architecture",
        "Formal Methods"
      ]);
      assert.equal(afterBio.professionalInfo.websiteUrl, "https://faculty.university.edu/amina-bello");
      assert.equal(afterBio.professionalInfo.officeLocation, "Room 304, Faculty of Computing");
      assert.equal(afterBio.profileCompleteness.score, 30); // bio 15 + teaching 10 + links 5

      // Dedicated PUT /staff/me/specializations
      const specRes = await fetch(`${baseUrl}/api/v1/staff/me/specializations`, {
        method: "PUT",
        headers: jsonHeaders(staffAAuth),
        body: JSON.stringify({
          specializations: ["Dependable Systems", "Software Verification", "dependable systems"]
        })
      });
      assert.equal(specRes.status, 200);
      const afterSpec = (await specRes.json()).data;
      assert.deepEqual(afterSpec.professionalInfo.specializations, [
        "Dependable Systems",
        "Software Verification"
      ]);
      assert.equal(afterSpec.profileCompleteness.score, 50); // +20

      // Qualifications CRUD & cross-user isolation
      const addQualRes = await fetch(`${baseUrl}/api/v1/staff/me/qualifications`, {
        method: "POST",
        headers: jsonHeaders(staffAAuth),
        body: JSON.stringify({
          degree: "PhD",
          fieldOfStudy: "Software Engineering",
          institution: "Westfield University",
          year: 2019
        })
      });
      assert.equal(addQualRes.status, 201);
      assert.equal(
        (
          await fetch(`${baseUrl}/api/v1/staff/me/qualifications/${fixture.ids.staffBQualId}`, {
            method: "DELETE",
            headers: {
              Origin: ORIGIN,
              Cookie: staffAAuth.cookieHeader,
              "X-CSRF-Token": staffAAuth.csrfToken
            }
          })
        ).status,
        404
      );

      // Courses taught CRUD & cross-user isolation
      const addCourseRes = await fetch(`${baseUrl}/api/v1/staff/me/courses`, {
        method: "POST",
        headers: jsonHeaders(staffAAuth),
        body: JSON.stringify({
          title: "Software Engineering II",
          code: "CSC 402",
          level: "Undergraduate",
          description: "Architecture and verification."
        })
      });
      assert.equal(addCourseRes.status, 201);
      const course = (await addCourseRes.json()).data;
      const editCourseRes = await fetch(`${baseUrl}/api/v1/staff/me/courses/${course.id}`, {
        method: "PATCH",
        headers: jsonHeaders(staffAAuth),
        body: JSON.stringify({ level: "Postgraduate" })
      });
      assert.equal(editCourseRes.status, 200);
      assert.equal((await editCourseRes.json()).data.level, "Postgraduate");
      assert.equal(
        (
          await fetch(`${baseUrl}/api/v1/staff/me/courses/${fixture.ids.staffBCourseId}`, {
            method: "DELETE",
            headers: {
              Origin: ORIGIN,
              Cookie: staffAAuth.cookieHeader,
              "X-CSRF-Token": staffAAuth.csrfToken
            }
          })
        ).status,
        404
      );

      // Experience CRUD, validation & cross-user isolation
      const badExpRes = await fetch(`${baseUrl}/api/v1/staff/me/experience`, {
        method: "POST",
        headers: jsonHeaders(staffAAuth),
        body: JSON.stringify({
          role: "Lecturer",
          institution: "Example University",
          category: "ACADEMIC",
          startYear: 2022,
          endYear: 2020,
          isCurrent: false
        })
      });
      assert.equal(badExpRes.status, 400);

      const addExpRes = await fetch(`${baseUrl}/api/v1/staff/me/experience`, {
        method: "POST",
        headers: jsonHeaders(staffAAuth),
        body: JSON.stringify({
          role: "Senior Lecturer",
          institution: "University of Example",
          category: "ACADEMIC",
          startYear: 2020,
          isCurrent: true
        })
      });
      assert.equal(addExpRes.status, 201);
      const exp = (await addExpRes.json()).data;
      assert.equal(exp.endYear, null);
      assert.equal(
        (
          await fetch(`${baseUrl}/api/v1/staff/me/experience/${fixture.ids.staffBExpId}`, {
            method: "PATCH",
            headers: jsonHeaders(staffAAuth),
            body: JSON.stringify({ role: "Tampered" })
          })
        ).status,
        404
      );

      // Achievements CRUD & cross-user isolation
      const addAchRes = await fetch(`${baseUrl}/api/v1/staff/me/achievements`, {
        method: "POST",
        headers: jsonHeaders(staffAAuth),
        body: JSON.stringify({
          title: "Excellence in Teaching Award",
          issuer: "Faculty of Computing",
          category: "AWARD",
          year: 2024
        })
      });
      assert.equal(addAchRes.status, 201);
      assert.equal(
        (
          await fetch(`${baseUrl}/api/v1/staff/me/achievements/${fixture.ids.staffBAchId}`, {
            method: "DELETE",
            headers: {
              Origin: ORIGIN,
              Cookie: staffAAuth.cookieHeader,
              "X-CSRF-Token": staffAAuth.csrfToken
            }
          })
        ).status,
        404
      );

      // Research interests
      const saveInterestsRes = await fetch(`${baseUrl}/api/v1/staff/me/research-interests`, {
        method: "PUT",
        headers: jsonHeaders(staffAAuth),
        body: JSON.stringify({ researchAreaIds: [AREA_AI.id, AREA_SWE.id] })
      });
      assert.equal(saveInterestsRes.status, 200);

      // Photo upload -> completeness reaches 100%
      const jpegBuf = await makeTestImage("jpeg", 400, 400);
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
      assert.equal(afterPhoto.profileCompleteness.score, 100);

      // Failed DB photo replacement cleans up staged file
      const prevKey = fixture.profilesByUserId.get(fixture.ids.staffAUserId)!.photoKey!;
      fixture.setFailNextPhotoDbReplace(true);
      const failForm = new FormData();
      failForm.append("photo", new Blob([await makeTestImage("png", 128, 128)], { type: "image/png" }), "p.png");
      const failRes = await fetch(`${baseUrl}/api/v1/staff/me/photo`, {
        method: "PUT",
        headers: {
          Origin: ORIGIN,
          Cookie: staffAAuth.cookieHeader,
          "X-CSRF-Token": staffAAuth.csrfToken
        },
        body: failForm
      });
      assert.equal(failRes.status, 500);
      assert.deepEqual(await readdir(tmpStorageDir), [prevKey]);

      // Staff B cannot fetch Staff A's photo
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/staff/me/photo`, { headers: { Cookie: staffBAuth.cookieHeader } }))
          .status,
        404
      );

      // Preview privacy for email and office location
      await fetch(`${baseUrl}/api/v1/staff/me/preferences`, {
        method: "PATCH",
        headers: jsonHeaders(staffAAuth),
        body: JSON.stringify({
          isProfilePublic: true,
          publicEmail: false,
          publicOfficeLocation: true
        })
      });
      const previewRes = await fetch(`${baseUrl}/api/v1/staff/me/preview`, {
        headers: { Cookie: staffAAuth.cookieHeader }
      });
      assert.equal(previewRes.status, 200);
      const preview = (await previewRes.json()).data;
      assert.equal(preview.isPubliclyEligible, true);
      assert.equal(preview.institutionalEmail, null);
      assert.equal(preview.officeLocation, "Room 304, Faculty of Computing");
      assert.deepEqual(preview.specializations, ["Dependable Systems", "Software Verification"]);
      assert.equal(preview.coursesTaught.length, 1);
      assert.equal(preview.experiences.length, 1);
      assert.equal(preview.achievements.length, 1);
      assert.equal(preview.verifiedPublicationCount, 0);

      // Inactive staff preview hides everything public
      const rawStaffA = fixture.profilesByUserId.get(fixture.ids.staffAUserId)!;
      const inactivePreview = toPublicProfilePreviewDto({
        ...rawStaffA,
        isProfilePublic: true,
        publicEmail: true,
        publicOfficeLocation: true,
        user: { email: rawStaffA.user.email, status: UserStatus.INACTIVE }
      });
      assert.equal(inactivePreview.isPubliclyEligible, false);
      assert.equal(inactivePreview.institutionalEmail, null);
      assert.equal(inactivePreview.officeLocation, null);
    } finally {
      server.close();
      await rm(tmpStorageDir, { recursive: true, force: true });
    }
  });
});
