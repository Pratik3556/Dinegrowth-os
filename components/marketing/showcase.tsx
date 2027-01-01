'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import {
  ArrowLeft,
  ArrowRight,
  Box,
  ChefHat,
  ClipboardCheck,
  QrCode,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type ShowcaseShot = {
  id: string
  num: string
  label: string
  title: string
  caption: string
  src: string
  width: number
  height: number
  icon: LucideIcon
  highlight: string
  cta: { href: string; label: string }
}

const SHOTS: ShowcaseShot[] = [
  {
    id: 'floor',
    num: '01',
    label: '3D Floor Map',
    title: 'Live 3D dining room with moving orders & staff',
    caption:
      'See every occupied table, open bill, cooking station, and ready runner in real time — or open Fullscreen to run the whole floor from one view.',
    src: '/images/showcase/dash-floor.png',
    width: 1440,
    height: 706,
    icon: Box,
    highlight: 'Fullscreen command mode',
    cta: { href: '/login', label: 'Explore Floor Map' },
  },
  {
    id: 'waiter',
    num: '02',
    label: 'Waiter Portal',
    title: 'Urgent-first queue for every waiter',
    caption:
      'Share the rotating 4-digit table PIN, clear ready dishes and table pings first, punch new orders, and settle bills fast during rush hour.',
    src: '/images/showcase/dash-waiter.png',
    width: 1440,
    height: 706,
    icon: ClipboardCheck,
    highlight: 'Priority-sorted queue',
    cta: { href: '/r/dinegrowth-example/dine', label: 'Try guest QR (PIN 1234)' },
  },
  {
    id: 'kitchen',
    num: '03',
    label: 'Kitchen Display',
    title: 'Calm, station-filtered ticket boards',
    caption:
      'Queued, Preparing, and Ready columns with clear Jain badges, guest notes, cooking timers, audio chimes, and instant out-of-stock controls.',
    src: '/images/showcase/dash-kitchen.png',
    width: 1440,
    height: 706,
    icon: ChefHat,
    highlight: 'Station & timer views',
    cta: { href: '/login', label: 'Open dashboard' },
  },
  {
    id: 'finance',
    num: '04',
    label: 'Finances & Profit',
    title: 'Revenue, expenses & real daily profit',
    caption:
      'Every paid table bill rolls in automatically alongside UPI, Card, and Cash totals, GST collected, expenses, and extra catering income.',
    src: '/images/showcase/dash-finance.png',
    width: 1440,
    height: 706,
    icon: Wallet,
    highlight: 'Auto-synced bills',
    cta: { href: '/login', label: 'View Finances' },
  },
  {
    id: 'guests',
    num: '05',
    label: 'Guest Book',
    title: 'Real-time guest profiles on every visit',
    caption:
      'Visits, orders, spend, birthdays, and live dining status — built automatically from your direct bookings and table orders.',
    src: '/images/showcase/dash-guests.png',
    width: 1440,
    height: 706,
    icon: Users,
    highlight: 'Live table status',
    cta: { href: '/login', label: 'Open Guest Book' },
  },
  {
    id: 'qr',
    num: '06',
    label: 'QR Studio',
    title: 'Branded, print-ready QRs for every table',
    caption:
      'Add tables, customize colors and logos, download print kits, and let each QR move smoothly from Ordering to UPI Payment to Review.',
    src: '/images/showcase/dash-qr.png',
    width: 1440,
    height: 706,
    icon: QrCode,
    highlight: 'Auto menu → pay → review',
    cta: { href: '/r/dinegrowth-example', label: 'Try live demo menu' },
  },
]

