import { randomBytes } from 'node:crypto'

export type UploadKind = 'logo' | 'cover' | 'dish' | 'document'

const ALLOWED_IMAGE_TYPES = new Set(['image/webp', 'image/jpeg', 'image/png'])
const ALLOWED_DOC_TYPES = new Set(['application/pdf'])

export const UPLOAD_LIMITS: Record<UploadKind, { maxBytes: number; mimes: Set<string>; folder: string }> = {
  logo: { maxBytes: 2 * 1024 * 1024, mimes: ALLOWED_IMAGE_TYPES, folder: 'branding' },
  cover: { maxBytes: 4 * 1024 * 1024, mimes: ALLOWED_IMAGE_TYPES, folder: 'branding' },
  dish: { maxBytes: 3 * 1024 * 1024, mimes: ALLOWED_IMAGE_TYPES, folder: 'menu' },
  document: { maxBytes: 10 * 1024 * 1024, mimes: ALLOWED_DOC_TYPES, folder: 'docs' },
}

const EXT_BY_MIME: Record<string, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'application/pdf': 'pdf',
}

type R2ObjectBody = {
  body: ReadableStream | ArrayBuffer | Uint8Array | null
  arrayBuffer: () => Promise<ArrayBuffer>
  httpMetadata?: { contentType?: string; cacheControl?: string }
  etag?: string
  size?: number
}

type R2BucketBinding = {
  put: (
    key: string,
    value: ArrayBuffer | Uint8Array | ReadableStream,
    options?: { httpMetadata?: { contentType?: string; cacheControl?: string } },
  ) => Promise<unknown>
  get: (key: string) => Promise<R2ObjectBody | null>
  delete: (key: string | string[]) => Promise<void>
  list?: (options?: {
    prefix?: string
    cursor?: string
    limit?: number
  }) => Promise<{ objects: Array<{ key: string }>; truncated: boolean; cursor?: string }>
}

async function getR2Bucket(): Promise<R2BucketBinding | null> {
  try {
    const cf = await import('@opennextjs/cloudflare')
    const ctx = cf.getCloudflareContext?.() as { env?: { MEDIA_BUCKET?: R2BucketBinding } } | undefined
    return ctx?.env?.MEDIA_BUCKET ?? null
  } catch {
    return null
  }
}

export function buildMediaKey(restaurantId: string, kind: UploadKind, mimeType: string): string {
  const safeRest = restaurantId.replace(/[^a-zA-Z0-9-]/g, '')
  const ext = EXT_BY_MIME[mimeType] ?? 'bin'
  const stamp = randomBytes(6).toString('hex')
  const folder = UPLOAD_LIMITS[kind].folder
  return `restaurants/${safeRest}/${folder}/${kind}-${stamp}.${ext}`
}

export function mediaUrlFromKey(key: string): string {
  const customBase = process.env.NEXT_PUBLIC_MEDIA_URL?.trim().replace(/\/$/, '')
  if (customBase) return `${customBase}/${key}`
  return `/api/media/${key}`
}

export function extractKeyFromMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null
  if (url.startsWith('/api/media/')) return url.slice('/api/media/'.length)
  const customBase = process.env.NEXT_PUBLIC_MEDIA_URL?.trim().replace(/\/$/, '')
  if (customBase && url.startsWith(`${customBase}/`)) return url.slice(customBase.length + 1)
  return null
}

export function isSafeMediaKey(key: string): boolean {
  return (
    key.startsWith('restaurants/') &&
    !key.includes('..') &&
    !key.includes('\\') &&
    /^[a-zA-Z0-9/_.-]+$/.test(key)
  )
}

export async function putMediaObject(input: {
  key: string
  data: Uint8Array
  contentType: string
}): Promise<{ storage: 'r2' | 'local'; url: string }> {
  const bucket = await getR2Bucket()
  const cacheControl = 'public, max-age=31536000, immutable'

  if (bucket) {
    await bucket.put(input.key, input.data, {
      httpMetadata: { contentType: input.contentType, cacheControl },
    })
    return { storage: 'r2', url: mediaUrlFromKey(input.key) }
  }

  // Local dev fallback: store under .data/r2/ when running without Cloudflare R2 bindings.
  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const nodeModule = require('node:module') as typeof import('node:module')
    const req = nodeModule.createRequire(import.meta.url)
    const fs = req('node:fs') as typeof import('node:fs')
    const path = req('node:path') as typeof import('node:path')
    const dest = path.join(process.cwd(), '.data', 'r2', input.key)
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.writeFileSync(dest, input.data)
    return { storage: 'local', url: mediaUrlFromKey(input.key) }
  }

  throw new Error('R2 MEDIA_BUCKET binding is not configured on this deployment.')
}

