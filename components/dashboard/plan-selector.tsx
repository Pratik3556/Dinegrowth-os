'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { changePlan } from '@/lib/actions/billing'
import { formatInr } from '@/lib/format'
import type { PlanKey } from '@/lib/billing'

type PlanView = {
  key: PlanKey
  name: string
  priceInr: number
  cadence: string
  tagline: string
  features: string[]
  recommended?: boolean
}

export function PlanSelector({
  plans,
  currentPlan,
  status,
  razorpayLive,
}: {
  plans: PlanView[]
  currentPlan: PlanKey
  status: string
  razorpayLive: boolean
}) {
  const router = useRouter()
  const [pendingKey, setPendingKey] = useState<PlanKey | null>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [, startTransition] = useTransition()

  function pick(planKey: PlanKey) {
    setMessage(null)
    setPendingKey(planKey)
    startTransition(async () => {
      const result = await changePlan({ plan: planKey })
      setPendingKey(null)
      if (!result.ok) {
        setMessage({ ok: false, text: result.error })
        return
      }
      setMessage({ ok: true, text: result.message })
      if (result.checkoutUrl) {
        window.location.assign(result.checkoutUrl)
        return
      }
      router.refresh()
    })
  }

  return (
    <div className="grid gap-4">
      {message ? (
        <p
          role="status"
          className={
            message.ok
              ? 'rounded-xl border border-green-line bg-green px-3.5 py-2.5 text-[13px] font-semibold'
              : 'rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-semibold'
          }
        >
          {message.text}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        {plans.map((plan) => {
          const isCurrent = plan.key === currentPlan
          const featured = plan.recommended && !isCurrent
          return (
            <article
              key={plan.key}
              className={
                isCurrent
                  ? 'flex flex-col rounded-[19px] border-2 border-red bg-white p-6'
                  : featured
                    ? 'flex flex-col rounded-[19px] bg-ink p-6 text-paper'
                    : 'dg-card flex flex-col p-6'
              }
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className={`text-[21px] leading-tight ${featured ? 'text-white' : ''}`}>{plan.name}</h3>
                {isCurrent ? (
                  <span className="shrink-0 rounded-full bg-red px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.055em] text-white">
                    Current
                  </span>
                ) : plan.recommended ? (
                  <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.055em] text-soft">
                    Most chosen
                  </span>
                ) : null}
              </div>
              <p className={`mt-1.5 text-[13px] leading-relaxed ${featured ? 'text-soft' : 'text-muted'}`}>
                {plan.tagline}
              </p>
              <p className="mt-4 flex items-end gap-1.5">
                <span className={`text-[34px] font-bold leading-none tracking-[-0.05em] ${featured ? 'text-white' : ''}`}>
                  {formatInr(plan.priceInr)}
                </span>
                <span className={`pb-0.5 text-[12px] ${featured ? 'text-soft' : 'text-muted'}`}>{plan.cadence}</span>
              </p>
              <ul className="mt-4 flex-1 space-y-2">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex gap-2 text-[13px] leading-snug">
                    <svg aria-hidden="true" viewBox="0 0 16 16" className={`mt-0.5 size-3.5 shrink-0 ${featured ? 'text-soft' : 'text-red'}`}>
                      <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <span className={featured ? 'text-white/90' : ''}>{feature}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                disabled={isCurrent || pendingKey !== null}
                onClick={() => pick(plan.key)}
                className={
                  isCurrent
                    ? 'dg-btn dg-btn-outline mt-5 w-full cursor-default opacity-60'
                    : featured
                      ? 'dg-btn mt-5 w-full bg-white text-ink hover:bg-soft'
                      : 'dg-btn dg-btn-primary mt-5 w-full'
                }
              >
                {isCurrent
                  ? status === 'trialing'
                    ? 'Current plan · on trial'
                    : 'Current plan'
                  : pendingKey === plan.key
                    ? razorpayLive
                      ? 'Opening Razorpay…'
                      : 'Saving…'
                    : razorpayLive
                      ? `Pay ${formatInr(plan.priceInr)} & switch`
                      : `Switch to ${plan.name}`}
              </button>
            </article>
          )
        })}
      </div>
    </div>
  )
}
