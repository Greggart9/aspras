import { Router, type RequestHandler } from "express";
import { env } from "../config/env";
import { checkDatabaseConnection, prisma } from "../config/database";
import {
  createIntelligenceClient,
  intelligenceHealth,
  type IntelligenceClient
} from "../integrations/intelligence.client";
import { emailService, type EmailService } from "../integrations/email/email.client";
import {
  createProfilePhotoStorageFromEnv,
  type ProfilePhotoStorage
} from "../integrations/storage/profile-photo.storage";
import { createAuthenticateMiddleware } from "../middleware/authenticate";
import { createAccountTokenService } from "../modules/auth/account-token.service";
import { createPrismaAuthRepository } from "../modules/auth/auth.repository";
import { createAuthRouter, type AuthRateLimitOptions } from "../modules/auth/auth.routes";
import { createAuthService } from "../modules/auth/auth.service";
import type { AuthRepository } from "../modules/auth/auth.types";
import { createInvitationService } from "../modules/auth/invitation.service";
import { createPasswordResetService } from "../modules/auth/password-reset.service";
import { createSessionService, type SessionService } from "../modules/auth/session.service";
import { createPrismaOrganizationRepository } from "../modules/departments/department.repository";
import { createDepartmentRouter } from "../modules/departments/department.routes";
import { createDepartmentService } from "../modules/departments/department.service";
import type { OrganizationRepository } from "../modules/departments/department.types";
import { createFacultyRouter } from "../modules/faculties/faculty.routes";
import { createFacultyService } from "../modules/faculties/faculty.service";
import { createPrismaPublicationRepository } from "../modules/publications/publication.repository";
import { createPublicationRouter } from "../modules/publications/publication.routes";
import { createPublicationService } from "../modules/publications/publication.service";
import type { PublicationRepository } from "../modules/publications/publication.types";
import { createPrismaCollaboratorRepository } from "../modules/collaborators/collaborators.repository";
import type { CollaboratorRateLimitOptions } from "../modules/collaborators/collaborators.routes";
import { createCollaboratorService } from "../modules/collaborators/collaborators.service";
import type { CollaboratorRepository } from "../modules/collaborators/collaborators.types";
import type { CollaboratorRecommendationConfig } from "../modules/collaborators/recommendation-configuration";
import { createPrismaPublicRepository } from "../modules/public/public.repository";
import {
  createPublicRouter,
  type PublicSearchRateLimitOptions
} from "../modules/public/public.routes";
import { createPublicService } from "../modules/public/public.service";
import type { PublicRepository } from "../modules/public/public.types";
import {
  createVectorRepository,
  type VectorRepository
} from "../modules/intelligence/vector.repository";
import type { IntelligentSearchRuntimeConfig } from "../modules/search/search-configuration";
import {
  createAdminResearchIntelligenceRouter,
  createStaffPublicationIntelligenceRouter
} from "../modules/intelligence/classification.routes";
import type { ClassificationService } from "../modules/intelligence/classification.service";
import {
  createIntelligenceOrchestrator,
  NOOP_INTELLIGENCE_HOOKS,
  type IntelligenceHooks
} from "../modules/intelligence/intelligence.orchestrator";
import { createResearchRouter } from "../modules/research/research.routes";
import { createPrismaProfileRepository } from "../modules/staff/profile.repository";
import { createProfileService } from "../modules/staff/profile.service";
import type { ProfileRepository } from "../modules/staff/profile.types";
import { createPrismaStaffRepository } from "../modules/staff/staff.repository";
import { createStaffRouter } from "../modules/staff/staff.routes";
import { createStaffService } from "../modules/staff/staff.service";
import type { StaffRepository } from "../modules/staff/staff.types";
import { createAnalyticsExportService } from "../modules/analytics/analytics-export.service";
import { createPrismaAnalyticsRepository } from "../modules/analytics/analytics.repository";
import { createAdminAnalyticsRouter } from "../modules/analytics/analytics.routes";
import { createAnalyticsService } from "../modules/analytics/analytics.service";
import type { AnalyticsRepository } from "../modules/analytics/analytics.types";
import type { HealthPayload, ReadinessPayload } from "../types/api";
import { sendError, sendSuccess } from "../utils/api-response";

