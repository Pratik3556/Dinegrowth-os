'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  Lightbulb,
  Search,
  X,
} from 'lucide-react'
import {
  QUICK_SEARCH_TOPICS,
  ROLE_MANUALS,
  SHARED_TROUBLESHOOTING,
  type RoleManual,
} from '@/lib/manuals'
import { ROLE_LABELS, ROLE_OPTIONS } from '@/lib/permissions'
import type { MemberRole } from '@/lib/db/schema'
import { cn } from '@/lib/utils'

function matchesQuery(q: string, ...chunks: Array<string | string[] | undefined>): boolean {
  if (!q) return true
  const hay = chunks
    .flatMap((c) => (Array.isArray(c) ? c : c ? [c] : []))
    .join(' ')
    .toLowerCase()
  return q
    .split(/\s+/)
    .filter(Boolean)
    .every((token) => hay.includes(token))
}

export function ManualViewer({
  initialRole,
  canSwitch,
}: {
  initialRole: MemberRole
  canSwitch: boolean
}) {
  const [activeRole, setActiveRole] = useState<MemberRole>(initialRole)
  const [query, setQuery] = useState('')

  const trimmed = query.trim().toLowerCase()
  const manual: RoleManual = ROLE_MANUALS[activeRole]

  // When searching, scan ALL permitted role manuals (owners/managers search across every role!)
  const searchableRoles = useMemo(
    () => (canSwitch ? ROLE_OPTIONS : [initialRole]),
    [canSwitch, initialRole],
  )

  const filteredTips = useMemo(
    () => manual.quickTips.filter((t) => matchesQuery(trimmed, t)),
    [manual.quickTips, trimmed],
  )

  const filteredSections = useMemo(() => {
    if (!trimmed) {
      return manual.sections.map((s) => ({ ...s, role: activeRole }))
    }
    const out: Array<{ role: MemberRole; heading: string; steps: string[] }> = []
    for (const r of searchableRoles) {
      const m = ROLE_MANUALS[r]
      for (const s of m.sections) {
        if (matchesQuery(trimmed, s.heading, s.keywords, s.steps, ROLE_LABELS[r])) {
          out.push({ role: r, heading: s.heading, steps: s.steps })
        }
      }
    }
    return out
  }, [activeRole, manual.sections, searchableRoles, trimmed])

  const filteredFaqs = useMemo(() => {
    return SHARED_TROUBLESHOOTING.filter((item) => {
      if (!canSwitch && !item.roles.includes(initialRole)) return false
      return matchesQuery(trimmed, item.problem, item.keywords, item.steps)
    })
  }, [canSwitch, initialRole, trimmed])

  const totalMatches = filteredSections.length + filteredFaqs.length

  return (
    <div className="grid gap-4">
      {/* Live Search Bar + Quick Problem Pills */}
      <section className="rounded-2xl border border-line bg-white p-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              canSwitch
                ? 'Search all guides & fixes… (e.g. reset QR, cancel order, thermal bill, refund, PIN)'
                : 'Search your guide & quick fixes… (e.g. reset QR, cancel order, PIN, bell)'
            }
            className="dg-input py-2.5 pl-10 pr-9 text-[13.5px]"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
            >
              <X className="size-4" />
            </button>
          ) : null}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-[11px] font-semibold text-muted">Quick help:</span>
          {QUICK_SEARCH_TOPICS.map((topic) => (
            <button
              key={topic}
              type="button"
              onClick={() => setQuery(query === topic ? '' : topic)}
              className={cn(
                'rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                query.toLowerCase() === topic.toLowerCase()
                  ? 'border-ink bg-ink text-white'
                  : 'border-line bg-paper text-muted hover:border-ink/35 hover:text-ink',
              )}
            >
              {topic}
            </button>
          ))}
        </div>

        {trimmed ? (
          <p className="mt-2 text-[11.5px] font-medium text-muted">
            Showing <strong className="text-ink">{totalMatches}</strong> matching{' '}
            {totalMatches === 1 ? 'guide' : 'guides'} for &ldquo;{query.trim()}&rdquo;
          </p>
        ) : null}
      </section>

      {/* Role Switcher Tabs (Owners & Managers) */}
      {canSwitch && !trimmed ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Role manuals">
            {ROLE_OPTIONS.map((r) => (
              <Link
                key={r}
                href={`/dashboard/manual?role=${r}`}
                onClick={(e) => {
                  e.preventDefault()
                  setActiveRole(r)
                  if (typeof window !== 'undefined') {
                    const url = new URL(window.location.href)
                    url.searchParams.set('role', r)
                    window.history.replaceState({}, '', url.toString())
                  }
                }}
                role="tab"
                aria-selected={r === activeRole}
                className={cn(
                  'rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors',
                  r === activeRole
                    ? 'border-ink bg-ink text-white'
                    : 'border-line bg-white text-muted hover:text-ink',
                )}
              >
                {ROLE_LABELS[r]} manual
              </Link>
            ))}
          </div>
          <Link href={manual.portalHref} className="dg-btn dg-btn-outline dg-btn-sm">
            {manual.portalLabel}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      ) : null}

      {/* Quick Tips */}
      {!trimmed && filteredTips.length > 0 ? (
        <section className="rounded-2xl border border-[#e6d6c3] bg-[#fbf7f2] p-5">
          <h2 className="flex items-center gap-2 text-[14px] font-semibold text-[#5e4123]">
            <Lightbulb className="size-4" aria-hidden="true" />
            Quick tips for {ROLE_LABELS[activeRole]}s
          </h2>
          <ul className="mt-3 grid gap-2 text-[13.5px] text-[#4c341b]">
            {filteredTips.map((tip) => (
              <li key={tip} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#9a5c1f]" aria-hidden="true" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Troubleshooting / Stuck? Results */}
      {filteredFaqs.length > 0 ? (
        <section className="grid gap-3">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
            <HelpCircle className="size-4 text-red" aria-hidden="true" />
            Stuck? Quick Fixes ({filteredFaqs.length})
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {filteredFaqs.map((faq) => (
              <article key={faq.problem} className="dg-card p-5">
                <h3 className="text-[14.5px] font-semibold leading-snug text-ink">
                  {faq.problem}
                </h3>
                <ol className="mt-3 grid gap-2 text-[13px] leading-relaxed text-ink/85">
                  {faq.steps.map((step, i) => (
                    <li key={step} className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-full bg-red/[0.08] font-mono text-[10.5px] font-bold text-red">
                        {i + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {/* Step-by-Step Sections */}
      {filteredSections.length > 0 ? (
        <section className="grid gap-3">
          <h2 className="text-[15px] font-semibold text-ink">
            {trimmed
              ? `Matching Step-by-Step Guides (${filteredSections.length})`
              : `${manual.title} — Step by Step`}
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {filteredSections.map((section) => (
              <section key={`${section.role}-${section.heading}`} className="dg-card p-5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-[15.5px] font-semibold text-ink">{section.heading}</h3>
                  {trimmed ? (
                    <span className="shrink-0 rounded-full border border-line bg-paper px-2 py-0.5 text-[10px] font-semibold text-muted">
                      {ROLE_LABELS[section.role]}
                    </span>
                  ) : null}
                </div>
                <ol className="mt-3.5 grid gap-2.5 text-[13px] leading-relaxed text-ink/85">
                  {section.steps.map((step, i) => (
                    <li key={step} className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-red/[0.08] font-mono text-[10.5px] font-bold text-red">
                        {i + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        </section>
      ) : null}

      {trimmed && totalMatches === 0 ? (
        <section className="dg-card flex flex-col items-center justify-center gap-2 p-10 text-center">
          <Search className="size-6 text-muted/50" />
          <p className="text-[14px] font-semibold text-ink">No matching guide found</p>
          <p className="max-w-sm text-[12.5px] text-muted">
            Try a shorter word like &ldquo;QR&rdquo;, &ldquo;PIN&rdquo;, &ldquo;bill&rdquo;, &ldquo;cancel&rdquo;, &ldquo;stock&rdquo;, or &ldquo;shift&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="dg-btn dg-btn-outline dg-btn-sm mt-1"
          >
            Clear search
          </button>
        </section>
      ) : null}
    </div>
  )
}
