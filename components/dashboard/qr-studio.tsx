'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FolderArchive,
  Grid2x2,
  Link2,
  Loader2,
  Mail,
  Palette,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { ColorPicker } from '@/components/ui/color-picker'
import { ImageUploader } from '@/components/ui/image-uploader'
import { LinkForm } from '@/components/dashboard/link-form'
import { Modal } from '@/components/ui/modal'
import { POSTER_TEMPLATES, type PosterTemplate } from '@/lib/poster-meta'
import type {
  PosterFontStyle,
  QrDesignOptions,
  QrDotStyle,
  QrEyeStyle,
  QrFrameStyle,
  QrLogoShape,
} from '@/lib/qr'
import { cn } from '@/lib/utils'

export type StudioLink = {
  id: string
  code: string
  label: string
  channelLabel: string
}

export type StudioTable = {
  id: string
  label: string
  zone: string
  seats: number
  qrCode: string
}

type StudioTab = 'tables' | 'designer' | 'bulk' | 'links'
type DesignSection = 'target' | 'qr' | 'poster' | 'text'
type UseCaseKey = 'general_dine' | 'table_dine' | 'public_menu' | 'booking' | 'review' | 'tracked'

const USE_CASES: Array<{ key: UseCaseKey; label: string; hint: string; template: PosterTemplate }> = [
  { key: 'table_dine', label: 'Table QR', hint: '/dine-<code>', template: 'table_tent' },
  { key: 'general_dine', label: 'Dine-in Hub', hint: '/dine', template: 'table_tent' },
  { key: 'public_menu', label: 'Public Menu', hint: '/r/<slug>', template: 'modern_split' },
  { key: 'booking', label: 'Book Table', hint: '?book=1', template: 'acrylic_minimal' },
  { key: 'review', label: 'Review Stand', hint: '/review', template: 'review_stand' },
  { key: 'tracked', label: 'Tracked Link', hint: '/go/<code>', template: 'takeaway_flyer' },
]

const STYLE_PRESETS: Array<{
  name: string
  template: PosterTemplate
  primary: string
  paper: string
  ink: string
  qr1: string
  qr2: string
  gradient: boolean
  dot: QrDotStyle
  eye: QrEyeStyle
  font: PosterFontStyle
}> = [
  { name: 'Editorial', template: 'table_tent', primary: '#800e16', paper: '#f8f6f2', ink: '#241514', qr1: '#241514', qr2: '#800e16', gradient: false, dot: 'rounded', eye: 'rounded', font: 'serif' },
  { name: 'Obsidian Gold', template: 'obsidian_luxe', primary: '#d4af37', paper: '#0e1014', ink: '#f8f6f2', qr1: '#111318', qr2: '#8c6d1f', gradient: true, dot: 'dots', eye: 'circle', font: 'serif' },
  { name: 'Modern Navy', template: 'modern_split', primary: '#1b3b6f', paper: '#f5f7fa', ink: '#122236', qr1: '#122236', qr2: '#2f6cb0', gradient: true, dot: 'rounded', eye: 'rounded', font: 'sans' },
  { name: 'Forest Sage', template: 'acrylic_minimal', primary: '#2b593f', paper: '#f5f6f1', ink: '#1c2b22', qr1: '#1c2b22', qr2: '#43815d', gradient: false, dot: 'classy', eye: 'rounded', font: 'mono' },
  { name: 'Espresso', template: 'table_tent', primary: '#7a4b1f', paper: '#faf6f0', ink: '#2b1e12', qr1: '#2b1e12', qr2: '#9a5c1f', gradient: true, dot: 'diamond', eye: 'square', font: 'serif' },
  { name: 'Mono Slate', template: 'acrylic_minimal', primary: '#18181b', paper: '#ffffff', ink: '#18181b', qr1: '#18181b', qr2: '#52525b', gradient: false, dot: 'square', eye: 'square', font: 'mono' },
]

const DOT_STYLES: Array<{ key: QrDotStyle; label: string }> = [
  { key: 'square', label: 'Square' },
  { key: 'rounded', label: 'Rounded' },
  { key: 'dots', label: 'Dots' },
  { key: 'classy', label: 'Classy' },
  { key: 'diamond', label: 'Diamond' },
]

const EYE_STYLES: Array<{ key: QrEyeStyle; label: string }> = [
  { key: 'square', label: 'Square' },
  { key: 'rounded', label: 'Rounded' },
  { key: 'circle', label: 'Circle' },
]

