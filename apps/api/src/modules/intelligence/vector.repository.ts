import { randomUUID } from "node:crypto";
import {
  EmbeddingSourceType,
  EmbeddingStatus,
  Prisma
} from "@prisma/client";
import { INTELLIGENCE_EMBEDDING_DIMENSION } from "./intelligence.constants";
import type {
  EmbeddingModelIdentity,
  StoredEmbeddingRecord,
  VectorSimilarityHit
} from "./intelligence.types";

export function validateVectorArray(
  vector: readonly number[],
  expectedDimension: number = INTELLIGENCE_EMBEDDING_DIMENSION
): number[] {
  if (!Array.isArray(vector) || vector.length !== expectedDimension) {
    throw new Error(
      `Invalid embedding dimension: expected ${expectedDimension}, received ${Array.isArray(vector) ? vector.length : "non-array"}`
    );
  }

  let sumSquares = 0;
  for (let i = 0; i < vector.length; i += 1) {
    const val = vector[i];
    if (typeof val !== "number" || !Number.isFinite(val)) {
      throw new Error(`Invalid embedding value at index ${i}: must be a finite number`);
    }
    sumSquares += val * val;
  }

  const norm = Math.sqrt(sumSquares);
  if (!Number.isFinite(norm) || norm <= 1e-12) {
    throw new Error("Invalid embedding vector: zero norm");
  }

  return Array.from(vector);
}

export function formatPgVectorLiteral(
  vector: readonly number[],
  expectedDimension: number = INTELLIGENCE_EMBEDDING_DIMENSION
): string {
  const validated = validateVectorArray(vector, expectedDimension);
  return `[${validated.map((v) => Number(v).toPrecision(8)).join(",")}]`;
}

export function parsePgVectorLiteral(raw: string): number[] {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("[") || !trimmed.endsWith("]")) {
    throw new Error("Invalid pgvector text representation");
  }
  const inner = trimmed.slice(1, -1).trim();
  if (!inner) return [];
  return inner.split(",").map((part) => {
    const num = Number(part);
    if (!Number.isFinite(num)) {
      throw new Error("Non-finite number in pgvector text representation");
    }
    return num;
  });
}

