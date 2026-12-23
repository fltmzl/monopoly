import { describe, expect, it } from 'vitest'
import {
  createInitialGameState,
  decideAfkTurnAction,
  gameReducer,
  getPendingHumanActorId,
} from './index'
import type { PlayerSetupConfig } from './types'

const PLAYERS: PlayerSetupConfig[] = [
  { id: 'p1', name: 'Andi', isBot: false, color: '#ef4444', token: 'crown' },
  { id: 'p2', name: 'Budi', isBot: false, color: '#3b82f6', token: 'rocket' },
]

describe('AFK 30s auto-play policy', () => {
  it('rolls dice, finishes doubles, skips all purchases/investments/builds, and ends turn', () => {
    const initial = createInitialGameState(PLAYERS, {
      shuffleDecks: false,
      config: {
        rollForOrder: false,
        firstRoundSafe: false,
        countryBuyFirst: false,
        auctionEnabled: true,
        investorCardsEnabled: true,
        skillsEnabled: false,
      },
    })

    // 1. Human AFK on awaiting_roll -> auto ROLL_DICE
    expect(getPendingHumanActorId(initial)).toBe('p1')
    expect(decideAfkTurnAction(initial)).toEqual({ type: 'ROLL_DICE', playerId: 'p1' })

    // 2. Suppose first roll is DOUBLE (2 + 2 -> #4 Bea Cukai) -> stays awaiting_roll (doublesCount=1)
    const afterDouble = gameReducer(initial, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [2, 2],
    }).state
    expect(afterDouble.phase).toBe('awaiting_roll')
    expect(afterDouble.doublesCount).toBe(1)
    expect(decideAfkTurnAction(afterDouble)).toEqual({ type: 'ROLL_DICE', playerId: 'p1' })

    // 3. Second roll lands on unowned property #6 (2 + 0 unavailable -> 1 + 1? Wait: 1 + 2 = #7, 2 + 1? Let's do 1+4 = 5? #9 Phi Phi = 2+3=5 -> unowned!)
    const landedUnowned = gameReducer(afterDouble, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [2, 3],
    }).state
    expect(landedUnowned.phase).toBe('awaiting_decision')
    expect(landedUnowned.pendingPropertyTileId).toBe(9)

    // AFK MUST skip buying property (never BUY_PROPERTY!)
    const skipAction = decideAfkTurnAction(landedUnowned)
    expect(skipAction).toEqual({ type: 'SKIP_PROPERTY', playerId: 'p1', tileId: 9 })

    // 4. Skipping opens auction -> any AFK bidder MUST pass auction (never PLACE_BID!)
    let current = gameReducer(landedUnowned, skipAction!).state
    expect(current.phase).toBe('awaiting_auction')
    while (current.phase === 'awaiting_auction') {
      const passAct = decideAfkTurnAction(current)
      expect(passAct?.type).toBe('PASS_AUCTION')
      current = gameReducer(current, passAct!).state
    }
    expect(current.owners[9]).toBeUndefined()

    // 5. Even when owning a complete monopoly with plenty of cash, AFK ends turn without building houses!
    const flushMonopoly = {
      ...current,
      phase: 'awaiting_end_turn' as const,
      owners: { 1: 'p1', 3: 'p1' },
      players: current.players.map((p) => (p.id === 'p1' ? { ...p, cash: 5000 } : p)),
    }
    expect(decideAfkTurnAction(flushMonopoly)).toEqual({ type: 'END_TURN', playerId: 'p1' })
  })

  it('declines investor offers and resolves card reveal & normal rent without spending Angel cards', () => {
    const initial = createInitialGameState(PLAYERS, {
      shuffleDecks: false,
      config: {
        rollForOrder: false,
        firstRoundSafe: false,
        investorCardsEnabled: true,
        skillsEnabled: false,
      },
    })

    // Investor offer -> sharePercent: 0
    const withOffer = {
      ...initial,
      phase: 'awaiting_investment_decision' as const,
      pendingInvestmentOffer: {
        playerId: 'p1',
        group: 'brown' as const,
        ownerId: 'p2',
        tileId: 1,
        valuation: 120,
        currentSharePercent: 0,
        maxAddPercent: 40,
        premiumRate: 0.25,
        nextPhaseAfter: 'awaiting_end_turn' as const,
      },
    }
    expect(decideAfkTurnAction(withOffer)).toEqual({
      type: 'RESPOND_INVESTMENT_OFFER',
      playerId: 'p1',
      sharePercent: 0,
    })

    // Rent decision with Angel card -> still pays normal rent (never wastes Angel automatically)
    const withRent = {
      ...initial,
      phase: 'awaiting_rent_decision' as const,
      players: initial.players.map((p) => (p.id === 'p1' ? { ...p, angelCards: 2 } : p)),
      pendingRent: {
        playerId: 'p1',
        ownerId: 'p2',
        tileId: 3,
        amount: 40,
        nextPhaseAfter: 'awaiting_end_turn' as const,
      },
    }
    expect(decideAfkTurnAction(withRent)).toEqual({
      type: 'PAY_NORMAL_RENT',
      playerId: 'p1',
    })
  })
})
