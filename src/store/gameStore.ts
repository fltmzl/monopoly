import { create } from 'zustand'
import type { Room } from '@colyseus/sdk'
import { soundFX } from '../audio/soundEffects'
import { refreshIfOutdatedBuild } from '../versionCheck'
import {
  claimMilestoneDiceApi,
  clearHandedOffRoomInfo,
  clearSavedReconnectInfo,
  clearStoredAccountSession,
  createOnlineRoom,
  deleteAccountApi,
  deleteSavedSession,
  dismissRoomInviteApi,
  equipDiceSkinApi,
  fetchFriendsOverviewApi,
  fetchLeaderboardApi,
  fetchLiveRoomsApi,
  fetchSavedSessions,
  fetchSessionAccountApi,
  getFriendsEventStreamUrl,
  getHandedOffRoomInfo,
  getSavedReconnectInfo,
  getStoredAccountSession,
  importSavedSessionFile,
  joinOnlineRoom,
  loginAccountApi,
  logoutAccountApi,
  reconnectOnlineRoom,
  registerAccountApi,
  removeFriendApi,
  respondFriendRequestApi,
  rollDiceGachaApi,
  saveHandedOffRoomInfo,
  sendFriendRequestApi,
  sendRoomInviteApi,
  spectateOnlineRoom,
  updateAccountPasswordApi,
  updateFriendPresenceApi,
  saveReconnectInfo,
  type HandedOffReturnInfo,
  type SavedReconnectInfo,
} from '../multiplayer/client'
import type {
  ChatMessage,
  ClientJoinOptions,
  FriendEntry,
  FriendRequestEntry,
  GachaRollResponse,
  LeaderboardEntry,
  LiveRoomSummary,
  PendingClaimant,
  PlayerAccountProfile,
  PublicSavedSeatBinding,
  RoomActionResultPayload,
  RoomHandedOffPayload,
  RoomHandoffTokenPayload,
  RoomInvitePayload,
  RoomSeat,
  RoomSessionPausedPayload,
  RoomSnapshot,
  RoomWelcomePayload,
  SavedSessionSummary,
  VictoryGachaState,
} from '../multiplayer/protocol'
import {
  ensureRapierReady,
  simulateRapierDiceRoll,
  type DiceSimulationResult,
} from '../scene/dicePhysics'
import {
  getColorGroupLabel,
  DEFAULT_GAME_CONFIG,
  DEFAULT_TEAM_COLORS,
  PLAYER_COLORS,
  computeMatchTitles,
  createInitialGameState,
  decideBotAction,
  formatRentMultiplier,
  gameReducer,
  getBoardRoundFromPlayers,
  getBoardSize,
  getBoardTiles,
  getCornerTileIds,
  getRentPhaseFromRound,
  getRentPhaseMultiplier,
  getTileById,
  normalizeDiceSkinId,
  normalizeGameConfig,
  normalizeGameState,
  resolveDominantTitle,
} from '../engine'
import type {
  CashEndpoint,
  ColorGroup,
  DiceSkinId,
  GameAction,
  GameCard,
  GameConfig,
  GameEvent,
  GameState,
  Player,
  PlayerSetupConfig,
  PlayerTitleId,
  TeamId,
  TokenShape,
} from '../engine'

const LOCAL_TITLE_HISTORY_KEY = 'polyville_local_title_history_v1'

interface LocalTitleRecord {
  counts: Partial<Record<PlayerTitleId, number>>
  lastTitleId?: PlayerTitleId | null
}

function readLocalTitleHistory(): Record<string, LocalTitleRecord> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(LOCAL_TITLE_HISTORY_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, LocalTitleRecord>) : {}
  } catch {
    return {}
  }
}

export function getLocalTitleHistoryEntry(name: string): {
  dominantTitle: PlayerTitleId | null
  titleCounts: Partial<Record<PlayerTitleId, number>>
} {
  const key = name.trim().toLowerCase()
  if (!key) return { dominantTitle: null, titleCounts: {} }
  const history = readLocalTitleHistory()
  const rec = history[key]
  if (!rec || !rec.counts) return { dominantTitle: null, titleCounts: {} }
  return {
    dominantTitle: resolveDominantTitle(rec.counts, rec.lastTitleId ?? null),
    titleCounts: rec.counts,
  }
}

function recordLocalMatchTitles(state: GameState): Record<string, PlayerTitleId | null> {
  const awards = computeMatchTitles(state)
  const history = readLocalTitleHistory()
  const updatedDominantByPlayerId: Record<string, PlayerTitleId | null> = {}

  for (const p of state.players) {
    const award = awards[p.id]
    const key = p.name.trim().toLowerCase()
    if (!award || !key) continue
    const prev = history[key] ?? { counts: {}, lastTitleId: null }
    const nextCounts: Partial<Record<PlayerTitleId, number>> = {
      ...(prev.counts ?? {}),
      [award.titleId]: (Number(prev.counts?.[award.titleId]) || 0) + 1,
    }
    history[key] = {
      counts: nextCounts,
      lastTitleId: award.titleId,
    }
    updatedDominantByPlayerId[p.id] = resolveDominantTitle(nextCounts, award.titleId)
  }

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LOCAL_TITLE_HISTORY_KEY, JSON.stringify(history))
    } catch {
      // ignore storage quota error
    }
  }
  return updatedDominantByPlayerId
}

export type ScreenMode = 'lobby' | 'playing'
export type PlayMode = 'local' | 'online'
export type CameraMode = 'iso' | 'action' | 'free' | 'tpp'
export type GraphicsQuality = 'low' | 'medium' | 'high'

const GRAPHICS_QUALITY_STORAGE_KEY = 'polyville_graphics_quality'
const BATTERY_SAVER_STORAGE_KEY = 'polyville_battery_saver'

function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const coarse = window.matchMedia?.('(pointer: coarse)')?.matches ?? false
    const narrow = window.innerWidth <= 900 || window.innerHeight <= 540
    const ua = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
    return ua || (coarse && narrow)
  } catch {
    return false
  }
}

function loadInitialBatterySaver(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const saved = window.localStorage.getItem(BATTERY_SAVER_STORAGE_KEY)
    if (saved === '1' || saved === 'true') return true
    if (saved === '0' || saved === 'false') return false
  } catch {
    // Ignore storage restrictions
  }
  return detectMobileDevice()
}

function loadInitialGraphicsQuality(): GraphicsQuality {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(GRAPHICS_QUALITY_STORAGE_KEY)
      if (saved === 'low' || saved === 'medium' || saved === 'high') return saved
    } catch {
      // Ignore storage restrictions
    }
  }
  return detectMobileDevice() ? 'medium' : 'high'
}

export function isPlayerControlledLocally(
  playMode: PlayMode,
  localPlayerId: string | null,
  player: Player | null | undefined,
): boolean {
  if (!player || player.bankrupt) return false
  if (playMode === 'online') {
    return player.id === localPlayerId
  }
  return !player.isBot
}

export function canViewPlayerHiddenTraps(
  playMode: PlayMode,
  localPlayerId: string | null,
  players: Player[],
  currentPlayerId: string | undefined,
  trapOwnerId: string,
): boolean {
  if (playMode === 'online') {
    return Boolean(localPlayerId && trapOwnerId === localPlayerId)
  }
  const trapOwner = players.find((p) => p.id === trapOwnerId)
  if (!trapOwner || trapOwner.isBot || trapOwner.bankrupt) return false
  const activeHumans = players.filter((p) => !p.isBot && !p.bankrupt)
  if (activeHumans.length <= 1) return true
  return trapOwnerId === currentPlayerId
}

export interface GameBanner {
  id: number
  title: string
  subtitle?: string
  tone: 'gold' | 'green' | 'red' | 'blue'
  emphasis?: boolean
  durationMs?: number
}

export interface RentImpact {
  id: number
  tileId: number
  fromPlayerId: string
  toPlayerId: string
  amount: number
  houseLevel: number
  isHeavy: boolean
}

export interface BuildFirework {
  id: number
  tileId: number
  playerId: string
  level: number
  isHotel: boolean
}

export interface MoneyTransferFX {
  id: number
  from: CashEndpoint
  to: CashEndpoint
  amount: number
  isHeavy: boolean
}

export interface CashPopup {
  id: number
  playerId: string
  delta: number
}

export interface PlayerEmote {
  id: number
  text: string
  caption?: string
}

export interface LiveChatToast {
  id: number
  msg: ChatMessage
}

export { PLAYER_COLORS }

export const DEFAULT_PLAYER_PRESETS: PlayerSetupConfig[] = [
  { id: 'p1', name: 'Kamu', isBot: false, color: PLAYER_COLORS[0], token: 'crown' },
  { id: 'p2', name: 'Bot Baron', isBot: true, color: PLAYER_COLORS[1], token: 'rocket' },
  { id: 'p3', name: 'Bot Mina', isBot: true, color: PLAYER_COLORS[2], token: 'car' },
  { id: 'p4', name: 'Bot Rex', isBot: true, color: PLAYER_COLORS[3], token: 'hat' },
  { id: 'p5', name: 'Bot Kira', isBot: true, color: PLAYER_COLORS[4], token: 'ship' },
  { id: 'p6', name: 'Bot Zane', isBot: true, color: PLAYER_COLORS[5], token: 'plane' },
  { id: 'p7', name: 'Bot Luna', isBot: true, color: PLAYER_COLORS[6], token: 'gem' },
  { id: 'p8', name: 'Bot Bimo', isBot: true, color: PLAYER_COLORS[7], token: 'cat' },
]

export const TOKEN_OPTIONS: { value: TokenShape; label: string }[] = [
  { value: 'crown', label: 'Mahkota' },
  { value: 'rocket', label: 'Roket' },
  { value: 'car', label: 'Mobil' },
  { value: 'hat', label: 'Topi' },
  { value: 'ship', label: 'Kapal' },
  { value: 'plane', label: 'Pesawat' },
  { value: 'gem', label: 'Berlian' },
  { value: 'cat', label: 'Kucing' },
  { value: 'turban', label: 'Surban' },
  { value: 'mouse', label: 'Tikus' },
  { value: 'pig', label: 'Babi' },
  { value: 'caping', label: 'Caping' },
  { value: 'cowboy', label: 'Koboi' },
  { value: 'barbie', label: 'Barbie' },
  { value: 'lion', label: 'Singa' },
  { value: 'monkey', label: 'Monyet' },
  { value: 'supra', label: 'Supra Geter' },
  { value: 'shinchan', label: 'Shinchan' },
  { value: 'elephant', label: 'Gajah' },
]

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function buildVisualPositions(state: GameState): Record<string, number> {
  const map: Record<string, number> = {}
  for (const player of state.players) {
    map[player.id] = player.position
  }
  return map
}

