'use client'

import { useState } from 'react'
import { Check, Copy, Eye, Loader2, Monitor, Send, Smartphone } from 'lucide-react'
import { Modal } from '@/components/ui/modal'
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
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop')
  const [copied, setCopied] = useState(false)
  const [sending, setSending] = useState(false)
  const [testTo, setTestTo] = useState(defaultRecipient)
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const filtered =
    category === 'All' ? templates : templates.filter((t) => t.category === category)
  const active = previewId ? templates.find((t) => t.id === previewId) ?? null : null

  function copyHtml(html: string) {
    void navigator.clipboard.writeText(html)
    setCopied(true)
    setTimeout(() => setCopied(false), 1400)
  }

  async function sendTest(templateId: string) {
    setSending(true)
    setStatusMsg(null)
    try {
      const res = await fetch('/api/agency/tools/test-email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ to: testTo, templateId }),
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
    <div className="grid w-full min-w-0 gap-3.5">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[19px] font-semibold leading-tight tracking-tight text-ink">
            Email Templates
          </h1>
          <p className="text-[12px] text-muted">
            {templates.length} templates from <code className="font-mono text-[11px]">lib/email/templates.ts</code> · Logo:{' '}
            <span className="font-medium text-ink">dinegrowth.in/logo.webp</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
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

      {/* Ultra-compact Single-Screen Table */}
      <div className="w-full min-w-0 overflow-hidden rounded-xl border border-line bg-white">
        <div className="w-full overflow-hidden">
          <table className="w-full table-fixed border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-[#faf8f5] text-[10.5px] font-medium text-muted">
                <th className="w-[34%] px-3.5 py-2 sm:w-[24%]">Template</th>
                <th className="hidden w-[16%] px-2.5 py-2 md:table-cell">Category</th>
                <th className="hidden w-[28%] px-2.5 py-2 lg:table-cell">Trigger</th>
                <th className="w-[34%] px-2.5 py-2 sm:w-[20%]">Function</th>
                <th className="w-[32%] px-3.5 py-2 text-right sm:w-[12%]">Preview</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/65 text-[12px]">
              {filtered.map((t) => (
                <tr
                  key={t.id}
                  onClick={() => {
                    setStatusMsg(null)
                    setPreviewId(t.id)
                  }}
                  className="h-10 cursor-pointer bg-white transition-colors hover:bg-paper/45"
                >
                  <td className="truncate px-3.5 py-1.5 font-medium text-ink" title={t.name}>
                    {t.name}
                  </td>
                  <td className="hidden truncate px-2.5 py-1.5 text-[11.5px] text-muted md:table-cell">
                    {t.category}
                  </td>
                  <td className="hidden truncate px-2.5 py-1.5 text-[11.5px] text-muted lg:table-cell" title={t.trigger}>
                    {t.trigger}
                  </td>
                  <td className="truncate px-2.5 py-1.5 font-mono text-[10.5px] text-muted" title={t.sourceFile}>
                    {t.sourceFile}
                  </td>
                  <td
                    className="px-3.5 py-1.5 text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setStatusMsg(null)
                        setPreviewId(t.id)
                      }}
                      className="inline-flex h-6.5 items-center gap-1 rounded-md border border-line bg-white px-2 text-[11px] font-medium text-ink transition-colors hover:border-ink/35"
                    >
                      <Eye className="size-3 text-muted" aria-hidden="true" />
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Centered Preview Modal */}
      {active ? (
        <Modal
          eyebrow={`${active.category} · ${active.sourceFile}`}
          title={active.name}
          subtitle={`Subject: ${active.subject}`}
          onClose={() => setPreviewId(null)}
          widthClass="max-w-3xl"
        >
          <div className="grid gap-3">
            {/* Compact Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-[#faf8f5] px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="email"
                  value={testTo}
                  onChange={(e) => setTestTo(e.target.value)}
                  placeholder="recipient@example.com"
                  className="h-7.5 w-52 max-w-full rounded-md border border-line bg-white px-2.5 text-[12px] text-ink outline-none focus:border-ink/40"
                />
                <button
                  type="button"
                  disabled={sending || !testTo.includes('@')}
                  onClick={() => sendTest(active.id)}
                  className="inline-flex h-7.5 items-center gap-1.5 rounded-md px-3 text-[11.5px] font-medium text-white disabled:opacity-50"
                  style={{ backgroundColor: primaryColor }}
                >
                  {sending ? <Loader2 className="size-3 animate-spin" /> : <Send className="size-3" />}
                  {sending ? 'Sending…' : 'Send test'}
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="flex items-center rounded-md border border-line bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setDevice('desktop')}
                    title="Desktop"
                    className={cn(
                      'rounded p-1',
                      device === 'desktop' ? 'bg-paper text-ink' : 'text-muted',
                    )}
                  >
                    <Monitor className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDevice('mobile')}
                    title="Mobile"
                    className={cn(
                      'rounded p-1',
                      device === 'mobile' ? 'bg-paper text-ink' : 'text-muted',
                    )}
                  >
                    <Smartphone className="size-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => copyHtml(active.html)}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-white px-2 text-[11.5px] font-medium text-ink hover:border-ink/30"
                >
                  {copied ? <Check className="size-3 text-[#1f6a32]" /> : <Copy className="size-3" />}
                  {copied ? 'Copied' : 'HTML'}
                </button>
              </div>
            </div>

            {statusMsg ? (
              <p
                className={cn(
                  'rounded-lg border px-3 py-1.5 text-[12px] font-medium',
                  statusMsg.kind === 'ok'
                    ? 'border-[#b9dfc1] bg-[#edf7ef] text-[#1f6a32]'
                    : 'border-red/25 bg-red/[0.06] text-red',
                )}
              >
                {statusMsg.text}
              </p>
            ) : null}

            <div className="flex justify-center overflow-auto rounded-lg border border-line bg-[#f0ece6] p-3">
              <iframe
                key={`${active.id}-${device}`}
                title={`Preview: ${active.name}`}
                sandbox=""
                srcDoc={active.html}
                className={cn(
                  'h-[460px] rounded-lg border border-line bg-white shadow-sm transition-all duration-200',
                  device === 'mobile' ? 'w-[375px] max-w-full' : 'w-full',
                )}
              />
            </div>

            <p className="text-[11.5px] text-muted">
              <strong className="text-ink">Trigger:</strong> {active.trigger} ·{' '}
              <strong className="text-ink">Recipient:</strong> {active.recipient}
            </p>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
