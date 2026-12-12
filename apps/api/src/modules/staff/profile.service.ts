import { processProfilePhoto } from "../../integrations/storage/image-processor";
import type { ProfilePhotoStorage } from "../../integrations/storage/profile-photo.storage";
import type { PaginationMeta } from "../../types/api";
import { AppError } from "../../utils/api-error";
import { calculatePagination } from "../../utils/pagination";
import {
  NOOP_INTELLIGENCE_HOOKS,
  type IntelligenceHooks
} from "../intelligence/intelligence.orchestrator";
import { toPublicProfilePreviewDto, toSelfProfileDto } from "./profile.mapper";
import {
  normalizeResearchAreaIds,
  parseValidatedProfileUpdate,
  type CreateAchievementInput,
  type CreateCourseInput,
  type CreateExperienceInput,
  type CreateQualificationInput,
  type ResearchAreasQuery,
  type UpdateAchievementInput,
  type UpdateCourseInput,
  type UpdateExperienceInput,
  type UpdateProfilePreferencesInput,
  type UpdateQualificationInput,
  type UpdateSelfProfileInput,
  type UpdateSpecializationsInput
} from "./profile.schema";
import type {
  CourseTaughtDto,
  ProfileRepository,
  PublicProfilePreviewDto,
  QualificationDto,
  ResearchAreaDto,
  SelfProfileDto,
  StaffAchievementDto,
  StaffExperienceDto,
  StaffResearchInterestDto
} from "./profile.types";

export interface ProfileService {
  getOwnProfile(userId: string): Promise<SelfProfileDto>;
  updateOwnProfile(userId: string, input: UpdateSelfProfileInput): Promise<SelfProfileDto>;
  updateOwnSpecializations(
    userId: string,
    input: UpdateSpecializationsInput
  ): Promise<SelfProfileDto>;
  updateOwnPreferences(
    userId: string,
    input: UpdateProfilePreferencesInput
  ): Promise<SelfProfileDto>;
  getOwnProfilePreview(userId: string): Promise<PublicProfilePreviewDto>;

  uploadOwnPhoto(userId: string, fileBuffer: Buffer): Promise<SelfProfileDto>;
  getOwnPhoto(userId: string): Promise<{ buffer: Buffer; mimeType: "image/webp" }>;
  removeOwnPhoto(userId: string): Promise<SelfProfileDto>;

  listOwnQualifications(userId: string): Promise<QualificationDto[]>;
  createOwnQualification(
    userId: string,
    input: CreateQualificationInput
  ): Promise<QualificationDto>;
  updateOwnQualification(
    userId: string,
    qualificationId: string,
    input: UpdateQualificationInput
  ): Promise<QualificationDto>;
  deleteOwnQualification(userId: string, qualificationId: string): Promise<void>;

  listOwnCourses(userId: string): Promise<CourseTaughtDto[]>;
  createOwnCourse(userId: string, input: CreateCourseInput): Promise<CourseTaughtDto>;
  updateOwnCourse(
    userId: string,
    courseId: string,
    input: UpdateCourseInput
  ): Promise<CourseTaughtDto>;
  deleteOwnCourse(userId: string, courseId: string): Promise<void>;

  listOwnExperiences(userId: string): Promise<StaffExperienceDto[]>;
  createOwnExperience(userId: string, input: CreateExperienceInput): Promise<StaffExperienceDto>;
  updateOwnExperience(
    userId: string,
    experienceId: string,
    input: UpdateExperienceInput
  ): Promise<StaffExperienceDto>;
  deleteOwnExperience(userId: string, experienceId: string): Promise<void>;

  listOwnAchievements(userId: string): Promise<StaffAchievementDto[]>;
  createOwnAchievement(userId: string, input: CreateAchievementInput): Promise<StaffAchievementDto>;
  updateOwnAchievement(
    userId: string,
    achievementId: string,
    input: UpdateAchievementInput
  ): Promise<StaffAchievementDto>;
  deleteOwnAchievement(userId: string, achievementId: string): Promise<void>;

  listActiveResearchAreas(
    query: ResearchAreasQuery
  ): Promise<{ items: ResearchAreaDto[]; meta: PaginationMeta }>;
  listOwnResearchInterests(userId: string): Promise<StaffResearchInterestDto[]>;
  updateOwnResearchInterests(
    userId: string,
    researchAreaIds: string[]
  ): Promise<StaffResearchInterestDto[]>;
}

