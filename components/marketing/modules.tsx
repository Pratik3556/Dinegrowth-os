'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  BarChart3,
  CalendarCheck2,
  MessageSquare,
  QrCode,
  Ticket,
  Users,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type Tile = {
  index: string
  tag: string
  title: string
  body: string
  icon: LucideIcon
  span: string
  link?: { href: string; label: string }
}

const TILES: Tile[] = [
  {
    index: '01',
    tag: 'Direct Ordering & Menu',
    title: 'Take table orders directly, with zero commission',
    body: 'Fast mobile menus with Veg, Non-Veg, Egg and Jain marks, add-ons, and PIN-verified table ordering so guests order confidently and your staff stays in control.',
    icon: UtensilsCrossed,
    span: 'lg:col-span-7',
    link: { href: '/r/dinegrowth-example', label: 'Try the demo menu' },
  },
  {
    index: '02',
    tag: 'Print-Ready QR Kits',
    title: 'Every table connected to your own brand',
    body: 'Branded table tents, takeaway flyers and counter review stands ready for print — turning dine-in and delivery traffic straight into direct guests.',
    icon: QrCode,
    span: 'lg:col-span-5',
  },
  {
    index: '03',
    tag: 'Floor, Waiter & Kitchen',
    title: 'Faster turns and fewer missed orders',
    body: 'Live waiter verification, kitchen ticket boards, instant ready alerts, sold-out controls, and a live dining floor view that keeps service moving during peak rush.',
    icon: CalendarCheck2,
    span: 'lg:col-span-4',
  },
  {
    index: '04',
    tag: 'Bookings & Guest Book',
    title: 'Own every guest relationship directly',
    body: 'Accept commission-free table reservations and automatically build a +91 guest book with visit history, spend, birthdays and repeat-visit insights.',
    icon: Users,
    span: 'lg:col-span-4',
  },
  {
    index: '05',
    tag: 'Billing, Control & Profit',
    title: 'Track every rupee and prevent costly mistakes',
    body: 'Clear daily revenue, GST and expense tracking, shift hours for staff, and a full order trail for cancellations, edits and bill adjustments.',
    icon: Ticket,
    span: 'lg:col-span-4',
  },
  {
    index: '06',
    tag: 'Reviews & Retention',
    title: 'Protect your rating and fill quieter days',
    body: 'Send happy diners straight to Google Reviews while unhappy feedback reaches your manager privately first. Automated booking reminders and weekly owner reports included.',
    icon: MessageSquare,
    span: 'lg:col-span-6',
  },
  {
    index: '07',
    tag: 'Growth & Attribution',
    title: 'See exactly what brings tables through the door',
    body: 'Track bookings and redemptions from Instagram, Google and table QRs — plus a clear Monday morning summary so owners always know what is working.',
    icon: BarChart3,
    span: 'lg:col-span-6',
  },
]

function ScrollMovingCard({ tile, order }: { tile: Tile; order: number }) {
  const ref = useRef<HTMLElement>(null)
  const [visible, setVisible] = useState(false)
  const [offsetY, setOffsetY] = useState(0)
  const Icon = tile.icon

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      setVisible(true)
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true)
        }
      },
      { threshold: 0.14, rootMargin: '0px 0px -40px 0px' },
    )
    observer.observe(el)

    let raf = 0
    const onScroll = () => {
      if (raf) return
      raf = window.requestAnimationFrame(() => {
        raf = 0
        const rect = el.getBoundingClientRect()
        const vh = window.innerHeight || 900
        // Smooth progress from -1 (below fold) to +1 (above fold)
        const progress = Math.max(-1, Math.min(1, (vh * 0.55 - (rect.top + rect.height * 0.5)) / vh))
        // Subtle alternating horizontal/vertical glide as user scrolls
        const speed = order % 2 === 0 ? 18 : 28
        setOffsetY(Math.round(progress * -speed * 10) / 10)
      })
    }

    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (raf) window.cancelAnimationFrame(raf)
    }
  }, [order])

  return (
    <article
      ref={ref}
      style={{
        transform: visible
          ? `translate3d(0, ${offsetY}px, 0) scale(1)`
          : 'translate3d(0, 36px, 0) scale(0.97)',
        opacity: visible ? 1 : 0,
        transitionDelay: visible ? '0ms' : `${Math.min(order * 55, 220)}ms`,
      }}
      className={cn(
        'group flex flex-col justify-between rounded-[28px] border border-line bg-white p-6 shadow-[0_6px_24px_rgba(36,21,20,0.04)] transition-[transform,opacity,box-shadow,border-color] duration-500 ease-out will-change-transform hover:border-ink/25 hover:shadow-[0_20px_48px_rgba(36,21,20,0.09)] sm:p-7',
        tile.span,
      )}
    >
      <div>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">
            <span className="font-mono text-red">{tile.index}</span>
            {tile.tag}
          </span>
          <span className="flex size-9 items-center justify-center rounded-full border border-line bg-paper text-muted transition-colors group-hover:border-red/25 group-hover:bg-red/[0.06] group-hover:text-red">
            <Icon className="size-4" strokeWidth={1.7} aria-hidden="true" />
          </span>
        </div>
        <h3 className="mt-5 text-balance text-[20px] font-semibold leading-[1.2] tracking-[-0.025em] text-ink sm:text-[22px]">
          {tile.title}
        </h3>
        <p className="mt-3 text-pretty text-[14px] leading-relaxed text-muted">{tile.body}</p>
      </div>
      {tile.link ? (
        <Link
          href={tile.link.href}
          className="mt-6 inline-flex w-fit items-center gap-1.5 rounded-full border border-line bg-paper px-3.5 py-1.5 text-[12.5px] font-semibold text-red transition-colors hover:border-red/35 hover:bg-red/[0.06]"
        >
          {tile.link.label}
          <span aria-hidden="true">→</span>
        </Link>
      ) : null}
    </article>
  )
}

export function MarketingModules() {
  return (
    <section id="modules" className="w-full scroll-mt-20 px-5 py-20 sm:px-8 lg:px-12 lg:py-28 xl:px-16">
      <div className="max-w-2xl">
        <p className="eyebrow mb-4">Everything in one OS</p>
        <h2 className="font-display text-balance text-[36px] leading-[1.06] sm:text-[46px]">
          Built around what actually grows a restaurant.
        </h2>
        <p className="mt-4 text-pretty text-[15.5px] leading-relaxed text-muted">
          More direct bookings, faster service, tighter control over bills and staff, and a
          guest list that belongs to you.
        </p>
      </div>

      <div className="mt-12 grid gap-5 lg:grid-cols-12">
        {TILES.map((tile, idx) => (
          <ScrollMovingCard key={tile.tag} tile={tile} order={idx} />
        ))}
      </div>
    </section>
  )
}
