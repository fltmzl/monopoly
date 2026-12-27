import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RoomSnapshot } from '../src/multiplayer/protocol'
import { MonopolyRoom } from './MonopolyRoom'

describe('MonopolyRoom Team Mode & Capacity', () => {
  afterEach(() => {
    vi.useRealTimers()
  })
  it('preserves maxPlayers (8P) and config.teamMode=true on create and toggles teamMode via set_game_config', () => {
    const room = new MonopolyRoom()
    const handlers = new Map<string, (client: unknown, payload: unknown) => void>()
    const snapshots: RoomSnapshot[] = []
    const hostMessages: Array<{ type: string; payload: unknown }> = []

    const roomAny = room as unknown as {
      onMessage: (type: string, cb: (client: unknown, payload: unknown) => void) => void
      broadcast: (type: string, payload: unknown) => void
      allowReconnection: () => void
    }
    roomAny.onMessage = (type, cb) => {
      handlers.set(type, cb)
    }
    roomAny.broadcast = (type, payload) => {
      if (type === 'room_snapshot') {
        snapshots.push(structuredClone(payload as RoomSnapshot))
      }
    }
    roomAny.allowReconnection = () => {}

    room.onCreate({
      maxPlayers: 8,
      fillWithBots: true,
      config: { teamMode: true },
    })

    const hostClient = {
      sessionId: 'sess-host-1',
      send: (type: string, payload: unknown) => {
        hostMessages.push({ type, payload })
      },
    }

    room.onJoin(hostClient as never, {
      name: 'HostTest',
      maxPlayers: 8,
      fillWithBots: true,
      config: { teamMode: true },
    })

    const createdSnap = snapshots[snapshots.length - 1]
    expect(createdSnap).toBeDefined()
    expect(createdSnap.maxPlayers).toBe(8)
    expect(createdSnap.config.teamMode).toBe(true)
    expect(createdSnap.seats.slice(0, 8).every((s) => s.filled)).toBe(true)
    expect(createdSnap.seats[0].teamId).toBe('team_1')
    expect(createdSnap.seats[1].teamId).toBe('team_2')
    expect(hostMessages.some((m) => m.type === 'welcome')).toBe(true)

    const setGameConfig = handlers.get('set_game_config')
    expect(setGameConfig).toBeDefined()

    setGameConfig!(hostClient, { teamMode: false })
    const soloSnap = snapshots[snapshots.length - 1]
    expect(soloSnap.config.teamMode).toBe(false)
    expect(soloSnap.maxPlayers).toBe(8)

    setGameConfig!(hostClient, { teamMode: true })
    const teamSnap = snapshots[snapshots.length - 1]
    expect(teamSnap.config.teamMode).toBe(true)
    expect(teamSnap.seats[0].color).toBe(teamSnap.teamColors.team_1)
    expect(teamSnap.seats[1].color).toBe(teamSnap.teamColors.team_2)
  })

  it('resets AFK timer on player_activity and pauses countdown while composing a trade', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-25T12:00:00Z'))

    const room = new MonopolyRoom()
    const handlers = new Map<string, (client: unknown, payload: unknown) => void>()
    const afkSyncs: Array<{ turnRemainingMs: number | null; afkTurnPlayerId: string | null }> = []

    const roomAny = room as unknown as {
      onMessage: (type: string, cb: (client: unknown, payload: unknown) => void) => void
      broadcast: (type: string, payload: unknown) => void
      allowReconnection: () => void
    }
    roomAny.onMessage = (type, cb) => {
      handlers.set(type, cb)
    }
    roomAny.broadcast = (type, payload) => {
      if (type === 'afk_timer_sync') {
        afkSyncs.push(payload as { turnRemainingMs: number | null; afkTurnPlayerId: string | null })
      }
    }
    roomAny.allowReconnection = () => {}

    room.onCreate({
      maxPlayers: 2,
      fillWithBots: true,
      config: { rollForOrder: false, skillsEnabled: false },
    })

    const hostClient = { sessionId: 'sess-host-afk', send: () => {} }
    room.onJoin(hostClient as never, { name: 'HostAfk', maxPlayers: 2, fillWithBots: true })
    handlers.get('start_game')!(hostClient, undefined)

    // Advance 20s without activity -> still waiting on human (30s timeout)
    vi.advanceTimersByTime(20_000)
    const beforePing = (room as unknown as { gameState: { turnNumber: number; currentPlayerIndex: number } }).gameState
    expect(beforePing.currentPlayerIndex).toBe(0)

    // Mouse/key activity resets AFK deadline back to ~30s instead of expiring at 30s total
    handlers.get('player_activity')!(hostClient, undefined)
    const lastSync = afkSyncs[afkSyncs.length - 1]
    expect(lastSync?.turnRemainingMs).toBeGreaterThanOrEqual(29_000)

    // Advance another 20s (40s total, only 20s since last activity) -> still NOT auto-rolled!
    vi.advanceTimersByTime(20_000)
    expect(
      (room as unknown as { gameState: { currentPlayerIndex: number } }).gameState.currentPlayerIndex,
    ).toBe(0)

    // Composing Trade pauses countdown completely
    handlers.get('trade_composing')!(hostClient, { composing: true })
    expect(afkSyncs[afkSyncs.length - 1]?.turnRemainingMs).toBeNull()
    vi.advanceTimersByTime(45_000)
    expect(
      (room as unknown as { gameState: { currentPlayerIndex: number } }).gameState.currentPlayerIndex,
    ).toBe(0)

    // Closing Trade resumes a fresh 30s timer; true 30s inactivity then triggers AFK auto-action
    handlers.get('trade_composing')!(hostClient, { composing: false })
    expect(afkSyncs[afkSyncs.length - 1]?.turnRemainingMs).toBeGreaterThanOrEqual(29_000)
    vi.advanceTimersByTime(30_100)
    const afterAfk = (room as unknown as { afkTurnPlayerId: string | null }).afkTurnPlayerId
    expect(afterAfk).toBe('p1')

    room.onDispose()
  })

  it('disables AFK countdown and prevents auto-bankruptcy when player is in debt or facing lethal rent', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-27T01:30:00Z'))

    const room = new MonopolyRoom()
    const handlers = new Map<string, (client: unknown, payload: unknown) => void>()
    const afkSyncs: Array<{ turnRemainingMs: number | null; afkTurnPlayerId: string | null }> = []

    const roomAny = room as unknown as {
      onMessage: (type: string, cb: (client: unknown, payload: unknown) => void) => void
      broadcast: (type: string, payload: unknown) => void
      allowReconnection: () => void
      armPendingHumanAfkTimer: (delayMs: number) => void
    }
    roomAny.onMessage = (type, cb) => {
      handlers.set(type, cb)
    }
    roomAny.broadcast = (type, payload) => {
      if (type === 'afk_timer_sync') {
        afkSyncs.push(payload as { turnRemainingMs: number | null; afkTurnPlayerId: string | null })
      }
    }
    roomAny.allowReconnection = () => {}

    room.onCreate({
      maxPlayers: 2,
      fillWithBots: true,
      config: { rollForOrder: false, skillsEnabled: false },
    })

    const hostClient = { sessionId: 'sess-host-debt', send: () => {} }
    room.onJoin(hostClient as never, { name: 'Debtor', maxPlayers: 2, fillWithBots: true })
    handlers.get('start_game')!(hostClient, undefined)

    // Even if AFK was active earlier in the turn, entering awaiting_debt_settlement MUST clear it
    const priv = room as unknown as {
      gameState: import('../src/engine').GameState
      afkTurnPlayerId: string | null
      turnDeadlineAt: number | null
    }
    priv.afkTurnPlayerId = 'p1'
    priv.gameState = {
      ...priv.gameState,
      phase: 'awaiting_debt_settlement',
      pendingDebt: {
        playerId: 'p1',
        creditorId: 'p2',
        amount: 900,
        tileId: 39,
        reason: 'Sewa tinggi',
      },
    }

    roomAny.armPendingHumanAfkTimer(0)
    expect(priv.turnDeadlineAt).toBeNull()
    expect(priv.afkTurnPlayerId).toBeNull()

    // Waiting 2 minutes must NOT declare bankrupt or alter phase
    vi.advanceTimersByTime(120_000)
    expect(priv.gameState.phase).toBe('awaiting_debt_settlement')
    expect(priv.gameState.players[0].bankrupt).toBe(false)

    // Also test awaiting_rent_decision when rentAmount >= player.cash (brink of bankruptcy)
    priv.gameState = {
      ...priv.gameState,
      phase: 'awaiting_rent_decision',
      pendingDebt: null,
      pendingRent: {
        playerId: 'p1',
        ownerId: 'p2',
        tileId: 39,
        amount: priv.gameState.players[0].cash + 50,
        nextPhaseAfter: 'awaiting_end_turn',
      },
    }
    roomAny.armPendingHumanAfkTimer(0)
    expect(priv.turnDeadlineAt).toBeNull()
    vi.advanceTimersByTime(120_000)
    expect(priv.gameState.phase).toBe('awaiting_rent_decision')

    room.onDispose()
  })

  it('allows host to kick an AFK player to Bot AI and lets the kicked player rejoin later', () => {
    vi.useFakeTimers()
    const room = new MonopolyRoom()
    const handlers = new Map<string, (client: unknown, payload: unknown) => void>()
    const p2Messages: Array<{ type: string; payload: unknown }> = []

    const roomAny = room as unknown as {
      onMessage: (type: string, cb: (client: unknown, payload: unknown) => void) => void
      broadcast: () => void
      allowReconnection: () => void
      clients: Array<{ sessionId: string; send: (type: string, payload: unknown) => void; leave: (code?: number) => void }>
    }
    roomAny.onMessage = (type, cb) => {
      handlers.set(type, cb)
    }
    roomAny.broadcast = () => {}
    roomAny.allowReconnection = () => {}

    room.onCreate({
      maxPlayers: 2,
      fillWithBots: false,
      config: { rollForOrder: false, skillsEnabled: false },
    })

    const hostClient = { sessionId: 'sess-host', send: () => {}, leave: () => {} }
    const p2Client = {
      sessionId: 'sess-p2-orig',
      send: (type: string, payload: unknown) => {
        p2Messages.push({ type, payload })
      },
      leave: () => {},
    }
    roomAny.clients = [hostClient, p2Client]

    room.onJoin(hostClient as never, { name: 'HostPlayer', resumeKey: 'rk-host', maxPlayers: 2, fillWithBots: false })
    room.onJoin(p2Client as never, { name: 'SleepyPlayer', resumeKey: 'rk-p2', maxPlayers: 2, fillWithBots: false })
    handlers.get('start_game')!(hostClient, undefined)

    // Host kicks p2 due to AFK
    handlers.get('kick_player')!(hostClient, { playerId: 'p2' })

    expect(p2Messages.some((m) => m.type === 'room_kicked')).toBe(true)
    const priv = room as unknown as {
      gameState: import('../src/engine').GameState
      seats: Array<{ playerId: string; isBot: boolean; connected: boolean; sessionId: string | null }>
    }
    expect(priv.seats[1].isBot).toBe(true)
    expect(priv.seats[1].connected).toBe(false)
    expect(priv.gameState.players[1].isBot).toBe(true)

    // Later, kicked player wakes up and rejoins using their resumeKey -> reclaims their seat back from Bot AI!
    const rejoinMessages: Array<{ type: string; payload: unknown }> = []
    const p2RejoinClient = {
      sessionId: 'sess-p2-back',
      send: (type: string, payload: unknown) => {
        rejoinMessages.push({ type, payload })
      },
      leave: () => {},
    }
    roomAny.clients = [hostClient, p2RejoinClient]
    room.onJoin(p2RejoinClient as never, { name: 'SleepyPlayer', resumeKey: 'rk-p2' })

    expect(rejoinMessages.some((m) => m.type === 'welcome' && (m.payload as { playerId: string }).playerId === 'p2')).toBe(true)
    expect(priv.seats[1].isBot).toBe(false)
    expect(priv.seats[1].connected).toBe(true)
    expect(priv.seats[1].sessionId).toBe('sess-p2-back')
    expect(priv.gameState.players[1].isBot).toBe(false)

    room.onDispose()
  })
})
