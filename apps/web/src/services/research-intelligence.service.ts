import { apiClient } from "./api-client";
import type { ApiSuccessResponse } from "@/types/api";

export type TaxonomyEmbeddingStatus =
  | "READY"
  | "STALE"
  | "PENDING"
  | "INELIGIBLE"
  | "INSUFFICIENT_DESCRIPTION";

export interface AdminResearchAreaItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  aliases: string[];
  isActive: boolean;
  embeddingStatus: TaxonomyEmbeddingStatus;
  embeddingModelRevision: string | null;
  embeddingGeneratedAt: string | null;
  confirmedPublicationCount: number;
  declaredStaffInterestCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminResearchAreasResponse {
  taxonomyVersion: string;
  activeClassifiableCount: number;
  readyActiveCount: number;
  items: AdminResearchAreaItem[];
}

export type ClassificationProcessingStatus =
  | "NOT_ELIGIBLE"
  | "NOT_PROCESSED"
  | "PENDING"
  | "PROCESSING"
  | "AWAITING_REVIEW"
  | "CONFIRMED"
  | "NO_MATCH"
  | "FAILED"
  | "STALE";

export type SuggestionReviewDecision = "PENDING" | "ACCEPTED" | "REJECTED";

export interface AdminPublicationIntelligenceResponse {
  publicationId: string;
  publicationStatus: "DRAFT" | "PENDING" | "VERIFIED" | "REJECTED";
  processingStatus: ClassificationProcessingStatus;
  liveTaxonomyVersion: string;
  authorProvidedKeywords: string[];
  confirmedKeywords: Array<{
    id: string;
    phrase: string;
    normalizedPhrase: string;
    relevanceScore: number;
    source: "MODEL_GENERATED" | "MANUALLY_ADDED";
  }>;
  effectiveResearchAreas: Array<{
    areaId: string;
    name: string;
    slug: string;
    description: string | null;
    isActive: boolean;
    source: "MANUAL" | "MODEL";
    similarityScore: number | null;
    primary: boolean;
    classificationRunId: string | null;
    confirmedAt: string;
  }>;
  currentRun: {
    id: string;
    status: string;
    reviewRevision: number;
    model: string;
    modelRevision: string;
    taxonomyVersion: string;
    isTaxonomyOutdated: boolean;
    methodologyVersion: string;
    similarityThreshold: number;
    maxSuggestedLabels: number;
    errorCode: string | null;
    reviewNote: string | null;
    generatedAt: string | null;
    reviewedAt: string | null;
    suggestions: Array<{
      id: string;
      areaId: string;
      areaName: string;
      areaSlug: string;
      areaDescription: string | null;
      isAreaActive: boolean;
      similarityScore: number;
      rank: number;
      decision: SuggestionReviewDecision;
      reviewedAt: string | null;
    }>;
    keywordSuggestions: Array<{
      id: string;
      phrase: string;
      normalizedPhrase: string;
      relevanceScore: number;
      rank: number;
      source: "MODEL_GENERATED" | "MANUALLY_ADDED";
      decision: SuggestionReviewDecision;
      reviewedAt: string | null;
    }>;
  } | null;
  availableResearchAreas: Array<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
  }>;
}

export interface ReviewClassificationPayload {
  runId?: string | null;
  expectedReviewRevision: number;
  acceptedSuggestionIds: string[];
  rejectedSuggestionIds: string[];
  additionalAreaIds: string[];
  removeAreaIds: string[];
  acceptedKeywordIds: string[];
  rejectedKeywordIds: string[];
  reviewNote?: string | null;
}

export const researchIntelligenceService = {
  async listAdminResearchAreas(params: { search?: string; status?: "all" | "active" | "archived" }) {
    const query = new URLSearchParams();
    if (params.search?.trim()) query.set("search", params.search.trim());
    if (params.status) query.set("status", params.status);
    const qs = query.toString();
    const response = await apiClient.get<ApiSuccessResponse<AdminResearchAreasResponse>>(
      `/admin/research-areas${qs ? `?${qs}` : ""}`
    );
    return response.data;
  },

  async createResearchArea(payload: { name: string; description: string; aliases: string[] }) {
    const response = await apiClient.post<ApiSuccessResponse<{ id: string; name: string }>>("/admin/research-areas", payload);
    return response.data;
  },

  async updateResearchArea(
    id: string,
    payload: { name?: string; description?: string; aliases?: string[] }
  ) {
    const response = await apiClient.patch<ApiSuccessResponse<{ id: string; name: string }>>(`/admin/research-areas/${id}`, payload);
    return response.data;
  },

  async updateResearchAreaStatus(id: string, isActive: boolean) {
    const response = await apiClient.patch<ApiSuccessResponse<{ id: string; isActive: boolean }>>(
      `/admin/research-areas/${id}/status`,
      { isActive }
    );
    return response.data;
  },

  async syncTaxonomyEmbeddings() {
    const response = await apiClient.post<ApiSuccessResponse<{
      taxonomyVersion: string;
      activeClassifiableCount: number;
      persisted: number;
      reused: number;
      skipped: number;
    }>>("/admin/research-areas/sync-embeddings", {});
    return response.data;
  },

  async getAdminPublicationIntelligence(publicationId: string) {
    const response = await apiClient.get<ApiSuccessResponse<AdminPublicationIntelligenceResponse>>(
      `/admin/publications/${publicationId}/intelligence`
    );
    return response.data;
  },

  async requestPublicationReprocess(publicationId: string) {
    const response = await apiClient.post<ApiSuccessResponse<{ publicationId: string; status: string; message: string }>>(
      `/admin/publications/${publicationId}/intelligence/reprocess`,
      {}
    );
    return response.data;
  },

  async reviewPublicationClassification(publicationId: string, payload: ReviewClassificationPayload) {
    const response = await apiClient.post<ApiSuccessResponse<AdminPublicationIntelligenceResponse>>(
      `/admin/publications/${publicationId}/intelligence/review`,
      payload
    );
    return response.data;
  }
};
