import { MarketingHeader } from '@/components/marketing/header'
import { MarketingHero } from '@/components/marketing/hero'
import { MarketingModules } from '@/components/marketing/modules'
import {
  MarketingComparison,
  MarketingFaq,
  MarketingOutcomeMarquee,
  MarketingRoles,
} from '@/components/marketing/landing-extras'
import { MarketingHow, MarketingPricing } from '@/components/marketing/how-and-pricing'
import { MarketingCta, MarketingFooter } from '@/components/marketing/footer'
import { getSessionUser } from '@/lib/auth/session'

export default async function LandingPage() {
  const user = await getSessionUser().catch(() => null)

  return (
    <div className="min-h-screen bg-paper">
      <MarketingHeader signedIn={Boolean(user)} />
      <main>
        <MarketingHero signedIn={Boolean(user)} />
        <MarketingOutcomeMarquee />
        <MarketingModules />
        <MarketingRoles />
        <MarketingComparison />
        <MarketingHow />
        <MarketingPricing />
        <MarketingFaq />
        <MarketingCta />
      </main>
      <MarketingFooter />
    </div>
  )
}
