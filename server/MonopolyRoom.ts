import { randomBytes } from 'node:crypto'
import { CloseCode, Room, type Client } from 'colyseus'
import {
  DEFAULT_DICE_SKIN,
  DEFAULT_GAME_CONFIG,
  DEFAULT_TEAM_COLORS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  TEAM_IDS,
  computeMatchTitles,
  createInitialGameState,
  decideAfkTurnAction,
  decideBotAction,
  gameReducer,
  getPendingHumanActorId,
  isActorOnBrinkOfBankruptcy,
  normalizeDiceSkinId,
  normalizeGameConfig,
  normalizeGameState,
  normalizeTeamId,
  pickUnusedColor,
  type DiceSkinId,
  type GameAction,
  type GameConfig,
  type GameState,
  type PlayerTitleId,
  type TeamId,
  type TokenShape,
} from '../src/engine'
import {
  DEFAULT_SEAT_COLORS,
  DEFAULT_SEAT_TOKENS,
  seatsToPlayerSetups,
  type ChatMessage,
  type ClientJoinOptions,
  type PauseReason,
  type PendingClaimant,
  type PublicSavedSeatBinding,
  type RoomActionResultPayload,
  type RoomHandedOffPayload,
  type RoomWelcomePayload,
  type RoomHandoffTokenPayload,
  type RoomSeat,
  type RoomSessionPausedPayload,
  type RoomSnapshot,
  type SavedSeatBinding,
  type SavedSessionPayload,
  type VictoryGachaEntry,
  type VictoryGachaState,
} from '../src/multiplayer/protocol'
import { defaultLeaderboardStore } from './leaderboardStore'
import { defaultSaveStore, generateSaveId, isUserAuthorizedForSave } from './saveStore'

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const MAX_CHAT_HISTORY = 50
const WAITING_RECONNECT_WINDOW_SEC = 120
const PLAYING_RECONNECT_WINDOW_SEC = 600
const BOT_TAKEOVER_DELAY_MS = 25000
const AFK_TURN_TIMEOUT_MS = 30000
const AFK_END_TURN_TIMEOUT_MS = 12000

function generateRoomCode(): string {
  let code = ''
  for (let i = 0; i < 6; i += 1) {
    code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)]
  }
  return code
}

const VALID_TOKENS: TokenShape[] = [
  'crown',
  'rocket',
  'car',
  'hat',
  'ship',
  'plane',
  'gem',
  'cat',
  'turban',
  'mouse',
  'pig',
  'caping',
  'cowboy',
  'barbie',
  'lion',
  'monkey',
  'supra',
  'shinchan',
  'elephant',
]
const BOT_NAMES = ['Baron', 'Mina', 'Rex', 'Kira', 'Zane', 'Luna', 'Bimo', 'Vivi']

export class MonopolyRoom extends Room {
  private static activeRoomsBySaveId = new Map<string, MonopolyRoom>()
  private static liveRooms = new Map<string, MonopolyRoom>()

  private status: 'waiting' | 'playing' = 'waiting'
  private spectatorSessionIds = new Set<string>()
  private hostSessionId: string | null = null
  private hostAccountUsername: string | null = null
  private maxSeats = 4
  private gameConfig: GameConfig = { ...DEFAULT_GAME_CONFIG }
  private teamColors: Record<TeamId, string> = { ...DEFAULT_TEAM_COLORS }
  private seats: RoomSeat[] = []
  private gameState: GameState | null = null
  private chatMessages: ChatMessage[] = []
  private actionSeq = 0
  private chatSeq = 0
  private botTimer: ReturnType<typeof setTimeout> | null = null
  private afkTimer: ReturnType<typeof setTimeout> | null = null
  private duelTimer: ReturnType<typeof setTimeout> | null = null
  private codingTimer: ReturnType<typeof setTimeout> | null = null
  private turnDeadlineAt: number | null = null
  private afkTurnPlayerId: string | null = null
  private afkTurnNumber = -1
  private lastHumanActivityAt = 0
  private lastAfkSyncBroadcastAt = 0
  private seatResumeKeys = new Map<string, string>()
  private seatAuthorizedKeys = new Map<string, Set<string>>()
  private handoffTokens = new Map<string, { playerId: string; expiresAt: number }>()
  private originalSavedResumeKeys = new Map<string, string | null>()
  private botTakeoverTimers = new Map<string, ReturnType<typeof setTimeout>>()
  private lastRollClientAt = new Map<string, number>()

  // Session persistence & resume state
  private saveId: string | null = null
  private saveCreatedAt = 0
  private isResumedRoom = false
  private pausedByHost = false
  private supersededByResumedRoom = false
  private savedSeatBindings: SavedSeatBinding[] = []
  private pendingClaimants: (PendingClaimant & { resumeKey: string })[] = []
  private tradeComposingPlayerId: string | null = null
  private matchId: string | null = null
  private matchRecorded = false
  private victoryGacha: VictoryGachaState | null = null

  onCreate(options: ClientJoinOptions = {}) {
    this.roomId = generateRoomCode()
    MonopolyRoom.liveRooms.set(this.roomId, this)
    // Keep transport maxClients higher than maxSeats so Colyseus doesn't auto-lock
    // during fast F5 refresh races, resumeKey reclaims, or live spectators; maxSeats is enforced in onJoin().
    this.maxClients = MAX_PLAYERS * 2 + 24

    if (options.resumeSaveId) {
      const saved = defaultSaveStore.loadSave(options.resumeSaveId)
      if (!saved) {
        throw new Error('Sesi tersimpan tidak ditemukan atau rusak.')
      }
      const requester = options.authToken
        ? defaultLeaderboardStore.getProfileByToken(options.authToken)
        : null
      if (!requester) {
        throw new Error('Login terlebih dahulu untuk melanjutkan sesi tersimpan.')
      }
      if (!isUserAuthorizedForSave(requester.username, saved)) {
        throw new Error('Kamu tidak terdaftar sebagai peserta pada sesi tersimpan ini.')
      }
      const liveMeta = MonopolyRoom.getActiveRoomMeta(saved.saveId)
      if (liveMeta && !liveMeta.activePaused && liveMeta.hasConnectedClient) {
        throw new Error(
          `Sesi ini sedang aktif di room ${liveMeta.roomId}. Gabung menggunakan kode room tersebut!`,
        )
      }
      this.initFromSavedSession(saved)
      this.registerMessageHandlers()
      return
    }

    const requestedMax = Number(options.maxPlayers ?? 4)
    this.maxSeats = Math.max(
      MIN_PLAYERS,
      Math.min(MAX_PLAYERS, Number.isNaN(requestedMax) ? 4 : requestedMax),
    )
    this.gameConfig = normalizeGameConfig(options.config)

    const fillBots = options.fillWithBots ?? true
    this.seats = Array.from({ length: MAX_PLAYERS }, (_, idx) => {
      const enabled = idx < this.maxSeats
      const defaultBot = enabled && idx > 0 && fillBots
      return {
        seatIndex: idx,
        playerId: `p${idx + 1}`,
        sessionId: null,
        name: defaultBot ? `Bot ${BOT_NAMES[idx] ?? idx + 1}` : `Pemain ${idx + 1}`,
        accountUsername: null,
        diceSkin: DEFAULT_DICE_SKIN,
        isBot: defaultBot,
        color: this.gameConfig.teamMode
          ? this.teamColors[TEAM_IDS[idx % 2]]
          : (DEFAULT_SEAT_COLORS[idx] ?? DEFAULT_SEAT_COLORS[0]),
        teamId: TEAM_IDS[idx % 2],
        token: DEFAULT_SEAT_TOKENS[idx] ?? 'crown',
        connected: false,
        filled: defaultBot,
      }
    })

    this.registerMessageHandlers()
  }

  static listPublicLiveRooms(): {
    roomId: string
    boardPreset: GameConfig['boardPreset']
    turnNumber: number
    phase: GameState['phase']
    playerCount: number
    humanCount: number
    spectatorCount: number
    players: { name: string; color: string; isBot: boolean; bankrupt: boolean }[]
  }[] {
    const out: {
      roomId: string
      boardPreset: GameConfig['boardPreset']
      turnNumber: number
      phase: GameState['phase']
      playerCount: number
      humanCount: number
      spectatorCount: number
      players: { name: string; color: string; isBot: boolean; bankrupt: boolean }[]
    }[] = []
    for (const room of MonopolyRoom.liveRooms.values()) {
      if (room.supersededByResumedRoom || room.pausedByHost) continue
      if (room.status !== 'playing' || !room.gameState) continue
      if (room.gameState.phase === 'game_over') continue
      if (!room.hasConnectedClient()) continue
      const humanCount = room.seats.slice(0, room.maxSeats).filter((s) => s.filled && !s.isBot && s.connected).length
      out.push({
        roomId: room.roomId,
        boardPreset: room.gameConfig.boardPreset ?? 'standard_40',
        turnNumber: room.gameState.turnNumber,
        phase: room.gameState.phase,
        playerCount: room.gameState.players.length,
        humanCount,
        spectatorCount: room.spectatorSessionIds.size,
        players: room.gameState.players.map((p) => ({
          name: p.name,
          color: p.color,
          isBot: p.isBot,
          bankrupt: p.bankrupt,
        })),
      })
    }
    return out.sort((a, b) => b.humanCount - a.humanCount || b.turnNumber - a.turnNumber)
  }

  static getActiveRoomMeta(saveId: string): {
    activeRoomId: string
    activeStatus: 'waiting' | 'playing'
    activePaused: boolean
    hasConnectedClient: boolean
    roomId: string
  } | null {
    const room = MonopolyRoom.activeRoomsBySaveId.get(saveId)
    if (!room || room.supersededByResumedRoom) return null
    return {
      roomId: room.roomId,
      activeRoomId: room.roomId,
      activeStatus: room.status,
      activePaused: room.pausedByHost,
      hasConnectedClient: room.hasConnectedClient(),
    }
  }

  private hasConnectedClient(): boolean {
    return (
      this.seats.some((s) => s.connected) ||
      this.pendingClaimants.some((c) => c.connected)
    )
  }

  private registerSaveOwnership(saveId: string) {
    const prevRoom = MonopolyRoom.activeRoomsBySaveId.get(saveId)
    if (prevRoom && prevRoom !== this) {
      prevRoom.markSupersededByNewRoom()
    }
    MonopolyRoom.activeRoomsBySaveId.set(saveId, this)
  }

  private markSupersededByNewRoom() {
    if (this.supersededByResumedRoom) return
    this.supersededByResumedRoom = true
    this.pausedByHost = true
    this.stopAllTimers()
    const pausedPayload: RoomSessionPausedPayload = {
      saveId: this.saveId ?? '',
      reason: 'manual_host',
      message: 'Sesi ini sudah dilanjutkan di room baru. Kembali ke lobi untuk bergabung.',
    }
    this.broadcast('session_paused', pausedPayload)
    this.broadcastSnapshot()
  }

  private buildPausedPayload(): RoomSessionPausedPayload {
    return {
      saveId: this.saveId ?? '',
      reason: 'manual_host',
      message: 'Sesi disimpan! Permainan dijeda agar bisa dilanjutkan lain hari.',
    }
  }

