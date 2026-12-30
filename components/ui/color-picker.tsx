'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Copy } from 'lucide-react'
import { cn } from '@/lib/utils'

const PRESET_SWATCHES = [
  '#800e16',
  '#241514',
  '#1f1f1f',
  '#1b3b6f',
  '#2d5a3c',
  '#9c5a18',
  '#b44c34',
  '#334155',
  '#6b215c',
  '#0f766e',
  '#c2410c',
  '#52525b',
]

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v))
}

function normalizeHex(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#/, '')
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return (
      '#' +
      cleaned
        .split('')
        .map((c) => c + c)
        .join('')
        .toLowerCase()
    )
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) return `#${cleaned.toLowerCase()}`
  return null
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const norm = normalizeHex(hex) ?? '#800e16'
  const r = parseInt(norm.slice(1, 3), 16) / 255
  const g = parseInt(norm.slice(3, 5), 16) / 255
  const b = parseInt(norm.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h = Math.round(h * 60)
    if (h < 0) h += 360
  }
  const s = max === 0 ? 0 : d / max
  return { h, s, v: max }
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = v - c
  let r = 0
  let g = 0
  let b = 0
  if (h < 60) [r, g, b] = [c, x, 0]
  else if (h < 120) [r, g, b] = [x, c, 0]
  else if (h < 180) [r, g, b] = [0, c, x]
  else if (h < 240) [r, g, b] = [0, x, c]
  else if (h < 300) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

