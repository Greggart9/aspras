"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { routes } from "@/config/routes";
import type { AuthRole, AuthUser } from "@/features/auth/types";
import { getSafeReturnPath } from "@/lib/redirect-safety";
import { fetchCurrentUser, logoutRequest } from "@/services/auth.service";

export const AUTH_ME_QUERY_KEY = ["auth", "me"] as const;

export function getPortalHomeForRole(role: AuthRole): string {
  return role === "ADMIN" ? routes.admin.overview : routes.dashboard.overview;
}

export { getSafeReturnPath };

export function useAuth(options?: { initialUser?: AuthUser }) {
  const query = useQuery({
    queryKey: AUTH_ME_QUERY_KEY,
    queryFn: fetchCurrentUser,
    initialData: options?.initialUser,
    retry: false,
    staleTime: 60_000,
    refetchOnWindowFocus: true
  });

  return {
    user: query.data ?? null,
    role: query.data?.role ?? null,
    isAuthenticated: Boolean(query.data),
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch
  };
}

export function useLogout() {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: logoutRequest,
    onSuccess: () => {
      queryClient.clear();
      router.replace(routes.login);
      router.refresh();
    }
  });
}
