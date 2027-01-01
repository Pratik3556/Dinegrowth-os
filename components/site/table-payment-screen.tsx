'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, CheckCircle2, Smartphone, Users, X } from 'lucide-react'
import GooglePay from '@thesvg/react/google-pay'
import Phonepe from '@thesvg/react/phonepe'
import Paytm from '@thesvg/react/paytm'
import Amazon from '@thesvg/react/amazon'
import Upi from '@thesvg/react/upi'
import { buildUpiAppLinks, type PublicPaymentConfig, type UpiAppOption } from '@/lib/upi'
import { formatInr } from '@/lib/format'
import { cn } from '@/lib/utils'

function UpiAppIcon({ id }: { id: UpiAppOption['id'] }) {
  switch (id) {
    case 'gpay':
      return (
        <span className="dg-keep-light flex size-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200/80 bg-white p-1.5 shadow-xs">
          <GooglePay className="size-7" aria-hidden="true" />
        </span>
      )
    case 'phonepe':
      return (
        <span className="dg-keep-light flex size-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200/80 bg-white p-1.5 shadow-xs">
          <Phonepe className="size-7" aria-hidden="true" />
        </span>
      )
    case 'paytm':
      return (
        <span className="dg-keep-light flex size-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200/80 bg-white p-1 shadow-xs">
          <Paytm className="size-8" aria-hidden="true" />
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
        <span className="dg-keep-light flex size-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200/80 bg-white p-1.5 shadow-xs">
          <Amazon variant="icon" className="size-7" aria-hidden="true" />
        </span>
      )
    case 'cred':
      return (
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-neutral-800 bg-[#111111] shadow-xs"
          style={{ backgroundColor: '#111111', color: '#ffffff' }}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 48 48"
            width="48"
            height="48"
            className="size-7"
            aria-hidden="true"
          >
            <path d="M8 5h32v28L24 43 8 33V5z" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
            <path d="M14 11h20v17l-10 6-10-6V11z" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
            <path d="M29 17H19v7l5 3 5-3" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
          </svg>
        </span>
      )
    default:
      return (
        <span className="dg-keep-light flex size-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200/80 bg-white px-1 shadow-xs">
          <Upi className="h-5 w-auto" aria-hidden="true" />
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
  const [confirmPaidOpen, setConfirmPaidOpen] = useState(false)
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

  // Lock background scroll & close on Escape while any bottom sheet is open
  useEffect(() => {
    if (!appsOpen && !confirmPaidOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAppsOpen(false)
        setConfirmPaidOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [appsOpen, confirmPaidOpen])

  async function handlePaidConfirm() {
    setNotifying(true)
    try {
      await onPaidNotify(amountDue)
      setConfirmPaidOpen(false)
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
          onClick={() => setConfirmPaidOpen(true)}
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

      {/* Confirmation bottom sheet before notifying staff of payment */}
      {confirmPaidOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm payment completed"
          className="fixed inset-0 z-[125] flex items-end justify-center bg-black/45 backdrop-blur-md sm:items-center sm:p-4"
          onClick={() => {
            if (!notifying) setConfirmPaidOpen(false)
          }}
        >
          <div
            className="dg-sheet-up flex max-h-[80dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-line bg-white shadow-[0_-16px_48px_rgba(0,0,0,0.28)] sm:max-w-sm sm:rounded-2xl sm:shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
              <span className="h-1 w-10 rounded-full bg-neutral-300 dark:bg-neutral-600" />
            </div>

            <div className="px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 text-center sm:pb-5">
              <span
                className="mx-auto flex size-12 items-center justify-center rounded-full"
                style={{
                  background: `color-mix(in srgb, ${primaryColor} 12%, var(--surface))`,
                  color: primaryColor,
                }}
              >
                <CheckCircle2 className="size-6" />
              </span>
              <h3 className="mt-3 text-[19px] font-semibold leading-tight text-ink">
                Confirm payment of {formatInr(amountDue)}?
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-muted">
                Please make sure your payment is completed successfully. Our staff will check and
                confirm the payment before closing Table {tableLabel}&apos;s bill.
              </p>

              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={notifying}
                  onClick={() => setConfirmPaidOpen(false)}
                  className="dg-btn dg-btn-outline h-11 w-full text-[13.5px] font-semibold disabled:opacity-50"
                >
                  Not yet
                </button>
                <button
                  type="button"
                  disabled={notifying}
                  onClick={() => void handlePaidConfirm()}
                  className="dg-btn h-11 w-full text-[13.5px] font-semibold text-white disabled:opacity-60"
                  style={{ background: primaryColor }}
                >
                  {notifying ? 'Sending…' : "Yes, I've paid"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
