import type {
  AdminAnalyticsFilterState,
  AdminResearchAnalyticsParams,
  AdminStaffAnalyticsParams,
  StaffAnalyticsFilterParams
} from "./types";

/**
 * All analytics query keys are scoped by authenticated `userId` so personalized
 * staff and administrative caches are strictly isolated across sessions.
 */
export const analyticsKeys = {
  all: ["analytics"] as const,
  staffDashboard: (userId: string | null) =>
    ["analytics", "staff-dashboard", userId ?? "anonymous"] as const,
  staffAnalytics: (userId: string | null, params: StaffAnalyticsFilterParams) =>
    ["analytics", "staff-analytics", userId ?? "anonymous", params] as const,
  adminDashboard: (userId: string | null) =>
    ["analytics", "admin-dashboard", userId ?? "anonymous"] as const,
  adminFilters: (userId: string | null) =>
    ["analytics", "admin-filters", userId ?? "anonymous"] as const,
  adminStaff: (userId: string | null, params: AdminStaffAnalyticsParams) =>
    ["analytics", "admin-staff", userId ?? "anonymous", params] as const,
  adminResearch: (userId: string | null, params: AdminResearchAnalyticsParams) =>
    ["analytics", "admin-research", userId ?? "anonymous", params] as const,
  adminResearchAreas: (userId: string | null, params: AdminResearchAnalyticsParams) =>
    ["analytics", "admin-research-areas", userId ?? "anonymous", params] as const,
  adminCollaboration: (userId: string | null, params: AdminResearchAnalyticsParams) =>
    ["analytics", "admin-collaboration", userId ?? "anonymous", params] as const,
  adminIntelligence: (userId: string | null) =>
    ["analytics", "admin-intelligence", userId ?? "anonymous"] as const,
  adminStateKey: (userId: string | null, state: AdminAnalyticsFilterState) =>
    ["analytics", "admin-state", userId ?? "anonymous", state] as const
};
