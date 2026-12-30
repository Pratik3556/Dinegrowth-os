import { NextResponse } from 'next/server'
import { getAgencyAdmin } from '@/lib/agency/auth'
import { generateAndSendDailyInfraReport } from '@/lib/agency/infrastructure/daily-report'

export const dynamic = 'force-dynamic'

/**
 * Fetches latest live metrics, builds the daily PDF strictly in memory, emails it to
 * Alert Email Recipients via Brevo, and discards the PDF without saving to DB or R2.
 */
export async function POST() {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const res = await generateAndSendDailyInfraReport({ syncSource: 'manual' })
  if (!res.ok) {
    return NextResponse.json({ ok: false, error: res.error }, { status: 500 })
  }

  return NextResponse.json({
    ok: true,
    recipients: res.recipients,
    fileName: res.fileName,
    sizeBytes: res.sizeBytes,
    messageId: res.messageId,
  })
}
