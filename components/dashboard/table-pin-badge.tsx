import { KeyRound } from 'lucide-react'

export function TablePinBadge({
  pin,
  minutesRemaining,
}: {
  pin: string
  minutesRemaining: number
}) {
  const hours = Math.floor(minutesRemaining / 60)
  const mins = minutesRemaining % 60
  const refreshLabel = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`

  return (
    <div
      className="inline-flex items-center gap-3 rounded-xl border border-line bg-white px-3.5 py-2 shadow-[0_1px_2px_rgba(36,21,20,0.03)]"
      title="Share this 4-digit PIN with seated guests so they can unlock QR dine-in ordering. Generated securely on the server — never stored in the database."
    >
      <span className="flex size-8 items-center justify-center rounded-lg bg-red/[0.08] text-red">
        <KeyRound className="size-4" aria-hidden="true" />
      </span>
      <div className="leading-tight">
        <p className="text-[10px] font-semibold uppercase tracking-[0.09em] text-muted">
          Table Dining PIN
        </p>
        <p className="font-mono text-[19px] font-bold tracking-[0.2em] text-ink tabular-nums">
          {pin}
        </p>
      </div>
      <span className="rounded-full border border-line bg-paper px-2 py-0.5 font-mono text-[10px] font-semibold text-muted">
        {refreshLabel}
      </span>
    </div>
  )
}