export function createProfileService(deps: {
  repo: ProfileRepository;
  photoStorage: ProfilePhotoStorage;
  photoMaxBytes: number;
  intelligenceHooks?: IntelligenceHooks;
}): ProfileService {
  const { repo, photoStorage, photoMaxBytes } = deps;
  const intelligence = deps.intelligenceHooks ?? NOOP_INTELLIGENCE_HOOKS;

  async function notifyProfileContentChangedByUser(userId: string): Promise<void> {
    if (intelligence === NOOP_INTELLIGENCE_HOOKS) return;
    try {
      const record = await repo.findProfileByUserId(userId);
      if (record) {
        await intelligence.onStaffProfileContentChanged(record.id);
      }
    } catch {
      // Never block profile mutations on background intelligence scheduling
    }
  }

  async function notifyResearchInterestsChangedByUser(userId: string): Promise<void> {
    if (intelligence === NOOP_INTELLIGENCE_HOOKS) return;
    try {
      const record = await repo.findProfileByUserId(userId);
      if (record) {
        await intelligence.onStaffResearchInterestsChanged(record.id);
      }
    } catch {
      // Never block profile mutations on background intelligence scheduling
    }
  }

  return {
    async getOwnProfile(userId: string) {
      const record = await repo.findProfileByUserId(userId);
      if (!record) {
        throw new AppError(
          404,
          "STAFF_PROFILE_NOT_FOUND",
          "No academic staff profile is associated with this account."
        );
      }
      return toSelfProfileDto(record);
    },

    async updateOwnProfile(userId: string, input: UpdateSelfProfileInput) {
      const validated = parseValidatedProfileUpdate(input);
      const updated = await repo.updateProfileFields(userId, validated);
      const touchesEmbeddingSource =
        validated.biography !== undefined ||
        validated.specializations !== undefined ||
        validated.teachingInterests !== undefined;
      if (touchesEmbeddingSource) {
        await intelligence.onStaffProfileContentChanged(updated.id).catch(() => undefined);
      }
      return toSelfProfileDto(updated);
    },

    async updateOwnSpecializations(userId: string, input: UpdateSpecializationsInput) {
      const validated = parseValidatedProfileUpdate({ specializations: input.specializations });
      const updated = await repo.updateProfileFields(userId, validated);
      await intelligence.onStaffProfileContentChanged(updated.id).catch(() => undefined);
      return toSelfProfileDto(updated);
    },

    async updateOwnPreferences(userId: string, input: UpdateProfilePreferencesInput) {
      const updated = await repo.updatePreferences(userId, input);
      if (input.isProfilePublic !== undefined) {
        await intelligence
          .onStaffVisibilityChanged(updated.id, updated.isProfilePublic)
          .catch(() => undefined);
      }
      return toSelfProfileDto(updated);
    },

    async getOwnProfilePreview(userId: string) {
      const record = await repo.findProfileByUserId(userId);
      if (!record) {
        throw new AppError(
          404,
          "STAFF_PROFILE_NOT_FOUND",
          "No academic staff profile is associated with this account."
        );
      }
      return toPublicProfilePreviewDto(record);
    },

    async uploadOwnPhoto(userId: string, fileBuffer: Buffer) {
      const existing = await repo.getPhotoKeyByUserId(userId);
      if (!existing) {
        throw new AppError(
          404,
          "STAFF_PROFILE_NOT_FOUND",
          "No academic staff profile is associated with this account."
        );
      }

      const processed = await processProfilePhoto(fileBuffer, photoMaxBytes);
      const newKey = photoStorage.generateKey();

      await photoStorage.save(newKey, processed.buffer);

      let result: Awaited<ReturnType<ProfileRepository["replacePhotoKey"]>>;
      try {
        result = await repo.replacePhotoKey(userId, newKey);
      } catch (error) {
        await photoStorage.remove(newKey).catch(() => undefined);
        throw error;
      }

      if (result.previousKey && result.previousKey !== newKey) {
        await photoStorage.remove(result.previousKey).catch(() => undefined);
      }

      return toSelfProfileDto(result.profile);
    },

    async getOwnPhoto(userId: string) {
      const entry = await repo.getPhotoKeyByUserId(userId);
      if (!entry) {
        throw new AppError(
          404,
          "STAFF_PROFILE_NOT_FOUND",
          "No academic staff profile is associated with this account."
        );
      }

      if (!entry.photoKey || !photoStorage.isValidKey(entry.photoKey)) {
        throw new AppError(404, "PHOTO_NOT_FOUND", "No profile photograph is currently uploaded.");
      }

      const buffer = await photoStorage.read(entry.photoKey);
      if (!buffer) {
        throw new AppError(404, "PHOTO_NOT_FOUND", "Profile photograph file could not be found.");
      }

      return { buffer, mimeType: "image/webp" };
    },

    async removeOwnPhoto(userId: string) {
      const result = await repo.replacePhotoKey(userId, null);
      if (result.previousKey) {
        await photoStorage.remove(result.previousKey).catch(() => undefined);
      }
      return toSelfProfileDto(result.profile);
    },

    async listOwnQualifications(userId: string) {
      return repo.listQualifications(userId);
    },

    async createOwnQualification(userId: string, input: CreateQualificationInput) {
      const created = await repo.createQualification(userId, input);
      await notifyProfileContentChangedByUser(userId);
      return created;
    },

    async updateOwnQualification(
      userId: string,
      qualificationId: string,
      input: UpdateQualificationInput
    ) {
      const updated = await repo.updateQualification(userId, qualificationId, input);
      await notifyProfileContentChangedByUser(userId);
      return updated;
    },

    async deleteOwnQualification(userId: string, qualificationId: string) {
      await repo.deleteQualification(userId, qualificationId);
      await notifyProfileContentChangedByUser(userId);
    },

    async listOwnCourses(userId: string) {
      return repo.listCourses(userId);
    },

    async createOwnCourse(userId: string, input: CreateCourseInput) {
      const created = await repo.createCourse(userId, input);
      await notifyProfileContentChangedByUser(userId);
      return created;
    },

    async updateOwnCourse(userId: string, courseId: string, input: UpdateCourseInput) {
      const updated = await repo.updateCourse(userId, courseId, input);
      await notifyProfileContentChangedByUser(userId);
      return updated;
    },

    async deleteOwnCourse(userId: string, courseId: string) {
      await repo.deleteCourse(userId, courseId);
      await notifyProfileContentChangedByUser(userId);
    },

    async listOwnExperiences(userId: string) {
      return repo.listExperiences(userId);
    },

    async createOwnExperience(userId: string, input: CreateExperienceInput) {
      const created = await repo.createExperience(userId, input);
      await notifyProfileContentChangedByUser(userId);
      return created;
    },

    async updateOwnExperience(userId: string, experienceId: string, input: UpdateExperienceInput) {
      const updated = await repo.updateExperience(userId, experienceId, input);
      await notifyProfileContentChangedByUser(userId);
      return updated;
    },

    async deleteOwnExperience(userId: string, experienceId: string) {
      await repo.deleteExperience(userId, experienceId);
      await notifyProfileContentChangedByUser(userId);
    },

    async listOwnAchievements(userId: string) {
      return repo.listAchievements(userId);
    },

    async createOwnAchievement(userId: string, input: CreateAchievementInput) {
      const created = await repo.createAchievement(userId, input);
      await notifyProfileContentChangedByUser(userId);
      return created;
    },

    async updateOwnAchievement(
      userId: string,
      achievementId: string,
      input: UpdateAchievementInput
    ) {
      const updated = await repo.updateAchievement(userId, achievementId, input);
      await notifyProfileContentChangedByUser(userId);
      return updated;
    },

    async deleteOwnAchievement(userId: string, achievementId: string) {
      await repo.deleteAchievement(userId, achievementId);
      await notifyProfileContentChangedByUser(userId);
    },

    async listActiveResearchAreas(query: ResearchAreasQuery) {
      const { items, total } = await repo.listActiveResearchAreas({
        page: query.page,
        limit: query.limit,
        search: query.search
      });
      const { meta } = calculatePagination(query.page, query.limit, total);
      return { items, meta };
    },

    async listOwnResearchInterests(userId: string) {
      return repo.listResearchInterests(userId);
    },

    async updateOwnResearchInterests(userId: string, researchAreaIds: string[]) {
      const normalizedIds = normalizeResearchAreaIds(researchAreaIds);
      const updated = await repo.replaceManualResearchInterests(userId, normalizedIds);
      await notifyResearchInterestsChangedByUser(userId);
      return updated;
    }
  };
}
