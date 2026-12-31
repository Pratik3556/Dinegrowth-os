'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, CheckCircle2, Smartphone, Users, X } from 'lucide-react'
import { buildUpiAppLinks, type PublicPaymentConfig, type UpiAppOption } from '@/lib/upi'
import { formatInr } from '@/lib/format'
import { cn } from '@/lib/utils'

function UpiAppIcon({ id }: { id: UpiAppOption['id'] }) {
  switch (id) {
    case 'gpay':
      return (
        <span className="dg-keep-light flex size-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200/80 bg-white shadow-xs">
          <svg viewBox="0 0 48 48" className="size-6" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4C12.955 4 4 12.955 4 24s8.955 20 20 20c11.045 0 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"
            />
            <path
              fill="#34A853"
              d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"
            />
            <path
              fill="#FBBC05"
              d="M12.717 28.054C12.247 26.699 12 25.372 12 24s.247-2.699.717-4.054l-6.522-5.025C4.505 16.444 4 20.108 4 24s.505 7.556 2.195 9.079l6.522-5.025z"
            />
            <path
              fill="#EA4335"
              d="M24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4C16.227 4 9.505 8.444 6.306 14.921l6.522 5.025C14.381 15.317 18.798 12 24 12z"
            />
          </svg>
        </span>
      )
    case 'phonepe':
      return (
        <span className="dg-keep-light flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#5F259F] shadow-xs">
          <svg viewBox="0 0 24 24" className="size-7" aria-hidden="true">
            <path
              fill="#ffffff"
              d="M10.206 9.941h2.949v4.692c-.402.201-.938.268-1.34.268c-1.072 0-1.609-.536-1.609-1.743zm13.47 4.816c-1.523 6.449-7.985 10.442-14.433 8.919C2.794 22.154-1.199 15.691.324 9.243C1.847 2.794 8.309-1.199 14.757.324c6.449 1.523 10.442 7.985 8.919 14.433m-6.231-5.888a.887.887 0 0 0-.871-.871h-1.609v7.711h1.609v-2.883h1.274c1.878 0 2.949-.938 2.949-2.486c0-1.609-1.071-2.471-3.352-2.471"
            />
          </svg>
        </span>
      )
    case 'paytm':
      return (
        <span className="dg-keep-light flex size-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200/80 bg-white px-1 shadow-xs">
          <svg viewBox="0 0 24 24" className="size-8" aria-hidden="true">
            <defs>
              <linearGradient id="dg-paytm-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="56%" stopColor="#002970" />
                <stop offset="56%" stopColor="#00BAF2" />
              </linearGradient>
            </defs>
            <path
              fill="url(#dg-paytm-grad)"
              d="m15.85 8.167l-.04.004c-.68.19-.543 1.148-1.781 1.23h-.12a.2.2 0 0 0-.052.005h-.001a.24.24 0 0 0-.184.235v1.09c0 .134.106.241.237.241h.645v4.623c0 .132.104.238.233.238h1.058a.236.236 0 0 0 .233-.238v-4.623h.6c.13 0 .236-.107.236-.241v-1.09a.24.24 0 0 0-.236-.24h-.612V8.386a.22.22 0 0 0-.216-.22zm4.225 1.17c-.398 0-.762.15-1.042.395v-.124a.24.24 0 0 0-.234-.224h-1.07a.24.24 0 0 0-.236.242v5.92a.24.24 0 0 0 .236.242h1.07c.12 0 .217-.091.233-.209v-4.25a.393.393 0 0 1 .371-.408h.196a.4.4 0 0 1 .226.09a.4.4 0 0 1 .145.319v4.074l.004.155a.24.24 0 0 0 .237.241h1.07a.24.24 0 0 0 .235-.23l-.001-4.246c0-.14.062-.266.174-.34a.4.4 0 0 1 .196-.068h.198c.23.02.37.2.37.408c.005 1.396.004 2.8.004 4.224a.24.24 0 0 0 .237.241h1.07c.13 0 .236-.108.236-.241v-4.543c0-.31-.034-.442-.08-.577a1.6 1.6 0 0 0-1.51-1.09h-.015a1.58 1.58 0 0 0-1.152.5c-.291-.308-.7-.5-1.153-.5zM.232 9.4A.234.234 0 0 0 0 9.636v5.924c0 .132.096.238.216.241h1.09c.13 0 .237-.107.237-.24l.004-1.658H2.57c.857 0 1.453-.605 1.453-1.481v-1.538c0-.877-.596-1.484-1.453-1.484zm9.032 0a.24.24 0 0 0-.237.241v2.47c0 .94.657 1.608 1.579 1.608h.675s.016 0 .037.004a.253.253 0 0 1 .222.253c0 .13-.096.235-.219.251l-.018.004l-.303.006H9.739a.24.24 0 0 0-.236.24v1.09a.24.24 0 0 0 .236.242h1.75c.92 0 1.577-.669 1.577-1.608v-4.56a.24.24 0 0 0-.236-.24h-1.07a.24.24 0 0 0-.236.24c-.005.787 0 1.525 0 2.261h-.357c-.504 0-.853-.298-.853-.949v-2.392a.24.24 0 0 0-.236-.24zm-8.067 1.157h.541c.29 0 .493.18.493.493v1.46c0 .313-.203.493-.493.493h-.541z"
            />
          </svg>
        </span>
      )
    case 'bhim':
      return (
        <span className="dg-keep-light flex size-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200/80 bg-white shadow-xs">
          <svg viewBox="0 0 48 48" className="size-7" aria-hidden="true">
            <path fill="#F37920" d="M10 9l15 15-15 15h6.5L31.5 24 16.5 9z" />
            <path fill="#0C8040" d="M21 9l15 15-15 15h6.5L42.5 24 27.5 9z" />
          </svg>
        </span>
      )
    case 'amazonpay':
      return (
        <span className="dg-keep-light flex size-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200/80 bg-white shadow-xs">
          <svg viewBox="0 0 448 512" className="size-6" aria-hidden="true">
            <path
              fill="#232F3E"
              d="M257.2 162.7c-48.7 1.8-169.5 15.5-169.5 117.5c0 109.5 138.3 114 183.5 43.2c6.5 10.2 35.4 37.5 45.3 46.8l56.8-56S341 288.9 341 261.4V114.3C341 89 316.5 32 228.7 32C140.7 32 94 87 94 136.3l73.5 6.8c16.3-49.5 54.2-49.5 54.2-49.5c40.7-.1 35.5 29.8 35.5 69.1m0 86.8c0 80-84.2 68-84.2 17.2c0-47.2 50.5-56.7 84.2-57.8z"
            />
            <path
              fill="#FF9900"
              d="M393.2 413c-7.7 10-70 67-174.5 67S34.2 408.5 9.7 379c-6.8-7.7 1-11.3 5.5-8.3C88.5 415.2 203 488.5 387.7 401c7.5-3.7 13.3 2 5.5 12m39.8 2.2c-6.5 15.8-16 26.8-21.2 31c-5.5 4.5-9.5 2.7-6.5-3.8s19.3-46.5 12.7-55c-6.5-8.3-37-4.3-48-3.2c-10.8 1-13 2-14-.3c-2.3-5.7 21.7-15.5 37.5-17.5c15.7-1.8 41-.8 46 5.7c3.7 5.1 0 27.1-6.5 43.1"
            />
          </svg>
        </span>
      )
    case 'cred':
      return (
        <span className="dg-keep-light flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#111111] shadow-xs">
          <svg viewBox="0 0 48 48" className="size-6" aria-hidden="true">
            <path
              fill="none"
              stroke="#ffffff"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.8"
              d="M36.651 21.872v9.232L24.02 38.5l-12.671-7.396V14.5H24m-8.355-5h21.006v7.715"
            />
          </svg>
        </span>
      )
    default:
      return (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-paper text-ink">
          <Smartphone className="size-5" aria-hidden="true" />
        </span>
      )
  }
}

