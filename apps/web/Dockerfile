# syntax=docker/dockerfile:1

FROM node:22-slim AS builder

WORKDIR /app

# Copy workspace manifests first for layer caching
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/

# Install only dependencies needed by @temesto/shared and @temesto/web
# --legacy-peer-deps handles Excalidraw's React 18 peer range with React 19
RUN npm ci --legacy-peer-deps --workspace=@temesto/shared --workspace=@temesto/web --include-workspace-root

# Copy source code
COPY packages/shared ./packages/shared
COPY apps/web ./apps/web

# Build shared package and Vite production bundle (including PWA service worker)
RUN npm run build -w @temesto/shared \
  && npm run build -w @temesto/web

FROM caddy:2-alpine AS runner

COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=builder /app/apps/web/dist /srv

EXPOSE 80 443 443/udp