  private initFromSavedSession(saved: SavedSessionPayload) {
    this.isResumedRoom = true
    this.status = 'waiting'
    this.pausedByHost = false
    this.supersededByResumedRoom = false
    this.matchRecorded = false
    this.victoryGacha = null
    this.matchId = `match-${saved.saveId}-${Date.now().toString(36)}`
    this.saveId = saved.saveId
    this.saveCreatedAt = saved.createdAt
    this.hostAccountUsername =
      saved.hostUsername ?? saved.seatBindings.find((b) => !b.wasBot)?.name ?? null
    this.maxSeats = saved.maxPlayers
    this.gameConfig = normalizeGameConfig(saved.gameConfig)
    this.gameState = normalizeGameState(saved.gameState, this.gameConfig)
    this.chatMessages = saved.chatMessages ?? []
    this.savedSeatBindings = saved.seatBindings
    this.registerSaveOwnership(saved.saveId)

    const hasExplicitIndices = saved.seatBindings.some((b) => typeof b.seatIndex === 'number')
    const claimedPlayerIds = new Set<string>()
    this.seats = Array.from({ length: MAX_PLAYERS }, (_, idx) => {
      const binding =
        saved.seatBindings.find((b) => b.seatIndex === idx) ??
        (!hasExplicitIndices ? saved.seatBindings[idx] : undefined)
      if (binding && idx < this.maxSeats && !claimedPlayerIds.has(binding.playerId)) {
        claimedPlayerIds.add(binding.playerId)
        this.originalSavedResumeKeys.set(binding.playerId, binding.resumeKey ?? null)
        if (binding.resumeKey) {
          this.authorizeSeatResumeKey(binding.playerId, binding.resumeKey)
        }
        const linkedProfile = !binding.wasBot
          ? defaultLeaderboardStore.getProfileByUsername(binding.name)
          : null
        return {
          seatIndex: idx,
          playerId: binding.playerId,
          sessionId: null,
          name: linkedProfile?.username ?? binding.name,
          accountUsername: linkedProfile?.username ?? null,
          diceSkin: linkedProfile?.equippedDice ?? DEFAULT_DICE_SKIN,
          careerTitle: linkedProfile?.dominantTitle ?? null,
          isBot: binding.wasBot,
          color: binding.color,
          teamId: normalizeTeamId(binding.teamId, idx),
          token: binding.token,
          connected: false,
          filled: binding.wasBot,
        }
      }
      return {
        seatIndex: idx,
        playerId: `p${idx + 1}`,
        sessionId: null,
        name: `Pemain ${idx + 1}`,
        accountUsername: null,
        diceSkin: DEFAULT_DICE_SKIN,
        careerTitle: null,
        isBot: false,
        color: DEFAULT_SEAT_COLORS[idx] ?? DEFAULT_SEAT_COLORS[0],
        teamId: TEAM_IDS[idx % 2],
        token: DEFAULT_SEAT_TOKENS[idx] ?? 'crown',
        connected: false,
        filled: false,
      }
    })
  }

  private buildCurrentSeatBindings(): SavedSeatBinding[] {
    if (!this.gameState) return this.savedSeatBindings
    const owners = this.gameState.owners ?? {}
    return this.gameState.players.map((p, idx) => {
      const seat = this.seats.find((s) => s.playerId === p.id)
      const prevBinding = this.savedSeatBindings.find((b) => b.playerId === p.id)
      const resumeKey = this.seatResumeKeys.get(p.id) ?? prevBinding?.resumeKey ?? null
      const wasHuman = Boolean(resumeKey || (prevBinding && !prevBinding.wasBot) || (seat && !seat.isBot))
      const propertyCount = Object.values(owners).filter((ownerId) => ownerId === p.id).length
      return {
        seatIndex: seat?.seatIndex ?? idx,
        playerId: p.id,
        name: p.name,
        color: p.color,
        teamId: p.teamId ?? null,
        token: p.token,
        wasBot: !wasHuman,
        resumeKey,
        cash: p.cash,
        propertyCount,
        bankrupt: p.bankrupt,
      }
    })
  }

  private persistDebounceTimer: ReturnType<typeof setTimeout> | null = null
  private pendingPersistReason: PauseReason | null = null

  private clearPersistDebounce() {
    if (this.persistDebounceTimer) {
      clearTimeout(this.persistDebounceTimer)
      this.persistDebounceTimer = null
    }
    this.pendingPersistReason = null
  }

  private flushPendingPersist() {
    const reason = this.pendingPersistReason
    this.clearPersistDebounce()
    if (reason) {
      this.persistSession(reason)
    }
  }

  private schedulePersistSession(pauseReason: PauseReason = 'autosave', delayMs = 1500) {
    if (!this.gameState || !this.saveId || this.supersededByResumedRoom) return
    if (this.gameState.phase === 'game_over') {
      this.persistSession(pauseReason)
      return
    }
    this.pendingPersistReason = pauseReason
    if (this.persistDebounceTimer) return
    this.persistDebounceTimer = setTimeout(() => {
      this.flushPendingPersist()
    }, delayMs)
  }

  private persistSession(pauseReason: PauseReason) {
    this.clearPersistDebounce()
    if (!this.gameState || !this.saveId || this.supersededByResumedRoom) return
    const activeOwner = MonopolyRoom.activeRoomsBySaveId.get(this.saveId)
    if (activeOwner && activeOwner !== this) return
    if (this.gameState.phase === 'game_over') {
      defaultSaveStore.deleteSave(this.saveId)
      return
    }
    const bindings = this.buildCurrentSeatBindings()
    this.savedSeatBindings = bindings
    const now = Date.now()
    if (!this.saveCreatedAt) this.saveCreatedAt = now
    const hostSeat = this.hostSessionId
      ? this.seats.find((s) => s.sessionId === this.hostSessionId)
      : null
    const resolvedHostUsername =
      this.hostAccountUsername ??
      hostSeat?.accountUsername ??
      hostSeat?.name ??
      bindings.find((b) => !b.wasBot)?.name ??
      null
    if (!this.hostAccountUsername && resolvedHostUsername) {
      this.hostAccountUsername = resolvedHostUsername
    }
    const payload: SavedSessionPayload = {
      version: 1,
      saveId: this.saveId,
      roomCodeOrigin: this.roomId,
      hostUsername: resolvedHostUsername,
      createdAt: this.saveCreatedAt,
      updatedAt: now,
      pauseReason,
      maxPlayers: this.maxSeats,
      gameConfig: this.gameConfig,
      gameState: this.gameState,
      seatBindings: bindings,
      chatMessages: this.chatMessages.slice(-MAX_CHAT_HISTORY),
    }
    try {
      defaultSaveStore.writeSave(payload)
    } catch (err) {
      console.error('[MonopolyRoom] Failed to persist session save:', err)
    }
  }

  private getUsedColors(excludePlayerId?: string): string[] {
    return this.seats
      .slice(0, this.maxSeats)
      .filter((s) => s.filled && s.playerId !== excludePlayerId)
      .map((s) => s.color)
  }

  private isColorTaken(color: string, excludePlayerId?: string): boolean {
    const lower = color.toLowerCase()
    return this.getUsedColors(excludePlayerId).some((c) => c.toLowerCase() === lower)
  }

  private syncTeamColorsToSeats() {
    if (this.gameConfig.teamMode) {
      for (const seat of this.seats) {
        const tid = normalizeTeamId(seat.teamId, seat.seatIndex)
        seat.teamId = tid
        seat.color = this.teamColors[tid] ?? DEFAULT_TEAM_COLORS[tid]
      }
      return
    }
    const used: string[] = []
    for (let i = 0; i < this.maxSeats; i += 1) {
      const seat = this.seats[i]
      if (!seat) continue
      const unique = pickUnusedColor(used, seat.color)
      used.push(unique)
      seat.color = unique
    }
  }

  private stopAllTimers() {
    if (this.botTimer) {
      clearTimeout(this.botTimer)
      this.botTimer = null
    }
    if (this.afkTimer) {
      clearTimeout(this.afkTimer)
      this.afkTimer = null
    }
    if (this.duelTimer) {
      clearTimeout(this.duelTimer)
      this.duelTimer = null
    }
    if (this.codingTimer) {
      clearTimeout(this.codingTimer)
      this.codingTimer = null
    }
    this.turnDeadlineAt = null
    for (const timer of this.botTakeoverTimers.values()) {
      clearTimeout(timer)
    }
    this.botTakeoverTimers.clear()
  }

  private reassignHostIfNeeded(leavingSessionId: string) {
    if (this.hostSessionId !== leavingSessionId) return
    const nextSeated = this.seats.find(
      (s) => s.sessionId !== null && s.sessionId !== leavingSessionId && s.connected,
    )
    if (nextSeated?.sessionId) {
      this.hostSessionId = nextSeated.sessionId
      return
    }
    const nextPending = this.pendingClaimants.find(
      (c) => c.sessionId !== leavingSessionId && c.connected,
    )
    this.hostSessionId = nextPending?.sessionId ?? null
  }

