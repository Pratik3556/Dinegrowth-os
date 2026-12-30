import { formatDateTimeIST } from '@/lib/format'
import { DINEGROWTH_LOGO_PDF_OPS } from './logo-path'
import type {
  DailyRollup,
  DataSourceKind,
  HealthLevel,
  InfraAlertItem,
  InfraConfig,
  InfraSnapshot,
  JobRunRecord,
  ServiceReport,
} from './types'

const PAGE_W = 595.28 // A4 width in pt
const PAGE_H = 841.89 // A4 height in pt
const MARGIN_X = 42
const CONTENT_W = PAGE_W - MARGIN_X * 2
const TOP_Y = PAGE_H - 42
const BOTTOM_Y = 48

type Rgb = [number, number, number]

const COLOR = {
  brand: [0.502, 0.055, 0.086] as Rgb, // #800e16
  brandDark: [0.369, 0.035, 0.063] as Rgb, // #5e0910
  ink: [0.141, 0.082, 0.078] as Rgb, // #241514
  muted: [0.42, 0.369, 0.349] as Rgb, // #6b5e59
  line: [0.898, 0.867, 0.835] as Rgb, // #e5ddd5
  tint: [0.973, 0.965, 0.949] as Rgb, // #f8f6f2
  tintStrong: [0.941, 0.925, 0.902] as Rgb, // #f0ece6
  white: [1, 1, 1] as Rgb,
  okText: [0.122, 0.416, 0.196] as Rgb, // #1f6a32
  okBg: [0.929, 0.969, 0.937] as Rgb, // #edf7ef
  warnText: [0.573, 0.251, 0.055] as Rgb, // #92400e
  warnBg: [0.996, 0.953, 0.78] as Rgb, // #fef3c7
  critText: [0.725, 0.11, 0.11] as Rgb, // #b91c1c
  critBg: [0.992, 0.925, 0.925] as Rgb, // #fdecec
  barTrack: [0.918, 0.902, 0.878] as Rgb, // #eae6e0
}

const SOURCE_LABEL: Record<DataSourceKind, string> = {
  live_check: 'Live check',
  provider_api_delayed: 'Provider API',
  internal_log: 'Internal log',
  estimated: 'Estimated',
  unavailable: 'Unavailable',
}

