'use client'

import { useMemo, useState } from 'react'
import { CopyButton } from '@/components/dashboard/copy-button'
import { POSTER_TEMPLATES, type PosterTemplate } from '@/lib/poster-meta'

export type StudioLink = {
  id: string
  code: string
  label: string
  channelLabel: string
}

export function QrStudio({ links, appUrl }: { links: StudioLink[]; appUrl: string }) {
  const defaultCode = useMemo(() => {
    const preferred = links.find((l) => l.label.toLowerCase().includes('table tent')) ?? links.find((l) => l.label.toLowerCase().includes('review')) ?? links[0]
    return preferred?.code ?? ''
  }, [links])

  const [code, setCode] = useState(defaultCode)
  const [template, setTemplate] = useState<PosterTemplate>('table_tent')

  const selected = links.find((l) => l.code === code) ?? links[0]
  const activeTemplate = POSTER_TEMPLATES.find((t) => t.key === template) ?? POSTER_TEMPLATES[0]!
  const shortUrl = selected ? `${appUrl}/go/${selected.code}` : ''

  if (links.length === 0) {
    return (
      <div className="dg-card p-6">
        <h2 className="text-[22px]">Create your first tracked link to unlock print pieces</h2>
        <p className="mt-2 max-w-2xl text-[14px] text-muted">
          Every QR is tied to a tracked short link so you can see scans and bookings per channel. Create
          one below — “Table tent” for menus, “Takeaway flyer” for bill inserts, or “Review stand” for the
          counter.
        </p>
      </div>
    )
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[320px_1fr] lg:items-start">
      <section className="dg-card p-5">
        <h2 className="text-[19px]">1. Pick a tracked link</h2>
        <p className="mt-1 text-[13px] text-muted">
          Scans hit <code className="rounded bg-paper px-1">/go/&lt;code&gt;</code> and are counted in
          Analytics.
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
                      ? 'w-full rounded-2xl border border-red p-3 text-left ring-2 ring-red/10'
                      : 'w-full rounded-2xl border border-line p-3 text-left hover:border-rose'
                  }
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-[14px] font-semibold">{link.label}</span>
                    <span className="dg-chip shrink-0 border-line bg-paper">{link.channelLabel}</span>
                  </span>
                  <span className="mt-1 block text-[12px] text-muted">/go/{link.code}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="dg-card p-5 sm:p-6">
        <h2 className="text-[19px]">2. Pick a print piece</h2>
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
                  ? 'rounded-full border border-ink bg-ink px-3.5 py-1.5 text-[13px] font-semibold text-paper'
                  : 'rounded-full border border-line bg-white px-3.5 py-1.5 text-[13px] font-semibold hover:border-rose'
              }
            >
              {item.label}
            </button>
          ))}
        </div>

        {selected ? (
          <div className="mt-5 grid gap-6 md:grid-cols-[minmax(0,320px)_1fr] md:items-start">
            <div className="overflow-hidden rounded-[19px] border border-line bg-paper p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={`${selected.code}-${template}`}
                src={`/api/qr/${selected.code}/poster?template=${template}`}
                alt={`${activeTemplate.label} poster for ${selected.label} with QR code`}
                width={activeTemplate.width}
                height={activeTemplate.height}
                className="h-auto w-full rounded-[12px]"
              />
            </div>

            <div>
              <h3 className="text-[22px] leading-tight">{activeTemplate.label}</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">{activeTemplate.description}</p>
              <p className="mt-3 rounded-xl border border-peach-line bg-peach px-3.5 py-2.5 text-[13px]">
                <strong className="font-semibold">Print tip:</strong> {activeTemplate.printNote}
              </p>

              <dl className="mt-4 grid gap-2 text-[13px]">
                <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-paper px-3 py-2">
                  <dt className="font-semibold">Tracked link</dt>
                  <dd className="truncate text-muted">/go/{selected.code}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-paper px-3 py-2">
                  <dt className="font-semibold">Destination</dt>
                  <dd className="truncate text-muted">Public menu page</dd>
                </div>
              </dl>

              <div className="mt-5 flex flex-wrap gap-2">
                <a
                  href={`/api/qr/${selected.code}/poster?template=${template}&download=1`}
                  className="dg-btn dg-btn-primary dg-btn-sm"
                >
                  Download poster SVG
                </a>
                <a href={`/api/qr/${selected.code}?format=png&size=1600&download=1`} className="dg-btn dg-btn-outline dg-btn-sm">
                  QR PNG · 1600px
                </a>
                <a href={`/api/qr/${selected.code}?format=svg&download=1`} className="dg-btn dg-btn-outline dg-btn-sm">
                  QR SVG
                </a>
                <CopyButton value={shortUrl} label="Copy short link" />
              </div>
              <p className="mt-3 text-[12px] leading-relaxed text-muted">
                Post the SVG straight to your printer or designer — colours are print-safe hex values
                (maroon #391314, crimson #880e16, cream #f7f5ef).
              </p>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  )
}