function pickBannerFromEvents(
  events: GameEvent[],
  state: GameState,
  playMode: PlayMode = 'local',
  localPlayerId: string | null = null,
): Omit<GameBanner, 'id'> | null {
  const won = events.find((e) => e.type === 'GAME_WON')
  if (won) {
    const winner = state.players.find((p) => p.id === won.winnerId)
    return {
      title: `${winner?.name ?? 'Pemain'} MENANG!`,
      subtitle: 'Juara Monopoli!',
      tone: 'gold',
    }
  }

  const angelUsed = events.find((e) => e.type === 'ANGEL_CARD_USED')
  if (angelUsed) {
    const p = state.players.find((pl) => pl.id === angelUsed.playerId)
    const tile = getTileById(angelUsed.tileId, state.config)
    return {
      title: 'KARTU ANGEL AKTIF!',
      subtitle: `${p?.name ?? 'Pemain'} bebas sewa $${angelUsed.savedAmount} di ${tile.shortName}!`,
      tone: 'gold',
    }
  }

  const activeSkillUsed = events.find((e) => e.type === 'ACTIVE_SKILL_USED')
  if (activeSkillUsed) {
    const p = state.players.find((pl) => pl.id === activeSkillUsed.playerId)
    return {
      title: `⚡ SKILL AKTIF: ${p?.name ?? 'Pemain'}`,
      subtitle: activeSkillUsed.summary,
      tone: 'blue',
    }
  }

  const skillsDraftDone = events.find((e) => e.type === 'SKILLS_DRAFT_COMPLETED')
  if (skillsDraftDone) {
    return {
      title: '⚔️ SEMUA SKILL SIAP!',
      subtitle:
        skillsDraftDone.nextPhase === 'determining_order'
          ? 'Adu dadu penentu urutan giliran dimulai!'
          : 'Pertandingan dimulai — lempar dadu!',
      tone: 'gold',
    }
  }

  const trapTriggered = events.find((e) => e.type === 'TRAP_TRIGGERED')
  if (trapTriggered) {
    const victim = state.players.find((pl) => pl.id === trapTriggered.victimId)
    const owner = state.players.find((pl) => pl.id === trapTriggered.ownerId)
    const tile = getTileById(trapTriggered.tileId, state.config)
    if (trapTriggered.kind === 'cash_bomb') {
      return {
        title: '💣 BOM TUNAI MELEDAK!',
        subtitle: `${victim?.name} membayar $${trapTriggered.cashDelta ?? 0} ke ${owner?.name} di ${tile.shortName}!`,
        tone: 'red',
      }
    }
    if (trapTriggered.kind === 'teleport_owner') {
      const destTile =
        trapTriggered.bouncedToTileId !== undefined
          ? getTileById(trapTriggered.bouncedToTileId, state.config)
          : null
      return {
        title: '🌀 PORTAL RANJAU AKTIF!',
        subtitle: `${victim?.name} dilempar ${owner?.name} ke ${destTile?.shortName ?? tile.shortName}!`,
        tone: 'red',
      }
    }
    if (trapTriggered.kind === 'steal_card') {
      return {
        title: '🃏 KARTU DIRAMPAS RANJAU!',
        subtitle: trapTriggered.stolenCardLabel
          ? `${owner?.name} merampas 1 ${trapTriggered.stolenCardLabel} dari ${victim?.name}!`
          : `${victim?.name} rugi $${trapTriggered.cashDelta ?? 0} ke ${owner?.name} di ${tile.shortName}!`,
        tone: 'red',
      }
    }
    if (trapTriggered.kind === 'net_snare') {
      return {
        title: '🕸️ TERJERAT JARING TAKTIS!',
        subtitle: `${victim?.name} ketarik jaring ${owner?.name} ke ${tile.shortName}!`,
        tone: 'gold',
        emphasis: true,
      }
    }
    return {
      title: '🚔 JEBAKAN PENJARA!',
      subtitle: `${victim?.name} kena ranjau ${owner?.name} di ${tile.shortName} & masuk Penjara!`,
      tone: 'red',
    }
  }

  const reverseRent = events.find((e) => e.type === 'REVERSE_RENT_ACTIVATED')
  if (reverseRent) {
    const caster = state.players.find((pl) => pl.id === reverseRent.playerId)
    return {
      title: '🔁 SEWA TERBALIK AKTIF!',
      subtitle: `${caster?.name} membalik sewa 1 putaran — pemilik properti wajib bayar ke tamu!`,
      tone: 'gold',
    }
  }

  const trapPlaced = events.find((e) => e.type === 'TRAP_PLACED')
  if (trapPlaced) {
    const owner = state.players.find((pl) => pl.id === trapPlaced.playerId)
    if (trapPlaced.kind === 'net_snare') {
      return {
        title: '🕸️ JARING TAKTIS DIPASANG!',
        subtitle: `${owner?.name} memasang jaring (±1 petak) di papan — hati-hati tempatmu berhenti!`,
        tone: 'blue',
      }
    }
    return {
      title: '💣 RANJAU RAHASIA DITANAM!',
      subtitle: `${owner?.name} diam-diam memasang ranjau di papan — hati-hati melangkah!`,
      tone: 'red',
    }
  }

  const takeover = events.find((e) => e.type === 'PROPERTY_TAKEN_OVER')
  if (takeover) {
    const toP = state.players.find((pl) => pl.id === takeover.toPlayerId)
    const fromP = state.players.find((pl) => pl.id === takeover.fromPlayerId)
    const tile = getTileById(takeover.tileId, state.config)
    return {
      title: 'AMBIL ALIH PAKSA!',
      subtitle: `${toP?.name} merebut ${tile.shortName} dari ${fromP?.name}!`,
      tone: 'gold',
    }
  }

  const propSwapped = events.find((e) => e.type === 'PROPERTIES_SWAPPED')
  if (propSwapped) {
    const p1 = state.players.find((pl) => pl.id === propSwapped.playerId)
    const p2 = state.players.find((pl) => pl.id === propSwapped.targetPlayerId)
    return {
      title: 'TUKAR PROPERTI!',
      subtitle: `${p1?.name} & ${p2?.name} bertukar hak milik paksa!`,
      tone: 'blue',
    }
  }

  const posSwapped = events.find((e) => e.type === 'POSITIONS_SWAPPED')
  if (posSwapped) {
    const p1 = state.players.find((pl) => pl.id === posSwapped.playerId)
    const p2 = state.players.find((pl) => pl.id === posSwapped.targetPlayerId)
    return {
      title: 'TUKAR POSISI!',
      subtitle: `${p1?.name} & ${p2?.name} bertukar posisi di papan!`,
      tone: 'blue',
    }
  }

  const rentBoost = events.find((e) => e.type === 'RENT_BOOST_ACTIVATED')
  if (rentBoost) {
    const p = state.players.find((pl) => pl.id === rentBoost.playerId)
    return {
      title: 'FESTIVAL TURIS 2× SEWA!',
      subtitle: `Properti ${p?.name ?? 'Pemain'} dapat tarif 2× lipat 1 putaran!`,
      tone: 'gold',
    }
  }

  const forcedMort = events.find((e) => e.type === 'PROPERTY_FORCED_MORTGAGED')
  if (forcedMort) {
    const attacker = state.players.find((pl) => pl.id === forcedMort.playerId)
    const owner = state.players.find((pl) => pl.id === forcedMort.ownerId)
    const tile = getTileById(forcedMort.tileId, state.config)
    return {
      title: 'SABOTASE GADAI!',
      subtitle: `${attacker?.name} memaksa ${tile.shortName} milik ${owner?.name} tergadai ($0 sewa)!`,
      tone: 'red',
    }
  }

  const shieldBlocked = events.find((e) => e.type === 'SHIELD_BLOCKED_SABOTAGE')
  if (shieldBlocked) {
    const def = state.players.find((pl) => pl.id === shieldBlocked.defenderId)
    const atk = state.players.find((pl) => pl.id === shieldBlocked.attackerId)
    return {
      title: 'PERISAI ANTI-TAKEOVER AKTIF!',
      subtitle: `${def?.name} menggagalkan ${shieldBlocked.cardTitle} dari ${atk?.name}!`,
      tone: 'blue',
    }
  }

  const demolished = events.find((e) => e.type === 'HOUSE_DEMOLISHED')
  if (demolished) {
    const atk = state.players.find((pl) => pl.id === demolished.playerId)
    const owner = state.players.find((pl) => pl.id === demolished.ownerId)
    const tile = getTileById(demolished.tileId, state.config)
    return {
      title: 'BONGKAR BANGUNAN!',
      subtitle: `${atk?.name} membongkar 1 bangunan di ${tile.shortName} milik ${owner?.name}!`,
      tone: 'red',
    }
  }

  const embargoed = events.find((e) => e.type === 'GROUP_EMBARGOED')
  if (embargoed) {
    const p = state.players.find((pl) => pl.id === embargoed.playerId)
    return {
      title: `EMBARGO ${embargoed.group.toUpperCase()}!`,
      subtitle: `${p?.name} membekukan seluruh sewa grup ini ($0) selama 1 putaran!`,
      tone: 'red',
    }
  }

  const extraTurn = events.find((e) => e.type === 'EXTRA_TURN_GRANTED')
  if (extraTurn) {
    const p = state.players.find((pl) => pl.id === extraTurn.playerId)
    return {
      title: 'GILIRAN EKSTRA!',
      subtitle: `${p?.name} mendapat +1 lemparan dadu tambahan!`,
      tone: 'gold',
    }
  }

  const summon = events.find((e) => e.type === 'SUMMON_ALL_TRIGGERED')
  if (summon) {
    const p = state.players.find((pl) => pl.id === summon.playerId)
    const tile = getTileById(summon.tileId, state.config)
    return {
      title: 'KTT WISATA (TARIK SEMUA)!',
      subtitle: `Semua lawan ditarik ke ${tile.shortName} (+$${summon.totalFee} untuk ${p?.name})!`,
      tone: 'gold',
    }
  }

  const robin = events.find((e) => e.type === 'ROBIN_HOOD_TRIGGERED')
  if (robin) {
    return {
      title: 'ROBIN HOOD: PEMERATAAN KAS!',
      subtitle: `$${robin.poolAmount.toLocaleString()} dikumpulkan dari semua pemain & dibagi rata!`,
      tone: 'green',
    }
  }

  const risk = events.find((e) => e.type === 'RISK_CARD_RESOLVED')
  if (risk) {
    const p = state.players.find((pl) => pl.id === risk.playerId)
    return {
      title:
        risk.choiceOption === 'safe'
          ? 'PILIHAN AMAN!'
          : risk.delta >= 0
            ? `TARUHAN DADU ${risk.roll}: MENANG!`
            : `TARUHAN DADU ${risk.roll}: RUGI!`,
      subtitle: `${p?.name} ${risk.delta >= 0 ? `menerima +$${risk.delta}` : `membayar $${Math.abs(risk.delta)}`}!`,
      tone: risk.delta >= 0 ? 'gold' : 'red',
    }
  }

  const bankrupt = events.find((e) => e.type === 'PLAYER_BANKRUPT')
  if (bankrupt) {
    const loser = state.players.find((p) => p.id === bankrupt.playerId)
    return {
      title: `${loser?.name ?? 'Pemain'} BANGKRUT!`,
      subtitle: 'Keluar dari permainan!',
      tone: 'red',
    }
  }

  const phaseAdvanced = events.find((e) => e.type === 'RENT_PHASE_ADVANCED')
  if (phaseAdvanced) {
    return {
      title: `🔥 FASE ${phaseAdvanced.phase} DIMULAI!`,
      subtitle: `Tarif sewa seluruh properti sekarang dikali ${formatRentMultiplier(phaseAdvanced.multiplier)}!`,
      tone: 'red',
      emphasis: true,
      durationMs: 4200,
    }
  }

  const invested = events.find((e) => e.type === 'COMPLEX_INVESTED')
  if (invested) {
    const invP = state.players.find((p) => p.id === invested.playerId)
    const ownP = state.players.find((p) => p.id === invested.ownerId)
    const grpLabel = getColorGroupLabel(invested.group, state.config)
    return {
      title: invested.isTopUp
        ? `📈 TOP-UP SAHAM ${invested.totalPercent}%!`
        : `💼 INVESTOR MASUK (${invested.totalPercent}%)!`,
      subtitle: `${invP?.name ?? 'Investor'} setor $${invested.cost.toLocaleString()} ke ${ownP?.name ?? 'Pemilik'} • ${grpLabel} (+15% Korporat & Anti-Takeover)`,
      tone: 'gold',
      emphasis: true,
      durationMs: 3600,
    }
  }

  const diluted = events.find((e) => e.type === 'INVESTMENT_DILUTED')
  if (diluted) {
    const invP = state.players.find((p) => p.id === diluted.investorId)
    const grpLabel = getColorGroupLabel(diluted.group, state.config)
    return {
      title: `📉 DILUSI SAHAM ${diluted.oldPercent}% → ${diluted.newPercent}%`,
      subtitle: `${invP?.name ?? 'Investor'} gagal patungan ${diluted.reason} di ${grpLabel}`,
      tone: 'red',
      durationMs: 3200,
    }
  }

  const invSold = events.find((e) => e.type === 'INVESTMENT_SOLD')
  if (invSold) {
    const invP = state.players.find((p) => p.id === invSold.investorId)
    const grpLabel = getColorGroupLabel(invSold.group, state.config)
    return {
      title: `💵 SAHAM DIJUAL +$${invSold.refund.toLocaleString()}!`,
      subtitle: `${invP?.name ?? 'Investor'} cairkan ${invSold.soldPercent}% saham ${grpLabel}${invSold.remainingPercent > 0 ? ` (sisa ${invSold.remainingPercent}%)` : ' (lepas penuh)'}`,
      tone: 'green',
      durationMs: 3200,
    }
  }

  const debtIncurred = events.find((e) => e.type === 'DEBT_INCURRED')
  if (debtIncurred) {
    const debtor = state.players.find((p) => p.id === debtIncurred.playerId)
    const isCreditor =
      Boolean(debtIncurred.creditorId) &&
      (playMode === 'online'
        ? debtIncurred.creditorId === localPlayerId
        : Boolean(
            state.players.find((p) => p.id === debtIncurred.creditorId && !p.isBot) &&
              debtor?.isBot,
          ))
    if (isCreditor) {
      return {
        title: `🚨 PROPERTIMU DIHINGGAPI!`,
        subtitle: `${debtor?.name ?? 'Pemain'} terjerat tagihan $${debtIncurred.amount} (${debtIncurred.reasonLabel})!`,
        tone: 'gold',
        emphasis: true,
        durationMs: 3600,
      }
    }
    return {
      title: `TAGIHAN $${debtIncurred.amount}!`,
      subtitle: `${debtor?.name ?? 'Pemain'} harus melunasi ${debtIncurred.reasonLabel}`,
      tone: 'red',
      emphasis: true,
      durationMs: 3200,
    }
  }

  const rent = events.find((e) => e.type === 'RENT_PAID')
  if (rent) {
    const dividend = events.find((e) => e.type === 'INVESTMENT_DIVIDEND_PAID')
    const divP = dividend ? state.players.find((p) => p.id === dividend.investorId) : null
    const divSuffix =
      dividend && dividend.amount > 0
        ? ` • Dividen ${divP?.name ?? 'Investor'} +$${dividend.amount}`
        : ''
    const fromP = state.players.find((p) => p.id === rent.fromPlayerId)
    const toP = state.players.find((p) => p.id === rent.toPlayerId)
    const tile = getTileById(rent.tileId, state.config)
    const houseLevel = state.houses[rent.tileId] ?? 0
    const isLandlord =
      playMode === 'online'
        ? rent.toPlayerId === localPlayerId
        : Boolean(toP && !toP.isBot && fromP?.isBot)

    const buildingLabel =
      houseLevel >= 5 ? 'Hotel' : houseLevel > 0 ? `${houseLevel} Rumah` : tile.shortName

    if (isLandlord) {
      return {
        title: houseLevel >= 5 ? `🏨 PANEN HOTEL +$${rent.amount}!` : `💰 CUAN MASUK +$${rent.amount}!`,
        subtitle: `${fromP?.name} hinggap di ${tile.shortName}${houseLevel > 0 ? ` (${buildingLabel})` : ''}${divSuffix}!`,
        tone: 'gold',
        emphasis: true,
        durationMs: 3600,
      }
    }
    if (houseLevel >= 5 || rent.amount >= 400) {
      return {
        title: `🏨 KENA TARIF HOTEL! -$${rent.amount + (dividend?.amount ?? 0)}`,
        subtitle: `${fromP?.name} bayar ke ${toP?.name} di ${tile.shortName}${divSuffix}`,
        tone: 'red',
        emphasis: true,
        durationMs: 3600,
      }
    }
    if (houseLevel > 0 || rent.amount >= 150) {
      return {
        title: `💸 SEWA KOMPLEK! -$${rent.amount + (dividend?.amount ?? 0)}`,
        subtitle: `${fromP?.name} hinggap di ${tile.shortName} (${buildingLabel}) milik ${toP?.name}${divSuffix}`,
        tone: 'red',
        emphasis: true,
        durationMs: 3100,
      }
    }
    return {
      title: `SEWA -$${rent.amount + (dividend?.amount ?? 0)}`,
      subtitle: `${fromP?.name} bayar ke ${toP?.name} (${tile.shortName})${divSuffix}`,
      tone: 'red',
    }
  }

  const tax = events.find((e) => e.type === 'TAX_PAID')
  if (tax) {
    const tile = getTileById(tax.tileId, state.config)
    return {
      title: `PAJAK -$${tax.amount}`,
      subtitle: tile.name,
      tone: 'red',
    }
  }

  const sentToJail = events.find((e) => e.type === 'SENT_TO_JAIL')
  if (sentToJail) {
    const prisoner = state.players.find((p) => p.id === sentToJail.playerId)
    return {
      title: 'MASUK PENJARA!',
      subtitle:
        sentToJail.reason === 'three_doubles'
          ? `${prisoner?.name} kena kembar 3x berturut-turut!`
          : `${prisoner?.name} langsung dilempar ke sel Penjara!`,
      tone: 'red',
    }
  }

  const freed = events.find((e) => e.type === 'FREED_FROM_JAIL')
  if (freed) {
    const p = state.players.find((pl) => pl.id === freed.playerId)
    return {
      title: 'BEBAS DARI PENJARA!',
      subtitle:
        freed.method === 'double'
          ? `${p?.name} berhasil lempar dadu kembar!`
          : `${p?.name} bayar denda $50 & keluar sel!`,
      tone: 'green',
    }
  }

  const passedGo = events.find((e) => e.type === 'PASSED_GO')
  if (passedGo) {
    return {
      title: `LEWAT MULAI +$${passedGo.amount}!`,
      subtitle: 'Bonus gajian diterima!',
      tone: 'green',
    }
  }

  const bought = events.find((e) => e.type === 'PROPERTY_BOUGHT')
  if (bought) {
    const buyer = state.players.find((p) => p.id === bought.playerId)
    const tile = getTileById(bought.tileId, state.config)
    return {
      title: `TERJUAL! ${tile.shortName}`,
      subtitle: `${buyer?.name} membeli seharga $${bought.price}`,
      tone: 'green',
    }
  }

  const cardDrawn = events.find((e) => e.type === 'CARD_DRAWN')
  if (cardDrawn) {
    const drawer = state.players.find((p) => p.id === cardDrawn.playerId)
    return {
      title: cardDrawn.card.deck === 'chance' ? `UNDIAN: ${cardDrawn.card.title}` : `PASPOR: ${cardDrawn.card.title}`,
      subtitle: `${drawer?.name}: ${cardDrawn.card.description}`,
      tone: cardDrawn.card.deck === 'chance' ? 'green' : 'gold',
    }
  }

  const houseBuilt = events.find((e) => e.type === 'HOUSE_BUILT')
  if (houseBuilt) {
    const builder = state.players.find((p) => p.id === houseBuilt.playerId)
    const tile = getTileById(houseBuilt.tileId, state.config)
    return {
      title: houseBuilt.level >= 5 ? `HOTEL DIBANGUN!` : `BANGUN ${houseBuilt.level} RUMAH!`,
      subtitle: `${builder?.name} upgrade ${tile.shortName} ($${houseBuilt.cost})`,
      tone: 'green',
    }
  }

  const tradeProposed = events.find((e) => e.type === 'TRADE_PROPOSED')
  if (tradeProposed) {
    const p1 = state.players.find((p) => p.id === tradeProposed.trade.fromPlayerId)
    const p2 = state.players.find((p) => p.id === tradeProposed.trade.toPlayerId)
    return {
      title: 'TAWARAN TRADE!',
      subtitle: `${p1?.name ?? 'Pemain'} menawarkan trade ke ${p2?.name ?? 'Pemain'}.`,
      tone: 'blue',
    }
  }

  const tradeCountered = events.find((e) => e.type === 'TRADE_COUNTERED')
  if (tradeCountered) {
    const p1 = state.players.find((p) => p.id === tradeCountered.trade.fromPlayerId)
    const p2 = state.players.find((p) => p.id === tradeCountered.trade.toPlayerId)
    return {
      title: 'TAWAR BALIK TRADE!',
      subtitle: `${p1?.name ?? 'Pemain'} menawar balik ke ${p2?.name ?? 'Pemain'}.`,
      tone: 'gold',
    }
  }

  const tradeDone = events.find((e) => e.type === 'TRADE_COMPLETED')
  if (tradeDone) {
    const p1 = state.players.find((p) => p.id === tradeDone.trade.fromPlayerId)
    const p2 = state.players.find((p) => p.id === tradeDone.trade.toPlayerId)
    return {
      title: 'TRADE SEPAKAT!',
      subtitle: `${p1?.name} & ${p2?.name} bertukar aset.`,
      tone: 'green',
    }
  }

  const tradeRejected = events.find((e) => e.type === 'TRADE_REJECTED')
  if (tradeRejected) {
    const p2 = state.players.find((p) => p.id === tradeRejected.trade.toPlayerId)
    return {
      title: 'TRADE DITOLAK',
      subtitle: `${p2?.name} menolak tawaran trade.`,
      tone: 'red',
    }
  }

  const amnestyProposed = events.find((e) => e.type === 'AMNESTY_PROPOSED')
  if (amnestyProposed) {
    const d = state.players.find((p) => p.id === amnestyProposed.amnesty.debtorId)
    const c = state.players.find((p) => p.id === amnestyProposed.amnesty.creditorId)
    return {
      title: 'TAWARAN AMNESTI! 🕊️',
      subtitle: `${d?.name ?? 'Pemain'} menawarkan aset sebagai pelunasan ke ${c?.name ?? 'Kreditur'}.`,
      tone: 'blue',
    }
  }

  const amnestyCountered = events.find((e) => e.type === 'AMNESTY_COUNTERED')
  if (amnestyCountered) {
    const responder = state.players.find((p) => p.id === amnestyCountered.amnesty.responderId)
    return {
      title: 'SYARAT BALIK AMNESTI!',
      subtitle: `Menunggu tanggapan ${responder?.name ?? 'Pemain'} untuk pelunasan utang.`,
      tone: 'gold',
    }
  }

  const amnestyAccepted = events.find((e) => e.type === 'AMNESTY_ACCEPTED')
  if (amnestyAccepted) {
    const d = state.players.find((p) => p.id === amnestyAccepted.amnesty.debtorId)
    const c = state.players.find((p) => p.id === amnestyAccepted.amnesty.creditorId)
    return {
      title: 'AMNESTI DISETUJUI! 🕊️',
      subtitle: `${c?.name ?? 'Kreditur'} menganggap tagihan $${amnestyAccepted.amnesty.debtAmount.toLocaleString()} milik ${d?.name ?? 'Pemain'} LUNAS!`,
      tone: 'gold',
      emphasis: true,
      durationMs: 3600,
    }
  }

  const amnestyRejected = events.find((e) => e.type === 'AMNESTY_REJECTED')
  if (amnestyRejected) {
    return {
      title: 'AMNESTI DITOLAK',
      subtitle: 'Penghutang perlu jual aset, trade, atau ajukan ulang amnesti.',
      tone: 'red',
    }
  }

  const auctionEnded = events.find((e) => e.type === 'AUCTION_ENDED')
  if (auctionEnded && !auctionEnded.winnerId) {
    const tile = getTileById(auctionEnded.tileId, state.config)
    return {
      title: 'LELANG SELESAI',
      subtitle: `Tidak ada penawar untuk ${tile.shortName}.`,
      tone: 'blue',
    }
  }

  const monumentBuyout = events.find((e) => e.type === 'MONUMENT_BOUGHT_OUT')
  if (monumentBuyout) {
    const buyer = state.players.find((p) => p.id === monumentBuyout.buyerId)
    const tile = getTileById(monumentBuyout.tileId, state.config)
    return {
      title: `👑 BUYOUT MONUMEN!`,
      subtitle: `${buyer?.name ?? 'Pemain'} membeli alih ${tile.shortName} ($${monumentBuyout.price})!`,
      tone: 'gold',
    }
  }

  const festivalSet = events.find((e) => e.type === 'FESTIVAL_SET')
  if (festivalSet) {
    const p = state.players.find((pl) => pl.id === festivalSet.playerId)
    const tile = getTileById(festivalSet.tileId, state.config)
    return {
      title: `🎪 KOTA FESTIVAL 1.5×!`,
      subtitle: `${p?.name ?? 'Pemain'} menetapkan ${tile.shortName} (Sewa 1.5×)!`,
      tone: 'gold',
    }
  }

  const airportTeleported = events.find((e) => e.type === 'AIRPORT_TELEPORTED')
  if (airportTeleported) {
    const p = state.players.find((pl) => pl.id === airportTeleported.playerId)
    const fromTile = getTileById(airportTeleported.fromTileId, state.config)
    const toTile = getTileById(airportTeleported.toTileId, state.config)
    return {
      title: `✈️ TERBANG ANTAR BANDARA!`,
      subtitle: `${p?.name ?? 'Pemain'} terbang dari ${fromTile.shortName} ke ${toTile.shortName}!`,
      tone: 'blue',
    }
  }

  const distEcon = events.find((e) => e.type === 'DISTRICT_ECONOMY_SET')
  if (distEcon) {
    const p = state.players.find((pl) => pl.id === distEcon.playerId)
    return {
      title: distEcon.mode === 'boom' ? '📈 BOOM WILAYAH (+50%)' : '📉 RESESI WILAYAH (-50%)',
      subtitle: `${p?.name ?? 'Pemain'} mengubah ekonomi Sisi ${distEcon.sideIndex + 1}!`,
      tone: distEcon.mode === 'boom' ? 'green' : 'red',
    }
  }

  const tollPaid = events.find((e) => e.type === 'TOLL_PAID')
  if (tollPaid) {
    const payer = state.players.find((p) => p.id === tollPaid.fromPlayerId)
    const owner = state.players.find((p) => p.id === tollPaid.toPlayerId)
    const tile = getTileById(tollPaid.tileId, state.config)
    return {
      title: `🌉 TOL $${tollPaid.amount}`,
      subtitle: `${payer?.name ?? 'Pemain'} melintasi ${tile.shortName} → ${owner?.name ?? 'Pemilik'}`,
      tone: 'blue',
    }
  }

  const orderDone = events.find((e) => e.type === 'ORDER_DETERMINED')
  if (orderDone) {
    const firstPlayer = state.players.find((p) => p.id === orderDone.winnerId)
    return {
      title: `${firstPlayer?.name ?? 'Pemain'} JALAN PERTAMA!`,
      subtitle: `Skor dadu tertinggi: ${orderDone.highestTotal}`,
      tone: 'gold',
    }
  }

  const tie = events.find((e) => e.type === 'ORDER_TIEBREAKER')
  if (tie) {
    const names = tie.contenderIds
      .map((id) => state.players.find((p) => p.id === id)?.name ?? id)
      .join(', ')
    return {
      title: `SERI DI ANGKA ${tie.highestTotal}!`,
      subtitle: `Lempar ulang ronde #${tie.round}: ${names}`,
      tone: 'blue',
    }
  }

  const orderRollEv = events.find((e) => e.type === 'ORDER_ROLL_RECORDED')
  if (orderRollEv) {
    const roller = state.players.find((p) => p.id === orderRollEv.playerId)
    return {
      title: `${roller?.name ?? 'Pemain'}: ${orderRollEv.total}`,
      subtitle: `Undi urutan (${orderRollEv.dice[0]} + ${orderRollEv.dice[1]})`,
      tone: 'blue',
    }
  }

  const dice = events.find((e) => e.type === 'DICE_ROLLED')
  if (dice && dice.isDouble) {
    return {
      title: `KEMBAR! (${dice.dice[0]} + ${dice.dice[1]})`,
      subtitle: dice.doublesCount > 0 ? 'Bonus lempar ulang!' : 'Batas 3x kembar!',
      tone: 'gold',
    }
  }

  const notice = events.find((e) => e.type === 'INFO_NOTICE')
  if (notice) {
    const tile = getTileById(notice.tileId, state.config)
    return {
      title: tile.name,
      subtitle: notice.message,
      tone: 'blue',
    }
  }

  return null
}