export interface ApiRouterDependencies {
  checkDatabase?: () => Promise<void>;
  checkIntelligence?: () => Promise<unknown>;
  authRepository?: AuthRepository;
  organizationRepository?: OrganizationRepository;
  staffRepository?: StaffRepository;
  profileRepository?: ProfileRepository;
  publicationRepository?: PublicationRepository;
  publicRepository?: PublicRepository;
  profilePhotoStorage?: ProfilePhotoStorage;
  profilePhotoMaxBytes?: number;
  emailService?: EmailService;
  authClock?: () => Date;
  authRateLimitOptions?: AuthRateLimitOptions;
  invitationResendCooldownMs?: number;
  intelligenceHooks?: IntelligenceHooks;
  classificationService?: ClassificationService;
  intelligenceClient?: IntelligenceClient;
  vectorRepository?: VectorRepository;
  intelligentSearchConfig?: Partial<IntelligentSearchRuntimeConfig>;
  publicSearchRateLimitOptions?: PublicSearchRateLimitOptions;
  collaboratorRepository?: CollaboratorRepository;
  collaboratorConfig?: Partial<CollaboratorRecommendationConfig>;
  collaboratorRateLimitOptions?: CollaboratorRateLimitOptions;
  analyticsRepository?: AnalyticsRepository;
}

export interface ApiRouterBundle {
  router: Router;
  authenticate: RequestHandler;
  sessionService: SessionService;
}

