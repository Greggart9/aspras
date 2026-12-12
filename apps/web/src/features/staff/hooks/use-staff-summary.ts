"use client";

import { useQuery } from "@tanstack/react-query";
import { staffKeys } from "@/features/staff/query-keys";
import { getStaffSummary } from "@/services/staff.service";

export function useStaffSummary() {
  return useQuery({
    queryKey: staffKeys.summary(),
    queryFn: ({ signal }) => getStaffSummary(signal)
  });
}
