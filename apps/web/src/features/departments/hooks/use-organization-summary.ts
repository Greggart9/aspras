"use client";

import { useQuery } from "@tanstack/react-query";
import { organizationKeys } from "@/features/departments/query-keys";
import { getOrganizationSummary } from "@/services/department.service";

export function useOrganizationSummary() {
  return useQuery({
    queryKey: organizationKeys.summary(),
    queryFn: ({ signal }) => getOrganizationSummary(signal)
  });
}
