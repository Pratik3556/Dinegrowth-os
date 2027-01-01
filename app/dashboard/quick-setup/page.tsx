import { count, eq } from 'drizzle-orm'
import { PageHeader } from '@/components/ui/brand'
import { QuickSetupWizard } from '@/components/dashboard/quick-setup-wizard'
import { db } from '@/lib/db'
import {
  bookingSettings,
  menuItems,
  restaurantMembers,
  restaurantTables,
} from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { readPaymentConfig } from '@/lib/upi'

export const metadata = { title: 'Quick Setup' }
export const dynamic = 'force-dynamic'

export default async function QuickSetupPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>
}) {
  const [{ welcome }, context] = await Promise.all([
    searchParams,
    requireContext('settings:write'),
  ])
  const { restaurant, user } = context

  const [tableCountRow] = await db
    .select({ value: count() })
    .from(restaurantTables)
    .where(eq(restaurantTables.restaurantId, restaurant.id))

  const [dishCountRow] = await db
    .select({ value: count() })
    .from(menuItems)
    .where(eq(menuItems.restaurantId, restaurant.id))

  const [staffCountRow] = await db
    .select({ value: count() })
    .from(restaurantMembers)
    .where(eq(restaurantMembers.restaurantId, restaurant.id))

  const [bookingCfg] = await db
    .select()
    .from(bookingSettings)
    .where(eq(bookingSettings.restaurantId, restaurant.id))
    .limit(1)

  const payCfg = readPaymentConfig(restaurant.branding)
  const socials = (restaurant.socialLinks ?? {}) as Record<string, string | undefined>
  const windows = bookingCfg?.serviceWindows ?? []
  const lunch = windows.find((w) => w.name.toLowerCase().includes('lunch'))
  const dinner = windows.find((w) => w.name.toLowerCase().includes('dinner'))

  return (
    <div className="grid gap-4">
      <PageHeader
        eyebrow="Guided Launch"
        title="Quick Setup"
        description="Set up your tables, menu, team invites, UPI payments, links, and booking hours from one page."
      />

      <QuickSetupWizard
        restaurantName={restaurant.name}
        ownerEmail={user.email}
        welcome={welcome === '1'}
        existingCounts={{
          tables: Number(tableCountRow?.value ?? 0),
          dishes: Number(dishCountRow?.value ?? 0),
          staff: Number(staffCountRow?.value ?? 0),
        }}
        defaults={{
          upiId: payCfg.upiId ?? '',
          merchantName: payCfg.merchantName ?? restaurant.name,
          googleReviewUrl: restaurant.googleReviewUrl ?? '',
          googleMapsUrl: restaurant.googleMapsUrl ?? '',
          instagram: socials.instagram ?? '',
          operatingHours: restaurant.operatingHours ?? '12:00–15:00, 19:00–23:00',
          gstin: restaurant.gstin ?? '',
          slotIntervalMinutes: bookingCfg?.slotIntervalMinutes ?? 30,
          maxCoversPerSlot: bookingCfg?.maxCoversPerSlot ?? 24,
          maxPartySize: bookingCfg?.maxPartySize ?? 12,
          autoConfirm: bookingCfg?.autoConfirm ?? true,
          lunchStart: lunch?.start ?? '12:00',
          lunchEnd: lunch?.end ?? '15:00',
          dinnerStart: dinner?.start ?? '19:00',
          dinnerEnd: dinner?.end ?? '23:00',
        }}
      />
    </div>
  )
}
