import { env } from "./config/env";
import { app } from "./app";
import { disconnectDatabase, prisma } from "./config/database";
import { createIntelligenceOrchestrator } from "./modules/intelligence/intelligence.orchestrator";
import { createIntelligenceWorkerLoop } from "./modules/intelligence/intelligence.worker";

const workerLoop = env.INTELLIGENCE_WORKER_ENABLED
  ? createIntelligenceWorkerLoop(createIntelligenceOrchestrator({ prisma }), {
      concurrency: env.INTELLIGENCE_WORKER_CONCURRENCY
    })
  : null;

const server = app.listen(env.PORT, env.HOST, () => {
  console.log(`ASPRAS API listening on http://${env.HOST}:${env.PORT}/api/v1/health`);
  if (workerLoop) {
    workerLoop.start();
    console.log(
      `ASPRAS Intelligence Worker active (concurrency=${env.INTELLIGENCE_WORKER_CONCURRENCY})`
    );
  }
});

server.on("error", (error) => {
  console.error("Failed to start ASPRAS API server:", error.message);
  process.exit(1);
});

let shuttingDown = false;

function shutdown(signal: NodeJS.Signals) {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`Received ${signal}, shutting down ASPRAS API...`);
  server.close(async (closeError) => {
    try {
      if (workerLoop) {
        await workerLoop.stop();
      }
      await disconnectDatabase();
    } catch (disconnectError) {
      console.error("Error while disconnecting database:", disconnectError);
    }

    if (closeError) {
      console.error("Error while closing HTTP server:", closeError.message);
      process.exit(1);
    }
    process.exit(0);
  });
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => shutdown(signal));
}
