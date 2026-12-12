import { randomUUID } from "node:crypto";
import {
  EmbeddingSourceType,
  EmbeddingStatus,
  IntelligenceJobStatus,
  IntelligenceSourceEntityType,
  Prisma,
  PublicationStatus,
  Role,
  UserStatus,
  type PrismaClient
} from "@prisma/client";
import { env } from "../../config/env";
import {
  IntelligenceClientError,
  createIntelligenceClient,
  type IntelligenceClient
} from "../../integrations/intelligence.client";
import {
  DEFAULT_INTELLIGENCE_MODEL_ID,
  INTELLIGENCE_EMBEDDING_DIMENSION,
  INTELLIGENCE_LEASE_DURATION_MS,
  INTELLIGENCE_REPRESENTATION_VERSION,
  INTELLIGENCE_RETRY_BASE_MS,
  INTELLIGENCE_RETRY_MAX_MS,
  STAFF_RESEARCH_EXPERTISE_WEIGHTS
} from "./intelligence.constants";
import {
  buildAcademicProfileRepresentation,
  buildDeclaredResearchInterestsRepresentation,
  buildPublicationRepresentation,
  computeStaffResearchExpertiseContentHash
} from "./intelligence.representations";
import type {
  AcademicProfileEmbeddingSource,
  ClaimedIntelligenceJob,
  EmbeddingModelIdentity,
  IntelligenceStatusSummary,
  PublicationEmbeddingSource
} from "./intelligence.types";
import { createClassificationService } from "./classification.service";
import { createVectorRepository, type VectorRepository } from "./vector.repository";

export interface IntelligenceHooks {
  onStaffProfileContentChanged(staffId: string): Promise<void>;
  onStaffResearchInterestsChanged(staffId: string): Promise<void>;
  onStaffVisibilityChanged(staffId: string, isProfilePublic: boolean): Promise<void>;
  onStaffDeactivated(staffId: string): Promise<void>;
  onStaffReactivated(staffId: string): Promise<void>;
  onPublicationVerified(publicationId: string): Promise<void>;
}

export const NOOP_INTELLIGENCE_HOOKS: IntelligenceHooks = {
  async onStaffProfileContentChanged() {},
  async onStaffResearchInterestsChanged() {},
  async onStaffVisibilityChanged() {},
  async onStaffDeactivated() {},
  async onStaffReactivated() {},
  async onPublicationVerified() {}
};

export interface ProcessJobOutcome {
  jobId: string;
  representationType: EmbeddingSourceType;
  sourceId: string;
  outcome:
    | "PERSISTED"
    | "REUSED_CURRENT"
    | "INSUFFICIENT_SOURCE"
    | "CANCELLED_INELIGIBLE"
    | "CANCELLED_STALE"
    | "RETRY_SCHEDULED"
    | "FAILED_PERMANENT";
  errorCode?: string;
  contentHash?: string;
  chunkCount?: number;
  durationMs: number;
}

export interface BackfillOptions {
  type?: "all" | "publication" | "academic-profile" | "staff-research-expertise";
  dryRun?: boolean;
  limit?: number;
  force?: boolean;
}

export interface BackfillReport {
  dryRun: boolean;
  type: string;
  force: boolean;
  limit: number | null;
  eligibleStaffCount: number;
  eligiblePublicationCount: number;
  identifiedWork: {
    publications: number;
    academicProfiles: number;
    staffResearchExpertise: number;
  };
  skippedCurrent: number;
  skippedInsufficient: number;
  processed: {
    persisted: number;
    reused: number;
    insufficient: number;
    cancelled: number;
    retryScheduled: number;
    failed: number;
  };
}

export interface OrchestratorOptions {
  prisma: PrismaClient;
  client?: IntelligenceClient;
  vectorRepo?: VectorRepository;
  modelId?: string;
  modelRevision?: string | null;
  maxAttempts?: number;
  leaseDurationMs?: number;
  workerId?: string;
  /** Optional test hook invoked after inference completes and right before the final re-check/persistence. */
  beforePersistHook?: (context: {
    job: ClaimedIntelligenceJob;
    contentHash: string;
  }) => Promise<void>;
}

function logSanitized(event: string, fields: Record<string, unknown>): void {
  if (env.NODE_ENV === "test") return;
  console.log(JSON.stringify({ service: "aspras-api", component: "intelligence", event, ...fields }));
}

function computeRetryDelayMs(attemptCount: number): number {
  const backoff = INTELLIGENCE_RETRY_BASE_MS * 2 ** Math.max(0, attemptCount - 1);
  return Math.min(backoff, INTELLIGENCE_RETRY_MAX_MS);
}

class JobLeaseLostError extends Error {}

