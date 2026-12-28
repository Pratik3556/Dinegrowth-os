'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

/**
 * Global browser-top progress bar automatically themed with `var(--red)` (matches each
 * restaurant's custom brand color AND Agency primaryColor).
 * Triggers on every internal Link navigation AND every in-flight `fetch()` call.
 */
function TopProgressInner() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [progress, setProgress] = useState(0)
  const [visible, setVisible] = useState(false)

  const activeCountRef = useRef(0)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  function clearTimers() {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }
  }

  function startBar() {
    activeCountRef.current += 1
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }
    if (!visible) {
      setVisible(true)
      setProgress((p) => (p > 10 && p < 90 ? p : 16))
    }
    if (!timerRef.current) {
      timerRef.current = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 90) return prev
          const step = prev < 45 ? 10 : prev < 75 ? 4 : 1.5
          return Math.min(90, prev + step)
        })
      }, 180)
    }
  }

  function doneBar(force = false) {
    activeCountRef.current = force ? 0 : Math.max(0, activeCountRef.current - 1)
    if (activeCountRef.current > 0) return
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    setProgress(100)
    hideTimerRef.current = setTimeout(() => {
      setVisible(false)
      setProgress(0)
    }, 220)
  }

  // Finish loading bar on route transition complete
  useEffect(() => {
    doneBar(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, searchParams?.toString()])

  useEffect(() => {
    // 1. Trigger on internal link clicks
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
        startBar()
      } catch {
        // ignore invalid href
      }
    }

    // 2. Trigger on same-origin fetch() requests (OTP verify, saves, pagination, PIN unlock, etc.)
    const origFetch = window.fetch.bind(window)
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      let track = false
      try {
        const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
        const url = new URL(urlStr, window.location.href)
        if (
          url.origin === window.location.origin &&
          !url.pathname.includes('/orders/version') &&
          !url.pathname.includes('/health')
        ) {
          track = true
        }
      } catch {
        // ignore
      }
      if (track) startBar()
      try {
        return await origFetch(input, init)
      } finally {
        if (track) doneBar(false)
      }
    }

    // 3. Safety fallback so bar never hangs forever
    document.addEventListener('click', onClick, true)
    return () => {
      document.removeEventListener('click', onClick, true)
      window.fetch = origFetch
      clearTimers()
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
          boxShadow: '0 0 10px color-mix(in srgb, var(--dg-brand-color, var(--red, #800e16)) 55%, transparent)',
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
