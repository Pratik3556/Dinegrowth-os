'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import {
  DEFAULT_UI_THEME,
  applyUiThemeToDocument,
  resolveUiTheme,
  type UiMode,
  type UiThemeConfig,
} from '@/lib/ui-theme'

type UiThemeContextValue = {
  theme: UiThemeConfig
  setThemeLocal: (next: UiThemeConfig) => void
  toggleModeQuick: () => void
  saveTheme: (next: UiThemeConfig) => Promise<{ ok: boolean; error?: string }>
  canPersistServer: boolean
}

const UiThemeContext = createContext<UiThemeContextValue>({
  theme: DEFAULT_UI_THEME,
  setThemeLocal: () => {},
  toggleModeQuick: () => {},
  saveTheme: async () => ({ ok: false }),
  canPersistServer: false,
})

const OVERRIDE_KEY_PREFIX = 'dg-ui-mode-override:'

export function UiThemeProvider({
  initialTheme,
  endpoint,
  scopeKey,
  canPersistServer = true,
  children,
}: {
  initialTheme: UiThemeConfig
  endpoint: string
  scopeKey: string
  canPersistServer?: boolean
  children: React.ReactNode
}) {
  const [theme, setTheme] = useState<UiThemeConfig>(() => resolveUiTheme(initialTheme))

  // Apply personal local mode override (useful for staff roles without settings:write) on mount.
  useEffect(() => {
    let effective = resolveUiTheme(initialTheme)
    try {
      const override = localStorage.getItem(`${OVERRIDE_KEY_PREFIX}${scopeKey}`)
      if (override === 'light' || override === 'dark' || override === 'black' || override === 'system') {
        effective = { ...effective, mode: override }
      }
    } catch {
      // Ignore storage access errors
    }
    setTheme(effective)
    applyUiThemeToDocument(effective)
  }, [initialTheme, scopeKey])

  // Keep DOM synchronized whenever `theme` changes.
  useEffect(() => {
    applyUiThemeToDocument(theme)
  }, [theme])

  // Listen to OS color scheme changes when mode === 'system'.
  useEffect(() => {
    if (theme.mode !== 'system' || typeof window === 'undefined') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyUiThemeToDocument(theme)
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [theme])

  // Restore clean light state only if user leaves dashboard/agency for a public diner page.
  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        const path = window.location.pathname
        if (!path.startsWith('/dashboard') && !path.startsWith('/agency')) {
          document.documentElement.classList.remove('dark', 'black')
          document.documentElement.style.colorScheme = 'light'
          document.documentElement.style.removeProperty('--paper')
          document.documentElement.style.removeProperty('--stone')
          document.documentElement.style.removeProperty('--surface')
          document.documentElement.style.removeProperty('--surface-hover')
          document.documentElement.style.removeProperty('--line')
          document.documentElement.style.removeProperty('--ink')
          document.documentElement.style.removeProperty('--muted')
          document.documentElement.style.removeProperty('--red')
          document.documentElement.style.removeProperty('--red-deep')
          document.documentElement.style.removeProperty('--red-text')
          document.documentElement.style.removeProperty('--rose')
          document.documentElement.style.removeProperty('--soft')
          document.documentElement.style.removeProperty('--dg-font-sans')
          document.documentElement.style.removeProperty('--dg-font-display')
          document.documentElement.style.removeProperty('--dg-card-radius')
          document.documentElement.style.removeProperty('--dg-control-radius')
        }
      }
    }
  }, [])

  const setThemeLocal = useCallback((next: UiThemeConfig) => {
    setTheme(next)
    applyUiThemeToDocument(next)
    try {
      localStorage.setItem(`${OVERRIDE_KEY_PREFIX}${scopeKey}`, next.mode)
    } catch {
      // Ignore
    }
  }, [scopeKey])

  const saveTheme = useCallback(
    async (next: UiThemeConfig): Promise<{ ok: boolean; error?: string }> => {
      setTheme(next)
      applyUiThemeToDocument(next)
      try {
        localStorage.removeItem(`${OVERRIDE_KEY_PREFIX}${scopeKey}`)
      } catch {
        // Ignore
      }
      if (!canPersistServer) return { ok: true }
      try {
        const res = await fetch(endpoint, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(next),
        })
        const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
        if (!res.ok || !json.ok) {
          return { ok: false, error: json.error ?? 'Could not save appearance.' }
        }
        return { ok: true }
      } catch {
        return { ok: false, error: 'Network error while saving appearance.' }
      }
    },
    [canPersistServer, endpoint, scopeKey],
  )

  const toggleModeQuick = useCallback(() => {
    const isCurrentlyDark =
      theme.mode === 'dark' ||
      theme.mode === 'black' ||
      (theme.mode === 'system' &&
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches)
    const nextMode: UiMode = isCurrentlyDark ? 'light' : 'dark'
    const next: UiThemeConfig = { ...theme, mode: nextMode }
    setTheme(next)
    applyUiThemeToDocument(next)
    try {
      localStorage.setItem(`${OVERRIDE_KEY_PREFIX}${scopeKey}`, nextMode)
    } catch {
      // Ignore
    }
    if (canPersistServer) {
      void fetch(endpoint, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(next),
      }).catch(() => {})
    }
  }, [canPersistServer, endpoint, scopeKey, theme])

  return (
    <UiThemeContext.Provider
      value={{ theme, setThemeLocal, toggleModeQuick, saveTheme, canPersistServer }}
    >
      {children}
    </UiThemeContext.Provider>
  )
}

export function useUiTheme() {
  return useContext(UiThemeContext)
}
