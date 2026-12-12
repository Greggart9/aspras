import { env } from "./config/env";
import { app } from "./app";
import { disconnectDatabase } from "./config/database";

const server = app.listen(env.PORT, env.HOST, () => {
  console.log(`ASPRAS API listening on http://${env.HOST}:${env.PORT}/api/v1/health`);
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
