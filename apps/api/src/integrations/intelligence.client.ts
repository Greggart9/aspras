import { z } from "zod";
import { env } from "../config/env";
import {
  INTELLIGENCE_EMBEDDING_DIMENSION,
  INTELLIGENCE_PREPROCESSING_VERSION,
  INTELLIGENCE_REPRESENTATION_VERSION
} from "../modules/intelligence/intelligence.constants";
import { validateVectorArray } from "../modules/intelligence/vector.repository";

const intelligenceHealthSchema = z.object({
  status: z.string().min(1),
  service: z.string().min(1),
  model_loaded: z.boolean()
});

const intelligenceReadySchema = z.object({
  status: z.enum(["ready", "not_ready"]),
  service: z.string().min(1),
  modelLoaded: z.boolean(),
  modelId: z.string().min(1),
  modelRevision: z.string().min(1).optional(),
  dimension: z.number().int().positive(),
  maxSeqLength: z.number().int().positive().optional(),
  device: z.string().min(1),
  preprocessingVersion: z.string().min(1),
  representationVersion: z.string().min(1),
  reason: z.string().optional()
});

const intelligenceModelInfoSchema = z.object({
  id: z.string().min(1),
  revision: z.string().min(1),
  dimension: z.number().int().positive(),
  maxSeqLength: z.number().int().positive(),
  normalized: z.boolean(),
  preprocessingVersion: z.string().min(1),
  representationVersion: z.string().min(1),
  device: z.string().min(1),
  packageVersions: z.record(z.string(), z.string())
});

const embeddingResponseSchema = z.object({
  model: z.object({
    id: z.string().min(1),
    revision: z.string().min(1),
    dimension: z.number().int().positive(),
    maxSeqLength: z.number().int().positive(),
    preprocessingVersion: z.string().min(1),
    representationVersion: z.string().min(1),
    normalized: z.boolean(),
    device: z.string().min(1)
  }),
  items: z.array(
    z.object({
      id: z.string().min(1),
      embedding: z.array(z.number()),
      chunkCount: z.number().int().positive(),
      tokenCount: z.number().int().positive()
    })
  )
});

const aggregateResponseSchema = z.object({
  modelId: z.string().min(1),
  modelRevision: z.string().min(1),
  dimension: z.number().int().positive(),
  normalized: z.boolean(),
  vectorCount: z.number().int().positive(),
  embedding: z.array(z.number())
});

const similarityResponseSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().min(1),
      similarity: z.number()
    })
  )
});

const classificationResponseSchema = z.object({
  status: z.enum(["MATCHED", "NO_MATCH"]),
  modelId: z.string().min(1),
  modelRevision: z.string().min(1),
  taxonomyVersion: z.string().min(1),
  methodologyVersion: z.string().min(1),
  threshold: z.number(),
  maxLabels: z.number().int().positive(),
  evaluatedCategoryCount: z.number().int().positive(),
  suggestions: z.array(
    z.object({
      areaId: z.string().min(1),
      similarityScore: z.number(),
      rank: z.number().int().positive()
    })
  )
});

const keywordExtractionResponseSchema = z.object({
  status: z.enum(["EXTRACTED", "NO_CANDIDATES"]),
  modelId: z.string().min(1),
  modelRevision: z.string().min(1),
  methodologyVersion: z.string().min(1),
  useMmr: z.boolean(),
  mmrLambda: z.number(),
  candidateCount: z.number().int().nonnegative(),
  keywords: z.array(
    z.object({
      phrase: z.string().min(1),
      normalizedPhrase: z.string().min(1),
      relevanceScore: z.number(),
      rank: z.number().int().positive()
    })
  )
});

export type IntelligenceHealthResponse = z.infer<typeof intelligenceHealthSchema>;
export type IntelligenceReadyResponse = z.infer<typeof intelligenceReadySchema>;
export type IntelligenceModelInfoResponse = z.infer<typeof intelligenceModelInfoSchema>;
export type IntelligenceEmbeddingResponse = z.infer<typeof embeddingResponseSchema>;
export type IntelligenceAggregateResponse = z.infer<typeof aggregateResponseSchema>;
export type IntelligenceSimilarityResponse = z.infer<typeof similarityResponseSchema>;
export type IntelligenceClassificationResponse = z.infer<typeof classificationResponseSchema>;
export type IntelligenceKeywordExtractionResponse = z.infer<
  typeof keywordExtractionResponseSchema
>;

