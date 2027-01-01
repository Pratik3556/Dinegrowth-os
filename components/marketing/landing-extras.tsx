'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  Briefcase,
  Check,
  ChefHat,
  ChevronDown,
  ClipboardCheck,
  ConciergeBell,
  ShieldCheck,
  X,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'

function useInViewOnce(threshold = 0.14) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { threshold, rootMargin: '0px 0px -40px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [threshold])

  return { ref, visible }
}

/* ------------------------------------------------------------------ */
/* 1. Seamless Outcome Marquee Strip                                  */
/* ------------------------------------------------------------------ */

const MARQUEE_ITEMS = [
  'Zero-commission direct ordering',
  'PIN-verified table QR flow',
  'Live floor & kitchen sync',
  'Direct UPI bill settlement',
  'Automatic +91 guest book',
  'Private negative-review gate',
  'Locked bills & full audit trail',
  'Daily profit & GST tracking',
  'Multi-outlet role control',
]

export function MarketingOutcomeMarquee() {
  const repeated = [...MARQUEE_ITEMS, ...MARQUEE_ITEMS]
  return (
    <div
      aria-label="Key platform capabilities"
      className="relative overflow-hidden border-b border-line bg-white py-3.5"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-white to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-white to-transparent"
      />
      <div className="dg-marquee-track items-center gap-8">
        {repeated.map((label, idx) => (
          <span
            key={`${label}-${idx}`}
            className="inline-flex shrink-0 items-center gap-3 text-[12.5px] font-semibold tracking-[0.01em] text-ink/80"
          >
            <span className="size-1.5 rounded-full bg-red/80" aria-hidden="true" />
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 2. Built for Every Role — Interactive Rounded Card Switcher        */
/* ------------------------------------------------------------------ */

type RoleCard = {
  id: string
  label: string
  icon: LucideIcon
  headline: string
  summary: string
  outcomes: string[]
}

const ROLES: RoleCard[] = [
  {
    id: 'owner',
    label: 'Owner',
    icon: ShieldCheck,
    headline: 'Complete visibility without hovering over the counter.',
    summary:
      'See live floor occupancy, real daily profit, low ratings, and every sensitive bill change from one calm workspace.',
    outcomes: [
      'Real-time revenue, GST, expenses, and net profit tied directly to paid bills',
      'Full control over roles, outlets, menus, pricing, and direct UPI QR setup',
      'Instant manager alerts when any guest leaves private 1–3★ feedback',
      'Every cancellation, void, and paid-bill refund logged with who approved it',
    ],
  },
  {
    id: 'manager',
    label: 'Manager',
    icon: Briefcase,
    headline: 'Keep peak dinner service moving with tight control.',
    summary:
      'Approve post-prep voids, resolve rushes, track active staff shifts, and recover unhappy diners before they leave.',
    outcomes: [
      'Live view of delayed tickets, open bills, table requests, and staff on duty',
      'Controlled void reasons & waste tracking so stock counts stay accurate',
      'Paid bills stay locked — corrections run only through recorded adjustments',
      'Switch table QRs smoothly between Ordering, Payment, and Review',
    ],
  },
  {
    id: 'waiter',
    label: 'Waiter',
    icon: ClipboardCheck,
    headline: 'Urgent-first floor control, fewer missed tables.',
    summary:
      'Stop running back and forth guessing which table is ready or waiting for the bill.',
    outcomes: [
      'Priority queue automatically lifts ready food, table pings, and pending orders to the top',
      '4-digit rotating table PIN blocks accidental or fake QR orders',
      'One-tap shift clock-in and breaks pause new assignments automatically',
      'Bill requests switch the table QR to an exact-amount UPI payment screen',
    ],
  },
  {
    id: 'kitchen',
    label: 'Kitchen',
    icon: ChefHat,
    headline: 'Clear station queues, zero shouting over paper slips.',
    summary:
      'Every dish lands on the right station board with timers, modifiers, Jain marks, and notes.',
    outcomes: [
      'Separate queues by station — Kitchen, Tandoor, Bar, Bakery, and Dessert',
      'Clear dish add-ons, Jain badges, guest notes, and aging ticket alerts',
      'Mark items out of stock once to pause ordering across every table instantly',
      'Instant ready alerts notify floor staff the moment dishes hit the pass',
    ],
  },
  {
    id: 'host',
    label: 'Host',
    icon: ConciergeBell,
    headline: 'Every reservation, enquiry, and repeat guest in one place.',
    summary:
      'Replace scribbled booking registers with a shared host stand connected to your entire guest book.',
    outcomes: [
      'Commission-free bookings with slot capacity, party limits, and live seating status',
      'Event, birthday, and catering enquiries organized cleanly for fast follow-up',
      'Single-use promo vouchers verified and redeemed once per guest',
      'Recognize returning regulars, VIPs, and birthdays before seating them',
    ],
  },
]

export function MarketingRoles() {
  const [activeId, setActiveId] = useState('owner')
  const { ref, visible } = useInViewOnce()
  const active = ROLES.find((r) => r.id === activeId) ?? ROLES[0]!
  const ActiveIcon = active.icon

  return (
    <section
      id="roles"
      ref={ref}
      className="w-full scroll-mt-20 border-t border-line bg-white px-5 py-20 sm:px-8 lg:px-12 lg:py-24 xl:px-16"
    >
      <div
        className={cn(
          'transition-all duration-700 ease-out',
          visible ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0',
        )}
      >
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="eyebrow mb-4">One system, five roles</p>
            <h2 className="font-display text-balance text-[34px] leading-[1.06] sm:text-[44px]">
              Every person on shift sees exactly what they need.
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Restaurant team roles"
            className="no-scrollbar inline-flex max-w-full gap-1.5 overflow-x-auto rounded-full border border-line bg-paper p-1"
          >
            {ROLES.map((role) => {
              const Icon = role.icon
              const selected = role.id === active.id
              return (
                <button
                  key={role.id}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => setActiveId(role.id)}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold transition-all',
                    selected
                      ? 'bg-[#211312] text-white shadow-sm'
                      : 'text-muted hover:text-ink',
                  )}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  {role.label}
                </button>
              )
            })}
          </div>
        </div>

        <div
          key={active.id}
          className="dg-panel-in mt-8 grid gap-6 rounded-[28px] border border-line bg-paper p-6 sm:p-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-10"
        >
          <div>
            <span className="inline-flex size-11 items-center justify-center rounded-2xl border border-red/20 bg-red/[0.07] text-red">
              <ActiveIcon className="size-5" aria-hidden="true" />
            </span>
            <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-red">
              {active.label} workspace
            </p>
            <h3 className="mt-2 font-display text-balance text-[28px] leading-[1.1] text-ink sm:text-[34px]">
              {active.headline}
            </h3>
            <p className="mt-3 text-pretty text-[14.5px] leading-relaxed text-muted">
              {active.summary}
            </p>
          </div>

          <ul className="grid gap-3 sm:grid-cols-2">
            {active.outcomes.map((point, idx) => (
              <li
                key={point}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-line bg-white p-4 transition-transform duration-300 hover:-translate-y-0.5"
              >
                <span className="inline-flex size-7 items-center justify-center rounded-full bg-[#edf7ef] text-[#1f6a32]">
                  <Check className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
                </span>
                <p className="text-[13.5px] font-medium leading-snug text-ink">{point}</p>
                <span className="font-mono text-[10.5px] text-muted/60">0{idx + 1}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* 3. Real Comparison: Disconnected Tools & Registers vs DineGrowth   */
/* ------------------------------------------------------------------ */

const COMPARISON_ROWS: Array<{
  area: string
  oldWay: string
  dineGrowth: string
}> = [
  {
    area: 'Menu & Table QRs',
    oldWay: 'Static PDF menu & printed QRs that never adapt after seating',
    dineGrowth: 'Live dynamic QR shifting Ordering → UPI Payment → Review automatically',
  },
  {
    area: 'Order Accuracy & Rush',
    oldWay: 'Paper slips, missed modifications & unverified table orders',
    dineGrowth: '4-digit PIN ordering, waiter verification & station-filtered kitchen boards',
  },
  {
    area: 'Guest Relationships',
    oldWay: 'Phone numbers scattered across diaries, bills & separate apps',
    dineGrowth: 'One automatic +91 guest book with visits, spend, birthdays & live status',
  },
  {
    area: 'Bill & Void Control',
    oldWay: 'Silent edits, verbal cancels & no record of food waste',
    dineGrowth: 'Locked paid bills, mandatory reasons, manager approvals & full history trail',
  },
  {
    area: 'Reputation Protection',
    oldWay: 'Unhappy diners vent straight on public Google Reviews',
    dineGrowth: '1–3★ feedback alerts your manager privately; 4–5★ goes to Google Reviews',
  },
  {
    area: 'Daily Profit & Accounts',
    oldWay: 'Reconciling cash books, payment apps & expense sheets manually',
    dineGrowth: 'Paid bills, GST, UPI/Cash/Card splits, expenses & net profit updated live',
  },
  {
    area: 'Growth Attribution',
    oldWay: 'Guessing whether Instagram, Google or flyers brought guests',
    dineGrowth: 'Tracked links show exactly which channel creates bookings & visits',
  },
]

export function MarketingComparison() {
  const { ref, visible } = useInViewOnce()
  return (
    <section
      id="compare"
      ref={ref}
      className="w-full scroll-mt-20 border-t border-line bg-paper px-5 py-20 sm:px-8 lg:px-12 lg:py-24 xl:px-16"
    >
      <div className="max-w-2xl">
        <p className="eyebrow mb-4">Why restaurants switch</p>
        <h2 className="font-display text-balance text-[34px] leading-[1.06] sm:text-[44px]">
          Replace five disconnected habits with one calm OS.
        </h2>
        <p className="mt-4 text-pretty text-[15px] leading-relaxed text-muted">
          Most restaurants don’t lose time to one big problem — they lose it juggling notebooks,
          static menus, separate payment checks, and unlinked tools during every dinner rush.
        </p>
      </div>

      <div className="relative mt-10 grid gap-5 lg:grid-cols-2 lg:items-stretch lg:gap-6">
        {/* Center floating VS pill on desktop */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 z-10 hidden size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-paper font-mono text-[11px] font-bold tracking-[0.08em] text-muted shadow-md lg:flex"
        >
          VS
        </span>

        {/* Left Card: Juggling separate tools */}
        <div
          className={cn(
            'flex flex-col rounded-[28px] border border-line bg-white p-6 transition-all duration-700 ease-out sm:p-8',
            visible ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0',
          )}
        >
          <div className="flex items-start justify-between gap-3 border-b border-line pb-5">
            <div>
              <span className="inline-flex items-center rounded-full border border-line bg-paper px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
                Before
              </span>
              <h3 className="mt-2.5 font-display text-[26px] leading-tight text-ink">
                Juggling separate tools
              </h3>
              <p className="mt-1 text-[13px] text-muted">
                Paper slips, diaries, static QRs, and manual tracking.
              </p>
            </div>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-line bg-paper text-muted">
              <X className="size-4.5" aria-hidden="true" />
            </span>
          </div>

          <ul className="mt-2 flex-1 divide-y divide-line">
            {COMPARISON_ROWS.map((row, idx) => (
              <li
                key={`old-${row.area}`}
                style={{ transitionDelay: visible ? `${idx * 45}ms` : '0ms' }}
                className={cn(
                  'flex items-start gap-3 py-3.5 transition-all duration-500 ease-out',
                  visible ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
                )}
              >
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-paper text-muted">
                  <X className="size-3" strokeWidth={2.3} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-ink/90">{row.area}</p>
                  <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{row.oldWay}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Right Card: DineGrowth OS (Featured deep espresso card!) */}
        <div
          style={{ transitionDelay: visible ? '100ms' : '0ms' }}
          className={cn(
            'relative flex flex-col overflow-hidden rounded-[28px] bg-[#211312] p-6 text-paper shadow-[0_24px_56px_rgba(36,21,20,0.18)] transition-all duration-700 ease-out sm:p-8',
            visible ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0',
          )}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full border border-white/[0.08]"
          />

          <div className="relative z-10 flex items-start justify-between gap-3 border-b border-white/12 pb-5">
            <div>
              <span className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-soft">
                One connected OS
              </span>
              <h3 className="mt-2.5 font-display text-[26px] leading-tight text-white">
                DineGrowth OS
              </h3>
              <p className="mt-1 text-[13px] text-white/65">
                Every table, guest, bill, and team member in sync.
              </p>
            </div>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-soft">
              <Check className="size-4.5" strokeWidth={2.3} aria-hidden="true" />
            </span>
          </div>

          <ul className="relative z-10 mt-2 flex-1 divide-y divide-white/10">
            {COMPARISON_ROWS.map((row, idx) => (
              <li
                key={`new-${row.area}`}
                style={{ transitionDelay: visible ? `${120 + idx * 45}ms` : '0ms' }}
                className={cn(
                  'flex items-start gap-3 py-3.5 transition-all duration-500 ease-out',
                  visible ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
                )}
              >
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-white/12 text-soft">
                  <Check className="size-3" strokeWidth={2.5} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-white">{row.area}</p>
                  <p className="mt-0.5 text-[12.5px] leading-snug text-white/75">{row.dineGrowth}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="relative z-10 mt-6 border-t border-white/12 pt-5">
            <Link
              href="/signup"
              className="dg-btn w-full bg-white text-ink hover:bg-paper sm:w-fit"
            >
              Request early access
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* 4. Owner FAQ Accordion (Smooth Grid Expand)                        */
/* ------------------------------------------------------------------ */

const FAQS = [
  {
    q: 'Will switching disrupt our dinner service?',
    a: 'No. Go live in minutes with your branded menu, table QRs, and direct bookings — zero downtime. Turn on Waiter Portal, Kitchen boards, and Finances gradually whenever your team is ready.',
  },
  {
    q: 'Do we need to buy new POS machines or dedicated hardware?',
    a: 'No special hardware needed. Owners, waiters, hosts, and kitchen teams run DineGrowth on any phone, tablet, or counter laptop they already own — each person signs in with a quick one-time email code, with no shared passwords.',
  },
  {
    q: 'Do you take any commission on direct orders, bookings, or UPI payments?',
    a: 'Zero percent. Every direct reservation and table order belongs 100% to your restaurant, and UPI bill payments go straight into your existing merchant bank account — no middleman holding your payouts.',
  },
  {
    q: 'How do you prevent unapproved voids, fake orders, and silent bill edits?',
    a: 'Ordering unlocks only with a rotating 4-digit table PIN shared by your team. Once cooking starts, voids require Owner or Manager approval with a reason, and paid bills stay locked — every adjustment is logged and reflected in your daily profit report.',
  },
  {
    q: 'What happens to table QR orders during closed hours or shift changes?',
    a: 'Ordering automatically pauses whenever no floor staff member is clocked in, and new tables skip staff currently on break — so unattended tickets never pile up in an empty kitchen.',
  },
  {
    q: 'How does DineGrowth turn one-time guests into regulars and Google reviews?',
    a: 'Every direct booking and dine-in order builds your own +91 guest book automatically. Once a bill is settled, that table QR moves straight to feedback — guiding 4–5★ diners to Google Reviews while alerting your manager privately on 1–3★ visits.',
  },
  {
    q: 'Can we manage multiple outlets — and do we own our data?',
    a: 'Yes to both. Each outlet stays cleanly isolated with its own menu, tables, floor plan, staff shifts, and profit ledger. You own your guest list completely and can export your data anytime with no lock-in.',
  },
]

export function MarketingFaq() {
  const [openIdx, setOpenIdx] = useState<number | null>(0)
  const { ref, visible } = useInViewOnce()

  return (
    <section
      id="faq"
      ref={ref}
      className="w-full scroll-mt-20 border-t border-line bg-white px-5 py-20 sm:px-8 lg:px-12 lg:py-24 xl:px-16"
    >
      <div
        className={cn(
          'grid gap-10 transition-all duration-700 ease-out lg:grid-cols-[0.75fr_1.25fr] lg:gap-14',
          visible ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0',
        )}
      >
        <div>
          <p className="eyebrow mb-4">Common questions</p>
          <h2 className="font-display text-balance text-[34px] leading-[1.06] sm:text-[42px]">
            Everything owners ask before switching.
          </h2>
          <p className="mt-4 text-pretty text-[14.5px] leading-relaxed text-muted">
            Still have a question about rollout or multi-outlet pricing? Write to{' '}
            <a
              href="mailto:hello@dinegrowth.in"
              className="font-semibold text-red underline underline-offset-4"
            >
              hello@dinegrowth.in
            </a>
            .
          </p>
        </div>

        <div className="divide-y divide-line overflow-hidden rounded-[24px] border border-line bg-paper/55">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx
            return (
              <div key={item.q} className="bg-white/80">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4.5 text-left transition-colors hover:bg-paper/60 sm:px-6"
                >
                  <span className="text-[14.5px] font-semibold leading-snug text-ink">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={cn(
                      'size-4 shrink-0 text-muted transition-transform duration-300',
                      isOpen && 'rotate-180 text-red',
                    )}
                    aria-hidden="true"
                  />
                </button>
                <div
                  className={cn(
                    'grid transition-[grid-template-rows,opacity] duration-300 ease-out',
                    isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
                  )}
                >
                  <div className="overflow-hidden">
                    <p className="px-5 pb-5 text-[13.5px] leading-relaxed text-muted sm:px-6">
                      {item.a}
                    </p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
