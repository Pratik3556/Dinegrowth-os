import { getMediaObject } from '@/lib/storage/r2'

export const dynamic = 'force-dynamic'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string[] }> },
) {
  const { key: parts } = await params
  const key = parts.join('/')
  const object = await getMediaObject(key)
  if (!object) return new Response('Not found', { status: 404 })

  return new Response(new Uint8Array(object.data), {
    status: 200,
    headers: {
      'Content-Type': object.contentType,
      'Cache-Control': object.cacheControl,
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
