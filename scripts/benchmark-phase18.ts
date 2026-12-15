#!/usr/bin/env node
/**
 * Phase 18 Empirical Performance, Inference, Concurrency & PostgreSQL EXPLAIN Benchmark
 * Runs isolated FastAPI (port 8018) and Express API (port 4018) backed by `aspras_test`,
 * records actual 10-repetition endpoint timings, Python cold/warm inference timings,
 * controlled concurrency (1, 5, 10 workers) load metrics, and PostgreSQL EXPLAIN (ANALYZE, BUFFERS) plans.
 * Outputs: apps/intelligence/evaluation/results/phase18-performance.json
 */
import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(resolve(ROOT_DIR, "apps/api/package.json"));
const { PrismaClient, PublicationStatus, PublicationType, Role, UserStatus } = require("@prisma/client");
const argon2 = require("argon2");

const API_PORT = 4018;
const INT_PORT = 8018;
const API_URL = `http://127.0.0.1:${API_PORT}`;
const INT_URL = `http://127.0.0.1:${INT_PORT}`;

function resolveTestDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !/^\/[a-z\d_]+_test$/i.test(new URL(url).pathname)) {
    throw new Error("Set TEST_DATABASE_URL to a migrated, dedicated *_test database.");
  }
  return url;
}

async function waitForHttp(url: string, child: ChildProcess, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!child.pid || child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`Benchmark server exited before ${url} was ready.`);
    }
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function summarize(samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b);
  const mean = samples.reduce((s, v) => s + v, 0) / Math.max(1, samples.length);
  const p95Idx = Math.min(sorted.length - 1, Math.floor(0.95 * (sorted.length - 1)));
  return {
    n: samples.length,
    minMs: Number((sorted[0] ?? 0).toFixed(2)),
    medianMs: Number((sorted[Math.floor(sorted.length / 2)] ?? 0).toFixed(2)),
    meanMs: Number(mean.toFixed(2)),
    p95Ms: Number((sorted[p95Idx] ?? 0).toFixed(2)),
    maxMs: Number((sorted[sorted.length - 1] ?? 0).toFixed(2))
  };
}

async function timedFetch(url: string, init?: RequestInit): Promise<{ status: number; ms: number }> {
  const t0 = performance.now();
  const res = await fetch(url, init);
  await res.arrayBuffer();
  return { status: res.status, ms: performance.now() - t0 };
}