  private registerMessageHandlers() {
    this.onMessage<{ name?: string; color?: string; token?: TokenShape; diceSkin?: DiceSkinId }>(
      'update_profile',
      (client, payload) => {
        if (this.status !== 'waiting' || this.isResumedRoom) return
        const seat = this.seats.find((s) => s.sessionId === client.sessionId)
        if (!seat) return

        // Registered account usernames are permanent for Leaderboard integrity
        if (!seat.accountUsername && typeof payload.name === 'string' && payload.name.trim()) {
          seat.name = payload.name.trim().slice(0, 20)
        }
        if (
          !this.gameConfig.teamMode &&
          typeof payload.color === 'string' &&
          /^#[0-9a-fA-F]{6}$/.test(payload.color) &&
          !this.isColorTaken(payload.color, seat.playerId)
        ) {
          seat.color = payload.color
        }
        if (payload.token && VALID_TOKENS.includes(payload.token)) {
          seat.token = payload.token
        }
        if (payload.diceSkin && seat.accountUsername) {
          const accProfile = defaultLeaderboardStore.getProfileByUsername(seat.accountUsername)
          if (accProfile && accProfile.unlockedDice.includes(payload.diceSkin)) {
            seat.diceSkin = payload.diceSkin
          }
        }
        this.broadcastSnapshot()
      },
    )

    this.onMessage('open_victory_gacha', (client) => {
      if (
        this.status !== 'playing' ||
        !this.gameState ||
        this.gameState.phase !== 'game_over' ||
        !this.victoryGacha ||
        !this.victoryGacha.eligible
      ) {
        return
      }
      const callerSeat = this.seats.find((s) => s.sessionId === client.sessionId)
      if (!callerSeat || !callerSeat.accountUsername) return

      const entries = this.victoryGacha.entries
      if (entries && entries.length > 0) {
        const entryIdx = entries.findIndex(
          (e) => e.playerId === callerSeat.playerId && e.eligible && e.status === 'ready',
        )
        if (entryIdx === -1) return
        const targetEntry = entries[entryIdx]
        try {
          const res = defaultLeaderboardStore.rollVictoryGachaByRoom(
            this.victoryGacha.matchId,
            targetEntry.username,
          )
          const nextEntries = entries.map((e, i) =>
            i === entryIdx
              ? {
                  ...e,
                  status: (res.alreadyComplete ? 'complete' : 'revealed') as VictoryGachaEntry['status'],
                  unlockedDiceId: res.unlockedDiceId,
                }
              : e,
          )
          const isPrimary = this.victoryGacha.winnerPlayerId === callerSeat.playerId
          this.victoryGacha = {
            ...this.victoryGacha,
            status: isPrimary
              ? res.alreadyComplete
                ? 'complete'
                : 'revealed'
              : this.victoryGacha.status,
            unlockedDiceId: isPrimary ? res.unlockedDiceId : this.victoryGacha.unlockedDiceId,
            entries: nextEntries,
          }
          this.broadcast('victory_gacha_update', this.victoryGacha)
        } catch (err) {
          console.warn('[MonopolyRoom] Failed to open team victory gacha:', err)
        }
        return
      }

      if (this.victoryGacha.status !== 'ready') return
      const winnerSeat = this.seats.find(
        (s) => s.playerId === this.victoryGacha?.winnerPlayerId && s.sessionId === client.sessionId,
      )
      if (!winnerSeat) return

      try {
        const res = defaultLeaderboardStore.rollVictoryGachaByRoom(
          this.victoryGacha.matchId,
          this.victoryGacha.winnerUsername,
        )
        this.victoryGacha = {
          ...this.victoryGacha,
          status: res.alreadyComplete ? 'complete' : 'revealed',
          unlockedDiceId: res.unlockedDiceId,
        }
        this.broadcast('victory_gacha_update', this.victoryGacha)
      } catch (err) {
        console.warn('[MonopolyRoom] Failed to open victory gacha:', err)
      }
    })

    if (process.env.NODE_ENV !== 'production') {
      this.onMessage<{ forceSoloGacha?: boolean }>('dev_simulate_win', (client, payload) => {
        if (this.status !== 'playing' || !this.gameState || this.gameState.phase === 'game_over') {
          return
        }
        const winnerSeat = this.seats.find((s) => s.sessionId === client.sessionId)
        if (!winnerSeat) return

        this.stopAllTimers()
        const winTeamId = this.gameState.config.teamMode ? (winnerSeat.teamId ?? 'team_1') : null
        const nextPlayers = this.gameState.players.map((p) => {
          const staysAlive = winTeamId ? p.teamId === winTeamId : p.id === winnerSeat.playerId
          return staysAlive ? { ...p, bankrupt: false } : { ...p, bankrupt: true }
        })
        this.gameState = {
          ...this.gameState,
          players: nextPlayers,
          phase: 'game_over',
          winnerId: winnerSeat.playerId,
          winnerTeamId: winTeamId,
          pendingPropertyTileId: null,
          auction: null,
          pendingTrade: null,
          pendingAmnesty: null,
          pendingDebt: null,
          pendingRent: null,
          pendingCardAction: null,
          pendingDrawnCard: null,
          logs: [`[DEV] ${winnerSeat.name} disimulasikan MENANG!`, ...this.gameState.logs].slice(
            0,
            40,
          ),
        }
        this.tradeComposingPlayerId = null
        this.persistSession('autosave')

        this.broadcast('action_result', {
          seq: ++this.actionSeq,
          state: this.gameState,
          events: [],
        })
        this.recordAndBroadcastVictory(Boolean(payload?.forceSoloGacha))
      })

      this.onMessage<{ diceSkin?: DiceSkinId }>('dev_set_dice_skin', (client, payload) => {
        if (!this.gameState) return
        const targetSeat =
          this.seats.find((s) => s.sessionId === client.sessionId) ??
          this.seats.find(
            (s) => s.playerId === this.gameState?.players[this.gameState.currentPlayerIndex]?.id,
          )
        if (!targetSeat) return
        const nextSkin = normalizeDiceSkinId(payload?.diceSkin)
        targetSeat.diceSkin = nextSkin
        this.gameState = {
          ...this.gameState,
          players: this.gameState.players.map((p) =>
            p.id === targetSeat.playerId ? { ...p, diceSkin: nextSkin } : p,
          ),
        }
        this.persistSession('autosave')
        this.broadcast('action_result', {
          seq: ++this.actionSeq,
          state: this.gameState,
          events: [],
        })
        this.broadcastSnapshot()
      })
    }

    this.onMessage<{ seatIndex: number }>('toggle_bot_seat', (client, payload) => {
      if (this.status !== 'waiting' || this.isResumedRoom || client.sessionId !== this.hostSessionId) {
        return
      }
      const seat = this.seats[payload.seatIndex]
      if (!seat || seat.seatIndex >= this.maxSeats || seat.seatIndex === 0) return
      if (seat.sessionId) return // Human already sits here

      if (seat.isBot) {
        seat.isBot = false
        seat.filled = false
        seat.accountUsername = null
        seat.diceSkin = DEFAULT_DICE_SKIN
        seat.name = `Pemain ${seat.seatIndex + 1}`
      } else {
        seat.isBot = true
        seat.filled = true
        seat.accountUsername = null
        seat.diceSkin = DEFAULT_DICE_SKIN
        seat.name = `Bot ${BOT_NAMES[seat.seatIndex] ?? seat.seatIndex + 1}`
        seat.teamId = normalizeTeamId(seat.teamId, seat.seatIndex)
        seat.color = this.gameConfig.teamMode
          ? (this.teamColors[seat.teamId] ?? DEFAULT_TEAM_COLORS[seat.teamId])
          : pickUnusedColor(this.getUsedColors(seat.playerId), seat.color)
      }
      this.clearSeatResumeKeys(seat.playerId)
      this.broadcastSnapshot()
    })

    this.onMessage<{ seatIndex?: number; teamId: TeamId }>('set_seat_team', (client, payload) => {
      if (this.status !== 'waiting' || this.isResumedRoom) return
      const targetSeat =
        typeof payload?.seatIndex === 'number'
          ? this.seats[payload.seatIndex]
          : this.seats.find((s) => s.sessionId === client.sessionId)
      if (!targetSeat || targetSeat.seatIndex >= this.maxSeats) return
      const isHost = client.sessionId === this.hostSessionId
      const isOwnSeat = targetSeat.sessionId === client.sessionId
      if (!isHost && !isOwnSeat) return

      const nextTeamId = normalizeTeamId(payload?.teamId, targetSeat.seatIndex)
      targetSeat.teamId = nextTeamId
      if (this.gameConfig.teamMode) {
        targetSeat.color = this.teamColors[nextTeamId] ?? DEFAULT_TEAM_COLORS[nextTeamId]
      }
      this.broadcastSnapshot()
    })

    this.onMessage<{ teamId: TeamId; color: string }>('set_team_color', (client, payload) => {
      if (this.status !== 'waiting' || this.isResumedRoom) return
      if (!payload || typeof payload.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(payload.color)) {
        return
      }
      const nextTeamId = normalizeTeamId(payload.teamId)
      const isHost = client.sessionId === this.hostSessionId
      const callerSeat = this.seats.find((s) => s.sessionId === client.sessionId)
      if (!isHost && callerSeat?.teamId !== nextTeamId) return

      const lower = payload.color.toLowerCase()
      const takenByOtherTeam = TEAM_IDS.some(
        (tid) => tid !== nextTeamId && this.teamColors[tid].toLowerCase() === lower,
      )
      if (takenByOtherTeam) return

      this.teamColors[nextTeamId] = payload.color
      if (this.gameConfig.teamMode) {
        this.syncTeamColorsToSeats()
      }
      this.broadcastSnapshot()
    })

    this.onMessage<{ maxPlayers: number }>('set_max_players', (client, payload) => {
      if (this.status !== 'waiting' || this.isResumedRoom || client.sessionId !== this.hostSessionId) {
        return
      }
      const nextMax = Math.max(
        MIN_PLAYERS,
        Math.min(MAX_PLAYERS, Math.round(Number(payload.maxPlayers) || 4)),
      )
      const humanAbove = this.seats.some((s) => s.seatIndex >= nextMax && s.sessionId !== null)
      if (humanAbove) return

      this.maxSeats = nextMax
      for (const seat of this.seats) {
        if (seat.seatIndex >= nextMax) {
          seat.isBot = false
          seat.filled = false
        }
      }
      this.broadcastSnapshot()
    })

    this.onMessage<Partial<GameConfig>>('set_game_config', (client, payload) => {
      if (this.status !== 'waiting' || this.isResumedRoom || client.sessionId !== this.hostSessionId) {
        return
      }
      const prevTeamMode = Boolean(this.gameConfig.teamMode)
      this.gameConfig = normalizeGameConfig({ ...this.gameConfig, ...payload })
      if (Boolean(this.gameConfig.teamMode) !== prevTeamMode) {
        this.syncTeamColorsToSeats()
      }
      this.broadcastSnapshot()
    })

    this.onMessage('start_game', (client) => {
      if (this.status !== 'waiting' || this.isResumedRoom || client.sessionId !== this.hostSessionId) {
        return
      }
      const activeSetups = seatsToPlayerSetups(
        this.seats.slice(0, this.maxSeats),
        Boolean(this.gameConfig.teamMode),
        this.teamColors,
      )
      if (activeSetups.length < 2) return
      if (this.gameConfig.teamMode) {
        const distinctTeams = new Set(activeSetups.map((s) => s.teamId).filter(Boolean))
        if (distinctTeams.size < 2) return
      }

      this.status = 'playing'
      this.pausedByHost = false
      this.supersededByResumedRoom = false
      this.matchRecorded = false
      this.victoryGacha = null
      this.matchId = `match-${this.roomId}-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
      const startedHumanUsernames = this.seats
        .filter((s) => s.seatIndex < this.maxSeats && s.filled && !s.isBot)
        .map((s) => (s.accountUsername || s.name || '').trim())
        .filter(Boolean)
      if (startedHumanUsernames.length > 0) {
        try {
          defaultLeaderboardStore.recordMatchStartParticipants(this.matchId, startedHumanUsernames)
        } catch (err) {
          console.warn('[MonopolyRoom] Failed to record match start participants:', err)
        }
      }
      this.saveId = generateSaveId(this.roomId)
      this.saveCreatedAt = Date.now()
      this.registerSaveOwnership(this.saveId)
      this.gameState = createInitialGameState(activeSetups, { config: this.gameConfig })
      this.savedSeatBindings = this.buildCurrentSeatBindings()
      this.persistSession('autosave')

      const initialDelay =
        this.gameState.config.skillsEnabled && this.gameState.config.skillDraftMode === 'random'
          ? 5500
          : 700
      this.scheduleNextBotStep(initialDelay)
      this.broadcastSnapshot()
    })

    this.onMessage<{ playerId: string }>('kick_player', (client, payload) => {
      if (client.sessionId !== this.hostSessionId || !payload?.playerId) return
      const targetSeat = this.seats.find(
        (s) => s.seatIndex < this.maxSeats && s.playerId === payload.playerId,
      )
      if (!targetSeat || targetSeat.sessionId === client.sessionId) return
      if (targetSeat.isBot) return

      const kickedName = targetSeat.name
      const targetClient = targetSeat.sessionId
        ? this.clients.find((c) => c.sessionId === targetSeat.sessionId)
        : undefined
      targetSeat.sessionId = null
      targetSeat.connected = false

      if (targetClient) {
        targetClient.send('room_kicked', {
          roomId: this.roomId,
          message:
            this.status === 'playing'
              ? `Kamu dikeluarkan oleh Host karena AFK — kursi sementara dimainkan Bot AI. Kamu tetap bisa join lagi ke room ${this.roomId} kapan saja!`
              : 'Kamu dikeluarkan oleh Host dari room.',
        })
        targetClient.leave(CloseCode.CONSENTED)
      }

      this.clearBotTakeoverTimer(targetSeat.playerId)
      if (this.tradeComposingPlayerId === targetSeat.playerId) {
        this.tradeComposingPlayerId = null
      }
      if (this.afkTurnPlayerId === targetSeat.playerId) {
        this.afkTurnPlayerId = null
        this.afkTurnNumber = -1
      }

      if (this.status === 'waiting') {
        this.clearSeatResumeKeys(targetSeat.playerId)
        if (this.isResumedRoom) {
          targetSeat.isBot = true
          targetSeat.filled = true
          this.savedSeatBindings = this.savedSeatBindings.map((b) =>
            b.playerId === targetSeat.playerId ? { ...b, wasBot: true, resumeKey: null } : b,
          )
        } else {
          targetSeat.isBot = false
          targetSeat.filled = false
          targetSeat.accountUsername = null
          targetSeat.careerTitle = null
          targetSeat.name = `Pemain ${targetSeat.seatIndex + 1}`
        }
        this.broadcastSnapshot()
        return
      }

      // Active match: keep resume keys & human binding intact so the kicked player can rejoin
      // and reclaim their seat anytime, while Bot AI temporarily plays their turns!
      targetSeat.isBot = true
      targetSeat.filled = true

      if (this.gameState) {
        this.gameState = {
          ...this.gameState,
          players: this.gameState.players.map((p) =>
            p.id === targetSeat.playerId ? { ...p, isBot: true } : p,
          ),
          logs: [
            `👢 Host mengeluarkan ${kickedName} (AFK) — kursi sementara diambil alih Bot AI (bisa join lagi kapan saja).`,
            ...this.gameState.logs,
          ].slice(0, 40),
        }
        this.persistSession('autosave')
      }

      this.scheduleNextBotStep(500)
      this.broadcastSnapshot()
    })

    this.onMessage<{ playerId: string }>('claim_saved_seat', (client, payload) => {
      if (this.pausedByHost || !payload?.playerId) return
      const isWaitingResume = this.status === 'waiting' && this.isResumedRoom
      const isPlayingReclaim = this.status === 'playing'
      if (!isWaitingResume && !isPlayingReclaim) return

      const targetSeat = this.seats.find(
        (s) => s.seatIndex < this.maxSeats && s.playerId === payload.playerId,
      )
      if (!targetSeat) return
      if (isWaitingResume && targetSeat.sessionId !== null) return
      if (isPlayingReclaim) {
        if (targetSeat.connected) return
        const binding = this.savedSeatBindings.find((b) => b.playerId === targetSeat.playerId)
        const origWasHuman = binding ? !binding.wasBot : !targetSeat.isBot
        if (!origWasHuman) return
      }

      // Release previous seat if player is switching slots before game starts
      const prevSeat = isWaitingResume
        ? this.seats.find((s) => s.sessionId === client.sessionId)
        : undefined
      let claimantName = prevSeat?.name ?? 'Pemain'
      let claimantResumeKey = prevSeat ? (this.seatResumeKeys.get(prevSeat.playerId) ?? '') : ''

      const pendingIdx = this.pendingClaimants.findIndex((c) => c.sessionId === client.sessionId)
      if (pendingIdx !== -1) {
        const claimant = this.pendingClaimants[pendingIdx]
        claimantName = claimant.name
        claimantResumeKey = claimant.resumeKey
        this.pendingClaimants.splice(pendingIdx, 1)
      } else if (isPlayingReclaim) {
        return
      }

      if (prevSeat) {
        const prevBinding = this.savedSeatBindings.find((b) => b.playerId === prevSeat.playerId)
        prevSeat.sessionId = null
        prevSeat.connected = false
        prevSeat.isBot = prevBinding?.wasBot ?? false
        prevSeat.filled = prevBinding?.wasBot ?? false
      }

      if (claimantResumeKey) {
        this.authorizeSeatResumeKey(targetSeat.playerId, claimantResumeKey)
      }
      this.savedSeatBindings = this.savedSeatBindings.map((b) =>
        b.playerId === targetSeat.playerId
          ? {
              ...b,
              wasBot: false,
              resumeKey: claimantResumeKey || b.resumeKey,
            }
          : b,
      )

      this.restoreHumanSeat(targetSeat, client, { skipLog: true })
      if (this.gameState) {
        this.gameState = {
          ...this.gameState,
          logs: [
            isPlayingReclaim
              ? `${claimantName} mengambil alih kursi ${targetSeat.name} dari perangkat baru!`
              : `${claimantName} memilih kursi ${targetSeat.name}.`,
            ...this.gameState.logs,
          ].slice(0, 40),
        }
      }

      client.send('welcome', {
        roomId: this.roomId,
        sessionId: client.sessionId,
        playerId: targetSeat.playerId,
      })
      if (isPlayingReclaim) {
        this.persistSession('autosave')
        this.scheduleNextBotStep(700)
      }
      this.broadcastSnapshot()
    })

    this.onMessage<{ playerId: string }>('release_saved_seat', (client, payload) => {
      if (
        this.status !== 'waiting' ||
        !this.isResumedRoom ||
        client.sessionId !== this.hostSessionId ||
        !payload?.playerId
      ) {
        return
      }
      const seat = this.seats.find(
        (s) => s.seatIndex < this.maxSeats && s.playerId === payload.playerId,
      )
      if (!seat || !seat.sessionId) return

      const targetSessionId = seat.sessionId
      const targetClient = this.clients.find((c) => c.sessionId === targetSessionId)
      const binding = this.savedSeatBindings.find((b) => b.playerId === seat.playerId)
      const origWasBot = binding?.wasBot ?? false
      const claimantResumeKey = this.seatResumeKeys.get(seat.playerId) ?? ''
      const origSavedKey = this.originalSavedResumeKeys.get(seat.playerId) ?? null

      if (origSavedKey && origSavedKey !== claimantResumeKey) {
        this.clearSeatResumeKeys(seat.playerId)
        this.authorizeSeatResumeKey(seat.playerId, origSavedKey)
      } else {
        this.clearSeatResumeKeys(seat.playerId)
      }
      this.savedSeatBindings = this.savedSeatBindings.map((b) =>
        b.playerId === seat.playerId
          ? {
              ...b,
              resumeKey: origSavedKey && origSavedKey !== claimantResumeKey ? origSavedKey : null,
            }
          : b,
      )

      seat.sessionId = null
      seat.connected = false
      seat.isBot = origWasBot
      seat.filled = origWasBot

      if (targetClient) {
        this.pendingClaimants.push({
          sessionId: targetClient.sessionId,
          name: seat.name,
          resumeKey: claimantResumeKey,
          connected: true,
        })
        targetClient.send('welcome', {
          roomId: this.roomId,
          sessionId: targetClient.sessionId,
          playerId: '',
        })
      }
      this.broadcastSnapshot()
    })

    this.onMessage('resume_match', (client) => {
      if (
        this.status !== 'waiting' ||
        !this.isResumedRoom ||
        !this.gameState ||
        client.sessionId !== this.hostSessionId
      ) {
        return
      }
      const hasHuman = this.seats.some((s) => s.seatIndex < this.maxSeats && s.sessionId !== null)
      if (!hasHuman) return

      // Unclaimed seats are handled by Bot AI temporarily until original player rejoins
      const botFlags = new Map<string, boolean>()
      for (const seat of this.seats) {
        if (seat.seatIndex >= this.maxSeats) continue
        if (seat.sessionId === null) {
          seat.isBot = true
          seat.filled = true
          botFlags.set(seat.playerId, true)
        } else {
          seat.isBot = false
          seat.filled = true
          botFlags.set(seat.playerId, false)
        }
      }

      // Close unseated spectators cleanly before resuming
      for (const pending of this.pendingClaimants) {
        const unseatedClient = this.clients.find((c) => c.sessionId === pending.sessionId)
        unseatedClient?.leave(CloseCode.CONSENTED)
      }
      this.pendingClaimants = []

      const curPlayer = this.gameState.players[this.gameState.currentPlayerIndex]
      this.gameState = {
        ...this.gameState,
        players: this.gameState.players.map((p) => ({
          ...p,
          isBot: botFlags.get(p.id) ?? p.isBot,
        })),
        logs: [
          `Sesi dilanjutkan! Giliran ${curPlayer?.name ?? 'pemain'} berjalan kembali.`,
          ...this.gameState.logs,
        ].slice(0, 40),
      }

      this.status = 'playing'
      this.pausedByHost = false
      if (!this.matchId) {
        this.matchId = `match-${this.roomId}-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
      }
      this.persistSession('autosave')
      this.scheduleNextBotStep(800)
      this.broadcastSnapshot()
    })

