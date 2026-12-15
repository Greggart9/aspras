import type { PublicationStatus, PublicationType, UserStatus } from "@prisma/client";
import type { ProfileCompletenessKey } from "../staff/profile-completeness";
import type { CompletenessBucketKey } from "./analytics.constants";
import type {
  CoAuthorPairSummary,
  CrossUnitPairSummary,
  IndividualCoAuthorSummary
} from "./analytics-aggregations";
import type { QualificationAnalyticsSummary } from "./qualification-hierarchy";
import type {
  AdminResearchAnalyticsQuery,
  AdminStaffAnalyticsQuery,
  StaffAnalyticsQuery
} from "./analytics.schema";

export interface AnalyticsMetadataDto {
  attribution: "CURRENT_STAFF_AFFILIATION";
  reportingTimezone: "UTC";
  generatedAt: string;
  researchAreaCountsMayOverlap?: boolean;
  organizationalCountsMayOverlap?: boolean;
  specializationCountsMayOverlap?: boolean;
}

export interface AnnualTrendPointDto {
  year: number;
  count: number;
}

export interface PublicationTypeCountDto {
  type: PublicationType;
  count: number;
}

export interface ResearchAreaCountDto {
  areaId: string;
  name: string;
  slug: string;
  isActive: boolean;
  publicationCount: number;
}

export interface ClassificationCoverageDto {
  classifiedPublications: number;
  totalVerifiedPublications: number;
  unclassifiedPublications: number;
  coverageRatio: number | null;
  isApplicable: boolean;
}

export interface StaffDashboardSummaryDto {
  identity: {
    staffId: string;
    displayName: string;
    staffCode: string;
    academicRank: string;
    department: {
      id: string;
      name: string;
      code: string;
    };
    faculty: {
      id: string;
      name: string;
      code: string;
    };
    isProfilePublic: boolean;
    isEligibleForPublicDirectory: boolean;
    publicProfileId: string | null;
  };
  profileCompleteness: {
    score: number;
    sections: Array<{
      key: ProfileCompletenessKey;
      label: string;
      weight: number;
      completed: boolean;
    }>;
    missingSections: Array<{
      key: ProfileCompletenessKey;
      label: string;
      weight: number;
    }>;
    note: string;
  };
  academicHighlights: {
    specializationCount: number;
    specializations: string[];
    declaredResearchInterestCount: number;
    declaredResearchInterests: Array<{
      areaId: string;
      name: string;
      slug: string;
    }>;
    qualificationCount: number;
    courseCount: number;
    experienceCount: number;
    achievementCount: number;
  };
  researchSummary: {
    verifiedAuthoredPublications: number;
    distinctInternalCoAuthors: number;
    classifiedVerifiedPublications: number;
    classificationCoverage: ClassificationCoverageDto;
  };
  submissionWorkflow: {
    draftCount: number;
    pendingCount: number;
    verifiedCount: number;
    rejectedCount: number;
    totalSubmittedByMe: number;
  };
  recentSubmissions: Array<{
    id: string;
    title: string;
    type: PublicationType;
    year: number | null;
    status: PublicationStatus;
    submittedAt: string | null;
    verifiedAt: string | null;
    updatedAt: string;
  }>;
  annualTrend: {
    startYear: number;
    endYear: number;
    points: AnnualTrendPointDto[];
  };
  metadata: AnalyticsMetadataDto;
}

export interface StaffAnalyticsDto {
  scope: {
    staffId: string;
    startYear: number;
    endYear: number;
    isCustomYearRange: boolean;
    publicationStatus: "VERIFIED";
  };
  summary: {
    verifiedAuthoredPublications: number;
    classifiedPublications: number;
    classificationCoverage: ClassificationCoverageDto;
    distinctInternalCoAuthors: number;
    multiInternalAuthorPublications: number;
    crossDepartmentPublications: number;
    crossFacultyPublications: number;
  };
  annualTrend: AnnualTrendPointDto[];
  publicationTypes: PublicationTypeCountDto[];
  confirmedResearchAreas: ResearchAreaCountDto[];
  declaredResearchInterests: Array<{
    areaId: string;
    name: string;
    slug: string;
  }>;
  coAuthors: IndividualCoAuthorSummary[];
  verifiedPublicationExportRows: Array<{
    publicationId: string;
    title: string;
    type: PublicationType;
    year: number | null;
    venue: string | null;
    doi: string | null;
    verifiedAt: string | null;
    internalAuthorCount: number;
    externalAuthorCount: number;
    confirmedResearchAreas: string[];
  }>;
  metadata: AnalyticsMetadataDto;
}

