'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check, X } from 'lucide-react'
import { DatePicker } from '@/components/ui/date-picker'
import { SelectMenu } from '@/components/ui/select-menu'
import { CopyButton } from '@/components/dashboard/copy-button'
import { createVoucher, redeemVoucher } from '@/lib/actions/vouchers'
import { formatPhoneDisplay } from '@/lib/phone'

export function VoucherDesk({ canManage }: { canManage: boolean }) {
  const router = useRouter()
  const [code, setCode] = useState('')
  const [pending, startTransition] = useTransition()
  const [result, setResult] = useState<
    | { ok: true; title: string; description: string | null; guestName: string | null; guestPhone: string | null; code: string }
    | { ok: false; error: string }
    | null
  >(null)

  function redeem(event: React.FormEvent) {
    event.preventDefault()
    setResult(null)
    if (!code.trim()) {
      setResult({ ok: false, error: 'Type the voucher code printed on the guest’s message.' })
      return
    }
    startTransition(async () => {
      const response = await redeemVoucher(code)
      if (!response.ok) {
        setResult({ ok: false, error: response.error })
        return
      }
      setResult({ ok: true, ...response.voucher })
      setCode('')
      router.refresh()
    })
  }

  return (
    <section className="dg-card p-5 sm:p-6">
      <p className="eyebrow mb-3">Host desk · 1-tap verify</p>
      <h2 className="text-[24px] leading-tight">Verify &amp; redeem a voucher</h2>
      <p className="mt-1.5 text-[14px] text-muted">
        Type the code the guest shows you (for example DG-492K). Codes are single-use and burn the moment
        you confirm.
      </p>

      <form onSubmit={redeem} className="mt-4 flex flex-col gap-2 sm:flex-row">
        <label className="flex-1">
          <span className="sr-only">Voucher code</span>
          <input
            className="dg-input text-center text-[22px] font-bold uppercase tracking-[0.16em] sm:text-left"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 8))}
            placeholder="DG-492K"
            autoComplete="off"
            autoCapitalize="characters"
            disabled={!canManage}
          />
        </label>
        <button type="submit" disabled={pending || !canManage} className="dg-btn dg-btn-primary">
          {pending ? 'Checking…' : 'Verify & redeem'}
        </button>
      </form>

      {result ? (
        <div
          role={result.ok ? 'status' : 'alert'}
          className={
            result.ok
              ? 'mt-4 rounded-2xl border border-green-line bg-green p-4'
              : 'mt-4 rounded-2xl border border-pink-line bg-pink p-4'
          }
        >
          {result.ok ? (
            <div className="flex items-start gap-3">
              <Check className="mt-0.5 size-5 shrink-0 text-[#0b7a34]" aria-hidden="true" />
              <div>
                <p className="text-[16px] font-bold leading-tight">
                  {result.code} redeemed — {result.title}
                </p>
                {result.description ? <p className="mt-1 text-[13px] text-ink/80">{result.description}</p> : null}
                <p className="mt-2 text-[13px]">
                  {result.guestName ? `${result.guestName} · ` : ''}
                  {result.guestPhone ? formatPhoneDisplay(result.guestPhone) : 'No guest attached'} —{' '}
                  <strong className="font-semibold">apply the offer on this bill now.</strong>
                </p>
                <p className="mt-1 text-[12px] text-muted">This code can never be redeemed again.</p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3">
              <X className="mt-0.5 size-5 shrink-0 text-red" aria-hidden="true" />
              <p className="text-[14px] font-semibold">{result.error}</p>
            </div>
          )}
        </div>
      ) : null}
      {!canManage ? (
        <p className="mt-3 text-[13px] font-semibold text-red">Your role cannot redeem vouchers.</p>
      ) : null}
    </section>
  )
}

export function VoucherCreator({
  guestOptions,
}: {
  guestOptions: Array<{ value: string; label: string }>
}) {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [expiresAt, setExpiresAt] = useState('')
  const [guestId, setGuestId] = useState('')
  const [error, setError] = useState('')
  const [createdCode, setCreatedCode] = useState('')
  const [pending, startTransition] = useTransition()

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    setCreatedCode('')
    if (title.trim().length < 4) {
      setError('Describe the offer, e.g. “Complimentary dessert on weekday dine-in”.')
      return
    }
    startTransition(async () => {
      const result = await createVoucher({
        title,
        description: description.trim() || undefined,
        expiresAt: expiresAt || undefined,
        guestId: guestId || undefined,
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setCreatedCode(result.code ?? '')
      setTitle('')
      setDescription('')
      setExpiresAt('')
      setGuestId('')
      router.refresh()
    })
  }

  return (
    <section className="dg-card p-5 sm:p-6">
      <p className="eyebrow mb-3">New offer</p>
      <h2 className="text-[24px] leading-tight">Issue a single-use voucher</h2>
      <p className="mt-1.5 text-[14px] text-muted">
        A 6-character code your guest can show on WhatsApp or at the door. No POS integration needed.
      </p>

      <form onSubmit={submit} noValidate className="mt-4 grid gap-3.5">
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Offer title</span>
          <input
            className="dg-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Complimentary dessert on weekday dine-in"
            maxLength={80}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">
            Terms <span className="font-normal text-muted">(optional)</span>
          </span>
          <input
            className="dg-input"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="One dessert per table, Mon–Thu, dine-in only."
            maxLength={240}
          />
        </label>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <span className="mb-1.5 block text-[13px] font-semibold">
              Expires <span className="font-normal text-muted">(optional)</span>
            </span>
            <DatePicker value={expiresAt} onChange={setExpiresAt} placeholder="No expiry" />
          </div>
          <SelectMenu
            label="Attach to guest (optional)"
            options={[{ value: '', label: 'Any guest' }, ...guestOptions]}
            defaultValue={guestId}
            onChange={setGuestId}
            placeholder="Any guest"
          />
        </div>

        {error ? (
          <p role="alert" className="rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium">
            {error}
          </p>
        ) : null}
        {createdCode ? (
          <div role="status" className="rounded-2xl border border-green-line bg-green p-4">
            <p className="text-[13px] font-semibold">Voucher created — share this code with your guest:</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <strong className="text-[28px] tracking-[0.12em]">{createdCode}</strong>
              <CopyButton value={createdCode} label="Copy code" />
            </div>
            <p className="mt-1.5 text-[12px] text-muted">
              They can show this on WhatsApp. The host desk redeems it with one tap.
            </p>
          </div>
        ) : null}

        <div className="flex justify-end">
          <button type="submit" disabled={pending} className="dg-btn dg-btn-primary">
            {pending ? 'Creating…' : 'Generate voucher code'}
          </button>
        </div>
      </form>
    </section>
  )
}
