import { NextResponse } from 'next/server'
import { getAgencyAdmin } from '@/lib/agency/auth'
import { getInfraDashboardPayload } from '@/lib/agency/infrastructure/collector'

export const dynamic = 'force-dynamic'

/** Returns cached R2 infrastructure snapshot (zero Neon queries on passive page loads!). */
export async function GET() {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const data = await getInfraDashboardPayload()
  return NextResponse.json({ ok: true, data }, { headers: { 'Cache-Control': 'private, no-store' } })
}
