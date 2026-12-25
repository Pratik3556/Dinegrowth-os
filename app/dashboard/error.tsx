'use client'

import Link from 'next/link'

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="dg-card mx-auto max-w-lg p-8 text-center">
      <p className="eyebrow mx-auto mb-3">Dashboard error</p>
      <h1 className="text-[26px] leading-tight">Could not load this view</h1>
      <p className="mt-3 text-[14px] text-muted">
        Please retry. Your restaurant data is safe.
        {error.digest ? (
          <span className="mt-1 block font-mono text-[12px] text-muted">Ref: {error.digest}</span>
        ) : null}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <button type="button" onClick={reset} className="dg-btn dg-btn-primary dg-btn-sm">
          Retry view
        </button>
        <Link href="/dashboard" className="dg-btn dg-btn-outline dg-btn-sm">
          Dashboard home
        </Link>
      </div>
    </div>
  )
}
