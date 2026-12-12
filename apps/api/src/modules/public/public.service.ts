import {
  IntelligenceClientError,
  type IntelligenceClient
} from "../../integrations/intelligence.client";
import type { ProfilePhotoStorage } from "../../integrations/storage/profile-photo.storage";
import { AppError } from "../../utils/api-error";
import { calculatePagination } from "../../utils/pagination";
import type { VectorRepository } from "../intelligence/vector.repository";
import {
  fuseHybridStaffCandidates,
  preprocessInteractiveSearchQuery
} from "../search/hybrid-ranking";
import { buildStaffMatchEvidence } from "../search/match-explanation.service";
import {
  getIntelligentSearchConfig,
  type IntelligentSearchRuntimeConfig
} from "../search/search-configuration";
import { buildStaffDisplayName } from "../staff/staff.types";
import {
  toPublicAcademicStaffCardDto,
  toPublicPublicationCardDto,
  toPublicPublicationDetailDto,
  toPublicStaffProfileDto
} from "./public.mapper";
import {
  PUBLIC_STAFF_PUBS_DEFAULT_LIMIT,
  type PublicPublicationDirectoryQuery,
  type PublicStaffDirectoryQuery,
  type PublicStaffPublicationsQuery
} from "./public.schema";
import type {
  PublicHomepageDto,
  PublicPublicationCardDto,
  PublicPublicationDetailDto,
  PublicPublicationDirectoryResult,
  PublicPublicationFilterOptionsDto,
  PublicRepository,
  PublicStaffDirectoryResult,
  PublicStaffFilterOptionsDto,
  PublicStaffProfileDto,
  PublicStaffPublicationsResult,
  PublicStaffSearchFallbackReason
} from "./public.types";

export interface PublicService {
  getHomepage(): Promise<PublicHomepageDto>;
  getPublicStaffPhoto(staffId: string): Promise<{ buffer: Buffer; mimeType: "image/webp" }>;

  // Phase 11 — Public Academic Staff Directory & Profiles
  searchPublicStaffDirectory(
    query: PublicStaffDirectoryQuery
  ): Promise<PublicStaffDirectoryResult>;
  getPublicStaffFilterOptions(): Promise<PublicStaffFilterOptionsDto>;
  getPublicStaffProfile(staffId: string): Promise<PublicStaffProfileDto>;
  listPublicStaffPublications(
    staffId: string,
    query: PublicStaffPublicationsQuery
  ): Promise<PublicStaffPublicationsResult>;

  // Phase 12 — Public Research Publication Directory & Details
  searchPublicPublicationsDirectory(
    query: PublicPublicationDirectoryQuery
  ): Promise<PublicPublicationDirectoryResult>;
  getPublicPublicationFilterOptions(): Promise<PublicPublicationFilterOptionsDto>;
  getPublicPublicationDetail(publicationId: string): Promise<PublicPublicationDetailDto>;
  getRelatedPublicPublications(publicationId: string): Promise<PublicPublicationCardDto[]>;
}

function mapIntelligenceErrorToFallbackReason(
  error: unknown
): PublicStaffSearchFallbackReason {
  if (error instanceof IntelligenceClientError) {
    switch (error.kind) {
      case "TIMEOUT":
        return "INTELLIGENCE_TIMEOUT";
      case "MODEL_NOT_READY":
        return "MODEL_NOT_READY";
      case "INCOMPATIBLE_MODEL":
        return "INCOMPATIBLE_MODEL";
      case "UNREACHABLE":
      case "UNAUTHORIZED":
        return "INTELLIGENCE_UNAVAILABLE";
      default:
        return "INTELLIGENCE_ERROR";
    }
  }
  return "INTELLIGENCE_UNAVAILABLE";
}

