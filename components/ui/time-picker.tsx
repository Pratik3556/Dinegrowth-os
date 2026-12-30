'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Clock } from 'lucide-react'
import { cn } from '@/lib/utils'

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]
const PRESETS = [
  { label: '12:00 PM', value: '12:00' },
  { label: '3:00 PM', value: '15:00' },
  { label: '7:00 PM', value: '19:00' },
  { label: '11:00 PM', value: '23:00' },
]

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

function parse24(value: string): { h12: number; minute: number; period: 'AM' | 'PM' } {
  const [hStr, mStr] = (value || '12:00').split(':')
  const h24 = Number.isFinite(Number(hStr)) ? Math.max(0, Math.min(23, Number(hStr))) : 12
  const minute = Number.isFinite(Number(mStr)) ? Math.max(0, Math.min(59, Number(mStr))) : 0
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM'
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return { h12, minute, period }
}

function to24(h12: number, minute: number, period: 'AM' | 'PM'): string {
  let h24 = h12 % 12
  if (period === 'PM') h24 += 12
  return `${pad2(h24)}:${pad2(minute)}`
}

function format12(value: string): string {
  const { h12, minute, period } = parse24(value)
  return `${h12}:${pad2(minute)} ${period}`
}

export function TimePicker({
  value,
  onChange,
  label,
  ariaLabel,
  className,
}: {
  value: string
  onChange: (hhmm: string) => void
  label?: string
  ariaLabel?: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 })
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  const parsed = parse24(value)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open) return
    function position() {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) return
      const popW = 248
      const popH = 264
      const spaceBelow = window.innerHeight - rect.bottom
      const openUp = spaceBelow < popH && rect.top > spaceBelow
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - popW - 8)
      const top = openUp ? Math.max(8, rect.top - popH - 6) : Math.min(window.innerHeight - popH - 8, rect.bottom + 6)
      setCoords({ top, left })
    }
    position()
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node
      if (!triggerRef.current?.contains(target) && !popoverRef.current?.contains(target)) {
        setOpen(false)
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
    }
  }, [open])

  const popover =
    open && mounted
      ? createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Choose time"
            className="fixed z-[200] w-[248px] rounded-xl border border-line bg-white p-3 shadow-[0_20px_50px_rgba(30,16,15,0.2)]"
            style={{ top: coords.top, left: coords.left }}
          >
            <div className="mb-2 flex items-center justify-between border-b border-line pb-2">
              <span className="font-mono text-[14px] font-semibold text-ink">
                {format12(value)}
              </span>
              <div className="flex rounded-md border border-line bg-paper p-0.5">
                {(['AM', 'PM'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onChange(to24(parsed.h12, parsed.minute, p))}
                    className={cn(
                      'rounded px-2 py-0.5 text-[11px] font-semibold transition-colors',
                      parsed.period === p ? 'bg-red text-white' : 'text-muted hover:text-ink',
                    )}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
                  Hour
                </p>
                <div className="no-scrollbar grid max-h-36 grid-cols-3 gap-1 overflow-y-auto">
                  {HOURS_12.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => onChange(to24(h, parsed.minute, parsed.period))}
                      className={cn(
                        'h-7 rounded-md text-[12px] font-medium tabular-nums transition-colors',
                        parsed.h12 === h ? 'bg-ink text-white' : 'bg-paper/60 text-ink hover:bg-paper',
                      )}
                    >
                      {pad2(h)}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
                  Min
                </p>
                <div className="no-scrollbar grid max-h-36 grid-cols-3 gap-1 overflow-y-auto">
                  {MINUTES.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onChange(to24(parsed.h12, m, parsed.period))}
                      className={cn(
                        'h-7 rounded-md text-[12px] font-medium tabular-nums transition-colors',
                        parsed.minute === m ? 'bg-ink text-white' : 'bg-paper/60 text-ink hover:bg-paper',
                      )}
                    >
                      {pad2(m)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1 border-t border-line pt-2">
              {PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => {
                    onChange(preset.value)
                    setOpen(false)
                  }}
                  className="rounded-md bg-paper/70 px-1.5 py-0.5 text-[10.5px] font-medium text-muted hover:bg-paper hover:text-ink"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>,
          document.body,
        )
      : null

  return (
    <div className={cn('relative', className)}>
      {label ? (
        <span className="mb-1 block text-[12px] font-semibold text-muted">{label}</span>
      ) : null}
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex h-[42px] w-full items-center gap-2 rounded-xl border border-line bg-white px-3 text-left text-[13.5px] font-medium text-ink transition-colors hover:border-rose focus-visible:border-rose focus-visible:outline-none',
          open && 'border-rose',
        )}
      >
        <Clock className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
        <span className="truncate tabular-nums">{format12(value)}</span>
      </button>
      {popover}
    </div>
  )
}
