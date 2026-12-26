import { and, desc, eq, gte, inArray, ne } from 'drizzle-orm'
import { db } from '@/lib/db'
import { orders, restaurantMembers, staffShifts, users, type MemberRole, type ShiftStatus } from '@/lib/db/schema'

export type ActiveShiftView = {
  id: string
  status: ShiftStatus
  startedAt: string
  breakStartedAt: string | null
  totalBreakMinutes: number
  workedMinutes: number
}

export type StaffShiftSummaryRow = {
  userId: string
  name: string | null
  email: string
  role: MemberRole
  status: 'active' | 'on_break' | 'off_shift'
  currentShiftStartedAt: string | null
  currentBreakStartedAt: string | null
  todayWorkedMinutes: number
  todayBreakMinutes: number
  weekWorkedMinutes: number
  activeOrdersCount: number
}

function calcShiftMinutes(shift: {
  startedAt: Date
  endedAt: Date | null
  breakStartedAt: Date | null
  totalBreakMinutes: number
  status: ShiftStatus
}): { workedMinutes: number; breakMinutes: number } {
  const endMs = shift.endedAt ? shift.endedAt.getTime() : Date.now()
  const elapsedMinutes = Math.max(0, Math.floor((endMs - shift.startedAt.getTime()) / 60_000))
  const currentBreakMinutes =
    shift.status === 'on_break' && shift.breakStartedAt
      ? Math.max(0, Math.floor((endMs - shift.breakStartedAt.getTime()) / 60_000))
      : 0
  const breakMinutes = shift.totalBreakMinutes + currentBreakMinutes
  return {
    workedMinutes: Math.max(0, elapsedMinutes - breakMinutes),
    breakMinutes,
  }
}

export function formatDurationMinutes(minutes: number): string {
  const safe = Math.max(0, Math.floor(minutes))
  const hrs = Math.floor(safe / 60)
  const mins = safe % 60
  if (hrs === 0) return `${mins}m`
  return `${hrs}h ${mins}m`
}

export async function getMyActiveShift(restaurantId: string, userId: string): Promise<ActiveShiftView | null> {
  const [shift] = await db
    .select()
    .from(staffShifts)
    .where(
      and(
        eq(staffShifts.restaurantId, restaurantId),
        eq(staffShifts.userId, userId),
        ne(staffShifts.status, 'ended'),
      ),
    )
    .orderBy(desc(staffShifts.startedAt))
    .limit(1)

  if (!shift) return null
  const { workedMinutes, breakMinutes } = calcShiftMinutes(shift)
  return {
    id: shift.id,
    status: shift.status,
    startedAt: shift.startedAt.toISOString(),
    breakStartedAt: shift.breakStartedAt?.toISOString() ?? null,
    totalBreakMinutes: breakMinutes,
    workedMinutes,
  }
}

export async function updateShiftAction(
  restaurantId: string,
  userId: string,
  action: 'clock_in' | 'start_break' | 'end_break' | 'clock_out',
): Promise<{ ok: true; shift: ActiveShiftView | null } | { ok: false; error: string }> {
  const [current] = await db
    .select()
    .from(staffShifts)
    .where(
      and(
        eq(staffShifts.restaurantId, restaurantId),
        eq(staffShifts.userId, userId),
        ne(staffShifts.status, 'ended'),
      ),
    )
    .orderBy(desc(staffShifts.startedAt))
    .limit(1)

  const now = new Date()

  if (action === 'clock_in') {
    if (current) {
      if (current.status === 'on_break') {
        const extraBreak = current.breakStartedAt
          ? Math.max(0, Math.floor((now.getTime() - current.breakStartedAt.getTime()) / 60_000))
          : 0
        await db
          .update(staffShifts)
          .set({
            status: 'active',
            breakStartedAt: null,
            totalBreakMinutes: current.totalBreakMinutes + extraBreak,
            updatedAt: now,
          })
          .where(eq(staffShifts.id, current.id))
      }
    } else {
      await db.insert(staffShifts).values({
        restaurantId,
        userId,
        status: 'active',
        startedAt: now,
        totalBreakMinutes: 0,
        updatedAt: now,
      })
    }
    return { ok: true, shift: await getMyActiveShift(restaurantId, userId) }
  }

  if (!current) {
    return { ok: false, error: 'You are not clocked in yet. Start your shift first.' }
  }

  if (action === 'start_break') {
    if (current.status === 'on_break') {
      return { ok: true, shift: await getMyActiveShift(restaurantId, userId) }
    }
    await db
      .update(staffShifts)
      .set({ status: 'on_break', breakStartedAt: now, updatedAt: now })
      .where(eq(staffShifts.id, current.id))
    return { ok: true, shift: await getMyActiveShift(restaurantId, userId) }
  }

  if (action === 'end_break') {
    if (current.status !== 'on_break') {
      return { ok: true, shift: await getMyActiveShift(restaurantId, userId) }
    }
    const extraBreak = current.breakStartedAt
      ? Math.max(0, Math.floor((now.getTime() - current.breakStartedAt.getTime()) / 60_000))
      : 0
    await db
      .update(staffShifts)
      .set({
        status: 'active',
        breakStartedAt: null,
        totalBreakMinutes: current.totalBreakMinutes + extraBreak,
        updatedAt: now,
      })
      .where(eq(staffShifts.id, current.id))
    return { ok: true, shift: await getMyActiveShift(restaurantId, userId) }
  }

  // clock_out
  const extraBreak =
    current.status === 'on_break' && current.breakStartedAt
      ? Math.max(0, Math.floor((now.getTime() - current.breakStartedAt.getTime()) / 60_000))
      : 0
  await db
    .update(staffShifts)
    .set({
      status: 'ended',
      endedAt: now,
      breakStartedAt: null,
      totalBreakMinutes: current.totalBreakMinutes + extraBreak,
      updatedAt: now,
    })
    .where(eq(staffShifts.id, current.id))

  return { ok: true, shift: null }
}

