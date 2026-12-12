import { isValidProfilePhotoKey } from "../../integrations/storage/profile-photo.storage";
import {
  BIOGRAPHY_COMPLETENESS_MIN_LENGTH,
  normalizeAndValidateGoogleScholarUrl,
  normalizeAndValidateOrcid
} from "./profile-validators";

export type ProfileCompletenessKey =
  | "photo"
  | "biography"
  | "qualifications"
  | "researchInterests"
  | "orcid"
  | "googleScholarUrl";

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
  qualificationCount: number;
  manualResearchInterestCount: number;
  orcid: string | null | undefined;
  googleScholarUrl: string | null | undefined;
}

export const PROFILE_COMPLETENESS_WEIGHTS: Readonly<Record<ProfileCompletenessKey, number>> = {
  photo: 10,
  biography: 20,
  qualifications: 25,
  researchInterests: 25,
  orcid: 10,
  googleScholarUrl: 10
};

export function calculateProfileCompleteness(
  input: ProfileCompletenessInput
): ProfileCompletenessResult {
  const hasPhoto = Boolean(input.photoKey && isValidProfilePhotoKey(input.photoKey));
  const hasBiography =
    typeof input.biography === "string" &&
    input.biography.trim().length >= BIOGRAPHY_COMPLETENESS_MIN_LENGTH;
  const hasQualifications = input.qualificationCount >= 1;
  const hasResearchInterests = input.manualResearchInterestCount >= 1;
  const hasOrcid = Boolean(input.orcid && normalizeAndValidateOrcid(input.orcid).ok);
  const hasGoogleScholarUrl = Boolean(
    input.googleScholarUrl && normalizeAndValidateGoogleScholarUrl(input.googleScholarUrl).ok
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
      key: "qualifications",
      label: "Academic qualifications",
      weight: PROFILE_COMPLETENESS_WEIGHTS.qualifications,
      completed: hasQualifications
    },
    {
      key: "researchInterests",
      label: "Research interests",
      weight: PROFILE_COMPLETENESS_WEIGHTS.researchInterests,
      completed: hasResearchInterests
    },
    {
      key: "orcid",
      label: "ORCID identifier",
      weight: PROFILE_COMPLETENESS_WEIGHTS.orcid,
      completed: hasOrcid
    },
    {
      key: "googleScholarUrl",
      label: "Google Scholar profile",
      weight: PROFILE_COMPLETENESS_WEIGHTS.googleScholarUrl,
      completed: hasGoogleScholarUrl
    }
  ];

  const score = sections.reduce((sum, section) => sum + (section.completed ? section.weight : 0), 0);

  return { score, sections };
}
