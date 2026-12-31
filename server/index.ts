import { existsSync, readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { randomBytes } from 'node:crypto'
import { resolve } from 'node:path'
import { Server } from 'colyseus'
import { WebSocketTransport } from '@colyseus/ws-transport'
import { MonopolyRoom } from './MonopolyRoom'
import {
  applyAntiCrawlHeaders,
  createSlidingRateLimiter,
  getClientIp,
  isDecoyProbePath,
  isSuspiciousCrawlerOrScanner,
  normalizeAdminPortalPath,
  renderAdminPortalHtml,
} from './adminPortal'
import {
  AccountStoreError,
  defaultLeaderboardStore,
} from './leaderboardStore'
import {
  defaultSaveStore,
  generateSaveId,
  isUserAuthorizedForSave,
  isUserHostOfSave,
  normalizeSavedSessionPayload,
  sanitizeSaveId,
  toSavedSessionSummary,
} from './saveStore'

function loadEnvFiles() {
  for (const filename of ['.env.local', '.env']) {
    const filePath = resolve(process.cwd(), filename)
    if (!existsSync(filePath)) continue
    const lines = readFileSync(filePath, 'utf8').split(/\r?\n/)
    for (const rawLine of lines) {
      const line = rawLine.trim()
      if (!line || line.startsWith('#')) continue
      const eqIdx = line.indexOf('=')
      if (eqIdx <= 0) continue
      const key = line.slice(0, eqIdx).trim()
      let val = line.slice(eqIdx + 1).trim()
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1)
      }
      if (key && process.env[key] === undefined) {
        process.env[key] = val
      }
    }
  }
}

function extractBearerToken(req: IncomingMessage): string {
  const authHeader = req.headers?.authorization
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim()
  }
  const xToken = req.headers?.['x-auth-token']
  if (typeof xToken === 'string' && xToken.trim()) {
    return xToken.trim()
  }
  return ''
}

function parsePort(raw: string | undefined, fallback: number): number {
  const num = Number(raw)
  return Number.isInteger(num) && num >= 1 && num <= 65535 ? num : fallback
}

