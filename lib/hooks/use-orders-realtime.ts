'use client'

import { useEffect, useRef, useState } from 'react'
import { createRealtimeClient, type SealedLiveQuery } from '@neon/realtime/client'
import { drizzleParsers } from '@neon/realtime-drizzle/client'

type SignalRow = { id: string; orders_version: number }
type SignalResponse =
  | { configured: false }
  | { configured: true; url: string; sealedQuery: SealedLiveQuery<SignalRow> }

export type RealtimeStatus = 'connecting' | 'live' | 'fallback'

/**
 * Subscribes to instant Neon Realtime WebSocket updates for a restaurant's `orders_version`.
 * - While `live`: ZERO polling requests hit Cloudflare Workers or Neon!
 * - If not configured or disconnected: silently falls back to a calm 30s visibility-aware check.
 */
export function useOrdersRealtime({
  signalEndpoint,
  initialVersion,
  enabled = true,
  fallbackIntervalMs = 30_000,
  onVersionBump,
  onFallbackTick,
}: {
  signalEndpoint: string
  initialVersion: number
  enabled?: boolean
  fallbackIntervalMs?: number
  onVersionBump: (nextVersion: number) => void
  onFallbackTick: () => void
}): RealtimeStatus {
  const [status, setStatus] = useState<RealtimeStatus>('connecting')
  const versionRef = useRef(initialVersion)
  const onBumpRef = useRef(onVersionBump)
  const onFallbackRef = useRef(onFallbackTick)
  const statusRef = useRef<RealtimeStatus>('connecting')
  const everLiveRef = useRef(false)
  const lastBeaconRef = useRef<Record<string, number>>({})

  function reportTelemetry(event: 'failed' | 'reconnected' | 'fallback_poll') {
    const now = Date.now()
    if (now - (lastBeaconRef.current[event] ?? 0) < 60_000) return
    lastBeaconRef.current[event] = now
    try {
      const blob = new Blob([JSON.stringify({ event })], { type: 'application/json' })
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/realtime/telemetry', blob)
      }
    } catch {
      // Telemetry is strictly best-effort
    }
  }

  useEffect(() => {
    onBumpRef.current = onVersionBump
  }, [onVersionBump])

  useEffect(() => {
    onFallbackRef.current = onFallbackTick
  }, [onFallbackTick])

  useEffect(() => {
    versionRef.current = initialVersion
  }, [initialVersion])

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    let authRedirected = false
    let client: ReturnType<typeof createRealtimeClient> | null = null
    let stopAutoRenew: (() => void) | null = null
    let unsubscribe: (() => void) | null = null
    let connecting = false

    const isHidden = () => document.visibilityState === 'hidden'

    function teardownSocket() {
      stopAutoRenew?.()
      stopAutoRenew = null
      unsubscribe?.()
      unsubscribe = null
      client?.close()
      client = null
    }

    async function fetchSignal(): Promise<SignalResponse | null> {
      if (authRedirected || isHidden()) return null
      try {
        const res = await fetch(signalEndpoint, {
          method: 'POST',
          cache: 'no-store',
          redirect: 'manual',
        })
        // If Cloudflare Zero Trust or auth redirects (302), stop retrying immediately instead of spamming CORS errors.
        if (res.type === 'opaqueredirect' || res.status === 401 || res.status === 403) {
          authRedirected = true
          statusRef.current = 'fallback'
          setStatus('fallback')
          return null
        }
        if (!res.ok) return null
        return (await res.json()) as SignalResponse
      } catch {
        return null
      }
    }

    async function connect() {
      if (cancelled || authRedirected || connecting || client) return
      if (isHidden()) return
      connecting = true
      try {
        const initial = await fetchSignal()
        if (cancelled || isHidden()) return
        if (!initial || !initial.configured) {
          statusRef.current = 'fallback'
          setStatus('fallback')
          return
        }

        client = createRealtimeClient({
          url: initial.url,
          parsers: { ...drizzleParsers },
        })

        const sub = client.subscribe(initial.sealedQuery, {
          sealer: {
            seal: async () => {
              const fresh = await fetchSignal()
              if (!fresh || !fresh.configured) {
                throw new Error('Realtime signal unavailable')
              }
              return fresh.sealedQuery
            },
          },
        })

        const removeChange = sub.onChange((snapshot) => {
          if (cancelled) return
          if (snapshot.status === 'live') {
            if (everLiveRef.current && statusRef.current === 'fallback') {
              reportTelemetry('reconnected')
            }
            everLiveRef.current = true
            statusRef.current = 'live'
            setStatus('live')
          } else if (snapshot.status === 'error') {
            statusRef.current = 'fallback'
            setStatus('fallback')
            reportTelemetry('failed')
          }

          const row = snapshot.data?.[0]
          if (row && typeof row.orders_version === 'number') {
            if (row.orders_version !== versionRef.current) {
              versionRef.current = row.orders_version
              onBumpRef.current(row.orders_version)
            }
          }
        })

        stopAutoRenew = sub.autoRenew()
        unsubscribe = () => {
          removeChange()
          sub.unsubscribe()
        }
      } catch {
        statusRef.current = 'fallback'
        setStatus('fallback')
        reportTelemetry('failed')
      } finally {
        connecting = false
      }
    }

    function handleVisibilityChange() {
      if (cancelled || authRedirected) return
      if (document.visibilityState === 'hidden') {
        // Pause Neon Realtime capability renewal while the tab is hidden to avoid idle Worker & Neon wake-ups.
        teardownSocket()
      } else {
        // Reconnect immediately and refresh once on return so no updates are missed.
        onFallbackRef.current()
        void connect()
      }
    }

    if (document.visibilityState === 'visible') {
      void connect()
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)

    // Calm fallback check ONLY when WebSocket isn't live (zero requests while live, hidden, or after auth redirect!)
    const fallbackTimer = setInterval(() => {
      if (authRedirected) return
      if (document.visibilityState !== 'visible') return
      if (statusRef.current === 'live') return
      reportTelemetry('fallback_poll')
      onFallbackRef.current()
    }, fallbackIntervalMs)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      clearInterval(fallbackTimer)
      teardownSocket()
    }
  }, [signalEndpoint, enabled, fallbackIntervalMs])

  return status
}
