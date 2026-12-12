import "dotenv/config";
import { disconnectDatabase, prisma } from "../src/config/database";
import type { ClassifyBackfillOptions } from "../src/modules/intelligence/classification.service";
import { createIntelligenceOrchestrator } from "../src/modules/intelligence/intelligence.orchestrator";

function parseArgs(argv: string[]): ClassifyBackfillOptions {
  let dryRun = false;
  let force = false;
  let limit: number | undefined;
  let publicationId: string | undefined;

  for (const arg of argv) {
    if (arg === "--dry-run") dryRun = true;
    else if (arg === "--force") force = true;
    else if (arg.startsWith("--limit=")) {
      const parsed = Number(arg.slice("--limit=".length).trim());
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new Error("--limit must be a positive integer");
      }
      limit = parsed;
    } else if (arg.startsWith("--publication-id=")) {
      publicationId = arg.slice("--publication-id=".length).trim();
    }
  }
  return { dryRun, force, limit, publicationId };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const orchestrator = createIntelligenceOrchestrator({ prisma });
  const report = await orchestrator.classificationService.runClassificationBackfill(opts);
  console.log(JSON.stringify(report, null, 2));
}

main()
  .catch((error) => {
    console.error("Classification backfill failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
