'use client'

import { useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export type ToastTone = 'success' | 'error' | 'info'

export type ToastItem = {
  id: number
  tone: ToastTone
  message: string
  durationMs: number
}

type Listener = (toast: ToastItem) => void

let seq = 1
const listeners = new Set<Listener>()

function emit(tone: ToastTone, message: string, durationMs = 3400) {
  const clean = message.trim()
  if (!clean) return
  const item: ToastItem = {
    id: seq++,
    tone,
    message: clean,
    durationMs,
  }
  listeners.forEach((fn) => fn(item))
}

/**
 * Global imperative toast helper — works inside any client component without prop drilling.
 */
export const toast = {
  success: (message: string, durationMs = 3200) => emit('success', message, durationMs),
  error: (message: string, durationMs = 4200) => emit('error', message, durationMs),
  info: (message: string, durationMs = 3200) => emit('info', message, durationMs),
}

export function ToastProvider() {
  const [items, setItems] = useState<ToastItem[]>([])

  useEffect(() => {
    const onToast: Listener = (next) => {
      setItems((prev) => {
        // Dedupe identical back-to-back message within active stack
        const filtered = prev.filter((t) => !(t.message === next.message && t.tone === next.tone))
        return [...filtered, next].slice(-4)
      })
      window.setTimeout(() => {
        setItems((prev) => prev.filter((t) => t.id !== next.id))
      }, next.durationMs)
    }
    listeners.add(onToast)
    return () => {
      listeners.delete(onToast)
    }
  }, [])

  function dismiss(id: number) {
    setItems((prev) => prev.filter((t) => t.id !== id))
  }

  if (items.length === 0) return null

  return (
    <div
      aria-live="polite"
      aria-relevant="additions text"
      className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-[9998] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2 print:hidden"
    >
      {items.map((item) => {
        const Icon =
          item.tone === 'success' ? CheckCircle2 : item.tone === 'error' ? AlertCircle : Info
        return (
          <div
            key={item.id}
            role={item.tone === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-white/95 px-3.5 py-2.5 text-[12.5px] font-medium text-ink shadow-[0_12px_32px_rgba(0,0,0,0.16)] backdrop-blur-md transition-all',
              item.tone === 'success'
                ? 'border-[#b9dfc1] dark:border-[#2a4d34]'
                : item.tone === 'error'
                  ? 'border-[#e8cdd0] dark:border-[#5a2a30]'
                  : 'border-line',
            )}
          >
            <Icon
              className={cn(
                'mt-0.5 size-4 shrink-0',
                item.tone === 'success'
                  ? 'text-[#1f6a32]'
                  : item.tone === 'error'
                    ? 'text-red'
                    : 'text-muted',
              )}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1 leading-snug">{item.message}</span>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="Dismiss notification"
              className="shrink-0 text-muted transition-colors hover:text-ink"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