/** Sanitizes strings strictly to printable ASCII so built-in Helvetica never renders broken glyphs. */
function pdfSafe(input: string | number | null | undefined): string {
  if (input === null || input === undefined) return '-'
  return String(input)
    .replace(/₹/g, 'INR ')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/·/g, ' | ')
    .replace(/[—–]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/×/g, 'x')
    .replace(/•/g, '-')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function pdfEscape(text: string): string {
  return pdfSafe(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

function formatInrAscii(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'Unavailable'
  return `INR ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(value))}`
}

function formatUsdAscii(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'Unavailable'
  const decimals = value > 0 && value < 0.01 ? 4 : 2
  return `USD ${value.toFixed(decimals)}`
}

/** Approximate text width in Helvetica/Helvetica-Bold for wrapping and right-alignment. */
function approxWidth(text: string, size: number, bold = false): number {
  const safe = pdfSafe(text)
  let units = 0
  for (let i = 0; i < safe.length; i += 1) {
    const ch = safe[i]!
    if ('ilI.,:;|! '.includes(ch)) units += 0.28
    else if ('fjrt()[]'.includes(ch)) units += 0.34
    else if ('mwMW@%'.includes(ch)) units += 0.82
    else if (ch >= 'A' && ch <= 'Z') units += 0.66
    else units += 0.54
  }
  return units * size * (bold ? 1.04 : 1.0)
}

function wrapText(text: string, maxWidth: number, size: number, bold = false): string[] {
  const clean = pdfSafe(text)
  if (!clean) return ['']
  const words = clean.split(' ')
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (approxWidth(candidate, size, bold) <= maxWidth) {
      current = candidate
    } else {
      if (current) lines.push(current)
      // Hard-split extraordinarily long tokens (URLs, IDs)
      if (approxWidth(word, size, bold) > maxWidth) {
        let chunk = ''
        for (const ch of word) {
          if (approxWidth(chunk + ch, size, bold) > maxWidth && chunk) {
            lines.push(chunk)
            chunk = ch
          } else {
            chunk += ch
          }
        }
        current = chunk
      } else {
        current = word
      }
    }
  }
  if (current) lines.push(current)
  return lines
}

function statusMeta(level: HealthLevel): { label: string; text: Rgb; bg: Rgb } {
  switch (level) {
    case 'healthy':
      return { label: 'HEALTHY', text: COLOR.okText, bg: COLOR.okBg }
    case 'warning':
      return { label: 'WARNING', text: COLOR.warnText, bg: COLOR.warnBg }
    case 'critical':
      return { label: 'CRITICAL', text: COLOR.critText, bg: COLOR.critBg }
    case 'unconfigured':
      return { label: 'NOT CONFIGURED', text: COLOR.muted, bg: COLOR.tintStrong }
    default:
      return { label: 'PENDING', text: COLOR.muted, bg: COLOR.tintStrong }
  }
}

class PdfDoc {
  pages: string[][] = []
  y = TOP_Y

  constructor() {
    this.newPage()
  }

  private current(): string[] {
    return this.pages[this.pages.length - 1]!
  }

  newPage() {
    this.pages.push([])
    this.y = TOP_Y
  }

  ensureSpace(neededHeight: number) {
    if (this.y - neededHeight < BOTTOM_Y) {
      this.newPage()
      this.drawContinuationHeader()
    }
  }

  drawContinuationHeader() {
    this.text(MARGIN_X, TOP_Y, 'DineGrowth OS  |  Daily Infrastructure Health Report', 8, {
      color: COLOR.muted,
      bold: true,
    })
    this.line(MARGIN_X, TOP_Y - 7, PAGE_W - MARGIN_X, TOP_Y - 7, COLOR.line, 0.7)
    this.y = TOP_Y - 22
  }

  fillRect(x: number, y: number, w: number, h: number, color: Rgb) {
    this.current().push(
      `${color[0].toFixed(3)} ${color[1].toFixed(3)} ${color[2].toFixed(3)} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`,
    )
  }

  strokeRect(x: number, y: number, w: number, h: number, color: Rgb, width = 0.6) {
    this.current().push(
      `${width.toFixed(2)} w ${color[0].toFixed(3)} ${color[1].toFixed(3)} ${color[2].toFixed(3)} RG ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`,
    )
  }

  line(x1: number, y1: number, x2: number, y2: number, color: Rgb, width = 0.6) {
    this.current().push(
      `${width.toFixed(2)} w ${color[0].toFixed(3)} ${color[1].toFixed(3)} ${color[2].toFixed(3)} RG ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`,
    )
  }

  text(
    x: number,
    y: number,
    str: string,
    size: number,
    opts: { bold?: boolean; mono?: boolean; color?: Rgb; align?: 'left' | 'right' } = {},
  ) {
    const color = opts.color ?? COLOR.ink
    const font = opts.mono ? '/F3' : opts.bold ? '/F2' : '/F1'
    const drawX = opts.align === 'right' ? x - approxWidth(str, size, opts.bold) : x
    this.current().push(
      `BT ${font} ${size.toFixed(1)} Tf ${color[0].toFixed(3)} ${color[1].toFixed(3)} ${color[2].toFixed(3)} rg 1 0 0 1 ${drawX.toFixed(2)} ${y.toFixed(2)} Tm (${pdfEscape(str)}) Tj ET`,
    )
  }

  badge(x: number, yBottom: number, label: string, textColor: Rgb, bgColor: Rgb, size = 6.8) {
    const padX = 5
    const w = approxWidth(label, size, true) + padX * 2
    const h = 12
    this.fillRect(x, yBottom, w, h, bgColor)
    this.strokeRect(x, yBottom, w, h, textColor, 0.35)
    this.text(x + padX, yBottom + 3.6, label, size, { bold: true, color: textColor })
    return w
  }

  logo(x: number, yBottom: number, size: number) {
    const scale = size / 512
    // Background rounded-free crisp maroon square matching favicon.svg
    this.fillRect(x, yBottom, size, size, COLOR.brand)
    // Flip Y from SVG top-down (512x512) into PDF bottom-up coordinates
    this.current().push(
      `q ${scale.toFixed(6)} 0 0 ${(-scale).toFixed(6)} ${x.toFixed(2)} ${(yBottom + size).toFixed(2)} cm 1 1 1 rg ${DINEGROWTH_LOGO_PDF_OPS} Q`,
    )
  }

  sectionHeading(num: string, title: string, subtitle?: string) {
    this.ensureSpace(44)
    this.y -= 6
    this.text(MARGIN_X, this.y, `${num}.  ${title.toUpperCase()}`, 9.5, {
      bold: true,
      color: COLOR.brand,
    })
    this.line(MARGIN_X, this.y - 4.5, PAGE_W - MARGIN_X, this.y - 4.5, COLOR.brand, 0.85)
    this.y -= 15
    if (subtitle) {
      this.text(MARGIN_X, this.y, subtitle, 8, { color: COLOR.muted })
      this.y -= 12
    }
  }

  addFooters(generatedLabel: string) {
    const total = this.pages.length
    for (let i = 0; i < total; i += 1) {
      const ops = this.pages[i]!
      const footY = 26
      ops.push(
        `0.55 w ${COLOR.line[0].toFixed(3)} ${COLOR.line[1].toFixed(3)} ${COLOR.line[2].toFixed(3)} RG ${MARGIN_X.toFixed(2)} ${(footY + 10).toFixed(2)} m ${(PAGE_W - MARGIN_X).toFixed(2)} ${(footY + 10).toFixed(2)} l S`,
      )
      const left = `DineGrowth OS - Internal Infrastructure Report  |  Generated ${generatedLabel} IST`
      const right = `Page ${i + 1} of ${total}`
      ops.push(
        `BT /F1 7.2 Tf ${COLOR.muted[0].toFixed(3)} ${COLOR.muted[1].toFixed(3)} ${COLOR.muted[2].toFixed(3)} rg 1 0 0 1 ${MARGIN_X.toFixed(2)} ${footY.toFixed(2)} Tm (${pdfEscape(left)}) Tj ET`,
      )
      const rx = PAGE_W - MARGIN_X - approxWidth(right, 7.2, false)
      ops.push(
        `BT /F1 7.2 Tf ${COLOR.muted[0].toFixed(3)} ${COLOR.muted[1].toFixed(3)} ${COLOR.muted[2].toFixed(3)} rg 1 0 0 1 ${rx.toFixed(2)} ${footY.toFixed(2)} Tm (${pdfEscape(right)}) Tj ET`,
      )
    }
  }

  toUint8Array(): Uint8Array {
    const encoder = new TextEncoder()
    const objects: string[] = []
    const addObj = (body: string) => {
      objects.push(body)
      return objects.length
    }

    const catalogId = addObj('') // placeholder 1
    const pagesId = addObj('') // placeholder 2
    const f1Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
    const f2Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')
    const f3Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>')

    const pageIds: number[] = []
    for (const ops of this.pages) {
      const stream = ops.join('\n')
      const streamLen = encoder.encode(stream).length
      const contentId = addObj(`<< /Length ${streamLen} >>\nstream\n${stream}\nendstream`)
      const pageId = addObj(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources << /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R /F3 ${f3Id} 0 R >> >> /Contents ${contentId} 0 R >>`,
      )
      pageIds.push(pageId)
    }

    objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`
    objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`

    const chunks: string[] = ['%PDF-1.4\n%\xE2\xE3\xCF\xD3\n']
    const offsets: number[] = [0]
    let cursor = encoder.encode(chunks[0]!).length

    for (let i = 0; i < objects.length; i += 1) {
      offsets.push(cursor)
      const part = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`
      chunks.push(part)
      cursor += encoder.encode(part).length
    }

    const xrefStart = cursor
    let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
    for (let i = 1; i <= objects.length; i += 1) {
      xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
    }
    xref += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
    chunks.push(xref)

    return encoder.encode(chunks.join(''))
  }
}

export type InfraPdfInput = {
  agencyName: string
  agencyDomain: string
  config: InfraConfig
  snapshot: InfraSnapshot
  alerts: InfraAlertItem[]
  jobRuns: JobRunRecord[]
  rollups: DailyRollup[]
  generatedAt?: Date
}

export function buildInfrastructureReportPdf(input: InfraPdfInput): Uint8Array {
  const doc = new PdfDoc()
  const now = input.generatedAt ?? new Date()
  const generatedLabel = formatDateTimeIST(now)
  const syncLabel = formatDateTimeIST(input.snapshot.lastSyncedAt)
  const overall = statusMeta(input.snapshot.overallStatus)
  const activeAlerts = input.alerts.filter((a) => a.status !== 'resolved')

  // -------------------- PAGE HEADER (BRANDED) --------------------
  const headerTop = TOP_Y
  doc.logo(MARGIN_X, headerTop - 36, 36)

  doc.text(MARGIN_X + 46, headerTop - 13, input.agencyName || 'DineGrowth OS', 13, {
    bold: true,
    color: COLOR.ink,
  })
  doc.text(
    MARGIN_X + 46,
    headerTop - 26,
    `Daily Infrastructure Health & Capacity Report  |  ${input.agencyDomain}`,
    8.2,
    { color: COLOR.muted },
  )

  // Right-side status block (exact right alignment)
  const overallBadgeW = approxWidth(overall.label, 7, true) + 10
  doc.badge(PAGE_W - MARGIN_X - overallBadgeW, headerTop - 15, overall.label, overall.text, overall.bg, 7)
  doc.text(PAGE_W - MARGIN_X, headerTop - 27, `Snapshot: ${syncLabel} IST`, 7.2, {
    align: 'right',
    color: COLOR.muted,
  })

  doc.line(MARGIN_X, headerTop - 44, PAGE_W - MARGIN_X, headerTop - 44, COLOR.brand, 1.4)
  doc.y = headerTop - 60

  // Meta bar
  doc.fillRect(MARGIN_X, doc.y - 16, CONTENT_W, 20, COLOR.tint)
  doc.strokeRect(MARGIN_X, doc.y - 16, CONTENT_W, 20, COLOR.line, 0.5)
  doc.text(
    MARGIN_X + 8,
    doc.y - 8.5,
    `Report Date: ${generatedLabel} IST   |   Sync Mode: ${input.snapshot.syncSource === 'cron_piggyback' ? 'Scheduled Cron' : 'Live Manual Fetch'}   |   Thresholds: ${input.config.thresholds.warningPct}% Warning / ${input.config.thresholds.criticalPct}% Critical   |   Storage: In-memory only (not saved to DB)`,
    7.0,
    { color: COLOR.muted },
  )
  doc.y -= 32

  // -------------------- 1. EXECUTIVE SUMMARY --------------------
  doc.sectionHeading('1', 'Executive Summary')

  const kpis = [
    {
      label: 'SERVICES MONITORED',
      value: `${input.snapshot.services.length} total`,
      sub: `${input.snapshot.summaryCounts.healthy} OK | ${input.snapshot.summaryCounts.warning} Warn | ${input.snapshot.summaryCounts.critical} Crit | ${input.snapshot.summaryCounts.unconfigured} Off`,
    },
    {
      label: 'EST. MONTHLY COST',
      value: formatInrAscii(input.snapshot.cost.totalMonthlyInr),
      sub: `${formatUsdAscii(input.snapshot.cost.totalMonthlyUsd)} | FX ${input.snapshot.cost.effectiveRate ?? 'N/A'}`,
    },
    {
      label: 'SUBSCRIPTION MRR',
      value: formatInrAscii(input.snapshot.cost.monthlySubscriptionRevenueInr),
      sub: `Net left: ${formatInrAscii(input.snapshot.cost.revenueRemainingInr)}`,
    },
    {
      label: 'ACTIVE ALERTS',
      value: String(activeAlerts.length),
      sub: activeAlerts.length === 0 ? 'All thresholds normal' : 'Review Section 2 below',
    },
  ]

  const gap = 8
  const cardW = (CONTENT_W - gap * 3) / 4
  const cardH = 50
  for (let i = 0; i < kpis.length; i += 1) {
    const k = kpis[i]!
    const x = MARGIN_X + i * (cardW + gap)
    doc.fillRect(x, doc.y - cardH, cardW, cardH, COLOR.tint)
    doc.strokeRect(x, doc.y - cardH, cardW, cardH, COLOR.line, 0.6)
    doc.text(x + 8, doc.y - 12, k.label, 6.2, { bold: true, color: COLOR.muted })
    doc.text(x + 8, doc.y - 29, k.value, 12.2, { bold: true, color: COLOR.ink })
    doc.text(x + 8, doc.y - 42, k.sub, 6.3, { color: COLOR.muted })
  }
  doc.y -= cardH + 14

  // Brief plain summary line
  const summaryLine = `Overall platform status is ${overall.label}. ${input.snapshot.capacity.headline}. Cost note: ${input.snapshot.cost.note}`
  const sumLines = wrapText(summaryLine, CONTENT_W, 8.2)
  for (const line of sumLines) {
    doc.text(MARGIN_X, doc.y, line, 8.2, { color: COLOR.ink })
    doc.y -= 11
  }
  doc.y -= 8

  // -------------------- 2. ACTIVE ALERTS --------------------
  doc.sectionHeading('2', 'Active Alerts')
  if (activeAlerts.length === 0) {
    doc.fillRect(MARGIN_X, doc.y - 20, CONTENT_W, 22, COLOR.okBg)
    doc.strokeRect(MARGIN_X, doc.y - 20, CONTENT_W, 22, COLOR.okText, 0.35)
    doc.text(MARGIN_X + 10, doc.y - 12, 'No active warning or critical infrastructure alerts at report generation time.', 8.0, {
      color: COLOR.okText,
      bold: true,
    })
    doc.y -= 32
  } else {
    doc.fillRect(MARGIN_X, doc.y - 14, CONTENT_W, 16, COLOR.tintStrong)
    doc.text(MARGIN_X + 6, doc.y - 9, 'SEVERITY', 6.8, { bold: true, color: COLOR.muted })
    doc.text(MARGIN_X + 68, doc.y - 9, 'ALERT', 6.8, { bold: true, color: COLOR.muted })
    doc.text(MARGIN_X + 260, doc.y - 9, 'DETAILS', 6.8, { bold: true, color: COLOR.muted })
    doc.y -= 16

    for (const alert of activeAlerts.slice(0, 12)) {
      const msgLines = wrapText(alert.message, CONTENT_W - 266, 7.3)
      const rowH = Math.max(18, msgLines.length * 9.5 + 8)
      doc.ensureSpace(rowH + 6)
      doc.strokeRect(MARGIN_X, doc.y - rowH, CONTENT_W, rowH, COLOR.line, 0.45)
      const meta = statusMeta(alert.severity)
      doc.text(MARGIN_X + 6, doc.y - 11.5, meta.label, 6.8, { bold: true, color: meta.text })
      const titleLines = wrapText(alert.title, 184, 7.3, true)
      titleLines.slice(0, 2).forEach((tl, idx) => {
        doc.text(MARGIN_X + 68, doc.y - 11 - idx * 9, tl, 7.3, { bold: true, color: COLOR.ink })
      })
      msgLines.forEach((ml, idx) => {
        doc.text(MARGIN_X + 260, doc.y - 11 - idx * 9, ml, 7.3, { color: COLOR.muted })
      })
      doc.y -= rowH
    }
    doc.y -= 12
  }

  // -------------------- 3. SERVICE-BY-SERVICE HEALTH --------------------
  doc.sectionHeading(
    '3',
    'Service Health & Metrics',
    'Covers current production stack only. Unavailable metrics are reported explicitly without fabricated values.',
  )

  for (const svc of input.snapshot.services) {
    renderServiceBlock(doc, svc)
  }

  // -------------------- 4. CAPACITY & SCALABILITY --------------------
  doc.sectionHeading(
    '4',
    'Capacity & Scalability Estimates',
    'Estimates assume new restaurants match the current average consumption profile of active outlets.',
  )

  doc.ensureSpace(58)
  const capW = (CONTENT_W - 8) / 2
  doc.fillRect(MARGIN_X, doc.y - 40, capW, 40, COLOR.tint)
  doc.strokeRect(MARGIN_X, doc.y - 40, capW, 40, COLOR.line, 0.5)
  doc.text(MARGIN_X + 9, doc.y - 13, 'ESTIMATED ADDITIONAL RESTAURANTS', 6.4, { bold: true, color: COLOR.muted })
  doc.text(
    MARGIN_X + 9,
    doc.y - 29,
    input.snapshot.capacity.estimatedAdditionalRestaurants !== null
      ? String(input.snapshot.capacity.estimatedAdditionalRestaurants)
      : 'Unavailable',
    12.5,
    { bold: true, color: COLOR.ink },
  )

  const bX = MARGIN_X + capW + 8
  doc.fillRect(bX, doc.y - 40, capW, 40, COLOR.tint)
  doc.strokeRect(bX, doc.y - 40, capW, 40, COLOR.line, 0.5)
  doc.text(bX + 9, doc.y - 13, 'MOST LIKELY BOTTLENECK', 6.4, { bold: true, color: COLOR.muted })
  doc.text(
    bX + 9,
    doc.y - 28,
    input.snapshot.capacity.mostLikelyBottleneck
      ? `${input.snapshot.capacity.mostLikelyBottleneck.label} (${input.snapshot.capacity.mostLikelyBottleneck.utilizationPct}%)`
      : 'Not measured yet',
    9.2,
    { bold: true, color: COLOR.ink },
  )
  doc.y -= 48

  const upgLines = wrapText(`Recommended upgrade timing: ${input.snapshot.capacity.recommendedUpgradeTiming}`, CONTENT_W - 14, 7.8)
  const upgH = upgLines.length * 10 + 10
  doc.ensureSpace(upgH + 8)
  doc.fillRect(MARGIN_X, doc.y - upgH, CONTENT_W, upgH, COLOR.tintStrong)
  upgLines.forEach((l, idx) => {
    doc.text(MARGIN_X + 8, doc.y - 11 - idx * 10, l, 7.8, { color: COLOR.ink })
  })
  doc.y -= upgH + 8

  renderKeyValueTable(
    doc,
    input.snapshot.capacity.rows.map((r) => ({
      label: r.label,
      value: r.value,
      source: SOURCE_LABEL[r.source],
    })),
  )

  doc.y -= 6
  doc.ensureSpace(34)
  doc.text(MARGIN_X, doc.y, 'Calculation Assumptions:', 7.5, { bold: true, color: COLOR.ink })
  doc.y -= 10
  for (const a of input.snapshot.capacity.assumptions) {
    for (const wl of wrapText(`- ${a}`, CONTENT_W - 10, 7.2)) {
      doc.ensureSpace(11)
      doc.text(MARGIN_X + 6, doc.y, wl, 7.2, { color: COLOR.muted })
      doc.y -= 9.5
    }
  }
  doc.y -= 10

  // -------------------- 5. COST BREAKDOWN (USD & INR) --------------------
  doc.sectionHeading(
    '5',
    'Infrastructure Cost Breakdown (USD & INR)',
    `Exchange rate: 1 USD = ${input.snapshot.cost.effectiveRate ?? 'Unavailable'} INR (source: ${input.snapshot.cost.fx.source}${input.snapshot.cost.fx.date ? `, ${input.snapshot.cost.fx.date}` : ''}).`,
  )

  doc.ensureSpace(22)
  doc.fillRect(MARGIN_X, doc.y - 15, CONTENT_W, 16, COLOR.tintStrong)
  doc.text(MARGIN_X + 6, doc.y - 10, 'SERVICE', 6.7, { bold: true, color: COLOR.muted })
  doc.text(MARGIN_X + 125, doc.y - 10, 'PLAN', 6.7, { bold: true, color: COLOR.muted })
  doc.text(MARGIN_X + 225, doc.y - 10, 'ALLOWANCE REMAINING', 6.7, { bold: true, color: COLOR.muted })
  doc.text(PAGE_W - MARGIN_X - 72, doc.y - 10, 'USD / MO', 6.7, { bold: true, color: COLOR.muted, align: 'right' })
  doc.text(PAGE_W - MARGIN_X - 6, doc.y - 10, 'INR / MO', 6.7, { bold: true, color: COLOR.muted, align: 'right' })
  doc.y -= 16

  input.snapshot.cost.services.forEach((s, idx) => {
    const allowanceLines = wrapText(s.freeAllowanceRemaining, 165, 6.8)
    const rowH = Math.max(16, allowanceLines.length * 8.5 + 6)
    doc.ensureSpace(rowH + 4)
    if (idx % 2 === 1) doc.fillRect(MARGIN_X, doc.y - rowH, CONTENT_W, rowH, COLOR.tint)
    doc.strokeRect(MARGIN_X, doc.y - rowH, CONTENT_W, rowH, COLOR.line, 0.35)
    doc.text(MARGIN_X + 6, doc.y - 10.5, s.name, 7.5, { bold: true, color: COLOR.ink })
    doc.text(MARGIN_X + 125, doc.y - 10.5, s.planLabel, 7.2, { color: COLOR.muted })
    allowanceLines.slice(0, 2).forEach((al, lIdx) => {
      doc.text(MARGIN_X + 225, doc.y - 10.2 - lIdx * 8.5, al, 6.8, { color: COLOR.muted })
    })
    doc.text(PAGE_W - MARGIN_X - 72, doc.y - 10.5, formatUsdAscii(s.monthlyUsd), 7.3, {
      align: 'right',
      color: COLOR.ink,
    })
    doc.text(PAGE_W - MARGIN_X - 6, doc.y - 10.5, formatInrAscii(s.monthlyInr), 7.3, {
      align: 'right',
      bold: true,
      color: COLOR.ink,
    })
    doc.y -= rowH
  })

  // Total row
  doc.fillRect(MARGIN_X, doc.y - 18, CONTENT_W, 18, COLOR.tintStrong)
  doc.strokeRect(MARGIN_X, doc.y - 18, CONTENT_W, 18, COLOR.line, 0.6)
  doc.text(MARGIN_X + 6, doc.y - 11.5, 'ESTIMATED TOTAL', 7.6, { bold: true, color: COLOR.ink })
  doc.text(PAGE_W - MARGIN_X - 72, doc.y - 11.5, formatUsdAscii(input.snapshot.cost.totalMonthlyUsd), 7.6, {
    align: 'right',
    bold: true,
    color: COLOR.ink,
  })
  doc.text(PAGE_W - MARGIN_X - 6, doc.y - 11.5, formatInrAscii(input.snapshot.cost.totalMonthlyInr), 7.8, {
    align: 'right',
    bold: true,
    color: COLOR.brand,
  })
  doc.y -= 28

  doc.ensureSpace(24)
  doc.text(
    MARGIN_X,
    doc.y,
    `Cost per Active Restaurant: ${formatInrAscii(input.snapshot.cost.costPerActiveRestaurantInr)}   |   Subscription MRR: ${formatInrAscii(input.snapshot.cost.monthlySubscriptionRevenueInr)}   |   Revenue Remaining: ${formatInrAscii(input.snapshot.cost.revenueRemainingInr)}`,
    7.6,
    { bold: true, color: COLOR.ink },
  )
  doc.y -= 18

  // -------------------- 6. RECENT SCHEDULED JOB RUNS --------------------
  doc.sectionHeading('6', 'Recent Scheduled Job Runs', 'Latest logged executions across reminders, weekly digest, and sheet archival.')

  const runs = input.jobRuns.slice(0, 12)
  if (runs.length === 0) {
    doc.text(MARGIN_X, doc.y, 'No scheduled job runs recorded yet.', 7.8, { color: COLOR.muted })
    doc.y -= 16
  } else {
    doc.ensureSpace(20)
    doc.fillRect(MARGIN_X, doc.y - 14, CONTENT_W, 15, COLOR.tintStrong)
    doc.text(MARGIN_X + 6, doc.y - 9.5, 'WHEN (IST)', 6.6, { bold: true, color: COLOR.muted })
    doc.text(MARGIN_X + 104, doc.y - 9.5, 'JOB', 6.6, { bold: true, color: COLOR.muted })
    doc.text(MARGIN_X + 195, doc.y - 9.5, 'STATUS', 6.6, { bold: true, color: COLOR.muted })
    doc.text(MARGIN_X + 245, doc.y - 9.5, 'DURATION', 6.6, { bold: true, color: COLOR.muted })
    doc.text(MARGIN_X + 300, doc.y - 9.5, 'SUMMARY / ERROR', 6.6, { bold: true, color: COLOR.muted })
    doc.y -= 15

    runs.forEach((run, idx) => {
      const detail = run.error ? `ERROR: ${run.error}` : run.summary ? JSON.stringify(run.summary) : '-'
      const detailLines = wrapText(detail, CONTENT_W - 306, 6.8)
      const rowH = Math.max(15, detailLines.length * 8.5 + 6)
      doc.ensureSpace(rowH + 4)
      if (idx % 2 === 1) doc.fillRect(MARGIN_X, doc.y - rowH, CONTENT_W, rowH, COLOR.tint)
      doc.strokeRect(MARGIN_X, doc.y - rowH, CONTENT_W, rowH, COLOR.line, 0.35)
      doc.text(MARGIN_X + 6, doc.y - 10, formatDateTimeIST(run.ranAt), 6.9, { color: COLOR.muted })
      doc.text(MARGIN_X + 104, doc.y - 10, run.jobKey, 6.9, { mono: true, color: COLOR.ink })
      const stColor = run.status === 'ok' ? COLOR.okText : run.status === 'failed' ? COLOR.critText : COLOR.muted
      doc.text(MARGIN_X + 195, doc.y - 10, run.status.toUpperCase(), 6.8, { bold: true, color: stColor })
      doc.text(MARGIN_X + 245, doc.y - 10, `${run.durationMs} ms`, 6.9, { color: COLOR.muted })
      detailLines.slice(0, 3).forEach((dl, lIdx) => {
        doc.text(MARGIN_X + 300, doc.y - 10 - lIdx * 8.5, dl, 6.8, {
          color: run.error ? COLOR.critText : COLOR.muted,
        })
      })
      doc.y -= rowH
    })
  }

  // -------------------- 7. DATA RETENTION & METHODOLOGY --------------------
  doc.y -= 10
  doc.sectionHeading('7', 'Methodology & Data Retention')
  const notes = [
    '- This PDF is rendered dynamically in memory and attached directly to email. Neither the PDF file nor PDF history records are saved in PostgreSQL or R2.',
    '- Live checks probe connectivity directly during refresh. Provider API metrics (Cloudflare GraphQL, Brevo, cron-job.org) may reflect short provider reporting delays.',
    '- Unavailable metrics reflect actual provider/plan limits (for example, Neon Consumption History v2 is paid-plan only, and Neon Realtime beta exposes no active WebSocket count API).',
    `- Historical trend rollups currently stored in R2: ${input.rollups.length} daily snapshot(s) (capped at 90 days).`,
  ]
  for (const n of notes) {
    for (const wl of wrapText(n, CONTENT_W - 6, 7.2)) {
      doc.ensureSpace(11)
      doc.text(MARGIN_X, doc.y, wl, 7.2, { color: COLOR.muted })
      doc.y -= 9.5
    }
  }

  doc.addFooters(generatedLabel)
  return doc.toUint8Array()
}

function renderServiceBlock(doc: PdfDoc, svc: ServiceReport) {
  const estHeight = 46 + svc.usageBars.length * 20 + svc.metrics.length * 14 + (svc.error ? 16 : 0)
  doc.ensureSpace(Math.min(estHeight, 130))

  // Service header strip
  const meta = statusMeta(svc.status)
  doc.fillRect(MARGIN_X, doc.y - 22, CONTENT_W, 22, COLOR.tintStrong)
  doc.strokeRect(MARGIN_X, doc.y - 22, CONTENT_W, 22, COLOR.line, 0.5)
  doc.text(MARGIN_X + 8, doc.y - 10, svc.name, 9.0, { bold: true, color: COLOR.ink })
  doc.text(MARGIN_X + 8, doc.y - 18.5, `${svc.category}  |  ${svc.planLabel}  |  ${svc.sourceNote}`, 6.6, {
    color: COLOR.muted,
  })
  const bLabel = meta.label
  const bW = approxWidth(bLabel, 6.4, true) + 10
  doc.badge(PAGE_W - MARGIN_X - bW - 6, doc.y - 17, bLabel, meta.text, meta.bg, 6.4)
  doc.y -= 28

  // Summary line
  doc.text(MARGIN_X + 4, doc.y - 3, svc.summary, 7.6, { color: COLOR.ink })
  doc.y -= 12

  if (svc.error) {
    for (const el of wrapText(`Error: ${svc.error}`, CONTENT_W - 12, 7.0)) {
      doc.text(MARGIN_X + 6, doc.y - 2, el, 7.0, { color: COLOR.critText })
      doc.y -= 9.5
    }
  }

  // Usage bars
  for (const bar of svc.usageBars) {
    doc.ensureSpace(20)
    const valStr = bar.pct !== null ? `${bar.used} / ${bar.limit} ${bar.unit} (${bar.pct}%)` : 'Unavailable'
    doc.text(MARGIN_X + 6, doc.y - 2, bar.label, 7.2, { bold: true, color: COLOR.ink })
    doc.text(PAGE_W - MARGIN_X - 6, doc.y - 2, valStr, 7.1, { align: 'right', color: COLOR.muted })
    const barY = doc.y - 9.5
    const barW = CONTENT_W - 12
    doc.fillRect(MARGIN_X + 6, barY, barW, 4.5, COLOR.barTrack)
    if (bar.pct !== null && bar.pct > 0) {
      const fillW = Math.min(barW, Math.max(3, (bar.pct / 100) * barW))
      const fc =
        bar.level === 'critical' ? COLOR.critText : bar.level === 'warning' ? COLOR.warnText : COLOR.okText
      doc.fillRect(MARGIN_X + 6, barY, fillW, 4.5, fc)
    }
    doc.y -= 16
  }

  // Metrics key-value table
  renderKeyValueTable(
    doc,
    svc.metrics.map((m) => ({
      label: m.label,
      value: m.value,
      source: SOURCE_LABEL[m.source],
    })),
  )

  if (svc.limitations.length > 0) {
    doc.y -= 10
    for (const lim of svc.limitations.slice(0, 2)) {
      for (const ll of wrapText(`Note: ${lim}`, CONTENT_W - 12, 6.7)) {
        doc.ensureSpace(10)
        doc.text(MARGIN_X + 6, doc.y, ll, 6.7, { color: COLOR.muted })
        doc.y -= 8.8
      }
    }
  }

  doc.y -= 10
}

function renderKeyValueTable(
  doc: PdfDoc,
  rows: Array<{ label: string; value: string; source: string }>,
) {
  rows.forEach((row, idx) => {
    const valLines = wrapText(row.value, CONTENT_W - 248, 7.2)
    const rowH = Math.max(13.5, valLines.length * 9 + 4.5)
    doc.ensureSpace(rowH + 2)
    if (idx % 2 === 1) doc.fillRect(MARGIN_X, doc.y - rowH, CONTENT_W, rowH, COLOR.tint)
    doc.strokeRect(MARGIN_X, doc.y - rowH, CONTENT_W, rowH, COLOR.line, 0.3)
    doc.text(MARGIN_X + 6, doc.y - 9.5, row.label, 7.1, { color: COLOR.muted })
    valLines.slice(0, 3).forEach((vl, lIdx) => {
      doc.text(MARGIN_X + 178, doc.y - 9.5 - lIdx * 9, vl, 7.1, { bold: true, color: COLOR.ink })
    })
    doc.text(PAGE_W - MARGIN_X - 6, doc.y - 9.5, row.source, 6.3, {
      align: 'right',
      color: COLOR.muted,
    })
    doc.y -= rowH
  })
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}