export async function getMediaObject(key: string): Promise<{
  data: Uint8Array
  contentType: string
  cacheControl: string
} | null> {
  if (!isSafeMediaKey(key)) return null

  const bucket = await getR2Bucket()
  if (bucket) {
    const obj = await bucket.get(key)
    if (!obj) return null
    const buf = await obj.arrayBuffer()
    return {
      data: new Uint8Array(buf),
      contentType: obj.httpMetadata?.contentType ?? inferContentType(key),
      cacheControl: obj.httpMetadata?.cacheControl ?? 'public, max-age=31536000, immutable',
    }
  }

  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const nodeModule = require('node:module') as typeof import('node:module')
    const req = nodeModule.createRequire(import.meta.url)
    const fs = req('node:fs') as typeof import('node:fs')
    const path = req('node:path') as typeof import('node:path')
    const full = path.join(process.cwd(), '.data', 'r2', key)
    if (!fs.existsSync(full)) return null
    return {
      data: new Uint8Array(fs.readFileSync(full)),
      contentType: inferContentType(key),
      cacheControl: 'public, max-age=3600',
    }
  }

  return null
}

export async function deleteMediaObject(key: string | null | undefined): Promise<void> {
  if (!key || !isSafeMediaKey(key)) return
  try {
    const bucket = await getR2Bucket()
    if (bucket) {
      await bucket.delete(key)
      return
    }
    if (process.env.NODE_ENV !== 'production') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const nodeModule = require('node:module') as typeof import('node:module')
      const req = nodeModule.createRequire(import.meta.url)
      const fs = req('node:fs') as typeof import('node:fs')
      const path = req('node:path') as typeof import('node:path')
      const full = path.join(process.cwd(), '.data', 'r2', key)
      if (fs.existsSync(full)) fs.unlinkSync(full)
    }
  } catch {
    /* non-fatal cleanup */
  }
}

/**
 * Deletes every uploaded media object stored under `restaurants/<restaurantId>/`
 * in Cloudflare R2 (or local `.data/r2/` in dev). Safe & idempotent.
 */
export async function deleteRestaurantMediaPrefix(restaurantId: string): Promise<number> {
  const safeRest = restaurantId.replace(/[^a-zA-Z0-9-]/g, '')
  if (!safeRest || safeRest.length < 6) return 0
  const prefix = `restaurants/${safeRest}/`
  let deleted = 0

  try {
    const bucket = await getR2Bucket()
    if (bucket && typeof bucket.list === 'function') {
      let cursor: string | undefined
      do {
        const page = await bucket.list({ prefix, cursor, limit: 1000 })
        const keys = page.objects.map((o) => o.key).filter(isSafeMediaKey)
        if (keys.length > 0) {
          await bucket.delete(keys)
          deleted += keys.length
        }
        cursor = page.truncated ? page.cursor : undefined
      } while (cursor)
      return deleted
    }

    if (process.env.NODE_ENV !== 'production') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const nodeModule = require('node:module') as typeof import('node:module')
      const req = nodeModule.createRequire(import.meta.url)
      const fs = req('node:fs') as typeof import('node:fs')
      const path = req('node:path') as typeof import('node:path')
      const dir = path.join(process.cwd(), '.data', 'r2', 'restaurants', safeRest)
      if (fs.existsSync(dir)) {
        const countFiles = (d: string): number => {
          let total = 0
          for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
            const full = path.join(d, entry.name)
            total += entry.isDirectory() ? countFiles(full) : 1
          }
          return total
        }
        deleted = countFiles(dir)
        fs.rmSync(dir, { recursive: true, force: true })
      }
    }
  } catch {
    /* non-fatal cleanup */
  }
  return deleted
}

export type ExportedMediaObject = {
  key: string
  contentType: string
  size: number
  base64: string
}

function uint8ToBase64(bytes: Uint8Array): string {
  // Chunked conversion works safely across Cloudflare Workers & Node without stack overflow
  const chunkSize = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode(...slice)
  }
  return btoa(binary)
}

export function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

/**
 * Lists and exports all uploaded media objects under `restaurants/<restaurantId>/`
 * as base64 entries for self-contained JSON backups. Caps inline size to protect
 * Cloudflare Workers memory limits.
 */
