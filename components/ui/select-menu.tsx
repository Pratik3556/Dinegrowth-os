'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

export type SelectOption = { value: string; label: string; hint?: string }

type SelectMenuProps = {
  name?: string
  label?: string
  options: SelectOption[]
  defaultValue?: string
  placeholder?: string
  onChange?: (value: string) => void
  className?: string
  disabled?: boolean
  required?: boolean
}

export function SelectMenu({
  name,
  label,
  options,
  defaultValue = '',
  placeholder = 'Select an option',
  onChange,
  className,
  disabled,
  required,
}: SelectMenuProps) {
  const [open, setOpen] = useState(false)
  const [openUp, setOpenUp] = useState(false)
  const [value, setValue] = useState(defaultValue)
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, options.findIndex((o) => o.value === defaultValue)),
  )
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const baseId = useId()
  const labelId = `${baseId}-label`
  const listboxId = `${baseId}-listbox`

  const selected = options.find((o) => o.value === value)

  function computeDirection() {
    const rect = buttonRef.current?.getBoundingClientRect()
    if (!rect) return
    const spaceBelow = window.innerHeight - rect.bottom
    const spaceAbove = rect.top
    const needed = Math.min(264, options.length * 40 + 16)
    setOpenUp(spaceBelow < needed && spaceAbove > spaceBelow)
  }

  function toggleOpen() {
    if (disabled) return
    if (!open) computeDirection()
    setOpen((o) => !o)
  }

  useEffect(() => {
    if (!open) return
    computeDirection()
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function onViewportChange() {
      computeDirection()
    }
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('resize', onViewportChange)
    window.addEventListener('scroll', onViewportChange, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('resize', onViewportChange)
      window.removeEventListener('scroll', onViewportChange, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, options.length])

  useEffect(() => {
    if (!open) return
    const node = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
    node?.scrollIntoView({ block: 'nearest' })
  }, [open, activeIndex])

  function choose(index: number) {
    const option = options[index]
    if (!option) return
    setValue(option.value)
    onChange?.(option.value)
    setOpen(false)
    buttonRef.current?.focus()
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault()
        setActiveIndex(Math.max(0, options.findIndex((o) => o.value === value)))
        computeDirection()
        setOpen(true)
      }
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((i) => Math.min(options.length - 1, i + 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((i) => Math.max(0, i - 1))
    } else if (event.key === 'Home') {
      event.preventDefault()
      setActiveIndex(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      setActiveIndex(options.length - 1)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      choose(activeIndex)
    } else if (event.key === 'Tab') {
      setOpen(false)
    }
  }

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      {label ? (
        <span id={labelId} className="mb-1.5 block text-[13px] font-semibold text-ink">
          {label}
        </span>
      ) : null}
      {name ? (
        <input
          type="hidden"
          name={name}
          value={value}
          {...(required && !value ? { 'data-required-missing': 'true' } : {})}
        />
      ) : null}
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-labelledby={label ? labelId : undefined}
        onClick={toggleOpen}
        onKeyDown={onKeyDown}
        className={cn(
          'flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-white px-3.5 py-2.5 text-left text-[14.5px] text-ink transition-colors',
          'hover:border-rose focus-visible:border-rose disabled:cursor-not-allowed disabled:opacity-55',
          open && 'border-rose',
        )}
      >
        <span className={cn('truncate', selected ? 'text-ink' : 'text-[#a4938f]')}>
          {selected ? selected.label : placeholder}
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className={cn('size-4 shrink-0 text-muted transition-transform', open && 'rotate-180')}
        >
          <path
            d="M4 6l4 4 4-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {open ? (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-labelledby={label ? labelId : undefined}
          tabIndex={-1}
          className={cn(
            'no-scrollbar absolute z-50 max-h-64 w-full overflow-y-auto rounded-xl border border-line bg-white p-1.5 shadow-[0_18px_40px_rgba(30,16,15,0.16)]',
            openUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5',
          )}
        >
          {options.map((option, index) => {
            const isSelected = option.value === value
            return (
              <li
                key={option.value}
                role="option"
                aria-selected={isSelected}
                data-index={index}
                onPointerEnter={() => setActiveIndex(index)}
                onClick={() => choose(index)}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm',
                  index === activeIndex ? 'bg-peach text-ink' : 'text-ink',
                  isSelected && 'font-semibold',
                )}
              >
                <span className="truncate">
                  {option.label}
                  {option.hint ? (
                    <span className="ml-2 text-xs font-normal text-muted">{option.hint}</span>
                  ) : null}
                </span>
                {isSelected ? (
                  <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3.5 shrink-0 text-red">
                    <path
                      d="M3 8.5l3.2 3L13 4.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
