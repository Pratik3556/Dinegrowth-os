import { NextResponse, type NextRequest } from 'next/server'

/**
 * Host-aware isolation between:
 *  - agency.dinegrowth.in -> Agency Command Center (/agency, /api/agency) AND switched sub-account /dashboard
 *  - app.dinegrowth.in    -> Client Restaurant OS (/agency & /api/agency return 404!)
 *  - localhost            -> Allows both for local development (auth cookies remain strictly separate)
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const hostHeader = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? ''
  const host = hostHeader.split(':')[0]!.toLowerCase()

  const isLocal = host === 'localhost' || host === '127.0.0.1'
  const isAgencyHost = host.startsWith('agency.')

  if (isAgencyHost) {
    if (pathname === '/') {
      return NextResponse.redirect(new URL('/agency', request.url))
    }
    if (pathname === '/login') {
      return NextResponse.redirect(new URL('/agency/login', request.url))
    }
    if (pathname.startsWith('/signup') || pathname.startsWith('/onboarding')) {
      return NextResponse.redirect(new URL('/agency', request.url))
    }
    // Allow /dashboard/** only when an agency session cookie is present (verified server-side in getContext()).
    if (pathname.startsWith('/dashboard') && !request.cookies.get('dg_agency_session')?.value) {
      return NextResponse.redirect(new URL('/agency/login', request.url))
    }
    return NextResponse.next()
  }

  // On client domain (app.dinegrowth.in or workers.dev), completely hide agency routes!
  if (!isLocal && (pathname === '/agency' || pathname.startsWith('/agency/') || pathname.startsWith('/api/agency'))) {
    return new NextResponse('Not Found', { status: 404 })
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon\\.svg|logo\\.webp|images/).*)'],
}
