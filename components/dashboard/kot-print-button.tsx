'use client'

import { Printer } from 'lucide-react'

export function KotPrintButton({ label = 'Print 80mm KOT / Bill' }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-1.5 rounded-full bg-black px-5 py-2 text-[12px] font-bold text-white transition-opacity hover:opacity-90"
    >
      <Printer className="size-3.5" aria-hidden="true" />
      {label}
    </button>
  )
}
