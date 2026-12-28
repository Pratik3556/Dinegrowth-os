import { sql } from 'drizzle-orm'
import { AgencyToolsDashboard } from '@/components/agency/tools-dashboard'
import { getAgencySettings } from '@/lib/agency/auth'
import { getCfAccessConfig } from '@/lib/agency/cf-access'
import { isSheetArchiveConfigured } from '@/lib/agency/sheet-archive'
import { db } from '@/lib/db'
import { guests, messageLogs, orders, restaurants } from '@/lib/db/schema'

export const dynamic = 'force-dynamic'

export default async function AgencyToolsPage() {
  const started = Date.now()
  const [settings, rCnt, oCnt, gCnt, mCnt] = await Promise.all([
    getAgencySettings(),
    db.select({ cnt: sql<number>`count(*)::int` }).from(restaurants),
    db.select({ cnt: sql<number>`count(*)::int` }).from(orders),
    db.select({ cnt: sql<number>`count(*)::int` }).from(guests),
    db.select({ cnt: sql<number>`count(*)::int` }).from(messageLogs),
  ])
  const dbLatencyMs = Date.now() - started

  const cf = getCfAccessConfig()
  const checks = [
    {
      label: 'Neon Postgres',
      ok: true,
      detail: `Connected · Query latency ~${dbLatencyMs} ms`,
    },
    {
      label: 'Cloudflare Zero Trust',
      ok: Boolean(cf.teamDomain && cf.aud),
      detail: `${cf.teamDomain} · ${cf.allowedEmails.length} allowed emails`,
    },
    {
      label: 'Brevo Email API',
      ok: Boolean(process.env.BREVO_API_KEY?.trim()),
      detail: process.env.BREVO_API_KEY?.trim()
        ? `Sender: ${process.env.BREVO_SENDER_EMAIL ?? 'noreply@dinegrowth.in'}`
        : 'Missing BREVO_API_KEY',
    },
    {
      label: 'Google Sheets Log Archive',
      ok: isSheetArchiveConfigured(),
      detail: isSheetArchiveConfigured()
        ? 'Connected (auto-archives overflow beyond 100 rows)'
        : 'Not connected yet',
    },
    {
      label: 'Cloudflare R2 Media',
      ok: Boolean(process.env.NEXT_PUBLIC_MEDIA_URL?.trim() || process.env.AWS_ENDPOINT_URL_S3?.trim()),
      detail: process.env.NEXT_PUBLIC_MEDIA_URL?.trim()
        ? `Public CDN configured`
        : 'Check R2 binding / CDN URL',
    },
    {
      label: 'Cron Secret Protection',
      ok: Boolean(process.env.CRON_SECRET?.trim()),
      detail: process.env.CRON_SECRET?.trim()
        ? 'Protected (/api/cron/reminders & /digest)'
        : 'Missing CRON_SECRET',
    },
  ]

  return (
    <AgencyToolsDashboard
      checks={checks}
      counts={{
        restaurants: rCnt[0]?.cnt ?? 0,
        orders: oCnt[0]?.cnt ?? 0,
        guests: gCnt[0]?.cnt ?? 0,
        hotLogs: mCnt[0]?.cnt ?? 0,
      }}
      primaryColor={settings.primaryColor}
    />
  )
}
