'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Building2, Check, ChevronsUpDown, Plus, Search } from 'lucide-react'
import type { SwitcherAccount } from '@/lib/agency/switcher'
import { cn } from '@/lib/utils'

function initials(name: string): string {
  const words = name.trim().split(/\s+/)
  if (words.length >= 2) return `${words[0]![0]}${words[1]![0]}`.toUpperCase()
  return name.slice(0, 2).toUpperCase() || 'DG'
}

export function SubAccountSwitcher({
  mode,
  agencyName,
  accounts,
  activeAccount,
  collapsed = false,
}: {
  mode: 'agency' | 'subaccount'
  agencyName: string
  accounts: SwitcherAccount[]
  activeAccount?: { id: string; name: string; subtitle: string; logoUrl?: string | null }
  collapsed?: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return accounts
    return accounts.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.city.toLowerCase().includes(q) ||
        (a.locality?.toLowerCase().includes(q) ?? false) ||
        a.slug.toLowerCase().includes(q),
    )
  }, [accounts, query])

  async function switchToSubAccount(restaurantId: string) {
    setBusyId(restaurantId)
    try {
      const res = await fetch('/api/agency/switch', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ restaurantId }),
      })
      if (res.ok) {
        setOpen(false)
        setQuery('')
        window.location.href = '/dashboard'
      }
    } finally {
      setBusyId(null)
    }
  }

  async function switchToAgencyView() {
    setBusyId('agency')
    try {
      const res = await fetch('/api/agency/switch', { method: 'DELETE' })
      if (res.ok) {
        setOpen(false)
        setQuery('')
        window.location.href = '/agency'
      }
    } finally {
      setBusyId(null)
    }
  }

  const triggerTitle = mode === 'subaccount' && activeAccount ? activeAccount.name : agencyName
  const triggerSub =
    mode === 'subaccount' && activeAccount
      ? activeAccount.subtitle
      : `${accounts.length} sub-account${accounts.length === 1 ? '' : 's'}`

  return (
    <div ref={rootRef} className="relative w-full min-w-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title={collapsed ? `${triggerTitle} — switch account` : undefined}
        className={cn(
          'flex w-full min-w-0 items-center overflow-hidden rounded-lg border transition-colors',
          collapsed ? 'justify-center p-1.5' : 'justify-between gap-2 px-2 py-2 text-left',
          open
            ? 'border-ink/40 bg-paper'
            : 'border-line bg-paper/55 hover:border-ink/25 hover:bg-paper',
        )}
      >
        <div className={cn('flex min-w-0 items-center', collapsed ? 'justify-center' : 'flex-1 gap-2')}>
          {mode === 'subaccount' && activeAccount?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={activeAccount.logoUrl}
              alt=""
              className="size-7 shrink-0 rounded-md border border-line object-cover"
            />
          ) : (
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-line bg-white text-[10.5px] font-semibold text-ink">
              {mode === 'subaccount' && activeAccount ? (
                initials(activeAccount.name)
              ) : (
                <Building2 className="size-3.5 text-muted" aria-hidden="true" />
              )}
            </span>
          )}
          {!collapsed ? (
            <div className="min-w-0 flex-1 overflow-hidden">
              <p className="truncate text-[12.5px] font-semibold leading-tight text-ink">
                {triggerTitle}
              </p>
              <p className="mt-0.5 truncate text-[11px] leading-tight text-muted">{triggerSub}</p>
            </div>
          ) : null}
        </div>
        {!collapsed ? (
          <ChevronsUpDown className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
        ) : null}
      </button>

      {open ? (
        <div className="absolute left-0 top-full z-[90] mt-1.5 w-[290px] max-w-[85vw] overflow-hidden rounded-xl border border-line bg-white shadow-[0_16px_44px_rgba(36,21,20,0.16)] lg:left-full lg:top-0 lg:ml-2 lg:mt-0">
          <div className="border-b border-line p-2.5">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search for a sub-account"
                className="h-8.5 w-full rounded-lg border border-line bg-paper/50 pl-8 pr-3 text-[12.5px] text-ink placeholder:text-muted focus:border-ink/40 focus:bg-white focus:outline-none"
              />
            </div>

            {mode === 'subaccount' ? (
              <button
                type="button"
                disabled={busyId === 'agency'}
                onClick={switchToAgencyView}
                className="mt-2 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12.5px] font-semibold text-ink transition-colors hover:bg-paper"
              >
                <span className="flex size-5 items-center justify-center rounded-full bg-ink text-white">
                  <ArrowLeft className="size-3" aria-hidden="true" />
                </span>
                {busyId === 'agency' ? 'Returning…' : 'Switch to Agency View'}
              </button>
            ) : null}
          </div>

          <div className="no-scrollbar max-h-[300px] overflow-y-auto p-1.5">
            <p className="px-2 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
              All accounts ({filtered.length})
            </p>
            {filtered.length === 0 ? (
              <p className="px-2 py-5 text-center text-[12px] text-muted">No matching accounts</p>
            ) : (
              filtered.map((acct) => {
                const isCurrent = mode === 'subaccount' && activeAccount?.id === acct.id
                const isBusy = busyId === acct.id
                return (
                  <button
                    key={acct.id}
                    type="button"
                    disabled={Boolean(busyId)}
                    onClick={() => (isCurrent ? setOpen(false) : switchToSubAccount(acct.id))}
                    className={cn(
                      'flex w-full items-center justify-between gap-2.5 rounded-lg px-2 py-2 text-left transition-colors',
                      isCurrent ? 'bg-paper' : 'hover:bg-paper/75',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {acct.logoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={acct.logoUrl}
                          alt=""
                          className="size-7 shrink-0 rounded-full border border-line object-cover"
                        />
                      ) : (
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-stone text-[10px] font-semibold text-ink">
                          {initials(acct.name)}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-medium text-ink">
                          {isBusy ? 'Opening…' : acct.name}
                        </p>
                        <p className="truncate text-[11px] text-muted">
                          {acct.locality ? `${acct.locality}, ` : ''}
                          {acct.city}
                        </p>
                      </div>
                    </div>
                    {isCurrent ? (
                      <Check className="size-3.5 shrink-0 text-ink" aria-hidden="true" />
                    ) : acct.accountStatus === 'suspended' ? (
                      <span className="shrink-0 text-[10px] font-medium text-red">Paused</span>
                    ) : acct.accountStatus === 'trial' ? (
                      <span className="shrink-0 text-[10px] font-medium text-amber-700">Trial</span>
                    ) : null}
                  </button>
                )
              })
            )}
          </div>

          <div className="border-t border-line p-1.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                if (mode === 'subaccount') {
                  void fetch('/api/agency/switch', { method: 'DELETE' }).then(() => {
                    window.location.href = '/agency'
                  })
                } else {
                  router.push('/agency')
                }
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] font-medium text-muted transition-colors hover:bg-paper hover:text-ink"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Manage all sub-accounts
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
