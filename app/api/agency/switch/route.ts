import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import {
  clearAgencyActiveSubAccount,
  getAgencyAdmin,
  setAgencyActiveSubAccount,
} from '@/lib/agency/auth'
import { db } from '@/lib/db'
import { restaurants } from '@/lib/db/schema'

const switchSchema = z.object({
  restaurantId: z.string().uuid(),
})

export async function POST(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const parsed = switchSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid sub-account ID.' }, { status: 400 })
  }

  const [restaurant] = await db
    .select({ id: restaurants.id })
    .from(restaurants)
    .where(eq(restaurants.id, parsed.data.restaurantId))
    .limit(1)

  if (!restaurant) {
    return NextResponse.json({ ok: false, error: 'Sub-account not found.' }, { status: 404 })
  }

  await setAgencyActiveSubAccount(restaurant.id)
  return NextResponse.json({ ok: true, redirect: '/dashboard' })
}

export async function DELETE() {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  await clearAgencyActiveSubAccount()
  return NextResponse.json({ ok: true, redirect: '/agency' })
}
