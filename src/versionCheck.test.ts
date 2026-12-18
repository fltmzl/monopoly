import { describe, expect, it } from 'vitest'
import {
  VERSION_RELOAD_COOLDOWN_MS,
  VERSION_RELOAD_GUARD_KEY,
  checkRemoteBuildVersion,
  stripVersionQueryParam,
  triggerVersionReload,
} from './versionCheck'

describe('build version check & auto-refresh', () => {
  it('detects matching vs outdated remote buildId and falls back safely', async () => {
    const devResult = await checkRemoteBuildVersion({ currentBuildId: 'dev' })
    expect(devResult.status).toBe('match')

    const matchFetch = (async () =>
      new Response(JSON.stringify({ buildId: 'abc-123', builtAt: '2026-12-18T00:00:00Z' }), {
        status: 200,
      })) as typeof fetch
    const matched = await checkRemoteBuildVersion({
      currentBuildId: 'abc-123',
      fetchFn: matchFetch,
      baseUrl: '/',
    })
    expect(matched.status).toBe('match')

    const outdatedFetch = (async () =>
      new Response(JSON.stringify({ buildId: 'def-456', builtAt: '2026-12-18T01:00:00Z' }), {
        status: 200,
      })) as typeof fetch
    const outdated = await checkRemoteBuildVersion({
      currentBuildId: 'abc-123',
      fetchFn: outdatedFetch,
      baseUrl: '/',
    })
    expect(outdated).toEqual({
      status: 'outdated',
      currentBuildId: 'abc-123',
      remoteBuildId: 'def-456',
      builtAt: '2026-12-18T01:00:00Z',
    })

    // Falls back to server /version endpoint if /version.json returns 404
    const fallbackFetch = (async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/version.json')) {
        return new Response('not found', { status: 404 })
      }
      return new Response(JSON.stringify({ buildId: 'srv-789' }), { status: 200 })
    }) as typeof fetch
    const fallback = await checkRemoteBuildVersion({
      currentBuildId: 'abc-123',
      fetchFn: fallbackFetch,
      baseUrl: '/',
      serverHttpUrl: '/colyseus',
    })
    expect(fallback.status).toBe('outdated')
    if (fallback.status === 'outdated') {
      expect(fallback.remoteBuildId).toBe('srv-789')
    }
  })

  it('reloads with cache-busting _v param once and guards against infinite reload loops', () => {
    const store = new Map<string, string>()
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v)
      },
    }
    const navigated: string[] = []
    const mockWin = {
      location: { href: 'https://polyville.example.com/?handoffRoom=ABCD' },
    } as unknown as Window

    const first = triggerVersionReload('def-456', {
      win: mockWin,
      storage: mockStorage,
      nowMs: 1000,
      navigate: (u) => navigated.push(u),
    })
    expect(first).toBe(true)
    expect(navigated[0]).toBe('https://polyville.example.com/?handoffRoom=ABCD&_v=def-456')
    expect(store.get(VERSION_RELOAD_GUARD_KEY)).toContain('def-456')

    // Second immediate attempt for same remoteBuildId within cooldown is suppressed
    const suppressed = triggerVersionReload('def-456', {
      win: mockWin,
      storage: mockStorage,
      nowMs: 5000,
      navigate: (u) => navigated.push(u),
    })
    expect(suppressed).toBe(false)
    expect(navigated).toHaveLength(1)

    // After cooldown OR for a newer buildId, reload proceeds again
    const newer = triggerVersionReload('ghi-999', {
      win: mockWin,
      storage: mockStorage,
      nowMs: 5000,
      navigate: (u) => navigated.push(u),
    })
    expect(newer).toBe(true)

    const afterCooldown = triggerVersionReload('ghi-999', {
      win: mockWin,
      storage: mockStorage,
      nowMs: 5000 + VERSION_RELOAD_COOLDOWN_MS + 1,
      navigate: (u) => navigated.push(u),
    })
    expect(afterCooldown).toBe(true)
  })

  it('strips _v query parameter cleanly on startup', () => {
    let replacedUrl = ''
    const mockWin = {
      location: {
        pathname: '/',
        search: '?_v=def-456&handoffRoom=ROOM1',
        hash: '#lobby',
      },
      history: {
        replaceState: (_state: unknown, _title: string, nextUrl: string) => {
          replacedUrl = nextUrl
        },
      },
    } as unknown as Window

    stripVersionQueryParam(mockWin)
    expect(replacedUrl).toBe('/?handoffRoom=ROOM1#lobby')
  })
})
