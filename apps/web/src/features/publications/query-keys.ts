import type {
  AdminPublicationListParams,
  StaffPublicationListParams
} from "./types";

export const publicationKeys = {
  all: ["publications"] as const,
  me: {
    all: () => [...publicationKeys.all, "me"] as const,
    summary: () => [...publicationKeys.all, "me", "summary"] as const,
    lists: () => [...publicationKeys.all, "me", "list"] as const,
    list: (params: StaffPublicationListParams) =>
      [...publicationKeys.all, "me", "list", params] as const,
    detail: (id: string) => [...publicationKeys.all, "me", "detail", id] as const
  },
  authors: {
    options: (search?: string) =>
      [...publicationKeys.all, "authors", "options", search ?? ""] as const
  },
  admin: {
    all: () => [...publicationKeys.all, "admin"] as const,
    summary: () => [...publicationKeys.all, "admin", "summary"] as const,
    lists: () => [...publicationKeys.all, "admin", "list"] as const,
    list: (params: AdminPublicationListParams) =>
      [...publicationKeys.all, "admin", "list", params] as const,
    detail: (id: string) => [...publicationKeys.all, "admin", "detail", id] as const
  }
};