async function runConcurrentLoad(
  url: string,
  concurrency: number,
  totalRequests: number,
  headers?: Record<string, string>
) {
  const latencies: number[] = [];
  let errors = 0;
  let nextIdx = 0;
  const started = performance.now();

  async function worker() {
    while (true) {
      const idx = nextIdx++;
      if (idx >= totalRequests) break;
      try {
        const res = await timedFetch(url, headers ? { headers } : undefined);
        latencies.push(res.ms);
        if (res.status >= 400) errors += 1;
      } catch {
        errors += 1;
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const wallMs = performance.now() - started;
  return {
    concurrency,
    totalRequests,
    errors,
    wallMs: Number(wallMs.toFixed(2)),
    throughputRps: Number(((totalRequests / wallMs) * 1000).toFixed(2)),
    ...summarize(latencies)
  };
}

async function loginCookieHeader(email: string, password: string): Promise<string> {
  const res = await fetch(`${API_URL}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  });
  if (!res.ok) throw new Error(`Login failed (${res.status}) for ${email}`);
  const cookies = res.headers.getSetCookie();
  return cookies.map((c) => c.split(";")[0]).join("; ");
}

async function main() {
  const testDbUrl = resolveTestDatabaseUrl();
  const internalSecret = randomUUID();
  const prisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });
  const suffix = randomUUID().slice(0, 8);
  const passwordPlain = `Bench!${randomUUID()}`;
  const passwordHash = await argon2.hash(passwordPlain);

  const created = { userIds: [] as string[], staffIds: [] as string[], pubIds: [] as string[], deptIds: [] as string[], facultyIds: [] as string[] };
  const procs: ChildProcess[] = [];

  try {
    const faculty = await prisma.faculty.create({
      data: { code: `B${suffix.slice(0, 5).toUpperCase()}`, name: `Bench Faculty ${suffix}`, isActive: true }
    });
    created.facultyIds.push(faculty.id);
    const dept = await prisma.department.create({
      data: { facultyId: faculty.id, code: `BD${suffix.slice(0, 4).toUpperCase()}`, name: `Bench Dept ${suffix}`, isActive: true }
    });
    created.deptIds.push(dept.id);

    const adminEmail = `p18-bench-admin-${suffix}@example.edu`;
    const adminUser = await prisma.user.create({
      data: { email: adminEmail, passwordHash, role: Role.ADMIN, status: UserStatus.ACTIVE }
    });
    created.userIds.push(adminUser.id);

    const staffEmail = `p18-bench-staff-${suffix}@example.edu`;
    const staffUser = await prisma.user.create({
      data: { email: staffEmail, passwordHash, role: Role.STAFF, status: UserStatus.ACTIVE }
    });
    created.userIds.push(staffUser.id);

    const staffProfile = await prisma.academicStaff.create({
      data: {
        userId: staffUser.id,
        staffCode: `P18B-${suffix.toUpperCase()}`,
        firstName: "Adebayo",
        lastName: `Bench-${suffix}`,
        academicTitle: "Prof.",
        departmentId: dept.id,
        academicRank: "Professor",
        biography: "Researches scalable academic search engines, distributed storage, and machine learning evaluation.",
        specializations: ["Machine Learning", "Distributed Systems"],
        teachingInterests: ["Information Retrieval"],
        publicEmail: true,
        isProfilePublic: true
      }
    });
    created.staffIds.push(staffProfile.id);

    const pub = await prisma.publication.create({
      data: {
        title: `Benchmark Verified Publication ${suffix}`,
        abstract: "Evaluates hybrid academic search pipelines combining metadata filtering and dense cosine similarity across institutional profiles.",
        type: PublicationType.JOURNAL_ARTICLE,
        year: 2025,
        venue: "Journal of Academic Systems",
        keywords: ["hybrid search", "cosine similarity", "academic profiling"],
        status: PublicationStatus.VERIFIED,
        submissionRevision: 1,
        submittedAt: new Date(),
        verifiedAt: new Date(),
        submittedById: staffProfile.id,
        authors: {
          create: [{ staffId: staffProfile.id, name: `Prof. Adebayo Bench-${suffix}`, position: 1 }]
        }
      }
    });
    created.pubIds.push(pub.id);

    // 1. Start FastAPI and Express cleanly on dedicated benchmark ports
    const intStart = performance.now();
    const intProc = spawn(
      resolve(ROOT_DIR, "apps/intelligence/.venv/bin/python"),
      ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", String(INT_PORT)],
      {
        cwd: resolve(ROOT_DIR, "apps/intelligence"),
        env: {
          ...process.env,
          APP_ENV: "test",
          INTELLIGENCE_EAGER_LOAD: "false",
          INTELLIGENCE_INTERNAL_SECRET: internalSecret,
          INTELLIGENCE_LOCAL_FILES_ONLY: "true"
        },
        detached: true,
        stdio: "ignore"
      }
    );
    procs.push(intProc);

    const apiProc = spawn(
      "node",
      ["dist/server.js"],
      {
        cwd: resolve(ROOT_DIR, "apps/api"),
        env: {
          ...process.env,
          NODE_ENV: "test",
          HOST: "127.0.0.1",
          PORT: String(API_PORT),
          DATABASE_URL: testDbUrl,
          WEB_ORIGIN: "http://127.0.0.1:3000",
          EMAIL_PROVIDER: "development",
          PROFILE_IMAGE_STORAGE_PROVIDER: "local",
          INTELLIGENCE_WORKER_ENABLED: "false",
          INTELLIGENCE_SERVICE_URL: INT_URL,
          INTELLIGENCE_INTERNAL_SECRET: internalSecret
        },
        detached: true,
        stdio: "ignore"
      }
    );
    procs.push(apiProc);

    await waitForHttp(`${INT_URL}/health`, intProc, 60000);
    const fastapiStartupMs = Number((performance.now() - intStart).toFixed(2));
    await waitForHttp(`${API_URL}/api/v1/health`, apiProc, 30000);

    // 2. Python FastAPI direct cold & warm inference timings
    const intHeaders = { "Content-Type": "application/json", "X-Internal-Secret": internalSecret };

    const coldT0 = performance.now();
    const coldRes = await fetch(`${INT_URL}/internal/v1/embeddings`, {
      method: "POST",
      headers: intHeaders,
      body: JSON.stringify({ items: [{ id: "cold-1", text: "Distributed machine learning and institutional academic expertise retrieval." }] })
    });
    const coldPayload = (await coldRes.json()) as {
      model: { id: string; revision: string };
      items: Array<{ id: string; embedding: number[] }>;
    };
    const coldEmbed = { status: coldRes.status, ms: Number((performance.now() - coldT0).toFixed(2)) };
    if (coldRes.status !== 200) {
      throw new Error(`FastAPI cold embed returned HTTP ${coldRes.status}`);
    }

    const warmSingleSamples: number[] = [];
    for (let i = 0; i < 10; i++) {
      const r = await timedFetch(`${INT_URL}/internal/v1/embeddings`, {
        method: "POST",
        headers: intHeaders,
        body: JSON.stringify({ items: [{ id: `w-${i}`, text: "Hybrid semantic academic search over staff profiles and verified publications." }] })
      });
      if (r.status !== 200) throw new Error(`FastAPI warm embed returned HTTP ${r.status}`);
      warmSingleSamples.push(r.ms);
    }

    const batch8Items = Array.from({ length: 8 }, (_, idx) => ({
      id: `b-${idx}`,
      text: `Academic profile sample ${idx} covering software architecture, renewable microgrids, and quantitative public policy.`
    }));
    const batchSamples: number[] = [];
    let batchVectors: number[][] = [];
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now();
      const bRes = await fetch(`${INT_URL}/internal/v1/embeddings/batch`, {
        method: "POST",
        headers: intHeaders,
        body: JSON.stringify({ items: batch8Items })
      });
      const bJson = (await bRes.json()) as { items: Array<{ embedding: number[] }> };
      if (bRes.status !== 200) throw new Error(`FastAPI batch embed returned HTTP ${bRes.status}`);
      batchVectors = bJson.items.map((x) => x.embedding);
      batchSamples.push(performance.now() - t0);
    }

    const classifySamples: number[] = [];
    for (let i = 0; i < 5; i++) {
      const r = await timedFetch(`${INT_URL}/internal/v1/classification`, {
        method: "POST",
        headers: intHeaders,
        body: JSON.stringify({
          modelId: coldPayload.model.id,
          modelRevision: coldPayload.model.revision,
          taxonomyVersion: "tax-phase18-bench",
          publicationVector: coldPayload.items[0].embedding,
          categories: [
            { areaId: "ai-ml", vector: batchVectors[0] },
            { areaId: "energy", vector: batchVectors[1] }
          ],
          threshold: 0.3,
          maxLabels: 3
        })
      });
      if (r.status !== 200) throw new Error(`FastAPI classify returned HTTP ${r.status}`);
      classifySamples.push(r.ms);
    }

    const keywordSamples: number[] = [];
    for (let i = 0; i < 5; i++) {
      const r = await timedFetch(`${INT_URL}/internal/v1/keywords/extract`, {
        method: "POST",
        headers: intHeaders,
        body: JSON.stringify({
          title: "Privacy-Aware Semantic Expertise Discovery in Academic Staff Directories",
          abstract: "University staff profiling combines structured qualifications, teaching experience, and dense vector embeddings with strict privacy boundaries.",
          maxKeywords: 8,
          useMmr: true,
          mmrLambda: 0.7
        })
      });
      if (r.status !== 200) throw new Error(`FastAPI keywords returned HTTP ${r.status}`);
      keywordSamples.push(r.ms);
    }

    // 3. Express API warm 10-repetition endpoint benchmarks
    const staffCookie = await loginCookieHeader(staffEmail, passwordPlain);
    const adminCookie = await loginCookieHeader(adminEmail, passwordPlain);

    const endpointSpecs = [
      { name: "GET /api/v1/health", url: `${API_URL}/api/v1/health` },
      { name: "GET /api/v1/public/home", url: `${API_URL}/api/v1/public/home` },
      { name: "GET /api/v1/public/staff", url: `${API_URL}/api/v1/public/staff` },
      { name: "GET /api/v1/public/staff?q=machine+learning&mode=intelligent", url: `${API_URL}/api/v1/public/staff?q=machine+learning&mode=intelligent` },
      { name: "GET /api/v1/public/publications", url: `${API_URL}/api/v1/public/publications` },
      { name: "GET /api/v1/auth/me (staff)", url: `${API_URL}/api/v1/auth/me`, headers: { Cookie: staffCookie } },
      { name: "GET /api/v1/staff/me/collaborators", url: `${API_URL}/api/v1/staff/me/collaborators`, headers: { Cookie: staffCookie } },
      { name: "GET /api/v1/staff/me/analytics", url: `${API_URL}/api/v1/staff/me/analytics`, headers: { Cookie: staffCookie } },
      { name: "GET /api/v1/staff", url: `${API_URL}/api/v1/staff`, headers: { Cookie: adminCookie } },
      { name: "GET /api/v1/departments", url: `${API_URL}/api/v1/departments`, headers: { Cookie: adminCookie } },
      { name: "GET /api/v1/admin/analytics/staff", url: `${API_URL}/api/v1/admin/analytics/staff`, headers: { Cookie: adminCookie } },
      { name: "GET /api/v1/admin/analytics/research", url: `${API_URL}/api/v1/admin/analytics/research`, headers: { Cookie: adminCookie } }
    ];

    const apiLatencies: Array<Record<string, unknown>> = [];
    for (const spec of endpointSpecs) {
      // 1 warmup
      await timedFetch(spec.url, spec.headers ? { headers: spec.headers } : undefined);
      const samples: number[] = [];
      let statusOk = true;
      for (let i = 0; i < 10; i++) {
        const res = await timedFetch(spec.url, spec.headers ? { headers: spec.headers } : undefined);
        if (res.status >= 400) statusOk = false;
        samples.push(res.ms);
      }
      apiLatencies.push({ endpoint: spec.name, statusOk, ...summarize(samples) });
    }

    // 4. Controlled concurrent load test (1, 5, 10 concurrent users)
    const loadResults = [];
    for (const concurrency of [1, 5, 10]) {
      const requests = concurrency * 6;
      loadResults.push({
        endpoint: "/api/v1/public/home",
        ...(await runConcurrentLoad(`${API_URL}/api/v1/public/home`, concurrency, requests))
      });
      loadResults.push({
        endpoint: "/api/v1/public/staff?q=machine+learning&mode=intelligent",
        ...(await runConcurrentLoad(`${API_URL}/api/v1/public/staff?q=machine+learning&mode=intelligent`, concurrency, requests))
      });
      loadResults.push({
        endpoint: "/api/v1/admin/analytics/staff",
        ...(await runConcurrentLoad(`${API_URL}/api/v1/admin/analytics/staff`, concurrency, requests, { Cookie: adminCookie }))
      });
    }

    // 5. PostgreSQL EXPLAIN (ANALYZE, BUFFERS) query plans
    async function explainQuery(label: string, sql: string) {
      const rows = (await prisma.$queryRawUnsafe(`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${sql}`)) as Array<{
        "QUERY PLAN": Array<{
          "Execution Time": number;
          "Planning Time": number;
          Plan: { "Node Type": string; "Total Cost": number; "Actual Rows": number; "Shared Hit Blocks"?: number; "Shared Read Blocks"?: number };
        }>;
      }>;
      const plan = rows[0]?.["QUERY PLAN"]?.[0];
      return {
        label,
        planningTimeMs: plan?.["Planning Time"] ?? null,
        executionTimeMs: plan?.["Execution Time"] ?? null,
        topNodeType: plan?.Plan?.["Node Type"] ?? null,
        actualRows: plan?.Plan?.["Actual Rows"] ?? null,
        sharedHitBlocks: plan?.Plan?.["Shared Hit Blocks"] ?? null,
        sharedReadBlocks: plan?.Plan?.["Shared Read Blocks"] ?? null
      };
    }

    const zeroVec = `[${Array(384).fill(0).map((_, i) => (i === 0 ? 1 : 0)).join(",")}]`;
    const explainPlans = [
      await explainQuery(
        "public_staff_directory_eligible",
        `SELECT s.id, s.first_name, s.last_name, d.name AS department
         FROM academic_staff s
         JOIN users u ON u.id = s.user_id
         JOIN departments d ON d.id = s.department_id
         JOIN faculties f ON f.id = d.faculty_id
         WHERE s.is_profile_public = true AND u.role = 'STAFF' AND u.status = 'ACTIVE'
           AND d.is_active = true AND f.is_active = true
         ORDER BY s.last_name ASC, s.first_name ASC LIMIT 20`
      ),
      await explainQuery(
        "pgvector_staff_profile_cosine_distance",
        `SELECT re.staff_id, (1 - (re.vector <=> '${zeroVec}'::vector)) AS similarity
         FROM research_embeddings re
         WHERE re.source_type = 'ACADEMIC_PROFILE' AND re.status = 'READY' AND re.vector IS NOT NULL
         ORDER BY re.vector <=> '${zeroVec}'::vector ASC
         LIMIT 20`
      ),
      await explainQuery(
        "verified_publications_listing",
        `SELECT p.id, p.title, p.year, p.type
         FROM publications p
         WHERE p.status = 'VERIFIED'
         ORDER BY p.year DESC, p.verified_at DESC
         LIMIT 20`
      ),
      await explainQuery(
        "institutional_analytics_department_breakdown",
        `SELECT d.id, d.name, COUNT(DISTINCT s.id) AS staff_count
         FROM departments d
         LEFT JOIN academic_staff s ON s.department_id = d.id
         WHERE d.is_active = true
         GROUP BY d.id, d.name`
      )
    ];

    const report = {
      generatedAt: new Date().toISOString(),
      environment: {
        node: process.version,
        platform: `${process.platform}-${process.arch}`
      },
      intelligenceService: {
        startupAndHealthMs: fastapiStartupMs,
        coldFirstEmbed: coldEmbed,
        warmSingleEmbed10Reps: summarize(warmSingleSamples),
        batch8Embed5Reps: summarize(batchSamples),
        classify5Reps: summarize(classifySamples),
        keywordExtract5Reps: summarize(keywordSamples)
      },
      apiEndpointLatencies10Reps: apiLatencies,
      controlledLoadTests: loadResults,
      postgresExplainPlans: explainPlans
    };

    const outPath = resolve(ROOT_DIR, "apps/intelligence/evaluation/results/phase18-performance.json");
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n", "utf8");
    console.log(JSON.stringify({
      fastapiStartupMs,
      coldFirstEmbedMs: Number(coldEmbed.ms.toFixed(2)),
      warmSingleMedianMs: report.intelligenceService.warmSingleEmbed10Reps.medianMs,
      endpointsMeasured: apiLatencies.length,
      loadRuns: loadResults.length,
      explainPlans: explainPlans.length
    }, null, 2));
  } finally {
    for (const p of procs) {
      try {
        if (p.pid) process.kill(-p.pid, "SIGTERM");
      } catch {
        try {
          p.kill("SIGTERM");
        } catch {
          // ignore
        }
      }
    }
    try {
      await prisma.publication.deleteMany({ where: { id: { in: created.pubIds } } });
      await prisma.academicStaff.deleteMany({ where: { id: { in: created.staffIds } } });
      await prisma.session.deleteMany({ where: { userId: { in: created.userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: created.userIds } } });
      await prisma.department.deleteMany({ where: { id: { in: created.deptIds } } });
      await prisma.faculty.deleteMany({ where: { id: { in: created.facultyIds } } });
    } finally {
      await prisma.$disconnect();
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
