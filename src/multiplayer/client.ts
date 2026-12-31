import { Client, type Room } from '@colyseus/sdk'
import type { DiceSkinId } from '../engine'
import type {
  ClientJoinOptions,
  FriendRequestEntry,
  FriendsOverviewResponse,
  GachaRollResponse,
  LeaderboardEntry,
  LiveRoomSummary,
  PlayerAccountProfile,
  RoomInvitePayload,
  SavedSessionPayload,
  SavedSessionSummary,
} from './protocol'

const RECONNECT_STORAGE_KEY = 'polyville_reconnect_v1'
const HANDOFF_RETURN_STORAGE_KEY = 'polyville_handed_off_v1'
const IDENTITY_STORAGE_KEY = 'polyville_identity_key_v1'
const ACCOUNT_SESSION_STORAGE_KEY = 'polyville_account_session_v1'
const RECONNECT_MAX_AGE_MS = 60 * 60 * 1000 // 60 minutes
const HANDOFF_RETURN_MAX_AGE_MS = 6 * 60 * 60 * 1000 // 6 hours

export interface StoredAccountSession {
  username: string
  authToken: string
}

export function getStoredAccountSession(): StoredAccountSession | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(ACCOUNT_SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredAccountSession>
    if (!parsed?.username || !parsed?.authToken) return null
    return { username: parsed.username, authToken: parsed.authToken }
  } catch {
    return null
  }
}

export function saveStoredAccountSession(session: StoredAccountSession) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(ACCOUNT_SESSION_STORAGE_KEY, JSON.stringify(session))
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredAccountSession() {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(ACCOUNT_SESSION_STORAGE_KEY)
  } catch {
    // Ignore
  }
}

export interface HandedOffReturnInfo {
  roomId: string
  playerId: string
  playerName: string
  message: string
  savedAt: number
}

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

export function getOrCreatePersistentResumeKey(): string {
  if (typeof window === 'undefined') return generateResumeKey()
  try {
    const existing = window.localStorage.getItem(IDENTITY_STORAGE_KEY)
    if (existing && existing.length >= 8) return existing
    const fresh = generateResumeKey()
    window.localStorage.setItem(IDENTITY_STORAGE_KEY, fresh)
    return fresh
  } catch {
    return generateResumeKey()
  }
}

export function getColyseusEndpoint(): string {
  const envUrl = import.meta.env?.VITE_WS_URL as string | undefined
  if (envUrl) return envUrl
  if (typeof window === 'undefined') {
    const rawPort = Number(import.meta.env?.VITE_SERVER_PORT)
    const serverPort = Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535 ? rawPort : 2567
    return `ws://localhost:${serverPort}`
  }
  return '/colyseus'
}

export function getServerHttpUrl(): string {
  const ws = getColyseusEndpoint().replace(/\/+$/, '')
  if (ws.startsWith('/')) return ws
  if (ws.startsWith('wss://')) return `https://${ws.slice('wss://'.length)}`
  if (ws.startsWith('ws://')) return `http://${ws.slice('ws://'.length)}`
  return ws
}

function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra ?? {}) }
  const token = getStoredAccountSession()?.authToken
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }
  return headers
}

export async function fetchLiveRoomsApi(): Promise<LiveRoomSummary[]> {
  const res = await fetch(`${getServerHttpUrl()}/rooms/live`)
  if (!res.ok) throw new Error('Gagal memuat daftar pertandingan live.')
  const data = (await res.json()) as { rooms?: LiveRoomSummary[] }
  return Array.isArray(data.rooms) ? data.rooms : []
}

export async function fetchSavedSessions(): Promise<SavedSessionSummary[]> {
  const token = getStoredAccountSession()?.authToken
  if (!token) return []
  const res = await fetch(`${getServerHttpUrl()}/saves`, {
    headers: buildAuthHeaders(),
  })
  if (!res.ok) throw new Error('Gagal memuat daftar sesi tersimpan.')
  const data = (await res.json()) as { saves?: SavedSessionSummary[] }
  return Array.isArray(data.saves) ? data.saves : []
}

export async function fetchSavedSessionPayload(saveId: string): Promise<SavedSessionPayload> {
  const res = await fetch(`${getServerHttpUrl()}/saves/${encodeURIComponent(saveId)}`, {
    headers: buildAuthHeaders(),
  })
  if (!res.ok) {
    const data = await readApiJson<Record<string, never>>(res)
    throw new Error(data.error ?? 'File sesi tersimpan tidak ditemukan.')
  }
  return (await res.json()) as SavedSessionPayload
}

