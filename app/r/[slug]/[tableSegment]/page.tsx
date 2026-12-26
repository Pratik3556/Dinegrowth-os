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
import Link from 'next/link'
import { brandingCssVars, resolveBranding, resolveOrderConfig } from '@/lib/branding'
import {
  DEMO_BRANDING,
  DEMO_CATEGORIES,
  DEMO_ORDER_CONFIG,
  DEMO_RESTAURANT_ID,
  DEMO_RESTAURANT_VIEW,
  DEMO_SOCIALS,
  DEMO_TABLES,
  DEMO_TABLE_PIN,
  isDemoSlug,
} from '@/lib/demo-outlet'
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

  // Pure in-memory demo QR flow (/r/dinegrowth-example/dine-DEMO1)
  if (isDemoSlug(slug)) {
    const demoTable = DEMO_TABLES[uniqueCode.toUpperCase()] ?? {
      label: 'T1',
      zone: 'Main Dining',
      qrCode: uniqueCode.toUpperCase(),
    }
    const jar = await cookies()
    const proof = verifyTablePinProof(jar.get(tablePinCookieName(DEMO_RESTAURANT_ID))?.value, DEMO_RESTAURANT_ID)
    const today = istDateString()
    const maxDate = addDaysToDateString(today, 14)
    const dateOptions = buildDateOptions(today, 14)
    const themeVars = brandingCssVars(DEMO_BRANDING)
    const demoWa = `https://wa.me/${DEMO_RESTAURANT_VIEW.whatsappNumber}?text=${encodeURIComponent(
      `Hi, testing DineGrowth demo table ${demoTable.label}.`,
    )}`

    return (
      <div style={themeVars as React.CSSProperties} className="min-h-screen bg-paper text-ink">
        <div
          className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 px-4 py-2 text-center text-[12px] font-medium text-white"
          style={{ background: DEMO_BRANDING.primaryColor }}
        >
          <span>
            <strong>Sandbox Table QR</strong> · Table <strong>{demoTable.label}</strong> ({demoTable.zone}) · Demo PIN:{' '}
            <code className="rounded bg-white/20 px-1.5 py-0.5 font-mono font-bold">{DEMO_TABLE_PIN}</code>
          </span>
          <Link href="/signup" className="font-semibold underline underline-offset-2 hover:text-white/90">
            Create your real outlet →
          </Link>
        </div>

        <SiteExperience
          restaurant={DEMO_RESTAURANT_VIEW}
          categories={DEMO_CATEGORIES}
          dateOptions={dateOptions}
          minDate={today}
          maxDate={maxDate}
          minPartySize={1}
          maxPartySize={12}
          showBottomBar={false}
        />

        <SiteFooter
          restaurant={DEMO_RESTAURANT_VIEW}
          whatsappHref={demoWa}
          socialLinks={DEMO_SOCIALS}
        />

        <DineInOrderBar
          slug={DEMO_RESTAURANT_VIEW.slug}
          restaurantName={DEMO_RESTAURANT_VIEW.name}
          categories={DEMO_CATEGORIES}
          initialTable={demoTable.label}
          tableCode={demoTable.qrCode}
          pinRequired
          initialPinVerified={proof.valid}
          orderFlow={DEMO_ORDER_CONFIG.orderFlow}
          gstPercent={DEMO_ORDER_CONFIG.gstPercent}
          serviceChargePercent={DEMO_ORDER_CONFIG.serviceChargePercent}
          requireTableNumber={DEMO_ORDER_CONFIG.requireTableNumber}
          requireGuestPhone={DEMO_ORDER_CONFIG.requireGuestPhone}
          autoOpenOrder={!proof.valid}
        />
      </div>
    )
  }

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
