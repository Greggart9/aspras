import { processProfilePhoto } from "../../integrations/storage/image-processor";
import type { ProfilePhotoStorage } from "../../integrations/storage/profile-photo.storage";
import type { PaginationMeta } from "../../types/api";
import { AppError } from "../../utils/api-error";
import { calculatePagination } from "../../utils/pagination";
import { toPublicProfilePreviewDto, toSelfProfileDto } from "./profile.mapper";
import {
  normalizeResearchAreaIds,
  parseValidatedProfileUpdate,
  type CreateQualificationInput,
  type ResearchAreasQuery,
  type UpdateProfilePreferencesInput,
  type UpdateQualificationInput,
  type UpdateSelfProfileInput
} from "./profile.schema";
import type {
  ProfileRepository,
  PublicProfilePreviewDto,
  QualificationDto,
  ResearchAreaDto,
  SelfProfileDto,
  StaffResearchInterestDto
} from "./profile.types";

export interface ProfileService {
  getOwnProfile(userId: string): Promise<SelfProfileDto>;
  updateOwnProfile(userId: string, input: UpdateSelfProfileInput): Promise<SelfProfileDto>;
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
}): ProfileService {
  const { repo, photoStorage, photoMaxBytes } = deps;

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
      return toSelfProfileDto(updated);
    },

    async updateOwnPreferences(userId: string, input: UpdateProfilePreferencesInput) {
      const updated = await repo.updatePreferences(userId, input);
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
      // Ensure profile exists before spending storage I/O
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

      // Stage new image first; never remove previous photo until DB transaction succeeds
      await photoStorage.save(newKey, processed.buffer);

      let result: Awaited<ReturnType<ProfileRepository["replacePhotoKey"]>>;
      try {
        result = await repo.replacePhotoKey(userId, newKey);
      } catch (error) {
        // Clean up staged file if database persistence fails
        await photoStorage.remove(newKey).catch(() => undefined);
        throw error;
      }

      if (result.previousKey && result.previousKey !== newKey) {
        // Best-effort cleanup of previous file after DB commit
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
      return repo.createQualification(userId, input);
    },

    async updateOwnQualification(
      userId: string,
      qualificationId: string,
      input: UpdateQualificationInput
    ) {
      return repo.updateQualification(userId, qualificationId, input);
    },

    async deleteOwnQualification(userId: string, qualificationId: string) {
      await repo.deleteQualification(userId, qualificationId);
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
      return repo.replaceManualResearchInterests(userId, normalizedIds);
    }
  };
}
