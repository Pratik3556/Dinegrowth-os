'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  CreditCard,
  Mail,
  Megaphone,
  Search,
  Server,
  Settings,
  Wrench,
} from 'lucide-react'
import type { SwitcherAccount } from '@/lib/agency/switcher'

const PAGES = [
  { href: '/agency', label: 'Sub-Accounts', icon: Building2 },
  { href: '/agency/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/agency/activity', label: 'Activity & Logs', icon: Activity },
  { href: '/agency/infrastructure', label: 'Infrastructure Health', icon: Server },
  { href: '/agency/broadcasts', label: 'Broadcasts', icon: Megaphone },
  { href: '/agency/billing', label: 'Billing & GST Invoices', icon: CreditCard },
  { href: '/agency/settings', label: 'Settings', icon: Settings },
  { href: '/agency/settings?tab=snapshots', label: 'Snapshots (Settings)', icon: Building2 },
  { href: '/agency/settings?tab=emails', label: 'Email Templates (Settings)', icon: Mail },
  { href: '/agency/settings?tab=tools', label: 'System & Tools (Settings)', icon: Wrench },
]

export function AgencyCommandPalette({
  accounts,
  collapsed = false,
}: {
  accounts: SwitcherAccount[]
  collapsed?: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((v) => !v)
      } else if (e.key === 'Escape' && open) {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  useEffect(() => {
    if (open) {
      setQuery('')
      setTimeout(() => inputRef.current?.focus(), 20)
    }
  }, [open])

  const filteredPages = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return PAGES
    return PAGES.filter((p) => p.label.toLowerCase().includes(q))
  }, [query])

  const filteredAccounts = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return accounts.slice(0, 6)
    return accounts
      .filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.city.toLowerCase().includes(q) ||
          a.slug.toLowerCase().includes(q),
      )
      .slice(0, 8)
  }, [accounts, query])

  async function openDashboard(restaurantId: string) {
    setOpen(false)
    const res = await fetch('/api/agency/switch', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ restaurantId }),
    })
    if (res.ok) window.location.href = '/dashboard'
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Search (Ctrl K)"
        className={
          collapsed
            ? 'flex h-9 w-full items-center justify-center rounded-lg border border-line bg-paper/50 text-muted transition-colors hover:border-ink/25 hover:text-ink'
            : 'flex h-8 w-full min-w-0 items-center justify-between gap-2 overflow-hidden rounded-lg border border-line bg-paper/50 px-2.5 text-[12px] text-muted transition-colors hover:border-ink/25 hover:text-ink'
        }
      >
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          <Search className="size-3.5 shrink-0" aria-hidden="true" />
          {!collapsed ? <span className="truncate">Search</span> : null}
        </span>
        {!collapsed ? (
          <kbd className="shrink-0 rounded border border-line bg-white px-1 py-0.5 font-mono text-[9.5px] text-muted">
            Ctrl K
          </kbd>
        ) : null}
      </button>

      {open ? (
        <div className="fixed inset-0 z-[120] flex items-start justify-center bg-[#1e100f]/45 p-4 pt-[12vh] backdrop-blur-[2px]">
          <button
            type="button"
            className="absolute inset-0 cursor-default"
            aria-label="Close search"
            onClick={() => setOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md overflow-hidden rounded-xl border border-line bg-white shadow-[0_24px_60px_rgba(30,16,15,0.22)]">
            <div className="flex items-center gap-2.5 border-b border-line px-3.5 py-2.5">
              <Search className="size-4 shrink-0 text-muted" aria-hidden="true" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to page or switch into outlet…"
                className="w-full bg-transparent text-[13.5px] text-ink outline-none placeholder:text-muted"
              />
            </div>
            <div className="no-scrollbar max-h-[340px] overflow-y-auto p-2">
              {filteredPages.length > 0 ? (
                <div className="mb-2">
                  <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
                    Pages
                  </p>
                  {filteredPages.map((p) => {
                    const Icon = p.icon
                    return (
                      <button
                        key={p.href}
                        type="button"
                        onClick={() => {
                          setOpen(false)
                          router.push(p.href)
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-ink hover:bg-paper"
                      >
                        <Icon className="size-4 text-muted" aria-hidden="true" />
                        {p.label}
                      </button>
                    )
                  })}
                </div>
              ) : null}

              {filteredAccounts.length > 0 ? (
                <div>
                  <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
                    Sub-Accounts (open dashboard)
                  </p>
                  {filteredAccounts.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => openDashboard(a.id)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] hover:bg-paper"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">{a.name}</p>
                        <p className="truncate text-[11px] text-muted">
                          {a.city} · /{a.slug}
                        </p>
                      </div>
                      <ArrowRight className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              ) : null}

              {filteredPages.length === 0 && filteredAccounts.length === 0 ? (
                <p className="py-8 text-center text-[12.5px] text-muted">No results</p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