function deriveEmotesFromEvents(events: GameEvent[], state: GameState): Record<string, string> {
  const emotes: Record<string, string> = {}

  for (const ev of events) {
    switch (ev.type) {
      case 'PASSED_GO':
        emotes[ev.playerId] = 'Gajian! 🤑'
        break
      case 'DICE_ROLLED':
        if (ev.isDouble) emotes[ev.playerId] = 'Kembar! 😎'
        break
      case 'PROPERTY_BOUGHT':
        emotes[ev.playerId] = 'Laris! 🏠'
        break
      case 'RENT_PAID': {
        const houseLevel = state.houses[ev.tileId] ?? 0
        if (houseLevel >= 5 || ev.amount >= 400) {
          emotes[ev.fromPlayerId] = 'AMPUN HOTEL! 😭💸'
          emotes[ev.toPlayerId] = 'PANEN BESAR! 🤑🏨'
        } else if (houseLevel >= 1 || ev.amount >= 80) {
          emotes[ev.fromPlayerId] = 'Aduh mahal! 💸'
          emotes[ev.toPlayerId] = 'Cuan masuk! 💰🏠'
        } else {
          emotes[ev.fromPlayerId] = 'Bayar sewa 😅'
          emotes[ev.toPlayerId] = 'Makasih! 💰'
        }
        break
      }
      case 'TAX_PAID':
        emotes[ev.playerId] = 'Kena pajak 😬'
        break
      case 'PLAYER_BANKRUPT':
        emotes[ev.playerId] = 'Bangkrut! 💀'
        break
      case 'SENT_TO_JAIL':
        emotes[ev.playerId] = 'Masuk sel! 🚔'
        break
      case 'FREED_FROM_JAIL':
        emotes[ev.playerId] = 'Bebas! 🎉'
        break
      case 'HOUSE_BUILT':
        emotes[ev.playerId] = ev.level >= 5 ? 'Hotel megah! 🏨' : 'Bangun! 🏠'
        break
      case 'CARD_DRAWN':
        emotes[ev.playerId] = ev.card.deck === 'chance' ? 'Undian! 🎲' : 'Paspor! ✈️'
        break
      case 'TRADE_COMPLETED':
        emotes[ev.trade.fromPlayerId] = 'Deal! 🤝'
        emotes[ev.trade.toPlayerId] = 'Deal! 🤝'
        break
      case 'AMNESTY_ACCEPTED':
        emotes[ev.amnesty.debtorId] = 'Lunas! 🕊️'
        emotes[ev.amnesty.creditorId] = 'Deal! 🤝'
        break
      case 'REVERSE_RENT_ACTIVATED':
        emotes[ev.playerId] = 'Sewa Terbalik! 🔁'
        break
      case 'TRAP_PLACED':
        emotes[ev.playerId] = 'Hehe jebakan! 💣'
        break
      case 'COMPLEX_INVESTED':
        emotes[ev.playerId] = ev.isTopUp ? 'Top-Up Saham! 📈' : 'Jadi Investor! 💼'
        emotes[ev.ownerId] = 'Dapat Modal! 💰'
        break
      case 'INVESTMENT_DIVIDEND_PAID':
        emotes[ev.investorId] = `Dividen +$${ev.amount}! 🤑`
        break
      case 'INVESTMENT_DILUTED':
        emotes[ev.investorId] = 'Saham terdilusi! 📉'
        break
      case 'INVESTMENT_SOLD':
        emotes[ev.investorId] = `Cair +$${ev.refund}! 💵`
        break
      case 'TRAP_TRIGGERED':
        emotes[ev.victimId] = 'KENA RANJAU! 💥'
        emotes[ev.ownerId] = 'Kena deh! 😈'
        break
      case 'GAME_WON':
        emotes[ev.winnerId] = 'Juara! 🏆'
        break
    }
  }

  return emotes
}

export interface ActiveTokenMove {
  playerId: string
  from: number
  steps: number
  stepMs: number
  startedAt: number
}

export interface ActiveAirportFlight {
  playerId: string
  fromTileId: number
  toTileId: number
  slotIndex: number
  startedAt: number
  durationMs: number
}

interface GameStoreState {
  screen: ScreenMode
  playMode: PlayMode
  game: GameState
  visualPositions: Record<string, number>
  activeTokenMove: ActiveTokenMove | null
  activeAirportFlight: ActiveAirportFlight | null
  isAnimating: boolean
  isRollingDice: boolean
  rollNonce: number
  lastRollPower: number
  activeDiceSim: DiceSimulationResult | null
  displayDice: [number, number]
  animationSpeed: 1 | 2
  graphicsQuality: GraphicsQuality
  batterySaver: boolean
  cameraMode: CameraMode
  cameraResetNonce: number
  soundMuted: boolean
  bgmMuted: boolean
  settingsModalOpen: boolean
  manualBookOpen: boolean
  selectedTileId: number | null
  hoveredTileId: number | null
  tileSearchOpen: boolean
  tileSearchQuery: string
  tileSearchFilter: 'all' | 'unowned' | 'owned' | 'mortgaged'
  walletPlayerId: string | null
  tradeModalOpen: boolean
  amnestyModalOpen: boolean
  duelComposerOpen: boolean
  drawnCardPopup: { card: GameCard; playerId: string } | null
  randomSkillRevealOpen: boolean
  pathTrailTileIds: number[]
  activeBanner: GameBanner | null
  cashPopups: CashPopup[]
  rentImpact: RentImpact | null
  buildFireworks: BuildFirework[]
  moneyTransfers: MoneyTransferFX[]
  playerEmotes: Record<string, PlayerEmote>
  sessionToken: number
  afkDeadlineAt: number | null
  afkTurnPlayerId: string | null

  // Multiplayer Online (Colyseus)
  onlineConnecting: boolean
  onlinePendingAction: boolean
  onlineError: string | null
  onlineRoomId: string | null
  onlineRoomStatus: 'waiting' | 'playing' | null
  onlineHostSessionId: string | null
  onlineSessionId: string | null
  localPlayerId: string | null
  isSpectating: boolean
  onlineSpectatorCount: number
  liveRooms: LiveRoomSummary[]
  liveRoomsLoading: boolean
  onlineSeats: RoomSeat[]
  onlineMaxPlayers: number
  onlineGameConfig: GameConfig
  onlineTeamColors: Record<TeamId, string>
  chatMessages: ChatMessage[]
  liveChatToasts: LiveChatToast[]
  mentionAlert: { id: number; msg: ChatMessage } | null
  onlineSaveId: string | null
  onlineIsResumedRoom: boolean
  onlinePausedByHost: boolean
  onlineSavedSeatBindings: PublicSavedSeatBinding[]
  onlinePendingClaimants: PendingClaimant[]
  savedSessions: SavedSessionSummary[]
  savedSessionsLoading: boolean
  sessionPausedNotice: RoomSessionPausedPayload | null
  onlineTradeComposingPlayerId: string | null
  hisokaCharge: {
    active: boolean
    playerId: string
    playerName: string
    power: number
    skinId: 'hisoka' | 'magic_moon' | 'card' | 'killua'
  } | null
  handoffModalOpen: boolean
  handoffTokenInfo: RoomHandoffTokenPayload | null
  handoffLoading: boolean
  handoffError: string | null
  deviceHandedOffNotice: Omit<HandedOffReturnInfo, 'savedAt'> | null
  onlineVictoryGacha: VictoryGachaState | null

  // Account, Dice Collection/Gacha & Leaderboard
  accountProfile: PlayerAccountProfile | null
  accountAuthToken: string | null
  accountLoading: boolean
  accountError: string | null
  diceCollectionOpen: boolean
  leaderboardOpen: boolean
  leaderboardEntries: LeaderboardEntry[]
  leaderboardLoading: boolean

  // Friends & Real-time Invites
  friendsOpen: boolean
  friendsLoading: boolean
  friendsError: string | null
  friendsList: FriendEntry[]
  incomingFriendRequests: FriendRequestEntry[]
  outgoingFriendRequests: FriendRequestEntry[]
  incomingRoomInvites: RoomInvitePayload[]
  friendAcceptedNotice: string | null

  startGame: (setups: PlayerSetupConfig[], config?: Partial<GameConfig>) => void
  returnToLobby: () => void
  dispatchAction: (action: GameAction, options?: { rollPower?: number }) => Promise<void>
  setAnimationSpeed: (speed: 1 | 2) => void
  setGraphicsQuality: (quality: GraphicsQuality) => void
  setBatterySaver: (enabled: boolean) => void
  setCameraMode: (mode: CameraMode) => void
  cycleCameraMode: () => void
  triggerCameraReset: () => void
  toggleSound: () => void
  toggleBgm: () => void
  setSettingsModalOpen: (open: boolean) => void
  setManualBookOpen: (open: boolean) => void
  setSelectedTileId: (tileId: number | null) => void
  setHoveredTileId: (tileId: number | null) => void
  setTileSearchOpen: (open: boolean) => void
  setTileSearchQuery: (query: string) => void
  setTileSearchFilter: (filter: 'all' | 'unowned' | 'owned' | 'mortgaged') => void
  setWalletPlayerId: (playerId: string | null) => void
  setTradeModalOpen: (open: boolean) => void
  setAmnestyModalOpen: (open: boolean) => void
  setDuelComposerOpen: (open: boolean) => void
  dismissDrawnCard: () => void
  dismissRandomSkillReveal: () => void
  clearBanner: () => void

  // Multiplayer Online actions
  createAndJoinOnlineRoom: (options: ClientJoinOptions) => Promise<void>
  joinOnlineRoomByCode: (roomCode: string, options: ClientJoinOptions) => Promise<void>
  spectateOnlineRoomByCode: (roomCode: string) => Promise<void>
  refreshLiveRooms: () => Promise<void>
  attemptReconnectOnline: (tokenOrInfo: SavedReconnectInfo | string) => Promise<void>
  leaveOnlineRoom: () => Promise<void>
  updateOnlineProfile: (patch: {
    name?: string
    color?: string
    token?: TokenShape
    diceSkin?: DiceSkinId
  }) => void
  toggleOnlineBotSeat: (seatIndex: number) => void
  kickOnlinePlayer: (playerId: string) => void
  setOnlineSeatTeam: (seatIndex: number, teamId: TeamId) => void
  setOnlineTeamColor: (teamId: TeamId, color: string) => void
  setOnlineMaxPlayers: (maxPlayers: number) => void
  setOnlineGameConfig: (patch: Partial<GameConfig>) => void
  startOnlineGame: () => void
  sendChatMessage: (text: string, emote?: string, mentionedPlayerIds?: string[]) => void
  reportOnlineActivity: () => void
  dismissChatToast: (id: number) => void
  dismissMentionAlert: () => void
  clearOnlineError: () => void
  refreshSavedSessions: () => Promise<void>
  importSavedSession: (rawJson: unknown) => Promise<SavedSessionSummary | null>
  deleteSavedSessionById: (saveId: string) => Promise<void>
  createResumedOnlineRoom: (
    saveId: string,
    profile?: { name?: string; color?: string; token?: TokenShape; diceSkin?: DiceSkinId },
  ) => Promise<void>
  claimSavedSeat: (playerId: string) => void
  releaseSavedSeat: (playerId: string) => void
  resumeOnlineMatch: () => void
  pauseAndSaveOnlineGame: () => void
  dismissSessionPausedNotice: () => void
  openHandoffQrModal: () => void
  refreshHandoffQrToken: () => void
  closeHandoffQrModal: () => void
  joinOnlineRoomByHandoff: (roomId: string, handoffToken: string) => Promise<void>
  reclaimHandedOffSession: (roomIdOverride?: string) => Promise<void>
  dismissDeviceHandedOffNotice: () => void
  triggerVictoryGachaSpin: () => void
  reportHisokaCharge: (active: boolean, power?: number) => void

  // Account, Gacha & Leaderboard actions
  restoreAccountSession: () => Promise<void>
  registerAccountByUsername: (username: string, password: string) => Promise<boolean>
  loginAccountByUsername: (username: string, password: string) => Promise<boolean>
  updateAccountPassword: (payload: { currentPassword?: string; newPassword: string }) => Promise<boolean>
  logoutAccountSession: () => Promise<void>
  deleteAccountSession: (confirmUsername: string) => Promise<boolean>
  clearAccountError: () => void
  setDiceCollectionOpen: (open: boolean) => void
  setLeaderboardOpen: (open: boolean) => void
  refreshLeaderboard: () => Promise<void>
  equipAccountDiceSkin: (diceId: DiceSkinId) => Promise<boolean>
  rollLobbyDiceGacha: () => Promise<GachaRollResponse | null>
  claimMilestoneDicePick: (diceId: DiceSkinId) => Promise<PlayerAccountProfile | null>

  // Friends & Invites actions
  setFriendsOpen: (open: boolean) => void
  clearFriendsError: () => void
  refreshFriendsOverview: () => Promise<void>
  sendFriendRequest: (username: string) => Promise<boolean>
  respondFriendRequest: (username: string, accept: boolean) => Promise<void>
  removeFriend: (username: string) => Promise<void>
  sendRoomInvite: (toUsername: string) => Promise<boolean>
  acceptRoomInvite: (invite: RoomInvitePayload) => Promise<void>
  dismissRoomInvite: (inviteId: string) => Promise<void>
  dismissFriendAcceptedNotice: () => void

  // Development-only helpers
  devSetCash: (playerId: string, cash: number) => void
  devSetPot: (amount: number) => void
  devTeleportToTile: (playerId: string, tileId: number, inJail?: boolean) => void
  devRollToTile: (tileId: number) => Promise<void>
  devGrantColorGroup: (playerId: string, group: ColorGroup) => void
  devSetPropertyLevel: (tileId: number, level: number, ownerId?: string) => void
  devSetGroupLevel: (group: ColorGroup, level: number, ownerId?: string) => void
  devSetAllPropertiesLevel: (level: number) => void
  devSimulateDebt: (mode: 'survivable' | 'insolvent') => void
  devSetTurnNumber: (turnNumber: number, bumpMinLap?: boolean) => void
  devSimulateWin: (options?: { forceSoloGacha?: boolean }) => void
  devSetDiceSkin: (diceSkin: DiceSkinId, targetPlayerId?: string) => void
  devGrantAirports: (playerId: string) => void
  devTestAirportFlight: (fromTileId: number, toTileId: number) => Promise<void>
  devSetupTestDuel: () => void
  devTriggerJailHack: () => void
}

const initialGame = createInitialGameState(DEFAULT_PLAYER_PRESETS.slice(0, 4))

let bannerCounter = 1
let popupCounter = 1
let emoteCounter = 1

let activeRoomInstance: Room | null = null
let incomingQueuePromise: Promise<void> = Promise.resolve()
let lastSyncedActionSeq = 0
let stateSyncRevision = 0
let handoffRequestNonce = 0
let localDispatchInFlight = false
let pendingTeamModeServerCheck = false
let lastActivitySentAt = 0
let onlinePendingTimer: ReturnType<typeof setTimeout> | null = null

function clearOnlinePendingTimer() {
  if (onlinePendingTimer) {
    clearTimeout(onlinePendingTimer)
    onlinePendingTimer = null
  }
}

function syncDrawnCardPopupFromState(
  state: GameState | null,
): { card: GameCard; playerId: string } | null {
  if (!state || state.phase !== 'awaiting_card_reveal' || !state.pendingDrawnCard) {
    return null
  }
  return {
    card: state.pendingDrawnCard.card,
    playerId: state.pendingDrawnCard.playerId,
  }
}

async function leaveActiveRoomSafely() {
  const room = activeRoomInstance
  activeRoomInstance = null
  if (room) {
    try {
      await room.leave(true)
    } catch {
      // Ignore disconnect errors when switching or closing rooms
    }
  }
}

