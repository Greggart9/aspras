import { env } from "./config/env";
import { app } from "./app";
import { prisma } from "./config/database";

const server = app.listen(env.PORT, "127.0.0.1", () => {
  console.log(`ASPRAS API listening on http://localhost:${env.PORT}/api/v1/health`);
});

function shutdown(signal: NodeJS.Signals) {
  console.log(`Received ${signal}, shutting down ASPRAS API...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => shutdown(signal));
}