    this.onMessage('pause_and_save', (client) => {
      if (this.status !== 'playing' || !this.gameState || client.sessionId !== this.hostSessionId) {
        return
      }
      this.stopAllTimers()
      this.pausedByHost = true
      this.tradeComposingPlayerId = null
      this.gameState = {
        ...this.gameState,
        logs: [
          'Host menyimpan & menjeda sesi permainan untuk dilanjutkan lain hari.',
          ...this.gameState.logs,
        ].slice(0, 40),
      }
      this.persistSession('manual_host')

      this.broadcast('session_paused', this.buildPausedPayload())
      this.broadcastSnapshot()
    })

    this.onMessage<{ composing?: boolean }>('trade_composing', (client, payload) => {
      if (this.status !== 'playing' || !this.gameState) return
      const seat = this.seats.find((s) => s.sessionId === client.sessionId)
      if (!seat) return

      if (!payload?.composing) {
        if (this.tradeComposingPlayerId !== seat.playerId) return
        this.tradeComposingPlayerId = null
        this.broadcast('trade_composing', { playerId: null })
        if (!this.pausedByHost) {
          this.lastHumanActivityAt = Date.now()
          this.armPendingHumanAfkTimer(0)
          this.broadcastAfkTimerSync()
        }
        return
      }

      if (this.pausedByHost) return
      const currentPlayer = this.gameState.players[this.gameState.currentPlayerIndex]
      if (!currentPlayer || seat.playerId !== currentPlayer.id) return
      if (
        this.gameState.phase !== 'awaiting_roll' &&
        this.gameState.phase !== 'awaiting_end_turn' &&
        this.gameState.phase !== 'awaiting_debt_settlement'
      ) {
        return
      }
      if (this.tradeComposingPlayerId === seat.playerId) return
      this.tradeComposingPlayerId = seat.playerId
      this.armPendingHumanAfkTimer(0)
      this.broadcastAfkTimerSync()
      this.broadcast('trade_composing', { playerId: this.tradeComposingPlayerId })
    })

    this.onMessage<{ active: boolean; power?: number }>('hisoka_charge', (client, payload) => {
      if (this.status !== 'playing' || this.pausedByHost || !this.gameState) return
      if (this.gameState.phase === 'game_over') return
      const seat = this.seats.find((s) => s.sessionId === client.sessionId)
      if (!seat || seat.isBot || !seat.connected) return
      const player = this.gameState.players.find((p) => p.id === seat.playerId)
      if (
        !player ||
        player.bankrupt ||
        (player.diceSkin !== 'hisoka' &&
          player.diceSkin !== 'magic_moon' &&
          player.diceSkin !== 'card' &&
          player.diceSkin !== 'killua')
      ) {
        return
      }
      const active = Boolean(payload?.active)
      const power = active ? Math.max(0, Math.min(1, Number(payload?.power ?? 0.15))) : 0
      this.broadcast('hisoka_charge', {
        active,
        playerId: player.id,
        playerName: player.name,
        power,
        skinId: player.diceSkin,
      })
    })

