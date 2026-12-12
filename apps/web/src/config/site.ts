export const site = {
  name: "ASPRAS",
  fullName: "Intelligent Academic Staff Profiling and Research Analytics System",
  homepageTitle: "ASPRAS — University Academic Staff Profiling and Research Analytics",
  description:
    "Discover university academic staff, inspect comprehensive academic profiles, explore faculties and departments, and view verified research contributions through ASPRAS.",
  summary:
    "Discover university academic staff, explore their qualifications, areas of specialization and teaching interests, and view verified scholarly contributions.",
  institutionName: process.env.NEXT_PUBLIC_INSTITUTION_NAME?.trim() || null
} as const;

/**
 * Returns a configured public origin suitable for canonical/OpenGraph URLs,
 * deliberately omitting localhost/loopback addresses so development URLs
 * are never emitted as production canonicals.
 */
export function getConfiguredPublicBaseUrl(): string | null {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "::1"
    ) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}
