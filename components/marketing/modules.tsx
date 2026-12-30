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

      <div className="mt-12 grid gap-4 lg:grid-cols-12">
        {TILES.map((tile) => {
          const Icon = tile.icon
          return (
            <article
              key={tile.tag}
              className={`dg-card dg-card-lift flex flex-col justify-between p-6 sm:p-7 ${tile.span}`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">
                    <span className="font-mono text-red">{tile.index}</span>
                    {tile.tag}
                  </span>
                  <Icon className="size-4.5 text-muted" strokeWidth={1.6} aria-hidden="true" />
                </div>
                <h3 className="mt-5 text-balance text-[20px] font-semibold leading-[1.2] tracking-[-0.025em] text-ink sm:text-[22px]">
                  {tile.title}
                </h3>
                <p className="mt-3 text-pretty text-[14px] leading-relaxed text-muted">{tile.body}</p>
              </div>
              {tile.link ? (
                <Link
                  href={tile.link.href}
                  className="mt-6 inline-flex items-center gap-1.5 text-[13px] font-semibold text-red underline-offset-4 hover:underline"
                >
                  {tile.link.label}
                  <span aria-hidden="true">→</span>
                </Link>
              ) : null}
            </article>
          )
        })}
      </div>
    </section>
  )
}
