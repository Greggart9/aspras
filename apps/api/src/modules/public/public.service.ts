import type { ProfilePhotoStorage } from "../../integrations/storage/profile-photo.storage";
import { AppError } from "../../utils/api-error";
import { toPublicAcademicStaffCardDto, toPublicPublicationCardDto } from "./public.mapper";
import type { PublicHomepageDto, PublicRepository } from "./public.types";

export interface PublicService {
  getHomepage(): Promise<PublicHomepageDto>;
  getPublicStaffPhoto(staffId: string): Promise<{ buffer: Buffer; mimeType: "image/webp" }>;
}

export function createPublicService(deps: {
  repo: PublicRepository;
  photoStorage: ProfilePhotoStorage;
}): PublicService {
  const { repo, photoStorage } = deps;

  return {
    async getHomepage(): Promise<PublicHomepageDto> {
      const raw = await repo.getHomepageData();
      return {
        statistics: raw.statistics,
        academicStaff: raw.academicStaff.map(toPublicAcademicStaffCardDto),
        faculties: raw.faculties,
        expertiseAreas: raw.expertiseAreas,
        researchAreas: raw.researchAreas,
        recentPublications: raw.recentPublications.map(toPublicPublicationCardDto)
      };
    },

    async getPublicStaffPhoto(staffId: string) {
      const photoKey = await repo.findPublicStaffPhotoKey(staffId);
      if (!photoKey || !photoStorage.isValidKey(photoKey)) {
        throw new AppError(404, "PHOTO_NOT_FOUND", "Public profile photograph is not available.");
      }

      const buffer = await photoStorage.read(photoKey);
      if (!buffer) {
        throw new AppError(404, "PHOTO_NOT_FOUND", "Public profile photograph is not available.");
      }

      return { buffer, mimeType: "image/webp" };
    }
  };
}
