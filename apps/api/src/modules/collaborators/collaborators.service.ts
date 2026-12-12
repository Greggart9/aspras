import { env } from "../../config/env";
import { AppError } from "../../utils/api-error";
import { calculatePagination } from "../../utils/pagination";
import { INTELLIGENCE_REPRESENTATION_VERSION } from "../intelligence/intelligence.constants";
import type { VectorRepository } from "../intelligence/vector.repository";
import { toPublicAcademicStaffCardDto } from "../public/public.mapper";
import type { PublicStaffFilterOptionsDto } from "../public/public.types";
import type { CollaboratorRecommendationsQuery } from "./collaborators.schema";
import type {
  CollaboratorAvailabilityStatus,
  CollaboratorRecommendationCardDto,
  CollaboratorRecommendationsResult,
  CollaboratorRepository,
  CollaboratorStructuredFilterParams,
  CollaboratorSubjectContextDto,
  CollaboratorSubjectRecord
} from "./collaborators.types";
import {
  getCollaboratorRecommendationConfig,
  type CollaboratorRecommendationConfig
} from "./recommendation-configuration";
import {
  buildCollaboratorMatchEvidence,
  type CollaboratorRelationshipContext
} from "./recommendation-evidence.service";
import {
  rankCollaboratorCandidates,
  scoreConventionalCollaboratorCandidate,
  scoreHybridCollaboratorCandidate,
  type ScoredCollaboratorCandidate
} from "./recommendation-ranking";

export interface CollaboratorService {
  getOwnRecommendations(
    userId: string,
    query: CollaboratorRecommendationsQuery
  ): Promise<CollaboratorRecommendationsResult>;
  getFilterOptions(): Promise<PublicStaffFilterOptionsDto>;
}

function buildProfileImprovementSuggestions(subject: CollaboratorSubjectRecord): string[] {
  const suggestions: string[] = [];
  if (subject.specializations.length === 0) {
    suggestions.push("Add your areas of specialization");
  }
  if (subject.declaredInterests.length === 0) {
    suggestions.push("Select your research interests");
  }
  if (subject.teachingInterests.length === 0 && subject.courseCount === 0) {
    suggestions.push("Add your teaching interests or courses taught");
  }
  if (!subject.biography || subject.biography.trim().length < 20) {
    suggestions.push("Complete your professional biography");
  }
  if (subject.qualificationCount === 0) {
    suggestions.push("Add your academic qualifications");
  }
  if (subject.experienceCount === 0) {
    suggestions.push("Add academic or professional experience");
  }
  return suggestions;
}

function hasSufficientSubjectInformation(subject: CollaboratorSubjectRecord): boolean {
  return (
    subject.specializations.length > 0 ||
    subject.declaredInterests.length > 0 ||
    subject.confirmedResearchAreas.length > 0 ||
    subject.teachingInterests.length > 0 ||
    subject.courseCount > 0 ||
    subject.qualificationCount > 0 ||
    subject.experienceCount > 0 ||
    Boolean(subject.biography && subject.biography.trim().length >= 15) ||
    subject.verifiedPublicationCount > 0
  );
}

