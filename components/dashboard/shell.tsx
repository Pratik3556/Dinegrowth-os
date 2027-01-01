'use client'

import { useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  CalendarCheck2,
  ChefHat,
  ClipboardCheck,
  Clock,
  CreditCard,
  ExternalLink,
  Grid2x2,
  History,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  Settings,
  Smartphone,
  Star,
  Ticket,
  UserCog,
  Users,
  UtensilsCrossed,
  Wallet,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { BrandMark } from '@/components/ui/brand'
import { SelectMenu } from '@/components/ui/select-menu'
import { SidebarResizeHandle, useResizableSidebar } from '@/components/ui/resizable-sidebar'
import { ThemeModeToggle } from '@/components/ui/theme-mode-toggle'
import { UiThemeProvider } from '@/components/ui/ui-theme-provider'
import {
  ShiftHeaderControl,
  type HeaderShiftConfig,
} from '@/components/dashboard/shift-header-control'
import {
  QuickSetupBot,
  QuickSetupOverlay,
  type QuickSetupRequestPayload,
  type QuickSetupSummary,
} from '@/components/dashboard/quick-setup-bot'
import { SubAccountSwitcher } from '@/components/agency/sub-account-switcher'
import type { SwitcherAccount } from '@/lib/agency/switcher'
import type { UiThemeConfig } from '@/lib/ui-theme'
import { signOutAction, switchOutletAction } from '@/app/dashboard/actions'
import { cn } from '@/lib/utils'

type NavItem = { href: string; label: string; group: 'Desk' | 'Grow' | 'Manage' }

const NAV_ICONS: Record<string, LucideIcon> = {
  '/dashboard': LayoutDashboard,
  '/dashboard/floor': Grid2x2,
  '/dashboard/bookings': CalendarCheck2,
  '/dashboard/waiter': ClipboardCheck,
  '/dashboard/kitchen': ChefHat,
  '/dashboard/exceptions': History,
  '/dashboard/staff': UserCog,
  '/dashboard/shifts': Clock,
  '/dashboard/vouchers': Ticket,
  '/dashboard/guests': Users,
  '/dashboard/menu': UtensilsCrossed,
  '/dashboard/qr': QrCode,
  '/dashboard/links': Link2,
  '/dashboard/reviews': Star,
  '/dashboard/automation': Zap,
  '/dashboard/analytics': BarChart3,
  '/dashboard/manual': BookOpen,
  '/dashboard/settings': Settings,
  '/dashboard/finance': Wallet,
  '/dashboard/payments': Smartphone,
  '/dashboard/billing': CreditCard,
}

function getInitials(name: string | null, email: string): string {
  const source = (name?.trim() || email.split('@')[0] || 'DG').trim()
  const parts = source.split(/\s+/)
  if (parts.length >= 2) return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase()
  return source.slice(0, 2).toUpperCase()
}

export function DashboardShell({
  navItems,
  roleLabel,
  restaurant,
  memberships,
  userEmail,
  userName,
  agencyView,
  initialUiTheme,
  canEditUiTheme = true,
  quickSetup,
  shiftConfig,
  children,
}: {
  navItems: NavItem[]
  roleLabel: string
  restaurant: {
    id: string
    name: string
    slug: string
    locality: string | null
    city: string
    logoUrl?: string | null
    planName: string
  }
  memberships: Array<{ id: string; label: string }>
  userEmail: string
  userName: string | null
  agencyView?: { agencyName: string; accounts: SwitcherAccount[] }
  initialUiTheme: UiThemeConfig
  canEditUiTheme?: boolean
  quickSetup?: { available: boolean; autoOpen: boolean }
  shiftConfig?: HeaderShiftConfig
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const router = useRouter()
  const isFullBleedPage = pathname === '/dashboard/floor'
  const [open, setOpen] = useState(false)
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const [quickSetupDone, setQuickSetupDone] = useState(false)
  const [setupOpen, setSetupOpen] = useState(false)
  const [setupOverlay, setSetupOverlay] = useState<{
    phase: 'running' | 'done' | 'error'
    elapsedSec: number
    stageIndex: number
    summary: QuickSetupSummary | null
    emailed: boolean
    error: string
  } | null>(null)
  const [switching, startSwitching] = useTransition()

  const showQuickSetupButton = Boolean(quickSetup?.available) && !quickSetupDone && !setupOverlay

  async function startQuickSetup(payload: QuickSetupRequestPayload) {
    // Close the chat drawer immediately and show the full-screen blurred 32s+ progress overlay
    setSetupOpen(false)
    setSetupOverlay({
      phase: 'running',
      elapsedSec: 0,
      stageIndex: 0,
      summary: null,
      emailed: false,
      error: '',
    })

    const startedAt = Date.now()
    const timer = window.setInterval(() => {
      const secs = Math.floor((Date.now() - startedAt) / 1000)
      setSetupOverlay((prev) =>
        prev && prev.phase === 'running'
          ? {
              ...prev,
              elapsedSec: secs,
              stageIndex: Math.min(5, Math.floor(secs / 5.5)),
            }
          : prev,
      )
    }, 500)

    try {
      const res = await fetch('/api/quick-setup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        summary?: QuickSetupSummary
        emailed?: boolean
      }

      if (!res.ok || !json.ok || !json.summary) {
        window.clearInterval(timer)
        setSetupOverlay({
          phase: 'error',
          elapsedSec: Math.floor((Date.now() - startedAt) / 1000),
          stageIndex: 0,
          summary: null,
          emailed: false,
          error: json.error ?? 'Could not complete quick setup. Please try again.',
        })
        return
      }

      // Pace the overlay smoothly for ~32 seconds (and extend naturally if backend took longer)
      const targetMinMs = 32_000
      const elapsedMs = Date.now() - startedAt
      if (elapsedMs < targetMinMs) {
        await new Promise((resolve) => window.setTimeout(resolve, targetMinMs - elapsedMs))
      }

      window.clearInterval(timer)
      setQuickSetupDone(true)
      try {
        sessionStorage.removeItem(`dg_qs_dismissed_${restaurant.id}`)
      } catch {
        /* ignore */
      }
      setSetupOverlay({
        phase: 'done',
        elapsedSec: Math.floor((Date.now() - startedAt) / 1000),
        stageIndex: 5,
        summary: json.summary,
        emailed: Boolean(json.emailed),
        error: '',
      })
      router.refresh()
    } catch {
      window.clearInterval(timer)
      setSetupOverlay({
        phase: 'error',
        elapsedSec: Math.floor((Date.now() - startedAt) / 1000),
        stageIndex: 0,
        summary: null,
        emailed: false,
        error: 'Connection interrupted. Check your email or reopen Quick Setup to confirm.',
      })
    }
  }

  useEffect(() => {
    if (!quickSetup?.autoOpen || quickSetupDone) return
    try {
      const dismissed = sessionStorage.getItem(`dg_qs_dismissed_${restaurant.id}`)
      if (dismissed === '1') return
    } catch {
      /* ignore */
    }
    setSetupOpen(true)
  }, [quickSetup?.autoOpen, quickSetupDone, restaurant.id])

  function closeSetupDrawer() {
    setSetupOpen(false)
    try {
      if (!quickSetupDone) {
        sessionStorage.setItem(`dg_qs_dismissed_${restaurant.id}`, '1')
      }
    } catch {
      /* ignore */
    }
  }
  const { width, collapsed, toggleCollapsed, dragging, startResize, resetWidth } =
    useResizableSidebar(232)

  const groups: Array<NavItem['group']> = ['Desk', 'Grow', 'Manage']

  useEffect(() => {
    if (!open) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  function isActive(href: string) {
    if (href === '/dashboard') return pathname === '/dashboard'
    return pathname === href || pathname.startsWith(`${href}/`)
  }

  const activeNav = navItems.find((item) => isActive(item.href))

  function switchOutlet(value: string) {
    if (value === restaurant.id) return
    startSwitching(() => {
      void switchOutletAction(value)
    })
  }

  function exitToAgencyView() {
    void fetch('/api/agency/switch', { method: 'DELETE' }).then(() => {
      window.location.href = '/agency'
    })
  }

  function renderSidebar(isMobileDrawer = false) {
    const isRail = collapsed && !isMobileDrawer
    return (
      <div className="flex h-full w-full min-w-0 flex-col bg-white">
        <div
          className={cn(
            'flex h-12 shrink-0 items-center border-b border-line',
            isRail ? 'justify-center px-2' : 'justify-between gap-2 px-3.5',
          )}
        >
          {!isRail ? (
            <Link
              href="/dashboard"
              aria-label="DineGrowth dashboard"
              className="min-w-0 truncate transition-opacity hover:opacity-80"
            >
              <BrandMark size="md" />
            </Link>
          ) : null}
          <button
            type="button"
            onClick={() => (isMobileDrawer ? setOpen(false) : toggleCollapsed())}
            title={isRail ? 'Expand sidebar' : 'Collapse sidebar'}
            className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-paper hover:text-ink"
            aria-label={isRail ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isMobileDrawer ? (
              <X className="size-4" aria-hidden="true" />
            ) : isRail ? (
              <PanelLeftOpen className="size-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Slim outlet & role strip (or GHL-style Agency switcher when entered from Agency View) */}
        <div className={cn('min-w-0 border-b border-line/80 py-2.5', isRail ? 'px-2' : 'px-3')}>
          {agencyView ? (
            <SubAccountSwitcher
              mode="subaccount"
              agencyName={agencyView.agencyName}
              accounts={agencyView.accounts}
              collapsed={isRail}
              activeAccount={{
                id: restaurant.id,
                name: restaurant.name,
                subtitle: restaurant.locality ? `${restaurant.locality}, ${restaurant.city}` : restaurant.city,
                logoUrl: restaurant.logoUrl,
              }}
            />
          ) : isRail ? (
            <div className="flex justify-center">
              <span
                title={`${restaurant.name} · ${roleLabel}`}
                className="flex size-8 items-center justify-center rounded-md border border-line bg-paper text-[10.5px] font-bold text-ink"
              >
                {restaurant.name.slice(0, 2).toUpperCase()}
              </span>
            </div>
          ) : memberships.length > 1 ? (
            <div className="grid gap-1.5 px-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[10px] font-semibold uppercase tracking-[0.09em] text-muted">
                  Active outlet
                </span>
                <span className="shrink-0 rounded-full bg-red/[0.08] px-2 py-0.5 text-[10px] font-semibold text-red">
                  {roleLabel}
                </span>
              </div>
              <SelectMenu
                options={memberships.map((m) => ({ value: m.id, label: m.label }))}
                defaultValue={restaurant.id}
                onChange={switchOutlet}
                disabled={switching}
                placeholder="Choose outlet"
              />
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="min-w-0 flex-1 overflow-hidden">
                <p className="truncate text-[13px] font-semibold leading-tight text-ink">
                  {restaurant.name}
                </p>
                <p className="mt-0.5 truncate text-[11px] leading-tight text-muted">
                  {restaurant.city} · {restaurant.planName}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-red/[0.08] px-2 py-0.5 text-[10px] font-semibold text-red">
                {roleLabel}
              </span>
            </div>
          )}
        </div>

        <nav aria-label="Dashboard" className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-2 py-2.5">
          {groups.map((group) => {
            const items = navItems.filter((item) => item.group === group)
            if (items.length === 0) return null
            return (
              <div key={group} className="mb-3 last:mb-0">
                {!isRail ? (
                  <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted/75">
                    {group}
                  </p>
                ) : null}
                <ul className="grid gap-0.5">
                  {items.map((item) => {
                    const active = isActive(item.href)
                    const Icon = NAV_ICONS[item.href] ?? LayoutDashboard
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setOpen(false)}
                          title={isRail ? item.label : undefined}
                          aria-current={active ? 'page' : undefined}
                          className={cn(
                            'relative flex items-center rounded-md py-1.5 text-[13px] font-medium transition-colors duration-150',
                            isRail ? 'justify-center px-2' : 'gap-2 px-2.5',
                            active
                              ? 'bg-red/[0.07] font-semibold text-red'
                              : 'text-ink/75 hover:bg-stone/70 hover:text-ink',
                          )}
                        >
                          {active && !isRail ? (
                            <span
                              aria-hidden="true"
                              className="absolute inset-y-1 left-0 w-[2.5px] rounded-full bg-red"
                            />
                          ) : null}
                          <Icon
                            className={cn(
                              'size-[15px] shrink-0 transition-colors',
                              active ? 'text-red' : 'text-muted',
                            )}
                            strokeWidth={active ? 2.1 : 1.75}
                            aria-hidden="true"
                          />
                          {!isRail ? <span className="truncate">{item.label}</span> : null}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
        </nav>

        <div className={cn('grid gap-2 shrink-0 border-t border-line', isRail ? 'p-2' : 'p-4')}>
          {shiftConfig ? (
            <ShiftHeaderControl config={shiftConfig} variant="sidebar" collapsed={isRail} />
          ) : null}
          {!isRail ? (
            <a
              href={`/r/${restaurant.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-w-0 items-center justify-between overflow-hidden rounded-lg border border-line bg-paper/60 px-3 py-2 text-[12.5px] font-semibold text-ink transition-colors hover:border-ink/40 hover:bg-white"
            >
              <span className="truncate">View live menu</span>
              <ExternalLink className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
            </a>
          ) : null}
          <div className={cn('flex items-center gap-2', isRail ? 'flex-col' : 'mt-1 px-0.5')}>
            <span
              aria-hidden="true"
              title={userEmail}
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-stone text-[11px] font-bold tracking-tight text-ink ring-1 ring-line"
            >
              {getInitials(userName, userEmail)}
            </span>
            {!isRail ? (
              <div className="min-w-0 flex-1 overflow-hidden">
                <p className="truncate text-[12.5px] font-semibold leading-tight text-ink">
                  {userName || 'Signed in'}
                </p>
                <p className="truncate text-[11px] text-muted">{userEmail}</p>
              </div>
            ) : null}
            {agencyView ? (
              <button
                type="button"
                onClick={exitToAgencyView}
                title="Back to Agency View"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-transparent text-muted transition-colors hover:border-line hover:bg-paper hover:text-ink"
                aria-label="Back to Agency View"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmSignOut(true)}
                title="Sign out"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-transparent text-muted transition-colors hover:border-line hover:bg-paper hover:text-red"
                aria-label="Sign out"
              >
                <LogOut className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <UiThemeProvider
      initialTheme={initialUiTheme}
      endpoint="/api/ui-theme"
      scopeKey={`rest:${restaurant.id}`}
      canPersistServer={canEditUiTheme}
    >
    <div
      className="min-h-screen overflow-x-clip bg-paper"
      style={{ '--dg-sidebar-w': `${width}px` } as React.CSSProperties}
    >
      <aside className="dg-sidebar-fixed fixed inset-y-0 left-0 z-30 hidden border-r border-line bg-white print:hidden lg:block">
        {renderSidebar(false)}
        <SidebarResizeHandle
          collapsed={collapsed}
          dragging={dragging}
          onPointerDown={startResize}
          onDoubleClick={resetWidth}
        />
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
            {renderSidebar(true)}
          </aside>
        </div>
      ) : null}

      <div className="dg-shell-offset min-w-0">
        {/* Mobile sticky bar */}
        <div className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-line bg-paper/92 px-4 backdrop-blur-md print:hidden lg:hidden">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex h-8.5 items-center gap-2 rounded-full border border-line bg-white px-3 text-[12.5px] font-semibold"
            aria-label="Open navigation"
          >
            <Menu className="size-4" aria-hidden="true" />
            Menu
          </button>
          <Link href="/dashboard" aria-label="DineGrowth">
            <BrandMark size="sm" />
          </Link>
          <div className="flex items-center gap-1.5">
            {showQuickSetupButton ? (
              <button
                type="button"
                onClick={() => setSetupOpen(true)}
                className="dg-setup-pulse inline-flex h-7 items-center gap-1.5 rounded-full bg-red px-2.5 text-[11px] font-semibold text-white"
              >
                <span className="relative flex size-1.5">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-white opacity-75" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-white" />
                </span>
                Setup
              </button>
            ) : null}
            <ThemeModeToggle />
            <span className="rounded-full border border-line bg-white px-2.5 py-0.5 text-[10.5px] font-semibold text-muted">
              {roleLabel}
            </span>
          </div>
        </div>

        {/* Desktop utility bar */}
        <div className="sticky top-0 z-20 hidden h-12 items-center justify-between border-b border-line bg-white/95 px-6 backdrop-blur-md print:hidden lg:flex">
          <div className="flex items-center gap-1.5 text-[12.5px]">
            <span className="text-muted">{restaurant.name}</span>
            <span className="text-[#c9beb2]" aria-hidden="true">/</span>
            <span className="font-semibold text-ink">{activeNav?.label ?? 'Home'}</span>
          </div>
          <div className="flex items-center gap-2">
            {showQuickSetupButton ? (
              <button
                type="button"
                onClick={() => setSetupOpen(true)}
                className="dg-setup-pulse inline-flex h-7 items-center gap-1.5 rounded-full bg-red px-3 text-[11.5px] font-semibold text-white transition-opacity hover:opacity-95"
              >
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-white opacity-75" />
                  <span className="relative inline-flex size-2 rounded-full bg-white" />
                </span>
                Quick Setup
              </button>
            ) : null}
            {agencyView ? (
              <button
                type="button"
                onClick={exitToAgencyView}
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-ink/20 bg-white px-2.5 text-[11.5px] font-semibold text-ink transition-colors hover:border-ink/50"
              >
                <ArrowLeft className="size-3" aria-hidden="true" />
                Agency View
              </button>
            ) : null}
            <span className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line bg-paper px-2 text-[11px] font-semibold text-ink">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-[#2a7a3b]" />
              Live
            </span>
            <ThemeModeToggle />
            <Link
              href="/dashboard/manual"
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line bg-white px-2.5 text-[11.5px] font-medium text-muted transition-colors hover:border-ink/40 hover:text-ink"
            >
              <BookOpen className="size-3" aria-hidden="true" />
              Guide
            </Link>
            <a
              href={`/r/${restaurant.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line bg-white px-2.5 text-[11.5px] font-medium text-ink transition-colors hover:border-ink/40"
            >
              Public page
              <ExternalLink className="size-3 text-muted" aria-hidden="true" />
            </a>
          </div>
        </div>

        <main
          className={cn(
            'dg-enter w-full',
            isFullBleedPage ? 'p-0' : 'px-4 py-4 sm:px-5 lg:px-6 lg:py-4',
          )}
        >
          {children}
        </main>
      </div>

      {shiftConfig ? (
        <ShiftHeaderControl config={shiftConfig} variant="prompt-only" enableAutoPrompt />
      ) : null}

      {quickSetup?.available || setupOpen ? (
        <QuickSetupBot
          restaurantName={restaurant.name}
          ownerEmail={userEmail}
          open={setupOpen}
          onClose={closeSetupDrawer}
          onStartSetup={(payload) => void startQuickSetup(payload)}
        />
      ) : null}

      {setupOverlay ? (
        <QuickSetupOverlay
          restaurantName={restaurant.name}
          ownerEmail={userEmail}
          phase={setupOverlay.phase}
          elapsedSec={setupOverlay.elapsedSec}
          stageIndex={setupOverlay.stageIndex}
          summary={setupOverlay.summary}
          emailed={setupOverlay.emailed}
          error={setupOverlay.error}
          onClose={() => setSetupOverlay(null)}
        />
      ) : null}

      {confirmSignOut ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e100f]/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="signout-title"
        >
          <div className="dg-card w-full max-w-sm p-6">
            <h2 id="signout-title" className="font-display text-[24px] leading-tight text-ink">
              Sign out of DineGrowth?
            </h2>
            <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
              You&apos;ll need a one-time email code to sign back in as <strong>{userEmail}</strong>.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmSignOut(false)}
                className="dg-btn dg-btn-outline dg-btn-sm"
              >
                Cancel
              </button>
              <form action={signOutAction}>
                <button type="submit" className="dg-btn dg-btn-primary dg-btn-sm">
                  <LogOut className="size-3.5" aria-hidden="true" />
                  Sign out
                </button>
              </form>
            </div>
          </div>
        </div>
      ) : null}
    </div>
    </UiThemeProvider>
  )
}