    this.onMessage('player_activity', (client) => {
      if (this.status !== 'playing' || this.pausedByHost || !this.gameState) return
      if (this.gameState.phase === 'game_over') return
      const seat = this.seats.find((s) => s.sessionId === client.sessionId)
      if (!seat || seat.isBot || !seat.connected) return

      const pendingHumanId = getPendingHumanActorId(this.gameState)
      if (!pendingHumanId || seat.playerId !== pendingHumanId) return
      if (this.afkTurnPlayerId === pendingHumanId) return
      if (this.tradeComposingPlayerId === pendingHumanId) return

      const now = Date.now()
      if (now - this.lastHumanActivityAt < 1500 && this.turnDeadlineAt !== null) return
      this.lastHumanActivityAt = now
      this.armPendingHumanAfkTimer(0)
      if (
        now - this.lastAfkSyncBroadcastAt >= 2000 ||
        (this.turnDeadlineAt !== null && this.turnDeadlineAt - now > AFK_TURN_TIMEOUT_MS - 3000)
      ) {
        this.lastAfkSyncBroadcastAt = now
        this.broadcastAfkTimerSync()
      }
    })

    this.onMessage<{ action: GameAction; rollPower?: number; expectedSeq?: number }>(
      'game_action',
      (client, payload) => {
        if (this.status !== 'playing' || this.pausedByHost || !this.gameState || !payload?.action) {
          return
        }
        const seat = this.seats.find((s) => s.sessionId === client.sessionId)
        if (!seat) return

        // Enforce authoritative player identity (client cannot impersonate another seat)
        const action: GameAction = { ...payload.action, playerId: seat.playerId }

        if (action.type === 'ROLL_DICE') {
          if (typeof payload.expectedSeq === 'number' && payload.expectedSeq !== this.actionSeq) {
            return
          }
          const now = Date.now()
          const lastRollAt = this.lastRollClientAt.get(client.sessionId) ?? 0
          if (now - lastRollAt < 1100) {
            return
          }
          this.lastRollClientAt.set(client.sessionId, now)
        }

        // Reset active AFK auto-finish if real human submits an action
        this.afkTurnPlayerId = null
        this.afkTurnNumber = -1
        this.applyAuthoritativeAction(action, payload.rollPower)
      },
    )

    this.onMessage<{ text?: string; emote?: string; mentionedPlayerIds?: string[] }>(
      'chat',
      (client, payload) => {
        const seat = this.seats.find((s) => s.sessionId === client.sessionId)
        const pending = seat
          ? null
          : this.pendingClaimants.find((c) => c.sessionId === client.sessionId)
        if (!seat && !pending) return

        const cleanText = typeof payload.text === 'string' ? payload.text.trim().slice(0, 140) : ''
        const cleanEmote = typeof payload.emote === 'string' ? payload.emote.trim().slice(0, 8) : ''
        if (!cleanText && !cleanEmote) return

        const activeSeats = this.seats.slice(0, this.maxSeats).filter((s) => s.filled)
        const validIds = new Set(activeSeats.map((s) => s.playerId))
        const mentionedSet = new Set<string>()
        if (Array.isArray(payload.mentionedPlayerIds)) {
          for (const rawId of payload.mentionedPlayerIds) {
            if (typeof rawId === 'string' && validIds.has(rawId)) {
              mentionedSet.add(rawId)
            }
          }
        }
        if (cleanText) {
          const lowerText = cleanText.toLowerCase()
          if (/@(semua|all)\b/i.test(cleanText)) {
            for (const s of activeSeats) {
              if (s.playerId !== seat?.playerId) mentionedSet.add(s.playerId)
            }
          } else {
            for (const s of activeSeats) {
              const targetTag = `@${s.name.toLowerCase()}`
              if (lowerText.includes(targetTag)) {
                mentionedSet.add(s.playerId)
              }
            }
          }
        }

        const msg: ChatMessage = {
          id: `chat-${++this.chatSeq}`,
          playerId: seat?.playerId ?? client.sessionId,
          senderName: seat?.name ?? pending?.name ?? 'Pemain',
          senderColor: seat?.color ?? '#38bdf8',
          text: cleanText,
          emote: cleanEmote || undefined,
          mentionedPlayerIds: mentionedSet.size > 0 ? Array.from(mentionedSet) : undefined,
          timestamp: Date.now(),
        }
        this.chatMessages = [...this.chatMessages.slice(-(MAX_CHAT_HISTORY - 1)), msg]
        for (const targetClient of this.clients) {
          if (!this.spectatorSessionIds.has(targetClient.sessionId)) {
            targetClient.send('chat_message', msg)
          }
        }
      },
    )

    this.onMessage('request_sync', (client) => {
      if (this.spectatorSessionIds.has(client.sessionId)) {
        client.send('welcome', {
          roomId: this.roomId,
          sessionId: client.sessionId,
          playerId: '',
          isSpectator: true,
        } satisfies RoomWelcomePayload)
        client.send('room_snapshot', this.getSnapshot(true))
        return
      }
      const seat = this.seats.find((s) => s.sessionId === client.sessionId)
      const pending = seat
        ? null
        : this.pendingClaimants.find((c) => c.sessionId === client.sessionId)
      if (!seat && !pending) return
      client.send('welcome', {
        roomId: this.roomId,
        sessionId: client.sessionId,
        playerId: seat?.playerId ?? '',
      })
      if (this.pausedByHost) {
        client.send('session_paused', this.buildPausedPayload())
      }
      client.send('room_snapshot', this.getSnapshot(false))
    })

