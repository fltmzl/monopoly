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
import { MAX_PLAYERS, MIN_PLAYERS, normalizeGameConfig, type GameState } from '../src/engine'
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

export function toSavedSessionSummary(payload: SavedSessionPayload): SavedSessionSummary {
  return {
    saveId: payload.saveId,
    roomCodeOrigin: payload.roomCodeOrigin,
    turnNumber: payload.gameState.turnNumber,
    phase: payload.gameState.phase,
    pauseReason: payload.pauseReason,
    createdAt: payload.createdAt,
    updatedAt: payload.updatedAt,
    players: payload.seatBindings.map(toPublicBinding),
  }
}

function normalizeLoadedGameState(rawState: GameState, fallbackConfig: SavedSessionPayload['gameConfig']): GameState {
  return {
    ...rawState,
    config: normalizeGameConfig(rawState.config ?? fallbackConfig),
    orderRoll: rawState.orderRoll ?? null,
    pendingDebt: rawState.pendingDebt ?? null,
    pendingRent: rawState.pendingRent ?? null,
    pendingCardAction: rawState.pendingCardAction ?? null,
    pendingDrawnCard: rawState.pendingDrawnCard ?? null,
    rentBoostByPlayer: rawState.rentBoostByPlayer ?? {},
    players: rawState.players.map((p) => ({
      ...p,
      laps: typeof p.laps === 'number' ? p.laps : 0,
      angelCards: typeof p.angelCards === 'number' ? p.angelCards : 0,
      heldJailCards: Array.isArray(p.heldJailCards) ? p.heldJailCards : [],
      heldAngelCards: Array.isArray(p.heldAngelCards) ? p.heldAngelCards : [],
    })),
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
  const gameState = normalizeLoadedGameState(obj.gameState, gameConfig)
  const owners = gameState.owners ?? {}

  const maxPlayers = Math.max(
    gameState.players.length,
    Math.min(MAX_PLAYERS, Number(obj.maxPlayers) || gameState.players.length),
  )

  const existingBindings = Array.isArray(obj.seatBindings) ? obj.seatBindings : []
  const seatBindings: SavedSeatBinding[] = gameState.players.map((p, idx) => {
    const prev = existingBindings.find((b) => b.playerId === p.id)
    const propCount = Object.values(owners).filter((ownerId) => ownerId === p.id).length
    return {
      seatIndex: typeof prev?.seatIndex === 'number' ? prev.seatIndex : idx,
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

  const pauseReason =
    obj.pauseReason === 'manual_host' ||
    obj.pauseReason === 'all_disconnected' ||
    obj.pauseReason === 'autosave'
      ? obj.pauseReason
      : 'manual_host'

  const now = Date.now()
  return {
    version: 1,
    saveId,
    roomCodeOrigin:
      typeof obj.roomCodeOrigin === 'string' && obj.roomCodeOrigin.trim()
        ? obj.roomCodeOrigin.trim().slice(0, 12)
        : 'IMPORT',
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
      if (!existsSync(dir)) return []
      const entries = readdirSync(dir, { withFileTypes: true })
      const summaries: SavedSessionSummary[] = []
      for (const entry of entries) {
        if (!entry.isFile() || !entry.name.endsWith('.json')) continue
        const rawId = entry.name.slice(0, -'.json'.length)
        const payload = this.loadSave(rawId)
        if (!payload || payload.gameState.phase === 'game_over') continue
        summaries.push(toSavedSessionSummary(payload))
      }
      return summaries.sort((a, b) => b.updatedAt - a.updatedAt)
    },

    deleteSave(saveId: string): boolean {
      const filePath = getFilePath(saveId)
      if (!filePath || !existsSync(filePath)) return false
      try {
        unlinkSync(filePath)
        return true
      } catch {
        return false
      }
    },
  }
}

export const defaultSaveStore = createSaveStore()
