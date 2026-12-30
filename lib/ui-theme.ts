import { z } from 'zod'

export type UiMode = 'light' | 'dark' | 'black' | 'system'
export type UiSurfaceId = 'alabaster' | 'pure' | 'slate' | 'linen'
export type UiFontId = 'jakarta' | 'inter' | 'dm_sans' | 'manrope' | 'editorial' | 'mono'
export type UiRadiusId = 'sharp' | 'soft' | 'rounded'

export type UiThemeConfig = {
  mode: UiMode
  surface: UiSurfaceId
  primaryColor: string
  font: UiFontId
  radius: UiRadiusId
}

export const DEFAULT_UI_THEME: UiThemeConfig = {
  mode: 'light',
  surface: 'alabaster',
  primaryColor: '#800e16',
  font: 'jakarta',
  radius: 'soft',
}

export const uiThemeSchema = z.object({
  mode: z.enum(['light', 'dark', 'black', 'system']).default('light'),
  surface: z.enum(['alabaster', 'pure', 'slate', 'linen']).default('alabaster'),
  primaryColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Use a valid hex color').default('#800e16'),
  font: z.enum(['jakarta', 'inter', 'dm_sans', 'manrope', 'editorial', 'mono']).default('jakarta'),
  radius: z.enum(['sharp', 'soft', 'rounded']).default('soft'),
})

export const UI_SURFACES: Array<{
  id: UiSurfaceId
  label: string
  note: string
  light: { paper: string; stone: string; surface: string; line: string; ink: string; muted: string }
  dark: { paper: string; stone: string; surface: string; line: string; ink: string; muted: string }
}> = [
  {
    id: 'alabaster',
    label: 'Warm Alabaster',
    note: 'Editorial warmth',
    light: { paper: '#f8f6f2', stone: '#f2eee8', surface: '#ffffff', line: '#e6dfd7', ink: '#241514', muted: '#6f605b' },
    dark: { paper: '#151413', stone: '#100f0e', surface: '#1c1a19', line: '#2d2a28', ink: '#efece8', muted: '#9d958e' },
  },
  {
    id: 'pure',
    label: 'Pure Neutral',
    note: 'Crisp & clean',
    light: { paper: '#f6f6f7', stone: '#ededf0', surface: '#ffffff', line: '#e3e3e8', ink: '#18181b', muted: '#686873' },
    dark: { paper: '#131315', stone: '#0e0e10', surface: '#1a1a1e', line: '#2a2a31', ink: '#ededf0', muted: '#9696a1' },
  },
  {
    id: 'slate',
    label: 'Cool Slate',
    note: 'Modern studio',
    light: { paper: '#f3f5f9', stone: '#e8ecf2', surface: '#ffffff', line: '#dbe1ea', ink: '#141e2e', muted: '#5a687c' },
    dark: { paper: '#12151a', stone: '#0d1014', surface: '#181c23', line: '#262d38', ink: '#e7edf5', muted: '#8f9bad' },
  },
  {
    id: 'linen',
    label: 'Soft Sage',
    note: 'Calm botanical',
    light: { paper: '#f4f6f1', stone: '#eaeee4', surface: '#ffffff', line: '#dce2d5', ink: '#1b261c', muted: '#5d6b5e' },
    dark: { paper: '#131614', stone: '#0e110f', surface: '#191d1a', line: '#282f2a', ink: '#e8ede9', muted: '#929e94' },
  },
]

export const UI_COLOR_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Crimson', hex: '#800e16' },
  { label: 'Obsidian', hex: '#27272a' },
  { label: 'Cobalt', hex: '#1d4ed8' },
  { label: 'Emerald', hex: '#15803d' },
  { label: 'Amber', hex: '#a16207' },
  { label: 'Plum', hex: '#7e22ce' },
]

