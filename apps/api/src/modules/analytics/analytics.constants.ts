import { PUBLICATION_LIMITS } from "../publications/publication.constants";

export const ANALYTICS_MIN_YEAR = PUBLICATION_LIMITS.minYear;
export const ANALYTICS_MAX_YEAR_SPAN = 50;
export const ANALYTICS_DEFAULT_TREND_YEARS = 5;
export const ANALYTICS_EXPORT_MAX_ROWS = 5000;
export const ANALYTICS_TOP_COAUTHOR_PAIRS_LIMIT = 25;
export const ANALYTICS_TOP_CROSS_UNIT_PAIRS_LIMIT = 15;
export const ANALYTICS_RECENT_SUBMISSIONS_LIMIT = 6;
export const ANALYTICS_TREND_TOP_AREAS_LIMIT = 5;
export const ANALYTICS_REPORTING_TIMEZONE = "UTC" as const;
export const ANALYTICS_ATTRIBUTION_MODE = "CURRENT_STAFF_AFFILIATION" as const;

export function getAnalyticsMaxYear(now: Date = new Date()): number {
  return now.getUTCFullYear() + 1;
}

/**
 * Presentation defaults for recorded academic profile completeness buckets.
 * Completeness measures filled profile sections rather than academic performance.
 */
export const PROFILE_COMPLETENESS_BUCKET_THRESHOLD = 80;

export const COMPLETENESS_BUCKET_LABELS = {
  "80_100": "80–100%",
  "50_79": "50–79%",
  below_50: "Below 50%"
} as const;

export type CompletenessBucketKey = keyof typeof COMPLETENESS_BUCKET_LABELS;
