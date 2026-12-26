'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check, ExternalLink } from 'lucide-react'
import { ImageUploader } from '@/components/ui/image-uploader'
import {
  saveBrandingAction,
  saveOrderConfigAction,
  saveSocialLinksAction,
} from '@/lib/actions/branding'
import {
  THEME_PRESETS,
  getThemePreset,
  type FontPreset,
  type HeroLayout,
  type OrderFlowMode,
  type RadiusPreset,
  type RestaurantBranding,
  type RestaurantOrderConfig,
  type RestaurantSocialLinks,
  type ThemeId,
} from '@/lib/branding'
import { cn } from '@/lib/utils'

const ORDER_FLOWS: Array<{ value: OrderFlowMode; label: string; desc: string }> = [
  {
    value: 'waiter_verified',
    label: 'Waiter verifies first (recommended)',
    desc: 'Guest QR order → Waiter checks at table → Approves → Sent to Kitchen → Served.',
  },
  {
    value: 'direct_to_kitchen',
    label: 'Direct to kitchen',
    desc: 'Guest QR order skips waiter approval and goes straight to Kitchen KDS.',
  },
  {
    value: 'waiter_only',
    label: 'Waiter-only ordering',
    desc: 'Guests browse the digital menu; waiters punch orders from the Waiter Portal.',
  },
]