const FRAME_STYLES: Array<{ key: QrFrameStyle; label: string }> = [
  { key: 'card', label: 'Card' },
  { key: 'banner', label: 'Banner' },
  { key: 'border', label: 'Double' },
  { key: 'brackets', label: 'Brackets' },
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
  initialTables,
  appUrl,
  initialSelectedTableCode,
  initialTab,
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
  initialTables: StudioTable[]
  appUrl: string
  initialSelectedTableCode?: string
  initialTab?: StudioTab
}) {
  const [tables, setTables] = useState<StudioTable[]>(initialTables)
  const [tab, setTab] = useState<StudioTab>(initialTab ?? 'tables')
  const [section, setSection] = useState<DesignSection>('qr')
  const [zoneFilter, setZoneFilter] = useState<string>('all')
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null)

  // Add Table modal
  const [showAdd, setShowAdd] = useState(false)
  const [addMode, setAddMode] = useState<'single' | 'batch'>('single')
  const [newLabel, setNewLabel] = useState('')
  const [newPrefix, setNewPrefix] = useState('T')
  const [newStart, setNewStart] = useState(1)
  const [newEnd, setNewEnd] = useState(6)
  const [newZone, setNewZone] = useState('Main Dining')
  const [newSeats, setNewSeats] = useState(4)
  const [adding, setAdding] = useState(false)
  const [addErr, setAddErr] = useState('')

  // Target & template
  const initialTbl =
    tables.find((t) => t.qrCode === initialSelectedTableCode) ?? tables[0] ?? null
  const [useCase, setUseCase] = useState<UseCaseKey>(
    initialTbl ? 'table_dine' : 'general_dine',
  )
  const [template, setTemplate] = useState<PosterTemplate>('table_tent')
  const [selectedTableCode, setSelectedTableCode] = useState(initialTbl?.qrCode ?? '')
  const [selectedLinkCode, setSelectedLinkCode] = useState(links[0]?.code ?? '')
  const [tableBadgeText, setTableBadgeText] = useState(initialTbl?.label ?? 'T1')

  // Advanced QR & Poster Design State
  const [primaryColor, setPrimaryColor] = useState(restaurant.primaryColor || '#800e16')
  const [paperColor, setPaperColor] = useState(restaurant.paperColor || '#f8f6f2')
  const [inkColor, setInkColor] = useState(restaurant.inkColor || '#241514')
  const [qrColor, setQrColor] = useState(restaurant.inkColor || '#241514')
  const [qrColor2, setQrColor2] = useState(restaurant.primaryColor || '#800e16')
  const [qrGradient, setQrGradient] = useState(false)
  const [eyeColor, setEyeColor] = useState(restaurant.primaryColor || '#800e16')
  const [qrBgColor, setQrBgColor] = useState('#ffffff')
  const [dotStyle, setDotStyle] = useState<QrDotStyle>('rounded')
  const [eyeStyle, setEyeStyle] = useState<QrEyeStyle>('rounded')
  const [errorLevel, setErrorLevel] = useState<'M' | 'Q' | 'H'>('M')
  const [logoScale, setLogoScale] = useState(0.22)
  const [scanBrackets, setScanBrackets] = useState(false)
  const [cardShadow, setCardShadow] = useState(true)
  const [fontStyle, setFontStyle] = useState<PosterFontStyle>('sans')
  const [frameStyle, setFrameStyle] = useState<QrFrameStyle>('card')
  const [logoMode, setLogoMode] = useState<'restaurant' | 'custom' | 'none'>(
    restaurant.logoUrl ? 'restaurant' : 'none',
  )
  const [customLogoUrl, setCustomLogoUrl] = useState('')
  const [logoShape, setLogoShape] = useState<QrLogoShape>('rounded')

  // Copy & extra strips
  const [headline, setHeadline] = useState('')
  const [subheadline, setSubheadline] = useState('')
  const [ctaText, setCtaText] = useState('')
  const [footerText, setFooterText] = useState('')
  const [wifiName, setWifiName] = useState('')
  const [wifiPassword, setWifiPassword] = useState('')
  const [instagramHandle, setInstagramHandle] = useState('')
  const [showPhone, setShowPhone] = useState(true)
  const [showUrl, setShowUrl] = useState(true)
  const [showTableBadge, setShowTableBadge] = useState(true)
  const [showStars, setShowStars] = useState(false)

  // Live preview
  const [previewMode, setPreviewMode] = useState<'poster' | 'qr'>('poster')
  const [previewSvg, setPreviewSvg] = useState('')
  const [previewLoading, setPreviewLoading] = useState(false)
  const [downloadingPng, setDownloadingPng] = useState(false)

  // Bulk export state
  const [bulkMode, setBulkMode] = useState<'range' | 'list'>('range')
  const [prefix, setPrefix] = useState('T')
  const [startNum, setStartNum] = useState(1)
  const [endNum, setEndNum] = useState(Math.max(12, tables.length))
  const [customList, setCustomList] = useState(tables.map((t) => t.label).join(', ') || 'A1, A2, A3')
  const [bulkZone, setBulkZone] = useState('Main Dining')
  const [includePosters, setIncludePosters] = useState(true)
  const [bulkEmail, setBulkEmail] = useState('')
  const [bulkBusy, setBulkBusy] = useState<'zip' | 'email' | null>(null)

  const activeLogoUrl =
    logoMode === 'custom' ? customLogoUrl : logoMode === 'restaurant' ? restaurant.logoUrl : ''

  const targetUrl = useMemo(() => {
    const base = `${appUrl}/r/${restaurant.slug}`
    if (useCase === 'table_dine' && selectedTableCode) return `${base}/dine-${selectedTableCode}`
    if (useCase === 'general_dine') return `${base}/dine`
    if (useCase === 'public_menu') return base
    if (useCase === 'booking') return `${base}?book=1`
    if (useCase === 'review') return `${base}/review`
    if (useCase === 'tracked' && selectedLinkCode) return `${appUrl}/go/${selectedLinkCode}`
    return `${base}/dine`
  }, [appUrl, restaurant.slug, useCase, selectedTableCode, selectedLinkCode])

  const design: QrDesignOptions = useMemo(
    () => ({
      primaryColor,
      paperColor,
      inkColor,
      qrColor,
      qrColor2,
      qrGradient,
      eyeColor,
      qrBgColor,
      dotStyle,
      eyeStyle,
      errorLevel,
      logoScale,
      scanBrackets,
      cardShadow,
      fontStyle,
      frameStyle,
      showLogo: logoMode !== 'none' && Boolean(activeLogoUrl),
      logoUrl: activeLogoUrl || undefined,
      logoShape,
      headline: headline.trim() || undefined,
      subheadline: subheadline.trim() || undefined,
      ctaText: ctaText.trim() || undefined,
      footerText: footerText.trim() || undefined,
      wifiName: wifiName.trim() || undefined,
      wifiPassword: wifiPassword.trim() || undefined,
      instagramHandle: instagramHandle.trim() || undefined,
      showPhone,
      showUrl,
      showTableBadge,
      showStars,
    }),
    [
      primaryColor, paperColor, inkColor, qrColor, qrColor2, qrGradient, eyeColor, qrBgColor,
      dotStyle, eyeStyle, errorLevel, logoScale, scanBrackets, cardShadow, fontStyle, frameStyle,
      logoMode, activeLogoUrl, logoShape, headline, subheadline, ctaText, footerText,
      wifiName, wifiPassword, instagramHandle, showPhone, showUrl, showTableBadge, showStars,
    ],
  )

  // Live debounced SVG preview
  useEffect(() => {
    if (tab !== 'designer') return
    let active = true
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
            tableLabel: useCase === 'table_dine' || useCase === 'general_dine' ? tableBadgeText : undefined,
            design,
          }),
        })
        if (!res.ok) return
        const svg = await res.text()
        if (active) setPreviewSvg(svg)
      } finally {
        if (active) setPreviewLoading(false)
      }
    }, 180)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [tab, targetUrl, previewMode, template, tableBadgeText, useCase, design])

  function notify(ok: boolean, text: string) {
    setToast({ ok, text })
    setTimeout(() => setToast(null), 4000)
  }

  function copyText(key: string, text: string) {
    void navigator.clipboard.writeText(text)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 1500)
  }

  function applyPreset(p: (typeof STYLE_PRESETS)[number]) {
    setTemplate(p.template)
    setPrimaryColor(p.primary)
    setPaperColor(p.paper)
    setInkColor(p.ink)
    setQrColor(p.qr1)
    setQrColor2(p.qr2)
    setQrGradient(p.gradient)
    setEyeColor(p.primary)
    setDotStyle(p.dot)
    setEyeStyle(p.eye)
    setFontStyle(p.font)
  }

  function resetDesign() {
    setTemplate('table_tent')
    setPrimaryColor(restaurant.primaryColor || '#800e16')
    setPaperColor(restaurant.paperColor || '#f8f6f2')
    setInkColor(restaurant.inkColor || '#241514')
    setQrColor(restaurant.inkColor || '#241514')
    setQrColor2(restaurant.primaryColor || '#800e16')
    setQrGradient(false)
    setEyeColor(restaurant.primaryColor || '#800e16')
    setQrBgColor('#ffffff')
    setDotStyle('rounded')
    setEyeStyle('rounded')
    setFontStyle('sans')
    setFrameStyle('card')
    setScanBrackets(false)
    setCardShadow(true)
    setShowStars(false)
    setHeadline('')
    setSubheadline('')
    setCtaText('')
    setFooterText('')
    setWifiName('')
    setWifiPassword('')
    setInstagramHandle('')
  }

  async function downloadSvg() {
    const res = await fetch('/api/qr/preview', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        target: targetUrl,
        kind: previewMode,
        template,
        tableLabel: useCase === 'table_dine' || useCase === 'general_dine' ? tableBadgeText : undefined,
        download: true,
        filename: `${restaurant.slug}-${useCase === 'table_dine' ? tableBadgeText : useCase}-${previewMode}`,
        design,
      }),
    })
    if (!res.ok) return notify(false, 'Download failed.')
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${restaurant.slug}-${useCase === 'table_dine' ? tableBadgeText.toLowerCase() : useCase}-${previewMode}.svg`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function downloadPng() {
    if (!previewSvg) return
    setDownloadingPng(true)
    try {
      const width = previewMode === 'qr' ? 1200 : 1200
      const height = previewMode === 'qr' ? 1200 : template === 'takeaway_flyer' ? 1800 : 1680
      const svgBlob = new Blob([previewSvg], { type: 'image/svg+xml;charset=utf-8' })
      const url = URL.createObjectURL(svgBlob)
      const img = new Image()
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve()
        img.onerror = () => reject(new Error('PNG render failed'))
        img.src = url
      })
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas unavailable')
      ctx.drawImage(img, 0, 0, width, height)
      URL.revokeObjectURL(url)
      const pngUrl = canvas.toDataURL('image/png')
      const a = document.createElement('a')
      a.href = pngUrl
      a.download = `${restaurant.slug}-${useCase === 'table_dine' ? tableBadgeText.toLowerCase() : useCase}-${previewMode}.png`
      a.click()
    } catch {
      notify(false, 'Could not export PNG — try downloading SVG.')
    } finally {
      setDownloadingPng(false)
    }
  }

  function printPreview() {
    if (!previewSvg) return
    const w = window.open('', '_blank', 'width=860,height=1000')
    if (!w) return
    w.document.write(
      `<!doctype html><html><head><title>Print QR Poster</title><style>body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#fff}svg{max-width:100%;max-height:100vh;height:auto}@media print{body{display:block}svg{width:100%;height:auto}}</style></head><body>${previewSvg}<script>window.onload=()=>setTimeout(()=>window.print(),200)</script></body></html>`,
    )
    w.document.close()
  }

  async function handleAddTables(e: React.FormEvent) {
    e.preventDefault()
    setAdding(true)
    setAddErr('')
    try {
      const payload =
        addMode === 'batch'
          ? { mode: 'batch', prefix: newPrefix, start: newStart, end: newEnd, zone: newZone, seats: newSeats }
          : { mode: 'single', label: newLabel.trim(), zone: newZone, seats: newSeats }
      const res = await fetch('/api/tables', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        table?: StudioTable
        tables?: StudioTable[]
      }
      if (!res.ok || !json.ok) {
        setAddErr(json.error ?? 'Could not create table.')
        return
      }
      const created = json.tables ?? (json.table ? [json.table] : [])
      setTables((prev) => [...prev, ...created])
      if (created[0]) {
        setSelectedTableCode(created[0].qrCode)
        setTableBadgeText(created[0].label)
      }
      setNewLabel('')
      setShowAdd(false)
      notify(true, created.length > 1 ? `Created ${created.length} tables with QR codes.` : `Created Table ${created[0]?.label ?? ''}.`)
    } finally {
      setAdding(false)
    }
  }

  async function handleDeleteTable(tbl: StudioTable) {
    if (!window.confirm(`Delete Table ${tbl.label} and its QR code?`)) return
    const res = await fetch('/api/tables', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: tbl.id }),
    })
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
    if (!res.ok || !json.ok) return notify(false, json.error ?? 'Could not delete table.')
    setTables((prev) => prev.filter((t) => t.id !== tbl.id))
    notify(true, `Deleted Table ${tbl.label}.`)
  }

  async function runBulk(action: 'download' | 'email') {
    setBulkBusy(action === 'download' ? 'zip' : 'email')
    try {
      const res = await fetch('/api/qr/bulk', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action,
          mode: bulkMode,
          prefix,
          start: startNum,
          end: endNum,
          customList,
          zone: bulkZone,
          template,
          includePosters,
          email: action === 'email' ? bulkEmail.trim() : undefined,
          design,
        }),
      })
      if (action === 'download') {
        if (!res.ok) {
          const d = (await res.json().catch(() => ({}))) as { error?: string }
          return notify(false, d.error ?? 'Could not build ZIP.')
        }
        const blob = await res.blob()
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${restaurant.slug}-table-qrs.zip`
        a.click()
        URL.revokeObjectURL(url)
        notify(true, 'ZIP downloaded — newly generated tables are now saved in Tables & QRs.')
      } else {
        const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; sentTo?: string }
        if (!res.ok || !d.ok) return notify(false, d.error ?? 'Could not email ZIP.')
        notify(true, `ZIP link emailed to ${d.sentTo ?? bulkEmail}.`)
      }
      // Sync table list with any newly upserted rows
      const tblRes = await fetch('/api/tables')
      if (tblRes.ok) {
        const tblJson = (await tblRes.json()) as { tables?: StudioTable[] }
        if (tblJson.tables) setTables(tblJson.tables)
      }
    } finally {
      setBulkBusy(null)
    }
  }

  const zones = useMemo(() => Array.from(new Set(tables.map((t) => t.zone))).sort(), [tables])
  const visibleTables = zoneFilter === 'all' ? tables : tables.filter((t) => t.zone === zoneFilter)
  const bulkCount = previewLabels(bulkMode, prefix, startNum, endNum, customList).length

  return (
    <div className="grid gap-4">
      {toast ? (
        <div
          className={cn(
            'flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-[12.5px] font-medium',
            toast.ok
              ? 'border-[#b9dfc1] bg-[#edf7ef] text-[#1f6a32]'
              : 'border-red/25 bg-red/[0.06] text-red',
          )}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)}>
            <X className="size-3.5" />
          </button>
        </div>
      ) : null}

      {/* Top Clean Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-line bg-white p-0.5">
          {[
            { id: 'tables' as const, label: 'Tables & QRs', icon: Grid2x2, count: tables.length },
            { id: 'designer' as const, label: 'QR Designer', icon: Palette },
            { id: 'bulk' as const, label: 'Bulk Export', icon: FolderArchive },
            { id: 'links' as const, label: 'Tracked Links', icon: Link2, count: links.length },
          ].map((t) => {
            const Icon = t.icon
            const active = tab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[12.5px] font-medium transition-colors',
                  active ? 'bg-ink text-white' : 'text-muted hover:text-ink',
                )}
              >
                <Icon className="size-3.5" />
                {t.label}
                {typeof t.count === 'number' ? (
                  <span className={cn('text-[11px] tabular-nums', active ? 'text-white/75' : 'text-muted')}>
                    {t.count}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2">
          <Link href="/dashboard/floor" className="dg-btn dg-btn-outline dg-btn-sm">
            Spatial Floor Map
          </Link>
          <button
            type="button"
            onClick={() => {
              setAddErr('')
              setShowAdd(true)
            }}
            className="dg-btn dg-btn-primary dg-btn-sm"
          >
            <Plus className="size-3.5" />
            Add Table
          </button>
        </div>
      </div>

      {/* TAB 1: TABLES & LIVE QR DIRECTORY */}
      {tab === 'tables' ? (
        <div className="grid gap-3">
          {zones.length > 1 ? (
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setZoneFilter('all')}
                className={cn(
                  'h-7 rounded-md border px-2.5 text-[11.5px] font-medium',
                  zoneFilter === 'all' ? 'border-ink bg-ink text-white' : 'border-line bg-white text-muted hover:text-ink',
                )}
              >
                All ({tables.length})
              </button>
              {zones.map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoneFilter(z)}
                  className={cn(
                    'h-7 rounded-md border px-2.5 text-[11.5px] font-medium',
                    zoneFilter === z ? 'border-ink bg-ink text-white' : 'border-line bg-white text-muted hover:text-ink',
                  )}
                >
                  {z}
                </button>
              ))}
            </div>
          ) : null}

          {visibleTables.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line bg-white px-6 py-12 text-center">
              <QrCode className="mx-auto size-8 text-muted" />
              <p className="mt-2.5 text-[15px] font-semibold text-ink">No tables yet</p>
              <p className="mt-1 text-[13px] text-muted">
                Create your first table (or range like T1–T12). Every table gets a unique PIN-gated QR code automatically.
              </p>
              <button
                type="button"
                onClick={() => setShowAdd(true)}
                className="dg-btn dg-btn-primary dg-btn-sm mt-4"
              >
                <Plus className="size-3.5" />
                Add Tables
              </button>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {visibleTables.map((tbl) => {
                const scanUrl = `${appUrl}/r/${restaurant.slug}/dine-${tbl.qrCode}`
                const thumbSrc = `/api/qr/table?label=${encodeURIComponent(tbl.label)}&kind=qr`
                return (
                  <article key={tbl.id} className="flex flex-col rounded-xl border border-line bg-white p-3.5 transition-colors hover:border-ink/25">
                    <div className="flex items-start gap-3">
                      {/* Live QR Thumbnail */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={thumbSrc}
                        alt={`QR for Table ${tbl.label}`}
                        className="size-20 shrink-0 rounded-lg border border-line bg-white p-1"
                        loading="lazy"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-1">
                          <p className="font-mono text-[15px] font-bold text-ink">{tbl.label}</p>
                          <button
                            type="button"
                            onClick={() => handleDeleteTable(tbl)}
                            className="text-muted hover:text-red"
                            title="Delete table"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                        <p className="text-[11.5px] text-muted">
                          {tbl.zone} · {tbl.seats} seats
                        </p>
                        <p className="mt-1 truncate font-mono text-[10.5px] text-muted" title={scanUrl}>
                          /dine-{tbl.qrCode}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-line/70 pt-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setUseCase('table_dine')
                          setSelectedTableCode(tbl.qrCode)
                          setTableBadgeText(tbl.label)
                          setTab('designer')
                        }}
                        className="inline-flex h-7.5 items-center justify-center gap-1 rounded-md bg-ink px-2 text-[11px] font-semibold text-white hover:opacity-85"
                      >
                        <Palette className="size-3" />
                        Design
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(tbl.id, scanUrl)}
                        className="inline-flex h-7.5 items-center justify-center gap-1 rounded-md border border-line bg-white px-2 text-[11px] font-medium text-ink hover:border-ink/30"
                      >
                        {copiedKey === tbl.id ? <Check className="size-3 text-[#1f6a32]" /> : <Copy className="size-3" />}
                        {copiedKey === tbl.id ? 'Copied' : 'Link'}
                      </button>
                      <a
                        href={`/api/qr/table?label=${encodeURIComponent(tbl.label)}&kind=poster&download=1`}
                        className="inline-flex h-7.5 items-center justify-center gap-1 rounded-md border border-line bg-paper px-2 text-[11px] font-medium text-ink hover:border-ink/30"
                      >
                        <Download className="size-3" />
                        SVG
                      </a>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* TAB 2: ADVANCED QR & POSTER DESIGNER */}
      {tab === 'designer' ? (
        <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
          {/* LEFT: Structured 4-step controls */}
          <div className="rounded-xl border border-line bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
              <div className="flex flex-wrap gap-1">
                {[
                  { id: 'target' as const, label: '1. Target' },
                  { id: 'qr' as const, label: '2. QR Style' },
                  { id: 'poster' as const, label: '3. Poster' },
                  { id: 'text' as const, label: '4. Text & Info' },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSection(s.id)}
                    className={cn(
                      'h-7.5 rounded-md px-2.5 text-[12px] font-semibold transition-colors',
                      section === s.id
                        ? 'bg-red/[0.09] text-red'
                        : 'text-muted hover:bg-paper hover:text-ink',
                    )}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={resetDesign}
                className="inline-flex items-center gap-1 text-[11.5px] font-medium text-muted hover:text-ink"
              >
                <RotateCcw className="size-3" />
                Reset
              </button>
            </div>

            {/* Section 1: Target */}
            {section === 'target' ? (
              <div className="grid gap-4">
                <div>
                  <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                    One-Click Pro Presets
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {STYLE_PRESETS.map((p) => (
                      <button
                        key={p.name}
                        type="button"
                        onClick={() => applyPreset(p)}
                        className="flex items-center gap-2 rounded-lg border border-line bg-paper/45 px-2.5 py-2 text-left text-[12px] font-medium text-ink transition-colors hover:border-ink/40"
                      >
                        <span
                          className="size-4 shrink-0 rounded-full border border-black/10"
                          style={{ background: p.gradient ? `linear-gradient(135deg, ${p.primary}, ${p.paper})` : p.primary }}
                        />
                        <span className="truncate">{p.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                    QR Destination
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {USE_CASES.map((u) => (
                      <button
                        key={u.key}
                        type="button"
                        onClick={() => {
                          setUseCase(u.key)
                          setTemplate(u.template)
                        }}
                        className={cn(
                          'rounded-lg border px-2.5 py-2 text-left transition-colors',
                          useCase === u.key
                            ? 'border-ink bg-ink text-white'
                            : 'border-line bg-white text-ink hover:border-ink/30',
                        )}
                      >
                        <p className="text-[12px] font-semibold">{u.label}</p>
                        <p className={cn('font-mono text-[10px]', useCase === u.key ? 'text-white/70' : 'text-muted')}>
                          {u.hint}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                {useCase === 'table_dine' ? (
                  <label className="grid gap-1">
                    <span className="text-[12px] font-semibold text-ink">Select Table</span>
                    {tables.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => setShowAdd(true)}
                        className="dg-btn dg-btn-outline dg-btn-sm justify-start"
                      >
                        <Plus className="size-3.5" /> Create your first table
                      </button>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {tables.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setSelectedTableCode(t.qrCode)
                              setTableBadgeText(t.label)
                            }}
                            className={cn(
                              'rounded-md border px-2.5 py-1 font-mono text-[12px] font-semibold',
                              selectedTableCode === t.qrCode
                                ? 'border-red bg-red text-white'
                                : 'border-line bg-white text-ink hover:border-ink/30',
                            )}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </label>
                ) : null}

                {useCase === 'tracked' && links.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {links.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => setSelectedLinkCode(l.code)}
                        className={cn(
                          'rounded-md border px-2.5 py-1 text-[12px] font-medium',
                          selectedLinkCode === l.code
                            ? 'border-ink bg-ink text-white'
                            : 'border-line bg-white text-ink',
                        )}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Section 2: Advanced QR Style */}
            {section === 'qr' ? (
              <div className="grid gap-4">
                <div>
                  <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                    Dot Pattern
                  </p>
                  <div className="grid grid-cols-5 gap-1.5">
                    {DOT_STYLES.map((d) => (
                      <button
                        key={d.key}
                        type="button"
                        onClick={() => setDotStyle(d.key)}
                        className={cn(
                          'h-8 rounded-lg border text-[11.5px] font-medium',
                          dotStyle === d.key
                            ? 'border-ink bg-ink text-white'
                            : 'border-line bg-white text-muted hover:text-ink',
                        )}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                      Corner Eye Shape
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {EYE_STYLES.map((e) => (
                        <button
                          key={e.key}
                          type="button"
                          onClick={() => setEyeStyle(e.key)}
                          className={cn(
                            'h-8 rounded-lg border text-[11.5px] font-medium',
                            eyeStyle === e.key
                              ? 'border-ink bg-ink text-white'
                              : 'border-line bg-white text-muted hover:text-ink',
                          )}
                        >
                          {e.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                      Error Recovery
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['M', 'Q', 'H'] as const).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setErrorLevel(lvl)}
                          className={cn(
                            'h-8 rounded-lg border font-mono text-[11.5px] font-semibold',
                            errorLevel === lvl
                              ? 'border-ink bg-ink text-white'
                              : 'border-line bg-white text-muted hover:text-ink',
                          )}
                        >
                          {lvl === 'M' ? 'M 15%' : lvl === 'Q' ? 'Q 25%' : 'H 30%'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <ColorPicker label="QR Color" value={qrColor} onChange={setQrColor} />
                  <ColorPicker label="Eye Color" value={eyeColor} onChange={setEyeColor} />
                  <ColorPicker label="QR Background" value={qrBgColor} onChange={setQrBgColor} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-paper/50 p-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={qrGradient}
                      onChange={(e) => setQrGradient(e.target.checked)}
                      className="size-4 accent-red"
                    />
                    Linear Gradient Dots
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={scanBrackets}
                      onChange={(e) => setScanBrackets(e.target.checked)}
                      className="size-4 accent-red"
                    />
                    Scan Brackets
                  </label>
                  {qrGradient ? (
                    <div className="w-full pt-1">
                      <ColorPicker label="Gradient End Color" value={qrColor2} onChange={setQrColor2} />
                    </div>
                  ) : null}
                </div>

                {/* Center Logo Controls */}
                <div className="grid gap-2.5 rounded-lg border border-line bg-paper/45 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-ink">Center Logo</span>
                    <div className="flex gap-1">
                      {(['restaurant', 'custom', 'none'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setLogoMode(m)}
                          className={cn(
                            'rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize',
                            logoMode === m ? 'border-ink bg-ink text-white' : 'border-line bg-white text-muted',
                          )}
                        >
                          {m === 'restaurant' ? 'Outlet Logo' : m}
                        </button>
                      ))}
                    </div>
                  </div>

                  {logoMode === 'custom' ? (
                    <ImageUploader
                      label="Upload Custom Logo"
                      value={customLogoUrl}
                      onChange={setCustomLogoUrl}
                      kind="logo"
                    />
                  ) : null}

                  {logoMode !== 'none' ? (
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div className="flex gap-1">
                        {LOGO_SHAPES.map((s) => (
                          <button
                            key={s.key}
                            type="button"
                            onClick={() => setLogoShape(s.key)}
                            className={cn(
                              'h-7 flex-1 rounded-md border text-[11px] font-medium',
                              logoShape === s.key ? 'border-ink bg-ink text-white' : 'border-line bg-white text-muted',
                            )}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                      <label className="flex items-center gap-2 text-[11.5px] text-muted">
                        <span>Size</span>
                        <input
                          type="range"
                          min={0.16}
                          max={0.27}
                          step={0.01}
                          value={logoScale}
                          onChange={(e) => setLogoScale(Number(e.target.value))}
                          className="flex-1 accent-ink"
                        />
                        <span className="font-mono text-ink">{Math.round(logoScale * 100)}%</span>
                      </label>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* Section 3: Poster Layout */}
            {section === 'poster' ? (
              <div className="grid gap-4">
                <div>
                  <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                    6 Designer Poster Templates
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {POSTER_TEMPLATES.map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => setTemplate(t.key)}
                        className={cn(
                          'rounded-lg border p-3 text-left transition-colors',
                          template === t.key
                            ? 'border-red bg-red/[0.05]'
                            : 'border-line bg-white hover:border-ink/30',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12.5px] font-semibold text-ink">{t.label}</span>
                          <span className="rounded bg-paper px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                            {t.badge}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-muted">{t.description}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                      Frame Style
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {FRAME_STYLES.map((f) => (
                        <button
                          key={f.key}
                          type="button"
                          onClick={() => setFrameStyle(f.key)}
                          className={cn(
                            'h-7.5 rounded-md border px-2.5 text-[11px] font-medium',
                            frameStyle === f.key ? 'border-ink bg-ink text-white' : 'border-line bg-white text-muted',
                          )}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                      Typography
                    </p>
                    <div className="grid grid-cols-3 gap-1">
                      {(['sans', 'serif', 'mono'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setFontStyle(f)}
                          className={cn(
                            'h-7.5 rounded-md border text-[11.5px] font-medium capitalize',
                            fontStyle === f ? 'border-ink bg-ink text-white' : 'border-line bg-white text-muted',
                          )}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <ColorPicker label="Accent" value={primaryColor} onChange={setPrimaryColor} />
                  <ColorPicker label="Paper" value={paperColor} onChange={setPaperColor} />
                  <ColorPicker label="Text Ink" value={inkColor} onChange={setInkColor} />
                </div>

                <div className="flex flex-wrap gap-4 text-[12px] font-medium text-ink">
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input type="checkbox" checked={cardShadow} onChange={(e) => setCardShadow(e.target.checked)} className="size-3.5 accent-red" />
                    Card Shadow
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input type="checkbox" checked={showStars} onChange={(e) => setShowStars(e.target.checked)} className="size-3.5 accent-red" />
                    5-Star Badge
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input type="checkbox" checked={showTableBadge} onChange={(e) => setShowTableBadge(e.target.checked)} className="size-3.5 accent-red" />
                    Table Pill
                  </label>
                </div>
              </div>
            ) : null}

            {/* Section 4: Text & Extras */}
            {section === 'text' ? (
              <div className="grid gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1">
                    <span className="text-[12px] font-medium text-ink">Headline</span>
                    <input className="dg-input" value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="Auto (e.g. Table T1)" />
                  </label>
                  <label className="grid gap-1">
                    <span className="text-[12px] font-medium text-ink">Subheadline</span>
                    <input className="dg-input" value={subheadline} onChange={(e) => setSubheadline(e.target.value)} placeholder="Scan to order." />
                  </label>
                  <label className="grid gap-1">
                    <span className="text-[12px] font-medium text-ink">CTA Pill Text</span>
                    <input className="dg-input" value={ctaText} onChange={(e) => setCtaText(e.target.value)} placeholder="Scan with phone camera" />
                  </label>
                  <label className="grid gap-1">
                    <span className="text-[12px] font-medium text-ink">Footer Note</span>
                    <input className="dg-input" value={footerText} onChange={(e) => setFooterText(e.target.value)} placeholder="No app required" />
                  </label>
                </div>

                <div className="grid gap-3 border-t border-line pt-3 sm:grid-cols-3">
                  <label className="grid gap-1">
                    <span className="text-[12px] font-medium text-ink">Guest Wi-Fi Name</span>
                    <input className="dg-input" value={wifiName} onChange={(e) => setWifiName(e.target.value)} placeholder="Optional" />
                  </label>
                  <label className="grid gap-1">
                    <span className="text-[12px] font-medium text-ink">Wi-Fi Password</span>
                    <input className="dg-input" value={wifiPassword} onChange={(e) => setWifiPassword(e.target.value)} placeholder="Optional" />
                  </label>
                  <label className="grid gap-1">
                    <span className="text-[12px] font-medium text-ink">Instagram</span>
                    <input className="dg-input" value={instagramHandle} onChange={(e) => setInstagramHandle(e.target.value)} placeholder="@yourcafe" />
                  </label>
                </div>

                <div className="flex flex-wrap gap-4 pt-1 text-[12px] font-medium text-ink">
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input type="checkbox" checked={showPhone} onChange={(e) => setShowPhone(e.target.checked)} className="size-3.5 accent-red" />
                    Show Phone
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input type="checkbox" checked={showUrl} onChange={(e) => setShowUrl(e.target.checked)} className="size-3.5 accent-red" />
                    Show Menu URL
                  </label>
                </div>
              </div>
            ) : null}
          </div>

          {/* RIGHT: Sticky Live Preview & Export Dock */}
          <div className="sticky top-16 rounded-xl border border-line bg-white p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="inline-flex rounded-md border border-line bg-paper p-0.5">
                {(['poster', 'qr'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPreviewMode(m)}
                    className={cn(
                      'rounded px-2.5 py-1 text-[11.5px] font-semibold',
                      previewMode === m ? 'bg-white text-ink shadow-xs' : 'text-muted hover:text-ink',
                    )}
                  >
                    {m === 'poster' ? 'Poster Preview' : 'QR Only'}
                  </button>
                ))}
              </div>
              {previewLoading ? (
                <Loader2 className="size-4 animate-spin text-muted" />
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1f6a32]">
                  <Sparkles className="size-3" /> Live
                </span>
              )}
            </div>

            <div className="flex min-h-[380px] items-center justify-center overflow-hidden rounded-xl border border-line bg-[#ebe7e0] p-4">
              {previewSvg ? (
                <div
                  className={cn(
                    'w-full overflow-hidden rounded-lg shadow-lg [&>svg]:block [&>svg]:h-auto [&>svg]:w-full',
                    previewMode === 'qr' ? 'max-w-[290px] bg-white' : 'max-w-[340px]',
                  )}
                  dangerouslySetInnerHTML={{ __html: previewSvg }}
                />
              ) : (
                <Loader2 className="size-6 animate-spin text-muted" />
              )}
            </div>

            <div className="mt-3 flex items-center gap-2 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[11px]">
              <span className="min-w-0 flex-1 truncate font-mono text-muted">{targetUrl}</span>
              <button
                type="button"
                onClick={() => copyText('target', targetUrl)}
                className="shrink-0 font-semibold text-ink hover:underline"
              >
                {copiedKey === 'target' ? 'Copied' : 'Copy'}
              </button>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <button type="button" onClick={downloadSvg} className="dg-btn dg-btn-primary dg-btn-sm">
                <Download className="size-3.5" />
                SVG
              </button>
              <button
                type="button"
                disabled={downloadingPng}
                onClick={downloadPng}
                className="dg-btn dg-btn-outline dg-btn-sm"
              >
                <Download className="size-3.5" />
                {downloadingPng ? '…' : 'PNG HD'}
              </button>
              <button type="button" onClick={printPreview} className="dg-btn dg-btn-outline dg-btn-sm">
                <Printer className="size-3.5" />
                Print
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 3: BULK EXPORT */}
      {tab === 'bulk' ? (
        <div className="rounded-xl border border-line bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div>
              <h2 className="text-[15.5px] font-semibold text-ink">Bulk Table QR Generator &amp; ZIP</h2>
              <p className="text-[12px] text-muted">
                Uses your current QR Designer style. Any new table labels are saved to your Floor Map automatically.
              </p>
            </div>
            <span className="rounded-md bg-paper px-2.5 py-1 font-mono text-[12px] font-semibold text-ink">
              {bulkCount} table{bulkCount === 1 ? '' : 's'}
            </span>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="grid gap-3">
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-paper p-0.5">
                {(['range', 'list'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setBulkMode(m)}
                    className={cn(
                      'h-8 rounded-md text-[12px] font-medium',
                      bulkMode === m ? 'bg-white text-ink shadow-xs' : 'text-muted',
                    )}
                  >
                    {m === 'range' ? 'Number Range' : 'Custom List'}
                  </button>
                ))}
              </div>

              {bulkMode === 'range' ? (
                <div className="grid grid-cols-3 gap-2">
                  <label className="grid gap-1">
                    <span className="text-[12px] font-medium">Prefix</span>
                    <input className="dg-input font-mono" value={prefix} onChange={(e) => setPrefix(e.target.value)} />
                  </label>
                  <label className="grid gap-1">
                    <span className="text-[12px] font-medium">Start</span>
                    <input type="number" min={1} className="dg-input font-mono" value={startNum} onChange={(e) => setStartNum(Number(e.target.value) || 1)} />
                  </label>
                  <label className="grid gap-1">
                    <span className="text-[12px] font-medium">End</span>
                    <input type="number" min={1} className="dg-input font-mono" value={endNum} onChange={(e) => setEndNum(Number(e.target.value) || 1)} />
                  </label>
                </div>
              ) : (
                <label className="grid gap-1">
                  <span className="text-[12px] font-medium">Table Labels (comma separated)</span>
                  <textarea rows={3} className="dg-input font-mono text-[12.5px]" value={customList} onChange={(e) => setCustomList(e.target.value)} />
                </label>
              )}

              <label className="grid gap-1">
                <span className="text-[12px] font-medium">Zone</span>
                <input className="dg-input" value={bulkZone} onChange={(e) => setBulkZone(e.target.value)} />
              </label>

              <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] font-medium text-ink">
                <input type="checkbox" checked={includePosters} onChange={(e) => setIncludePosters(e.target.checked)} className="size-4 accent-red" />
                Include full print-ready Poster SVGs (in addition to QR SVGs)
              </label>
            </div>

            <div className="grid content-start gap-3 rounded-xl border border-line bg-paper/50 p-4">
              <button
                type="button"
                disabled={bulkBusy !== null || bulkCount === 0}
                onClick={() => runBulk('download')}
                className="dg-btn dg-btn-primary w-full"
              >
                <FolderArchive className="size-4" />
                {bulkBusy === 'zip' ? 'Generating ZIP…' : `Download ${bulkCount} QRs as ZIP`}
              </button>

              <div className="grid gap-2 border-t border-line pt-3">
                <label className="grid gap-1">
                  <span className="text-[12px] font-medium text-ink">Or email ZIP download link</span>
                  <input
                    type="email"
                    className="dg-input"
                    value={bulkEmail}
                    onChange={(e) => setBulkEmail(e.target.value)}
                    placeholder="designer@printshop.in"
                  />
                </label>
                <button
                  type="button"
                  disabled={bulkBusy !== null || !bulkEmail.trim()}
                  onClick={() => runBulk('email')}
                  className="dg-btn dg-btn-outline w-full bg-white"
                >
                  <Mail className="size-4" />
                  {bulkBusy === 'email' ? 'Sending…' : 'Email ZIP Link'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 4: TRACKED LINKS */}
      {tab === 'links' ? (
        <div className="grid gap-4">
          {links.length > 0 ? (
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <table className="dg-table">
                <thead>
                  <tr>
                    <th>Label</th>
                    <th>Channel</th>
                    <th>Short URL</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {links.map((l) => {
                    const url = `${appUrl}/go/${l.code}`
                    return (
                      <tr key={l.id}>
                        <td className="font-semibold text-ink">{l.label}</td>
                        <td className="text-muted">{l.channelLabel}</td>
                        <td className="font-mono text-[12px] text-muted">{url}</td>
                        <td className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setUseCase('tracked')
                                setSelectedLinkCode(l.code)
                                setTab('designer')
                              }}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-white px-2 text-[11px] font-medium text-ink hover:border-ink/30"
                            >
                              <Palette className="size-3" /> Design QR
                            </button>
                            <button
                              type="button"
                              onClick={() => copyText(l.id, url)}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-white px-2 text-[11px] font-medium text-ink"
                            >
                              {copiedKey === l.id ? <Check className="size-3 text-[#1f6a32]" /> : <Copy className="size-3" />}
                              Copy
                            </button>
                            <a
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex size-7 items-center justify-center rounded-md border border-line bg-white text-muted hover:text-ink"
                            >
                              <ExternalLink className="size-3" />
                            </a>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
          <LinkForm />
        </div>
      ) : null}

      {/* Add Table Modal */}
      {showAdd ? (
        <Modal
          title="Add Tables"
          subtitle="Tables are saved immediately to Neon and synced to both QR Studio and Spatial Floor Command."
          onClose={() => setShowAdd(false)}
          widthClass="max-w-md"
        >
          <form onSubmit={handleAddTables} className="grid gap-3.5">
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-paper p-0.5">
              {(['single', 'batch'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setAddMode(m)}
                  className={cn(
                    'h-8 rounded-md text-[12px] font-medium',
                    addMode === m ? 'bg-white text-ink shadow-xs' : 'text-muted',
                  )}
                >
                  {m === 'single' ? 'Single Table' : 'Quick Range'}
                </button>
              ))}
            </div>

            {addMode === 'single' ? (
              <label className="grid gap-1">
                <span className="text-[12px] font-semibold text-ink">Table Label *</span>
                <input required autoFocus className="dg-input font-mono" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="T1, A4, VIP-1" />
              </label>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <label className="grid gap-1">
                  <span className="text-[12px] font-semibold">Prefix</span>
                  <input className="dg-input font-mono" value={newPrefix} onChange={(e) => setNewPrefix(e.target.value)} />
                </label>
                <label className="grid gap-1">
                  <span className="text-[12px] font-semibold">From</span>
                  <input type="number" min={1} max={500} className="dg-input font-mono" value={newStart} onChange={(e) => setNewStart(Number(e.target.value) || 1)} />
                </label>
                <label className="grid gap-1">
                  <span className="text-[12px] font-semibold">To</span>
                  <input type="number" min={1} max={500} className="dg-input font-mono" value={newEnd} onChange={(e) => setNewEnd(Number(e.target.value) || 1)} />
                </label>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1">
                <span className="text-[12px] font-semibold">Zone</span>
                <input className="dg-input" value={newZone} onChange={(e) => setNewZone(e.target.value)} placeholder="Main Dining" />
              </label>
              <label className="grid gap-1">
                <span className="text-[12px] font-semibold">Seats</span>
                <input type="number" min={1} max={24} className="dg-input font-mono" value={newSeats} onChange={(e) => setNewSeats(Math.max(1, Math.min(24, Number(e.target.value) || 4)))} />
              </label>
            </div>

            {addErr ? <p className="text-[12px] font-medium text-red">{addErr}</p> : null}

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowAdd(false)} className="dg-btn dg-btn-outline dg-btn-sm">
                Cancel
              </button>
              <button type="submit" disabled={adding} className="dg-btn dg-btn-primary dg-btn-sm">
                {adding ? 'Creating…' : addMode === 'batch' ? 'Create Range' : 'Create Table'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  )
}
