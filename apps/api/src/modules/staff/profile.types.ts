import type {
  AchievementCategory,
  ClassificationSource,
  ExperienceCategory,
  UserStatus
} from "@prisma/client";
import type { ProfileCompletenessResult } from "./profile-completeness";
import type { StaffDepartmentSummary, StaffFacultySummary } from "./staff.types";

export interface QualificationDto {
  id: string;
  degree: string;
  fieldOfStudy: string;
  institution: string;
  year: number;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CourseTaughtDto {
  id: string;
  title: string;
  code: string | null;
  level: string | null;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StaffExperienceDto {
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

export interface StaffAchievementDto {
  id: string;
  title: string;
  issuer: string;
  category: AchievementCategory;
  year: number | null;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ResearchAreaDto {
  id: string;
  name: string;
  slug: string;
  description: string | null;
}

export interface StaffResearchInterestDto {
  areaId: string;
  name: string;
  slug: string;
  description: string | null;
  source: ClassificationSource;
  isConfirmed: boolean;
}

export interface ProfilePreferencesDto {
  isProfilePublic: boolean;
  publicEmail: boolean;
  publicOfficeLocation: boolean;
}

export interface ProfilePublicEligibilityDto {
  isEligibleForPublicDirectory: boolean;
  effectiveEmailVisible: boolean;
  effectiveOfficeLocationVisible: boolean;
  reason: string | null;
}

export interface SelfProfileDto {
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
    department: StaffDepartmentSummary;
    faculty: StaffFacultySummary;
    accountStatus: UserStatus;
  };
  professionalInfo: {
    biography: string | null;
    hasPhoto: boolean;
    photoUrl: string | null;
    specializations: string[];
    teachingInterests: string[];
    coursesTaught: CourseTaughtDto[];
    experiences: StaffExperienceDto[];
    achievements: StaffAchievementDto[];
    orcid: string | null;
    orcidUrl: string | null;
    googleScholarUrl: string | null;
    websiteUrl: string | null;
    officeLocation: string | null;
    qualifications: QualificationDto[];
    researchInterests: StaffResearchInterestDto[];
    verifiedPublicationCount: number;
  };
  preferences: ProfilePreferencesDto;
  publicEligibility: ProfilePublicEligibilityDto;
  profileCompleteness: ProfileCompletenessResult;
  updatedAt: string;
}

export interface PublicProfilePreviewDto {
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

export interface ProfilePersistenceRecord {
  id: string;
  userId: string;
  staffCode: string;
  academicTitle: string | null;
  firstName: string;
  middleName: string | null;
  lastName: string;
  academicRank: string;
  biography: string | null;
  photoKey: string | null;
  specializations: string[];
  teachingInterests: string[];
  orcid: string | null;
  googleScholarUrl: string | null;
  websiteUrl: string | null;
  officeLocation: string | null;
  isProfilePublic: boolean;
  publicEmail: boolean;
  publicOfficeLocation: boolean;
  updatedAt: Date;
  user: {
    email: string;
    status: UserStatus;
  };
  department: {
    id: string;
    name: string;
    code: string;
    isActive: boolean;
    faculty: {
      id: string;
      name: string;
      code: string;
      isActive: boolean;
    };
  };
  qualifications: Array<{
    id: string;
    degree: string;
    fieldOfStudy: string;
    institution: string;
    year: number;
    description: string | null;
    createdAt: Date;
    updatedAt: Date;
  }>;
  coursesTaught: Array<{
    id: string;
    title: string;
    code: string | null;
    level: string | null;
    description: string | null;
    createdAt: Date;
    updatedAt: Date;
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
    createdAt: Date;
    updatedAt: Date;
  }>;
  achievements: Array<{
    id: string;
    title: string;
    issuer: string;
    category: AchievementCategory;
    year: number | null;
    description: string | null;
    createdAt: Date;
    updatedAt: Date;
  }>;
  interests: Array<{
    areaId: string;
    source: ClassificationSource;
    isConfirmed: boolean;
    area: {
      id: string;
      name: string;
      slug: string;
      description: string | null;
      isActive: boolean;
    };
  }>;
  verifiedPublicationCount: number;
}

export interface UpdateSelfProfileData {
  biography?: string | null;
  specializations?: string[];
  teachingInterests?: string[];
  orcid?: string | null;
  googleScholarUrl?: string | null;
  websiteUrl?: string | null;
  officeLocation?: string | null;
}

export interface UpdateProfilePreferencesData {
  isProfilePublic?: boolean;
  publicEmail?: boolean;
  publicOfficeLocation?: boolean;
}

export interface QualificationInputData {
  degree: string;
  fieldOfStudy: string;
  institution: string;
  year: number;
  description: string | null;
}

export interface UpdateQualificationInputData {
  degree?: string;
  fieldOfStudy?: string;
  institution?: string;
  year?: number;
  description?: string | null;
}

export interface CourseTaughtInputData {
  title: string;
  code: string | null;
  level: string | null;
  description: string | null;
}

export interface UpdateCourseTaughtInputData {
  title?: string;
  code?: string | null;
  level?: string | null;
  description?: string | null;
}

export interface StaffExperienceInputData {
  role: string;
  institution: string;
  category: ExperienceCategory;
  startYear: number;
  endYear: number | null;
  isCurrent: boolean;
  description: string | null;
}

export interface UpdateStaffExperienceInputData {
  role?: string;
  institution?: string;
  category?: ExperienceCategory;
  startYear?: number;
  endYear?: number | null;
  isCurrent?: boolean;
  description?: string | null;
}

export interface StaffAchievementInputData {
  title: string;
  issuer: string;
  category: AchievementCategory;
  year: number | null;
  description: string | null;
}

export interface UpdateStaffAchievementInputData {
  title?: string;
  issuer?: string;
  category?: AchievementCategory;
  year?: number | null;
  description?: string | null;
}

export interface ResearchAreaListParams {
  page: number;
  limit: number;
  search?: string;
}

export interface ProfileRepository {
  findProfileByUserId(userId: string): Promise<ProfilePersistenceRecord | null>;
  updateProfileFields(userId: string, data: UpdateSelfProfileData): Promise<ProfilePersistenceRecord>;
  updatePreferences(
    userId: string,
    data: UpdateProfilePreferencesData
  ): Promise<ProfilePersistenceRecord>;

  getPhotoKeyByUserId(userId: string): Promise<{ staffId: string; photoKey: string | null } | null>;
  replacePhotoKey(
    userId: string,
    newKey: string | null
  ): Promise<{ staffId: string; previousKey: string | null; profile: ProfilePersistenceRecord }>;

  listQualifications(userId: string): Promise<QualificationDto[]>;
  createQualification(userId: string, data: QualificationInputData): Promise<QualificationDto>;
  updateQualification(
    userId: string,
    qualificationId: string,
    data: UpdateQualificationInputData
  ): Promise<QualificationDto>;
  deleteQualification(userId: string, qualificationId: string): Promise<void>;

  listCourses(userId: string): Promise<CourseTaughtDto[]>;
  createCourse(userId: string, data: CourseTaughtInputData): Promise<CourseTaughtDto>;
  updateCourse(
    userId: string,
    courseId: string,
    data: UpdateCourseTaughtInputData
  ): Promise<CourseTaughtDto>;
  deleteCourse(userId: string, courseId: string): Promise<void>;

  listExperiences(userId: string): Promise<StaffExperienceDto[]>;
  createExperience(userId: string, data: StaffExperienceInputData): Promise<StaffExperienceDto>;
  updateExperience(
    userId: string,
    experienceId: string,
    data: UpdateStaffExperienceInputData
  ): Promise<StaffExperienceDto>;
  deleteExperience(userId: string, experienceId: string): Promise<void>;

  listAchievements(userId: string): Promise<StaffAchievementDto[]>;
  createAchievement(userId: string, data: StaffAchievementInputData): Promise<StaffAchievementDto>;
  updateAchievement(
    userId: string,
    achievementId: string,
    data: UpdateStaffAchievementInputData
  ): Promise<StaffAchievementDto>;
  deleteAchievement(userId: string, achievementId: string): Promise<void>;

  listActiveResearchAreas(
    params: ResearchAreaListParams
  ): Promise<{ items: ResearchAreaDto[]; total: number }>;
  listResearchInterests(userId: string): Promise<StaffResearchInterestDto[]>;
  replaceManualResearchInterests(
    userId: string,
    researchAreaIds: string[]
  ): Promise<StaffResearchInterestDto[]>;
}
