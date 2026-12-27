'use client'

import { useEffect, useMemo, useState } from 'react'
import { Download, FolderArchive, Image as ImageIcon, Mail, Palette, QrCode, RotateCcw, Sparkles } from 'lucide-react'
import { CopyButton } from '@/components/dashboard/copy-button'
import { ImageUploader } from '@/components/ui/image-uploader'
import { POSTER_TEMPLATES, type PosterTemplate } from '@/lib/poster-meta'
import type { QrDesignOptions, QrFrameStyle, QrLogoShape } from '@/lib/qr'
import { cn } from '@/lib/utils'

export type StudioLink = {
  id: string
  code: string
  label: string
  channelLabel: string
}

export type StudioTable = { label: string; zone: string; qrCode: string }

type UseCaseKey = 'general_dine' | 'table_dine' | 'public_menu' | 'booking' | 'review' | 'tracked'

const USE_CASES: Array<{ key: UseCaseKey; label: string; hint: string; template: PosterTemplate }> = [
  { key: 'general_dine', label: 'Dine-in QR', hint: '/r/<slug>/dine', template: 'table_tent' },
  { key: 'table_dine', label: 'Table QR', hint: '/r/<slug>/dine-<code>', template: 'table_tent' },
  { key: 'public_menu', label: 'Public Menu', hint: '/r/<slug>', template: 'takeaway_flyer' },
  { key: 'booking', label: 'Book a Table', hint: '?book=1', template: 'table_tent' },
  { key: 'review', label: 'Review Stand', hint: '/r/<slug>/review', template: 'review_stand' },
  { key: 'tracked', label: 'Tracked Link', hint: '/go/<code>', template: 'table_tent' },
]

const COLOR_PRESETS = [
  { label: 'Crimson', primary: '#800e16', paper: '#f8f6f2', ink: '#241514', qr: '#241514' },
  { label: 'Charcoal', primary: '#1f1f1f', paper: '#f6f6f5', ink: '#171717', qr: '#171717' },
  { label: 'Navy', primary: '#1b3b6f', paper: '#f5f7fa', ink: '#122236', qr: '#122236' },
  { label: 'Sage', primary: '#2b593f', paper: '#f5f6f1', ink: '#1c2b22', qr: '#1c2b22' },
  { label: 'Brass', primary: '#9a5c1f', paper: '#faf6f0', ink: '#2b1e12', qr: '#2b1e12' },
]

const FRAME_STYLES: Array<{ key: QrFrameStyle; label: string }> = [
  { key: 'card', label: 'Classic Card' },
  { key: 'banner', label: 'Top Banner' },
  { key: 'border', label: 'Double Border' },
  { key: 'minimal', label: 'Minimal' },
]

const LOGO_SHAPES: Array<{ key: QrLogoShape; label: string }> = [
  { key: 'rounded', label: 'Rounded' },
  { key: 'circle', label: 'Circle' },
  { key: 'square', label: 'Square' },
]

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

