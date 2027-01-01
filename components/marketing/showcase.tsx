'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { cn } from '@/lib/utils'

const SHOTS = [
  {
    id: 'menu',
    label: 'Menu & Bookings',
    url: 'app.dinegrowth.in/r/dinegrowth-example',
    src: '/images/showcase/demo-menu-desktop.png',
    width: 1440,
    height: 900,
    title: 'Your branded restaurant menu & direct booking site',
    caption:
      'Veg, Non-Veg, Egg & Jain filters, live search, WhatsApp chat, and direct table reservations — zero commission.',
    cta: { href: '/r/dinegrowth-example', label: 'Open live demo menu' },
  },
  {
    id: 'qr',
    label: 'Table QR Ordering',
    url: 'app.dinegrowth.in/r/dinegrowth-example/dine',
    src: '/images/showcase/demo-qr-pin-desktop.png',
    width: 1280,
    height: 820,
    title: 'PIN-protected QR dining built to prevent fake orders',
    caption:
      'Guests scan the table QR, enter the 4-digit table PIN shared by your waiter or host, order smoothly, and pay via UPI when the bill is ready.',
    cta: { href: '/r/dinegrowth-example/dine', label: 'Try table QR (PIN 1234)' },
  },
  {
    id: 'reviews',
    label: 'Review Booster',
    url: 'app.dinegrowth.in/r/dinegrowth-daa-dhabaa/review',
    src: '/images/showcase/review-desktop.png',
    width: 1280,
    height: 820,
    title: 'Catch unhappy feedback privately & boost Google ratings',
    caption:
      'Right after the bill is paid, 4–5★ guests head to Google Reviews while 1–3★ feedback reaches your manager privately first.',
    cta: { href: '/r/dinegrowth-example/review', label: 'Preview review flow' },
  },
] as const

export function MarketingShowcase() {
  const [activeId, setActiveId] = useState<(typeof SHOTS)[number]['id']>('menu')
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
            See DineGrowth running live.
          </h2>
          <p className="mt-3 text-pretty text-[15px] leading-relaxed text-muted">
            Actual screenshots captured directly from the live product — no mockups or staged UI.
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
                  'rounded-lg px-3.5 py-2 text-[12.5px] font-semibold transition-colors',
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

      {/* 3-Up Thumbnail Strip */}
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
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
              <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-line bg-stone">
                <Image
                  src={shot.src}
                  alt={shot.label}
                  fill
                  sizes="(min-width: 640px) 33vw, 100vw"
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