export function ColorPicker({
  value,
  onChange,
  label,
  className,
}: {
  value: string
  onChange: (hex: string) => void
  label?: string
  className?: string
}) {
  const safeHex = normalizeHex(value) ?? '#800e16'
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [coords, setCoords] = useState<{ left: number; top?: number; bottom?: number }>({
    left: 0,
    top: 0,
  })
  const [hsv, setHsv] = useState(() => hexToHsv(safeHex))
  const [hexDraft, setHexDraft] = useState(safeHex.toUpperCase())
  const [copied, setCopied] = useState(false)

  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const svRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    const norm = normalizeHex(value)
    if (norm) {
      setHexDraft(norm.toUpperCase())
      setHsv(hexToHsv(norm))
    }
  }, [value])

  const computePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect()
    if (!rect) return
    const margin = 12
    const popW = 252
    const popH = 316
    const below = window.innerHeight - rect.bottom - margin
    const openUp = below < popH && rect.top - margin > below
    const left = Math.min(Math.max(margin, rect.left), window.innerWidth - popW - margin)
    setCoords(
      openUp
        ? { left, bottom: window.innerHeight - rect.top + 8 }
        : { left, top: rect.bottom + 8 },
    )
  }, [])

  useEffect(() => {
    if (!open) return
    computePosition()
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node
      if (!rootRef.current?.contains(target) && !popoverRef.current?.contains(target)) {
        setOpen(false)
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    function onViewportChange() {
      computePosition()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('resize', onViewportChange)
    window.addEventListener('scroll', onViewportChange, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('resize', onViewportChange)
      window.removeEventListener('scroll', onViewportChange, true)
    }
  }, [open, computePosition])

  function applyHsv(next: { h: number; s: number; v: number }) {
    setHsv(next)
    const hex = hsvToHex(next.h, next.s, next.v)
    setHexDraft(hex.toUpperCase())
    onChange(hex)
  }

  function updateSvFromPointer(clientX: number, clientY: number) {
    const rect = svRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0 || rect.height === 0) return
    const s = clamp((clientX - rect.left) / rect.width, 0, 1)
    const v = 1 - clamp((clientY - rect.top) / rect.height, 0, 1)
    applyHsv({ h: hsv.h, s, v })
  }

  function onSvPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    updateSvFromPointer(e.clientX, e.clientY)
  }

  function onSvPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (e.buttons !== 1) return
    updateSvFromPointer(e.clientX, e.clientY)
  }

  function handleHexInput(raw: string) {
    setHexDraft(raw.toUpperCase())
    const norm = normalizeHex(raw)
    if (norm) {
      setHsv(hexToHsv(norm))
      onChange(norm)
    }
  }

  function copyHex() {
    void navigator.clipboard.writeText(safeHex.toUpperCase())
    setCopied(true)
    setTimeout(() => setCopied(false), 1200)
  }

  const pureHue = hsvToHex(hsv.h, 1, 1)

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      {label ? (
        <span className="mb-1 block text-[12px] font-medium text-ink">{label}</span>
      ) : null}

      <div className="flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-2.5 transition-colors hover:border-ink/30">
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label="Open color picker"
          aria-expanded={open}
          className="flex flex-1 items-center gap-2.5 text-left"
        >
          <span
            className="size-6 shrink-0 rounded-md border border-black/10 shadow-inner"
            style={{ backgroundColor: safeHex }}
          />
          <span className="font-mono text-[12.5px] font-medium text-ink">
            {safeHex.toUpperCase()}
          </span>
        </button>
        <button
          type="button"
          onClick={copyHex}
          title="Copy hex"
          className="inline-flex size-6 items-center justify-center rounded text-muted transition-colors hover:bg-paper hover:text-ink"
        >
          {copied ? (
            <Check className="size-3.5 text-[#1f6a32]" aria-hidden="true" />
          ) : (
            <Copy className="size-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {open && mounted
        ? createPortal(
            <div
              ref={popoverRef}
              style={{
                position: 'fixed',
                left: `${coords.left}px`,
                ...(coords.top !== undefined ? { top: `${coords.top}px` } : {}),
                ...(coords.bottom !== undefined ? { bottom: `${coords.bottom}px` } : {}),
              }}
              className="z-[200] w-[252px] rounded-xl border border-line bg-white p-3 shadow-[0_20px_50px_rgba(30,16,15,0.22)]"
            >
          {/* 2D Saturation / Brightness canvas */}
          <div
            ref={svRef}
            onPointerDown={onSvPointerDown}
            onPointerMove={onSvPointerMove}
            className="relative h-36 w-full cursor-crosshair touch-none overflow-hidden rounded-lg border border-black/10"
            style={{
              backgroundColor: pureHue,
              backgroundImage:
                'linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)',
            }}
          >
            <span
              className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_1px_4px_rgba(0,0,0,0.5)]"
              style={{
                left: `${hsv.s * 100}%`,
                top: `${(1 - hsv.v) * 100}%`,
                backgroundColor: safeHex,
              }}
            />
          </div>

          {/* Hue slider */}
          <div className="mt-3">
            <input
              type="range"
              min={0}
              max={359}
              value={Math.round(hsv.h)}
              onChange={(e) => applyHsv({ h: Number(e.target.value), s: hsv.s, v: hsv.v })}
              aria-label="Hue"
              className="h-2.5 w-full cursor-pointer appearance-none rounded-full outline-none [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-ink [&::-webkit-slider-thumb]:shadow"
              style={{
                background:
                  'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
              }}
            />
          </div>

          {/* Direct Hex input */}
          <div className="mt-3 flex items-center gap-2">
            <span
              className="size-7 shrink-0 rounded-md border border-black/10"
              style={{ backgroundColor: safeHex }}
            />
            <input
              type="text"
              value={hexDraft}
              onChange={(e) => handleHexInput(e.target.value)}
              maxLength={7}
              placeholder="#800E16"
              className="h-7 flex-1 rounded-md border border-line bg-paper/40 px-2 font-mono text-[12px] text-ink outline-none focus:border-ink/40 focus:bg-white"
            />
          </div>

          {/* Curated Swatches */}
          <div className="mt-3 grid grid-cols-6 gap-1.5 border-t border-line pt-2.5">
            {PRESET_SWATCHES.map((swatch) => {
              const active = swatch.toLowerCase() === safeHex.toLowerCase()
              return (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => {
                    setHsv(hexToHsv(swatch))
                    setHexDraft(swatch.toUpperCase())
                    onChange(swatch)
                  }}
                  title={swatch.toUpperCase()}
                  className={cn(
                    'flex h-6 w-full items-center justify-center rounded-md border transition-transform hover:scale-105',
                    active ? 'border-ink ring-1 ring-ink/30' : 'border-black/10',
                  )}
                  style={{ backgroundColor: swatch }}
                >
                  {active ? <Check className="size-3 text-white drop-shadow" /> : null}
                </button>
              )
            })}
          </div>
        </div>,
            document.body,
          )
        : null}
    </div>
  )
}
