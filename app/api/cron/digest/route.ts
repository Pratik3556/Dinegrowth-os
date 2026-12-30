import { eq, ne } from 'drizzle-orm'
import { headers } from 'next/headers'
import { db } from '@/lib/db'
import { restaurantMembers, restaurants, subscriptions, users } from '@/lib/db/schema'
import { verifyCronRequest } from '@/lib/cron'
import { getDigestStats } from '@/lib/services/dashboard'
import { sendEmail } from '@/lib/email/brevo'
import { weeklyDigestEmail } from '@/lib/email/templates'
import { addDaysToDateString, formatDateLabel, istDateString } from '@/lib/format'
import { resolveAppUrl } from '@/lib/urls'
import { appendJobRun } from '@/lib/agency/infrastructure/store'

/**
 * Monday 9:00 AM IST owner digest (03:30 UTC). Secured with CRON_SECRET.
 * Vercel Cron calls this weekly; an external scheduler can hit it with the same bearer token.
 */
export async function GET(request: Request) {
  const check = verifyCronRequest(request)
  if (!check.ok) return Response.json({ error: check.error }, { status: check.status })

  const startedAt = Date.now()
  const appUrl = resolveAppUrl(await headers())
  const now = new Date()
  const from = new Date(now.getTime() - 7 * 86_400_000)
  const today = istDateString(now)
  const weekLabel = `${formatDateLabel(addDaysToDateString(today, -6))} – ${formatDateLabel(today, { year: true })}`

  const rows = await db
    .select({
      restaurant: restaurants,
      ownerName: users.name,
      ownerEmail: users.email,
    })
    .from(restaurants)
    .innerJoin(subscriptions, eq(subscriptions.restaurantId, restaurants.id))
    .leftJoin(
      restaurantMembers,
      eq(restaurantMembers.restaurantId, restaurants.id),
    )
    .leftJoin(users, eq(users.id, restaurantMembers.userId))
    .where(ne(subscriptions.status, 'cancelled'))

  // Keep one recipient per outlet: its notification inbox, addressed to the first owner we found.
  const perRestaurant = new Map<
    string,
    { restaurant: typeof restaurants.$inferSelect; ownerName: string | null }
  >()
  for (const row of rows) {
    const existing = perRestaurant.get(row.restaurant.id)
    if (!existing) {
      perRestaurant.set(row.restaurant.id, { restaurant: row.restaurant, ownerName: row.ownerName ?? null })
    } else if (!existing.ownerName && row.ownerName) {
      existing.ownerName = row.ownerName
    }
  }

  let sent = 0
  let failed = 0
  const errors: string[] = []

  for (const { restaurant, ownerName } of perRestaurant.values()) {
    if (!restaurant.notificationEmail) continue
    try {
      const stats = await getDigestStats(restaurant.id, from, now)
      const mail = weeklyDigestEmail({
        restaurantName: restaurant.name,
        ownerName: ownerName ?? 'there',
        weekLabel,
        stats,
        baseUrl: appUrl,
      })
      const result = await sendEmail({
        to: restaurant.notificationEmail,
        toName: ownerName ?? undefined,
        subject: mail.subject,
        html: mail.html,
        restaurantId: restaurant.id,
        kind: 'weekly_digest',
      })
      if (result.status === 'failed') {
        failed++
        if (errors.length < 5) errors.push(`${restaurant.slug}: ${result.error}`)
      } else {
        sent++
      }
    } catch (error) {
      failed++
      if (errors.length < 5) errors.push(`${restaurant.slug}: ${(error as Error).message}`)
    }
  }

  await appendJobRun({
    jobKey: 'cron_digest',
    status: failed > 0 && sent === 0 ? 'failed' : 'ok',
    durationMs: Date.now() - startedAt,
    summary: { outlets: perRestaurant.size, sent, failed },
    error: errors.length > 0 ? errors.join('; ').slice(0, 260) : null,
  })

  return Response.json({ ok: true, weekLabel, outlets: perRestaurant.size, sent, failed, errors })
}

export const dynamic = 'force-dynamic'
export const revalidate = 0
