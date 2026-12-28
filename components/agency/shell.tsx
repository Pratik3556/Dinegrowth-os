'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Building2,
  CreditCard,
  ExternalLink,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  X,
  type LucideIcon,
} from 'lucide-react'
import { BrandMark } from '@/components/ui/brand'
import { Modal } from '@/components/ui/modal'
import { cn } from '@/lib/utils'

type NavItem = { href: string; label: string; icon: LucideIcon }

const AGENCY_NAV: NavItem[] = [
  { href: '/agency', label: 'Sub-Accounts', icon: Building2 },
  { href: '/agency/billing', label: 'Billing & MRR', icon: CreditCard },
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
  admin,
  children,
}: {
  agencyName: string
  primaryColor: string
  appDomain: string
  admin: { name: string; email: string; role: 'super_admin' | 'member' }
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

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

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await fetch('/api/agency/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      })
    } finally {
      setConfirmSignOut(false)
      setSigningOut(false)
      router.replace('/agency/login')
      router.refresh()
    }
  }

  const activeLabel =
    pathname.startsWith('/agency/accounts')
      ? 'Sub-Account Details'
      : (AGENCY_NAV.find((item) => isActive(item.href))?.label ?? 'Sub-Accounts')

  const sidebar = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-16 items-center justify-between border-b border-line px-5">
        <Link href="/agency" className="transition-opacity hover:opacity-80">
          <BrandMark size="md" />
        </Link>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="flex size-8 items-center justify-center rounded-full border border-line text-muted transition-colors hover:border-ink hover:text-ink lg:hidden"
          aria-label="Close navigation"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      {/* Slim agency context strip */}
      <div className="border-b border-line/80 px-4 py-2.5">
        <div className="flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold leading-tight text-ink">
              {agencyName}
            </p>
            <p className="mt-0.5 truncate text-[11px] leading-tight text-muted">
              Command Center
            </p>
          </div>
          <span
            className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
            style={{ backgroundColor: primaryColor }}
          >
            {admin.role === 'super_admin' ? 'Owner' : 'Team'}
          </span>
        </div>
      </div>

      <nav aria-label="Agency" className="no-scrollbar flex-1 overflow-y-auto px-3 py-3">
        <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.11em] text-muted/80">
          Agency
        </p>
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
                    'relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors duration-150',
                    active
                      ? 'bg-red/[0.07] font-semibold text-red'
                      : 'text-ink/75 hover:bg-stone/70 hover:text-ink',
                  )}
                  style={active ? { color: primaryColor } : undefined}
                >
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-1.5 left-0 w-[2.5px] rounded-full"
                      style={{ backgroundColor: primaryColor }}
                    />
                  ) : null}
                  <Icon
                    className="size-[15px] shrink-0"
                    strokeWidth={active ? 2.1 : 1.75}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="border-t border-line p-4">
        <a
          href={`https://${appDomain}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between rounded-lg border border-line bg-paper/60 px-3 py-2 text-[12.5px] font-semibold text-ink transition-colors hover:border-ink/40 hover:bg-white"
        >
          <span>Client app</span>
          <ExternalLink className="size-3.5 text-muted" aria-hidden="true" />
        </a>
        <div className="mt-3 flex items-center gap-2.5 px-0.5">
          <span
            aria-hidden="true"
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-stone text-[11px] font-bold tracking-tight text-ink ring-1 ring-line"
          >
            {getInitials(admin.name, admin.email)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] font-semibold leading-tight text-ink">
              {admin.name}
            </p>
            <p className="truncate text-[11px] text-muted">{admin.email}</p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmSignOut(true)}
            title="Sign out"
            className="inline-flex size-8 items-center justify-center rounded-full border border-transparent text-muted transition-colors hover:border-line hover:bg-paper hover:text-red"
            aria-label="Sign out"
          >
            <LogOut className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-paper">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[252px] border-r border-line bg-white lg:block">
        {sidebar}
      </aside>

      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-[#1e100f]/45 backdrop-blur-[2px]"
            aria-label="Close navigation overlay"
            onClick={() => setOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-[276px] max-w-[85vw] border-r border-line bg-white shadow-[0_24px_60px_rgba(36,21,20,0.22)]">
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-[252px]">
        <div className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-line bg-paper/92 px-4 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex h-8.5 items-center gap-2 rounded-full border border-line bg-white px-3 text-[12.5px] font-semibold"
            aria-label="Open navigation"
          >
            <Menu className="size-4" aria-hidden="true" />
            Menu
          </button>
          <span className="text-[13px] font-semibold text-ink">{agencyName}</span>
          <span className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2.5 py-0.5 text-[10.5px] font-semibold text-muted">
            <ShieldCheck className="size-3 text-[#2a7a3b]" aria-hidden="true" />
            Agency
          </span>
        </div>

        <div className="sticky top-0 z-20 hidden h-14 items-center justify-between border-b border-line/80 bg-paper/90 px-9 backdrop-blur-md lg:flex">
          <div className="flex items-center gap-2 text-[12.5px]">
            <span className="text-muted">{agencyName}</span>
            <span className="text-[#c9beb2]" aria-hidden="true">/</span>
            <span className="font-semibold text-ink">{activeLabel}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-ink">
              <ShieldCheck className="size-3 text-[#2a7a3b]" aria-hidden="true" />
              Isolated Agency Auth
            </span>
          </div>
        </div>

        <main className="dg-enter w-full px-4 py-7 sm:px-6 lg:px-10 lg:py-9">
          {children}
        </main>
      </div>

      {confirmSignOut ? (
        <Modal
          eyebrow="Agency session"
          title="Sign out of Agency portal?"
          onClose={() => setConfirmSignOut(false)}
          widthClass="max-w-sm"
        >
          <p className="text-[13.5px] leading-relaxed text-muted">
            You&apos;ll need your password and a fresh 6-digit email OTP to sign back in as{' '}
            <strong className="text-ink">{admin.email}</strong>.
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
              <LogOut className="size-3.5" aria-hidden="true" />
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
