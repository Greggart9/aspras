import "dotenv/config";
import { disconnectDatabase, prisma } from "../src/config/database";
import { createIntelligenceOrchestrator } from "../src/modules/intelligence/intelligence.orchestrator";

async function main() {
  const orchestrator = createIntelligenceOrchestrator({ prisma });
  const summary = await orchestrator.classificationService.getClassificationStatusSummary();
  console.log(JSON.stringify(summary, null, 2));
}

main()
  .catch((error) => {
    console.error("Classification status failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
