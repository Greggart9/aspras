import "dotenv/config";
import { disconnectDatabase, prisma } from "../src/config/database";
import { env } from "../src/config/env";
import { createIntelligenceOrchestrator } from "../src/modules/intelligence/intelligence.orchestrator";
import { createIntelligenceWorkerLoop } from "../src/modules/intelligence/intelligence.worker";

async function main() {
  const once = process.argv.includes("--once");
  const orchestrator = createIntelligenceOrchestrator({ prisma });

  if (once) {
    const outcomes = await orchestrator.drainPendingJobs(200);
    console.log(JSON.stringify({ processedCount: outcomes.length, outcomes }, null, 2));
    await disconnectDatabase();
    return;
  }

  const worker = createIntelligenceWorkerLoop(orchestrator, {
    concurrency: env.INTELLIGENCE_WORKER_CONCURRENCY
  });

  console.log(
    `ASPRAS Intelligence Worker started (concurrency=${env.INTELLIGENCE_WORKER_CONCURRENCY})`
  );
  worker.start();

  const shutdown = async (signal: NodeJS.Signals) => {
    console.log(`Received ${signal}, stopping intelligence worker...`);
    await worker.stop();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch(async (error) => {
  console.error("Intelligence worker failed:", error instanceof Error ? error.message : error);
  await disconnectDatabase();
  process.exit(1);
});
