import {
  ClassificationSource,
  Prisma,
  PublicationStatus,
  type AchievementCategory,
  type ExperienceCategory,
  type PrismaClient
} from "@prisma/client";
import { AppError } from "../../utils/api-error";
import { calculatePagination } from "../../utils/pagination";
import type {
  CourseTaughtDto,
  CourseTaughtInputData,
  ProfilePersistenceRecord,
  ProfileRepository,
  QualificationDto,
  QualificationInputData,
  ResearchAreaDto,
  ResearchAreaListParams,
  StaffAchievementDto,
  StaffAchievementInputData,
  StaffExperienceDto,
  StaffExperienceInputData,
  StaffResearchInterestDto,
  UpdateCourseTaughtInputData,
  UpdateProfilePreferencesData,
  UpdateQualificationInputData,
  UpdateSelfProfileData,
  UpdateStaffAchievementInputData,
  UpdateStaffExperienceInputData
} from "./profile.types";

const profileSelect = Prisma.validator<Prisma.AcademicStaffSelect>()({
  id: true,
  userId: true,
  staffCode: true,
  academicTitle: true,
  firstName: true,
  middleName: true,
  lastName: true,
  academicRank: true,
  biography: true,
  photoUrl: true,
  specializations: true,
  teachingInterests: true,
  orcid: true,
  scholarUrl: true,
  websiteUrl: true,
  officeLocation: true,
  isProfilePublic: true,
  publicEmail: true,
  publicOfficeLocation: true,
  updatedAt: true,
  user: {
    select: {
      email: true,
      status: true
    }
  },
  department: {
    select: {
      id: true,
      name: true,
      code: true,
      isActive: true,
      faculty: {
        select: {
          id: true,
          name: true,
          code: true,
          isActive: true
        }
      }
    }
  },
  qualifications: {
    select: {
      id: true,
      degree: true,
      fieldOfStudy: true,
      institution: true,
      year: true,
      description: true,
      createdAt: true,
      updatedAt: true
    },
    orderBy: [{ year: "desc" }, { createdAt: "desc" }]
  },
  coursesTaught: {
    select: {
      id: true,
      title: true,
      code: true,
      level: true,
      description: true,
      createdAt: true,
      updatedAt: true
    },
    orderBy: [{ code: "asc" }, { title: "asc" }, { createdAt: "desc" }]
  },
  experiences: {
    select: {
      id: true,
      role: true,
      institution: true,
      category: true,
      startYear: true,
      endYear: true,
      isCurrent: true,
      description: true,
      createdAt: true,
      updatedAt: true
    },
    orderBy: [{ isCurrent: "desc" }, { startYear: "desc" }, { createdAt: "desc" }]
  },
  achievements: {
    select: {
      id: true,
      title: true,
      issuer: true,
      category: true,
      year: true,
      description: true,
      createdAt: true,
      updatedAt: true
    },
    orderBy: [{ year: "desc" }, { createdAt: "desc" }]
  },
  interests: {
    select: {
      areaId: true,
      source: true,
      isConfirmed: true,
      area: {
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          isActive: true
        }
      }
    }
  },
  _count: {
    select: {
      authorships: {
        where: {
          publication: {
            status: PublicationStatus.VERIFIED
          }
        }
      }
    }
  }
});

type ProfileRow = Prisma.AcademicStaffGetPayload<{ select: typeof profileSelect }>;

function toPersistenceRecord(row: ProfileRow): ProfilePersistenceRecord {
  return {
    id: row.id,
    userId: row.userId,
    staffCode: row.staffCode,
    academicTitle: row.academicTitle,
    firstName: row.firstName,
    middleName: row.middleName,
    lastName: row.lastName,
    academicRank: row.academicRank,
    biography: row.biography,
    photoKey: row.photoUrl,
    specializations: row.specializations,
    teachingInterests: row.teachingInterests,
    orcid: row.orcid,
    googleScholarUrl: row.scholarUrl,
    websiteUrl: row.websiteUrl,
    officeLocation: row.officeLocation,
    isProfilePublic: row.isProfilePublic,
    publicEmail: row.publicEmail,
    publicOfficeLocation: row.publicOfficeLocation,
    updatedAt: row.updatedAt,
    user: row.user,
    department: row.department,
    qualifications: row.qualifications,
    coursesTaught: row.coursesTaught,
    experiences: row.experiences,
    achievements: row.achievements,
    interests: row.interests,
    verifiedPublicationCount: row._count.authorships
  };
}

