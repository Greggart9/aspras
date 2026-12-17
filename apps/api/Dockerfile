# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS base

RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && npm install -g pnpm@12.25.1

WORKDIR /app

# Copy workspace manifests so pnpm --frozen-lockfile resolves cleanly
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY apps/api/prisma ./apps/api/prisma

RUN pnpm install --filter @aspras/api... --frozen-lockfile

COPY apps/api ./apps/api

RUN pnpm --filter @aspras/api db:generate \
    && pnpm --filter @aspras/api build

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4000

RUN chown -R node:node /app
USER node

EXPOSE 4000

CMD ["sh", "-c", "set -e; MIGRATE_URL=$(node -e 'const u=new URL(process.env.DIRECT_URL||process.env.DATABASE_URL);if(!process.env.DIRECT_URL)u.hostname=u.hostname.replace(/-pooler\\./,String.fromCharCode(46));process.stdout.write(u.toString())'); DATABASE_URL=\"$MIGRATE_URL\" pnpm --filter @aspras/api db:deploy; exec node apps/api/dist/server.js"]
