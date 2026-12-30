import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { PageHeader } from '@/components/ui/brand'
import { ManualViewer } from '@/components/dashboard/manual-viewer'
import { requireContext } from '@/lib/auth/context'
import { ROLE_OPTIONS } from '@/lib/permissions'
import { ROLE_MANUALS } from '@/lib/manuals'
import type { MemberRole } from '@/lib/db/schema'

export const metadata = { title: 'User Manual' }
export const dynamic = 'force-dynamic'

export default async function ManualPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>
}) {
  const [params, context] = await Promise.all([searchParams, requireContext('manual:read')])
  const canSwitch = context.role === 'owner' || context.role === 'manager'

  const requestedRole = ROLE_OPTIONS.includes(params.role as MemberRole)
    ? (params.role as MemberRole)
    : context.role
  const activeRole: MemberRole = canSwitch ? requestedRole : context.role
  const manual = ROLE_MANUALS[activeRole]

  return (
    <div className="grid gap-4">
      <PageHeader
        eyebrow="Documentation"
        title={canSwitch ? 'User Manuals & Quick Help' : manual.title}
        description={
          canSwitch
            ? 'Search step-by-step guides and troubleshooting fixes across every restaurant role.'
            : manual.subtitle
        }
        actions={
          <Link href={manual.portalHref} className="dg-btn dg-btn-primary dg-btn-sm">
            {manual.portalLabel}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        }
      />

      <ManualViewer initialRole={activeRole} canSwitch={canSwitch} />
    </div>
  )
}
