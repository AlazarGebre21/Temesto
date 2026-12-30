# syntax=docker/dockerfile:1

FROM node:22-slim AS builder

WORKDIR /app

# Prisma requires OpenSSL and CA certificates on Debian slim
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Copy workspace manifests first for layer caching
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/

# Install only dependencies needed by @temesto/shared and @temesto/api
RUN npm ci --workspace=@temesto/shared --workspace=@temesto/api --include-workspace-root

# Copy source code and Prisma schema/migrations
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

# Build shared types/schemas, generate Prisma client, and compile the API
RUN npm run build -w @temesto/shared \
  && npm run db:generate -w @temesto/api \
  && npm exec -w @temesto/api -- tsc -p tsconfig.json

FROM node:22-slim AS runner

WORKDIR /app
ENV NODE_ENV=production

RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Copy compiled app + workspace node_modules (includes Prisma CLI & tsx for
# running `db:deploy` and `db:seed` inside the container with zero downloads)
COPY --from=builder --chown=node:node /app/package.json ./
COPY --from=builder --chown=node:node /app/package-lock.json ./
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages/shared/package.json ./packages/shared/
COPY --from=builder --chown=node:node /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder --chown=node:node /app/apps/api/package.json ./apps/api/
COPY --from=builder --chown=node:node /app/apps/api/dist ./apps/api/dist
COPY --from=builder --chown=node:node /app/apps/api/prisma ./apps/api/prisma

# Pre-create uploads dir owned by non-root `node` user so named volume inherits ownership
RUN mkdir -p /app/uploads && chown -R node:node /app/uploads

USER node
EXPOSE 7070

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.API_PORT || 7070) + '/readyz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "apps/api/dist/server.js"]