export function MarketingShowcase() {
  const [activeIndex, setActiveIndex] = useState(0)
  const active = SHOTS[activeIndex] ?? SHOTS[0]!

  function prev() {
    setActiveIndex((i) => (i - 1 + SHOTS.length) % SHOTS.length)
  }

  function next() {
    setActiveIndex((i) => (i + 1) % SHOTS.length)
  }

  return (
    <section
      id="showcase"
      className="w-full scroll-mt-20 border-t border-line bg-white/50 px-5 py-16 sm:px-8 lg:px-12 lg:py-22 xl:px-16"
    >
      {/* Compact Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-xl">
          <p className="eyebrow mb-3">Inside DineGrowth</p>
          <h2 className="font-display text-balance text-[34px] leading-[1.06] sm:text-[44px]">
            Built for real dining rush.
          </h2>
        </div>
        <p className="max-w-sm text-[14.5px] leading-relaxed text-muted">
          Explore actual screens captured from a live busy restaurant workspace — no mockups.
        </p>
      </div>

      {/* Mobile horizontal tab strip */}
      <div className="no-scrollbar mt-6 flex gap-2 overflow-x-auto pb-1 lg:hidden">
        {SHOTS.map((shot, idx) => {
          const isActive = idx === activeIndex
          return (
            <button
              key={shot.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={cn(
                'shrink-0 rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors',
                isActive
                  ? 'border-ink bg-ink text-white'
                  : 'border-line bg-white text-muted hover:text-ink',
              )}
            >
              {shot.label}
            </button>
          )
        })}
      </div>

      {/* Desktop Split Interactive Tour (Fits cleanly in one viewport!) */}
      <div className="mt-5 grid gap-6 lg:mt-10 lg:grid-cols-[340px_1fr] lg:items-center lg:gap-10 xl:grid-cols-[380px_1fr]">
        {/* Left: Vertical Interactive Feature Rail */}
        <div className="hidden divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white lg:block">
          {SHOTS.map((shot, idx) => {
            const Icon = shot.icon
            const isActive = idx === activeIndex
            return (
              <button
                key={shot.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={cn(
                  'relative flex w-full flex-col gap-1.5 px-5 py-3.5 text-left transition-colors',
                  isActive ? 'bg-paper/75' : 'hover:bg-paper/40',
                )}
              >
                {isActive ? (
                  <span
                    className="absolute inset-y-0 left-0 w-[3px] bg-red"
                    aria-hidden="true"
                  />
                ) : null}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={cn(
                        'flex size-7 shrink-0 items-center justify-center rounded-lg border transition-colors',
                        isActive
                          ? 'border-red/25 bg-red/[0.08] text-red'
                          : 'border-line bg-paper text-muted',
                      )}
                    >
                      <Icon className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
                    </span>
                    <span
                      className={cn(
                        'truncate text-[14px] font-semibold tracking-[-0.015em]',
                        isActive ? 'text-ink' : 'text-muted',
                      )}
                    >
                      {shot.label}
                    </span>
                  </div>
                  <span
                    className={cn(
                      'font-mono text-[11px] font-medium tabular-nums',
                      isActive ? 'text-red' : 'text-muted/65',
                    )}
                  >
                    {shot.num}
                  </span>
                </div>

                {isActive ? (
                  <div className="pl-9.5 pr-1 pt-0.5">
                    <p className="text-[12.5px] leading-relaxed text-muted">{shot.caption}</p>
                    <Link
                      href={shot.cta.href}
                      onClick={(e) => e.stopPropagation()}
                      className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-red underline-offset-4 hover:underline"
                    >
                      {shot.cta.label}
                      <ArrowRight className="size-3" aria-hidden="true" />
                    </Link>
                  </div>
                ) : null}
              </button>
            )
          })}
        </div>

        {/* Right: Clean Single Elevated Screenshot Stage */}
        <div className="min-w-0">
          <div className="overflow-hidden rounded-[20px] border border-line bg-white shadow-[0_24px_64px_rgba(36,21,20,0.10)]">
            {/* Slim refined window top bar with step arrows */}
            <div className="flex items-center justify-between gap-3 border-b border-line bg-paper/90 px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
                  <span className="size-2.5 rounded-full bg-line" />
                  <span className="size-2.5 rounded-full bg-line" />
                  <span className="size-2.5 rounded-full bg-line" />
                </div>
                <span className="truncate text-[12px] font-semibold text-ink">
                  {active.label}
                </span>
                <span className="hidden rounded-full border border-line bg-white px-2 py-0.5 text-[10.5px] font-medium text-muted sm:inline-flex">
                  {active.highlight}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <span className="mr-1 font-mono text-[11px] font-medium text-muted tabular-nums">
                  {active.num} / 0{SHOTS.length}
                </span>
                <button
                  type="button"
                  onClick={prev}
                  aria-label="Previous screen"
                  className="flex size-7 items-center justify-center rounded-full border border-line bg-white text-ink transition-colors hover:border-ink/40"
                >
                  <ArrowLeft className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={next}
                  aria-label="Next screen"
                  className="flex size-7 items-center justify-center rounded-full border border-line bg-white text-ink transition-colors hover:border-ink/40"
                >
                  <ArrowRight className="size-3.5" />
                </button>
              </div>
            </div>

            {/* Crisp Full-Bleed Screenshot */}
            <div className="relative aspect-[1440/706] w-full overflow-hidden bg-stone">
              <Image
                key={active.id}
                src={active.src}
                alt={active.title}
                fill
                sizes="(min-width: 1024px) 65vw, 100vw"
                className="object-cover object-top"
                priority={active.id === 'floor'}
              />
            </div>
          </div>

          {/* Mobile caption below frame */}
          <div className="mt-4 flex flex-wrap items-start justify-between gap-3 px-1 lg:hidden">
            <div>
              <h3 className="text-[16px] font-semibold text-ink">{active.title}</h3>
              <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{active.caption}</p>
            </div>
            <Link href={active.cta.href} className="dg-btn dg-btn-outline dg-btn-sm">
              {active.cta.label} →
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
