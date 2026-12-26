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
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function act(action: 'clock_in' | 'start_break' | 'end_break' | 'clock_out') {
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/shifts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const data = (await res.json()) as { ok?: boolean; shift?: ActiveShiftView | null; error?: string }
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Could not update shift.')
        return
      }
      const next = data.shift ?? null
      setShift(next)
      onStatusChange?.(next)
    } catch {
      setError('Network error while updating shift.')
    } finally {
      setBusy(false)
    }
  }

  const status = shift?.status ?? 'ended'

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3',
        status === 'active'
          ? 'border-[#cde0cc] bg-[#f3f8f2]'
          : status === 'on_break'
            ? 'border-[#e6d6c3] bg-[#fbf7f2]'
            : 'border-line bg-white',
      )}
    >
      <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
        <span
          className={cn(
            'size-2 rounded-full',
            status === 'active' ? 'bg-[#2a7a3b]' : status === 'on_break' ? 'bg-[#b37432]' : 'bg-[#9b8f88]',
          )}
        />
        <span className="font-semibold text-ink">
          {status === 'active'
            ? `${roleLabel} shift active`
            : status === 'on_break'
              ? 'You are on break'
              : 'Shift not started'}
        </span>
        {shift ? (
          <span className="font-mono text-[12px] text-muted tabular-nums">
            {fmtMins(shift.workedMinutes)} worked · {fmtMins(shift.totalBreakMinutes)} break
          </span>
        ) : (
          <span className="text-[12px] text-muted">Clock in so orders route to you &amp; hours are logged.</span>
        )}
        {status === 'on_break' ? (
          <span className="text-[12px] text-[#7a4b1f]">
            New orders won&apos;t be assigned to you until you resume.
          </span>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {error ? <span className="text-[12px] font-medium text-red">{error}</span> : null}
        <Link
          href="/dashboard/shifts"
          className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-3 py-1.5 text-[12px] font-semibold text-muted hover:border-ink hover:text-ink"
        >
          <Clock className="size-3.5" aria-hidden="true" />
          My hours
        </Link>
        {status === 'ended' ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => act('clock_in')}
            className="dg-btn dg-btn-primary dg-btn-sm"
          >
            <Play className="size-3.5" aria-hidden="true" />
            Clock in
          </button>
        ) : null}

        {status === 'active' ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => act('start_break')}
              className="dg-btn dg-btn-outline dg-btn-sm bg-white"
            >
              <Coffee className="size-3.5" aria-hidden="true" />
              Take break
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => act('clock_out')}
              className="dg-btn dg-btn-outline dg-btn-sm bg-white"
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
              disabled={busy}
              onClick={() => act('end_break')}
              className="dg-btn dg-btn-primary dg-btn-sm"
            >
              <Play className="size-3.5" aria-hidden="true" />
              Resume shift
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => act('clock_out')}
              className="dg-btn dg-btn-outline dg-btn-sm bg-white"
            >
              End shift
            </button>
          </>
        ) : null}
      </div>
    </div>
  )
}
