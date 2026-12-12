import type { CollaboratorRecommendationsParams } from "./types";

/**
 * Query keys are scoped by authenticated `userId` so personalized
 * recommendation caches can never bleed across different staff accounts.
 */
export const collaboratorKeys = {
  all: ["collaborators"] as const,
  list: (userId: string | null, params: CollaboratorRecommendationsParams) =>
    ["collaborators", "list", userId ?? "anonymous", params] as const,
  preview: (userId: string | null) =>
    ["collaborators", "preview", userId ?? "anonymous"] as const,
  filters: (userId: string | null) =>
    ["collaborators", "filters", userId ?? "anonymous"] as const
};
