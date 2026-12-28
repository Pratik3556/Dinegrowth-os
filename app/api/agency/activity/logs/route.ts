import { NextResponse } from 'next/server'
import { getAgencyAdmin } from '@/lib/agency/auth'
import {
  archiveOverflowEmailLogs,
  HOT_LOG_LIMIT,
  queryHybridEmailLogs,
} from '@/lib/agency/sheet-archive'

const VALID_SIZES = new Set([20, 50, 100])
const VALID_STATUS = new Set(['all', 'sent', 'failed', 'dry_run'])

export async function GET(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const rawPage = Number(searchParams.get('page') ?? '1')
  const rawSize = Number(searchParams.get('pageSize') ?? '20')
  const rawStatus = searchParams.get('status') ?? 'all'

  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1
  const pageSize = (VALID_SIZES.has(rawSize) ? rawSize : 20) as 20 | 50 | 100
  const status = (VALID_STATUS.has(rawStatus) ? rawStatus : 'all') as
    | 'all'
    | 'sent'
    | 'failed'
    | 'dry_run'

  const result = await queryHybridEmailLogs({ page, pageSize, status })
  return NextResponse.json({ ok: true, hotLimit: HOT_LOG_LIMIT, ...result })
}

export async function POST() {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const result = await archiveOverflowEmailLogs(HOT_LOG_LIMIT)
  return NextResponse.json(result, { status: result.ok ? 200 : 500 })
}
