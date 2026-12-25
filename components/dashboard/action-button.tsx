'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

type Result = { ok: boolean; error?: string } | void

export function ActionButton({
  action,
  label,
  pendingLabel = 'Saving…',
  confirmText,
  className = 'dg-btn dg-btn-outline dg-btn-sm',
  ariaLabel,
}: {
  action: () => Promise<Result>
  label: string
  pendingLabel?: string
  confirmText?: string
  className?: string
  ariaLabel?: string
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')

  function run() {
    if (confirmText && !window.confirm(confirmText)) return
    setError('')
    startTransition(async () => {
      const result = await action()
      if (result && result.ok === false) {
        setError(result.error ?? 'Something went wrong.')
        return
      }
      router.refresh()
    })
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={run}
        disabled={pending}
        className={className}
        aria-label={ariaLabel}
      >
        {pending ? pendingLabel : label}
      </button>
      {error ? (
        <span role="alert" className="text-[12px] font-medium text-red">
          {error}
        </span>
      ) : null}
    </span>
  )
}
