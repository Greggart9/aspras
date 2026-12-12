import { isValidProfilePhotoKey } from "../../integrations/storage/profile-photo.storage";
import {
  BIOGRAPHY_COMPLETENESS_MIN_LENGTH,
  normalizeAndValidateGoogleScholarUrl,
  normalizeAndValidateOrcid,
  normalizeAndValidateWebsiteUrl
} from "./profile-validators";

export type ProfileCompletenessKey =
  | "photo"
  | "biography"
  | "specializations"
  | "qualifications"
  | "teaching"
  | "experience"
  | "researchInterests"
  | "professionalLinks";

export interface ProfileCompletenessSection {
  key: ProfileCompletenessKey;
  label: string;
  weight: number;
  completed: boolean;
}

export interface ProfileCompletenessResult {
  score: number;
  sections: ProfileCompletenessSection[];
}

export interface ProfileCompletenessInput {
  photoKey: string | null | undefined;
  biography: string | null | undefined;
  specializationCount: number;
  qualificationCount: number;
  teachingInterestCount: number;
  courseCount: number;
  experienceCount: number;
  manualResearchInterestCount: number;
  orcid: string | null | undefined;
  googleScholarUrl: string | null | undefined;
  websiteUrl?: string | null | undefined;
}

/**
 * Comprehensive academic staff profile completeness weights (total = 100%).
 * Achievements remain optional enrichment so early-career staff are not penalized.
 */
export const PROFILE_COMPLETENESS_WEIGHTS: Readonly<Record<ProfileCompletenessKey, number>> = {
  photo: 10,
  biography: 15,
  specializations: 20,
  qualifications: 20,
  teaching: 10,
  experience: 10,
  researchInterests: 10,
  professionalLinks: 5
};

export function calculateProfileCompleteness(
  input: ProfileCompletenessInput
): ProfileCompletenessResult {
  const hasPhoto = Boolean(input.photoKey && isValidProfilePhotoKey(input.photoKey));
  const hasBiography =
    typeof input.biography === "string" &&
    input.biography.trim().length >= BIOGRAPHY_COMPLETENESS_MIN_LENGTH;
  const hasSpecializations = input.specializationCount >= 1;
  const hasQualifications = input.qualificationCount >= 1;
  const hasTeaching = input.teachingInterestCount >= 1 || input.courseCount >= 1;
  const hasExperience = input.experienceCount >= 1;
  const hasResearchInterests = input.manualResearchInterestCount >= 1;
  const hasProfessionalLinks = Boolean(
    (input.orcid && normalizeAndValidateOrcid(input.orcid).ok) ||
      (input.googleScholarUrl && normalizeAndValidateGoogleScholarUrl(input.googleScholarUrl).ok) ||
      (input.websiteUrl && normalizeAndValidateWebsiteUrl(input.websiteUrl).ok)
  );

  const sections: ProfileCompletenessSection[] = [
    {
      key: "photo",
      label: "Profile photograph",
      weight: PROFILE_COMPLETENESS_WEIGHTS.photo,
      completed: hasPhoto
    },
    {
      key: "biography",
      label: "Professional biography",
      weight: PROFILE_COMPLETENESS_WEIGHTS.biography,
      completed: hasBiography
    },
    {
      key: "specializations",
      label: "Areas of specialization",
      weight: PROFILE_COMPLETENESS_WEIGHTS.specializations,
      completed: hasSpecializations
    },
    {
      key: "qualifications",
      label: "Academic qualifications",
      weight: PROFILE_COMPLETENESS_WEIGHTS.qualifications,
      completed: hasQualifications
    },
    {
      key: "teaching",
      label: "Teaching information",
      weight: PROFILE_COMPLETENESS_WEIGHTS.teaching,
      completed: hasTeaching
    },
    {
      key: "experience",
      label: "Academic & professional experience",
      weight: PROFILE_COMPLETENESS_WEIGHTS.experience,
      completed: hasExperience
    },
    {
      key: "researchInterests",
      label: "Research interests",
      weight: PROFILE_COMPLETENESS_WEIGHTS.researchInterests,
      completed: hasResearchInterests
    },
    {
      key: "professionalLinks",
      label: "Professional links",
      weight: PROFILE_COMPLETENESS_WEIGHTS.professionalLinks,
      completed: hasProfessionalLinks
    }
  ];

  const score = sections.reduce((sum, section) => sum + (section.completed ? section.weight : 0), 0);

  return { score, sections };
}
