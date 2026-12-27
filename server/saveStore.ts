import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { resolve } from 'node:path'
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  normalizeGameConfig,
  normalizeGameState,
  type GameState,
} from '../src/engine'
import type {
  PublicSavedSeatBinding,
  SavedSeatBinding,
  SavedSessionPayload,
  SavedSessionSummary,
} from '../src/multiplayer/protocol'

const SAVE_ID_REGEX = /^[a-zA-Z0-9_-]{3,64}$/

export function sanitizeSaveId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  return SAVE_ID_REGEX.test(trimmed) ? trimmed : null
}

export function generateSaveId(roomCode?: string): string {
  const cleanRoom = (roomCode ?? 'room').toLowerCase().replace(/[^a-z0-9]/g, '') || 'room'
  const ts = Date.now().toString(36)
  const rand = Math.random().toString(36).slice(2, 6)
  return `save-${cleanRoom}-${ts}-${rand}`
}

function toPublicBinding(binding: SavedSeatBinding): PublicSavedSeatBinding {
  return {
    seatIndex: binding.seatIndex,
    playerId: binding.playerId,
    name: binding.name,
    color: binding.color,
    token: binding.token,
    wasBot: binding.wasBot,
    cash: binding.cash,
    propertyCount: binding.propertyCount,
    bankrupt: binding.bankrupt,
  }
}

export function resolveSaveHostUsername(
  rawHost: unknown,
  seatBindings: Pick<SavedSeatBinding, 'name' | 'wasBot'>[],
): string | null {
  if (typeof rawHost === 'string' && rawHost.trim()) {
    return rawHost.trim()
  }
  const firstHuman = seatBindings.find((b) => !b.wasBot && b.name.trim())
  return firstHuman ? firstHuman.name.trim() : null
}

export function isUserAuthorizedForSave(
  username: string | null | undefined,
  save: {
    hostUsername?: string | null
    players?: Pick<PublicSavedSeatBinding, 'name' | 'wasBot'>[]
    seatBindings?: Pick<SavedSeatBinding, 'name' | 'wasBot'>[]
  },
): boolean {
  const clean = typeof username === 'string' ? username.trim().toLowerCase() : ''
  if (!clean) return false
  if (save.hostUsername && save.hostUsername.trim().toLowerCase() === clean) {
    return true
  }
  const participants = save.players ?? save.seatBindings ?? []
  return participants.some((p) => !p.wasBot && p.name.trim().toLowerCase() === clean)
}

export function isUserHostOfSave(
  username: string | null | undefined,
  save: {
    hostUsername?: string | null
    players?: Pick<PublicSavedSeatBinding, 'name' | 'wasBot'>[]
    seatBindings?: Pick<SavedSeatBinding, 'name' | 'wasBot'>[]
  },
): boolean {
  const clean = typeof username === 'string' ? username.trim().toLowerCase() : ''
  if (!clean) return false
  const participants = save.seatBindings ?? save.players ?? []
  const host = resolveSaveHostUsername(save.hostUsername, participants)
  return Boolean(host && host.toLowerCase() === clean)
}

export function toSavedSessionSummary(payload: SavedSessionPayload): SavedSessionSummary {
  const hostUsername = resolveSaveHostUsername(payload.hostUsername, payload.seatBindings)
  return {
    saveId: payload.saveId,
    roomCodeOrigin: payload.roomCodeOrigin,
    hostUsername,
    boardPreset: payload.gameConfig?.boardPreset ?? payload.gameState.config?.boardPreset ?? 'standard_40',
    turnNumber: payload.gameState.turnNumber,
    phase: payload.gameState.phase,
    pauseReason: payload.pauseReason,
    createdAt: payload.createdAt,
    updatedAt: payload.updatedAt,
    players: payload.seatBindings.map(toPublicBinding),
  }
}

