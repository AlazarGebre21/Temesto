# Temesጦ

A calm, distraction-free focus & thinking workspace built with React, TypeScript, Express, Prisma, and PostgreSQL (PWA-ready, self-hostable, designed to scale).

## Features

- **Calendar Planner:** Daily, Weekly (with overlap column layout), and Monthly views + **Gregorian (`GC`) & Amharic Ethiopian (`EC`)** toggle, clickable task boxes with full Task Detail modal, and 1-click **Start Focus**.
- **Focus Music Player:** Built-in royalty-free ambient track, 30 MB validated audio uploads with HTTP `Range` streaming, and collapsible YouTube embed — mounted persistently across routes.
- **Focus Timer:** Drift-free timestamp state machine (`Pomodoro`, `Countdown`, `Flowtime`), `localStorage` reload recovery, `BroadcastChannel` multi-tab sync, offline outbox queue, `Space` keyboard shortcut, quick Thought capture, and persistent mini-timer bar.
- **Thoughts:** Minimal brain dump with instant capture, Open/Resolved counts, date grouping, inline edit/delete, and cursor pagination.
- **Planner:** Minimal infinite whiteboard powered by lazy-loaded stripped-down Excalidraw — saves **drawing elements only** with debounced auto-save and optimistic locking (`409 Conflict`).
- **Analytics (Focus Time Only):** Date filters (`Today`, `Week`, `30d`, `Year`, `Custom`), 3 KPI cards, Planned vs. Actual bar chart, Category donut, Peak Focus heatmap, and 365-day Consistency Grid powered by `daily_focus_stats` rollups.
- **Settings, Account & Auth:** Email/Password (`argon2id`) + direct Google OAuth 2.0 (Authorization Code + PKCE + `state`), auto-saving preferences, and JSON/CSV backup export.

## Workspace Layout

- `apps/web` — React 19 + Vite 6 + Tailwind v4 + TanStack Query + Recharts + Excalidraw + PWA
- `apps/api` — Node.js + Express 5 + Prisma 6 + PostgreSQL 17 REST API
- `packages/shared` — Shared Zod schemas, domain types, YouTube URL parser, timezone & Ethiopian calendar utilities
- `e2e/` — Playwright end-to-end journey test (`playwright.config.ts`)
- `docker-compose.yml` — Local PostgreSQL 17 (host port `55432`, optional `redis` scaling profile)

## Quick Start (Local Development)

1. Copy environment variables:
   ```powershell
   Copy-Item .env.example .env
   ```
   *(Optionally set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to enable direct Google OAuth 2.0.)*

2. Start PostgreSQL via Docker Compose (make sure Docker Desktop is running):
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
   - Web: http://localhost:3000
   - API: http://localhost:4000 (`/healthz`, `/readyz`)

## Scripts

- `npm run build` — Build shared, API, and web packages (including PWA manifest & service worker)
- `npm run typecheck` — Type-check all workspaces
- `npm test` — Run unit and API integration tests
- `npm run db:up` / `npm run db:down` — Manage local PostgreSQL container

## Running Playwright E2E Tests

```powershell
npm install -D @playwright/test
npx playwright install chromium
npm run dev   # in another terminal, with Postgres running
npx playwright test
```