    this.onMessage('create_handoff_token', (client) => {
      if (this.pausedByHost || this.supersededByResumedRoom) return
      const seat = this.seats.find(
        (s) => s.seatIndex < this.maxSeats && s.sessionId === client.sessionId,
      )
      if (!seat) return

      const now = Date.now()
      for (const [tok, info] of this.handoffTokens.entries()) {
        if (info.expiresAt <= now || info.playerId === seat.playerId) {
          this.handoffTokens.delete(tok)
        }
      }

      const handoffToken = randomBytes(18).toString('base64url')
      const expiresAt = now + 5 * 60 * 1000
      this.handoffTokens.set(handoffToken, { playerId: seat.playerId, expiresAt })

      const payload: RoomHandoffTokenPayload = {
        roomId: this.roomId,
        playerId: seat.playerId,
        handoffToken,
        expiresAt,
      }
      client.send('handoff_token', payload)
    })
  }

  private authorizeSeatResumeKey(playerId: string, resumeKey: string) {
    for (const [otherPid, keySet] of this.seatAuthorizedKeys.entries()) {
      if (otherPid !== playerId) {
        keySet.delete(resumeKey)
      }
    }
    this.seatResumeKeys.set(playerId, resumeKey)
    let set = this.seatAuthorizedKeys.get(playerId)
    if (!set) {
      set = new Set<string>()
      this.seatAuthorizedKeys.set(playerId, set)
    }
    set.add(resumeKey)
  }

  private clearSeatResumeKeys(playerId: string) {
    this.seatResumeKeys.delete(playerId)
    this.seatAuthorizedKeys.delete(playerId)
  }

  private findSeatByResumeKey(resumeKey: string): RoomSeat | undefined {
    const primaryEntry = [...this.seatResumeKeys.entries()].find(([, key]) => key === resumeKey)
    if (primaryEntry) {
      return this.seats.find((s) => s.seatIndex < this.maxSeats && s.playerId === primaryEntry[0])
    }
    for (const [playerId, keySet] of this.seatAuthorizedKeys.entries()) {
      if (keySet.has(resumeKey)) {
        return this.seats.find((s) => s.seatIndex < this.maxSeats && s.playerId === playerId)
      }
    }
    return undefined
  }

  private clearBotTakeoverTimer(playerId: string) {
    const t = this.botTakeoverTimers.get(playerId)
    if (t) {
      clearTimeout(t)
      this.botTakeoverTimers.delete(playerId)
    }
  }

  private restoreHumanSeat(
    seat: RoomSeat,
    client: Client,
    options?: { skipLog?: boolean; handoffMethod?: 'qr' | 'reclaim' },
  ) {
    this.clearBotTakeoverTimer(seat.playerId)
    if (this.afkTurnPlayerId === seat.playerId) {
      this.afkTurnPlayerId = null
      this.afkTurnNumber = -1
    }
    const prevSession = seat.sessionId
    if (prevSession && prevSession !== client.sessionId) {
      const staleClient = this.clients.find((c) => c.sessionId === prevSession)
      if (staleClient) {
        const handedOffPayload: RoomHandedOffPayload = {
          roomId: this.roomId,
          playerId: seat.playerId,
          message:
            options?.handoffMethod === 'qr'
              ? 'Permainan dipindahkan via QR ke perangkat lain.'
              : 'Akunmu aktif di perangkat/tab lain.',
        }
        staleClient.send('device_handed_off', handedOffPayload)
        setTimeout(() => {
          try {
            staleClient.leave(CloseCode.CONSENTED)
          } catch {
            // Ignore if already closed
          }
        }, 80)
      }
    }
    seat.sessionId = client.sessionId
    seat.isBot = false
    seat.filled = true
    seat.connected = true

    if (this.gameState) {
      const logEntry =
        options?.handoffMethod === 'qr'
          ? `${seat.name} berpindah bermain ke perangkat lain via QR.`
          : `${seat.name} tersambung kembali!`
      this.gameState = {
        ...this.gameState,
        players: this.gameState.players.map((p) =>
          p.id === seat.playerId ? { ...p, isBot: false } : p,
        ),
        logs: options?.skipLog ? this.gameState.logs : [logEntry, ...this.gameState.logs].slice(0, 40),
      }
    }

    if (!this.hostSessionId || this.hostSessionId === prevSession) {
      this.hostSessionId = client.sessionId
    } else {
      const currentHostConnected =
        this.seats.some((s) => s.sessionId === this.hostSessionId && s.connected) ||
        this.pendingClaimants.some((c) => c.sessionId === this.hostSessionId && c.connected)
      if (!currentHostConnected) {
        this.hostSessionId = client.sessionId
      }
    }
  }

  private addPendingClaimant(client: Client, name: string, resumeKey: string) {
    if (resumeKey) {
      for (let i = this.pendingClaimants.length - 1; i >= 0; i -= 1) {
        const existing = this.pendingClaimants[i]
        if (existing.resumeKey === resumeKey) {
          if (existing.sessionId !== client.sessionId) {
            const stale = this.clients.find((c) => c.sessionId === existing.sessionId)
            stale?.leave(CloseCode.CONSENTED)
          }
          this.pendingClaimants.splice(i, 1)
        }
      }
    }
    const alreadyIdx = this.pendingClaimants.findIndex((c) => c.sessionId === client.sessionId)
    if (alreadyIdx !== -1) {
      this.pendingClaimants[alreadyIdx].connected = true
      this.pendingClaimants[alreadyIdx].name = name
      this.pendingClaimants[alreadyIdx].resumeKey = resumeKey
      return
    }
    this.pendingClaimants.push({
      sessionId: client.sessionId,
      name,
      resumeKey,
      connected: true,
    })
  }

  onJoin(client: Client, options: ClientJoinOptions = {}) {
    if (this.supersededByResumedRoom || (this.status === 'playing' && this.pausedByHost)) {
      throw new Error('Sesi room ini telah disimpan & dijeda. Lanjutkan dari daftar Sesi Tersimpan.')
    }

    // Strict read-only Spectator mode (no login required, never touches seats or game state)
    if (options.spectate) {
      if (this.status !== 'playing' || !this.gameState) {
        throw new Error('Room ini belum memulai pertandingan untuk ditonton.')
      }
      if (this.spectatorSessionIds.size >= 24) {
        throw new Error('Kapasitas penonton di room ini sedang penuh.')
      }
      this.spectatorSessionIds.add(client.sessionId)
      client.send('welcome', {
        roomId: this.roomId,
        sessionId: client.sessionId,
        playerId: '',
        isSpectator: true,
      } satisfies RoomWelcomePayload)
      client.send('room_snapshot', this.getSnapshot(true))
      this.broadcastSnapshot()
      return
    }

    const superAdminLower = (process.env.SUPERADMIN_USERNAME ?? '').trim().toLowerCase()
    if (superAdminLower) {
      const tokenProfile = options.authToken
        ? defaultLeaderboardStore.getProfileByToken(options.authToken)
        : null
      const candidateName = (tokenProfile?.username ?? options.name ?? '').trim().toLowerCase()
      if (candidateName && candidateName === superAdminLower) {
        throw new Error(
          'Akun Superadmin khusus manajemen portal dan tidak dapat ikut bermain Monopoly.',
        )
      }
    }

    // 0. Check one-time QR Handoff Token (allows switching to phone & authorizing return back later)
    if (options.handoffToken) {
      const tokenData = this.handoffTokens.get(options.handoffToken)
      this.handoffTokens.delete(options.handoffToken)
      if (!tokenData || Date.now() > tokenData.expiresAt) {
        throw new Error('Kode QR handoff sudah kedaluwarsa atau sudah digunakan. Buat ulang QR baru.')
      }
      const qrSeat = this.seats.find(
        (s) => s.seatIndex < this.maxSeats && s.playerId === tokenData.playerId,
      )
      if (!qrSeat) {
        throw new Error('Kursi pemain tidak ditemukan.')
      }
      if (options.resumeKey) {
        this.authorizeSeatResumeKey(qrSeat.playerId, options.resumeKey)
      }
      this.savedSeatBindings = this.savedSeatBindings.map((b) =>
        b.playerId === qrSeat.playerId
          ? { ...b, wasBot: false, resumeKey: options.resumeKey || b.resumeKey }
          : b,
      )
      this.restoreHumanSeat(qrSeat, client, { handoffMethod: 'qr' })
      client.send('welcome', {
        roomId: this.roomId,
        sessionId: client.sessionId,
        playerId: qrSeat.playerId,
      })
      if (this.status === 'playing') {
        this.persistSession('autosave')
        this.scheduleNextBotStep(700)
      }
      this.broadcastSnapshot()
      return
    }

    // 1. Check resumeKey (handles F5 refresh, active match reclaim, kicked player rejoin, or Desktop<->Phone return)
    let matchedSeat: RoomSeat | undefined
    if (options.resumeKey) {
      matchedSeat = this.findSeatByResumeKey(options.resumeKey)
    }
    if (!matchedSeat && this.status === 'playing' && options.authToken) {
      const authProfile = defaultLeaderboardStore.getProfileByToken(options.authToken)
      if (authProfile) {
        const lowerUser = authProfile.username.toLowerCase()
        matchedSeat = this.seats.find((s) => {
          if (s.seatIndex >= this.maxSeats || s.connected) return false
          if (s.accountUsername?.toLowerCase() !== lowerUser) return false
          const binding = this.savedSeatBindings.find((b) => b.playerId === s.playerId)
          return binding ? !binding.wasBot : !s.isBot
        })
      }
    }

    if (matchedSeat) {
      this.authorizeSeatResumeKey(matchedSeat.playerId, options.resumeKey ?? '')
      this.restoreHumanSeat(matchedSeat, client, { handoffMethod: 'reclaim' })
      client.send('welcome', {
        roomId: this.roomId,
        sessionId: client.sessionId,
        playerId: matchedSeat.playerId,
      })
      if (this.status === 'playing') {
        this.persistSession('autosave')
        this.scheduleNextBotStep(700)
      }
      this.broadcastSnapshot()
      return
    }

    const hasReclaimableHumanSeat =
      this.status === 'playing' &&
      this.seats.some((s) => {
        if (s.seatIndex >= this.maxSeats || s.connected) return false
        const binding = this.savedSeatBindings.find((b) => b.playerId === s.playerId)
        return binding ? !binding.wasBot : !s.isBot
      })

    // Reject new strangers once match is running with all human seats connected
    if (this.status === 'playing' && !hasReclaimableHumanSeat) {
      throw new Error('Pertandingan sudah berjalan.')
    }

    // Resumed waiting room OR mid-game device-switch reclaim: hold in pendingClaimants so player picks their seat
    if (this.isResumedRoom || hasReclaimableHumanSeat) {
      const claimantName =
        typeof options.name === 'string' && options.name.trim()
          ? options.name.trim().slice(0, 20)
          : 'Pemain'
      this.addPendingClaimant(client, claimantName, options.resumeKey ?? '')
      if (!this.hostSessionId && this.isResumedRoom && this.status === 'waiting') {
        this.hostSessionId = client.sessionId
      }
      client.send('welcome', {
        roomId: this.roomId,
        sessionId: client.sessionId,
        playerId: '',
      })
      this.broadcastSnapshot()
      return
    }

    // 2. Normal lobby join
    let seat = this.seats.find((s) => s.sessionId === client.sessionId)
    if (!seat) {
      seat =
        this.seats.find(
          (s) => s.seatIndex < this.maxSeats && s.sessionId === null && !s.isBot,
        ) ?? this.seats.find((s) => s.seatIndex < this.maxSeats && s.sessionId === null)
    }

    if (!seat) {
      throw new Error('Room penuh.')
    }

    this.clearBotTakeoverTimer(seat.playerId)
    seat.sessionId = client.sessionId
    seat.isBot = false
    seat.filled = true
    seat.connected = true
    if (options.resumeKey) {
      this.authorizeSeatResumeKey(seat.playerId, options.resumeKey)
    }

    if (typeof options.name === 'string' && options.name.trim()) {
      seat.name = options.name.trim().slice(0, 20)
    } else if (seat.name.startsWith('Bot ')) {
      seat.name = `Pemain ${seat.seatIndex + 1}`
    }
    const authProfile = options.authToken
      ? defaultLeaderboardStore.getProfileByToken(options.authToken)
      : null
    if (authProfile) {
      const duplicateAccountSeat = this.seats.find(
        (s) =>
          s.seatIndex < this.maxSeats &&
          s.playerId !== seat.playerId &&
          s.sessionId !== null &&
          s.accountUsername?.toLowerCase() === authProfile.username.toLowerCase(),
      )
      if (duplicateAccountSeat) {
        throw new Error(`Akun @${authProfile.username} sudah bergabung di room ini.`)
      }
      seat.accountUsername = authProfile.username
      seat.name = authProfile.username
      seat.diceSkin = authProfile.equippedDice
      seat.careerTitle = authProfile.dominantTitle ?? null
    } else {
      seat.accountUsername = null
      seat.diceSkin = normalizeDiceSkinId(options.diceSkin)
      seat.careerTitle = null
    }
    if (this.gameConfig.teamMode) {
      const tid = normalizeTeamId(seat.teamId, seat.seatIndex)
      seat.teamId = tid
      seat.color = this.teamColors[tid] ?? DEFAULT_TEAM_COLORS[tid]
    } else if (
      typeof options.color === 'string' &&
      /^#[0-9a-fA-F]{6}$/.test(options.color) &&
      !this.isColorTaken(options.color, seat.playerId)
    ) {
      seat.color = options.color
    } else {
      seat.color = pickUnusedColor(this.getUsedColors(seat.playerId), seat.color)
    }
    if (options.token && VALID_TOKENS.includes(options.token)) {
      seat.token = options.token
    }

    if (!this.hostSessionId) {
      this.hostSessionId = client.sessionId
      if (!this.hostAccountUsername) {
        this.hostAccountUsername = seat.accountUsername ?? seat.name
      }
    }

    client.send('welcome', {
      roomId: this.roomId,
      sessionId: client.sessionId,
      playerId: seat.playerId,
    })
    this.broadcastSnapshot()
  }

  onDrop(client: Client) {
    const pending = this.pendingClaimants.find((c) => c.sessionId === client.sessionId)
    if (pending) {
      pending.connected = false
      this.allowReconnection(client, WAITING_RECONNECT_WINDOW_SEC)
      this.broadcastSnapshot()
      return
    }

    const seat = this.seats.find((s) => s.sessionId === client.sessionId)
    if (!seat) return

    seat.connected = false
    if (this.tradeComposingPlayerId === seat.playerId) {
      this.tradeComposingPlayerId = null
    }

    const timeoutSec =
      this.status === 'playing' ? PLAYING_RECONNECT_WINDOW_SEC : WAITING_RECONNECT_WINDOW_SEC
    this.allowReconnection(client, timeoutSec)

    if (this.status === 'playing') {
      const anyHumanConnected = this.seats.some((s) => s.filled && !s.isBot && s.connected)
      if (this.pausedByHost || !anyHumanConnected) {
        // Nobody is online or Host already paused -> stop bots & preserve exact human state
        this.stopAllTimers()
        this.persistSession(this.pausedByHost ? 'manual_host' : 'all_disconnected')
      } else {
        // Other humans are still actively playing -> let Bot temporarily play after 25s
        this.clearBotTakeoverTimer(seat.playerId)
        const takeoverTimer = setTimeout(() => {
          this.botTakeoverTimers.delete(seat.playerId)
          if (this.status !== 'playing' || this.pausedByHost || seat.connected) return
          const stillHasHuman = this.seats.some((s) => s.filled && !s.isBot && s.connected)
          if (!stillHasHuman) {
            this.stopAllTimers()
            this.persistSession('all_disconnected')
            return
          }
          seat.isBot = true
          if (this.afkTurnPlayerId === seat.playerId) {
            this.afkTurnPlayerId = null
            this.afkTurnNumber = -1
          }
          if (seat.sessionId && this.hostSessionId === seat.sessionId) {
            this.reassignHostIfNeeded(seat.sessionId)
          }
          if (this.gameState) {
            this.gameState = {
              ...this.gameState,
              players: this.gameState.players.map((p) =>
                p.id === seat.playerId ? { ...p, isBot: true } : p,
              ),
              logs: [
                `${seat.name} sementara digantikan Bot AI sambil menunggu kembali.`,
                ...this.gameState.logs,
              ].slice(0, 40),
            }
          }
          this.scheduleNextBotStep(650)
          this.broadcastSnapshot()
        }, BOT_TAKEOVER_DELAY_MS)
        this.botTakeoverTimers.set(seat.playerId, takeoverTimer)
      }
    }

    this.broadcastSnapshot()
  }

  onReconnect(client: Client) {
    const pending = this.pendingClaimants.find((c) => c.sessionId === client.sessionId)
    if (pending) {
      pending.connected = true
      client.send('welcome', {
        roomId: this.roomId,
        sessionId: client.sessionId,
        playerId: '',
      })
      this.broadcastSnapshot()
      return
    }

    const seat = this.seats.find((s) => s.sessionId === client.sessionId)
    if (!seat) return

    this.restoreHumanSeat(seat, client)
    client.send('welcome', {
      roomId: this.roomId,
      sessionId: client.sessionId,
      playerId: seat.playerId,
    })
    if (this.pausedByHost) {
      client.send('session_paused', this.buildPausedPayload())
    }
    if (this.status === 'playing' && !this.pausedByHost) {
      this.scheduleNextBotStep(700)
    }
    this.broadcastSnapshot()
  }

  async onLeave(client: Client, code?: number) {
    if (this.spectatorSessionIds.has(client.sessionId)) {
      this.spectatorSessionIds.delete(client.sessionId)
      this.broadcastSnapshot()
      return
    }
    const pendingIdx = this.pendingClaimants.findIndex((c) => c.sessionId === client.sessionId)
    if (pendingIdx !== -1) {
      this.pendingClaimants.splice(pendingIdx, 1)
      this.reassignHostIfNeeded(client.sessionId)
      this.broadcastSnapshot()
      return
    }

    const seat = this.seats.find((s) => s.sessionId === client.sessionId)
    if (!seat) return

    this.clearBotTakeoverTimer(seat.playerId)
    seat.connected = false
    if (this.tradeComposingPlayerId === seat.playerId) {
      this.tradeComposingPlayerId = null
    }

    if (this.status === 'waiting') {
      seat.sessionId = null
      if (this.isResumedRoom) {
        const binding = this.savedSeatBindings.find((b) => b.playerId === seat.playerId)
        seat.isBot = binding?.wasBot ?? false
        seat.filled = binding?.wasBot ?? false
      } else {
        if (code === CloseCode.CONSENTED) {
          this.clearSeatResumeKeys(seat.playerId)
        }
        seat.isBot = false
        seat.filled = false
        seat.name = `Pemain ${seat.seatIndex + 1}`
      }
      this.reassignHostIfNeeded(client.sessionId)
      this.broadcastSnapshot()
      return
    }

    // Playing state: check if any OTHER human remains connected
    const anyHumanStillConnected = this.seats.some(
      (s) => s.sessionId !== null && s.sessionId !== client.sessionId && !s.isBot && s.connected,
    )

    if (this.pausedByHost || !anyHumanStillConnected) {
      // Auto-pause & save: do NOT convert remaining human seats to Bot AI overnight
      this.stopAllTimers()
      seat.sessionId = null
      seat.isBot = false
      if (!this.pausedByHost && this.gameState) {
        this.gameState = {
          ...this.gameState,
          logs: [
            'Semua pemain keluar — sesi otomatis disimpan & dijeda untuk dilanjut nanti.',
            ...this.gameState.logs,
          ].slice(0, 40),
        }
      }
      this.persistSession(this.pausedByHost ? 'manual_host' : 'all_disconnected')
      this.reassignHostIfNeeded(client.sessionId)
      this.broadcastSnapshot()
      return
    }

    // Other humans are still playing -> hand control to Bot AI so match isn't soft-locked
    if (code === CloseCode.CONSENTED) {
      this.clearSeatResumeKeys(seat.playerId)
      seat.accountUsername = null
    }
    seat.sessionId = null
    seat.isBot = true
    if (this.afkTurnPlayerId === seat.playerId) {
      this.afkTurnPlayerId = null
      this.afkTurnNumber = -1
    }
    if (this.gameState) {
      this.gameState = {
        ...this.gameState,
        players: this.gameState.players.map((p) =>
          p.id === seat.playerId ? { ...p, isBot: true } : p,
        ),
        logs: [`${seat.name} keluar — diambil alih oleh Bot AI.`, ...this.gameState.logs].slice(
          0,
          40,
        ),
      }
    }
    this.persistSession('autosave')
    this.reassignHostIfNeeded(client.sessionId)
    this.scheduleNextBotStep(750)
    this.broadcastSnapshot()
  }

  onDispose() {
    this.flushPendingPersist()
    this.stopAllTimers()
    this.handoffTokens.clear()
    this.seatAuthorizedKeys.clear()
    this.lastRollClientAt.clear()
    this.spectatorSessionIds.clear()
    if (MonopolyRoom.liveRooms.get(this.roomId) === this) {
      MonopolyRoom.liveRooms.delete(this.roomId)
    }
    if (this.saveId && MonopolyRoom.activeRoomsBySaveId.get(this.saveId) === this) {
      MonopolyRoom.activeRoomsBySaveId.delete(this.saveId)
    }
  }

  private applyAuthoritativeAction(
    action: GameAction,
    rollPower?: number,
    options?: { isAfkAuto?: boolean },
  ) {
    if (!this.gameState || this.pausedByHost) return
    const result = gameReducer(this.gameState, action)
    if (result.state === this.gameState && result.events.length === 0) return

    const wasComposing = this.tradeComposingPlayerId !== null
    this.gameState = result.state
    this.tradeComposingPlayerId = null
    if (!options?.isAfkAuto) {
      // Any genuine human action ends AFK state cleanly
      this.afkTurnPlayerId = null
      this.afkTurnNumber = -1
    }
    this.schedulePersistSession('autosave')

    if (wasComposing) {
      this.broadcast('trade_composing', { playerId: null })
    }

    // Give clients enough time for dice + hop animations before scheduling next Bot/AFK step
    const moveSteps = result.events
      .filter((e) => e.type === 'TOKEN_MOVED')
      .reduce((acc, e) => acc + Math.abs(e.steps), 0)
    const baseWait =
      action.type === 'ROLL_DICE'
        ? 1400 + moveSteps * 170
        : moveSteps > 0
          ? 900 + moveSteps * 170
          : 650
    const waitMs =
      result.state.phase === 'awaiting_card_reveal' ? Math.max(baseWait, 2400) : baseWait
    this.scheduleNextBotStep(waitMs)

    const payload: RoomActionResultPayload = {
      seq: ++this.actionSeq,
      state: result.state,
      events: result.events,
      rollPower: action.type === 'ROLL_DICE' ? (rollPower ?? 0.45) : undefined,
      turnRemainingMs:
        this.turnDeadlineAt !== null ? Math.max(0, this.turnDeadlineAt - Date.now()) : null,
      afkTurnPlayerId: this.afkTurnPlayerId,
    }
    this.broadcast('action_result', payload)

    if (result.state.phase === 'game_over') {
      this.recordAndBroadcastVictory(false)
    }

    this.syncDuelTimeoutTimer()
    this.syncCodingTimeoutTimer()
  }

  private syncCodingTimeoutTimer() {
    if (this.codingTimer) {
      clearTimeout(this.codingTimer)
      this.codingTimer = null
    }
    const pending = this.gameState?.pendingCodingChallenge
    if (
      this.status !== 'playing' ||
      this.pausedByHost ||
      !pending ||
      !pending.deadlineAt
    ) {
      return
    }
    const delayMs = Math.max(250, pending.deadlineAt - Date.now() + 250)
    this.codingTimer = setTimeout(() => {
      this.codingTimer = null
      if (!this.gameState || this.status !== 'playing' || this.pausedByHost) return
      if (!this.gameState.pendingCodingChallenge) return
      this.applyAuthoritativeAction({ type: 'TIMEOUT_CODING_CHALLENGE' })
    }, delayMs)
  }

  private syncDuelTimeoutTimer() {
    if (this.duelTimer) {
      clearTimeout(this.duelTimer)
      this.duelTimer = null
    }
    const duel = this.gameState?.pendingDuel
    if (
      this.status !== 'playing' ||
      this.pausedByHost ||
      !duel ||
      duel.status !== 'choosing' ||
      !duel.deadlineAt
    ) {
      return
    }
    const delayMs = Math.max(250, duel.deadlineAt - Date.now() + 200)
    this.duelTimer = setTimeout(() => {
      this.duelTimer = null
      if (!this.gameState || this.status !== 'playing' || this.pausedByHost) return
      if (this.gameState.pendingDuel?.status !== 'choosing') return
      this.applyAuthoritativeAction({ type: 'TIMEOUT_DUEL' })
    }, delayMs)
  }

  private recordAndBroadcastVictory(_allowSoloDevTest: boolean) {
    if (!this.gameState || this.gameState.phase !== 'game_over' || this.matchRecorded) {
      return
    }
    this.matchRecorded = true
    const activeSeats = this.seats.slice(0, this.maxSeats).filter((s) => s.filled)
    const humanSeats = activeSeats.filter((s) => Boolean(s.accountUsername))
    const humanUsernames = humanSeats
      .map((s) => s.accountUsername)
      .filter((u): u is string => Boolean(u))
    const winnerSeat = activeSeats.find((s) => s.playerId === this.gameState?.winnerId)
    const winnerPlayer = this.gameState.players.find((p) => p.id === this.gameState?.winnerId)
    const winnerTeamId = this.gameState.config.teamMode ? this.gameState.winnerTeamId ?? null : null
    const winningTeamSeats =
      winnerTeamId !== null
        ? activeSeats.filter((s) => !s.isBot && s.accountUsername && s.teamId === winnerTeamId)
        : winnerSeat && !winnerSeat.isBot && winnerSeat.accountUsername
          ? [winnerSeat]
          : []
    const winnerUsernames = winningTeamSeats
      .map((s) => s.accountUsername)
      .filter((u): u is string => Boolean(u))
    const winnerAccount = winnerUsernames[0] ?? null

    // In Team Mode, require human players on at least 2 distinct teams (no co-op vs bot farming)
    const distinctHumanTeams = new Set(
      humanSeats.map((s) => s.teamId ?? 'team_1'),
    )
    const isEligibleMultiplayer =
      humanUsernames.length >= 2 &&
      (!this.gameState.config.teamMode || distinctHumanTeams.size >= 2)

    const matchAwards = computeMatchTitles(this.gameState)
    const playerTitles: Record<string, PlayerTitleId> = {}
    for (const s of activeSeats) {
      if (!s.isBot && s.accountUsername) {
        const award = matchAwards[s.playerId]
        if (award) {
          playerTitles[s.accountUsername] = award.titleId
        }
      }
    }

    const matchId =
      this.matchId ?? `match-${this.roomId}-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const outcome = isEligibleMultiplayer
      ? defaultLeaderboardStore.recordMultiplayerMatchResult({
          matchId,
          roomCode: this.roomId,
          humanUsernames,
          winnerUsername: winnerAccount,
          winnerUsernames,
          playerCount: this.gameState.players.length,
          turnNumber: this.gameState.turnNumber,
          playerTitles,
          allowSoloDevTest: false,
        })
      : {
          recorded: false,
          eligibleForGacha: false,
          humanCount: humanUsernames.length,
          winnerUsername: null,
        }

    if (outcome.recorded) {
      for (const s of activeSeats) {
        if (!s.isBot && s.accountUsername) {
          const refreshed = defaultLeaderboardStore.getProfileByUsername(s.accountUsername)
          if (refreshed) {
            s.careerTitle = refreshed.dominantTitle ?? null
            const gp = this.gameState.players.find((p) => p.id === s.playerId)
            if (gp) {
              gp.careerTitle = refreshed.dominantTitle ?? null
            }
          }
        }
      }
    }

    if (outcome.recorded && outcome.winnerUsername && winnerAccount) {
      const entries: VictoryGachaEntry[] = winningTeamSeats.map((s) => {
        const outEntry = outcome.winnerEntries?.find(
          (e) => e.username.toLowerCase() === s.accountUsername!.toLowerCase(),
        )
        const eligible = outEntry ? outEntry.eligibleForGacha : outcome.eligibleForGacha
        return {
          playerId: s.playerId,
          username: outEntry?.username ?? s.accountUsername!,
          eligible,
          status: eligible ? 'ready' : 'complete',
          unlockedDiceId: null,
        }
      })
      const primaryEntry = entries[0]
      this.victoryGacha = {
        matchId,
        winnerPlayerId: primaryEntry?.playerId ?? this.gameState.winnerId ?? '',
        winnerUsername: primaryEntry?.username ?? outcome.winnerUsername,
        eligible: outcome.eligibleForGacha,
        status: outcome.eligibleForGacha ? 'ready' : 'complete',
        unlockedDiceId: null,
        entries,
      }
    } else {
      this.victoryGacha = {
        matchId,
        winnerPlayerId: this.gameState.winnerId ?? '',
        winnerUsername: winnerAccount ?? winnerPlayer?.name ?? 'Pemenang',
        eligible: false,
        status: 'complete',
        unlockedDiceId: null,
        reason:
          outcome.humanCount < 2
            ? 'Leaderboard & Gacha hanya dihitung jika minimal ada 2 pemain manusia.'
            : 'Hanya pemenang manusia yang membuka gacha dadu.',
      }
    }
    this.broadcast('victory_gacha_update', this.victoryGacha)
  }

  private broadcastAfkTimerSync() {
    this.broadcast('afk_timer_sync', {
      turnRemainingMs:
        this.turnDeadlineAt !== null ? Math.max(0, this.turnDeadlineAt - Date.now()) : null,
      afkTurnPlayerId: this.afkTurnPlayerId,
    })
  }

  private armPendingHumanAfkTimer(delayMs: number) {
    if (this.afkTimer) {
      clearTimeout(this.afkTimer)
      this.afkTimer = null
    }
    if (this.duelTimer) {
      clearTimeout(this.duelTimer)
      this.duelTimer = null
    }
    if (this.codingTimer) {
      clearTimeout(this.codingTimer)
      this.codingTimer = null
    }
    this.turnDeadlineAt = null

    if (
      this.status !== 'playing' ||
      this.pausedByHost ||
      !this.gameState ||
      this.gameState.phase === 'game_over'
    ) {
      return
    }

    const anyHumanConnected = this.seats.some((s) => s.filled && !s.isBot && s.connected)
    if (!anyHumanConnected || decideBotAction(this.gameState)) return

    const pendingHumanId = getPendingHumanActorId(this.gameState)
    if (!pendingHumanId) return

    // Never rush, countdown, or auto-bankrupt a player at risk of bankruptcy
    // (resolving debt, amnesty, or facing rent >= available cash) so they can think calmly!
    if (isActorOnBrinkOfBankruptcy(this.gameState, pendingHumanId)) {
      if (this.afkTurnPlayerId === pendingHumanId) {
        this.afkTurnPlayerId = null
        this.afkTurnNumber = -1
      }
      return
    }

    if (this.afkTurnPlayerId && this.afkTurnPlayerId === pendingHumanId) {
      // Already in AFK auto-finish mode for this turn: finish doubles & skip purchases quickly
      const stepDelay = Math.max(delayMs, 650)
      this.afkTimer = setTimeout(() => {
        this.afkTimer = null
        if (!this.gameState || this.status !== 'playing' || this.pausedByHost) return
        if (decideBotAction(this.gameState)) return
        const freshAction = decideAfkTurnAction(this.gameState)
        if (!freshAction) return
        this.applyAuthoritativeAction(freshAction, 0.45, { isAfkAuto: true })
      }, stepDelay)
      return
    }

    // Pause AFK auto-roll while the active player is composing a Trade offer
    if (this.tradeComposingPlayerId === pendingHumanId) {
      return
    }

    // If the active player was just sent to Jail and is now on awaiting_end_turn,
    // auto-end their turn smoothly after animations so other players don't have to wait!
    const currentTurnPlayer = this.gameState.players[this.gameState.currentPlayerIndex]
    if (
      this.gameState.phase === 'awaiting_end_turn' &&
      currentTurnPlayer &&
      currentTurnPlayer.id === pendingHumanId &&
      currentTurnPlayer.inJail &&
      !currentTurnPlayer.bankrupt
    ) {
      const autoEndDelay = Math.max(delayMs, 1100)
      this.turnDeadlineAt = Date.now() + autoEndDelay
      this.afkTimer = setTimeout(() => {
        this.afkTimer = null
        this.turnDeadlineAt = null
        if (!this.gameState || this.status !== 'playing' || this.pausedByHost) return
        if (this.gameState.phase !== 'awaiting_end_turn') return
        const cur = this.gameState.players[this.gameState.currentPlayerIndex]
        if (!cur || !cur.inJail || cur.bankrupt) return
        if (this.tradeComposingPlayerId === cur.id) return
        this.applyAuthoritativeAction({ type: 'END_TURN', playerId: cur.id }, 0.45, {
          isAfkAuto: true,
        })
      }, autoEndDelay)
      return
    }

    // Use a shorter 12s timeout when stuck on "Akhiri Giliran", and 30s for active decisions (roll/buy/debt)
    const isEndTurnPhase = this.gameState.phase === 'awaiting_end_turn'
    const phaseTimeoutMs = isEndTurnPhase ? AFK_END_TURN_TIMEOUT_MS : AFK_TURN_TIMEOUT_MS
    const totalDelayMs = Math.max(0, delayMs) + phaseTimeoutMs
    this.turnDeadlineAt = Date.now() + totalDelayMs
    this.afkTimer = setTimeout(() => {
      this.afkTimer = null
      this.turnDeadlineAt = null
      if (!this.gameState || this.status !== 'playing' || this.pausedByHost) return
      if (decideBotAction(this.gameState)) return
      const actorId = getPendingHumanActorId(this.gameState)
      if (!actorId || this.tradeComposingPlayerId === actorId) return
      const freshAction = decideAfkTurnAction(this.gameState)
      if (!freshAction) return

      const actorPlayer = this.gameState.players.find((p) => p.id === actorId)
      const turnPlayerId = this.gameState.players[this.gameState.currentPlayerIndex]?.id
      if (actorId === turnPlayerId && this.gameState.phase !== 'choosing_skills') {
        this.afkTurnPlayerId = actorId
        this.afkTurnNumber = this.gameState.turnNumber
      }
      const timeoutLabel = this.gameState.phase === 'awaiting_end_turn'
        ? `⏱️ ${actorPlayer?.name ?? 'Pemain'} diam 12 detik — giliran dilanjutkan otomatis!`
        : `⏱️ ${actorPlayer?.name ?? 'Pemain'} AFK 30 detik — jalan otomatis tanpa membeli apa pun!`
      this.gameState = {
        ...this.gameState,
        logs: [timeoutLabel, ...this.gameState.logs].slice(0, 40),
      }
      this.applyAuthoritativeAction(freshAction, 0.45, { isAfkAuto: true })
    }, totalDelayMs)
  }

  private scheduleNextBotStep(delayMs: number) {
    if (this.botTimer) {
      clearTimeout(this.botTimer)
      this.botTimer = null
    }
    if (this.afkTimer) {
      clearTimeout(this.afkTimer)
      this.afkTimer = null
    }
    if (this.duelTimer) {
      clearTimeout(this.duelTimer)
      this.duelTimer = null
    }
    if (this.codingTimer) {
      clearTimeout(this.codingTimer)
      this.codingTimer = null
    }
    this.turnDeadlineAt = null

    if (
      this.status !== 'playing' ||
      this.pausedByHost ||
      !this.gameState ||
      this.gameState.phase === 'game_over'
    ) {
      this.afkTurnPlayerId = null
      this.afkTurnNumber = -1
      return
    }

    const curTurnPlayer = this.gameState.players[this.gameState.currentPlayerIndex]
    if (
      this.afkTurnPlayerId &&
      (this.gameState.turnNumber !== this.afkTurnNumber ||
        (this.gameState.phase !== 'determining_order' &&
          curTurnPlayer?.id !== this.afkTurnPlayerId))
    ) {
      this.afkTurnPlayerId = null
      this.afkTurnNumber = -1
    }

    // Pause bot & AFK turns if no human client is currently connected so players don't come back to an ended match
    const anyHumanConnected = this.seats.some((s) => s.filled && !s.isBot && s.connected)
    if (!anyHumanConnected) return

    const nextBotAction = decideBotAction(this.gameState)
    if (nextBotAction) {
      this.botTimer = setTimeout(() => {
        this.botTimer = null
        if (!this.gameState || this.status !== 'playing' || this.pausedByHost) return
        const freshAction = decideBotAction(this.gameState)
        if (!freshAction) return
        this.applyAuthoritativeAction(freshAction, 0.5)
      }, delayMs)
      return
    }

    this.armPendingHumanAfkTimer(delayMs)
  }

  private getPublicSeatBindings(): PublicSavedSeatBinding[] {
    return this.savedSeatBindings.map((b) => ({
      seatIndex: b.seatIndex,
      playerId: b.playerId,
      name: b.name,
      color: b.color,
      teamId: b.teamId ?? null,
      token: b.token,
      wasBot: b.wasBot,
      cash: b.cash,
      propertyCount: b.propertyCount,
      bankrupt: b.bankrupt,
    }))
  }

  private getSnapshot(forSpectator = false): RoomSnapshot {
    return {
      roomId: this.roomId,
      actionSeq: this.actionSeq,
      status: this.status,
      hostSessionId: this.hostSessionId,
      maxPlayers: this.maxSeats,
      config: this.gameConfig,
      teamColors: this.teamColors,
      seats: this.seats,
      game: this.gameState,
      chatMessages: forSpectator ? [] : this.chatMessages,
      saveId: this.saveId,
      isResumedRoom: this.isResumedRoom,
      pausedByHost: this.pausedByHost,
      savedSeatBindings: this.getPublicSeatBindings(),
      pendingClaimants: this.pendingClaimants.map((c) => ({
        sessionId: c.sessionId,
        name: c.name,
        connected: c.connected,
      })),
      tradeComposingPlayerId: this.tradeComposingPlayerId,
      victoryGacha: this.victoryGacha,
      turnRemainingMs:
        this.turnDeadlineAt !== null ? Math.max(0, this.turnDeadlineAt - Date.now()) : null,
      afkTurnPlayerId: this.afkTurnPlayerId,
      spectatorCount: this.spectatorSessionIds.size,
    }
  }

  private broadcastSnapshot() {
    const playerSnapshot = this.getSnapshot(false)
    if (this.spectatorSessionIds.size === 0) {
      this.broadcast('room_snapshot', playerSnapshot)
      return
    }
    const spectatorSnapshot: RoomSnapshot = { ...playerSnapshot, chatMessages: [] }
    for (const client of this.clients) {
      client.send(
        'room_snapshot',
        this.spectatorSessionIds.has(client.sessionId) ? spectatorSnapshot : playerSnapshot,
      )
    }
  }
}
