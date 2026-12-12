import type { StaffListQueryParams } from "@/features/staff/types";

export const staffKeys = {
  all: ["staff"] as const,
  summary: () => ["staff", "summary"] as const,
  lists: () => ["staff", "list"] as const,
  list: (params: StaffListQueryParams) => ["staff", "list", params] as const,
  detail: (id: string) => ["staff", "detail", id] as const
};
