import {
  ClassificationRunStatus,
  ClassificationSource,
  EmbeddingSourceType,
  EmbeddingStatus,
  IntelligenceJobStatus,
  IntelligenceSourceEntityType,
  KeywordSource,
  Prisma,
  PublicationStatus,
  SuggestionReviewDecision,
  type PrismaClient
} from "@prisma/client";
import { env } from "../../config/env";
import {
  createIntelligenceClient,
  type IntelligenceClient
} from "../../integrations/intelligence.client";
import { AppError } from "../../utils/api-error";
import type {
  CreateResearchAreaBody,
  ReviewClassificationBody,
  UpdateResearchAreaBody
} from "./classification.schema";
import {
  DEFAULT_INTELLIGENCE_MODEL_ID,
  INTELLIGENCE_REPRESENTATION_VERSION
} from "./intelligence.constants";
import { buildPublicationRepresentation } from "./intelligence.representations";
import type { EmbeddingModelIdentity } from "./intelligence.types";
import {
  buildResearchAreaRepresentation,
  computeTaxonomyVersion,
  normalizeAliases,
  slugifyResearchAreaName
} from "./taxonomy.representations";
import { createVectorRepository, type VectorRepository } from "./vector.repository";

type PersistenceGuard = (tx: Prisma.TransactionClient) => Promise<void>;

export interface ClassificationServiceOptions {
  prisma: PrismaClient;
  client?: IntelligenceClient;
  vectorRepo?: VectorRepository;
  enqueueJob?: (params: {
    sourceEntityType: IntelligenceSourceEntityType;
    sourceId: string;
    representationType: EmbeddingSourceType;
    forceReprocess?: boolean;
    requestedContentHash?: string | null;
    modelRevision?: string | null;
  }) => Promise<string>;
  /** Optional test hook invoked after Python classification inference and before final persistence. */
  beforePersistClassificationHook?: (context: {
    publicationId: string;
    taxonomyVersion: string;
  }) => Promise<void>;
}

export interface ClassifyBackfillOptions {
  dryRun?: boolean;
  limit?: number;
  publicationId?: string;
  force?: boolean;
}

