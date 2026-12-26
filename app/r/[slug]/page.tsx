import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { SiteExperience } from '@/components/site/site-experience'
import { DineInOrderBar } from '@/components/site/dinein-order-bar'
import { EnquirySection } from '@/components/site/enquiry-form'
import { SiteFooter } from '@/components/site/site-footer'
import type { BookingDateOption } from '@/components/site/booking-dialog'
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
  DEMO_RESTAURANT_VIEW,
  DEMO_SOCIALS,
  DEMO_TABLE_PIN,
  isDemoSlug,
} from '@/lib/demo-outlet'
import { addDaysToDateString, istDateString } from '@/lib/format'
import { resolveAppUrl } from '@/lib/urls'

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

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  if (isDemoSlug(slug)) {
    return {
      title: `${DEMO_RESTAURANT_VIEW.name} — Interactive Demo | DineGrowth`,
      description: DEMO_RESTAURANT_VIEW.description,
      alternates: { canonical: `/r/${DEMO_RESTAURANT_VIEW.slug}` },
      openGraph: {
        title: `${DEMO_RESTAURANT_VIEW.name} — Interactive Demo`,
        description: DEMO_RESTAURANT_VIEW.description ?? undefined,
        images: [{ url: '/images/example-cover.jpg', width: 1200, height: 630, alt: DEMO_RESTAURANT_VIEW.name }],
      },
    }
  }
  const restaurant = await getPublicRestaurant(slug)
  if (!restaurant) return { title: 'Restaurant not found' }

  const place = [restaurant.locality, restaurant.city].filter(Boolean).join(', ')
  const title = `${restaurant.name} — Menu & Table Booking in ${place}`
  const description =
    restaurant.description ??
    `${restaurant.name} in ${place}. See the live menu with prices in ₹ and book a table directly. ${restaurant.cuisine}.`
  const image = restaurant.coverImageUrl || '/images/example-cover.jpg'

  return {
    title,
    description,
    alternates: { canonical: `/r/${restaurant.slug}` },
    openGraph: {
      title,
      description,
      type: 'website',
      locale: 'en_IN',
      images: [{ url: image, width: 1200, height: 630, alt: restaurant.name }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  }
}

export default async function RestaurantPublicPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ lref?: string; src?: string; book?: string; table?: string }>
}) {
  const { slug } = await params
  const query = await searchParams
  const today = istDateString()
  const appUrl = resolveAppUrl(await headers())
  const linkCode = query.lref?.slice(0, 16)

  // Pure in-memory interactive demo sandbox (zero DB reads or writes)
  if (isDemoSlug(slug)) {
    const maxDate = addDaysToDateString(today, 14)
    const dateOptions = buildDateOptions(today, 14)
    const themeVars = brandingCssVars(DEMO_BRANDING)
    const demoWa = `https://wa.me/${DEMO_RESTAURANT_VIEW.whatsappNumber}?text=${encodeURIComponent(
      `Hi, I tried the DineGrowth demo restaurant!`,
    )}`

    return (
      <div style={themeVars as React.CSSProperties} className="min-h-screen bg-paper text-ink">
        <div
          className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 text-center text-[12px] font-medium text-white"
          style={{ background: DEMO_BRANDING.primaryColor }}
        >
          <span>
            <strong>Sandbox Demo</strong> — no real orders, bookings, or charges. Demo Table PIN:{' '}
            <code className="rounded bg-white/20 px-1.5 py-0.5 font-mono font-bold">{DEMO_TABLE_PIN}</code>
          </span>
          <Link href={`/r/${DEMO_RESTAURANT_VIEW.slug}/dine-DEMO1`} className="underline underline-offset-2 hover:text-white/90">
            Try Table QR
          </Link>
          <span aria-hidden="true">·</span>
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
          linkCode={linkCode}
          initialOpenBooking={query.book === '1'}
          showBottomBar={false}
        />
        <EnquirySection
          slug={DEMO_RESTAURANT_VIEW.slug}
          restaurantName={DEMO_RESTAURANT_VIEW.name}
          whatsappHref={demoWa}
          linkCode={linkCode}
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
          initialTable={query.table?.slice(0, 20) || 'T1'}
          orderFlow={DEMO_ORDER_CONFIG.orderFlow}
          gstPercent={DEMO_ORDER_CONFIG.gstPercent}
          serviceChargePercent={DEMO_ORDER_CONFIG.serviceChargePercent}
          requireTableNumber={DEMO_ORDER_CONFIG.requireTableNumber}
          requireGuestPhone={DEMO_ORDER_CONFIG.requireGuestPhone}
          pinRequired
          initialPinVerified={false}
        />
      </div>
    )
  }

  const restaurant = await getPublicRestaurant(slug)
  if (!restaurant) notFound()

  const [categories, settingsRow] = await Promise.all([
    getPublicMenu(restaurant.id),
    getBookingSettingsRow(restaurant.id),
  ])

  const rules = settingsRow ? toSlotRules(settingsRow) : DEFAULT_SLOT_RULES
  const maxDate = addDaysToDateString(today, rules.advanceDays)
  const dateOptions = buildDateOptions(today, rules.advanceDays)
  const view = toRestaurantView(restaurant)
  const whatsappDigits = restaurant.whatsappNumber.replace(/\D/g, '')
  const enquiryWhatsapp = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
    `Hi ${restaurant.name}, I'd like to enquire about a private dining event.`,
  )}`

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    '@id': `${appUrl}/r/${restaurant.slug}#restaurant`,
    name: restaurant.name,
    description: restaurant.description ?? undefined,
    servesCuisine: restaurant.cuisine.split('·').map((s) => s.trim()),
    priceRange: '₹₹',
    telephone: restaurant.phone,
    url: `${appUrl}/r/${restaurant.slug}`,
    image: `${appUrl}${restaurant.coverImageUrl || '/images/example-cover.jpg'}`,
    acceptsReservations: restaurant.isAcceptingBookings,
    openingHours: restaurant.operatingHours ?? undefined,
    hasMenu: {
      '@type': 'Menu',
      hasMenuSection: categories.map((category) => ({
        '@type': 'MenuSection',
        name: category.name,
        description: category.description ?? undefined,
        hasMenuItem: category.items.map((item) => ({
          '@type': 'MenuItem',
          name: item.name,
          description: item.description ?? undefined,
          suitableForDiet:
            item.diet === 'veg' || item.diet === 'jain'
              ? ['https://schema.org/VegetarianDiet']
              : undefined,
          offers: {
            '@type': 'Offer',
            price: item.priceInr,
            priceCurrency: 'INR',
          },
        })),
      })),
    },
    address: {
      '@type': 'PostalAddress',
      streetAddress: restaurant.locality ?? undefined,
      addressLocality: restaurant.city,
      addressCountry: 'IN',
    },
  }

  const branding = resolveBranding(restaurant.branding)
  const orderConfig = resolveOrderConfig(restaurant.orderConfig)
  const themeVars = brandingCssVars(branding)

  return (
    <div style={themeVars as React.CSSProperties} className="min-h-screen bg-paper text-ink">
      <script
        type="application/ld+json"
        // Restaurant fields are serialized as JSON; `<` is escaped to prevent script breakout.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      {branding.announcementText ? (
        <div
          className="px-4 py-2 text-center text-[12.5px] font-medium text-white"
          style={{ background: branding.primaryColor }}
        >
          {branding.announcementText}
        </div>
      ) : null}
      <SiteExperience
        restaurant={view}
        categories={categories}
        dateOptions={dateOptions}
        minDate={today}
        maxDate={maxDate}
        minPartySize={rules.minPartySize}
        maxPartySize={rules.maxPartySize}
        linkCode={linkCode}
        initialOpenBooking={query.book === '1'}
        showBottomBar={!orderConfig.enableDineInOrdering || orderConfig.orderFlow === 'waiter_only'}
      />
      {orderConfig.enablePrivateDining ? (
        <EnquirySection
          slug={restaurant.slug}
          restaurantName={restaurant.name}
          whatsappHref={enquiryWhatsapp}
          linkCode={linkCode}
        />
      ) : null}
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
          initialTable={query.table?.slice(0, 20)}
          orderFlow={orderConfig.orderFlow}
          gstPercent={orderConfig.gstPercent}
          serviceChargePercent={orderConfig.serviceChargePercent}
          requireTableNumber={orderConfig.requireTableNumber}
          requireGuestPhone={orderConfig.requireGuestPhone}
        />
      ) : null}
    </div>
  )
}