export async function importSavedSessionFile(rawPayload: unknown): Promise<SavedSessionSummary> {
  const res = await fetch(`${getServerHttpUrl()}/saves/import`, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(rawPayload),
  })
  const data = (await res.json()) as { save?: SavedSessionSummary; error?: string }
  if (!res.ok || !data.save) {
    throw new Error(data.error ?? 'Gagal mengunggah file sesi.')
  }
  return data.save
}

export async function deleteSavedSession(saveId: string): Promise<void> {
  const res = await fetch(`${getServerHttpUrl()}/saves/${encodeURIComponent(saveId)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  })
  if (!res.ok) {
    const data = await readApiJson<Record<string, never>>(res)
    throw new Error(data.error ?? 'Gagal menghapus sesi tersimpan.')
  }
}

async function readApiJson<T>(res: Response): Promise<Partial<T> & { error?: string }> {
  const text = await res.text()
  if (!text) return {}
  try {
    return JSON.parse(text) as Partial<T> & { error?: string }
  } catch {
    return {
      error:
        res.status === 404
          ? 'Endpoint server belum aktif (404). Restart server (npm run server / npm run dev:all).'
          : `Respons server tidak valid (${res.status}).`,
    } as Partial<T> & { error?: string }
  }
}

export async function registerAccountApi(
  username: string,
  password: string,
): Promise<{
  profile: PlayerAccountProfile
  authToken: string
}> {
  const res = await fetch(`${getServerHttpUrl()}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  const data = await readApiJson<{
    profile: PlayerAccountProfile
    authToken: string
  }>(res)
  if (!res.ok || !data.profile || !data.authToken) {
    throw new Error(data.error ?? 'Gagal mendaftarkan username.')
  }
  saveStoredAccountSession({ username: data.profile.username, authToken: data.authToken })
  return { profile: data.profile, authToken: data.authToken }
}

export async function loginAccountApi(
  username: string,
  password: string,
): Promise<{
  profile: PlayerAccountProfile
  authToken: string
}> {
  const res = await fetch(`${getServerHttpUrl()}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  const data = await readApiJson<{
    profile: PlayerAccountProfile
    authToken: string
  }>(res)
  if (!res.ok || !data.profile || !data.authToken) {
    throw new Error(data.error ?? 'Gagal login username.')
  }
  saveStoredAccountSession({ username: data.profile.username, authToken: data.authToken })
  return { profile: data.profile, authToken: data.authToken }
}

export async function updateAccountPasswordApi(
  authToken: string,
  payload: { currentPassword?: string; newPassword: string },
): Promise<PlayerAccountProfile> {
  const res = await fetch(`${getServerHttpUrl()}/auth/password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify(payload),
  })
  const data = await readApiJson<{ profile: PlayerAccountProfile }>(res)
  if (!res.ok || !data.profile) {
    throw new Error(data.error ?? 'Gagal memperbarui password.')
  }
  return data.profile
}

export async function fetchSessionAccountApi(
  authToken: string,
): Promise<PlayerAccountProfile | null> {
  const res = await fetch(`${getServerHttpUrl()}/auth/session`, {
    headers: { Authorization: `Bearer ${authToken}` },
  })
  if (!res.ok) return null
  const data = await readApiJson<{ profile: PlayerAccountProfile }>(res)
  return data.profile ?? null
}

