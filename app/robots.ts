import type { MetadataRoute } from 'next'

const base = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://app.dinegrowth.in').replace(/\/$/, '')

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/r/'],
        disallow: ['/dashboard', '/api/', '/auth/', '/onboarding', '/login', '/go/'],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  }
}
