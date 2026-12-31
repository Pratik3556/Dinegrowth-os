'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { updateBillingDetails } from '@/lib/actions/billing'
import { toast } from '@/components/ui/toast'

export function BillingDetailsForm({
  initial,
}: {
  initial: { billingName: string; billingEmail: string; gstin: string }
}) {
  const router = useRouter()
  const [billingName, setBillingName] = useState(initial.billingName)
  const [billingEmail, setBillingEmail] = useState(initial.billingEmail)
  const [gstin, setGstin] = useState(initial.gstin)
  const [pending, startTransition] = useTransition()

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (billingName.trim().length < 2) return toast.error('Enter the legal name for invoices.')
    if (!/^\S+@\S+\.\S+$/.test(billingEmail)) return toast.error('Enter a valid billing email.')
    if (gstin.trim() && !/^[0-9A-Za-z]{15}$/.test(gstin.trim())) {
      return toast.error('GSTIN should be 15 characters, e.g. 29AABCS1429A1Z5.')
    }
    startTransition(async () => {
      const result = await updateBillingDetails({ billingName, billingEmail, gstin })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(result.message)
      router.refresh()
    })
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Invoice name (legal entity)</span>
          <input className="dg-input" value={billingName} onChange={(e) => setBillingName(e.target.value)} maxLength={120} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Billing email</span>
          <input className="dg-input" type="email" value={billingEmail} onChange={(e) => setBillingEmail(e.target.value)} />
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-[13px] font-semibold">
            GSTIN <span className="font-normal text-muted">(for B2B tax invoices)</span>
          </span>
          <input
            className="dg-input uppercase"
            value={gstin}
            onChange={(e) => setGstin(e.target.value.toUpperCase().slice(0, 15))}
            placeholder="29AABCS1429A1Z5"
          />
        </label>
      </div>
      <div className="flex justify-end">
        <button type="submit" disabled={pending} className="dg-btn dg-btn-primary">
          {pending ? 'Saving…' : 'Save billing details'}
        </button>
      </div>
    </form>
  )
}
