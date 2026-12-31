'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Clock, Coffee, Play, Square } from 'lucide-react'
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
  onStatusChange,
}: {
  initialShift: ActiveShiftView | null
  roleLabel?: string
  onStatusChange?: (shift: ActiveShiftView | null) => void
}) {
  const [shift, setShift] = useState<ActiveShiftView | null>(initialShift)
  const [error, setError] = useState('')

  // Optimistic instant update with automatic rollback on failure!
  async function act(action: 'clock_in' | 'start_break' | 'end_break' | 'clock_out') {
    const prev = shift
    setError('')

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
        setError(data.error ?? 'Could not update shift.')
        return
      }
      const next = data.shift ?? null
      setShift(next)
      onStatusChange?.(next)
    } catch {
      setShift(prev)
      onStatusChange?.(prev)
      setError('Could not save shift change — reverted.')
    }
  }

  const status = shift?.status ?? 'ended'

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white px-3.5 py-2">
      <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
        <span
          className={cn(
            'size-2 shrink-0 rounded-full',
            status === 'active'
              ? 'bg-[#2a7a3b]'
              : status === 'on_break'
                ? 'bg-[#d97706]'
                : 'bg-[#9b8f88]',
          )}
        />
        <span className="font-semibold text-ink">
          {status === 'active'
            ? `${roleLabel} · On duty`
            : status === 'on_break'
              ? `${roleLabel} · On break`
              : `${roleLabel} · Off duty`}
        </span>
        {shift ? (
          <span className="text-[12px] text-muted tabular-nums">
            {fmtMins(shift.workedMinutes)} worked · {fmtMins(shift.totalBreakMinutes)} break
          </span>
        ) : (
          <span className="hidden text-[12px] text-muted sm:inline">
            Clock in to receive orders &amp; log hours
          </span>
        )}
        {error ? (
          <span className="rounded bg-red/[0.08] px-2 py-0.5 text-[11px] font-medium text-red">
            {error}
          </span>
        ) : null}
      </div>

      <div className="flex items-center gap-1.5">
        <Link
          href="/dashboard/shifts"
          className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-paper px-2 text-[11px] font-medium text-muted hover:border-ink/40 hover:text-ink"
        >
          <Clock className="size-3" aria-hidden="true" />
          Hours
        </Link>

        {status === 'ended' ? (
          <button
            type="button"
            onClick={() => void act('clock_in')}
            className="inline-flex h-7 items-center gap-1 rounded-md bg-ink px-2.5 text-[11.5px] font-semibold text-paper transition-opacity hover:opacity-90"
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
              className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-white px-2.5 text-[11.5px] font-medium text-ink hover:border-ink/40"
            >
              <Coffee className="size-3" aria-hidden="true" />
              Break
            </button>
            <button
              type="button"
              onClick={() => void act('clock_out')}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-white px-2.5 text-[11.5px] font-medium text-muted hover:border-red hover:text-red"
            >
              <Square className="size-2.5" aria-hidden="true" />
              End
            </button>
          </>
        ) : null}

        {status === 'on_break' ? (
          <>
            <button
              type="button"
              onClick={() => void act('end_break')}
              className="inline-flex h-7 items-center gap-1 rounded-md bg-ink px-2.5 text-[11.5px] font-semibold text-paper hover:opacity-90"
            >
              <Play className="size-3" aria-hidden="true" />
              Resume
            </button>
            <button
              type="button"
              onClick={() => void act('clock_out')}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-white px-2.5 text-[11.5px] font-medium text-muted hover:border-red hover:text-red"
            >
              End
            </button>
          </>
        ) : null}
      </div>
    </div>
  )
}
