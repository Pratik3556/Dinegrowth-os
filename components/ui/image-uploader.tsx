'use client'

import { useRef, useState } from 'react'
import { ImagePlus, Loader2, Trash2, UploadCloud } from 'lucide-react'
import { compressImageForUpload } from '@/lib/media/compress'
import type { UploadKind } from '@/lib/storage/r2'
import { cn } from '@/lib/utils'

export function ImageUploader({
  label,
  hint,
  kind,
  value,
  onChange,
  required = false,
  aspect = 'cover',
}: {
  label: string
  hint?: string
  kind: UploadKind
  value: string
  onChange: (url: string) => void
  required?: boolean
  aspect?: 'square' | 'cover'
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  async function handleFile(file: File | undefined) {
    if (!file) return
    setError('')
    setUploading(true)
    try {
      const compressed =
        kind === 'document'
          ? file
          : await compressImageForUpload(file, {
              maxWidth: kind === 'logo' ? 512 : 1440,
              maxHeight: kind === 'logo' ? 512 : 960,
              quality: kind === 'logo' ? 0.9 : 0.84,
            })

      const form = new FormData()
      form.append('kind', kind)
      form.append('file', compressed)

      const response = await fetch('/api/uploads', { method: 'POST', body: form })
      const data = (await response.json()) as { ok?: boolean; url?: string; error?: string }
      if (!response.ok || !data.url) {
        setError(data.error ?? 'Could not upload file. Please try again.')
        return
      }
      onChange(data.url)
    } catch {
      setError('Upload failed. Check your connection and try again.')
    } finally {
      setUploading(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const boxClass = aspect === 'square' ? 'size-28 rounded-2xl' : 'h-36 w-full rounded-2xl'

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-ink">
          {label}
          {required ? <span className="ml-1 text-red">*</span> : null}
        </span>
        {hint ? <span className="text-[11.5px] text-muted">{hint}</span> : null}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/webp,image/jpeg,image/png"
        className="sr-only"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />

      <div className={cn('flex items-start gap-4', aspect === 'cover' ? 'flex-col' : 'flex-row items-center')}>
        {value ? (
          <div className={cn('group relative overflow-hidden border border-line bg-stone', boxClass)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value}
              alt={label}
              className="size-full object-cover"
            />
            <div className="absolute inset-0 flex items-center justify-center gap-2 bg-[#1f100f]/45 opacity-0 transition-opacity group-hover:opacity-100">
              <button
                type="button"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
                className="inline-flex size-8 items-center justify-center rounded-full bg-white text-ink shadow-sm hover:bg-paper"
                title="Replace image"
              >
                <UploadCloud className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={() => onChange('')}
                className="inline-flex size-8 items-center justify-center rounded-full bg-white text-red shadow-sm hover:bg-paper"
                title="Remove image"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className={cn(
              'flex flex-col items-center justify-center gap-2 border border-dashed border-[#cfc4b9] bg-paper text-muted transition-colors hover:border-red hover:bg-white hover:text-ink',
              boxClass,
            )}
          >
            {uploading ? (
              <Loader2 className="size-5 animate-spin text-red" aria-hidden="true" />
            ) : (
              <ImagePlus className="size-5" strokeWidth={1.6} aria-hidden="true" />
            )}
            <span className="px-2 text-center text-[11.5px] font-medium">
              {uploading ? 'Uploading…' : aspect === 'square' ? 'Upload logo' : 'Click to upload cover image'}
            </span>
          </button>
        )}

        {aspect === 'square' ? (
          <div className="grid gap-1.5 text-[12px] text-muted">
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className="dg-btn dg-btn-outline dg-btn-sm w-fit"
            >
              {uploading ? 'Compressing…' : value ? 'Replace logo' : 'Choose image'}
            </button>
            <span>Square PNG, JPG or WebP · auto-optimized.</span>
          </div>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="text-[12px] font-medium text-red">
          {error}
        </p>
      ) : null}
    </div>
  )
}
