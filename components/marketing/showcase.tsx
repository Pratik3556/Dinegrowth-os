'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { cn } from '@/lib/utils'

const SHOTS = [
  {
    id: 'floor',
    label: '3D Floor Map',
    url: 'app.dinegrowth.in/dashboard/floor',
    src: '/images/showcase/dash-floor.png',
    width: 1440,
    height: 706,
    title: 'Live 3D dining room with moving orders & staff',
    caption:
      'Watch every occupied table, open bill, cooking station, and ready runner live during rush hour — with one-tap Fullscreen command mode.',
    cta: { href: '/login', label: 'Sign in to explore' },
  },
  {
    id: 'waiter',
    label: 'Waiter Portal',
    url: 'app.dinegrowth.in/dashboard/waiter',
    src: '/images/showcase/dash-waiter.png',
    width: 1440,
    height: 706,
    title: 'Urgent-first floor control for every waiter',
    caption:
      'Share the rotating 4-digit table PIN, track ready dishes, respond to table pings, punch new orders, and settle bills fast.',
    cta: { href: '/r/dinegrowth-example/dine', label: 'Try guest QR (PIN 1234)' },
  },
  {
    id: 'kitchen',
    label: 'Kitchen Display',
    url: 'app.dinegrowth.in/dashboard/kitchen',
    src: '/images/showcase/dash-kitchen.png',
    width: 1440,
    height: 706,
    title: 'Calm, station-filtered kitchen ticket boards',
    caption:
      'Queued, Preparing, and Ready columns with clear Jain badges, guest notes, timers, audio chimes, and instant out-of-stock controls.',
    cta: { href: '/login', label: 'Open dashboard' },
  },
  {
    id: 'finance',
    label: 'Finances & Profit',
    url: 'app.dinegrowth.in/dashboard/finance',
    src: '/images/showcase/dash-finance.png',
    width: 1440,
    height: 706,
    title: 'Daily revenue, expenses & real profit in one view',
    caption:
      'Table bills pull in automatically alongside UPI, Card, and Cash splits, GST totals, expenses, and extra catering income.',
    cta: { href: '/login', label: 'See it live' },
  },
  {
    id: 'guests',
    label: 'Guest Book',
    url: 'app.dinegrowth.in/dashboard/guests',
    src: '/images/showcase/dash-guests.png',
    width: 1440,
    height: 706,
    title: 'Real-time guest profiles tied to every visit',
    caption:
      'Track visits, orders, spend, birthdays, and live dining status — built automatically from direct bookings and table orders.',
    cta: { href: '/login', label: 'Explore Guest Book' },
  },
  {
    id: 'qr',
    label: 'QR Studio',
    url: 'app.dinegrowth.in/dashboard/qr',
    src: '/images/showcase/dash-qr.png',
    width: 1440,
    height: 706,
    title: 'Branded, print-ready QRs for every table',
    caption:
      'Add tables, customize colors and logos, export print kits, and automatically switch each QR between Ordering, Payment, and Review.',
    cta: { href: '/r/dinegrowth-example', label: 'Try live demo menu' },
  },
] as const

export function MarketingShowcase() {
  const [activeId, setActiveId] = useState<(typeof SHOTS)[number]['id']>('floor')
  const active = SHOTS.find((s) => s.id === activeId) ?? SHOTS[0]

  return (
    <section
      id="showcase"
      className="w-full scroll-mt-20 border-t border-line bg-white/55 px-5 py-20 sm:px-8 lg:px-12 lg:py-24 xl:px-16"
    >
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-2xl">
          <p className="eyebrow mb-4">Real Product Preview</p>
          <h2 className="font-display text-balance text-[34px] leading-[1.06] sm:text-[44px]">
            Inside the live DineGrowth dashboard.
          </h2>
          <p className="mt-3 text-pretty text-[15px] leading-relaxed text-muted">
            Captured straight from a live busy restaurant workspace — no mockups or staged UI.
          </p>
        </div>

        <div className="inline-flex flex-wrap gap-1 rounded-xl border border-line bg-paper p-1">
          {SHOTS.map((shot) => {
            const selected = shot.id === active.id
            return (
              <button
                key={shot.id}
                type="button"
                onClick={() => setActiveId(shot.id)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-colors',
                  selected
                    ? 'bg-white text-ink shadow-xs'
                    : 'text-muted hover:text-ink',
                )}
              >
                {shot.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Main Browser-Framed Live Screenshot */}
      <div className="mt-8 overflow-hidden rounded-[22px] border border-line bg-white shadow-[0_20px_60px_rgba(36,21,20,0.08)]">
        <div className="flex items-center justify-between gap-3 border-b border-line bg-paper px-4 py-2.5">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="size-2.5 rounded-full bg-line" />
            <span className="size-2.5 rounded-full bg-line" />
            <span className="size-2.5 rounded-full bg-line" />
          </div>
          <span className="truncate rounded-md border border-line bg-white px-3 py-0.5 font-mono text-[11px] text-muted">
            {active.url}
          </span>
          <span className="w-10" aria-hidden="true" />
        </div>

        <div className="relative bg-stone">
          <Image
            key={active.id}
            src={active.src}
            alt={active.title}
            width={active.width}
            height={active.height}
            className="h-auto w-full object-cover object-top"
            priority={false}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line bg-white px-5 py-4 sm:px-6">
          <div className="max-w-2xl">
            <h3 className="text-[16px] font-semibold text-ink sm:text-[17px]">{active.title}</h3>
            <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{active.caption}</p>
          </div>
          <Link href={active.cta.href} className="dg-btn dg-btn-outline dg-btn-sm shrink-0">
            {active.cta.label} →
          </Link>
        </div>
      </div>

      {/* 6-Up Key Highlights Grid */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SHOTS.map((shot) => {
          const selected = shot.id === active.id
          return (
            <button
              key={shot.id}
              type="button"
              onClick={() => setActiveId(shot.id)}
              className={cn(
                'group overflow-hidden rounded-2xl border bg-white text-left transition-all',
                selected
                  ? 'border-red ring-1 ring-red/25'
                  : 'border-line hover:border-ink/35',
              )}
            >
              <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-line bg-stone">
                <Image
                  src={shot.src}
                  alt={shot.label}
                  fill
                  sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                  className="object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
                />
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-[13px] font-semibold text-ink">{shot.label}</span>
                <span
                  className={cn(
                    'text-[11.5px] font-semibold',
                    selected ? 'text-red' : 'text-muted',
                  )}
                >
                  {selected ? 'Viewing' : 'View →'}
                </span>
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}
