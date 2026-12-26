import Link from 'next/link'
import { and, eq, gt, isNull } from 'drizzle-orm'
import { PageHeader } from '@/components/ui/brand'
import { SettingsForm } from '@/components/dashboard/settings-form'
import { BrandStudio } from '@/components/dashboard/brand-studio'
import { TeamManager } from '@/components/dashboard/team-manager'
import { resolveBranding, resolveOrderConfig } from '@/lib/branding'
import { db } from '@/lib/db'
import { restaurantMembers, teamInvites, users } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'

export const metadata = { title: 'Settings' }
export const dynamic = 'force-dynamic'

export default async function SettingsPage() {
  const context = await requireContext('settings:write')
  const { restaurant, user, role } = context

  const [memberRows, inviteRows] = await Promise.all([
    db
      .select({
        memberId: restaurantMembers.id,
        userId: restaurantMembers.userId,
        role: restaurantMembers.role,
        name: users.name,
        email: users.email,
      })
      .from(restaurantMembers)
      .innerJoin(users, eq(users.id, restaurantMembers.userId))
      .where(eq(restaurantMembers.restaurantId, restaurant.id)),
    db
      .select()
      .from(teamInvites)
      .where(
        and(
          eq(teamInvites.restaurantId, restaurant.id),
          isNull(teamInvites.acceptedAt),
          gt(teamInvites.expiresAt, new Date()),
        ),
      ),
  ])

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Settings"
        title="Outlet profile, team & access"
        description="Guest-facing details, notification inbox and who can do what. Everything saves live."
        actions={
          <Link href={`/r/${restaurant.slug}`} target="_blank" className="dg-btn dg-btn-outline dg-btn-sm">
            View public page ↗
          </Link>
        }
      />

      <BrandStudio
        restaurantName={restaurant.name}
        restaurantSlug={restaurant.slug}
        initialLogoUrl={restaurant.logoUrl ?? ''}
        initialCoverUrl={restaurant.coverImageUrl ?? ''}
        initialBranding={resolveBranding(restaurant.branding)}
        initialSocials={restaurant.socialLinks ?? {}}
        initialOrderConfig={resolveOrderConfig(restaurant.orderConfig)}
      />

      <section className="dg-card p-5 sm:p-6">
        <h2 className="text-[24px]">Restaurant profile</h2>
        <p className="mt-1 text-[14px] text-muted">
          Public URL: <code className="rounded bg-paper px-1.5 py-0.5 text-[13px]">/r/{restaurant.slug}</code> ·{' '}
          <Link href="/dashboard/qr" className="font-semibold text-red underline underline-offset-4">
            print QR codes
          </Link>
        </p>
        <div className="mt-5">
          <SettingsForm
            initial={{
              name: restaurant.name,
              city: restaurant.city,
              locality: restaurant.locality ?? '',
              cuisine: restaurant.cuisine,
              format: restaurant.format,
              description: restaurant.description ?? '',
              phone: restaurant.phone,
              whatsappNumber: restaurant.whatsappNumber,
              notificationEmail: restaurant.notificationEmail,
              operatingHours: restaurant.operatingHours ?? '',
              googleMapsUrl: restaurant.googleMapsUrl ?? '',
              googleReviewUrl: restaurant.googleReviewUrl ?? '',
              coverImageUrl: restaurant.coverImageUrl ?? '',
              logoUrl: restaurant.logoUrl ?? '',
              gstin: restaurant.gstin ?? '',
              isAcceptingBookings: restaurant.isAcceptingBookings,
            }}
          />
        </div>
      </section>

      <section id="team" className="dg-card scroll-mt-6 p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[24px]">Team &amp; roles</h2>
            <p className="mt-1 max-w-2xl text-[14px] text-muted">
              Owners manage billing and team. Managers run the floor and growth tools. Hosts only see the
              host stand, enquiries and voucher redemption — they can never export the guest book.
            </p>
          </div>
          <Link href="/dashboard/billing" className="dg-btn dg-btn-outline dg-btn-sm">
            Billing &amp; plans
          </Link>
        </div>
        <div className="mt-5">
          <TeamManager
            members={memberRows}
            invites={inviteRows.map((invite) => ({
              id: invite.id,
              email: invite.email,
              role: invite.role,
              expiresAt: invite.expiresAt.toISOString(),
            }))}
            canManage={can(role, 'team:manage')}
            currentUserId={user.id}
          />
        </div>
      </section>
    </div>
  )
}
