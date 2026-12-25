import { describe, expect, it } from 'vitest'
import type { RoomSnapshot } from '../src/multiplayer/protocol'
import { MonopolyRoom } from './MonopolyRoom'

describe('MonopolyRoom Team Mode & Capacity', () => {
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
})
