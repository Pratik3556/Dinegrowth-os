/** Public origin for links we put in emails, QR codes and the digest. */
export function resolveAppUrl(headerList?: Headers): string {
  const fromHeaders = (() => {
    if (!headerList) return null
    const explicit = headerList.get('origin')
    if (explicit && /^https?:\/\//.test(explicit)) return explicit
    const host = headerList.get('x-forwarded-host') ?? headerList.get('host')
    if (!host) return null
    const cfVisitor = headerList.get('cf-visitor')
    const cfProto = cfVisitor?.includes('"https"') ? 'https' : cfVisitor?.includes('"http"') ? 'http' : null
    const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1')
    const proto = headerList.get('x-forwarded-proto') ?? cfProto ?? (isLocal ? 'http' : 'https')
    return `${proto}://${host}`
  })()

  if (fromHeaders) return fromHeaders.replace(/\/$/, '')
  const envUrl = process.env.NEXT_PUBLIC_APP_URL ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null)
  return (envUrl ?? 'http://localhost:3000').replace(/\/$/, '')
}

export function goLink(appUrl: string, code: string): string {
  return `${appUrl}/go/${code}`
}

export function publicSiteUrl(appUrl: string, slug: string): string {
  return `${appUrl}/r/${slug}`
}