export type IntelligenceErrorKind =
  | "TIMEOUT"
  | "UNREACHABLE"
  | "HTTP_ERROR"
  | "INVALID_RESPONSE"
  | "INCOMPATIBLE_MODEL"
  | "UNAUTHORIZED"
  | "MODEL_NOT_READY"
  | "INVALID_INPUT";

export class IntelligenceClientError extends Error {
  public readonly kind: IntelligenceErrorKind;
  public readonly statusCode?: number;
  public readonly remoteCode?: string;
  public readonly retryable: boolean;

  constructor(
    kind: IntelligenceErrorKind,
    message: string,
    statusCode?: number,
    remoteCode?: string
  ) {
    super(message);
    this.name = "IntelligenceClientError";
    this.kind = kind;
    this.statusCode = statusCode;
    this.remoteCode = remoteCode;
    this.retryable =
      kind === "TIMEOUT" ||
      kind === "UNREACHABLE" ||
      kind === "MODEL_NOT_READY" ||
      (kind === "HTTP_ERROR" && (statusCode === 502 || statusCode === 503 || statusCode === 504));
  }
}

export interface IntelligenceClientOptions {
  baseUrl?: string;
  timeoutMs?: number;
  internalSecret?: string;
  expectedModelId?: string;
  expectedModelRevision?: string;
  expectedDimension?: number;
  maxTransientRetries?: number;
  fetchImpl?: typeof fetch;
}

function assertNormalizedUnitVector(vector: readonly number[], expectedDimension: number): number[] {
  const validated = validateVectorArray(vector, expectedDimension);
  let sumSq = 0;
  for (const val of validated) {
    sumSq += val * val;
  }
  const norm = Math.sqrt(sumSq);
  if (Math.abs(norm - 1) > 0.02) {
    throw new IntelligenceClientError(
      "INVALID_RESPONSE",
      `Returned embedding is not unit-normalized (norm=${norm.toFixed(4)})`
    );
  }
  return validated;
}

function assertModelCompatibility(
  actual: {
    id: string;
    revision: string;
    dimension: number;
    normalized: boolean;
    preprocessingVersion?: string;
    representationVersion?: string;
  },
  options: IntelligenceClientOptions
): void {
  const expectedModelId = options.expectedModelId ?? env.INTELLIGENCE_MODEL_ID;
  const expectedRevision = options.expectedModelRevision ?? env.INTELLIGENCE_MODEL_REVISION;
  const expectedDim = options.expectedDimension ?? INTELLIGENCE_EMBEDDING_DIMENSION;

  if (actual.id !== expectedModelId) {
    throw new IntelligenceClientError(
      "INCOMPATIBLE_MODEL",
      `Intelligence model mismatch: expected '${expectedModelId}', received '${actual.id}'`
    );
  }
  if (expectedRevision && actual.revision !== expectedRevision) {
    throw new IntelligenceClientError(
      "INCOMPATIBLE_MODEL",
      `Intelligence model revision mismatch: expected '${expectedRevision}', received '${actual.revision}'`
    );
  }
  if (actual.dimension !== expectedDim) {
    throw new IntelligenceClientError(
      "INCOMPATIBLE_MODEL",
      `Intelligence embedding dimension mismatch: expected ${expectedDim}, received ${actual.dimension}`
    );
  }
  if (!actual.normalized) {
    throw new IntelligenceClientError(
      "INCOMPATIBLE_MODEL",
      "Intelligence service returned unnormalized embeddings"
    );
  }
  if (
    actual.preprocessingVersion &&
    actual.preprocessingVersion !== INTELLIGENCE_PREPROCESSING_VERSION
  ) {
    throw new IntelligenceClientError(
      "INCOMPATIBLE_MODEL",
      `Unsupported preprocessing version '${actual.preprocessingVersion}'`
    );
  }
  if (
    actual.representationVersion &&
    actual.representationVersion !== INTELLIGENCE_REPRESENTATION_VERSION
  ) {
    throw new IntelligenceClientError(
      "INCOMPATIBLE_MODEL",
      `Unsupported representation version '${actual.representationVersion}'`
    );
  }
}

