'use client'

import { useState } from 'react'
import { Check, Copy, Loader2, Monitor, Send, Smartphone } from 'lucide-react'
import type { CodeEmailTemplate } from '@/lib/agency/email-catalog'
import { cn } from '@/lib/utils'

const CATEGORIES = [
  'All',
  'Auth & Security',
  'Agency & Team',
  'Bookings & Guests',
  'Reports & Exports',
] as const

export function EmailTemplatesViewer({
  templates,
  defaultRecipient,
  primaryColor,
}: {
  templates: CodeEmailTemplate[]
  defaultRecipient: string
  primaryColor: string
}) {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All')
  const [selectedId, setSelectedId] = useState(templates[0]?.id ?? '')
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop')
  const [copied, setCopied] = useState(false)
  const [sending, setSending] = useState(false)
  const [testTo, setTestTo] = useState(defaultRecipient)
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const filtered =
    category === 'All' ? templates : templates.filter((t) => t.category === category)
  const active = templates.find((t) => t.id === selectedId) ?? filtered[0] ?? templates[0]!

  function copyHtml() {
    void navigator.clipboard.writeText(active.html)
    setCopied(true)
    setTimeout(() => setCopied(false), 1400)
  }

  async function sendTest() {
    setSending(true)
    setStatusMsg(null)
    try {
      const res = await fetch('/api/agency/tools/test-email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ to: testTo, templateId: active.id }),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string; status?: string }
      if (!res.ok || !json.ok) {
        setStatusMsg({ kind: 'err', text: json.error ?? 'Failed to send test email.' })
        return
      }
      setStatusMsg({ kind: 'ok', text: `Test email (${json.status}) sent to ${testTo}.` })
    } catch {
      setStatusMsg({ kind: 'err', text: 'Network error while sending test.' })
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-3 lg:h-full">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[19px] font-semibold leading-tight tracking-tight text-ink">
            Email Templates
          </h1>
          <p className="text-[12.5px] text-muted">
            {templates.length} templates loaded live from the codebase — zero database storage.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setCategory(c)
                const first = c === 'All' ? templates[0] : templates.find((t) => t.category === c)
                if (first) setSelectedId(first.id)
              }}
              className={cn(
                'rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors',
                category === c ? 'bg-ink text-white' : 'text-muted hover:bg-white hover:text-ink',
              )}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[270px_minmax(0,1fr)]">
        {/* Left List */}
        <div className="no-scrollbar min-h-0 overflow-y-auto rounded-xl border border-line bg-white p-1.5">
          {filtered.map((t) => {
            const isSelected = t.id === active.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSelectedId(t.id)
                  setStatusMsg(null)
                }}
                className={cn(
                  'mb-0.5 flex w-full flex-col rounded-lg px-3 py-2 text-left transition-colors',
                  isSelected ? 'bg-paper' : 'hover:bg-paper/55',
                )}
              >
                <span className="truncate text-[12.5px] font-semibold text-ink">{t.name}</span>
                <span className="truncate font-mono text-[10.5px] text-muted">{t.kind}</span>
              </button>
            )
          })}
        </div>

        {/* Right Live Preview */}
        <div className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-white">
          <div className="flex shrink-0 flex-wrap items-start justify-between gap-2 border-b border-line px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-[14px] font-semibold text-ink">{active.name}</h2>
                <span className="rounded bg-paper px-1.5 py-0.5 font-mono text-[10px] text-muted">
                  {active.sourceFile}
                </span>
              </div>
              <p className="mt-0.5 text-[11.5px] text-muted">
                <span className="font-medium text-ink">Subject:</span> {active.subject}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                <span className="font-medium text-ink">Trigger:</span> {active.trigger} ·{' '}
                <span className="font-medium text-ink">To:</span> {active.recipient}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <div className="flex items-center rounded-md border border-line bg-paper/60 p-0.5">
                <button
                  type="button"
                  onClick={() => setDevice('desktop')}
                  title="Desktop preview"
                  className={cn(
                    'rounded p-1',
                    device === 'desktop' ? 'bg-white text-ink shadow-xs' : 'text-muted',
                  )}
                >
                  <Monitor className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDevice('mobile')}
                  title="Mobile preview"
                  className={cn(
                    'rounded p-1',
                    device === 'mobile' ? 'bg-white text-ink shadow-xs' : 'text-muted',
                  )}
                >
                  <Smartphone className="size-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={copyHtml}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-white px-2 text-[11.5px] font-medium text-ink hover:border-ink/30"
              >
                {copied ? <Check className="size-3 text-[#1f6a32]" /> : <Copy className="size-3" />}
                {copied ? 'Copied' : 'HTML'}
              </button>
            </div>
          </div>

          {/* Send test bar */}
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line bg-[#faf8f5] px-4 py-2">
            <input
              type="email"
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              placeholder="recipient@example.com"
              className="h-7.5 w-60 max-w-full rounded-md border border-line bg-white px-2.5 text-[12px] text-ink outline-none focus:border-ink/40"
            />
            <button
              type="button"
              disabled={sending || !testTo.includes('@')}
              onClick={sendTest}
              className="inline-flex h-7.5 items-center gap-1.5 rounded-md px-3 text-[11.5px] font-medium text-white disabled:opacity-50"
              style={{ backgroundColor: primaryColor }}
            >
              {sending ? (
                <Loader2 className="size-3 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="size-3" aria-hidden="true" />
              )}
              {sending ? 'Sending…' : 'Send test'}
            </button>
            {statusMsg ? (
              <span
                className={cn(
                  'text-[11.5px] font-medium',
                  statusMsg.kind === 'ok' ? 'text-[#1f6a32]' : 'text-red',
                )}
              >
                {statusMsg.text}
              </span>
            ) : null}
          </div>

          {/* Sandboxed HTML preview */}
          <div className="flex min-h-[380px] flex-1 justify-center overflow-auto bg-[#f0ece6] p-3">
            <iframe
              key={active.id}
              title={`Preview: ${active.name}`}
              sandbox=""
              srcDoc={active.html}
              className={cn(
                'h-full min-h-[360px] rounded-lg border border-line bg-white shadow-sm transition-all duration-200',
                device === 'mobile' ? 'w-[375px] max-w-full' : 'w-full',
              )}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