export function createClassificationService(options: ClassificationServiceOptions) {
  const prisma = options.prisma;
  const client = options.client ?? createIntelligenceClient();
  const vectorRepo = options.vectorRepo ?? createVectorRepository(prisma);
  const configuredModelId = env.INTELLIGENCE_MODEL_ID ?? DEFAULT_INTELLIGENCE_MODEL_ID;
  const threshold = env.INTELLIGENCE_CLASSIFICATION_THRESHOLD;
  const maxLabels = env.INTELLIGENCE_CLASSIFICATION_MAX_LABELS;
  const maxKeywords = env.INTELLIGENCE_KEYWORDS_MAX;
  const mmrLambda = env.INTELLIGENCE_KEYWORDS_MMR_LAMBDA;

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

  async function getActiveClassifiableAreas(db: Prisma.TransactionClient = prisma) {
    const areas = await db.researchArea.findMany({
      where: { isActive: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        aliases: true,
        isActive: true
      }
    });
    return areas.filter((area) => buildResearchAreaRepresentation(area).sufficient);
  }

  async function getCurrentTaxonomyVersion(db: Prisma.TransactionClient = prisma): Promise<string> {
    const active = await getActiveClassifiableAreas(db);
    return computeTaxonomyVersion(active);
  }

  async function enqueueAreaEmbedding(areaId: string, contentHash?: string | null) {
    if (!options.enqueueJob) return;
    await options.enqueueJob({
      sourceEntityType: IntelligenceSourceEntityType.RESEARCH_AREA,
      sourceId: areaId,
      representationType: EmbeddingSourceType.RESEARCH_AREA,
      requestedContentHash: contentHash ?? null
    });
  }

  async function enqueuePublicationClassification(publicationId: string) {
    if (!options.enqueueJob) return;
    await options.enqueueJob({
      sourceEntityType: IntelligenceSourceEntityType.PUBLICATION,
      sourceId: publicationId,
      representationType: EmbeddingSourceType.PUBLICATION_CLASSIFICATION,
      forceReprocess: true
    });
  }

  // -------------------------------------------------------------------------
  // 1. Taxonomy Administration (ADMIN)
  // -------------------------------------------------------------------------
  async function listAdminResearchAreas(query: {
    search?: string;
    status: "all" | "active" | "archived";
  }) {
    const where: Prisma.ResearchAreaWhereInput = {};
    if (query.status === "active") where.isActive = true;
    else if (query.status === "archived") where.isActive = false;

    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: "insensitive" } },
        { description: { contains: query.search, mode: "insensitive" } },
        { slug: { contains: query.search, mode: "insensitive" } }
      ];
    }

    const [areas, activeAreas, pubCounts, staffCounts] = await Promise.all([
      prisma.researchArea.findMany({
        where,
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
        include: {
          embeddings: {
            where: {
              model: configuredModelId,
              representationVersion: INTELLIGENCE_REPRESENTATION_VERSION
            },
            orderBy: { updatedAt: "desc" },
            take: 1
          }
        }
      }),
      getActiveClassifiableAreas(),
      prisma.publicationResearchArea.groupBy({
        by: ["areaId"],
        where: {
          isConfirmed: true,
          publication: { status: PublicationStatus.VERIFIED }
        },
        _count: { _all: true }
      }),
      prisma.staffResearchInterest.groupBy({
        by: ["areaId"],
        where: { isConfirmed: true },
        _count: { _all: true }
      })
    ]);

    const pubCountMap = new Map(pubCounts.map((r) => [r.areaId, r._count._all]));
    const staffCountMap = new Map(staffCounts.map((r) => [r.areaId, r._count._all]));
    const taxonomyVersion = computeTaxonomyVersion(activeAreas);

    const items = areas.map((area) => {
      const rep = buildResearchAreaRepresentation(area);
      const emb = area.embeddings[0] ?? null;
      let embeddingStatus: "READY" | "STALE" | "PENDING" | "INELIGIBLE" | "INSUFFICIENT_DESCRIPTION";
      if (!area.isActive) {
        embeddingStatus = "INELIGIBLE";
      } else if (!rep.sufficient) {
        embeddingStatus = "INSUFFICIENT_DESCRIPTION";
      } else if (!emb || emb.status === EmbeddingStatus.PENDING) {
        embeddingStatus = "PENDING";
      } else if (emb.status === EmbeddingStatus.READY && emb.contentHash === rep.contentHash) {
        embeddingStatus = "READY";
      } else {
        embeddingStatus = "STALE";
      }

      return {
        id: area.id,
        name: area.name,
        slug: area.slug,
        description: area.description,
        aliases: area.aliases,
        isActive: area.isActive,
        embeddingStatus,
        embeddingModelRevision: emb?.modelRevision ?? null,
        embeddingGeneratedAt: emb?.generatedAt?.toISOString() ?? null,
        confirmedPublicationCount: pubCountMap.get(area.id) ?? 0,
        declaredStaffInterestCount: staffCountMap.get(area.id) ?? 0,
        createdAt: area.createdAt.toISOString(),
        updatedAt: area.updatedAt.toISOString()
      };
    });

    const readyActiveCount = items.filter((i) => i.isActive && i.embeddingStatus === "READY").length;

    return {
      taxonomyVersion,
      activeClassifiableCount: activeAreas.length,
      readyActiveCount,
      items
    };
  }

  async function createResearchArea(input: CreateResearchAreaBody) {
    const name = input.name.trim();
    const description = input.description.trim();
    const aliases = normalizeAliases(input.aliases);
    const slug = slugifyResearchAreaName(name);
    if (!slug) {
      throw new AppError(400, "VALIDATION_ERROR", "Research area name must contain alphanumeric characters.");
    }

    const existing = await prisma.researchArea.findFirst({
      where: {
        OR: [
          { name: { equals: name, mode: "insensitive" } },
          { slug: { equals: slug, mode: "insensitive" } }
        ]
      },
      select: { id: true }
    });
    if (existing) {
      throw new AppError(
        409,
        "RESEARCH_AREA_EXISTS",
        "A research area with this name or slug already exists."
      );
    }

    const created = await prisma.researchArea.create({
      data: { name, slug, description, aliases, isActive: true }
    });

    const rep = buildResearchAreaRepresentation(created);
    await enqueueAreaEmbedding(created.id, rep.contentHash).catch(() => undefined);

    return {
      id: created.id,
      name: created.name,
      slug: created.slug,
      description: created.description,
      aliases: created.aliases,
      isActive: created.isActive,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString()
    };
  }

  async function updateResearchArea(areaId: string, input: UpdateResearchAreaBody) {
    const existing = await prisma.researchArea.findUnique({ where: { id: areaId } });
    if (!existing) {
      throw new AppError(404, "RESEARCH_AREA_NOT_FOUND", "Research area could not be found.");
    }

    const nextName = input.name !== undefined ? input.name.trim() : existing.name;
    const nextDesc = input.description !== undefined ? input.description.trim() : existing.description;
    const nextAliases =
      input.aliases !== undefined ? normalizeAliases(input.aliases) : existing.aliases;

    if (input.name !== undefined && nextName.toLowerCase() !== existing.name.toLowerCase()) {
      const conflict = await prisma.researchArea.findFirst({
        where: {
          id: { not: areaId },
          name: { equals: nextName, mode: "insensitive" }
        },
        select: { id: true }
      });
      if (conflict) {
        throw new AppError(409, "RESEARCH_AREA_EXISTS", "Another research area already uses this name.");
      }
    }

    const beforeHash = buildResearchAreaRepresentation(existing).contentHash;
    const updated = await prisma.researchArea.update({
      where: { id: areaId },
      data: {
        ...(input.name !== undefined ? { name: nextName } : {}),
        ...(input.description !== undefined ? { description: nextDesc } : {}),
        ...(input.aliases !== undefined ? { aliases: nextAliases } : {})
      }
    });
    const afterRep = buildResearchAreaRepresentation(updated);

    if (beforeHash !== afterRep.contentHash) {
      await vectorRepo.markResearchAreaEmbeddingsStale(areaId);
      // Mark unreviewed runs stale without overwriting confirmed human decisions
      await prisma.publicationClassificationRun.updateMany({
        where: {
          status: { in: [ClassificationRunStatus.AWAITING_REVIEW, ClassificationRunStatus.NO_MATCH] }
        },
        data: { status: ClassificationRunStatus.STALE }
      });
      if (updated.isActive && afterRep.sufficient) {
        await enqueueAreaEmbedding(areaId, afterRep.contentHash).catch(() => undefined);
      }
    }

    return {
      id: updated.id,
      name: updated.name,
      slug: updated.slug,
      description: updated.description,
      aliases: updated.aliases,
      isActive: updated.isActive,
      updatedAt: updated.updatedAt.toISOString()
    };
  }

  async function updateResearchAreaStatus(areaId: string, isActive: boolean) {
    const existing = await prisma.researchArea.findUnique({ where: { id: areaId } });
    if (!existing) {
      throw new AppError(404, "RESEARCH_AREA_NOT_FOUND", "Research area could not be found.");
    }

    const updated = await prisma.researchArea.update({
      where: { id: areaId },
      data: { isActive }
    });

    if (!isActive) {
      await vectorRepo.invalidateResearchAreaEmbeddings(areaId);
      await prisma.intelligenceJob.updateMany({
        where: {
          sourceEntityType: IntelligenceSourceEntityType.RESEARCH_AREA,
          sourceId: areaId,
          status: IntelligenceJobStatus.PENDING
        },
        data: { status: IntelligenceJobStatus.CANCELLED, errorCode: "AREA_ARCHIVED" }
      });
    } else {
      const rep = buildResearchAreaRepresentation(updated);
      if (rep.sufficient) {
        await enqueueAreaEmbedding(areaId, rep.contentHash).catch(() => undefined);
      }
    }

    if (existing.isActive !== isActive) {
      await prisma.publicationClassificationRun.updateMany({
        where: {
          status: { in: [ClassificationRunStatus.AWAITING_REVIEW, ClassificationRunStatus.NO_MATCH] }
        },
        data: { status: ClassificationRunStatus.STALE }
      });
    }

    return {
      id: updated.id,
      name: updated.name,
      isActive: updated.isActive,
      updatedAt: updated.updatedAt.toISOString()
    };
  }

  // -------------------------------------------------------------------------
  // 2. Category Embedding Synchronization
  // -------------------------------------------------------------------------
  async function syncResearchAreaEmbedding(areaId: string, force = false, guard?: PersistenceGuard): Promise<{
    areaId: string;
    outcome: "PERSISTED" | "REUSED_CURRENT" | "INELIGIBLE" | "INSUFFICIENT_DESCRIPTION" | "STALE_DISCARDED";
    contentHash?: string;
  }> {
    async function invalidate() {
      await prisma.$transaction(async (tx) => {
        await guard?.(tx);
        await createVectorRepository(tx).invalidateResearchAreaEmbeddings(areaId);
      });
    }

    const area = await prisma.researchArea.findUnique({
      where: { id: areaId },
      select: { id: true, name: true, slug: true, description: true, aliases: true, isActive: true }
    });
    if (!area || !area.isActive) {
      await invalidate();
      return { areaId, outcome: "INELIGIBLE" };
    }

    const rep = buildResearchAreaRepresentation(area);
    if (!rep.sufficient) {
      await invalidate();
      return { areaId, outcome: "INSUFFICIENT_DESCRIPTION" };
    }

    const modelIdentity = await resolveActiveModelIdentity();
    if (!force) {
      const existing = await prisma.researchAreaEmbedding.findUnique({
        where: {
          areaId_model_modelRevision_representationVersion: {
            areaId,
            model: modelIdentity.model,
            modelRevision: modelIdentity.modelRevision,
            representationVersion: modelIdentity.representationVersion
          }
        },
        select: { status: true, contentHash: true }
      });
      if (existing?.status === EmbeddingStatus.READY && existing.contentHash === rep.contentHash) {
        return { areaId, outcome: "REUSED_CURRENT", contentHash: rep.contentHash };
      }
    }

    const embRes = await client.generateEmbeddings({
      requestId: `area:${areaId}`,
      items: [{ id: areaId, text: rep.text }]
    });
    const vec = embRes.items[0]!.embedding;

    // Recheck active + hash before persisting
    const rechecked = await prisma.researchArea.findUnique({
      where: { id: areaId },
      select: { id: true, name: true, slug: true, description: true, aliases: true, isActive: true }
    });
    if (!rechecked || !rechecked.isActive) {
      await invalidate();
      return { areaId, outcome: "INELIGIBLE" };
    }
    const recheckedRep = buildResearchAreaRepresentation(rechecked);
    if (recheckedRep.contentHash !== rep.contentHash) {
      return { areaId, outcome: "STALE_DISCARDED" };
    }

    await prisma.$transaction(async (tx) => {
      await guard?.(tx);
      await createVectorRepository(tx).upsertResearchAreaEmbedding({
        areaId,
        modelIdentity: {
          model: embRes.model.id,
          modelRevision: embRes.model.revision,
          dimensions: embRes.model.dimension,
          preprocessingVersion: embRes.model.preprocessingVersion,
          representationVersion: embRes.model.representationVersion,
          normalized: embRes.model.normalized
        },
        contentHash: rep.contentHash,
        vector: vec
      });
    });

    return { areaId, outcome: "PERSISTED", contentHash: rep.contentHash };
  }

  async function syncTaxonomyEmbeddings(opts: { force?: boolean } = {}) {
    const activeAreas = await getActiveClassifiableAreas();
    const force = opts.force ?? false;
    let persisted = 0;
    let reused = 0;
    let skipped = 0;

    for (const area of activeAreas) {
      const res = await syncResearchAreaEmbedding(area.id, force);
      if (res.outcome === "PERSISTED") persisted += 1;
      else if (res.outcome === "REUSED_CURRENT") reused += 1;
      else skipped += 1;
    }

    return {
      taxonomyVersion: computeTaxonomyVersion(activeAreas),
      activeClassifiableCount: activeAreas.length,
      persisted,
      reused,
      skipped
    };
  }

  // -------------------------------------------------------------------------
  // 3. Verified Publication Classification & Keyword Extraction
  // -------------------------------------------------------------------------
  async function classifyVerifiedPublication(
    publicationId: string,
    opts: { force?: boolean; requestId?: string; guard?: PersistenceGuard } = {}
  ): Promise<{
    outcome:
      | "CLASSIFIED"
      | "NO_MATCH"
      | "REUSED_CURRENT"
      | "INELIGIBLE"
      | "TAXONOMY_UNAVAILABLE"
      | "STALE_DISCARDED";
    runId?: string;
    taxonomyVersion?: string;
    suggestedAreaCount?: number;
    extractedKeywordCount?: number;
  }> {
    const pub = await prisma.publication.findUnique({
      where: { id: publicationId },
      select: { id: true, status: true, title: true, abstract: true, keywords: true }
    });
    if (!pub || pub.status !== PublicationStatus.VERIFIED) {
      return { outcome: "INELIGIBLE" };
    }

    const pubRep = buildPublicationRepresentation({
      publicationId: pub.id,
      title: pub.title,
      abstract: pub.abstract,
      keywords: pub.keywords
    });
    if (!pubRep.sufficient || !pub.abstract) {
      return { outcome: "INELIGIBLE" };
    }

    const activeAreas = await getActiveClassifiableAreas();
    if (activeAreas.length === 0) {
      return { outcome: "TAXONOMY_UNAVAILABLE" };
    }

    const modelIdentity = await resolveActiveModelIdentity();
    const taxonomyVersion = computeTaxonomyVersion(activeAreas);

    // Ensure every active classifiable category has a current compatible embedding
    const expectedHashes = new Map(
      activeAreas.map((area) => [area.id, buildResearchAreaRepresentation(area).contentHash])
    );
    let readyAreaVecs = await vectorRepo.getReadyResearchAreaVectors({
      model: modelIdentity.model,
      modelRevision: modelIdentity.modelRevision,
      representationVersion: modelIdentity.representationVersion
    });
    const readyMap = new Map(readyAreaVecs.map((item) => [item.areaId, item]));
    const missingOrStaleAreaIds = activeAreas
      .filter((area) => {
        const stored = readyMap.get(area.id);
        return !stored || stored.contentHash !== expectedHashes.get(area.id);
      })
      .map((a) => a.id);

    if (missingOrStaleAreaIds.length > 0) {
      for (const areaId of missingOrStaleAreaIds) {
        await syncResearchAreaEmbedding(areaId, false, opts.guard);
      }
      readyAreaVecs = await vectorRepo.getReadyResearchAreaVectors({
        model: modelIdentity.model,
        modelRevision: modelIdentity.modelRevision,
        representationVersion: modelIdentity.representationVersion
      });
    }

    const eligibleCategoryVectors = readyAreaVecs.filter(
      (item) => expectedHashes.get(item.areaId) === item.contentHash
    );
    if (eligibleCategoryVectors.length !== activeAreas.length) {
      return { outcome: "TAXONOMY_UNAVAILABLE", taxonomyVersion };
    }

    // Check if an identical current run already exists (avoid duplicate runs)
    if (!opts.force) {
      const existingRun = await prisma.publicationClassificationRun.findFirst({
        where: {
          publicationId,
          sourceContentHash: pubRep.contentHash,
          model: modelIdentity.model,
          modelRevision: modelIdentity.modelRevision,
          taxonomyVersion,
          similarityThreshold: threshold,
          maxSuggestedLabels: maxLabels,
          status: {
            in: [
              ClassificationRunStatus.AWAITING_REVIEW,
              ClassificationRunStatus.CONFIRMED,
              ClassificationRunStatus.NO_MATCH
            ]
          }
        },
        orderBy: { createdAt: "desc" },
        select: { id: true }
      });
      if (existingRun) {
        return { outcome: "REUSED_CURRENT", runId: existingRun.id, taxonomyVersion };
      }
    }

    // Resolve compatible publication vector (reuse Phase 13 READY vector or generate fresh)
    let pubVec: number[] | null = null;
    const readyPubMeta = await vectorRepo.findReadyEmbeddingMeta({
      sourceType: EmbeddingSourceType.PUBLICATION,
      publicationId: pub.id,
      model: modelIdentity.model,
      modelRevision: modelIdentity.modelRevision,
      representationVersion: modelIdentity.representationVersion
    });
    if (readyPubMeta && readyPubMeta.contentHash === pubRep.contentHash) {
      pubVec = await vectorRepo.getVectorById(readyPubMeta.id);
    }
    if (!pubVec) {
      const embRes = await client.generateEmbeddings({
        requestId: opts.requestId ?? `pub-cls-emb:${pub.id}`,
        items: [{ id: pub.id, text: pubRep.text, contextPrefix: pubRep.contextPrefix }]
      });
      pubVec = embRes.items[0]!.embedding;
    }

    // Call Python multi-label semantic classification & extractive keyword extraction
    const [clsRes, kwRes] = await Promise.all([
      client.classifyPublication({
        requestId: opts.requestId ?? `cls:${pub.id}`,
        modelId: modelIdentity.model,
        modelRevision: modelIdentity.modelRevision,
        taxonomyVersion,
        publicationVector: pubVec,
        categories: eligibleCategoryVectors.map((c) => ({ areaId: c.areaId, vector: c.vector })),
        threshold,
        maxLabels
      }),
      client.extractKeywords({
        requestId: opts.requestId ?? `kw:${pub.id}`,
        title: pub.title,
        abstract: pub.abstract,
        modelId: modelIdentity.model,
        modelRevision: modelIdentity.modelRevision,
        publicationVector: pubVec,
        maxKeywords,
        useMmr: true,
        mmrLambda
      })
    ]);

    if (options.beforePersistClassificationHook) {
      await options.beforePersistClassificationHook({
        publicationId: pub.id,
        taxonomyVersion
      });
    }

    // Final authoritative re-check BEFORE persistence (eligibility, content hash, taxonomy version)
    const [recheckedPub, liveTaxonomyVersion] = await Promise.all([
      prisma.publication.findUnique({
        where: { id: publicationId },
        select: { id: true, status: true, title: true, abstract: true, keywords: true }
      }),
      getCurrentTaxonomyVersion()
    ]);

    if (!recheckedPub || recheckedPub.status !== PublicationStatus.VERIFIED) {
      return { outcome: "INELIGIBLE" };
    }
    const recheckedHash = buildPublicationRepresentation({
      publicationId: recheckedPub.id,
      title: recheckedPub.title,
      abstract: recheckedPub.abstract,
      keywords: recheckedPub.keywords
    }).contentHash;

    if (recheckedHash !== pubRep.contentHash || liveTaxonomyVersion !== taxonomyVersion) {
      return { outcome: "STALE_DISCARDED", taxonomyVersion: liveTaxonomyVersion };
    }

    const now = new Date();
    const runStatus =
      clsRes.status === "MATCHED"
        ? ClassificationRunStatus.AWAITING_REVIEW
        : ClassificationRunStatus.NO_MATCH;

    const createdRun = await prisma.$transaction(async (tx) => {
      await opts.guard?.(tx);
      // Mark earlier unreviewed runs STALE (never altering CONFIRMED historical runs!)
      await tx.publicationClassificationRun.updateMany({
        where: {
          publicationId: pub.id,
          status: { in: [ClassificationRunStatus.AWAITING_REVIEW, ClassificationRunStatus.NO_MATCH] }
        },
        data: { status: ClassificationRunStatus.STALE }
      });

      return tx.publicationClassificationRun.create({
        data: {
          publicationId: pub.id,
          sourceContentHash: pubRep.contentHash,
          model: clsRes.modelId,
          modelRevision: clsRes.modelRevision,
          taxonomyVersion: clsRes.taxonomyVersion,
          methodologyVersion: clsRes.methodologyVersion,
          similarityThreshold: clsRes.threshold,
          maxSuggestedLabels: clsRes.maxLabels,
          keywordConfig: {
            methodologyVersion: kwRes.methodologyVersion,
            useMmr: kwRes.useMmr,
            mmrLambda: kwRes.mmrLambda,
            maxKeywords,
            candidateCount: kwRes.candidateCount
          },
          status: runStatus,
          generatedAt: now,
          suggestions: {
            create: clsRes.suggestions.map((s) => ({
              areaId: s.areaId,
              similarityScore: s.similarityScore,
              rank: s.rank,
              decision: SuggestionReviewDecision.PENDING
            }))
          },
          keywordSuggestions: {
            create: kwRes.keywords.map((kw) => ({
              publicationId: pub.id,
              phrase: kw.phrase,
              normalizedPhrase: kw.normalizedPhrase,
              relevanceScore: kw.relevanceScore,
              rank: kw.rank,
              source: KeywordSource.MODEL_GENERATED,
              decision: SuggestionReviewDecision.PENDING
            }))
          }
        },
        select: { id: true }
      });
    });

    return {
      outcome: runStatus === ClassificationRunStatus.AWAITING_REVIEW ? "CLASSIFIED" : "NO_MATCH",
      runId: createdRun.id,
      taxonomyVersion,
      suggestedAreaCount: clsRes.suggestions.length,
      extractedKeywordCount: kwRes.keywords.length
    };
  }

  // -------------------------------------------------------------------------
  // 4. Administrator & Staff Intelligence Inspection + Human Review
  // -------------------------------------------------------------------------
  async function getAdminPublicationIntelligence(publicationId: string) {
    const pub = await prisma.publication.findUnique({
      where: { id: publicationId },
      select: {
        id: true,
        status: true,
        keywords: true,
        researchAreas: {
          where: { isConfirmed: true },
          include: { area: { select: { id: true, name: true, slug: true, description: true, isActive: true } } },
          orderBy: [{ primary: "desc" }, { area: { name: "asc" } }]
        },
        classificationRuns: {
          orderBy: { createdAt: "desc" },
          take: 5,
          include: {
            suggestions: {
              orderBy: { rank: "asc" },
              include: {
                area: { select: { id: true, name: true, slug: true, description: true, isActive: true } }
              }
            },
            keywordSuggestions: {
              orderBy: { rank: "asc" }
            }
          }
        }
      }
    });

    if (!pub) {
      throw new AppError(404, "PUBLICATION_NOT_FOUND", "Publication could not be found.");
    }

    const [activeAreas, pendingJob] = await Promise.all([
      prisma.researchArea.findMany({
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true, slug: true, description: true }
      }),
      prisma.intelligenceJob.findFirst({
        where: {
          sourceEntityType: IntelligenceSourceEntityType.PUBLICATION,
          sourceId: publicationId,
          representationType: {
            in: [EmbeddingSourceType.PUBLICATION, EmbeddingSourceType.PUBLICATION_CLASSIFICATION]
          },
          status: { in: [IntelligenceJobStatus.PENDING, IntelligenceJobStatus.PROCESSING] }
        },
        orderBy: { updatedAt: "desc" },
        select: { id: true, status: true, representationType: true }
      })
    ]);

    const currentRun = pub.classificationRuns[0] ?? null;
    const liveTaxonomyVersion = await getCurrentTaxonomyVersion();

    let processingStatus:
      | "NOT_ELIGIBLE"
      | "NOT_PROCESSED"
      | "PENDING"
      | "PROCESSING"
      | "AWAITING_REVIEW"
      | "CONFIRMED"
      | "NO_MATCH"
      | "FAILED"
      | "STALE";

    if (pub.status !== PublicationStatus.VERIFIED) {
      processingStatus = "NOT_ELIGIBLE";
    } else if (pendingJob?.status === IntelligenceJobStatus.PROCESSING) {
      processingStatus = "PROCESSING";
    } else if (pendingJob?.status === IntelligenceJobStatus.PENDING) {
      processingStatus = "PENDING";
    } else if (!currentRun) {
      processingStatus = "NOT_PROCESSED";
    } else {
      processingStatus = currentRun.status;
    }

    const confirmedKeywords = await prisma.publicationKeywordSuggestion.findMany({
      where: {
        publicationId,
        decision: SuggestionReviewDecision.ACCEPTED
      },
      orderBy: [{ rank: "asc" }, { createdAt: "desc" }],
      select: { id: true, phrase: true, normalizedPhrase: true, relevanceScore: true, source: true }
    });

    const dedupConfirmedKeywords: Array<{
      id: string;
      phrase: string;
      normalizedPhrase: string;
      relevanceScore: number;
      source: KeywordSource;
    }> = [];
    const seenKw = new Set<string>();
    for (const kw of confirmedKeywords) {
      if (seenKw.has(kw.normalizedPhrase)) continue;
      seenKw.add(kw.normalizedPhrase);
      dedupConfirmedKeywords.push(kw);
    }

    return {
      publicationId: pub.id,
      publicationStatus: pub.status,
      processingStatus,
      liveTaxonomyVersion,
      authorProvidedKeywords: pub.keywords,
      confirmedKeywords: dedupConfirmedKeywords,
      effectiveResearchAreas: pub.researchAreas.map((row) => ({
        areaId: row.areaId,
        name: row.area.name,
        slug: row.area.slug,
        description: row.area.description,
        isActive: row.area.isActive,
        source: row.source,
        similarityScore: row.similarityScore,
        primary: row.primary,
        classificationRunId: row.classificationRunId,
        confirmedAt: row.confirmedAt?.toISOString() ?? row.updatedAt.toISOString()
      })),
      currentRun: currentRun
        ? {
            id: currentRun.id,
            status: currentRun.status,
            reviewRevision: currentRun.reviewRevision,
            model: currentRun.model,
            modelRevision: currentRun.modelRevision,
            taxonomyVersion: currentRun.taxonomyVersion,
            isTaxonomyOutdated: currentRun.taxonomyVersion !== liveTaxonomyVersion,
            methodologyVersion: currentRun.methodologyVersion,
            similarityThreshold: currentRun.similarityThreshold,
            maxSuggestedLabels: currentRun.maxSuggestedLabels,
            keywordConfig: currentRun.keywordConfig,
            errorCode: currentRun.errorCode,
            reviewNote: currentRun.reviewNote,
            generatedAt: currentRun.generatedAt?.toISOString() ?? null,
            reviewedAt: currentRun.reviewedAt?.toISOString() ?? null,
            suggestions: currentRun.suggestions.map((s) => ({
              id: s.id,
              areaId: s.areaId,
              areaName: s.area.name,
              areaSlug: s.area.slug,
              areaDescription: s.area.description,
              isAreaActive: s.area.isActive,
              similarityScore: s.similarityScore,
              rank: s.rank,
              decision: s.decision,
              reviewedAt: s.reviewedAt?.toISOString() ?? null
            })),
            keywordSuggestions: currentRun.keywordSuggestions.map((kw) => ({
              id: kw.id,
              phrase: kw.phrase,
              normalizedPhrase: kw.normalizedPhrase,
              relevanceScore: kw.relevanceScore,
              rank: kw.rank,
              source: kw.source,
              decision: kw.decision,
              reviewedAt: kw.reviewedAt?.toISOString() ?? null
            }))
          }
        : null,
      availableResearchAreas: activeAreas
    };
  }

  async function requestReprocessPublication(publicationId: string) {
    const pub = await prisma.publication.findUnique({
      where: { id: publicationId },
      select: { id: true, status: true }
    });
    if (!pub) {
      throw new AppError(404, "PUBLICATION_NOT_FOUND", "Publication could not be found.");
    }
    if (pub.status !== PublicationStatus.VERIFIED) {
      throw new AppError(
        409,
        "PUBLICATION_NOT_VERIFIED",
        "Only verified publications are eligible for intelligent research classification."
      );
    }

    await enqueuePublicationClassification(publicationId);
    return {
      publicationId,
      status: "REPROCESSING_REQUESTED" as const,
      message: "Classification and keyword extraction job queued for background processing."
    };
  }

  async function reviewPublicationClassification(
    publicationId: string,
    reviewerUserId: string,
    input: ReviewClassificationBody
  ) {
    const acceptedSet = new Set(input.acceptedSuggestionIds);
    const rejectedSet = new Set(input.rejectedSuggestionIds);
    for (const id of acceptedSet) {
      if (rejectedSet.has(id)) {
        throw new AppError(
          400,
          "INVALID_REVIEW_DECISION",
          "A research area suggestion cannot be both accepted and rejected."
        );
      }
    }

    const acceptedKwSet = new Set(input.acceptedKeywordIds);
    const rejectedKwSet = new Set(input.rejectedKeywordIds);
    if (!input.runId && (acceptedSet.size || rejectedSet.size || acceptedKwSet.size || rejectedKwSet.size)) {
      throw new AppError(400, "CLASSIFICATION_RUN_REQUIRED", "Select a classification run to review its suggestions.");
    }
    for (const id of acceptedKwSet) {
      if (rejectedKwSet.has(id)) {
        throw new AppError(
          400,
          "INVALID_REVIEW_DECISION",
          "A keyword suggestion cannot be both accepted and rejected."
        );
      }
    }

    if (input.additionalAreaIds.length > 0) {
      const validAreas = await prisma.researchArea.findMany({
        where: { id: { in: input.additionalAreaIds }, isActive: true },
        select: { id: true }
      });
      if (validAreas.length !== new Set(input.additionalAreaIds).size) {
        throw new AppError(
          400,
          "INVALID_RESEARCH_AREA",
          "One or more manually added research areas do not exist or are archived."
        );
      }
    }

    const now = new Date();

    await prisma.$transaction(async (tx) => {
      const pub = await tx.publication.findUnique({
        where: { id: publicationId },
        select: { id: true, status: true, title: true, abstract: true, keywords: true }
      });
      if (!pub) {
        throw new AppError(404, "PUBLICATION_NOT_FOUND", "Publication could not be found.");
      }
      if (pub.status !== PublicationStatus.VERIFIED) {
        throw new AppError(409, "PUBLICATION_NOT_VERIFIED", "Only verified publications can receive confirmed research classifications.");
      }

      if (input.runId) {
        const run = await tx.publicationClassificationRun.findUnique({
          where: { id: input.runId },
          include: {
            suggestions: true,
            keywordSuggestions: true
          }
        });
        if (!run || run.publicationId !== publicationId) {
          throw new AppError(
            404,
            "CLASSIFICATION_RUN_NOT_FOUND",
            "Classification run does not belong to this publication."
          );
        }

        const reviewableStatuses: ClassificationRunStatus[] = [
          ClassificationRunStatus.AWAITING_REVIEW, ClassificationRunStatus.NO_MATCH, ClassificationRunStatus.CONFIRMED
        ];
        const liveContentHash = buildPublicationRepresentation({
          publicationId: pub.id, title: pub.title, abstract: pub.abstract, keywords: pub.keywords
        }).contentHash;
        if (!reviewableStatuses.includes(run.status) || run.sourceContentHash !== liveContentHash ||
            run.taxonomyVersion !== await getCurrentTaxonomyVersion(tx)) {
          throw new AppError(409, "CLASSIFICATION_REVIEW_CONFLICT", "This classification run is out of date. Request reprocessing before reviewing its suggestions.");
        }

        const suggMap = new Map(run.suggestions.map((s) => [s.id, s]));
        for (const id of [...acceptedSet, ...rejectedSet]) {
          if (!suggMap.has(id)) {
            throw new AppError(
              400,
              "INVALID_SUGGESTION_ID",
              "One or more research area suggestions do not belong to the specified run."
            );
          }
        }

        const kwMap = new Map(run.keywordSuggestions.map((k) => [k.id, k]));
        for (const id of [...acceptedKwSet, ...rejectedKwSet]) {
          if (!kwMap.has(id)) {
            throw new AppError(
              400,
              "INVALID_SUGGESTION_ID",
              "One or more keyword suggestions do not belong to the specified run."
            );
          }
        }

        // Optimistic concurrency lock on reviewRevision
        const updatedRun = await tx.publicationClassificationRun.updateMany({
          where: {
            id: run.id,
            publicationId,
            status: { in: reviewableStatuses },
            reviewRevision: input.expectedReviewRevision
          },
          data: {
            reviewRevision: { increment: 1 },
            status: ClassificationRunStatus.CONFIRMED,
            reviewedAt: now,
            reviewedById: reviewerUserId,
            reviewNote: input.reviewNote ?? null
          }
        });

        if (updatedRun.count === 0) {
          throw new AppError(
            409,
            "CLASSIFICATION_REVIEW_CONFLICT",
            "This classification run was modified by another administrator. Refresh and try again."
          );
        }

        if (acceptedSet.size > 0) {
          await tx.publicationClassificationSuggestion.updateMany({
            where: { id: { in: [...acceptedSet] }, runId: run.id },
            data: {
              decision: SuggestionReviewDecision.ACCEPTED,
              reviewedById: reviewerUserId,
              reviewedAt: now
            }
          });
        }
        if (rejectedSet.size > 0) {
          await tx.publicationClassificationSuggestion.updateMany({
            where: { id: { in: [...rejectedSet] }, runId: run.id },
            data: {
              decision: SuggestionReviewDecision.REJECTED,
              reviewedById: reviewerUserId,
              reviewedAt: now
            }
          });
        }

        if (acceptedKwSet.size > 0) {
          await tx.publicationKeywordSuggestion.updateMany({
            where: { id: { in: [...acceptedKwSet] }, runId: run.id },
            data: {
              decision: SuggestionReviewDecision.ACCEPTED,
              reviewedById: reviewerUserId,
              reviewedAt: now
            }
          });
        }
        if (rejectedKwSet.size > 0) {
          await tx.publicationKeywordSuggestion.updateMany({
            where: { id: { in: [...rejectedKwSet] }, runId: run.id },
            data: {
              decision: SuggestionReviewDecision.REJECTED,
              reviewedById: reviewerUserId,
              reviewedAt: now
            }
          });
        }

        // Apply accepted model suggestions to effective PublicationResearchArea
        // without overwriting existing MANUAL classifications!
        for (const suggId of acceptedSet) {
          const sugg = suggMap.get(suggId)!;
          const existingArea = await tx.publicationResearchArea.findUnique({
            where: { publicationId_areaId: { publicationId, areaId: sugg.areaId } }
          });
          if (!existingArea) {
            await tx.publicationResearchArea.create({
              data: {
                publicationId,
                areaId: sugg.areaId,
                source: ClassificationSource.MODEL,
                isConfirmed: true,
                similarityScore: sugg.similarityScore,
                classificationRunId: run.id,
                confirmedById: reviewerUserId,
                confirmedAt: now
              }
            });
          } else if (existingArea.source === ClassificationSource.MODEL) {
            await tx.publicationResearchArea.update({
              where: { publicationId_areaId: { publicationId, areaId: sugg.areaId } },
              data: {
                isConfirmed: true,
                similarityScore: sugg.similarityScore,
                classificationRunId: run.id,
                confirmedById: reviewerUserId,
                confirmedAt: now
              }
            });
          }
        }

        // A revised rejection withdraws the effective area from this run only.
        for (const suggId of rejectedSet) {
          const sugg = suggMap.get(suggId)!;
          await tx.publicationResearchArea.deleteMany({
            where: {
              publicationId,
              areaId: sugg.areaId,
              source: ClassificationSource.MODEL,
              OR: [{ classificationRunId: run.id }, { isConfirmed: false }]
            }
          });
        }
      }

      // Apply manual additions (distinct MANUAL provenance)
      for (const areaId of new Set(input.additionalAreaIds)) {
        await tx.publicationResearchArea.upsert({
          where: { publicationId_areaId: { publicationId, areaId } },
          create: {
            publicationId,
            areaId,
            source: ClassificationSource.MANUAL,
            isConfirmed: true,
            confirmedById: reviewerUserId,
            confirmedAt: now
          },
          update: {
            isConfirmed: true,
            confirmedById: reviewerUserId,
            confirmedAt: now
          }
        });
      }

      // Apply explicit removals of confirmed areas if requested by admin
      if (input.removeAreaIds.length > 0) {
        await tx.publicationResearchArea.deleteMany({
          where: {
            publicationId,
            areaId: { in: input.removeAreaIds }
          }
        });
      }
    });

    return getAdminPublicationIntelligence(publicationId);
  }

  async function getStaffPublicationIntelligence(userId: string, publicationId: string) {
    const staff = await prisma.academicStaff.findUnique({
      where: { userId },
      select: { id: true }
    });
    if (!staff) {
      throw new AppError(404, "STAFF_PROFILE_NOT_FOUND", "Academic staff profile not found.");
    }

    const pub = await prisma.publication.findFirst({
      where: {
        id: publicationId,
        OR: [{ submittedById: staff.id }, { authors: { some: { staffId: staff.id } } }]
      },
      select: {
        id: true,
        status: true,
        keywords: true,
        researchAreas: {
          where: { isConfirmed: true },
          include: { area: { select: { id: true, name: true, slug: true } } },
          orderBy: [{ primary: "desc" }, { area: { name: "asc" } }]
        },
        classificationRuns: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { status: true, reviewedAt: true, generatedAt: true }
        }
      }
    });

    if (!pub) {
      throw new AppError(404, "PUBLICATION_NOT_FOUND", "Authorized publication could not be found.");
    }

    const acceptedKeywords = await prisma.publicationKeywordSuggestion.findMany({
      where: { publicationId, decision: SuggestionReviewDecision.ACCEPTED },
      orderBy: { rank: "asc" },
      select: { phrase: true, normalizedPhrase: true }
    });
    const dedupKws: string[] = [];
    const seen = new Set<string>();
    for (const kw of acceptedKeywords) {
      if (!seen.has(kw.normalizedPhrase)) {
        seen.add(kw.normalizedPhrase);
        dedupKws.push(kw.phrase);
      }
    }

    return {
      publicationId: pub.id,
      publicationStatus: pub.status,
      classificationStatus:
        pub.status !== PublicationStatus.VERIFIED
          ? "NOT_ELIGIBLE"
          : (pub.classificationRuns[0]?.status ?? "NOT_PROCESSED"),
      confirmedResearchAreas: pub.researchAreas.map((r) => ({
        id: r.area.id,
        name: r.area.name,
        slug: r.area.slug,
        source: r.source
      })),
      authorProvidedKeywords: pub.keywords,
      confirmedExtractedKeywords: dedupKws
    };
  }

  // -------------------------------------------------------------------------
  // 5. Backfill & Diagnostics
  // -------------------------------------------------------------------------
  async function getClassificationStatusSummary() {
    const [
      activeAreas,
      verifiedPubCount,
      confirmedAreaPubs,
      runGroups,
      pendingSuggestions,
      acceptedKeywords
    ] = await Promise.all([
      getActiveClassifiableAreas(),
      prisma.publication.count({ where: { status: PublicationStatus.VERIFIED } }),
      prisma.publicationResearchArea.groupBy({
        by: ["publicationId"],
        where: { isConfirmed: true, publication: { status: PublicationStatus.VERIFIED } }
      }),
      prisma.publicationClassificationRun.groupBy({
        by: ["status"],
        _count: { _all: true }
      }),
      prisma.publicationClassificationSuggestion.count({
        where: { decision: SuggestionReviewDecision.PENDING }
      }),
      prisma.publicationKeywordSuggestion.count({
        where: { decision: SuggestionReviewDecision.ACCEPTED }
      })
    ]);

    const readyAreaCount = await prisma.researchAreaEmbedding.count({
      where: {
        status: EmbeddingStatus.READY,
        model: configuredModelId,
        representationVersion: INTELLIGENCE_REPRESENTATION_VERSION,
        area: { isActive: true }
      }
    });

    const runMap = new Map(runGroups.map((g) => [g.status, g._count._all]));

    return {
      taxonomyVersion: computeTaxonomyVersion(activeAreas),
      activeClassifiableAreas: activeAreas.length,
      readyCategoryEmbeddings: readyAreaCount,
      verifiedPublications: verifiedPubCount,
      publicationsWithConfirmedAreas: confirmedAreaPubs.length,
      classificationRuns: {
        pending: runMap.get(ClassificationRunStatus.PENDING) ?? 0,
        processing: runMap.get(ClassificationRunStatus.PROCESSING) ?? 0,
        awaitingReview: runMap.get(ClassificationRunStatus.AWAITING_REVIEW) ?? 0,
        confirmed: runMap.get(ClassificationRunStatus.CONFIRMED) ?? 0,
        noMatch: runMap.get(ClassificationRunStatus.NO_MATCH) ?? 0,
        failed: runMap.get(ClassificationRunStatus.FAILED) ?? 0,
        stale: runMap.get(ClassificationRunStatus.STALE) ?? 0
      },
      pendingAreaSuggestions: pendingSuggestions,
      confirmedExtractedKeywords: acceptedKeywords
    };
  }

  async function runClassificationBackfill(opts: ClassifyBackfillOptions = {}) {
    const dryRun = opts.dryRun ?? false;
    const force = opts.force ?? false;
    const limit = opts.limit && opts.limit > 0 ? opts.limit : null;

    const activeAreas = await getActiveClassifiableAreas();
    const taxonomyVersion = computeTaxonomyVersion(activeAreas);

    const pubs = await prisma.publication.findMany({
      where: {
        status: PublicationStatus.VERIFIED,
        ...(opts.publicationId ? { id: opts.publicationId } : {})
      },
      orderBy: { id: "asc" },
      select: { id: true, title: true, abstract: true, keywords: true }
    });

    if (!dryRun) {
      await syncTaxonomyEmbeddings({ force: false });
    }

    let identified = 0;
    let skippedCurrent = 0;
    let classified = 0;
    let noMatch = 0;
    let failed = 0;

    let remaining = limit ?? Number.MAX_SAFE_INTEGER;

    for (const pub of pubs) {
      if (remaining <= 0) break;
      const rep = buildPublicationRepresentation({
        publicationId: pub.id,
        title: pub.title,
        abstract: pub.abstract,
        keywords: pub.keywords
      });
      if (!rep.sufficient) continue;

      if (!force) {
        const existing = await prisma.publicationClassificationRun.findFirst({
          where: {
            publicationId: pub.id,
            sourceContentHash: rep.contentHash,
            taxonomyVersion,
            status: {
              in: [
                ClassificationRunStatus.AWAITING_REVIEW,
                ClassificationRunStatus.CONFIRMED,
                ClassificationRunStatus.NO_MATCH
              ]
            }
          },
          select: { id: true }
        });
        if (existing) {
          skippedCurrent += 1;
          continue;
        }
      }

      identified += 1;
      remaining -= 1;

      if (!dryRun) {
        try {
          const res = await classifyVerifiedPublication(pub.id, { force });
          if (res.outcome === "CLASSIFIED") classified += 1;
          else if (res.outcome === "NO_MATCH") noMatch += 1;
          else if (res.outcome === "REUSED_CURRENT") skippedCurrent += 1;
          else failed += 1;
        } catch {
          failed += 1;
        }
      }
    }

    return {
      dryRun,
      force,
      limit,
      taxonomyVersion,
      eligibleVerifiedPublications: pubs.length,
      identifiedWork: identified,
      skippedCurrent,
      processed: {
        classified,
        noMatch,
        failed
      }
    };
  }

  return {
    listAdminResearchAreas,
    createResearchArea,
    updateResearchArea,
    updateResearchAreaStatus,
    syncResearchAreaEmbedding,
    syncTaxonomyEmbeddings,
    classifyVerifiedPublication,
    getAdminPublicationIntelligence,
    requestReprocessPublication,
    reviewPublicationClassification,
    getStaffPublicationIntelligence,
    getClassificationStatusSummary,
    runClassificationBackfill,
    getCurrentTaxonomyVersion
  };
}

export type ClassificationService = ReturnType<typeof createClassificationService>;