export function normalizeSavedSessionPayload(
  raw: unknown,
  overrideSaveId?: string,
): SavedSessionPayload | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Partial<SavedSessionPayload>
  if (!obj.gameState || !Array.isArray(obj.gameState.players)) return null
  if (
    obj.gameState.players.length < MIN_PLAYERS ||
    obj.gameState.players.length > MAX_PLAYERS
  ) {
    return null
  }

  const saveId = sanitizeSaveId(overrideSaveId ?? obj.saveId) ?? generateSaveId(obj.roomCodeOrigin)
  const gameConfig = normalizeGameConfig(obj.gameConfig ?? obj.gameState.config)
  const gameState = normalizeGameState(obj.gameState, gameConfig)
  const owners = gameState.owners ?? {}

  const existingBindings = Array.isArray(obj.seatBindings) ? obj.seatBindings : []
  const usedSeatIndices = new Set<number>()
  const seatBindings: SavedSeatBinding[] = gameState.players.map((p, idx) => {
    const prev = existingBindings.find((b) => b.playerId === p.id)
    const propCount = Object.values(owners).filter((ownerId) => ownerId === p.id).length
    let seatIndex =
      typeof prev?.seatIndex === 'number' &&
      Number.isInteger(prev.seatIndex) &&
      prev.seatIndex >= 0 &&
      prev.seatIndex < MAX_PLAYERS &&
      !usedSeatIndices.has(prev.seatIndex)
        ? prev.seatIndex
        : idx
    while (usedSeatIndices.has(seatIndex) && seatIndex < MAX_PLAYERS) {
      seatIndex += 1
    }
    usedSeatIndices.add(seatIndex)
    return {
      seatIndex,
      playerId: p.id,
      name: p.name,
      color: p.color,
      token: p.token,
      wasBot: typeof prev?.wasBot === 'boolean' ? prev.wasBot : p.isBot,
      resumeKey: typeof prev?.resumeKey === 'string' && prev.resumeKey ? prev.resumeKey : null,
      cash: p.cash,
      propertyCount: propCount,
      bankrupt: p.bankrupt,
    }
  })

  const highestSeatIndex = seatBindings.reduce((acc, b) => Math.max(acc, b.seatIndex), 0)
  const maxPlayers = Math.max(
    gameState.players.length,
    highestSeatIndex + 1,
    Math.min(MAX_PLAYERS, Number(obj.maxPlayers) || gameState.players.length),
  )

  const pauseReason =
    obj.pauseReason === 'manual_host' ||
    obj.pauseReason === 'all_disconnected' ||
    obj.pauseReason === 'autosave'
      ? obj.pauseReason
      : 'manual_host'

  const now = Date.now()
  const hostUsername = resolveSaveHostUsername(obj.hostUsername, seatBindings)
  return {
    version: 1,
    saveId,
    roomCodeOrigin:
      typeof obj.roomCodeOrigin === 'string' && obj.roomCodeOrigin.trim()
        ? obj.roomCodeOrigin.trim().slice(0, 12)
        : 'IMPORT',
    hostUsername,
    createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : now,
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : now,
    pauseReason,
    maxPlayers,
    gameConfig,
    gameState,
    seatBindings,
    chatMessages: Array.isArray(obj.chatMessages) ? obj.chatMessages.slice(-50) : [],
  }
}

export function createSaveStore(customDir?: string) {
  const dir =
    customDir ??
    (process.env.SAVE_DIR
      ? resolve(process.env.SAVE_DIR)
      : resolve(process.cwd(), 'data', 'saves'))

  const ensureDir = () => {
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
    }
  }

  const getFilePath = (saveId: string): string | null => {
    const clean = sanitizeSaveId(saveId)
    if (!clean) return null
    return resolve(dir, `${clean}.json`)
  }

  // In-memory cache of active SavedSessionSummary items so listSaves() avoids repeated disk scans
  let summaryCache: Map<string, SavedSessionSummary> | null = null

  const hydrateSummaryCache = (
    loadFn: (saveId: string) => SavedSessionPayload | null,
  ): Map<string, SavedSessionSummary> => {
    const map = new Map<string, SavedSessionSummary>()
    if (!existsSync(dir)) return map
    const entries = readdirSync(dir, { withFileTypes: true })
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue
      const rawId = entry.name.slice(0, -'.json'.length)
      const payload = loadFn(rawId)
      if (!payload || payload.gameState.phase === 'game_over') continue
      map.set(payload.saveId, toSavedSessionSummary(payload))
    }
    return map
  }

  return {
    dir,

    writeSave(payload: SavedSessionPayload): void {
      const filePath = getFilePath(payload.saveId)
      if (!filePath) {
        throw new Error(`Invalid saveId: ${payload.saveId}`)
      }
      ensureDir()
      const tmpPath = `${filePath}.${process.pid}.tmp`
      writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8')
      renameSync(tmpPath, filePath)
      if (summaryCache) {
        if (payload.gameState.phase === 'game_over') {
          summaryCache.delete(payload.saveId)
        } else {
          summaryCache.set(payload.saveId, toSavedSessionSummary(payload))
        }
      }
    },

    loadSave(saveId: string): SavedSessionPayload | null {
      const filePath = getFilePath(saveId)
      if (!filePath || !existsSync(filePath)) return null
      try {
        const raw = JSON.parse(readFileSync(filePath, 'utf8'))
        return normalizeSavedSessionPayload(raw, saveId)
      } catch {
        return null
      }
    },

    listSaves(): SavedSessionSummary[] {
      if (!summaryCache) {
        summaryCache = hydrateSummaryCache((id) => this.loadSave(id))
      }
      return Array.from(summaryCache.values()).sort((a, b) => b.updatedAt - a.updatedAt)
    },

    deleteSave(saveId: string): boolean {
      const clean = sanitizeSaveId(saveId)
      const filePath = getFilePath(saveId)
      if (!filePath || !existsSync(filePath)) {
        if (clean && summaryCache) summaryCache.delete(clean)
        return false
      }
      try {
        unlinkSync(filePath)
        if (clean && summaryCache) summaryCache.delete(clean)
        return true
      } catch {
        return false
      }
    },
  }
}

export const defaultSaveStore = createSaveStore()
