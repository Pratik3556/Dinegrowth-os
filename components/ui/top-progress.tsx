'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

/**
 * Navigation-only top progress bar:
 * - Starts ONCE when an internal link is clicked and finishes when the route renders.
 * - Background API fetches, realtime syncs, polling, and optimistic mutations stay 100% silent.
 */
function TopProgressInner() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [progress, setProgress] = useState(0)
  const [visible, setVisible] = useState(false)

  const navPendingRef = useRef(false)
  const tickTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  function clearTimers() {
    if (tickTimerRef.current) {
      clearInterval(tickTimerRef.current)
      tickTimerRef.current = null
    }
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current)
      safetyTimerRef.current = null
    }
  }

  function startBar() {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }
    setVisible(true)
    setProgress(16)

    if (!tickTimerRef.current) {
      tickTimerRef.current = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 88) return prev
          const step = prev < 45 ? 10 : prev < 72 ? 4 : 1
          return Math.min(88, prev + step)
        })
      }, 180)
    }

    if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current)
    safetyTimerRef.current = setTimeout(() => {
      navPendingRef.current = false
      finishBar()
    }, 8_000)
  }

  function finishBar() {
    if (tickTimerRef.current) {
      clearInterval(tickTimerRef.current)
      tickTimerRef.current = null
    }
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current)
      safetyTimerRef.current = null
    }
    setProgress(100)
    hideTimerRef.current = setTimeout(() => {
      setVisible(false)
      setProgress(0)
    }, 220)
  }

  useEffect(() => {
    if (navPendingRef.current) {
      navPendingRef.current = false
      finishBar()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, searchParams?.toString()])

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return
      }
      const target = e.target as HTMLElement | null
      const anchor = target?.closest('a')
      if (!anchor) return
      const href = anchor.getAttribute('href')
      if (
        !href ||
        anchor.target === '_blank' ||
        anchor.hasAttribute('download') ||
        href.startsWith('#') ||
        href.startsWith('mailto:') ||
        href.startsWith('tel:')
      ) {
        return
      }
      try {
        const dest = new URL(anchor.href, window.location.href)
        if (dest.origin !== window.location.origin) return
        if (dest.pathname === window.location.pathname && dest.search === window.location.search) {
          return
        }
        if (!navPendingRef.current) {
          navPendingRef.current = true
          startBar()
        }
      } catch {
        /* ignore invalid href */
      }
    }

    document.addEventListener('click', onClick, true)
    return () => {
      document.removeEventListener('click', onClick, true)
      clearTimers()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!visible && progress === 0) return null

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[9999] h-[2.5px] print:hidden">
      <div
        className="h-full transition-all duration-200 ease-out"
        style={{
          width: `${progress}%`,
          backgroundColor: 'var(--dg-brand-color, var(--red, #800e16))',
          opacity: visible ? 1 : 0,
        }}
      />
    </div>
  )
}

export function TopProgressBar() {
  return (
    <Suspense fallback={null}>
      <TopProgressInner />
    </Suspense>
  )
}
