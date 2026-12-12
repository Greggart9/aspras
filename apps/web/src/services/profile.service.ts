import type { ApiPaginatedResponse, ApiSuccessResponse } from "@/types/api";
import type {
  ProfilePreferences,
  PublicProfilePreview,
  QualificationItem,
  ResearchAreaItem,
  SelfProfile,
  StaffResearchInterestItem
} from "@/features/profile/types";
import { apiClient } from "./api-client";

export async function fetchMyProfile(): Promise<SelfProfile> {
  const response = await apiClient.get<ApiSuccessResponse<SelfProfile>>("/staff/me");
  return response.data;
}

export async function updateMyProfile(payload: {
  biography?: string | null;
  orcid?: string | null;
  googleScholarUrl?: string | null;
}): Promise<SelfProfile> {
  const response = await apiClient.patch<ApiSuccessResponse<SelfProfile>>("/staff/me", payload);
  return response.data;
}

export async function updateMyProfilePreferences(
  payload: Partial<ProfilePreferences>
): Promise<SelfProfile> {
  const response = await apiClient.patch<ApiSuccessResponse<SelfProfile>>(
    "/staff/me/preferences",
    payload
  );
  return response.data;
}

export async function fetchMyProfilePreview(): Promise<PublicProfilePreview> {
  const response = await apiClient.get<ApiSuccessResponse<PublicProfilePreview>>(
    "/staff/me/preview"
  );
  return response.data;
}

export async function uploadMyProfilePhoto(file: File): Promise<SelfProfile> {
  const formData = new FormData();
  formData.append("photo", file);
  const response = await apiClient.put<ApiSuccessResponse<SelfProfile>>(
    "/staff/me/photo",
    formData,
    { timeoutMs: 20_000 }
  );
  return response.data;
}

export async function removeMyProfilePhoto(): Promise<SelfProfile> {
  const response = await apiClient.delete<ApiSuccessResponse<SelfProfile>>("/staff/me/photo");
  return response.data;
}

export async function createMyQualification(payload: {
  degree: string;
  fieldOfStudy: string;
  institution: string;
  year: number;
  description: string | null;
}): Promise<QualificationItem> {
  const response = await apiClient.post<ApiSuccessResponse<QualificationItem>>(
    "/staff/me/qualifications",
    payload
  );
  return response.data;
}

export async function updateMyQualification(
  id: string,
  payload: {
    degree?: string;
    fieldOfStudy?: string;
    institution?: string;
    year?: number;
    description?: string | null;
  }
): Promise<QualificationItem> {
  const response = await apiClient.patch<ApiSuccessResponse<QualificationItem>>(
    `/staff/me/qualifications/${id}`,
    payload
  );
  return response.data;
}

export async function deleteMyQualification(id: string): Promise<void> {
  await apiClient.delete<void>(`/staff/me/qualifications/${id}`);
}

export async function fetchResearchAreas(params: {
  search?: string;
  page?: number;
  limit?: number;
} = {}): Promise<ApiPaginatedResponse<ResearchAreaItem>> {
  const query = new URLSearchParams();
  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return apiClient.get<ApiPaginatedResponse<ResearchAreaItem>>(`/research/areas${suffix}`);
}

export async function updateMyResearchInterests(
  researchAreaIds: string[]
): Promise<StaffResearchInterestItem[]> {
  const response = await apiClient.put<ApiSuccessResponse<StaffResearchInterestItem[]>>(
    "/staff/me/research-interests",
    { researchAreaIds }
  );
  return response.data;
}