export function computeCosineSimilarity(vectorA: readonly number[], vectorB: readonly number[]): number {
  if (vectorA.length === 0 || vectorA.length !== vectorB.length) {
    throw new Error("Vectors must have matching non-zero dimensions");
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vectorA.length; i += 1) {
    const a = vectorA[i]!;
    const b = vectorB[i]!;
    if (!Number.isFinite(a) || !Number.isFinite(b)) {
      throw new Error("Vector contains non-finite values");
    }
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (!Number.isFinite(denom) || denom <= 1e-12) {
    throw new Error("Zero-norm vector cannot be compared");
  }
  return Math.max(-1, Math.min(1, dot / denom));
}

export function createVectorRepository(prisma: Prisma.TransactionClient) {
  return {
    async verifyPgVectorInstalled(): Promise<string | null> {
      const rows = await prisma.$queryRaw<Array<{ extversion: string }>>`
        SELECT extversion FROM pg_extension WHERE extname = 'vector'
      `;
      return rows[0]?.extversion ?? null;
    },

    async upsertEmbedding(params: {
      sourceType: EmbeddingSourceType;
      staffId?: string | null;
      publicationId?: string | null;
      modelIdentity: EmbeddingModelIdentity;
      contentHash: string;
      sourceGeneration: number;
      chunkCount: number;
      evidenceMetadata: Record<string, unknown>;
      vector: readonly number[];
      generatedAt?: Date;
    }): Promise<StoredEmbeddingRecord> {
      const vectorLiteral = formatPgVectorLiteral(params.vector, params.modelIdentity.dimensions);
      const id = randomUUID();
      const now = params.generatedAt ?? new Date();
      const metadataJson = JSON.stringify(params.evidenceMetadata);

      if (params.sourceType === EmbeddingSourceType.PUBLICATION) {
        if (!params.publicationId || params.staffId) {
          throw new Error("PUBLICATION embedding requires publicationId and no staffId");
        }
        const rows = await prisma.$queryRaw<StoredEmbeddingRecord[]>`
          INSERT INTO "research_embeddings" (
            "id", "source_type", "publication_id", "staff_id",
            "model", "model_version", "model_revision",
            "preprocessing_version", "representation_version",
            "dimensions", "normalized", "status",
            "content_hash", "source_generation", "chunk_count",
            "evidence_metadata", "vector", "generated_at", "created_at", "updated_at"
          ) VALUES (
            ${id},
            ${params.sourceType}::"EmbeddingSourceType",
            ${params.publicationId},
            NULL,
            ${params.modelIdentity.model},
            ${params.modelIdentity.preprocessingVersion},
            ${params.modelIdentity.modelRevision},
            ${params.modelIdentity.preprocessingVersion},
            ${params.modelIdentity.representationVersion},
            ${params.modelIdentity.dimensions},
            ${params.modelIdentity.normalized},
            'READY'::"EmbeddingStatus",
            ${params.contentHash},
            ${params.sourceGeneration},
            ${params.chunkCount},
            ${metadataJson}::jsonb,
            ${vectorLiteral}::vector(384),
            ${now},
            ${now},
            ${now}
          )
          ON CONFLICT ("publication_id", "source_type", "model", "model_revision", "representation_version")
          WHERE "publication_id" IS NOT NULL
          DO UPDATE SET
            "preprocessing_version" = EXCLUDED."preprocessing_version",
            "dimensions" = EXCLUDED."dimensions",
            "normalized" = EXCLUDED."normalized",
            "status" = 'READY'::"EmbeddingStatus",
            "content_hash" = EXCLUDED."content_hash",
            "source_generation" = EXCLUDED."source_generation",
            "chunk_count" = EXCLUDED."chunk_count",
            "evidence_metadata" = EXCLUDED."evidence_metadata",
            "vector" = EXCLUDED."vector",
            "generated_at" = EXCLUDED."generated_at",
            "updated_at" = EXCLUDED."updated_at"
          RETURNING
            "id",
            "source_type" AS "sourceType",
            "publication_id" AS "publicationId",
            "staff_id" AS "staffId",
            "model",
            "model_revision" AS "modelRevision",
            "preprocessing_version" AS "preprocessingVersion",
            "representation_version" AS "representationVersion",
            "dimensions",
            "normalized",
            "status",
            "content_hash" AS "contentHash",
            "source_generation" AS "sourceGeneration",
            "chunk_count" AS "chunkCount",
            "evidence_metadata" AS "evidenceMetadata",
            "generated_at" AS "generatedAt",
            "updated_at" AS "updatedAt"
        `;
        return rows[0]!;
      }

      if (!params.staffId || params.publicationId) {
        throw new Error(`${params.sourceType} embedding requires staffId and no publicationId`);
      }

      const rows = await prisma.$queryRaw<StoredEmbeddingRecord[]>`
        INSERT INTO "research_embeddings" (
          "id", "source_type", "publication_id", "staff_id",
          "model", "model_version", "model_revision",
          "preprocessing_version", "representation_version",
          "dimensions", "normalized", "status",
          "content_hash", "source_generation", "chunk_count",
          "evidence_metadata", "vector", "generated_at", "created_at", "updated_at"
        ) VALUES (
          ${id},
          ${params.sourceType}::"EmbeddingSourceType",
          NULL,
          ${params.staffId},
          ${params.modelIdentity.model},
          ${params.modelIdentity.preprocessingVersion},
          ${params.modelIdentity.modelRevision},
          ${params.modelIdentity.preprocessingVersion},
          ${params.modelIdentity.representationVersion},
          ${params.modelIdentity.dimensions},
          ${params.modelIdentity.normalized},
          'READY'::"EmbeddingStatus",
          ${params.contentHash},
          ${params.sourceGeneration},
          ${params.chunkCount},
          ${metadataJson}::jsonb,
          ${vectorLiteral}::vector(384),
          ${now},
          ${now},
          ${now}
        )
        ON CONFLICT ("staff_id", "source_type", "model", "model_revision", "representation_version")
        WHERE "staff_id" IS NOT NULL
        DO UPDATE SET
          "preprocessing_version" = EXCLUDED."preprocessing_version",
          "dimensions" = EXCLUDED."dimensions",
          "normalized" = EXCLUDED."normalized",
          "status" = 'READY'::"EmbeddingStatus",
          "content_hash" = EXCLUDED."content_hash",
          "source_generation" = EXCLUDED."source_generation",
          "chunk_count" = EXCLUDED."chunk_count",
          "evidence_metadata" = EXCLUDED."evidence_metadata",
          "vector" = EXCLUDED."vector",
          "generated_at" = EXCLUDED."generated_at",
          "updated_at" = EXCLUDED."updated_at"
        RETURNING
          "id",
          "source_type" AS "sourceType",
          "publication_id" AS "publicationId",
          "staff_id" AS "staffId",
          "model",
          "model_revision" AS "modelRevision",
          "preprocessing_version" AS "preprocessingVersion",
          "representation_version" AS "representationVersion",
          "dimensions",
          "normalized",
          "status",
          "content_hash" AS "contentHash",
          "source_generation" AS "sourceGeneration",
          "chunk_count" AS "chunkCount",
          "evidence_metadata" AS "evidenceMetadata",
          "generated_at" AS "generatedAt",
          "updated_at" AS "updatedAt"
      `;
      return rows[0]!;
    },

    async findReadyEmbeddingMeta(params: {
      sourceType: EmbeddingSourceType;
      staffId?: string;
      publicationId?: string;
      model: string;
      modelRevision: string;
      representationVersion: string;
    }): Promise<StoredEmbeddingRecord | null> {
      const record = await prisma.researchEmbedding.findFirst({
        where: {
          sourceType: params.sourceType,
          ...(params.staffId ? { staffId: params.staffId } : {}),
          ...(params.publicationId ? { publicationId: params.publicationId } : {}),
          model: params.model,
          modelRevision: params.modelRevision,
          representationVersion: params.representationVersion,
          status: EmbeddingStatus.READY
        }
      });
      if (!record) return null;
      return {
        id: record.id,
        sourceType: record.sourceType,
        publicationId: record.publicationId,
        staffId: record.staffId,
        model: record.model,
        modelRevision: record.modelRevision,
        preprocessingVersion: record.preprocessingVersion,
        representationVersion: record.representationVersion,
        dimensions: record.dimensions,
        normalized: record.normalized,
        status: record.status,
        contentHash: record.contentHash,
        sourceGeneration: record.sourceGeneration,
        chunkCount: record.chunkCount,
        evidenceMetadata: record.evidenceMetadata,
        generatedAt: record.generatedAt,
        updatedAt: record.updatedAt
      };
    },

    async getReadyPublicationVectors(params: {
      publicationIds: readonly string[];
      model: string;
      modelRevision: string;
      representationVersion: string;
    }): Promise<Array<{ publicationId: string; contentHash: string; vector: number[] }>> {
      if (params.publicationIds.length === 0) return [];
      const rows = await prisma.$queryRaw<
        Array<{ publicationId: string; contentHash: string | null; vectorText: string }>
      >`
        SELECT
          re."publication_id" AS "publicationId",
          re."content_hash" AS "contentHash",
          re."vector"::text AS "vectorText"
        FROM "research_embeddings" re
        INNER JOIN "publications" p ON p."id" = re."publication_id"
        WHERE re."source_type" = 'PUBLICATION'::"EmbeddingSourceType"
          AND re."status" = 'READY'::"EmbeddingStatus"
          AND re."vector" IS NOT NULL
          AND re."model" = ${params.model}
          AND re."model_revision" = ${params.modelRevision}
          AND re."representation_version" = ${params.representationVersion}
          AND p."status" = 'VERIFIED'::"PublicationStatus"
          AND re."publication_id" IN (${Prisma.join(params.publicationIds)})
        ORDER BY re."publication_id" ASC
      `;

      return rows.map((row) => ({
        publicationId: row.publicationId,
        contentHash: row.contentHash ?? "",
        vector: parsePgVectorLiteral(row.vectorText)
      }));
    },

    async getVectorById(embeddingId: string): Promise<number[] | null> {
      const rows = await prisma.$queryRaw<Array<{ vectorText: string | null }>>`
        SELECT "vector"::text AS "vectorText"
        FROM "research_embeddings"
        WHERE "id" = ${embeddingId}
      `;
      const raw = rows[0]?.vectorText;
      return raw ? parsePgVectorLiteral(raw) : null;
    },

    async markStaffEmbeddingsStale(
      staffId: string,
      sourceTypes: readonly EmbeddingSourceType[]
    ): Promise<number> {
      if (sourceTypes.length === 0) return 0;
      const result = await prisma.researchEmbedding.updateMany({
        where: {
          staffId,
          sourceType: { in: [...sourceTypes] },
          status: EmbeddingStatus.READY
        },
        data: {
          status: EmbeddingStatus.STALE
        }
      });
      return result.count;
    },

    async invalidateStaffEmbeddings(
      staffId: string,
      sourceTypes: readonly EmbeddingSourceType[] = [
        EmbeddingSourceType.ACADEMIC_PROFILE,
        EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE,
        EmbeddingSourceType.STAFF
      ]
    ): Promise<number> {
      if (sourceTypes.length === 0) return 0;
      const typesSql = Prisma.join(
        sourceTypes.map((st) => Prisma.sql`${st}::"EmbeddingSourceType"`)
      );
      const affected = await prisma.$executeRaw`
        UPDATE "research_embeddings"
        SET "status" = 'INELIGIBLE'::"EmbeddingStatus",
            "vector" = NULL,
            "updated_at" = NOW()
        WHERE "staff_id" = ${staffId}
          AND "source_type" IN (${typesSql})
      `;
      return Number(affected);
    },

    async invalidatePublicationEmbeddings(publicationId: string): Promise<number> {
      const affected = await prisma.$executeRaw`
        UPDATE "research_embeddings"
        SET "status" = 'INELIGIBLE'::"EmbeddingStatus",
            "vector" = NULL,
            "updated_at" = NOW()
        WHERE "publication_id" = ${publicationId}
          AND "source_type" = 'PUBLICATION'::"EmbeddingSourceType"
      `;
      return Number(affected);
    },

    async upsertResearchAreaEmbedding(params: {
      areaId: string;
      modelIdentity: EmbeddingModelIdentity;
      contentHash: string;
      vector: readonly number[];
      generatedAt?: Date;
    }): Promise<{ id: string; areaId: string; contentHash: string }> {
      const vectorLiteral = formatPgVectorLiteral(params.vector, params.modelIdentity.dimensions);
      const id = randomUUID();
      const now = params.generatedAt ?? new Date();
      const rows = await prisma.$queryRaw<Array<{ id: string; areaId: string; contentHash: string }>>`
        INSERT INTO "research_area_embeddings" (
          "id", "area_id", "model", "model_revision",
          "preprocessing_version", "representation_version",
          "dimensions", "normalized", "status",
          "content_hash", "vector", "generated_at", "created_at", "updated_at"
        ) VALUES (
          ${id},
          ${params.areaId},
          ${params.modelIdentity.model},
          ${params.modelIdentity.modelRevision},
          ${params.modelIdentity.preprocessingVersion},
          ${params.modelIdentity.representationVersion},
          ${params.modelIdentity.dimensions},
          ${params.modelIdentity.normalized},
          'READY'::"EmbeddingStatus",
          ${params.contentHash},
          ${vectorLiteral}::vector(384),
          ${now},
          ${now},
          ${now}
        )
        ON CONFLICT ("area_id", "model", "model_revision", "representation_version")
        DO UPDATE SET
          "preprocessing_version" = EXCLUDED."preprocessing_version",
          "dimensions" = EXCLUDED."dimensions",
          "normalized" = EXCLUDED."normalized",
          "status" = 'READY'::"EmbeddingStatus",
          "content_hash" = EXCLUDED."content_hash",
          "vector" = EXCLUDED."vector",
          "generated_at" = EXCLUDED."generated_at",
          "updated_at" = EXCLUDED."updated_at"
        RETURNING "id", "area_id" AS "areaId", "content_hash" AS "contentHash"
      `;
      return rows[0]!;
    },

    async getReadyResearchAreaVectors(params: {
      model: string;
      modelRevision: string;
      representationVersion: string;
    }): Promise<Array<{ areaId: string; contentHash: string; vector: number[] }>> {
      const rows = await prisma.$queryRaw<
        Array<{ areaId: string; contentHash: string | null; vectorText: string }>
      >`
        SELECT
          rae."area_id" AS "areaId",
          rae."content_hash" AS "contentHash",
          rae."vector"::text AS "vectorText"
        FROM "research_area_embeddings" rae
        INNER JOIN "research_areas" ra ON ra."id" = rae."area_id"
        WHERE ra."is_active" = true
          AND rae."status" = 'READY'::"EmbeddingStatus"
          AND rae."vector" IS NOT NULL
          AND rae."model" = ${params.model}
          AND rae."model_revision" = ${params.modelRevision}
          AND rae."representation_version" = ${params.representationVersion}
        ORDER BY rae."area_id" ASC
      `;
      return rows.map((row) => ({
        areaId: row.areaId,
        contentHash: row.contentHash ?? "",
        vector: parsePgVectorLiteral(row.vectorText)
      }));
    },

    async markResearchAreaEmbeddingsStale(areaId: string): Promise<number> {
      const res = await prisma.researchAreaEmbedding.updateMany({
        where: { areaId, status: EmbeddingStatus.READY },
        data: { status: EmbeddingStatus.STALE }
      });
      return res.count;
    },

    async invalidateResearchAreaEmbeddings(areaId: string): Promise<number> {
      const affected = await prisma.$executeRaw`
        UPDATE "research_area_embeddings"
        SET "status" = 'INELIGIBLE'::"EmbeddingStatus",
            "vector" = NULL,
            "updated_at" = NOW()
        WHERE "area_id" = ${areaId}
      `;
      return Number(affected);
    },

    /**
     * Internal exact pgvector cosine similarity retrieval using `<=>` cosine distance.
     * Enforces model identity/revision/version compatibility, READY status, and
     * current live public/verified eligibility.
     */
    async findNearestCompatibleEmbeddings(params: {
      queryVector: readonly number[];
      sourceType: EmbeddingSourceType;
      model: string;
      modelRevision: string;
      representationVersion: string;
      limit?: number;
      enforceCurrentEligibility?: boolean;
    }): Promise<VectorSimilarityHit[]> {
      const vectorLiteral = formatPgVectorLiteral(params.queryVector);
      const limit = Math.max(1, Math.min(params.limit ?? 10, 50));
      const enforceEligibility = params.enforceCurrentEligibility ?? true;

      if (params.sourceType === EmbeddingSourceType.PUBLICATION) {
        const rows = await prisma.$queryRaw<VectorSimilarityHit[]>`
          SELECT
            re."id" AS "embeddingId",
            re."source_type" AS "sourceType",
            re."staff_id" AS "staffId",
            re."publication_id" AS "publicationId",
            re."model",
            re."model_revision" AS "modelRevision",
            re."representation_version" AS "representationVersion",
            re."content_hash" AS "contentHash",
            (1 - (re."vector" <=> ${vectorLiteral}::vector(384)))::double precision AS "similarity"
          FROM "research_embeddings" re
          INNER JOIN "publications" p ON p."id" = re."publication_id"
          WHERE re."source_type" = 'PUBLICATION'::"EmbeddingSourceType"
            AND re."status" = 'READY'::"EmbeddingStatus"
            AND re."vector" IS NOT NULL
            AND re."model" = ${params.model}
            AND re."model_revision" = ${params.modelRevision}
            AND re."representation_version" = ${params.representationVersion}
            ${enforceEligibility ? Prisma.sql`AND p."status" = 'VERIFIED'::"PublicationStatus"` : Prisma.empty}
          ORDER BY re."vector" <=> ${vectorLiteral}::vector(384) ASC, re."id" ASC
          LIMIT ${limit}
        `;
        return rows;
      }

      const rows = await prisma.$queryRaw<VectorSimilarityHit[]>`
        SELECT
          re."id" AS "embeddingId",
          re."source_type" AS "sourceType",
          re."staff_id" AS "staffId",
          re."publication_id" AS "publicationId",
          re."model",
          re."model_revision" AS "modelRevision",
          re."representation_version" AS "representationVersion",
          re."content_hash" AS "contentHash",
          (1 - (re."vector" <=> ${vectorLiteral}::vector(384)))::double precision AS "similarity"
        FROM "research_embeddings" re
        INNER JOIN "academic_staff" s ON s."id" = re."staff_id"
        INNER JOIN "users" u ON u."id" = s."user_id"
        WHERE re."source_type" = ${params.sourceType}::"EmbeddingSourceType"
          AND re."status" = 'READY'::"EmbeddingStatus"
          AND re."vector" IS NOT NULL
          AND re."model" = ${params.model}
          AND re."model_revision" = ${params.modelRevision}
          AND re."representation_version" = ${params.representationVersion}
          ${
            enforceEligibility
              ? Prisma.sql`AND u."role" = 'STAFF'::"Role" AND u."status" = 'ACTIVE'::"UserStatus" AND s."is_profile_public" = true`
              : Prisma.empty
          }
        ORDER BY re."vector" <=> ${vectorLiteral}::vector(384) ASC, re."id" ASC
        LIMIT ${limit}
      `;
      return rows;
    },

    /**
     * Phase 15 filtered exact pgvector cosine similarity retrieval for public academic staff.
     *
     * Security & retrieval invariants:
     * - Applies live public eligibility (is_profile_public = TRUE, role = STAFF, status = ACTIVE)
     *   and ALL structured directory filters (faculty, department, rank, specialization,
     *   confirmed manual research interest, confirmed publication research area) BEFORE LIMIT.
     * - Enforces exact model, model_revision, representation_version, READY status, and
     *   minimum cosine similarity threshold in SQL before LIMIT.
     * - Requests `candidateLimit + 1` rows to detect candidate pool truncation truthfully.
     */
    async findNearestFilteredPublicStaffEmbeddings(params: {
      queryVector: readonly number[];
      sourceType: "ACADEMIC_PROFILE" | "STAFF_RESEARCH_EXPERTISE";
      model: string;
      modelRevision: string;
      representationVersion: string;
      minSimilarity: number;
      candidateLimit: number;
      filters?: {
        facultyId?: string;
        departmentId?: string;
        rank?: string;
        specialization?: string;
        researchArea?: string;
        publicationResearchAreaId?: string;
        excludeStaffId?: string;
        excludeDepartmentId?: string;
        excludeFacultyId?: string;
        excludeStaffIds?: readonly string[];
        onlyStaffIds?: readonly string[];
      };
    }): Promise<{
      hits: Array<{
        embeddingId: string;
        staffId: string;
        similarity: number;
        contentHash: string | null;
      }>;
      truncated: boolean;
    }> {
      const vectorLiteral = formatPgVectorLiteral(params.queryVector);
      const boundedLimit = Math.max(1, Math.min(params.candidateLimit, 200));
      const fetchLimit = boundedLimit + 1;
      const minSim = Number.isFinite(params.minSimilarity)
        ? Math.max(-1, Math.min(1, params.minSimilarity))
        : 0.25;
      const filters = params.filters ?? {};

      if (filters.onlyStaffIds && filters.onlyStaffIds.length === 0) {
        return { hits: [], truncated: false };
      }

      const conditions: Prisma.Sql[] = [
        Prisma.sql`re."source_type" = ${params.sourceType}::"EmbeddingSourceType"`,
        Prisma.sql`re."status" = 'READY'::"EmbeddingStatus"`,
        Prisma.sql`re."vector" IS NOT NULL`,
        Prisma.sql`re."model" = ${params.model}`,
        Prisma.sql`re."model_revision" = ${params.modelRevision}`,
        Prisma.sql`re."representation_version" = ${params.representationVersion}`,
        Prisma.sql`s."is_profile_public" = TRUE`,
        Prisma.sql`u."role" = 'STAFF'::"Role"`,
        Prisma.sql`u."status" = 'ACTIVE'::"UserStatus"`,
        Prisma.sql`(1 - (re."vector" <=> ${vectorLiteral}::vector(384))) >= ${minSim}`
      ];

      if (filters.excludeStaffId) {
        conditions.push(Prisma.sql`s."id" <> ${filters.excludeStaffId}`);
      }
      if (filters.excludeDepartmentId) {
        conditions.push(Prisma.sql`s."department_id" <> ${filters.excludeDepartmentId}`);
      }
      if (filters.excludeFacultyId) {
        conditions.push(Prisma.sql`d."faculty_id" <> ${filters.excludeFacultyId}`);
      }
      if (filters.excludeStaffIds && filters.excludeStaffIds.length > 0) {
        conditions.push(Prisma.sql`s."id" NOT IN (${Prisma.join(filters.excludeStaffIds)})`);
      }
      if (filters.onlyStaffIds && filters.onlyStaffIds.length > 0) {
        conditions.push(Prisma.sql`s."id" IN (${Prisma.join(filters.onlyStaffIds)})`);
      }
      if (filters.facultyId) {
        conditions.push(Prisma.sql`d."faculty_id" = ${filters.facultyId}`);
      }
      if (filters.departmentId) {
        conditions.push(Prisma.sql`s."department_id" = ${filters.departmentId}`);
      }
      if (filters.rank) {
        conditions.push(Prisma.sql`s."academic_rank" = ${filters.rank}`);
      }
      if (filters.specialization) {
        conditions.push(
          Prisma.sql`EXISTS (
            SELECT 1 FROM unnest(s."specializations") AS sp
            WHERE LOWER(sp) = LOWER(${filters.specialization})
          )`
        );
      }
      if (filters.researchArea) {
        conditions.push(
          Prisma.sql`EXISTS (
            SELECT 1
            FROM "staff_research_interests" sri
            JOIN "research_areas" ra ON ra."id" = sri."area_id"
            WHERE sri."staff_id" = s."id"
              AND sri."area_id" = ${filters.researchArea}
              AND sri."source" = 'MANUAL'::"ClassificationSource"
              AND sri."is_confirmed" = TRUE
              AND ra."is_active" = TRUE
          )`
        );
      }
      if (filters.publicationResearchAreaId) {
        conditions.push(
          Prisma.sql`EXISTS (
            SELECT 1
            FROM "publication_authors" pa
            JOIN "publications" pub ON pub."id" = pa."publication_id"
            JOIN "publication_research_areas" pra ON pra."publication_id" = pub."id"
            JOIN "research_areas" ra ON ra."id" = pra."area_id"
            WHERE pa."staff_id" = s."id"
              AND pub."status" = 'VERIFIED'::"PublicationStatus"
              AND pra."area_id" = ${filters.publicationResearchAreaId}
              AND pra."is_confirmed" = TRUE
              AND ra."is_active" = TRUE
          )`
        );
      }

      const whereSql = Prisma.join(conditions, " AND ");
      const rows = await prisma.$queryRaw<
        Array<{
          embeddingId: string;
          staffId: string;
          similarity: number;
          contentHash: string | null;
        }>
      >(Prisma.sql`
        SELECT
          re."id" AS "embeddingId",
          re."staff_id" AS "staffId",
          (1 - (re."vector" <=> ${vectorLiteral}::vector(384)))::double precision AS "similarity",
          re."content_hash" AS "contentHash"
        FROM "research_embeddings" re
        INNER JOIN "academic_staff" s ON s."id" = re."staff_id"
        INNER JOIN "users" u ON u."id" = s."user_id"
        INNER JOIN "departments" d ON d."id" = s."department_id"
        INNER JOIN "faculties" f ON f."id" = d."faculty_id"
        WHERE ${whereSql}
        ORDER BY re."vector" <=> ${vectorLiteral}::vector(384) ASC, s."id" ASC
        LIMIT ${fetchLimit}
      `);

      const truncated = rows.length > boundedLimit;
      return {
        hits: truncated ? rows.slice(0, boundedLimit) : rows,
        truncated
      };
    },

    /**
     * Phase 16: Retrieves a staff subject's latest compatible READY stored vectors
     * (ACADEMIC_PROFILE and STAFF_RESEARCH_EXPERTISE) directly from PostgreSQL pgvector
     * without requiring live Python inference, plus pending/stale representation status.
     */
    async getStaffReadyEmbeddingVectors(params: {
      staffId: string;
      model: string;
      modelRevision?: string;
      representationVersion: string;
    }): Promise<{
      profile: {
        embeddingId: string;
        model: string;
        modelRevision: string;
        representationVersion: string;
        contentHash: string | null;
        vector: number[];
      } | null;
      research: {
        embeddingId: string;
        model: string;
        modelRevision: string;
        representationVersion: string;
        contentHash: string | null;
        vector: number[];
      } | null;
      hasStaleOrPending: boolean;
    }> {
      const revisionFilter = params.modelRevision
        ? Prisma.sql`AND re."model_revision" = ${params.modelRevision}`
        : Prisma.empty;

      const [readyRows, pendingEmbeddingCount, pendingJobCount] = await Promise.all([
        prisma.$queryRaw<
          Array<{
            embeddingId: string;
            sourceType: EmbeddingSourceType;
            model: string;
            modelRevision: string;
            representationVersion: string;
            contentHash: string | null;
            vectorText: string;
          }>
        >(Prisma.sql`
          SELECT
            re."id" AS "embeddingId",
            re."source_type" AS "sourceType",
            re."model",
            re."model_revision" AS "modelRevision",
            re."representation_version" AS "representationVersion",
            re."content_hash" AS "contentHash",
            re."vector"::text AS "vectorText"
          FROM "research_embeddings" re
          WHERE re."staff_id" = ${params.staffId}
            AND re."source_type" IN (
              'ACADEMIC_PROFILE'::"EmbeddingSourceType",
              'STAFF_RESEARCH_EXPERTISE'::"EmbeddingSourceType"
            )
            AND re."status" = 'READY'::"EmbeddingStatus"
            AND re."vector" IS NOT NULL
            AND re."model" = ${params.model}
            AND re."representation_version" = ${params.representationVersion}
            ${revisionFilter}
          ORDER BY re."generated_at" DESC NULLS LAST, re."updated_at" DESC
        `),
        prisma.researchEmbedding.count({
          where: {
            staffId: params.staffId,
            sourceType: {
              in: [
                EmbeddingSourceType.ACADEMIC_PROFILE,
                EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE
              ]
            },
            status: { in: [EmbeddingStatus.PENDING, EmbeddingStatus.STALE] }
          }
        }),
        prisma.intelligenceJob.count({
          where: {
            sourceId: params.staffId,
            representationType: {
              in: [
                EmbeddingSourceType.ACADEMIC_PROFILE,
                EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE
              ]
            },
            status: { in: ["PENDING", "PROCESSING"] }
          }
        })
      ]);

      const profileRow = readyRows.find(
        (r) => r.sourceType === EmbeddingSourceType.ACADEMIC_PROFILE
      );
      const researchRow = readyRows.find(
        (r) => r.sourceType === EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE
      );

      return {
        profile: profileRow
          ? {
              embeddingId: profileRow.embeddingId,
              model: profileRow.model,
              modelRevision: profileRow.modelRevision,
              representationVersion: profileRow.representationVersion,
              contentHash: profileRow.contentHash,
              vector: parsePgVectorLiteral(profileRow.vectorText)
            }
          : null,
        research: researchRow
          ? {
              embeddingId: researchRow.embeddingId,
              model: researchRow.model,
              modelRevision: researchRow.modelRevision,
              representationVersion: researchRow.representationVersion,
              contentHash: researchRow.contentHash,
              vector: parsePgVectorLiteral(researchRow.vectorText)
            }
          : null,
        hasStaleOrPending: pendingEmbeddingCount > 0 || pendingJobCount > 0
      };
    },

    /**
     * Phase 16: Computes exact pgvector cosine similarity between a subject vector and
     * a specific set of eligible public candidate staff IDs without a minimum cutoff,
     * so available zero or low semantic signals are preserved in the weighted denominator.
     */
    async computeExactStaffVectorSimilarities(params: {
      queryVector: readonly number[];
      staffIds: readonly string[];
      sourceType: "ACADEMIC_PROFILE" | "STAFF_RESEARCH_EXPERTISE";
      model: string;
      modelRevision: string;
      representationVersion: string;
    }): Promise<Map<string, number>> {
      const result = new Map<string, number>();
      if (params.staffIds.length === 0) return result;
      const vectorLiteral = formatPgVectorLiteral(params.queryVector);
      const rows = await prisma.$queryRaw<Array<{ staffId: string; similarity: number }>>(
        Prisma.sql`
          SELECT
            re."staff_id" AS "staffId",
            (1 - (re."vector" <=> ${vectorLiteral}::vector(384)))::double precision AS "similarity"
          FROM "research_embeddings" re
          INNER JOIN "academic_staff" s ON s."id" = re."staff_id"
          INNER JOIN "users" u ON u."id" = s."user_id"
          WHERE re."source_type" = ${params.sourceType}::"EmbeddingSourceType"
            AND re."status" = 'READY'::"EmbeddingStatus"
            AND re."vector" IS NOT NULL
            AND re."model" = ${params.model}
            AND re."model_revision" = ${params.modelRevision}
            AND re."representation_version" = ${params.representationVersion}
            AND s."is_profile_public" = TRUE
            AND u."role" = 'STAFF'::"Role"
            AND u."status" = 'ACTIVE'::"UserStatus"
            AND re."staff_id" IN (${Prisma.join(params.staffIds)})
        `
      );
      for (const row of rows) {
        if (Number.isFinite(row.similarity)) {
          result.set(row.staffId, row.similarity);
        }
      }
      return result;
    }
  };
}

export type VectorRepository = ReturnType<typeof createVectorRepository>;
