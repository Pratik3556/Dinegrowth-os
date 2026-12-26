import { describe, expect, it } from 'vitest'
import { NAV_ITEMS, ROLE_CAPABILITIES, can } from '@/lib/permissions'

describe('role-scoped permissions', () => {
  it('host can run the door but cannot touch money, menu or the full CRM', () => {
    expect(can('host', 'bookings:read')).toBe(true)
    expect(can('host', 'bookings:write')).toBe(true)
    expect(can('host', 'vouchers:write')).toBe(true)
    expect(can('host', 'reviews:write')).toBe(true)

    expect(can('host', 'menu:write')).toBe(false)
    expect(can('host', 'guests:write')).toBe(false)
    expect(can('host', 'guests:export')).toBe(false)
    expect(can('host', 'settings:write')).toBe(false)
    expect(can('host', 'team:manage')).toBe(false)
    expect(can('host', 'billing:manage')).toBe(false)
    expect(can('host', 'automation:write')).toBe(false)
    expect(can('host', 'analytics:read')).toBe(false)
    expect(can('host', 'dashboard:read')).toBe(false)
  })

  it('manager runs the floor and growth tools but not billing or team', () => {
    expect(can('manager', 'menu:write')).toBe(true)
    expect(can('manager', 'guests:export')).toBe(true)
    expect(can('manager', 'automation:write')).toBe(true)
    expect(can('manager', 'settings:write')).toBe(true)
    expect(can('manager', 'analytics:read')).toBe(true)

    expect(can('manager', 'billing:manage')).toBe(false)
    expect(can('manager', 'team:manage')).toBe(false)
  })

  it('owner has every capability a manager has plus billing and team', () => {
    for (const capability of ROLE_CAPABILITIES.manager) {
      expect(can('owner', capability), capability).toBe(true)
    }
    expect(can('owner', 'billing:manage')).toBe(true)
    expect(can('owner', 'team:manage')).toBe(true)
  })

  it('every navigation item is reachable by exactly the intended roles', () => {
    for (const item of NAV_ITEMS) {
      expect(can('owner', item.capability), `owner → ${item.href}`).toBe(true)
      if (item.href.startsWith('/dashboard/billing')) {
        expect(can('manager', item.capability), `manager → ${item.href}`).toBe(false)
      }
      if (item.href.startsWith('/dashboard/settings')) {
        // Managers edit the outlet profile but team management inside Settings stays owner-only.
        expect(can('manager', item.capability)).toBe(true)
        expect(can('manager', 'team:manage')).toBe(false)
      }
      if (item.href.startsWith('/dashboard/qr')) {
        expect(can('manager', item.capability)).toBe(true)
        expect(can('host', item.capability)).toBe(false)
      }
    }
  })

  it('hosts only see the host stand, voucher desk, links and user manual in navigation', () => {
    const hostNav = NAV_ITEMS.filter((item) => can('host', item.capability)).map((item) => item.href)
    expect(hostNav).toEqual([
      '/dashboard/bookings',
      '/dashboard/vouchers',
      '/dashboard/links',
      '/dashboard/reviews',
      '/dashboard/manual',
    ])
  })
})