export async function exportRestaurantMedia(
  restaurantId: string,
  maxTotalBytes = 25 * 1024 * 1024,
): Promise<{ items: ExportedMediaObject[]; omitted: number; totalBytes: number }> {
  const safeRest = restaurantId.replace(/[^a-zA-Z0-9-]/g, '')
  if (!safeRest || safeRest.length < 6) {
    return { items: [], omitted: 0, totalBytes: 0 }
  }
  const prefix = `restaurants/${safeRest}/`
  const keys: string[] = []

  try {
    const bucket = await getR2Bucket()
    if (bucket && typeof bucket.list === 'function') {
      let cursor: string | undefined
      do {
        const page = await bucket.list({ prefix, cursor, limit: 1000 })
        for (const obj of page.objects) {
          if (isSafeMediaKey(obj.key)) keys.push(obj.key)
        }
        cursor = page.truncated ? page.cursor : undefined
      } while (cursor)
    } else if (process.env.NODE_ENV !== 'production') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const nodeModule = require('node:module') as typeof import('node:module')
      const req = nodeModule.createRequire(import.meta.url)
      const fs = req('node:fs') as typeof import('node:fs')
      const path = req('node:path') as typeof import('node:path')
      const baseDir = path.join(process.cwd(), '.data', 'r2')
      const dir = path.join(baseDir, 'restaurants', safeRest)
      if (fs.existsSync(dir)) {
        const walk = (d: string) => {
          for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
            const full = path.join(d, entry.name)
            if (entry.isDirectory()) {
              walk(full)
            } else {
              const rel = path.relative(baseDir, full).replace(/\\/g, '/')
              if (isSafeMediaKey(rel)) keys.push(rel)
            }
          }
        }
        walk(dir)
      }
    }
  } catch {
    return { items: [], omitted: 0, totalBytes: 0 }
  }

  const items: ExportedMediaObject[] = []
  let totalBytes = 0
  let omitted = 0

  for (const key of keys) {
    const obj = await getMediaObject(key)
    if (!obj) continue
    if (totalBytes + obj.data.byteLength > maxTotalBytes) {
      omitted += 1
      continue
    }
    totalBytes += obj.data.byteLength
    items.push({
      key,
      contentType: obj.contentType,
      size: obj.data.byteLength,
      base64: uint8ToBase64(obj.data),
    })
  }

  return { items, omitted, totalBytes }
}

function inferContentType(key: string): string {
  const lower = key.toLowerCase()
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.pdf')) return 'application/pdf'
  return 'application/octet-stream'
}

export async function r2IsConfigured(): Promise<boolean> {
  return Boolean(await getR2Bucket())
}

/* ------------------------------------------------------------------ */
/* Private internal JSON store (never exposed via /api/media/...)      */
/* ------------------------------------------------------------------ */

export function isSafeInfraKey(key: string): boolean {
  return (
    key.startsWith('infra/') &&
    key.endsWith('.json') &&
    !key.includes('..') &&
    !key.includes('\\') &&
    /^[a-zA-Z0-9/_.-]+$/.test(key)
  )
}

export async function getPrivateJson<T>(key: string): Promise<T | null> {
  if (!isSafeInfraKey(key)) return null
  try {
    const bucket = await getR2Bucket()
    if (bucket) {
      const obj = await bucket.get(key)
      if (!obj) return null
      const buf = await obj.arrayBuffer()
      return JSON.parse(new TextDecoder().decode(buf)) as T
    }

    if (process.env.NODE_ENV !== 'production') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const nodeModule = require('node:module') as typeof import('node:module')
      const req = nodeModule.createRequire(import.meta.url)
      const fs = req('node:fs') as typeof import('node:fs')
      const path = req('node:path') as typeof import('node:path')
      const full = path.join(process.cwd(), '.data', 'r2', key)
      if (!fs.existsSync(full)) return null
      return JSON.parse(fs.readFileSync(full, 'utf8')) as T
    }
  } catch {
    return null
  }
  return null
}

export async function putPrivateJson(key: string, value: unknown): Promise<'r2' | 'local' | 'skipped'> {
  if (!isSafeInfraKey(key)) return 'skipped'
  const payload = new TextEncoder().encode(JSON.stringify(value))
  try {
    const bucket = await getR2Bucket()
    if (bucket) {
      await bucket.put(key, payload, {
        httpMetadata: {
          contentType: 'application/json',
          cacheControl: 'private, no-store',
        },
      })
      return 'r2'
    }

    if (process.env.NODE_ENV !== 'production') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const nodeModule = require('node:module') as typeof import('node:module')
      const req = nodeModule.createRequire(import.meta.url)
      const fs = req('node:fs') as typeof import('node:fs')
      const path = req('node:path') as typeof import('node:path')
      const dest = path.join(process.cwd(), '.data', 'r2', key)
      fs.mkdirSync(path.dirname(dest), { recursive: true })
      fs.writeFileSync(dest, payload)
      return 'local'
    }
  } catch {
    return 'skipped'
  }
  return 'skipped'
}
