import { Router, type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { Role } from "@prisma/client";
import multer from "multer";
import { authorize } from "../../middleware/authorize";
import { validateRequest } from "../../middleware/validate";
import { AppError } from "../../utils/api-error";
import { createProfileController } from "./profile.controller";
import {
  assertNoRestrictedProfileFields,
  createAchievementSchema,
  createCourseSchema,
  createExperienceSchema,
  createQualificationSchema,
  profileRecordIdParamSchema,
  qualificationIdParamSchema,
  updateAchievementSchema,
  updateCourseSchema,
  updateExperienceSchema,
  updateProfilePreferencesSchema,
  updateQualificationSchema,
  updateResearchInterestsSchema,
  updateSelfProfileSchema,
  updateSpecializationsSchema
} from "./profile.schema";
import type { ProfileService } from "./profile.service";

export function createSinglePhotoUploadMiddleware(maxBytes: number): RequestHandler {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxBytes,
      files: 1,
      fields: 4,
      parts: 5
    }
  }).single("photo");

  return (req: Request, res: Response, next: NextFunction) => {
    upload(req, res, (error: unknown) => {
      if (!error) {
        next();
        return;
      }

      if (error instanceof multer.MulterError) {
        if (error.code === "LIMIT_FILE_SIZE") {
          next(
            new AppError(
              413,
              "FILE_TOO_LARGE",
              `Profile photograph must not exceed ${Math.round(maxBytes / (1024 * 1024))} MB.`
            )
          );
          return;
        }
        next(
          new AppError(
            400,
            "INVALID_IMAGE",
            "Upload a single JPG, PNG, or WebP photograph in the 'photo' field."
          )
        );
        return;
      }

      next(
        new AppError(
          400,
          "INVALID_IMAGE",
          "Unable to process the uploaded image payload. Please upload a valid JPG, PNG, or WebP file."
        )
      );
    });
  };
}

function rejectRestrictedOfficialFields(req: Request, _res: Response, next: NextFunction) {
  try {
    assertNoRestrictedProfileFields(req.body);
    next();
  } catch (error) {
    next(error);
  }
}

export function createSelfProfileRouter(deps: {
  service: ProfileService;
  photoMaxBytes: number;
}) {
  const router = Router();
  const controller = createProfileController(deps.service);
  const uploadSinglePhoto = createSinglePhotoUploadMiddleware(deps.photoMaxBytes);

  // All self-service profile routes are strictly STAFF-only and scoped to req.auth.user.id
  router.use(authorize(Role.STAFF));

  router.get("/", controller.getMe);
  router.patch(
    "/",
    rejectRestrictedOfficialFields,
    validateRequest({ body: updateSelfProfileSchema }),
    controller.updateMe
  );
  router.put(
    "/specializations",
    validateRequest({ body: updateSpecializationsSchema }),
    controller.updateSpecializations
  );
  router.patch(
    "/preferences",
    rejectRestrictedOfficialFields,
    validateRequest({ body: updateProfilePreferencesSchema }),
    controller.updatePreferences
  );
  router.get("/preview", controller.getPreview);

  router.get("/photo", controller.getPhoto);
  router.put("/photo", uploadSinglePhoto, controller.uploadPhoto);
  router.delete("/photo", controller.removePhoto);

  router.get("/qualifications", controller.listQualifications);
  router.post(
    "/qualifications",
    validateRequest({ body: createQualificationSchema }),
    controller.createQualification
  );
  router.patch(
    "/qualifications/:id",
    validateRequest({ params: qualificationIdParamSchema, body: updateQualificationSchema }),
    controller.updateQualification
  );
  router.delete(
    "/qualifications/:id",
    validateRequest({ params: qualificationIdParamSchema }),
    controller.deleteQualification
  );

  router.get("/courses", controller.listCourses);
  router.post(
    "/courses",
    validateRequest({ body: createCourseSchema }),
    controller.createCourse
  );
  router.patch(
    "/courses/:id",
    validateRequest({ params: profileRecordIdParamSchema, body: updateCourseSchema }),
    controller.updateCourse
  );
  router.delete(
    "/courses/:id",
    validateRequest({ params: profileRecordIdParamSchema }),
    controller.deleteCourse
  );

  router.get("/experience", controller.listExperiences);
  router.post(
    "/experience",
    validateRequest({ body: createExperienceSchema }),
    controller.createExperience
  );
  router.patch(
    "/experience/:id",
    validateRequest({ params: profileRecordIdParamSchema, body: updateExperienceSchema }),
    controller.updateExperience
  );
  router.delete(
    "/experience/:id",
    validateRequest({ params: profileRecordIdParamSchema }),
    controller.deleteExperience
  );

  router.get("/achievements", controller.listAchievements);
  router.post(
    "/achievements",
    validateRequest({ body: createAchievementSchema }),
    controller.createAchievement
  );
  router.patch(
    "/achievements/:id",
    validateRequest({ params: profileRecordIdParamSchema, body: updateAchievementSchema }),
    controller.updateAchievement
  );
  router.delete(
    "/achievements/:id",
    validateRequest({ params: profileRecordIdParamSchema }),
    controller.deleteAchievement
  );

  router.get("/research-interests", controller.listResearchInterests);
  router.put(
    "/research-interests",
    validateRequest({ body: updateResearchInterestsSchema }),
    controller.updateResearchInterests
  );

  return router;
}
