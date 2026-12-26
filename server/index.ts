import { existsSync, readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { resolve } from 'node:path'
import { Server } from 'colyseus'
import { WebSocketTransport } from '@colyseus/ws-transport'
import { MonopolyRoom } from './MonopolyRoom'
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

const gameServer = new Server({
  transport: new WebSocketTransport({
    maxPayload: 1024 * 1024,
  }),
  express: (app) => {
    app.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
      res.setHeader('Access-Control-Allow-Origin', '*')
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Auth-Token')
      if (req.method === 'OPTIONS') {
        res.statusCode = 204
        res.end()
        return
      }
      next()
    })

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
        res: { status: (code: number) => { json: (body: unknown) => void } },
      ) => {
        try {
          const body = (await readJsonBody(req)) as { username?: string }
          const created = defaultLeaderboardStore.registerUsername(body?.username)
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
        res: { status: (code: number) => { json: (body: unknown) => void }; json: (body: unknown) => void },
      ) => {
        try {
          const body = (await readJsonBody(req)) as { username?: string }
          const session = defaultLeaderboardStore.loginWithUsername(body?.username)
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
        )
        res.json({ leaderboard: entries })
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
  },
})

gameServer.define('monopoly', MonopolyRoom)

void gameServer.listen(PORT).then(() => {
  console.log(`[Polyville Server] Colyseus listening on ws://localhost:${PORT}`)
})
