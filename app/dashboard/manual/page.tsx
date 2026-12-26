import Link from 'next/link'
import { CheckCircle2, Lightbulb, ArrowRight } from 'lucide-react'
import { PageHeader } from '@/components/ui/brand'
import { requireContext } from '@/lib/auth/context'
import { ROLE_LABELS, ROLE_OPTIONS } from '@/lib/permissions'
import { ROLE_MANUALS } from '@/lib/manuals'
import type { MemberRole } from '@/lib/db/schema'
import { cn } from '@/lib/utils'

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
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Documentation"
        title={manual.title}
        description={manual.subtitle}
        actions={
          <Link href={manual.portalHref} className="dg-btn dg-btn-primary dg-btn-sm">
            {manual.portalLabel}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        }
      />

      {canSwitch ? (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Role manuals">
          {ROLE_OPTIONS.map((r) => (
            <Link
              key={r}
              href={`/dashboard/manual?role=${r}`}
              role="tab"
              aria-selected={r === activeRole}
              className={cn(
                'rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors',
                r === activeRole
                  ? 'border-ink bg-ink text-white'
                  : 'border-line bg-white text-muted hover:text-ink',
              )}
            >
              {ROLE_LABELS[r]} manual
            </Link>
          ))}
        </div>
      ) : null}

      <section className="rounded-2xl border border-[#e6d6c3] bg-[#fbf7f2] p-5">
        <h2 className="flex items-center gap-2 text-[14px] font-semibold text-[#5e4123]">
          <Lightbulb className="size-4" aria-hidden="true" />
          Quick tips for {ROLE_LABELS[activeRole]}s
        </h2>
        <ul className="mt-3 grid gap-2 text-[13.5px] text-[#4c341b]">
          {manual.quickTips.map((tip) => (
            <li key={tip} className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#9a5c1f]" aria-hidden="true" />
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        {manual.sections.map((section) => (
          <section key={section.heading} className="dg-card p-6">
            <h2 className="text-[17px] font-semibold text-ink">{section.heading}</h2>
            <ol className="mt-4 grid gap-3 text-[13.5px] leading-relaxed text-ink/85">
              {section.steps.map((step, i) => (
                <li key={step} className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-red/[0.08] font-mono text-[11px] font-bold text-red">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  )
}
