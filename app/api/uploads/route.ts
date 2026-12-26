import { getContext } from '@/lib/auth/context'
import { getSessionUser } from '@/lib/auth/session'
import { can } from '@/lib/permissions'
import {
  UPLOAD_LIMITS,
  buildMediaKey,
  putMediaObject,
  type UploadKind,
} from '@/lib/storage/r2'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const context = await getContext()
  const sessionUser = context?.user ?? (await getSessionUser())
  if (!sessionUser) {
    return Response.json({ error: 'Please sign in to upload files.' }, { status: 401 })
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return Response.json({ error: 'Invalid upload request.' }, { status: 400 })
  }

  const kindRaw = String(form.get('kind') ?? 'dish')
  if (!(kindRaw in UPLOAD_LIMITS)) {
    return Response.json({ error: 'Invalid upload kind.' }, { status: 400 })
  }
  const kind = kindRaw as UploadKind

  // Before an outlet is created (during /onboarding), allow signed-in users to upload logo & cover only.
  if (context) {
    const requiredCap = kind === 'dish' ? 'menu:write' : 'settings:write'
    if (!can(context.role, requiredCap)) {
      return Response.json({ error: 'You do not have permission to upload this asset.' }, { status: 403 })
    }
  } else if (kind !== 'logo' && kind !== 'cover') {
    return Response.json({ error: 'Finish creating your outlet before uploading this file.' }, { status: 403 })
  }

  const file = form.get('file')
  if (!(file instanceof File)) {
    return Response.json({ error: 'Please choose a file to upload.' }, { status: 400 })
  }

  const rule = UPLOAD_LIMITS[kind]
  if (!rule.mimes.has(file.type)) {
    return Response.json(
      { error: kind === 'document' ? 'Only PDF files are allowed.' : 'Only WebP, JPEG or PNG images are allowed.' },
      { status: 400 },
    )
  }
  if (file.size === 0 || file.size > rule.maxBytes) {
    const mb = Math.round((rule.maxBytes / 1024 / 1024) * 10) / 10
    return Response.json({ error: `File must be smaller than ${mb} MB.` }, { status: 400 })
  }

  try {
    const arrayBuffer = await file.arrayBuffer()
    const scopeId = context ? context.restaurant.id : `onboarding-${sessionUser.id}`
    const key = buildMediaKey(scopeId, kind, file.type)
    const saved = await putMediaObject({
      key,
      data: new Uint8Array(arrayBuffer),
      contentType: file.type,
    })

    return Response.json(
      { ok: true, key, url: saved.url, storage: saved.storage },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.log('[v0] upload failed:', (error as Error).message)
    return Response.json(
      { error: 'Upload storage is not ready yet. Check Cloudflare R2 binding configuration.' },
      { status: 503 },
    )
  }
}
