'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { cn } from '@/lib/utils'

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

function toIsoDate(year: number, monthIdx: number, day: number) {
  return `${year}-${pad2(monthIdx + 1)}-${pad2(day)}`
}

function todayIso(): string {
  const d = new Date()
  return toIsoDate(d.getFullYear(), d.getMonth(), d.getDate())
}

function parseIso(val: string | undefined): { y: number; m: number; d: number } | null {
  if (!val || !/^\d{4}-\d{2}-\d{2}$/.test(val)) return null
  const [y, m, d] = val.split('-').map(Number)
  if (!y || !m || !d) return null
  return { y, m: m - 1, d }
}

function formatDisplay(val: string): string {
  const p = parseIso(val)
  if (!p) return ''
  return `${p.d} ${SHORT_MONTHS[p.m]} ${p.y}`
}

export function DatePicker({
  value,
  defaultValue = '',
  onChange,
  name,
  id,
  label,
  placeholder = 'Select date',
  min,
  max,
  required,
  clearable = true,
  className,
  compact = false,
  submitOnSelect = false,
}: {
  value?: string
  defaultValue?: string
  onChange?: (iso: string) => void
  name?: string
  id?: string
  label?: string
  placeholder?: string
  min?: string
  max?: string
  required?: boolean
  clearable?: boolean
  className?: string
  compact?: boolean
  submitOnSelect?: boolean
}) {
  const isControlled = value !== undefined
  const [internalVal, setInternalVal] = useState(defaultValue)
  const current = isControlled ? value : internalVal

  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 276,
  })
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  const initialView = parseIso(current) ?? parseIso(todayIso())!
  const [viewYear, setViewYear] = useState(initialView.y)
  const [viewMonth, setViewMonth] = useState(initialView.m)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open) return
    const p = parseIso(current) ?? parseIso(todayIso())!
    setViewYear(p.y)
    setViewMonth(p.m)

    function position() {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) return
      const popW = 280
      const popH = 330
      const spaceBelow = window.innerHeight - rect.bottom
      const openUp = spaceBelow < popH && rect.top > spaceBelow
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - popW - 8)
      const top = openUp ? Math.max(8, rect.top - popH - 6) : Math.min(window.innerHeight - popH - 8, rect.bottom + 6)
      setCoords({ top, left, width: popW })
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
  }, [open, current])

  function commit(next: string) {
    if (!isControlled) setInternalVal(next)
    onChange?.(next)
    setOpen(false)
    if (submitOnSelect && triggerRef.current) {
      const form = triggerRef.current.closest('form')
      if (form) {
        setTimeout(() => form.requestSubmit(), 0)
      }
    }
  }

  const today = todayIso()

  const daysGrid = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1)
    const startWeekday = (first.getDay() + 6) % 7 // Monday = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    const cells: Array<{ day: number | null; iso: string | null }> = []
    for (let i = 0; i < startWeekday; i += 1) cells.push({ day: null, iso: null })
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({ day: d, iso: toIsoDate(viewYear, viewMonth, d) })
    }
    return cells
  }, [viewYear, viewMonth])

  const yearOptions = useMemo(() => {
    const currY = new Date().getFullYear()
    const list: number[] = []
    for (let y = currY + 5; y >= currY - 95; y -= 1) list.push(y)
    return list
  }, [])

  function prevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear((y) => y - 1)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear((y) => y + 1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  function isDisabled(iso: string) {
    if (min && iso < min) return true
    if (max && iso > max) return true
    return false
  }

  const popover =
    open && mounted
      ? createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Choose date"
            className="fixed z-[200] w-[280px] rounded-xl border border-line bg-white p-3 shadow-[0_20px_50px_rgba(30,16,15,0.2)]"
            style={{ top: coords.top, left: coords.left }}
          >
            {/* Header */}
            <div className="mb-2.5 flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={prevMonth}
                aria-label="Previous month"
                className="flex size-7 items-center justify-center rounded-md border border-line text-muted hover:border-ink/30 hover:text-ink"
              >
                <ChevronLeft className="size-4" />
              </button>
              <div className="flex items-center gap-1">
                <select
                  aria-label="Month"
                  value={viewMonth}
                  onChange={(e) => setViewMonth(Number(e.target.value))}
                  className="h-7 cursor-pointer rounded-md border border-line bg-paper/50 px-1.5 text-[12px] font-semibold text-ink outline-none focus:border-ink/40"
                >
                  {MONTHS.map((m, i) => (
                    <option key={m} value={i}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Year"
                  value={viewYear}
                  onChange={(e) => setViewYear(Number(e.target.value))}
                  className="h-7 cursor-pointer rounded-md border border-line bg-paper/50 px-1.5 text-[12px] font-semibold text-ink tabular-nums outline-none focus:border-ink/40"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={nextMonth}
                aria-label="Next month"
                className="flex size-7 items-center justify-center rounded-md border border-line text-muted hover:border-ink/30 hover:text-ink"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>

            {/* Weekdays */}
            <div className="mb-1 grid grid-cols-7 text-center text-[10.5px] font-semibold text-muted">
              {WEEKDAYS.map((w) => (
                <span key={w} className="py-1">
                  {w}
                </span>
              ))}
            </div>

            {/* Days */}
            <div className="grid grid-cols-7 gap-0.5">
              {daysGrid.map((cell, idx) => {
                if (!cell.iso || !cell.day) {
                  return <span key={`empty-${idx}`} className="h-8" />
                }
                const selected = cell.iso === current
                const isToday = cell.iso === today
                const disabled = isDisabled(cell.iso)
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    disabled={disabled}
                    onClick={() => commit(cell.iso!)}
                    className={cn(
                      'flex h-8 w-full items-center justify-center rounded-lg text-[12px] font-medium tabular-nums transition-colors',
                      selected
                        ? 'bg-red text-white shadow-xs'
                        : isToday
                          ? 'border border-red/40 font-semibold text-red hover:bg-red/10'
                          : 'text-ink hover:bg-paper',
                      disabled && 'cursor-not-allowed opacity-30 hover:bg-transparent',
                    )}
                  >
                    {cell.day}
                  </button>
                )
              })}
            </div>

            {/* Footer */}
            <div className="mt-2.5 flex items-center justify-between border-t border-line pt-2 text-[11.5px]">
              <button
                type="button"
                disabled={isDisabled(today)}
                onClick={() => commit(today)}
                className="font-semibold text-red hover:underline disabled:opacity-40"
              >
                Today
              </button>
              {clearable && !required && current ? (
                <button
                  type="button"
                  onClick={() => commit('')}
                  className="font-medium text-muted hover:text-ink"
                >
                  Clear
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="font-medium text-muted hover:text-ink"
                >
                  Close
                </button>
              )}
            </div>
          </div>,
          document.body,
        )
      : null

  return (
    <div className={cn('relative', className)}>
      {label ? (
        <span className="mb-1.5 block text-[13px] font-semibold text-ink">{label}</span>
      ) : null}
      {name ? <input type="hidden" name={name} value={current} /> : null}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-white text-left text-ink transition-colors hover:border-rose focus-visible:border-rose focus-visible:outline-none',
          compact ? 'h-9 px-3 text-[13px]' : 'h-[42px] px-3.5 text-[14px]',
          open && 'border-rose',
        )}
      >
        <span className={cn('flex min-w-0 items-center gap-2 truncate', !current && 'text-[#a4938f]')}>
          <Calendar className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
          <span className="truncate">{current ? formatDisplay(current) : placeholder}</span>
        </span>
        {clearable && !required && current ? (
          <span
            role="button"
            tabIndex={0}
            aria-label="Clear date"
            onClick={(e) => {
              e.stopPropagation()
              commit('')
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation()
                commit('')
              }
            }}
            className="rounded p-0.5 text-muted hover:bg-paper hover:text-ink"
          >
            <X className="size-3.5" aria-hidden="true" />
          </span>
        ) : null}
      </button>
      {popover}
    </div>
  )
}
