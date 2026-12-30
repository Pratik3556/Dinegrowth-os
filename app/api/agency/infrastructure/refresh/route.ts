import { NextResponse } from 'next/server'
import { getAgencyAdmin } from '@/lib/agency/auth'
import {
  collectInfrastructureSnapshot,
  getInfraDashboardPayload,
} from '@/lib/agency/infrastructure/collector'

export const dynamic = 'force-dynamic'

/** Runs a manual refresh with cooldown (protects Neon compute & provider API rate limits). */
export async function POST() {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const res = await collectInfrastructureSnapshot({
    syncSource: 'manual',
    includeDbQuery: true,
    sendAlertEmails: true,
    forceFxRefresh: false,
  })

  if (!res.ok) {
    return NextResponse.json(
      { ok: false, error: res.error, cooldownRemainingSeconds: res.cooldownRemainingSeconds },
      { status: 429 },
    )
  }

  const data = await getInfraDashboardPayload()
  return NextResponse.json({
    ok: true,
    emailedAlerts: res.emailedAlerts,
    data,
  })
}