async function performJsonRequest(
  path: string,
  init: {
    method: "GET" | "POST";
    body?: unknown;
    requireSecret: boolean;
  },
  options: IntelligenceClientOptions
): Promise<unknown> {
  const baseUrl = (options.baseUrl ?? env.INTELLIGENCE_URL).replace(/\/+$/, "");
  const timeoutMs =
    options.timeoutMs ??
    (init.requireSecret ? env.INTELLIGENCE_REQUEST_TIMEOUT_MS : env.INTELLIGENCE_TIMEOUT_MS);
  const fetchFn = options.fetchImpl ?? fetch;
  const secret = options.internalSecret ?? env.INTELLIGENCE_INTERNAL_SECRET;

  if (init.requireSecret && !secret) {
    throw new IntelligenceClientError(
      "UNAUTHORIZED",
      "INTELLIGENCE_INTERNAL_SECRET is not configured in Express"
    );
  }

  const headers: Record<string, string> = {
    Accept: "application/json"
  };
  if (init.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (init.requireSecret && secret) {
    headers["X-Internal-Secret"] = secret;
  }

  const maxRetries = Math.max(0, Math.min(options.maxTransientRetries ?? 0, 2));

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}${path}`, {
        method: init.method,
        headers,
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch (error) {
      const clientErr =
        error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")
          ? new IntelligenceClientError(
              "TIMEOUT",
              `Intelligence service request timed out after ${timeoutMs}ms`
            )
          : new IntelligenceClientError("UNREACHABLE", "Unable to reach intelligence service");

      if (attempt < maxRetries && clientErr.retryable) {
        continue;
      }
      throw clientErr;
    }

    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      if (response.ok) {
        throw new IntelligenceClientError(
          "INVALID_RESPONSE",
          "Intelligence service returned invalid JSON"
        );
      }
    }

    if (!response.ok) {
      const remoteCode =
        payload &&
        typeof payload === "object" &&
        "error" in payload &&
        payload.error &&
        typeof (payload.error as { code?: unknown }).code === "string"
          ? ((payload.error as { code: string }).code)
          : undefined;

      let err: IntelligenceClientError;
      if (response.status === 401 || response.status === 403) {
        err = new IntelligenceClientError(
          "UNAUTHORIZED",
          "Intelligence service rejected internal credentials",
          response.status,
          remoteCode
        );
      } else if (response.status === 503 && remoteCode === "MODEL_NOT_READY") {
        err = new IntelligenceClientError(
          "MODEL_NOT_READY",
          "Intelligence embedding model is not ready",
          response.status,
          remoteCode
        );
      } else if (response.status === 409 && remoteCode === "INCOMPATIBLE_MODEL_VERSION") {
        err = new IntelligenceClientError(
          "INCOMPATIBLE_MODEL",
          "Intelligence service rejected incompatible model version",
          response.status,
          remoteCode
        );
      } else if (response.status === 400 || response.status === 413) {
        err = new IntelligenceClientError(
          "INVALID_INPUT",
          `Intelligence service rejected input (${remoteCode ?? `HTTP ${response.status}`})`,
          response.status,
          remoteCode
        );
      } else {
        err = new IntelligenceClientError(
          "HTTP_ERROR",
          `Intelligence service responded with HTTP ${response.status}`,
          response.status,
          remoteCode
        );
      }

      if (attempt < maxRetries && err.retryable) {
        continue;
      }
      throw err;
    }

    return payload;
  }

  throw new IntelligenceClientError("UNREACHABLE", "Unable to reach intelligence service");
}

export async function intelligenceHealth(
  options: IntelligenceClientOptions = {}
): Promise<IntelligenceHealthResponse> {
  const payload = await performJsonRequest(
    "/health",
    { method: "GET", requireSecret: false },
    options
  );

  const parsed = intelligenceHealthSchema.safeParse(payload);
  if (!parsed.success) {
    throw new IntelligenceClientError(
      "INVALID_RESPONSE",
      "Intelligence service returned an unexpected health payload"
    );
  }
  if (parsed.data.status !== "ok") {
    throw new IntelligenceClientError(
      "INVALID_RESPONSE",
      "Intelligence service reported non-ok health status"
    );
  }
  return parsed.data;
}

export async function intelligenceReady(
  options: IntelligenceClientOptions = {}
): Promise<IntelligenceReadyResponse> {
  const payload = await performJsonRequest(
    "/ready",
    { method: "GET", requireSecret: false },
    options
  );
  const parsed = intelligenceReadySchema.safeParse(payload);
  if (!parsed.success) {
    throw new IntelligenceClientError(
      "INVALID_RESPONSE",
      "Intelligence service returned an unexpected readiness payload"
    );
  }
  return parsed.data;
}

export async function getIntelligenceModelInfo(
  options: IntelligenceClientOptions = {}
): Promise<IntelligenceModelInfoResponse> {
  const payload = await performJsonRequest(
    "/internal/v1/model/info",
    { method: "GET", requireSecret: true },
    options
  );
  const parsed = intelligenceModelInfoSchema.safeParse(payload);
  if (!parsed.success) {
    throw new IntelligenceClientError(
      "INVALID_RESPONSE",
      "Intelligence service returned an invalid model info payload"
    );
  }
  assertModelCompatibility(parsed.data, options);
  return parsed.data;
}

export async function generateIntelligenceEmbeddings(
  request: {
    requestId?: string;
    items: Array<{ id: string; text: string; contextPrefix?: string | null }>;
  },
  options: IntelligenceClientOptions = {}
): Promise<IntelligenceEmbeddingResponse> {
  const payload = await performJsonRequest(
    "/internal/v1/embeddings",
    {
      method: "POST",
      requireSecret: true,
      body: {
        ...(request.requestId ? { requestId: request.requestId } : {}),
        items: request.items.map((item) => ({
          id: item.id,
          text: item.text,
          ...(item.contextPrefix ? { contextPrefix: item.contextPrefix } : {})
        }))
      }
    },
    options
  );

  const parsed = embeddingResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new IntelligenceClientError(
      "INVALID_RESPONSE",
      "Intelligence service returned an invalid embedding response"
    );
  }

  assertModelCompatibility(parsed.data.model, options);

  if (parsed.data.items.length !== request.items.length) {
    throw new IntelligenceClientError(
      "INVALID_RESPONSE",
      `Expected ${request.items.length} embeddings, received ${parsed.data.items.length}`
    );
  }

  const expectedIds = new Set(request.items.map((i) => i.id));
  for (const item of parsed.data.items) {
    if (!expectedIds.has(item.id)) {
      throw new IntelligenceClientError(
        "INVALID_RESPONSE",
        `Unexpected item identifier '${item.id}' in embedding response`
      );
    }
    try {
      assertNormalizedUnitVector(item.embedding, parsed.data.model.dimension);
    } catch (error) {
      if (error instanceof IntelligenceClientError) throw error;
      throw new IntelligenceClientError(
        "INVALID_RESPONSE",
        error instanceof Error ? error.message : "Invalid embedding vector"
      );
    }
  }

  return parsed.data;
}

export async function aggregateIntelligenceEmbeddings(
  request: {
    requestId?: string;
    modelId: string;
    modelRevision: string;
    vectors: number[][];
    weights?: number[];
  },
  options: IntelligenceClientOptions = {}
): Promise<IntelligenceAggregateResponse> {
  const payload = await performJsonRequest(
    "/internal/v1/embeddings/aggregate",
    {
      method: "POST",
      requireSecret: true,
      body: request
    },
    options
  );

  const parsed = aggregateResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new IntelligenceClientError(
      "INVALID_RESPONSE",
      "Intelligence service returned an invalid aggregation response"
    );
  }

  assertModelCompatibility(
    {
      id: parsed.data.modelId,
      revision: parsed.data.modelRevision,
      dimension: parsed.data.dimension,
      normalized: parsed.data.normalized
    },
    options
  );
  assertNormalizedUnitVector(parsed.data.embedding, parsed.data.dimension);
  return parsed.data;
}

export async function computeIntelligenceSimilarity(
  request: {
    requestId?: string;
    pairs: Array<{ id: string; vectorA: number[]; vectorB: number[] }>;
  },
  options: IntelligenceClientOptions = {}
): Promise<IntelligenceSimilarityResponse> {
  const payload = await performJsonRequest(
    "/internal/v1/similarity",
    {
      method: "POST",
      requireSecret: true,
      body: request
    },
    options
  );

  const parsed = similarityResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new IntelligenceClientError(
      "INVALID_RESPONSE",
      "Intelligence service returned an invalid similarity response"
    );
  }
  for (const item of parsed.data.items) {
    if (!Number.isFinite(item.similarity) || item.similarity < -1.0001 || item.similarity > 1.0001) {
      throw new IntelligenceClientError(
        "INVALID_RESPONSE",
        "Intelligence service returned out-of-range similarity score"
      );
    }
  }
  return parsed.data;
}

export async function classifyPublicationWithIntelligence(
  request: {
    requestId?: string;
    modelId: string;
    modelRevision: string;
    taxonomyVersion: string;
    publicationVector: number[];
    categories: Array<{ areaId: string; vector: number[] }>;
    threshold?: number;
    maxLabels?: number;
  },
  options: IntelligenceClientOptions = {}
): Promise<IntelligenceClassificationResponse> {
  const payload = await performJsonRequest(
    "/internal/v1/classification",
    {
      method: "POST",
      requireSecret: true,
      body: request
    },
    options
  );

  const parsed = classificationResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new IntelligenceClientError(
      "INVALID_RESPONSE",
      "Intelligence service returned an invalid classification response"
    );
  }

  if (
    parsed.data.modelId !== request.modelId ||
    parsed.data.modelRevision !== request.modelRevision
  ) {
    throw new IntelligenceClientError(
      "INCOMPATIBLE_MODEL",
      "Classification response model identity/revision does not match request"
    );
  }
  if (parsed.data.taxonomyVersion !== request.taxonomyVersion) {
    throw new IntelligenceClientError(
      "INVALID_RESPONSE",
      "Classification response taxonomy version does not match request"
    );
  }

  const eligibleAreaIds = new Set(request.categories.map((c) => c.areaId));
  for (const sugg of parsed.data.suggestions) {
    if (!eligibleAreaIds.has(sugg.areaId)) {
      throw new IntelligenceClientError(
        "INVALID_RESPONSE",
        `Classification response referenced unexpected research area '${sugg.areaId}'`
      );
    }
    if (
      !Number.isFinite(sugg.similarityScore) ||
      sugg.similarityScore < -1.0001 ||
      sugg.similarityScore > 1.0001
    ) {
      throw new IntelligenceClientError(
        "INVALID_RESPONSE",
        "Classification response returned out-of-range similarity score"
      );
    }
  }

  return parsed.data;
}

export async function extractKeywordsWithIntelligence(
  request: {
    requestId?: string;
    title: string;
    abstract: string;
    modelId?: string;
    modelRevision?: string;
    publicationVector?: number[];
    maxKeywords?: number;
    maxCandidates?: number;
    useMmr?: boolean;
    mmrLambda?: number;
  },
  options: IntelligenceClientOptions = {}
): Promise<IntelligenceKeywordExtractionResponse> {
  const payload = await performJsonRequest(
    "/internal/v1/keywords/extract",
    {
      method: "POST",
      requireSecret: true,
      body: request
    },
    options
  );

  const parsed = keywordExtractionResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new IntelligenceClientError(
      "INVALID_RESPONSE",
      "Intelligence service returned an invalid keyword extraction response"
    );
  }

  if (request.modelId && parsed.data.modelId !== request.modelId) {
    throw new IntelligenceClientError(
      "INCOMPATIBLE_MODEL",
      "Keyword extraction model identity mismatch"
    );
  }
  if (request.modelRevision && parsed.data.modelRevision !== request.modelRevision) {
    throw new IntelligenceClientError(
      "INCOMPATIBLE_MODEL",
      "Keyword extraction model revision mismatch"
    );
  }

  for (const kw of parsed.data.keywords) {
    if (
      !Number.isFinite(kw.relevanceScore) ||
      kw.relevanceScore < -1.0001 ||
      kw.relevanceScore > 1.0001
    ) {
      throw new IntelligenceClientError(
        "INVALID_RESPONSE",
        "Keyword extraction returned out-of-range relevance score"
      );
    }
  }

  return parsed.data;
}

export interface IntelligenceClient {
  health: typeof intelligenceHealth;
  ready: typeof intelligenceReady;
  getModelInfo: typeof getIntelligenceModelInfo;
  generateEmbeddings: typeof generateIntelligenceEmbeddings;
  aggregateEmbeddings: typeof aggregateIntelligenceEmbeddings;
  computeSimilarity: typeof computeIntelligenceSimilarity;
  classifyPublication: typeof classifyPublicationWithIntelligence;
  extractKeywords: typeof extractKeywordsWithIntelligence;
}

export function createIntelligenceClient(
  defaultOptions: IntelligenceClientOptions = {}
): IntelligenceClient {
  return {
    health: (opts) => intelligenceHealth({ ...defaultOptions, ...opts }),
    ready: (opts) => intelligenceReady({ ...defaultOptions, ...opts }),
    getModelInfo: (opts) => getIntelligenceModelInfo({ ...defaultOptions, ...opts }),
    generateEmbeddings: (req, opts) =>
      generateIntelligenceEmbeddings(req, { ...defaultOptions, ...opts }),
    aggregateEmbeddings: (req, opts) =>
      aggregateIntelligenceEmbeddings(req, { ...defaultOptions, ...opts }),
    computeSimilarity: (req, opts) =>
      computeIntelligenceSimilarity(req, { ...defaultOptions, ...opts }),
    classifyPublication: (req, opts) =>
      classifyPublicationWithIntelligence(req, { ...defaultOptions, ...opts }),
    extractKeywords: (req, opts) =>
      extractKeywordsWithIntelligence(req, { ...defaultOptions, ...opts })
  };
}
