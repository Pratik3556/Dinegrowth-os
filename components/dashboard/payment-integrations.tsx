'use client'

import { useRef, useState } from 'react'
import jsQR from 'jsqr'
import {
  AlertTriangle,
  CheckCircle2,
  QrCode,
  ShieldCheck,
  Smartphone,
  Upload,
} from 'lucide-react'
import {
  PAYMENT_PROVIDERS,
  buildUpiPayUri,
  parseUpiUri,
  type PaymentConfig,
} from '@/lib/upi'
import { cn } from '@/lib/utils'

async function decodeQrImageInBrowser(file: File): Promise<string | null> {
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Could not read image'))
      el.src = objectUrl
    })

    // Try multiple resolutions for reliable scanning of high-res phone photos & screenshots
    const maxDims = [Math.max(img.naturalWidth, img.naturalHeight), 1200, 800, 560]
    const tried = new Set<number>()

    for (const targetMax of maxDims) {
      if (!targetMax || targetMax < 120 || tried.has(targetMax)) continue
      tried.add(targetMax)

      const scale = Math.min(1, targetMax / Math.max(img.naturalWidth, img.naturalHeight))
      const w = Math.max(1, Math.round(img.naturalWidth * scale))
      const h = Math.max(1, Math.round(img.naturalHeight * scale))
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) continue

      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, w, h)
      ctx.drawImage(img, 0, 0, w, h)
      const imageData = ctx.getImageData(0, 0, w, h)
      const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'attemptBoth',
      })
      if (decoded?.data?.trim()) {
        return decoded.data.trim()
      }
    }
    return null
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export function PaymentIntegrationsClient({
  restaurantName,
  initialConfig,
}: {
  restaurantName: string
  initialConfig: PaymentConfig
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [config, setConfig] = useState<PaymentConfig>(initialConfig)
  const [upiId, setUpiId] = useState(initialConfig.upiId ?? '')
  const [merchantName, setMerchantName] = useState(initialConfig.merchantName ?? restaurantName)
  const [merchantCode, setMerchantCode] = useState(initialConfig.merchantCode ?? '')
  const [defaultNote, setDefaultNote] = useState(initialConfig.defaultNote ?? 'Dine-in Bill')
  const [fallbackQrUrl, setFallbackQrUrl] = useState(initialConfig.fallbackQrUrl ?? '')
  const [mode, setMode] = useState<'dynamic_upi' | 'fallback_qr'>(initialConfig.mode)
  const [enabled, setEnabled] = useState(initialConfig.enabled)
  const [autoShowOnBillAttend, setAutoShowOnBillAttend] = useState(initialConfig.autoShowOnBillAttend)
  const [showUpiAppLinks, setShowUpiAppLinks] = useState(initialConfig.showUpiAppLinks)
  const [confirmed, setConfirmed] = useState(Boolean(initialConfig.enabled && initialConfig.confirmedAt))

  const [scanning, setScanning] = useState(false)
  const [uploadingFallback, setUploadingFallback] = useState(false)
  const [decodeStatus, setDecodeStatus] = useState<{
    kind: 'idle' | 'ok' | 'incompatible' | 'error'
    text: string
  }>({ kind: 'idle', text: '' })
  const [pendingFallbackFile, setPendingFallbackFile] = useState<File | null>(null)
  const [testAmount, setTestAmount] = useState(250)
  const [saving, setSaving] = useState(false)
  const [saveMsg, setSaveMsg] = useState<{ ok: boolean; text: string } | null>(null)

  async function handleFileSelected(file: File | null) {
    if (!file) return
    setSaveMsg(null)
    setScanning(true)
    setDecodeStatus({ kind: 'idle', text: '' })
    setPendingFallbackFile(null)

    try {
      const decodedText = await decodeQrImageInBrowser(file)
      if (!decodedText) {
        setPendingFallbackFile(file)
        setMode('fallback_qr')
        setConfirmed(false)
        setDecodeStatus({
          kind: 'incompatible',
          text: 'Could not read a standard QR payload from this image. Try a clearer crop, or upload it below as a static fallback QR.',
        })
        return
      }

      const parsed = parseUpiUri(decodedText)
      if (!parsed.compatible) {
        setPendingFallbackFile(file)
        setMode('fallback_qr')
        setConfirmed(false)
        setDecodeStatus({
          kind: 'incompatible',
          text: parsed.reason,
        })
        return
      }

      setMode('dynamic_upi')
      setUpiId(parsed.upiId)
      setMerchantName(parsed.merchantName || merchantName || restaurantName)
      setMerchantCode(parsed.merchantCode)
      if (parsed.note) setDefaultNote(parsed.note)
      setConfirmed(false)
      setDecodeStatus({
        kind: 'ok',
        text: `Decoded locally in your browser: ${parsed.upiId}. Review & confirm the details below before saving.`,
      })
    } catch {
      setDecodeStatus({
        kind: 'error',
        text: 'Could not inspect this image. Please upload a PNG, JPG, or WebP screenshot of your UPI QR.',
      })
    } finally {
      setScanning(false)
    }
  }

  async function uploadFallbackImage() {
    if (!pendingFallbackFile) return
    setUploadingFallback(true)
    setSaveMsg(null)
    try {
      const form = new FormData()
      form.append('file', pendingFallbackFile)
      form.append('folder', 'payments')
      const res = await fetch('/api/uploads', { method: 'POST', body: form })
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string; error?: string }
      if (!res.ok || !data.url) {
        setSaveMsg({ ok: false, text: data.error ?? 'Could not upload fallback QR image.' })
        return
      }
      setFallbackQrUrl(data.url)
      setMode('fallback_qr')
      setPendingFallbackFile(null)
      setSaveMsg({ ok: true, text: 'Fallback QR uploaded. Confirm merchant details and click Save.' })
    } catch {
      setSaveMsg({ ok: false, text: 'Network error while uploading QR.' })
    } finally {
      setUploadingFallback(false)
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setSaveMsg(null)
    try {
      const res = await fetch('/api/payments/config', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          enabled,
          provider: 'upi_qr',
          mode,
          upiId: mode === 'dynamic_upi' ? upiId.trim() : undefined,
          merchantName: merchantName.trim(),
          merchantCode: merchantCode.trim() || undefined,
          fallbackQrUrl: fallbackQrUrl.trim() || undefined,
          defaultNote: defaultNote.trim() || undefined,
          autoShowOnBillAttend,
          showUpiAppLinks,
          confirmMerchantDetails: confirmed,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        config?: PaymentConfig
        error?: string
      }
      if (!res.ok || !data.ok || !data.config) {
        setSaveMsg({ ok: false, text: data.error ?? 'Could not save payment settings.' })
        return
      }
      setConfig(data.config)
      setSaveMsg({
        ok: true,
        text: data.config.enabled
          ? 'UPI payment configuration saved and live on table QRs.'
          : 'Payment settings saved (disabled for table QRs).',
      })
    } catch {
      setSaveMsg({ ok: false, text: 'Network error while saving.' })
    } finally {
      setSaving(false)
    }
  }

  const previewUri =
    mode === 'dynamic_upi' && upiId.includes('@')
      ? buildUpiPayUri({
          upiId,
          merchantName: merchantName || restaurantName,
          merchantCode,
          amountInr: testAmount > 0 ? testAmount : null,
          note: defaultNote || 'Dine-in Bill',
        })
      : ''

  return (
    <div className="grid gap-6">
      {/* ACTIVE: Direct UPI Merchant QR Integration */}
      <form onSubmit={handleSave} className="dg-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-red/[0.08] text-red">
              <QrCode className="size-5" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[16px] font-semibold text-ink">UPI Merchant QR</h2>
                <span className="rounded-md border border-[#b9dfc1] bg-[#edf7ef] px-2 py-0.5 text-[10.5px] font-semibold text-[#1f6a32]">
                  {config.enabled ? 'Active' : 'Ready to set up'} · Zero commission
                </span>
              </div>
              <p className="mt-0.5 text-[12.5px] text-muted">
                Decoded privately inside your browser using jsQR — your original QR image is never processed on our server.
              </p>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-paper px-3 py-1.5 text-[12.5px] font-semibold text-ink">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="size-4 accent-[#1f6a32]"
            />
            Show on table QR
          </label>
        </div>

        <div className="grid gap-6 p-5 lg:grid-cols-[1.25fr_0.75fr]">
          {/* Left: Upload + Merchant Details */}
          <div className="grid gap-4">
            {/* Upload / Drop Box */}
            <div className="rounded-xl border border-dashed border-line bg-paper p-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => void handleFileSelected(e.target.files?.[0] ?? null)}
              />
              <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <p className="text-[13px] font-semibold text-ink">
                    Upload your existing UPI merchant QR
                  </p>
                  <p className="mt-0.5 text-[12px] text-muted">
                    Works with PhonePe, Google Pay, Paytm, BharatPe, BHIM &amp; bank QRs (PNG/JPG/WebP).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => fileInputRef.current?.click()}
                  className="dg-btn dg-btn-outline dg-btn-sm shrink-0 bg-white"
                >
                  <Upload className="size-3.5" aria-hidden="true" />
                  {scanning ? 'Decoding…' : 'Choose QR image'}
                </button>
              </div>

              {decodeStatus.kind !== 'idle' ? (
                <div
                  className={cn(
                    'mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-[12px]',
                    decodeStatus.kind === 'ok'
                      ? 'border-[#b9dfc1] bg-[#edf7ef] text-[#1f6a32]'
                      : decodeStatus.kind === 'incompatible'
                        ? 'border-[#e6d6c3] bg-[#fbf7f2] text-[#7a4b1f]'
                        : 'border-[#e8cdd0] bg-[#fbf3f4] text-[#7a1620]',
                  )}
                >
                  {decodeStatus.kind === 'ok' ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  )}
                  <div className="grid gap-1.5">
                    <span>{decodeStatus.text}</span>
                    {pendingFallbackFile ? (
                      <button
                        type="button"
                        disabled={uploadingFallback}
                        onClick={() => void uploadFallbackImage()}
                        className="w-fit rounded-md border border-current bg-white px-2.5 py-1 text-[11.5px] font-semibold text-ink hover:opacity-90"
                      >
                        {uploadingFallback ? 'Uploading…' : 'Save original QR as fallback'}
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Extracted & Editable Merchant Details */}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1">
                <span className="text-[12px] font-semibold text-ink">
                  UPI ID (VPA) {mode === 'dynamic_upi' ? '*' : ''}
                </span>
                <input
                  value={upiId}
                  onChange={(e) => {
                    setUpiId(e.target.value.trim())
                    setMode('dynamic_upi')
                    setConfirmed(false)
                  }}
                  placeholder="yourrestaurant@okaxis"
                  className="dg-input text-[13.5px]"
                />
              </label>

              <label className="grid gap-1">
                <span className="text-[12px] font-semibold text-ink">Merchant display name *</span>
                <input
                  value={merchantName}
                  onChange={(e) => {
                    setMerchantName(e.target.value)
                    setConfirmed(false)
                  }}
                  placeholder={restaurantName}
                  className="dg-input text-[13.5px]"
                />
              </label>

              <label className="grid gap-1">
                <span className="text-[12px] font-semibold text-ink">Default payment note</span>
                <input
                  value={defaultNote}
                  onChange={(e) => setDefaultNote(e.target.value)}
                  placeholder="Dine-in Bill"
                  maxLength={60}
                  className="dg-input text-[13.5px]"
                />
              </label>

              <label className="grid gap-1">
                <span className="text-[12px] font-semibold text-ink">Merchant code (optional)</span>
                <input
                  value={merchantCode}
                  onChange={(e) => setMerchantCode(e.target.value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12))}
                  placeholder="Auto-filled from QR"
                  className="dg-input text-[13.5px] tabular-nums"
                />
              </label>
            </div>

            {/* Mode & Behavior Toggles */}
            <div className="grid gap-2 rounded-xl border border-line bg-paper p-3.5 text-[12.5px]">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={autoShowOnBillAttend}
                  onChange={(e) => setAutoShowOnBillAttend(e.target.checked)}
                  className="mt-0.5 size-4 accent-[#1f6a32]"
                />
                <span>
                  <strong className="text-ink">Auto-switch table QR to Payment screen</strong>
                  <span className="block text-[11.5px] text-muted">
                    When a waiter marks a guest&apos;s bill request as attended, the table QR immediately shows the bill &amp; UPI QR.
                  </span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={showUpiAppLinks}
                  onChange={(e) => setShowUpiAppLinks(e.target.checked)}
                  className="mt-0.5 size-4 accent-[#1f6a32]"
                />
                <span>
                  <strong className="text-ink">Show one-tap UPI payment link</strong>
                  <span className="block text-[11.5px] text-muted">
                    Lets diners on mobile open GPay, PhonePe, Paytm, or BHIM with the exact amount pre-filled.
                  </span>
                </span>
              </label>
            </div>

            {/* Mandatory Verification Checkbox */}
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-white p-3.5 text-[12.5px]">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 size-4 accent-[#1f6a32]"
              />
              <span className="text-ink">
                <ShieldCheck className="mr-1 inline size-3.5 text-[#1f6a32]" />
                I confirm that <strong>{mode === 'dynamic_upi' ? upiId || 'this UPI ID' : 'the uploaded fallback QR'}</strong> belongs to <strong>{merchantName || restaurantName}</strong>.
              </span>
            </label>

            {saveMsg ? (
              <p
                role="status"
                className={cn(
                  'rounded-lg border px-3 py-2 text-[12.5px] font-medium',
                  saveMsg.ok
                    ? 'border-[#b9dfc1] bg-[#edf7ef] text-[#1f6a32]'
                    : 'border-[#e8cdd0] bg-[#fbf3f4] text-[#7a1620]',
                )}
              >
                {saveMsg.text}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <button type="submit" disabled={saving} className="dg-btn dg-btn-primary dg-btn-sm">
                {saving ? 'Saving…' : 'Save payment settings'}
              </button>
              {config.confirmedAt ? (
                <span className="text-[11.5px] text-muted">
                  Confirmed by {config.confirmedBy || 'staff'}
                </span>
              ) : null}
            </div>
          </div>

          {/* Right: Live Amount-Specific Preview QR */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-line bg-paper p-5 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Live guest payment preview
            </p>

            {mode === 'dynamic_upi' && upiId.includes('@') ? (
              <>
                <div
                  className="dg-keep-light mt-3 w-full max-w-[200px] rounded-2xl border border-neutral-200 bg-white p-3 shadow-xs"
                  style={{ backgroundColor: '#ffffff', color: '#111111' }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/qr/upi?upiId=${encodeURIComponent(upiId)}&name=${encodeURIComponent(merchantName || restaurantName)}&mc=${encodeURIComponent(merchantCode)}&amount=${encodeURIComponent(String(testAmount || 0))}&note=${encodeURIComponent(defaultNote || 'Dine-in Bill')}`}
                    alt="Preview dynamic UPI QR"
                    className="aspect-square w-full object-contain"
                  />
                  <p className="mt-1.5 text-[11px] font-semibold text-neutral-800">
                    {merchantName || restaurantName}
                  </p>
                  <p className="text-[10px] text-neutral-500 tabular-nums">
                    Amount: ₹{testAmount || 0}
                  </p>
                </div>

                <div className="mt-3 flex items-center gap-1.5">
                  {[1, 250, 1250].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setTestAmount(amt)}
                      className={cn(
                        'rounded-md border px-2 py-0.5 text-[11px] font-medium tabular-nums',
                        testAmount === amt
                          ? 'border-ink bg-ink text-paper'
                          : 'border-line bg-white text-muted hover:text-ink',
                      )}
                    >
                      ₹{amt}
                    </button>
                  ))}
                </div>

                {previewUri ? (
                  <a
                    href={previewUri}
                    className="mt-3 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-red underline underline-offset-4"
                  >
                    <Smartphone className="size-3.5" />
                    Test UPI app link (₹{testAmount})
                  </a>
                ) : null}
              </>
            ) : fallbackQrUrl ? (
              <div
                className="dg-keep-light mt-3 w-full max-w-[200px] rounded-2xl border border-neutral-200 bg-white p-3"
                style={{ backgroundColor: '#ffffff', color: '#111111' }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={fallbackQrUrl} alt="Uploaded fallback merchant QR" className="aspect-square w-full object-contain" />
                <p className="mt-1.5 text-[10.5px] font-medium text-neutral-600">Static fallback QR</p>
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-line bg-white px-5 py-10 text-[12px] text-muted">
                Upload your UPI merchant QR or enter your UPI ID to preview live amount-specific payment codes.
              </div>
            )}
          </div>
        </div>
      </form>

      {/* Major Indian Payment Providers (Coming Soon) */}
      <section className="grid gap-3">
        <div>
          <h2 className="text-[15.5px] font-semibold text-ink">More Indian payment providers</h2>
          <p className="text-[12.5px] text-muted">
            Direct gateway &amp; POS integrations are on our roadmap for automated bank-verified settlement.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PAYMENT_PROVIDERS.filter((p) => p.status === 'coming_soon').map((provider) => (
            <article key={provider.id} className="dg-card flex flex-col justify-between gap-2.5 p-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-[14px] font-semibold text-ink">{provider.name}</h3>
                  <span className="shrink-0 rounded-md border border-line bg-paper px-2 py-0.5 text-[10px] font-semibold text-muted">
                    Coming soon
                  </span>
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-muted">{provider.summary}</p>
              </div>
              <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted/75">
                {provider.category === 'pos' ? 'In-store POS' : 'Payment gateway'}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
