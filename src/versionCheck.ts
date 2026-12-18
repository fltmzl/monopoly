import { getServerHttpUrl } from './multiplayer/client'

export const VERSION_RELOAD_GUARD_KEY = 'polyville_version_reload_v1'
export const VERSION_RELOAD_COOLDOWN_MS = 20_000
export const VERSION_CHECK_TIMEOUT_MS = 2500

export interface BuildVersionResponse {
  buildId?: string | null
  builtAt?: string | null
  serverBootId?: string | null
}

export type VersionCheckResult =
  | { status: 'match'; currentBuildId: string; remoteBuildId?: string; builtAt?: string }
  | { status: 'outdated'; currentBuildId: string; remoteBuildId: string; builtAt?: string }
  | { status: 'unknown'; currentBuildId: string }

interface ReloadGuardPayload {
  buildId: string
  ts: number
}

export function getCurrentBuildId(): string {
  return typeof __APP_BUILD_ID__ !== 'undefined' && __APP_BUILD_ID__ ? __APP_BUILD_ID__ : 'dev'
}

export function stripVersionQueryParam(win: Window | undefined = typeof window !== 'undefined' ? window : undefined) {
  if (!win || !win.location?.search) return
  try {
    const params = new URLSearchParams(win.location.search)
    if (!params.has('_v')) return
    params.delete('_v')
    const nextQuery = params.toString()
    const cleanUrl = `${win.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${win.location.hash}`
    win.history.replaceState({}, '', cleanUrl)
  } catch {
    // Ignore URL cleanup errors
  }
}

async function fetchJsonWithTimeout(
  url: string,
  fetchFn: typeof fetch,
  timeoutMs: number,
): Promise<BuildVersionResponse | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null
  try {
    const res = await fetchFn(url, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store',
        Pragma: 'no-cache',
      },
      ...(controller ? { signal: controller.signal } : {}),
    })
    if (!res.ok) return null
    const data = (await res.json()) as BuildVersionResponse
    return data ?? null
  } catch {
    return null
  } finally {
    if (timer) clearTimeout(timer)
  }
}

export async function checkRemoteBuildVersion(options?: {
  currentBuildId?: string
  fetchFn?: typeof fetch
  baseUrl?: string
  serverHttpUrl?: string
  timeoutMs?: number
}): Promise<VersionCheckResult> {
  const currentBuildId = options?.currentBuildId ?? getCurrentBuildId()
  if (currentBuildId === 'dev') {
    return { status: 'match', currentBuildId }
  }
  const fetchFn = options?.fetchFn ?? (typeof fetch !== 'undefined' ? fetch : undefined)
  if (!fetchFn) {
    return { status: 'unknown', currentBuildId }
  }

  const timeoutMs = options?.timeoutMs ?? VERSION_CHECK_TIMEOUT_MS
  const baseUrl = options?.baseUrl ?? (typeof import.meta !== 'undefined' ? import.meta.env?.BASE_URL : '/') ?? '/'
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  const cacheBust = `t=${Date.now()}`

  let remote = await fetchJsonWithTimeout(`${normalizedBase}version.json?${cacheBust}`, fetchFn, timeoutMs)
  if (!remote?.buildId) {
    const apiBase = (options?.serverHttpUrl ?? getServerHttpUrl()).replace(/\/+$/, '')
    if (apiBase) {
      remote = await fetchJsonWithTimeout(`${apiBase}/version?${cacheBust}`, fetchFn, timeoutMs)
    }
  }

  const remoteBuildId = typeof remote?.buildId === 'string' ? remote.buildId.trim() : ''
  if (!remoteBuildId || remoteBuildId === 'dev') {
    return { status: 'unknown', currentBuildId }
  }

  if (remoteBuildId !== currentBuildId) {
    return {
      status: 'outdated',
      currentBuildId,
      remoteBuildId,
      builtAt: remote?.builtAt ?? undefined,
    }
  }

  return {
    status: 'match',
    currentBuildId,
    remoteBuildId,
    builtAt: remote?.builtAt ?? undefined,
  }
}

export function triggerVersionReload(
  remoteBuildId: string,
  options?: {
    win?: Window
    storage?: Pick<Storage, 'getItem' | 'setItem'>
    nowMs?: number
    navigate?: (nextUrl: string) => void
    force?: boolean
  },
): boolean {
  const win = options?.win ?? (typeof window !== 'undefined' ? window : undefined)
  if (!win) return false

  const nowMs = options?.nowMs ?? Date.now()
  let storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = options?.storage
  if (!storage) {
    try {
      storage = win.sessionStorage
    } catch {
      storage = undefined
    }
  }

  // Prevent infinite reload loop if CDN/browser stubbornly caches the old HTML
  if (storage) {
    try {
      if (!options?.force) {
        const raw = storage.getItem(VERSION_RELOAD_GUARD_KEY)
        if (raw) {
          const prev = JSON.parse(raw) as Partial<ReloadGuardPayload>
          if (
            prev?.buildId === remoteBuildId &&
            typeof prev.ts === 'number' &&
            nowMs - prev.ts < VERSION_RELOAD_COOLDOWN_MS
          ) {
            return false
          }
        }
      }
      storage.setItem(
        VERSION_RELOAD_GUARD_KEY,
        JSON.stringify({ buildId: remoteBuildId, ts: nowMs } satisfies ReloadGuardPayload),
      )
    } catch {
      // Ignore storage access failures
    }
  }

  const nextUrlObj = new URL(win.location.href)
  nextUrlObj.searchParams.set('_v', remoteBuildId)
  const nextUrl = nextUrlObj.toString()

  if (options?.navigate) {
    options.navigate(nextUrl)
  } else {
    win.location.replace(nextUrl)
  }
  return true
}

export async function refreshIfOutdatedBuild(): Promise<boolean> {
  const check = await checkRemoteBuildVersion()
  if (check.status !== 'outdated') return false
  return triggerVersionReload(check.remoteBuildId)
}
