'use client'

import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { useUiTheme } from '@/components/ui/ui-theme-provider'
import { cn } from '@/lib/utils'

export function ThemeModeToggle({ className }: { className?: string }) {
  const { theme, toggleModeQuick } = useUiTheme()
  const [systemDark, setSystemDark] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    setSystemDark(mq.matches)
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])

  const isDark =
    theme.mode === 'dark' || theme.mode === 'black' || (theme.mode === 'system' && systemDark)

  return (
    <button
      type="button"
      onClick={toggleModeQuick}
      title={isDark ? 'Switch to light mode' : 'Switch to matte dark mode'}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to matte dark mode'}
      className={cn(
        'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line bg-white text-muted transition-colors hover:border-ink/40 hover:text-ink',
        className,
      )}
    >
      {isDark ? (
        <Sun className="size-3.5 text-amber-400" aria-hidden="true" />
      ) : (
        <Moon className="size-3.5" aria-hidden="true" />
      )}
    </button>
  )
}
