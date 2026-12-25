# Multi-stage production Dockerfile for @kip/api (NestJS + Prisma + Argon2 + Neon PostgreSQL)
# Portable across Koyeb, Fly.io, Railway, and Render.
# Build from monorepo root: docker build -f apps/api/Dockerfile -t kip-api .

FROM node:22-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@11.2.2 --activate

FROM base AS builder
WORKDIR /app

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/shared-types/package.json packages/shared-types/
COPY packages/validation/package.json packages/validation/
COPY packages/activity-core/package.json packages/activity-core/
COPY apps/api/package.json apps/api/

RUN pnpm install --frozen-lockfile --filter @kip/api...

COPY packages/shared-types packages/shared-types
COPY packages/validation packages/validation
COPY packages/activity-core packages/activity-core
COPY apps/api apps/api

# Generate Prisma client using a placeholder URL (real DATABASE_URL is injected at runtime)
ENV DATABASE_URL="postgresql://build:build@localhost:5432/kip_build"
ENV DIRECT_URL="postgresql://build:build@localhost:5432/kip_build"
RUN pnpm --filter @kip/api prisma:generate
RUN pnpm --filter @kip/shared-types --filter @kip/validation --filter @kip/activity-core --filter @kip/api run build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages/shared-types/package.json ./packages/shared-types/
COPY --from=builder --chown=node:node /app/packages/shared-types/dist ./packages/shared-types/dist
COPY --from=builder --chown=node:node /app/packages/validation/package.json ./packages/validation/
COPY --from=builder --chown=node:node /app/packages/validation/dist ./packages/validation/dist
COPY --from=builder --chown=node:node /app/packages/activity-core/package.json ./packages/activity-core/
COPY --from=builder --chown=node:node /app/packages/activity-core/dist ./packages/activity-core/dist
COPY --from=builder --chown=node:node /app/apps/api/package.json ./apps/api/
COPY --from=builder --chown=node:node /app/apps/api/prisma ./apps/api/prisma
COPY --from=builder --chown=node:node /app/apps/api/dist ./apps/api/dist

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/v1/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "apps/api/dist/main.js"]
