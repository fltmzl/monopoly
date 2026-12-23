import { describe, expect, it } from 'vitest'
import {
  computeBotTradeAcceptChance,
  createInitialGameState,
  decideBotAction,
  gameReducer,
} from './index'
import type { PlayerSetupConfig } from './types'

const PLAYERS: PlayerSetupConfig[] = [
  { id: 'p1', name: 'Andi', isBot: false, color: '#ef4444', token: 'crown' },
  { id: 'p2', name: 'Bot Baron', isBot: true, color: '#3b82f6', token: 'rocket' },
]

describe('Probabilistic Bot trade evaluation', () => {
  it('rejects buying a full complex at purchase price (0% chance)', () => {
    const initial = createInitialGameState(PLAYERS, {
      shuffleDecks: false,
      config: { rollForOrder: false, firstRoundSafe: false, countryBuyFirst: true, skillsEnabled: false },
    })
    const state = {
      ...initial,
      owners: { 6: 'p2', 8: 'p2', 9: 'p2' }, // Thailand complex ($100 + $100 + $120 = $320)
    }
    const proposed = gameReducer(state, {
      type: 'PROPOSE_TRADE',
      playerId: 'p1',
      toPlayerId: 'p2',
      offerCash: 320,
      offerTileIds: [],
      offerJailCards: 0,
      requestCash: 0,
      requestTileIds: [6, 8, 9],
      requestJailCards: 0,
    }).state

    expect(proposed.pendingTrade).not.toBeNull()
    expect(computeBotTradeAcceptChance(proposed, proposed.pendingTrade!)).toBe(0)
    expect(decideBotAction(proposed)).toEqual({ type: 'REJECT_TRADE', playerId: 'p2' })
  })

  it('gives moderate probabilistic odds on single tiles and varies with random roll', () => {
    const initial = createInitialGameState(PLAYERS, {
      shuffleDecks: false,
      config: { rollForOrder: false, firstRoundSafe: false, countryBuyFirst: false, skillsEnabled: false },
    })
    // p2 has moderate cash ($450) and owns isolated city #8 ($100)
    const state = {
      ...initial,
      owners: { 8: 'p2' },
      players: initial.players.map((p) => (p.id === 'p2' ? { ...p, cash: 450 } : p)),
    }

    // Offer $125 (+25% markup) -> mid-range probability (26%..62%)
    const proposed = gameReducer(state, {
      type: 'PROPOSE_TRADE',
      playerId: 'p1',
      toPlayerId: 'p2',
      offerCash: 125,
      offerTileIds: [],
      offerJailCards: 0,
      requestCash: 0,
      requestTileIds: [8],
      requestJailCards: 0,
    }).state

    const chance = computeBotTradeAcceptChance(proposed, proposed.pendingTrade!)
    expect(chance).toBeGreaterThan(0.25)
    expect(chance).toBeLessThan(0.75)

    // With favorable RNG roll -> accepts; with unfavorable RNG roll -> rejects
    expect(decideBotAction(proposed, { tradeRng: () => 0.05 })).toEqual({
      type: 'ACCEPT_TRADE',
      playerId: 'p2',
    })
    expect(decideBotAction(proposed, { tradeRng: () => 0.95 })).toEqual({
      type: 'REJECT_TRADE',
      playerId: 'p2',
    })
  })

  it('is picky when Bot is rich and eager when cash-strapped, and prevents same-turn spam', () => {
    const initial = createInitialGameState(PLAYERS, {
      shuffleDecks: false,
      config: { rollForOrder: false, firstRoundSafe: false, countryBuyFirst: false, skillsEnabled: false },
    })

    const richState = {
      ...initial,
      owners: { 8: 'p2' },
      players: initial.players.map((p) => (p.id === 'p2' ? { ...p, cash: 1400 } : p)),
    }
    const poorState = {
      ...initial,
      owners: { 8: 'p2' },
      players: initial.players.map((p) => (p.id === 'p2' ? { ...p, cash: 120 } : p)),
    }

    const richOffer = gameReducer(richState, {
      type: 'PROPOSE_TRADE',
      playerId: 'p1',
      toPlayerId: 'p2',
      offerCash: 105,
      offerTileIds: [],
      offerJailCards: 0,
      requestCash: 0,
      requestTileIds: [8],
      requestJailCards: 0,
    }).state
    const poorOffer = gameReducer(poorState, {
      type: 'PROPOSE_TRADE',
      playerId: 'p1',
      toPlayerId: 'p2',
      offerCash: 105,
      offerTileIds: [],
      offerJailCards: 0,
      requestCash: 0,
      requestTileIds: [8],
      requestJailCards: 0,
    }).state

    const richChance = computeBotTradeAcceptChance(richOffer, richOffer.pendingTrade!)
    const poorChance = computeBotTradeAcceptChance(poorOffer, poorOffer.pendingTrade!)
    expect(poorChance).toBeGreaterThan(richChance)
    expect(richChance).toBeLessThan(0.1)

    // Same offer on same turn always returns the exact same seeded decision (anti-spam)
    const firstCall = decideBotAction(poorOffer)
    const secondCall = decideBotAction(poorOffer)
    expect(firstCall).toEqual(secondCall)
  })
})