export interface AdminDashboardDto {
  population: {
    totalAcademicStaff: number;
    activeAcademicStaff: number;
    invitedAcademicStaff: number;
    inactiveAcademicStaff: number;
    publiclyDiscoverableStaff: number;
    activeFaculties: number;
    activeDepartments: number;
  };
  profileCompleteness: {
    eligibleStaffCount: number;
    thresholdPercent: number;
    meetingThresholdCount: number;
    belowThresholdCount: number;
    buckets: Array<{
      key: CompletenessBucketKey;
      label: string;
      count: number;
    }>;
  };
  researchOverview: {
    uniqueVerifiedPublications: number;
    staffWithVerifiedPublications: number;
    staffWithZeroVerifiedPublications: number;
    classifiedVerifiedPublications: number;
    classificationCoverage: ClassificationCoverageDto;
    recentAnnualTrend: {
      startYear: number;
      endYear: number;
      points: AnnualTrendPointDto[];
    };
  };
  workflowWorkload: {
    pendingPublicationSubmissions: number;
    rejectedPublicationSubmissions: number;
    draftPublicationSubmissions: number;
    classificationRunsAwaitingReview: number;
    invitedStaffAccounts: number;
    incompleteProfilesCount: number;
    failedIntelligenceJobs: number;
  };
  metadata: AnalyticsMetadataDto;
}

export interface AdminStaffAnalyticsDto {
  scope: {
    facultyId: string | null;
    departmentId: string | null;
    rank: string | null;
    accountStatus: "all" | UserStatus;
    dateFilterApplied: false;
  };
  summary: {
    totalAcademicStaff: number;
    activeAcademicStaff: number;
    invitedAcademicStaff: number;
    inactiveAcademicStaff: number;
    publiclyDiscoverableStaff: number;
    staffWithVerifiedPublications: number;
    staffWithZeroVerifiedPublications: number;
  };
  byAccountStatus: Array<{ status: UserStatus; count: number }>;
  byFaculty: Array<{
    facultyId: string;
    name: string;
    code: string;
    isActive: boolean;
    staffCount: number;
  }>;
  byDepartment: Array<{
    departmentId: string;
    name: string;
    code: string;
    facultyId: string;
    facultyName: string;
    isActive: boolean;
    staffCount: number;
  }>;
  byRank: Array<{ rank: string; count: number }>;
  qualifications: QualificationAnalyticsSummary;
  specializations: Array<{ specialization: string; staffCount: number }>;
  profileCompleteness: {
    thresholdPercent: number;
    buckets: Array<{
      key: CompletenessBucketKey;
      label: string;
      count: number;
    }>;
    missingSections: Array<{
      key: ProfileCompletenessKey;
      label: string;
      missingStaffCount: number;
    }>;
  };
  staffExportRows: Array<{
    staffCode: string;
    displayName: string;
    academicRank: string;
    facultyName: string;
    departmentName: string;
    accountStatus: UserStatus;
    isProfilePublic: boolean;
    completenessScore: number;
    highestQualificationCategory: string;
    verifiedPublicationCount: number;
  }>;
  metadata: AnalyticsMetadataDto;
}

export interface AdminResearchAnalyticsDto {
  scope: {
    startYear: number;
    endYear: number;
    isCustomYearRange: boolean;
    facultyId: string | null;
    departmentId: string | null;
    rank: string | null;
    publicationType: PublicationType | null;
    researchAreaId: string | null;
    publicationStatus: "VERIFIED";
  };
  summary: {
    uniqueVerifiedPublications: number;
    internalAuthorshipContributions: number;
    classifiedPublications: number;
    classificationCoverage: ClassificationCoverageDto;
    scopedStaffCount: number;
    scopedStaffWithVerifiedPublications: number;
    scopedStaffWithZeroVerifiedPublications: number;
  };
  annualTrend: AnnualTrendPointDto[];
  publicationTypes: PublicationTypeCountDto[];
  facultyParticipation: Array<{
    facultyId: string;
    name: string;
    code: string;
    isActive: boolean;
    publicationCount: number;
  }>;
  departmentParticipation: Array<{
    departmentId: string;
    name: string;
    code: string;
    facultyId: string;
    facultyName: string;
    isActive: boolean;
    publicationCount: number;
  }>;
  publicationExportRows: Array<{
    publicationId: string;
    title: string;
    type: PublicationType;
    year: number | null;
    venue: string | null;
    doi: string | null;
    verifiedAt: string | null;
    internalAuthorCount: number;
    externalAuthorCount: number;
    facultiesRepresented: string[];
    departmentsRepresented: string[];
    confirmedResearchAreas: string[];
  }>;
  metadata: AnalyticsMetadataDto;
}

