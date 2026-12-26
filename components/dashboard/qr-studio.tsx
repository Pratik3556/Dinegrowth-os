'use client'

import { useMemo, useState } from 'react'
import { Download, FolderArchive, Mail, QrCode } from 'lucide-react'
import { CopyButton } from '@/components/dashboard/copy-button'
import { POSTER_TEMPLATES, type PosterTemplate } from '@/lib/poster-meta'
import { cn } from '@/lib/utils'

export type StudioLink = {
  id: string
  code: string
  label: string
  channelLabel: string
}

function previewLabels(mode: 'range' | 'list', prefix: string, start: number, end: number, customList: string): string[] {
  if (mode === 'list') {
    return Array.from(
      new Set(
        customList
          .split(/[\n,;]+/)
          .map((s) => s.trim().slice(0, 24))
          .filter(Boolean),
      ),
    ).slice(0, 100)
  }
  const s = Math.max(1, Math.min(500, Math.floor(start || 1)))
  const e = Math.max(s, Math.min(s + 99, Math.floor(end || s)))
  const out: string[] = []
  for (let i = s; i <= e; i++) out.push(`${prefix}${i}`)
  return out
}

export function QrStudio({ links, appUrl }: { links: StudioLink[]; appUrl: string }) {
  const [tab, setTab] = useState<'single' | 'bulk'>('single')

  // Single link studio
  const defaultCode = useMemo(() => {
    const preferred =
      links.find((l) => l.label.toLowerCase().includes('table tent')) ??
      links.find((l) => l.label.toLowerCase().includes('review')) ??
      links[0]
    return preferred?.code ?? ''
  }, [links])
  const [code, setCode] = useState(defaultCode)
  const [template, setTemplate] = useState<PosterTemplate>('table_tent')

  // Bulk QR state
  const [bulkMode, setBulkMode] = useState<'range' | 'list'>('range')
  const [prefix, setPrefix] = useState('T')
  const [startNum, setStartNum] = useState(1)
  const [endNum, setEndNum] = useState(12)
  const [customList, setCustomList] = useState('A1, A2, A3, Rooftop 1, Rooftop 2')
  const [zone, setZone] = useState('Main Dining')
  const [bulkTemplate, setBulkTemplate] = useState<PosterTemplate>('table_tent')
  const [includePosters, setIncludePosters] = useState(true)
  const [bulkEmail, setBulkEmail] = useState('')
  const [bulkBusy, setBulkBusy] = useState<'zip' | 'email' | null>(null)
  const [bulkMsg, setBulkMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const selected = links.find((l) => l.code === code) ?? links[0]
  const activeTemplate = POSTER_TEMPLATES.find((t) => t.key === template) ?? POSTER_TEMPLATES[0]!
  const shortUrl = selected ? `${appUrl}/go/${selected.code}` : ''
  const tableLabels = useMemo(
    () => previewLabels(bulkMode, prefix, startNum, endNum, customList),
    [bulkMode, prefix, startNum, endNum, customList],
  )

  async function downloadZip() {
    if (tableLabels.length === 0) return
    setBulkMsg(null)
    setBulkBusy('zip')
    try {
      const res = await fetch('/api/qr/bulk', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'download',
          mode: bulkMode,
          prefix,
          start: startNum,
          end: endNum,
          customList,
          zone,
          template: bulkTemplate,
          includePosters,
        }),
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        setBulkMsg({ ok: false, text: err.error ?? 'Could not build ZIP archive.' })
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `dinegrowth-qr-pack-${tableLabels.length}.zip`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      setBulkMsg({ ok: true, text: `Downloaded ZIP for ${tableLabels.length} tables and synced table list.` })
    } catch {
      setBulkMsg({ ok: false, text: 'Network error while generating ZIP.' })
    } finally {
      setBulkBusy(null)
    }
  }

  async function sendBulkEmail() {
    if (!/^\S+@\S+\.\S+$/.test(bulkEmail.trim())) {
      setBulkMsg({ ok: false, text: 'Enter a valid email address first.' })
      return
    }
    setBulkMsg(null)
    setBulkBusy('email')
    try {
      const res = await fetch('/api/qr/bulk', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'email',
          mode: bulkMode,
          prefix,
          start: startNum,
          end: endNum,
          customList,
          zone,
          template: bulkTemplate,
          includePosters,
          email: bulkEmail.trim().toLowerCase(),
        }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string; count?: number; status?: string }
      if (!res.ok || !data.ok) {
        setBulkMsg({ ok: false, text: data.error ?? 'Could not email the QR pack.' })
        return
      }
      setBulkMsg({
        ok: true,
        text:
          data.status === 'dry_run'
            ? `Email delivery is not configured yet — use Download all as ZIP to save QR codes for ${data.count} tables.`
            : `Sent 7-day ZIP download link for ${data.count} tables to ${bulkEmail.trim().toLowerCase()}.`,
      })
    } catch {
      setBulkMsg({ ok: false, text: 'Network error while sending email.' })
    } finally {
      setBulkBusy(null)
    }
  }

  return (
    <div className="grid gap-5">
      {/* Mode switcher */}
      <div className="inline-flex w-fit rounded-full border border-line bg-white p-1">
        <button
          type="button"
          onClick={() => setTab('single')}
          className={cn(
            'inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors',
            tab === 'single' ? 'bg-ink text-white' : 'text-muted hover:text-ink',
          )}
        >
          <QrCode className="size-3.5" aria-hidden="true" />
          Single QR / Poster
        </button>
        <button
          type="button"
          onClick={() => setTab('bulk')}
          className={cn(
            'inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors',
            tab === 'bulk' ? 'bg-ink text-white' : 'text-muted hover:text-ink',
          )}
        >
          <FolderArchive className="size-3.5" aria-hidden="true" />
          Bulk Table QR Generator
        </button>
      </div>

      {tab === 'single' ? (
        links.length === 0 ? (
          <div className="dg-card p-6">
            <h2 className="text-[20px]">Create a tracked link or switch to Bulk Table QRs</h2>
            <p className="mt-2 max-w-2xl text-[14px] text-muted">
              Every single QR is tied to a tracked short link so scans and bookings appear in Analytics.
              Or use <strong>Bulk Table QR Generator</strong> above to instantly build QR codes for all your tables.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[310px_1fr] lg:items-start">
            <section className="dg-card p-5">
              <h2 className="text-[17px] font-semibold">1. Pick a tracked link</h2>
              <p className="mt-1 text-[12.5px] text-muted">
                Scans route via <code className="rounded bg-paper px-1">/go/&lt;code&gt;</code>.
              </p>
              <ul className="mt-4 grid gap-2" role="radiogroup" aria-label="Tracked link">
                {links.map((link) => {
                  const isSelected = selected?.id === link.id
                  return (
                    <li key={link.id}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setCode(link.code)}
                        className={
                          isSelected
                            ? 'w-full rounded-xl border border-red p-3 text-left ring-2 ring-red/10'
                            : 'w-full rounded-xl border border-line p-3 text-left hover:border-ink/35'
                        }
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-[13.5px] font-semibold">{link.label}</span>
                          <span className="dg-chip shrink-0 bg-paper">{link.channelLabel}</span>
                        </span>
                        <span className="mt-1 block font-mono text-[11.5px] text-muted">/go/{link.code}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>

            <section className="dg-card p-5 sm:p-6">
              <h2 className="text-[17px] font-semibold">2. Branded print piece</h2>
              <p className="mt-1 text-[12.5px] text-muted">
                Automatically styled with your active website theme &amp; brand colours.
              </p>
              <div className="mt-3 flex flex-wrap gap-2" role="tablist" aria-label="Print piece">
                {POSTER_TEMPLATES.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={template === item.key}
                    onClick={() => setTemplate(item.key)}
                    className={
                      template === item.key
                        ? 'rounded-full border border-ink bg-ink px-3.5 py-1.5 text-[12.5px] font-semibold text-white'
                        : 'rounded-full border border-line bg-white px-3.5 py-1.5 text-[12.5px] font-semibold hover:border-ink/40'
                    }
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {selected ? (
                <div className="mt-5 grid gap-6 md:grid-cols-[minmax(0,300px)_1fr] md:items-start">
                  <div className="overflow-hidden rounded-2xl border border-line bg-paper p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      key={`${selected.code}-${template}`}
                      src={`/api/qr/${selected.code}/poster?template=${template}`}
                      alt={`${activeTemplate.label} poster for ${selected.label}`}
                      width={activeTemplate.width}
                      height={activeTemplate.height}
                      className="h-auto w-full rounded-xl"
                    />
                  </div>

                  <div>
                    <h3 className="font-display text-[24px] leading-tight">{activeTemplate.label}</h3>
                    <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{activeTemplate.description}</p>
                    <p className="mt-3 rounded-xl border border-line bg-paper px-3.5 py-2.5 text-[12.5px]">
                      <strong className="font-semibold">Print tip:</strong> {activeTemplate.printNote}
                    </p>
                    <div className="mt-5 flex flex-wrap gap-2">
                      <a
                        href={`/api/qr/${selected.code}/poster?template=${template}&download=1`}
                        className="dg-btn dg-btn-primary dg-btn-sm"
                      >
                        Download poster SVG
                      </a>
                      <a
                        href={`/api/qr/${selected.code}?format=png&size=1600&download=1`}
                        className="dg-btn dg-btn-outline dg-btn-sm"
                      >
                        QR PNG · 1600px
                      </a>
                      <a
                        href={`/api/qr/${selected.code}?format=svg&download=1`}
                        className="dg-btn dg-btn-outline dg-btn-sm"
                      >
                        QR SVG
                      </a>
                      <CopyButton value={shortUrl} label="Copy short link" />
                    </div>
                  </div>
                </div>
              ) : null}
            </section>
          </div>
        )
      ) : (
        <div className="grid gap-5 lg:grid-cols-[360px_1fr] lg:items-start">
          {/* Bulk Config */}
          <section className="dg-card grid gap-4 p-5 sm:p-6">
            <div>
              <h2 className="font-display text-[24px] leading-tight">Bulk table QR kit</h2>
              <p className="mt-1 text-[13px] text-muted">
                Generated on the fly in memory — zero storage used. Each QR uses a unique table URL
                (<code className="rounded bg-paper px-1 text-[11.5px]">/r/&lt;slug&gt;/dine-&lt;code&gt;</code>)
                protected by the rotating Table PIN.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBulkMode('range')}
                className={cn(
                  'rounded-lg border px-3 py-2 text-[12.5px] font-semibold',
                  bulkMode === 'range' ? 'border-red bg-red/[0.06] text-red' : 'border-line text-muted',
                )}
              >
                Number range
              </button>
              <button
                type="button"
                onClick={() => setBulkMode('list')}
                className={cn(
                  'rounded-lg border px-3 py-2 text-[12.5px] font-semibold',
                  bulkMode === 'list' ? 'border-red bg-red/[0.06] text-red' : 'border-line text-muted',
                )}
              >
                Custom list
              </button>
            </div>

            {bulkMode === 'range' ? (
              <div className="grid grid-cols-3 gap-2.5">
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-semibold">Prefix</span>
                  <input className="dg-input font-mono text-[13px]" value={prefix} onChange={(e) => setPrefix(e.target.value)} maxLength={12} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-semibold">From</span>
                  <input type="number" min={1} max={500} className="dg-input font-mono text-[13px]" value={startNum} onChange={(e) => setStartNum(Number(e.target.value))} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-semibold">To</span>
                  <input type="number" min={1} max={500} className="dg-input font-mono text-[13px]" value={endNum} onChange={(e) => setEndNum(Number(e.target.value))} />
                </label>
              </div>
            ) : (
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-semibold">Table labels (comma or newline separated)</span>
                <textarea
                  className="dg-input min-h-24 font-mono text-[12.5px]"
                  value={customList}
                  onChange={(e) => setCustomList(e.target.value)}
                />
              </label>
            )}

            <label className="block">
              <span className="mb-1 block text-[11.5px] font-semibold">Zone / section</span>
              <input className="dg-input text-[13.5px]" value={zone} onChange={(e) => setZone(e.target.value)} placeholder="Main Dining, Rooftop, Patio…" />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11.5px] font-semibold">Poster template</span>
              <select
                className="dg-input text-[13.5px]"
                value={bulkTemplate}
                onChange={(e) => setBulkTemplate(e.target.value as PosterTemplate)}
              >
                {POSTER_TEMPLATES.map((t) => (
                  <option key={t.key} value={t.key}>{t.label}</option>
                ))}
              </select>
            </label>

            <label className="flex cursor-pointer items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={includePosters}
                onChange={(e) => setIncludePosters(e.target.checked)}
                className="size-4 accent-[#800e16]"
              />
              Include branded print posters (plus plain QR SVGs)
            </label>

            <div className="grid gap-2.5 border-t border-line pt-4">
              <button
                type="button"
                disabled={bulkBusy !== null || tableLabels.length === 0}
                onClick={downloadZip}
                className="dg-btn dg-btn-primary w-full"
              >
                <FolderArchive className="size-4" aria-hidden="true" />
                {bulkBusy === 'zip' ? 'Building ZIP…' : `Download all as ZIP (${tableLabels.length})`}
              </button>

              <div className="flex gap-2">
                <input
                  type="email"
                  className="dg-input flex-1 text-[13px]"
                  placeholder="printer@example.com"
                  value={bulkEmail}
                  onChange={(e) => setBulkEmail(e.target.value)}
                />
                <button
                  type="button"
                  disabled={bulkBusy !== null || tableLabels.length === 0}
                  onClick={sendBulkEmail}
                  className="dg-btn dg-btn-outline dg-btn-sm shrink-0"
                >
                  <Mail className="size-3.5" aria-hidden="true" />
                  {bulkBusy === 'email' ? 'Sending…' : 'Email link'}
                </button>
              </div>
              <p className="text-[11.5px] text-muted">
                Emails send a secure 7-day download link via Brevo so even 100 tables never hit attachment limits.
              </p>

              {bulkMsg ? (
                <p
                  role="status"
                  className={cn(
                    'rounded-xl border px-3 py-2 text-[12.5px] font-medium',
                    bulkMsg.ok
                      ? 'border-[#cde0cc] bg-[#f3f8f2] text-[#224d28]'
                      : 'border-pink-line bg-pink text-ink',
                  )}
                >
                  {bulkMsg.text}
                </p>
              ) : null}
            </div>
          </section>

          {/* Individual Table Grid */}
          <section className="dg-card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
              <div>
                <h2 className="text-[17px] font-semibold">Download one by one ({tableLabels.length})</h2>
                <p className="text-[12px] text-muted">
                  Zone: {zone || 'Main Dining'} · Includes branded poster &amp; clean QR SVG
                </p>
              </div>
            </div>

            {tableLabels.length === 0 ? (
              <p className="py-8 text-center text-[13.5px] text-muted">Enter a valid range or list on the left.</p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {tableLabels.map((lbl) => {
                  const posterUrl = `/api/qr/table?label=${encodeURIComponent(lbl)}&template=${bulkTemplate}&download=1`
                  const qrUrl = `/api/qr/table?label=${encodeURIComponent(lbl)}&kind=qr&download=1`
                  return (
                    <div key={lbl} className="rounded-xl border border-line bg-paper/60 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[14px] font-semibold text-ink">{lbl}</span>
                        <span className="text-[11px] text-muted">{zone}</span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <a href={posterUrl} className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2.5 py-1 text-[11.5px] font-semibold hover:border-red hover:text-red">
                          <Download className="size-3" aria-hidden="true" />
                          Poster
                        </a>
                        <a href={qrUrl} className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2.5 py-1 text-[11.5px] font-semibold hover:border-ink">
                          <Download className="size-3" aria-hidden="true" />
                          QR SVG
                        </a>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