export async function logoutAccountApi(authToken: string): Promise<void> {
  try {
    await fetch(`${getServerHttpUrl()}/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    })
  } finally {
    clearStoredAccountSession()
  }
}

export async function deleteAccountApi(
  authToken: string,
  confirmUsername: string,
): Promise<{ deletedUsername: string }> {
  const res = await fetch(`${getServerHttpUrl()}/auth/account`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({ confirmUsername }),
  })
  const data = await readApiJson<{ ok?: boolean; deletedUsername?: string }>(res)
  if (!res.ok) {
    throw new Error(data.error ?? 'Gagal menghapus akun.')
  }
  clearStoredAccountSession()
  return { deletedUsername: data.deletedUsername ?? confirmUsername }
}

export async function fetchLeaderboardApi(limit = 50): Promise<LeaderboardEntry[]> {
  const res = await fetch(`${getServerHttpUrl()}/leaderboard?limit=${limit}`)
  if (!res.ok) throw new Error('Gagal memuat leaderboard.')
  const data = await readApiJson<{ leaderboard: LeaderboardEntry[] }>(res)
  return Array.isArray(data.leaderboard) ? data.leaderboard : []
}

export async function equipDiceSkinApi(
  authToken: string,
  diceId: DiceSkinId,
): Promise<PlayerAccountProfile> {
  const res = await fetch(`${getServerHttpUrl()}/profile/equip-dice`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({ diceId }),
  })
  const data = await readApiJson<{ profile: PlayerAccountProfile }>(res)
  if (!res.ok || !data.profile) {
    throw new Error(data.error ?? 'Gagal mengganti dadu aktif.')
  }
  return data.profile
}

export async function rollDiceGachaApi(
  authToken: string,
  matchId?: string,
): Promise<GachaRollResponse> {
  const res = await fetch(`${getServerHttpUrl()}/gacha/roll`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify(matchId ? { matchId } : {}),
  })
  const data = await readApiJson<GachaRollResponse>(res)
  if (!res.ok || !data.profile) {
    throw new Error(data.error ?? 'Gagal membuka gacha dadu.')
  }
  return data as GachaRollResponse
}

export async function claimMilestoneDiceApi(
  authToken: string,
  diceId: DiceSkinId,
): Promise<PlayerAccountProfile> {
  const res = await fetch(`${getServerHttpUrl()}/gacha/claim-milestone`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({ diceId }),
  })
  const data = await readApiJson<{ profile?: PlayerAccountProfile }>(res)
  if (!res.ok || !data.profile) {
    throw new Error(data.error ?? 'Gagal menukarkan dadu pilihan.')
  }
  return data.profile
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

export function clearSavedReconnectInfo(expectedToken?: string) {
  if (typeof window === 'undefined') return
  try {
    if (expectedToken) {
      const raw = window.localStorage.getItem(RECONNECT_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SavedReconnectInfo>
        if (parsed.reconnectionToken && parsed.reconnectionToken !== expectedToken) {
          return
        }
      }
    }
    window.localStorage.removeItem(RECONNECT_STORAGE_KEY)
  } catch {
    // Ignore
  }
}

export function saveHandedOffRoomInfo(info: Omit<HandedOffReturnInfo, 'savedAt'>) {
  if (typeof window === 'undefined') return
  try {
    const payload: HandedOffReturnInfo = {
      ...info,
      savedAt: Date.now(),
    }
    window.localStorage.setItem(HANDOFF_RETURN_STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // Ignore storage quota errors
  }
}

export function getHandedOffRoomInfo(): HandedOffReturnInfo | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(HANDOFF_RETURN_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as HandedOffReturnInfo
    if (!parsed?.roomId || Date.now() - parsed.savedAt > HANDOFF_RETURN_MAX_AGE_MS) {
      window.localStorage.removeItem(HANDOFF_RETURN_STORAGE_KEY)
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function clearHandedOffRoomInfo() {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(HANDOFF_RETURN_STORAGE_KEY)
  } catch {
    // Ignore
  }
}

export async function createOnlineRoom(options: ClientJoinOptions): Promise<{
  room: Room
  resumeKey: string
}> {
  const client = getColyseusClient()
  const resumeKey = options.resumeKey ?? getOrCreatePersistentResumeKey()
  const authToken = options.authToken ?? getStoredAccountSession()?.authToken
  const room = await client.create('monopoly', { ...options, resumeKey, authToken })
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
  const resumeKey = options.resumeKey ?? getOrCreatePersistentResumeKey()
  const authToken = options.authToken ?? getStoredAccountSession()?.authToken
  const room = await client.joinById(cleanCode, { ...options, resumeKey, authToken })
  saveReconnectInfo(room, options.name ?? 'Pemain', resumeKey)
  return { room, resumeKey }
}

export async function spectateOnlineRoom(roomCode: string): Promise<{ room: Room }> {
  const client = getColyseusClient()
  const cleanCode = roomCode.trim().toUpperCase()
  const room = await client.joinById(cleanCode, { spectate: true })
  return { room }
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
      const authToken = getStoredAccountSession()?.authToken
      const room = await client.joinById(saved.roomId, {
        name: playerName,
        resumeKey: saved.resumeKey,
        authToken,
      })
      saveReconnectInfo(room, playerName, saved.resumeKey)
      return { room, playerName, resumeKey: saved.resumeKey }
    }
    throw reconnectErr
  }
}

export function getFriendsEventStreamUrl(authToken: string, roomId?: string | null): string {
  const qs = new URLSearchParams({ token: authToken })
  if (roomId) qs.set('roomId', roomId)
  return `${getServerHttpUrl()}/friends/events?${qs.toString()}`
}

export async function fetchFriendsOverviewApi(authToken?: string): Promise<FriendsOverviewResponse> {
  const token = authToken ?? getStoredAccountSession()?.authToken
  if (!token) {
    return { friends: [], incomingRequests: [], outgoingRequests: [], roomInvites: [] }
  }
  const res = await fetch(`${getServerHttpUrl()}/friends`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  const data = (await res.json().catch(() => ({}))) as Partial<FriendsOverviewResponse> & {
    error?: string
  }
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memuat daftar teman.')
  }
  return {
    friends: Array.isArray(data.friends) ? data.friends : [],
    incomingRequests: Array.isArray(data.incomingRequests) ? data.incomingRequests : [],
    outgoingRequests: Array.isArray(data.outgoingRequests) ? data.outgoingRequests : [],
    roomInvites: Array.isArray(data.roomInvites) ? data.roomInvites : [],
  }
}

export async function sendFriendRequestApi(
  username: string,
  authToken?: string,
): Promise<{ status: 'pending' | 'accepted'; targetUsername: string }> {
  const token = authToken ?? getStoredAccountSession()?.authToken
  if (!token) throw new Error('Login terlebih dahulu untuk menambahkan teman.')
  const res = await fetch(`${getServerHttpUrl()}/friends/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ username }),
  })
  const data = (await res.json().catch(() => ({}))) as {
    status?: 'pending' | 'accepted'
    targetUsername?: string
    error?: string
  }
  if (!res.ok) throw new Error(data.error || 'Gagal mengirim permintaan teman.')
  return {
    status: data.status ?? 'pending',
    targetUsername: data.targetUsername ?? username,
  }
}

