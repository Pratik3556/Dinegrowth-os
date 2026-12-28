import { NextResponse } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getAgencyAdmin, getAgencySettings } from '@/lib/agency/auth'
import { db } from '@/lib/db'
import { restaurantMembers, restaurants, subscriptions, users } from '@/lib/db/schema'
import { getPlan } from '@/lib/billing'
import { sendEmail } from '@/lib/email/brevo'
import { clientWelcomeResendEmail } from '@/lib/email/templates'

const uuidSchema = z.string().uuid()

/** Re-sends the welcome / OTP sign-in instructions email to the restaurant owner. */
export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const { id } = await context.params
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ ok: false, error: 'Invalid account ID.' }, { status: 400 })
  }

  const [[restaurant], [owner], [sub], settings] = await Promise.all([
    db.select().from(restaurants).where(eq(restaurants.id, id)).limit(1),
    db
      .select({ email: users.email, name: users.name })
      .from(restaurantMembers)
      .innerJoin(users, eq(users.id, restaurantMembers.userId))
      .where(and(eq(restaurantMembers.restaurantId, id), eq(restaurantMembers.role, 'owner')))
      .limit(1),
    db.select().from(subscriptions).where(eq(subscriptions.restaurantId, id)).limit(1),
    getAgencySettings(),
  ])

  if (!restaurant || !owner) {
    return NextResponse.json({ ok: false, error: 'Outlet or owner not found.' }, { status: 404 })
  }

  const planName = getPlan(sub?.plan ?? 'digital_setup').name
  const loginUrl = `https://${settings.appDomain}/login`
  const tpl = clientWelcomeResendEmail({
    restaurantName: restaurant.name,
    ownerEmail: owner.email,
    planName,
    loginUrl,
    supportEmail: settings.supportEmail,
  })
  const mail = await sendEmail({
    to: owner.email,
    toName: owner.name ?? restaurant.name,
    restaurantId: restaurant.id,
    kind: 'client_account_welcome_resend',
    subject: tpl.subject,
    html: tpl.html,
  })

  if (mail.status === 'failed') {
    return NextResponse.json(
      { ok: false, error: mail.error ?? 'Failed to send email.' },
      { status: 500 },
    )
  }

  return NextResponse.json({ ok: true, status: mail.status, sentTo: owner.email })
}
