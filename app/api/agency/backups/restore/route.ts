import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAgencyAdmin } from '@/lib/agency/auth'
import { restoreRestaurantBackup } from '@/lib/agency/backup'

const uuidSchema = z.string().uuid()

export async function POST(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }
  if (admin.role !== 'super_admin') {
    return NextResponse.json(
      { ok: false, error: 'Only a Super Admin can restore outlet backups.' },
      { status: 403 },
    )
  }

  const rawBody = (await request.json().catch(() => null)) as
    | { backup?: unknown; targetRestaurantId?: unknown }
    | null
  if (!rawBody || typeof rawBody !== 'object') {
    return NextResponse.json({ ok: false, error: 'Invalid JSON backup payload.' }, { status: 400 })
  }

  // Accept either { backup: {...}, targetRestaurantId?: string } or a raw backup object directly
  const payload = 'backup' in rawBody && rawBody.backup ? rawBody.backup : rawBody
  let targetRestaurantId: string | undefined
  if (rawBody.targetRestaurantId !== undefined && rawBody.targetRestaurantId !== null && rawBody.targetRestaurantId !== '') {
    const parsedTarget = uuidSchema.safeParse(rawBody.targetRestaurantId)
    if (!parsedTarget.success) {
      return NextResponse.json({ ok: false, error: 'Invalid target account ID.' }, { status: 400 })
    }
    targetRestaurantId = parsedTarget.data
  }

  try {
    const result = await restoreRestaurantBackup(payload, { targetRestaurantId })
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 400 })
    }
    return NextResponse.json(result, { status: 200 })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected error while restoring backup.'
    return NextResponse.json({ ok: false, error: `Restore failed: ${message}` }, { status: 500 })
  }
}