function toQualificationDto(row: {
  id: string;
  degree: string;
  fieldOfStudy: string;
  institution: string;
  year: number;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}): QualificationDto {
  return {
    id: row.id,
    degree: row.degree,
    fieldOfStudy: row.fieldOfStudy,
    institution: row.institution,
    year: row.year,
    description: row.description,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

function toCourseDto(row: {
  id: string;
  title: string;
  code: string | null;
  level: string | null;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}): CourseTaughtDto {
  return {
    id: row.id,
    title: row.title,
    code: row.code,
    level: row.level,
    description: row.description,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

function toExperienceDto(row: {
  id: string;
  role: string;
  institution: string;
  category: ExperienceCategory;
  startYear: number;
  endYear: number | null;
  isCurrent: boolean;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}): StaffExperienceDto {
  return {
    id: row.id,
    role: row.role,
    institution: row.institution,
    category: row.category,
    startYear: row.startYear,
    endYear: row.endYear,
    isCurrent: row.isCurrent,
    description: row.description,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

function toAchievementDto(row: {
  id: string;
  title: string;
  issuer: string;
  category: AchievementCategory;
  year: number | null;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}): StaffAchievementDto {
  return {
    id: row.id,
    title: row.title,
    issuer: row.issuer,
    category: row.category,
    year: row.year,
    description: row.description,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

function sameQualificationKey(
  a: { degree: string; fieldOfStudy: string; institution: string; year: number },
  b: { degree: string; fieldOfStudy: string; institution: string; year: number }
): boolean {
  return (
    a.year === b.year &&
    a.degree.trim().toLowerCase() === b.degree.trim().toLowerCase() &&
    a.fieldOfStudy.trim().toLowerCase() === b.fieldOfStudy.trim().toLowerCase() &&
    a.institution.trim().toLowerCase() === b.institution.trim().toLowerCase()
  );
}

export function createPrismaProfileRepository(prisma: PrismaClient): ProfileRepository {
  async function requireStaffIdForUser(
    client: PrismaClient | Prisma.TransactionClient,
    userId: string
  ): Promise<string> {
    const staff = await client.academicStaff.findUnique({
      where: { userId },
      select: { id: true }
    });
    if (!staff) {
      throw new AppError(
        404,
        "STAFF_PROFILE_NOT_FOUND",
        "No academic staff profile is associated with this account."
      );
    }
    return staff.id;
  }

  return {
    async findProfileByUserId(userId: string) {
      const row = await prisma.academicStaff.findUnique({
        where: { userId },
        select: profileSelect
      });
      return row ? toPersistenceRecord(row) : null;
    },

    async updateProfileFields(userId: string, data: UpdateSelfProfileData) {
      const staffId = await requireStaffIdForUser(prisma, userId);
      const updated = await prisma.academicStaff.update({
        where: { id: staffId },
        data: {
          ...(data.biography !== undefined ? { biography: data.biography } : {}),
          ...(data.specializations !== undefined
            ? { specializations: data.specializations }
            : {}),
          ...(data.teachingInterests !== undefined
            ? { teachingInterests: data.teachingInterests }
            : {}),
          ...(data.orcid !== undefined ? { orcid: data.orcid } : {}),
          ...(data.googleScholarUrl !== undefined ? { scholarUrl: data.googleScholarUrl } : {}),
          ...(data.websiteUrl !== undefined ? { websiteUrl: data.websiteUrl } : {}),
          ...(data.officeLocation !== undefined ? { officeLocation: data.officeLocation } : {})
        },
        select: profileSelect
      });
      return toPersistenceRecord(updated);
    },

    async updatePreferences(userId: string, data: UpdateProfilePreferencesData) {
      const staffId = await requireStaffIdForUser(prisma, userId);
      const updated = await prisma.academicStaff.update({
        where: { id: staffId },
        data: {
          ...(data.isProfilePublic !== undefined
            ? { isProfilePublic: data.isProfilePublic }
            : {}),
          ...(data.publicEmail !== undefined ? { publicEmail: data.publicEmail } : {}),
          ...(data.publicOfficeLocation !== undefined
            ? { publicOfficeLocation: data.publicOfficeLocation }
            : {})
        },
        select: profileSelect
      });
      return toPersistenceRecord(updated);
    },

    async getPhotoKeyByUserId(userId: string) {
      const staff = await prisma.academicStaff.findUnique({
        where: { userId },
        select: { id: true, photoUrl: true }
      });
      if (!staff) return null;
      return { staffId: staff.id, photoKey: staff.photoUrl };
    },

    async replacePhotoKey(userId: string, newKey: string | null) {
      return prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<
          Array<{ id: string; photo_url: string | null }>
        >`
          SELECT "id", "photo_url"
          FROM "academic_staff"
          WHERE "user_id" = ${userId}
          FOR UPDATE
        `;

        const current = locked[0];
        if (!current) {
          throw new AppError(
            404,
            "STAFF_PROFILE_NOT_FOUND",
            "No academic staff profile is associated with this account."
          );
        }

        const updated = await tx.academicStaff.update({
          where: { id: current.id },
          data: { photoUrl: newKey },
          select: profileSelect
        });

        return {
          staffId: current.id,
          previousKey: current.photo_url,
          profile: toPersistenceRecord(updated)
        };
      });
    },

    async listQualifications(userId: string) {
      const staffId = await requireStaffIdForUser(prisma, userId);
      const rows = await prisma.qualification.findMany({
        where: { staffId },
        orderBy: [{ year: "desc" }, { createdAt: "desc" }]
      });
      return rows.map(toQualificationDto);
    },

    async createQualification(userId: string, data: QualificationInputData) {
      return prisma.$transaction(async (tx) => {
        const staffId = await requireStaffIdForUser(tx, userId);
        const existing = await tx.qualification.findMany({
          where: { staffId, year: data.year },
          select: { id: true, degree: true, fieldOfStudy: true, institution: true, year: true }
        });

        if (existing.some((item) => sameQualificationKey(item, data))) {
          throw new AppError(
            409,
            "DUPLICATE_QUALIFICATION",
            "An identical qualification with the same degree, field of study, institution, and year already exists on your profile."
          );
        }

        const created = await tx.qualification.create({
          data: {
            staffId,
            degree: data.degree,
            fieldOfStudy: data.fieldOfStudy,
            institution: data.institution,
            year: data.year,
            description: data.description
          }
        });
        return toQualificationDto(created);
      });
    },

    async updateQualification(
      userId: string,
      qualificationId: string,
      data: UpdateQualificationInputData
    ) {
      return prisma.$transaction(async (tx) => {
        const staffId = await requireStaffIdForUser(tx, userId);
        const existing = await tx.qualification.findFirst({
          where: { id: qualificationId, staffId }
        });

        if (!existing) {
          throw new AppError(
            404,
            "QUALIFICATION_NOT_FOUND",
            "Qualification could not be found on your profile."
          );
        }

        const merged = {
          degree: data.degree ?? existing.degree,
          fieldOfStudy: data.fieldOfStudy ?? existing.fieldOfStudy,
          institution: data.institution ?? existing.institution,
          year: data.year ?? existing.year
        };

        const siblings = await tx.qualification.findMany({
          where: { staffId, year: merged.year, id: { not: qualificationId } },
          select: { id: true, degree: true, fieldOfStudy: true, institution: true, year: true }
        });

        if (siblings.some((item) => sameQualificationKey(item, merged))) {
          throw new AppError(
            409,
            "DUPLICATE_QUALIFICATION",
            "An identical qualification with the same degree, field of study, institution, and year already exists on your profile."
          );
        }

        const updated = await tx.qualification.update({
          where: { id: qualificationId },
          data: {
            ...(data.degree !== undefined ? { degree: data.degree } : {}),
            ...(data.fieldOfStudy !== undefined ? { fieldOfStudy: data.fieldOfStudy } : {}),
            ...(data.institution !== undefined ? { institution: data.institution } : {}),
            ...(data.year !== undefined ? { year: data.year } : {}),
            ...(data.description !== undefined ? { description: data.description } : {})
          }
        });

        return toQualificationDto(updated);
      });
    },

    async deleteQualification(userId: string, qualificationId: string) {
      const staffId = await requireStaffIdForUser(prisma, userId);
      const deleted = await prisma.qualification.deleteMany({
        where: { id: qualificationId, staffId }
      });

      if (deleted.count === 0) {
        throw new AppError(
          404,
          "QUALIFICATION_NOT_FOUND",
          "Qualification could not be found on your profile."
        );
      }
    },

    // Courses taught
    async listCourses(userId: string) {
      const staffId = await requireStaffIdForUser(prisma, userId);
      const rows = await prisma.courseTaught.findMany({
        where: { staffId },
        orderBy: [{ code: "asc" }, { title: "asc" }, { createdAt: "desc" }]
      });
      return rows.map(toCourseDto);
    },

    async createCourse(userId: string, data: CourseTaughtInputData) {
      const staffId = await requireStaffIdForUser(prisma, userId);
      const created = await prisma.courseTaught.create({
        data: {
          staffId,
          title: data.title,
          code: data.code,
          level: data.level,
          description: data.description
        }
      });
      return toCourseDto(created);
    },

    async updateCourse(userId: string, courseId: string, data: UpdateCourseTaughtInputData) {
      return prisma.$transaction(async (tx) => {
        const staffId = await requireStaffIdForUser(tx, userId);
        const existing = await tx.courseTaught.findFirst({
          where: { id: courseId, staffId }
        });
        if (!existing) {
          throw new AppError(404, "COURSE_NOT_FOUND", "Course could not be found on your profile.");
        }

        const updated = await tx.courseTaught.update({
          where: { id: courseId },
          data: {
            ...(data.title !== undefined ? { title: data.title } : {}),
            ...(data.code !== undefined ? { code: data.code } : {}),
            ...(data.level !== undefined ? { level: data.level } : {}),
            ...(data.description !== undefined ? { description: data.description } : {})
          }
        });
        return toCourseDto(updated);
      });
    },

    async deleteCourse(userId: string, courseId: string) {
      const staffId = await requireStaffIdForUser(prisma, userId);
      const deleted = await prisma.courseTaught.deleteMany({
        where: { id: courseId, staffId }
      });
      if (deleted.count === 0) {
        throw new AppError(404, "COURSE_NOT_FOUND", "Course could not be found on your profile.");
      }
    },

    // Academic & professional experience
    async listExperiences(userId: string) {
      const staffId = await requireStaffIdForUser(prisma, userId);
      const rows = await prisma.staffExperience.findMany({
        where: { staffId },
        orderBy: [{ isCurrent: "desc" }, { startYear: "desc" }, { createdAt: "desc" }]
      });
      return rows.map(toExperienceDto);
    },

    async createExperience(userId: string, data: StaffExperienceInputData) {
      const staffId = await requireStaffIdForUser(prisma, userId);
      const created = await prisma.staffExperience.create({
        data: {
          staffId,
          role: data.role,
          institution: data.institution,
          category: data.category,
          startYear: data.startYear,
          endYear: data.isCurrent ? null : data.endYear,
          isCurrent: data.isCurrent,
          description: data.description
        }
      });
      return toExperienceDto(created);
    },

    async updateExperience(
      userId: string,
      experienceId: string,
      data: UpdateStaffExperienceInputData
    ) {
      return prisma.$transaction(async (tx) => {
        const staffId = await requireStaffIdForUser(tx, userId);
        const existing = await tx.staffExperience.findFirst({
          where: { id: experienceId, staffId }
        });
        if (!existing) {
          throw new AppError(
            404,
            "EXPERIENCE_NOT_FOUND",
            "Experience record could not be found on your profile."
          );
        }

        const mergedStartYear = data.startYear ?? existing.startYear;
        const mergedIsCurrent = data.isCurrent ?? existing.isCurrent;
        let mergedEndYear = data.endYear !== undefined ? data.endYear : existing.endYear;

        if (mergedIsCurrent) {
          if (data.endYear !== undefined && data.endYear !== null) {
            throw new AppError(
              400,
              "VALIDATION_ERROR",
              "Leave end year blank for a current position.",
              [
                {
                  field: "body.endYear",
                  message: "Leave end year blank for a current position.",
                  code: "custom"
                }
              ]
            );
          }
          mergedEndYear = null;
        } else if (mergedEndYear !== null && mergedEndYear < mergedStartYear) {
          throw new AppError(
            400,
            "VALIDATION_ERROR",
            "End year cannot precede start year.",
            [
              {
                field: "body.endYear",
                message: "End year cannot precede start year.",
                code: "custom"
              }
            ]
          );
        }

        const updated = await tx.staffExperience.update({
          where: { id: experienceId },
          data: {
            ...(data.role !== undefined ? { role: data.role } : {}),
            ...(data.institution !== undefined ? { institution: data.institution } : {}),
            ...(data.category !== undefined ? { category: data.category } : {}),
            startYear: mergedStartYear,
            endYear: mergedEndYear,
            isCurrent: mergedIsCurrent,
            ...(data.description !== undefined ? { description: data.description } : {})
          }
        });
        return toExperienceDto(updated);
      });
    },

    async deleteExperience(userId: string, experienceId: string) {
      const staffId = await requireStaffIdForUser(prisma, userId);
      const deleted = await prisma.staffExperience.deleteMany({
        where: { id: experienceId, staffId }
      });
      if (deleted.count === 0) {
        throw new AppError(
          404,
          "EXPERIENCE_NOT_FOUND",
          "Experience record could not be found on your profile."
        );
      }
    },

    // Professional achievements
    async listAchievements(userId: string) {
      const staffId = await requireStaffIdForUser(prisma, userId);
      const rows = await prisma.staffAchievement.findMany({
        where: { staffId },
        orderBy: [{ year: "desc" }, { createdAt: "desc" }]
      });
      return rows.map(toAchievementDto);
    },

    async createAchievement(userId: string, data: StaffAchievementInputData) {
      const staffId = await requireStaffIdForUser(prisma, userId);
      const created = await prisma.staffAchievement.create({
        data: {
          staffId,
          title: data.title,
          issuer: data.issuer,
          category: data.category,
          year: data.year,
          description: data.description
        }
      });
      return toAchievementDto(created);
    },

    async updateAchievement(
      userId: string,
      achievementId: string,
      data: UpdateStaffAchievementInputData
    ) {
      return prisma.$transaction(async (tx) => {
        const staffId = await requireStaffIdForUser(tx, userId);
        const existing = await tx.staffAchievement.findFirst({
          where: { id: achievementId, staffId }
        });
        if (!existing) {
          throw new AppError(
            404,
            "ACHIEVEMENT_NOT_FOUND",
            "Achievement record could not be found on your profile."
          );
        }

        const updated = await tx.staffAchievement.update({
          where: { id: achievementId },
          data: {
            ...(data.title !== undefined ? { title: data.title } : {}),
            ...(data.issuer !== undefined ? { issuer: data.issuer } : {}),
            ...(data.category !== undefined ? { category: data.category } : {}),
            ...(data.year !== undefined ? { year: data.year } : {}),
            ...(data.description !== undefined ? { description: data.description } : {})
          }
        });
        return toAchievementDto(updated);
      });
    },

    async deleteAchievement(userId: string, achievementId: string) {
      const staffId = await requireStaffIdForUser(prisma, userId);
      const deleted = await prisma.staffAchievement.deleteMany({
        where: { id: achievementId, staffId }
      });
      if (deleted.count === 0) {
        throw new AppError(
          404,
          "ACHIEVEMENT_NOT_FOUND",
          "Achievement record could not be found on your profile."
        );
      }
    },

    async listActiveResearchAreas(params: ResearchAreaListParams) {
      const where: Prisma.ResearchAreaWhereInput = {
        isActive: true,
        ...(params.search
          ? {
              OR: [
                { name: { contains: params.search, mode: "insensitive" } },
                { description: { contains: params.search, mode: "insensitive" } }
              ]
            }
          : {})
      };

      const { skip, take } = calculatePagination(params.page, params.limit, 0);
      const [total, rows] = await Promise.all([
        prisma.researchArea.count({ where }),
        prisma.researchArea.findMany({
          where,
          orderBy: { name: "asc" },
          skip,
          take,
          select: { id: true, name: true, slug: true, description: true }
        })
      ]);

      const items: ResearchAreaDto[] = rows.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        description: row.description
      }));

      return { items, total };
    },

    async listResearchInterests(userId: string) {
      const staffId = await requireStaffIdForUser(prisma, userId);
      const rows = await prisma.staffResearchInterest.findMany({
        where: {
          staffId,
          source: ClassificationSource.MANUAL,
          isConfirmed: true,
          area: { isActive: true }
        },
        select: {
          areaId: true,
          source: true,
          isConfirmed: true,
          area: { select: { name: true, slug: true, description: true } }
        },
        orderBy: { area: { name: "asc" } }
      });

      return rows.map<StaffResearchInterestDto>((row) => ({
        areaId: row.areaId,
        name: row.area.name,
        slug: row.area.slug,
        description: row.area.description,
        source: row.source,
        isConfirmed: row.isConfirmed
      }));
    },

    async replaceManualResearchInterests(userId: string, researchAreaIds: string[]) {
      return prisma.$transaction(
        async (tx) => {
          const [staff] = await tx.$queryRaw<Array<{ id: string }>>`
            SELECT "id" FROM "academic_staff"
            WHERE "user_id" = ${userId}
            FOR NO KEY UPDATE
          `;
          if (!staff) {
            throw new AppError(
              404,
              "STAFF_PROFILE_NOT_FOUND",
              "No academic staff profile is associated with this account."
            );
          }
          const staffId = staff.id;

          if (researchAreaIds.length > 0) {
            const validAreas = await tx.researchArea.findMany({
              where: { id: { in: researchAreaIds }, isActive: true },
              select: { id: true }
            });

            if (validAreas.length !== researchAreaIds.length) {
              throw new AppError(
                400,
                "INVALID_RESEARCH_AREA",
                "One or more selected research areas are invalid or no longer available."
              );
            }
          }

          await tx.staffResearchInterest.deleteMany({
            where: {
              staffId,
              source: ClassificationSource.MANUAL
            }
          });

          for (const areaId of researchAreaIds) {
            await tx.staffResearchInterest.upsert({
              where: { staffId_areaId: { staffId, areaId } },
              create: {
                staffId,
                areaId,
                source: ClassificationSource.MANUAL,
                isConfirmed: true
              },
              update: {
                source: ClassificationSource.MANUAL,
                isConfirmed: true
              }
            });
          }

          const saved = await tx.staffResearchInterest.findMany({
            where: {
              staffId,
              source: ClassificationSource.MANUAL,
              isConfirmed: true,
              area: { isActive: true }
            },
            select: {
              areaId: true,
              source: true,
              isConfirmed: true,
              area: { select: { name: true, slug: true, description: true } }
            },
            orderBy: { area: { name: "asc" } }
          });

          return saved.map<StaffResearchInterestDto>((row) => ({
            areaId: row.areaId,
            name: row.area.name,
            slug: row.area.slug,
            description: row.area.description,
            source: row.source,
            isConfirmed: row.isConfirmed
          }));
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
      );
    }
  };
}
