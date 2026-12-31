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

## Screenshots & Pages

### Authentication (Sign In / Sign Up)

A calm, distraction-free entry screen supporting **Email/Password** authentication (hashed with `argon2id` and backed by HttpOnly server-side sessions) alongside **Google OAuth 2.0** (Authorization Code + PKCE `S256` and `state` validation). Users can also switch seamlessly to account creation from the same view.

![Authentication — Login page](docs/screenshots/auth-login.png)

### Calendar Planner & Focus Music

Plan your day, week, or month with instant switching between **Gregorian (`GC`)** and **Amharic Ethiopian (`EC`)** calendars—including full 13-month (`ጳጉሜን`) leap-year support. The right sidebar shows your selected day's schedule (**On your schedule**) with task status and category badges, while the persistent **Focus Music** player handles ambient playback, previous/next/loop/volume controls, validated 30 MB audio uploads (streamed via HTTP `Range` requests), and YouTube embeds. A compact timer bar stays anchored at the bottom whenever a focus session is active.

![Calendar Planner and Focus Music panel](docs/screenshots/calendar.png)

### Focus Timer

A drift-free, timestamp-based timer supporting **Pomodoro**, **Countdown**, and **Flowtime** modes with `+ 5 min` extension, `Pause`, `Finish`, and `Discard` controls. Sessions stay linked to a calendar task, survive page reloads via `localStorage`, sync across open tabs with `BroadcastChannel`, and queue offline if disconnected. Press `Space` to start/pause, use **+ Capture thought** to jot down distractions without leaving the timer, and keep listening through the mini music pill in the top corner.

![Focus Timer page](docs/screenshots/timer.jpg)

### Thoughts (Brain Dump)

A minimal capture inbox to clear stray ideas out of your head and revisit them later. Add notes instantly from the **Quick Capture** bar, track live **Open** and **Resolved** counts, filter by tab, mark items resolved, or edit and delete inline. Entries are grouped by date (newest first) and served with cursor-based pagination.

![Thoughts brain dump page](docs/screenshots/thoughts.png)

### Planner (Infinite Whiteboard)

A stripped-down, lazy-loaded **Excalidraw** canvas for sketching architectures, workflows, and ideas. Manage multiple boards (create, switch, rename, and delete) with zoom and undo/redo controls. Only drawing elements are persisted via debounced auto-save with optimistic concurrency locking (`409 Conflict`) to prevent overwriting edits from another tab.

![Planner infinite whiteboard page](docs/screenshots/planner.png)

### Analytics

Track logged focus time with **Today**, **Week**, **30d**, **Year**, and **Custom** date filters plus a **`GC` / `EC`** calendar toggle. Includes 3 KPI cards (**Total Deep Work** with period-over-period delta, **Focus Streak**, and **Completion Rate**), a **Planned vs. actual** daily bar chart, and a **Category breakdown** donut chart (plus Peak Focus heatmap and 365-day Consistency Grid below the fold), all powered by pre-aggregated `daily_focus_stats` rollups.

![Analytics dashboard page](docs/screenshots/analytics.png)

### Settings

Personalize your workspace with auto-saving preferences: switch between **Dark** and **White** modes, pick an accent color mood (**Forest**, **Ocean**, **Amber**, or **Violet**), choose your typography (**Pally** default), and tune default **Pomodoro** length, daily focus goal, completion sound, and desktop alerts.

![Settings — Appearance and Focus timer](docs/screenshots/settings-appearance-timer.png)

Below that, configure your preferred **Calendar system** (Gregorian or **Ethiopian `EC · አማርኛ`**), create or delete color-coded **Categories** (with preset swatches or a custom color picker), set default **Focus Music** volume and ambient looping, and export your data as **JSON** or **CSV** backups.

![Settings — Calendar, Categories, and Audio](docs/screenshots/settings-categories-audio.png)

### Account

Manage your workspace identity and sign-in security in one place—edit your display name, view your email and **Google linked** OAuth status, update or set your password, and sign out cleanly on the current device without losing any saved workspace data.

![Account page](docs/screenshots/account.png)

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
   - API: http://localhost:7070 (`/healthz`, `/readyz`)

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
