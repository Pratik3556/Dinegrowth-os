'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Activity,
  BarChart3,
  Building2,
  CreditCard,
  ExternalLink,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  Settings,
  X,
  type LucideIcon,
} from 'lucide-react'
import { BrandMark } from '@/components/ui/brand'
import { Modal } from '@/components/ui/modal'
import { AgencyCommandPalette } from '@/components/agency/command-palette'
import { SubAccountSwitcher } from '@/components/agency/sub-account-switcher'
import { SidebarResizeHandle, useResizableSidebar } from '@/components/ui/resizable-sidebar'
import type { SwitcherAccount } from '@/lib/agency/switcher'
import { cn } from '@/lib/utils'

type NavItem = { href: string; label: string; icon: LucideIcon }

const AGENCY_NAV: NavItem[] = [
  { href: '/agency', label: 'Sub-Accounts', icon: Building2 },
  { href: '/agency/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/agency/activity', label: 'Activity & Logs', icon: Activity },
  { href: '/agency/broadcasts', label: 'Broadcasts', icon: Megaphone },
  { href: '/agency/billing', label: 'Billing', icon: CreditCard },
  { href: '/agency/settings', label: 'Settings', icon: Settings },
]

function getInitials(name: string, email: string): string {
  const source = (name.trim() || email.split('@')[0] || 'AG').trim()
  const parts = source.split(/\s+/)
  if (parts.length >= 2) return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase()
  return source.slice(0, 2).toUpperCase()
}

export function AgencyShell({
  agencyName,
  primaryColor,
  appDomain,
  accounts,
  admin,
  children,
}: {
  agencyName: string
  primaryColor: string
  appDomain: string
  accounts: SwitcherAccount[]
  admin: { name: string; email: string; role: 'super_admin' | 'member' }
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const { width, dragging, startResize, resetWidth } = useResizableSidebar(236)

  useEffect(() => {
    if (!open) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  function isActive(href: string) {
    if (href === '/agency') return pathname === '/agency' || pathname.startsWith('/agency/accounts')
    return pathname === href || pathname.startsWith(`${href}/`)
  }

  async function handleLock() {
    await fetch('/api/agency/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'lock' }),
    })
    router.replace('/agency/login')
    router.refresh()
  }

  async function handleSignOut() {
    setSigningOut(true)
    try {
      const res = await fetch('/api/agency/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      })
      const json = (await res.json().catch(() => ({}))) as { redirect?: string }
      window.location.href = json.redirect ?? '/cdn-cgi/access/logout'
    } finally {
      setConfirmSignOut(false)
      setSigningOut(false)
    }
  }

  const sidebar = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-14 items-center justify-between border-b border-line px-4">
        <Link href="/agency" className="transition-opacity hover:opacity-80">
          <BrandMark size="sm" />
        </Link>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="flex size-7 items-center justify-center rounded-md text-muted hover:bg-paper hover:text-ink lg:hidden"
          aria-label="Close navigation"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      {/* GHL-style Sub-Account Switcher + Ctrl+K Search */}
      <div className="grid gap-2 border-b border-line/80 px-3 py-2.5">
        <SubAccountSwitcher mode="agency" agencyName={agencyName} accounts={accounts} />
        <AgencyCommandPalette accounts={accounts} />
      </div>

      <nav aria-label="Agency" className="no-scrollbar flex-1 overflow-y-auto px-2.5 py-3">
        <ul className="grid gap-0.5">
          {AGENCY_NAV.map((item) => {
            const active = isActive(item.href)
            const Icon = item.icon
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] transition-colors',
                    active
                      ? 'bg-paper font-semibold text-ink'
                      : 'font-medium text-muted hover:bg-paper/60 hover:text-ink',
                  )}
                >
                  <Icon
                    className="size-[15px] shrink-0"
                    strokeWidth={active ? 2 : 1.75}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="border-t border-line p-3">
        <a
          href={`https://${appDomain}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between rounded-lg border border-line px-2.5 py-1.5 text-[12px] font-medium text-muted transition-colors hover:border-ink/25 hover:text-ink"
        >
          <span>{appDomain}</span>
          <ExternalLink className="size-3" aria-hidden="true" />
        </a>
        <div className="mt-2.5 flex items-center gap-2 px-0.5">
          <span
            aria-hidden="true"
            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-stone text-[10px] font-semibold text-ink"
          >
            {getInitials(admin.name, admin.email)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-medium leading-tight text-ink">{admin.name}</p>
            <p className="truncate text-[11px] text-muted">{admin.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLock}
            title="Lock (PIN required)"
            className="inline-flex size-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-paper hover:text-ink"
            aria-label="Lock screen"
          >
            <Lock className="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setConfirmSignOut(true)}
            title="Sign out of Zero Trust"
            className="inline-flex size-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-paper hover:text-red"
            aria-label="Sign out"
          >
            <LogOut className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div
      className="flex min-h-screen flex-col bg-paper lg:h-dvh lg:overflow-hidden"
      style={{ '--dg-sidebar-w': `${width}px` } as React.CSSProperties}
    >
      <aside className="dg-sidebar-fixed fixed inset-y-0 left-0 z-30 hidden border-r border-line bg-white lg:block">
        {sidebar}
        <SidebarResizeHandle
          dragging={dragging}
          onPointerDown={startResize}
          onDoubleClick={resetWidth}
        />
      </aside>

      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-[#1e100f]/40"
            aria-label="Close navigation overlay"
            onClick={() => setOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-[264px] max-w-[85vw] border-r border-line bg-white shadow-xl">
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className="dg-shell-offset flex min-h-screen min-w-0 flex-1 flex-col lg:h-dvh lg:min-h-0">
        <div className="sticky top-0 z-20 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line bg-white/95 px-4 backdrop-blur-sm lg:hidden">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex items-center gap-1.5 text-[13px] font-medium text-ink"
            aria-label="Open navigation"
          >
            <Menu className="size-4" aria-hidden="true" />
            Menu
          </button>
          <span className="text-[12.5px] font-semibold text-ink">{agencyName}</span>
          <span className="w-10" aria-hidden="true" />
        </div>

        <main className="no-scrollbar min-h-0 w-full min-w-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:px-7 lg:py-6">
          {children}
        </main>
      </div>

      {confirmSignOut ? (
        <Modal
          title="Sign out?"
          onClose={() => setConfirmSignOut(false)}
          widthClass="max-w-sm"
        >
          <p className="text-[13px] text-muted">
            This signs out of Cloudflare Zero Trust and locks your agency session for{' '}
            <span className="font-medium text-ink">{admin.email}</span>.
          </p>
          <div className="mt-5 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmSignOut(false)}
              className="dg-btn dg-btn-outline dg-btn-sm"
              disabled={signingOut}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="dg-btn dg-btn-primary dg-btn-sm"
              style={{ backgroundColor: primaryColor }}
            >
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
