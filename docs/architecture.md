# Architecture

Next.js handles public pages and staff/admin interfaces. Express owns authentication, authorization, application rules, Prisma and PostgreSQL. FastAPI handles intelligent processing. Only Express may call the private intelligence service and database. Keep the Python service internal when deployed. Both JavaScript apps are pnpm workspaces; Python uses its own virtual environment.

All 26 page routes are placeholders. Dashboard routes are deliberately unprotected during local scaffolding and contain no real records. Implement backend permissions and frontend session checks before using real data or exposing the service publicly.
