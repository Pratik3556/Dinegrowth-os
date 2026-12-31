'use client'

import { useMemo, useState } from 'react'
import { ArrowUpRight, Check, CheckCircle2, Copy, Smartphone, Users } from 'lucide-react'
import { Modal } from '@/components/ui/modal'
import { buildUpiAppLinks, type PublicPaymentConfig, type UpiAppOption } from '@/lib/upi'
import { formatInr } from '@/lib/format'
import { cn } from '@/lib/utils'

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
  const [copiedId, setCopiedId] = useState(false)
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

  async function handlePaidClick() {
    setNotifying(true)
    try {
      await onPaidNotify(amountDue)
    } finally {
      setNotifying(false)
    }
  }

  function handleCopyUpiId() {
    if (!paymentConfig.upiId) return
    void navigator.clipboard.writeText(paymentConfig.upiId).then(() => {
      setCopiedId(true)
      window.setTimeout(() => setCopiedId(false), 1800)
    })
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

        {/* Choose preferred UPI App Popup */}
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

      {appsOpen ? (
        <Modal
          eyebrow={`Table ${tableLabel} · ${formatInr(amountDue)}`}
          title="Choose your UPI app"
          subtitle={`Select a payment app to pay ${paymentConfig.merchantName} directly.`}
          onClose={() => setAppsOpen(false)}
          widthClass="max-w-sm"
        >
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-2.5">
              {primaryApps.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => launchApp(app)}
                  className="flex items-center gap-2.5 rounded-xl border border-line bg-white p-3 text-left transition-all hover:border-ink/40 hover:bg-paper"
                >
                  <span
                    className="flex size-9 shrink-0 items-center justify-center rounded-xl text-[13px] font-bold shadow-xs"
                    style={{ backgroundColor: app.bg, color: app.fg }}
                  >
                    {app.short}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-ink">{app.name}</p>
                    <p className="truncate text-[10.5px] text-muted">{app.subtitle}</p>
                  </div>
                </button>
              ))}
            </div>

            {otherApp ? (
              <button
                type="button"
                onClick={() => launchApp(otherApp)}
                className="flex h-10 w-full items-center justify-between rounded-xl border border-line bg-paper px-3.5 text-[12.5px] font-semibold text-ink transition-colors hover:border-ink/35"
              >
                <span>Open another installed UPI app</span>
                <ArrowUpRight className="size-4 text-muted" />
              </button>
            ) : null}

            {paymentConfig.upiId ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-paper/70 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
                    UPI ID
                  </p>
                  <p className="truncate font-mono text-[12px] text-ink">{paymentConfig.upiId}</p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyUpiId}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-line bg-white px-2.5 text-[11.5px] font-semibold text-ink hover:border-ink/35"
                >
                  {copiedId ? <Check className="size-3.5 text-[#1f6a32]" /> : <Copy className="size-3.5" />}
                  {copiedId ? 'Copied' : 'Copy'}
                </button>
              </div>
            ) : null}

            <p className="text-center text-[11px] leading-snug text-muted">
              {lastApp
                ? `Opening ${lastApp}… If it didn't open, check that ${lastApp} is installed or scan the QR code.`
                : 'Tip: After completing payment in your app, return here and tap “I’ve paid — notify staff”.'}
            </p>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
