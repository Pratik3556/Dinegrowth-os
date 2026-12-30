import Link from 'next/link'
import { and, eq, gt, isNull } from 'drizzle-orm'
import { PageHeader } from '@/components/ui/brand'
import { SettingsForm } from '@/components/dashboard/settings-form'
import { BrandStudio } from '@/components/dashboard/brand-studio'
import { TeamManager } from '@/components/dashboard/team-manager'
import { AppearanceSettingsPanel } from '@/components/ui/appearance-settings-panel'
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
    <div className="grid gap-4">
      <PageHeader
        title="Settings"
        description="Outlet profile, brand theme, social links, and portal configuration."
        actions={
          <div className="flex items-center gap-2">
            <Link href="/dashboard/staff" className="dg-btn dg-btn-outline dg-btn-sm">
              My Staff &amp; Roles
            </Link>
            <Link href={`/r/${restaurant.slug}`} target="_blank" className="dg-btn dg-btn-outline dg-btn-sm">
              Public page ↗
            </Link>
          </div>
        }
      />

      <AppearanceSettingsPanel
        title="Dashboard appearance"
        description="Customize your workspace theme — switch between Light and Matte Dark mode, colours, fonts and corner shape. Your public diner website theme is edited below in Brand Studio."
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

      <section className="rounded-xl border border-line bg-white p-4 sm:p-5">
        <h2 className="text-[15.5px] font-semibold text-ink">Restaurant profile</h2>
        <p className="mt-0.5 text-[12.5px] text-muted">
          Public URL: <code className="rounded bg-paper px-1.5 py-0.5 text-[12px]">/r/{restaurant.slug}</code> ·{' '}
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

      <section id="team" className="scroll-mt-6 rounded-xl border border-line bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15.5px] font-semibold text-ink">Team &amp; roles</h2>
            <p className="mt-0.5 text-[12.5px] text-muted">
              Quick roster preview. Use My Staff for the full role permission matrix and shift attendance.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/dashboard/staff" className="dg-btn dg-btn-primary dg-btn-sm">
              Open My Staff
            </Link>
            <Link href="/dashboard/billing" className="dg-btn dg-btn-outline dg-btn-sm">
              Billing
            </Link>
          </div>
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
