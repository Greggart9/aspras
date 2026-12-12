import type { ApiSuccessResponse } from "@/types/api";
import type {
  CollaboratorFilterOptions,
  CollaboratorRecommendationsParams,
  CollaboratorRecommendationsResponse
} from "@/features/collaborators/types";
import { apiClient } from "./api-client";

export function buildCollaboratorsApiQueryString(
  params: CollaboratorRecommendationsParams
): string {
  const qs = new URLSearchParams();
  if (params.category && params.category !== "all") qs.set("category", params.category);
  if (params.facultyId) qs.set("facultyId", params.facultyId);
  if (params.departmentId) qs.set("departmentId", params.departmentId);
  if (params.rank) qs.set("rank", params.rank);
  if (params.specialization?.trim()) qs.set("specialization", params.specialization.trim());
  if (params.researchArea) qs.set("researchArea", params.researchArea);
  if (params.publicationResearchAreaId) {
    qs.set("publicationResearchAreaId", params.publicationResearchAreaId);
  }
  if (params.page && params.page > 1) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));
  return qs.toString();
}

export async function fetchCollaboratorRecommendations(
  params: CollaboratorRecommendationsParams
): Promise<CollaboratorRecommendationsResponse> {
  const qs = buildCollaboratorsApiQueryString(params);
  const path = qs ? `/staff/me/collaborators?${qs}` : "/staff/me/collaborators";
  const response = await apiClient.get<ApiSuccessResponse<CollaboratorRecommendationsResponse>>(
    path
  );
  return response.data;
}

export async function fetchCollaboratorFilters(): Promise<CollaboratorFilterOptions> {
  const response = await apiClient.get<ApiSuccessResponse<CollaboratorFilterOptions>>(
    "/staff/me/collaborators/filters"
  );
  return response.data;
}
