import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  IntelligenceClientError,
  aggregateIntelligenceEmbeddings,
  classifyPublicationWithIntelligence,
  computeIntelligenceSimilarity,
  extractKeywordsWithIntelligence,
  generateIntelligenceEmbeddings,
  getIntelligenceModelInfo
} from "../src/integrations/intelligence.client";
import {
  buildAcademicProfileRepresentation,
  buildDeclaredResearchInterestsRepresentation,
  buildPublicationRepresentation,
  computeStaffResearchExpertiseContentHash
} from "../src/modules/intelligence/intelligence.representations";
import {
  buildResearchAreaRepresentation,
  computeTaxonomyVersion
} from "../src/modules/intelligence/taxonomy.representations";
import type { AcademicProfileEmbeddingSource } from "../src/modules/intelligence/intelligence.types";
import {
  computeCosineSimilarity,
  formatPgVectorLiteral,
  parsePgVectorLiteral,
  validateVectorArray
} from "../src/modules/intelligence/vector.repository";

function makeUnitVector(dim: number, index: number): number[] {
  const vec = new Array<number>(dim).fill(0);
  vec[index % dim] = 1;
  return vec;
}

function makeSampleProfile(
  overrides: Partial<AcademicProfileEmbeddingSource> = {}
): AcademicProfileEmbeddingSource {
  return {
    staffId: "staff-1",
    biography: "Academic staff specializing in secure distributed software systems.",
    specializations: ["Cybersecurity", "Software Engineering"],
    teachingInterests: ["Secure Software Design", "Distributed Systems"],
    qualifications: [
      {
        degree: "PhD",
        fieldOfStudy: "Computer Science",
        institution: "University of Lagos",
        year: 2019,
        description: null
      },
      {
        degree: "MSc",
        fieldOfStudy: "Software Engineering",
        institution: "University of Ibadan",
        year: 2015,
        description: null
      }
    ],
    coursesTaught: [
      { title: "Software Architecture", code: "CSC401", level: "Undergraduate", description: null }
    ],
    experiences: [
      {
        role: "Senior Lecturer",
        institution: "ASPRAS University",
        category: "ACADEMIC",
        startYear: 2020,
        endYear: null,
        isCurrent: true,
        description: null
      }
    ],
    achievements: [],
    declaredResearchInterests: [
      { areaId: "area-1", name: "Cybersecurity", slug: "cybersecurity", description: null }
    ],
    ...overrides
  };
}

describe("Phase 13 Unit: Canonical representations & SHA-256 content hashing", () => {
  it("produces identical hashes regardless of input relation ordering and detects relevant mutations", () => {
    const base = buildAcademicProfileRepresentation(makeSampleProfile());
    const reordered = buildAcademicProfileRepresentation(
      makeSampleProfile({
        specializations: ["Software Engineering", "Cybersecurity", "cybersecurity"],
        qualifications: [...makeSampleProfile().qualifications].reverse()
      })
    );
    assert.equal(base.sufficient, true);
    assert.equal(base.contentHash, reordered.contentHash);
    assert.equal(base.text, reordered.text);

    // Changing bio, specialization, qualification, teaching, or interests changes hash
    assert.notEqual(
      buildAcademicProfileRepresentation(makeSampleProfile({ biography: "Updated bio text." }))
        .contentHash,
      base.contentHash
    );
    assert.notEqual(
      buildAcademicProfileRepresentation(
        makeSampleProfile({ specializations: ["Distributed Computing"] })
      ).contentHash,
      base.contentHash
    );
    assert.notEqual(
      buildAcademicProfileRepresentation(makeSampleProfile({ teachingInterests: ["Algorithms"] }))
        .contentHash,
      base.contentHash
    );

    // Empty / insufficient profile produces sufficient=false (no fabricated text)
    const empty = buildAcademicProfileRepresentation(
      makeSampleProfile({
        biography: null,
        specializations: [],
        teachingInterests: [],
        qualifications: [],
        coursesTaught: [],
        experiences: [],
        achievements: [],
        declaredResearchInterests: []
      })
    );
    assert.equal(empty.sufficient, false);
  });

  it("serializes verified publication and research expertise hashes deterministically", () => {
    const pubA = buildPublicationRepresentation({
      publicationId: "pub-1",
      title: "Secure Mobile Banking",
      abstract: "A comprehensive study of mobile application security patterns.",
      keywords: ["Security", "Mobile", "mobile"]
    });
    const pubB = buildPublicationRepresentation({
      publicationId: "pub-1",
      title: "  Secure   Mobile Banking ",
      abstract: "A comprehensive study of mobile application security patterns.",
      keywords: ["Mobile", "Security"]
    });
    assert.equal(pubA.sufficient, true);
    assert.equal(pubA.contentHash, pubB.contentHash);
    assert.equal(pubA.contextPrefix, "Title: Secure Mobile Banking");

    const decl = buildDeclaredResearchInterestsRepresentation([
      { areaId: "a2", name: "Public Health", slug: "public-health", description: "Epidemiology" },
      { areaId: "a1", name: "Biostatistics", slug: "biostatistics", description: null }
    ]);
    assert.equal(decl.sufficient, true);

    const h1 = computeStaffResearchExpertiseContentHash({
      model: "sentence-transformers/all-MiniLM-L6-v2",
      modelRevision: "rev-1",
      verifiedPublicationInputs: [
        { publicationId: "p2", contentHash: "h2" },
        { publicationId: "p1", contentHash: "h1" }
      ],
      declaredInterestsHash: decl.contentHash
    });
    const h2 = computeStaffResearchExpertiseContentHash({
      model: "sentence-transformers/all-MiniLM-L6-v2",
      modelRevision: "rev-1",
      verifiedPublicationInputs: [
        { publicationId: "p1", contentHash: "h1" },
        { publicationId: "p2", contentHash: "h2" }
      ],
      declaredInterestsHash: decl.contentHash
    });
    const hDiffRev = computeStaffResearchExpertiseContentHash({
      model: "sentence-transformers/all-MiniLM-L6-v2",
      modelRevision: "rev-2",
      verifiedPublicationInputs: [
        { publicationId: "p1", contentHash: "h1" },
        { publicationId: "p2", contentHash: "h2" }
      ],
      declaredInterestsHash: decl.contentHash
    });
    assert.equal(h1, h2);
    assert.notEqual(h1, hDiffRev);
  });

  it("validates vectors, formats/parses pgvector literals, and computes cosine similarity", () => {
    const v1 = makeUnitVector(384, 0);
    const v2 = makeUnitVector(384, 1);
    assert.equal(validateVectorArray(v1, 384).length, 384);
    const parsed = parsePgVectorLiteral(formatPgVectorLiteral(v1, 384));
    assert.equal(parsed.length, 384);
    assert.equal(Math.abs(computeCosineSimilarity(v1, parsed) - 1) < 1e-6, true);
    assert.equal(Math.abs(computeCosineSimilarity(v1, v2)) < 1e-6, true);

    assert.throws(() => validateVectorArray([1, 2, 3], 384));
    assert.throws(() => validateVectorArray(new Array(384).fill(0), 384));
  });
});

