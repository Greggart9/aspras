import type {
  AdminAnalyticsExportType,
  AdminAnalyticsFilterState,
  AdminAnalyticsTab,
  AdminResearchAnalyticsParams,
  AdminStaffAnalyticsParams,
  StaffAnalyticsExportType,
  StaffAnalyticsFilterParams
} from "./types";

const ADMIN_TABS: readonly AdminAnalyticsTab[] = [
  "staff",
  "research",
  "research-areas",
  "collaboration",
  "intelligence"
];

export function formatAnalyticsYearScope(scope: {
  startYear: number;
  endYear: number;
  isCustomYearRange: boolean;
}): string {
  return scope.isCustomYearRange ? `${scope.startYear}–${scope.endYear}` : "all years";
}

export function getAnalyticsMaxYear(): number {
  return new Date().getUTCFullYear() + 1;
}

export function parseOptionalYear(raw: string | null): number | undefined {
  if (!raw || !/^\d{4}$/.test(raw.trim())) return undefined;
  const parsed = Number(raw.trim());
  return parsed >= 1900 && parsed <= getAnalyticsMaxYear() ? parsed : undefined;
}

export function validateYearRangeInputs(
  startYearRaw: string,
  endYearRaw: string
): {
  ok: true;
  startYear?: number;
  endYear?: number;
} | {
  ok: false;
  message: string;
} {
  const sTrim = startYearRaw.trim();
  const eTrim = endYearRaw.trim();
  const maxYear = getAnalyticsMaxYear();
  let startYear: number | undefined;
  let endYear: number | undefined;

  if (sTrim) {
    if (!/^\d{4}$/.test(sTrim)) {
      return { ok: false, message: "Start year must be a 4-digit year." };
    }
    startYear = Number(sTrim);
  }
  if (eTrim) {
    if (!/^\d{4}$/.test(eTrim)) {
      return { ok: false, message: "End year must be a 4-digit year." };
    }
    endYear = Number(eTrim);
  }

  if (startYear !== undefined && (startYear < 1900 || startYear > maxYear)) {
    return { ok: false, message: `Start year must be between 1900 and ${maxYear}.` };
  }
  if (endYear !== undefined && (endYear < 1900 || endYear > maxYear)) {
    return { ok: false, message: `End year must be between 1900 and ${maxYear}.` };
  }
  if (startYear !== undefined && endYear !== undefined) {
    if (startYear > endYear) {
      return { ok: false, message: "Start year cannot be greater than end year." };
    }
    if (endYear - startYear + 1 > 50) {
      return { ok: false, message: "Year range cannot exceed 50 years." };
    }
  }

  return { ok: true, startYear, endYear };
}

export function parseStaffAnalyticsSearchParams(
  searchParams: { get(name: string): string | null }
): StaffAnalyticsFilterParams {
  return {
    startYear: parseOptionalYear(searchParams.get("startYear")),
    endYear: parseOptionalYear(searchParams.get("endYear"))
  };
}

export function buildStaffAnalyticsUrl(params: StaffAnalyticsFilterParams): string {
  const qs = new URLSearchParams();
  if (params.startYear !== undefined) qs.set("startYear", String(params.startYear));
  if (params.endYear !== undefined) qs.set("endYear", String(params.endYear));
  const encoded = qs.toString();
  return encoded ? `/dashboard/analytics?${encoded}` : "/dashboard/analytics";
}

export function buildStaffAnalyticsExportPath(
  reportType: StaffAnalyticsExportType,
  params: StaffAnalyticsFilterParams
): string {
  const qs = new URLSearchParams({ reportType });
  if (params.startYear !== undefined) qs.set("startYear", String(params.startYear));
  if (params.endYear !== undefined) qs.set("endYear", String(params.endYear));
  return `/staff/me/analytics/export?${qs.toString()}`;
}

