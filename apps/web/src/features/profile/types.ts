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

export interface ProfileCompleteness {
  score: number;
  sections: ProfileCompletenessSection[];
}

export interface QualificationItem {
  id: string;
  degree: string;
  fieldOfStudy: string;
  institution: string;
  year: number;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CourseTaughtItem {
  id: string;
  title: string;
  code: string | null;
  level: string | null;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ExperienceCategory = "ACADEMIC" | "PROFESSIONAL";

export interface StaffExperienceItem {
  id: string;
  role: string;
  institution: string;
  category: ExperienceCategory;
  startYear: number;
  endYear: number | null;
  isCurrent: boolean;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export type AchievementCategory =
  | "AWARD"
  | "RECOGNITION"
  | "CERTIFICATION"
  | "MEMBERSHIP"
  | "HONOR"
  | "OTHER";

export interface StaffAchievementItem {
  id: string;
  title: string;
  issuer: string;
  category: AchievementCategory;
  year: number | null;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ResearchAreaItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
}

export interface StaffResearchInterestItem {
  areaId: string;
  name: string;
  slug: string;
  description: string | null;
  source: "MANUAL" | "MODEL";
  isConfirmed: boolean;
}

export interface ProfilePreferences {
  isProfilePublic: boolean;
  publicEmail: boolean;
  publicOfficeLocation: boolean;
}

export interface ProfilePublicEligibility {
  isEligibleForPublicDirectory: boolean;
  effectiveEmailVisible: boolean;
  effectiveOfficeLocationVisible: boolean;
  reason: string | null;
}

export interface SelfProfile {
  id: string;
  displayName: string;
  officialInfo: {
    staffCode: string;
    academicTitle: string | null;
    firstName: string;
    middleName: string | null;
    lastName: string;
    email: string;
    academicRank: string;
    department: {
      id: string;
      name: string;
      code: string;
      status: "active" | "archived";
    };
    faculty: {
      id: string;
      name: string;
      code: string;
      status: "active" | "archived";
    };
    accountStatus: "INVITED" | "ACTIVE" | "INACTIVE";
  };
  professionalInfo: {
    biography: string | null;
    hasPhoto: boolean;
    photoUrl: string | null;
    specializations: string[];
    teachingInterests: string[];
    coursesTaught: CourseTaughtItem[];
    experiences: StaffExperienceItem[];
    achievements: StaffAchievementItem[];
    orcid: string | null;
    orcidUrl: string | null;
    googleScholarUrl: string | null;
    websiteUrl: string | null;
    officeLocation: string | null;
    qualifications: QualificationItem[];
    researchInterests: StaffResearchInterestItem[];
    verifiedPublicationCount: number;
  };
  preferences: ProfilePreferences;
  publicEligibility: ProfilePublicEligibility;
  profileCompleteness: ProfileCompleteness;
  updatedAt: string;
}

export interface PublicProfilePreview {
  isPreview: true;
  isPubliclyEligible: boolean;
  publicEligibilityReason: string | null;
  displayName: string;
  academicTitle: string | null;
  academicRank: string;
  department: {
    name: string;
    code: string;
  };
  faculty: {
    name: string;
    code: string;
  };
  photoUrl: string | null;
  biography: string | null;
  specializations: string[];
  teachingInterests: string[];
  coursesTaught: Array<{
    id: string;
    title: string;
    code: string | null;
    level: string | null;
    description: string | null;
  }>;
  experiences: Array<{
    id: string;
    role: string;
    institution: string;
    category: ExperienceCategory;
    startYear: number;
    endYear: number | null;
    isCurrent: boolean;
    description: string | null;
  }>;
  achievements: Array<{
    id: string;
    title: string;
    issuer: string;
    category: AchievementCategory;
    year: number | null;
    description: string | null;
  }>;
  qualifications: Array<{
    id: string;
    degree: string;
    fieldOfStudy: string;
    institution: string;
    year: number;
    description: string | null;
  }>;
  researchInterests: Array<{
    areaId: string;
    name: string;
    slug: string;
  }>;
  verifiedPublicationCount: number;
  orcid: string | null;
  orcidUrl: string | null;
  googleScholarUrl: string | null;
  websiteUrl: string | null;
  institutionalEmail: string | null;
  officeLocation: string | null;
}
