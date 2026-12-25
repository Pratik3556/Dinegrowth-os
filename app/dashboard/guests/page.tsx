import { and, desc, eq, isNotNull, sql } from 'drizzle-orm'
import { PageHeader } from '@/components/ui/brand'
import { GuestsManager, type GuestRow } from '@/components/dashboard/guests-manager'
import { db } from '@/lib/db'
import { bookings, guests } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { hasFeature } from '@/lib/plan-features'
import { istDateString } from '@/lib/format'

export const metadata = { title: 'Guest book' }
export const dynamic = 'force-dynamic'

export default async function GuestsPage() {
  const context = await requireContext('guests:read')
  const restaurantId = context.restaurant.id

  const [guestRows, highPartyRows, exportAllowed] = await Promise.all([
    db
      .select()
      .from(guests)
      .where(eq(guests.restaurantId, restaurantId))
      .orderBy(desc(guests.updatedAt))
      .limit(1000),
    db
      .select({ guestId: bookings.guestId })
      .from(bookings)
      .where(and(eq(bookings.restaurantId, restaurantId), isNotNull(bookings.guestId)))
      .groupBy(bookings.guestId)
      .having(sql`max(${bookings.partySize}) >= 6`),
    hasFeature(restaurantId, 'guests_export'),
  ])

  const highPartyIds = new Set(highPartyRows.map((row) => row.guestId).filter(Boolean) as string[])

  const rows: GuestRow[] = guestRows.map((guest) => ({
    id: guest.id,
    name: guest.name,
    phone: guest.phone,
    email: guest.email,
    birthday: guest.birthday,
    anniversary: guest.anniversary,
    visitCount: guest.visitCount,
    lastVisitAt: guest.lastVisitAt ? guest.lastVisitAt.toISOString() : null,
    tags: guest.tags ?? [],
    marketingOptIn: guest.marketingOptIn,
    notes: guest.notes,
    highParty: highPartyIds.has(guest.id),
  }))

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Guest book · +91 phone-first"
        title="Your regulars, in your own list"
        description="Every booking, feedback and voucher ties to one +91 profile. Segment regulars, win back lapsed guests, spot birthdays this week and export the list whenever you want."
      />
      <GuestsManager
        guests={rows}
        canWrite={can(context.role, 'guests:write')}
        canExport={can(context.role, 'guests:export') && exportAllowed}
        exportUrl="/api/guests/export"
        todayIso={istDateString()}
      />
    </div>
  )
}