/**
 * Picks the least-busy active waiter (never anyone on break or off shift).
 * Falls back to null if nobody is actively on shift — owner/manager or any waiter who resumes can still handle it.
 */
export async function pickAvailableWaiterId(restaurantId: string): Promise<string | null> {
  const activeWaiters = await db
    .select({ userId: staffShifts.userId })
    .from(staffShifts)
    .innerJoin(
      restaurantMembers,
      and(
        eq(restaurantMembers.restaurantId, staffShifts.restaurantId),
        eq(restaurantMembers.userId, staffShifts.userId),
      ),
    )
    .where(
      and(
        eq(staffShifts.restaurantId, restaurantId),
        eq(staffShifts.status, 'active'),
        inArray(restaurantMembers.role, ['waiter', 'manager', 'owner']),
      ),
    )

  if (activeWaiters.length === 0) return null
  const uniqueIds = Array.from(new Set(activeWaiters.map((w) => w.userId)))

  const openOrders = await db
    .select({ assignedToUserId: orders.assignedToUserId })
    .from(orders)
    .where(
      and(
        eq(orders.restaurantId, restaurantId),
        inArray(orders.status, ['pending_verification', 'approved', 'sent_to_kitchen', 'preparing', 'ready']),
      ),
    )

  const load = new Map<string, number>()
  for (const id of uniqueIds) load.set(id, 0)
  for (const o of openOrders) {
    if (o.assignedToUserId && load.has(o.assignedToUserId)) {
      load.set(o.assignedToUserId, (load.get(o.assignedToUserId) ?? 0) + 1)
    }
  }

  uniqueIds.sort((a, b) => (load.get(a) ?? 0) - (load.get(b) ?? 0))
  return uniqueIds[0] ?? null
}

function startOfTodayIST(): Date {
  const now = new Date()
  const istOffsetMs = 5.5 * 60 * 60 * 1000
  const ist = new Date(now.getTime() + istOffsetMs)
  ist.setUTCHours(0, 0, 0, 0)
  return new Date(ist.getTime() - istOffsetMs)
}

export async function listStaffShiftsSummary(restaurantId: string) {
  const todayStart = startOfTodayIST()
  const weekStart = new Date(todayStart.getTime() - 6 * 86_400_000)

  const [members, shiftRows, activeOrderRows] = await Promise.all([
    db
      .select({
        userId: restaurantMembers.userId,
        role: restaurantMembers.role,
        name: users.name,
        email: users.email,
      })
      .from(restaurantMembers)
      .innerJoin(users, eq(users.id, restaurantMembers.userId))
      .where(eq(restaurantMembers.restaurantId, restaurantId)),
    db
      .select()
      .from(staffShifts)
      .where(and(eq(staffShifts.restaurantId, restaurantId), gte(staffShifts.startedAt, weekStart)))
      .orderBy(desc(staffShifts.startedAt)),
    db
      .select({ assignedToUserId: orders.assignedToUserId })
      .from(orders)
      .where(
        and(
          eq(orders.restaurantId, restaurantId),
          inArray(orders.status, ['pending_verification', 'approved', 'sent_to_kitchen', 'preparing', 'ready']),
        ),
      ),
  ])

  const orderCount = new Map<string, number>()
  for (const o of activeOrderRows) {
    if (!o.assignedToUserId) continue
    orderCount.set(o.assignedToUserId, (orderCount.get(o.assignedToUserId) ?? 0) + 1)
  }

  const summaries: StaffShiftSummaryRow[] = members.map((member) => {
    const userShifts = shiftRows.filter((s) => s.userId === member.userId)
    const openShift = userShifts.find((s) => s.status !== 'ended') ?? null

    let todayWorkedMinutes = 0
    let todayBreakMinutes = 0
    let weekWorkedMinutes = 0

    for (const s of userShifts) {
      const { workedMinutes, breakMinutes } = calcShiftMinutes(s)
      weekWorkedMinutes += workedMinutes
      if (s.startedAt >= todayStart || s.status !== 'ended') {
        todayWorkedMinutes += workedMinutes
        todayBreakMinutes += breakMinutes
      }
    }

    return {
      userId: member.userId,
      name: member.name,
      email: member.email,
      role: member.role,
      status: openShift ? (openShift.status === 'on_break' ? 'on_break' : 'active') : 'off_shift',
      currentShiftStartedAt: openShift?.startedAt.toISOString() ?? null,
      currentBreakStartedAt: openShift?.breakStartedAt?.toISOString() ?? null,
      todayWorkedMinutes,
      todayBreakMinutes,
      weekWorkedMinutes,
      activeOrdersCount: orderCount.get(member.userId) ?? 0,
    }
  })

  const memberById = new Map(members.map((m) => [m.userId, m]))
  const recentShifts = shiftRows.slice(0, 40).map((s) => {
    const m = memberById.get(s.userId)
    const { workedMinutes, breakMinutes } = calcShiftMinutes(s)
    return {
      id: s.id,
      userName: m?.name || m?.email || 'Staff',
      role: m?.role ?? 'waiter',
      status: s.status,
      startedAt: s.startedAt.toISOString(),
      endedAt: s.endedAt?.toISOString() ?? null,
      workedMinutes,
      breakMinutes,
    }
  })

  return { summaries, recentShifts }
}
