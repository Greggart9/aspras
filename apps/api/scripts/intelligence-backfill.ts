import "dotenv/config";
import { disconnectDatabase, prisma } from "../src/config/database";
import {
  createIntelligenceOrchestrator,
  type BackfillOptions
} from "../src/modules/intelligence/intelligence.orchestrator";

function parseArgs(argv: string[]): BackfillOptions {
  let type: BackfillOptions["type"] = "all";
  let dryRun = false;
  let force = false;
  let limit: number | undefined;

  for (const arg of argv) {
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--force") {
      force = true;
    } else if (arg.startsWith("--type=")) {
      const val = arg.slice("--type=".length).trim();
      if (
        val === "all" ||
        val === "publication" ||
        val === "academic-profile" ||
        val === "staff-research-expertise"
      ) {
        type = val;
      } else {
        throw new Error(
          `Invalid --type value '${val}'. Expected: all | publication | academic-profile | staff-research-expertise`
        );
      }
    } else if (arg.startsWith("--limit=")) {
      const parsed = Number(arg.slice("--limit=".length).trim());
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new Error("--limit must be a positive integer");
      }
      limit = parsed;
    }
  }

  return { type, dryRun, force, limit };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const orchestrator = createIntelligenceOrchestrator({ prisma });
  const report = await orchestrator.runBackfill(options);
  console.log(JSON.stringify(report, null, 2));
}

main()
  .catch((error) => {
    console.error("Intelligence backfill failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
