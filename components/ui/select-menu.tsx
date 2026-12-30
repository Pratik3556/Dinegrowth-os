'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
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

type MenuCoords = {
  left: number
  width: number
  maxHeight: number
  top?: number
  bottom?: number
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
  const [mounted, setMounted] = useState(false)
  const [coords, setCoords] = useState<MenuCoords>({ left: 0, width: 220, maxHeight: 256, top: 0 })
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

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    setValue(defaultValue)
  }, [defaultValue])

  const computePosition = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect()
    if (!rect) return
    const margin = 12
    const gap = 6
    const desired = Math.min(264, options.length * 40 + 16)
    const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - margin)
    const spaceAbove = Math.max(0, rect.top - margin)
    const openUp = spaceBelow < desired && spaceAbove > spaceBelow
    const maxHeight = Math.max(120, Math.min(264, openUp ? spaceAbove - gap : spaceBelow - gap))
    const width = Math.min(Math.max(rect.width, 140), window.innerWidth - margin * 2)
    const left = Math.min(Math.max(margin, rect.left), window.innerWidth - width - margin)

    setCoords(
      openUp
        ? { left, width, maxHeight, bottom: window.innerHeight - rect.top + gap }
        : { left, width, maxHeight, top: rect.bottom + gap },
    )
  }, [options.length])

  function toggleOpen() {
    if (disabled) return
    if (!open) computePosition()
    setOpen((o) => !o)
  }

  useEffect(() => {
    if (!open) return
    computePosition()
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node
      if (!rootRef.current?.contains(target) && !listRef.current?.contains(target)) {
        setOpen(false)
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation()
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    function onViewportChange() {
      computePosition()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('resize', onViewportChange)
    window.addEventListener('scroll', onViewportChange, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('resize', onViewportChange)
      window.removeEventListener('scroll', onViewportChange, true)
    }
  }, [open, computePosition])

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
        computePosition()
        setOpen(true)
      }
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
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

      {open && mounted
        ? createPortal(
            <ul
              ref={listRef}
              id={listboxId}
              role="listbox"
              aria-labelledby={label ? labelId : undefined}
              tabIndex={-1}
              style={{
                position: 'fixed',
                left: `${coords.left}px`,
                width: `${coords.width}px`,
                maxHeight: `${coords.maxHeight}px`,
                ...(coords.top !== undefined ? { top: `${coords.top}px` } : {}),
                ...(coords.bottom !== undefined ? { bottom: `${coords.bottom}px` } : {}),
              }}
              className="no-scrollbar z-[200] overflow-y-auto rounded-xl border border-line bg-white p-1.5 shadow-[0_20px_50px_rgba(30,16,15,0.22)]"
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
            </ul>,
            document.body,
          )
        : null}
    </div>
  )
}
