import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { getMyActiveShift, listStaffShiftsSummary, updateShiftAction } from '@/lib/services/shifts'

export const dynamic = 'force-dynamic'

export async function GET() {
  const context = await getContext()
  if (!context) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const myShift = await getMyActiveShift(context.restaurant.id, context.user.id)
  if (can(context.role, 'shifts:read')) {
    const summary = await listStaffShiftsSummary(context.restaurant.id)
    return Response.json({ myShift, ...summary }, { headers: { 'Cache-Control': 'no-store' } })
  }
  return Response.json({ myShift }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  const context = await getContext()
  if (!context) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  let body: { action?: 'clock_in' | 'start_break' | 'end_break' | 'clock_out' }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const allowed = new Set(['clock_in', 'start_break', 'end_break', 'clock_out'])
  if (!body.action || !allowed.has(body.action)) {
    return Response.json({ error: 'Invalid shift action.' }, { status: 400 })
  }

  const result = await updateShiftAction(context.restaurant.id, context.user.id, body.action)
  if (!result.ok) return Response.json({ error: result.error }, { status: 400 })
  return Response.json({ ok: true, shift: result.shift })
}
