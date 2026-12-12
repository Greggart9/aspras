import { ClassificationSource, Prisma, type PrismaClient } from "@prisma/client";
import { AppError } from "../../utils/api-error";
import { calculatePagination } from "../../utils/pagination";
import type {
  ProfilePersistenceRecord,
  ProfileRepository,
  QualificationDto,
  QualificationInputData,
  ResearchAreaDto,
  ResearchAreaListParams,
  StaffResearchInterestDto,
  UpdateProfilePreferencesData,
  UpdateQualificationInputData,
  UpdateSelfProfileData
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
  orcid: true,
  scholarUrl: true,
  isProfilePublic: true,
  publicEmail: true,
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
    orcid: row.orcid,
    googleScholarUrl: row.scholarUrl,
    isProfilePublic: row.isProfilePublic,
    publicEmail: row.publicEmail,
    updatedAt: row.updatedAt,
    user: row.user,
    department: row.department,
    qualifications: row.qualifications,
    interests: row.interests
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
          ...(data.orcid !== undefined ? { orcid: data.orcid } : {}),
          ...(data.googleScholarUrl !== undefined ? { scholarUrl: data.googleScholarUrl } : {})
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
          ...(data.publicEmail !== undefined ? { publicEmail: data.publicEmail } : {})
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
        // Lock the staff row so concurrent photo uploads/removals serialize cleanly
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
        // Ownership-scoped lookup: never reveals whether another user owns this qualificationId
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
      return prisma.$transaction(async (tx) => {
        const [staff] = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "academic_staff"
          WHERE "user_id" = ${userId}
          FOR NO KEY UPDATE
        `;
        if (!staff) {
          throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "No academic staff profile is associated with this account.");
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

        // Replace only MANUAL research interests atomically, preserving any future MODEL suggestions
        // unless the user explicitly declares them as MANUAL below.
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
      }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    }
  };
}