export interface AdminResearchAreasAnalyticsDto {
  scope: {
    startYear: number;
    endYear: number;
    isCustomYearRange: boolean;
    facultyId: string | null;
    departmentId: string | null;
    rank: string | null;
    publicationType: PublicationType | null;
    publicationStatus: "VERIFIED";
  };
  summary: {
    uniqueVerifiedPublications: number;
    classifiedPublications: number;
    unclassifiedPublications: number;
    classificationCoverage: ClassificationCoverageDto;
    totalConfirmedAssignments: number;
    activeTaxonomyAreas: number;
  };
  distribution: ResearchAreaCountDto[];
  annualAreaTrends: {
    years: number[];
    topAreas: Array<{
      areaId: string;
      name: string;
      isActive: boolean;
      totalInWindow: number;
      series: AnnualTrendPointDto[];
    }>;
    additionalAreaCount: number;
  };
  facultyBreakdown: Array<{
    facultyId: string;
    facultyName: string;
    areas: Array<{
      areaId: string;
      areaName: string;
      publicationCount: number;
    }>;
  }>;
  metadata: AnalyticsMetadataDto;
}

export interface AdminCollaborationAnalyticsDto {
  scope: {
    startYear: number;
    endYear: number;
    isCustomYearRange: boolean;
    facultyId: string | null;
    departmentId: string | null;
    rank: string | null;
    publicationType: PublicationType | null;
    researchAreaId: string | null;
    publicationStatus: "VERIFIED";
    participantScope: "ALL_INTERNAL_AUTHORS_IN_QUALIFYING_PUBLICATIONS";
  };
  summary: {
    uniqueQualifyingPublications: number;
    multiInternalAuthorPublications: number;
    distinctCoAuthorPairs: number;
    crossDepartmentPublications: number;
    crossFacultyPublications: number;
    distinctParticipatingStaff: number;
  };
  topCoAuthorPairs: CoAuthorPairSummary[];
  topPairsTotal: number;
  topPairsTruncated: boolean;
  crossDepartmentUnitPairs: CrossUnitPairSummary[];
  crossFacultyUnitPairs: CrossUnitPairSummary[];
  metadata: AnalyticsMetadataDto;
}

export interface AdminIntelligenceCoverageDto {
  source: "POSTGRESQL_STORED_METADATA";
  compatibleTarget: {
    model: string;
    modelRevision: string | null;
    representationVersion: string;
    dimensions: number;
  };
  embeddings: {
    eligiblePublicStaffCount: number;
    staffWithAcademicProfileEmbedding: number;
    academicProfileCoverageRatio: number | null;
    staffWithResearchExpertiseEmbedding: number;
    researchExpertiseCoverageRatio: number | null;
    eligibleVerifiedPublicationsCount: number;
    publicationsWithCurrentEmbedding: number;
    publicationEmbeddingCoverageRatio: number | null;
    activeResearchAreasCount: number;
    researchAreasWithCurrentEmbedding: number;
    researchAreaCoverageRatio: number | null;
    staleRepresentations: number;
    failedRepresentations: number;
    pendingRepresentations: number;
    incompatibleRepresentations: number;
    ineligibleRepresentations: number;
  };
  jobs: {
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    cancelled: number;
  };
  classification: {
    verifiedPublicationsCount: number;
    publicationsWithConfirmedAreas: number;
    confirmedClassificationCoverageRatio: number | null;
    runsAwaitingReview: number;
    runsConfirmed: number;
    runsNoMatch: number;
    runsFailed: number;
    runsStale: number;
    runsPendingOrProcessing: number;
  };
  metadata: AnalyticsMetadataDto;
}

export interface AdminAnalyticsFilterOptionsDto {
  yearBounds: {
    minYear: number;
    maxYear: number;
    defaultStartYear: number;
    defaultEndYear: number;
  };
  faculties: Array<{
    id: string;
    name: string;
    code: string;
    isActive: boolean;
  }>;
  departments: Array<{
    id: string;
    name: string;
    code: string;
    facultyId: string;
    isActive: boolean;
  }>;
  ranks: string[];
  publicationTypes: PublicationType[];
  researchAreas: Array<{
    id: string;
    name: string;
    slug: string;
    isActive: boolean;
  }>;
}

export interface AnalyticsRepository {
  getStaffDashboardSummary(userId: string): Promise<StaffDashboardSummaryDto>;
  getStaffAnalytics(userId: string, query: StaffAnalyticsQuery): Promise<StaffAnalyticsDto>;
  getAdminDashboard(): Promise<AdminDashboardDto>;
  getAdminStaffAnalytics(query: AdminStaffAnalyticsQuery): Promise<AdminStaffAnalyticsDto>;
  getAdminResearchAnalytics(query: AdminResearchAnalyticsQuery): Promise<AdminResearchAnalyticsDto>;
  getAdminResearchAreasAnalytics(
    query: AdminResearchAnalyticsQuery
  ): Promise<AdminResearchAreasAnalyticsDto>;
  getAdminCollaborationAnalytics(
    query: AdminResearchAnalyticsQuery
  ): Promise<AdminCollaborationAnalyticsDto>;
  getAdminIntelligenceCoverage(): Promise<AdminIntelligenceCoverageDto>;
  getAdminFilterOptions(): Promise<AdminAnalyticsFilterOptionsDto>;
}
