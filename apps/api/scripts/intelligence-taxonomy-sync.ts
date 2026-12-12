import "dotenv/config";
import { disconnectDatabase, prisma } from "../src/config/database";
import { createIntelligenceOrchestrator } from "../src/modules/intelligence/intelligence.orchestrator";

async function main() {
  const force = process.argv.includes("--force");
  const orchestrator = createIntelligenceOrchestrator({ prisma });
  const result = await orchestrator.classificationService.syncTaxonomyEmbeddings({ force });
  console.log(JSON.stringify(result, null, 2));
}

main()
  .catch((error) => {
    console.error("Taxonomy sync failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
