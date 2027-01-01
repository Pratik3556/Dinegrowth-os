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

/** Returns active floor staff count (waiter, host, manager, owner currently clocked in & NOT on break). */
export async function countActiveFloorStaff(restaurantId: string): Promise<number> {
  const rows = await db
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
        inArray(restaurantMembers.role, ['waiter', 'host', 'manager', 'owner']),
      ),
    )
  return new Set(rows.map((r) => r.userId)).size
}

/**
 * Smart time-aware floor assignment:
 * - Only active staff (status = 'active', NOT on break / off shift) are eligible.
 * - Orders currently cooking in kitchen ('sent_to_kitchen' / 'preparing') do NOT block a waiter!
 * - Only hands-on tasks ('pending_verification' / 'ready') count as busy load.
 * - Priority: free waiter -> least-busy waiter -> active host (backup!) -> active manager -> active owner.
 */
export async function pickSmartAssignee(
  restaurantId: string,
  options?: { currentUserId?: string | null; preferDifferent?: boolean },
): Promise<string | null> {
  const activeStaff = await db
    .select({ userId: staffShifts.userId, role: restaurantMembers.role })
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
        inArray(restaurantMembers.role, ['waiter', 'host', 'manager', 'owner']),
      ),
    )

  if (activeStaff.length === 0) return null

  const roleByUser = new Map<string, MemberRole>()
  for (const s of activeStaff) {
    if (!roleByUser.has(s.userId)) roleByUser.set(s.userId, s.role)
  }

  // Count ONLY active hands-on tasks (verifying new orders or delivering ready food)
  const handsOnOrders = await db
    .select({ assignedToUserId: orders.assignedToUserId })
    .from(orders)
    .where(
      and(
        eq(orders.restaurantId, restaurantId),
        inArray(orders.status, ['pending_verification', 'ready']),
      ),
    )

  const load = new Map<string, number>()
  for (const id of roleByUser.keys()) load.set(id, 0)
  for (const o of handsOnOrders) {
    if (o.assignedToUserId && load.has(o.assignedToUserId)) {
      load.set(o.assignedToUserId, (load.get(o.assignedToUserId) ?? 0) + 1)
    }
  }

  // Keep existing assignee ONLY if active and not currently overloaded with another hands-on task
  if (
    options?.currentUserId &&
    !options.preferDifferent &&
    roleByUser.has(options.currentUserId) &&
    (load.get(options.currentUserId) ?? 0) <= 1
  ) {
    return options.currentUserId
  }

  const candidates = Array.from(roleByUser.entries())
    .filter(([id]) => (!options?.preferDifferent ? true : id !== options.currentUserId))
    .map(([userId, role]) => ({
      userId,
      role,
      load: load.get(userId) ?? 0,
    }))

  if (candidates.length === 0) {
    return options?.currentUserId && roleByUser.has(options.currentUserId)
      ? options.currentUserId
      : null
  }

  const rankRole = (role: MemberRole) => {
    if (role === 'waiter') return 0
    if (role === 'host') return 1
    if (role === 'manager') return 2
    return 3
  }

  // Prefer completely free waiters -> free hosts -> least-busy waiters -> least-busy hosts -> managers -> owners
  candidates.sort((a, b) => {
    const aFree = a.load === 0 ? 0 : 1
    const bFree = b.load === 0 ? 0 : 1
    const aWaiterOrHost = rankRole(a.role) <= 1 ? 0 : 1
    const bWaiterOrHost = rankRole(b.role) <= 1 ? 0 : 1

    if (aFree !== bFree) return aFree - bFree
    if (aWaiterOrHost !== bWaiterOrHost) return aWaiterOrHost - bWaiterOrHost
    if (a.load !== b.load) return a.load - b.load
    return rankRole(a.role) - rankRole(b.role)
  })

  return candidates[0]?.userId ?? null
}

/** Back-compat alias */
export async function pickAvailableWaiterId(restaurantId: string): Promise<string | null> {
  return pickSmartAssignee(restaurantId)
}

function startOfTodayIST(): Date {
  const now = new Date()
  const istOffsetMs = 5.5 * 60 * 60 * 1000
  const ist = new Date(now.getTime() + istOffsetMs)
  ist.setUTCHours(0, 0, 0, 0)
  return new Date(ist.getTime() - istOffsetMs)
}

export async function hasShiftTodayIST(restaurantId: string, userId: string): Promise<boolean> {
  const todayStart = startOfTodayIST()
  const [row] = await db
    .select({ id: staffShifts.id })
    .from(staffShifts)
    .where(
      and(
        eq(staffShifts.restaurantId, restaurantId),
        eq(staffShifts.userId, userId),
        gte(staffShifts.startedAt, todayStart),
      ),
    )
    .limit(1)
  return Boolean(row)
}

function parseTimeToMins(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim())
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h < 0 || h > 23 || min < 0 || min > 59) return null
  return h * 60 + min
}

function formatMinsToClock(totalMins: number): string {
  const norm = ((totalMins % 1440) + 1440) % 1440
  const h = Math.floor(norm / 60)
  const m = norm % 60
  const period = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return m === 0 ? `${h12} ${period}` : `${h12}:${String(m).padStart(2, '0')} ${period}`
}

/**
 * Checks whether current IST time falls either within the restaurant's operating hours
 * OR within the 5-hour pre-opening prep window before the first service window.
 */
export function evaluatePunchInWindow(input: {
  serviceWindows?: Array<{ name: string; start: string; end: string }> | null
  operatingHours?: string | null
  now?: Date
}): { shouldPrompt: boolean; hoursSummary: string; istDateKey: string } {
  const now = input.now ?? new Date()
  const istOffsetMs = 5.5 * 60 * 60 * 1000
  const ist = new Date(now.getTime() + istOffsetMs)
  const nowMin = ist.getUTCHours() * 60 + ist.getUTCMinutes()
  const istDateKey = ist.toISOString().slice(0, 10)

  const windows: Array<{ start: number; end: number }> = []

  if (Array.isArray(input.serviceWindows) && input.serviceWindows.length > 0) {
    for (const w of input.serviceWindows) {
      const s = parseTimeToMins(w.start)
      const e = parseTimeToMins(w.end)
      if (s !== null && e !== null) windows.push({ start: s, end: e })
    }
  }

  if (windows.length === 0 && input.operatingHours) {
    const matches = input.operatingHours.matchAll(/(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})/g)
    for (const match of matches) {
      const s = parseTimeToMins(match[1] ?? '')
      const e = parseTimeToMins(match[2] ?? '')
      if (s !== null && e !== null) windows.push({ start: s, end: e })
    }
  }

  if (windows.length === 0) {
    return {
      shouldPrompt: true,
      hoursSummary: 'Open today',
      istDateKey,
    }
  }

  const earliestOpen = Math.min(...windows.map((w) => w.start))
  const latestClose = Math.max(...windows.map((w) => (w.end <= w.start ? w.end + 1440 : w.end)))
  const effectiveNow = nowMin < earliestOpen && latestClose > 1440 ? nowMin + 1440 : nowMin

  // Prompt from 5 hours before opening through closing time
  const windowStart = Math.max(0, earliestOpen - 300)
  const shouldPrompt =
    (effectiveNow >= windowStart && effectiveNow <= latestClose) ||
    windows.some((w) =>
      w.end > w.start ? nowMin >= w.start && nowMin <= w.end : nowMin >= w.start || nowMin <= w.end,
    )

  return {
    shouldPrompt,
    hoursSummary: `${formatMinsToClock(earliestOpen)} – ${formatMinsToClock(latestClose)}`,
    istDateKey,
  }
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
