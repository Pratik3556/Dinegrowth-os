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
    <header className="flex flex-col gap-4 border-b border-line pb-6 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        {eyebrow ? <p className="eyebrow mb-2.5">{eyebrow}</p> : null}
        <h1 className="font-display text-balance text-[32px] leading-[1.06] text-ink sm:text-[38px]">
          {title}
        </h1>
        {description ? (
          <p className="mt-2.5 max-w-xl text-pretty text-[14.5px] leading-relaxed text-muted">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2.5">{actions}</div> : null}
    </header>
  )
}
