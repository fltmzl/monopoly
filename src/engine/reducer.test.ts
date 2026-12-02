import { describe, expect, it } from 'vitest'
import {
  GO_SALARY,
  STARTING_CASH,
  calculateTileRent,
  createInitialGameState,
  decideBotAction,
  gameReducer,
  getTileById,
} from './index'
import type { PlayerSetupConfig } from './types'

const PLAYERS: PlayerSetupConfig[] = [
  { id: 'p1', name: 'Alex', isBot: false, color: '#ef4444', token: 'crown' },
  { id: 'p2', name: 'Bot Alpha', isBot: true, color: '#3b82f6', token: 'rocket' },
]

describe('Monopoly Fase 1 Engine', () => {
  it('initializes players with $1500 at position 0', () => {
    const state = createInitialGameState(PLAYERS)
    expect(state.players).toHaveLength(2)
    expect(state.players[0].cash).toBe(STARTING_CASH)
    expect(state.players[0].position).toBe(0)
    expect(state.phase).toBe('awaiting_roll')
  })

  it('moves player, offers unowned property, and allows buying', () => {
    const initial = createInitialGameState(PLAYERS)
    // Roll 1 + 2 = 3 -> Baltic Ave ($60)
    const rollRes = gameReducer(initial, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 2],
    })

    expect(rollRes.state.players[0].position).toBe(3)
    expect(rollRes.state.phase).toBe('awaiting_decision')
    expect(rollRes.state.pendingPropertyTileId).toBe(3)

    const buyRes = gameReducer(rollRes.state, {
      type: 'BUY_PROPERTY',
      playerId: 'p1',
      tileId: 3,
    })

    expect(buyRes.state.owners[3]).toBe('p1')
    expect(buyRes.state.players[0].cash).toBe(STARTING_CASH - 60)
    expect(buyRes.state.phase).toBe('awaiting_end_turn')
  })

  it('grants extra roll on doubles and resets on end turn', () => {
    const initial = createInitialGameState(PLAYERS)
    // Roll 1 + 1 = 2 (Community Chest, no buy prompt -> directly awaiting_roll again)
    const doubleRoll = gameReducer(initial, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 1],
    })

    expect(doubleRoll.state.doublesCount).toBe(1)
    expect(doubleRoll.state.phase).toBe('awaiting_roll')

    // Second roll non-double from tile 2: 1 + 2 = 3 -> tile 5 Reading RR ($200)
    const secondRoll = gameReducer(doubleRoll.state, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 2],
    })
    expect(secondRoll.state.doublesCount).toBe(0)
    expect(secondRoll.state.phase).toBe('awaiting_decision')

    const skipRes = gameReducer(secondRoll.state, {
      type: 'SKIP_PROPERTY',
      playerId: 'p1',
      tileId: 5,
    })
    expect(skipRes.state.phase).toBe('awaiting_end_turn')

    const endRes = gameReducer(skipRes.state, {
      type: 'END_TURN',
      playerId: 'p1',
    })
    expect(endRes.state.currentPlayerIndex).toBe(1)
    expect(endRes.state.phase).toBe('awaiting_roll')
  })

  it('awards $200 salary when passing GO', () => {
    const initial = createInitialGameState(PLAYERS)
    const nearGo = {
      ...initial,
      players: initial.players.map((p, idx) => (idx === 0 ? { ...p, position: 38 } : p)),
    }

    const res = gameReducer(nearGo, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [3, 2],
    })

    expect(res.state.players[0].position).toBe(3)
    expect(res.state.players[0].cash).toBe(STARTING_CASH + GO_SALARY)
    expect(res.events.some((e) => e.type === 'PASSED_GO')).toBe(true)
  })

  it('charges rent and declares bankruptcy + winner when player cannot pay', () => {
    const initial = createInitialGameState(PLAYERS)
    const setup = {
      ...initial,
      owners: { 39: 'p2' }, // Boardwalk owned by Bot Alpha ($85 base rent)
      players: initial.players.map((p) =>
        p.id === 'p1' ? { ...p, position: 35, cash: 40 } : p,
      ),
    }

    const res = gameReducer(setup, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })

    expect(res.state.players[0].bankrupt).toBe(true)
    expect(res.state.players[1].cash).toBe(STARTING_CASH + 40)
    expect(res.state.phase).toBe('game_over')
    expect(res.state.winnerId).toBe('p2')
    expect(res.events.some((e) => e.type === 'GAME_WON')).toBe(true)
  })

  it('bot AI selects roll, buy, and end turn actions appropriately', () => {
    const initial = createInitialGameState(PLAYERS)
    const botTurn = { ...initial, currentPlayerIndex: 1 }

    const rollAction = decideBotAction(botTurn)
    expect(rollAction).toEqual({ type: 'ROLL_DICE', playerId: 'p2' })

    const landed = gameReducer(botTurn, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [1, 2],
    })
    const buyAction = decideBotAction(landed.state)
    expect(buyAction).toEqual({ type: 'BUY_PROPERTY', playerId: 'p2', tileId: 3 })
  })

  it('treats landing on Penjara (tile 10) as Hanya Lewat (not jailed)', () => {
    const initial = createInitialGameState(PLAYERS)
    const setup = {
      ...initial,
      players: initial.players.map((p, i) => (i === 0 ? { ...p, position: 6 } : p)),
    }

    const res = gameReducer(setup, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })

    expect(res.state.players[0].position).toBe(10)
    expect(res.state.players[0].inJail).toBe(false)
    expect(res.events.some((e) => e.type === 'SENT_TO_JAIL')).toBe(false)
  })

  it('throws player into Penjara (tile 10) when landing on Masuk Penjara (tile 30) and supports bail/double escape', () => {
    const initial = createInitialGameState(PLAYERS)
    const setup = {
      ...initial,
      players: initial.players.map((p, i) => (i === 0 ? { ...p, position: 26 } : p)),
    }

    // Even with doubles (2+2=4 -> tile 30), player goes straight to Jail and loses bonus roll
    const jailed = gameReducer(setup, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [2, 2],
    })

    expect(jailed.state.players[0].position).toBe(10)
    expect(jailed.state.players[0].inJail).toBe(true)
    expect(jailed.state.doublesCount).toBe(0)
    expect(jailed.state.phase).toBe('awaiting_end_turn')
    expect(jailed.events.some((e) => e.type === 'SENT_TO_JAIL')).toBe(true)

    // End turn to p2, then back to p1
    const afterEnd1 = gameReducer(jailed.state, { type: 'END_TURN', playerId: 'p1' })
    const p2Roll = gameReducer(afterEnd1.state, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [1, 2],
    })
    const p2Skip = gameReducer(p2Roll.state, { type: 'SKIP_PROPERTY', playerId: 'p2', tileId: 3 })
    const backToP1 = gameReducer(p2Skip.state, { type: 'END_TURN', playerId: 'p2' })

    // P1 fails to roll double -> stays in Jail
    const failedEscape = gameReducer(backToP1.state, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [2, 3],
    })
    expect(failedEscape.state.players[0].position).toBe(10)
    expect(failedEscape.state.players[0].inJail).toBe(true)
    expect(failedEscape.state.players[0].jailTurns).toBe(1)

    // Pay bail on next turn
    const readyToBail = {
      ...failedEscape.state,
      phase: 'awaiting_roll' as const,
    }
    const bailed = gameReducer(readyToBail, { type: 'PAY_JAIL_BAIL', playerId: 'p1' })
    expect(bailed.state.players[0].inJail).toBe(false)
    expect(bailed.state.players[0].cash).toBe(STARTING_CASH - 50)
  })

  it('calculates rent across 1-4 houses and hotel (level 5) using tile rentLevels', () => {
    const tile1 = getTileById(1)
    const owners = { 1: 'p1' }

    expect(calculateTileRent(tile1, owners, 7, {})).toBe(10)
    expect(calculateTileRent(tile1, owners, 7, { 1: 1 })).toBe(40)
    expect(calculateTileRent(tile1, owners, 7, { 1: 2 })).toBe(110)
    expect(calculateTileRent(tile1, owners, 7, { 1: 3 })).toBe(260)
    expect(calculateTileRent(tile1, owners, 7, { 1: 4 })).toBe(400)
    expect(calculateTileRent(tile1, owners, 7, { 1: 5 })).toBe(560)
  })
})
