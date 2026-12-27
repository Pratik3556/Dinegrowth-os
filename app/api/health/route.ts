import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { brevoConfigured } from '@/lib/email/config'
import { zacxIsConfigured } from '@/lib/whatsapp'
import { razorpayConfigured } from '@/lib/billing'
import { r2IsConfigured } from '@/lib/storage/r2'

export const dynamic = 'force-dynamic'

export async function GET() {
  const startedAt = Date.now()
  let database: 'connected' | 'degraded' = 'connected'

  try {
    await db.execute(sql`select 1`)
  } catch {
    database = 'degraded'
  }

  const ok = database === 'connected'

  return Response.json(
    {
      ok,
      status: ok ? 'healthy' : 'degraded',
      database,
      databaseConfigured: Boolean(process.env.DATABASE_URL?.trim()),
      latencyMs: Date.now() - startedAt,
      integrations: {
        email: brevoConfigured() ? 'live' : 'unconfigured',
        whatsapp: zacxIsConfigured() ? 'zacx_live' : 'unconfigured',
        billing: razorpayConfigured() ? 'live' : 'manual_invoice',
        storage: (await r2IsConfigured()) ? 'r2' : 'local',
        cron: Boolean(process.env.CRON_SECRET) ? 'configured' : 'missing',
      },
      timestamp: new Date().toISOString(),
    },
    {
      status: ok ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' },
    },
  )
}
