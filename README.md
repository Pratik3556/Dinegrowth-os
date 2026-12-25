# Dinegrowth-os

Multi-outlet restaurant growth OS for Indian restaurants, cafés, bakeries and cloud kitchens — direct table bookings, digital menus, WhatsApp automations, Google review routing, vouchers, QR studio, and a +91 phone-first guest CRM.

## Local Preview (Zero Setup)

```bash
pnpm install
pnpm dev:local
```

When `DATABASE_URL` is omitted locally, DineGrowth automatically initializes an embedded PostgreSQL database (`.data/pgdata`) and seeds the demo outlet (**Saffron Courtyard** — `owner@saffroncourtyard.in`).

## Deploying on Cloudflare Free Tier

See [CLOUDFLARE_DEPLOY.md](./CLOUDFLARE_DEPLOY.md) for the complete step-by-step guide using **Cloudflare Workers** (`@opennextjs/cloudflare`) + **Neon Postgres** free tier + **Brevo** free tier email.