export function createApiRouterBundle(deps: ApiRouterDependencies = {}): ApiRouterBundle {
  const apiRouter = Router();
  const checkDatabase = deps.checkDatabase ?? (() => checkDatabaseConnection());
  const checkIntelligence = deps.checkIntelligence ?? (() => intelligenceHealth());
  const clock = deps.authClock ?? (() => new Date());

  const authRepo = deps.authRepository ?? createPrismaAuthRepository(prisma);
  const mail = deps.emailService ?? emailService;
  const sessionService = createSessionService(authRepo, clock);
  const tokenService = createAccountTokenService(authRepo, clock);
  const authService = createAuthService(authRepo, sessionService, clock);
  const passwordResetService = createPasswordResetService(authRepo, tokenService, mail, clock);
  const authenticateMiddleware = createAuthenticateMiddleware(sessionService);

  apiRouter.get("/health", (_req, res) => {
    const payload: HealthPayload = {
      status: "ok",
      service: "aspras-api",
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString()
    };
    sendSuccess(res, payload, 200);
  });

  apiRouter.get("/ready", async (_req, res) => {
    const [databaseCheck, intelligenceCheck] = await Promise.allSettled([
      checkDatabase(),
      checkIntelligence()
    ]);

    const databaseUp = databaseCheck.status === "fulfilled";
    const intelligenceUp = intelligenceCheck.status === "fulfilled";
    const ready = databaseUp && intelligenceUp;

    const payload: ReadinessPayload = {
      status: ready ? "ready" : "degraded",
      service: "aspras-api",
      checks: {
        database: { status: databaseUp ? "up" : "down" },
        intelligence: { status: intelligenceUp ? "up" : "down" }
      },
      timestamp: new Date().toISOString()
    };

    if (!ready) {
      sendError(
        res,
        503,
        "SERVICE_NOT_READY",
        "One or more required services are unavailable.",
        payload
      );
      return;
    }

    sendSuccess(res, payload, 200);
  });

  apiRouter.use(
    "/auth",
    createAuthRouter({
      authService,
      passwordResetService,
      authenticate: authenticateMiddleware,
      rateLimitOptions: deps.authRateLimitOptions
    })
  );

  const orgRepo = deps.organizationRepository ?? createPrismaOrganizationRepository(prisma);
  const facultyService = createFacultyService(orgRepo);
  const departmentService = createDepartmentService(orgRepo);

  apiRouter.use(
    "/faculties",
    createFacultyRouter({
      service: facultyService,
      authenticate: authenticateMiddleware
    })
  );

  apiRouter.use(
    "/departments",
    createDepartmentRouter({
      service: departmentService,
      authenticate: authenticateMiddleware
    })
  );

  const staffRepo = deps.staffRepository ?? createPrismaStaffRepository(prisma);
  const profileRepo = deps.profileRepository ?? createPrismaProfileRepository(prisma);
  const photoMaxBytes = deps.profilePhotoMaxBytes ?? env.PROFILE_IMAGE_MAX_BYTES;
  const photoStorage =
    deps.profilePhotoStorage ?? createProfilePhotoStorageFromEnv(env);
  const hasRealRepositories =
    !deps.profileRepository && !deps.staffRepository && !deps.publicationRepository;
  const intelligenceOrchestrator = hasRealRepositories
    ? createIntelligenceOrchestrator({ prisma })
    : null;
  const intelligenceHooks =
    deps.intelligenceHooks ?? intelligenceOrchestrator?.hooks ?? NOOP_INTELLIGENCE_HOOKS;
  const classificationService =
    deps.classificationService ??
    intelligenceOrchestrator?.classificationService ??
    createIntelligenceOrchestrator({ prisma }).classificationService;

  const profileService = createProfileService({
    repo: profileRepo,
    photoStorage,
    photoMaxBytes,
    intelligenceHooks
  });
  const invitationService = createInvitationService(authRepo, tokenService, mail);
  const staffService = createStaffService({
    repo: staffRepo,
    invitationService,
    clock,
    resendCooldownMs: deps.invitationResendCooldownMs,
    intelligenceHooks
  });

  const publicRepo = deps.publicRepository ?? createPrismaPublicRepository(prisma);
  const publicVectorRepo =
    deps.vectorRepository ?? (deps.publicRepository ? undefined : createVectorRepository(prisma));
  const publicIntelligenceClient =
    deps.intelligenceClient ?? (deps.publicRepository ? undefined : createIntelligenceClient());

  const collaboratorRepo =
    deps.collaboratorRepository ?? createPrismaCollaboratorRepository(prisma, publicRepo);
  const collaboratorVectorRepo =
    deps.vectorRepository ??
    (deps.collaboratorRepository ? undefined : createVectorRepository(prisma));
  const collaboratorService = createCollaboratorService({
    repo: collaboratorRepo,
    vectorRepo: collaboratorVectorRepo,
    config: deps.collaboratorConfig
  });

  const analyticsRepo = deps.analyticsRepository ?? createPrismaAnalyticsRepository(prisma);
  const analyticsService = createAnalyticsService(analyticsRepo);
  const analyticsExportService = createAnalyticsExportService(analyticsService, clock);

  apiRouter.use(
    "/staff",
    createStaffRouter({
      service: staffService,
      profileService,
      collaboratorService,
      collaboratorRateLimitOptions: deps.collaboratorRateLimitOptions,
      analyticsService,
      analyticsExportService,
      photoMaxBytes,
      authenticate: authenticateMiddleware
    })
  );

  apiRouter.use(
    "/research",
    createResearchRouter({
      profileService,
      authenticate: authenticateMiddleware
    })
  );

  const publicationRepo =
    deps.publicationRepository ?? createPrismaPublicationRepository(prisma);
  const publicationService = createPublicationService({
    repo: publicationRepo,
    clock,
    intelligenceHooks
  });

  apiRouter.use(
    "/publications",
    createStaffPublicationIntelligenceRouter({
      service: classificationService,
      authenticate: authenticateMiddleware
    })
  );

  apiRouter.use(
    "/publications",
    createPublicationRouter({
      service: publicationService,
      authenticate: authenticateMiddleware
    })
  );

  apiRouter.use(
    "/admin",
    createAdminAnalyticsRouter({
      analyticsService,
      exportService: analyticsExportService,
      authenticate: authenticateMiddleware
    })
  );

  apiRouter.use(
    "/admin",
    createAdminResearchIntelligenceRouter({
      service: classificationService,
      authenticate: authenticateMiddleware
    })
  );

  const publicService = createPublicService({
    repo: publicRepo,
    photoStorage,
    intelligenceClient: publicIntelligenceClient,
    vectorRepo: publicVectorRepo,
    searchConfig: deps.intelligentSearchConfig
  });

  apiRouter.use(
    "/public",
    createPublicRouter({
      service: publicService,
      searchRateLimitOptions: deps.publicSearchRateLimitOptions
    })
  );

  return {
    router: apiRouter,
    authenticate: authenticateMiddleware,
    sessionService
  };
}

export function createApiRouter(deps: ApiRouterDependencies = {}) {
  return createApiRouterBundle(deps).router;
}

export const router = createApiRouter();
