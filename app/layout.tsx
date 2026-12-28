import type { Metadata, Viewport } from 'next'
import { TopProgressBar } from '@/components/ui/top-progress'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'https://app.dinegrowth.in'),
  title: {
    default: 'DineGrowth — Restaurant growth, simplified.',
    template: '%s · DineGrowth',
  },
  description:
    'Multi-outlet restaurant growth OS for Indian restaurants, cafés, bakeries and cloud kitchens — direct table bookings, WhatsApp automations, Google reviews and a guest CRM.',
  applicationName: 'DineGrowth',
  authors: [{ name: 'DineGrowth' }],
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/logo.webp', type: 'image/webp' },
    ],
    apple: [{ url: '/logo.webp' }],
    shortcut: '/favicon.svg',
  },
  openGraph: {
    title: 'DineGrowth',
    description:
      'Direct table bookings, WhatsApp follow-ups, Google reviews and a +91 phone-first guest CRM for Indian restaurants.',
    type: 'website',
    siteName: 'DineGrowth',
    images: [{ url: '/logo.webp', width: 160, height: 160, alt: 'DineGrowth' }],
  },
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#f8f6f2',
  userScalable: true,
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en-IN" className="scroll-smooth bg-paper">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Newsreader:ital,opsz,wght@0,6..72,400..600;1,6..72,400..500&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body
        suppressHydrationWarning
        className="bg-paper font-sans text-ink antialiased selection:bg-soft/70 selection:text-ink"
      >
        <TopProgressBar />
        {children}
      </body>
    </html>
  )
}
