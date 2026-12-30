# Deploying Temesጦ (Self-Hosted VPS with Docker Compose + Caddy)

This guide deploys **Temesጦ** on any Ubuntu VPS (Hetzner, DigitalOcean, Linode, or Oracle Cloud Always Free) using 3 containers:

- **`caddy`** — Automatic HTTPS (Let's Encrypt), serves the built React PWA (`apps/web/dist`), and proxies `/api/*`, `/healthz`, and `/readyz` to `api:7070`.
- **`api`** — Node.js / Express 5 backend on internal port `7070` (not exposed publicly).
- **`postgres`** — PostgreSQL 17 on internal port `5432` (not exposed publicly).

All persistent data lives in Docker named volumes (`temesto_pgdata`, `temesto_uploads`, `caddy_data`, `caddy_config`).

---

## 1. Prerequisites

1. **A Linux VPS** running Ubuntu 24.04 LTS (minimum 1–2 vCPU, 2 GB RAM, 20 GB disk).
   - *Tip:* Building Docker images with Excalidraw uses ~1.5–2 GB RAM briefly. On a 1 GB RAM VPS, add a 2 GB swap file first.
2. **A domain name** with an **A record** pointing to your VPS public IP (e.g., `focus.yourdomain.com` → `203.0.113.10`).
3. Wait a few minutes for DNS to propagate before starting Caddy so SSL issuance succeeds on the first try.

---

## 2. Server Setup (One-Time)

SSH into your VPS:

```bash
ssh root@YOUR_VPS_IP
```

Install Docker + Docker Compose plugin:

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
```

*(Log out and back in if you switch to a non-root user so the `docker` group takes effect.)*

Enable the firewall (allow only SSH, HTTP, and HTTPS):

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 443/udp
sudo ufw enable
```

*(If you use Oracle Cloud, also open TCP 80/443 and UDP 443 in your VCN Security List in the Oracle Console.)*

---

## 3. Clone the Repo & Configure Secrets

Use a plain ASCII folder path on Linux:

```bash
sudo mkdir -p /opt/temesto
sudo chown $USER:$USER /opt/temesto
git clone YOUR_REPO_URL /opt/temesto
cd /opt/temesto
```

Create `.env.production` from the template:

```bash
cp .env.production.example .env.production
```

Generate a random `SESSION_SECRET` and a strong `POSTGRES_PASSWORD`:

```bash
openssl rand -hex 32   # paste into SESSION_SECRET
openssl rand -hex 20   # paste into POSTGRES_PASSWORD and DATABASE_URL
```

Edit `.env.production` with `nano .env.production` and set:
- `DOMAIN` (e.g., `focus.yourdomain.com`, without `https://`)
- `POSTGRES_PASSWORD` and matching password in `DATABASE_URL`
- `WEB_ORIGIN`, `API_PUBLIC_URL`, and `GOOGLE_REDIRECT_URI` (all with `https://`)
- `SESSION_SECRET`
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (optional)

> **Never commit `.env.production` to Git.** It is already ignored in `.gitignore`.

---

## 4. Google OAuth Production Setup (Optional)

In **Google Cloud Console → APIs & Services → Credentials → your OAuth 2.0 Client ID**:
1. Add Authorized JavaScript origin: `https://focus.yourdomain.com`
2. Add Authorized redirect URI: `https://focus.yourdomain.com/api/auth/google/callback`
3. Under **OAuth consent screen**, publish the app (**In production**) so users beyond your test list can sign in.

---

## 5. Build, Start, Migrate & Seed

From `/opt/temesto`:

```bash
# 1. Build images and start postgres, api, and caddy in the background
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build

# 2. Check all 3 containers are running & healthy
docker compose --env-file .env.production -f docker-compose.prod.yml ps

# 3. Run Prisma database migrations (safe for production)
docker compose --env-file .env.production -f docker-compose.prod.yml exec api npm run db:deploy -w @temesto/api

# 4. Seed the default ambient focus track (safe to re-run anytime)
docker compose --env-file .env.production -f docker-compose.prod.yml exec api npm run db:seed -w @temesto/api
```

Verify the live deployment:

```bash
curl https://focus.yourdomain.com/readyz
# Expected: {"status":"ready","db":"ok"}
```

Open `https://focus.yourdomain.com` in your browser and smoke-test:
- Email/password signup & login
- Google OAuth sign-in
- Creating a task on the calendar & starting a timer
- Playing the default ambient audio track, uploading an audio file, and playing a YouTube link
- Installing as a PWA

---

## 6. Updating Later

```bash
cd /opt/temesto
git pull
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
docker compose --env-file .env.production -f docker-compose.prod.yml exec api npm run db:deploy -w @temesto/api
```

View logs if anything goes wrong:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml logs -f api
docker compose --env-file .env.production -f docker-compose.prod.yml logs -f caddy
```

> **Never run `docker compose down -v`** on production — `-v` permanently deletes your database, uploads, and TLS certificates!

---

## 7. Daily Backups (Database + Uploaded Audio)

Create a backup directory and test both commands once:

```bash
mkdir -p /opt/backups

# Backup PostgreSQL
docker compose --env-file /opt/temesto/.env.production -f /opt/temesto/docker-compose.prod.yml \
  exec -T postgres pg_dump -U temesto -d temesto | gzip > /opt/backups/temesto-$(date +%F).sql.gz

# Backup uploaded audio files
docker run --rm -v temesto_temesto_uploads:/data:ro -v /opt/backups:/backup alpine \
  tar czf /backup/uploads-$(date +%F).tar.gz -C /data .
```

*(Note: verify your exact Docker volume name with `docker volume ls` — Compose prefixes it with the folder name, e.g., `temesto_temesto_uploads`.)*

Add a daily cron job (`crontab -e`) and copy `/opt/backups` off the server periodically.

---

## 8. Scaling Path (10K → 1M+ Users)

1. Implement the `s3` adapter in `apps/api/src/lib/storage.ts` (self-hosted MinIO or Cloudflare R2) with presigned URLs so audio streams directly from object storage/CDN.
2. Add **PgBouncer** in front of Postgres and enable **Redis** for shared rate-limiting and caching.
3. Run multiple stateless `api` replicas behind Caddy / a load balancer.
4. Move heavy analytics rollups / exports to a background worker queue and add Postgres read replicas.