describe("Phase 13 Unit: Express Intelligence Client security & validation", () => {
  it("sends X-Internal-Secret, validates model/dimension/norm, and rejects mismatches", async () => {
    let seenSecret: string | null = null;
    const unit384 = makeUnitVector(384, 3);

    const res = await generateIntelligenceEmbeddings(
      { requestId: "req-1", items: [{ id: "item-1", text: "Distributed systems research" }] },
      {
        baseUrl: "http://127.0.0.1:8000",
        internalSecret: "local-test-secret-value-1234",
        expectedModelId: "sentence-transformers/all-MiniLM-L6-v2",
        expectedModelRevision: "1110a243fdf4706b3f48f1d95db1a4f5529b4d41",
        fetchImpl: async (_input, init) => {
          const headers = init?.headers as Record<string, string>;
          seenSecret = headers["X-Internal-Secret"] ?? null;
          return new Response(
            JSON.stringify({
              model: {
                id: "sentence-transformers/all-MiniLM-L6-v2",
                revision: "1110a243fdf4706b3f48f1d95db1a4f5529b4d41",
                dimension: 384,
                maxSeqLength: 256,
                preprocessingVersion: "v1",
                representationVersion: "v1",
                normalized: true,
                device: "cpu"
              },
              items: [{ id: "item-1", embedding: unit384, chunkCount: 1, tokenCount: 5 }]
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
      }
    );

    assert.equal(seenSecret, "local-test-secret-value-1234");
    assert.equal(res.items[0]!.embedding.length, 384);

    // Rejects mismatched model revision
    await assert.rejects(
      () =>
        getIntelligenceModelInfo({
          internalSecret: "local-test-secret-value-1234",
          expectedModelId: "sentence-transformers/all-MiniLM-L6-v2",
          expectedModelRevision: "expected-rev",
          fetchImpl: async () =>
            new Response(
              JSON.stringify({
                id: "sentence-transformers/all-MiniLM-L6-v2",
                revision: "different-rev",
                dimension: 384,
                maxSeqLength: 256,
                normalized: true,
                preprocessingVersion: "v1",
                representationVersion: "v1",
                device: "cpu",
                packageVersions: {}
              }),
              { status: 200 }
            )
        }),
      (err: unknown) => err instanceof IntelligenceClientError && err.kind === "INCOMPATIBLE_MODEL"
    );

    // Rejects unnormalized vector
    await assert.rejects(
      () =>
        aggregateIntelligenceEmbeddings(
          {
            modelId: "sentence-transformers/all-MiniLM-L6-v2",
            modelRevision: "rev-1",
            vectors: [unit384]
          },
          {
            internalSecret: "local-test-secret-value-1234",
            expectedModelId: "sentence-transformers/all-MiniLM-L6-v2",
            fetchImpl: async () =>
              new Response(
                JSON.stringify({
                  modelId: "sentence-transformers/all-MiniLM-L6-v2",
                  modelRevision: "rev-1",
                  dimension: 384,
                  normalized: true,
                  vectorCount: 1,
                  embedding: new Array(384).fill(5)
                }),
                { status: 200 }
              )
          }
        ),
      (err: unknown) => err instanceof IntelligenceClientError && err.kind === "INVALID_RESPONSE"
    );

    // Maps 401 -> UNAUTHORIZED (non-retryable) and 503 MODEL_NOT_READY -> retryable
    await assert.rejects(
      () =>
        computeIntelligenceSimilarity(
          { pairs: [{ id: "p1", vectorA: [1, 0], vectorB: [1, 0] }] },
          {
            internalSecret: "wrong",
            fetchImpl: async () =>
              new Response(
                JSON.stringify({ error: { code: "INVALID_INTERNAL_CREDENTIALS" } }),
                { status: 401 }
              )
          }
        ),
      (err: unknown) =>
        err instanceof IntelligenceClientError && err.kind === "UNAUTHORIZED" && !err.retryable
    );

    await assert.rejects(
      () =>
        generateIntelligenceEmbeddings(
          { items: [{ id: "i1", text: "Hello" }] },
          {
            internalSecret: "local-test-secret-value-1234",
            fetchImpl: async () =>
              new Response(JSON.stringify({ error: { code: "MODEL_NOT_READY" } }), { status: 503 })
          }
        ),
      (err: unknown) =>
        err instanceof IntelligenceClientError && err.kind === "MODEL_NOT_READY" && err.retryable
    );
  });

  it("validates Phase 14 taxonomy versioning and rejects unexpected classification areaIds", async () => {
    const a1 = {
      id: "area-1",
      name: "Cybersecurity",
      slug: "cybersecurity",
      description: "Protection of digital systems, networks, and applications against cyber threats.",
      aliases: ["Network Security", "cryptography", "Cryptography"]
    };
    const a2 = {
      id: "area-2",
      name: "Short",
      slug: "short",
      description: "Too short",
      aliases: []
    };
    const rep1 = buildResearchAreaRepresentation(a1);
    const rep2 = buildResearchAreaRepresentation(a2);
    assert.equal(rep1.sufficient, true);
    assert.equal(rep2.sufficient, false);

    const v1 = computeTaxonomyVersion([a1]);
    const v2 = computeTaxonomyVersion([{ ...a1, aliases: ["Network Security", "Threat Detection"] }]);
    assert.notEqual(v1, v2);

    const vec = makeUnitVector(384, 1);
    // Rejects areaId that was not supplied in eligible candidate list
    await assert.rejects(
      () =>
        classifyPublicationWithIntelligence(
          {
            modelId: "sentence-transformers/all-MiniLM-L6-v2",
            modelRevision: "rev-1",
            taxonomyVersion: v1,
            publicationVector: vec,
            categories: [{ areaId: "area-1", vector: vec }]
          },
          {
            internalSecret: "local-test-secret-value-1234",
            fetchImpl: async () =>
              new Response(
                JSON.stringify({
                  status: "MATCHED",
                  modelId: "sentence-transformers/all-MiniLM-L6-v2",
                  modelRevision: "rev-1",
                  taxonomyVersion: v1,
                  methodologyVersion: "embedding-cosine-multilabel-v1",
                  threshold: 0.35,
                  maxLabels: 3,
                  evaluatedCategoryCount: 1,
                  suggestions: [{ areaId: "unsolicited-area", similarityScore: 0.8, rank: 1 }]
                }),
                { status: 200 }
              )
          }
        ),
      (err: unknown) => err instanceof IntelligenceClientError && err.kind === "INVALID_RESPONSE"
    );

    // Accepts valid keyword extraction payload
    const kwRes = await extractKeywordsWithIntelligence(
      {
        title: "Mobile Banking Security",
        abstract: "Cryptographic protection for mobile financial transactions.",
        modelId: "sentence-transformers/all-MiniLM-L6-v2",
        modelRevision: "rev-1"
      },
      {
        internalSecret: "local-test-secret-value-1234",
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              status: "EXTRACTED",
              modelId: "sentence-transformers/all-MiniLM-L6-v2",
              modelRevision: "rev-1",
              methodologyVersion: "keybert-mmr-v1",
              useMmr: true,
              mmrLambda: 0.7,
              candidateCount: 12,
              keywords: [
                {
                  phrase: "Mobile Banking Security",
                  normalizedPhrase: "mobile banking security",
                  relevanceScore: 0.72,
                  rank: 1
                }
              ]
            }),
            { status: 200 }
          )
      }
    );
    assert.equal(kwRes.keywords.length, 1);
  });
});