export const UI_FONTS: Array<{
  id: UiFontId
  label: string
  note: string
  sans: string
  display: string
}> = [
  {
    id: 'jakarta',
    label: 'Plus Jakarta Sans',
    note: 'Balanced & modern (default)',
    sans: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif",
    display: "'Newsreader', Georgia, serif",
  },
  {
    id: 'inter',
    label: 'Inter',
    note: 'Crisp product interface',
    sans: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif",
    display: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
  },
  {
    id: 'dm_sans',
    label: 'DM Sans',
    note: 'Clean geometric warmth',
    sans: "'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif",
    display: "'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif",
  },
  {
    id: 'manrope',
    label: 'Manrope',
    note: 'Refined editorial sans',
    sans: "'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif",
    display: "'Manrope', -apple-system, BlinkMacSystemFont, sans-serif",
  },
  {
    id: 'editorial',
    label: 'Newsreader Serif',
    note: 'Classic serif headings',
    sans: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif",
    display: "'Newsreader', Georgia, 'Times New Roman', serif",
  },
  {
    id: 'mono',
    label: 'JetBrains Mono',
    note: 'Compact technical grid',
    sans: "'JetBrains Mono', ui-monospace, SFMono-Regular, Consolas, monospace",
    display: "'JetBrains Mono', ui-monospace, SFMono-Regular, Consolas, monospace",
  },
]

export const UI_RADII: Array<{ id: UiRadiusId; label: string; card: string; control: string }> = [
  { id: 'sharp', label: 'Sharp', card: '6px', control: '5px' },
  { id: 'soft', label: 'Soft', card: '12px', control: '9px' },
  { id: 'rounded', label: 'Rounded', card: '18px', control: '13px' },
]

export const MATTE_BLACK_PALETTE = {
  paper: '#070708',
  stone: '#020203',
  surface: '#0f0f11',
  line: '#1f1f24',
  ink: '#f3f3f5',
  muted: '#8c8c96',
}

export function resolveUiTheme(raw: unknown, fallbackPrimary = '#800e16'): UiThemeConfig {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<UiThemeConfig>
  const mode: UiMode =
    input.mode === 'dark' || input.mode === 'black' || input.mode === 'system' || input.mode === 'light'
      ? input.mode
      : DEFAULT_UI_THEME.mode
  const surface: UiSurfaceId = UI_SURFACES.some((s) => s.id === input.surface)
    ? (input.surface as UiSurfaceId)
    : DEFAULT_UI_THEME.surface
  const font: UiFontId = UI_FONTS.some((f) => f.id === input.font)
    ? (input.font as UiFontId)
    : DEFAULT_UI_THEME.font
  const radius: UiRadiusId = UI_RADII.some((r) => r.id === input.radius)
    ? (input.radius as UiRadiusId)
    : DEFAULT_UI_THEME.radius
  const primaryCandidate = typeof input.primaryColor === 'string' ? input.primaryColor.trim() : ''
  const primaryColor = /^#[0-9a-fA-F]{6}$/.test(primaryCandidate)
    ? primaryCandidate
    : /^#[0-9a-fA-F]{6}$/.test(fallbackPrimary)
      ? fallbackPrimary
      : DEFAULT_UI_THEME.primaryColor
  return { mode, surface, primaryColor, font, radius }
}

export function getUiSurface(id: UiSurfaceId) {
  return UI_SURFACES.find((s) => s.id === id) ?? UI_SURFACES[0]!
}

export function getUiFont(id: UiFontId) {
  return UI_FONTS.find((f) => f.id === id) ?? UI_FONTS[0]!
}

export function getUiRadius(id: UiRadiusId) {
  return UI_RADII.find((r) => r.id === id) ?? UI_RADII[1]!
}

