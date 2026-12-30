import { asc, desc, sql } from 'drizzle-orm'
import { AgencySettingsHub } from '@/components/agency/settings-manager'
import { getAgencySettings, requireAgencyAdmin } from '@/lib/agency/auth'
import { getCfAccessConfig } from '@/lib/agency/cf-access'
import { getCodebaseEmailCatalog } from '@/lib/agency/email-catalog'
import { isSheetArchiveConfigured } from '@/lib/agency/sheet-archive'
import { listAgencySnapshots } from '@/lib/agency/snapshots'
import { db } from '@/lib/db'
import { agencyAdmins, guests, messageLogs, orders, restaurants } from '@/lib/db/schema'

export const dynamic = 'force-dynamic'

export default async function AgencySettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const { tab } = await searchParams
  const started = Date.now()

  const [admin, settings, allAdmins, snapshots, outlets, rCnt, oCnt, gCnt, mCnt] =
    await Promise.all([
      requireAgencyAdmin(),
      getAgencySettings(),
      db
        .select({
          id: agencyAdmins.id,
          email: agencyAdmins.email,
          name: agencyAdmins.name,
          pinHash: agencyAdmins.pinHash,
          pinUpdatedAt: agencyAdmins.pinUpdatedAt,
          lastLoginAt: agencyAdmins.lastLoginAt,
        })
        .from(agencyAdmins)
        .orderBy(desc(agencyAdmins.createdAt)),
      listAgencySnapshots(),
      db
        .select({ id: restaurants.id, name: restaurants.name })
        .from(restaurants)
        .orderBy(asc(restaurants.name)),
      db.select({ cnt: sql<number>`count(*)::int` }).from(restaurants),
      db.select({ cnt: sql<number>`count(*)::int` }).from(orders),
      db.select({ cnt: sql<number>`count(*)::int` }).from(guests),
      db.select({ cnt: sql<number>`count(*)::int` }).from(messageLogs),
    ])
  const dbLatencyMs = Date.now() - started

  const cf = getCfAccessConfig()
  const adminMap = new Map(allAdmins.map((a) => [a.email.toLowerCase(), a]))
  const authorizedRows = cf.allowedEmails.map((email) => {
    const row = adminMap.get(email)
    return {
      email,
      name: row?.name ?? email,
      hasPin: Boolean(row?.pinHash),
      pinUpdatedAt: row?.pinUpdatedAt ? row.pinUpdatedAt.toISOString() : null,
      lastLoginAt: row?.lastLoginAt ? row.lastLoginAt.toISOString() : null,
      isCurrent: email === admin.email.toLowerCase(),
    }
  })

  const checks = [
    { label: 'Neon Postgres', ok: true, detail: `Connected · Query latency ~${dbLatencyMs} ms` },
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
      detail: process.env.NEXT_PUBLIC_MEDIA_URL?.trim() ? 'Public CDN configured' : 'Check R2 binding / CDN URL',
    },
    {
      label: 'Cron Secret Protection',
      ok: Boolean(process.env.CRON_SECRET?.trim()),
      detail: process.env.CRON_SECRET?.trim()
        ? 'Protected (/api/cron/reminders & /digest)'
        : 'Missing CRON_SECRET',
    },
  ]

  const validTabs = new Set(['general', 'appearance', 'security', 'snapshots', 'emails', 'tools'])
  const initialTab = tab && validTabs.has(tab) ? tab : 'general'

  return (
    <AgencySettingsHub
      initialTab={initialTab as 'general' | 'appearance' | 'security' | 'snapshots' | 'emails' | 'tools'}
      initialSettings={{
        id: settings.id,
        agencyName: settings.agencyName,
        supportEmail: settings.supportEmail,
        primaryColor: settings.primaryColor,
        logoUrl: settings.logoUrl,
        appDomain: settings.appDomain,
        agencyDomain: settings.agencyDomain,
        defaultPlan: settings.defaultPlan,
        defaultTrialDays: settings.defaultTrialDays,
        legalName: settings.legalName,
        gstin: settings.gstin,
        address: settings.address,
        invoicePrefix: settings.invoicePrefix,
        uiTheme: settings.uiTheme,
      }}
      authorizedEmails={authorizedRows}
      currentEmail={admin.email}
      teamDomain={cf.teamDomain}
      snapshots={snapshots}
      outlets={outlets}
      emailTemplates={getCodebaseEmailCatalog()}
      healthChecks={checks}
      counts={{
        restaurants: rCnt[0]?.cnt ?? 0,
        orders: oCnt[0]?.cnt ?? 0,
        guests: gCnt[0]?.cnt ?? 0,
        hotLogs: mCnt[0]?.cnt ?? 0,
      }}
    />
  )
}
