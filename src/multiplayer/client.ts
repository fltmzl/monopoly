import { Client, type Room } from '@colyseus/sdk'
import type { ClientJoinOptions } from './protocol'

const RECONNECT_STORAGE_KEY = 'polyville_reconnect_v1'
const RECONNECT_MAX_AGE_MS = 60 * 60 * 1000 // 60 minutes

export interface SavedReconnectInfo {
  reconnectionToken: string
  roomId: string
  playerName: string
  resumeKey: string
  savedAt: number
}

export function generateResumeKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`
}

export function getColyseusEndpoint(): string {
  const envUrl = import.meta.env?.VITE_WS_URL as string | undefined
  if (envUrl) return envUrl
  if (typeof window === 'undefined') return 'ws://localhost:2567'
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  const host = window.location.hostname || 'localhost'
  return `${proto}//${host}:2567`
}

let cachedClient: Client | null = null

export function getColyseusClient(): Client {
  if (!cachedClient) {
    cachedClient = new Client(getColyseusEndpoint())
  }
  return cachedClient
}

export function saveReconnectInfo(
  room: Room,
  playerName?: string,
  resumeKey?: string,
) {
  if (typeof window === 'undefined' || !room.reconnectionToken) return
  try {
    const existing = getSavedReconnectInfo()
    const info: SavedReconnectInfo = {
      reconnectionToken: room.reconnectionToken,
      roomId: room.roomId,
      playerName: playerName ?? existing?.playerName ?? 'Pemain',
      resumeKey: resumeKey ?? existing?.resumeKey ?? generateResumeKey(),
      savedAt: Date.now(),
    }
    window.localStorage.setItem(RECONNECT_STORAGE_KEY, JSON.stringify(info))
  } catch {
    // Ignore storage quota errors
  }
}

export function getSavedReconnectInfo(): SavedReconnectInfo | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(RECONNECT_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SavedReconnectInfo
    if (
      !parsed?.reconnectionToken ||
      !parsed?.roomId ||
      Date.now() - parsed.savedAt > RECONNECT_MAX_AGE_MS
    ) {
      window.localStorage.removeItem(RECONNECT_STORAGE_KEY)
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function clearSavedReconnectInfo() {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(RECONNECT_STORAGE_KEY)
  } catch {
    // Ignore
  }
}

export async function createOnlineRoom(options: ClientJoinOptions): Promise<{
  room: Room
  resumeKey: string
}> {
  const client = getColyseusClient()
  const resumeKey = options.resumeKey ?? generateResumeKey()
  const room = await client.create('monopoly', { ...options, resumeKey })
  saveReconnectInfo(room, options.name ?? 'Host', resumeKey)
  return { room, resumeKey }
}

export async function joinOnlineRoom(
  roomCode: string,
  options: ClientJoinOptions,
): Promise<{
  room: Room
  resumeKey: string
}> {
  const client = getColyseusClient()
  const cleanCode = roomCode.trim().toUpperCase()
  const resumeKey = options.resumeKey ?? generateResumeKey()
  const room = await client.joinById(cleanCode, { ...options, resumeKey })
  saveReconnectInfo(room, options.name ?? 'Pemain', resumeKey)
  return { room, resumeKey }
}

export async function reconnectOnlineRoom(info: SavedReconnectInfo | string): Promise<{
  room: Room
  playerName: string
  resumeKey: string
}> {
  const client = getColyseusClient()
  const saved = typeof info === 'string' ? getSavedReconnectInfo() : info
  const token = typeof info === 'string' ? info : info.reconnectionToken
  const playerName = saved?.playerName ?? 'Pemain'
  const resumeKey = saved?.resumeKey ?? generateResumeKey()

  try {
    const room = await client.reconnect(token)
    saveReconnectInfo(room, playerName, resumeKey)
    return { room, playerName, resumeKey }
  } catch (reconnectErr) {
    // Fallback: reclaim seat directly by roomId + resumeKey if Colyseus token expired/consumed
    if (saved?.roomId && saved?.resumeKey) {
      const room = await client.joinById(saved.roomId, {
        name: playerName,
        resumeKey: saved.resumeKey,
      })
      saveReconnectInfo(room, playerName, saved.resumeKey)
      return { room, playerName, resumeKey: saved.resumeKey }
    }
    throw reconnectErr
  }
}
