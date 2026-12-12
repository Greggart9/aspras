import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";
import { createApp } from "../src/app";
import {
  IntelligenceClientError,
  type IntelligenceClient
} from "../src/integrations/intelligence.client";
import type { VectorRepository } from "../src/modules/intelligence/vector.repository";
import type {
  PublicAcademicStaffRow,
  PublicRepository,
  PublicStaffSearchHydrationRow
} from "../src/modules/public/public.types";
import {
  fuseHybridStaffCandidates,
  isExactStaffNameMatch,
  normalizeQueryForExactNameCheck,
  preprocessInteractiveSearchQuery
} from "../src/modules/search/hybrid-ranking";
import { buildStaffMatchEvidence } from "../src/modules/search/match-explanation.service";
import { HYBRID_SEARCH_CHANNEL_WEIGHTS } from "../src/modules/search/search-configuration";

const ORIGIN = "http://localhost:3000";

function makeUnitVector(seedIndex: number): number[] {
  const vec = new Array<number>(384).fill(0);
  vec[seedIndex % 384] = 1;
  return vec;
}

describe("Phase 15 Unit: Hybrid RRF ranking, exact-name priority, cold-start, and match evidence", () => {
  it("computes Weighted RRF accurately, deduplicates candidates, and breaks ties deterministically", () => {
    const config = {
      rrfK: 60,
      weights: HYBRID_SEARCH_CHANNEL_WEIGHTS
    };

    const fused = fuseHybridStaffCandidates({
      conventionalHits: [
        { staffId: "s-both", rank: 2, score: 300, isExactName: false, firstName: "A", lastName: "B" },
        { staffId: "s-conv-only", rank: 1, score: 400, isExactName: false, firstName: "C", lastName: "D" }
      ],
      profileSemanticHits: [
        { staffId: "s-cold-start", rank: 1, similarity: 0.78 },
        { staffId: "s-both", rank: 2, similarity: 0.65 },
        // Duplicate in same channel should be deduplicated keeping best rank
        { staffId: "s-both", rank: 5, similarity: 0.40 }
      ],
      researchSemanticHits: [{ staffId: "s-both", rank: 1, similarity: 0.72 }],
      config
    });

    // Unique candidates only
    assert.equal(fused.length, 3);
    assert.equal(new Set(fused.map((c) => c.staffId)).size, 3);

    // s-both appears in all 3 channels: 0.50/62 + 0.25/61 + 0.25/62
    const expectedBoth = 0.5 / 62 + 0.25 / 61 + 0.25 / 62;
    // s-cold-start appears in profile only: 0.50/61 (beats s-conv-only 0.25/61!)
    const expectedCold = 0.5 / 61;
    const expectedConv = 0.25 / 61;

    assert.equal(fused[0]?.staffId, "s-both");
    assert.ok(Math.abs(fused[0]!.rrfScore - expectedBoth) < 1e-12);
    assert.equal(fused[1]?.staffId, "s-cold-start");
    assert.ok(Math.abs(fused[1]!.rrfScore - expectedCold) < 1e-12);
    assert.equal(fused[1]?.researchSemanticRank, null);
    assert.equal(fused[2]?.staffId, "s-conv-only");
    assert.ok(Math.abs(fused[2]!.rrfScore - expectedConv) < 1e-12);
  });

  it("places exact normalized full-name matches in priority tier 0 ahead of ordinary semantic hits", () => {
    const q = normalizeQueryForExactNameCheck("  Dr.  Amina   Bello ");
    assert.equal(
      isExactStaffNameMatch(
        { academicTitle: "Dr.", firstName: "Amina", middleName: null, lastName: "Bello" },
        q
      ),
      true
    );
    assert.equal(
      isExactStaffNameMatch(
        { academicTitle: "Prof.", firstName: "Other", middleName: null, lastName: "Person" },
        q
      ),
      false
    );

    const fused = fuseHybridStaffCandidates({
      conventionalHits: [
        { staffId: "s-exact", rank: 1, score: 1000, isExactName: true, firstName: "Amina", lastName: "Bello" }
      ],
      profileSemanticHits: [{ staffId: "s-semantic-top", rank: 1, similarity: 0.91 }],
      researchSemanticHits: [{ staffId: "s-semantic-top", rank: 1, similarity: 0.89 }],
      config: { rrfK: 60, weights: HYBRID_SEARCH_CHANNEL_WEIGHTS }
    });

    assert.equal(fused[0]?.staffId, "s-exact");
    assert.equal(fused[0]?.priorityTier, 0);
    assert.equal(fused[1]?.staffId, "s-semantic-top");
    assert.equal(fused[1]?.priorityTier, 1);
    // Even though semantic-top has higher raw RRF score, exact full-name priority stays #1
    assert.ok(fused[1]!.rrfScore > fused[0]!.rrfScore);
  });

  it("preprocesses natural-language queries deterministically without stripping natural-language phrasing", () => {
    const cleaned = preprocessInteractiveSearchQuery("  who\u200B teaches\t\npower   systems?\x00 ");
    assert.equal(cleaned, "who teaches power systems?");
  });

  it("builds strictly evidence-grounded, privacy-safe match explanations without fabricating claims", () => {
    // 1. Cold-start staff with zero publications
    const coldEvidence = buildStaffMatchEvidence({
      query: "who teaches undergraduate thermodynamics and fluid mechanics",
      source: {
        displayName: "Dr. Ibrahim Musa",
        departmentName: "Mechanical Engineering",
        facultyName: "Faculty of Engineering",
        specializations: ["Applied Thermodynamics", "Fluid Mechanics"],
        teachingInterests: ["Engineering Thermodynamics"],
        qualifications: [
          { degree: "PhD", fieldOfStudy: "Thermofluids Engineering", institution: "Example Uni" }
        ],
        coursesTaught: [{ code: "MEE 204", title: "Engineering Thermodynamics I" }],
        experiences: [{ role: "Thermal Systems Engineer", institution: "Cooling Assoc." }],
        declaredResearchInterests: [],
        verifiedPublications: []
      },
      signals: {
        exactNameMatch: false,
        conventionalMatched: false,
        profileSemanticMatched: true,
        researchSemanticMatched: false
      }
    });

    assert.ok(coldEvidence.some((e) => e.kind === "SPECIALIZATION"));
    assert.ok(coldEvidence.some((e) => e.kind === "TEACHING"));
    // Must NEVER claim verified publication or research evidence for cold-start zero-pub staff
    assert.equal(
      coldEvidence.some(
        (e) =>
          e.kind === "VERIFIED_PUBLICATION" ||
          e.kind === "CONFIRMED_RESEARCH_AREA" ||
          e.kind === "RESEARCH_EXPERTISE_SEMANTIC_MATCH"
      ),
      false
    );

    // 2. Staff with confirmed Phase 14 research area & extracted keywords on verified publication
    const researchEvidence = buildStaffMatchEvidence({
      query: "radiology pneumonia screening neural networks",
      source: {
        displayName: "Dr. Folake Ogunleye",
        departmentName: "Computer Science",
        facultyName: "Faculty of Computing",
        specializations: ["Computer Vision"],
        teachingInterests: [],
        qualifications: [],
        coursesTaught: [],
        experiences: [],
        declaredResearchInterests: [],
        verifiedPublications: [
          {
            title: "Transfer Learning for Automated Pneumonia Detection in Chest Radiographs",
            keywords: ["deep learning"],
            confirmedResearchAreas: ["Medical Imaging and Radiology"],
            confirmedExtractedKeywords: ["pneumonia screening"]
          }
        ]
      },
      signals: {
        exactNameMatch: false,
        conventionalMatched: false,
        profileSemanticMatched: true,
        researchSemanticMatched: true
      }
    });

    assert.ok(researchEvidence.some((e) => e.kind === "CONFIRMED_RESEARCH_AREA"));
    assert.ok(researchEvidence.some((e) => e.kind === "VERIFIED_PUBLICATION"));
    // Never leaks numeric similarity percentages
    for (const item of researchEvidence) {
      assert.equal(/%/.test(item.detail), false);
    }
  });
});

