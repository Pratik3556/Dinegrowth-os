'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { Modal } from '@/components/ui/modal'
import { ActionButton } from '@/components/dashboard/action-button'
import {
  deleteWhatsappRule,
  saveWhatsappRule,
  sendTestWhatsapp,
  toggleWhatsappRule,
} from '@/lib/actions/automation'

export type RuleRow = {
  id: string
  keyword: string
  response: string
  isActive: boolean
  hitCount: number
}

const PRESETS: Array<{ keyword: string; response: string; hint: string }> = [
  {
    keyword: 'location',
    hint: 'Share the map pin',
    response:
      'We are at 12th Main, Indiranagar, Bengaluru 560038. Map pin: https://maps.google.com/?q=Your+Restaurant',
  },
  {
    keyword: 'timings',
    hint: 'Open hours',
    response: 'We serve lunch 12:00–3:00 PM and dinner 7:00–11:00 PM, all days.',
  },
  {
    keyword: 'menu',
    hint: 'Link to the live menu',
    response: 'Here is our live menu with prices in ₹: https://app.dinegrowth.in/r/your-restaurant',
  },
  {
    keyword: 'book',
    hint: 'Table booking link',
    response: 'Book a table in 20 seconds here: https://app.dinegrowth.in/r/your-restaurant?book=1',
  },
  {
    keyword: 'jain',
    hint: 'Jain food availability',
    response:
      'Yes — our veg starters, breads and dal are prepared Jain-style on request (no onion, garlic or root vegetables). Mention it when you book.',
  },
  {
    keyword: 'pure veg',
    hint: 'Pure veg / kitchen setup',
    response:
      'We are not a pure-veg kitchen, but we have separate prep stations and a dedicated tandoor section. Every dish is marked Veg, Non-veg, Egg or Jain on our menu.',
  },
]

