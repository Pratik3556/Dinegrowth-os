import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { getAgencyAdmin, getAgencySettings } from '@/lib/agency/auth'
import { db } from '@/lib/db'
import { restaurants } from '@/lib/db/schema'
import { randomToken } from '@/lib/security'

const uuidSchema = z.string().uuid()

/** Generates (or returns) a unique shareable public onboarding checklist link for the client. */
export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const { id } = await context.params
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ ok: false, error: 'Invalid ID.' }, { status: 400 })
  }

  const [[existing], settings] = await Promise.all([
    db
      .select({ id: restaurants.id, onboardingToken: restaurants.onboardingToken })
      .from(restaurants)
      .where(eq(restaurants.id, id))
      .limit(1),
    getAgencySettings(),
  ])
  if (!existing) return NextResponse.json({ ok: false, error: 'Outlet not found.' }, { status: 404 })

  let token = existing.onboardingToken
  if (!token) {
    token = randomToken(18)
    await db
      .update(restaurants)
      .set({ onboardingToken: token })
      .where(eq(restaurants.id, id))
  }

  return NextResponse.json({
    ok: true,
    token,
    url: `https://${settings.appDomain}/onboarding-status/${token}`,
  })
}