function readJsonBody(req: IncomingMessage, maxBytes = 2 * 1024 * 1024): Promise<unknown> {
  return new Promise((resolvePromise, reject) => {
    const chunks: Buffer[] = []
    let total = 0
    req.on('data', (chunk: Buffer) => {
      total += chunk.length
      if (total > maxBytes) {
        reject(new Error('Payload terlalu besar (maks 2MB).'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolvePromise(text ? JSON.parse(text) : {})
      } catch {
        reject(new Error('Format JSON tidak valid.'))
      }
    })
    req.on('error', reject)
  })
}

const SERVER_BOOT_ID = Date.now().toString(36)

function readDistBuildVersion(): { buildId?: string; builtAt?: string } | null {
  try {
    const versionFile = resolve(process.cwd(), 'dist', 'version.json')
    if (!existsSync(versionFile)) return null
    const parsed = JSON.parse(readFileSync(versionFile, 'utf8')) as {
      buildId?: string
      builtAt?: string
    }
    return parsed?.buildId ? parsed : null
  } catch {
    return null
  }
}

loadEnvFiles()
const PORT = parsePort(
  process.env.SERVER_PORT || process.env.PORT || process.env.VITE_SERVER_PORT,
  2567,
)
const SUPERADMIN_USERNAME = (process.env.SUPERADMIN_USERNAME ?? '').trim()
const SUPERADMIN_INITIAL_PASSWORD = (process.env.SUPERADMIN_INITIAL_PASSWORD ?? '').trim()
const ADMIN_PORTAL_PATH = normalizeAdminPortalPath(process.env.ADMIN_PORTAL_PATH)
const IS_PRODUCTION = process.env.NODE_ENV === 'production'
const CORS_ALLOWED_ORIGINS = new Set(
  (process.env.CORS_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean),
)

function resolveAllowedCorsOrigin(req: IncomingMessage): string | null {
  const rawOrigin = req.headers?.origin
  if (typeof rawOrigin !== 'string' || !rawOrigin.trim()) return null
  const normalized = rawOrigin.trim().replace(/\/+$/, '')
  if (CORS_ALLOWED_ORIGINS.has(normalized)) return normalized
  if (!IS_PRODUCTION && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized)) {
    return normalized
  }
  return null
}

if (SUPERADMIN_USERNAME && SUPERADMIN_INITIAL_PASSWORD) {
  try {
    defaultLeaderboardStore.ensureSuperAdminAccount(
      SUPERADMIN_USERNAME,
      SUPERADMIN_INITIAL_PASSWORD,
    )
  } catch (err) {
    console.error('[Polyville Server] Gagal inisialisasi akun Superadmin:', err)
  }
}

const authRateLimiter = createSlidingRateLimiter(25, 5 * 60 * 1000)
const friendActionLimiter = createSlidingRateLimiter(40, 60 * 1000)
const adminPortalFailLimiter = createSlidingRateLimiter(10, 15 * 60 * 1000)
const decoyProbeLimiter = createSlidingRateLimiter(6, 30 * 60 * 1000)

interface FriendStreamClient {
  res: ServerResponse
  roomId: string | null
  heartbeat: ReturnType<typeof setInterval>
}

interface StoredRoomInvite {
  id: string
  fromUsername: string
  roomId: string
  boardPreset?: 'standard_40' | 'mega_56' | 'jateng_56'
  createdAt: number
  expiresAt: number
}

const friendStreams = new Map<string, Set<FriendStreamClient>>()
const pendingRoomInvites = new Map<string, StoredRoomInvite[]>()
const ROOM_INVITE_TTL_MS = 5 * 60 * 1000

function pruneAndGetRoomInvites(usernameLower: string): StoredRoomInvite[] {
  const now = Date.now()
  const list = pendingRoomInvites.get(usernameLower)
  if (!list || list.length === 0) return []
  const fresh = list.filter((inv) => inv.expiresAt > now)
  if (fresh.length === 0) {
    pendingRoomInvites.delete(usernameLower)
  } else if (fresh.length !== list.length) {
    pendingRoomInvites.set(usernameLower, fresh)
  }
  return fresh
}

function getFriendPresence(usernameLower: string): { online: boolean; roomId: string | null } {
  const set = friendStreams.get(usernameLower)
  if (!set || set.size === 0) return { online: false, roomId: null }
  let roomId: string | null = null
  for (const client of set) {
    if (client.roomId) {
      roomId = client.roomId
      break
    }
  }
  return { online: true, roomId }
}

function pushFriendEvent(usernameLower: string, eventName: string, data: unknown) {
  const set = friendStreams.get(usernameLower)
  if (!set || set.size === 0) return
  const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`
  for (const client of set) {
    try {
      client.res.write(payload)
    } catch {
      // Closed socket will be cleaned up on 'close'
    }
  }
}

function notifyFriendsPresence(
  token: string,
  username: string,
  usernameLower: string,
) {
  try {
    const overview = defaultLeaderboardStore.listFriendsAndRequests(token)
    const presence = getFriendPresence(usernameLower)
    for (const f of overview.friends) {
      pushFriendEvent(f.usernameLower, 'presence_update', {
        username,
        online: presence.online,
        roomId: presence.roomId,
      })
    }
  } catch {
    // Ignore if token expired
  }
}

function isSuperAdminUser(username: string | null | undefined): boolean {
  if (!SUPERADMIN_USERNAME || !username) return false
  return username.trim().toLowerCase() === SUPERADMIN_USERNAME.toLowerCase()
}

const gameServer = new Server({
  transport: new WebSocketTransport({
    maxPayload: 1024 * 1024,
  }),
  express: (app) => {
    app.disable('x-powered-by')
    app.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
      applyAntiCrawlHeaders(res, false)
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('X-Frame-Options', 'DENY')
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
      res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
      const allowedOrigin = resolveAllowedCorsOrigin(req)
      if (allowedOrigin) {
        res.setHeader('Access-Control-Allow-Origin', allowedOrigin)
        res.setHeader('Vary', 'Origin')
      }
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Auth-Token')
      if (req.method === 'OPTIONS') {
        res.statusCode = allowedOrigin || !req.headers?.origin ? 204 : 403
        res.end()
        return
      }
      if (isDecoyProbePath(req.url)) {
        decoyProbeLimiter.hit(getClientIp(req))
        res.statusCode = 404
        res.setHeader('Content-Type', 'text/plain; charset=utf-8')
        res.end('Not Found')
        return
      }
      next()
    })

    app.get(
      '/robots.txt',
      (_req: unknown, res: ServerResponse) => {
        applyAntiCrawlHeaders(res, false)
        res.setHeader('Content-Type', 'text/plain; charset=utf-8')
        res.end('User-agent: *\nDisallow: /\n')
      },
    )

    app.get('/health', (_req: unknown, res: { json: (body: unknown) => void }) => {
      res.json({ ok: true, service: 'polyville-colyseus', serverBootId: SERVER_BOOT_ID })
    })
    app.get(
      '/version',
      (_req: unknown, res: { setHeader: (k: string, v: string) => void; json: (body: unknown) => void }) => {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
        const distInfo = readDistBuildVersion()
        res.json({
          buildId: distInfo?.buildId ?? null,
          builtAt: distInfo?.builtAt ?? null,
          serverBootId: SERVER_BOOT_ID,
        })
      },
    )
    app.get('/', (_req: unknown, res: { send: (body: string) => void }) => {
      res.send('Polyville 3D Colyseus Multiplayer Server')
    })

    app.post(
      '/auth/register',
      async (
        req: IncomingMessage,
        res: ServerResponse & { status: (code: number) => { json: (body: unknown) => void } },
      ) => {
        applyAntiCrawlHeaders(res, true)
        const limit = authRateLimiter.hit(getClientIp(req))
        if (!limit.allowed) {
          res.status(429).json({
            error: `Terlalu banyak percobaan. Coba lagi dalam ${limit.retryAfterSec} detik.`,
          })
          return
        }
        try {
          const body = (await readJsonBody(req)) as { username?: string; password?: string }
          const created = defaultLeaderboardStore.registerUsername(body?.username, body?.password)
          res.status(201).json(created)
        } catch (err) {
          if (err instanceof AccountStoreError) {
            res.status(err.statusCode).json({ error: err.message })
            return
          }
          res.status(400).json({
            error: err instanceof Error ? err.message : 'Gagal mendaftarkan akun.',
          })
        }
      },
    )

    app.post(
      '/auth/login',
      async (
        req: IncomingMessage,
        res: ServerResponse & { status: (code: number) => { json: (body: unknown) => void }; json: (body: unknown) => void },
      ) => {
        applyAntiCrawlHeaders(res, true)
        const limit = authRateLimiter.hit(getClientIp(req))
        if (!limit.allowed) {
          res.status(429).json({
            error: `Terlalu banyak percobaan login. Coba lagi dalam ${limit.retryAfterSec} detik.`,
          })
          return
        }
        try {
          const body = (await readJsonBody(req)) as { username?: string; password?: string }
          if (isSuperAdminUser(body?.username)) {
            res.status(403).json({
              error: 'Akun Superadmin khusus manajemen portal dan tidak dapat digunakan untuk bermain.',
            })
            return
          }
          const session = defaultLeaderboardStore.loginWithUsername(body?.username, body?.password)
          res.json(session)
        } catch (err) {
          if (err instanceof AccountStoreError) {
            res.status(err.statusCode).json({ error: err.message })
            return
          }
          res.status(400).json({
            error: err instanceof Error ? err.message : 'Gagal login akun.',
          })
        }
      },
    )

    app.post(
      '/auth/password',
      async (
        req: IncomingMessage,
        res: ServerResponse & { status: (code: number) => { json: (body: unknown) => void }; json: (body: unknown) => void },
      ) => {
        applyAntiCrawlHeaders(res, true)
        try {
          const token = extractBearerToken(req)
          const body = (await readJsonBody(req)) as {
            currentPassword?: string
            newPassword?: string
          }
          const profile = defaultLeaderboardStore.setOrChangePassword(token, body ?? {})
          res.json({ profile })
        } catch (err) {
          if (err instanceof AccountStoreError) {
            res.status(err.statusCode).json({ error: err.message })
            return
          }
          res.status(400).json({
            error: err instanceof Error ? err.message : 'Gagal memperbarui password.',
          })
        }
      },
    )

    app.get(
      '/auth/session',
      (
        req: IncomingMessage,
        res: { status: (code: number) => { json: (body: unknown) => void }; json: (body: unknown) => void },
      ) => {
        const token = extractBearerToken(req)
        const profile = defaultLeaderboardStore.getProfileByToken(token)
        if (!profile) {
          res.status(401).json({ error: 'Sesi login tidak valid atau kedaluwarsa.' })
          return
        }
        if (isSuperAdminUser(profile.username)) {
          res.status(403).json({
            error: 'Akun Superadmin khusus manajemen portal dan tidak dapat digunakan untuk bermain.',
          })
          return
        }
        res.json({ profile })
      },
    )

    app.post(
      '/auth/logout',
      (req: IncomingMessage, res: { json: (body: unknown) => void }) => {
        const token = extractBearerToken(req)
        defaultLeaderboardStore.logoutToken(token)
        res.json({ ok: true })
      },
    )

    app.delete(
      '/auth/account',
      async (
        req: IncomingMessage,
        res: { status: (code: number) => { json: (body: unknown) => void }; json: (body: unknown) => void },
      ) => {
        try {
          const token = extractBearerToken(req)
          const body = (await readJsonBody(req)) as { confirmUsername?: string }
          const result = defaultLeaderboardStore.deleteAccountByToken(
            token,
            body?.confirmUsername,
          )
          res.json({ ok: true, deletedUsername: result.deletedUsername })
        } catch (err) {
          if (err instanceof AccountStoreError) {
            res.status(err.statusCode).json({ error: err.message })
            return
          }
          res.status(400).json({
            error: err instanceof Error ? err.message : 'Gagal menghapus akun.',
          })
        }
      },
    )

    app.get(
      '/leaderboard',
      (
        req: { query?: { limit?: string } },
        res: { json: (body: unknown) => void },
      ) => {
        const limit = Number(req.query?.limit)
        const entries = defaultLeaderboardStore.getLeaderboard(
          Number.isFinite(limit) && limit > 0 ? limit : 50,
          SUPERADMIN_USERNAME ? [SUPERADMIN_USERNAME] : [],
        )
        res.json({ leaderboard: entries })
      },
    )

    app.get(
      '/friends/events',
      (
        req: IncomingMessage,
        res: ServerResponse & { status: (code: number) => { json: (body: unknown) => void } },
      ) => {
        applyAntiCrawlHeaders(res, true)
        const parsedUrl = new URL(req.url ?? '/', 'http://localhost')
        const queryToken = parsedUrl.searchParams.get('token')?.trim() ?? ''
        const token = extractBearerToken(req) || queryToken
        const profile = token ? defaultLeaderboardStore.getProfileByToken(token) : null
        if (!profile || isSuperAdminUser(profile.username)) {
          res.status(401).json({ error: 'Sesi login tidak valid.' })
          return
        }
        const initialRoomId = parsedUrl.searchParams.get('roomId')?.trim() || null
        const userLower = profile.username.toLowerCase()

        res.statusCode = 200
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
        res.setHeader('Cache-Control', 'no-cache, no-transform')
        res.setHeader('Connection', 'keep-alive')
        res.setHeader('X-Accel-Buffering', 'no')
        res.flushHeaders?.()

        const heartbeat = setInterval(() => {
          try {
            res.write(': ping\n\n')
          } catch {
            // Ignored
          }
        }, 25_000)

        const entry: FriendStreamClient = { res, roomId: initialRoomId, heartbeat }
        let set = friendStreams.get(userLower)
        const wasOffline = !set || set.size === 0
        if (!set) {
          set = new Set()
          friendStreams.set(userLower, set)
        }
        set.add(entry)

        res.write(`event: connected\ndata: ${JSON.stringify({ username: profile.username })}\n\n`)
        if (wasOffline || initialRoomId) {
          notifyFriendsPresence(token, profile.username, userLower)
        }

        req.on('close', () => {
          clearInterval(heartbeat)
          const curSet = friendStreams.get(userLower)
          if (curSet) {
            curSet.delete(entry)
            if (curSet.size === 0) {
              friendStreams.delete(userLower)
            }
          }
          notifyFriendsPresence(token, profile.username, userLower)
        })
      },
    )

    app.post(
      '/friends/presence',
      async (
        req: IncomingMessage,
        res: ServerResponse & { status: (code: number) => { json: (body: unknown) => void }; json: (body: unknown) => void },
      ) => {
        const token = extractBearerToken(req)
        const profile = token ? defaultLeaderboardStore.getProfileByToken(token) : null
        if (!profile || isSuperAdminUser(profile.username)) {
          res.status(401).json({ error: 'Sesi login tidak valid.' })
          return
        }
        try {
          const body = (await readJsonBody(req)) as { roomId?: string | null }
          const nextRoomId =
            typeof body?.roomId === 'string' && body.roomId.trim() ? body.roomId.trim() : null
          const userLower = profile.username.toLowerCase()
          const set = friendStreams.get(userLower)
          if (set) {
            for (const client of set) {
              client.roomId = nextRoomId
            }
          }
          notifyFriendsPresence(token, profile.username, userLower)
          res.json({ ok: true })
        } catch {
          res.status(400).json({ error: 'Gagal memperbarui status.' })
        }
      },
    )

    app.get(
      '/friends',
      (
        req: IncomingMessage,
        res: ServerResponse & { status: (code: number) => { json: (body: unknown) => void }; json: (body: unknown) => void },
      ) => {
        applyAntiCrawlHeaders(res, true)
        const token = extractBearerToken(req)
        const profile = token ? defaultLeaderboardStore.getProfileByToken(token) : null
        if (!profile || isSuperAdminUser(profile.username)) {
          res.status(401).json({ error: 'Login terlebih dahulu untuk mengakses daftar teman.' })
          return
        }
        try {
          const data = defaultLeaderboardStore.listFriendsAndRequests(token)
          const friends = data.friends.map((f) => {
            const p = getFriendPresence(f.usernameLower)
            return {
              username: f.username,
              equippedDice: f.equippedDice,
              totalWins: f.totalWins,
              totalMatches: f.totalMatches,
              dominantTitle: f.dominantTitle,
              online: p.online,
              roomId: p.roomId,
              since: f.since,
            }
          })
          const roomInvites = pruneAndGetRoomInvites(data.meLower)
          res.json({
            friends,
            incomingRequests: data.incomingRequests,
            outgoingRequests: data.outgoingRequests,
            roomInvites,
          })
        } catch (err) {
          if (err instanceof AccountStoreError) {
            res.status(err.statusCode).json({ error: err.message })
            return
          }
          res.status(400).json({ error: 'Gagal memuat daftar teman.' })
        }
      },
    )

    app.post(
      '/friends/request',
      async (
        req: IncomingMessage,
        res: ServerResponse & { status: (code: number) => { json: (body: unknown) => void }; json: (body: unknown) => void },
      ) => {
        applyAntiCrawlHeaders(res, true)
        const limit = friendActionLimiter.hit(getClientIp(req))
        if (!limit.allowed) {
          res.status(429).json({ error: `Terlalu cepat. Coba lagi dalam ${limit.retryAfterSec} detik.` })
          return
        }
        try {
          const token = extractBearerToken(req)
          const body = (await readJsonBody(req)) as { username?: string }
          if (isSuperAdminUser(body?.username)) {
            res.status(404).json({ error: 'Username tidak ditemukan.' })
            return
          }
          const result = defaultLeaderboardStore.sendFriendRequest(token, body?.username ?? '')
          if (result.status === 'pending') {
            pushFriendEvent(result.targetLower, 'friend_request', {
              username: result.fromUsername,
              equippedDice: result.fromDice,
              totalWins: result.fromWins,
              createdAt: result.createdAt,
            })
          } else {
            pushFriendEvent(result.targetLower, 'friend_accepted', {
              username: result.fromUsername,
            })
          }
          res.json({ ok: true, status: result.status, targetUsername: result.targetUsername })
        } catch (err) {
          if (err instanceof AccountStoreError) {
            res.status(err.statusCode).json({ error: err.message })
            return
          }
          res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mengirim permintaan teman.' })
        }
      },
    )

    app.post(
      '/friends/respond',
      async (
        req: IncomingMessage,
        res: ServerResponse & { status: (code: number) => { json: (body: unknown) => void }; json: (body: unknown) => void },
      ) => {
        applyAntiCrawlHeaders(res, true)
        try {
          const token = extractBearerToken(req)
          const body = (await readJsonBody(req)) as { username?: string; accept?: boolean }
          const result = defaultLeaderboardStore.respondFriendRequest(
            token,
            body?.username ?? '',
            Boolean(body?.accept),
          )
          if (result.status === 'accepted') {
            pushFriendEvent(result.otherLower, 'friend_accepted', {
              username: result.meUsername,
            })
          } else {
            pushFriendEvent(result.otherLower, 'friends_refresh', {})
          }
          res.json({ ok: true, status: result.status })
        } catch (err) {
          if (err instanceof AccountStoreError) {
            res.status(err.statusCode).json({ error: err.message })
            return
          }
          res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memproses permintaan.' })
        }
      },
    )

    app.post(
      '/friends/remove',
      async (
        req: IncomingMessage,
        res: ServerResponse & { status: (code: number) => { json: (body: unknown) => void }; json: (body: unknown) => void },
      ) => {
        applyAntiCrawlHeaders(res, true)
        try {
          const token = extractBearerToken(req)
          const body = (await readJsonBody(req)) as { username?: string }
          const result = defaultLeaderboardStore.removeFriend(token, body?.username ?? '')
          pushFriendEvent(result.removedLower, 'friends_refresh', {})
          res.json({ ok: true })
        } catch (err) {
          if (err instanceof AccountStoreError) {
            res.status(err.statusCode).json({ error: err.message })
            return
          }
          res.status(400).json({ error: 'Gagal menghapus teman.' })
        }
      },
    )

    app.post(
      '/friends/invite-room',
      async (
        req: IncomingMessage,
        res: ServerResponse & { status: (code: number) => { json: (body: unknown) => void }; json: (body: unknown) => void },
      ) => {
        applyAntiCrawlHeaders(res, true)
        const limit = friendActionLimiter.hit(getClientIp(req))
        if (!limit.allowed) {
          res.status(429).json({ error: `Terlalu banyak undangan. Coba lagi dalam ${limit.retryAfterSec} detik.` })
          return
        }
        const token = extractBearerToken(req)
        const me = token ? defaultLeaderboardStore.getProfileByToken(token) : null
        if (!me || isSuperAdminUser(me.username)) {
          res.status(401).json({ error: 'Login terlebih dahulu untuk mengundang teman.' })
          return
        }
        try {
          const body = (await readJsonBody(req)) as {
            toUsername?: string
            roomId?: string
            boardPreset?: 'standard_40' | 'mega_56' | 'jateng_56'
          }
          const toLower = (body?.toUsername ?? '').trim().toLowerCase()
          const roomId = (body?.roomId ?? '').trim()
          if (!toLower || !roomId) {
            res.status(400).json({ error: 'Target teman dan kode room wajib diisi.' })
            return
          }
          if (!defaultLeaderboardStore.areFriends(me.username.toLowerCase(), toLower)) {
            res.status(403).json({ error: 'Hanya bisa mengundang pemain yang sudah berteman.' })
            return
          }
          const now = Date.now()
          const invite: StoredRoomInvite = {
            id: `inv-${now.toString(36)}-${randomBytes(3).toString('hex')}`,
            fromUsername: me.username,
            roomId,
            boardPreset: body?.boardPreset,
            createdAt: now,
            expiresAt: now + ROOM_INVITE_TTL_MS,
          }
          const existing = pruneAndGetRoomInvites(toLower).filter(
            (i) => !(i.fromUsername.toLowerCase() === me.username.toLowerCase() && i.roomId === roomId),
          )
          existing.unshift(invite)
          pendingRoomInvites.set(toLower, existing.slice(0, 15))
          pushFriendEvent(toLower, 'room_invite', invite)
          res.json({ ok: true, invite })
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mengirim undangan room.' })
        }
      },
    )

    app.post(
      '/friends/invite-room/dismiss',
      async (
        req: IncomingMessage,
        res: ServerResponse & { status: (code: number) => { json: (body: unknown) => void }; json: (body: unknown) => void },
      ) => {
        const token = extractBearerToken(req)
        const me = token ? defaultLeaderboardStore.getProfileByToken(token) : null
        if (!me) {
          res.status(401).json({ error: 'Login terlebih dahulu.' })
          return
        }
        try {
          const body = (await readJsonBody(req)) as { inviteId?: string }
          const meLower = me.username.toLowerCase()
          const inviteId = (body?.inviteId ?? '').trim()
          if (inviteId) {
            const next = pruneAndGetRoomInvites(meLower).filter((i) => i.id !== inviteId)
            if (next.length === 0) pendingRoomInvites.delete(meLower)
            else pendingRoomInvites.set(meLower, next)
          }
          res.json({ ok: true })
        } catch {
          res.status(400).json({ error: 'Gagal menutup undangan.' })
        }
      },
    )

    app.post(
      '/profile/equip-dice',
      async (
        req: IncomingMessage,
        res: { status: (code: number) => { json: (body: unknown) => void }; json: (body: unknown) => void },
      ) => {
        try {
          const token = extractBearerToken(req)
          const body = (await readJsonBody(req)) as { diceId?: string }
          const profile = defaultLeaderboardStore.equipDiceSkin(token, body?.diceId)
          res.json({ profile })
        } catch (err) {
          if (err instanceof AccountStoreError) {
            res.status(err.statusCode).json({ error: err.message })
            return
          }
          res.status(400).json({
            error: err instanceof Error ? err.message : 'Gagal memasang dadu.',
          })
        }
      },
    )

    app.post(
      '/gacha/roll',
      async (
        req: IncomingMessage,
        res: { status: (code: number) => { json: (body: unknown) => void }; json: (body: unknown) => void },
      ) => {
        try {
          const token = extractBearerToken(req)
          const body = (await readJsonBody(req)) as { matchId?: string }
          const result = defaultLeaderboardStore.rollDiceGacha(token, body?.matchId)
          res.json(result)
        } catch (err) {
          if (err instanceof AccountStoreError) {
            res.status(err.statusCode).json({ error: err.message })
            return
          }
          res.status(400).json({
            error: err instanceof Error ? err.message : 'Gagal membuka gacha dadu.',
          })
        }
      },
    )

    app.post(
      '/gacha/claim-milestone',
      async (
        req: IncomingMessage,
        res: { status: (code: number) => { json: (body: unknown) => void }; json: (body: unknown) => void },
      ) => {
        try {
          const token = extractBearerToken(req)
          const body = (await readJsonBody(req)) as { diceId?: string }
          const profile = defaultLeaderboardStore.claimMilestoneDice(token, body?.diceId)
          res.json({ profile })
        } catch (err) {
          if (err instanceof AccountStoreError) {
            res.status(err.statusCode).json({ error: err.message })
            return
          }
          res.status(400).json({
            error: err instanceof Error ? err.message : 'Gagal menukarkan dadu pilihan.',
          })
        }
      },
    )

    app.get('/rooms/live', (_req: IncomingMessage, res: { json: (body: unknown) => void }) => {
      res.json({ rooms: MonopolyRoom.listPublicLiveRooms() })
    })

    app.get('/saves', (req: IncomingMessage, res: { json: (body: unknown) => void }) => {
      const token = extractBearerToken(req)
      const requester = token ? defaultLeaderboardStore.getProfileByToken(token) : null
      if (!requester) {
        res.json({ saves: [] })
        return
      }
      const saves = defaultSaveStore
        .listSaves()
        .filter((save) => isUserAuthorizedForSave(requester.username, save))
        .map((save) => {
          const meta = MonopolyRoom.getActiveRoomMeta(save.saveId)
          if (!meta || (!meta.hasConnectedClient && !meta.activePaused)) {
            return save
          }
          return {
            ...save,
            activeRoomId: meta.activeRoomId,
            activeStatus: meta.activeStatus,
            activePaused: meta.activePaused,
          }
        })
      res.json({ saves })
    })

    app.get(
      '/saves/:saveId',
      (
        req: IncomingMessage & { params: { saveId?: string }; query?: { download?: string } },
        res: ServerResponse & { status: (code: number) => { json: (body: unknown) => void }; json: (body: unknown) => void },
      ) => {
        const token = extractBearerToken(req)
        const requester = token ? defaultLeaderboardStore.getProfileByToken(token) : null
        if (!requester) {
          res.status(401).json({ error: 'Login terlebih dahulu untuk mengakses sesi tersimpan.' })
          return
        }
        const saveId = sanitizeSaveId(req.params?.saveId)
        if (!saveId) {
          res.status(400).json({ error: 'saveId tidak valid.' })
          return
        }
        const payload = defaultSaveStore.loadSave(saveId)
        if (!payload) {
          res.status(404).json({ error: 'Sesi tersimpan tidak ditemukan.' })
          return
        }
        if (!isUserAuthorizedForSave(requester.username, payload)) {
          res.status(403).json({ error: 'Kamu tidak terdaftar pada sesi tersimpan ini.' })
          return
        }
        if (req.query?.download === '1') {
          res.setHeader(
            'Content-Disposition',
            `attachment; filename="polyville-${saveId}.json"`,
          )
        }
        res.json(payload)
      },
    )

    app.post(
      '/saves/import',
      async (
        req: IncomingMessage,
        res: { status: (code: number) => { json: (body: unknown) => void } },
      ) => {
        try {
          const token = extractBearerToken(req)
          const requester = token ? defaultLeaderboardStore.getProfileByToken(token) : null
          if (!requester) {
            res.status(401).json({ error: 'Login terlebih dahulu untuk mengunggah file sesi.' })
            return
          }
          const body = await readJsonBody(req)
          const rawCandidate =
            body && typeof body === 'object' && 'payload' in body
              ? (body as { payload: unknown }).payload
              : body
          const parsed = normalizeSavedSessionPayload(rawCandidate)
          if (!parsed) {
            res.status(400).json({ error: 'File save Monopoly tidak valid atau rusak.' })
            return
          }
          const resolvedHost =
            parsed.hostUsername && isUserAuthorizedForSave(requester.username, parsed)
              ? parsed.hostUsername
              : requester.username
          // Generate fresh ID if colliding with an already stored saveId
          const finalPayload = defaultSaveStore.loadSave(parsed.saveId)
            ? {
                ...parsed,
                hostUsername: resolvedHost,
                saveId: generateSaveId(parsed.roomCodeOrigin),
                updatedAt: Date.now(),
              }
            : { ...parsed, hostUsername: resolvedHost, updatedAt: Date.now() }
          defaultSaveStore.writeSave(finalPayload)
          res.status(201).json({ save: toSavedSessionSummary(finalPayload) })
        } catch (err) {
          res.status(400).json({
            error: err instanceof Error ? err.message : 'Gagal memproses file save.',
          })
        }
      },
    )

    app.delete(
      '/saves/:saveId',
      (
        req: IncomingMessage & { params: { saveId?: string } },
        res: { status: (code: number) => { json: (body: unknown) => void }; json: (body: unknown) => void },
      ) => {
        const token = extractBearerToken(req)
        const requester = token ? defaultLeaderboardStore.getProfileByToken(token) : null
        if (!requester) {
          res.status(401).json({ error: 'Login terlebih dahulu untuk menghapus sesi.' })
          return
        }
        const saveId = sanitizeSaveId(req.params?.saveId)
        if (!saveId) {
          res.status(400).json({ error: 'saveId tidak valid.' })
          return
        }
        const existing = defaultSaveStore.loadSave(saveId)
        if (!existing) {
          res.status(404).json({ error: 'Sesi tidak ditemukan.' })
          return
        }
        if (!isUserHostOfSave(requester.username, existing)) {
          res
            .status(403)
            .json({ error: 'Hanya host pembuat room yang berhak menghapus sesi ini.' })
          return
        }
        const deleted = defaultSaveStore.deleteSave(saveId)
        if (!deleted) {
          res.status(404).json({ error: 'Sesi tidak ditemukan.' })
          return
        }
        res.json({ ok: true })
      },
    )

    if (ADMIN_PORTAL_PATH && SUPERADMIN_USERNAME) {
      const guardAdminPortal = (req: IncomingMessage, res: ServerResponse): boolean => {
        applyAntiCrawlHeaders(res, true)
        const ip = getClientIp(req)
        if (
          isSuspiciousCrawlerOrScanner(req) ||
          !decoyProbeLimiter.check(ip) ||
          !adminPortalFailLimiter.check(ip)
        ) {
          res.statusCode = 404
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          res.end('Not Found')
          return false
        }
        return true
      }

      const requireAdminToken = (
        req: IncomingMessage,
        res: ServerResponse & { status: (code: number) => { json: (body: unknown) => void } },
      ) => {
        if (!guardAdminPortal(req, res)) return null
        const token = extractBearerToken(req)
        const profile = token ? defaultLeaderboardStore.getProfileByToken(token) : null
        if (!profile || !isSuperAdminUser(profile.username)) {
          adminPortalFailLimiter.hit(getClientIp(req))
          res.status(401).json({ error: 'Akses ditolak. Login dengan akun Superadmin.' })
          return null
        }
        return profile
      }

      app.get(ADMIN_PORTAL_PATH, (req: IncomingMessage, res: ServerResponse) => {
        if (!guardAdminPortal(req, res)) return
        res.statusCode = 200
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.end(renderAdminPortalHtml())
      })

      app.post(
        `${ADMIN_PORTAL_PATH}/api/login`,
        async (
          req: IncomingMessage,
          res: ServerResponse & {
            status: (code: number) => { json: (body: unknown) => void }
            json: (body: unknown) => void
          },
        ) => {
          if (!guardAdminPortal(req, res)) return
          const ip = getClientIp(req)
          try {
            const body = (await readJsonBody(req)) as { username?: string; password?: string }
            if (!isSuperAdminUser(body?.username)) {
              adminPortalFailLimiter.hit(ip)
              res.status(401).json({ error: 'Username atau password salah.' })
              return
            }
            const session = defaultLeaderboardStore.loginWithUsername(
              body?.username,
              body?.password,
            )
            adminPortalFailLimiter.reset(ip)
            res.json(session)
          } catch (err) {
            adminPortalFailLimiter.hit(ip)
            if (err instanceof AccountStoreError) {
              res.status(err.statusCode).json({ error: err.message })
              return
            }
            res.status(401).json({ error: 'Username atau password salah.' })
          }
        },
      )

      app.post(
        `${ADMIN_PORTAL_PATH}/api/logout`,
        (req: IncomingMessage, res: ServerResponse & { json: (body: unknown) => void }) => {
          if (!guardAdminPortal(req, res)) return
          const token = extractBearerToken(req)
          defaultLeaderboardStore.logoutToken(token)
          res.json({ ok: true })
        },
      )

      app.post(
        `${ADMIN_PORTAL_PATH}/api/change-password`,
        async (
          req: IncomingMessage,
          res: ServerResponse & {
            status: (code: number) => { json: (body: unknown) => void }
            json: (body: unknown) => void
          },
        ) => {
          const admin = requireAdminToken(req, res)
          if (!admin) return
          try {
            const token = extractBearerToken(req)
            const body = (await readJsonBody(req)) as {
              currentPassword?: string
              newPassword?: string
            }
            const profile = defaultLeaderboardStore.setOrChangePassword(token, body ?? {})
            res.json({ profile })
          } catch (err) {
            if (err instanceof AccountStoreError) {
              res.status(err.statusCode).json({ error: err.message })
              return
            }
            res.status(400).json({ error: 'Gagal mengubah password.' })
          }
        },
      )

      let dashboardCache: { ts: number; data: Record<string, unknown> } | null = null
      const DASHBOARD_CACHE_TTL_MS = 10_000

      app.get(
        `${ADMIN_PORTAL_PATH}/api/dashboard`,
        (
          req: IncomingMessage,
          res: ServerResponse & {
            status: (code: number) => { json: (body: unknown) => void }
            json: (body: unknown) => void
          },
        ) => {
          const admin = requireAdminToken(req, res)
          if (!admin) return
          const parsedUrl = new URL(req.url ?? '/', 'http://localhost')
          const forceRefresh = parsedUrl.searchParams.get('refresh') === '1'
          const now = Date.now()
          if (!forceRefresh && dashboardCache && now - dashboardCache.ts < DASHBOARD_CACHE_TTL_MS) {
            res.json({
              ...dashboardCache.data,
              adminUsername: admin.username,
              cached: true,
            })
            return
          }

          const dbStats = defaultLeaderboardStore.getDashboardStats(
            SUPERADMIN_USERNAME?.toLowerCase(),
          )
          const allSaves = defaultSaveStore.listSaves()
          let liveRooms = 0
          let pausedSaves = 0
          const boardCounts: Record<string, number> = {
            standard_40: 0,
            mega_56: 0,
            jateng_56: 0,
          }
          for (const s of allSaves) {
            const activeMeta = MonopolyRoom.getActiveRoomMeta(s.saveId)
            if (activeMeta?.hasConnectedClient) liveRooms += 1
            else pausedSaves += 1
            const preset = s.boardPreset || 'standard_40'
            boardCounts[preset] = (boardCounts[preset] ?? 0) + 1
          }
          const mem = process.memoryUsage()
          const payload = {
            generatedAt: now,
            ...dbStats,
            saves: {
              total: allSaves.length,
              live: liveRooms,
              paused: pausedSaves,
              boardCounts,
            },
            server: {
              uptimeSec: Math.floor(process.uptime()),
              rssMb: Math.round(mem.rss / (1024 * 1024)),
              heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
              nodeVersion: process.version,
            },
          }
          dashboardCache = { ts: now, data: payload }
          res.json({ ...payload, adminUsername: admin.username, cached: false })
        },
      )

      app.get(
        `${ADMIN_PORTAL_PATH}/api/accounts`,
        (
          req: IncomingMessage,
          res: ServerResponse & {
            status: (code: number) => { json: (body: unknown) => void }
            json: (body: unknown) => void
          },
        ) => {
          const admin = requireAdminToken(req, res)
          if (!admin) return
          const parsedUrl = new URL(req.url ?? '/', 'http://localhost')
          const q = (parsedUrl.searchParams.get('q') ?? '').trim().toLowerCase()
          const filter = (parsedUrl.searchParams.get('filter') ?? 'all').trim().toLowerCase()
          const rawLimit = Number(parsedUrl.searchParams.get('limit') ?? 30)
          const limit = Number.isFinite(rawLimit)
            ? Math.max(1, Math.min(200, Math.floor(rawLimit)))
            : 30
          const rawPage = Number(parsedUrl.searchParams.get('page') ?? 1)
          const reqPage = Number.isFinite(rawPage) ? Math.max(1, Math.floor(rawPage)) : 1

          const allAccounts = defaultLeaderboardStore
            .listAllAccountsForAdmin()
            .filter((acc) => !isSuperAdminUser(acc.username))
          const stats = {
            total: allAccounts.length,
            noPass: allAccounts.filter((a) => !a.hasPassword).length,
            mustChange: allAccounts.filter((a) => a.mustChangePassword).length,
          }
          const filtered = allAccounts.filter((a) => {
            if (filter === 'no_pass' && a.hasPassword) return false
            if (filter === 'must_change' && (!a.hasPassword || !a.mustChangePassword)) return false
            if (filter === 'ok' && (!a.hasPassword || a.mustChangePassword)) return false
            if (q && !a.username.toLowerCase().includes(q)) return false
            return true
          })
          const total = filtered.length
          const totalPages = Math.max(1, Math.ceil(total / limit))
          const page = Math.min(reqPage, totalPages)
          const start = (page - 1) * limit
          const accounts = filtered.slice(start, start + limit)
          res.json({ adminUsername: admin.username, accounts, total, page, limit, totalPages, stats })
        },
      )

      app.post(
        `${ADMIN_PORTAL_PATH}/api/accounts/:username/temp-password`,
        async (
          req: IncomingMessage & { params: { username?: string } },
          res: ServerResponse & {
            status: (code: number) => { json: (body: unknown) => void }
            json: (body: unknown) => void
          },
        ) => {
          const admin = requireAdminToken(req, res)
          if (!admin) return
          try {
            const target = decodeURIComponent(req.params?.username ?? '')
            if (isSuperAdminUser(target)) {
              res.status(400).json({ error: 'Gunakan tombol Ganti Password Admin untuk akun ini.' })
              return
            }
            const body = (await readJsonBody(req)) as { tempPassword?: string }
            const result = defaultLeaderboardStore.adminSetTemporaryPassword(
              target,
              body?.tempPassword,
            )
            res.json(result)
          } catch (err) {
            if (err instanceof AccountStoreError) {
              res.status(err.statusCode).json({ error: err.message })
              return
            }
            res.status(400).json({
              error: err instanceof Error ? err.message : 'Gagal mengatur password sementara.',
            })
          }
        },
      )

      app.delete(
        `${ADMIN_PORTAL_PATH}/api/accounts/:username`,
        (
          req: IncomingMessage & { params: { username?: string } },
          res: ServerResponse & {
            status: (code: number) => { json: (body: unknown) => void }
            json: (body: unknown) => void
          },
        ) => {
          const admin = requireAdminToken(req, res)
          if (!admin) return
          try {
            const target = decodeURIComponent(req.params?.username ?? '')
            if (isSuperAdminUser(target)) {
              res.status(400).json({ error: 'Akun Superadmin tidak dapat dihapus dari portal.' })
              return
            }
            const result = defaultLeaderboardStore.adminDeleteAccount(target)
            res.json({ ok: true, deletedUsername: result.deletedUsername })
          } catch (err) {
            if (err instanceof AccountStoreError) {
              res.status(err.statusCode).json({ error: err.message })
              return
            }
            res.status(400).json({
              error: err instanceof Error ? err.message : 'Gagal menghapus akun.',
            })
          }
        },
      )

      app.get(
        `${ADMIN_PORTAL_PATH}/api/saves`,
        (
          req: IncomingMessage,
          res: ServerResponse & {
            status: (code: number) => { json: (body: unknown) => void }
            json: (body: unknown) => void
          },
        ) => {
          const admin = requireAdminToken(req, res)
          if (!admin) return
          const parsedUrl = new URL(req.url ?? '/', 'http://localhost')
          const q = (parsedUrl.searchParams.get('q') ?? '').trim().toLowerCase()
          const filter = (parsedUrl.searchParams.get('filter') ?? 'all').trim().toLowerCase()
          const rawLimit = Number(parsedUrl.searchParams.get('limit') ?? 30)
          const limit = Number.isFinite(rawLimit)
            ? Math.max(1, Math.min(200, Math.floor(rawLimit)))
            : 30
          const rawPage = Number(parsedUrl.searchParams.get('page') ?? 1)
          const reqPage = Number.isFinite(rawPage) ? Math.max(1, Math.floor(rawPage)) : 1

          const allSaves = defaultSaveStore.listSaves().map((summary) => {
            const activeMeta = MonopolyRoom.getActiveRoomMeta(summary.saveId)
            return {
              ...summary,
              activeRoomId: activeMeta?.roomId ?? null,
              hasConnectedClient: Boolean(activeMeta?.hasConnectedClient),
              activeStatus: activeMeta?.activeStatus ?? null,
            }
          })
          const liveCount = allSaves.filter((s) => s.hasConnectedClient).length
          const stats = {
            total: allSaves.length,
            live: liveCount,
            paused: allSaves.length - liveCount,
          }
          const filtered = allSaves.filter((s) => {
            if (filter === 'live' && !s.hasConnectedClient) return false
            if (filter === 'paused' && s.hasConnectedClient) return false
            if (q) {
              const playersText = (s.players ?? []).map((p) => p.name ?? '').join(' ')
              const hay = [s.saveId, s.hostUsername ?? '', s.roomCodeOrigin ?? '', playersText]
                .join(' ')
                .toLowerCase()
              if (!hay.includes(q)) return false
            }
            return true
          })
          const total = filtered.length
          const totalPages = Math.max(1, Math.ceil(total / limit))
          const page = Math.min(reqPage, totalPages)
          const start = (page - 1) * limit
          const saves = filtered.slice(start, start + limit)
          res.json({ saves, total, page, limit, totalPages, stats })
        },
      )

      app.delete(
        `${ADMIN_PORTAL_PATH}/api/saves/:saveId`,
        (
          req: IncomingMessage & { params: { saveId?: string } },
          res: ServerResponse & {
            status: (code: number) => { json: (body: unknown) => void }
            json: (body: unknown) => void
          },
        ) => {
          const admin = requireAdminToken(req, res)
          if (!admin) return
          const saveId = decodeURIComponent(req.params?.saveId ?? '').trim()
          if (!saveId) {
            res.status(400).json({ error: 'ID sesi tidak valid.' })
            return
          }
          const activeMeta = MonopolyRoom.getActiveRoomMeta(saveId)
          if (activeMeta?.hasConnectedClient) {
            res.status(409).json({
              error: `Sesi ${saveId} sedang aktif dimainkan di room ${activeMeta.roomId}.`,
            })
            return
          }
          const deleted = defaultSaveStore.deleteSave(saveId)
          if (!deleted) {
            res.status(404).json({ error: 'Sesi tidak ditemukan.' })
            return
          }
          res.json({ ok: true, saveId })
        },
      )

      app.delete(
        `${ADMIN_PORTAL_PATH}/api/saves`,
        (
          req: IncomingMessage,
          res: ServerResponse & {
            status: (code: number) => { json: (body: unknown) => void }
            json: (body: unknown) => void
          },
        ) => {
          const admin = requireAdminToken(req, res)
          if (!admin) return
          const saves = defaultSaveStore.listSaves()
          let deletedCount = 0
          let skippedActive = 0
          for (const s of saves) {
            const activeMeta = MonopolyRoom.getActiveRoomMeta(s.saveId)
            if (activeMeta?.hasConnectedClient) {
              skippedActive += 1
              continue
            }
            if (defaultSaveStore.deleteSave(s.saveId)) {
              deletedCount += 1
            }
          }
          res.json({ ok: true, deletedCount, skippedActive })
        },
      )
    }
  },
})

gameServer.define('monopoly', MonopolyRoom)

void gameServer.listen(PORT).then(() => {
  console.log(`[Polyville Server] Colyseus listening on ws://localhost:${PORT}`)
  console.log(
    `[Polyville Server] Hidden admin portal: ${
      ADMIN_PORTAL_PATH && SUPERADMIN_USERNAME ? 'ENABLED' : 'DISABLED (env not set)'
    }`,
  )
})
