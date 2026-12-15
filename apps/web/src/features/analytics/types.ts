import type { PublicationStatus, PublicationType } from "@/features/publications/constants";

export type AnalyticsAccountStatusFilter = "all" | "ACTIVE" | "INVITED" | "INACTIVE";
export type AdminAnalyticsTab =
  | "staff"
  | "research"
  | "research-areas"
  | "collaboration"
  | "intelligence";

export type StaffAnalyticsExportType =
  | "verified_publications"
  | "research_areas"
  | "coauthors";

export type AdminAnalyticsExportType =
  | "academic_staff_summary"
  | "verified_publications_summary"
  | "research_area_distribution"
  | "faculty_participation"
  | "department_participation"
  | "coauthorship_summary";

export type CompletenessBucketKey = "80_100" | "50_79" | "below_50";

export interface AnalyticsMetadata {
  attribution: "CURRENT_STAFF_AFFILIATION";
  reportingTimezone: "UTC";
  generatedAt: string;
  researchAreaCountsMayOverlap?: boolean;
  organizationalCountsMayOverlap?: boolean;
  specializationCountsMayOverlap?: boolean;
}

export interface ClassificationCoverage {
  classifiedPublications: number;
  totalVerifiedPublications: number;
  unclassifiedPublications: number;
  coverageRatio: number | null;
  isApplicable: boolean;
}

export interface AnnualTrendPoint {
  year: number;
  count: number;
}

export interface PublicationTypeCount {
  type: PublicationType;
  count: number;
}

export interface ResearchAreaCount {
  areaId: string;
  name: string;
  slug: string;
  isActive: boolean;
  publicationCount: number;
}

export interface StaffDashboardSummary {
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
      key: string;
      label: string;
      weight: number;
      completed: boolean;
    }>;
    missingSections: Array<{
      key: string;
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
    classificationCoverage: ClassificationCoverage;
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
    points: AnnualTrendPoint[];
  };
  metadata: AnalyticsMetadata;
}

export interface StaffAnalyticsFilterParams {
  startYear?: number;
  endYear?: number;
}

export interface IndividualCoAuthor {
  staffId: string;
  displayName: string;
  academicRank: string;
  departmentId: string;
  departmentName: string;
  facultyId: string;
  facultyName: string;
  publicProfileId: string | null;
  sharedPublications: number;
  isCrossDepartment: boolean;
  isCrossFaculty: boolean;
}

export interface StaffAnalyticsResponse {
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
    classificationCoverage: ClassificationCoverage;
    distinctInternalCoAuthors: number;
    multiInternalAuthorPublications: number;
    crossDepartmentPublications: number;
    crossFacultyPublications: number;
  };
  annualTrend: AnnualTrendPoint[];
  publicationTypes: PublicationTypeCount[];
  confirmedResearchAreas: ResearchAreaCount[];
  declaredResearchInterests: Array<{
    areaId: string;
    name: string;
    slug: string;
  }>;
  coAuthors: IndividualCoAuthor[];
  metadata: AnalyticsMetadata;
}

export interface AdminDashboardSummary {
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
    classificationCoverage: ClassificationCoverage;
    recentAnnualTrend: {
      startYear: number;
      endYear: number;
      points: AnnualTrendPoint[];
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
  metadata: AnalyticsMetadata;
}

export interface AdminStaffAnalyticsParams {
  facultyId?: string;
  departmentId?: string;
  rank?: string;
  accountStatus?: AnalyticsAccountStatusFilter;
}

export interface AdminResearchAnalyticsParams {
  startYear?: number;
  endYear?: number;
  facultyId?: string;
  departmentId?: string;
  rank?: string;
  publicationType?: PublicationType;
  researchAreaId?: string;
}

export interface AdminAnalyticsFilterState extends AdminResearchAnalyticsParams {
  tab: AdminAnalyticsTab;
  accountStatus: AnalyticsAccountStatusFilter;
}

export interface AdminStaffAnalyticsResponse {
  scope: {
    facultyId: string | null;
    departmentId: string | null;
    rank: string | null;
    accountStatus: AnalyticsAccountStatusFilter;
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
  byAccountStatus: Array<{ status: "ACTIVE" | "INVITED" | "INACTIVE"; count: number }>;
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
  qualifications: {
    totalQualificationRecords: number;
    staffWithQualificationCount: number;
    staffWithoutQualificationCount: number;
    distribution: Array<{
      category: string;
      label: string;
      staffCount: number;
    }>;
  };
  specializations: Array<{ specialization: string; staffCount: number }>;
  profileCompleteness: {
    thresholdPercent: number;
    buckets: Array<{
      key: CompletenessBucketKey;
      label: string;
      count: number;
    }>;
    missingSections: Array<{
      key: string;
      label: string;
      missingStaffCount: number;
    }>;
  };
  metadata: AnalyticsMetadata;
}

export interface AdminResearchAnalyticsResponse {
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
    classificationCoverage: ClassificationCoverage;
    scopedStaffCount: number;
    scopedStaffWithVerifiedPublications: number;
    scopedStaffWithZeroVerifiedPublications: number;
  };
  annualTrend: AnnualTrendPoint[];
  publicationTypes: PublicationTypeCount[];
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
  metadata: AnalyticsMetadata;
}

export interface AdminResearchAreasAnalyticsResponse {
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
    classificationCoverage: ClassificationCoverage;
    totalConfirmedAssignments: number;
    activeTaxonomyAreas: number;
  };
  distribution: ResearchAreaCount[];
  annualAreaTrends: {
    years: number[];
    topAreas: Array<{
      areaId: string;
      name: string;
      isActive: boolean;
      totalInWindow: number;
      series: AnnualTrendPoint[];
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
  metadata: AnalyticsMetadata;
}

export interface AdminCollaborationAnalyticsResponse {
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
  topCoAuthorPairs: Array<{
    pairKey: string;
    staffA: {
      id: string;
      displayName: string;
      academicRank: string;
      departmentName: string;
      facultyName: string;
      publicProfileId: string | null;
    };
    staffB: {
      id: string;
      displayName: string;
      academicRank: string;
      departmentName: string;
      facultyName: string;
      publicProfileId: string | null;
    };
    sharedPublications: number;
    isCrossDepartment: boolean;
    isCrossFaculty: boolean;
  }>;
  topPairsTotal: number;
  topPairsTruncated: boolean;
  crossDepartmentUnitPairs: Array<{
    unitAId: string;
    unitAName: string;
    unitBId: string;
    unitBName: string;
    sharedPublications: number;
  }>;
  crossFacultyUnitPairs: Array<{
    unitAId: string;
    unitAName: string;
    unitBId: string;
    unitBName: string;
    sharedPublications: number;
  }>;
  metadata: AnalyticsMetadata;
}

export interface AdminIntelligenceCoverageResponse {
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
  metadata: AnalyticsMetadata;
}

export interface AdminAnalyticsFilterOptions {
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
