'use client'

import { useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, FileJson, Upload } from 'lucide-react'
import { Modal } from '@/components/ui/modal'
import { toast } from '@/components/ui/toast'

type ParsedBackupPreview = {
  raw: Record<string, unknown>
  restaurantId: string
  slug: string
  name: string
  city: string
  exportedAt: string
  fileSizeBytes: number
  counts: {
    menuItems: number
    menuCategories: number
    tables: number
    orders: number
    guests: number
    bookings: number
    reviews: number
    staff: number
    financeEntries: number
    mediaFiles: number
    mediaOmitted: number
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function asCount(value: unknown): number {
  if (Array.isArray(value)) return value.length
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0
}

export function RestoreBackupModal({
  targetAccount,
  onClose,
  onRestored,
}: {
  targetAccount?: { id: string; slug: string; name: string }
  onClose: () => void
  onRestored: (result: {
    restaurantId: string
    slug: string
    name: string
    mode: 'recreated' | 'restored_into_existing'
  }) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<ParsedBackupPreview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [restoring, setRestoring] = useState(false)
  const [confirmedOverwrite, setConfirmedOverwrite] = useState(false)

  async function handleFileSelect(file: File | undefined) {
    if (!file) return
    setError(null)
    setPreview(null)
    setConfirmedOverwrite(false)

    try {
      const text = await file.text()
      const parsed = JSON.parse(text) as Record<string, unknown>

      if (parsed.format !== 'dinegrowth-backup' || parsed.version !== 1) {
        setError('This file is not a valid DineGrowth backup (.json).')
        return
      }

      const source = (parsed.source ?? {}) as Record<string, unknown>
      const tables = (parsed.tables ?? {}) as Record<string, unknown>
      const media = Array.isArray(parsed.media) ? parsed.media : []
      const mediaMeta = (parsed.mediaMeta ?? {}) as Record<string, unknown>

      if (!source.restaurantId || !source.slug || !source.name || !tables.restaurant) {
        setError('Backup file is incomplete or missing outlet details.')
        return
      }

      setPreview({
        raw: parsed,
        restaurantId: String(source.restaurantId),
        slug: String(source.slug),
        name: String(source.name),
        city: String(source.city ?? ''),
        exportedAt: String(parsed.exportedAt ?? ''),
        fileSizeBytes: file.size,
        counts: {
          menuCategories: asCount(tables.menuCategories),
          menuItems: asCount(tables.menuItems),
          tables: asCount(tables.restaurantTables),
          orders: asCount(tables.orders),
          guests: asCount(tables.guests),
          bookings: asCount(tables.bookings),
          reviews: asCount(tables.feedbackResponses),
          staff: asCount(tables.restaurantMembers),
          financeEntries: asCount(tables.financeEntries),
          mediaFiles: media.length,
          mediaOmitted: asCount(mediaMeta.omitted),
        },
      })
    } catch {
      setError('Could not read backup file. Please upload a valid DineGrowth JSON backup.')
    }
  }

  async function handleRestore() {
    if (!preview) return
    setRestoring(true)
    setError(null)
    try {
      const res = await fetch('/api/agency/backups/restore', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          backup: preview.raw,
          ...(targetAccount ? { targetRestaurantId: targetAccount.id } : {}),
        }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        error?: string
        restaurantId?: string
        slug?: string
        name?: string
        mode?: 'recreated' | 'restored_into_existing'
        restoredMedia?: number
        skippedMedia?: number
      }
      if (!res.ok || !json.ok || !json.restaurantId || !json.slug || !json.mode) {
        setError(json.error ?? 'Could not restore backup.')
        return
      }
      const mediaNote =
        (json.restoredMedia ?? 0) > 0 ? ` · ${json.restoredMedia} images restored` : ''
      toast.success(
        json.mode === 'recreated'
          ? `Restored ${json.name ?? json.slug} (/${json.slug})${mediaNote}.`
          : `Backup restored into ${json.name ?? json.slug}${mediaNote}.`,
        5500,
      )
      onRestored({
        restaurantId: json.restaurantId,
        slug: json.slug,
        name: json.name ?? json.slug,
        mode: json.mode,
      })
    } catch {
      setError('Network error while restoring backup. Please try again.')
    } finally {
      setRestoring(false)
    }
  }

  const requiresOverwriteCheck = Boolean(targetAccount)
  const canSubmit = Boolean(preview) && !restoring && (!requiresOverwriteCheck || confirmedOverwrite)

  return (
    <Modal
      eyebrow={targetAccount ? 'Restore into sub-account' : 'Agency backup restore'}
      title={targetAccount ? `Restore backup to ${targetAccount.name}` : 'Restore restaurant from backup'}
      onClose={() => {
        if (!restoring) onClose()
      }}
      widthClass="max-w-lg"
    >
      <p className="text-[13px] leading-relaxed text-muted">
        {targetAccount ? (
          <>
            Upload a DineGrowth <strong className="font-mono text-ink">.json</strong> backup file to restore menus, tables, floor plan, QR &amp; UPI config, orders, guests, reviews, finance, staff logins, and uploaded images into{' '}
            <strong className="text-ink">/{targetAccount.slug}</strong>.
          </>
        ) : (
          <>
            Upload a DineGrowth <strong className="font-mono text-ink">.json</strong> backup file to recreate a deleted sub-account (or refresh an existing one) with all records, staff logins, and uploaded images intact.
          </>
        )}
      </p>

      <input
        ref={inputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          void handleFileSelect(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={restoring}
        className="mt-4 flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-paper/70 px-4 py-6 text-center transition-colors hover:border-ink/40 hover:bg-paper"
      >
        <div className="flex size-10 items-center justify-center rounded-full border border-line bg-white text-ink">
          {preview ? <FileJson className="size-5" /> : <Upload className="size-5" />}
        </div>
        <div>
          <p className="text-[13px] font-medium text-ink">
            {preview ? `Selected: ${preview.name} (/${preview.slug})` : 'Choose backup file (.json)'}
          </p>
          <p className="mt-0.5 text-[11.5px] text-muted">
            {preview
              ? `${formatBytes(preview.fileSizeBytes)} · click to choose a different file`
              : 'Downloaded from Agency → Sub-Account → Download Backup'}
          </p>
        </div>
      </button>

      {preview ? (
        <div className="mt-4 rounded-xl border border-line bg-paper/60 p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[13.5px] font-semibold text-ink">{preview.name}</p>
              <p className="text-[11.5px] text-muted">
                /{preview.slug}
                {preview.city ? ` · ${preview.city}` : ''}
                {preview.exportedAt
                  ? ` · Backed up ${new Date(preview.exportedAt).toLocaleString('en-IN', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}`
                  : ''}
              </p>
            </div>
            <CheckCircle2 className="size-4 shrink-0 text-[#1f6a32]" aria-hidden="true" />
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 text-[11.5px] sm:grid-cols-5">
            {[
              { label: 'Dishes', value: preview.counts.menuItems },
              { label: 'Tables', value: preview.counts.tables },
              { label: 'Orders', value: preview.counts.orders },
              { label: 'Guests', value: preview.counts.guests },
              { label: 'Staff', value: preview.counts.staff },
              { label: 'Bookings', value: preview.counts.bookings },
              { label: 'Reviews', value: preview.counts.reviews },
              { label: 'Finance', value: preview.counts.financeEntries },
              { label: 'Images', value: preview.counts.mediaFiles },
              { label: 'Categories', value: preview.counts.menuCategories },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-center"
              >
                <p className="text-[13px] font-semibold text-ink tabular-nums">{stat.value}</p>
                <p className="text-[10.5px] text-muted">{stat.label}</p>
              </div>
            ))}
          </div>

          {preview.counts.mediaOmitted > 0 ? (
            <p className="mt-2.5 flex items-center gap-1.5 text-[11.5px] text-amber-800">
              <AlertTriangle className="size-3.5 shrink-0" />
              {preview.counts.mediaOmitted} large media files exceeded the 25 MB inline backup limit.
            </p>
          ) : null}

          {targetAccount && preview.slug !== targetAccount.slug ? (
            <p className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-amber-300/70 bg-amber-50 px-2.5 py-2 text-[11.5px] text-amber-900">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              <span>
                This backup is from <strong className="font-mono">/{preview.slug}</strong>, and you are restoring it into{' '}
                <strong className="font-mono">/{targetAccount.slug}</strong>. The outlet slug will stay{' '}
                <strong className="font-mono">/{targetAccount.slug}</strong>.
              </span>
            </p>
          ) : null}

          {requiresOverwriteCheck ? (
            <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-lg border border-line bg-white px-2.5 py-2 text-[12px] text-ink">
              <input
                type="checkbox"
                checked={confirmedOverwrite}
                onChange={(e) => setConfirmedOverwrite(e.target.checked)}
                className="mt-0.5 size-4 shrink-0 rounded border-line accent-ink"
              />
              <span>
                Replace current data inside <strong className="font-mono">/{targetAccount?.slug}</strong> with this backup.
              </span>
            </label>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p className="mt-3 rounded-lg border border-red/25 bg-red/[0.06] px-3 py-2 text-[12.5px] font-medium text-red">
          {error}
        </p>
      ) : null}

      <div className="mt-5 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={restoring}
          className="dg-btn dg-btn-outline dg-btn-sm"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!canSubmit}
          onClick={() => void handleRestore()}
          className="dg-btn dg-btn-primary dg-btn-sm"
        >
          {restoring ? 'Restoring backup…' : targetAccount ? 'Restore into outlet' : 'Restore sub-account'}
        </button>
      </div>
    </Modal>
  )
}
