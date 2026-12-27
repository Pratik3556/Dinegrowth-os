'use client'

import { useMemo, useState } from 'react'
import Image from 'next/image'
import { Check, Clock, MapPin, MessageCircle, Phone, Plus, Search } from 'lucide-react'
import { DietBadge } from '@/components/ui/diet-badge'
import { BookingDialog, type BookingDateOption } from '@/components/site/booking-dialog'
import { formatInr } from '@/lib/format'
import { formatPhoneDisplay } from '@/lib/phone'
import type { PublicMenuCategory, PublicRestaurantView } from '@/lib/services/public'

const SPICE_LABELS: Record<number, string> = { 1: 'Mild', 2: 'Medium', 3: 'Fiery' }

const DIET_FILTERS = [
  { value: 'all', label: 'Everything' },
  { value: 'veg', label: 'Veg' },
  { value: 'non_veg', label: 'Non-veg' },
  { value: 'egg', label: 'Egg' },
  { value: 'jain', label: 'Jain' },
] as const

type DietFilter = (typeof DIET_FILTERS)[number]['value']

function matchesFilter(item: PublicMenuCategory['items'][number], filter: DietFilter): boolean {
  if (filter === 'all') return true
  if (filter === 'veg') return item.diet === 'veg' || item.diet === 'jain'
  if (filter === 'jain') return item.isJain || item.diet === 'jain'
  return item.diet === filter
}

