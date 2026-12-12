export const ACADEMIC_TITLES = ["Mr.", "Ms.", "Mrs.", "Dr.", "Prof."] as const;
export type AcademicTitle = (typeof ACADEMIC_TITLES)[number];

/**
 * Centralized single-university academic rank definitions.
 * Institutions can customize this allowlist without duplicating rank definitions across services/forms.
 */
export const ACADEMIC_RANKS = [
  "Graduate Assistant",
  "Assistant Lecturer",
  "Lecturer II",
  "Lecturer I",
  "Senior Lecturer",
  "Associate Professor",
  "Professor"
] as const;
export type AcademicRank = (typeof ACADEMIC_RANKS)[number];

export const INVITATION_RESEND_COOLDOWN_MS = 60 * 1000;
