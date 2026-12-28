import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { getAgencyAdmin } from '@/lib/agency/auth'
import {
  applySnapshotToRestaurant,
  captureSnapshotFromRestaurant,
  listAgencySnapshots,
} from '@/lib/agency/snapshots'
import { db } from '@/lib/db'
import { agencySnapshots } from '@/lib/db/schema'

const createSchema = z.object({
  sourceRestaurantId: z.string().uuid(),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(240).optional(),
  category: z.string().trim().max(40).optional(),
})

const applySchema = z.object({
  snapshotId: z.string().uuid(),
  targetRestaurantId: z.string().uuid(),
  applyBranding: z.boolean().default(true),
  applyMenu: z.boolean().default(true),
})

const deleteSchema = z.object({ id: z.string().uuid() })

export async function GET() {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  const snapshots = await listAgencySnapshots()
  return NextResponse.json({ ok: true, snapshots })
}

export async function POST(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const parsed = createSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid input.' }, { status: 400 })
  }

  const res = await captureSnapshotFromRestaurant(parsed.data)
  if (!res.ok) return NextResponse.json(res, { status: 404 })
  return NextResponse.json(res, { status: 201 })
}

export async function PATCH(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const parsed = applySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid snapshot request.' }, { status: 400 })
  }

  const res = await applySnapshotToRestaurant(parsed.data.snapshotId, parsed.data.targetRestaurantId, {
    applyBranding: parsed.data.applyBranding,
    applyMenu: parsed.data.applyMenu,
  })
  if (!res.ok) return NextResponse.json(res, { status: 404 })
  return NextResponse.json(res)
}

export async function DELETE(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const parsed = deleteSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Invalid ID.' }, { status: 400 })

  await db.delete(agencySnapshots).where(eq(agencySnapshots.id, parsed.data.id))
  return NextResponse.json({ ok: true })
}
