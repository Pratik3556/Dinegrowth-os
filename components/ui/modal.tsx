'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

export function Modal({
  title,
  subtitle,
  eyebrow,
  onClose,
  children,
  widthClass = 'max-w-lg',
}: {
  title: string
  subtitle?: string
  eyebrow?: string
  onClose: () => void
  children: React.ReactNode
  widthClass?: string
}) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const onCloseRef = useRef(onClose)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    setMounted(true)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onCloseRef.current()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  // Focus dialog heading strictly once on mount (never steals focus while typing!)
  useEffect(() => {
    if (mounted) headingRef.current?.focus()
  }, [mounted])

  if (!mounted) return null

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#1e100f]/45 p-4 backdrop-blur-[2px]">
      <button
        type="button"
        aria-label="Close dialog"
        tabIndex={-1}
        className="absolute inset-0 cursor-default"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dg-modal-title"
        className={`dg-card relative z-10 flex max-h-[88dvh] w-full ${widthClass} flex-col overflow-hidden bg-white shadow-[0_24px_64px_rgba(30,16,15,0.22)]`}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            {eyebrow ? (
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">
                {eyebrow}
              </p>
            ) : null}
            <h2
              id="dg-modal-title"
              ref={headingRef}
              tabIndex={-1}
              className="font-display text-[24px] leading-tight text-ink outline-none"
            >
              {title}
            </h2>
            {subtitle ? <p className="mt-1 text-[12.5px] text-muted">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="mt-0.5 shrink-0 text-muted transition-colors hover:text-ink"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        <div className="no-scrollbar flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
