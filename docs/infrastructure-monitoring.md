# Infrastructure Health & Capacity Monitoring

Lives at **`/agency/infrastructure`** inside the DineGrowth Agency Control Center (protected by Cloudflare Zero Trust + 6-digit PIN + host isolation).

## Zero-DB-Overhead Design

- **No extra database and no new Neon tables.** All monitoring state is stored as small private JSON files in your existing Cloudflare R2 bucket (`MEDIA_BUCKET`) under `infra/*.json`:
  - `infra/config.json` — active plans, editable pricing rules, thresholds (default 70% / 90%), cooldown, manual USD→INR fallback
  - `infra/snapshot.json` — latest cached health/usage/cost/capacity snapshot
  - `infra/rollups.json` — 90-day daily rollup history (survives Cloudflare Free's 7-day retention)
  - `infra/jobs.json` — latest 100 scheduled job runs (`cron_reminders`, `cron_digest`, `sheet_archive`)
  - `infra/alerts.json` — active, acknowledged, and resolved alerts
  - `infra/realtime.json` — hourly exception-only Neon Realtime buckets (30-day retention)
  - `infra/fx.json` — 24h cached live USD → INR rate from free, no-key public APIs (`api.frankfurter.dev`, fallback `open.er-api.com`)
- **Public media safety:** `/api/media/[...key]` strictly enforces `restaurants/` prefix via `isSafeMediaKey()`, so `infra/*.json` is never publicly accessible.
- **Neon Wake-Safe:** Passive loads of `/agency/infrastructure` read **only from R2** so Neon can stay scaled to zero. Neon SQL stats run only on cooldown-gated **Manual Refresh** or piggybacked inside `/api/cron/reminders` when the last snapshot is >6 hours old (and Neon is already awake).
- **Email alerts only on Warning/Critical:** Brevo sends deduplicated alerts only when a service hits warning (`>=70%`), critical (`>=90%`), or an outage/failure.

## Stack Covered (Current Providers Only)

1. Cloudflare Workers
2. Neon PostgreSQL
3. Neon Realtime (exception-only client beacons — zero traffic while healthy)
4. Cloudflare R2
5. Brevo Email
6. Google Sheets Archive
7. Scheduled Jobs (cron-job.org & existing HTTP cron routes)
8. Cloudflare Zero Trust

## Optional Environment Variables / Worker Secrets

| Variable | Purpose | Permission Needed |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | Workers, R2 & Zero Trust Access metrics | `Account Analytics: Read`, `Access: Audit Logs: Read` |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account identifier | Account Overview |
| `CF_WORKER_SCRIPT_NAME` | Worker script name (default `dinegrowth-os`) | Optional |
| `CF_R2_BUCKET_NAME` | R2 bucket name (default `dinegrowth-media`) | Optional |
| `NEON_API_KEY` | Neon consumption metrics (paid Launch/Scale plans only) | Read-only API key |
| `NEON_PROJECT_ID` | Neon project ID | Console → Project Settings |
| `NEON_ORG_ID` | Optional org ID for Neon API | Console → Org Settings |
| `BREVO_API_KEY` | Already used for sending emails; unlocks `/v3/account` & SMTP stats | Existing key |
| `GOOGLE_SHEETS_LOGS_URL` / `GOOGLE_SHEETS_LOGS_SECRET` | Existing log archive webhook | Existing keys |
| `CRON_JOB_ORG_API_KEY` | External cron status & next run times (Free: 100 API calls/day) | cron-job.org → Settings |

Missing variables never fabricate data — those metrics display honestly as `Not configured` or `Unavailable`.

## Local Development

Without a Cloudflare R2 binding, snapshots fall back to `.data/r2/infra/*.json` automatically (dev only).
