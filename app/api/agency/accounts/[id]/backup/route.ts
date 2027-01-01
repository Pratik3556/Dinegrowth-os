import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAgencyAdmin } from '@/lib/agency/auth'
import { exportRestaurantBackup } from '@/lib/agency/backup'

const uuidSchema = z.string().uuid()

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const admin = await getAgencyAdmin()
  if (!admin) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }
  if (admin.role !== 'super_admin') {
    return NextResponse.json(
      { ok: false, error: 'Only a Super Admin can download full outlet backups.' },
      { status: 403 },
    )
  }

  const { id } = await context.params
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ ok: false, error: 'Invalid account ID.' }, { status: 400 })
  }

  const result = await exportRestaurantBackup(id)
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 404 })
  }

  const body = JSON.stringify(result.backup, null, 2)
  return new NextResponse(body, {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="${result.filename}"`,
      'cache-control': 'no-store',
    },
  })
}
