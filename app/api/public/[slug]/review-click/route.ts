import { NextResponse } from 'next/server'
import { getPublicRestaurant } from '@/lib/services/public'
import { isDemoSlug } from '@/lib/demo-outlet'
import { resolveReviewRedirect } from '@/lib/services/review'
import { resolveAppUrl } from '@/lib/urls'

/** One-tap Google review hand-off for 4-5 star guests. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const appUrl = resolveAppUrl(request.headers)
  const feedbackId = new URL(request.url).searchParams.get('f') ?? ''

  if (isDemoSlug(slug)) {
    return NextResponse.redirect(`${appUrl}/r/${slug}/review`, { status: 302 })
  }

  const restaurant = await getPublicRestaurant(slug)
  if (!restaurant || !feedbackId) {
    return NextResponse.redirect(`${appUrl}/r/${slug}/review`, { status: 302 })
  }

  const destination = await resolveReviewRedirect(restaurant, feedbackId)
  if (!destination) {
    return NextResponse.redirect(`${appUrl}/r/${slug}`, { status: 302 })
  }
  return NextResponse.redirect(destination, { status: 302 })
}