export function createIntelligenceOrchestrator(options: OrchestratorOptions) {
  const prisma = options.prisma;
  const client = options.client ?? createIntelligenceClient();
  const vectorRepo = options.vectorRepo ?? createVectorRepository(prisma);
  const configuredModelId = options.modelId ?? env.INTELLIGENCE_MODEL_ID ?? DEFAULT_INTELLIGENCE_MODEL_ID;
  const configuredRevision = options.modelRevision ?? env.INTELLIGENCE_MODEL_REVISION ?? null;
  const maxAttempts = options.maxAttempts ?? env.INTELLIGENCE_MAX_ATTEMPTS ?? 3;
  const leaseDurationMs = options.leaseDurationMs ?? INTELLIGENCE_LEASE_DURATION_MS;
  const workerId = options.workerId ?? `worker-${randomUUID().slice(0, 8)}`;

  function activeClaim(job: ClaimedIntelligenceJob): Prisma.IntelligenceJobWhereInput {
    return {
      id: job.id,
      status: IntelligenceJobStatus.PROCESSING,
      workerId: job.workerId,
      attemptCount: job.attemptCount,
      leaseExpiresAt: { gt: new Date() }
    };
  }

  async function lockActiveClaim(tx: Prisma.TransactionClient, job: ClaimedIntelligenceJob) {
    const [owned] = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "intelligence_jobs"
      WHERE "id" = ${job.id} AND "status" = 'PROCESSING'::"IntelligenceJobStatus"
        AND "worker_id" = ${job.workerId} AND "attempt_count" = ${job.attemptCount}
        AND "lease_expires_at" > (statement_timestamp() AT TIME ZONE 'UTC')
      FOR UPDATE
    `;
    if (!owned) throw new JobLeaseLostError();
  }

  async function writeClaimedVector<T>(job: ClaimedIntelligenceJob, write: (repo: VectorRepository) => Promise<T>): Promise<T> {
    return prisma.$transaction(async (tx) => {
      await lockActiveClaim(tx, job);
      return write(createVectorRepository(tx));
    });
  }

  async function updateClaim(job: ClaimedIntelligenceJob, data: Prisma.IntelligenceJobUpdateManyMutationInput) {
    const { count } = await prisma.intelligenceJob.updateMany({ where: activeClaim(job), data });
    if (!count) throw new JobLeaseLostError();
  }

  const classificationService = createClassificationService({
    prisma,
    client,
    vectorRepo,
    enqueueJob: (jobParams) => enqueueJob(jobParams)
  });

  async function loadAuthoritativeStaffSource(staffId: string): Promise<{
    eligible: boolean;
    source: AcademicProfileEmbeddingSource;
  } | null> {
    const staff = await prisma.academicStaff.findUnique({
      where: { id: staffId },
      select: {
        id: true,
        isProfilePublic: true,
        biography: true,
        specializations: true,
        teachingInterests: true,
        user: { select: { role: true, status: true } },
        qualifications: {
          select: {
            degree: true,
            fieldOfStudy: true,
            institution: true,
            year: true,
            description: true
          }
        },
        coursesTaught: {
          select: { title: true, code: true, level: true, description: true }
        },
        experiences: {
          select: {
            role: true,
            institution: true,
            category: true,
            startYear: true,
            endYear: true,
            isCurrent: true,
            description: true
          }
        },
        achievements: {
          select: {
            title: true,
            issuer: true,
            category: true,
            year: true,
            description: true
          }
        },
        interests: {
          where: { isConfirmed: true, area: { isActive: true } },
          select: {
            areaId: true,
            area: { select: { name: true, slug: true, description: true } }
          }
        }
      }
    });

    if (!staff) return null;

    const eligible =
      staff.user.role === Role.STAFF &&
      staff.user.status === UserStatus.ACTIVE &&
      staff.isProfilePublic === true;

    return {
      eligible,
      source: {
        staffId: staff.id,
        biography: staff.biography,
        specializations: staff.specializations,
        teachingInterests: staff.teachingInterests,
        qualifications: staff.qualifications,
        coursesTaught: staff.coursesTaught,
        experiences: staff.experiences,
        achievements: staff.achievements,
        declaredResearchInterests: staff.interests.map((item) => ({
          areaId: item.areaId,
          name: item.area.name,
          slug: item.area.slug,
          description: item.area.description
        }))
      }
    };
  }

  async function loadAuthoritativePublicationSource(publicationId: string): Promise<{
    eligible: boolean;
    source: PublicationEmbeddingSource;
    internalAuthorStaffIds: string[];
  } | null> {
    const publication = await prisma.publication.findUnique({
      where: { id: publicationId },
      select: {
        id: true,
        status: true,
        title: true,
        abstract: true,
        keywords: true,
        authors: {
          where: { staffId: { not: null } },
          select: { staffId: true }
        }
      }
    });

    if (!publication) return null;

    const internalAuthorStaffIds = Array.from(
      new Set(
        publication.authors
          .map((a) => a.staffId)
          .filter((id): id is string => typeof id === "string" && id.length > 0)
      )
    );

    return {
      eligible: publication.status === PublicationStatus.VERIFIED,
      source: {
        publicationId: publication.id,
        title: publication.title,
        abstract: publication.abstract,
        keywords: publication.keywords
      },
      internalAuthorStaffIds
    };
  }

  async function loadVerifiedPublicationIdsForStaff(staffId: string): Promise<string[]> {
    const rows = await prisma.publicationAuthor.findMany({
      where: {
        staffId,
        publication: { status: PublicationStatus.VERIFIED }
      },
      select: { publicationId: true },
      distinct: ["publicationId"]
    });
    return rows.map((r) => r.publicationId).sort();
  }

  async function enqueueJob(params: {
    sourceEntityType: IntelligenceSourceEntityType;
    sourceId: string;
    representationType: EmbeddingSourceType;
    requestedContentHash?: string | null;
    modelRevision?: string | null;
    forceReprocess?: boolean;
  }, db: Prisma.TransactionClient = prisma): Promise<string> {
    const id = randomUUID();
    const now = new Date();
    const rows = await db.$queryRaw<Array<{ id: string }>>`
      INSERT INTO "intelligence_jobs" (
        "id",
        "source_entity_type",
        "source_id",
        "representation_type",
        "requested_content_hash",
        "requested_generation",
        "force_reprocess",
        "model",
        "model_revision",
        "representation_version",
        "status",
        "attempt_count",
        "max_attempts",
        "next_retry_at",
        "lease_expires_at",
        "worker_id",
        "error_code",
        "created_at",
        "updated_at"
      ) VALUES (
        ${id},
        ${params.sourceEntityType}::"IntelligenceSourceEntityType",
        ${params.sourceId},
        ${params.representationType}::"EmbeddingSourceType",
        ${params.requestedContentHash ?? null},
        1,
        ${params.forceReprocess ?? false},
        ${configuredModelId},
        ${params.modelRevision ?? configuredRevision},
        ${INTELLIGENCE_REPRESENTATION_VERSION},
        'PENDING'::"IntelligenceJobStatus",
        0,
        ${maxAttempts},
        NULL,
        NULL,
        NULL,
        NULL,
        ${now},
        ${now}
      )
      ON CONFLICT ("source_entity_type", "source_id", "representation_type")
      WHERE "status" = 'PENDING'
      DO UPDATE SET
        "requested_content_hash" = EXCLUDED."requested_content_hash",
        "requested_generation" = "intelligence_jobs"."requested_generation" + 1,
        "force_reprocess" = EXCLUDED."force_reprocess" OR "intelligence_jobs"."force_reprocess",
        "model" = EXCLUDED."model",
        "model_revision" = COALESCE(EXCLUDED."model_revision", "intelligence_jobs"."model_revision"),
        "representation_version" = EXCLUDED."representation_version",
        "attempt_count" = 0,
        "next_retry_at" = NULL,
        "error_code" = NULL,
        "updated_at" = EXCLUDED."updated_at"
      RETURNING "id"
    `;
    return rows[0]!.id;
  }

  async function cancelPendingJobsForSource(
    sourceEntityType: IntelligenceSourceEntityType,
    sourceId: string,
    representationTypes?: readonly EmbeddingSourceType[]
  ): Promise<number> {
    const result = await prisma.intelligenceJob.updateMany({
      where: {
        sourceEntityType,
        sourceId,
        status: IntelligenceJobStatus.PENDING,
        ...(representationTypes ? { representationType: { in: [...representationTypes] } } : {})
      },
      data: {
        status: IntelligenceJobStatus.CANCELLED,
        errorCode: "SOURCE_INELIGIBLE"
      }
    });
    return result.count;
  }

  async function recoverExpiredLeases(now: Date = new Date()): Promise<number> {
    // Re-queue jobs with remaining attempts; permanently fail those that exhausted attempts
    const failedCount = await prisma.$executeRaw`
      UPDATE "intelligence_jobs"
      SET "status" = 'FAILED'::"IntelligenceJobStatus",
          "lease_expires_at" = NULL,
          "worker_id" = NULL,
          "error_code" = 'LEASE_EXPIRED',
          "updated_at" = ${now}
      WHERE "status" = 'PROCESSING'::"IntelligenceJobStatus"
        AND "lease_expires_at" IS NOT NULL
        AND "lease_expires_at" < ${now}
        AND "attempt_count" >= "max_attempts"
    `;

    // For jobs that still have attempts left, mark CANCELLED if a newer PENDING job already exists
    await prisma.$executeRaw`
      UPDATE "intelligence_jobs" j
      SET "status" = 'CANCELLED'::"IntelligenceJobStatus",
          "lease_expires_at" = NULL,
          "worker_id" = NULL,
          "error_code" = 'SUPERSEDED_BY_NEWER_PENDING',
          "updated_at" = ${now}
      WHERE j."status" = 'PROCESSING'::"IntelligenceJobStatus"
        AND j."lease_expires_at" IS NOT NULL
        AND j."lease_expires_at" < ${now}
        AND j."attempt_count" < j."max_attempts"
        AND EXISTS (
          SELECT 1 FROM "intelligence_jobs" p
          WHERE p."status" = 'PENDING'::"IntelligenceJobStatus"
            AND p."source_entity_type" = j."source_entity_type"
            AND p."source_id" = j."source_id"
            AND p."representation_type" = j."representation_type"
        )
    `;

    const requeuedCount = await prisma.$executeRaw`
      UPDATE "intelligence_jobs"
      SET "status" = 'PENDING'::"IntelligenceJobStatus",
          "lease_expires_at" = NULL,
          "worker_id" = NULL,
          "next_retry_at" = ${now},
          "error_code" = 'LEASE_RECOVERED',
          "updated_at" = ${now}
      WHERE "status" = 'PROCESSING'::"IntelligenceJobStatus"
        AND "lease_expires_at" IS NOT NULL
        AND "lease_expires_at" < ${now}
        AND "attempt_count" < "max_attempts"
    `;

    return Number(failedCount) + Number(requeuedCount);
  }

  async function claimNextJob(now: Date = new Date(), jobId?: string): Promise<ClaimedIntelligenceJob | null> {
    await recoverExpiredLeases(now);
    const leaseExpiresAt = new Date(now.getTime() + leaseDurationMs);

    return prisma.$transaction(async (tx) => {
      const candidates = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT p."id"
        FROM "intelligence_jobs" p
        WHERE p."status" = 'PENDING'::"IntelligenceJobStatus"
          AND (p."next_retry_at" IS NULL OR p."next_retry_at" <= ${now})
          ${jobId ? Prisma.sql`AND p."id" = ${jobId}` : Prisma.empty}
          AND NOT EXISTS (
            SELECT 1 FROM "intelligence_jobs" active
            WHERE active."source_entity_type" = p."source_entity_type"
              AND active."source_id" = p."source_id"
              AND active."representation_type" = p."representation_type"
              AND active."status" = 'PROCESSING'::"IntelligenceJobStatus"
          )
        ORDER BY
          CASE "representation_type"
            WHEN 'PUBLICATION'::"EmbeddingSourceType" THEN 1
            WHEN 'ACADEMIC_PROFILE'::"EmbeddingSourceType" THEN 2
            ELSE 3
          END ASC,
          "created_at" ASC
        LIMIT 1
        FOR UPDATE OF p SKIP LOCKED
      `;

      const candidate = candidates[0];
      if (!candidate) return null;

      const updated = await tx.$queryRaw<ClaimedIntelligenceJob[]>`
        UPDATE "intelligence_jobs"
        SET "status" = 'PROCESSING'::"IntelligenceJobStatus",
            "attempt_count" = "attempt_count" + 1,
            "lease_expires_at" = ${leaseExpiresAt},
            "worker_id" = ${workerId},
            "updated_at" = ${now}
        WHERE "id" = ${candidate.id}
        RETURNING
          "id",
          "source_entity_type" AS "sourceEntityType",
          "source_id" AS "sourceId",
          "representation_type" AS "representationType",
          "requested_content_hash" AS "requestedContentHash",
          "requested_generation" AS "requestedGeneration",
          "force_reprocess" AS "forceReprocess",
          "model",
          "model_revision" AS "modelRevision",
          "representation_version" AS "representationVersion",
          "status",
          "attempt_count" AS "attemptCount",
          "max_attempts" AS "maxAttempts",
          "worker_id" AS "workerId"
      `;
      return updated[0] ?? null;
    });
  }

  async function finishJobSuccess(job: ClaimedIntelligenceJob, errorCode: string | null = null): Promise<void> {
    await updateClaim(job, {
      status: IntelligenceJobStatus.COMPLETED,
      leaseExpiresAt: null,
      errorCode
    });
  }

  async function finishJobCancelled(job: ClaimedIntelligenceJob, errorCode: string): Promise<void> {
    await updateClaim(job, {
      status: IntelligenceJobStatus.CANCELLED,
      leaseExpiresAt: null,
      errorCode
    });
  }

  async function finishJobFailure(
    job: ClaimedIntelligenceJob,
    error: unknown
  ): Promise<{ outcome: "RETRY_SCHEDULED" | "FAILED_PERMANENT"; errorCode: string }> {
    const isClientError = error instanceof IntelligenceClientError;
    const errorCode = isClientError
      ? (error.remoteCode ?? error.kind)
      : "UNEXPECTED_PROCESSING_ERROR";
    const retryable = isClientError ? error.retryable : false;

    if (retryable && job.attemptCount < job.maxAttempts) {
      const nextRetryAt = new Date(Date.now() + computeRetryDelayMs(job.attemptCount));

      // Guard against unique PENDING conflict if a newer job was already queued while this job ran
      const newerPending = await prisma.intelligenceJob.findFirst({
        where: {
          sourceEntityType: job.sourceEntityType,
          sourceId: job.sourceId,
          representationType: job.representationType,
          status: IntelligenceJobStatus.PENDING
        },
        select: { id: true }
      });

      if (newerPending) {
        await finishJobCancelled(job, "SUPERSEDED_BY_NEWER_PENDING");
        return { outcome: "RETRY_SCHEDULED", errorCode };
      }

      await updateClaim(job, {
        status: IntelligenceJobStatus.PENDING,
        leaseExpiresAt: null,
        workerId: null,
        nextRetryAt,
        errorCode
      });
      return { outcome: "RETRY_SCHEDULED", errorCode };
    }

    await updateClaim(job, {
      status: IntelligenceJobStatus.FAILED,
      leaseExpiresAt: null,
      errorCode
    });
    return { outcome: "FAILED_PERMANENT", errorCode };
  }

  async function resolveActiveModelIdentity(): Promise<EmbeddingModelIdentity> {
    const info = await client.getModelInfo();
    return {
      model: info.id,
      modelRevision: info.revision,
      dimensions: info.dimension,
      preprocessingVersion: info.preprocessingVersion,
      representationVersion: info.representationVersion,
      normalized: info.normalized
    };
  }

  async function processAcademicProfileJob(
    job: ClaimedIntelligenceJob,
    startedAt: number,
    force = false
  ): Promise<ProcessJobOutcome> {
    const loaded = await loadAuthoritativeStaffSource(job.sourceId);
    if (!loaded || !loaded.eligible) {
      await writeClaimedVector(job, (repo) => repo.invalidateStaffEmbeddings(job.sourceId));
      await finishJobCancelled(job, "INELIGIBLE_SOURCE");
      return {
        jobId: job.id,
        representationType: job.representationType,
        sourceId: job.sourceId,
        outcome: "CANCELLED_INELIGIBLE",
        errorCode: "INELIGIBLE_SOURCE",
        durationMs: Date.now() - startedAt
      };
    }

    const rep = buildAcademicProfileRepresentation(loaded.source);
    if (!rep.sufficient) {
      await writeClaimedVector(job, (repo) => repo.invalidateStaffEmbeddings(job.sourceId, [
        EmbeddingSourceType.ACADEMIC_PROFILE
      ]));
      await finishJobSuccess(job, "INSUFFICIENT_SOURCE");
      return {
        jobId: job.id,
        representationType: job.representationType,
        sourceId: job.sourceId,
        outcome: "INSUFFICIENT_SOURCE",
        errorCode: "INSUFFICIENT_SOURCE",
        contentHash: rep.contentHash,
        durationMs: Date.now() - startedAt
      };
    }

    const modelIdentity = await resolveActiveModelIdentity();
    if (!force) {
      const existing = await vectorRepo.findReadyEmbeddingMeta({
        sourceType: EmbeddingSourceType.ACADEMIC_PROFILE,
        staffId: job.sourceId,
        model: modelIdentity.model,
        modelRevision: modelIdentity.modelRevision,
        representationVersion: modelIdentity.representationVersion
      });
      if (existing && existing.contentHash === rep.contentHash) {
        await finishJobSuccess(job);
        return {
          jobId: job.id,
          representationType: job.representationType,
          sourceId: job.sourceId,
          outcome: "REUSED_CURRENT",
          contentHash: rep.contentHash,
          chunkCount: existing.chunkCount,
          durationMs: Date.now() - startedAt
        };
      }
    }

    const inference = await client.generateEmbeddings({
      requestId: job.id,
      items: [
        {
          id: job.sourceId,
          text: rep.text,
          contextPrefix: rep.contextPrefix
        }
      ]
    });
    const item = inference.items[0]!;

    if (options.beforePersistHook) {
      await options.beforePersistHook({ job, contentHash: rep.contentHash });
    }

    // Final authoritative eligibility & freshness check BEFORE persisting vector
    const rechecked = await loadAuthoritativeStaffSource(job.sourceId);
    if (!rechecked || !rechecked.eligible) {
      await writeClaimedVector(job, (repo) => repo.invalidateStaffEmbeddings(job.sourceId));
      await finishJobCancelled(job, "STALE_INELIGIBLE");
      return {
        jobId: job.id,
        representationType: job.representationType,
        sourceId: job.sourceId,
        outcome: "CANCELLED_INELIGIBLE",
        errorCode: "STALE_INELIGIBLE",
        durationMs: Date.now() - startedAt
      };
    }

    const recheckedRep = buildAcademicProfileRepresentation(rechecked.source);
    if (recheckedRep.contentHash !== rep.contentHash) {
      await finishJobCancelled(job, "STALE_RESULT");
      await enqueueJob({
        sourceEntityType: IntelligenceSourceEntityType.ACADEMIC_STAFF,
        sourceId: job.sourceId,
        representationType: EmbeddingSourceType.ACADEMIC_PROFILE,
        requestedContentHash: recheckedRep.contentHash
      });
      return {
        jobId: job.id,
        representationType: job.representationType,
        sourceId: job.sourceId,
        outcome: "CANCELLED_STALE",
        errorCode: "STALE_RESULT",
        durationMs: Date.now() - startedAt
      };
    }

    await writeClaimedVector(job, (repo) => repo.upsertEmbedding({
      sourceType: EmbeddingSourceType.ACADEMIC_PROFILE,
      staffId: job.sourceId,
      modelIdentity: {
        model: inference.model.id,
        modelRevision: inference.model.revision,
        dimensions: inference.model.dimension,
        preprocessingVersion: inference.model.preprocessingVersion,
        representationVersion: inference.model.representationVersion,
        normalized: inference.model.normalized
      },
      contentHash: rep.contentHash,
      sourceGeneration: job.requestedGeneration,
      chunkCount: item.chunkCount,
      evidenceMetadata: {
        ...rep.evidenceMetadata,
        tokenCount: item.tokenCount
      },
      vector: item.embedding
    }));

    await finishJobSuccess(job);
    return {
      jobId: job.id,
      representationType: job.representationType,
      sourceId: job.sourceId,
      outcome: "PERSISTED",
      contentHash: rep.contentHash,
      chunkCount: item.chunkCount,
      durationMs: Date.now() - startedAt
    };
  }

  async function processPublicationJob(
    job: ClaimedIntelligenceJob,
    startedAt: number,
    force = false
  ): Promise<ProcessJobOutcome> {
    const loaded = await loadAuthoritativePublicationSource(job.sourceId);
    if (!loaded || !loaded.eligible) {
      await writeClaimedVector(job, (repo) => repo.invalidatePublicationEmbeddings(job.sourceId));
      await finishJobCancelled(job, "INELIGIBLE_SOURCE");
      return {
        jobId: job.id,
        representationType: job.representationType,
        sourceId: job.sourceId,
        outcome: "CANCELLED_INELIGIBLE",
        errorCode: "INELIGIBLE_SOURCE",
        durationMs: Date.now() - startedAt
      };
    }

    const rep = buildPublicationRepresentation(loaded.source);
    if (!rep.sufficient) {
      await finishJobSuccess(job, "INSUFFICIENT_SOURCE");
      return {
        jobId: job.id,
        representationType: job.representationType,
        sourceId: job.sourceId,
        outcome: "INSUFFICIENT_SOURCE",
        errorCode: "INSUFFICIENT_SOURCE",
        contentHash: rep.contentHash,
        durationMs: Date.now() - startedAt
      };
    }

    const modelIdentity = await resolveActiveModelIdentity();
    if (!force) {
      const existing = await vectorRepo.findReadyEmbeddingMeta({
        sourceType: EmbeddingSourceType.PUBLICATION,
        publicationId: job.sourceId,
        model: modelIdentity.model,
        modelRevision: modelIdentity.modelRevision,
        representationVersion: modelIdentity.representationVersion
      });
      if (existing && existing.contentHash === rep.contentHash) {
        await finishJobSuccess(job);
        return {
          jobId: job.id,
          representationType: job.representationType,
          sourceId: job.sourceId,
          outcome: "REUSED_CURRENT",
          contentHash: rep.contentHash,
          chunkCount: existing.chunkCount,
          durationMs: Date.now() - startedAt
        };
      }
    }

    const inference = await client.generateEmbeddings({
      requestId: job.id,
      items: [
        {
          id: job.sourceId,
          text: rep.text,
          contextPrefix: rep.contextPrefix
        }
      ]
    });
    const item = inference.items[0]!;

    if (options.beforePersistHook) {
      await options.beforePersistHook({ job, contentHash: rep.contentHash });
    }

    const rechecked = await loadAuthoritativePublicationSource(job.sourceId);
    if (!rechecked || !rechecked.eligible) {
      await writeClaimedVector(job, (repo) => repo.invalidatePublicationEmbeddings(job.sourceId));
      await finishJobCancelled(job, "STALE_INELIGIBLE");
      return {
        jobId: job.id,
        representationType: job.representationType,
        sourceId: job.sourceId,
        outcome: "CANCELLED_INELIGIBLE",
        errorCode: "STALE_INELIGIBLE",
        durationMs: Date.now() - startedAt
      };
    }

    const recheckedRep = buildPublicationRepresentation(rechecked.source);
    if (recheckedRep.contentHash !== rep.contentHash) {
      await finishJobCancelled(job, "STALE_RESULT");
      await enqueueJob({
        sourceEntityType: IntelligenceSourceEntityType.PUBLICATION,
        sourceId: job.sourceId,
        representationType: EmbeddingSourceType.PUBLICATION,
        requestedContentHash: recheckedRep.contentHash
      });
      return {
        jobId: job.id,
        representationType: job.representationType,
        sourceId: job.sourceId,
        outcome: "CANCELLED_STALE",
        errorCode: "STALE_RESULT",
        durationMs: Date.now() - startedAt
      };
    }

    await prisma.$transaction(async (tx) => {
      await lockActiveClaim(tx, job);
      const txVectors = createVectorRepository(tx);
      await txVectors.upsertEmbedding({
        sourceType: EmbeddingSourceType.PUBLICATION,
        publicationId: job.sourceId,
        modelIdentity: {
          model: inference.model.id,
          modelRevision: inference.model.revision,
          dimensions: inference.model.dimension,
          preprocessingVersion: inference.model.preprocessingVersion,
          representationVersion: inference.model.representationVersion,
          normalized: inference.model.normalized
        },
        contentHash: rep.contentHash,
        sourceGeneration: job.requestedGeneration,
        chunkCount: item.chunkCount,
        evidenceMetadata: {
          ...rep.evidenceMetadata,
          tokenCount: item.tokenCount
        },
        vector: item.embedding
      });

      await enqueueJob({
        sourceEntityType: IntelligenceSourceEntityType.PUBLICATION,
        sourceId: job.sourceId,
        representationType: EmbeddingSourceType.PUBLICATION_CLASSIFICATION,
        requestedContentHash: rep.contentHash
      }, tx);

      const authors = await tx.academicStaff.findMany({
        where: {
          id: { in: rechecked.internalAuthorStaffIds },
          isProfilePublic: true,
          user: { role: Role.STAFF, status: UserStatus.ACTIVE }
        },
        orderBy: { id: "asc" },
        select: { id: true }
      });
      for (const author of authors) {
        await txVectors.markStaffEmbeddingsStale(author.id, [EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE]);
        await enqueueJob({
          sourceEntityType: IntelligenceSourceEntityType.ACADEMIC_STAFF,
          sourceId: author.id,
          representationType: EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE
        }, tx);
      }

      await tx.intelligenceJob.update({
        where: { id: job.id },
        data: { status: IntelligenceJobStatus.COMPLETED, leaseExpiresAt: null, errorCode: null }
      });
    });

    return {
      jobId: job.id,
      representationType: job.representationType,
      sourceId: job.sourceId,
      outcome: "PERSISTED",
      contentHash: rep.contentHash,
      chunkCount: item.chunkCount,
      durationMs: Date.now() - startedAt
    };
  }

  async function processStaffResearchExpertiseJob(
    job: ClaimedIntelligenceJob,
    startedAt: number,
    force = false
  ): Promise<ProcessJobOutcome> {
    const loaded = await loadAuthoritativeStaffSource(job.sourceId);
    if (!loaded || !loaded.eligible) {
      await writeClaimedVector(job, (repo) => repo.invalidateStaffEmbeddings(job.sourceId));
      await finishJobCancelled(job, "INELIGIBLE_SOURCE");
      return {
        jobId: job.id,
        representationType: job.representationType,
        sourceId: job.sourceId,
        outcome: "CANCELLED_INELIGIBLE",
        errorCode: "INELIGIBLE_SOURCE",
        durationMs: Date.now() - startedAt
      };
    }

    const modelIdentity = await resolveActiveModelIdentity();
    const verifiedPubIds = await loadVerifiedPublicationIdsForStaff(job.sourceId);
    const readyPubVectors = await vectorRepo.getReadyPublicationVectors({
      publicationIds: verifiedPubIds,
      model: modelIdentity.model,
      modelRevision: modelIdentity.modelRevision,
      representationVersion: modelIdentity.representationVersion
    });

    const readyPubIdSet = new Set(readyPubVectors.map((p) => p.publicationId));
    const missingPubIds = verifiedPubIds.filter((id) => !readyPubIdSet.has(id));

    // Schedule missing compatible verified publication embeddings without causing infinite loops
    for (const missingPubId of missingPubIds) {
      const existingActive = await prisma.intelligenceJob.findFirst({
        where: {
          sourceEntityType: IntelligenceSourceEntityType.PUBLICATION,
          sourceId: missingPubId,
          representationType: EmbeddingSourceType.PUBLICATION,
          status: { in: [IntelligenceJobStatus.PENDING, IntelligenceJobStatus.PROCESSING] }
        },
        select: { id: true }
      });
      if (!existingActive) {
        await enqueueJob({
          sourceEntityType: IntelligenceSourceEntityType.PUBLICATION,
          sourceId: missingPubId,
          representationType: EmbeddingSourceType.PUBLICATION
        });
      }
    }

    const declaredRep = buildDeclaredResearchInterestsRepresentation(
      loaded.source.declaredResearchInterests
    );

    if (readyPubVectors.length === 0 && !declaredRep.sufficient) {
      await writeClaimedVector(job, (repo) => repo.invalidateStaffEmbeddings(job.sourceId, [
        EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE
      ]));
      await finishJobSuccess(
        job,
        missingPubIds.length > 0 ? "AWAITING_PUBLICATION_EMBEDDINGS" : "INSUFFICIENT_SOURCE"
      );
      return {
        jobId: job.id,
        representationType: job.representationType,
        sourceId: job.sourceId,
        outcome: "INSUFFICIENT_SOURCE",
        errorCode:
          missingPubIds.length > 0 ? "AWAITING_PUBLICATION_EMBEDDINGS" : "INSUFFICIENT_SOURCE",
        durationMs: Date.now() - startedAt
      };
    }

    const contentHash = computeStaffResearchExpertiseContentHash({
      model: modelIdentity.model,
      modelRevision: modelIdentity.modelRevision,
      verifiedPublicationInputs: readyPubVectors.map((p) => ({
        publicationId: p.publicationId,
        contentHash: p.contentHash
      })),
      declaredInterestsHash: declaredRep.sufficient ? declaredRep.contentHash : null
    });

    if (!force) {
      const existing = await vectorRepo.findReadyEmbeddingMeta({
        sourceType: EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE,
        staffId: job.sourceId,
        model: modelIdentity.model,
        modelRevision: modelIdentity.modelRevision,
        representationVersion: modelIdentity.representationVersion
      });
      if (existing && existing.contentHash === contentHash) {
        await finishJobSuccess(job);
        return {
          jobId: job.id,
          representationType: job.representationType,
          sourceId: job.sourceId,
          outcome: "REUSED_CURRENT",
          contentHash,
          chunkCount: existing.chunkCount,
          durationMs: Date.now() - startedAt
        };
      }
    }

    let publicationMeanVector: number[] | null = null;
    if (readyPubVectors.length === 1) {
      publicationMeanVector = readyPubVectors[0]!.vector;
    } else if (readyPubVectors.length > 1) {
      const pubAgg = await client.aggregateEmbeddings({
        requestId: `${job.id}:pubs`,
        modelId: modelIdentity.model,
        modelRevision: modelIdentity.modelRevision,
        vectors: readyPubVectors.map((p) => p.vector)
      });
      publicationMeanVector = pubAgg.embedding;
    }

    let declaredInterestVector: number[] | null = null;
    let declaredChunkCount = 1;
    if (declaredRep.sufficient) {
      const declRes = await client.generateEmbeddings({
        requestId: `${job.id}:interests`,
        items: [{ id: `${job.sourceId}:interests`, text: declaredRep.text }]
      });
      declaredInterestVector = declRes.items[0]!.embedding;
      declaredChunkCount = declRes.items[0]!.chunkCount;
    }

    let finalVector: number[];
    let evidenceKind:
      | "COMBINED_VERIFIED_AND_DECLARED"
      | "VERIFIED_PUBLICATIONS_ONLY"
      | "DECLARED_INTERESTS_ONLY";

    if (publicationMeanVector && declaredInterestVector) {
      const combined = await client.aggregateEmbeddings({
        requestId: `${job.id}:combine`,
        modelId: modelIdentity.model,
        modelRevision: modelIdentity.modelRevision,
        vectors: [publicationMeanVector, declaredInterestVector],
        weights: [
          STAFF_RESEARCH_EXPERTISE_WEIGHTS.verifiedPublications,
          STAFF_RESEARCH_EXPERTISE_WEIGHTS.declaredInterests
        ]
      });
      finalVector = combined.embedding;
      evidenceKind = "COMBINED_VERIFIED_AND_DECLARED";
    } else if (publicationMeanVector) {
      finalVector = publicationMeanVector;
      evidenceKind = "VERIFIED_PUBLICATIONS_ONLY";
    } else {
      finalVector = declaredInterestVector!;
      evidenceKind = "DECLARED_INTERESTS_ONLY";
    }

    if (options.beforePersistHook) {
      await options.beforePersistHook({ job, contentHash });
    }

    // Final authoritative eligibility & freshness check BEFORE persisting
    const rechecked = await loadAuthoritativeStaffSource(job.sourceId);
    if (!rechecked || !rechecked.eligible) {
      await writeClaimedVector(job, (repo) => repo.invalidateStaffEmbeddings(job.sourceId));
      await finishJobCancelled(job, "STALE_INELIGIBLE");
      return {
        jobId: job.id,
        representationType: job.representationType,
        sourceId: job.sourceId,
        outcome: "CANCELLED_INELIGIBLE",
        errorCode: "STALE_INELIGIBLE",
        durationMs: Date.now() - startedAt
      };
    }

    const recheckedPubIds = await loadVerifiedPublicationIdsForStaff(job.sourceId);
    const recheckedPubVectors = await vectorRepo.getReadyPublicationVectors({
      publicationIds: recheckedPubIds,
      model: modelIdentity.model,
      modelRevision: modelIdentity.modelRevision,
      representationVersion: modelIdentity.representationVersion
    });
    const recheckedDeclared = buildDeclaredResearchInterestsRepresentation(
      rechecked.source.declaredResearchInterests
    );
    const recheckedHash = computeStaffResearchExpertiseContentHash({
      model: modelIdentity.model,
      modelRevision: modelIdentity.modelRevision,
      verifiedPublicationInputs: recheckedPubVectors.map((p) => ({
        publicationId: p.publicationId,
        contentHash: p.contentHash
      })),
      declaredInterestsHash: recheckedDeclared.sufficient ? recheckedDeclared.contentHash : null
    });

    if (recheckedHash !== contentHash) {
      await finishJobCancelled(job, "STALE_RESULT");
      await enqueueJob({
        sourceEntityType: IntelligenceSourceEntityType.ACADEMIC_STAFF,
        sourceId: job.sourceId,
        representationType: EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE,
        requestedContentHash: recheckedHash
      });
      return {
        jobId: job.id,
        representationType: job.representationType,
        sourceId: job.sourceId,
        outcome: "CANCELLED_STALE",
        errorCode: "STALE_RESULT",
        durationMs: Date.now() - startedAt
      };
    }

    await writeClaimedVector(job, (repo) => repo.upsertEmbedding({
      sourceType: EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE,
      staffId: job.sourceId,
      modelIdentity,
      contentHash,
      sourceGeneration: job.requestedGeneration,
      chunkCount: declaredChunkCount,
      evidenceMetadata: {
        evidenceKind,
        verifiedPublicationCount: readyPubVectors.length,
        totalVerifiedPublicationCount: verifiedPubIds.length,
        missingPublicationEmbeddingCount: missingPubIds.length,
        partialEvidence: missingPubIds.length > 0,
        declaredInterestCount: loaded.source.declaredResearchInterests.length,
        weights:
          evidenceKind === "COMBINED_VERIFIED_AND_DECLARED"
            ? STAFF_RESEARCH_EXPERTISE_WEIGHTS
            : null
      },
      vector: finalVector
    }));

    await finishJobSuccess(job);
    return {
      jobId: job.id,
      representationType: job.representationType,
      sourceId: job.sourceId,
      outcome: "PERSISTED",
      contentHash,
      chunkCount: declaredChunkCount,
      durationMs: Date.now() - startedAt
    };
  }

  async function processClaimedJob(
    job: ClaimedIntelligenceJob,
    force = false
  ): Promise<ProcessJobOutcome> {
    const startedAt = Date.now();
    const guard = (tx: Prisma.TransactionClient) => lockActiveClaim(tx, job);
    const heartbeat = setInterval(() => {
      void prisma.intelligenceJob.updateMany({
        where: activeClaim(job),
        data: { leaseExpiresAt: new Date(Date.now() + leaseDurationMs) }
      }).catch(() => logSanitized("lease_renewal_failed", { jobId: job.id }));
    }, Math.max(50, Math.floor(leaseDurationMs / 3)));
    heartbeat.unref();

    const leaseLost = (): ProcessJobOutcome => ({
      jobId: job.id,
      representationType: job.representationType,
      sourceId: job.sourceId,
      outcome: "CANCELLED_STALE",
      errorCode: "JOB_LEASE_LOST",
      durationMs: Date.now() - startedAt
    });
    try {
      let result: ProcessJobOutcome;
      if (job.representationType === EmbeddingSourceType.PUBLICATION) {
        result = await processPublicationJob(job, startedAt, force);
      } else if (job.representationType === EmbeddingSourceType.ACADEMIC_PROFILE) {
        result = await processAcademicProfileJob(job, startedAt, force);
      } else if (job.representationType === EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE) {
        result = await processStaffResearchExpertiseJob(job, startedAt, force);
      } else if (job.representationType === EmbeddingSourceType.RESEARCH_AREA) {
        const areaRes = await classificationService.syncResearchAreaEmbedding(job.sourceId, force, guard);
        if (areaRes.outcome === "INELIGIBLE") {
          await finishJobCancelled(job, "INELIGIBLE_SOURCE");
          result = {
            jobId: job.id,
            representationType: job.representationType,
            sourceId: job.sourceId,
            outcome: "CANCELLED_INELIGIBLE",
            errorCode: "INELIGIBLE_SOURCE",
            durationMs: Date.now() - startedAt
          };
        } else if (areaRes.outcome === "STALE_DISCARDED") {
          await finishJobCancelled(job, "STALE_RESULT");
          result = {
            jobId: job.id,
            representationType: job.representationType,
            sourceId: job.sourceId,
            outcome: "CANCELLED_STALE",
            errorCode: "STALE_RESULT",
            durationMs: Date.now() - startedAt
          };
        } else if (areaRes.outcome === "INSUFFICIENT_DESCRIPTION") {
          await finishJobSuccess(job, "INSUFFICIENT_SOURCE");
          result = {
            jobId: job.id,
            representationType: job.representationType,
            sourceId: job.sourceId,
            outcome: "INSUFFICIENT_SOURCE",
            errorCode: "INSUFFICIENT_SOURCE",
            durationMs: Date.now() - startedAt
          };
        } else {
          await finishJobSuccess(job);
          result = {
            jobId: job.id,
            representationType: job.representationType,
            sourceId: job.sourceId,
            outcome: areaRes.outcome === "REUSED_CURRENT" ? "REUSED_CURRENT" : "PERSISTED",
            contentHash: areaRes.contentHash,
            durationMs: Date.now() - startedAt
          };
        }
      } else if (job.representationType === EmbeddingSourceType.PUBLICATION_CLASSIFICATION) {
        const clsRes = await classificationService.classifyVerifiedPublication(job.sourceId, {
          force: force || job.forceReprocess,
          requestId: job.id,
          guard
        });
        if (clsRes.outcome === "INELIGIBLE") {
          await finishJobCancelled(job, "INELIGIBLE_SOURCE");
          result = {
            jobId: job.id,
            representationType: job.representationType,
            sourceId: job.sourceId,
            outcome: "CANCELLED_INELIGIBLE",
            errorCode: "INELIGIBLE_SOURCE",
            durationMs: Date.now() - startedAt
          };
        } else if (clsRes.outcome === "STALE_DISCARDED") {
          await finishJobCancelled(job, "STALE_RESULT");
          result = {
            jobId: job.id,
            representationType: job.representationType,
            sourceId: job.sourceId,
            outcome: "CANCELLED_STALE",
            errorCode: "STALE_RESULT",
            durationMs: Date.now() - startedAt
          };
        } else if (clsRes.outcome === "TAXONOMY_UNAVAILABLE") {
          await finishJobSuccess(job, "TAXONOMY_UNAVAILABLE");
          result = {
            jobId: job.id,
            representationType: job.representationType,
            sourceId: job.sourceId,
            outcome: "INSUFFICIENT_SOURCE",
            errorCode: "TAXONOMY_UNAVAILABLE",
            durationMs: Date.now() - startedAt
          };
        } else {
          await finishJobSuccess(job);
          result = {
            jobId: job.id,
            representationType: job.representationType,
            sourceId: job.sourceId,
            outcome: clsRes.outcome === "REUSED_CURRENT" ? "REUSED_CURRENT" : "PERSISTED",
            durationMs: Date.now() - startedAt
          };
        }
      } else {
        await finishJobCancelled(job, "UNSUPPORTED_REPRESENTATION_TYPE");
        result = {
          jobId: job.id,
          representationType: job.representationType,
          sourceId: job.sourceId,
          outcome: "CANCELLED_INELIGIBLE",
          errorCode: "UNSUPPORTED_REPRESENTATION_TYPE",
          durationMs: Date.now() - startedAt
        };
      }

      logSanitized("job_processed", {
        jobId: job.id,
        representationType: job.representationType,
        attemptCount: job.attemptCount,
        outcome: result.outcome,
        errorCode: result.errorCode ?? null,
        chunkCount: result.chunkCount ?? null,
        durationMs: result.durationMs
      });
      return result;
    } catch (error) {
      if (error instanceof JobLeaseLostError) return leaseLost();
      let failure: Awaited<ReturnType<typeof finishJobFailure>>;
      try {
        failure = await finishJobFailure(job, error);
      } catch (finishError) {
        if (finishError instanceof JobLeaseLostError) return leaseLost();
        throw finishError;
      }
      const durationMs = Date.now() - startedAt;
      logSanitized("job_failed", {
        jobId: job.id,
        representationType: job.representationType,
        attemptCount: job.attemptCount,
        outcome: failure.outcome,
        errorCode: failure.errorCode,
        durationMs
      });
      return {
        jobId: job.id,
        representationType: job.representationType,
        sourceId: job.sourceId,
        outcome: failure.outcome,
        errorCode: failure.errorCode,
        durationMs
      };
    } finally {
      clearInterval(heartbeat);
    }
  }

  async function processNextJob(force = false): Promise<ProcessJobOutcome | null> {
    const claimed = await claimNextJob();
    if (!claimed) return null;
    return processClaimedJob(claimed, force);
  }

  async function drainPendingJobs(maxJobs = 100, force = false): Promise<ProcessJobOutcome[]> {
    const outcomes: ProcessJobOutcome[] = [];
    for (let i = 0; i < maxJobs; i += 1) {
      const outcome = await processNextJob(force);
      if (!outcome) break;
      outcomes.push(outcome);
    }
    return outcomes;
  }

  const hooks: IntelligenceHooks = {
    async onStaffProfileContentChanged(staffId: string) {
      const loaded = await loadAuthoritativeStaffSource(staffId);
      if (!loaded || !loaded.eligible) return;
      await vectorRepo.markStaffEmbeddingsStale(staffId, [EmbeddingSourceType.ACADEMIC_PROFILE]);
      const rep = buildAcademicProfileRepresentation(loaded.source);
      await enqueueJob({
        sourceEntityType: IntelligenceSourceEntityType.ACADEMIC_STAFF,
        sourceId: staffId,
        representationType: EmbeddingSourceType.ACADEMIC_PROFILE,
        requestedContentHash: rep.contentHash
      });
    },

    async onStaffResearchInterestsChanged(staffId: string) {
      const loaded = await loadAuthoritativeStaffSource(staffId);
      if (!loaded || !loaded.eligible) return;
      await vectorRepo.markStaffEmbeddingsStale(staffId, [
        EmbeddingSourceType.ACADEMIC_PROFILE,
        EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE
      ]);
      const rep = buildAcademicProfileRepresentation(loaded.source);
      await enqueueJob({
        sourceEntityType: IntelligenceSourceEntityType.ACADEMIC_STAFF,
        sourceId: staffId,
        representationType: EmbeddingSourceType.ACADEMIC_PROFILE,
        requestedContentHash: rep.contentHash
      });
      await enqueueJob({
        sourceEntityType: IntelligenceSourceEntityType.ACADEMIC_STAFF,
        sourceId: staffId,
        representationType: EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE
      });
    },

    async onStaffVisibilityChanged(staffId: string, isProfilePublic: boolean) {
      if (!isProfilePublic) {
        await vectorRepo.invalidateStaffEmbeddings(staffId);
        await cancelPendingJobsForSource(IntelligenceSourceEntityType.ACADEMIC_STAFF, staffId);
        return;
      }

      const loaded = await loadAuthoritativeStaffSource(staffId);
      if (!loaded || !loaded.eligible) return;
      const rep = buildAcademicProfileRepresentation(loaded.source);
      await enqueueJob({
        sourceEntityType: IntelligenceSourceEntityType.ACADEMIC_STAFF,
        sourceId: staffId,
        representationType: EmbeddingSourceType.ACADEMIC_PROFILE,
        requestedContentHash: rep.contentHash
      });
      await enqueueJob({
        sourceEntityType: IntelligenceSourceEntityType.ACADEMIC_STAFF,
        sourceId: staffId,
        representationType: EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE
      });
    },

    async onStaffDeactivated(staffId: string) {
      await vectorRepo.invalidateStaffEmbeddings(staffId);
      await cancelPendingJobsForSource(IntelligenceSourceEntityType.ACADEMIC_STAFF, staffId);
    },

    async onStaffReactivated(staffId: string) {
      const loaded = await loadAuthoritativeStaffSource(staffId);
      if (!loaded || !loaded.eligible) return;
      const rep = buildAcademicProfileRepresentation(loaded.source);
      await enqueueJob({
        sourceEntityType: IntelligenceSourceEntityType.ACADEMIC_STAFF,
        sourceId: staffId,
        representationType: EmbeddingSourceType.ACADEMIC_PROFILE,
        requestedContentHash: rep.contentHash
      });
      await enqueueJob({
        sourceEntityType: IntelligenceSourceEntityType.ACADEMIC_STAFF,
        sourceId: staffId,
        representationType: EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE
      });
    },

    async onPublicationVerified(publicationId: string) {
      const loaded = await loadAuthoritativePublicationSource(publicationId);
      if (!loaded || !loaded.eligible) return;
      const rep = buildPublicationRepresentation(loaded.source);
      await enqueueJob({
        sourceEntityType: IntelligenceSourceEntityType.PUBLICATION,
        sourceId: publicationId,
        representationType: EmbeddingSourceType.PUBLICATION,
        requestedContentHash: rep.contentHash
      });

      for (const authorStaffId of loaded.internalAuthorStaffIds) {
        const staffLoaded = await loadAuthoritativeStaffSource(authorStaffId);
        if (staffLoaded?.eligible) {
          await vectorRepo.markStaffEmbeddingsStale(authorStaffId, [
            EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE
          ]);
        }
      }
    }
  };

  async function getStatusSummary(): Promise<IntelligenceStatusSummary> {
    const [eligibleStaffRows, eligiblePubCount, embeddingRows, jobGroups] = await Promise.all([
      prisma.academicStaff.findMany({
        where: {
          isProfilePublic: true,
          user: { role: Role.STAFF, status: UserStatus.ACTIVE }
        },
        select: { id: true }
      }),
      prisma.publication.count({ where: { status: PublicationStatus.VERIFIED } }),
      prisma.researchEmbedding.findMany({
        select: {
          sourceType: true,
          status: true,
          model: true,
          modelRevision: true,
          representationVersion: true,
          dimensions: true
        }
      }),
      prisma.intelligenceJob.groupBy({
        by: ["status"],
        _count: { _all: true }
      })
    ]);

    let currentAcademicProfile = 0;
    let currentPublication = 0;
    let currentResearchExpertise = 0;
    let staleRepresentations = 0;
    let incompatibleRepresentations = 0;
    let ineligibleRepresentations = 0;

    for (const row of embeddingRows) {
      if (row.status === EmbeddingStatus.INELIGIBLE) {
        ineligibleRepresentations += 1;
        continue;
      }
      if (row.status === EmbeddingStatus.STALE) {
        staleRepresentations += 1;
        continue;
      }
      const compatible =
        row.model === configuredModelId &&
        (!configuredRevision || row.modelRevision === configuredRevision) &&
        row.representationVersion === INTELLIGENCE_REPRESENTATION_VERSION &&
        row.dimensions === INTELLIGENCE_EMBEDDING_DIMENSION;

      if (!compatible) {
        incompatibleRepresentations += 1;
        continue;
      }
      if (row.status === EmbeddingStatus.READY) {
        if (row.sourceType === EmbeddingSourceType.ACADEMIC_PROFILE) currentAcademicProfile += 1;
        else if (row.sourceType === EmbeddingSourceType.PUBLICATION) currentPublication += 1;
        else if (row.sourceType === EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE)
          currentResearchExpertise += 1;
      }
    }

    let insufficientSourceStaffCount = 0;
    for (const row of eligibleStaffRows) {
      const loaded = await loadAuthoritativeStaffSource(row.id);
      if (loaded?.eligible && !buildAcademicProfileRepresentation(loaded.source).sufficient) {
        insufficientSourceStaffCount += 1;
      }
    }

    const jobMap = new Map<IntelligenceJobStatus, number>();
    for (const group of jobGroups) {
      jobMap.set(group.status, group._count._all);
    }

    return {
      eligiblePublicStaffCount: eligibleStaffRows.length,
      eligibleVerifiedPublicationCount: eligiblePubCount,
      currentEmbeddings: {
        academicProfile: currentAcademicProfile,
        publication: currentPublication,
        staffResearchExpertise: currentResearchExpertise
      },
      staleRepresentations,
      incompatibleRepresentations,
      ineligibleRepresentations,
      insufficientSourceStaffCount,
      jobs: {
        pending: jobMap.get(IntelligenceJobStatus.PENDING) ?? 0,
        processing: jobMap.get(IntelligenceJobStatus.PROCESSING) ?? 0,
        completed: jobMap.get(IntelligenceJobStatus.COMPLETED) ?? 0,
        failed: jobMap.get(IntelligenceJobStatus.FAILED) ?? 0,
        cancelled: jobMap.get(IntelligenceJobStatus.CANCELLED) ?? 0
      }
    };
  }

  async function runBackfill(backfillOpts: BackfillOptions = {}): Promise<BackfillReport> {
    const type = backfillOpts.type ?? "all";
    const dryRun = backfillOpts.dryRun ?? false;
    const force = backfillOpts.force ?? false;
    const limit = backfillOpts.limit && backfillOpts.limit > 0 ? backfillOpts.limit : null;

    const includePubs = type === "all" || type === "publication";
    const includeProfiles = type === "all" || type === "academic-profile";
    const includeExpertise = type === "all" || type === "staff-research-expertise";

    const [eligibleStaff, eligiblePubs] = await Promise.all([
      prisma.academicStaff.findMany({
        where: {
          isProfilePublic: true,
          user: { role: Role.STAFF, status: UserStatus.ACTIVE }
        },
        select: { id: true },
        orderBy: { id: "asc" }
      }),
      prisma.publication.findMany({
        where: { status: PublicationStatus.VERIFIED },
        select: { id: true },
        orderBy: { id: "asc" }
      })
    ]);

    const activeModel = dryRun ? null : await resolveActiveModelIdentity();

    const report: BackfillReport = {
      dryRun,
      type,
      force,
      limit,
      eligibleStaffCount: eligibleStaff.length,
      eligiblePublicationCount: eligiblePubs.length,
      identifiedWork: {
        publications: 0,
        academicProfiles: 0,
        staffResearchExpertise: 0
      },
      skippedCurrent: 0,
      skippedInsufficient: 0,
      processed: {
        persisted: 0,
        reused: 0,
        insufficient: 0,
        cancelled: 0,
        retryScheduled: 0,
        failed: 0
      }
    };

    const recordOutcome = (outcome: ProcessJobOutcome) => {
      if (outcome.outcome === "PERSISTED") report.processed.persisted += 1;
      else if (outcome.outcome === "REUSED_CURRENT") report.processed.reused += 1;
      else if (outcome.outcome === "INSUFFICIENT_SOURCE") report.processed.insufficient += 1;
      else if (
        outcome.outcome === "CANCELLED_INELIGIBLE" ||
        outcome.outcome === "CANCELLED_STALE"
      )
        report.processed.cancelled += 1;
      else if (outcome.outcome === "RETRY_SCHEDULED") report.processed.retryScheduled += 1;
      else report.processed.failed += 1;
    };

    let remaining = limit ?? Number.MAX_SAFE_INTEGER;

    // 1. Verified publications first so dependent research expertise embeddings can reuse them
    if (includePubs) {
      for (const pub of eligiblePubs) {
        if (remaining <= 0) break;
        const loaded = await loadAuthoritativePublicationSource(pub.id);
        if (!loaded?.eligible) continue;
        const rep = buildPublicationRepresentation(loaded.source);
        if (!rep.sufficient) {
          report.skippedInsufficient += 1;
          continue;
        }
        const existing = await prisma.researchEmbedding.findFirst({
          where: {
            sourceType: EmbeddingSourceType.PUBLICATION,
            publicationId: pub.id,
            status: EmbeddingStatus.READY,
            model: activeModel?.model ?? configuredModelId,
            ...(activeModel?.modelRevision
              ? { modelRevision: activeModel.modelRevision }
              : configuredRevision
                ? { modelRevision: configuredRevision }
                : {}),
            representationVersion: INTELLIGENCE_REPRESENTATION_VERSION,
            contentHash: rep.contentHash
          },
          select: { id: true }
        });
        if (!force && existing) {
          report.skippedCurrent += 1;
          continue;
        }
        report.identifiedWork.publications += 1;
        remaining -= 1;

        if (!dryRun) {
          const jobId = await enqueueJob({
            sourceEntityType: IntelligenceSourceEntityType.PUBLICATION,
            sourceId: pub.id,
            representationType: EmbeddingSourceType.PUBLICATION,
            requestedContentHash: rep.contentHash,
            modelRevision: activeModel?.modelRevision ?? null
          });
          const claimed = await claimNextJob(new Date(), jobId);
          if (claimed) {
            recordOutcome(await processClaimedJob(claimed, force));
          }
        }
      }
    }

    // 2. Eligible academic staff profiles (including staff with 0 publications)
    if (includeProfiles) {
      for (const staff of eligibleStaff) {
        if (remaining <= 0) break;
        const loaded = await loadAuthoritativeStaffSource(staff.id);
        if (!loaded?.eligible) continue;
        const rep = buildAcademicProfileRepresentation(loaded.source);
        if (!rep.sufficient) {
          report.skippedInsufficient += 1;
          continue;
        }
        const existing = await prisma.researchEmbedding.findFirst({
          where: {
            sourceType: EmbeddingSourceType.ACADEMIC_PROFILE,
            staffId: staff.id,
            status: EmbeddingStatus.READY,
            model: activeModel?.model ?? configuredModelId,
            ...(activeModel?.modelRevision
              ? { modelRevision: activeModel.modelRevision }
              : configuredRevision
                ? { modelRevision: configuredRevision }
                : {}),
            representationVersion: INTELLIGENCE_REPRESENTATION_VERSION,
            contentHash: rep.contentHash
          },
          select: { id: true }
        });
        if (!force && existing) {
          report.skippedCurrent += 1;
          continue;
        }
        report.identifiedWork.academicProfiles += 1;
        remaining -= 1;

        if (!dryRun) {
          const jobId = await enqueueJob({
            sourceEntityType: IntelligenceSourceEntityType.ACADEMIC_STAFF,
            sourceId: staff.id,
            representationType: EmbeddingSourceType.ACADEMIC_PROFILE,
            requestedContentHash: rep.contentHash,
            modelRevision: activeModel?.modelRevision ?? null
          });
          const claimed = await claimNextJob(new Date(), jobId);
          if (claimed) {
            recordOutcome(await processClaimedJob(claimed, force));
          }
        }
      }
    }

    // 3. Dependent staff research expertise representations
    if (includeExpertise) {
      for (const staff of eligibleStaff) {
        if (remaining <= 0) break;
        const loaded = await loadAuthoritativeStaffSource(staff.id);
        if (!loaded?.eligible) continue;
        const pubIds = await loadVerifiedPublicationIdsForStaff(staff.id);
        const declaredRep = buildDeclaredResearchInterestsRepresentation(
          loaded.source.declaredResearchInterests
        );
        if (pubIds.length === 0 && !declaredRep.sufficient) {
          report.skippedInsufficient += 1;
          continue;
        }

        if (!force && activeModel) {
          const readyPubVectors = await vectorRepo.getReadyPublicationVectors({
            publicationIds: pubIds,
            model: activeModel.model,
            modelRevision: activeModel.modelRevision,
            representationVersion: activeModel.representationVersion
          });
          const expectedHash = computeStaffResearchExpertiseContentHash({
            model: activeModel.model,
            modelRevision: activeModel.modelRevision,
            verifiedPublicationInputs: readyPubVectors.map((p) => ({
              publicationId: p.publicationId,
              contentHash: p.contentHash
            })),
            declaredInterestsHash: declaredRep.sufficient ? declaredRep.contentHash : null
          });
          const existing = await vectorRepo.findReadyEmbeddingMeta({
            sourceType: EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE,
            staffId: staff.id,
            model: activeModel.model,
            modelRevision: activeModel.modelRevision,
            representationVersion: activeModel.representationVersion
          });
          if (existing && existing.contentHash === expectedHash) {
            report.skippedCurrent += 1;
            continue;
          }
        }

        report.identifiedWork.staffResearchExpertise += 1;
        remaining -= 1;

        if (!dryRun) {
          const jobId = await enqueueJob({
            sourceEntityType: IntelligenceSourceEntityType.ACADEMIC_STAFF,
            sourceId: staff.id,
            representationType: EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE,
            modelRevision: activeModel?.modelRevision ?? null
          });
          const claimed = await claimNextJob(new Date(), jobId);
          if (claimed) {
            recordOutcome(await processClaimedJob(claimed, force));
          }
        }
      }
    }

    return report;
  }

  return {
    hooks,
    vectorRepo,
    classificationService,
    enqueueJob,
    cancelPendingJobsForSource,
    recoverExpiredLeases,
    claimNextJob,
    processClaimedJob,
    processNextJob,
    drainPendingJobs,
    getStatusSummary,
    runBackfill,
    loadAuthoritativeStaffSource,
    loadAuthoritativePublicationSource
  };
}

export type IntelligenceOrchestrator = ReturnType<typeof createIntelligenceOrchestrator>;
