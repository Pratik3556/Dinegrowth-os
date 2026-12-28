import { NextResponse } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getAgencyAdmin, getAgencySettings } from '@/lib/agency/auth'
import { db } from '@/lib/db'
import { restaurantMembers, restaurants, subscriptions, users } from '@/lib/db/schema'
import { getPlan } from '@/lib/billing'
import { sendEmail } from '@/lib/email/brevo'
import { escapeHtml } from '@/lib/security'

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
  const mail = await sendEmail({
    to: owner.email,
    toName: owner.name ?? restaurant.name,
    restaurantId: restaurant.id,
    kind: 'client_account_welcome_resend',
    subject: `Sign in to ${restaurant.name} — verify your email`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px;background:#f8f6f2;border-radius:16px;color:#241514">
      <p style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#6f605b;margin:0 0 8px">DineGrowth OS · ${escapeHtml(planName)}</p>
      <h2 style="margin:0 0 12px;font-size:22px">Your dashboard is ready</h2>
      <p style="font-size:14px;line-height:1.6;color:#4f413d;margin:0 0 18px">
        Open the link below, enter <strong>${escapeHtml(owner.email)}</strong>, and verify your one-time 6-digit email OTP to manage <strong>${escapeHtml(restaurant.name)}</strong>.
      </p>
      <a href="${escapeHtml(loginUrl)}" style="display:inline-block;background:${escapeHtml(settings.primaryColor)};color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:11px 20px;border-radius:8px">Verify Email &amp; Sign In</a>
      <p style="font-size:12px;color:#6f605b;margin:20px 0 0">Support: ${escapeHtml(settings.supportEmail)}</p>
    </div>`,
  })

  if (mail.status === 'failed') {
    return NextResponse.json(
      { ok: false, error: mail.error ?? 'Failed to send email.' },
      { status: 500 },
    )
  }

  return NextResponse.json({ ok: true, status: mail.status, sentTo: owner.email })
}
