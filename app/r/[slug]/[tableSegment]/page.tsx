import { cookies, headers } from 'next/headers'
import { and, eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { SiteExperience } from '@/components/site/site-experience'
import { DineInOrderBar } from '@/components/site/dinein-order-bar'
import { SiteFooter } from '@/components/site/site-footer'
import type { BookingDateOption } from '@/components/site/booking-dialog'
import { db } from '@/lib/db'
import { restaurantTables } from '@/lib/db/schema'
import {
  DEFAULT_SLOT_RULES,
  getBookingSettingsRow,
  getPublicMenu,
  getPublicRestaurant,
  toRestaurantView,
  toSlotRules,
} from '@/lib/services/public'
import { brandingCssVars, resolveBranding, resolveOrderConfig } from '@/lib/branding'
import { tablePinCookieName, verifyTablePinProof } from '@/lib/table-pin'
import { addDaysToDateString, istDateString } from '@/lib/format'

export const dynamic = 'force-dynamic'

function buildDateOptions(today: string, advanceDays: number): BookingDateOption[] {
  const count = Math.max(1, Math.min(10, advanceDays + 1))
  return Array.from({ length: count }, (_, index) => {
    const value = addDaysToDateString(today, index)
    const date = new Date(`${value}T00:00:00Z`)
    return {
      value,
      weekday: new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', weekday: 'short' }).format(date),
      day: new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', day: 'numeric' }).format(date),
      month: new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', month: 'short' }).format(date),
    }
  })
}

export default async function DineInTablePage({
  params,
}: {
  params: Promise<{ slug: string; tableSegment: string }>
}) {
  const { slug, tableSegment } = await params
  if (!tableSegment.startsWith('dine-')) notFound()
  const uniqueCode = tableSegment.slice('dine-'.length).trim()
  if (!uniqueCode) notFound()

  const restaurant = await getPublicRestaurant(slug)
  if (!restaurant) notFound()

  const [table] = await db
    .select()
    .from(restaurantTables)
    .where(
      and(
        eq(restaurantTables.restaurantId, restaurant.id),
        eq(restaurantTables.qrCode, uniqueCode),
        eq(restaurantTables.isActive, true),
      ),
    )
    .limit(1)
  if (!table) notFound()

  const [categories, settingsRow, jar] = await Promise.all([
    getPublicMenu(restaurant.id),
    getBookingSettingsRow(restaurant.id),
    cookies(),
    headers(),
  ])

  const rules = settingsRow ? toSlotRules(settingsRow) : DEFAULT_SLOT_RULES
  const today = istDateString()
  const maxDate = addDaysToDateString(today, rules.advanceDays)
  const dateOptions = buildDateOptions(today, rules.advanceDays)
  const view = toRestaurantView(restaurant)
  const branding = resolveBranding(restaurant.branding)
  const orderConfig = resolveOrderConfig(restaurant.orderConfig)
  const themeVars = brandingCssVars(branding)

  const proof = verifyTablePinProof(jar.get(tablePinCookieName(restaurant.id))?.value, restaurant.id)
  const whatsappDigits = restaurant.whatsappNumber.replace(/\D/g, '')
  const enquiryWhatsapp = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
    `Hi ${restaurant.name}, I'm seated at table ${table.label}.`,
  )}`

  return (
    <div style={themeVars as React.CSSProperties} className="min-h-screen bg-paper text-ink">
      <div
        className="px-4 py-2 text-center text-[12.5px] font-medium text-white"
        style={{ background: branding.primaryColor }}
      >
        Dine-in menu · Table <strong>{table.label}</strong> ({table.zone})
        {!proof.valid ? ' · Ask your waiter, host, or manager for today’s 4-digit PIN to order' : ' · Verified'}
      </div>

      <SiteExperience
        restaurant={view}
        categories={categories}
        dateOptions={dateOptions}
        minDate={today}
        maxDate={maxDate}
        minPartySize={rules.minPartySize}
        maxPartySize={rules.maxPartySize}
        showBottomBar={!orderConfig.enableDineInOrdering || orderConfig.orderFlow === 'waiter_only'}
      />

      <SiteFooter
        restaurant={view}
        whatsappHref={enquiryWhatsapp}
        socialLinks={branding.showSocials ? restaurant.socialLinks : undefined}
      />

      {orderConfig.enableDineInOrdering ? (
        <DineInOrderBar
          slug={restaurant.slug}
          restaurantName={restaurant.name}
          categories={categories}
          initialTable={table.label}
          tableCode={table.qrCode}
          pinRequired
          initialPinVerified={proof.valid}
          orderFlow={orderConfig.orderFlow}
          gstPercent={orderConfig.gstPercent}
          serviceChargePercent={orderConfig.serviceChargePercent}
          requireTableNumber={orderConfig.requireTableNumber}
          requireGuestPhone={orderConfig.requireGuestPhone}
          autoOpenOrder={!proof.valid}
        />
      ) : null}
    </div>
  )
}
