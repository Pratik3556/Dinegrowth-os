'use client'

import { Printer } from 'lucide-react'

export function PrintInvoiceButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-ink px-3.5 text-[12.5px] font-medium text-white hover:opacity-90 print:hidden"
    >
      <Printer className="size-3.5" aria-hidden="true" />
      Print / Save PDF
    </button>
  )
}
