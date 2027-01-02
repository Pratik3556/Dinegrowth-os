import type { MemberRole } from '@/lib/db/schema'

export type Capability =
  | 'dashboard:read'
  | 'menu:read'
  | 'menu:write'
  | 'bookings:read'
  | 'bookings:write'
  | 'orders:read'
  | 'orders:write'
  | 'orders:verify'
  | 'orders:void'
  | 'orders:exceptions'
  | 'kitchen:read'
  | 'kitchen:write'
  | 'guests:read'
  | 'guests:write'
  | 'guests:export'
  | 'vouchers:read'
  | 'vouchers:write'
  | 'reviews:read'
  | 'reviews:write'
  | 'automation:read'
  | 'automation:write'
  | 'analytics:read'
  | 'links:read'
  | 'links:write'
  | 'shifts:read'
  | 'manual:read'
  | 'settings:write'
  | 'team:manage'
  | 'finance:read'
  | 'finance:write'
  | 'billing:manage'

const KITCHEN: readonly Capability[] = [
  'kitchen:read',
  'kitchen:write',
  'menu:read',
  'menu:write',
  'links:read',
  'manual:read',
]

const WAITER: readonly Capability[] = [
  'orders:read',
  'orders:write',
  'orders:verify',
  'bookings:read',
  'vouchers:read',
  'menu:read',
  'links:read',
  'manual:read',
]

const HOST: readonly Capability[] = [
  'bookings:read',
  'bookings:write',
  'vouchers:read',
  'vouchers:write',
  'reviews:read',
  'reviews:write',
  'links:read',
  'manual:read',
]

const MANAGER: readonly Capability[] = [
  'dashboard:read',
  'menu:read',
  'menu:write',
  'bookings:read',
  'bookings:write',
  'orders:read',
  'orders:write',
  'orders:verify',
  'orders:void',
  'orders:exceptions',
  'kitchen:read',
  'kitchen:write',
  'guests:read',
  'guests:write',
  'guests:export',
  'vouchers:read',
  'vouchers:write',
  'reviews:read',
  'reviews:write',
  'automation:read',
  'automation:write',
  'analytics:read',
  'links:read',
  'links:write',
  'shifts:read',
  'manual:read',
  'settings:write',
]

const OWNER: readonly Capability[] = [...MANAGER, 'team:manage', 'finance:read', 'finance:write', 'billing:manage']

export const ROLE_CAPABILITIES: Record<MemberRole, readonly Capability[]> = {
  owner: OWNER,
  manager: MANAGER,
  host: HOST,
  waiter: WAITER,
  kitchen: KITCHEN,
}

export function can(role: MemberRole, capability: Capability): boolean {
  return ROLE_CAPABILITIES[role].includes(capability)
}

export const ROLE_LABELS: Record<MemberRole, string> = {
  owner: 'Owner',
  manager: 'Manager',
  host: 'Host',
  waiter: 'Waiter',
  kitchen: 'Kitchen',
}

export const ROLE_DESCRIPTIONS: Record<MemberRole, string> = {
  owner: 'Full access including theme, portals, team, billing and payouts.',
  manager: 'Runs floor, orders, kitchen, menu, guests, automations and reports.',
  host: 'Host stand — tonight’s bookings, enquiries and voucher redemption.',
  waiter: 'Waiter portal — verify QR orders, place table orders, serve dishes.',
  kitchen: 'Kitchen display (KDS) — view tickets, update prep status & 86 sold-out items.',
}

export const ROLE_OPTIONS: MemberRole[] = ['owner', 'manager', 'host', 'waiter', 'kitchen']

/** Which dashboard modules a role may open (used by the sidebar + route guards). */
export const NAV_ITEMS: Array<{
  href: string
  label: string
  capability: Capability
  group: 'Desk' | 'Grow' | 'Manage'
  featureFlag?:
    | 'bookings'
    | 'ordering'
    | 'waiter'
    | 'kitchen'
    | 'vouchers'
    | 'floor'
    | 'qr'
    | 'reviews'
    | 'finance'
    | 'payments'
    | 'staff'
    | 'links'
    | 'automation'
    | 'analytics'
}> = [
  { href: '/dashboard', label: 'Home', capability: 'dashboard:read', group: 'Desk' },
  { href: '/dashboard/floor', label: 'Floor Map', capability: 'orders:read', group: 'Desk', featureFlag: 'floor' },
  { href: '/dashboard/bookings', label: 'Bookings', capability: 'bookings:read', group: 'Desk', featureFlag: 'bookings' },
  { href: '/dashboard/waiter', label: 'Waiter Portal', capability: 'orders:read', group: 'Desk', featureFlag: 'waiter' },
  { href: '/dashboard/kitchen', label: 'Kitchen KDS', capability: 'kitchen:read', group: 'Desk', featureFlag: 'kitchen' },
  { href: '/dashboard/exceptions', label: 'Order History', capability: 'orders:exceptions', group: 'Desk', featureFlag: 'waiter' },
  { href: '/dashboard/vouchers', label: 'Vouchers', capability: 'vouchers:read', group: 'Grow', featureFlag: 'vouchers' },
  { href: '/dashboard/guests', label: 'Guests', capability: 'guests:read', group: 'Grow' },
  { href: '/dashboard/menu', label: 'Menu', capability: 'menu:read', group: 'Grow' },
  { href: '/dashboard/qr', label: 'QR Studio', capability: 'links:write', group: 'Grow', featureFlag: 'qr' },
  { href: '/dashboard/links', label: 'Links', capability: 'links:read', group: 'Grow', featureFlag: 'links' },
  { href: '/dashboard/reviews', label: 'Reviews', capability: 'reviews:read', group: 'Grow', featureFlag: 'reviews' },
  {
    href: '/dashboard/automation',
    label: 'Automations',
    capability: 'automation:read',
    group: 'Grow',
    featureFlag: 'automation',
  },
  {
    href: '/dashboard/analytics',
    label: 'Analytics',
    capability: 'analytics:read',
    group: 'Grow',
    featureFlag: 'analytics',
  },
  { href: '/dashboard/staff', label: 'My Staff', capability: 'shifts:read', group: 'Manage', featureFlag: 'staff' },
  { href: '/dashboard/shifts', label: 'Shifts & Hours', capability: 'shifts:read', group: 'Manage', featureFlag: 'staff' },
  { href: '/dashboard/finance', label: 'Finances', capability: 'finance:read', group: 'Manage', featureFlag: 'finance' },
  { href: '/dashboard/payments', label: 'Payments', capability: 'settings:write', group: 'Manage', featureFlag: 'payments' },
  { href: '/dashboard/billing', label: 'Billing', capability: 'billing:manage', group: 'Manage' },
  {
    href: '/dashboard/settings',
    label: 'Settings',
    capability: 'settings:write',
    group: 'Manage',
  },
  { href: '/dashboard/manual', label: 'User Manual', capability: 'manual:read', group: 'Manage' },
]
