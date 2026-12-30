'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Laptop, Moon, RotateCcw, Save, Sparkles, Sun } from 'lucide-react'
import { ColorPicker } from '@/components/ui/color-picker'
import { useUiTheme } from '@/components/ui/ui-theme-provider'
import {
  DEFAULT_UI_THEME,
  MATTE_BLACK_PALETTE,
  UI_COLOR_PRESETS,
  UI_FONTS,
  UI_RADII,
  UI_SURFACES,
  getUiFont,
  getUiRadius,
  getUiSurface,
  type UiMode,
  type UiThemeConfig,
} from '@/lib/ui-theme'
import { cn } from '@/lib/utils'

const MODES: Array<{ id: UiMode; label: string; desc: string; icon: typeof Sun }> = [
  { id: 'light', label: 'Light', desc: 'Clean bright workspace', icon: Sun },
  { id: 'dark', label: 'Matte Dark', desc: 'Velvet charcoal dark', icon: Moon },
  { id: 'black', label: 'Matte Black', desc: 'Pure stealth OLED black', icon: Sparkles },
  { id: 'system', label: 'System', desc: 'Match your device', icon: Laptop },
]

export function AppearanceSettingsPanel({
  title = 'UI Appearance',
  description = 'Personalize how your workspace looks — switch between Light and Matte Dark mode, surface tones, accent colour, font style, and corner shape.',
}: {
  title?: string
  description?: string
}) {
  const router = useRouter()
  const { theme, setThemeLocal, saveTheme } = useUiTheme()
  const [draft, setDraft] = useState<UiThemeConfig>(theme)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)

  const previewSurface = getUiSurface(draft.surface)
  const previewPalette =
    draft.mode === 'black'
      ? MATTE_BLACK_PALETTE
      : draft.mode === 'dark'
        ? previewSurface.dark
        : previewSurface.light
  const previewFont = getUiFont(draft.font)
  const previewRadius = getUiRadius(draft.radius)

  function update(patch: Partial<UiThemeConfig>) {
    const next = { ...draft, ...patch }
    setDraft(next)
    setThemeLocal(next) // Instant live preview across the entire open workspace!
    setStatus(null)
  }

  async function handleSave() {
    setSaving(true)
    setStatus(null)
    const res = await saveTheme(draft)
    setSaving(false)
    if (res.ok) {
      setStatus({ ok: true, text: 'Appearance saved.' })
      router.refresh()
    } else {
      setStatus({ ok: false, text: res.error ?? 'Could not save appearance.' })
    }
  }

  async function handleReset() {
    setDraft(DEFAULT_UI_THEME)
    setThemeLocal(DEFAULT_UI_THEME)
    setSaving(true)
    setStatus(null)
    const res = await saveTheme(DEFAULT_UI_THEME)
    setSaving(false)
    if (res.ok) {
      setStatus({ ok: true, text: 'Reset to default theme.' })
      router.refresh()
    }
  }

  return (
    <section className="dg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
        <div>
          <h2 className="text-[16px] font-semibold text-ink">{title}</h2>
          <p className="mt-0.5 max-w-2xl text-[12.5px] text-muted">{description}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            disabled={saving}
            className="dg-btn dg-btn-outline dg-btn-sm"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Reset
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="dg-btn dg-btn-primary dg-btn-sm"
          >
            <Save className="size-3.5" aria-hidden="true" />
            {saving ? 'Saving…' : 'Save appearance'}
          </button>
        </div>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
        <div className="grid gap-5">
          {/* 1. Mode */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Display mode
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {MODES.map((m) => {
                const Icon = m.icon
                const active = draft.mode === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => update({ mode: m.id })}
                    className={cn(
                      'flex items-start gap-2.5 rounded-xl border p-3 text-left transition-all',
                      active
                        ? 'border-red bg-red/[0.06] ring-1 ring-red/25'
                        : 'border-line bg-white hover:border-ink/30',
                    )}
                  >
                    <span
                      className={cn(
                        'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border',
                        m.id === 'black'
                          ? 'border-[#25252b] bg-[#070708] text-[#f5f5f7]'
                          : m.id === 'dark'
                            ? 'border-[#33333a] bg-[#161619] text-[#f4f4f5]'
                            : 'border-line bg-paper text-ink',
                      )}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[13px] font-semibold text-ink">{m.label}</span>
                        {active ? <Check className="size-3.5 text-red" aria-hidden="true" /> : null}
                      </div>
                      <p className="mt-0.5 text-[11.5px] text-muted">{m.desc}</p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* 2. Surface Tone */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Surface palette
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {UI_SURFACES.map((s) => {
                const active = draft.surface === s.id
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => update({ surface: s.id })}
                    className={cn(
                      'rounded-xl border p-2.5 text-left transition-all',
                      active
                        ? 'border-red bg-red/[0.05] ring-1 ring-red/25'
                        : 'border-line bg-white hover:border-ink/30',
                    )}
                  >
                    <div className="mb-2 flex h-7 overflow-hidden rounded-md border border-line/70">
                      <span className="flex-1" style={{ backgroundColor: s.light.paper }} />
                      <span className="flex-1" style={{ backgroundColor: s.light.surface }} />
                      <span className="flex-1" style={{ backgroundColor: s.dark.surface }} />
                      <span className="flex-1" style={{ backgroundColor: s.dark.paper }} />
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-[12px] font-semibold text-ink">{s.label}</span>
                      {active ? <Check className="size-3 shrink-0 text-red" aria-hidden="true" /> : null}
                    </div>
                    <p className="truncate text-[10.5px] text-muted">{s.note}</p>
                  </button>
                )
              })}
            </div>
          </div>

          {/* 3. Accent Color */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Accent colour
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {UI_COLOR_PRESETS.map((c) => {
                const active = draft.primaryColor.toLowerCase() === c.hex.toLowerCase()
                return (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => update({ primaryColor: c.hex })}
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium transition-all',
                      active
                        ? 'border-ink bg-paper text-ink ring-1 ring-ink/15'
                        : 'border-line bg-white text-muted hover:border-ink/30 hover:text-ink',
                    )}
                  >
                    <span
                      className="size-3.5 rounded-full border border-black/10"
                      style={{ backgroundColor: c.hex }}
                      aria-hidden="true"
                    />
                    {c.label}
                  </button>
                )
              })}
            </div>
            <div className="mt-3 max-w-xs">
              <ColorPicker
                label="Custom colour"
                value={draft.primaryColor}
                onChange={(hex) => update({ primaryColor: hex })}
              />
            </div>
          </div>

          {/* 4. Font Style */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Typography
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {UI_FONTS.map((f) => {
                const active = draft.font === f.id
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => update({ font: f.id })}
                    className={cn(
                      'rounded-xl border px-3 py-2.5 text-left transition-all',
                      active
                        ? 'border-red bg-red/[0.06] ring-1 ring-red/25'
                        : 'border-line bg-white hover:border-ink/30',
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="truncate text-[14px] font-semibold text-ink"
                        style={{ fontFamily: f.sans }}
                      >
                        Aa · {f.label}
                      </span>
                      {active ? <Check className="size-3.5 shrink-0 text-red" aria-hidden="true" /> : null}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-muted">{f.note}</p>
                  </button>
                )
              })}
            </div>
          </div>

          {/* 5. Corner Radius */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Corner style
            </p>
            <div className="inline-flex flex-wrap gap-2">
              {UI_RADII.map((r) => {
                const active = draft.radius === r.id
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => update({ radius: r.id })}
                    className={cn(
                      'inline-flex h-8 items-center gap-2 border px-3.5 text-[12px] font-medium transition-all',
                      active
                        ? 'border-red bg-red/[0.07] text-ink ring-1 ring-red/25'
                        : 'border-line bg-white text-muted hover:border-ink/30 hover:text-ink',
                    )}
                    style={{ borderRadius: r.control }}
                  >
                    <span
                      className="size-3.5 border border-current opacity-70"
                      style={{ borderRadius: r.control }}
                      aria-hidden="true"
                    />
                    {r.label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Live miniature workspace preview */}
        <div className="flex flex-col gap-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            Live preview
          </p>
          <div
            className="overflow-hidden border p-3.5 shadow-sm transition-all"
            style={{
              backgroundColor: previewPalette.paper,
              borderColor: previewPalette.line,
              color: previewPalette.ink,
              fontFamily: previewFont.sans,
              borderRadius: previewRadius.card,
            }}
          >
            <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: previewPalette.line }}>
              <span className="text-[12px] font-semibold" style={{ fontFamily: previewFont.display }}>
                Workspace
              </span>
              <span
                className="px-2 py-0.5 text-[10px] font-semibold text-white"
                style={{ backgroundColor: draft.primaryColor, borderRadius: previewRadius.control }}
              >
                {draft.mode === 'black' ? 'Matte Black' : draft.mode === 'dark' ? 'Matte Dark' : draft.mode === 'system' ? 'System' : 'Light'}
              </span>
            </div>
            <div
              className="mt-3 border p-3"
              style={{
                backgroundColor: previewPalette.surface,
                borderColor: previewPalette.line,
                borderRadius: previewRadius.card,
              }}
            >
              <p className="text-[11px]" style={{ color: previewPalette.muted }}>
                Today&apos;s summary
              </p>
              <p className="mt-0.5 text-[20px] font-semibold" style={{ color: previewPalette.ink }}>
                ₹42,850
              </p>
              <div className="mt-3 flex items-center gap-2">
                <span
                  className="px-2.5 py-1 text-[11px] font-semibold text-white"
                  style={{ backgroundColor: draft.primaryColor, borderRadius: previewRadius.control }}
                >
                  Primary button
                </span>
                <span
                  className="border px-2.5 py-1 text-[11px] font-medium"
                  style={{
                    borderColor: previewPalette.line,
                    color: previewPalette.ink,
                    borderRadius: previewRadius.control,
                  }}
                >
                  Outline
                </span>
              </div>
            </div>
            <p className="mt-2.5 text-[11px]" style={{ color: previewPalette.muted }}>
              Changes preview instantly across your open tabs. Click <strong>Save appearance</strong> to keep them.
            </p>
          </div>

          {status ? (
            <p
              className={cn(
                'rounded-lg border px-3 py-2 text-[12.5px] font-medium',
                status.ok
                  ? 'border-green-line bg-green text-[#235c31]'
                  : 'border-pink-line bg-pink text-red',
              )}
            >
              {status.text}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  )
}