export function BrandStudio({
  restaurantName,
  restaurantSlug,
  initialLogoUrl,
  initialCoverUrl,
  initialBranding,
  initialSocials,
  initialOrderConfig,
}: {
  restaurantName: string
  restaurantSlug: string
  initialLogoUrl: string
  initialCoverUrl: string
  initialBranding: RestaurantBranding
  initialSocials: RestaurantSocialLinks
  initialOrderConfig: RestaurantOrderConfig
}) {
  const router = useRouter()
  const [logoUrl, setLogoUrl] = useState(initialLogoUrl)
  const [coverImageUrl, setCoverImageUrl] = useState(initialCoverUrl)
  const [branding, setBranding] = useState<RestaurantBranding>(initialBranding)
  const [socials, setSocials] = useState<RestaurantSocialLinks>(initialSocials)
  const [orderConfig, setOrderConfig] = useState<RestaurantOrderConfig>(initialOrderConfig)

  const [msg, setMsg] = useState<{ section: string; ok: boolean; text: string } | null>(null)
  const [pending, startTransition] = useTransition()

  const activeTheme = getThemePreset(branding.themeId)

  function selectTheme(id: ThemeId) {
    const preset = getThemePreset(id)
    setBranding((cur) => ({
      ...cur,
      themeId: preset.id,
      primaryColor: preset.primaryColor,
      accentColor: preset.accentColor,
      fontPreset: preset.fontPreset,
      radiusPreset: preset.radiusPreset,
    }))
  }

  function handleSaveBranding() {
    setMsg(null)
    startTransition(async () => {
      const res = await saveBrandingAction({ logoUrl, coverImageUrl, branding })
      setMsg({ section: 'branding', ok: res.ok, text: res.ok ? 'Theme & brand assets saved.' : res.error })
      if (res.ok) router.refresh()
    })
  }

  function handleSaveSocials() {
    setMsg(null)
    startTransition(async () => {
      const res = await saveSocialLinksAction(socials)
      setMsg({ section: 'socials', ok: res.ok, text: res.ok ? 'Social links updated.' : res.error })
      if (res.ok) router.refresh()
    })
  }

  function handleSavePortals() {
    setMsg(null)
    startTransition(async () => {
      const res = await saveOrderConfigAction(orderConfig)
      setMsg({ section: 'portals', ok: res.ok, text: res.ok ? 'Portal & order-flow settings saved.' : res.error })
      if (res.ok) router.refresh()
    })
  }

  return (
    <div className="grid gap-6">
      {/* 1. Theme & Brand Customization */}
      <section className="dg-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
          <div>
            <h2 className="font-display text-[26px] leading-tight">Theme &amp; brand studio</h2>
            <p className="mt-1 text-[13.5px] text-muted">
              Customize your public menu website, colours, typography, logo and cover photo.
            </p>
          </div>
          <a
            href={`/r/${restaurantSlug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="dg-btn dg-btn-outline dg-btn-sm"
          >
            Preview live page
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        </div>

        <div className="mt-6 grid gap-7 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="grid gap-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <ImageUploader
                label="Restaurant logo"
                hint="Required · R2"
                kind="logo"
                value={logoUrl}
                onChange={setLogoUrl}
                required
                aspect="square"
              />
              <ImageUploader
                label="Cover / hero image"
                hint="Required · R2"
                kind="cover"
                value={coverImageUrl}
                onChange={setCoverImageUrl}
                required
                aspect="cover"
              />
            </div>

            <div>
              <p className="mb-2.5 text-[13px] font-semibold">Preset themes</p>
              <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {THEME_PRESETS.map((theme) => {
                  const selected = branding.themeId === theme.id
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => selectTheme(theme.id)}
                      className={cn(
                        'rounded-xl border p-3 text-left transition-all',
                        selected ? 'border-red ring-2 ring-red/15' : 'border-line hover:border-ink/40',
                      )}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="size-5 rounded-full border border-black/10" style={{ background: theme.primaryColor }} />
                        <span className="size-5 rounded-full border border-black/10" style={{ background: theme.paper }} />
                        <span className="size-5 rounded-full border border-black/10" style={{ background: theme.ink }} />
                        {selected ? <Check className="ml-auto size-4 text-red" /> : null}
                      </div>
                      <p className="mt-2 text-[13px] font-semibold">{theme.name}</p>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-[12.5px] font-semibold">Primary brand colour</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={branding.primaryColor}
                    onChange={(e) => setBranding((b) => ({ ...b, primaryColor: e.target.value }))}
                    className="h-10 w-12 cursor-pointer rounded-lg border border-line bg-white p-1"
                  />
                  <input
                    className="dg-input font-mono text-[13px]"
                    value={branding.primaryColor}
                    onChange={(e) => setBranding((b) => ({ ...b, primaryColor: e.target.value }))}
                  />
                </div>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-[12.5px] font-semibold">Accent colour</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={branding.accentColor}
                    onChange={(e) => setBranding((b) => ({ ...b, accentColor: e.target.value }))}
                    className="h-10 w-12 cursor-pointer rounded-lg border border-line bg-white p-1"
                  />
                  <input
                    className="dg-input font-mono text-[13px]"
                    value={branding.accentColor}
                    onChange={(e) => setBranding((b) => ({ ...b, accentColor: e.target.value }))}
                  />
                </div>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-[12.5px] font-semibold">Typography</span>
                <select
                  className="dg-input"
                  value={branding.fontPreset}
                  onChange={(e) => setBranding((b) => ({ ...b, fontPreset: e.target.value as FontPreset }))}
                >
                  <option value="editorial_serif">Editorial Serif</option>
                  <option value="modern_sans">Modern Sans</option>
                  <option value="classic_bistro">Classic Bistro</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-[12.5px] font-semibold">Corner style</span>
                <select
                  className="dg-input"
                  value={branding.radiusPreset}
                  onChange={(e) => setBranding((b) => ({ ...b, radiusPreset: e.target.value as RadiusPreset }))}
                >
                  <option value="sharp">Sharp architectural</option>
                  <option value="soft">Soft tailored</option>
                  <option value="rounded">Rounded friendly</option>
                </select>
              </label>

              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-[12.5px] font-semibold">Hero layout</span>
                <select
                  className="dg-input"
                  value={branding.heroLayout}
                  onChange={(e) => setBranding((b) => ({ ...b, heroLayout: e.target.value as HeroLayout }))}
                >
                  <option value="split">Editorial split (text + cover)</option>
                  <option value="full_bleed">Full-width cover banner</option>
                  <option value="compact">Compact menu-first</option>
                </select>
              </label>

              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-[12.5px] font-semibold">Announcement banner (optional)</span>
                <input
                  className="dg-input"
                  maxLength={180}
                  value={branding.announcementText}
                  onChange={(e) => setBranding((b) => ({ ...b, announcementText: e.target.value }))}
                  placeholder="e.g. Live jazz every Friday from 8 PM · Walk-ins welcome"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-3 text-[13px]">
              {(
                [
                  ['showSearch', 'Menu search'],
                  ['showPriceTags', 'INR prices'],
                  ['showAllergens', 'Allergens'],
                  ['showSpiceLevel', 'Spice level'],
                  ['showSocials', 'Social links'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-line bg-paper px-3 py-1.5">
                  <input
                    type="checkbox"
                    checked={branding[key]}
                    onChange={(e) => setBranding((b) => ({ ...b, [key]: e.target.checked }))}
                    className="size-3.5 accent-[#800e16]"
                  />
                  {label}
                </label>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={pending}
                onClick={handleSaveBranding}
                className="dg-btn dg-btn-primary dg-btn-sm"
              >
                {pending ? 'Saving…' : 'Save theme & brand'}
              </button>
              {msg?.section === 'branding' ? (
                <span className={msg.ok ? 'text-[13px] font-medium text-[#224d28]' : 'text-[13px] font-medium text-red'}>
                  {msg.text}
                </span>
              ) : null}
            </div>
          </div>

          {/* Live mini preview */}
          <div className="rounded-2xl border border-line bg-stone/60 p-4">
            <p className="mb-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">
              Live theme preview
            </p>
            <div
              className="overflow-hidden border shadow-sm"
              style={{
                background: activeTheme.paper,
                borderColor: activeTheme.line,
                borderRadius:
                  branding.radiusPreset === 'sharp' ? 6 : branding.radiusPreset === 'rounded' ? 22 : 16,
              }}
            >
              {branding.announcementText ? (
                <div
                  className="px-3 py-1.5 text-center text-[11px] font-medium text-white"
                  style={{ background: branding.primaryColor }}
                >
                  {branding.announcementText}
                </div>
              ) : null}
              <div className="relative h-32 w-full bg-black/10">
                {coverImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={coverImageUrl} alt="" className="size-full object-cover" />
                ) : null}
              </div>
              <div className="p-4">
                <div className="flex items-center gap-3">
                  {logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoUrl}
                      alt=""
                      className="size-10 rounded-lg border border-black/10 object-cover"
                    />
                  ) : null}
                  <div>
                    <p
                      className="text-[18px] font-semibold leading-tight"
                      style={{
                        color: activeTheme.ink,
                        fontFamily:
                          branding.fontPreset === 'modern_sans'
                            ? "'Plus Jakarta Sans', sans-serif"
                            : "'Newsreader', Georgia, serif",
                      }}
                    >
                      {restaurantName}
                    </p>
                    <p className="text-[11.5px]" style={{ color: activeTheme.muted }}>
                      {activeTheme.name}
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex gap-2">
                  <span
                    className="inline-flex rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold text-white"
                    style={{ background: branding.primaryColor }}
                  >
                    Order / Book
                  </span>
                  <span
                    className="inline-flex rounded-full border px-3.5 py-1.5 text-[11.5px] font-semibold"
                    style={{ borderColor: activeTheme.line, color: activeTheme.ink, background: activeTheme.surface }}
                  >
                    View menu
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Social Media & Delivery Platforms */}
      <section className="dg-card p-6">
        <h2 className="font-display text-[26px] leading-tight">Social media &amp; links</h2>
        <p className="mt-1 text-[13.5px] text-muted">
          Displayed neatly on your public menu page so guests can follow you or order across platforms.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {(
            [
              ['instagram', 'Instagram URL', 'https://instagram.com/yourhandle'],
              ['facebook', 'Facebook URL', 'https://facebook.com/yourpage'],
              ['twitter', 'X / Twitter URL', 'https://x.com/yourhandle'],
              ['youtube', 'YouTube URL', 'https://youtube.com/@yourchannel'],
              ['website', 'Main website URL', 'https://yourrestaurant.in'],
              ['zomato', 'Zomato listing URL', 'https://zomato.com/...'],
              ['swiggy', 'Swiggy listing URL', 'https://swiggy.com/...'],
              ['tripadvisor', 'TripAdvisor URL', 'https://tripadvisor.in/...'],
            ] as const
          ).map(([key, label, placeholder]) => (
            <label key={key} className="block">
              <span className="mb-1.5 block text-[12.5px] font-semibold">{label}</span>
              <input
                className="dg-input"
                type="url"
                value={socials[key] ?? ''}
                onChange={(e) => setSocials((s) => ({ ...s, [key]: e.target.value }))}
                placeholder={placeholder}
              />
            </label>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" disabled={pending} onClick={handleSaveSocials} className="dg-btn dg-btn-primary dg-btn-sm">
            {pending ? 'Saving…' : 'Save social links'}
          </button>
          {msg?.section === 'socials' ? (
            <span className={msg.ok ? 'text-[13px] font-medium text-[#224d28]' : 'text-[13px] font-medium text-red'}>
              {msg.text}
            </span>
          ) : null}
        </div>
      </section>

      {/* 3. Portals & Order Taking Path */}
      <section className="dg-card p-6">
        <h2 className="font-display text-[26px] leading-tight">Portals &amp; order workflow</h2>
        <p className="mt-1 text-[13.5px] text-muted">
          Enable or disable guest ordering, Waiter Portal, Kitchen KDS, bookings, vouchers and customize
          how orders flow from the table to your kitchen.
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              ['enableDineInOrdering', 'Dine-in ordering', 'Allow QR orders right from the menu'],
              ['enableWaiterPortal', 'Waiter Portal', 'Floor grid, order verification & service pings'],
              ['enableKitchenPortal', 'Kitchen Portal (KDS)', 'Live ticket board & 86 stock toggles'],
              ['enableTableBookings', 'Table bookings', 'Online reservation slots & host stand'],
              ['enableVouchers', 'Vouchers', 'Single-use door-redeemable codes'],
              ['enablePrivateDining', 'Private dining enquiries', 'Catering & group event form'],
            ] as const
          ).map(([key, title, desc]) => (
            <label
              key={key}
              className={cn(
                'flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors',
                orderConfig[key] ? 'border-red/35 bg-paper/75' : 'border-line bg-white',
              )}
            >
              <span>
                <span className="block text-[13.5px] font-semibold">{title}</span>
                <span className="block text-[12px] text-muted">{desc}</span>
              </span>
              <input
                type="checkbox"
                checked={orderConfig[key]}
                onChange={(e) => setOrderConfig((c) => ({ ...c, [key]: e.target.checked }))}
                className="mt-1 size-4 accent-[#800e16]"
              />
            </label>
          ))}
        </div>

        <div className="mt-6 border-t border-line pt-5">
          <p className="mb-3 text-[13px] font-semibold">Customize order taking path</p>
          <div className="grid gap-2.5">
            {ORDER_FLOWS.map((flow) => (
              <label
                key={flow.value}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5',
                  orderConfig.orderFlow === flow.value ? 'border-red bg-paper/75' : 'border-line bg-white',
                )}
              >
                <input
                  type="radio"
                  name="settingsOrderFlow"
                  checked={orderConfig.orderFlow === flow.value}
                  onChange={() => setOrderConfig((c) => ({ ...c, orderFlow: flow.value }))}
                  className="mt-1 accent-[#800e16]"
                />
                <span>
                  <span className="block text-[13.5px] font-semibold">{flow.label}</span>
                  <span className="block text-[12px] text-muted">{flow.desc}</span>
                </span>
              </label>
            ))}
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="mb-1.5 block text-[12.5px] font-semibold">GST (%)</span>
            <input
              type="number"
              min={0}
              max={28}
              step={0.5}
              className="dg-input font-mono"
              value={orderConfig.gstPercent}
              onChange={(e) => setOrderConfig((c) => ({ ...c, gstPercent: Number(e.target.value) || 0 }))}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[12.5px] font-semibold">Service charge (%)</span>
            <input
              type="number"
              min={0}
              max={20}
              step={0.5}
              className="dg-input font-mono"
              value={orderConfig.serviceChargePercent}
              onChange={(e) => setOrderConfig((c) => ({ ...c, serviceChargePercent: Number(e.target.value) || 0 }))}
            />
          </label>
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2 text-[13px] self-end">
            <input
              type="checkbox"
              checked={orderConfig.requireTableNumber}
              onChange={(e) => setOrderConfig((c) => ({ ...c, requireTableNumber: e.target.checked }))}
              className="size-4 accent-[#800e16]"
            />
            Require table #
          </label>
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2 text-[13px] self-end">
            <input
              type="checkbox"
              checked={orderConfig.soundAlerts}
              onChange={(e) => setOrderConfig((c) => ({ ...c, soundAlerts: e.target.checked }))}
              className="size-4 accent-[#800e16]"
            />
            Sound alert chime
          </label>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" disabled={pending} onClick={handleSavePortals} className="dg-btn dg-btn-primary dg-btn-sm">
            {pending ? 'Saving…' : 'Save portal settings'}
          </button>
          {msg?.section === 'portals' ? (
            <span className={msg.ok ? 'text-[13px] font-medium text-[#224d28]' : 'text-[13px] font-medium text-red'}>
              {msg.text}
            </span>
          ) : null}
        </div>
      </section>
    </div>
  )
}
