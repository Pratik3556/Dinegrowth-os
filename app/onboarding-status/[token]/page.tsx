import { notFound } from 'next/navigation'
import Link from 'next/link'
import { eq, sql } from 'drizzle-orm'
import { CheckCircle2, Circle, ExternalLink } from 'lucide-react'
import { BrandMark } from '@/components/ui/brand'
import { db } from '@/lib/db'
import { menuItems, restaurantMembers, restaurants, restaurantTables, users } from '@/lib/db/schema'

export const dynamic = 'force-dynamic'

export default async function PublicOnboardingChecklistPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  if (!token || token.length < 12) notFound()

  const [restaurant] = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.onboardingToken, token))
    .limit(1)
  if (!restaurant) notFound()

  const [menuRow, tableRow, staffRow, ownerRow] = await Promise.all([
    db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(menuItems)
      .where(eq(menuItems.restaurantId, restaurant.id)),
    db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(restaurantTables)
      .where(sql`${restaurantTables.restaurantId} = ${restaurant.id} and ${restaurantTables.isActive} = true`),
    db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(restaurantMembers)
      .where(eq(restaurantMembers.restaurantId, restaurant.id)),
    db
      .select({ emailVerifiedAt: users.emailVerifiedAt })
      .from(restaurantMembers)
      .innerJoin(users, eq(users.id, restaurantMembers.userId))
      .where(sql`${restaurantMembers.restaurantId} = ${restaurant.id} and ${restaurantMembers.role} = 'owner'`)
      .limit(1),
  ])

  const steps = [
    {
      label: 'Verify owner email via OTP',
      hint: 'Sign in once at app.dinegrowth.in/login using your email code.',
      done: Boolean(ownerRow[0]?.emailVerifiedAt),
    },
    {
      label: 'Upload restaurant logo',
      hint: 'Square PNG/WEBP shown on menus and QR codes.',
      done: Boolean(restaurant.logoUrl),
    },
    {
      label: 'Upload cover photograph',
      hint: 'Wide hero image shown on your menu & dine-in PIN screen.',
      done: Boolean(restaurant.coverImageUrl),
    },
    {
      label: `Add menu items (${menuRow[0]?.cnt ?? 0} added)`,
      hint: 'Add your categories, prices, veg/non-veg marks, and add-ons.',
      done: (menuRow[0]?.cnt ?? 0) > 0,
    },
    {
      label: `Create table QRs (${tableRow[0]?.cnt ?? 0} active)`,
      hint: 'Generate unique PIN-protected table QR codes in QR Studio.',
      done: (tableRow[0]?.cnt ?? 0) > 0,
    },
    {
      label: `Invite at least 1 staff member (${staffRow[0]?.cnt ?? 0} total)`,
      hint: 'Add a Manager, Waiter, or Kitchen chef from Settings → Team.',
      done: (staffRow[0]?.cnt ?? 0) > 1,
    },
  ]

  const doneCount = steps.filter((s) => s.done).length
  const pct = Math.round((doneCount / steps.length) * 100)

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-paper px-4 py-12">
      <div className="w-full max-w-lg">
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandMark size="md" />
          <h1 className="mt-4 text-[22px] font-semibold tracking-tight text-ink">
            {restaurant.name} — Launch Checklist
          </h1>
          <p className="mt-1 text-[13px] text-muted">
            {restaurant.city} · Complete these steps to go live.
          </p>
        </div>

        <div className="rounded-xl border border-line bg-white p-6">
          <div className="mb-4 flex items-center justify-between text-[12.5px]">
            <span className="font-semibold text-ink">
              {doneCount} of {steps.length} complete
            </span>
            <span className="font-semibold text-red tabular-nums">{pct}%</span>
          </div>
          <div className="mb-5 h-2 overflow-hidden rounded-full bg-paper">
            <div className="h-full rounded-full bg-red transition-all" style={{ width: `${pct}%` }} />
          </div>

          <ul className="divide-y divide-line/70">
            {steps.map((step) => (
              <li key={step.label} className="flex items-start gap-3 py-3">
                {step.done ? (
                  <CheckCircle2 className="mt-0.5 size-4.5 shrink-0 text-[#1f6a32]" />
                ) : (
                  <Circle className="mt-0.5 size-4.5 shrink-0 text-line" />
                )}
                <div className="min-w-0">
                  <p className={`text-[13.5px] font-medium ${step.done ? 'text-ink' : 'text-ink'}`}>
                    {step.label}
                  </p>
                  <p className="mt-0.5 text-[12px] text-muted">{step.hint}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            <Link
              href="/login"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red px-4 text-[13px] font-medium text-white hover:opacity-90"
            >
              Open Dashboard
              <ExternalLink className="size-3.5" />
            </Link>
            <a
              href="mailto:hello@dinegrowth.in"
              className="text-[12.5px] font-medium text-muted hover:text-ink hover:underline"
            >
              Need help? hello@dinegrowth.in
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
