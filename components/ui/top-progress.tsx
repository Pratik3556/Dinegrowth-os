'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

function isNextInternalFetch(input: RequestInfo | URL, init?: RequestInit): boolean {
  try {
    const urlStr =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url
    const url = new URL(urlStr, window.location.href)
    if (url.searchParams.has('_rsc')) return true
    if (!url.pathname.startsWith('/api/')) return true
    if (url.pathname.includes('/orders/version') || url.pathname.includes('/health')) return true

    const headers = init?.headers
    if (headers) {
      const hasHeader = (name: string) => {
        if (headers instanceof Headers) return headers.has(name)
        if (Array.isArray(headers)) return headers.some(([k]) => k.toLowerCase() === name)
        return Object.keys(headers).some((k) => k.toLowerCase() === name)
      }
      if (
        hasHeader('rsc') ||
        hasHeader('next-router-prefetch') ||
        hasHeader('next-router-state-tree')
      ) {
        return true
      }
    }
    return false
  } catch {
    return true
  }
}

/**
 * Single smooth brand-themed top progress bar:
 * - Starts ONCE when an internal link is clicked and stays active until the route renders.
 * - Ignores Next.js internal RSC / prefetch fetches so it never flashes 3–4 times.
 * - Also tracks user-triggered `/api/*` requests with a small debounce.
 */
function TopProgressInner() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [progress, setProgress] = useState(0)
  const [visible, setVisible] = useState(false)

  const navPendingRef = useRef(false)
  const apiCountRef = useRef(0)
  const tickTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const finishTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  function clearAllTimers() {
    if (tickTimerRef.current) {
      clearInterval(tickTimerRef.current)
      tickTimerRef.current = null
    }
    if (finishTimerRef.current) {
      clearTimeout(finishTimerRef.current)
      finishTimerRef.current = null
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

  function ensureRunning() {
    if (finishTimerRef.current) {
      clearTimeout(finishTimerRef.current)
      finishTimerRef.current = null
    }
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }

    setVisible(true)
    setProgress((p) => (p > 8 && p < 88 ? p : 14))

    if (!tickTimerRef.current) {
      tickTimerRef.current = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 90) return prev
          const step = prev < 40 ? 9 : prev < 70 ? 4 : 1.2
          return Math.min(90, prev + step)
        })
      }, 200)
    }

    if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current)
    safetyTimerRef.current = setTimeout(() => {
      navPendingRef.current = false
      apiCountRef.current = 0
      completeNow()
    }, 10_000)
  }

  function completeNow() {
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
    }, 240)
  }

  function maybeFinish() {
    if (navPendingRef.current || apiCountRef.current > 0) return
    if (finishTimerRef.current) clearTimeout(finishTimerRef.current)
    finishTimerRef.current = setTimeout(() => {
      if (!navPendingRef.current && apiCountRef.current === 0) {
        completeNow()
      }
    }, 180)
  }

  // Route finished rendering → finish the single navigation bar!
  useEffect(() => {
    if (navPendingRef.current || visible) {
      navPendingRef.current = false
      maybeFinish()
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
        // Start ONCE per navigation click!
        if (!navPendingRef.current) {
          navPendingRef.current = true
          ensureRunning()
        }
      } catch {
        // ignore invalid href
      }
    }

    const origFetch = window.fetch.bind(window)
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const shouldTrack = !isNextInternalFetch(input, init)
      if (shouldTrack) {
        apiCountRef.current += 1
        if (!navPendingRef.current) ensureRunning()
      }
      try {
        return await origFetch(input, init)
      } finally {
        if (shouldTrack) {
          apiCountRef.current = Math.max(0, apiCountRef.current - 1)
          maybeFinish()
        }
      }
    }

    document.addEventListener('click', onClick, true)
    return () => {
      document.removeEventListener('click', onClick, true)
      window.fetch = origFetch
      clearAllTimers()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!visible && progress === 0) return null

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[9999] h-[3px]"
    >
      <div
        className="h-full transition-all duration-200 ease-out"
        style={{
          width: `${progress}%`,
          backgroundColor: 'var(--dg-brand-color, var(--red, #800e16))',
          boxShadow:
            '0 0 10px color-mix(in srgb, var(--dg-brand-color, var(--red, #800e16)) 55%, transparent)',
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
