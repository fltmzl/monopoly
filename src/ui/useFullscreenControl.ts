import { useCallback, useEffect, useRef, useState } from 'react'

type FullscreenDoc = Document & {
  webkitFullscreenElement?: Element | null
  webkitExitFullscreen?: () => Promise<void> | void
}

type FullscreenEl = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void
}

function getFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null
  const doc = document as FullscreenDoc
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null
}

export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false
  const el = document.documentElement as FullscreenEl
  return Boolean(el.requestFullscreen || el.webkitRequestFullscreen)
}

export function isMobileLandscapeViewport(): boolean {
  if (typeof window === 'undefined') return false
  const isShortLandscape = window.innerHeight <= 539 && window.innerWidth > window.innerHeight
  if (!isShortLandscape) return false
  const isCoarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  return isCoarsePointer || window.innerWidth <= 1024
}

export async function requestAppFullscreen(): Promise<boolean> {
  if (typeof document === 'undefined') return false
  if (getFullscreenElement()) return true
  const el = document.documentElement as FullscreenEl
  try {
    if (el.requestFullscreen) {
      await el.requestFullscreen({ navigationUI: 'hide' }).catch(() => el.requestFullscreen())
      return Boolean(getFullscreenElement())
    }
    if (el.webkitRequestFullscreen) {
      await el.webkitRequestFullscreen()
      return Boolean(getFullscreenElement())
    }
  } catch {
    // Browsers may reject fullscreen without an active user gesture or in embedded webviews.
  }
  return false
}

export async function exitAppFullscreen(): Promise<void> {
  if (typeof document === 'undefined' || !getFullscreenElement()) return
  const doc = document as FullscreenDoc
  try {
    if (doc.exitFullscreen) {
      await doc.exitFullscreen()
    } else if (doc.webkitExitFullscreen) {
      await doc.webkitExitFullscreen()
    }
  } catch {
    // Ignore exit failures.
  }
}

let userManuallyExitedFullscreen = false

export function useFullscreenControl() {
  const [supported] = useState(() => isFullscreenSupported())
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(getFullscreenElement()))
  const [isMobileLandscape, setIsMobileLandscape] = useState(() => isMobileLandscapeViewport())

  useEffect(() => {
    const syncFs = () => {
      const active = Boolean(getFullscreenElement())
      setIsFullscreen(active)
    }
    const syncViewport = () => {
      const ml = isMobileLandscapeViewport()
      setIsMobileLandscape(ml)
      if (!ml) {
        userManuallyExitedFullscreen = false
      }
    }

    document.addEventListener('fullscreenchange', syncFs)
    document.addEventListener('webkitfullscreenchange', syncFs)
    window.addEventListener('resize', syncViewport)
    window.addEventListener('orientationchange', syncViewport)
    return () => {
      document.removeEventListener('fullscreenchange', syncFs)
      document.removeEventListener('webkitfullscreenchange', syncFs)
      window.removeEventListener('resize', syncViewport)
      window.removeEventListener('orientationchange', syncViewport)
    }
  }, [])

  const enterFullscreen = useCallback(async () => {
    userManuallyExitedFullscreen = false
    return requestAppFullscreen()
  }, [])

  const toggleFullscreen = useCallback(async () => {
    if (getFullscreenElement()) {
      userManuallyExitedFullscreen = true
      await exitAppFullscreen()
    } else {
      userManuallyExitedFullscreen = false
      await requestAppFullscreen()
    }
  }, [])

  return {
    supported,
    isFullscreen,
    isMobileLandscape,
    enterFullscreen,
    toggleFullscreen,
  }
}

/**
 * Automatically enters fullscreen on mobile landscape: tries immediately on
 * orientation switch and binds a capture-phase gesture fallback on the first tap
 * because browsers require a user gesture to enter Fullscreen API.
 */
export function useAutoMobileLandscapeFullscreen() {
  const { supported, isMobileLandscape, isFullscreen } = useFullscreenControl()
  const tryingRef = useRef(false)

  useEffect(() => {
    if (!supported || !isMobileLandscape || isFullscreen || userManuallyExitedFullscreen) {
      return
    }

    const attempt = () => {
      if (tryingRef.current || userManuallyExitedFullscreen || getFullscreenElement()) return
      tryingRef.current = true
      void requestAppFullscreen().finally(() => {
        tryingRef.current = false
      })
    }

    // Attempt right away (succeeds in permissive webviews / already-engaged pages)
    attempt()

    // Fallback on the user's very next tap/click (standard Chrome/Android gesture requirement)
    const onGesture = () => {
      if (!isMobileLandscapeViewport() || userManuallyExitedFullscreen || getFullscreenElement()) {
        return
      }
      attempt()
    }
    window.addEventListener('pointerup', onGesture, { capture: true })
    window.addEventListener('touchend', onGesture, { capture: true, passive: true })
    return () => {
      window.removeEventListener('pointerup', onGesture, { capture: true })
      window.removeEventListener('touchend', onGesture, { capture: true })
    }
  }, [supported, isMobileLandscape, isFullscreen])
}
