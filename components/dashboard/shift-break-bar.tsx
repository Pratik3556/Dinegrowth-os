'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Clock, Coffee, Play, Square } from 'lucide-react'
import { toast } from '@/components/ui/toast'
import type { ActiveShiftView } from '@/lib/services/shifts'
import { cn } from '@/lib/utils'

function fmtMins(m: number) {
  const hrs = Math.floor(m / 60)
  const mins = m % 60
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`
}

export function ShiftBreakBar({
  initialShift,
  roleLabel = 'Staff',
  compact = false,
  onStatusChange,
}: {
  initialShift: ActiveShiftView | null
  roleLabel?: string
  compact?: boolean
  onStatusChange?: (shift: ActiveShiftView | null) => void
}) {
  const [shift, setShift] = useState<ActiveShiftView | null>(initialShift)

  // Optimistic instant update with automatic rollback on failure!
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
    onStatusChange?.(optimistic)

    try {
      const res = await fetch('/api/shifts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const data = (await res.json()) as { ok?: boolean; shift?: ActiveShiftView | null; error?: string }
      if (!res.ok || !data.ok) {
        setShift(prev)
        onStatusChange?.(prev)
        toast.error(data.error ?? 'Could not update shift.')
        return
      }
      const next = data.shift ?? null
      setShift(next)
      onStatusChange?.(next)
      toast.success(
        action === 'clock_in'
          ? 'Shift started.'
          : action === 'start_break'
            ? 'Break started — new orders paused for you.'
            : action === 'end_break'
              ? 'Back on duty.'
              : 'Shift ended.',
      )
    } catch {
      setShift(prev)
      onStatusChange?.(prev)
      toast.error('Could not save shift change — reverted.')
    }
  }

  const status = shift?.status ?? 'ended'
  const dotClass =
    status === 'active'
      ? 'bg-[#2a7a3b]'
      : status === 'on_break'
        ? 'bg-[#d97706]'
        : 'bg-[#9b8f88]'

  const statusText =
    status === 'active' ? 'On duty' : status === 'on_break' ? 'On break' : 'Off duty'

  if (compact) {
    return (
      <div className="inline-flex min-h-[34px] max-w-full flex-wrap items-center gap-2 rounded-lg border border-line bg-white px-2.5 py-1 text-[12px]">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-ink">
          <span className={cn('size-2 shrink-0 rounded-full', dotClass)} />
          <span>{roleLabel}</span>
          <span className="text-muted">·</span>
          <span
            className={cn(
              status === 'active'
                ? 'font-semibold text-[#1f6a32]'
                : status === 'on_break'
                  ? 'font-semibold text-[#9a5c1f]'
                  : 'text-muted',
            )}
          >
            {statusText}
          </span>
        </span>

        {shift ? (
          <span className="hidden border-l border-line pl-2 text-[11.5px] text-muted tabular-nums sm:inline">
            {fmtMins(shift.workedMinutes)}
            {shift.totalBreakMinutes > 0 ? ` · ${fmtMins(shift.totalBreakMinutes)} brk` : ''}
          </span>
        ) : null}

        <div className="ml-0.5 inline-flex items-center gap-1 border-l border-line pl-2">
          {status === 'ended' ? (
            <button
              type="button"
              onClick={() => void act('clock_in')}
              className="inline-flex h-6 items-center gap-1 rounded-md bg-ink px-2 text-[11px] font-semibold text-paper transition-opacity hover:opacity-90"
            >
              <Play className="size-2.5" aria-hidden="true" />
              Clock in
            </button>
          ) : null}
          {status === 'active' ? (
            <>
              <button
                type="button"
                onClick={() => void act('start_break')}
                className="inline-flex h-6 items-center gap-1 rounded-md border border-line bg-paper px-2 text-[11px] font-medium text-ink hover:border-ink/40"
              >
                <Coffee className="size-2.5" aria-hidden="true" />
                Break
              </button>
              <button
                type="button"
                onClick={() => void act('clock_out')}
                className="inline-flex h-6 items-center rounded-md border border-line bg-white px-2 text-[11px] font-medium text-muted hover:border-red hover:text-red"
              >
                End
              </button>
            </>
          ) : null}
          {status === 'on_break' ? (
            <button
              type="button"
              onClick={() => void act('end_break')}
              className="inline-flex h-6 items-center gap-1 rounded-md bg-ink px-2 text-[11px] font-semibold text-paper hover:opacity-90"
            >
              <Play className="size-2.5" aria-hidden="true" />
              Resume
            </button>
          ) : null}
          <Link
            href="/dashboard/shifts"
            title="View working hours"
            className="inline-flex size-6 items-center justify-center rounded-md text-muted transition-colors hover:bg-paper hover:text-ink"
          >
            <Clock className="size-3" aria-hidden="true" />
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <span className={cn('size-2.5 shrink-0 rounded-full', dotClass)} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="font-semibold text-ink">{roleLabel}</span>
            <span className="text-muted">·</span>
            <span
              className={cn(
                'font-medium',
                status === 'active'
                  ? 'text-[#1f6a32]'
                  : status === 'on_break'
                    ? 'text-[#9a5c1f]'
                    : 'text-muted',
              )}
            >
              {statusText}
            </span>
            {shift ? (
              <span className="rounded bg-paper px-1.5 py-0.5 text-[11.5px] font-medium text-muted tabular-nums">
                {fmtMins(shift.workedMinutes)} worked · {fmtMins(shift.totalBreakMinutes)} break
              </span>
            ) : null}
          </div>
          {!shift ? (
            <p className="mt-0.5 text-[12px] text-muted">
              Clock in to receive orders and track your hours.
            </p>
          ) : status === 'on_break' ? (
            <p className="mt-0.5 text-[12px] text-[#9a5c1f]">
              New orders skip you until you resume shift.
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Link
          href="/dashboard/shifts"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-paper px-2.5 text-[12px] font-medium text-muted transition-colors hover:border-ink/40 hover:text-ink"
        >
          <Clock className="size-3.5" aria-hidden="true" />
          Hours
        </Link>

        {status === 'ended' ? (
          <button
            type="button"
            onClick={() => void act('clock_in')}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-ink px-3.5 text-[12px] font-semibold text-paper transition-opacity hover:opacity-90"
          >
            <Play className="size-3" aria-hidden="true" />
            Clock in
          </button>
        ) : null}

        {status === 'active' ? (
          <>
            <button
              type="button"
              onClick={() => void act('start_break')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-[12px] font-medium text-ink hover:border-ink/40"
            >
              <Coffee className="size-3.5" aria-hidden="true" />
              Break
            </button>
            <button
              type="button"
              onClick={() => void act('clock_out')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-[12px] font-medium text-muted hover:border-red hover:text-red"
            >
              <Square className="size-3" aria-hidden="true" />
              End shift
            </button>
          </>
        ) : null}

        {status === 'on_break' ? (
          <>
            <button
              type="button"
              onClick={() => void act('end_break')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-ink px-3.5 text-[12px] font-semibold text-paper hover:opacity-90"
            >
              <Play className="size-3" aria-hidden="true" />
              Resume
            </button>
            <button
              type="button"
              onClick={() => void act('clock_out')}
              className="inline-flex h-8 items-center rounded-lg border border-line bg-white px-3 text-[12px] font-medium text-muted hover:border-red hover:text-red"
            >
              End
            </button>
          </>
        ) : null}
      </div>
    </div>
  )
}
