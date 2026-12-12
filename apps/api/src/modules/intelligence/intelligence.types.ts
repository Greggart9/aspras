import type {
  EmbeddingSourceType,
  EmbeddingStatus,
  IntelligenceJobStatus,
  IntelligenceSourceEntityType
} from "@prisma/client";

export interface AcademicProfileEmbeddingSource {
  staffId: string;
  biography: string | null;
  specializations: string[];
  teachingInterests: string[];
  qualifications: Array<{
    degree: string;
    fieldOfStudy: string;
    institution: string;
    year: number;
    description: string | null;
  }>;
  coursesTaught: Array<{
    title: string;
    code: string | null;
    level: string | null;
    description: string | null;
  }>;
  experiences: Array<{
    role: string;
    institution: string;
    category: string;
    startYear: number;
    endYear: number | null;
    isCurrent: boolean;
    description: string | null;
  }>;
  achievements: Array<{
    title: string;
    issuer: string;
    category: string;
    year: number | null;
    description: string | null;
  }>;
  declaredResearchInterests: Array<{
    areaId: string;
    name: string;
    slug: string;
    description: string | null;
  }>;
}

export interface PublicationEmbeddingSource {
  publicationId: string;
  title: string;
  abstract: string | null;
  keywords: string[];
}

export interface SerializedRepresentation {
  sufficient: boolean;
  text: string;
  contextPrefix: string | null;
  contentHash: string;
  representationVersion: string;
  preprocessingVersion: string;
  evidenceMetadata: Record<string, unknown>;
}

export interface EmbeddingModelIdentity {
  model: string;
  modelRevision: string;
  dimensions: number;
  preprocessingVersion: string;
  representationVersion: string;
  normalized: boolean;
}

export interface StoredEmbeddingRecord {
  id: string;
  sourceType: EmbeddingSourceType;
  publicationId: string | null;
  staffId: string | null;
  model: string;
  modelRevision: string;
  preprocessingVersion: string;
  representationVersion: string;
  dimensions: number;
  normalized: boolean;
  status: EmbeddingStatus;
  contentHash: string | null;
  sourceGeneration: number;
  chunkCount: number;
  evidenceMetadata: unknown;
  generatedAt: Date | null;
  updatedAt: Date;
}

export interface VectorSimilarityHit {
  embeddingId: string;
  sourceType: EmbeddingSourceType;
  staffId: string | null;
  publicationId: string | null;
  model: string;
  modelRevision: string;
  representationVersion: string;
  contentHash: string | null;
  similarity: number;
}

export interface ClaimedIntelligenceJob {
  id: string;
  sourceEntityType: IntelligenceSourceEntityType;
  sourceId: string;
  representationType: EmbeddingSourceType;
  requestedContentHash: string | null;
  requestedGeneration: number;
  forceReprocess: boolean;
  model: string;
  modelRevision: string | null;
  representationVersion: string;
  status: IntelligenceJobStatus;
  attemptCount: number;
  maxAttempts: number;
  workerId: string | null;
}

export interface IntelligenceStatusSummary {
  eligiblePublicStaffCount: number;
  eligibleVerifiedPublicationCount: number;
  currentEmbeddings: {
    academicProfile: number;
    publication: number;
    staffResearchExpertise: number;
  };
  staleRepresentations: number;
  incompatibleRepresentations: number;
  ineligibleRepresentations: number;
  insufficientSourceStaffCount: number;
  jobs: {
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    cancelled: number;
  };
}
