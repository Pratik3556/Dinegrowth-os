import { cn } from '@/lib/utils'

export type DietValue = 'veg' | 'non_veg' | 'egg' | 'jain'

/**
 * Indian FSSAI-style dietary marks: green dot for veg, brown triangle for non-veg,
 * egg mark, and a square Jain indicator.
 */
export function DietBadge({
  diet,
  isJain = false,
  size = 'md',
  className,
}: {
  diet: DietValue
  isJain?: boolean
  size?: 'sm' | 'md'
  className?: string
}) {
  const label =
    diet === 'veg' ? 'Veg' : diet === 'non_veg' ? 'Non-veg' : diet === 'egg' ? 'Egg' : 'Jain'
  const box = size === 'sm' ? 'size-4 rounded-[3px]' : 'size-[18px] rounded-[4px]'

  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', className)}>
      <span
        role="img"
        aria-label={`${label}${isJain ? ' and Jain' : ''}`}
        className={cn('inline-flex items-center justify-center border-[1.5px] bg-white', box, {
          'border-[#0b7a34]': diet === 'veg' || diet === 'jain',
          'border-[#7a2d0c]': diet === 'non_veg',
          'border-[#a8741a]': diet === 'egg',
        })}
      >
        {diet === 'veg' || diet === 'jain' ? (
          <span className="size-2 rounded-full bg-[#0b7a34]" />
        ) : diet === 'non_veg' ? (
          <svg viewBox="0 0 10 9" className="size-2.5" aria-hidden="true">
            <path d="M5 0.8L9.4 8.6H0.6L5 0.8Z" fill="#7a2d0c" />
          </svg>
        ) : (
          <span className="size-2 rounded-full bg-[#a8741a]" />
        )}
      </span>
      <span className="text-[12px] font-semibold text-muted">
        {label}
        {isJain && diet !== 'jain' ? ' · Jain' : ''}
      </span>
    </span>
  )
}

export const DIET_LABELS: Record<DietValue, string> = {
  veg: 'Veg',
  non_veg: 'Non-veg',
  egg: 'Egg',
  jain: 'Jain',
}
