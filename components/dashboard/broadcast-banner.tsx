'use client'

import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

export function BroadcastBanner({
  broadcast,
}: {
  broadcast: { id: string; title: string; message: string; tone: string }
}) {
  const key = `dg_dismiss_bcast_${broadcast.id}`
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    try {
      if (!window.localStorage.getItem(key)) setVisible(true)
    } catch {
      setVisible(true)
    }
  }, [key])

  if (!visible) return null

  function dismiss() {
    setVisible(false)
    try {
      window.localStorage.setItem(key, '1')
    } catch {
      // ignore
    }
  }

  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-[12.5px] print:hidden',
        broadcast.tone === 'warning'
          ? 'border-amber-200 bg-amber-50 text-amber-900'
          : broadcast.tone === 'success'
            ? 'border-[#b9dfc1] bg-[#edf7ef] text-[#1f6a32]'
            : 'border-[#c9d8ec] bg-[#f2f6fb] text-[#1b3b6f]',
      )}
    >
      <p className="min-w-0 truncate">
        <strong className="font-semibold">{broadcast.title}</strong>
        <span className="mx-1.5 opacity-50">·</span>
        <span>{broadcast.message}</span>
      </p>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss announcement"
        className="shrink-0 opacity-65 transition-opacity hover:opacity-100"
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  )
}
