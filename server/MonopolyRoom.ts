import { CloseCode, Room, type Client } from 'colyseus'
import {
  DEFAULT_GAME_CONFIG,
  MAX_PLAYERS,
  MIN_PLAYERS,
  createInitialGameState,
  decideBotAction,
  gameReducer,
  normalizeGameConfig,
  pickUnusedColor,
  type GameAction,
  type GameConfig,
  type GameState,
  type TokenShape,
} from '../src/engine'
import {
  DEFAULT_SEAT_COLORS,
  DEFAULT_SEAT_TOKENS,
  seatsToPlayerSetups,
  type ChatMessage,
  type ClientJoinOptions,
  type RoomActionResultPayload,
  type RoomSeat,
  type RoomSnapshot,
} from '../src/multiplayer/protocol'

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const MAX_CHAT_HISTORY = 50
const WAITING_RECONNECT_WINDOW_SEC = 120
const PLAYING_RECONNECT_WINDOW_SEC = 600
const BOT_TAKEOVER_DELAY_MS = 25000

function generateRoomCode(): string {
  let code = ''
  for (let i = 0; i < 6; i += 1) {
    code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)]
  }
  return code
}

const VALID_TOKENS: TokenShape[] = ['crown', 'rocket', 'car', 'hat', 'ship', 'plane', 'gem', 'cat']
const BOT_NAMES = ['Baron', 'Mina', 'Rex', 'Kira', 'Zane', 'Luna', 'Bimo', 'Vivi']

export class MonopolyRoom extends Room {
  private status: 'waiting' | 'playing' = 'waiting'
  private hostSessionId: string | null = null
  private maxSeats = 4
  private gameConfig: GameConfig = { ...DEFAULT_GAME_CONFIG }
  private seats: RoomSeat[] = []
  private gameState: GameState | null = null
  private chatMessages: ChatMessage[] = []
  private actionSeq = 0
  private chatSeq = 0
  private botTimer: ReturnType<typeof setTimeout> | null = null
  private seatResumeKeys = new Map<string, string>()
  private botTakeoverTimers = new Map<string, ReturnType<typeof setTimeout>>()

