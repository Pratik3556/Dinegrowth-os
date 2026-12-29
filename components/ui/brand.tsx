import Image from 'next/image'
import { cn } from '@/lib/utils'

export function BrandMark({
  className,
  light = false,
  size = 'md',
  showSuffix = false,
}: {
  className?: string
  light?: boolean
  size?: 'sm' | 'md' | 'lg'
  showSuffix?: boolean
}) {
  const iconSize = size === 'sm' ? 'size-7 rounded-[8px]' : size === 'lg' ? 'size-10 rounded-[11px]' : 'size-8 rounded-[9px]'
  const textSize = size === 'sm' ? 'text-[15px]' : size === 'lg' ? 'text-[20px]' : 'text-[17px]'

  return (
    <span
      className={cn(
        'inline-flex items-center gap-2.5 font-bold tracking-[-0.03em]',
        textSize,
        light ? 'text-white' : 'text-ink',
        className,
      )}
    >
      <Image
        src="/logo.webp"
        alt="DineGrowth"
        width={42}
        height={42}
        priority
        className={cn(
          iconSize,
          'shrink-0 object-cover ring-1',
          light ? 'ring-white/25' : 'ring-black/5',
        )}
      />
      <span className="leading-none">
        DineGrowth
        {showSuffix ? (
          <span
            className={cn(
              'ml-1.5 align-middle text-[10px] font-semibold uppercase tracking-[0.1em]',
              light ? 'text-white/65' : 'text-muted',
            )}
          >
            OS
          </span>
        ) : null}
      </span>
    </span>
  )
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string
  title: string
  description?: string
  actions?: React.ReactNode
}) {
  return (
    <header className="flex flex-col gap-2.5 border-b border-line pb-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="truncate text-[19px] font-semibold tracking-[-0.02em] text-ink">
            {title}
          </h1>
          {eyebrow ? (
            <span className="inline-flex shrink-0 items-center rounded-md border border-line bg-white px-2 py-0.5 text-[10.5px] font-medium text-muted">
              {eyebrow}
            </span>
          ) : null}
        </div>
        {description ? (
          <p className="mt-0.5 max-w-2xl truncate text-[12.5px] text-muted sm:whitespace-normal">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </header>
  )
}
