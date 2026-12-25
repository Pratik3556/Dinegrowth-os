# Deploying DineGrowth OS on Cloudflare Free Tier

DineGrowth OS is configured for **Cloudflare Workers** via **OpenNext** (`@opennextjs/cloudflare`) paired with a free-tier PostgreSQL database (recommended: **Neon** — 0.5 GB free, no credit card, Singapore region close to India).

---

## 1. Free-Tier Architecture Plan

| Layer | Service | Free Tier Allowance |
|---|---|---|
| App & SSR + APIs | **Cloudflare Workers** (`@opennextjs/cloudflare`) | 100,000 requests/day, global edge + SSL |
| Database | **Neon Postgres** (or Supabase Free) | 0.5 GB storage, 100 compute hours/mo, pooled connections |
| Scheduled Jobs | **Cloudflare Cron Triggers** | Up to 5 crons free (`reminders` hourly, `digest` Mondays 9 AM IST) |
| Transactional Email | **Brevo Free** | 300 emails/day (free forever) |
| Media & Static Assets | **Cloudflare Workers Static Assets** | Unlimited free bandwidth for `public/` & `/_next/static` |
| DNS / SSL / DDoS | **Cloudflare DNS** | Free Universal SSL, automatic HTTPS, bot protection |

> **Important Cloudflare Free Tier Limit:** Individual Worker script size cap is **3 MiB gzipped** (10 MiB on Workers Paid at \$5/mo). Keep `images: { unoptimized: true }` and avoid importing heavy server-only packages (`@electric-sql/pglite` is dev-only and excluded from production bundles).

---

## 2. One-Time Database Setup (Neon Free Tier)

1. Sign up at [neon.tech](https://neon.tech) and create a project in **Asia Pacific (Singapore `ap-southeast-1`)**.
2. Copy both connection strings:
   - **Pooled URL** → `DATABASE_URL`
   - **Direct (unpooled) URL** → `DIRECT_URL`
3. Push the schema and optional sample outlet from your machine:

```bash
cd dinegrowth-app
DATABASE_URL="<pooled>" DIRECT_URL="<direct>" pnpm db:push
DATABASE_URL="<pooled>" pnpm db:seed   # optional: adds Saffron Courtyard demo outlet
```

---

## 3. Install Cloudflare Adapter & Wrangler

```bash
cd dinegrowth-app
pnpm add -D @opennextjs/cloudflare wrangler
```

Add these scripts to `package.json`:

```json
"cf:build": "opennextjs-cloudflare build",
"cf:preview": "opennextjs-cloudflare build && opennextjs-cloudflare preview",
"cf:deploy": "opennextjs-cloudflare build && opennextjs-cloudflare deploy"
```

---

## 4. Configure Secrets on Cloudflare

Never commit secrets to `wrangler.jsonc`. Upload them using Wrangler:

```bash
npx wrangler login

# Required
npx wrangler secret put DATABASE_URL
npx wrangler secret put SESSION_SECRET     # 32-byte random hex
npx wrangler secret put CRON_SECRET        # 32-byte random hex

# Recommended (Brevo free tier: 300 emails/day)
npx wrangler secret put BREVO_API_KEY

# Optional (can connect later without redeploying)
npx wrangler secret put WHATSAPP_ACCESS_TOKEN
npx wrangler secret put WHATSAPP_PHONE_NUMBER_ID
npx wrangler secret put WHATSAPP_WEBHOOK_VERIFY_TOKEN
npx wrangler secret put WHATSAPP_APP_SECRET
npx wrangler secret put RAZORPAY_KEY_ID
npx wrangler secret put RAZORPAY_KEY_SECRET
npx wrangler secret put RAZORPAY_WEBHOOK_SECRET
```

> **Quick staging preview without Brevo:** set `ALLOW_SANDBOX_AUTH=true` temporarily via `wrangler secret put ALLOW_SANDBOX_AUTH` so OTP codes display inline. Turn it off (`false`) before inviting real restaurants!

---

## 5. Deploy

```bash
pnpm cf:deploy
```

Once deployed:
1. Verify health endpoint: `https://<your-worker>.workers.dev/api/health`
2. Verify landing page: `/`
3. Verify sample restaurant microsite: `/r/saffron-courtyard`
4. Verify sign-in flow: `/login`
5. Attach your custom domain (e.g., `app.dinegrowth.in`) under **Cloudflare Dashboard → Workers & Pages → dinegrowth-os → Settings → Domains & Routes**, then update `NEXT_PUBLIC_APP_URL` in `wrangler.jsonc`.

---

## 6. Scheduled Reminders & Weekly Digest (Cron Triggers)

`wrangler.jsonc` already includes:
- `0 * * * *` → T-2h booking reminders & T+2h review check-ins (`/api/cron/reminders`)
- `30 3 * * 1` → Monday 9:00 AM IST owner digest (`/api/cron/digest`)

Because OpenNext serves HTTP routes, trigger these two endpoints either by:
- **Option A (Zero code, Free):** Use [cron-job.org](https://cron-job.org) (free) to call `GET https://app.dinegrowth.in/api/cron/reminders` (hourly) and `GET https://app.dinegrowth.in/api/cron/digest` (Mondays 03:30 UTC) with header `Authorization: Bearer <CRON_SECRET>`.
- **Option B (Inside Cloudflare):** Add a small `scheduled()` export wrapper around OpenNext's generated `.open-next/worker.js` calling the same routes internally.

---

## 7. Pre-Launch Production Checklist

- [ ] `DATABASE_URL` points to Neon pooled connection with SSL (`?sslmode=require`)
- [ ] `SESSION_SECRET` & `CRON_SECRET` set to unique 64-char hex strings
- [ ] `BREVO_API_KEY` set and sender domain SPF/DKIM verified in Brevo
- [ ] `ALLOW_SANDBOX_AUTH` removed or set to `false`
- [ ] `/api/health` returns `200 OK` with `"database": "connected"`
- [ ] Demo restaurant (`saffron-courtyard`) either kept as showcase or deleted before live launch
- [ ] Custom domain SSL active & `NEXT_PUBLIC_APP_URL` updated to `https://app.dinegrowth.in`
- [ ] Test OTP email, direct table booking, voucher redemption, and QR SVG/PNG download
