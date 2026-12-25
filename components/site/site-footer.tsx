import Image from 'next/image'
import Link from 'next/link'
import { MessageCircle, Phone } from 'lucide-react'
import type { PublicRestaurantView } from '@/lib/services/public'
import { formatPhoneDisplay } from '@/lib/phone'

export function SiteFooter({
  restaurant,
  whatsappHref,
}: {
  restaurant: PublicRestaurantView
  whatsappHref: string
}) {
  return (
    <footer id="visit" className="scroll-mt-20 border-t border-line bg-[#1f1312] px-5 py-12 text-paper sm:px-8">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-soft/85">Visit us</p>
          <p className="font-display mt-2 text-[28px] leading-tight text-white">
            {restaurant.name}
          </p>
          <p className="mt-1 text-[14px] text-white/70">
            {[restaurant.locality, restaurant.city].filter(Boolean).join(', ')}
          </p>
          <p className="mt-3 text-[13.5px] text-white/70">{restaurant.operatingHours}</p>
          <p className="mt-1 font-mono text-[13px] text-white/70">{formatPhoneDisplay(restaurant.phone)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <a href={`tel:${restaurant.phone}`} className="dg-btn border border-white/30 text-white hover:border-white/70 hover:bg-white/10">
            <Phone className="size-4" aria-hidden="true" /> Call
          </a>
          <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="dg-btn bg-white text-ink hover:bg-paper">
            <MessageCircle className="size-4" aria-hidden="true" /> WhatsApp
          </a>
        </div>
      </div>
      <div className="mx-auto mt-10 flex w-full max-w-5xl flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5 text-[12px] text-white/55">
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
