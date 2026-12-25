import { asc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { guests } from '@/lib/db/schema'
import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { hasFeature } from '@/lib/plan-features'
import { toCsv } from '@/lib/csv'
import { istDateString } from '@/lib/format'
import { NextResponse } from 'next/server'

/** Spreadsheet apps execute cells that start with = + - @, so free-text exports get a leading quote. */
function safe(value: string | null | undefined): string {
  if (!value) return ''
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
}

export async function GET() {
  const context = await getContext()
  if (!context) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
  if (!can(context.role, 'guests:export')) {
    return NextResponse.json({ error: 'Your role cannot export the guest book.' }, { status: 403 })
  }
  if (!(await hasFeature(context.restaurant.id, 'guests_export'))) {
    return NextResponse.json({ error: 'CSV export is part of Growth partnership.' }, { status: 402 })
  }

  const rows = await db
    .select()
    .from(guests)
    .where(eq(guests.restaurantId, context.restaurant.id))
    .orderBy(asc(guests.createdAt))

  const csv = toCsv([
    ['Name', 'Phone', 'Email', 'Birthday', 'Anniversary', 'Visits', 'Last visit', 'Tags', 'Marketing opt-in', 'Source', 'Notes'],
    ...rows.map((guest) => [
      safe(guest.name),
      guest.phone,
      guest.email ?? '',
      guest.birthday ?? '',
      guest.anniversary ?? '',
      guest.visitCount,
      guest.lastVisitAt ? guest.lastVisitAt.toISOString() : '',
      safe((guest.tags ?? []).join('|')),
      guest.marketingOptIn ? 'true' : 'false',
      guest.source ?? '',
      safe(guest.notes),
    ]),
  ])

  return new NextResponse(`\uFEFF${csv}`, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="guests-${context.restaurant.slug}-${istDateString()}.csv"`,
      'cache-control': 'no-store',
    },
  })
}