export function QrStudio({
  restaurant,
  links,
  tables,
  appUrl,
}: {
  restaurant: {
    slug: string
    name: string
    logoUrl: string
    primaryColor: string
    paperColor: string
    inkColor: string
  }
  links: StudioLink[]
  tables: StudioTable[]
  appUrl: string
}) {
  const [tab, setTab] = useState<'designer' | 'bulk'>('designer')

  // Use-case selection
  const [useCase, setUseCase] = useState<UseCaseKey>('general_dine')
  const [template, setTemplate] = useState<PosterTemplate>('table_tent')
  const [selectedLinkCode, setSelectedLinkCode] = useState(links[0]?.code ?? '')
  const [selectedTableCode, setSelectedTableCode] = useState(tables[0]?.qrCode ?? '')
  const [tableBadgeText, setTableBadgeText] = useState(tables[0]?.label ?? 'T1')

  // Complete Design Customization State
  const [primaryColor, setPrimaryColor] = useState(restaurant.primaryColor || '#800e16')
  const [qrColor, setQrColor] = useState(restaurant.inkColor || '#241514')
  const [qrBgColor, setQrBgColor] = useState('#ffffff')
  const [paperColor, setPaperColor] = useState(restaurant.paperColor || '#f8f6f2')
  const [inkColor, setInkColor] = useState(restaurant.inkColor || '#241514')
  const [frameStyle, setFrameStyle] = useState<QrFrameStyle>('card')

  const [logoMode, setLogoMode] = useState<'restaurant' | 'custom' | 'none'>(
    restaurant.logoUrl ? 'restaurant' : 'none',
  )
  const [customLogoUrl, setCustomLogoUrl] = useState('')
  const [logoShape, setLogoShape] = useState<QrLogoShape>('rounded')

  const [headline, setHeadline] = useState('')
  const [subheadline, setSubheadline] = useState('')
  const [ctaText, setCtaText] = useState('')
  const [footerText, setFooterText] = useState('')
  const [showPhone, setShowPhone] = useState(true)
  const [showUrl, setShowUrl] = useState(true)
  const [showTableBadge, setShowTableBadge] = useState(true)

  const [previewMode, setPreviewMode] = useState<'poster' | 'qr'>('poster')
  const [previewSvg, setPreviewSvg] = useState<string>('')
  const [previewLoading, setPreviewLoading] = useState(false)
  const [downloadingPng, setDownloadingPng] = useState(false)

  // Bulk QR state
  const [bulkMode, setBulkMode] = useState<'range' | 'list'>('range')
  const [prefix, setPrefix] = useState('T')
  const [startNum, setStartNum] = useState(1)
  const [endNum, setEndNum] = useState(12)
  const [customList, setCustomList] = useState('A1, A2, A3, Rooftop 1, Rooftop 2')
  const [zone, setZone] = useState('Main Dining')
  const [includePosters, setIncludePosters] = useState(true)
  const [bulkEmail, setBulkEmail] = useState('')
  const [bulkBusy, setBulkBusy] = useState<'zip' | 'email' | null>(null)
  const [bulkMsg, setBulkMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const activeLogoUrl =
    logoMode === 'custom' ? customLogoUrl : logoMode === 'restaurant' ? restaurant.logoUrl : ''

  const design: QrDesignOptions = useMemo(
    () => ({
      primaryColor,
      qrColor,
      qrBgColor,
      paperColor,
      inkColor,
      frameStyle,
      showLogo: logoMode !== 'none' && Boolean(activeLogoUrl),
      logoUrl: activeLogoUrl || undefined,
      logoShape,
      headline: headline.trim() || undefined,
      subheadline: subheadline.trim() || undefined,
      ctaText: ctaText.trim() || undefined,
      footerText: footerText.trim() || undefined,
      showPhone,
      showUrl,
      showTableBadge,
    }),
    [
      primaryColor,
      qrColor,
      qrBgColor,
      paperColor,
      inkColor,
      frameStyle,
      logoMode,
      activeLogoUrl,
      logoShape,
      headline,
      subheadline,
      ctaText,
      footerText,
      showPhone,
      showUrl,
      showTableBadge,
    ],
  )

  const targetUrl = useMemo(() => {
    if (useCase === 'general_dine') return `${appUrl}/r/${restaurant.slug}/dine`
    if (useCase === 'table_dine') {
      const code = selectedTableCode || tables[0]?.qrCode
      return code ? `${appUrl}/r/${restaurant.slug}/dine-${code}` : `${appUrl}/r/${restaurant.slug}/dine`
    }
    if (useCase === 'public_menu') return `${appUrl}/r/${restaurant.slug}`
    if (useCase === 'booking') return `${appUrl}/r/${restaurant.slug}?book=1`
    if (useCase === 'review') return `${appUrl}/r/${restaurant.slug}/review`
    if (useCase === 'tracked' && selectedLinkCode) return `${appUrl}/go/${selectedLinkCode}`
    return `${appUrl}/r/${restaurant.slug}/dine`
  }, [useCase, appUrl, restaurant.slug, selectedTableCode, tables, selectedLinkCode])

  const effectiveTableLabel =
    useCase === 'table_dine' || useCase === 'general_dine' ? tableBadgeText.trim() : undefined

  // Live debounced SVG preview from /api/qr/preview
  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(async () => {
      setPreviewLoading(true)
      try {
        const res = await fetch('/api/qr/preview', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            target: targetUrl,
            kind: previewMode,
            template,
            tableLabel: useCase === 'table_dine' ? effectiveTableLabel : undefined,
            design,
          }),
        })
        if (res.ok && !cancelled) {
          setPreviewSvg(await res.text())
        }
      } catch {
        /* ignore transient */
      } finally {
        if (!cancelled) setPreviewLoading(false)
      }
    }, 220)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [targetUrl, previewMode, template, useCase, effectiveTableLabel, design])

  async function downloadSvg(kind: 'poster' | 'qr') {
    const res = await fetch('/api/qr/preview', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        target: targetUrl,
        kind,
        template,
        tableLabel: useCase === 'table_dine' ? effectiveTableLabel : undefined,
        download: true,
        filename: `${restaurant.slug}-${useCase}-${kind}`,
        design,
      }),
    })
    if (!res.ok) return
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${restaurant.slug}-${useCase}-${kind}.svg`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  async function downloadPng(kind: 'poster' | 'qr') {
    setDownloadingPng(true)
    try {
      const res = await fetch('/api/qr/preview', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          target: targetUrl,
          kind,
          template,
          tableLabel: useCase === 'table_dine' ? effectiveTableLabel : undefined,
          design,
        }),
      })
      if (!res.ok) return
      const svgText = await res.text()
      const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' })
      const url = URL.createObjectURL(svgBlob)
      const img = new Image()
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve()
        img.onerror = reject
        img.src = url
      })
      const meta = POSTER_TEMPLATES.find((t) => t.key === template) ?? POSTER_TEMPLATES[0]!
      const outW = kind === 'qr' ? 1600 : 1200
      const outH = kind === 'qr' ? 1600 : Math.round((meta.height / meta.width) * outW)
      const canvas = document.createElement('canvas')
      canvas.width = outW
      canvas.height = outH
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.drawImage(img, 0, 0, outW, outH)
      URL.revokeObjectURL(url)
      const pngUrl = canvas.toDataURL('image/png')
      const a = document.createElement('a')
      a.href = pngUrl
      a.download = `${restaurant.slug}-${useCase}-${kind}.png`
      document.body.appendChild(a)
      a.click()
      a.remove()
    } finally {
      setDownloadingPng(false)
    }
  }

  function resetDesign() {
    setPrimaryColor(restaurant.primaryColor || '#800e16')
    setQrColor(restaurant.inkColor || '#241514')
    setQrBgColor('#ffffff')
    setPaperColor(restaurant.paperColor || '#f8f6f2')
    setInkColor(restaurant.inkColor || '#241514')
    setFrameStyle('card')
    setLogoMode(restaurant.logoUrl ? 'restaurant' : 'none')
    setLogoShape('rounded')
    setHeadline('')
    setSubheadline('')
    setCtaText('')
    setFooterText('')
    setShowPhone(true)
    setShowUrl(true)
    setShowTableBadge(true)
  }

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
          template,
          includePosters,
          design,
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
      a.download = `${restaurant.slug}-qr-pack-${tableLabels.length}.zip`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      setBulkMsg({ ok: true, text: `Downloaded custom branded ZIP for ${tableLabels.length} tables.` })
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
          template,
          includePosters,
          design,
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
            ? `Email delivery is not configured yet — use Download all as ZIP for ${data.count} tables.`
            : `Sent 7-day custom QR ZIP link for ${data.count} tables to ${bulkEmail.trim().toLowerCase()}.`,
      })
    } catch {
      setBulkMsg({ ok: false, text: 'Network error while sending email.' })
    } finally {
      setBulkBusy(null)
    }
  }

  return (
    <div className="grid gap-5">
      {/* Studio Mode Switcher */}
      <div className="inline-flex w-fit rounded-full border border-line bg-white p-1">
        <button
          type="button"
          onClick={() => setTab('designer')}
          className={cn(
            'inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors',
            tab === 'designer' ? 'bg-ink text-white' : 'text-muted hover:text-ink',
          )}
        >
          <Sparkles className="size-3.5" aria-hidden="true" />
          Custom QR Designer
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
          Bulk Table QR Pack
        </button>
      </div>

      {tab === 'designer' ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_390px] lg:items-start">
          {/* LEFT: End-to-End Controls */}
          <div className="grid gap-5">
            {/* 1. Use case & destination */}
            <section className="dg-card p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[16px] font-semibold">1. Use case &amp; destination</h2>
                <button
                  type="button"
                  onClick={resetDesign}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-muted hover:text-ink"
                >
                  <RotateCcw className="size-3" />
                  Reset style
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {USE_CASES.map((uc) => (
                  <button
                    key={uc.key}
                    type="button"
                    onClick={() => {
                      setUseCase(uc.key)
                      setTemplate(uc.template)
                    }}
                    className={cn(
                      'rounded-xl border px-3 py-2.5 text-left transition-colors',
                      useCase === uc.key
                        ? 'border-red bg-red/[0.05] ring-1 ring-red/20'
                        : 'border-line bg-white hover:border-ink/30',
                    )}
                  >
                    <p className="text-[13px] font-semibold text-ink">{uc.label}</p>
                    <p className="truncate font-mono text-[10.5px] text-muted">{uc.hint}</p>
                  </button>
                ))}
              </div>

              {useCase === 'table_dine' ? (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {tables.length > 0 ? (
                    <label className="block">
                      <span className="mb-1 block text-[12px] font-semibold">Choose existing table</span>
                      <select
                        className="dg-input text-[13.5px]"
                        value={selectedTableCode}
                        onChange={(e) => {
                          setSelectedTableCode(e.target.value)
                          const match = tables.find((t) => t.qrCode === e.target.value)
                          if (match) setTableBadgeText(match.label)
                        }}
                      >
                        {tables.map((t) => (
                          <option key={t.qrCode} value={t.qrCode}>
                            {t.label} · {t.zone}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <p className="rounded-xl bg-paper px-3 py-2 text-[12.5px] text-muted sm:col-span-2">
                      Generate table rows under <strong>Bulk Table QR Pack</strong> first, or use <strong>Dine-in QR</strong> above.
                    </p>
                  )}
                  <label className="block">
                    <span className="mb-1 block text-[12px] font-semibold">Badge label on poster</span>
                    <input
                      className="dg-input font-mono text-[13px]"
                      value={tableBadgeText}
                      onChange={(e) => setTableBadgeText(e.target.value)}
                      placeholder="T1"
                      maxLength={16}
                    />
                  </label>
                </div>
              ) : null}

              {useCase === 'tracked' ? (
                <div className="mt-3">
                  {links.length === 0 ? (
                    <p className="rounded-xl bg-paper px-3 py-2 text-[12.5px] text-muted">
                      Create a tracked link below to bind analytics to this QR.
                    </p>
                  ) : (
                    <select
                      className="dg-input text-[13.5px]"
                      value={selectedLinkCode}
                      onChange={(e) => setSelectedLinkCode(e.target.value)}
                    >
                      {links.map((l) => (
                        <option key={l.id} value={l.code}>
                          {l.label} ({l.channelLabel}) — /go/{l.code}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ) : null}
            </section>

            {/* 2. Center Logo (Uploaded or New!) */}
            <section className="dg-card p-5">
              <h2 className="flex items-center gap-2 text-[16px] font-semibold">
                <ImageIcon className="size-4 text-red" />
                2. Logo inside QR &amp; header
              </h2>
              <p className="mt-1 text-[12.5px] text-muted">
                Error correction automatically upgrades to <strong>Level H (30% recovery)</strong> whenever a logo is shown so every phone scans cleanly.
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                {(['restaurant', 'custom', 'none'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setLogoMode(m)}
                    disabled={m === 'restaurant' && !restaurant.logoUrl}
                    className={cn(
                      'rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors disabled:opacity-45',
                      logoMode === m ? 'border-ink bg-ink text-white' : 'border-line bg-white text-muted hover:text-ink',
                    )}
                  >
                    {m === 'restaurant' ? 'Restaurant logo' : m === 'custom' ? 'Upload new logo' : 'No logo'}
                  </button>
                ))}
              </div>

              {logoMode === 'custom' ? (
                <div className="mt-3">
                  <ImageUploader
                    kind="logo"
                    label="Custom QR center logo"
                    hint="Square PNG, WebP or JPEG. Stored in Cloudflare R2."
                    value={customLogoUrl}
                    onChange={setCustomLogoUrl}
                  />
                </div>
              ) : null}

              {logoMode !== 'none' ? (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-[12px] font-semibold text-muted">Shape:</span>
                  {LOGO_SHAPES.map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => setLogoShape(s.key)}
                      className={cn(
                        'rounded-full border px-3 py-1 text-[12px] font-semibold',
                        logoShape === s.key ? 'border-red bg-red/[0.08] text-red' : 'border-line bg-white text-muted',
                      )}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </section>

            {/* 3. Style, Frame & Colors */}
            <section className="dg-card p-5">
              <h2 className="flex items-center gap-2 text-[16px] font-semibold">
                <Palette className="size-4 text-red" />
                3. Poster frame &amp; colors
              </h2>

              <div className="mt-3 grid gap-4">
                <div>
                  <p className="mb-1.5 text-[12px] font-semibold text-muted">Quick palette</p>
                  <div className="flex flex-wrap gap-2">
                    {COLOR_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          setPrimaryColor(p.primary)
                          setPaperColor(p.paper)
                          setInkColor(p.ink)
                          setQrColor(p.qr)
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1 text-[12px] font-medium hover:border-ink"
                      >
                        <span className="size-3 rounded-full" style={{ background: p.primary }} />
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="mb-1.5 text-[12px] font-semibold text-muted">Template layout</p>
                    <div className="flex flex-wrap gap-1.5">
                      {POSTER_TEMPLATES.map((t) => (
                        <button
                          key={t.key}
                          type="button"
                          onClick={() => setTemplate(t.key)}
                          className={cn(
                            'rounded-full border px-3 py-1 text-[12px] font-semibold',
                            template === t.key ? 'border-ink bg-ink text-white' : 'border-line bg-white text-muted',
                          )}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1.5 text-[12px] font-semibold text-muted">Frame style</p>
                    <div className="flex flex-wrap gap-1.5">
                      {FRAME_STYLES.map((f) => (
                        <button
                          key={f.key}
                          type="button"
                          onClick={() => setFrameStyle(f.key)}
                          className={cn(
                            'rounded-full border px-3 py-1 text-[12px] font-semibold',
                            frameStyle === f.key ? 'border-red bg-red/[0.08] text-red' : 'border-line bg-white text-muted',
                          )}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  {[
                    { label: 'Accent', val: primaryColor, set: setPrimaryColor },
                    { label: 'QR Dots', val: qrColor, set: setQrColor },
                    { label: 'QR Bg', val: qrBgColor, set: setQrBgColor },
                    { label: 'Poster Bg', val: paperColor, set: setPaperColor },
                    { label: 'Text Ink', val: inkColor, set: setInkColor },
                  ].map((c) => (
                    <label key={c.label} className="grid gap-1 text-[11.5px] font-semibold text-muted">
                      {c.label}
                      <div className="flex items-center gap-1.5 rounded-lg border border-line bg-white px-2 py-1">
                        <input
                          type="color"
                          value={c.val}
                          onChange={(e) => c.set(e.target.value)}
                          className="size-6 shrink-0 cursor-pointer border-0 bg-transparent p-0"
                        />
                        <span className="truncate font-mono text-[10.5px] text-ink">{c.val}</span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </section>

            {/* 4. Custom Copy & Elements */}
            <section className="dg-card p-5">
              <h2 className="text-[16px] font-semibold">4. Custom text &amp; details</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[12px] font-semibold">Headline</span>
                  <input
                    className="dg-input text-[13.5px]"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="Auto from template"
                    maxLength={40}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[12px] font-semibold">Sub-headline</span>
                  <input
                    className="dg-input text-[13.5px]"
                    value={subheadline}
                    onChange={(e) => setSubheadline(e.target.value)}
                    placeholder="Scan to order."
                    maxLength={48}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[12px] font-semibold">CTA pill text</span>
                  <input
                    className="dg-input text-[13.5px]"
                    value={ctaText}
                    onChange={(e) => setCtaText(e.target.value)}
                    placeholder="Scan with your phone camera"
                    maxLength={40}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[12px] font-semibold">Footer note</span>
                  <input
                    className="dg-input text-[13.5px]"
                    value={footerText}
                    onChange={(e) => setFooterText(e.target.value)}
                    placeholder="No app required · Instant menu"
                    maxLength={60}
                  />
                </label>
              </div>
              <div className="mt-3 flex flex-wrap gap-4 text-[12.5px]">
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={showPhone} onChange={(e) => setShowPhone(e.target.checked)} className="size-4 accent-[#800e16]" />
                  Show phone number
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={showUrl} onChange={(e) => setShowUrl(e.target.checked)} className="size-4 accent-[#800e16]" />
                  Show menu URL
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={showTableBadge} onChange={(e) => setShowTableBadge(e.target.checked)} className="size-4 accent-[#800e16]" />
                  Show table badge
                </label>
              </div>
            </section>
          </div>

          {/* RIGHT: Sticky Live Preview & Downloads */}
          <aside className="dg-card p-5 lg:sticky lg:top-20">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">
                Live preview
              </p>
              <div className="inline-flex rounded-full border border-line bg-paper p-0.5 text-[11.5px]">
                <button
                  type="button"
                  onClick={() => setPreviewMode('poster')}
                  className={cn(
                    'rounded-full px-2.5 py-1 font-semibold',
                    previewMode === 'poster' ? 'bg-white text-ink shadow-sm' : 'text-muted',
                  )}
                >
                  Poster
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('qr')}
                  className={cn(
                    'rounded-full px-2.5 py-1 font-semibold',
                    previewMode === 'qr' ? 'bg-white text-ink shadow-sm' : 'text-muted',
                  )}
                >
                  QR Only
                </button>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-line bg-paper p-3">
              {previewSvg ? (
                <div
                  className={cn(
                    'mx-auto w-full transition-opacity [&>svg]:h-auto [&>svg]:w-full [&>svg]:rounded-xl',
                    previewMode === 'qr' && 'max-w-[260px]',
                    previewLoading && 'opacity-60',
                  )}
                  dangerouslySetInnerHTML={{ __html: previewSvg }}
                />
              ) : (
                <div className="flex aspect-[3/4] items-center justify-center text-[13px] text-muted">
                  Rendering preview…
                </div>
              )}
            </div>

            <div className="mt-3 rounded-xl border border-line bg-paper px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <code className="min-w-0 flex-1 truncate text-[11px] text-muted">{targetUrl}</code>
                <CopyButton value={targetUrl} label="Copy" />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => downloadSvg('poster')} className="dg-btn dg-btn-primary dg-btn-sm">
                <Download className="size-3.5" />
                Poster SVG
              </button>
              <button
                type="button"
                disabled={downloadingPng}
                onClick={() => downloadPng('poster')}
                className="dg-btn dg-btn-outline dg-btn-sm"
              >
                <Download className="size-3.5" />
                {downloadingPng ? 'Saving…' : 'Poster PNG'}
              </button>
              <button type="button" onClick={() => downloadSvg('qr')} className="dg-btn dg-btn-outline dg-btn-sm">
                <QrCode className="size-3.5" />
                QR SVG
              </button>
              <button
                type="button"
                disabled={downloadingPng}
                onClick={() => downloadPng('qr')}
                className="dg-btn dg-btn-outline dg-btn-sm"
              >
                <Download className="size-3.5" />
                QR PNG (HD)
              </button>
            </div>
          </aside>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[380px_1fr] lg:items-start">
          {/* Bulk Config (inherits active custom design!) */}
          <section className="dg-card grid gap-4 p-5 sm:p-6">
            <div>
              <h2 className="font-display text-[24px] leading-tight">Bulk table QR kit</h2>
              <p className="mt-1 text-[13px] text-muted">
                Every QR &amp; poster in this ZIP automatically uses your <strong>Custom QR Designer</strong> logo, colors, frame, and text — generated in memory with zero storage wasted.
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
                <span className="mb-1 block text-[11.5px] font-semibold">Table labels (comma or newline)</span>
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

            <label className="flex cursor-pointer items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={includePosters}
                onChange={(e) => setIncludePosters(e.target.checked)}
                className="size-4 accent-[#800e16]"
              />
              Include custom branded print posters + plain QR SVGs
            </label>

            <div className="grid gap-2.5 border-t border-line pt-4">
              <button
                type="button"
                disabled={bulkBusy !== null || tableLabels.length === 0}
                onClick={downloadZip}
                className="dg-btn dg-btn-primary w-full"
              >
                <FolderArchive className="size-4" aria-hidden="true" />
                {bulkBusy === 'zip' ? 'Building ZIP…' : `Download branded ZIP (${tableLabels.length})`}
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
                  {bulkBusy === 'email' ? 'Sending…' : 'Email'}
                </button>
              </div>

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
                  Styled with your active designer settings · Zone: {zone || 'Main Dining'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('designer')}
                className="text-[12px] font-semibold text-red underline underline-offset-4"
              >
                Edit design
              </button>
            </div>

            {tableLabels.length === 0 ? (
              <p className="py-8 text-center text-[13.5px] text-muted">Enter a valid range or list on the left.</p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {tableLabels.map((lbl) => {
                  const params = new URLSearchParams({
                    label: lbl,
                    template,
                    logo: logoMode === 'none' ? '0' : '1',
                    primary: primaryColor,
                    qrColor,
                    paper: paperColor,
                    download: '1',
                  })
                  const posterUrl = `/api/qr/table?${params.toString()}`
                  const qrUrl = `/api/qr/table?${params.toString()}&kind=qr`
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
