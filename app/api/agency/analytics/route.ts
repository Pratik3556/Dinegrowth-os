import { NextResponse } from 'next/server'
import { getAgencyAdmin } from '@/lib/agency/auth'
import { getRichAgencyAnalytics, type AnalyticsRange } from '@/lib/agency/analytics'

const VALID_RANGES = new Set<AnalyticsRange>(['7d', '30d', '90d'])

export async function GET(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const raw = (searchParams.get('range') ?? '30d') as AnalyticsRange
  const range: AnalyticsRange = VALID_RANGES.has(raw) ? raw : '30d'

  const data = await getRichAgencyAnalytics(range)
  return NextResponse.json({ ok: true, data })
}
