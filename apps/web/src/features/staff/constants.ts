export const ACADEMIC_TITLES = ["Mr.", "Ms.", "Mrs.", "Dr.", "Prof."] as const;
export type AcademicTitle = (typeof ACADEMIC_TITLES)[number];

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