/** Shifts a hex color slightly darker for button hover states. */
export function darkenHex(hex: string, amount = 0.16): string {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : '800e16'
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - amount)))
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - amount)))
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - amount)))
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`
}

/** Lightens a hex color so text links stay legible on matte dark surfaces. */
export function lightenForDark(hex: string, amount = 0.34): string {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : '800e16'
  const r0 = parseInt(clean.slice(0, 2), 16)
  const g0 = parseInt(clean.slice(2, 4), 16)
  const b0 = parseInt(clean.slice(4, 6), 16)
  const lum = (0.299 * r0 + 0.587 * g0 + 0.114 * b0) / 255
  if (lum > 0.62) return `#${clean}`
  const factor = lum < 0.25 ? amount + 0.18 : amount
  const r = Math.min(255, Math.round(r0 + (255 - r0) * factor))
  const g = Math.min(255, Math.round(g0 + (255 - g0) * factor))
  const b = Math.min(255, Math.round(b0 + (255 - b0) * factor))
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`
}

export const UI_THEME_STORAGE_KEY = 'dg-ui-theme-v1'

export function resolveEffectiveDark(mode: UiMode): boolean {
  if (mode === 'dark' || mode === 'black') return true
  if (mode === 'light') return false
  if (typeof window === 'undefined') return false
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
}

/** Applies the active UI theme CSS variables + `.dark`/`.black` classes synchronously to `document.documentElement`. */
export function applyUiThemeToDocument(theme: UiThemeConfig): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const surface = getUiSurface(theme.surface)
  const font = getUiFont(theme.font)
  const radius = getUiRadius(theme.radius)
  const isDark = resolveEffectiveDark(theme.mode)
  const isBlack = theme.mode === 'black'
  const palette = isBlack ? MATTE_BLACK_PALETTE : isDark ? surface.dark : surface.light

  root.classList.toggle('dark', isDark)
  root.classList.toggle('black', isBlack)
  root.dataset.uiMode = theme.mode
  root.dataset.uiSurface = theme.surface
  root.dataset.uiFont = theme.font
  root.dataset.uiRadius = theme.radius
  root.style.colorScheme = isDark ? 'dark' : 'light'

  root.style.setProperty('--paper', palette.paper)
  root.style.setProperty('--stone', palette.stone)
  root.style.setProperty('--surface', palette.surface)
  root.style.setProperty('--surface-hover', isBlack ? '#17171a' : isDark ? '#242429' : '#faf8f5')
  root.style.setProperty('--line', palette.line)
  root.style.setProperty('--ink', palette.ink)
  root.style.setProperty('--muted', palette.muted)
  root.style.setProperty('--red', theme.primaryColor)
  root.style.setProperty('--red-deep', darkenHex(theme.primaryColor, 0.16))
  root.style.setProperty('--red-text', isDark ? lightenForDark(theme.primaryColor, 0.36) : theme.primaryColor)
  root.style.setProperty('--rose', isDark ? lightenForDark(theme.primaryColor, 0.28) : darkenHex(theme.primaryColor, -0.1))
  root.style.setProperty('--soft', isDark ? 'color-mix(in srgb, var(--red) 28%, #1c1c20)' : 'color-mix(in srgb, var(--red) 16%, #ffffff)')
  root.style.setProperty('--dg-font-sans', font.sans)
  root.style.setProperty('--dg-font-display', font.display)
  root.style.setProperty('--dg-card-radius', radius.card)
  root.style.setProperty('--dg-control-radius', radius.control)

  try {
    localStorage.setItem(UI_THEME_STORAGE_KEY, JSON.stringify(theme))
  } catch {
    // Ignore storage quota / privacy errors
  }
}

/** Inline anti-flash script injected in `<head>`? Note: we scope dark mode to Dashboard & Agency only via UiThemeProvider so public menus stay in their own diner theme! */
export function buildUiThemeBootstrapScript(scopePrefix: 'dashboard' | 'agency'): string {
  return `try{var p=location.pathname;if(p.startsWith('/${scopePrefix}')){var raw=localStorage.getItem('${UI_THEME_STORAGE_KEY}');if(raw){var t=JSON.parse(raw);var d=t.mode==='dark'||(t.mode==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');}}}catch(e){}`
}
