import Image from 'next/image'
import Link from 'next/link'
import { Globe, Phone } from 'lucide-react'
import { WhatsAppIcon } from '@/components/ui/whatsapp-icon'
import type { PublicRestaurantView } from '@/lib/services/public'
import type { RestaurantSocialLinks } from '@/lib/branding'
import { formatPhoneDisplay } from '@/lib/phone'

const SOCIAL_LABELS: Array<{ key: keyof RestaurantSocialLinks; label: string }> = [
  { key: 'instagram', label: 'Instagram' },
  { key: 'facebook', label: 'Facebook' },
  { key: 'twitter', label: 'X' },
  { key: 'youtube', label: 'YouTube' },
  { key: 'zomato', label: 'Zomato' },
  { key: 'swiggy', label: 'Swiggy' },
  { key: 'tripadvisor', label: 'TripAdvisor' },
  { key: 'website', label: 'Website' },
]

export function SiteFooter({
  restaurant,
  whatsappHref,
  socialLinks,
}: {
  restaurant: PublicRestaurantView
  whatsappHref: string
  socialLinks?: RestaurantSocialLinks | null
}) {
  const activeSocials = socialLinks
    ? SOCIAL_LABELS.filter((item) => Boolean(socialLinks[item.key]))
    : []

  return (
    <footer id="visit" className="scroll-mt-20 border-t border-line bg-[#1f1312] px-5 pb-28 pt-12 text-paper sm:px-8 lg:px-12 xl:px-16">
      <div className="flex w-full flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-soft/85">Visit us</p>
          <p className="font-display mt-2 text-[28px] leading-tight text-white">
            {restaurant.name}
          </p>
          <p className="mt-1 text-[14px] text-white/70">
            {[restaurant.locality, restaurant.city].filter(Boolean).join(', ')}
          </p>
          {restaurant.operatingHours ? (
            <p className="mt-3 text-[13.5px] text-white/70">{restaurant.operatingHours}</p>
          ) : null}
          <p className="mt-1 font-mono text-[13px] text-white/70">{formatPhoneDisplay(restaurant.phone)}</p>

          {activeSocials.length > 0 ? (
            <div className="mt-5 flex flex-wrap gap-2">
              {activeSocials.map((s) => (
                <a
                  key={s.key}
                  href={socialLinks![s.key]!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-3 py-1 text-[12px] font-medium text-white/85 transition-colors hover:border-white/60 hover:text-white"
                >
                  {s.key === 'website' ? <Globe className="size-3" aria-hidden="true" /> : null}
                  {s.label}
                </a>
              ))}
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <a href={`tel:${restaurant.phone}`} className="dg-btn border border-white/30 text-white hover:border-white/70 hover:bg-white/10">
            <Phone className="size-4" aria-hidden="true" /> Call
          </a>
          <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="dg-btn bg-white text-ink hover:bg-paper">
            <WhatsAppIcon className="size-4" /> WhatsApp
          </a>
        </div>
      </div>
      <div className="mt-10 flex w-full flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5 text-[12px] text-white/55">
        <span>
          © {new Date().getFullYear()} {restaurant.name}
        </span>
        <Link href="/" className="inline-flex items-center gap-2 font-medium text-white/75 transition-colors hover:text-white">
          <Image src="/logo.webp" alt="DineGrowth" width={20} height={20} className="size-5 rounded-[5px] object-cover ring-1 ring-white/20" />
          <span>Powered by DineGrowth</span>
        </Link>
      </div>
    </footer>
  )
}
