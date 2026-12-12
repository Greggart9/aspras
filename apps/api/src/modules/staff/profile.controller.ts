import type { Request, Response } from "express";
import { getValidated } from "../../middleware/validate";
import { AppError } from "../../utils/api-error";
import { sendNoContent, sendPaginated, sendSuccess } from "../../utils/api-response";
import type {
  CreateAchievementInput,
  CreateCourseInput,
  CreateExperienceInput,
  CreateQualificationInput,
  ResearchAreasQuery,
  UpdateAchievementInput,
  UpdateCourseInput,
  UpdateExperienceInput,
  UpdateProfilePreferencesInput,
  UpdateQualificationInput,
  UpdateResearchInterestsInput,
  UpdateSelfProfileInput,
  UpdateSpecializationsInput
} from "./profile.schema";
import type { ProfileService } from "./profile.service";

function requireAuthenticatedUserId(req: Request): string {
  if (!req.auth) {
    throw new AppError(401, "AUTHENTICATION_REQUIRED", "Authentication is required.");
  }
  return req.auth.user.id;
}

export function createProfileController(service: ProfileService) {
  return {
    async getMe(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const profile = await service.getOwnProfile(userId);
      res.setHeader("Cache-Control", "no-store");
      sendSuccess(res, profile, 200);
    },

    async updateMe(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const { body } = getValidated<UpdateSelfProfileInput>(res);
      const profile = await service.updateOwnProfile(userId, body!);
      sendSuccess(res, profile, 200);
    },

    async updateSpecializations(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const { body } = getValidated<UpdateSpecializationsInput>(res);
      const profile = await service.updateOwnSpecializations(userId, body!);
      sendSuccess(res, profile, 200);
    },

    async updatePreferences(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const { body } = getValidated<UpdateProfilePreferencesInput>(res);
      const profile = await service.updateOwnPreferences(userId, body!);
      sendSuccess(res, profile, 200);
    },

    async getPreview(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const preview = await service.getOwnProfilePreview(userId);
      res.setHeader("Cache-Control", "no-store");
      sendSuccess(res, preview, 200);
    },

    async uploadPhoto(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      if (!req.file || !req.file.buffer) {
        throw new AppError(
          400,
          "INVALID_IMAGE",
          "Select a JPG, PNG, or WebP photograph to upload."
        );
      }
      const profile = await service.uploadOwnPhoto(userId, req.file.buffer);
      sendSuccess(res, profile, 200);
    },

    async getPhoto(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const { buffer, mimeType } = await service.getOwnPhoto(userId);
      res.status(200);
      res.setHeader("Content-Type", mimeType);
      res.setHeader("Content-Length", String(buffer.length));
      res.setHeader("Cache-Control", "private, no-cache");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      res.setHeader("Content-Disposition", "inline");
      res.send(buffer);
    },

    async removePhoto(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const profile = await service.removeOwnPhoto(userId);
      sendSuccess(res, profile, 200);
    },

    async listQualifications(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const qualifications = await service.listOwnQualifications(userId);
      sendSuccess(res, qualifications, 200);
    },

    async createQualification(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const { body } = getValidated<CreateQualificationInput>(res);
      const created = await service.createOwnQualification(userId, body!);
      sendSuccess(res, created, 201);
    },

    async updateQualification(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const { params, body } = getValidated<UpdateQualificationInput, unknown, { id: string }>(res);
      const updated = await service.updateOwnQualification(userId, params!.id, body!);
      sendSuccess(res, updated, 200);
    },

    async deleteQualification(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      await service.deleteOwnQualification(userId, params!.id);
      sendNoContent(res);
    },

    async listCourses(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const courses = await service.listOwnCourses(userId);
      sendSuccess(res, courses, 200);
    },

    async createCourse(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const { body } = getValidated<CreateCourseInput>(res);
      const created = await service.createOwnCourse(userId, body!);
      sendSuccess(res, created, 201);
    },

    async updateCourse(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const { params, body } = getValidated<UpdateCourseInput, unknown, { id: string }>(res);
      const updated = await service.updateOwnCourse(userId, params!.id, body!);
      sendSuccess(res, updated, 200);
    },

    async deleteCourse(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      await service.deleteOwnCourse(userId, params!.id);
      sendNoContent(res);
    },

    async listExperiences(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const experiences = await service.listOwnExperiences(userId);
      sendSuccess(res, experiences, 200);
    },

    async createExperience(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const { body } = getValidated<CreateExperienceInput>(res);
      const created = await service.createOwnExperience(userId, body!);
      sendSuccess(res, created, 201);
    },

    async updateExperience(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const { params, body } = getValidated<UpdateExperienceInput, unknown, { id: string }>(res);
      const updated = await service.updateOwnExperience(userId, params!.id, body!);
      sendSuccess(res, updated, 200);
    },

    async deleteExperience(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      await service.deleteOwnExperience(userId, params!.id);
      sendNoContent(res);
    },

    async listAchievements(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const achievements = await service.listOwnAchievements(userId);
      sendSuccess(res, achievements, 200);
    },

    async createAchievement(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const { body } = getValidated<CreateAchievementInput>(res);
      const created = await service.createOwnAchievement(userId, body!);
      sendSuccess(res, created, 201);
    },

    async updateAchievement(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const { params, body } = getValidated<UpdateAchievementInput, unknown, { id: string }>(res);
      const updated = await service.updateOwnAchievement(userId, params!.id, body!);
      sendSuccess(res, updated, 200);
    },

    async deleteAchievement(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      await service.deleteOwnAchievement(userId, params!.id);
      sendNoContent(res);
    },

    async listResearchAreas(_req: Request, res: Response) {
      const { query } = getValidated<unknown, ResearchAreasQuery>(res);
      const { items, meta } = await service.listActiveResearchAreas(query!);
      sendPaginated(res, items, meta);
    },

    async listResearchInterests(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const interests = await service.listOwnResearchInterests(userId);
      sendSuccess(res, interests, 200);
    },

    async updateResearchInterests(req: Request, res: Response) {
      const userId = requireAuthenticatedUserId(req);
      const { body } = getValidated<UpdateResearchInterestsInput>(res);
      const interests = await service.updateOwnResearchInterests(userId, body!.researchAreaIds);
      sendSuccess(res, interests, 200);
    }
  };
}