export function SiteExperience({
  restaurant,
  categories,
  dateOptions,
  minDate,
  maxDate,
  minPartySize,
  maxPartySize,
  linkCode,
  initialOpenBooking,
  showBottomBar = true,
}: {
  restaurant: PublicRestaurantView
  categories: PublicMenuCategory[]
  dateOptions: BookingDateOption[]
  minDate: string
  maxDate: string
  minPartySize: number
  maxPartySize: number
  linkCode?: string
  initialOpenBooking?: boolean
  showBottomBar?: boolean
}) {
  const [bookingOpen, setBookingOpen] = useState(Boolean(initialOpenBooking))
  const [filter, setFilter] = useState<DietFilter>('all')
  const [menuSearch, setMenuSearch] = useState('')
  const [selected, setSelected] = useState<string[]>([])

  const allItems = useMemo(() => categories.flatMap((c) => c.items), [categories])
  const selectedItems = useMemo(
    () => allItems.filter((item) => selected.includes(item.id)),
    [allItems, selected],
  )
  const orderTotal = selectedItems.reduce((sum, item) => sum + item.priceInr, 0)

  const whatsappDigits = restaurant.whatsappNumber.replace(/\D/g, '')
  const orderMessage = selectedItems.length
    ? `Hi ${restaurant.name}, I'd like to order:\n${selectedItems.map((item) => `• ${item.name} — ${formatInr(item.priceInr)}`).join('\n')}\nEstimated total: ${formatInr(orderTotal)}.\nName: \nPickup / dine-in: `
    : `Hi ${restaurant.name}, I have a question about a table booking.`
  const whatsappHref = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(orderMessage)}`

  const coverSrc = restaurant.coverImageUrl || '/images/example-cover.jpg'
  const placeLine = [restaurant.locality, restaurant.city].filter(Boolean).join(' · ')

  function toggleItem(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    )
  }

  const q = menuSearch.trim().toLowerCase()
  const visibleCategories = categories
    .map((category) => ({
      ...category,
      items: category.items.filter((item) => {
        if (!matchesFilter(item, filter)) return false
        if (!q) return true
        return (
          item.name.toLowerCase().includes(q) ||
          (item.description ?? '').toLowerCase().includes(q) ||
          category.name.toLowerCase().includes(q)
        )
      }),
    }))
    .filter((category) => category.items.length > 0)

  return (
    <>
      <a
        href="#menu"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to menu
      </a>

      <header className="sticky top-0 z-20 border-b border-line/80 bg-paper/92 backdrop-blur-md">
        <div className="flex h-16 w-full items-center justify-between gap-3 px-5 sm:px-8 lg:px-12 xl:px-16">
          <a href="#top" className="flex min-w-0 items-center gap-2.5">
            {restaurant.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={restaurant.logoUrl}
                alt={`${restaurant.name} logo`}
                className="size-9 shrink-0 rounded-[9px] border border-line object-cover bg-white"
              />
            ) : (
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[9px] bg-red text-[14px] font-bold text-white">
                {restaurant.name.slice(0, 1)}
              </span>
            )}
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-bold leading-tight tracking-[-0.02em]">
                {restaurant.name}
              </span>
              {placeLine ? (
                <span className="block truncate text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
                  {placeLine}
                </span>
              ) : null}
            </span>
          </a>
          <nav aria-label="Restaurant" className="hidden items-center gap-6 text-[14px] font-semibold md:flex">
            <a href="#menu" className="hover:text-red">Menu</a>
            <a href="#private-dining" className="hover:text-red">Private dining</a>
            <a href="#visit" className="hover:text-red">Visit</a>
          </nav>
          <div className="flex items-center gap-2">
            <a
              href={`tel:${restaurant.phone}`}
              className="flex size-9 items-center justify-center rounded-full border border-line bg-white md:hidden"
              aria-label={`Call ${restaurant.name}`}
            >
              <Phone className="size-4" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={() => setBookingOpen(true)}
              className="dg-btn dg-btn-primary dg-btn-sm"
            >
              Book a table
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="grid w-full gap-9 px-5 pb-12 pt-8 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-12 lg:px-12 lg:pb-16 lg:pt-12 xl:px-16">
          <div>
            {placeLine ? (
              <p className="eyebrow mb-4">
                <MapPin className="size-3.5" aria-hidden="true" />
                {placeLine}
              </p>
            ) : null}
            <h1 className="text-balance text-[42px] leading-[1.0] tracking-[-0.055em] sm:text-[54px]">
              {restaurant.name}
            </h1>
            <p className="mt-3 text-[17px] font-semibold text-red">{restaurant.cuisine}</p>
            {restaurant.description ? (
              <p className="mt-4 max-w-xl text-pretty text-[15px] leading-relaxed text-muted">
                {restaurant.description}
              </p>
            ) : null}

            <dl className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-[13px]">
              {restaurant.operatingHours ? (
                <div className="flex items-center gap-2">
                  <Clock className="size-4 text-red" aria-hidden="true" />
                  <dt className="sr-only">Hours</dt>
                  <dd className="font-semibold">{restaurant.operatingHours}</dd>
                </div>
              ) : null}
              <div className="flex items-center gap-2">
                <Phone className="size-4 text-red" aria-hidden="true" />
                <dt className="sr-only">Phone</dt>
                <dd>
                  <a href={`tel:${restaurant.phone}`} className="font-semibold underline-offset-4 hover:underline">
                    {formatPhoneDisplay(restaurant.phone)}
                  </a>
                </dd>
              </div>
              <div className="flex items-center gap-2">
                <dt className="sr-only">Format</dt>
                <dd className="text-muted">{restaurant.format}</dd>
              </div>
            </dl>

            <div className="mt-7 flex flex-wrap gap-2.5">
              <button type="button" onClick={() => setBookingOpen(true)} className="dg-btn dg-btn-primary">
                Book a table
              </button>
              <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="dg-btn dg-btn-soft">
                <MessageCircle className="size-4" aria-hidden="true" />
                WhatsApp us
              </a>
              {restaurant.googleMapsUrl ? (
                <a
                  href={restaurant.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dg-btn dg-btn-outline"
                >
                  Directions
                </a>
              ) : null}
            </div>
            {!restaurant.isAcceptingBookings ? (
              <p className="mt-4 rounded-xl border border-peach-line bg-peach px-3.5 py-2.5 text-[13px] font-medium">
                Online bookings are paused right now — please call or WhatsApp us.
              </p>
            ) : null}
          </div>

          <div className="relative">
            <div className="relative aspect-[4/3.2] overflow-hidden rounded-[19px] border border-line bg-peach">
              <Image
                src={coverSrc}
                alt={`Dishes and interiors at ${restaurant.name}`}
                fill
                priority
                sizes="(min-width: 1024px) 480px, 100vw"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#2a0d0d]/60 via-transparent to-transparent" />
              <span
                className={
                  restaurant.isAcceptingBookings
                    ? 'absolute right-4 top-4 rounded-full bg-white px-3 py-1.5 text-[12px] font-bold text-[#0b7a34] shadow-sm'
                    : 'absolute right-4 top-4 rounded-full bg-white px-3 py-1.5 text-[12px] font-bold text-muted shadow-sm'
                }
              >
                {restaurant.isAcceptingBookings ? 'Bookings open' : 'Bookings paused'}
              </span>
              <div className="absolute inset-x-4 bottom-4 rounded-2xl bg-paper/95 px-4 py-3 backdrop-blur">
                <p className="text-[11px] font-bold uppercase tracking-[0.055em] text-muted">Digital menu</p>
                <p className="text-[13px] font-semibold leading-snug">
                  {allItems.filter((i) => i.isAvailable).length} dishes today · Veg, Non-veg, Egg &amp; Jain
                  marked
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="menu" className="scroll-mt-20 border-t border-line bg-white">
          <div className="w-full px-5 py-12 sm:px-8 lg:px-12 xl:px-16">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="eyebrow mb-3">Menu · prices in ₹</p>
                <h2 className="text-balance text-[32px] leading-[1.05] sm:text-[38px]">
                  What we&apos;re cooking today
                </h2>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative min-w-[210px] sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                  <input
                    type="search"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder="Search dishes…"
                    className="dg-input py-1.5 pl-9 text-[13.5px]"
                    aria-label="Search menu dishes"
                  />
                </div>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Filter dishes by diet">
                {DIET_FILTERS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={filter === option.value}
                    onClick={() => setFilter(option.value)}
                    className={
                      filter === option.value
                        ? 'rounded-full border border-ink bg-ink px-3.5 py-1.5 text-[13px] font-semibold text-paper'
                        : 'rounded-full border border-line bg-white px-3.5 py-1.5 text-[13px] font-semibold text-ink hover:border-rose'
                    }
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              </div>
            </div>

            {visibleCategories.length === 0 ? (
              <p className="mt-8 rounded-xl border border-peach-line bg-peach px-4 py-3 text-[14px]">
                No dishes match that filter right now. Try another one.
              </p>
            ) : (
              <div className="mt-9 grid gap-10 lg:grid-cols-[1fr_260px] lg:items-start lg:gap-12">
                <div className="grid gap-10">
                  {visibleCategories.map((category) => (
                    <section key={category.id} aria-labelledby={`cat-${category.id}`}>
                      <div className="flex items-baseline justify-between gap-4 border-b-2 border-ink pb-2">
                        <h3 id={`cat-${category.id}`} className="text-[24px] leading-tight tracking-[-0.04em]">
                          {category.name}
                        </h3>
                        <span className="text-[12px] font-semibold text-muted">
                          {category.items.length} {category.items.length === 1 ? 'dish' : 'dishes'}
                        </span>
                      </div>
                      {category.description ? (
                        <p className="mt-2 text-[13px] text-muted">{category.description}</p>
                      ) : null}
                      <ul className="divide-y divide-line">
                        {category.items.map((item) => {
                          const isSelected = selected.includes(item.id)
                          return (
                            <li key={item.id} className="flex gap-4 py-4">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                                  <h4 className="text-[16px] font-bold leading-snug tracking-[-0.02em]">
                                    {item.name}
                                  </h4>
                                  {item.isSignature ? (
                                    <span className="rounded-full border border-pink-line bg-pink px-2 py-0.5 text-[11px] font-bold">
                                      Chef&apos;s signature
                                    </span>
                                  ) : null}
                                  {!item.isAvailable ? (
                                    <span className="rounded-full border border-line bg-paper px-2 py-0.5 text-[11px] font-bold text-muted">
                                      Sold out today
                                    </span>
                                  ) : null}
                                </div>
                                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                                  <DietBadge
                                    diet={item.diet}
                                    isJain={item.isJain && item.diet !== 'jain'}
                                    size="sm"
                                  />
                                  {item.spiceLevel > 0 ? (
                                    <span className="inline-flex items-center gap-1" title={`Spice level: ${SPICE_LABELS[item.spiceLevel]}`}>
                                      {[1, 2, 3].map((level) => (
                                        <span
                                          key={level}
                                          aria-hidden="true"
                                          className={
                                            level <= item.spiceLevel
                                              ? 'size-1.5 rounded-full bg-red'
                                              : 'size-1.5 rounded-full bg-line'
                                          }
                                        />
                                      ))}
                                      <span className="ml-1 text-[12px] font-semibold text-muted">
                                        {SPICE_LABELS[item.spiceLevel]}
                                      </span>
                                    </span>
                                  ) : null}
                                </div>
                                {item.description ? (
                                  <p className="mt-2 max-w-xl text-pretty text-[14px] leading-relaxed text-muted">
                                    {item.description}
                                  </p>
                                ) : null}
                                {item.allergens.length > 0 ? (
                                  <p className="mt-1.5 text-[12px] text-muted">
                                    Contains: {item.allergens.join(', ')}
                                  </p>
                                ) : null}
                              </div>
                              <div className="flex shrink-0 flex-col items-end justify-between gap-2">
                                <span className="text-[16px] font-bold tabular-nums tracking-[-0.02em]">
                                  {formatInr(item.priceInr)}
                                </span>
                                {item.isAvailable ? (
                                  <button
                                    type="button"
                                    onClick={() => toggleItem(item.id)}
                                    aria-pressed={isSelected}
                                    aria-label={
                                      isSelected
                                        ? `Remove ${item.name} from WhatsApp order`
                                        : `Add ${item.name} to WhatsApp order`
                                    }
                                    className={
                                      isSelected
                                        ? 'inline-flex items-center gap-1 rounded-full border border-red bg-red px-2.5 py-1 text-[12px] font-bold text-white'
                                        : 'inline-flex items-center gap-1 rounded-full border border-line bg-white px-2.5 py-1 text-[12px] font-bold text-ink hover:border-red hover:text-red'
                                    }
                                  >
                                    {isSelected ? (
                                      <>
                                        <Check className="size-3.5" aria-hidden="true" /> Added
                                      </>
                                    ) : (
                                      <>
                                        <Plus className="size-3.5" aria-hidden="true" /> Add
                                      </>
                                    )}
                                  </button>
                                ) : null}
                              </div>
                            </li>
                          )
                        })}
                      </ul>
                    </section>
                  ))}
                </div>

                <aside className="rounded-[19px] border border-peach-line bg-peach p-5 lg:sticky lg:top-24">
                  <p className="text-[11px] font-bold uppercase tracking-[0.055em] text-muted">Dietary key</p>
                  <ul className="mt-3 grid gap-2.5 text-[13px] text-muted">
                    <li>
                      <DietBadge diet="veg" size="sm" /> No meat, fish or egg.
                    </li>
                    <li>
                      <DietBadge diet="non_veg" size="sm" /> Contains meat or fish.
                    </li>
                    <li>
                      <DietBadge diet="egg" size="sm" /> Contains egg.
                    </li>
                    <li>
                      <DietBadge diet="jain" size="sm" /> No onion, garlic or root vegetables.
                    </li>
                  </ul>
                  <p className="mt-4 border-t border-peach-line pt-3 text-[12px] leading-relaxed text-muted">
                    Allergies? Tell us in the booking notes or on WhatsApp — the kitchen will confirm.
                  </p>
                </aside>
              </div>
            )}
          </div>
        </section>
      </main>

      {showBottomBar ? (
        <div className="fixed inset-x-3 bottom-3 z-30 sm:inset-x-0 sm:bottom-5 sm:mx-auto sm:w-fit">
          <div className="flex items-center gap-2 rounded-full border border-line bg-white/96 p-1.5 shadow-[0_16px_40px_rgba(57,19,20,0.16)] backdrop-blur">
            {selectedItems.length > 0 ? (
              <span className="hidden rounded-full bg-peach px-3 py-2 text-[12px] font-bold sm:inline-flex">
                {selectedItems.length} {selectedItems.length === 1 ? 'dish' : 'dishes'} · {formatInr(orderTotal)}
              </span>
            ) : null}
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="dg-btn dg-btn-soft flex-1 sm:flex-none"
            >
              <MessageCircle className="size-4" aria-hidden="true" />
              <span className="sm:hidden">
                {selectedItems.length > 0 ? `WhatsApp (${selectedItems.length})` : 'WhatsApp'}
              </span>
              <span className="hidden sm:inline">
                {selectedItems.length > 0 ? 'Order on WhatsApp' : 'Enquire on WhatsApp'}
              </span>
            </a>
            <button
              type="button"
              onClick={() => setBookingOpen(true)}
              className="dg-btn dg-btn-primary flex-1 sm:flex-none"
            >
              Book a table
            </button>
          </div>
        </div>
      ) : null}

      <BookingDialog
        open={bookingOpen}
        onClose={() => setBookingOpen(false)}
        slug={restaurant.slug}
        restaurantName={restaurant.name}
        phone={restaurant.phone}
        dateOptions={dateOptions}
        minDate={minDate}
        maxDate={maxDate}
        minPartySize={minPartySize}
        maxPartySize={maxPartySize}
        accepting={restaurant.isAcceptingBookings}
        linkCode={linkCode}
      />

      <div className="h-0" aria-hidden="true" />
    </>
  )
}