export function parseAdminAnalyticsSearchParams(
  searchParams: { get(name: string): string | null }
): AdminAnalyticsFilterState {
  const rawTab = searchParams.get("tab");
  const tab: AdminAnalyticsTab = ADMIN_TABS.includes(rawTab as AdminAnalyticsTab)
    ? (rawTab as AdminAnalyticsTab)
    : "staff";

  const rawStatus = searchParams.get("accountStatus");
  const accountStatus =
    rawStatus === "ACTIVE" || rawStatus === "INVITED" || rawStatus === "INACTIVE"
      ? rawStatus
      : "all";

  const facultyId = searchParams.get("facultyId")?.trim() || undefined;
  const departmentId = searchParams.get("departmentId")?.trim() || undefined;
  const rank = searchParams.get("rank")?.trim() || undefined;
  const publicationType = searchParams.get("publicationType")?.trim() as
    | AdminResearchAnalyticsParams["publicationType"]
    | undefined;
  const researchAreaId = searchParams.get("researchAreaId")?.trim() || undefined;
  const startYear = parseOptionalYear(searchParams.get("startYear"));
  const endYear = parseOptionalYear(searchParams.get("endYear"));

  return {
    tab,
    accountStatus,
    facultyId,
    departmentId,
    rank,
    publicationType: publicationType || undefined,
    researchAreaId,
    startYear,
    endYear
  };
}

export function buildAdminAnalyticsUrl(state: AdminAnalyticsFilterState): string {
  const qs = new URLSearchParams();
  if (state.tab !== "staff") qs.set("tab", state.tab);
  if (state.accountStatus !== "all") qs.set("accountStatus", state.accountStatus);
  if (state.facultyId) qs.set("facultyId", state.facultyId);
  if (state.departmentId) qs.set("departmentId", state.departmentId);
  if (state.rank) qs.set("rank", state.rank);
  if (state.publicationType) qs.set("publicationType", state.publicationType);
  if (state.researchAreaId) qs.set("researchAreaId", state.researchAreaId);
  if (state.startYear !== undefined) qs.set("startYear", String(state.startYear));
  if (state.endYear !== undefined) qs.set("endYear", String(state.endYear));
  const encoded = qs.toString();
  return encoded ? `/admin/analytics?${encoded}` : "/admin/analytics";
}

export function toAdminStaffQueryParams(
  state: AdminAnalyticsFilterState
): AdminStaffAnalyticsParams {
  return {
    facultyId: state.facultyId,
    departmentId: state.departmentId,
    rank: state.rank,
    accountStatus: state.accountStatus
  };
}

export function toAdminResearchQueryParams(
  state: AdminAnalyticsFilterState
): AdminResearchAnalyticsParams {
  return {
    startYear: state.startYear,
    endYear: state.endYear,
    facultyId: state.facultyId,
    departmentId: state.departmentId,
    rank: state.rank,
    publicationType: state.publicationType,
    researchAreaId: state.researchAreaId
  };
}

export function buildAdminAnalyticsExportPath(
  reportType: AdminAnalyticsExportType,
  state: AdminAnalyticsFilterState
): string {
  const qs = new URLSearchParams({ reportType });
  if (state.accountStatus !== "all") qs.set("accountStatus", state.accountStatus);
  if (state.facultyId) qs.set("facultyId", state.facultyId);
  if (state.departmentId) qs.set("departmentId", state.departmentId);
  if (state.rank) qs.set("rank", state.rank);
  if (state.publicationType) qs.set("publicationType", state.publicationType);
  if (state.researchAreaId) qs.set("researchAreaId", state.researchAreaId);
  if (state.startYear !== undefined) qs.set("startYear", String(state.startYear));
  if (state.endYear !== undefined) qs.set("endYear", String(state.endYear));
  return `/admin/analytics/export?${qs.toString()}`;
}

export function countActiveAdminFilters(state: AdminAnalyticsFilterState): number {
  let count = 0;
  if (state.facultyId) count += 1;
  if (state.departmentId) count += 1;
  if (state.rank) count += 1;
  if (state.accountStatus !== "all") count += 1;
  if (state.startYear !== undefined || state.endYear !== undefined) count += 1;
  if (state.publicationType) count += 1;
  if (state.researchAreaId) count += 1;
  return count;
}

export function formatCoveragePercent(ratio: number | null): string {
  if (ratio === null || !Number.isFinite(ratio)) return "N/A";
  return `${Math.round(ratio * 100)}%`;
}