function RuleDialog({ rule, onClose }: { rule?: RuleRow; onClose: () => void }) {
  const router = useRouter()
  const [keyword, setKeyword] = useState(rule?.keyword ?? '')
  const [response, setResponse] = useState(rule?.response ?? '')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    if (keyword.trim().length < 1) return setError('Enter the word guests will type, e.g. “timings”.')
    if (response.trim().length < 5) return setError('Write the reply guests should receive.')
    startTransition(async () => {
      const result = await saveWhatsappRule({ id: rule?.id, keyword, response })
      if (!result.ok) {
        setError(result.error)
        return
      }
      router.refresh()
      onClose()
    })
  }

  return (
    <Modal
      title={rule ? 'Edit auto-reply' : 'New WhatsApp auto-reply'}
      subtitle="When an inbound message contains the keyword, guests get this reply within seconds."
      onClose={onClose}
    >
      <form onSubmit={submit} noValidate className="grid gap-4">
        {!rule ? (
          <div>
            <p className="mb-2 text-[13px] font-semibold">Start from a common question</p>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((preset) => (
                <button
                  key={preset.keyword}
                  type="button"
                  onClick={() => {
                    setKeyword(preset.keyword)
                    setResponse(preset.response)
                  }}
                  className="rounded-full border border-line bg-white px-3 py-1.5 text-[12px] font-semibold hover:border-rose"
                  title={preset.hint}
                >
                  {preset.keyword}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Keyword</span>
          <input
            className="dg-input"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value.toLowerCase())}
            placeholder="e.g. timings"
            maxLength={40}
            autoFocus
          />
          <span className="mt-1.5 block text-[12px] text-muted">
            Matches any message that contains this word — “what are your timings?” works.
          </span>
        </label>

        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Reply</span>
          <textarea
            className="dg-input min-h-32 resize-y"
            value={response}
            onChange={(e) => setResponse(e.target.value)}
            maxLength={900}
            placeholder="Write a warm, short reply with your map pin or booking link…"
          />
          <span className="mt-1 block text-right text-[12px] text-muted">{response.length}/900</span>
        </label>

        {error ? (
          <p role="alert" className="rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="dg-btn dg-btn-outline">
            Cancel
          </button>
          <button type="submit" disabled={pending} className="dg-btn dg-btn-primary">
            {pending ? 'Saving…' : rule ? 'Save auto-reply' : 'Add auto-reply'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function RulesManager({
  rules,
  canWrite,
  canTest = false,
  defaultTestPhone = '',
}: {
  rules: RuleRow[]
  canWrite: boolean
  canTest?: boolean
  defaultTestPhone?: string
}) {
  const [dialog, setDialog] = useState<{ rule?: RuleRow } | null>(null)
  const [testPhone, setTestPhone] = useState(defaultTestPhone.replace(/^\+?91/, ''))
  const [testState, setTestState] = useState<{ ok: boolean; message: string } | null>(null)
  const [testing, startTest] = useTransition()

  function sendTest() {
    setTestState(null)
    startTest(async () => {
      const result = await sendTestWhatsapp(testPhone)
      if (!result.ok) {
        setTestState({ ok: false, message: result.error })
        return
      }
      setTestState({
        ok: true,
        message:
          result.status === 'dry_run'
            ? 'ZACX_API_KEY / ZACX_WABA_NUMBER not configured yet — message was logged only.'
            : `Sent via Zacx WhatsApp!${result.messageId ? ` ID: ${result.messageId}` : ''}${result.chatWindow === 'active' ? ' · 24h window active' : ''}`,
      })
    })
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[22px] leading-tight">Test Zacx &amp; FAQ auto-responders</h2>
          <p className="mt-1 text-[13px] text-muted">
            Send a live free-form test message to any number with an active 24h chat window on Zacx.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canTest ? (
            <>
              <input
                type="tel"
                inputMode="tel"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="10-digit WhatsApp no."
                className="dg-input w-44 py-1.5 font-mono text-[13px]"
                aria-label="Test WhatsApp phone number"
              />
              <button
                type="button"
                onClick={sendTest}
                disabled={testing}
                className="dg-btn dg-btn-outline dg-btn-sm"
              >
                {testing ? 'Sending…' : 'Send test WhatsApp'}
              </button>
            </>
          ) : null}
          {canWrite ? (
            <button type="button" onClick={() => setDialog({})} className="dg-btn dg-btn-primary dg-btn-sm">
              <Plus className="size-4" aria-hidden="true" /> Add auto-reply
            </button>
          ) : null}
        </div>
      </div>

      {testState ? (
        <p
          role="status"
          className={
            testState.ok
              ? 'rounded-xl border border-green-line bg-green px-3.5 py-2.5 text-[13px] font-semibold'
              : 'rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-semibold'
          }
        >
          {testState.message}
        </p>
      ) : null}

      {rules.length === 0 ? (
        <div className="dg-card p-6 text-center">
          <h3 className="text-[19px]">No auto-replies yet</h3>
          <p className="mx-auto mt-1.5 max-w-md text-[13px] text-muted">
            Start with the five questions guests ask most: location, timings, menu, booking and Jain food.
          </p>
          {canWrite ? (
            <button type="button" onClick={() => setDialog({})} className="dg-btn dg-btn-primary dg-btn-sm mt-4">
              Add your first auto-reply
            </button>
          ) : null}
        </div>
      ) : (
        <ul className="grid gap-3">
          {rules.map((rule) => (
            <li key={rule.id} className={rule.isActive ? 'dg-card p-4 sm:p-5' : 'dg-card p-4 opacity-70 sm:p-5'}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="rounded-lg bg-ink px-2.5 py-1 text-[12px] font-bold text-paper">
                      “{rule.keyword}”
                    </code>
                    {rule.isActive ? (
                      <span className="dg-chip border-green-line bg-green">Active</span>
                    ) : (
                      <span className="dg-chip border-line bg-paper text-muted">Paused</span>
                    )}
                    <span className="text-[12px] text-muted">
                      {rule.hitCount} {rule.hitCount === 1 ? 'reply' : 'replies'} sent
                    </span>
                  </div>
                  <p className="mt-2 max-w-2xl whitespace-pre-line text-[14px] leading-relaxed">{rule.response}</p>
                </div>
                {canWrite ? (
                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    <ActionButton
                      action={toggleWhatsappRule.bind(null, rule.id)}
                      label={rule.isActive ? 'Pause' : 'Activate'}
                      pendingLabel="…"
                      ariaLabel={rule.isActive ? `Pause ${rule.keyword} auto-reply` : `Activate ${rule.keyword} auto-reply`}
                      className="dg-btn dg-btn-outline dg-btn-sm"
                    />
                    <button type="button" onClick={() => setDialog({ rule })} className="dg-btn dg-btn-outline dg-btn-sm">
                      Edit
                    </button>
                    <ActionButton
                      action={deleteWhatsappRule.bind(null, rule.id)}
                      label="Delete"
                      pendingLabel="…"
                      confirmText={`Delete the “${rule.keyword}” auto-reply?`}
                      className="rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-muted hover:border-red hover:text-red"
                    />
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      {dialog ? <RuleDialog rule={dialog.rule} onClose={() => setDialog(null)} /> : null}
    </div>
  )
}
