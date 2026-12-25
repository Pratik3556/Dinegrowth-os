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
    tag: 'Public menu',
    title: 'A menu page that loads before they scroll away',
    body: 'Mobile-first and server-rendered, with Veg / Non-Veg / Egg / Jain marks, spice levels, INR prices and Google Restaurant schema built in.',
    icon: UtensilsCrossed,
    span: 'lg:col-span-7',
    link: { href: '/r/saffron-courtyard', label: 'Open live menu example' },
  },
  {
    index: '02',
    tag: 'QR Studio',
    title: 'Print-ready QR kits that match your room',
    body: 'Table tents, takeaway bill inserts and counter review stands — exported in crisp SVG or PNG, each linked to a tracked channel.',
    icon: QrCode,
    span: 'lg:col-span-5',
  },
  {
    index: '03',
    tag: 'Host stand',
    title: 'Tonight’s book, one tap per table',
    body: 'Custom lunch and dinner slots, cover caps, blackout dates, and a calm tablet-friendly flow from Confirmed to Seated.',
    icon: CalendarCheck2,
    span: 'lg:col-span-4',
  },
  {
    index: '04',
    tag: 'Guest book',
    title: '+91 phone-first guest CRM',
    body: 'Every booking, enquiry and review builds one profile with visit history, birthdays, anniversaries, tags and consent.',
    icon: Users,
    span: 'lg:col-span-4',
  },
  {
    index: '05',
    tag: 'Vouchers',
    title: 'Single-use codes redeemed at the door',
    body: 'Weekday desserts or welcome-back offers with no POS integration — verify and redeem in a single tap.',
    icon: Ticket,
    span: 'lg:col-span-4',
  },
  {
    index: '06',
    tag: 'WhatsApp & reviews',
    title: 'FAQ replies, T-2h reminders and private feedback routing',
    body: '4–5★ ratings go straight to Google Maps in one tap. 1–3★ feedback alerts the manager privately before it hurts your rating.',
    icon: MessageSquare,
    span: 'lg:col-span-6',
  },
  {
    index: '07',
    tag: 'Attribution & digest',
    title: 'Know which channel actually filled the room',
    body: 'Short /go links for Instagram, Google Business Profile and table tents — plus a crisp Monday 9 AM IST digest straight to the owner.',
    icon: BarChart3,
    span: 'lg:col-span-6',
  },
]

export function MarketingModules() {
  return (
    <section id="modules" className="mx-auto w-full max-w-6xl scroll-mt-20 px-5 py-20 sm:px-8 lg:py-28">
      <div className="max-w-2xl">
        <p className="eyebrow mb-4">Everything in one desk</p>
        <h2 className="font-display text-balance text-[36px] leading-[1.06] sm:text-[46px]">
          Seven essentials that replace a stack of disconnected apps.
        </h2>
        <p className="mt-4 text-pretty text-[15.5px] leading-relaxed text-muted">
          Thoughtfully built around how Indian restaurants actually run: one phone number, a calm
          host stand, and clear Monday numbers.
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
