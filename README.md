# Temesጦ

A calm, distraction-free focus & thinking workspace built with React, TypeScript, Express, Prisma, and PostgreSQL.

## Workspace Layout

- `apps/web` — React + Vite + TypeScript + Tailwind CSS + TanStack Query (PWA-ready)
- `apps/api` — Node.js + Express + Prisma + PostgreSQL REST API
- `packages/shared` — Shared Zod schemas, domain types, YouTube URL parser, and timezone helpers
- `docker-compose.yml` — Local PostgreSQL 17 (plus optional `redis` scaling profile)

## Quick Start (Local Development)

1. Copy environment variables:
   ```powershell
   Copy-Item .env.example .env
   ```
   *(Optionally set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to enable direct Google OAuth 2.0.)*

2. Start PostgreSQL via Docker Compose:
   ```powershell
   npm run db:up
   ```

3. Generate Prisma client, run migrations, and seed the default ambient focus track:
   ```powershell
   npm run db:generate
   npm run db:migrate -- --name init
   npm run db:seed
   ```

4. Run API & Web dev servers together:
   ```powershell
   npm run dev
   ```
   - Web: http://localhost:5173
   - API: http://localhost:4000 (`/healthz`, `/readyz`)

## Scripts

- `npm run build` — Build shared, API, and web packages
- `npm run typecheck` — Type-check all workspaces
- `npm test` — Run unit and API integration tests
- `npm run db:up` / `npm run db:down` — Manage local PostgreSQL container
