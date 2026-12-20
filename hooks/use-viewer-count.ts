'use client'

import { useEffect, useRef, useState } from 'react'

import {
  VIEWER_HEARTBEAT_INTERVAL_MS,
  VIEWER_PRESENCE_COOKIE_MAX_AGE_SECONDS,
  VIEWER_PRESENCE_COOKIE_NAME,
} from '@/constants/viewer-presence'
import type { ViewerCountResponse } from '@/types/viewers'

type ViewerCountMode = 'heartbeat' | 'readonly'

interface UseViewerCountOptions {
  mode?: ViewerCountMode
  enabled?: boolean
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null
  const prefix = `${encodeURIComponent(name)}=`
  const parts = document.cookie.split(';')
  for (const part of parts) {
    const trimmed = part.trim()
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length))
    }
  }
  return null
}

function createClientViewerPresenceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '')
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 18)}`
}

function ensureClientViewerPresenceCookie(): void {
  if (typeof document === 'undefined') return
  if (readCookie(VIEWER_PRESENCE_COOKIE_NAME)) return

  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie =
    `${encodeURIComponent(VIEWER_PRESENCE_COOKIE_NAME)}=${encodeURIComponent(createClientViewerPresenceId())}; ` +
    `Max-Age=${VIEWER_PRESENCE_COOKIE_MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`
}

/** Reads (or, in heartbeat mode, refreshes) the viewer count; `null` when the request fails. */
async function readViewerCount(mode: ViewerCountMode): Promise<number | null> {
  try {
    if (mode === 'heartbeat') {
      ensureClientViewerPresenceCookie()
    }

    const res = await fetch('/api/viewers', {
      method: mode === 'heartbeat' ? 'POST' : 'GET',
      cache: 'no-cache',
    })
    const json = (await res.json().catch(() => null)) as ViewerCountResponse | null
    if (!res.ok || !json?.success || typeof json.data?.count !== 'number') return null
    return Math.max(0, Math.round(json.data.count))
  } catch {
    return null
  }
}

export function useViewerCount(options: UseViewerCountOptions = {}) {
  const { mode = 'readonly', enabled = true } = options

  const [count, setCount] = useState(0)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null)
  const [tabVisible, setTabVisible] = useState(true)

  const inFlightRef = useRef(false)

  useEffect(() => {
    const sync = () => setTabVisible(document.visibilityState === 'visible')
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [])

  useEffect(() => {
    if (!enabled || !tabVisible) return

    const poll = () => {
      if (inFlightRef.current) return
      inFlightRef.current = true
      void readViewerCount(mode).then((nextCount) => {
        inFlightRef.current = false
        if (nextCount === null) {
          setError('Failed to read online viewer count')
        } else {
          setCount(nextCount)
          setError(null)
          setLastUpdatedAt(new Date().toISOString())
        }
        setHasLoaded(true)
      })
    }

    poll()
    const timer = window.setInterval(poll, VIEWER_HEARTBEAT_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [enabled, mode, tabVisible])

  const loading = enabled && !hasLoaded
  return { count, loading, error, lastUpdatedAt }
}