export const useGameStore = create<GameStoreState>((set, get) => {
  async function animateOutcome(
    prevGame: GameState,
    nextGame: GameState,
    events: GameEvent[],
    activeToken: number,
    explicitRollPower?: number,
    explicitRollSeed?: number,
  ) {
    const startSyncRevision = stateSyncRevision
    const isStale = () => get().sessionToken !== activeToken || stateSyncRevision !== startSyncRevision
    const abortIfStale = (): boolean => {
      if (!isStale()) return false
      clearOnlinePendingTimer()
      if (get().sessionToken === activeToken && (get().isAnimating || get().onlinePendingAction)) {
        set({ isAnimating: false, isRollingDice: false, onlinePendingAction: false })
      }
      return true
    }

    const hasRoll = events.some((e) => e.type === 'DICE_ROLLED')
    const moveEvents = events.filter((e) => e.type === 'TOKEN_MOVED')
    const jailedEvent = events.find((e) => e.type === 'SENT_TO_JAIL')
    const airportFlightEv = events.find(
      (e): e is Extract<GameEvent, { type: 'AIRPORT_TELEPORTED' }> =>
        e.type === 'AIRPORT_TELEPORTED',
    )

    if (hasRoll) {
      const diceEvent = events.find((e) => e.type === 'DICE_ROLLED')
      const actor = prevGame.players.find((p) => p.id === diceEvent?.playerId)
      const rollPower = Math.max(
        0.2,
        Math.min(1, explicitRollPower ?? (actor?.isBot ? 0.5 : 0.38)),
      )
      const nextNonce = get().rollNonce + 1
      const simSeed = explicitRollSeed ?? nextNonce
      const targetDice: [number, number] = diceEvent ? diceEvent.dice : get().displayDice

      await ensureRapierReady()
      if (abortIfStale()) return
      const sim = simulateRapierDiceRoll(targetDice, rollPower, simSeed)

      soundFX.playDiceRoll()
      set({
        isAnimating: true,
        isRollingDice: true,
        rollNonce: nextNonce,
        lastRollPower: rollPower,
        activeDiceSim: sim,
        drawnCardPopup: null,
        selectedTileId: null,
        pathTrailTileIds: [],
        displayDice: targetDice,
      })

      const speed = get().animationSpeed
      const rollMs = Math.round((sim ? sim.durationMs + 140 : 620 + rollPower * 700) / speed)
      if (sim) {
        for (const imp of sim.impactTimesMs.slice(0, 8)) {
          setTimeout(() => {
            if (!isStale() && get().isRollingDice) {
              soundFX.playDiceImpact(imp.intensity)
            }
          }, Math.round(imp.timeMs / speed))
        }
      }

      await sleep(rollMs)
      if (abortIfStale()) return

      set({ isRollingDice: false })
      if (diceEvent?.isDouble) {
        soundFX.playDouble()
      }
    } else if (moveEvents.length > 0 || jailedEvent) {
      set({
        isAnimating: true,
        selectedTileId: null,
        pathTrailTileIds: [],
      })
    }

    const boardSize = getBoardSize(nextGame.config)
    const { jailTileId } = getCornerTileIds(nextGame.config)

    if (airportFlightEv && !hasRoll) {
      const slotIndex = Math.max(
        0,
        nextGame.players.findIndex((p) => p.id === airportFlightEv.playerId),
      )
      const speed = get().animationSpeed
      const speedScale = speed >= 2 ? 0.65 : 1
      const durationMs = Math.round(13800 * speedScale)
      const startedAt = performance.now()
      set({
        isAnimating: true,
        selectedTileId: null,
        pathTrailTileIds: [],
        activeTokenMove: null,
        activeAirportFlight: {
          playerId: airportFlightEv.playerId,
          fromTileId: airportFlightEv.fromTileId,
          toTileId: airportFlightEv.toTileId,
          slotIndex,
          startedAt,
          durationMs,
        },
        visualPositions: {
          ...get().visualPositions,
          [airportFlightEv.playerId]: airportFlightEv.fromTileId,
        },
      })

      const scheduleFlightCallback = (frac: number, fn: () => void) => {
        setTimeout(() => {
          if (!isStale()) fn()
        }, Math.round(durationMs * frac))
      }

      scheduleFlightCallback(0.22, () => soundFX.playPlaneTouchdown())
      scheduleFlightCallback(0.37, () => soundFX.playPlaneFlight())
      scheduleFlightCallback(0.75, () => soundFX.playPlaneTouchdown())
      scheduleFlightCallback(0.77, () => {
        set((prev) => ({
          visualPositions: {
            ...prev.visualPositions,
            [airportFlightEv.playerId]: airportFlightEv.toTileId,
          },
        }))
      })

      await sleep(durationMs)
      if (abortIfStale()) return
      set({ activeAirportFlight: null })
    } else if (moveEvents.length > 0 || jailedEvent) {
      for (const moveEvent of moveEvents) {
        const count = Math.abs(moveEvent.steps)
        const baseStepMs = count > 12 ? 120 : 280
        const stepDelay = Math.round(baseStepMs / get().animationSpeed)
        const dir = moveEvent.steps >= 0 ? 1 : -1
        if (count > 0) {
          set({
            activeTokenMove: {
              playerId: moveEvent.playerId,
              from: moveEvent.from,
              steps: moveEvent.steps,
              stepMs: stepDelay,
              startedAt: performance.now(),
            },
          })
        }
        for (let step = 1; step <= count; step += 1) {
          if (abortIfStale()) return
          const intermediatePos =
            (((moveEvent.from + step * dir) % boardSize) + boardSize) % boardSize
          soundFX.playHop(step - 1)
          set((prev) => ({
            visualPositions: {
              ...prev.visualPositions,
              [moveEvent.playerId]: intermediatePos,
            },
            pathTrailTileIds: [...prev.pathTrailTileIds, intermediatePos],
          }))
          await sleep(stepDelay)
        }
      }

      if (abortIfStale()) return
      set({ activeTokenMove: null })

      if (jailedEvent) {
        await sleep(Math.round(320 / get().animationSpeed))
        if (abortIfStale()) return
        soundFX.playCoinLoss()
        set((prev) => ({
          visualPositions: {
            ...prev.visualPositions,
            [jailedEvent.playerId]: jailTileId,
          },
        }))
        await sleep(Math.round(260 / get().animationSpeed))
      }

      if (abortIfStale()) return
    }

    const rentPaidEv = events.find(
      (e): e is Extract<GameEvent, { type: 'RENT_PAID' }> => e.type === 'RENT_PAID',
    )
    const debtIncurredEv = events.find(
      (e): e is Extract<GameEvent, { type: 'DEBT_INCURRED' }> => e.type === 'DEBT_INCURRED',
    )
    const mode = get().playMode
    const localId = get().localPlayerId
    const rentHouseLevel = rentPaidEv ? (nextGame.houses[rentPaidEv.tileId] ?? 0) : 0

    // Sound triggers for committed outcome events
    const builtEv = events.find(
      (e): e is Extract<GameEvent, { type: 'HOUSE_BUILT' }> => e.type === 'HOUSE_BUILT',
    )
    if (events.some((e) => e.type === 'GAME_WON')) {
      soundFX.playWin()
      if (get().playMode === 'local') {
        const updatedDominants = recordLocalMatchTitles(nextGame)
        for (const p of nextGame.players) {
          if (p.id in updatedDominants) {
            p.careerTitle = updatedDominants[p.id]
          }
        }
      }
    } else if (
      events.some(
        (e) => e.type === 'DUEL_RESOLVED' && !e.duel.isDraw && Boolean(e.duel.winnerId),
      )
    ) {
      soundFX.playDuelWin()
    } else if (events.some((e) => e.type === 'DUEL_PROPOSED' || e.type === 'DUEL_ACCEPTED')) {
      soundFX.playChatPop()
    } else if (events.some((e) => e.type === 'TRAP_TRIGGERED')) {
      soundFX.playHeavyRentLoss()
    } else if (
      events.some(
        (e) =>
          e.type === 'ORDER_DETERMINED' ||
          e.type === 'SKILLS_DRAFT_COMPLETED' ||
          e.type === 'ACTIVE_SKILL_USED' ||
          e.type === 'ANGEL_CARD_USED' ||
          e.type === 'RENT_BOOST_ACTIVATED' ||
          e.type === 'REVERSE_RENT_ACTIVATED' ||
          e.type === 'EXTRA_TURN_GRANTED' ||
          e.type === 'SUMMON_ALL_TRIGGERED' ||
          e.type === 'ROBIN_HOOD_TRIGGERED' ||
          e.type === 'SHIELD_BLOCKED_SABOTAGE' ||
          e.type === 'RENT_PHASE_ADVANCED' ||
          (e.type === 'RISK_CARD_RESOLVED' && e.delta > 0),
      )
    ) {
      soundFX.playDouble()
    } else if (builtEv) {
      soundFX.playBuildHouse(builtEv.level >= 5)
    } else if (events.some((e) => e.type === 'CARD_DRAWN')) {
      soundFX.playCardDraw()
    } else if (
      events.some(
        (e) =>
          e.type === 'AUCTION_BID' ||
          e.type === 'TRADE_PROPOSED' ||
          e.type === 'TRADE_COUNTERED' ||
          e.type === 'AMNESTY_PROPOSED' ||
          e.type === 'AMNESTY_COUNTERED' ||
          e.type === 'PROPERTY_TAKEN_OVER' ||
          e.type === 'PROPERTIES_SWAPPED' ||
          e.type === 'POSITIONS_SWAPPED' ||
          e.type === 'TRAP_PLACED',
      )
    ) {
      soundFX.playAuctionBid()
    } else if (
      events.some(
        (e) =>
          e.type === 'TRADE_REJECTED' ||
          e.type === 'AMNESTY_REJECTED' ||
          e.type === 'PROPERTY_FORCED_MORTGAGED' ||
          e.type === 'HOUSE_DEMOLISHED' ||
          e.type === 'GROUP_EMBARGOED' ||
          (e.type === 'RISK_CARD_RESOLVED' && e.delta < 0),
      )
    ) {
      soundFX.playUiDeny()
    } else if (
      events.some(
        (e) =>
          e.type === 'PROPERTY_BOUGHT' ||
          e.type === 'TRADE_COMPLETED' ||
          e.type === 'AMNESTY_ACCEPTED',
      )
    ) {
      soundFX.playBuyProperty()
    } else if (rentPaidEv) {
      const landlordPlayer = nextGame.players.find((p) => p.id === rentPaidEv.toPlayerId)
      const isLandlordSound =
        mode === 'online'
          ? rentPaidEv.toPlayerId === localId
          : Boolean(landlordPlayer && !landlordPlayer.isBot)
      if (isLandlordSound && rentPaidEv.amount > 0) {
        soundFX.playCashRegister()
      } else if (rentHouseLevel >= 5 || rentPaidEv.amount >= 150) {
        soundFX.playHeavyRentLoss()
      } else {
        soundFX.playCoinLoss()
      }
    } else if (
      events.some(
        (e) =>
          e.type === 'TAX_PAID' ||
          e.type === 'JAIL_BAIL_PAID' ||
          e.type === 'PROPERTY_UNMORTGAGED' ||
          e.type === 'DEBT_INCURRED',
      )
    ) {
      soundFX.playCoinLoss()
    } else if (
      events.some(
        (e) =>
          e.type === 'PASSED_GO' ||
          e.type === 'FREED_FROM_JAIL' ||
          e.type === 'HOUSE_SOLD' ||
          e.type === 'PROPERTY_MORTGAGED',
      )
    ) {
      soundFX.playCoinGain()
    } else {
      const adj = events.find((e) => e.type === 'CASH_ADJUSTED')
      if (adj) {
        if (adj.delta >= 0) soundFX.playCoinGain()
        else soundFX.playCoinLoss()
      }
    }

    const humanCardDrawn = events.find(
      (e): e is Extract<GameEvent, { type: 'CARD_DRAWN' }> => {
        if (e.type !== 'CARD_DRAWN') return false
        if (mode === 'online') {
          // Show drawn Chance / Community Chest card to everyone in the online room
          return true
        }
        const drawer = nextGame.players.find((p) => p.id === e.playerId)
        return Boolean(drawer && !drawer.isBot)
      },
    )

    const newPopups: CashPopup[] = []
    for (const nextP of nextGame.players) {
      const oldP = prevGame.players.find((p) => p.id === nextP.id)
      if (oldP && nextP.cash !== oldP.cash) {
        newPopups.push({
          id: ++popupCounter,
          playerId: nextP.id,
          delta: nextP.cash - oldP.cash,
        })
      }
    }

    const emoteMap = deriveEmotesFromEvents(events, nextGame)
    const nextEmotes: Record<string, PlayerEmote> = { ...get().playerEmotes }
    const createdEmoteIds: Record<string, number> = {}
    for (const [playerId, text] of Object.entries(emoteMap)) {
      const id = ++emoteCounter
      nextEmotes[playerId] = { id, text }
      createdEmoteIds[playerId] = id
    }

    const bannerData = pickBannerFromEvents(events, nextGame, mode, localId)
    const builtEvents = events.filter(
      (e): e is Extract<GameEvent, { type: 'HOUSE_BUILT' }> => e.type === 'HOUSE_BUILT',
    )
    const newFireworks: BuildFirework[] = builtEvents.map((ev) => ({
      id: ++popupCounter,
      tileId: ev.tileId,
      playerId: ev.playerId,
      level: ev.level,
      isHotel: ev.level >= 5,
    }))
    const rentTransfers: MoneyTransferFX[] = events
      .filter(
        (e): e is Extract<GameEvent, { type: 'RENT_PAID' }> =>
          e.type === 'RENT_PAID' && e.amount > 0 && e.fromPlayerId !== e.toPlayerId,
      )
      .map((ev) => ({
        id: ++popupCounter,
        from: { kind: 'player', playerId: ev.fromPlayerId },
        to: { kind: 'player', playerId: ev.toPlayerId },
        amount: ev.amount,
        isHeavy: (nextGame.houses[ev.tileId] ?? 0) >= 5 || ev.amount >= 200,
      }))
    const cashFlowTransfers: MoneyTransferFX[] = events
      .filter((e): e is Extract<GameEvent, { type: 'CASH_FLOW' }> => e.type === 'CASH_FLOW' && e.amount > 0)
      .map((ev) => ({
        id: ++popupCounter,
        from: ev.from,
        to: ev.to,
        amount: ev.amount,
        isHeavy: ev.amount >= 200,
      }))
    const newTransfers: MoneyTransferFX[] = [...rentTransfers, ...cashFlowTransfers]
    const nextRentImpact: RentImpact | null =
      rentPaidEv && rentPaidEv.amount > 0
        ? {
            id: ++popupCounter,
            tileId: rentPaidEv.tileId,
            fromPlayerId: rentPaidEv.fromPlayerId,
            toPlayerId: rentPaidEv.toPlayerId,
            amount: rentPaidEv.amount,
            houseLevel: rentHouseLevel,
            isHeavy: rentHouseLevel >= 5 || rentPaidEv.amount >= 200,
          }
        : debtIncurredEv && debtIncurredEv.creditorId
          ? {
              id: ++popupCounter,
              tileId: nextGame.pendingDebt?.tileId ?? 0,
              fromPlayerId: debtIncurredEv.playerId,
              toPlayerId: debtIncurredEv.creditorId,
              amount: debtIncurredEv.amount,
              houseLevel:
                nextGame.pendingDebt?.tileId !== null &&
                nextGame.pendingDebt?.tileId !== undefined
                  ? (nextGame.houses[nextGame.pendingDebt.tileId] ?? 0)
                  : 0,
              isHeavy: true,
            }
          : null

    const nextCurrentPlayer = nextGame.players[nextGame.currentPlayerIndex]
    const canKeepTradeModalOpen =
      !nextGame.pendingTrade &&
      !nextGame.pendingAmnesty &&
      (nextGame.phase === 'awaiting_roll' ||
        nextGame.phase === 'awaiting_end_turn' ||
        nextGame.phase === 'awaiting_debt_settlement') &&
      isPlayerControlledLocally(get().playMode, get().localPlayerId, nextCurrentPlayer)
    const canKeepAmnestyModalOpen =
      !nextGame.pendingTrade &&
      !nextGame.pendingAmnesty &&
      nextGame.phase === 'awaiting_debt_settlement' &&
      Boolean(nextGame.pendingDebt?.creditorId) &&
      isPlayerControlledLocally(get().playMode, get().localPlayerId, nextCurrentPlayer)

    if (abortIfStale()) return

    set((curr) => ({
      game: nextGame,
      visualPositions: buildVisualPositions(nextGame),
      activeTokenMove: null,
      activeAirportFlight: null,
      isAnimating: false,
      isRollingDice: false,
      onlinePendingAction: false,
      onlineTradeComposingPlayerId: null,
      hisokaCharge: null,
      tradeModalOpen: canKeepTradeModalOpen ? curr.tradeModalOpen : false,
      amnestyModalOpen: canKeepAmnestyModalOpen ? curr.amnestyModalOpen : false,
      duelComposerOpen:
        canKeepTradeModalOpen && !nextGame.pendingDuel && nextGame.phase === 'awaiting_end_turn'
          ? curr.duelComposerOpen
          : false,
      drawnCardPopup: humanCardDrawn
        ? { card: humanCardDrawn.card, playerId: humanCardDrawn.playerId }
        : nextGame.phase === 'awaiting_card_reveal'
          ? curr.drawnCardPopup
          : null,
      activeBanner: bannerData ? { id: ++bannerCounter, ...bannerData } : curr.activeBanner,
      cashPopups: newPopups.length > 0 ? [...curr.cashPopups, ...newPopups] : curr.cashPopups,
      rentImpact: nextRentImpact ?? curr.rentImpact,
      buildFireworks:
        newFireworks.length > 0 ? [...curr.buildFireworks, ...newFireworks] : curr.buildFireworks,
      moneyTransfers:
        newTransfers.length > 0 ? [...curr.moneyTransfers, ...newTransfers] : curr.moneyTransfers,
      playerEmotes: nextEmotes,
    }))

    if (newTransfers.length > 0) {
      for (const tx of newTransfers) {
        setTimeout(() => {
          set((curr) => ({
            moneyTransfers: curr.moneyTransfers.filter((item) => item.id !== tx.id),
          }))
        }, tx.amount >= 400 ? 8400 : tx.amount >= 150 ? 6300 : tx.amount > 40 ? 4400 : 3800)
      }
    }

    if (newFireworks.length > 0) {
      for (const fw of newFireworks) {
        setTimeout(() => {
          set((curr) => ({
            buildFireworks: curr.buildFireworks.filter((item) => item.id !== fw.id),
          }))
        }, fw.isHotel ? 4300 : 3100)
      }
    }

    if (nextRentImpact) {
      const impactId = nextRentImpact.id
      setTimeout(() => {
        set((curr) => (curr.rentImpact?.id === impactId ? { rentImpact: null } : curr))
      }, 2600)
    }

    if (get().pathTrailTileIds.length > 0) {
      setTimeout(() => {
        if (get().sessionToken === activeToken && !get().isAnimating) {
          set({ pathTrailTileIds: [] })
        }
      }, 450)
    }

    if (newPopups.length > 0) {
      const ids = new Set(newPopups.map((p) => p.id))
      setTimeout(() => {
        set((curr) => ({
          cashPopups: curr.cashPopups.filter((p) => !ids.has(p.id)),
        }))
      }, 1700)
    }

    if (Object.keys(createdEmoteIds).length > 0) {
      setTimeout(() => {
        set((curr) => {
          const updated = { ...curr.playerEmotes }
          for (const [pid, eid] of Object.entries(createdEmoteIds)) {
            if (updated[pid]?.id === eid) {
              delete updated[pid]
            }
          }
          return { playerEmotes: updated }
        })
      }, 2400)
    }
  }

  function bindRoomListeners(
    room: Room,
    playerName: string,
    resumeKey?: string,
    roomSessionToken?: number,
    isSpectator = false,
  ) {
    activeRoomInstance = room
    lastSyncedActionSeq = 0
    stateSyncRevision += 1
    if (!isSpectator) {
      saveReconnectInfo(room, playerName, resumeKey)
    }
    const activeToken = roomSessionToken ?? get().sessionToken

    room.onMessage<RoomWelcomePayload>('welcome', (payload) => {
      const spectating = Boolean(payload.isSpectator) || isSpectator
      set({
        onlineRoomId: payload.roomId,
        onlineSessionId: payload.sessionId,
        localPlayerId: spectating ? null : payload.playerId,
        isSpectating: spectating,
        onlineConnecting: false,
        onlineError: null,
      })
    })

    room.onMessage<RoomSnapshot>('room_snapshot', (snapshot) => {
      if (activeRoomInstance !== room || get().sessionToken !== activeToken) return
      const currBefore = get()
      const prevScreen = currBefore.screen
      const spectatingNow = Boolean(isSpectator || currBefore.isSpectating)

      const matchedSeat = snapshot.seats.find((s) => s.sessionId === currBefore.onlineSessionId)
      const isPending = snapshot.pendingClaimants.some(
        (c) => c.sessionId === currBefore.onlineSessionId,
      )
      const effectivePlayerId = spectatingNow
        ? null
        : matchedSeat
          ? matchedSeat.playerId
          : isPending
            ? ''
            : currBefore.localPlayerId
      const hasSeatedPlayer = Boolean(effectivePlayerId)
      const isPlayingNow =
        snapshot.status === 'playing' &&
        snapshot.game !== null &&
        (hasSeatedPlayer || spectatingNow)

      if (isPlayingNow && snapshot.game && !currBefore.bgmMuted) {
        soundFX.startBgm()
      }

      const incomingSeq = typeof snapshot.actionSeq === 'number' ? snapshot.actionSeq : 0
      const pauseNotice = snapshot.pausedByHost
        ? currBefore.sessionPausedNotice ?? {
            saveId: snapshot.saveId ?? '',
            reason: 'manual_host' as const,
            message: 'Sesi disimpan! Permainan dijeda agar bisa dilanjutkan lain hari.',
          }
        : null

      if (snapshot.pausedByHost) {
        clearSavedReconnectInfo(room.reconnectionToken)
      }

      const applyGameImmediately =
        !currBefore.isAnimating ||
        prevScreen === 'lobby' ||
        Boolean(snapshot.pausedByHost) ||
        incomingSeq > lastSyncedActionSeq ||
        !isPlayingNow

      if (applyGameImmediately) {
        lastSyncedActionSeq = Math.max(lastSyncedActionSeq, incomingSeq)
        stateSyncRevision += 1
        clearOnlinePendingTimer()
      }

      const serverSupportsTeamMode =
        typeof (snapshot.config as Partial<GameConfig> | undefined)?.teamMode === 'boolean'
      let staleServerTeamError: string | null = null
      if (pendingTeamModeServerCheck) {
        pendingTeamModeServerCheck = false
        if (!serverSupportsTeamMode) {
          staleServerTeamError =
            'Server multiplayer masih versi lama (belum mendukung Mode Team). Restart server backend (npm run server / npm run dev:all / docker compose server) lalu coba lagi.'
        }
      }

      set((curr) => {
        const nextOnlineConfig = normalizeGameConfig(snapshot.config ?? curr.onlineGameConfig)
        const normalizedGame = snapshot.game
          ? normalizeGameState(snapshot.game, nextOnlineConfig)
          : null
        const nextComposingId = snapshot.tradeComposingPlayerId ?? null
        const justStartedComposing =
          Boolean(nextComposingId) &&
          nextComposingId !== curr.onlineTradeComposingPlayerId &&
          nextComposingId !== effectivePlayerId

        let nextBanner = curr.activeBanner
        if (prevScreen === 'lobby' && isPlayingNow && normalizedGame) {
          nextBanner = spectatingNow
            ? {
                id: ++bannerCounter,
                title: 'MODE MENONTON (LIVE)',
                subtitle: `Menyaksikan room #${snapshot.roomId} • Putaran #${normalizedGame.turnNumber}`,
                tone: 'blue',
              }
            : {
                id: ++bannerCounter,
                title: snapshot.isResumedRoom ? 'SESI DILANJUTKAN!' : 'MATCH ONLINE DIMULAI!',
                subtitle: `${
                  normalizedGame.players[normalizedGame.currentPlayerIndex]?.name ?? 'Pemain'
                } giliran sekarang!`,
                tone: 'gold',
              }
        } else if (justStartedComposing && normalizedGame) {
          const composer = normalizedGame.players.find((p) => p.id === nextComposingId)
          if (composer) {
            soundFX.playChatPop()
            nextBanner = {
              id: ++bannerCounter,
              title: 'MENYUSUN TRADE...',
              subtitle: `${composer.name} sedang menyiapkan penawaran trade!`,
              tone: 'blue',
            }
          }
        }

        const shouldRevealRandomSkills =
          !spectatingNow &&
          prevScreen === 'lobby' &&
          isPlayingNow &&
          Boolean(normalizedGame) &&
          !snapshot.isResumedRoom &&
          normalizedGame!.turnNumber === 1 &&
          !normalizedGame!.lastDice &&
          Boolean(normalizedGame!.config.skillsEnabled) &&
          normalizedGame!.config.skillDraftMode === 'random'

        const baseMeta = {
          playMode: 'online' as const,
          screen: (isPlayingNow ? 'playing' : 'lobby') as ScreenMode,
          randomSkillRevealOpen: !isPlayingNow
            ? false
            : shouldRevealRandomSkills
              ? true
              : curr.randomSkillRevealOpen,
          onlineConnecting: false,
          onlineError: staleServerTeamError ?? curr.onlineError,
          onlineRoomId: snapshot.roomId,
          onlineRoomStatus: snapshot.status,
          onlineHostSessionId: snapshot.hostSessionId,
          localPlayerId: effectivePlayerId,
          isSpectating: spectatingNow,
          onlineSpectatorCount: snapshot.spectatorCount ?? 0,
          onlineMaxPlayers: snapshot.maxPlayers,
          onlineGameConfig: nextOnlineConfig,
          onlineTeamColors: snapshot.teamColors ?? curr.onlineTeamColors,
          onlineSeats: snapshot.seats,
          chatMessages: snapshot.chatMessages,
          onlineSaveId: snapshot.saveId ?? null,
          onlineIsResumedRoom: Boolean(snapshot.isResumedRoom),
          onlinePausedByHost: Boolean(snapshot.pausedByHost),
          onlineSavedSeatBindings: snapshot.savedSeatBindings ?? [],
          onlinePendingClaimants: snapshot.pendingClaimants ?? [],
          onlineTradeComposingPlayerId: nextComposingId,
          onlineVictoryGacha: snapshot.victoryGacha ?? curr.onlineVictoryGacha,
          sessionPausedNotice: pauseNotice ?? curr.sessionPausedNotice,
          activeBanner: nextBanner,
          afkDeadlineAt:
            !isPlayingNow || snapshot.pausedByHost
              ? null
              : typeof snapshot.turnRemainingMs === 'number'
                ? Date.now() + snapshot.turnRemainingMs
                : null,
          afkTurnPlayerId:
            !isPlayingNow || snapshot.pausedByHost ? null : (snapshot.afkTurnPlayerId ?? null),
        }

        if (!applyGameImmediately || !normalizedGame) {
          return baseMeta
        }

        return {
          ...baseMeta,
          isAnimating: false,
          isRollingDice: false,
          onlinePendingAction: false,
          activeDiceSim: null,
          activeTokenMove: null,
      activeAirportFlight: null,
          pathTrailTileIds: [],
          displayDice: normalizedGame.lastDice ?? curr.displayDice,
          drawnCardPopup: syncDrawnCardPopupFromState(normalizedGame),
          game: normalizedGame,
          visualPositions: buildVisualPositions(normalizedGame),
        }
      })

      // If an action animation was still playing for the same actionSeq, apply snapshot's authoritative
      // game JSON right after the animation completes so player/bot flags & logs stay 100% in sync.
      if (!applyGameImmediately && snapshot.game) {
        const snapshotConfig = normalizeGameConfig(snapshot.config ?? get().onlineGameConfig)
        const normalizedLater = normalizeGameState(snapshot.game, snapshotConfig)
        incomingQueuePromise = incomingQueuePromise.then(() => {
          if (activeRoomInstance !== room || get().sessionToken !== activeToken) return
          if (incomingSeq < lastSyncedActionSeq) return
          lastSyncedActionSeq = Math.max(lastSyncedActionSeq, incomingSeq)
          clearOnlinePendingTimer()
          set((curr) => ({
            game: normalizedLater,
            visualPositions: buildVisualPositions(normalizedLater),
            displayDice: normalizedLater.lastDice ?? curr.displayDice,
            drawnCardPopup: syncDrawnCardPopupFromState(normalizedLater),
            onlinePendingAction: false,
          }))
        })
      }
    })

    room.onMessage<RoomSessionPausedPayload>('session_paused', (payload) => {
      if (activeRoomInstance !== room || get().sessionToken !== activeToken) return
      clearSavedReconnectInfo(room.reconnectionToken)
      clearHandedOffRoomInfo()
      clearOnlinePendingTimer()
      stateSyncRevision += 1
      set({
        isAnimating: false,
        isRollingDice: false,
        onlinePendingAction: false,
        handoffModalOpen: false,
        handoffTokenInfo: null,
        onlinePausedByHost: true,
        sessionPausedNotice: payload,
        randomSkillRevealOpen: false,
        afkDeadlineAt: null,
        afkTurnPlayerId: null,
      })
    })

    room.onMessage<RoomHandoffTokenPayload>('handoff_token', (payload) => {
      if (activeRoomInstance !== room || get().sessionToken !== activeToken) return
      handoffRequestNonce += 1
      set({
        handoffTokenInfo: payload,
        handoffLoading: false,
        handoffError: null,
      })
    })

    room.onMessage<{ roomId?: string; message?: string }>('room_kicked', (payload) => {
      if (activeRoomInstance !== room || get().sessionToken !== activeToken) return
      clearSavedReconnectInfo(room.reconnectionToken)
      clearOnlinePendingTimer()
      stateSyncRevision += 1
      lastSyncedActionSeq = 0
      void leaveActiveRoomSafely()
      set((s) => ({
        screen: 'lobby',
        playMode: 'local',
        onlineConnecting: false,
        onlinePendingAction: false,
        onlineError: payload?.message ?? 'Kamu dikeluarkan oleh Host dari room.',
        onlineRoomId: null,
        onlineRoomStatus: null,
        onlineHostSessionId: null,
        onlineSessionId: null,
        localPlayerId: null,
        onlineSeats: [],
        onlineSaveId: null,
        onlineIsResumedRoom: false,
        onlinePausedByHost: false,
        onlineSavedSeatBindings: [],
        onlinePendingClaimants: [],
        onlineTradeComposingPlayerId: null,
        onlineVictoryGacha: null,
        isAnimating: false,
        isRollingDice: false,
        tradeModalOpen: false,
        amnestyModalOpen: false,
        handoffModalOpen: false,
        handoffTokenInfo: null,
        handoffLoading: false,
        drawnCardPopup: null,
        activeDiceSim: null,
        pathTrailTileIds: [],
        sessionToken: s.sessionToken + 1,
      }))
    })

    room.onMessage<RoomHandedOffPayload>('device_handed_off', (payload) => {
      if (activeRoomInstance !== room || get().sessionToken !== activeToken) return
      const curr = get()
      const seat = curr.onlineSeats.find((s) => s.playerId === payload.playerId)
      const player = curr.game.players.find((p) => p.id === payload.playerId)
      const playerName = seat?.name ?? player?.name ?? 'Pemain'
      const notice = {
        roomId: payload.roomId,
        playerId: payload.playerId,
        playerName,
        message: payload.message,
      }
      saveHandedOffRoomInfo(notice)
      clearSavedReconnectInfo(room.reconnectionToken)
      clearOnlinePendingTimer()
      stateSyncRevision += 1
      lastSyncedActionSeq = 0
      void leaveActiveRoomSafely()
      set((s) => ({
        screen: 'lobby',
        playMode: 'local',
        onlineConnecting: false,
        onlinePendingAction: false,
        onlineError: null,
        onlineRoomId: null,
        onlineRoomStatus: null,
        onlineHostSessionId: null,
        onlineSessionId: null,
        localPlayerId: null,
        onlineSeats: [],
        onlineSaveId: null,
        onlineIsResumedRoom: false,
        onlinePausedByHost: false,
        onlineSavedSeatBindings: [],
        onlinePendingClaimants: [],
        onlineTradeComposingPlayerId: null,
        onlineVictoryGacha: null,
        isAnimating: false,
        isRollingDice: false,
        tradeModalOpen: false,
        amnestyModalOpen: false,
        handoffModalOpen: false,
        handoffTokenInfo: null,
        handoffLoading: false,
        drawnCardPopup: null,
        activeDiceSim: null,
        pathTrailTileIds: [],
        deviceHandedOffNotice: notice,
        sessionToken: s.sessionToken + 1,
      }))
    })

    room.onMessage<RoomActionResultPayload>('action_result', (payload) => {
      if (activeRoomInstance !== room || get().sessionToken !== activeToken) return
      clearOnlinePendingTimer()
      const syncedDeadlineAt =
        typeof payload.turnRemainingMs === 'number' ? Date.now() + payload.turnRemainingMs : null
      const syncedAfkPlayerId = payload.afkTurnPlayerId ?? null
      if (get().onlineTradeComposingPlayerId !== null) {
        set({ onlineTradeComposingPlayerId: null })
      }
      incomingQueuePromise = incomingQueuePromise.then(async () => {
        if (
          activeRoomInstance !== room ||
          get().sessionToken !== activeToken ||
          get().playMode !== 'online'
        ) {
          return
        }
        if (payload.seq <= lastSyncedActionSeq) {
          if (get().onlinePendingAction) {
            set({ onlinePendingAction: false })
          }
          return
        }
        lastSyncedActionSeq = payload.seq
        const prevGame = get().game
        const normalizedNext = normalizeGameState(payload.state, get().onlineGameConfig)
        await animateOutcome(
          prevGame,
          normalizedNext,
          payload.events,
          activeToken,
          payload.rollPower,
          payload.seq,
        )
        if (activeRoomInstance !== room || get().sessionToken !== activeToken) return
        set({
          afkDeadlineAt: syncedDeadlineAt,
          afkTurnPlayerId: syncedAfkPlayerId,
        })
        if (normalizedNext.phase === 'game_over') {
          void get().restoreAccountSession()
        }
      })
    })

    room.onMessage<{ turnRemainingMs?: number | null; afkTurnPlayerId?: string | null }>(
      'afk_timer_sync',
      (payload) => {
        if (activeRoomInstance !== room || get().sessionToken !== activeToken) return
        set({
          afkDeadlineAt:
            typeof payload?.turnRemainingMs === 'number'
              ? Date.now() + payload.turnRemainingMs
              : null,
          afkTurnPlayerId: payload?.afkTurnPlayerId ?? null,
        })
      },
    )

    room.onMessage<VictoryGachaState>('victory_gacha_update', (payload) => {
      if (activeRoomInstance !== room || get().sessionToken !== activeToken) return
      set({ onlineVictoryGacha: payload })
      if (payload.status === 'revealed' && payload.unlockedDiceId) {
        soundFX.playDouble()
      }
      // Refresh account profile so updated career title & win stats show immediately
      void get().restoreAccountSession()
    })

    room.onMessage<{ playerId: string | null }>('trade_composing', (payload) => {
      const nextComposingId = payload?.playerId ?? null
      set((curr) => {
        const justStartedComposing =
          Boolean(nextComposingId) &&
          nextComposingId !== curr.onlineTradeComposingPlayerId &&
          nextComposingId !== curr.localPlayerId

        let nextBanner = curr.activeBanner
        if (justStartedComposing) {
          const composer = curr.game.players.find((p) => p.id === nextComposingId)
          if (composer) {
            soundFX.playChatPop()
            nextBanner = {
              id: ++bannerCounter,
              title: 'MENYUSUN TRADE...',
              subtitle: `${composer.name} sedang menyiapkan penawaran trade!`,
              tone: 'blue',
            }
          }
        }

        return {
          onlineTradeComposingPlayerId: nextComposingId,
          activeBanner: nextBanner,
        }
      })
    })

    room.onMessage<{
      active: boolean
      playerId: string
      playerName: string
      power: number
      skinId?: 'hisoka' | 'magic_moon' | 'card' | 'killua'
    }>('hisoka_charge', (payload) => {
      if (!payload?.active) {
        set({ hisokaCharge: null })
        return
      }
      const skinId: 'hisoka' | 'magic_moon' | 'card' | 'killua' =
        payload.skinId === 'magic_moon'
          ? 'magic_moon'
          : payload.skinId === 'card'
            ? 'card'
            : payload.skinId === 'killua'
              ? 'killua'
              : 'hisoka'
      set({
        hisokaCharge: {
          active: true,
          playerId: payload.playerId,
          playerName: payload.playerName,
          power: Math.max(0, Math.min(1, Number(payload.power ?? 0.15))),
          skinId,
        },
      })
    })

    room.onMessage<ChatMessage>('chat_message', (msg) => {
      if (isSpectator || get().isSpectating) return
      const toastId = ++emoteCounter
      const myPlayerId = get().localPlayerId
      const isMentionedMe = Boolean(
        myPlayerId &&
          msg.playerId !== myPlayerId &&
          msg.mentionedPlayerIds?.includes(myPlayerId),
      )

      set((curr) => ({
        chatMessages: [...curr.chatMessages.slice(-49), msg],
        liveChatToasts: [...curr.liveChatToasts.slice(-2), { id: toastId, msg }],
        mentionAlert: isMentionedMe ? { id: toastId, msg } : curr.mentionAlert,
      }))

      if (isMentionedMe) {
        soundFX.playMentionPing()
      } else if (msg.emote) {
        soundFX.playTaunt()
      } else if (msg.text) {
        soundFX.playChatPop()
      }

      if (isMentionedMe) {
        setTimeout(() => {
          set((curr) => (curr.mentionAlert?.id === toastId ? { mentionAlert: null } : curr))
        }, 6500)
      }

      setTimeout(() => {
        set((curr) => ({
          liveChatToasts: curr.liveChatToasts.filter((t) => t.id !== toastId),
        }))
      }, 4200)

      if (msg.emote || msg.text) {
        const eid = ++emoteCounter
        const caption = msg.text ? msg.text.slice(0, 26) : undefined
        set((curr) => ({
          playerEmotes: {
            ...curr.playerEmotes,
            [msg.playerId]: { id: eid, text: msg.emote || '💬', caption },
          },
        }))
        setTimeout(() => {
          set((curr) => {
            if (curr.playerEmotes[msg.playerId]?.id !== eid) return curr
            const next = { ...curr.playerEmotes }
            delete next[msg.playerId]
            return { playerEmotes: next }
          })
        }, 3500)
      }
    })

    room.onLeave((code) => {
      if (activeRoomInstance !== room) return
      activeRoomInstance = null
      if (get().sessionPausedNotice) {
        return
      }
      clearOnlinePendingTimer()
      if (code === 4000 || isSpectator || get().isSpectating) {
        if (!isSpectator) {
          clearSavedReconnectInfo(room.reconnectionToken)
        }
        stateSyncRevision += 1
        const wasSpectator = isSpectator || get().isSpectating
        set((s) => ({
          screen: 'lobby',
          playMode: 'local',
          onlineConnecting: false,
          onlinePendingAction: false,
          onlineRoomId: null,
          onlineRoomStatus: null,
          onlineHostSessionId: null,
          onlineSessionId: null,
          localPlayerId: null,
          isSpectating: false,
          onlineSpectatorCount: 0,
          onlineSeats: [],
          onlineSaveId: null,
          onlineIsResumedRoom: false,
          onlinePausedByHost: false,
          onlineSavedSeatBindings: [],
          onlinePendingClaimants: [],
          onlineTradeComposingPlayerId: null,
          isAnimating: false,
          isRollingDice: false,
          tradeModalOpen: false,
          amnestyModalOpen: false,
          drawnCardPopup: null,
          activeDiceSim: null,
          pathTrailTileIds: [],
          onlineError: wasSpectator
            ? 'Pertandingan yang ditonton telah berakhir atau terputus.'
            : 'Koneksi room diputus (akun masuk di tab/perangkat lain atau sesi telah dilanjutkan).',
          sessionToken: s.sessionToken + 1,
        }))
      } else {
        const saved = getSavedReconnectInfo()
        stateSyncRevision += 1
        set({
          isAnimating: false,
          isRollingDice: false,
          onlinePendingAction: false,
          onlineError: 'Koneksi ke server terputus. Mencoba menyambung ulang...',
        })
        if (saved && get().playMode === 'online') {
          setTimeout(() => {
            if (!activeRoomInstance && get().playMode === 'online' && !get().onlineConnecting) {
              void get().attemptReconnectOnline(saved)
            }
          }, 700)
        }
      }
    })

    room.send('request_sync')
  }

  return {
    screen: 'lobby',
    playMode: 'local',
    game: initialGame,
    visualPositions: buildVisualPositions(initialGame),
    activeTokenMove: null,
    activeAirportFlight: null,
    isAnimating: false,
    isRollingDice: false,
    rollNonce: 0,
    lastRollPower: 0.45,
    activeDiceSim: null,
    displayDice: [3, 4],
    animationSpeed: 1,
    graphicsQuality: loadInitialGraphicsQuality(),
    batterySaver: loadInitialBatterySaver(),
    cameraMode: 'free',
    cameraResetNonce: 0,
    soundMuted: false,
    bgmMuted: false,
    settingsModalOpen: false,
    manualBookOpen: false,
    selectedTileId: null,
    hoveredTileId: null,
    tileSearchOpen: false,
    tileSearchQuery: '',
    tileSearchFilter: 'all',
    walletPlayerId: null,
    tradeModalOpen: false,
    amnestyModalOpen: false,
    duelComposerOpen: false,
    drawnCardPopup: null,
    randomSkillRevealOpen: false,
    pathTrailTileIds: [],
    activeBanner: null,
    cashPopups: [],
    rentImpact: null,
    buildFireworks: [],
    moneyTransfers: [],
    playerEmotes: {},
    sessionToken: 1,
    afkDeadlineAt: null,
    afkTurnPlayerId: null,

    onlineConnecting: false,
    onlinePendingAction: false,
    onlineError: null,
    onlineRoomId: null,
    onlineRoomStatus: null,
    onlineHostSessionId: null,
    onlineSessionId: null,
    localPlayerId: null,
    isSpectating: false,
    onlineSpectatorCount: 0,
    liveRooms: [],
    liveRoomsLoading: false,
    onlineSeats: [],
    onlineMaxPlayers: 4,
    onlineGameConfig: { ...DEFAULT_GAME_CONFIG },
    onlineTeamColors: { ...DEFAULT_TEAM_COLORS },
    chatMessages: [],
    liveChatToasts: [],
    mentionAlert: null,
    onlineSaveId: null,
    onlineIsResumedRoom: false,
    onlinePausedByHost: false,
    onlineSavedSeatBindings: [],
    onlinePendingClaimants: [],
    savedSessions: [],
    savedSessionsLoading: false,
    sessionPausedNotice: null,
    onlineTradeComposingPlayerId: null,
    handoffModalOpen: false,
    handoffTokenInfo: null,
    handoffLoading: false,
    handoffError: null,
    deviceHandedOffNotice: null,
    onlineVictoryGacha: null,

    accountProfile: null,
    accountAuthToken: getStoredAccountSession()?.authToken ?? null,
    accountLoading: false,
    accountError: null,
    diceCollectionOpen: false,
    leaderboardOpen: false,
    leaderboardEntries: [],
    leaderboardLoading: false,

    friendsOpen: false,
    friendsLoading: false,
    friendsError: null,
    friendsList: [],
    incomingFriendRequests: [],
    outgoingFriendRequests: [],
    incomingRoomInvites: [],
    friendAcceptedNotice: null,

    startGame: (setups, config) => {
      void leaveActiveRoomSafely()
      clearSavedReconnectInfo()
      clearHandedOffRoomInfo()
      clearOnlinePendingTimer()
      localDispatchInFlight = false
      lastSyncedActionSeq = 0
      stateSyncRevision += 1
      const accountProfile = get().accountProfile
      const enrichedSetups = setups.map((s) => {
        if (s.careerTitle) return s
        if (
          !s.isBot &&
          accountProfile &&
          s.name.trim().toLowerCase() === accountProfile.username.toLowerCase() &&
          accountProfile.dominantTitle
        ) {
          return { ...s, careerTitle: accountProfile.dominantTitle }
        }
        const localRec = getLocalTitleHistoryEntry(s.name)
        return localRec.dominantTitle ? { ...s, careerTitle: localRec.dominantTitle } : s
      })
      const nextGame = createInitialGameState(enrichedSetups, { config })
      if (!get().bgmMuted) {
        soundFX.startBgm()
      }
      set((state) => ({
        screen: 'playing',
        playMode: 'local',
        onlinePendingAction: false,
        onlineRoomId: null,
        onlineRoomStatus: null,
        onlineHostSessionId: null,
        onlineSessionId: null,
        localPlayerId: null,
        onlineSeats: [],
        chatMessages: [],
        liveChatToasts: [],
        mentionAlert: null,
        handoffModalOpen: false,
        handoffTokenInfo: null,
        handoffLoading: false,
        deviceHandedOffNotice: null,
        game: nextGame,
        visualPositions: buildVisualPositions(nextGame),
        activeTokenMove: null,
      activeAirportFlight: null,
        isAnimating: false,
        isRollingDice: false,
        displayDice: [1, 1],
        selectedTileId: null,
        hoveredTileId: null,
        tileSearchOpen: false,
        tileSearchQuery: '',
        tileSearchFilter: 'all',
        walletPlayerId: null,
        tradeModalOpen: false,
        amnestyModalOpen: false,
        drawnCardPopup: null,
        randomSkillRevealOpen: Boolean(
          nextGame.config.skillsEnabled && nextGame.config.skillDraftMode === 'random',
        ),
        activeDiceSim: null,
        pathTrailTileIds: [],
        cashPopups: [],
        rentImpact: null,
        buildFireworks: [],
        moneyTransfers: [],
        playerEmotes: {},
        afkDeadlineAt: null,
        afkTurnPlayerId: null,
        activeBanner: {
          id: ++bannerCounter,
          title: 'PERTANDINGAN DIMULAI!',
          subtitle: `${nextGame.players[0].name} jalan duluan!`,
          tone: 'gold',
        },
        sessionToken: state.sessionToken + 1,
      }))
    },

    returnToLobby: () => {
      void leaveActiveRoomSafely()
      clearSavedReconnectInfo()
      clearOnlinePendingTimer()
      localDispatchInFlight = false
      pendingTeamModeServerCheck = false
      lastSyncedActionSeq = 0
      stateSyncRevision += 1
      set((state) => ({
        screen: 'lobby',
        playMode: 'local',
        onlinePendingAction: false,
        onlineRoomId: null,
        onlineRoomStatus: null,
        onlineHostSessionId: null,
        onlineSessionId: null,
        localPlayerId: null,
        onlineSeats: [],
        chatMessages: [],
        isAnimating: false,
        isRollingDice: false,
        activeBanner: null,
        selectedTileId: null,
        hoveredTileId: null,
        tileSearchOpen: false,
        tileSearchQuery: '',
        tileSearchFilter: 'all',
        walletPlayerId: null,
        tradeModalOpen: false,
        amnestyModalOpen: false,
        drawnCardPopup: null,
        randomSkillRevealOpen: false,
        activeDiceSim: null,
        pathTrailTileIds: [],
        cashPopups: [],
        rentImpact: null,
        buildFireworks: [],
        moneyTransfers: [],
        playerEmotes: {},
        afkDeadlineAt: null,
        afkTurnPlayerId: null,
        sessionToken: state.sessionToken + 1,
      }))
    },

    dispatchAction: async (action, options) => {
      const state = get()
      if (state.isAnimating || state.onlinePendingAction || localDispatchInFlight) return

      if (state.playMode === 'online') {
        if (state.isSpectating || state.onlinePausedByHost || !activeRoomInstance) return
        const sentToken = state.sessionToken
        clearOnlinePendingTimer()
        set({ onlinePendingAction: true })
        onlinePendingTimer = setTimeout(() => {
          onlinePendingTimer = null
          if (get().sessionToken === sentToken && get().onlinePendingAction && !get().isAnimating) {
            set({ onlinePendingAction: false })
          }
        }, 2500)
        activeRoomInstance.send('game_action', {
          action,
          rollPower: options?.rollPower,
          expectedSeq: lastSyncedActionSeq,
        })
        return
      }

      const prevGame = state.game
      const result = gameReducer(prevGame, action)
      if (result.state === prevGame && result.events.length === 0) return

      localDispatchInFlight = true
      try {
        await animateOutcome(
          prevGame,
          result.state,
          result.events,
          state.sessionToken,
          options?.rollPower,
        )
      } finally {
        localDispatchInFlight = false
      }
    },

    createAndJoinOnlineRoom: async (options) => {
      if (await refreshIfOutdatedBuild()) return
      await leaveActiveRoomSafely()
      clearOnlinePendingTimer()
      localDispatchInFlight = false
      pendingTeamModeServerCheck = Boolean(options.config?.teamMode)
      stateSyncRevision += 1
      lastSyncedActionSeq = 0
      set({
        onlineConnecting: true,
        onlinePendingAction: false,
        onlineError: null,
        isAnimating: false,
        isRollingDice: false,
        tradeModalOpen: false,
        amnestyModalOpen: false,
        drawnCardPopup: null,
        activeDiceSim: null,
        pathTrailTileIds: [],
      })
      try {
        const { room, resumeKey } = await createOnlineRoom(options)
        const nextToken = get().sessionToken + 1
        set({
          playMode: 'online',
          onlineSessionId: room.sessionId,
          onlineRoomId: room.roomId,
          onlineRoomStatus: 'waiting',
          sessionToken: nextToken,
        })
        bindRoomListeners(room, options.name ?? 'Host', resumeKey, nextToken)
      } catch (err) {
        set({
          onlineConnecting: false,
          onlineError:
            err instanceof Error
              ? err.message
              : 'Gagal terhubung ke server Colyseus (pastikan npm run server aktif).',
        })
      }
    },

    joinOnlineRoomByCode: async (roomCode, options) => {
      if (await refreshIfOutdatedBuild()) return
      await leaveActiveRoomSafely()
      clearOnlinePendingTimer()
      localDispatchInFlight = false
      pendingTeamModeServerCheck = false
      stateSyncRevision += 1
      lastSyncedActionSeq = 0
      set({
        onlineConnecting: true,
        onlinePendingAction: false,
        onlineError: null,
        isAnimating: false,
        isRollingDice: false,
        tradeModalOpen: false,
        amnestyModalOpen: false,
        drawnCardPopup: null,
        activeDiceSim: null,
        pathTrailTileIds: [],
      })
      try {
        const { room, resumeKey } = await joinOnlineRoom(roomCode, options)
        const nextToken = get().sessionToken + 1
        set({
          playMode: 'online',
          isSpectating: false,
          onlineSpectatorCount: 0,
          onlineSessionId: room.sessionId,
          onlineRoomId: room.roomId,
          sessionToken: nextToken,
        })
        bindRoomListeners(room, options.name ?? 'Pemain', resumeKey, nextToken, false)
      } catch (err) {
        set({
          onlineConnecting: false,
          onlineError:
            err instanceof Error
              ? `Gagal masuk room: ${err.message}`
              : 'Kode room tidak ditemukan atau penuh.',
        })
      }
    },

    refreshLiveRooms: async () => {
      set({ liveRoomsLoading: true })
      try {
        const rooms = await fetchLiveRoomsApi()
        set({ liveRooms: rooms, liveRoomsLoading: false })
      } catch {
        set({ liveRoomsLoading: false })
      }
    },

    spectateOnlineRoomByCode: async (roomCode) => {
      if (await refreshIfOutdatedBuild()) return
      await leaveActiveRoomSafely()
      clearOnlinePendingTimer()
      localDispatchInFlight = false
      pendingTeamModeServerCheck = false
      stateSyncRevision += 1
      lastSyncedActionSeq = 0
      set({
        onlineConnecting: true,
        onlinePendingAction: false,
        onlineError: null,
        isSpectating: true,
        onlineSpectatorCount: 0,
        isAnimating: false,
        isRollingDice: false,
        tradeModalOpen: false,
        amnestyModalOpen: false,
        drawnCardPopup: null,
        activeDiceSim: null,
        pathTrailTileIds: [],
      })
      try {
        const { room } = await spectateOnlineRoom(roomCode)
        const nextToken = get().sessionToken + 1
        set({
          playMode: 'online',
          isSpectating: true,
          localPlayerId: null,
          onlineSessionId: room.sessionId,
          onlineRoomId: room.roomId,
          sessionToken: nextToken,
        })
        bindRoomListeners(room, 'Penonton', undefined, nextToken, true)
      } catch (err) {
        set({
          onlineConnecting: false,
          isSpectating: false,
          onlineError:
            err instanceof Error
              ? `Gagal menonton room: ${err.message}`
              : 'Pertandingan tidak ditemukan atau sudah selesai.',
        })
      }
    },

    attemptReconnectOnline: async (tokenOrInfo) => {
      if (await refreshIfOutdatedBuild()) return
      await leaveActiveRoomSafely()
      clearOnlinePendingTimer()
      localDispatchInFlight = false
      pendingTeamModeServerCheck = false
      stateSyncRevision += 1
      lastSyncedActionSeq = 0
      set({
        onlineConnecting: true,
        onlinePendingAction: false,
        onlineError: null,
        isAnimating: false,
        isRollingDice: false,
        tradeModalOpen: false,
        amnestyModalOpen: false,
        drawnCardPopup: null,
        activeDiceSim: null,
        pathTrailTileIds: [],
      })
      try {
        const { room, playerName, resumeKey } = await reconnectOnlineRoom(tokenOrInfo)
        const nextToken = get().sessionToken + 1
        set({
          playMode: 'online',
          onlineSessionId: room.sessionId,
          onlineRoomId: room.roomId,
          sessionToken: nextToken,
        })
        bindRoomListeners(room, playerName, resumeKey, nextToken)
      } catch {
        clearSavedReconnectInfo()
        set({
          onlineConnecting: false,
          onlineError: 'Sesi reconnect sudah habis atau room sudah ditutup.',
        })
      }
    },

    leaveOnlineRoom: async () => {
      await leaveActiveRoomSafely()
      clearSavedReconnectInfo()
      clearHandedOffRoomInfo()
      clearOnlinePendingTimer()
      localDispatchInFlight = false
      lastSyncedActionSeq = 0
      stateSyncRevision += 1
      set((s) => ({
        screen: 'lobby',
        playMode: 'local',
        onlineConnecting: false,
        onlinePendingAction: false,
        onlineRoomId: null,
        onlineRoomStatus: null,
        onlineHostSessionId: null,
        onlineSessionId: null,
        localPlayerId: null,
        isSpectating: false,
        onlineSpectatorCount: 0,
        onlineSeats: [],
        chatMessages: [],
        liveChatToasts: [],
        mentionAlert: null,
        onlineSaveId: null,
        onlineIsResumedRoom: false,
        onlinePausedByHost: false,
        onlineSavedSeatBindings: [],
        onlinePendingClaimants: [],
        sessionPausedNotice: null,
        onlineTradeComposingPlayerId: null,
        onlineVictoryGacha: null,
        isAnimating: false,
        isRollingDice: false,
        tradeModalOpen: false,
        amnestyModalOpen: false,
        handoffModalOpen: false,
        handoffTokenInfo: null,
        handoffLoading: false,
        deviceHandedOffNotice: null,
        drawnCardPopup: null,
        activeDiceSim: null,
        pathTrailTileIds: [],
        sessionToken: s.sessionToken + 1,
      }))
    },

    triggerVictoryGachaSpin: () => {
      activeRoomInstance?.send('open_victory_gacha')
    },

    restoreAccountSession: async () => {
      const stored = getStoredAccountSession()
      if (!stored) {
        set({ accountProfile: null, accountAuthToken: null, savedSessions: [] })
        return
      }
      set({ accountLoading: true })
      try {
        const profile = await fetchSessionAccountApi(stored.authToken)
        if (!profile) {
          clearStoredAccountSession()
          set({
            accountProfile: null,
            accountAuthToken: null,
            accountLoading: false,
            savedSessions: [],
          })
          return
        }
        set({
          accountProfile: profile,
          accountAuthToken: stored.authToken,
          accountLoading: false,
        })
        void get().refreshSavedSessions()
      } catch {
        set({ accountLoading: false })
      }
    },

    registerAccountByUsername: async (username, password) => {
      set({ accountLoading: true, accountError: null })
      try {
        const res = await registerAccountApi(username, password)
        set({
          accountProfile: res.profile,
          accountAuthToken: res.authToken,
          accountLoading: false,
          accountError: null,
        })
        void get().refreshSavedSessions()
        return true
      } catch (err) {
        set({
          accountLoading: false,
          accountError: err instanceof Error ? err.message : 'Gagal mendaftar username.',
        })
        return false
      }
    },

    loginAccountByUsername: async (username, password) => {
      set({ accountLoading: true, accountError: null })
      try {
        const res = await loginAccountApi(username, password)
        set({
          accountProfile: res.profile,
          accountAuthToken: res.authToken,
          accountLoading: false,
          accountError: null,
        })
        void get().refreshSavedSessions()
        return true
      } catch (err) {
        set({
          accountLoading: false,
          accountError: err instanceof Error ? err.message : 'Gagal login username.',
        })
        return false
      }
    },

    updateAccountPassword: async (payload) => {
      const token = get().accountAuthToken ?? getStoredAccountSession()?.authToken
      if (!token) {
        set({ accountError: 'Login terlebih dahulu untuk mengatur password.' })
        return false
      }
      set({ accountLoading: true, accountError: null })
      try {
        const profile = await updateAccountPasswordApi(token, payload)
        set({
          accountProfile: profile,
          accountLoading: false,
          accountError: null,
        })
        return true
      } catch (err) {
        set({
          accountLoading: false,
          accountError: err instanceof Error ? err.message : 'Gagal memperbarui password.',
        })
        return false
      }
    },

    logoutAccountSession: async () => {
      const token = get().accountAuthToken ?? getStoredAccountSession()?.authToken
      if (token) {
        await logoutAccountApi(token)
      } else {
        clearStoredAccountSession()
      }
      set({
        accountProfile: null,
        accountAuthToken: null,
        accountError: null,
        savedSessions: [],
      })
    },

    deleteAccountSession: async (confirmUsername) => {
      const token = get().accountAuthToken ?? getStoredAccountSession()?.authToken
      if (!token) {
        set({ accountError: 'Login terlebih dahulu dengan akun yang ingin dihapus.' })
        return false
      }
      set({ accountLoading: true, accountError: null })
      try {
        await deleteAccountApi(token, confirmUsername)
        set({
          accountProfile: null,
          accountAuthToken: null,
          accountLoading: false,
          accountError: null,
          savedSessions: [],
        })
        void get().refreshLeaderboard()
        return true
      } catch (err) {
        set({
          accountLoading: false,
          accountError: err instanceof Error ? err.message : 'Gagal menghapus akun.',
        })
        return false
      }
    },

    clearAccountError: () => set({ accountError: null }),

    setDiceCollectionOpen: (open) => {
      set({ diceCollectionOpen: open })
      if (open) {
        void get().restoreAccountSession()
      }
    },

    setLeaderboardOpen: (open) => {
      set({ leaderboardOpen: open })
      if (open) {
        void get().refreshLeaderboard()
      }
    },

    refreshLeaderboard: async () => {
      set({ leaderboardLoading: true })
      try {
        const entries = await fetchLeaderboardApi(50)
        set({ leaderboardEntries: entries, leaderboardLoading: false })
      } catch {
        set({ leaderboardLoading: false })
      }
    },

    equipAccountDiceSkin: async (diceId) => {
      const token = get().accountAuthToken ?? getStoredAccountSession()?.authToken
      if (!token) {
        set({ accountError: 'Silakan login terlebih dahulu.' })
        return false
      }
      try {
        const updatedProfile = await equipDiceSkinApi(token, diceId)
        set({ accountProfile: updatedProfile, accountError: null })
        if (get().playMode === 'online' && get().onlineRoomStatus === 'waiting') {
          activeRoomInstance?.send('update_profile', { diceSkin: diceId })
        }
        return true
      } catch (err) {
        set({
          accountError: err instanceof Error ? err.message : 'Gagal memasang skin dadu.',
        })
        return false
      }
    },

    rollLobbyDiceGacha: async () => {
      const token = get().accountAuthToken ?? getStoredAccountSession()?.authToken
      if (!token) {
        set({ accountError: 'Silakan login terlebih dahulu.' })
        return null
      }
      try {
        const res = await rollDiceGachaApi(token)
        set({ accountProfile: res.profile, accountError: null })
        return res
      } catch (err) {
        set({
          accountError: err instanceof Error ? err.message : 'Gagal membuka gacha dadu.',
        })
        return null
      }
    },

    claimMilestoneDicePick: async (diceId) => {
      const token = get().accountAuthToken ?? getStoredAccountSession()?.authToken
      if (!token) {
        set({ accountError: 'Silakan login terlebih dahulu.' })
        return null
      }
      try {
        const profile = await claimMilestoneDiceApi(token, diceId)
        set({ accountProfile: profile, accountError: null })
        return profile
      } catch (err) {
        set({
          accountError: err instanceof Error ? err.message : 'Gagal menukarkan dadu pilihan.',
        })
        return null
      }
    },

    setFriendsOpen: (open) => {
      set({ friendsOpen: open, friendsError: null })
      if (open && get().accountProfile) {
        void get().refreshFriendsOverview()
      }
    },
    clearFriendsError: () => set({ friendsError: null }),

    refreshFriendsOverview: async () => {
      const token = get().accountAuthToken ?? getStoredAccountSession()?.authToken
      if (!token || !get().accountProfile) {
        set({
          friendsList: [],
          incomingFriendRequests: [],
          outgoingFriendRequests: [],
          incomingRoomInvites: [],
          friendsLoading: false,
        })
        return
      }
      set({ friendsLoading: true })
      try {
        const data = await fetchFriendsOverviewApi(token)
        set({
          friendsList: data.friends,
          incomingFriendRequests: data.incomingRequests,
          outgoingFriendRequests: data.outgoingRequests,
          incomingRoomInvites: data.roomInvites,
          friendsLoading: false,
        })
      } catch (err) {
        set({
          friendsLoading: false,
          friendsError: err instanceof Error ? err.message : 'Gagal memuat daftar teman.',
        })
      }
    },

    sendFriendRequest: async (username) => {
      const token = get().accountAuthToken ?? getStoredAccountSession()?.authToken
      if (!token) {
        set({ friendsError: 'Login terlebih dahulu untuk menambahkan teman.' })
        return false
      }
      set({ friendsError: null })
      try {
        const res = await sendFriendRequestApi(username, token)
        if (res.status === 'accepted') {
          set({ friendAcceptedNotice: `@${res.targetUsername} sekarang menjadi temanmu!` })
        }
        await get().refreshFriendsOverview()
        return true
      } catch (err) {
        set({
          friendsError: err instanceof Error ? err.message : 'Gagal mengirim permintaan teman.',
        })
        return false
      }
    },

    respondFriendRequest: async (username, accept) => {
      const token = get().accountAuthToken ?? getStoredAccountSession()?.authToken
      if (!token) return
      set({ friendsError: null })
      try {
        await respondFriendRequestApi(username, accept, token)
        await get().refreshFriendsOverview()
      } catch (err) {
        set({
          friendsError: err instanceof Error ? err.message : 'Gagal memproses permintaan teman.',
        })
      }
    },

    removeFriend: async (username) => {
      const token = get().accountAuthToken ?? getStoredAccountSession()?.authToken
      if (!token) return
      set({ friendsError: null })
      try {
        await removeFriendApi(username, token)
        await get().refreshFriendsOverview()
      } catch (err) {
        set({
          friendsError: err instanceof Error ? err.message : 'Gagal menghapus teman.',
        })
      }
    },

    sendRoomInvite: async (toUsername) => {
      const token = get().accountAuthToken ?? getStoredAccountSession()?.authToken
      const roomId = get().onlineRoomId
      if (!token || !roomId) {
        set({ friendsError: 'Masuk atau buat room online terlebih dahulu untuk mengundang teman.' })
        return false
      }
      set({ friendsError: null })
      try {
        await sendRoomInviteApi(
          {
            toUsername,
            roomId,
            boardPreset: get().onlineGameConfig?.boardPreset,
          },
          token,
        )
        return true
      } catch (err) {
        set({
          friendsError: err instanceof Error ? err.message : 'Gagal mengirim undangan room.',
        })
        return false
      }
    },

    acceptRoomInvite: async (invite) => {
      const token = get().accountAuthToken ?? getStoredAccountSession()?.authToken
      if (token) {
        void dismissRoomInviteApi(invite.id, token)
      }
      set((curr) => ({
        incomingRoomInvites: curr.incomingRoomInvites.filter((i) => i.id !== invite.id),
        friendsOpen: false,
      }))
      const profile = get().accountProfile
      await get().joinOnlineRoomByCode(invite.roomId, {
        name: profile?.username ?? 'Pemain',
        color: profile?.lastColor ?? undefined,
        token: profile?.lastToken ?? undefined,
        diceSkin: profile?.equippedDice,
      })
    },

    dismissRoomInvite: async (inviteId) => {
      const token = get().accountAuthToken ?? getStoredAccountSession()?.authToken
      if (token) {
        void dismissRoomInviteApi(inviteId, token)
      }
      set((curr) => ({
        incomingRoomInvites: curr.incomingRoomInvites.filter((i) => i.id !== inviteId),
      }))
    },

    dismissFriendAcceptedNotice: () => set({ friendAcceptedNotice: null }),

    updateOnlineProfile: (patch) => {
      activeRoomInstance?.send('update_profile', patch)
    },

    toggleOnlineBotSeat: (seatIndex) => {
      activeRoomInstance?.send('toggle_bot_seat', { seatIndex })
    },

    kickOnlinePlayer: (playerId) => {
      activeRoomInstance?.send('kick_player', { playerId })
    },

    setOnlineSeatTeam: (seatIndex, teamId) => {
      activeRoomInstance?.send('set_seat_team', { seatIndex, teamId })
    },

    setOnlineTeamColor: (teamId, color) => {
      activeRoomInstance?.send('set_team_color', { teamId, color })
    },

    setOnlineMaxPlayers: (maxPlayers) => {
      activeRoomInstance?.send('set_max_players', { maxPlayers })
    },

    setOnlineGameConfig: (patch) => {
      if (patch.teamMode === true) {
        pendingTeamModeServerCheck = true
      }
      activeRoomInstance?.send('set_game_config', patch)
    },

    startOnlineGame: () => {
      activeRoomInstance?.send('start_game')
    },

    sendChatMessage: (text, emote, mentionedPlayerIds) => {
      if (get().isSpectating) return
      activeRoomInstance?.send('chat', { text, emote, mentionedPlayerIds })
    },

    reportOnlineActivity: () => {
      const state = get()
      if (
        state.playMode !== 'online' ||
        state.screen !== 'playing' ||
        state.onlinePausedByHost ||
        !activeRoomInstance
      ) {
        return
      }
      const now = Date.now()
      if (now - lastActivitySentAt < 2000) return
      lastActivitySentAt = now
      activeRoomInstance.send('player_activity')
    },

    dismissChatToast: (id) =>
      set((curr) => ({
        liveChatToasts: curr.liveChatToasts.filter((t) => t.id !== id),
      })),
    dismissMentionAlert: () => set({ mentionAlert: null }),

    clearOnlineError: () => set({ onlineError: null }),

    refreshSavedSessions: async () => {
      if (!get().accountProfile && !getStoredAccountSession()?.authToken) {
        set({ savedSessions: [], savedSessionsLoading: false })
        return
      }
      set({ savedSessionsLoading: true })
      try {
        const saves = await fetchSavedSessions()
        set({ savedSessions: saves, savedSessionsLoading: false })
      } catch (err) {
        set({
          savedSessionsLoading: false,
          onlineError:
            err instanceof Error
              ? err.message
              : 'Gagal memuat sesi tersimpan dari server.',
        })
      }
    },

    importSavedSession: async (rawJson) => {
      try {
        const summary = await importSavedSessionFile(rawJson)
        const saves = await fetchSavedSessions()
        set({ savedSessions: saves, onlineError: null })
        return summary
      } catch (err) {
        set({
          onlineError: err instanceof Error ? err.message : 'File sesi tidak valid.',
        })
        return null
      }
    },

    deleteSavedSessionById: async (saveId) => {
      try {
        await deleteSavedSession(saveId)
        set((s) => ({
          savedSessions: s.savedSessions.filter((item) => item.saveId !== saveId),
        }))
      } catch (err) {
        set({
          onlineError: err instanceof Error ? err.message : 'Gagal menghapus sesi.',
        })
      }
    },

    createResumedOnlineRoom: async (saveId, profile) => {
      if (await refreshIfOutdatedBuild()) return
      await leaveActiveRoomSafely()
      clearOnlinePendingTimer()
      localDispatchInFlight = false
      pendingTeamModeServerCheck = false
      stateSyncRevision += 1
      lastSyncedActionSeq = 0
      set({
        onlineConnecting: true,
        onlinePendingAction: false,
        onlineError: null,
        sessionPausedNotice: null,
        isAnimating: false,
        isRollingDice: false,
        tradeModalOpen: false,
        amnestyModalOpen: false,
        drawnCardPopup: null,
        activeDiceSim: null,
        pathTrailTileIds: [],
      })
      try {
        const { room, resumeKey } = await createOnlineRoom({
          ...profile,
          resumeSaveId: saveId,
        })
        const nextToken = get().sessionToken + 1
        set({
          playMode: 'online',
          onlineSessionId: room.sessionId,
          onlineRoomId: room.roomId,
          onlineRoomStatus: 'waiting',
          sessionToken: nextToken,
        })
        bindRoomListeners(room, profile?.name ?? 'Host', resumeKey, nextToken)
      } catch (err) {
        set({
          onlineConnecting: false,
          onlineError:
            err instanceof Error ? err.message : 'Gagal membuka sesi tersimpan.',
        })
      }
    },

    claimSavedSeat: (playerId) => {
      activeRoomInstance?.send('claim_saved_seat', { playerId })
    },

    releaseSavedSeat: (playerId) => {
      activeRoomInstance?.send('release_saved_seat', { playerId })
    },

    resumeOnlineMatch: () => {
      activeRoomInstance?.send('resume_match')
    },

    pauseAndSaveOnlineGame: () => {
      activeRoomInstance?.send('pause_and_save')
    },

    dismissSessionPausedNotice: () => set({ sessionPausedNotice: null }),

    openHandoffQrModal: () => {
      const room = activeRoomInstance
      if (!room || get().playMode !== 'online' || !get().localPlayerId) return
      const reqId = ++handoffRequestNonce
      set({
        handoffModalOpen: true,
        handoffLoading: true,
        handoffError: null,
        handoffTokenInfo: null,
      })
      room.send('create_handoff_token')
      setTimeout(() => {
        if (
          handoffRequestNonce === reqId &&
          get().handoffModalOpen &&
          get().handoffLoading &&
          !get().handoffTokenInfo
        ) {
          set({
            handoffLoading: false,
            handoffError:
              'Server tidak merespons permintaan QR. Pastikan server backend terbaru aktif (restart npm run server / rebuild container).',
          })
        }
      }, 4500)
    },

    refreshHandoffQrToken: () => {
      const room = activeRoomInstance
      if (!room || get().playMode !== 'online' || !get().localPlayerId) return
      const reqId = ++handoffRequestNonce
      set({ handoffLoading: true, handoffError: null })
      room.send('create_handoff_token')
      setTimeout(() => {
        if (handoffRequestNonce === reqId && get().handoffModalOpen && get().handoffLoading) {
          set({
            handoffLoading: false,
            handoffError:
              'Server tidak merespons permintaan QR. Pastikan server backend terbaru aktif (restart npm run server / rebuild container).',
          })
        }
      }, 4500)
    },

    closeHandoffQrModal: () => set({ handoffModalOpen: false }),

    joinOnlineRoomByHandoff: async (roomId, handoffToken) => {
      clearHandedOffRoomInfo()
      set({ deviceHandedOffNotice: null })
      await get().joinOnlineRoomByCode(roomId, { handoffToken })
    },

    reclaimHandedOffSession: async (roomIdOverride) => {
      const targetRoomId =
        roomIdOverride ?? get().deviceHandedOffNotice?.roomId ?? getHandedOffRoomInfo()?.roomId
      if (!targetRoomId) return
      clearHandedOffRoomInfo()
      set({ deviceHandedOffNotice: null })
      await get().joinOnlineRoomByCode(targetRoomId, {})
    },

    dismissDeviceHandedOffNotice: () => {
      clearHandedOffRoomInfo()
      set({ deviceHandedOffNotice: null })
    },

  setAnimationSpeed: (speed) => set({ animationSpeed: speed }),
  setGraphicsQuality: (quality) => {
    try {
      window.localStorage.setItem(GRAPHICS_QUALITY_STORAGE_KEY, quality)
    } catch {
      // Ignore storage restrictions
    }
    set({ graphicsQuality: quality })
  },
  setBatterySaver: (enabled) => {
    try {
      window.localStorage.setItem(BATTERY_SAVER_STORAGE_KEY, enabled ? '1' : '0')
    } catch {
      // Ignore storage restrictions
    }
    set({ batterySaver: enabled })
  },
  setCameraMode: (mode) => set({ cameraMode: mode }),
  cycleCameraMode: () =>
    set((s) => {
      const order: CameraMode[] = ['free', 'tpp', 'action', 'iso']
      const next = order[(order.indexOf(s.cameraMode) + 1) % order.length]
      return { cameraMode: next }
    }),
  triggerCameraReset: () => set((s) => ({ cameraResetNonce: s.cameraResetNonce + 1 })),
  toggleSound: () =>
    set((s) => {
      const next = !s.soundMuted
      soundFX.setMuted(next)
      return { soundMuted: next }
    }),
  toggleBgm: () =>
    set((s) => {
      const next = !s.bgmMuted
      soundFX.setBgmMuted(next)
      return { bgmMuted: next }
    }),
  setSettingsModalOpen: (open) => set({ settingsModalOpen: open }),
  setManualBookOpen: (open) => set({ manualBookOpen: open }),
  setSelectedTileId: (tileId) => set({ selectedTileId: tileId }),
  setHoveredTileId: (tileId) => set({ hoveredTileId: tileId }),
  setTileSearchOpen: (open) =>
    set((s) => ({
      tileSearchOpen: open,
      tileSearchQuery: open ? s.tileSearchQuery : '',
      tileSearchFilter: open ? s.tileSearchFilter : 'all',
    })),
  setTileSearchQuery: (query) => set({ tileSearchQuery: query }),
  setTileSearchFilter: (filter) => set({ tileSearchFilter: filter }),
  setWalletPlayerId: (playerId) => set({ walletPlayerId: playerId }),
  setTradeModalOpen: (open) => {
    const state = get()
    const currentPlayer = state.game.players[state.game.currentPlayerIndex]
    const canCompose =
      !state.game.pendingTrade &&
      !state.game.pendingAmnesty &&
      (state.game.phase === 'awaiting_roll' ||
        state.game.phase === 'awaiting_end_turn' ||
        state.game.phase === 'awaiting_debt_settlement') &&
      isPlayerControlledLocally(state.playMode, state.localPlayerId, currentPlayer)

    const nextOpen = open && canCompose
    set({ tradeModalOpen: nextOpen })
    if (state.playMode === 'online' && activeRoomInstance) {
      activeRoomInstance.send('trade_composing', { composing: nextOpen })
    }
  },
  hisokaCharge: null,
  reportHisokaCharge: (active, power = 0) => {
    const state = get()
    const currentPlayer = state.game.players[state.game.currentPlayerIndex]
    if (!active) {
      if (state.hisokaCharge) set({ hisokaCharge: null })
      if (state.playMode === 'online' && activeRoomInstance) {
        activeRoomInstance.send('hisoka_charge', { active: false, power: 0 })
      }
      return
    }
    if (
      !currentPlayer ||
      (currentPlayer.diceSkin !== 'hisoka' &&
        currentPlayer.diceSkin !== 'magic_moon' &&
        currentPlayer.diceSkin !== 'card' &&
        currentPlayer.diceSkin !== 'killua')
    ) {
      return
    }
    const clampedPower = Math.max(0, Math.min(1, power))
    set({
      hisokaCharge: {
        active: true,
        playerId: currentPlayer.id,
        playerName: currentPlayer.name,
        power: clampedPower,
        skinId: currentPlayer.diceSkin,
      },
    })
    if (state.playMode === 'online' && activeRoomInstance) {
      activeRoomInstance.send('hisoka_charge', { active: true, power: clampedPower })
    }
  },
  setAmnestyModalOpen: (open) => {
    const state = get()
    const currentPlayer = state.game.players[state.game.currentPlayerIndex]
    const canCompose =
      !state.game.pendingTrade &&
      !state.game.pendingAmnesty &&
      state.game.phase === 'awaiting_debt_settlement' &&
      Boolean(state.game.pendingDebt?.creditorId) &&
      isPlayerControlledLocally(state.playMode, state.localPlayerId, currentPlayer)

    set({ amnestyModalOpen: open && canCompose })
  },
  setDuelComposerOpen: (open) => {
    const state = get()
    const currentPlayer = state.game.players[state.game.currentPlayerIndex]
    const canCompose =
      !state.game.pendingTrade &&
      !state.game.pendingAmnesty &&
      !state.game.pendingDuel &&
      !state.game.duelUsedThisTurn &&
      state.game.config.duelEnabled !== false &&
      state.game.phase === 'awaiting_end_turn' &&
      isPlayerControlledLocally(state.playMode, state.localPlayerId, currentPlayer)
    set({ duelComposerOpen: open && canCompose })
  },
  dismissDrawnCard: () => set({ drawnCardPopup: null }),
  dismissRandomSkillReveal: () => set({ randomSkillRevealOpen: false }),
  clearBanner: () => set({ activeBanner: null }),

  devSetCash: (playerId, cash) =>
    set((s) => ({
      game: {
        ...s.game,
        players: s.game.players.map((p) =>
          p.id === playerId ? { ...p, cash: Math.max(0, cash), bankrupt: false } : p,
        ),
      },
    })),

  devSetupTestDuel: () =>
    set((s) => {
      if (s.playMode !== 'local') return s
      const cur = s.game.players[s.game.currentPlayerIndex]
      if (!cur || cur.bankrupt) return s
      const opp = s.game.players.find((p) => p.id !== cur.id && !p.bankrupt)
      if (!opp) return s
      const { jailTileId } = getCornerTileIds(s.game.config)
      const duelTileId = cur.position === jailTileId ? 1 : cur.position
      const boardTiles = getBoardTiles(s.game.config)
      const propTiles = boardTiles.filter((t) => t.type === 'property')
      const curProp = propTiles.find((t) => s.game.owners[t.id] === cur.id) ?? propTiles[0]
      const oppProp =
        propTiles.find((t) => s.game.owners[t.id] === opp.id) ??
        propTiles.find((t) => t.id !== curProp?.id) ??
        propTiles[1]

      const nextOwners = { ...s.game.owners }
      const nextHouses = { ...s.game.houses }
      if (curProp) {
        nextOwners[curProp.id] = cur.id
        if ((nextHouses[curProp.id] ?? 0) < 1) nextHouses[curProp.id] = 1
      }
      if (oppProp) {
        nextOwners[oppProp.id] = opp.id
        if ((nextHouses[oppProp.id] ?? 0) < 1) nextHouses[oppProp.id] = 1
      }

      const nextPlayers = s.game.players.map((p) => {
        if (p.id === cur.id || p.id === opp.id) {
          return {
            ...p,
            position: duelTileId,
            inJail: false,
            laps: Math.max(1, p.laps),
            cash: Math.max(500, p.cash),
          }
        }
        return p
      })

      return {
        game: {
          ...s.game,
          config: { ...s.game.config, duelEnabled: true },
          phase: 'awaiting_end_turn',
          players: nextPlayers,
          owners: nextOwners,
          houses: nextHouses,
          pendingTrade: null,
          pendingAmnesty: null,
          pendingDuel: null,
          pendingCodingChallenge: null,
          duelUsedThisTurn: false,
        },
        visualPositions: {
          ...s.visualPositions,
          [cur.id]: duelTileId,
          [opp.id]: duelTileId,
        },
        duelComposerOpen: true,
      }
    }),

  devTriggerJailHack: () => {
    const s = get()
    if (s.playMode !== 'local') return
    const cur = s.game.players[s.game.currentPlayerIndex]
    if (!cur || cur.bankrupt) return
    const { jailTileId } = getCornerTileIds(s.game.config)
    set((prev) => ({
      game: {
        ...prev.game,
        config: { ...prev.game.config, codingEnabled: true },
        phase: 'awaiting_roll',
        jailHackTriedThisTurn: false,
        pendingCodingChallenge: null,
        pendingDuel: null,
        players: prev.game.players.map((p) =>
          p.id === cur.id ? { ...p, position: jailTileId, inJail: true, jailTurns: 1 } : p,
        ),
      },
      visualPositions: {
        ...prev.visualPositions,
        [cur.id]: jailTileId,
      },
    }))
    void get().dispatchAction({ type: 'START_JAIL_HACK', playerId: cur.id })
  },

  devTeleportToTile: (playerId, tileId, inJail) =>
    set((s) => {
      const boardSize = getBoardSize(s.game.config)
      const clamped = ((tileId % boardSize) + boardSize) % boardSize
      const nextPlayers = s.game.players.map((p) =>
        p.id === playerId
          ? {
              ...p,
              position: clamped,
              inJail: inJail !== undefined ? inJail : p.inJail,
              jailTurns: inJail ? 0 : p.jailTurns,
            }
          : p,
      )
      return {
        game: {
          ...s.game,
          players: nextPlayers,
        },
        visualPositions: {
          ...s.visualPositions,
          [playerId]: clamped,
        },
      }
    }),

  devRollToTile: async (tileId) => {
    const state = get()
    if (state.isAnimating || state.game.phase !== 'awaiting_roll') return
    const currentPlayer = state.game.players[state.game.currentPlayerIndex]
    if (!currentPlayer || currentPlayer.bankrupt) return

    const boardSize = getBoardSize(state.game.config)
    // If player is in jail or target is <2 or >12 steps away, stage 4 steps before target (non-double 1+3)
    const steps = (tileId - currentPlayer.position + boardSize) % boardSize
    let forcedDice: [number, number]

    if (!currentPlayer.inJail && steps >= 2 && steps <= 12) {
      const d1 = Math.min(6, Math.ceil(steps / 2))
      const d2 = steps - d1
      // Avoid accidental doubles if not needed by shifting 1 when possible
      forcedDice = d1 === d2 && d1 < 6 && d2 > 1 ? [d1 + 1, d2 - 1] : [d1, d2]
    } else {
      const stagedPos = (tileId - 4 + boardSize) % boardSize
      get().devTeleportToTile(currentPlayer.id, stagedPos, false)
      forcedDice = [1, 3]
    }

    await get().dispatchAction({
      type: 'ROLL_DICE',
      playerId: currentPlayer.id,
      forcedDice,
    })
  },

  devGrantColorGroup: (playerId, group) =>
    set((s) => {
      const nextOwners = { ...s.game.owners }
      for (const tile of getBoardTiles(s.game.config)) {
        if (tile.group === group) {
          nextOwners[tile.id] = playerId
        }
      }
      return {
        game: {
          ...s.game,
          owners: nextOwners,
        },
      }
    }),

  devSetPropertyLevel: (tileId, level, ownerId) =>
    set((s) => {
      const tile = getTileById(tileId, s.game.config)
      if (tile.type !== 'property' && tile.type !== 'commercial_hub') return s
      const maxLvl = tile.type === 'commercial_hub' ? 3 : 5
      const clamped = Math.max(0, Math.min(maxLvl, Math.round(level)))
      const fallbackOwner = ownerId ?? s.game.players[s.game.currentPlayerIndex]?.id
      const nextOwners = { ...s.game.owners }
      const nextHouses = { ...s.game.houses }

      if (clamped > 0 && !nextOwners[tileId] && fallbackOwner) {
        nextOwners[tileId] = fallbackOwner
      } else if (ownerId) {
        nextOwners[tileId] = ownerId
      }

      if (clamped === 0) {
        delete nextHouses[tileId]
      } else {
        nextHouses[tileId] = clamped
      }

      return {
        game: {
          ...s.game,
          owners: nextOwners,
          houses: nextHouses,
        },
      }
    }),

  devSetGroupLevel: (group, level, ownerId) =>
    set((s) => {
      const clamped = Math.max(0, Math.min(5, Math.round(level)))
      const fallbackOwner = ownerId ?? s.game.players[s.game.currentPlayerIndex]?.id
      const nextOwners = { ...s.game.owners }
      const nextHouses = { ...s.game.houses }

      for (const tile of getBoardTiles(s.game.config)) {
        if (tile.group === group) {
          if (clamped > 0 && fallbackOwner) {
            nextOwners[tile.id] = fallbackOwner
          }
          if (clamped === 0) {
            delete nextHouses[tile.id]
          } else {
            nextHouses[tile.id] = clamped
          }
        }
      }

      return {
        game: {
          ...s.game,
          owners: nextOwners,
          houses: nextHouses,
        },
      }
    }),

  devSetAllPropertiesLevel: (level) =>
    set((s) => {
      const clamped = Math.max(0, Math.min(5, Math.round(level)))
      const activePlayers = s.game.players.filter((p) => !p.bankrupt)
      const fallbackPlayers = activePlayers.length > 0 ? activePlayers : s.game.players
      const nextOwners = { ...s.game.owners }
      const nextHouses = { ...s.game.houses }
      const nextMortgaged = { ...s.game.mortgaged }
      const groupOrder: ColorGroup[] = [
        'brown',
        'teal',
        'lightBlue',
        'pink',
        'violet',
        'orange',
        'red',
        'yellow',
        'green',
        'amber',
        'darkBlue',
      ]

      for (const tile of getBoardTiles(s.game.config)) {
        if (tile.type !== 'property') continue
        if (clamped === 0) {
          delete nextHouses[tile.id]
          continue
        }
        const groupIdx = tile.group ? Math.max(0, groupOrder.indexOf(tile.group)) : 0
        const assignedOwner = fallbackPlayers[groupIdx % fallbackPlayers.length]?.id
        if (assignedOwner) {
          nextOwners[tile.id] = assignedOwner
        }
        delete nextMortgaged[tile.id]
        nextHouses[tile.id] = clamped
      }

      return {
        game: {
          ...s.game,
          owners: nextOwners,
          houses: nextHouses,
          mortgaged: nextMortgaged,
          logs: [
            clamped > 0
              ? `[DEV] Bangun level ${clamped} di seluruh 22 properti (8 komplek)!`
              : '[DEV] Reset semua bangunan rumah & hotel di papan.',
            ...s.game.logs,
          ].slice(0, 40),
        },
      }
    }),

  devSetPot: (amount) =>
    set((s) => ({
      game: {
        ...s.game,
        freeParkingPot: Math.max(0, Math.round(amount)),
        config: {
          ...s.game.config,
          freeParkingJackpot: true,
        },
      },
    })),

  devSimulateDebt: (mode) =>
    set((s) => {
      const currentPlayer = s.game.players[s.game.currentPlayerIndex]
      const creditor = s.game.players.find(
        (p) => !p.bankrupt && p.id !== currentPlayer?.id,
      )
      if (!currentPlayer || currentPlayer.bankrupt || !creditor) return s

      const isSurvivable = mode === 'survivable'
      const debtAmount = isSurvivable ? 180 : 320
      const startingCash = isSurvivable ? 40 : 30

      const nextOwners: Record<number, string> = {
        ...s.game.owners,
        5: currentPlayer.id,
        39: creditor.id,
      }
      const nextHouses = { ...s.game.houses }
      const nextMortgaged = { ...s.game.mortgaged }
      delete nextMortgaged[5]
      delete nextMortgaged[39]
      delete nextHouses[39]

      if (isSurvivable) {
        nextOwners[1] = currentPlayer.id
        nextOwners[3] = currentPlayer.id
        nextHouses[1] = 2
        nextHouses[3] = 2
        delete nextMortgaged[1]
        delete nextMortgaged[3]
      }

      const nextPlayers = s.game.players.map((p) => {
        if (p.id === currentPlayer.id) {
          return {
            ...p,
            cash: startingCash,
            position: 39,
            laps: Math.max(1, p.laps),
            inJail: false,
            jailTurns: 0,
          }
        }
        if (p.id === creditor.id) {
          return {
            ...p,
            cash: Math.max(p.cash, 600),
          }
        }
        return p
      })

      const reasonLabel = 'Sewa Marina Bay Sands (Simulasi Dev)'
      return {
        tradeModalOpen: false,
        amnestyModalOpen: false,
        walletPlayerId: null,
        selectedTileId: null,
        drawnCardPopup: null,
        game: {
          ...s.game,
          players: nextPlayers,
          owners: nextOwners,
          houses: nextHouses,
          mortgaged: nextMortgaged,
          phase: 'awaiting_debt_settlement',
          pendingPropertyTileId: null,
          auction: null,
          pendingTrade: null,
          pendingAmnesty: null,
          pendingDebt: {
            playerId: currentPlayer.id,
            amount: debtAmount,
            creditorId: creditor.id,
            reasonLabel,
            tileId: 39,
            taxTileId: null,
            nextPhaseAfter: 'awaiting_end_turn',
          },
          logs: [
            `[DEV] Simulasi tagihan $${debtAmount} ke ${creditor.name} untuk ${currentPlayer.name}.`,
            ...s.game.logs,
          ].slice(0, 40),
        },
        visualPositions: {
          ...s.visualPositions,
          [currentPlayer.id]: 39,
        },
      }
    }),

  devSetTurnNumber: (roundNumber, bumpMinLap = false) =>
    set((s) => {
      const pace = s.game.config.rentPhasePace ?? 'medium'
      const currRound = getBoardRoundFromPlayers(s.game.players)
      const targetRound = bumpMinLap ? currRound + 1 : Math.max(1, Math.round(roundNumber))
      const targetMinLaps = Math.max(0, targetRound - 1)
      const prevPhase = s.game.rentPhase ?? getRentPhaseFromRound(currRound, pace)
      const nextPlayers = s.game.players.map((p) => {
        if (p.bankrupt) return p
        if (bumpMinLap) return { ...p, laps: p.laps + 1 }
        return { ...p, laps: targetMinLaps }
      })
      const nextRound = getBoardRoundFromPlayers(nextPlayers)
      const nextPhase = getRentPhaseFromRound(nextRound, pace)
      const nextMultiplier = getRentPhaseMultiplier(nextPhase)
      const enteredHigherPhase = nextPhase > prevPhase
      if (enteredHigherPhase && !s.soundMuted) {
        soundFX.playDouble()
      }
      return {
        activeBanner: enteredHigherPhase
          ? {
              id: ++bannerCounter,
              title: `🔥 FASE ${nextPhase} DIMULAI!`,
              subtitle: `Tarif sewa seluruh properti sekarang dikali ${formatRentMultiplier(nextMultiplier)}!`,
              tone: 'red',
              emphasis: true,
              durationMs: 4200,
            }
          : s.activeBanner,
        game: {
          ...s.game,
          rentPhase: nextPhase,
          players: nextPlayers,
          logs: [
            enteredHigherPhase
              ? `[DEV] Putaran START #${nextRound} → Memasuki FASE ${nextPhase} (Sewa ${formatRentMultiplier(nextMultiplier)})!`
              : `[DEV] Simulasi Putaran START #${nextRound} (Min Lap: ${Math.max(0, nextRound - 1)} • Fase ${nextPhase} • ${formatRentMultiplier(nextMultiplier)}).`,
            ...s.game.logs,
          ].slice(0, 40),
        },
      }
    }),

  devSimulateWin: (options) => {
    const state = get()
    if (state.playMode === 'online') {
      activeRoomInstance?.send('dev_simulate_win', {
        forceSoloGacha: Boolean(options?.forceSoloGacha),
      })
      return
    }
    const winner =
      state.game.players.find((p) => !p.isBot && !p.bankrupt) ??
      state.game.players[state.game.currentPlayerIndex]
    if (!winner) return
    soundFX.playDouble()
    set((s) => ({
      tradeModalOpen: false,
      amnestyModalOpen: false,
      drawnCardPopup: null,
      game: {
        ...s.game,
        players: s.game.players.map((p) =>
          p.id === winner.id ? { ...p, bankrupt: false } : { ...p, bankrupt: true },
        ),
        phase: 'game_over',
        winnerId: winner.id,
        pendingPropertyTileId: null,
        auction: null,
        pendingTrade: null,
        pendingAmnesty: null,
        pendingDebt: null,
        pendingRent: null,
        pendingCardAction: null,
        pendingDrawnCard: null,
        logs: [`[DEV] ${winner.name} disimulasikan MENANG!`, ...s.game.logs].slice(0, 40),
      },
    }))
  },

  devSetDiceSkin: (diceSkin, targetPlayerId) => {
    const state = get()
    const normalized = normalizeDiceSkinId(diceSkin)
    if (state.playMode === 'online') {
      activeRoomInstance?.send('dev_set_dice_skin', { diceSkin: normalized })
      return
    }
    const currentId =
      targetPlayerId ?? state.game.players[state.game.currentPlayerIndex]?.id ?? 'p1'
    set((s) => ({
      game: {
        ...s.game,
        players: s.game.players.map((p) =>
          p.id === currentId ? { ...p, diceSkin: normalized } : p,
        ),
      },
    }))
  },

  devGrantAirports: (playerId) =>
    set((s) => {
      const boardTiles = getBoardTiles(s.game.config)
      const airports = boardTiles.filter((t) => t.type === 'railroad')
      if (airports.length === 0) return s
      const nextOwners = { ...s.game.owners }
      const nextMortgaged = { ...s.game.mortgaged }
      for (const ap of airports) {
        nextOwners[ap.id] = playerId
        delete nextMortgaged[ap.id]
      }
      const pName = s.game.players.find((p) => p.id === playerId)?.name ?? playerId
      return {
        game: {
          ...s.game,
          owners: nextOwners,
          mortgaged: nextMortgaged,
          logs: [
            `[DEV] ${pName} sekarang memiliki semua ${airports.length} Bandara!`,
            ...s.game.logs,
          ].slice(0, 40),
        },
      }
    }),

  devTestAirportFlight: async (fromTileId, toTileId) => {
    const state = get()
    if (state.isAnimating || state.playMode === 'online') return
    const prevGame = state.game
    const currentPlayer = prevGame.players[prevGame.currentPlayerIndex]
    if (!currentPlayer || currentPlayer.bankrupt) return

    const boardSize = getBoardSize(prevGame.config)
    const fromId = ((fromTileId % boardSize) + boardSize) % boardSize
    const toId = ((toTileId % boardSize) + boardSize) % boardSize
    if (fromId === toId) return

    const fromTile = getTileById(fromId, prevGame.config)
    const toTile = getTileById(toId, prevGame.config)
    const nextGame: GameState = {
      ...prevGame,
      players: prevGame.players.map((p) =>
        p.id === currentPlayer.id ? { ...p, position: toId, inJail: false } : p,
      ),
      logs: [
        `[DEV] ✈️ Simulasi penerbangan ${currentPlayer.name}: ${fromTile.shortName} → ${toTile.shortName}.`,
        ...prevGame.logs,
      ].slice(0, 40),
    }

    set((s) => ({
      visualPositions: {
        ...s.visualPositions,
        [currentPlayer.id]: fromId,
      },
    }))

    await animateOutcome(
      prevGame,
      nextGame,
      [
        {
          type: 'TOKEN_MOVED',
          playerId: currentPlayer.id,
          from: fromId,
          to: toId,
          steps: 0,
          passedGo: false,
        },
        {
          type: 'AIRPORT_TELEPORTED',
          playerId: currentPlayer.id,
          fromTileId: fromId,
          toTileId: toId,
        },
      ],
      state.sessionToken,
    )
  },
  }
})

