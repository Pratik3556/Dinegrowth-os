import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ReviewExperience } from '@/components/site/review-experience'
import { getPublicRestaurant } from '@/lib/services/public'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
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
