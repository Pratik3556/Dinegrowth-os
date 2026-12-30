import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAgencyAdmin } from '@/lib/agency/auth'
import { readInfraAlerts, writeInfraAlerts } from '@/lib/agency/infrastructure/store'

const schema = z.object({
  id: z.string().min(1),
  action: z.enum(['acknowledge', 'resolve']),
})

export async function POST(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid alert action.' }, { status: 400 })
  }

  const alerts = await readInfraAlerts()
  const target = alerts.find((a) => a.id === parsed.data.id)
  if (!target) {
    return NextResponse.json({ ok: false, error: 'Alert not found.' }, { status: 404 })
  }

  const nowIso = new Date().toISOString()
  target.status = parsed.data.action === 'resolve' ? 'resolved' : 'acknowledged'
  target.updatedAt = nowIso
  if (parsed.data.action === 'resolve') target.resolvedAt = nowIso

  await writeInfraAlerts(alerts)
  return NextResponse.json({ ok: true, alerts })
}
