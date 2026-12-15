import { existsSync, readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { resolve } from 'node:path'
import { Server } from 'colyseus'
import { WebSocketTransport } from '@colyseus/ws-transport'
import { MonopolyRoom } from './MonopolyRoom'
import {
  defaultSaveStore,
  generateSaveId,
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
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
      if (req.method === 'OPTIONS') {
        res.statusCode = 204
        res.end()
        return
      }
      next()
    })

    app.get('/health', (_req: unknown, res: { json: (body: unknown) => void }) => {
      res.json({ ok: true, service: 'polyville-colyseus' })
    })
    app.get('/', (_req: unknown, res: { send: (body: string) => void }) => {
      res.send('Polyville 3D Colyseus Multiplayer Server')
    })

    app.get('/saves', (_req: unknown, res: { json: (body: unknown) => void }) => {
      const saves = defaultSaveStore.listSaves().map((save) => {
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
        req: { params: { saveId?: string }; query?: { download?: string } },
        res: ServerResponse & { status: (code: number) => { json: (body: unknown) => void }; json: (body: unknown) => void },
      ) => {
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
          // Generate fresh ID if colliding with an already stored saveId
          const finalPayload = defaultSaveStore.loadSave(parsed.saveId)
            ? { ...parsed, saveId: generateSaveId(parsed.roomCodeOrigin), updatedAt: Date.now() }
            : { ...parsed, updatedAt: Date.now() }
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
        req: { params: { saveId?: string } },
        res: { status: (code: number) => { json: (body: unknown) => void }; json: (body: unknown) => void },
      ) => {
        const saveId = sanitizeSaveId(req.params?.saveId)
        if (!saveId) {
          res.status(400).json({ error: 'saveId tidak valid.' })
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
