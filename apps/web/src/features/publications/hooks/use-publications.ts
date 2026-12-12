"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { publicationKeys } from "@/features/publications/query-keys";
import type {
  AdminPublicationListParams,
  PublicationMutationPayload,
  StaffPublicationListParams
} from "@/features/publications/types";
import {
  createPublicationDraft,
  deleteMyPublicationDraft,
  fetchAdminPublicationDetail,
  fetchAdminPublications,
  fetchAdminPublicationSummary,
  fetchInternalAuthorOptions,
  fetchMyPublicationDetail,
  fetchMyPublications,
  fetchMyPublicationSummary,
  rejectAdminPublication,
  submitMyPublication,
  updateMyPublication,
  verifyAdminPublication
} from "@/services/publication.service";

export function useMyPublicationSummary() {
  return useQuery({
    queryKey: publicationKeys.me.summary(),
    queryFn: fetchMyPublicationSummary,
    staleTime: 30_000
  });
}

export function useMyPublications(params: StaffPublicationListParams) {
  return useQuery({
    queryKey: publicationKeys.me.list(params),
    queryFn: () => fetchMyPublications(params),
    staleTime: 15_000
  });
}

export function useMyPublicationDetail(id: string) {
  return useQuery({
    queryKey: publicationKeys.me.detail(id),
    queryFn: () => fetchMyPublicationDetail(id),
    enabled: Boolean(id),
    staleTime: 15_000
  });
}

export function useInternalAuthorOptions(search: string, enabled = true) {
  return useQuery({
    queryKey: publicationKeys.authors.options(search),
    queryFn: () => fetchInternalAuthorOptions(search),
    enabled,
    staleTime: 30_000
  });
}

export function useCreatePublicationDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createPublicationDraft,
    onSuccess: (created) => {
      queryClient.setQueryData(publicationKeys.me.detail(created.id), created);
      void queryClient.invalidateQueries({ queryKey: publicationKeys.me.lists() });
      void queryClient.invalidateQueries({ queryKey: publicationKeys.me.summary() });
    }
  });
}

export function useUpdatePublication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; data: Partial<PublicationMutationPayload> }) =>
      updateMyPublication(input.id, input.data),
    onSuccess: (updated) => {
      queryClient.setQueryData(publicationKeys.me.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: publicationKeys.me.lists() });
      void queryClient.invalidateQueries({ queryKey: publicationKeys.me.summary() });
    }
  });
}

export function useDeletePublicationDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteMyPublicationDraft,
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: publicationKeys.me.detail(id) });
      void queryClient.invalidateQueries({ queryKey: publicationKeys.me.lists() });
      void queryClient.invalidateQueries({ queryKey: publicationKeys.me.summary() });
    }
  });
}

export function useSubmitPublication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: submitMyPublication,
    onSuccess: (submitted) => {
      queryClient.setQueryData(publicationKeys.me.detail(submitted.id), submitted);
      void queryClient.invalidateQueries({ queryKey: publicationKeys.me.lists() });
      void queryClient.invalidateQueries({ queryKey: publicationKeys.me.summary() });
      void queryClient.invalidateQueries({ queryKey: publicationKeys.admin.all() });
    }
  });
}

export function useAdminPublicationSummary() {
  return useQuery({
    queryKey: publicationKeys.admin.summary(),
    queryFn: fetchAdminPublicationSummary,
    staleTime: 30_000
  });
}

export function useAdminPublications(params: AdminPublicationListParams) {
  return useQuery({
    queryKey: publicationKeys.admin.list(params),
    queryFn: () => fetchAdminPublications(params),
    staleTime: 15_000
  });
}

export function useAdminPublicationDetail(id: string) {
  return useQuery({
    queryKey: publicationKeys.admin.detail(id),
    queryFn: () => fetchAdminPublicationDetail(id),
    enabled: Boolean(id),
    staleTime: 15_000
  });
}

export function useVerifyPublication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; expectedRevision: number; notes: string | null }) =>
      verifyAdminPublication(input.id, {
        expectedRevision: input.expectedRevision,
        notes: input.notes
      }),
    onSuccess: (verified) => {
      queryClient.setQueryData(publicationKeys.admin.detail(verified.id), verified);
      void queryClient.invalidateQueries({ queryKey: publicationKeys.admin.lists() });
      void queryClient.invalidateQueries({ queryKey: publicationKeys.admin.summary() });
    }
  });
}

export function useRejectPublication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; expectedRevision: number; reason: string }) =>
      rejectAdminPublication(input.id, {
        expectedRevision: input.expectedRevision,
        reason: input.reason
      }),
    onSuccess: (rejected) => {
      queryClient.setQueryData(publicationKeys.admin.detail(rejected.id), rejected);
      void queryClient.invalidateQueries({ queryKey: publicationKeys.admin.lists() });
      void queryClient.invalidateQueries({ queryKey: publicationKeys.admin.summary() });
    }
  });
}
