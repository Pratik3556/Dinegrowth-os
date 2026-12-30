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
    tag: 'Digital Menu & QR Ordering',
    title: 'Branded menus with PIN-protected table ordering',
    body: 'Mobile-first menus with Veg / Non-Veg / Egg / Jain marks, add-ons, stock alerts, and unique table QR links unlocked by a rotating 4-digit dining PIN. Try our pure-veg demo with PIN 1234.',
    icon: UtensilsCrossed,
    span: 'lg:col-span-7',
    link: { href: '/r/dinegrowth-example', label: 'Open interactive demo' },
  },
  {
    index: '02',
    tag: 'QR Studio',
    title: 'Instant custom QR kits & bulk ZIP exports',
    body: 'Six print-ready poster templates with custom dot patterns, eye styles, gradients, logo overlays and instant preview — download individually, as a ZIP, or send by email.',
    icon: QrCode,
    span: 'lg:col-span-5',
  },
  {
    index: '03',
    tag: 'Waiter, Kitchen KDS & 3D Floor',
    title: 'One live rhythm from table to pass',
    body: 'Choose your order path (Waiter-verified, Direct to Kitchen, or Waiter-only). Live bell alerts, station tickets, auto-86 stock, 3D courtyard floor map with IST sky lighting, and smart shift-aware staff routing.',
    icon: CalendarCheck2,
    span: 'lg:col-span-4',
  },
  {
    index: '04',
    tag: 'Guest Book & Bookings',
    title: '+91 phone-first CRM & direct reservations',
    body: 'Every booking, dine-in order, enquiry and review builds one profile with visit history, spend, birthdays, CSV import/export, and slot-based table reservations.',
    icon: Users,
    span: 'lg:col-span-4',
  },
  {
    index: '05',
    tag: 'Order History & Finances',
    title: 'Full accountability & daily P&L in rupees',
    body: 'Duplicate-proof ordering, mandatory cancel/void reasons, stock restoration vs waste tracking, locked paid bills with auditable adjustments, GST breakdown, and expense tracking.',
    icon: Ticket,
    span: 'lg:col-span-4',
  },
  {
    index: '06',
    tag: 'Reviews & Automations',
    title: 'Smart review routing (WhatsApp coming soon)',
    body: '4–5★ ratings go straight to Google Maps in one tap; 1–3★ feedback alerts your manager privately. Automated email reminders & Monday digests run live — WhatsApp automation is coming soon.',
    icon: MessageSquare,
    span: 'lg:col-span-6',
  },
  {
    index: '07',
    tag: 'Brand Studio & Themes',
    title: 'Your brand for guests, your comfort for staff',
    body: 'Pick from 6 public menu themes, custom fonts and social links — while your team works in Light, Matte Dark or Matte Black mode with role-based portals, shifts & manuals.',
    icon: BarChart3,
    span: 'lg:col-span-6',
  },
]

export function MarketingModules() {
  return (
    <section id="modules" className="w-full scroll-mt-20 px-5 py-20 sm:px-8 lg:px-12 lg:py-28 xl:px-16">
      <div className="max-w-2xl">
        <p className="eyebrow mb-4">Everything in one workspace</p>
        <h2 className="font-display text-balance text-[36px] leading-[1.06] sm:text-[46px]">
          Built to run the entire dining room without scattered apps.
        </h2>
        <p className="mt-4 text-pretty text-[15.5px] leading-relaxed text-muted">
          Designed around how Indian restaurants actually run: +91 guest records, calm staff
          portals, transparent billing, and zero guesswork.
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