export function TablePaymentScreen({
  slug,
  restaurantName,
  tableLabel,
  orderNumber,
  billTotalInr,
  paymentConfig,
  primaryColor,
  onPaidNotify,
  onBackToMenu,
  paidNotified = false,
}: {
  slug: string
  restaurantName: string
  tableLabel: string
  orderNumber?: string
  billTotalInr: number
  paymentConfig: PublicPaymentConfig
  primaryColor: string
  onPaidNotify: (amountInr: number) => Promise<void>
  onBackToMenu: () => void
  paidNotified?: boolean
}) {
  const [splitCount, setSplitCount] = useState(1)
  const [notifying, setNotifying] = useState(false)
  const [appsOpen, setAppsOpen] = useState(false)
  const [lastApp, setLastApp] = useState<string | null>(null)

  const amountDue = splitCount > 1 ? Math.ceil(billTotalInr / splitCount) : billTotalInr
  const note = paymentConfig.defaultNote
    ? `${paymentConfig.defaultNote} T-${tableLabel}`
    : `Table ${tableLabel} Bill`
  const ref = orderNumber ? `${orderNumber}-${splitCount}` : `T${tableLabel}-${Date.now().toString(36)}`

  const appLinks = useMemo<UpiAppOption[]>(() => {
    if (paymentConfig.mode !== 'dynamic_upi' || !paymentConfig.upiId) return []
    return buildUpiAppLinks({
      upiId: paymentConfig.upiId,
      merchantName: paymentConfig.merchantName,
      amountInr: amountDue,
      note,
      transactionRef: ref,
    })
  }, [amountDue, note, paymentConfig.merchantName, paymentConfig.mode, paymentConfig.upiId, ref])

  const primaryApps = appLinks.filter((a) => a.id !== 'other')
  const otherApp = appLinks.find((a) => a.id === 'other') ?? null

  const qrSrc =
    paymentConfig.mode === 'dynamic_upi' && paymentConfig.upiId
      ? `/api/qr/upi?slug=${encodeURIComponent(slug)}&amount=${encodeURIComponent(String(amountDue))}&table=${encodeURIComponent(tableLabel)}&ref=${encodeURIComponent(ref)}`
      : paymentConfig.fallbackQrUrl || ''

  // Lock background scroll & close on Escape while bottom sheet is open
  useEffect(() => {
    if (!appsOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAppsOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [appsOpen])

  async function handlePaidClick() {
    setNotifying(true)
    try {
      await onPaidNotify(amountDue)
    } finally {
      setNotifying(false)
    }
  }

  function launchApp(app: UpiAppOption) {
    setLastApp(app.name)
    window.location.href = app.href
  }

  return (
    <div className="mx-auto grid w-full max-w-md gap-4 px-4 pb-28 pt-5">
      <div className="dg-card overflow-hidden p-5 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          Table {tableLabel} · Ready to pay
        </p>
        <h2 className="mt-1 font-display text-[26px] leading-tight text-ink">
          {restaurantName}
        </h2>
        <p className="mt-2 font-sans text-[32px] font-semibold leading-none text-ink tabular-nums">
          {formatInr(amountDue)}
        </p>
        {splitCount > 1 ? (
          <p className="mt-1 text-[12px] text-muted tabular-nums">
            Split {splitCount} ways · Total bill {formatInr(billTotalInr)}
          </p>
        ) : (
          <p className="mt-1 text-[12px] text-muted">
            Scan with GPay, PhonePe, Paytm, BHIM or any UPI app
          </p>
        )}

        {/* Crisp white scan-ready QR container (always scannable in dark mode!) */}
        {qrSrc ? (
          <div
            className="dg-keep-light mx-auto mt-4 w-full max-w-[240px] rounded-2xl border border-neutral-200 bg-white p-3 shadow-xs"
            style={{ backgroundColor: '#ffffff', color: '#111111' }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrSrc}
              alt={`UPI payment QR for ${formatInr(amountDue)}`}
              className="aspect-square w-full object-contain"
            />
            {paymentConfig.upiId ? (
              <p className="mt-2 truncate text-[11px] font-medium text-neutral-600">
                {paymentConfig.upiId}
              </p>
            ) : (
              <p className="mt-2 text-[11px] font-medium text-neutral-600">
                Enter {formatInr(amountDue)} in your UPI app
              </p>
            )}
          </div>
        ) : null}

        {/* Split Bill Selector */}
        <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-line bg-paper px-3 py-2 text-[12.5px]">
          <span className="inline-flex items-center gap-1.5 font-medium text-muted">
            <Users className="size-3.5" /> Split bill
          </span>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setSplitCount(n)}
                className={cn(
                  'size-7 rounded-lg text-[12px] font-semibold tabular-nums transition-colors',
                  splitCount === n ? 'text-white' : 'border border-line bg-white text-ink',
                )}
                style={splitCount === n ? { background: primaryColor } : undefined}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        {/* Choose preferred UPI App Bottom Sheet trigger */}
        {paymentConfig.showUpiAppLinks && appLinks.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              setLastApp(null)
              setAppsOpen(true)
            }}
            className="dg-btn mt-4 w-full py-3 text-[14px] font-semibold text-white"
            style={{ background: primaryColor }}
          >
            <Smartphone className="size-4" />
            Pay {formatInr(amountDue)} with UPI app
          </button>
        ) : null}

        <button
          type="button"
          disabled={notifying || paidNotified}
          onClick={() => void handlePaidClick()}
          className={cn(
            'dg-btn mt-2.5 w-full py-2.5 text-[13px] font-semibold',
            paidNotified
              ? 'border border-[#b9dfc1] bg-[#edf7ef] text-[#1f6a32]'
              : 'dg-btn-outline',
          )}
        >
          <CheckCircle2 className="size-4" />
          {paidNotified
            ? 'Staff notified — verifying receipt…'
            : notifying
              ? 'Notifying staff…'
              : "I've paid — notify staff"}
        </button>

        <p className="mt-3 text-[11.5px] text-muted">
          Once staff confirms your payment, this screen updates automatically to share feedback.
        </p>

        <button
          type="button"
          onClick={onBackToMenu}
          className="mt-3 text-[12px] font-semibold text-muted underline underline-offset-4 hover:text-ink"
        >
          View order &amp; menu
        </button>
      </div>

      {/* Bottom Sheet on mobile (max 80% height, top 20% blurred), centered card on desktop */}
      {appsOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Choose your UPI app"
          className="fixed inset-0 z-[120] flex items-end justify-center bg-black/45 backdrop-blur-md sm:items-center sm:p-4"
          onClick={() => setAppsOpen(false)}
        >
          <div
            className="dg-sheet-up flex max-h-[80dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-line bg-white shadow-[0_-16px_48px_rgba(0,0,0,0.28)] sm:max-w-sm sm:rounded-2xl sm:shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile grab handle */}
            <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
              <span className="h-1 w-10 rounded-full bg-neutral-300 dark:bg-neutral-600" />
            </div>

            <div className="flex items-start justify-between gap-3 border-b border-line px-5 pb-3.5 pt-3 sm:pt-4">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                  Table {tableLabel} · {formatInr(amountDue)}
                </p>
                <h3 className="mt-0.5 text-[18px] font-semibold leading-tight text-ink">
                  Choose your UPI app
                </h3>
                <p className="mt-0.5 text-[12px] text-muted">
                  Pay {paymentConfig.merchantName} directly in your app.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAppsOpen(false)}
                aria-label="Close"
                className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-paper text-ink transition-colors hover:border-ink/40"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="no-scrollbar flex-1 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
              <div className="grid grid-cols-2 gap-2.5">
                {primaryApps.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => launchApp(app)}
                    className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3 text-left transition-all hover:border-ink/40 hover:bg-paper active:scale-[0.98]"
                  >
                    <UpiAppIcon id={app.id} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-semibold text-ink">{app.name}</p>
                      <p className="truncate text-[10.5px] text-muted">{app.subtitle}</p>
                    </div>
                  </button>
                ))}
              </div>

              {otherApp ? (
                <button
                  type="button"
                  onClick={() => launchApp(otherApp)}
                  className="mt-3 flex h-11 w-full items-center justify-between rounded-2xl border border-line bg-paper px-4 text-[13px] font-semibold text-ink transition-colors hover:border-ink/35 active:scale-[0.99]"
                >
                  <span>Open another installed UPI app</span>
                  <ArrowUpRight className="size-4 text-muted" />
                </button>
              ) : null}

              <p className="mt-3.5 text-center text-[11px] leading-snug text-muted">
                {lastApp
                  ? `Opening ${lastApp}… If it didn't open, check that ${lastApp} is installed or scan the QR code above.`
                  : 'After completing payment in your app, return here and tap “I’ve paid — notify staff”.'}
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
