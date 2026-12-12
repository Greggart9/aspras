"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AUTH_ME_QUERY_KEY } from "@/features/auth/hooks/use-auth";
import { profileKeys, researchAreaKeys } from "@/features/profile/query-keys";
import type { ProfilePreferences, SelfProfile } from "@/features/profile/types";
import {
  createMyQualification,
  deleteMyQualification,
  fetchMyProfile,
  fetchMyProfilePreview,
  fetchResearchAreas,
  removeMyProfilePhoto,
  updateMyProfile,
  updateMyProfilePreferences,
  updateMyQualification,
  updateMyResearchInterests,
  uploadMyProfilePhoto
} from "@/services/profile.service";

export function useMyProfile() {
  return useQuery({
    queryKey: profileKeys.me(),
    queryFn: fetchMyProfile,
    staleTime: 30_000
  });
}

export function useMyProfilePreview(enabled: boolean) {
  return useQuery({
    queryKey: profileKeys.preview(),
    queryFn: fetchMyProfilePreview,
    enabled,
    staleTime: 0
  });
}

export function useResearchAreas(params: { search?: string; page?: number; limit?: number } = {}) {
  return useQuery({
    queryKey: researchAreaKeys.list(params),
    queryFn: () => fetchResearchAreas({ limit: 100, ...params }),
    staleTime: 60_000
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateMyProfile,
    onSuccess: (updated: SelfProfile) => {
      queryClient.setQueryData(profileKeys.me(), updated);
      void queryClient.invalidateQueries({ queryKey: profileKeys.preview() });
    }
  });
}

export function useUpdateProfilePreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Partial<ProfilePreferences>) => updateMyProfilePreferences(payload),
    onSuccess: (updated: SelfProfile) => {
      queryClient.setQueryData(profileKeys.me(), updated);
      void queryClient.invalidateQueries({ queryKey: profileKeys.preview() });
    }
  });
}

export function useUploadProfilePhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: uploadMyProfilePhoto,
    onSuccess: (updated: SelfProfile) => {
      queryClient.setQueryData(profileKeys.me(), updated);
      void queryClient.invalidateQueries({ queryKey: profileKeys.preview() });
      void queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
    }
  });
}

export function useRemoveProfilePhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: removeMyProfilePhoto,
    onSuccess: (updated: SelfProfile) => {
      queryClient.setQueryData(profileKeys.me(), updated);
      void queryClient.invalidateQueries({ queryKey: profileKeys.preview() });
      void queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
    }
  });
}

export function useCreateQualification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createMyQualification,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: profileKeys.me() });
      void queryClient.invalidateQueries({ queryKey: profileKeys.preview() });
    }
  });
}

export function useUpdateQualification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      id: string;
      data: {
        degree?: string;
        fieldOfStudy?: string;
        institution?: string;
        year?: number;
        description?: string | null;
      };
    }) => updateMyQualification(input.id, input.data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: profileKeys.me() });
      void queryClient.invalidateQueries({ queryKey: profileKeys.preview() });
    }
  });
}

export function useDeleteQualification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteMyQualification,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: profileKeys.me() });
      void queryClient.invalidateQueries({ queryKey: profileKeys.preview() });
    }
  });
}

export function useUpdateResearchInterests() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateMyResearchInterests,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: profileKeys.me() });
      void queryClient.invalidateQueries({ queryKey: profileKeys.preview() });
    }
  });
}