export async function respondFriendRequestApi(
  username: string,
  accept: boolean,
  authToken?: string,
): Promise<{ status: 'accepted' | 'declined' }> {
  const token = authToken ?? getStoredAccountSession()?.authToken
  if (!token) throw new Error('Login terlebih dahulu.')
  const res = await fetch(`${getServerHttpUrl()}/friends/respond`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ username, accept }),
  })
  const data = (await res.json().catch(() => ({}))) as {
    status?: 'accepted' | 'declined'
    error?: string
  }
  if (!res.ok) throw new Error(data.error || 'Gagal memproses permintaan teman.')
  return { status: data.status ?? (accept ? 'accepted' : 'declined') }
}

export async function removeFriendApi(username: string, authToken?: string): Promise<void> {
  const token = authToken ?? getStoredAccountSession()?.authToken
  if (!token) throw new Error('Login terlebih dahulu.')
  const res = await fetch(`${getServerHttpUrl()}/friends/remove`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ username }),
  })
  const data = (await res.json().catch(() => ({}))) as { error?: string }
  if (!res.ok) throw new Error(data.error || 'Gagal menghapus teman.')
}

export async function sendRoomInviteApi(
  payload: {
    toUsername: string
    roomId: string
    boardPreset?: 'standard_40' | 'mega_56' | 'jateng_56'
  },
  authToken?: string,
): Promise<RoomInvitePayload> {
  const token = authToken ?? getStoredAccountSession()?.authToken
  if (!token) throw new Error('Login terlebih dahulu.')
  const res = await fetch(`${getServerHttpUrl()}/friends/invite-room`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
  const data = (await res.json().catch(() => ({}))) as {
    invite?: RoomInvitePayload
    error?: string
  }
  if (!res.ok || !data.invite) throw new Error(data.error || 'Gagal mengirim undangan room.')
  return data.invite
}

export async function dismissRoomInviteApi(inviteId: string, authToken?: string): Promise<void> {
  const token = authToken ?? getStoredAccountSession()?.authToken
  if (!token) return
  await fetch(`${getServerHttpUrl()}/friends/invite-room/dismiss`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ inviteId }),
  }).catch(() => {})
}

export async function updateFriendPresenceApi(
  roomId: string | null,
  authToken?: string,
): Promise<void> {
  const token = authToken ?? getStoredAccountSession()?.authToken
  if (!token) return
  await fetch(`${getServerHttpUrl()}/friends/presence`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ roomId }),
  }).catch(() => {})
}

export type { FriendRequestEntry }