  onCreate(options: ClientJoinOptions = {}) {
    this.roomId = generateRoomCode()
    const requestedMax = Number(options.maxPlayers ?? 4)
    this.maxSeats = Math.max(
      MIN_PLAYERS,
      Math.min(MAX_PLAYERS, Number.isNaN(requestedMax) ? 4 : requestedMax),
    )
    this.gameConfig = normalizeGameConfig(options.config)
    // Keep transport maxClients higher than maxSeats so Colyseus doesn't auto-lock
    // during fast F5 refresh races or resumeKey reclaims; maxSeats is enforced in onJoin().
    this.maxClients = MAX_PLAYERS * 2

    const fillBots = options.fillWithBots ?? true
    this.seats = Array.from({ length: MAX_PLAYERS }, (_, idx) => {
      const enabled = idx < this.maxSeats
      const defaultBot = enabled && idx > 0 && fillBots
      return {
        seatIndex: idx,
        playerId: `p${idx + 1}`,
        sessionId: null,
        name: defaultBot ? `Bot ${BOT_NAMES[idx] ?? idx + 1}` : `Pemain ${idx + 1}`,
        isBot: defaultBot,
        color: DEFAULT_SEAT_COLORS[idx] ?? DEFAULT_SEAT_COLORS[0],
        token: DEFAULT_SEAT_TOKENS[idx] ?? 'crown',
        connected: false,
        filled: defaultBot,
      }
    })

    this.registerMessageHandlers()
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

  private registerMessageHandlers() {
    this.onMessage<{ name?: string; color?: string; token?: TokenShape }>(
      'update_profile',
      (client, payload) => {
        if (this.status !== 'waiting') return
        const seat = this.seats.find((s) => s.sessionId === client.sessionId)
        if (!seat) return

        if (typeof payload.name === 'string' && payload.name.trim()) {
          seat.name = payload.name.trim().slice(0, 14)
        }
        if (
          typeof payload.color === 'string' &&
          /^#[0-9a-fA-F]{6}$/.test(payload.color) &&
          !this.isColorTaken(payload.color, seat.playerId)
        ) {
          seat.color = payload.color
        }
        if (payload.token && VALID_TOKENS.includes(payload.token)) {
          seat.token = payload.token
        }
        this.broadcastSnapshot()
      },
    )

    this.onMessage<{ seatIndex: number }>('toggle_bot_seat', (client, payload) => {
      if (this.status !== 'waiting' || client.sessionId !== this.hostSessionId) return
      const seat = this.seats[payload.seatIndex]
      if (!seat || seat.seatIndex >= this.maxSeats || seat.seatIndex === 0) return
      if (seat.sessionId) return // Human already sits here

      if (seat.isBot) {
        seat.isBot = false
        seat.filled = false
        seat.name = `Pemain ${seat.seatIndex + 1}`
      } else {
        seat.isBot = true
        seat.filled = true
        seat.name = `Bot ${BOT_NAMES[seat.seatIndex] ?? seat.seatIndex + 1}`
        seat.color = pickUnusedColor(this.getUsedColors(seat.playerId), seat.color)
      }
      this.broadcastSnapshot()
    })

    this.onMessage<{ maxPlayers: number }>('set_max_players', (client, payload) => {
      if (this.status !== 'waiting' || client.sessionId !== this.hostSessionId) return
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
      if (this.status !== 'waiting' || client.sessionId !== this.hostSessionId) return
      this.gameConfig = normalizeGameConfig({ ...this.gameConfig, ...payload })
      this.broadcastSnapshot()
    })

    this.onMessage('start_game', (client) => {
      if (this.status !== 'waiting' || client.sessionId !== this.hostSessionId) return
      const activeSetups = seatsToPlayerSetups(this.seats.slice(0, this.maxSeats))
      if (activeSetups.length < 2) return

      this.status = 'playing'
      this.gameState = createInitialGameState(activeSetups, { config: this.gameConfig })
      // Do not hard-lock via matchMaker.lock() so disconnected players can reclaim their seat via resumeKey;
      // strangers are rejected inside onJoin() when status === 'playing'.
      this.broadcastSnapshot()
      this.scheduleNextBotStep(700)
    })

    this.onMessage<{ action: GameAction; rollPower?: number }>(
      'game_action',
      (client, payload) => {
        if (this.status !== 'playing' || !this.gameState || !payload?.action) return
        const seat = this.seats.find((s) => s.sessionId === client.sessionId)
        if (!seat) return

        // Enforce authoritative player identity (client cannot impersonate another seat)
        const action: GameAction = { ...payload.action, playerId: seat.playerId }
        this.applyAuthoritativeAction(action, payload.rollPower)
      },
    )

    this.onMessage<{ text?: string; emote?: string }>('chat', (client, payload) => {
      const seat = this.seats.find((s) => s.sessionId === client.sessionId)
      if (!seat) return

      const cleanText = typeof payload.text === 'string' ? payload.text.trim().slice(0, 140) : ''
      const cleanEmote = typeof payload.emote === 'string' ? payload.emote.trim().slice(0, 8) : ''
      if (!cleanText && !cleanEmote) return

      const msg: ChatMessage = {
        id: `chat-${++this.chatSeq}`,
        playerId: seat.playerId,
        senderName: seat.name,
        senderColor: seat.color,
        text: cleanText,
        emote: cleanEmote || undefined,
        timestamp: Date.now(),
      }
      this.chatMessages = [...this.chatMessages.slice(-(MAX_CHAT_HISTORY - 1)), msg]
      this.broadcast('chat_message', msg)
    })

    this.onMessage('request_sync', (client) => {
      const seat = this.seats.find((s) => s.sessionId === client.sessionId)
      if (!seat) return
      client.send('welcome', {
        roomId: this.roomId,
        sessionId: client.sessionId,
        playerId: seat.playerId,
      })
      client.send('room_snapshot', this.getSnapshot())
    })
  }

  private clearBotTakeoverTimer(playerId: string) {
    const t = this.botTakeoverTimers.get(playerId)
    if (t) {
      clearTimeout(t)
      this.botTakeoverTimers.delete(playerId)
    }
  }

  private restoreHumanSeat(seat: RoomSeat, client: Client) {
    this.clearBotTakeoverTimer(seat.playerId)
    const prevSession = seat.sessionId
    if (prevSession && prevSession !== client.sessionId) {
      const staleClient = this.clients.find((c) => c.sessionId === prevSession)
      if (staleClient) {
        staleClient.leave(CloseCode.CONSENTED)
      }
    }
    seat.sessionId = client.sessionId
    seat.isBot = false
    seat.filled = true
    seat.connected = true

    if (this.gameState) {
      this.gameState = {
        ...this.gameState,
        players: this.gameState.players.map((p) =>
          p.id === seat.playerId ? { ...p, isBot: false } : p,
        ),
        logs: [`${seat.name} tersambung kembali!`, ...this.gameState.logs].slice(0, 40),
      }
    }

    if (!this.hostSessionId || this.hostSessionId === prevSession) {
      this.hostSessionId = client.sessionId
    }
  }

  onJoin(client: Client, options: ClientJoinOptions = {}) {
    // 1. Check resumeKey first (handles page refresh race or reclaiming after temporary Bot takeover)
    let seat: RoomSeat | undefined
    if (options.resumeKey) {
      const matchedEntry = [...this.seatResumeKeys.entries()].find(
        ([, key]) => key === options.resumeKey,
      )
      if (matchedEntry) {
        seat = this.seats.find((s) => s.playerId === matchedEntry[0])
      }
    }

    if (seat) {
      this.restoreHumanSeat(seat, client)
      client.send('welcome', {
        roomId: this.roomId,
        sessionId: client.sessionId,
        playerId: seat.playerId,
      })
      this.broadcastSnapshot()
      this.scheduleNextBotStep(700)
      return
    }

    // Reject new strangers once match has already started
    if (this.status === 'playing') {
      throw new Error('Pertandingan sudah berjalan.')
    }

    // 2. Rejoin check if already mapped in waiting lobby
    seat = this.seats.find((s) => s.sessionId === client.sessionId)

    if (!seat) {
      // Find first non-human slot within maxSeats (prefer open slot, then replace bot if needed)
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
      this.seatResumeKeys.set(seat.playerId, options.resumeKey)
    }

    if (typeof options.name === 'string' && options.name.trim()) {
      seat.name = options.name.trim().slice(0, 14)
    } else if (seat.name.startsWith('Bot ')) {
      seat.name = `Pemain ${seat.seatIndex + 1}`
    }
    if (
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
    }

    client.send('welcome', {
      roomId: this.roomId,
      sessionId: client.sessionId,
      playerId: seat.playerId,
    })
    this.broadcastSnapshot()
  }

  onDrop(client: Client) {
    const seat = this.seats.find((s) => s.sessionId === client.sessionId)
    if (!seat) return

    seat.connected = false
    this.broadcastSnapshot()

    const timeoutSec =
      this.status === 'playing' ? PLAYING_RECONNECT_WINDOW_SEC : WAITING_RECONNECT_WINDOW_SEC
    this.allowReconnection(client, timeoutSec)

    // While waiting up to 10 minutes for player to return, let Bot temporarily play after 25s so others aren't stuck
    if (this.status === 'playing') {
      this.clearBotTakeoverTimer(seat.playerId)
      const takeoverTimer = setTimeout(() => {
        this.botTakeoverTimers.delete(seat.playerId)
        if (this.status !== 'playing' || seat.connected) return
        seat.isBot = true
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
        this.broadcastSnapshot()
        this.scheduleNextBotStep(650)
      }, BOT_TAKEOVER_DELAY_MS)
      this.botTakeoverTimers.set(seat.playerId, takeoverTimer)
    }
  }

  onReconnect(client: Client) {
    const seat = this.seats.find((s) => s.sessionId === client.sessionId)
    if (!seat) return

    this.restoreHumanSeat(seat, client)
    client.send('welcome', {
      roomId: this.roomId,
      sessionId: client.sessionId,
      playerId: seat.playerId,
    })
    this.broadcastSnapshot()
    this.scheduleNextBotStep(700)
  }

  async onLeave(client: Client, code?: number) {
    const seat = this.seats.find((s) => s.sessionId === client.sessionId)
    if (!seat) return

    this.clearBotTakeoverTimer(seat.playerId)
    seat.connected = false
    if (code === CloseCode.CONSENTED) {
      this.seatResumeKeys.delete(seat.playerId)
    }

    // Permanent leave or reconnect timeout
    if (this.status === 'waiting') {
      seat.sessionId = null
      seat.isBot = false
      seat.filled = false
      seat.name = `Pemain ${seat.seatIndex + 1}`
      if (this.hostSessionId === client.sessionId) {
        const nextHuman = this.seats.find((s) => s.sessionId !== null && s.connected)
        this.hostSessionId = nextHuman?.sessionId ?? null
      }
      this.broadcastSnapshot()
      return
    }

    // If match is in progress, hand control to Bot AI so remaining players are never soft-locked
    seat.sessionId = null
    seat.isBot = true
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
    if (this.hostSessionId === client.sessionId) {
      const nextHuman = this.seats.find((s) => s.sessionId !== null && s.connected)
      this.hostSessionId = nextHuman?.sessionId ?? null
    }
    this.broadcastSnapshot()
    this.scheduleNextBotStep(750)
  }

  onDispose() {
    if (this.botTimer) {
      clearTimeout(this.botTimer)
      this.botTimer = null
    }
    for (const timer of this.botTakeoverTimers.values()) {
      clearTimeout(timer)
    }
    this.botTakeoverTimers.clear()
  }

  private applyAuthoritativeAction(action: GameAction, rollPower?: number) {
    if (!this.gameState) return
    const result = gameReducer(this.gameState, action)
    if (result.state === this.gameState && result.events.length === 0) return

    this.gameState = result.state
    const payload: RoomActionResultPayload = {
      seq: ++this.actionSeq,
      state: result.state,
      events: result.events,
      rollPower: action.type === 'ROLL_DICE' ? (rollPower ?? 0.45) : undefined,
    }
    this.broadcast('action_result', payload)

    // Give clients enough time for dice + hop animations before scheduling next Bot step
    const moveSteps = result.events
      .filter((e) => e.type === 'TOKEN_MOVED')
      .reduce((acc, e) => acc + Math.abs(e.steps), 0)
    const waitMs =
      action.type === 'ROLL_DICE' ? 1400 + moveSteps * 170 : 650
    this.scheduleNextBotStep(waitMs)
  }

  private scheduleNextBotStep(delayMs: number) {
    if (this.botTimer) {
      clearTimeout(this.botTimer)
      this.botTimer = null
    }
    if (this.status !== 'playing' || !this.gameState || this.gameState.phase === 'game_over') {
      return
    }
    // Pause bot turns if no human client is currently connected so players don't come back to an ended match
    const anyHumanConnected = this.seats.some((s) => s.filled && !s.isBot && s.connected)
    if (!anyHumanConnected) return

    const nextBotAction = decideBotAction(this.gameState)
    if (!nextBotAction) return

    this.botTimer = setTimeout(() => {
      this.botTimer = null
      if (!this.gameState || this.status !== 'playing') return
      const freshAction = decideBotAction(this.gameState)
      if (!freshAction) return
      this.applyAuthoritativeAction(freshAction, 0.5)
    }, delayMs)
  }

  private getSnapshot(): RoomSnapshot {
    return {
      roomId: this.roomId,
      status: this.status,
      hostSessionId: this.hostSessionId,
      maxPlayers: this.maxSeats,
      config: this.gameConfig,
      seats: this.seats,
      game: this.gameState,
      chatMessages: this.chatMessages,
    }
  }

  private broadcastSnapshot() {
    this.broadcast('room_snapshot', this.getSnapshot())
  }
}
