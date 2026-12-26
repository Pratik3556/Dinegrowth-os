import Link from 'next/link'
import { PageHeader } from '@/components/ui/brand'
import { ShiftBreakBar } from '@/components/dashboard/shift-break-bar'
import { requireContext } from '@/lib/auth/context'
import { can, ROLE_LABELS } from '@/lib/permissions'
import { formatDurationMinutes, getMyActiveShift, listStaffShiftsSummary } from '@/lib/services/shifts'
import { formatDateTimeIST } from '@/lib/format'

export const metadata = { title: 'Shifts & Working Hours' }
export const dynamic = 'force-dynamic'

const STATUS_META = {
  active: { label: 'On shift', cls: 'border-[#cde0cc] bg-[#f3f8f2] text-[#224d28]' },
  on_break: { label: 'On break', cls: 'border-[#e6d6c3] bg-[#fbf7f2] text-[#7a4b1f]' },
  off_shift: { label: 'Off shift', cls: 'border-line bg-stone/60 text-muted' },
} as const

export default async function ShiftsPage() {
  const context = await requireContext()
  const { restaurant, user, role } = context
  const isManagerView = can(role, 'shifts:read')

  const [myShift, summaryData] = await Promise.all([
    getMyActiveShift(restaurant.id, user.id),
    listStaffShiftsSummary(restaurant.id),
  ])

  const summaries = isManagerView
    ? summaryData.summaries
    : summaryData.summaries.filter((s) => s.userId === user.id)
  const myName = user.name || user.email
  const recentShifts = isManagerView
    ? summaryData.recentShifts
    : summaryData.recentShifts.filter((s) => s.userName === myName || s.userName === user.email)

  const activeCount = summaries.filter((s) => s.status === 'active').length
  const breakCount = summaries.filter((s) => s.status === 'on_break').length
  const totalTodayMinutes = summaries.reduce((sum, s) => sum + s.todayWorkedMinutes, 0)
  const totalWeekMinutes = summaries.reduce((sum, s) => sum + s.weekWorkedMinutes, 0)

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow={isManagerView ? 'Team attendance' : 'My attendance'}
        title={isManagerView ? 'Staff shifts, breaks & hours' : 'My working hours & breaks'}
        description={
          isManagerView
            ? 'Live floor availability. When staff take a break, new dine-in orders are automatically skipped over them until they resume.'
            : 'Clock in, take breaks, and track your worked hours and breaks over the last 7 days.'
        }
        actions={
          <>
            {isManagerView ? (
              <Link href="/dashboard/settings#team" className="dg-btn dg-btn-outline dg-btn-sm">
                Manage team
              </Link>
            ) : null}
            <Link href="/dashboard/manual" className="dg-btn dg-btn-outline dg-btn-sm">
              User manual
            </Link>
          </>
        }
      />

      <ShiftBreakBar initialShift={myShift} roleLabel={ROLE_LABELS[role]} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="dg-card p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">Active now</p>
          <p className="mt-2 font-mono text-[32px] font-semibold leading-none text-[#224d28] tabular-nums">{activeCount}</p>
        </div>
        <div className="dg-card p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">On break</p>
          <p className="mt-2 font-mono text-[32px] font-semibold leading-none text-[#9a5c1f] tabular-nums">{breakCount}</p>
        </div>
        <div className="dg-card p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">Hours today</p>
          <p className="mt-2 font-mono text-[28px] font-semibold leading-none text-ink tabular-nums">
            {formatDurationMinutes(totalTodayMinutes)}
          </p>
        </div>
        <div className="dg-card p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">Last 7 days</p>
          <p className="mt-2 font-mono text-[28px] font-semibold leading-none text-ink tabular-nums">
            {formatDurationMinutes(totalWeekMinutes)}
          </p>
        </div>
      </div>

      <section className="dg-card overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-[17px] font-semibold">Team live status &amp; hours</h2>
          <p className="mt-0.5 text-[12.5px] text-muted">
            Worked hours automatically deduct break time. Orders only auto-assign to members marked On shift.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="dg-table">
            <thead>
              <tr>
                <th>Staff member</th>
                <th>Role</th>
                <th>Status</th>
                <th>Open orders</th>
                <th>Worked today</th>
                <th>Breaks today</th>
                <th>7-day total</th>
              </tr>
            </thead>
            <tbody>
              {summaries.map((row) => {
                const st = STATUS_META[row.status]
                return (
                  <tr key={row.userId}>
                    <td>
                      <p className="font-semibold text-ink">{row.name || row.email.split('@')[0]}</p>
                      <p className="text-[12px] text-muted">{row.email}</p>
                    </td>
                    <td>
                      <span className="dg-chip bg-paper">{ROLE_LABELS[row.role]}</span>
                    </td>
                    <td>
                      <span className={`dg-chip ${st.cls}`}>{st.label}</span>
                    </td>
                    <td className="font-mono text-[13px] tabular-nums">{row.activeOrdersCount}</td>
                    <td className="font-mono text-[13px] font-semibold tabular-nums">
                      {formatDurationMinutes(row.todayWorkedMinutes)}
                    </td>
                    <td className="font-mono text-[13px] text-muted tabular-nums">
                      {formatDurationMinutes(row.todayBreakMinutes)}
                    </td>
                    <td className="font-mono text-[13px] tabular-nums">
                      {formatDurationMinutes(row.weekWorkedMinutes)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="dg-card overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-[17px] font-semibold">Recent shift log</h2>
          <p className="mt-0.5 text-[12.5px] text-muted">Last 40 clock-ins and shifts over the past 7 days.</p>
        </div>
        {recentShifts.length === 0 ? (
          <p className="px-5 py-7 text-center text-[13px] text-muted">
            No shifts logged yet. Waiters, kitchen staff, and managers can clock in from their portal header.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="dg-table">
              <thead>
                <tr>
                  <th>Staff</th>
                  <th>Role</th>
                  <th>Clock in</th>
                  <th>Clock out</th>
                  <th>Worked</th>
                  <th>Break</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {recentShifts.map((s) => (
                  <tr key={s.id}>
                    <td className="font-semibold text-ink">{s.userName}</td>
                    <td className="capitalize text-muted">{s.role}</td>
                    <td className="whitespace-nowrap font-mono text-[12px]">{formatDateTimeIST(s.startedAt)}</td>
                    <td className="whitespace-nowrap font-mono text-[12px] text-muted">
                      {s.endedAt ? formatDateTimeIST(s.endedAt) : '—'}
                    </td>
                    <td className="font-mono text-[12.5px] font-semibold tabular-nums">
                      {formatDurationMinutes(s.workedMinutes)}
                    </td>
                    <td className="font-mono text-[12.5px] text-muted tabular-nums">
                      {formatDurationMinutes(s.breakMinutes)}
                    </td>
                    <td>
                      <span className={`dg-chip ${s.status === 'ended' ? STATUS_META.off_shift.cls : STATUS_META[s.status].cls}`}>
                        {s.status === 'ended' ? 'Completed' : STATUS_META[s.status].label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
