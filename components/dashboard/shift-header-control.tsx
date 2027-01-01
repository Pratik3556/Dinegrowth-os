'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Clock, Coffee, Play, Square, X } from 'lucide-react'
import { toast } from '@/components/ui/toast'
import type { ActiveShiftView } from '@/lib/services/shifts'
import { cn } from '@/lib/utils'

function fmtMins(m: number) {
  const safe = Math.max(0, Math.floor(m))
  const hrs = Math.floor(safe / 60)
  const mins = safe % 60
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`
}

export const SHIFT_CHANGED_EVENT = 'dg:shift-changed'

export type HeaderShiftConfig = {
  restaurantId: string
  userId: string
  roleLabel: string
  initialShift: ActiveShiftView | null
  shouldAutoPromptPunchIn: boolean
  hoursSummary: string
  istDateKey: string
}

export function ShiftHeaderControl({
  config,
  variant = 'sidebar',
  collapsed = false,
  enableAutoPrompt = false,
}: {
  config: HeaderShiftConfig
  variant?: 'sidebar' | 'prompt-only'
  collapsed?: boolean
  enableAutoPrompt?: boolean
}) {
  const [shift, setShift] = useState<ActiveShiftView | null>(config.initialShift)
  const [menuOpen, setMenuOpen] = useState(false)
  const [promptOpen, setPromptOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  const dismissKey = `dg_punch_skip_${config.restaurantId}_${config.userId}_${config.istDateKey}`

  // Listen to updates from sibling instances
  useEffect(() => {
    const onShiftEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ shift: ActiveShiftView | null }>).detail
      if (detail && 'shift' in detail) {
        setShift(detail.shift)
      }
    }
    window.addEventListener(SHIFT_CHANGED_EVENT, onShiftEvent)
    return () => window.removeEventListener(SHIFT_CHANGED_EVENT, onShiftEvent)
  }, [])

  // Show punch-in pop-up whenever a staff user opens the dashboard without an active shift
  useEffect(() => {
    if (!enableAutoPrompt) return
    if (!config.shouldAutoPromptPunchIn || shift) return
    try {
      if (sessionStorage.getItem(dismissKey) === '1') return
    } catch {
      /* ignore */
    }
    setPromptOpen(true)
  }, [enableAutoPrompt, config.shouldAutoPromptPunchIn, shift, dismissKey])

  // Close popover on outside click / Escape
  useEffect(() => {
    if (!menuOpen) return
    const onClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      window.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  function emitShift(next: ActiveShiftView | null) {
    window.dispatchEvent(new CustomEvent(SHIFT_CHANGED_EVENT, { detail: { shift: next } }))
  }

  async function act(action: 'clock_in' | 'start_break' | 'end_break' | 'clock_out') {
    const prev = shift
    const optimistic: ActiveShiftView | null =
      action === 'clock_out'
        ? null
        : action === 'clock_in'
          ? {
              id: prev?.id ?? 'optimistic',
              status: 'active',
              startedAt: new Date().toISOString(),
              breakStartedAt: null,
              totalBreakMinutes: 0,
              workedMinutes: 0,
            }
          : action === 'start_break' && prev
            ? { ...prev, status: 'on_break', breakStartedAt: new Date().toISOString() }
            : action === 'end_break' && prev
              ? { ...prev, status: 'active', breakStartedAt: null }
              : prev

    setShift(optimistic)
    emitShift(optimistic)
    setBusy(true)

    try {
      const res = await fetch('/api/shifts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        shift?: ActiveShiftView | null
        error?: string
      }
      if (!res.ok || !data.ok) {
        setShift(prev)
        emitShift(prev)
        toast.error(data.error ?? 'Could not update shift.')
        return
      }
      const next = data.shift ?? null
      setShift(next)
      emitShift(next)
      if (action === 'clock_in') {
        setPromptOpen(false)
        setMenuOpen(false)
        toast.success('Punched in — shift started.')
      } else if (action === 'start_break') {
        setMenuOpen(false)
        toast.success('Break started — alerts paused.')
      } else if (action === 'end_break') {
        setMenuOpen(false)
        toast.success('Back on duty.')
      } else {
        setMenuOpen(false)
        toast.success('Shift ended.')
      }
    } catch {
      setShift(prev)
      emitShift(prev)
      toast.error('Connection issue — shift was not updated.')
    } finally {
      setBusy(false)
    }
  }

  function dismissDailyPrompt() {
    setPromptOpen(false)
    try {
      sessionStorage.setItem(dismissKey, '1')
    } catch {
      /* ignore */
    }
  }

  const status = shift?.status ?? 'ended'
  const dotCls =
    status === 'active'
      ? 'bg-[#2a7a3b]'
      : status === 'on_break'
        ? 'bg-amber-500'
        : 'bg-[#9b8f88]'

  const statusWord =
    status === 'active' ? 'On duty' : status === 'on_break' ? 'On break' : 'Off duty'

  const promptModal =
    enableAutoPrompt && promptOpen ? (
      <div
        className="fixed inset-0 z-[60] flex items-end justify-center bg-black/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Punch in to start your shift"
      >
        <div className="dg-sheet-up w-full rounded-t-[24px] border border-line bg-white p-6 shadow-2xl sm:max-w-sm sm:rounded-2xl">
          <div className="flex items-start justify-between gap-2">
            <div className="flex size-10 items-center justify-center rounded-xl border border-line bg-paper text-[#1f6a32]">
              <Clock className="size-5" aria-hidden="true" />
            </div>
            <button
              type="button"
              onClick={dismissDailyPrompt}
              className="rounded-full p-1 text-muted hover:bg-paper hover:text-ink"
              aria-label="Dismiss"
            >
              <X className="size-4" />
            </button>
          </div>
          <h2 className="mt-4 font-display text-[24px] leading-tight text-ink">
            Ready to punch in?
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            Start your <strong className="text-ink">{config.roleLabel}</strong> shift to log hours and receive live floor updates.
            Today&apos;s hours: <strong className="text-ink">{config.hoursSummary}</strong>.
          </p>
          <div className="mt-5 grid gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void act('clock_in')}
              className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#224d28] text-[13.5px] font-semibold text-white hover:bg-[#193b1e] disabled:opacity-50"
            >
              <Play className="size-4" aria-hidden="true" />
              {busy ? 'Punching in…' : 'Punch in & start work'}
            </button>
            <button
              type="button"
              onClick={dismissDailyPrompt}
              className="inline-flex h-9 w-full items-center justify-center rounded-xl text-[12.5px] font-medium text-muted hover:bg-paper hover:text-ink"
            >
              Not now
            </button>
          </div>
        </div>
      </div>
    ) : null

  if (variant === 'prompt-only') {
    return promptModal
  }

  return (
    <>
      <div ref={wrapRef} className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          title={`Shift: ${statusWord}`}
          className={cn(
            'flex w-full items-center rounded-lg border text-[12px] font-semibold transition-colors',
            collapsed ? 'h-8 justify-center px-0' : 'h-8.5 justify-between px-2.5',
            status === 'active'
              ? 'border-[#cde0cc] bg-[#f3f8f2] text-[#1f6a32]'
              : status === 'on_break'
                ? 'border-amber-300 bg-amber-50 text-amber-800'
                : 'border-line bg-paper/70 text-ink hover:border-ink/40',
          )}
          aria-expanded={menuOpen}
          aria-label="Shift controls"
        >
          <span className="inline-flex min-w-0 items-center gap-2">
            <span className={cn('size-2 shrink-0 rounded-full', dotCls)} aria-hidden="true" />
            {!collapsed ? <span className="truncate">{status === 'ended' ? 'Punch in' : statusWord}</span> : null}
          </span>
          {!collapsed && shift ? (
            <span className="shrink-0 text-[11px] font-medium opacity-80 tabular-nums">
              {fmtMins(shift.workedMinutes)}
            </span>
          ) : null}
        </button>

        {menuOpen ? (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[1px] sm:hidden"
              onClick={() => setMenuOpen(false)}
              aria-hidden="true"
            />
            <div
              className={cn(
                'dg-sheet-up fixed inset-x-0 bottom-0 z-50 rounded-t-[20px] border border-line bg-white p-4 shadow-2xl sm:absolute sm:inset-x-auto sm:bottom-full sm:mb-2 sm:w-60 sm:rounded-xl sm:p-3.5',
                collapsed ? 'sm:left-0' : 'sm:left-0',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                    <span className={cn('size-2 rounded-full', dotCls)} />
                    {config.roleLabel} ·{' '}
                    {status === 'active' ? 'On duty' : status === 'on_break' ? 'On break' : 'Off duty'}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-muted tabular-nums">
                    {shift
                      ? `${fmtMins(shift.workedMinutes)} worked${shift.totalBreakMinutes > 0 ? ` · ${fmtMins(shift.totalBreakMinutes)} break` : ''}`
                      : `Hours today: ${config.hoursSummary}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-md p-1 text-muted hover:bg-paper hover:text-ink sm:hidden"
                  aria-label="Close"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="mt-3 grid gap-2">
                {status === 'ended' ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void act('clock_in')}
                    className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#224d28] text-[12.5px] font-semibold text-white hover:bg-[#193b1e] disabled:opacity-50 sm:h-9"
                  >
                    <Play className="size-3.5" aria-hidden="true" />
                    Punch in &amp; start shift
                  </button>
                ) : null}

                {status === 'active' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void act('start_break')}
                      className="inline-flex h-10 items-center justify-center gap-1 rounded-lg border border-amber-300 bg-amber-50 text-[12px] font-semibold text-amber-900 hover:border-amber-500 disabled:opacity-50 sm:h-9"
                    >
                      <Coffee className="size-3.5" aria-hidden="true" />
                      Take break
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void act('clock_out')}
                      className="inline-flex h-10 items-center justify-center gap-1 rounded-lg border border-red/30 bg-white text-[12px] font-semibold text-red hover:bg-red hover:text-white disabled:opacity-50 sm:h-9"
                    >
                      <Square className="size-3" aria-hidden="true" />
                      End shift
                    </button>
                  </div>
                ) : null}

                {status === 'on_break' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void act('end_break')}
                      className="inline-flex h-10 items-center justify-center gap-1 rounded-lg bg-[#224d28] text-[12px] font-semibold text-white hover:bg-[#193b1e] disabled:opacity-50 sm:h-9"
                    >
                      <Play className="size-3.5" aria-hidden="true" />
                      Resume
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void act('clock_out')}
                      className="inline-flex h-10 items-center justify-center gap-1 rounded-lg border border-red/30 bg-white text-[12px] font-semibold text-red hover:bg-red hover:text-white disabled:opacity-50 sm:h-9"
                    >
                      <Square className="size-3" aria-hidden="true" />
                      End shift
                    </button>
                  </div>
                ) : null}

                <Link
                  href="/dashboard/shifts"
                  onClick={() => setMenuOpen(false)}
                  className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-line bg-paper/60 text-[11.5px] font-medium text-muted hover:border-ink/30 hover:text-ink"
                >
                  <Clock className="size-3" aria-hidden="true" />
                  Shift history &amp; hours
                </Link>
              </div>
            </div>
          </>
        ) : null}
      </div>

      {promptModal}
    </>
  )
}