export function createCollaboratorService(deps: {
  repo: CollaboratorRepository;
  vectorRepo?: VectorRepository;
  config?: Partial<CollaboratorRecommendationConfig>;
  modelId?: string;
  modelRevision?: string;
  /** Optional test hook invoked between candidate retrieval and final live hydration to test in-flight privacy revocation. */
  beforeHydrateHook?: () => Promise<void>;
}): CollaboratorService {
  const { repo, vectorRepo, beforeHydrateHook } = deps;
  const config = getCollaboratorRecommendationConfig(deps.config);
  const modelId = deps.modelId ?? env.INTELLIGENCE_MODEL_ID;
  const modelRevision = deps.modelRevision ?? env.INTELLIGENCE_MODEL_REVISION;

  function buildSubjectContext(
    subject: CollaboratorSubjectRecord,
    opts: {
      hasProfileEmbedding: boolean;
      hasResearchEmbedding: boolean;
      representationsPending: boolean;
    }
  ): CollaboratorSubjectContextDto {
    return {
      isProfilePublic: subject.isProfilePublic,
      departmentName: subject.departmentName,
      facultyName: subject.facultyName,
      specializations: subject.specializations,
      declaredResearchInterests: subject.declaredInterests,
      verifiedPublicationCount: subject.verifiedPublicationCount,
      hasProfileEmbedding: opts.hasProfileEmbedding,
      hasResearchEmbedding: opts.hasResearchEmbedding,
      representationsPending: opts.representationsPending,
      profileImprovementSuggestions: buildProfileImprovementSuggestions(subject)
    };
  }

  function buildEmptyResult(params: {
    query: CollaboratorRecommendationsQuery;
    subjectContext: CollaboratorSubjectContextDto;
    effectiveMethod: "hybrid" | "conventional_fallback" | "none";
    availability: CollaboratorAvailabilityStatus;
    degraded: boolean;
    candidatePoolTruncated?: boolean;
    countType?: "retrieved_candidates" | "exact_matches";
  }): CollaboratorRecommendationsResult {
    const { meta } = calculatePagination(params.query.page, params.query.limit, 0);
    return {
      items: [],
      meta: {
        ...meta,
        hasNextPage: false,
        hasPreviousPage: params.query.page > 1
      },
      subjectContext: params.subjectContext,
      recommendation: {
        methodologyVersion: config.methodologyVersion,
        requestedMethod: "hybrid",
        effectiveMethod: params.effectiveMethod,
        availability: params.availability,
        degraded: params.degraded,
        candidatePoolTruncated: params.candidatePoolTruncated ?? false,
        countType: params.countType ?? "retrieved_candidates",
        activeCategory: params.query.category
      }
    };
  }

  return {
    async getOwnRecommendations(
      userId: string,
      query: CollaboratorRecommendationsQuery
    ): Promise<CollaboratorRecommendationsResult> {
      const subject = await repo.findSubjectByUserId(userId);
      if (!subject) {
        throw new AppError(
          404,
          "STAFF_PROFILE_NOT_FOUND",
          "No academic staff profile is associated with this account."
        );
      }

      const subjectDeclaredIds = subject.declaredInterests.map((i) => i.id);
      const subjectConfirmedIds = subject.confirmedResearchAreas.map((a) => a.id);

      // Load stored compatible subject vectors from PostgreSQL pgvector (no live Python needed!).
      // Private subjects follow the conservative policy: do not persist/use public-discovery embeddings.
      let storedSubjectVectors: {
        profile: {
          embeddingId: string;
          model: string;
          modelRevision: string;
          representationVersion: string;
          contentHash: string | null;
          vector: number[];
        } | null;
        research: {
          embeddingId: string;
          model: string;
          modelRevision: string;
          representationVersion: string;
          contentHash: string | null;
          vector: number[];
        } | null;
        hasStaleOrPending: boolean;
      } = { profile: null, research: null, hasStaleOrPending: false };

      let vectorStoreFailed = false;
      if (subject.isProfilePublic && vectorRepo) {
        try {
          storedSubjectVectors = await vectorRepo.getStaffReadyEmbeddingVectors({
            staffId: subject.id,
            model: modelId,
            modelRevision,
            representationVersion: INTELLIGENCE_REPRESENTATION_VERSION
          });
        } catch {
          vectorStoreFailed = true;
        }
      }

      const hasProfileEmbedding = Boolean(storedSubjectVectors.profile);
      const hasResearchEmbedding = Boolean(storedSubjectVectors.research);
      const representationsPending = storedSubjectVectors.hasStaleOrPending;

      const subjectContext = buildSubjectContext(subject, {
        hasProfileEmbedding,
        hasResearchEmbedding,
        representationsPending
      });

      // Insufficient profile information check (do not fabricate arbitrary matches!)
      if (!hasSufficientSubjectInformation(subject)) {
        return buildEmptyResult({
          query,
          subjectContext,
          effectiveMethod: "none",
          availability: "INSUFFICIENT_PROFILE_INFORMATION",
          degraded: false,
          countType: "exact_matches"
        });
      }

      // Check dependent faculty / department compatibility
      const orgCompatible = await repo.areOrgFiltersCompatible(
        query.facultyId,
        query.departmentId
      );
      if (!orgCompatible) {
        return buildEmptyResult({
          query,
          subjectContext,
          effectiveMethod: hasProfileEmbedding || hasResearchEmbedding ? "hybrid" : "conventional_fallback",
          availability: "NO_RELEVANT_CANDIDATES",
          degraded: vectorStoreFailed
        });
      }

      // Recorded verified co-authorship counts (distinct VERIFIED publications only)
      const coAuthorCounts = await repo.getVerifiedCoAuthorCounts(subject.id);
      const coAuthorIds = Array.from(coAuthorCounts.keys());

      if (query.category === "previous_coauthors" && coAuthorIds.length === 0) {
        return buildEmptyResult({
          query,
          subjectContext,
          effectiveMethod: hasProfileEmbedding || hasResearchEmbedding ? "hybrid" : "conventional_fallback",
          availability: "NO_RELEVANT_CANDIDATES",
          degraded: vectorStoreFailed
        });
      }

      // Build unified hard filters applied BEFORE candidate LIMIT across every retrieval channel
      const hardFilters: CollaboratorStructuredFilterParams = {
        excludeStaffId: subject.id,
        facultyId: query.facultyId,
        departmentId: query.departmentId,
        rank: query.rank,
        specialization: query.specialization,
        researchArea: query.researchArea,
        publicationResearchAreaId: query.publicationResearchAreaId,
        ...(query.category === "cross_department"
          ? { excludeDepartmentId: subject.departmentId }
          : {}),
        ...(query.category === "cross_faculty"
          ? { excludeFacultyId: subject.facultyId }
          : {}),
        ...(query.category === "new" && coAuthorIds.length > 0
          ? { excludeStaffIds: coAuthorIds }
          : {}),
        ...(query.category === "previous_coauthors" ? { onlyStaffIds: coAuthorIds } : {})
      };

      const canUseHybrid =
        subject.isProfilePublic &&
        !vectorStoreFailed &&
        Boolean(vectorRepo) &&
        (hasProfileEmbedding || hasResearchEmbedding);

      const candidateIdsSet = new Set<string>();
      let candidatePoolTruncated = false;

      if (canUseHybrid && vectorRepo) {
        const [profileHitsRes, researchHitsRes, structuredRes] = await Promise.all([
          storedSubjectVectors.profile
            ? vectorRepo.findNearestFilteredPublicStaffEmbeddings({
                queryVector: storedSubjectVectors.profile.vector,
                sourceType: "ACADEMIC_PROFILE",
                model: storedSubjectVectors.profile.model,
                modelRevision: storedSubjectVectors.profile.modelRevision,
                representationVersion: storedSubjectVectors.profile.representationVersion,
                minSimilarity: config.profileSimilarityThreshold,
                candidateLimit: config.candidateLimit,
                filters: hardFilters
              })
            : Promise.resolve({ hits: [], truncated: false }),
          storedSubjectVectors.research
            ? vectorRepo.findNearestFilteredPublicStaffEmbeddings({
                queryVector: storedSubjectVectors.research.vector,
                sourceType: "STAFF_RESEARCH_EXPERTISE",
                model: storedSubjectVectors.research.model,
                modelRevision: storedSubjectVectors.research.modelRevision,
                representationVersion: storedSubjectVectors.research.representationVersion,
                minSimilarity: config.researchSimilarityThreshold,
                candidateLimit: config.candidateLimit,
                filters: hardFilters
              })
            : Promise.resolve({ hits: [], truncated: false }),
          repo.findStructuredOverlapCandidateIds({
            subjectDeclaredInterestIds: subjectDeclaredIds,
            subjectConfirmedAreaIds: subjectConfirmedIds,
            subjectSpecializations: subject.specializations,
            filters: hardFilters,
            candidateLimit: config.candidateLimit
          })
        ]);

        for (const h of profileHitsRes.hits) {
          if (h.staffId !== subject.id) candidateIdsSet.add(h.staffId);
        }
        for (const h of researchHitsRes.hits) {
          if (h.staffId !== subject.id) candidateIdsSet.add(h.staffId);
        }
        for (const id of structuredRes.staffIds) {
          if (id !== subject.id) candidateIdsSet.add(id);
        }

        candidatePoolTruncated =
          profileHitsRes.truncated || researchHitsRes.truncated || structuredRes.truncated;
      } else {
        // Conventional metadata-overlap fallback (used for private subjects or when embeddings are pending/unavailable)
        const structuredRes = await repo.findStructuredOverlapCandidateIds({
          subjectDeclaredInterestIds: subjectDeclaredIds,
          subjectConfirmedAreaIds: subjectConfirmedIds,
          subjectSpecializations: subject.specializations,
          filters: hardFilters,
          candidateLimit: config.candidateLimit
        });
        for (const id of structuredRes.staffIds) {
          if (id !== subject.id) candidateIdsSet.add(id);
        }
        candidatePoolTruncated = structuredRes.truncated;
      }

      if (beforeHydrateHook) {
        await beforeHydrateHook();
      }

      const mergedIds = Array.from(candidateIdsSet).filter((id) => id !== subject.id);

      // Final live public eligibility verification & hydration (protects against in-flight privacy revocation!)
      const hydratedCandidates = await repo.hydrateEligibleCandidates(mergedIds);
      const liveIds = hydratedCandidates.map((c) => c.id);

      // Compute EXACT semantic cosine similarities for ALL merged live candidates that have
      // compatible READY vectors so available zero/low signals are preserved in the denominator!
      let exactProfileSimMap = new Map<string, number>();
      let exactResearchSimMap = new Map<string, number>();

      if (canUseHybrid && vectorRepo && liveIds.length > 0) {
        const [pMap, rMap] = await Promise.all([
          storedSubjectVectors.profile
            ? vectorRepo.computeExactStaffVectorSimilarities({
                queryVector: storedSubjectVectors.profile.vector,
                staffIds: liveIds,
                sourceType: "ACADEMIC_PROFILE",
                model: storedSubjectVectors.profile.model,
                modelRevision: storedSubjectVectors.profile.modelRevision,
                representationVersion: storedSubjectVectors.profile.representationVersion
              })
            : Promise.resolve(new Map<string, number>()),
          storedSubjectVectors.research
            ? vectorRepo.computeExactStaffVectorSimilarities({
                queryVector: storedSubjectVectors.research.vector,
                staffIds: liveIds,
                sourceType: "STAFF_RESEARCH_EXPERTISE",
                model: storedSubjectVectors.research.model,
                modelRevision: storedSubjectVectors.research.modelRevision,
                representationVersion: storedSubjectVectors.research.representationVersion
              })
            : Promise.resolve(new Map<string, number>())
        ]);
        exactProfileSimMap = pMap;
        exactResearchSimMap = rMap;
      }

      // Score and rank candidates deterministically
      const candidateById = new Map(hydratedCandidates.map((row) => [row.id, row]));
      const scoredList: ScoredCollaboratorCandidate[] = hydratedCandidates.map((row) => {
        const input = {
          staffId: row.id,
          firstName: row.firstName,
          lastName: row.lastName,
          researchSimilarity: exactResearchSimMap.has(row.id)
            ? exactResearchSimMap.get(row.id)!
            : null,
          profileSimilarity: exactProfileSimMap.has(row.id)
            ? exactProfileSimMap.get(row.id)!
            : null,
          subjectDeclaredInterestIds: subjectDeclaredIds,
          candidateDeclaredInterestIds: row.interests.map((i) => i.area.id),
          subjectConfirmedAreaIds: subjectConfirmedIds,
          candidateConfirmedAreaIds: row.confirmedResearchAreas.map((a) => a.id),
          subjectSpecializations: subject.specializations,
          candidateSpecializations: row.specializations
        };

        return canUseHybrid
          ? scoreHybridCollaboratorCandidate(input, config)
          : scoreConventionalCollaboratorCandidate(input, config);
      });

      const ranked = rankCollaboratorCandidates(subject.id, scoredList);
      const total = ranked.length;
      const { skip, take, meta } = calculatePagination(query.page, query.limit, total);
      const pageSlice = ranked.slice(skip, skip + take);

      const items: CollaboratorRecommendationCardDto[] = pageSlice.map((scored) => {
        const row = candidateById.get(scored.staffId)!;
        const baseCard = toPublicAcademicStaffCardDto(row);
        const relationship: CollaboratorRelationshipContext = {
          sameDepartment: row.department.id === subject.departmentId,
          sameFaculty: row.department.faculty.id === subject.facultyId,
          sharedVerifiedPublicationCount: coAuthorCounts.get(row.id) ?? 0
        };

        const declaredInterestNamesById = new Map(
          row.interests.map((entry) => [entry.area.id, entry.area.name])
        );
        const confirmedAreaNamesById = new Map(
          row.confirmedResearchAreas.map((area) => [area.id, area.name])
        );

        const matchEvidence = buildCollaboratorMatchEvidence({
          scored,
          subject: {
            specializations: subject.specializations,
            teachingInterests: subject.teachingInterests
          },
          candidate: {
            specializations: row.specializations,
            teachingInterests: row.teachingInterests,
            declaredInterestNamesById,
            confirmedAreaNamesById,
            verifiedPublicationCount: row.verifiedPublicationCount,
            hasDeclaredResearchInterests: row.interests.length > 0
          },
          relationship,
          config
        });

        return {
          ...baseCard,
          relationship,
          matchEvidence
        };
      });

      // Compute truthful availability status
      let availability: CollaboratorAvailabilityStatus;
      if (total === 0) {
        if (representationsPending && !canUseHybrid) {
          availability = "REPRESENTATIONS_PENDING";
        } else if (!subject.isProfilePublic || !canUseHybrid) {
          availability = "NO_RELEVANT_CANDIDATES";
        } else {
          availability = "NO_RELEVANT_CANDIDATES";
        }
      } else if (!canUseHybrid) {
        availability = representationsPending
          ? "REPRESENTATIONS_PENDING"
          : "CONVENTIONAL_FALLBACK";
      } else if (representationsPending) {
        availability = "REPRESENTATIONS_PENDING";
      } else if (subject.verifiedPublicationCount === 0 || !hasResearchEmbedding) {
        availability = "LIMITED_EVIDENCE";
      } else {
        availability = "AVAILABLE";
      }

      return {
        items,
        meta: {
          ...meta,
          hasNextPage: meta.page < meta.totalPages,
          hasPreviousPage: meta.page > 1
        },
        subjectContext,
        recommendation: {
          methodologyVersion: config.methodologyVersion,
          requestedMethod: "hybrid",
          effectiveMethod: canUseHybrid ? "hybrid" : "conventional_fallback",
          availability,
          degraded: !canUseHybrid || vectorStoreFailed,
          candidatePoolTruncated,
          countType: "retrieved_candidates",
          activeCategory: query.category
        }
      };
    },

    async getFilterOptions(): Promise<PublicStaffFilterOptionsDto> {
      return repo.getFilterOptions();
    }
  };
}
