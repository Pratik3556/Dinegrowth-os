import { headers } from 'next/headers'
import Link from 'next/link'
import { and, eq, gt, isNull } from 'drizzle-orm'
import { Clock } from 'lucide-react'
import { PageHeader } from '@/components/ui/brand'
import { StaffHub } from '@/components/dashboard/staff-hub'
import { db } from '@/lib/db'
import { restaurantMembers, teamInvites, users } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { formatDurationMinutes, listStaffShiftsSummary } from '@/lib/services/shifts'
import { resolveAppUrl } from '@/lib/urls'

export const metadata = { title: 'My Staff' }
export const dynamic = 'force-dynamic'

export default async function StaffPage() {
  const context = await requireContext('shifts:read')
  const { restaurant, user, role } = context
  const appUrl = resolveAppUrl(await headers())

  const [memberRows, inviteRows, shiftData] = await Promise.all([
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
    listStaffShiftsSummary(restaurant.id),
  ])

  const summaryByUser = new Map(shiftData.summaries.map((s) => [s.userId, s]))

  return (
    <div className="grid gap-4">
      <PageHeader
        title="My Staff"
        description="Manage team members, roles, portal permissions, and live shift attendance."
        actions={
          <Link href="/dashboard/shifts" className="dg-btn dg-btn-outline dg-btn-sm">
            <Clock className="size-3.5" />
            Full shift log
          </Link>
        }
      />

      <StaffHub
        members={memberRows.map((m) => {
          const sum = summaryByUser.get(m.userId)
          return {
            memberId: m.memberId,
            userId: m.userId,
            name: m.name,
            email: m.email,
            role: m.role,
            status: sum?.status ?? 'off_shift',
            todayWorkedLabel: formatDurationMinutes(sum?.todayWorkedMinutes ?? 0),
            todayBreakLabel: formatDurationMinutes(sum?.todayBreakMinutes ?? 0),
            weekWorkedLabel: formatDurationMinutes(sum?.weekWorkedMinutes ?? 0),
            activeOrdersCount: sum?.activeOrdersCount ?? 0,
          }
        })}
        invites={inviteRows.map((i) => ({
          id: i.id,
          email: i.email,
          role: i.role,
          expiresAt: i.expiresAt.toISOString(),
        }))}
        recentShifts={shiftData.recentShifts.map((s) => ({
          id: s.id,
          userName: s.userName,
          role: s.role,
          status: s.status,
          startedAt: s.startedAt,
          endedAt: s.endedAt,
          workedLabel: formatDurationMinutes(s.workedMinutes),
          breakLabel: formatDurationMinutes(s.breakMinutes),
        }))}
        canManage={can(role, 'team:manage')}
        currentUserId={user.id}
        appUrl={appUrl}
      />
    </div>
  )
}