export function createPublicService(deps: {
  repo: PublicRepository;
  photoStorage: ProfilePhotoStorage;
  intelligenceClient?: IntelligenceClient;
  vectorRepo?: VectorRepository;
  searchConfig?: Partial<IntelligentSearchRuntimeConfig>;
}): PublicService {
  const { repo, photoStorage, intelligenceClient, vectorRepo } = deps;
  const searchConfig = getIntelligentSearchConfig(deps.searchConfig);

  async function runStandardDirectorySearch(
    query: PublicStaffDirectoryQuery,
    searchMeta: PublicStaffDirectoryResult["search"]
  ): Promise<PublicStaffDirectoryResult> {
    const effectiveSort = query.sort ?? (query.q ? "relevance" : "name_asc");
    const raw = await repo.searchPublicStaffDirectory({
      q: query.q,
      mode: "standard",
      facultyId: query.facultyId,
      departmentId: query.departmentId,
      rank: query.rank,
      specialization: query.specialization,
      researchArea: query.researchArea,
      publicationResearchAreaId: query.publicationResearchAreaId,
      sort: effectiveSort,
      page: query.page,
      limit: query.limit
    });

    const { meta } = calculatePagination(query.page, query.limit, raw.total);
    return {
      items: raw.items.map(toPublicAcademicStaffCardDto),
      meta: {
        ...meta,
        hasNextPage: meta.page < meta.totalPages,
        hasPreviousPage: meta.page > 1,
        sort: effectiveSort
      },
      totalPublicStaff: raw.totalPublicStaff,
      search: searchMeta
    };
  }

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
    },

    async searchPublicStaffDirectory(
      query: PublicStaffDirectoryQuery
    ): Promise<PublicStaffDirectoryResult> {
      const requestedMode = query.mode ?? "standard";

      // Empty queries never invoke the intelligence service; browse eligible public staff directly.
      if (!query.q) {
        return runStandardDirectorySearch(query, {
          requestedMode,
          effectiveMode: "standard",
          fallbackUsed: false,
          candidatePoolTruncated: false,
          countType: "exact_matches"
        });
      }

      // Standard search mode remains an unweakened, independently testable baseline.
      if (requestedMode === "standard") {
        return runStandardDirectorySearch(query, {
          requestedMode: "standard",
          effectiveMode: "standard",
          fallbackUsed: false,
          candidatePoolTruncated: false,
          countType: "exact_matches"
        });
      }

      // Intelligent search requires the server-to-server intelligence client, vector repository,
      // and repository search helpers. When absent, fall back gracefully with truthful metadata.
      if (
        !intelligenceClient ||
        !vectorRepo ||
        !repo.checkPublicStaffSearchPreconditions ||
        !repo.searchConventionalStaffCandidates ||
        !repo.hydratePublicStaffForSearch
      ) {
        return runStandardDirectorySearch(query, {
          requestedMode: "intelligent",
          effectiveMode: "standard",
          fallbackUsed: true,
          fallbackReason: "INTELLIGENCE_UNAVAILABLE",
          candidatePoolTruncated: false,
          countType: "exact_matches"
        });
      }

      const preconditions = await repo.checkPublicStaffSearchPreconditions({
        facultyId: query.facultyId,
        departmentId: query.departmentId
      });

      if (preconditions.totalPublicStaff === 0 || !preconditions.orgCompatible) {
        const effectiveSort = query.sort ?? "relevance";
        const { meta } = calculatePagination(query.page, query.limit, 0);
        return {
          items: [],
          meta: {
            ...meta,
            hasNextPage: false,
            hasPreviousPage: query.page > 1,
            sort: effectiveSort
          },
          totalPublicStaff: preconditions.totalPublicStaff,
          search: {
            requestedMode: "intelligent",
            effectiveMode: "intelligent",
            fallbackUsed: false,
            candidatePoolTruncated: false,
            countType: "retrieved_candidates"
          }
        };
      }

      const preprocessedQuery = preprocessInteractiveSearchQuery(query.q);
      if (!preprocessedQuery) {
        return runStandardDirectorySearch(
          { ...query, q: undefined },
          {
            requestedMode: "intelligent",
            effectiveMode: "standard",
            fallbackUsed: false,
            candidatePoolTruncated: false,
            countType: "exact_matches"
          }
        );
      }

      // Generate real query embedding via Python FastAPI with bounded interactive timeout.
      // Visitor query text is never logged or persisted.
      let queryVector: number[];
      let activeModelId: string;
      let activeModelRevision: string;
      let activeRepresentationVersion: string;

      try {
        const embeddingRes = await intelligenceClient.generateEmbeddings(
          {
            items: [{ id: "query", text: preprocessedQuery }]
          },
          {
            timeoutMs: searchConfig.timeoutMs,
            maxTransientRetries: 0
          }
        );
        const embeddedItem = embeddingRes.items[0];
        if (!embeddedItem) {
          throw new IntelligenceClientError(
            "INVALID_RESPONSE",
            "Intelligence service returned empty embedding items"
          );
        }
        queryVector = embeddedItem.embedding;
        activeModelId = embeddingRes.model.id;
        activeModelRevision = embeddingRes.model.revision;
        activeRepresentationVersion = embeddingRes.model.representationVersion;
      } catch (error) {
        const fallbackReason = mapIntelligenceErrorToFallbackReason(error);
        return runStandardDirectorySearch(query, {
          requestedMode: "intelligent",
          effectiveMode: "standard",
          fallbackUsed: true,
          fallbackReason,
          candidatePoolTruncated: false,
          countType: "exact_matches"
        });
      }

      const effectiveSort = query.sort ?? "relevance";
      const structuredFilters = {
        facultyId: query.facultyId,
        departmentId: query.departmentId,
        rank: query.rank,
        specialization: query.specialization,
        researchArea: query.researchArea,
        publicationResearchAreaId: query.publicationResearchAreaId
      };

      const [conventionalResult, profileSemanticResult, researchSemanticResult] = await Promise.all(
        [
          repo.searchConventionalStaffCandidates(
            {
              q: preprocessedQuery,
              mode: "intelligent",
              ...structuredFilters,
              sort: "relevance",
              page: 1,
              limit: searchConfig.candidateLimit
            },
            searchConfig.candidateLimit
          ),
          vectorRepo.findNearestFilteredPublicStaffEmbeddings({
            queryVector,
            sourceType: "ACADEMIC_PROFILE",
            model: activeModelId,
            modelRevision: activeModelRevision,
            representationVersion: activeRepresentationVersion,
            minSimilarity: searchConfig.profileThreshold,
            candidateLimit: searchConfig.candidateLimit,
            filters: structuredFilters
          }),
          vectorRepo.findNearestFilteredPublicStaffEmbeddings({
            queryVector,
            sourceType: "STAFF_RESEARCH_EXPERTISE",
            model: activeModelId,
            modelRevision: activeModelRevision,
            representationVersion: activeRepresentationVersion,
            minSimilarity: searchConfig.researchThreshold,
            candidateLimit: searchConfig.candidateLimit,
            filters: structuredFilters
          })
        ]
      );

      const fused = fuseHybridStaffCandidates({
        conventionalHits: conventionalResult.candidates,
        profileSemanticHits: profileSemanticResult.hits.map((hit, idx) => ({
          staffId: hit.staffId,
          rank: idx + 1,
          similarity: hit.similarity
        })),
        researchSemanticHits: researchSemanticResult.hits.map((hit, idx) => ({
          staffId: hit.staffId,
          rank: idx + 1,
          similarity: hit.similarity
        })),
        config: searchConfig
      });

      const candidatePoolTruncated =
        conventionalResult.truncated ||
        profileSemanticResult.truncated ||
        researchSemanticResult.truncated;

      if (fused.length === 0) {
        const { meta } = calculatePagination(query.page, query.limit, 0);
        return {
          items: [],
          meta: {
            ...meta,
            hasNextPage: false,
            hasPreviousPage: query.page > 1,
            sort: effectiveSort
          },
          totalPublicStaff: preconditions.totalPublicStaff,
          search: {
            requestedMode: "intelligent",
            effectiveMode: "intelligent",
            fallbackUsed: false,
            candidatePoolTruncated,
            countType: "retrieved_candidates"
          }
        };
      }

      // Live re-verification of public eligibility & safe projection hydration
      const hydratedRows = await repo.hydratePublicStaffForSearch(fused.map((c) => c.staffId));
      const hydratedById = new Map(hydratedRows.map((row) => [row.id, row]));

      const liveCandidates = fused
        .map((candidate) => {
          const row = hydratedById.get(candidate.staffId);
          return row ? { candidate, row } : null;
        })
        .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

      if (effectiveSort === "name_asc") {
        liveCandidates.sort(
          (a, b) =>
            a.row.lastName.localeCompare(b.row.lastName) ||
            a.row.firstName.localeCompare(b.row.firstName) ||
            a.row.id.localeCompare(b.row.id)
        );
      } else if (effectiveSort === "name_desc") {
        liveCandidates.sort(
          (a, b) =>
            b.row.lastName.localeCompare(a.row.lastName) ||
            b.row.firstName.localeCompare(a.row.firstName) ||
            a.row.id.localeCompare(b.row.id)
        );
      }

      const total = liveCandidates.length;
      const { skip, take, meta } = calculatePagination(query.page, query.limit, total);
      const pageEntries = liveCandidates.slice(skip, skip + take);

      const items = pageEntries.map(({ candidate, row }) => {
        const card = toPublicAcademicStaffCardDto(row);
        const matchEvidence = buildStaffMatchEvidence({
          query: preprocessedQuery,
          source: {
            displayName: buildStaffDisplayName(row),
            departmentName: row.department.name,
            facultyName: row.department.faculty.name,
            specializations: row.specializations,
            teachingInterests: row.teachingInterests,
            qualifications: row.allQualifications,
            coursesTaught: row.coursesTaught,
            experiences: row.experiences,
            declaredResearchInterests: row.interests.map((i) => ({ name: i.area.name })),
            verifiedPublications: row.verifiedPublications
          },
          signals: {
            exactNameMatch: candidate.isExactName,
            conventionalMatched: candidate.conventionalRank !== null,
            profileSemanticMatched: candidate.profileSemanticRank !== null,
            researchSemanticMatched: candidate.researchSemanticRank !== null
          }
        });
        return {
          ...card,
          ...(matchEvidence.length > 0 ? { matchEvidence } : {})
        };
      });

      return {
        items,
        meta: {
          ...meta,
          hasNextPage: meta.page < meta.totalPages,
          hasPreviousPage: meta.page > 1,
          sort: effectiveSort
        },
        totalPublicStaff: preconditions.totalPublicStaff,
        search: {
          requestedMode: "intelligent",
          effectiveMode: "intelligent",
          fallbackUsed: false,
          candidatePoolTruncated,
          countType: "retrieved_candidates"
        }
      };
    },

    async getPublicStaffFilterOptions(): Promise<PublicStaffFilterOptionsDto> {
      return repo.getPublicStaffFilterOptions();
    },

    async getPublicStaffProfile(staffId: string): Promise<PublicStaffProfileDto> {
      const row = await repo.findPublicStaffProfileById(staffId, PUBLIC_STAFF_PUBS_DEFAULT_LIMIT);
      if (!row) {
        throw new AppError(404, "STAFF_NOT_FOUND", "Academic staff profile could not be found.");
      }
      return toPublicStaffProfileDto(row, PUBLIC_STAFF_PUBS_DEFAULT_LIMIT);
    },

    async listPublicStaffPublications(
      staffId: string,
      query: PublicStaffPublicationsQuery
    ): Promise<PublicStaffPublicationsResult> {
      const raw = await repo.listPublicStaffPublications(staffId, query.page, query.limit);
      if (!raw) {
        throw new AppError(404, "STAFF_NOT_FOUND", "Academic staff profile could not be found.");
      }

      const { meta } = calculatePagination(query.page, query.limit, raw.total);
      return {
        items: raw.items.map(toPublicPublicationCardDto),
        meta: {
          ...meta,
          hasNextPage: meta.page < meta.totalPages,
          hasPreviousPage: meta.page > 1
        }
      };
    },

    async searchPublicPublicationsDirectory(
      query: PublicPublicationDirectoryQuery
    ): Promise<PublicPublicationDirectoryResult> {
      const effectiveSort = query.sort ?? (query.q ? "relevance" : "year_desc");
      const raw = await repo.searchPublicPublicationsDirectory({
        q: query.q,
        type: query.type,
        year: query.year,
        fromYear: query.fromYear,
        toYear: query.toYear,
        facultyId: query.facultyId,
        departmentId: query.departmentId,
        authorId: query.authorId,
        researchArea: query.researchArea,
        sort: effectiveSort,
        page: query.page,
        limit: query.limit
      });

      const { meta } = calculatePagination(query.page, query.limit, raw.total);
      return {
        items: raw.items.map(toPublicPublicationCardDto),
        meta: {
          ...meta,
          hasNextPage: meta.page < meta.totalPages,
          hasPreviousPage: meta.page > 1,
          sort: effectiveSort
        },
        totalVerifiedPublications: raw.totalVerifiedPublications,
        activeAuthor: raw.activeAuthor
      };
    },

    async getPublicPublicationFilterOptions(): Promise<PublicPublicationFilterOptionsDto> {
      return repo.getPublicPublicationFilterOptions();
    },

    async getPublicPublicationDetail(publicationId: string): Promise<PublicPublicationDetailDto> {
      const row = await repo.findPublicPublicationById(publicationId);
      if (!row) {
        throw new AppError(404, "PUBLICATION_NOT_FOUND", "Research publication could not be found.");
      }
      return toPublicPublicationDetailDto(row);
    },

    async getRelatedPublicPublications(publicationId: string): Promise<PublicPublicationCardDto[]> {
      const rows = await repo.findRelatedPublicPublications(publicationId);
      if (!rows) {
        throw new AppError(404, "PUBLICATION_NOT_FOUND", "Research publication could not be found.");
      }
      return rows.map(toPublicPublicationCardDto);
    }
  };
}