describe("Phase 15 HTTP Integration: Public intelligent search, fallback, validation, and rate limiting", () => {
  const staffRow: PublicAcademicStaffRow = {
    id: "50000000-0000-4000-8000-000000000001",
    academicTitle: "Dr.",
    firstName: "Amina",
    middleName: null,
    lastName: "Bello",
    academicRank: "Senior Lecturer",
    photoUrl: null,
    specializations: ["Cybersecurity", "Network Defense"],
    department: {
      id: "50000000-0000-4000-8000-000000000010",
      name: "Computer Science",
      code: "CSC",
      faculty: {
        id: "50000000-0000-4000-8000-000000000020",
        name: "Faculty of Computing",
        code: "FOC"
      }
    },
    qualifications: [
      { degree: "PhD", fieldOfStudy: "Information Security", institution: "Example Tech", year: 2019 }
    ],
    interests: [
      { area: { id: "50000000-0000-4000-8000-000000000030", name: "Cybersecurity", slug: "cybersecurity" } }
    ],
    verifiedPublicationCount: 0
  };

  const hydrationRow: PublicStaffSearchHydrationRow = {
    ...staffRow,
    teachingInterests: ["Network Security"],
    allQualifications: staffRow.qualifications,
    coursesTaught: [{ code: "CSC 412", title: "Network Security" }],
    experiences: [{ role: "Security Lead", institution: "Health Informatics Center" }],
    verifiedPublications: []
  };

  function makeStubPublicRepo(): PublicRepository {
    return {
      async getHomepageData() {
        throw new Error("not used");
      },
      async findPublicStaffPhotoKey() {
        return null;
      },
      async searchPublicStaffDirectory(params) {
        const matches = !params.q || params.q.toLowerCase().includes("cyber") || params.q.toLowerCase().includes("amina");
        return {
          items: matches ? [staffRow] : [],
          total: matches ? 1 : 0,
          totalPublicStaff: 1
        };
      },
      async checkPublicStaffSearchPreconditions() {
        return { totalPublicStaff: 1, orgCompatible: true };
      },
      async searchConventionalStaffCandidates(params) {
        if (params.q?.toLowerCase().includes("amina")) {
          return {
            candidates: [
              {
                staffId: staffRow.id,
                rank: 1,
                score: 1000,
                isExactName: true,
                firstName: staffRow.firstName,
                lastName: staffRow.lastName
              }
            ],
            totalExactMatches: 1,
            truncated: false
          };
        }
        return { candidates: [], totalExactMatches: 0, truncated: false };
      },
      async hydratePublicStaffForSearch(ids) {
        return ids.includes(staffRow.id) ? [hydrationRow] : [];
      },
      async getPublicStaffFilterOptions() {
        return {
          countScope: "overall_public_directory",
          faculties: [],
          ranks: [],
          specializations: [],
          researchAreas: []
        };
      },
      async findPublicStaffProfileById() {
        return null;
      },
      async listPublicStaffPublications() {
        return null;
      },
      async searchPublicPublicationsDirectory() {
        throw new Error("not used");
      },
      async getPublicPublicationFilterOptions() {
        throw new Error("not used");
      },
      async findPublicPublicationById() {
        return null;
      },
      async findRelatedPublicPublications() {
        return null;
      }
    };
  }

  it("handles mode validation, 300-char queries, empty-query bypass, intelligent search, fallback, and targeted rate limiting", async () => {
    let embedCalls = 0;
    let shouldFailWith: IntelligenceClientError | null = null;

    const stubIntelligenceClient = {
      async generateEmbeddings(req: { items: Array<{ id: string; text: string }> }) {
        embedCalls += 1;
        if (shouldFailWith) {
          throw shouldFailWith;
        }
        return {
          model: {
            id: "sentence-transformers/all-MiniLM-L6-v2",
            revision: "stub-unit-rev",
            dimension: 384,
            maxSeqLength: 256,
            preprocessingVersion: "v1",
            representationVersion: "v1",
            normalized: true,
            device: "cpu"
          },
          items: req.items.map((item) => ({
            id: item.id,
            embedding: makeUnitVector(1),
            chunkCount: 1,
            tokenCount: 5
          }))
        };
      }
    } as unknown as IntelligenceClient;

    const stubVectorRepo = {
      async findNearestFilteredPublicStaffEmbeddings(params: { sourceType: string }) {
        if (params.sourceType === "ACADEMIC_PROFILE") {
          return {
            hits: [
              {
                embeddingId: "emb-1",
                staffId: staffRow.id,
                similarity: 0.74,
                contentHash: "hash-1"
              }
            ],
            truncated: false
          };
        }
        return { hits: [], truncated: false };
      }
    } as unknown as VectorRepository;

    const app = createApp({
      enableRateLimit: false,
      routerDeps: {
        publicRepository: makeStubPublicRepo(),
        intelligenceClient: stubIntelligenceClient,
        vectorRepository: stubVectorRepo,
        publicSearchRateLimitOptions: {
          enabled: true,
          windowMs: 60_000,
          limit: 3
        }
      }
    });

    const server = app.listen(0);
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // 1. Reject invalid mode
      const badMode = await fetch(`${baseUrl}/api/v1/public/staff?mode=chatbot&q=hello`, {
        headers: { Origin: ORIGIN }
      });
      assert.equal(badMode.status, 400);

      // 2. Reject 301-char query, accept 300-char query
      const tooLong = await fetch(
        `${baseUrl}/api/v1/public/staff?mode=standard&q=${"a".repeat(301)}`,
        { headers: { Origin: ORIGIN } }
      );
      assert.equal(tooLong.status, 400);

      const maxOk = await fetch(
        `${baseUrl}/api/v1/public/staff?mode=standard&q=${"a".repeat(300)}`,
        { headers: { Origin: ORIGIN } }
      );
      assert.equal(maxOk.status, 200);
      assert.equal(embedCalls, 0);

      // 3. Empty query in intelligent mode NEVER invokes Python and is NEVER rate-limited
      for (let i = 0; i < 4; i += 1) {
        const emptyRes = await fetch(`${baseUrl}/api/v1/public/staff?mode=intelligent`, {
          headers: { Origin: ORIGIN }
        });
        assert.equal(emptyRes.status, 200);
        const body = (await emptyRes.json()) as {
          data: { search: { requestedMode: string; effectiveMode: string; fallbackUsed: boolean } };
        };
        assert.equal(body.data.search.requestedMode, "intelligent");
        assert.equal(body.data.search.effectiveMode, "standard");
        assert.equal(body.data.search.fallbackUsed, false);
      }
      assert.equal(embedCalls, 0);

      // 4. Intelligent search succeeds (call #1 of 3) and returns grounded matchEvidence + no-store
      const intelRes = await fetch(
        `${baseUrl}/api/v1/public/staff?mode=intelligent&q=${encodeURIComponent("hospital ransomware defense")}`,
        { headers: { Origin: ORIGIN } }
      );
      assert.equal(intelRes.status, 200);
      assert.equal(intelRes.headers.get("cache-control"), "no-store");
      assert.equal(embedCalls, 1);
      const intelBody = (await intelRes.json()) as {
        data: {
          items: Array<{ id: string; matchEvidence?: Array<{ kind: string }> }>;
          search: {
            requestedMode: string;
            effectiveMode: string;
            fallbackUsed: boolean;
            countType: string;
          };
        };
      };
      assert.equal(intelBody.data.search.effectiveMode, "intelligent");
      assert.equal(intelBody.data.search.fallbackUsed, false);
      assert.equal(intelBody.data.search.countType, "retrieved_candidates");
      assert.equal(intelBody.data.items.length, 1);
      assert.ok((intelBody.data.items[0]?.matchEvidence?.length ?? 0) > 0);

      // 5. Graceful fallback on timeout (call #2 of 3) -> 200 + standard results + ZERO fabricated matchEvidence
      shouldFailWith = new IntelligenceClientError("TIMEOUT", "timed out");
      const timeoutFallback = await fetch(
        `${baseUrl}/api/v1/public/staff?mode=intelligent&q=cybersecurity`,
        { headers: { Origin: ORIGIN } }
      );
      assert.equal(timeoutFallback.status, 200);
      const fbBody = (await timeoutFallback.json()) as {
        data: {
          items: Array<{ id: string; matchEvidence?: unknown[] }>;
          search: {
            requestedMode: string;
            effectiveMode: string;
            fallbackUsed: boolean;
            fallbackReason?: string;
            countType: string;
          };
        };
      };
      assert.equal(fbBody.data.search.requestedMode, "intelligent");
      assert.equal(fbBody.data.search.effectiveMode, "standard");
      assert.equal(fbBody.data.search.fallbackUsed, true);
      assert.equal(fbBody.data.search.fallbackReason, "INTELLIGENCE_TIMEOUT");
      assert.equal(fbBody.data.search.countType, "exact_matches");
      assert.equal(fbBody.data.items.length, 1);
      assert.equal(fbBody.data.items[0]?.matchEvidence, undefined);

      // 6. Graceful fallback on unreachable (call #3 of 3)
      shouldFailWith = new IntelligenceClientError("UNREACHABLE", "down");
      const downFallback = await fetch(
        `${baseUrl}/api/v1/public/staff?mode=intelligent&q=cybersecurity`,
        { headers: { Origin: ORIGIN } }
      );
      assert.equal(downFallback.status, 200);
      const downBody = (await downFallback.json()) as {
        data: { search: { fallbackReason?: string } };
      };
      assert.equal(downBody.data.search.fallbackReason, "INTELLIGENCE_UNAVAILABLE");

      // 7. Call #4 in window triggers dedicated intelligent search 429, while standard search stays 200
      const limitedRes = await fetch(
        `${baseUrl}/api/v1/public/staff?mode=intelligent&q=cybersecurity`,
        { headers: { Origin: ORIGIN } }
      );
      assert.equal(limitedRes.status, 429);

      const standardStillOk = await fetch(
        `${baseUrl}/api/v1/public/staff?mode=standard&q=cybersecurity`,
        { headers: { Origin: ORIGIN } }
      );
      assert.equal(standardStillOk.status, 200);
    } finally {
      server.close();
    }
  });
});