if (import.meta.env.DEV && typeof window !== 'undefined') {
  ;(window as unknown as { __POLYVILLE_STORE__?: typeof useGameStore }).__POLYVILLE_STORE__ =
    useGameStore
}

if (typeof window !== 'undefined') {
  let activeEventSource: EventSource | null = null
  let activeStreamKey = ''
  let lastSyncedRoomPresence: string | null = null

  const closeFriendStream = () => {
    if (activeEventSource) {
      activeEventSource.close()
      activeEventSource = null
    }
    activeStreamKey = ''
  }

  const openFriendStream = (token: string, username: string) => {
    const key = `${username}:${token}`
    if (activeStreamKey === key && activeEventSource) return
    closeFriendStream()
    activeStreamKey = key

    const url = getFriendsEventStreamUrl(token, useGameStore.getState().onlineRoomId)
    const es = new EventSource(url)
    activeEventSource = es

    es.addEventListener('connected', () => {
      void useGameStore.getState().refreshFriendsOverview()
    })

    es.addEventListener('friend_request', (ev) => {
      try {
        const req = JSON.parse((ev as MessageEvent<string>).data) as FriendRequestEntry
        if (!req?.username) return
        soundFX.playMentionPing()
        useGameStore.setState((curr) => ({
          incomingFriendRequests: [
            req,
            ...curr.incomingFriendRequests.filter(
              (r) => r.username.toLowerCase() !== req.username.toLowerCase(),
            ),
          ],
        }))
      } catch {
        // Ignore malformed event
      }
    })

    es.addEventListener('friend_accepted', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent<string>).data) as { username?: string }
        if (payload?.username) {
          soundFX.playMentionPing()
          useGameStore.setState({
            friendAcceptedNotice: `@${payload.username} menerima permintaan pertemananmu!`,
          })
        }
        void useGameStore.getState().refreshFriendsOverview()
      } catch {
        // Ignore
      }
    })

    es.addEventListener('friends_refresh', () => {
      void useGameStore.getState().refreshFriendsOverview()
    })

    es.addEventListener('presence_update', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent<string>).data) as {
          username?: string
          online?: boolean
          roomId?: string | null
        }
        if (!payload?.username) return
        const targetLower = payload.username.toLowerCase()
        useGameStore.setState((curr) => ({
          friendsList: curr.friendsList.map((f) =>
            f.username.toLowerCase() === targetLower
              ? { ...f, online: Boolean(payload.online), roomId: payload.roomId ?? null }
              : f,
          ),
        }))
      } catch {
        // Ignore
      }
    })

    es.addEventListener('room_invite', (ev) => {
      try {
        const inv = JSON.parse((ev as MessageEvent<string>).data) as RoomInvitePayload
        if (!inv?.id || !inv?.roomId) return
        soundFX.playMentionPing()
        useGameStore.setState((curr) => ({
          incomingRoomInvites: [
            inv,
            ...curr.incomingRoomInvites.filter((i) => i.id !== inv.id),
          ].slice(0, 10),
        }))
      } catch {
        // Ignore
      }
    })
  }

  useGameStore.subscribe((state) => {
    const token = state.accountAuthToken
    const profile = state.accountProfile
    if (token && profile) {
      openFriendStream(token, profile.username)
      const curRoomId = state.onlineRoomId ?? null
      if (curRoomId !== lastSyncedRoomPresence) {
        lastSyncedRoomPresence = curRoomId
        void updateFriendPresenceApi(curRoomId, token)
      }
    } else {
      lastSyncedRoomPresence = null
      closeFriendStream()
    }
  })
}

export function runBotTurnStep(): Promise<void> {
  const { screen, game, isAnimating, drawnCardPopup, dispatchAction } = useGameStore.getState()
  if (screen !== 'playing' || isAnimating || drawnCardPopup) return Promise.resolve()
  const action = decideBotAction(game)
  if (!action) return Promise.resolve()
  return dispatchAction(action)
}
