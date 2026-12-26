import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ReviewExperience } from '@/components/site/review-experience'
import { getPublicRestaurant } from '@/lib/services/public'
import { DEMO_RESTAURANT_VIEW, isDemoSlug } from '@/lib/demo-outlet'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  if (isDemoSlug(slug)) {
    return {
      title: `Rate your visit — ${DEMO_RESTAURANT_VIEW.name} (Demo)`,
      robots: { index: false, follow: false },
    }
  }
  const restaurant = await getPublicRestaurant(slug)
  return {
    title: restaurant ? `How was your visit to ${restaurant.name}?` : 'Rate your visit',
    description: 'Rate your visit in one tap — feedback goes straight to the owners.',
    robots: { index: false, follow: false },
  }
}

export default async function ReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ b?: string }>
}) {
  const { slug } = await params
  const query = await searchParams
  if (isDemoSlug(slug)) {
    return (
      <ReviewExperience
        slug={DEMO_RESTAURANT_VIEW.slug}
        restaurantName={`${DEMO_RESTAURANT_VIEW.name} (Sandbox Demo)`}
        googleConfigured={false}
        bookingCode={query.b?.slice(0, 24)}
      />
    )
  }
  const restaurant = await getPublicRestaurant(slug)
  if (!restaurant) notFound()

  return (
    <ReviewExperience
      slug={restaurant.slug}
      restaurantName={restaurant.name}
      googleConfigured={Boolean(restaurant.googleReviewUrl)}
      bookingCode={query.b?.slice(0, 24)}
    />
  )
}
