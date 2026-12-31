'use client'

import { useState } from 'react'
import { Check, Copy, KeyRound } from 'lucide-react'

export function TablePinBadge({
  pin,
  minutesRemaining,
}: {
  pin: string
  minutesRemaining: number
}) {
  const [copied, setCopied] = useState(false)
  const hours = Math.floor(minutesRemaining / 60)
  const mins = minutesRemaining % 60
  const refreshLabel = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`

  function copyPin() {
    void navigator.clipboard.writeText(pin)
    setCopied(true)
    setTimeout(() => setCopied(false), 1400)
  }

  return (
    <button
      type="button"
      onClick={copyPin}
      title="Click to copy the 4-digit PIN for seated guests. Refreshes automatically."
      className="inline-flex h-[34px] items-center gap-2 rounded-lg border border-line bg-white px-2.5 text-[12px] text-ink transition-colors hover:border-ink/40"
    >
      <KeyRound className="size-3.5 text-muted" aria-hidden="true" />
      <span className="text-[11px] font-medium text-muted">PIN</span>
      <span className="font-sans text-[14px] font-semibold tracking-[0.12em] text-ink tabular-nums">
        {pin}
      </span>
      <span className="rounded bg-paper px-1.5 py-0.5 text-[10px] font-medium text-muted tabular-nums">
        {refreshLabel}
      </span>
      {copied ? (
        <Check className="size-3 text-[#1f6a32]" aria-hidden="true" />
      ) : (
        <Copy className="size-3 text-muted/70" aria-hidden="true" />
      )}
    </button>
  )
}
