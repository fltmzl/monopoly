import { describe, expect, it } from 'vitest'
import {
  ACTIVE_SKILLS,
  CHANCE_CARDS,
  COMMUNITY_CHEST_CARDS,
  GO_SALARY,
  PASSIVE_SKILLS,
  PLAYER_COLORS,
  RENT_PHASE_BASE_TURNS,
  STARTING_CASH,
  calculateMaxLiquidationCash,
  calculateTileRent,
  canMortgageProperty,
  canSellHouse,
  computeComplexValuation,
  computeInvestorPartialRent,
  computeInvestorPurchaseCost,
  computeInvestorSellRefund,
  createInitialGameState,
  decideBotAction,
  formatRentMultiplier,
  gameReducer,
  getBoardRoundFromPlayers,
  getBoardSize,
  getBoardTiles,
  getCornerTileIds,
  getInvestorPremiumRate,
  getPickpocketCandidates,
  getPickpocketTargets,
  getRentPhaseFromRound,
  getRentPhaseFromTurn,
  getRentPhaseMultiplier,
  getRentPhaseStartRound,
  getRentPhaseStartTurn,
  getTileById,
  isTileBlockedFromTrade,
  resolveCardTargetTileId,
} from './index'
import type { GameState, PlayerSetupConfig } from './types'

const PLAYERS: PlayerSetupConfig[] = [
  { id: 'p1', name: 'Alex', isBot: false, color: '#ef4444', token: 'crown' },
  { id: 'p2', name: 'Bot Alpha', isBot: true, color: '#3b82f6', token: 'rocket' },
]

const CLASSIC_CONFIG = {
  rollForOrder: false,
  firstRoundSafe: false,
  countryBuyFirst: false,
  skillsEnabled: false,
  investorCardsEnabled: false,
}

describe('Monopoly Fase 1 Engine', () => {
  it('initializes players with $1500 at position 0', () => {
    const state = createInitialGameState(PLAYERS, { config: CLASSIC_CONFIG })
    expect(state.players).toHaveLength(2)
    expect(state.players[0].cash).toBe(STARTING_CASH)
    expect(state.players[0].position).toBe(0)
    expect(state.phase).toBe('awaiting_roll')
  })

  it('moves player, offers unowned property, and allows buying', () => {
    const initial = createInitialGameState(PLAYERS, { config: CLASSIC_CONFIG })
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
    const initial = createInitialGameState(PLAYERS, { shuffleDecks: false, config: CLASSIC_CONFIG })
    // Roll 1 + 1 = 2 (Community Chest -> awaits card reveal first, then awaiting_roll again)
    const doubleRoll = gameReducer(initial, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 1],
    })

    expect(doubleRoll.state.doublesCount).toBe(1)
    expect(doubleRoll.state.phase).toBe('awaiting_card_reveal')

    const afterCard = gameReducer(doubleRoll.state, {
      type: 'APPLY_DRAWN_CARD',
      playerId: 'p1',
    })
    expect(afterCard.state.phase).toBe('awaiting_roll')

    // Second roll non-double from tile 2: 1 + 2 = 3 -> tile 5 Reading RR ($200)
    const secondRoll = gameReducer(afterCard.state, {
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
    expect(skipRes.state.phase).toBe('awaiting_auction')
    const p2Pass = gameReducer(skipRes.state, { type: 'PASS_AUCTION', playerId: 'p2' })
    const p1Pass = gameReducer(p2Pass.state, { type: 'PASS_AUCTION', playerId: 'p1' })
    expect(p1Pass.state.phase).toBe('awaiting_end_turn')

    const endRes = gameReducer(p1Pass.state, {
      type: 'END_TURN',
      playerId: 'p1',
    })
    expect(endRes.state.currentPlayerIndex).toBe(1)
    expect(endRes.state.phase).toBe('awaiting_roll')
  })

  it('keeps extra roll paused on awaiting_roll after mid-turn trade on doubles until player rolls manually and ends turn', () => {
    const initial = createInitialGameState(PLAYERS, { shuffleDecks: false, config: CLASSIC_CONFIG })
    const seeded: GameState = {
      ...initial,
      owners: { 1: 'p1', 3: 'p2', 9: 'p1' },
    }
    // 1. P1 rolls doubles 2 + 2 = 4 (Tax tile -> settles tax, stays awaiting_roll with doublesCount=1)
    const doubleRoll = gameReducer(seeded, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [2, 2],
    })
    expect(doubleRoll.state.doublesCount).toBe(1)
    expect(doubleRoll.state.phase).toBe('awaiting_roll')
    expect(doubleRoll.state.currentPlayerIndex).toBe(0)

    // 2. Mid-doubles Trade before second roll
    const proposed = gameReducer(doubleRoll.state, {
      type: 'PROPOSE_TRADE',
      playerId: 'p1',
      toPlayerId: 'p2',
      offerCash: 100,
      offerTileIds: [],
      offerJailCards: 0,
      requestCash: 0,
      requestTileIds: [3],
      requestJailCards: 0,
    })
    expect(proposed.state.pendingTrade).not.toBeNull()
    const accepted = gameReducer(proposed.state, { type: 'ACCEPT_TRADE', playerId: 'p2' })
    expect(accepted.state.owners[3]).toBe('p1')
    expect(accepted.state.doublesCount).toBe(1)
    expect(accepted.state.phase).toBe('awaiting_roll')
    expect(accepted.state.currentPlayerIndex).toBe(0)

    // 3. Manual second roll (non-double: 2 + 3 = 5 -> tile 9 owned by p1 -> awaits end turn)
    const secondRoll = gameReducer(accepted.state, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [2, 3],
    })
    expect(secondRoll.state.doublesCount).toBe(0)
    expect(secondRoll.state.phase).toBe('awaiting_end_turn')

    // 4. End turn advances to P2
    const endRes = gameReducer(secondRoll.state, {
      type: 'END_TURN',
      playerId: 'p1',
    })
    expect(endRes.state.currentPlayerIndex).toBe(1)
    expect(endRes.state.phase).toBe('awaiting_roll')
  })

  it('awards $200 salary when passing GO', () => {
    const initial = createInitialGameState(PLAYERS, { config: CLASSIC_CONFIG })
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

  it('enters debt settlement when player cannot pay rent, then declares bankruptcy + winner on DECLARE_BANKRUPT', () => {
    const initial = createInitialGameState(PLAYERS, { config: CLASSIC_CONFIG })
    const setup = {
      ...initial,
      owners: { 39: 'p2' }, // Marina Bay Sands owned by Bot Alpha ($50 base rent)
      players: initial.players.map((p) =>
        p.id === 'p1' ? { ...p, position: 35, cash: 40 } : p,
      ),
    }

    const res = gameReducer(setup, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })

    expect(res.state.phase).toBe('awaiting_debt_settlement')
    expect(res.state.pendingDebt?.playerId).toBe('p1')
    expect(res.state.pendingDebt?.amount).toBe(50)
    expect(res.state.pendingDebt?.creditorId).toBe('p2')
    expect(res.state.players[0].bankrupt).toBe(false)
    expect(res.events.some((e) => e.type === 'DEBT_INCURRED')).toBe(true)

    const bankruptRes = gameReducer(res.state, {
      type: 'DECLARE_BANKRUPT',
      playerId: 'p1',
    })

    expect(bankruptRes.state.players[0].bankrupt).toBe(true)
    expect(bankruptRes.state.players[1].cash).toBe(STARTING_CASH + 40)
    expect(bankruptRes.state.pendingDebt).toBeNull()
    expect(bankruptRes.state.phase).toBe('game_over')
    expect(bankruptRes.state.winnerId).toBe('p2')
    expect(bankruptRes.events.some((e) => e.type === 'GAME_WON')).toBe(true)
  })

  it('bot AI selects roll, buy, and end turn actions appropriately', () => {
    const initial = createInitialGameState(PLAYERS, { config: CLASSIC_CONFIG })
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
    const initial = createInitialGameState(PLAYERS, { config: CLASSIC_CONFIG })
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
    const initial = createInitialGameState(PLAYERS, { config: CLASSIC_CONFIG })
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
    const p1Pass = gameReducer(p2Skip.state, { type: 'PASS_AUCTION', playerId: 'p1' })
    const p2Pass = gameReducer(p1Pass.state, { type: 'PASS_AUCTION', playerId: 'p2' })
    const backToP1 = gameReducer(p2Pass.state, { type: 'END_TURN', playerId: 'p2' })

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

    expect(calculateTileRent(tile1, owners, 7, {})).toBe(2)
    expect(calculateTileRent(tile1, owners, 7, { 1: 1 })).toBe(10)
    expect(calculateTileRent(tile1, owners, 7, { 1: 2 })).toBe(30)
    expect(calculateTileRent(tile1, owners, 7, { 1: 3 })).toBe(90)
    expect(calculateTileRent(tile1, owners, 7, { 1: 4 })).toBe(160)
    expect(calculateTileRent(tile1, owners, 7, { 1: 5 })).toBe(250)
    expect(calculateTileRent(tile1, owners, 7, { 1: 5 }, { 1: true })).toBe(0)

    // Balanced Railroad ($35/$75/$150/$300) and Utility (10x/20x dice) rents
    const airport = getTileById(5)
    expect(calculateTileRent(airport, { 5: 'p1' }, 7, {})).toBe(35)
    expect(calculateTileRent(airport, { 5: 'p1', 15: 'p1' }, 7, {})).toBe(75)
    expect(calculateTileRent(airport, { 5: 'p1', 15: 'p1', 25: 'p1' }, 7, {})).toBe(150)
    expect(calculateTileRent(airport, { 5: 'p1', 15: 'p1', 25: 'p1', 35: 'p1' }, 7, {})).toBe(300)

    const utility = getTileById(12)
    expect(calculateTileRent(utility, { 12: 'p1' }, 7, {})).toBe(70)
    expect(calculateTileRent(utility, { 12: 'p1', 28: 'p1' }, 7, {})).toBe(140)
  })

  it('enforces even-build/sell house rules and mortgage/unmortgage constraints', () => {
    const initial = createInitialGameState(PLAYERS, { shuffleDecks: false, config: CLASSIC_CONFIG })
    const setup = {
      ...initial,
      owners: { 1: 'p1', 3: 'p1' }, // Complete brown complex
    }

    // Build 1st house on tile 1 ($50)
    const b1 = gameReducer(setup, { type: 'BUILD_HOUSE', playerId: 'p1', tileId: 1 })
    expect(b1.state.houses[1]).toBe(1)
    expect(b1.state.players[0].cash).toBe(STARTING_CASH - 50)

    // Cannot build 2nd house on tile 1 before tile 3 has 1 house
    const illegalUneven = gameReducer(b1.state, { type: 'BUILD_HOUSE', playerId: 'p1', tileId: 1 })
    expect(illegalUneven.state.houses[1]).toBe(1)

    // Build 1st house on tile 3, then 2nd house on tile 1 succeeds
    const b2 = gameReducer(b1.state, { type: 'BUILD_HOUSE', playerId: 'p1', tileId: 3 })
    expect(b2.state.houses[3]).toBe(1)
    const b3 = gameReducer(b2.state, { type: 'BUILD_HOUSE', playerId: 'p1', tileId: 1 })
    expect(b3.state.houses[1]).toBe(2)

    // Cannot mortgage while group has buildings
    const illegalMortgage = gameReducer(b3.state, {
      type: 'MORTGAGE_PROPERTY',
      playerId: 'p1',
      tileId: 3,
    })
    expect(illegalMortgage.state.mortgaged[3]).toBeUndefined()

    // Even sell down to 0, then mortgage & unmortgage (+10%)
    const s1 = gameReducer(b3.state, { type: 'SELL_HOUSE', playerId: 'p1', tileId: 1 })
    const s2 = gameReducer(s1.state, { type: 'SELL_HOUSE', playerId: 'p1', tileId: 1 })
    const s3 = gameReducer(s2.state, { type: 'SELL_HOUSE', playerId: 'p1', tileId: 3 })
    expect(s3.state.houses[1]).toBeUndefined()
    expect(s3.state.houses[3]).toBeUndefined()

    const cashBeforeMortgage = s3.state.players[0].cash
    const mort = gameReducer(s3.state, { type: 'MORTGAGE_PROPERTY', playerId: 'p1', tileId: 1 })
    expect(mort.state.mortgaged[1]).toBe(true)
    expect(mort.state.players[0].cash).toBe(cashBeforeMortgage + 30)

    const unmort = gameReducer(mort.state, { type: 'UNMORTGAGE_PROPERTY', playerId: 'p1', tileId: 1 })
    expect(unmort.state.mortgaged[1]).toBeUndefined()
    expect(unmort.state.players[0].cash).toBe(cashBeforeMortgage + 30 - 33)
  })

  it('runs auction on property skip and awards property to highest bidder', () => {
    const initial = createInitialGameState(PLAYERS, { shuffleDecks: false, config: CLASSIC_CONFIG })
    const landed = gameReducer(initial, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 2],
    })
    expect(landed.state.pendingPropertyTileId).toBe(3)

    const skipped = gameReducer(landed.state, {
      type: 'SKIP_PROPERTY',
      playerId: 'p1',
      tileId: 3,
    })
    expect(skipped.state.phase).toBe('awaiting_auction')
    expect(skipped.state.auction?.tileId).toBe(3)

    // p2 bids $40, p1 passes -> p2 wins for $40
    const bid = gameReducer(skipped.state, { type: 'PLACE_BID', playerId: 'p2', amount: 40 })
    const pass = gameReducer(bid.state, { type: 'PASS_AUCTION', playerId: 'p1' })
    expect(pass.state.phase).toBe('awaiting_end_turn')
    expect(pass.state.owners[3]).toBe('p2')
    expect(pass.state.players[1].cash).toBe(STARTING_CASH - 40)
  })

  it('draws cards on Chance / Community Chest and supports Use Jail Card + Trade', () => {
    const initial = createInitialGameState(PLAYERS, { shuffleDecks: false, config: CLASSIC_CONFIG })
    // Tile 2 is Community Chest; deck order [0] = chest-bonus (+$200)
    const chestRoll = gameReducer(initial, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 1],
    })
    expect(chestRoll.events.some((e) => e.type === 'CARD_DRAWN')).toBe(true)
    expect(chestRoll.state.phase).toBe('awaiting_card_reveal')
    // Card effect is NOT applied until player closes/confirms the revealed card
    expect(chestRoll.state.players[0].cash).toBe(STARTING_CASH)

    const chestApplied = gameReducer(chestRoll.state, {
      type: 'APPLY_DRAWN_CARD',
      playerId: 'p1',
    })
    expect(chestApplied.state.players[0].cash).toBe(STARTING_CASH + 200)

    // Jail card escape
    const jailedWithCard = {
      ...initial,
      players: initial.players.map((p, idx) =>
        idx === 0 ? { ...p, position: 10, inJail: true, jailCards: 1 } : p,
      ),
    }
    const escaped = gameReducer(jailedWithCard, { type: 'USE_JAIL_CARD', playerId: 'p1' })
    expect(escaped.state.players[0].inJail).toBe(false)
    expect(escaped.state.players[0].jailCards).toBe(0)

    // Trade proposal evaluated by Bot AI (p2 completes brown complex -> Bot accepts fair deal)
    const tradeSetup = {
      ...initial,
      owners: { 1: 'p1', 3: 'p2' },
    }
    const proposed = gameReducer(tradeSetup, {
      type: 'PROPOSE_TRADE',
      playerId: 'p1',
      toPlayerId: 'p2',
      offerCash: 0,
      offerTileIds: [1],
      offerJailCards: 0,
      requestCash: 80,
      requestTileIds: [],
      requestJailCards: 0,
    })
    expect(proposed.state.pendingTrade).not.toBeNull()
    const botDecision = decideBotAction(proposed.state)
    expect(botDecision).toEqual({ type: 'ACCEPT_TRADE', playerId: 'p2' })

    const accepted = gameReducer(proposed.state, botDecision!)
    expect(accepted.state.pendingTrade).toBeNull()
    expect(accepted.state.owners[1]).toBe('p2')
    expect(accepted.state.players[0].cash).toBe(STARTING_CASH + 80)
    expect(accepted.state.players[1].cash).toBe(STARTING_CASH - 80)
  })

  it('builds houses evenly across a complete color group in one action', () => {
    const initial = createInitialGameState(PLAYERS, { shuffleDecks: false, config: CLASSIC_CONFIG })
    const setup = {
      ...initial,
      owners: { 1: 'p1', 3: 'p1' },
    }

    const g1 = gameReducer(setup, { type: 'BUILD_GROUP_HOUSES', playerId: 'p1', group: 'brown' })
    expect(g1.state.houses[1]).toBe(1)
    expect(g1.state.houses[3]).toBe(1)
    expect(g1.state.players[0].cash).toBe(STARTING_CASH - 100)
  })

  it('respects custom GameConfig rules (startingCash, doubleGoBonus, jailBail, no-auction, freeParkingJackpot)', () => {
    const initial = createInitialGameState(PLAYERS, {
      shuffleDecks: false,
      config: {
        startingCash: 2500,
        goSalary: 300,
        jailBailCost: 100,
        auctionEnabled: false,
        doubleGoBonus: true,
        freeParkingJackpot: true,
        rollForOrder: false,
        firstRoundSafe: false,
        countryBuyFirst: false,
        skillsEnabled: false,
      },
    })
    expect(initial.players[0].cash).toBe(2500)
    expect(initial.players[1].cash).toBe(2500)

    // 1. Landing directly on GO awards 2x goSalary (600)
    const beforeGo = {
      ...initial,
      players: initial.players.map((p, i) => (i === 0 ? { ...p, position: 36 } : p)),
    }
    const onGo = gameReducer(beforeGo, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 3] })
    expect(onGo.state.players[0].position).toBe(0)
    expect(onGo.state.players[0].cash).toBe(2500 + 600)

    // 2. Skip property with auctionEnabled: false skips straight to end_turn without auction
    const onProp = gameReducer(initial, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 2] })
    const skipped = gameReducer(onProp.state, { type: 'SKIP_PROPERTY', playerId: 'p1', tileId: 3 })
    expect(skipped.state.phase).toBe('awaiting_end_turn')
    expect(skipped.state.auction).toBeNull()

    // 3. Tax feeds Free Parking Pot and landing on Free Parking (#20) opens 2 choices
    const taxRoll = gameReducer(initial, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 3] })
    expect(taxRoll.state.freeParkingPot).toBe(200)
    const beforeParking = {
      ...taxRoll.state,
      phase: 'awaiting_roll' as const,
      currentPlayerIndex: 1,
      players: taxRoll.state.players.map((p, i) => (i === 1 ? { ...p, position: 16 } : p)),
    }
    const landedParking = gameReducer(beforeParking, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [1, 3],
    })
    expect(landedParking.state.phase).toBe('awaiting_free_parking')

    // Option A: Take accumulated pot
    const tookPot = gameReducer(landedParking.state, {
      type: 'FREE_PARKING_TAKE_POT',
      playerId: 'p2',
    })
    expect(tookPot.state.freeParkingPot).toBe(0)
    expect(tookPot.state.players[1].cash).toBe(2500 + 200)
    expect(tookPot.state.phase).toBe('awaiting_end_turn')

    // Option B: Teleport from Free Parking to unowned tile #3 (passes GO -> collects $300 + prompts buy)
    const teleported = gameReducer(landedParking.state, {
      type: 'FREE_PARKING_TELEPORT',
      playerId: 'p2',
      targetTileId: 3,
    })
    expect(teleported.state.players[1].position).toBe(3)
    expect(teleported.state.players[1].cash).toBe(2500 + 300)
    expect(teleported.state.phase).toBe('awaiting_decision')
    expect(teleported.state.pendingPropertyTileId).toBe(3)

    // 4. Custom jailBailCost (100)
    const inJail = {
      ...initial,
      players: initial.players.map((p, i) => (i === 0 ? { ...p, position: 10, inJail: true } : p)),
    }
    const bailed = gameReducer(inJail, { type: 'PAY_JAIL_BAIL', playerId: 'p1' })
    expect(bailed.state.players[0].cash).toBe(2500 - 100)
    expect(bailed.state.players[0].inJail).toBe(false)
  })

  it('supports up to 8 players and forces distinct colors across all players', () => {
    expect(PLAYER_COLORS.length).toBeGreaterThanOrEqual(12)
    const eightPlayersSameColor: PlayerSetupConfig[] = Array.from({ length: 8 }, (_, idx) => ({
      id: `p${idx + 1}`,
      name: `Player ${idx + 1}`,
      isBot: idx > 0,
      color: '#ef4444', // Intentionally duplicated
      token: 'crown',
    }))

    const state = createInitialGameState(eightPlayersSameColor)
    expect(state.players).toHaveLength(8)
    const uniqueColors = new Set(state.players.map((p) => p.color.toLowerCase()))
    expect(uniqueColors.size).toBe(8)
  })

  it('determines starting player by highest opening dice roll with tie-breaker rounds', () => {
    const threePlayers: PlayerSetupConfig[] = [
      ...PLAYERS,
      { id: 'p3', name: 'Cara', isBot: true, color: '#22c55e', token: 'gem' },
    ]
    const initial = createInitialGameState(threePlayers, {
      config: { rollForOrder: true, firstRoundSafe: true, skillsEnabled: false },
    })
    expect(initial.phase).toBe('determining_order')
    expect(initial.orderRoll?.round).toBe(1)

    // Round 1: p1=9 (4+5), p2=9 (3+6), p3=4 (2+2) -> p1 & p2 tie, p3 eliminated
    const r1p1 = gameReducer(initial, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [4, 5] })
    expect(r1p1.state.players[0].position).toBe(0)
    expect(r1p1.state.currentPlayerIndex).toBe(1)

    expect(decideBotAction(r1p1.state)).toEqual({ type: 'ROLL_DICE', playerId: 'p2' })
    const r1p2 = gameReducer(r1p1.state, { type: 'ROLL_DICE', playerId: 'p2', forcedDice: [3, 6] })
    expect(r1p2.state.currentPlayerIndex).toBe(2)

    const r1p3 = gameReducer(r1p2.state, { type: 'ROLL_DICE', playerId: 'p3', forcedDice: [2, 2] })
    expect(r1p3.state.phase).toBe('determining_order')
    expect(r1p3.state.orderRoll?.round).toBe(2)
    expect(r1p3.state.orderRoll?.contenderIds).toEqual(['p1', 'p2'])
    expect(r1p3.events.some((e) => e.type === 'ORDER_TIEBREAKER')).toBe(true)

    // Tie-breaker Round 2: p1=5 (2+3), p2=10 (4+6) -> p2 wins and starts turn 1!
    const r2p1 = gameReducer(r1p3.state, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [2, 3] })
    expect(r2p1.state.currentPlayerIndex).toBe(1)

    const r2p2 = gameReducer(r2p1.state, { type: 'ROLL_DICE', playerId: 'p2', forcedDice: [4, 6] })
    expect(r2p2.state.phase).toBe('awaiting_roll')
    expect(r2p2.state.orderRoll).toBeNull()
    expect(r2p2.state.currentPlayerIndex).toBe(1)
    expect(r2p2.state.turnNumber).toBe(1)
    expect(r2p2.events.some((e) => e.type === 'ORDER_DETERMINED')).toBe(true)
  })

  it('blocks buying, rent, tax, jail, cards, and Free Parking during lap 0 when firstRoundSafe is enabled', () => {
    const initial = createInitialGameState(PLAYERS, {
      shuffleDecks: false,
      config: {
        rollForOrder: false,
        firstRoundSafe: true,
        freeParkingJackpot: true,
        countryBuyFirst: false,
        skillsEnabled: false,
      },
    })
    expect(initial.players[0].laps).toBe(0)

    // 1. Land on unowned property (#3) on lap 0 -> no buy prompt, no auction
    const onPropLap0 = gameReducer(initial, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 2],
    })
    expect(onPropLap0.state.players[0].position).toBe(3)
    expect(onPropLap0.state.pendingPropertyTileId).toBeNull()
    expect(onPropLap0.state.phase).toBe('awaiting_end_turn')
    expect(onPropLap0.events.some((e) => e.type === 'PROPERTY_OFFERED')).toBe(false)

    // 2. Land on Tax (#4 Bea Cukai) on lap 0 -> NO tax charged!
    const onTaxLap0 = gameReducer(initial, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })
    expect(onTaxLap0.state.players[0].position).toBe(4)
    expect(onTaxLap0.state.players[0].cash).toBe(STARTING_CASH)
    expect(onTaxLap0.state.freeParkingPot).toBe(0)
    expect(onTaxLap0.events.some((e) => e.type === 'TAX_PAID')).toBe(false)

    // 3. Land on owned property (#3) on lap 0 -> NO rent charged!
    const ownedTileSetup = {
      ...initial,
      owners: { 3: 'p2' },
    }
    const onOwnedLap0 = gameReducer(ownedTileSetup, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 2],
    })
    expect(onOwnedLap0.state.players[0].cash).toBe(STARTING_CASH)
    expect(onOwnedLap0.state.players[1].cash).toBe(STARTING_CASH)
    expect(onOwnedLap0.events.some((e) => e.type === 'RENT_PAID')).toBe(false)

    // 4. Land on Masuk Penjara (#30) on lap 0 -> NOT sent to Jail!
    const beforeJailLap0 = {
      ...initial,
      players: initial.players.map((p, i) => (i === 0 ? { ...p, position: 26 } : p)),
    }
    const onGoToJailLap0 = gameReducer(beforeJailLap0, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })
    expect(onGoToJailLap0.state.players[0].position).toBe(30)
    expect(onGoToJailLap0.state.players[0].inJail).toBe(false)
    expect(onGoToJailLap0.events.some((e) => e.type === 'SENT_TO_JAIL')).toBe(false)

    // 5. Land on Community Chest (#2) on lap 0 -> no card drawn
    const backToStart = {
      ...initial,
      players: initial.players.map((p, i) => (i === 0 ? { ...p, position: 0 } : p)),
    }
    const onChestLap0 = gameReducer(backToStart, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 1],
    })
    expect(onChestLap0.events.some((e) => e.type === 'CARD_DRAWN')).toBe(false)
    expect(onChestLap0.state.players[0].cash).toBe(STARTING_CASH)

    // 6. Land on Transit Bebas (#20) on lap 0 with money in Pot -> cannot claim Pot or teleport
    const beforeParkingLap0 = {
      ...initial,
      freeParkingPot: 500,
      players: initial.players.map((p, i) => (i === 0 ? { ...p, position: 16 } : p)),
    }
    const onParkingLap0 = gameReducer(beforeParkingLap0, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })
    expect(onParkingLap0.state.phase).toBe('awaiting_end_turn')
    expect(onParkingLap0.state.freeParkingPot).toBe(500)
    expect(onParkingLap0.state.players[0].cash).toBe(STARTING_CASH)

    // 7. Pass GO (#38 + 5 -> #3, laps becomes 1) -> unowned property (#3) IS offered!
    const nearGo = {
      ...initial,
      players: initial.players.map((p, i) => (i === 0 ? { ...p, position: 38 } : p)),
    }
    const passedGoAndLanded = gameReducer(nearGo, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [2, 3],
    })
    expect(passedGoAndLanded.state.players[0].laps).toBe(1)
    expect(passedGoAndLanded.state.players[0].position).toBe(3)
    expect(passedGoAndLanded.state.phase).toBe('awaiting_decision')
    expect(passedGoAndLanded.state.pendingPropertyTileId).toBe(3)
    expect(passedGoAndLanded.events.some((e) => e.type === 'PROPERTY_OFFERED')).toBe(true)

    // 8. Rolling 3x doubles on lap 0 still sends player to Jail!
    const d1 = gameReducer(initial, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 1],
    })
    expect(d1.state.doublesCount).toBe(1)
    expect(d1.state.phase).toBe('awaiting_roll')

    const d2 = gameReducer(d1.state, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [2, 2],
    })
    expect(d2.state.doublesCount).toBe(2)
    expect(d2.state.phase).toBe('awaiting_roll')

    const d3 = gameReducer(d2.state, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [3, 3],
    })
    expect(d3.state.players[0].position).toBe(10)
    expect(d3.state.players[0].inJail).toBe(true)
    expect(d3.state.doublesCount).toBe(0)
    expect(d3.state.phase).toBe('awaiting_end_turn')
    expect(d3.events.some((e) => e.type === 'SENT_TO_JAIL' && e.reason === 'three_doubles')).toBe(true)
  })

  it('enforces countryBuyFirst rule: hub country must be owned before complexes can be bought by anyone', () => {
    const initial = createInitialGameState(PLAYERS, {
      shuffleDecks: false,
      config: {
        rollForOrder: false,
        firstRoundSafe: false,
        countryBuyFirst: true,
        skillsEnabled: false,
      },
    })

    // 1. p1 lands on #3 Teluk Ha Long while #1 Negara Vietnam is unowned -> locked!
    const lockedLand = gameReducer(initial, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 2],
    })
    expect(lockedLand.state.players[0].position).toBe(3)
    expect(lockedLand.state.phase).toBe('awaiting_end_turn')
    expect(lockedLand.state.pendingPropertyTileId).toBeNull()
    expect(lockedLand.events.some((e) => e.type === 'PROPERTY_OFFERED')).toBe(false)

    // 2. Railroads (#5) are NOT locked by countryBuyFirst
    const beforeAirport = {
      ...initial,
      players: initial.players.map((p, i) => (i === 0 ? { ...p, position: 1 } : p)),
    }
    const airportLand = gameReducer(beforeAirport, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })
    expect(airportLand.state.phase).toBe('awaiting_decision')
    expect(airportLand.state.pendingPropertyTileId).toBe(5)

    // 3. After p1 owns #1 Negara Vietnam, p2 (another player) lands on #3 -> CAN buy!
    const withCountryOwned = {
      ...initial,
      owners: { 1: 'p1' },
      currentPlayerIndex: 1,
    }
    const unlockedForOther = gameReducer(withCountryOwned, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [1, 2],
    })
    expect(unlockedForOther.state.phase).toBe('awaiting_decision')
    expect(unlockedForOther.state.pendingPropertyTileId).toBe(3)

    const boughtByOther = gameReducer(unlockedForOther.state, {
      type: 'BUY_PROPERTY',
      playerId: 'p2',
      tileId: 3,
    })
    expect(boughtByOther.state.owners[3]).toBe('p2')
  })

  it('supports counter-trade negotiation swapping proposer/recipient and settling accepted counter offer', () => {
    const initial = createInitialGameState(PLAYERS, {
      shuffleDecks: false,
      config: CLASSIC_CONFIG,
    })
    const setup = {
      ...initial,
      owners: { 1: 'p1', 3: 'p2' },
    }

    // p1 proposes: give tile #1, ask tile #3 + $50
    const proposed = gameReducer(setup, {
      type: 'PROPOSE_TRADE',
      playerId: 'p1',
      toPlayerId: 'p2',
      offerCash: 0,
      offerTileIds: [1],
      offerJailCards: 0,
      requestCash: 50,
      requestTileIds: [3],
      requestJailCards: 0,
    })
    expect(proposed.state.pendingTrade?.fromPlayerId).toBe('p1')
    expect(proposed.state.pendingTrade?.toPlayerId).toBe('p2')

    // Non-recipient (p1) cannot counter their own offer
    const invalidCounter = gameReducer(proposed.state, {
      type: 'COUNTER_TRADE',
      playerId: 'p1',
      offerCash: 0,
      offerTileIds: [1],
      offerJailCards: 0,
      requestCash: 100,
      requestTileIds: [3],
      requestJailCards: 0,
    })
    expect(invalidCounter.events).toHaveLength(0)

    // p2 counters: give tile #3 + $20, ask tile #1
    const countered = gameReducer(proposed.state, {
      type: 'COUNTER_TRADE',
      playerId: 'p2',
      offerCash: 20,
      offerTileIds: [3],
      offerJailCards: 0,
      requestCash: 0,
      requestTileIds: [1],
      requestJailCards: 0,
    })
    expect(countered.events.some((e) => e.type === 'TRADE_COUNTERED')).toBe(true)
    expect(countered.state.pendingTrade?.fromPlayerId).toBe('p2')
    expect(countered.state.pendingTrade?.toPlayerId).toBe('p1')
    expect(countered.state.pendingTrade?.offerCash).toBe(20)

    // p1 accepts counter offer
    const accepted = gameReducer(countered.state, { type: 'ACCEPT_TRADE', playerId: 'p1' })
    expect(accepted.state.pendingTrade).toBeNull()
    expect(accepted.state.owners[1]).toBe('p2')
    expect(accepted.state.owners[3]).toBe('p1')
    expect(accepted.state.players[0].cash).toBe(STARTING_CASH + 20)
    expect(accepted.state.players[1].cash).toBe(STARTING_CASH - 20)
  })

  it('allows selling buildings, mortgaging, and trading to pay off debt without going bankrupt', () => {
    const initial = createInitialGameState(PLAYERS, { config: CLASSIC_CONFIG })
    const setup = {
      ...initial,
      owners: { 1: 'p1', 3: 'p1', 5: 'p1', 39: 'p2' },
      houses: { 1: 1 },
      players: initial.players.map((p) =>
        p.id === 'p1' ? { ...p, position: 35, cash: 40 } : p,
      ),
    }

    // Lands on tile 39 ($50 rent) with $40 cash -> enters awaiting_debt_settlement
    const debtRes = gameReducer(setup, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })
    expect(debtRes.state.phase).toBe('awaiting_debt_settlement')
    expect(debtRes.state.pendingDebt?.amount).toBe(50)

    // Cannot end turn or build before paying debt
    const blockedEndTurn = gameReducer(debtRes.state, { type: 'END_TURN', playerId: 'p1' })
    expect(blockedEndTurn.events).toHaveLength(0)

    // Sell house on tile 1 (+$25 -> $65 cash)
    const soldHouse = gameReducer(debtRes.state, {
      type: 'SELL_HOUSE',
      playerId: 'p1',
      tileId: 1,
    })
    expect(soldHouse.state.players[0].cash).toBe(65)

    // Trade tile 5 (railroad) to p2 for $50 cash -> $115 cash
    const proposed = gameReducer(soldHouse.state, {
      type: 'PROPOSE_TRADE',
      playerId: 'p1',
      toPlayerId: 'p2',
      offerCash: 0,
      offerTileIds: [5],
      offerJailCards: 0,
      requestCash: 50,
      requestTileIds: [],
      requestJailCards: 0,
    })
    expect(proposed.state.pendingTrade).not.toBeNull()
    const accepted = gameReducer(proposed.state, { type: 'ACCEPT_TRADE', playerId: 'p2' })
    expect(accepted.state.players[0].cash).toBe(115)
    expect(accepted.state.phase).toBe('awaiting_debt_settlement')

    // Now pay debt ($50) and survive!
    const paid = gameReducer(accepted.state, { type: 'PAY_DEBT', playerId: 'p1' })
    expect(paid.state.phase).toBe('awaiting_end_turn')
    expect(paid.state.pendingDebt).toBeNull()
    expect(paid.state.players[0].bankrupt).toBe(false)
    expect(paid.state.players[0].cash).toBe(115 - 50)
    expect(paid.state.owners[1]).toBe('p1')
    expect(paid.state.owners[3]).toBe('p1')
    expect(paid.state.players[1].cash).toBe(STARTING_CASH - 50 + 50)
  })

  it('bot AI liquidates unmortgaged property to pay debt or declares bankrupt when insolvent', () => {
    const initial = createInitialGameState(PLAYERS, { config: CLASSIC_CONFIG })
    // Bot p2 owes $100 with $30 cash, owns tile 5 (mortgage $100) -> should mortgage then pay
    const salvageable = {
      ...initial,
      currentPlayerIndex: 1,
      phase: 'awaiting_debt_settlement' as const,
      owners: { 5: 'p2' },
      players: initial.players.map((p) => (p.id === 'p2' ? { ...p, cash: 30 } : p)),
      pendingDebt: {
        playerId: 'p2',
        amount: 100,
        creditorId: 'p1',
        reasonLabel: 'Sewa',
        tileId: 39,
        taxTileId: null,
        nextPhaseAfter: 'awaiting_end_turn' as const,
      },
    }

    const firstBotAction = decideBotAction(salvageable)
    expect(firstBotAction).toEqual({ type: 'MORTGAGE_PROPERTY', playerId: 'p2', tileId: 5 })

    const afterMortgage = gameReducer(salvageable, firstBotAction!)
    const secondBotAction = decideBotAction(afterMortgage.state)
    expect(secondBotAction).toEqual({ type: 'PAY_DEBT', playerId: 'p2' })

    // Bot p2 owes $500 with $30 cash and no properties -> should declare bankrupt
    const hopeless = {
      ...salvageable,
      owners: {},
      pendingDebt: { ...salvageable.pendingDebt, amount: 500 },
    }
    expect(decideBotAction(hopeless)).toEqual({ type: 'DECLARE_BANKRUPT', playerId: 'p2' })
  })

  it('supports Kartu Angel draw and blocks rent when player activates USE_ANGEL_CARD', () => {
    const initial = createInitialGameState(PLAYERS, { shuffleDecks: false, config: CLASSIC_CONFIG })
    // Tile 7 is Chance (Undian); force chanceOrder[0] = 10 ('chance-angel')
    const setup = {
      ...initial,
      chanceOrder: [10, ...initial.chanceOrder.filter((i) => i !== 10)],
      chanceCursor: 0,
      owners: { 39: 'p2' },
      players: initial.players.map((p) => (p.id === 'p1' ? { ...p, position: 3 } : p)),
    }

    const rollToCard = gameReducer(setup, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3], // lands on tile 7
    })
    expect(rollToCard.state.phase).toBe('awaiting_card_reveal')
    expect(rollToCard.state.players[0].angelCards).toBe(0)

    const drew = gameReducer(rollToCard.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(drew.state.players[0].angelCards).toBe(1)
    expect(drew.state.phase).toBe('awaiting_end_turn')

    const end1 = gameReducer(drew.state, { type: 'END_TURN', playerId: 'p1' })
    const botRoll = gameReducer(end1.state, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [1, 3], // lands on tile 4 (tax)
    })
    const end2 = gameReducer(botRoll.state, { type: 'END_TURN', playerId: 'p2' })

    // 1. Landing on empty land (#39, houses=0, rent $70) when cash is plenty -> pays directly WITHOUT prompting Angel card
    const nearRent = {
      ...end2.state,
      players: end2.state.players.map((p) => (p.id === 'p1' ? { ...p, position: 35 } : p)),
    }
    const emptyLandPaid = gameReducer(nearRent, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })
    expect(emptyLandPaid.state.phase).toBe('awaiting_end_turn')
    expect(emptyLandPaid.state.pendingRent).toBeNull()
    expect(emptyLandPaid.state.players[0].angelCards).toBe(1)
    expect(emptyLandPaid.state.players[0].cash).toBe(nearRent.players[0].cash - 50)

    // 2. Landing on empty land (#39, rent $50) when cash is NOT enough ($30 < $50) -> prompts Angel card
    const lowCashState = {
      ...end2.state,
      players: end2.state.players.map((p) =>
        p.id === 'p1' ? { ...p, position: 35, cash: 30 } : p,
      ),
    }
    const lowCashPrompt = gameReducer(lowCashState, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })
    expect(lowCashPrompt.state.phase).toBe('awaiting_rent_decision')
    expect(lowCashPrompt.state.pendingRent?.amount).toBe(50)

    // 3. Landing on built property (#39 with 1 house, rent $200) even with plenty of cash -> prompts Angel card and USE_ANGEL_CARD blocks rent
    const builtRent = {
      ...end2.state,
      houses: { 39: 1 },
      players: end2.state.players.map((p) => (p.id === 'p1' ? { ...p, position: 35 } : p)),
    }
    const landedRent = gameReducer(builtRent, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })
    expect(landedRent.state.phase).toBe('awaiting_rent_decision')
    expect(landedRent.state.pendingRent?.amount).toBe(200)

    const shielded = gameReducer(landedRent.state, {
      type: 'USE_ANGEL_CARD',
      playerId: 'p1',
    })
    expect(shielded.state.phase).toBe('awaiting_end_turn')
    expect(shielded.state.pendingRent).toBeNull()
    expect(shielded.state.players[0].angelCards).toBe(0)
    expect(shielded.state.players[0].cash).toBe(builtRent.players[0].cash)
    expect(shielded.events.some((e) => e.type === 'ANGEL_CARD_USED')).toBe(true)
  })

  it('resolves Ambil Alih Paksa, Upgrade Kilat, and Festival Turis 2x Rent', () => {
    const initial = createInitialGameState(PLAYERS, { shuffleDecks: false, config: CLASSIC_CONFIG })
    // 1. Forced Takeover (chanceOrder[0] = 11)
    const takeoverSetup = {
      ...initial,
      chanceOrder: [11, ...initial.chanceOrder.filter((i) => i !== 11)],
      chanceCursor: 0,
      owners: { 1: 'p2', 39: 'p2' },
      houses: { 39: 5 }, // hotel on #39 cannot be taken over
      players: initial.players.map((p) => (p.id === 'p1' ? { ...p, position: 3 } : p)),
    }
    const rollTakeover = gameReducer(takeoverSetup, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })
    const drewTakeover = gameReducer(rollTakeover.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(drewTakeover.state.phase).toBe('awaiting_card_target')
    expect(drewTakeover.state.pendingCardAction?.kind).toBe('forced_takeover')

    // Trying to target hotel #39 is rejected
    const blockedHotel = gameReducer(drewTakeover.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      targetTileId: 39,
    })
    expect(blockedHotel.events).toHaveLength(0)

    // Taking non-hotel #1 succeeds for $0
    const tookTile1 = gameReducer(drewTakeover.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      targetTileId: 1,
    })
    expect(tookTile1.state.owners[1]).toBe('p1')
    expect(tookTile1.state.phase).toBe('awaiting_end_turn')
    expect(tookTile1.events.some((e) => e.type === 'PROPERTY_TAKEN_OVER')).toBe(true)

    // 2. Festival Turis 2x Rent (chanceOrder index 13) doubles p1's rent until p1's next turn
    const festivalSetup = {
      ...initial,
      chanceOrder: [13, ...initial.chanceOrder.filter((i) => i !== 13)],
      chanceCursor: 0,
      owners: { 39: 'p1' },
      players: initial.players.map((p) =>
        p.id === 'p1' ? { ...p, position: 3 } : { ...p, position: 35 },
      ),
    }
    const rollFestival = gameReducer(festivalSetup, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })
    const drewFestival = gameReducer(rollFestival.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(drewFestival.state.rentBoostByPlayer.p1).toBe(true)
    const endP1 = gameReducer(drewFestival.state, { type: 'END_TURN', playerId: 'p1' })

    // p2 lands on p1's #39 -> pays 2x base rent ($50 * 2 = $100)
    const p2Rent = gameReducer(endP1.state, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [1, 3],
    })
    expect(p2Rent.state.players[1].cash).toBe(STARTING_CASH - 100)

    // Ending p2's turn returns to p1 and clears p1's rentBoost
    const endP2 = gameReducer(p2Rent.state, { type: 'END_TURN', playerId: 'p2' })
    expect(endP2.state.rentBoostByPlayer.p1).toBeUndefined()
  })

  it('resolves Paspor Traveling comeback cards: tax_leader, free_unmortgage, swap_property, swap_position', () => {
    const initial = createInitialGameState(PLAYERS, { shuffleDecks: false, config: CLASSIC_CONFIG })
    // Tile 2 is Paspor Traveling (community_chest)
    // 1. Tax leader (chest index 12) + free_unmortgage (chest index 14)
    const setup = {
      ...initial,
      communityChestOrder: [12, 14, 11, 13],
      communityChestCursor: 0,
      owners: { 1: 'p1', 39: 'p2' },
      mortgaged: { 1: true },
      players: initial.players.map((p) =>
        p.id === 'p1' ? { ...p, cash: 200, position: 0 } : { ...p, cash: 2000, position: 15 },
      ),
    }

    // p1 draws tax_leader -> takes 15% of p2's $2000 ($300) after revealing card
    const rollTaxed = gameReducer(setup, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 1], // lands on tile 2, doubles -> awaiting_roll after card
    })
    const taxed = gameReducer(rollTaxed.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(taxed.state.players[0].cash).toBe(500)
    expect(taxed.state.players[1].cash).toBe(1700)

    // p1 rolls to tile 17 (next community chest) -> draws free_unmortgage -> unmortgages tile 1 free
    const beforeChest2 = {
      ...taxed.state,
      players: taxed.state.players.map((p) => (p.id === 'p1' ? { ...p, position: 14 } : p)),
    }
    const rollChest2 = gameReducer(beforeChest2, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 2],
    })
    const unmortgaged = gameReducer(rollChest2.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(unmortgaged.state.mortgaged[1]).toBeUndefined()
    expect(unmortgaged.state.players[0].cash).toBe(500)

    // Next draw: swap_property (index 11)
    const beforeChest3 = {
      ...unmortgaged.state,
      phase: 'awaiting_roll' as const,
      players: unmortgaged.state.players.map((p) => (p.id === 'p1' ? { ...p, position: 0 } : p)),
    }
    const rollChest3 = gameReducer(beforeChest3, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 1],
    })
    const drewSwapProp = gameReducer(rollChest3.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(drewSwapProp.state.phase).toBe('awaiting_card_target')
    expect(drewSwapProp.state.pendingCardAction?.kind).toBe('swap_property')
    const swappedProp = gameReducer(drewSwapProp.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      sourceTileId: 1,
      targetTileId: 39,
    })
    expect(swappedProp.state.owners[1]).toBe('p2')
    expect(swappedProp.state.owners[39]).toBe('p1')

    // Next draw: swap_position (index 13)
    const beforeChest4 = {
      ...swappedProp.state,
      phase: 'awaiting_roll' as const,
      players: swappedProp.state.players.map((p) => (p.id === 'p1' ? { ...p, position: 14 } : p)),
    }
    const rollChest4 = gameReducer(beforeChest4, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 2], // lands on tile 17
    })
    const drewSwapPos = gameReducer(rollChest4.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(drewSwapPos.state.pendingCardAction?.kind).toBe('swap_position')
    const swappedPos = gameReducer(drewSwapPos.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      targetPlayerId: 'p2',
    })
    expect(swappedPos.state.players[0].position).toBe(15)
    expect(swappedPos.state.players[1].position).toBe(17)
  })

  it('operates Chance and Paspor decks as real FIFO stacks and removes held cards until used', () => {
    const initial = createInitialGameState(PLAYERS, { shuffleDecks: false, config: CLASSIC_CONFIG })
    // Stack: [10 (angel), 9 (jailfree), 5 (dividend +$150)]
    const setup = {
      ...initial,
      chanceOrder: [10, 9, 5],
      chanceCursor: 0,
      owners: { 39: 'p2' },
      players: initial.players.map((p) => (p.id === 'p1' ? { ...p, position: 3 } : p)),
    }

    // 1. p1 draws top card (10 = Angel) -> removed from stack completely; applied after APPLY_DRAWN_CARD
    const rollDraw1 = gameReducer(setup, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3], // lands on tile 7
    })
    expect(rollDraw1.state.chanceOrder).toEqual([9, 5])
    const draw1 = gameReducer(rollDraw1.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(draw1.state.players[0].angelCards).toBe(1)
    expect(draw1.state.players[0].heldAngelCards).toEqual([{ deck: 'chance', cardIndex: 10 }])

    const end1 = gameReducer(draw1.state, { type: 'END_TURN', playerId: 'p1' })

    // 2. p2 draws top card (9 = Jail Free) -> removed from stack completely; Angel stays unavailable!
    const p2BeforeChance = {
      ...end1.state,
      players: end1.state.players.map((p) => (p.id === 'p2' ? { ...p, position: 3 } : p)),
    }
    const rollDraw2 = gameReducer(p2BeforeChance, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [1, 3],
    })
    expect(rollDraw2.state.chanceOrder).toEqual([5])
    const draw2 = gameReducer(rollDraw2.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p2' })
    expect(draw2.state.players[1].jailCards).toBe(1)
    expect(draw2.state.players[1].angelCards).toBe(0)

    const end2 = gameReducer(draw2.state, { type: 'END_TURN', playerId: 'p2' })

    // 3. p1 draws next card (5 = Dividend) -> normal card cycles to bottom ([5])
    const p1BeforeChance2 = {
      ...end2.state,
      players: end2.state.players.map((p) => (p.id === 'p1' ? { ...p, position: 3 } : p)),
    }
    const rollDraw3 = gameReducer(p1BeforeChance2, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })
    const draw3 = gameReducer(rollDraw3.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(draw3.state.chanceOrder).toEqual([5])
    const end3 = gameReducer(draw3.state, { type: 'END_TURN', playerId: 'p1' })
    const botRoll = gameReducer(end3.state, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [1, 1],
    })
    const botRollEnd = gameReducer(
      gameReducer(botRoll.state, { type: 'SKIP_PROPERTY', playerId: 'p2', tileId: 9 }).state.phase === 'awaiting_auction'
        ? gameReducer(
            gameReducer(botRoll.state, { type: 'SKIP_PROPERTY', playerId: 'p2', tileId: 9 }).state,
            { type: 'PASS_AUCTION', playerId: 'p2' },
          ).state.phase === 'awaiting_auction'
          ? gameReducer(
              gameReducer(
                gameReducer(botRoll.state, { type: 'SKIP_PROPERTY', playerId: 'p2', tileId: 9 }).state,
                { type: 'PASS_AUCTION', playerId: 'p2' },
              ).state,
              { type: 'PASS_AUCTION', playerId: 'p1' },
            ).state
          : botRoll.state
        : botRoll.state,
      { type: 'END_TURN', playerId: 'p2' },
    )

    // 4. p1 uses Angel card on built tile 39 -> Angel card (10) returns to bottom of stack ([5, 10])
    const p1BeforeRent = {
      ...botRollEnd.state,
      houses: { ...botRollEnd.state.houses, 39: 1 },
      currentPlayerIndex: 0,
      phase: 'awaiting_roll' as const,
      players: botRollEnd.state.players.map((p) => (p.id === 'p1' ? { ...p, position: 35 } : p)),
    }
    const onRent = gameReducer(p1BeforeRent, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })
    const usedAngel = gameReducer(onRent.state, { type: 'USE_ANGEL_CARD', playerId: 'p1' })
    expect(usedAngel.state.players[0].angelCards).toBe(0)
    expect(usedAngel.state.chanceOrder).toEqual([5, 10])
  })

  it('has unique Undian cards and Paspor Traveling cards including classic + new cards, and resolves comeback mechanics', () => {
    expect(CHANCE_CARDS).toHaveLength(64)
    expect(COMMUNITY_CHEST_CARDS).toHaveLength(65)
    const allIds = [...CHANCE_CARDS, ...COMMUNITY_CHEST_CARDS].map((c) => c.id)
    expect(new Set(allIds).size).toBe(129)

    const sabotageIdx = CHANCE_CARDS.findIndex((c) => c.id === 'chance-sabotage-mortgage')
    const stealPotIdx = CHANCE_CARDS.findIndex((c) => c.id === 'chance-steal-pot')
    const subsidyIdx = CHANCE_CARDS.findIndex((c) => c.id === 'chance-subsidy-prop')
    const treatIdx = CHANCE_CARDS.findIndex((c) => c.id === 'chance-treat-all')

    const initial = createInitialGameState(PLAYERS, { shuffleDecks: false, config: CLASSIC_CONFIG })
    const setup = {
      ...initial,
      freeParkingPot: 400,
      chanceOrder: [sabotageIdx, stealPotIdx, subsidyIdx, treatIdx],
      chanceCursor: 0,
      owners: { 1: 'p1', 3: 'p1', 39: 'p2' },
      players: initial.players.map((p) =>
        p.id === 'p1' ? { ...p, position: 3, cash: 500 } : { ...p, cash: 500 },
      ),
    }

    // 1. Sabotase Gadai forces opponent tile #39 into mortgage ($0 rent)
    const rollSabotage = gameReducer(setup, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3], // lands on tile 7
    })
    const drewSabotage = gameReducer(rollSabotage.state, {
      type: 'APPLY_DRAWN_CARD',
      playerId: 'p1',
    })
    expect(drewSabotage.state.phase).toBe('awaiting_card_target')
    expect(drewSabotage.state.pendingCardAction?.kind).toBe('force_mortgage')
    const sabotaged = gameReducer(drewSabotage.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      targetTileId: 39,
    })
    expect(sabotaged.state.mortgaged[39]).toBe(true)
    expect(sabotaged.events.some((e) => e.type === 'PROPERTY_FORCED_MORTGAGED')).toBe(true)

    // 2. Steal 50% of pot ($400 -> $200 taken, $200 remaining)
    const beforeSteal = {
      ...sabotaged.state,
      phase: 'awaiting_roll' as const,
      players: sabotaged.state.players.map((p) => (p.id === 'p1' ? { ...p, position: 3 } : p)),
    }
    const rollSteal = gameReducer(beforeSteal, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })
    const stole = gameReducer(rollSteal.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(stole.state.freeParkingPot).toBe(200)
    expect(stole.state.players[0].cash).toBe(700)

    // 3. Subsidy per property ($35 * 2 owned tiles = +$70 -> $770)
    const beforeSub = {
      ...stole.state,
      phase: 'awaiting_roll' as const,
      players: stole.state.players.map((p) => (p.id === 'p1' ? { ...p, position: 3 } : p)),
    }
    const rollSub = gameReducer(beforeSub, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })
    const subsidized = gameReducer(rollSub.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(subsidized.state.players[0].cash).toBe(770)

    // 4. Treat all opponents ($30 to p2 -> p1: $740, p2: $530)
    const beforeTreat = {
      ...subsidized.state,
      phase: 'awaiting_roll' as const,
      players: subsidized.state.players.map((p) => (p.id === 'p1' ? { ...p, position: 3 } : p)),
    }
    const rollTreat = gameReducer(beforeTreat, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })
    const treated = gameReducer(rollTreat.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(treated.state.players[0].cash).toBe(740)
    expect(treated.state.players[1].cash).toBe(530)
  })

  it('supports Amnesty debt settlement with developed complexes, counter-offers, and Bot evaluation', () => {
    const initial = createInitialGameState(PLAYERS, { config: CLASSIC_CONFIG })
    // p1 owns brown complex (#1, #3) with houses + #6 lightBlue; p2 owns #39 with hotel
    const indebted = {
      ...initial,
      phase: 'awaiting_debt_settlement' as const,
      owners: { 1: 'p1', 3: 'p1', 6: 'p1', 39: 'p2' },
      houses: { 1: 3, 3: 3, 39: 5 },
      players: [
        { ...initial.players[0], cash: 50, position: 39 },
        { ...initial.players[1], cash: 600 },
      ],
      pendingDebt: {
        playerId: 'p1',
        amount: 450,
        creditorId: 'p2',
        reasonLabel: 'Sewa Marina Bay Sands (Hotel)',
        tileId: 39,
        taxTileId: null,
        nextPhaseAfter: 'awaiting_end_turn' as const,
      },
    }

    // 1. Lowball offer rejected by Bot creditor
    const lowOffer = gameReducer(indebted, {
      type: 'PROPOSE_AMNESTY',
      playerId: 'p1',
      offerCash: 20,
      offerTileIds: [6], // $100 tile + $20 << $450 * 0.78
    })
    expect(lowOffer.state.pendingAmnesty?.responderId).toBe('p2')
    expect(lowOffer.events.some((e) => e.type === 'AMNESTY_PROPOSED')).toBe(true)

    const botRejectDecision = decideBotAction(lowOffer.state)
    expect(botRejectDecision).toEqual({ type: 'REJECT_AMNESTY', playerId: 'p2' })
    const rejected = gameReducer(lowOffer.state, botRejectDecision!)
    expect(rejected.state.pendingAmnesty).toBeNull()
    expect(rejected.state.phase).toBe('awaiting_debt_settlement')

    // 2. Fair complex offer (#1 & #3 with 3 houses each + $40 cash)
    const fairOffer = gameReducer(rejected.state, {
      type: 'PROPOSE_AMNESTY',
      playerId: 'p1',
      offerCash: 40,
      offerTileIds: [1, 3],
    })
    expect(fairOffer.state.pendingAmnesty?.responderId).toBe('p2')

    // Test Counter-offer flow first: creditor asks for [1, 3] + $50 cash -> responder becomes p1
    const countered = gameReducer(fairOffer.state, {
      type: 'COUNTER_AMNESTY',
      playerId: 'p2',
      offerCash: 50,
      offerTileIds: [1, 3],
    })
    expect(countered.state.pendingAmnesty?.responderId).toBe('p1')
    expect(countered.events.some((e) => e.type === 'AMNESTY_COUNTERED')).toBe(true)

    // Debtor accepts counter -> debt settled, cash & complex + houses transferred intact!
    const settled = gameReducer(countered.state, {
      type: 'ACCEPT_AMNESTY',
      playerId: 'p1',
    })
    expect(settled.state.phase).toBe('awaiting_end_turn')
    expect(settled.state.pendingDebt).toBeNull()
    expect(settled.state.pendingAmnesty).toBeNull()
    expect(settled.state.players[0].cash).toBe(0)
    expect(settled.state.players[1].cash).toBe(650)
    expect(settled.state.owners[1]).toBe('p2')
    expect(settled.state.owners[3]).toBe('p2')
    expect(settled.state.houses[1]).toBe(3)
    expect(settled.state.houses[3]).toBe(3)
    expect(settled.events.some((e) => e.type === 'AMNESTY_ACCEPTED')).toBe(true)

    // Also verify Bot creditor automatically accepts the direct fair offer
    const botAcceptDecision = decideBotAction(fairOffer.state)
    expect(botAcceptDecision).toEqual({ type: 'ACCEPT_AMNESTY', playerId: 'p2' })
  })

  it('handles new strategic & plot-twist cards (discount, shield, embargo, demolish, charter flight, risk choice, summon, extra turn, robin hood)', () => {
    const idxDiscount = CHANCE_CARDS.findIndex((c) => c.id === 'chance-build-discount')
    const idxShield = CHANCE_CARDS.findIndex((c) => c.id === 'chance-takeover-shield')
    const idxDemolish = CHANCE_CARDS.findIndex((c) => c.id === 'chance-demolish')
    const idxEmbargo = CHANCE_CARDS.findIndex((c) => c.id === 'chance-embargo')
    const idxCharter = CHANCE_CARDS.findIndex((c) => c.id === 'chance-charter-flight')
    const idxRisk = CHANCE_CARDS.findIndex((c) => c.id === 'chance-risk-dilemma')
    const idxSummon = CHANCE_CARDS.findIndex((c) => c.id === 'chance-summon-all')
    const idxExtra = CHANCE_CARDS.findIndex((c) => c.id === 'chance-extra-turn')
    const idxRobin = CHANCE_CARDS.findIndex((c) => c.id === 'chance-robin-hood')

    const initial = createInitialGameState(PLAYERS, { shuffleDecks: false, config: CLASSIC_CONFIG })
    const setup = {
      ...initial,
      chanceOrder: [idxDiscount, idxDemolish, idxEmbargo, idxCharter, idxRisk, idxSummon, idxExtra, idxRobin],
      chanceCursor: 0,
      owners: { 1: 'p1', 3: 'p1', 37: 'p2', 39: 'p2' },
      houses: { 39: 3 },
      players: initial.players.map((p) =>
        p.id === 'p1'
          ? { ...p, position: 3, cash: 500 }
          : {
              ...p,
              position: 10,
              cash: 1000,
              takeoverShieldCards: 1,
              heldTakeoverShieldCards: [{ deck: 'chance' as const, cardIndex: idxShield }],
            },
      ),
    }

    // 1. p1 draws build_discount_card -> stored in hand, cuts house cost ($50 -> $25) on BUILD_HOUSE
    const roll1 = gameReducer(setup, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 3] }) // lands 7
    const app1 = gameReducer(roll1.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(app1.state.players[0].buildDiscountCards).toBe(1)
    expect(app1.state.players[0].heldBuildDiscountCards).toEqual([
      { deck: 'chance', cardIndex: idxDiscount },
    ])
    const built = gameReducer(app1.state, {
      type: 'BUILD_HOUSE',
      playerId: 'p1',
      tileId: 1,
      useDiscount: true,
    })
    expect(built.state.players[0].cash).toBe(475)
    expect(built.state.players[0].buildDiscountCards).toBe(0)
    expect(built.events.some((e) => e.type === 'BUILD_DISCOUNT_USED')).toBe(true)

    // 2. p1 draws demolish_house -> p2's Shield auto-blocks it and gives p1 $60 consolation!
    const before2 = {
      ...built.state,
      phase: 'awaiting_roll' as const,
      players: built.state.players.map((p) => (p.id === 'p1' ? { ...p, position: 3 } : p)),
    }
    const roll2 = gameReducer(before2, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 3] })
    const app2 = gameReducer(roll2.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(app2.state.pendingCardAction?.kind).toBe('demolish_house')
    const blocked = gameReducer(app2.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      targetTileId: 39,
    })
    expect(blocked.state.houses[39]).toBe(3)
    expect(blocked.state.players[1].takeoverShieldCards).toBe(0)
    expect(blocked.state.players[0].cash).toBe(535)
    expect(blocked.events.some((e) => e.type === 'SHIELD_BLOCKED_SABOTAGE')).toBe(true)

    // 3. Embargo on darkBlue zeroes rent on tile #39
    const before3 = {
      ...blocked.state,
      phase: 'awaiting_roll' as const,
      players: blocked.state.players.map((p) => (p.id === 'p1' ? { ...p, position: 3 } : p)),
    }
    const roll3 = gameReducer(before3, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 3] })
    const app3 = gameReducer(roll3.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(app3.state.pendingCardAction?.kind).toBe('embargo_group')
    const embargoed = gameReducer(app3.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      targetGroup: 'darkBlue',
    })
    expect(embargoed.state.embargoedGroups?.darkBlue).toBe('p1')
    expect(
      calculateTileRent(
        getTileById(39),
        embargoed.state.owners,
        7,
        embargoed.state.houses,
        embargoed.state.mortgaged,
        embargoed.state.rentBoostByPlayer,
        embargoed.state.embargoedGroups,
      ),
    ).toBe(0)

    // 4. Charter Flight flies directly to unowned tile #6 (Thailand) and offers property
    const before4 = {
      ...embargoed.state,
      phase: 'awaiting_roll' as const,
      players: embargoed.state.players.map((p) => (p.id === 'p1' ? { ...p, position: 3 } : p)),
    }
    const roll4 = gameReducer(before4, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 3] })
    const app4 = gameReducer(roll4.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(app4.state.pendingCardAction?.kind).toBe('charter_flight')
    const flown = gameReducer(app4.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      targetTileId: 6,
    })
    expect(flown.state.players[0].position).toBe(6)
    expect(flown.state.phase).toBe('awaiting_decision')
    const bought = gameReducer(flown.state, {
      type: 'BUY_PROPERTY',
      playerId: 'p1',
      tileId: 6,
    })

    // 5. Risk Choice (winning roll 6 -> +$380)
    const before5 = {
      ...bought.state,
      phase: 'awaiting_roll' as const,
      players: bought.state.players.map((p) => (p.id === 'p1' ? { ...p, position: 3 } : p)),
    }
    const cashBeforeRisk = before5.players[0].cash
    const roll5 = gameReducer(before5, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 3] })
    const app5 = gameReducer(roll5.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(app5.state.pendingCardAction?.kind).toBe('risk_choice')
    const riskWon = gameReducer(app5.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      choiceOption: 'risk',
      forcedRiskRoll: 6,
    })
    expect(riskWon.state.players[0].cash).toBe(cashBeforeRisk + 380)

    // 6. Summon All drags non-jailed p2 to tile 7 and pays $35 fee
    const before6 = {
      ...riskWon.state,
      phase: 'awaiting_roll' as const,
      players: riskWon.state.players.map((p) =>
        p.id === 'p1' ? { ...p, position: 3 } : { ...p, position: 25, inJail: false },
      ),
    }
    const roll6 = gameReducer(before6, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 3] })
    const app6 = gameReducer(roll6.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(app6.state.players[1].position).toBe(7)
    expect(app6.events.some((e) => e.type === 'SUMMON_ALL_TRIGGERED')).toBe(true)

    // 7. Extra Turn immediately gives awaiting_roll again
    const before7 = {
      ...app6.state,
      phase: 'awaiting_roll' as const,
      players: app6.state.players.map((p) => (p.id === 'p1' ? { ...p, position: 3 } : p)),
    }
    const roll7 = gameReducer(before7, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 3] })
    const app7 = gameReducer(roll7.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(app7.state.phase).toBe('awaiting_roll')
    expect(app7.events.some((e) => e.type === 'EXTRA_TURN_GRANTED')).toBe(true)

    // 8. Robin Hood preserves total cash across players
    const totalBeforeRobin = app7.state.players[0].cash + app7.state.players[1].cash
    const before8 = {
      ...app7.state,
      players: app7.state.players.map((p) => (p.id === 'p1' ? { ...p, position: 3 } : p)),
    }
    const roll8 = gameReducer(before8, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 3] })
    const app8 = gameReducer(roll8.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    const totalAfterRobin = app8.state.players[0].cash + app8.state.players[1].cash
    expect(totalAfterRobin).toBe(totalBeforeRobin)
    expect(app8.events.some((e) => e.type === 'ROBIN_HOOD_TRIGGERED')).toBe(true)

    // Bot AI also resolves all new target kinds cleanly without returning null
    const botCheck = decideBotAction({
      ...app8.state,
      currentPlayerIndex: 1,
      phase: 'awaiting_card_target',
      pendingCardAction: {
        kind: 'deport_opponent',
        playerId: 'p2',
        cardTitle: 'Test Deport',
        nextPhaseAfter: 'awaiting_end_turn',
      },
      players: app8.state.players.map((p) =>
        p.id === 'p1' ? { ...p, inJail: false } : p,
      ),
    })
    expect(botCheck).toEqual({
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p2',
      targetPlayerId: 'p1',
    })
  })

  it('supports Sewa Terbalik (reverse_rent): owner pays visitor instead of charging until caster turn returns', () => {
    const idxReverse = CHANCE_CARDS.findIndex((c) => c.id === 'chance-reverse-rent')
    expect(idxReverse).toBeGreaterThanOrEqual(0)

    const base = createInitialGameState(PLAYERS, { shuffleDecks: false, config: CLASSIC_CONFIG })
    const setup: GameState = {
      ...base,
      owners: { 37: 'p1', 39: 'p1' },
      houses: { 39: 1 }, // rent at #39 with 1 house = $200
      chanceOrder: [idxReverse],
      chanceCursor: 0,
      players: base.players.map((p) =>
        p.id === 'p1'
          ? { ...p, position: 3, cash: 500 }
          : { ...p, position: 34, cash: 100 },
      ),
    }

    // p1 lands on Undian #7 and activates Reverse Rent
    const roll1 = gameReducer(setup, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 3] })
    const app1 = gameReducer(roll1.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(app1.state.reverseRentCasterId).toBe('p1')
    expect(app1.events.some((e) => e.type === 'REVERSE_RENT_ACTIVATED')).toBe(true)

    const end1 = gameReducer(app1.state, { type: 'END_TURN', playerId: 'p1' })
    expect(end1.state.reverseRentCasterId).toBe('p1')

    // p2 rolls 5 from 34 -> lands on #39 (owned by p1, rent $200): p1 pays p2!
    const roll2 = gameReducer(end1.state, { type: 'ROLL_DICE', playerId: 'p2', forcedDice: [2, 3] })
    expect(roll2.state.phase).toBe('awaiting_end_turn')
    expect(roll2.state.players[0].cash).toBe(300) // p1 paid $200
    expect(roll2.state.players[1].cash).toBe(300) // p2 received $200

    // Ending p2's turn returns to caster p1 -> reverseRentCasterId clears
    const end2 = gameReducer(roll2.state, { type: 'END_TURN', playerId: 'p2' })
    expect(end2.state.reverseRentCasterId).toBeNull()
  })

  it('supports Ranjau Rahasia (place_trap): interrupts forward movement and executes all 4 trap kinds + bot AI', () => {
    const idxTrap = CHANCE_CARDS.findIndex((c) => c.id === 'chance-hidden-trap')
    expect(idxTrap).toBeGreaterThanOrEqual(0)

    const base = createInitialGameState(PLAYERS, { shuffleDecks: false, config: CLASSIC_CONFIG })
    const p1Setup: GameState = {
      ...base,
      owners: { 37: 'p1', 39: 'p1' },
      houses: { 39: 1 }, // rent $200
      chanceOrder: [idxTrap],
      chanceCursor: 0,
      players: base.players.map((p) =>
        p.id === 'p1'
          ? { ...p, position: 3, cash: 500 }
          : {
              ...p,
              position: 10,
              cash: 1000,
              angelCards: 1,
              heldAngelCards: [{ deck: 'chance', cardIndex: 0 }],
            },
      ),
    }

    // p1 draws Hidden Trap and places Cash Bomb at #14; public log must NOT leak tile #14
    const rollDraw = gameReducer(p1Setup, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })
    const applyTrap = gameReducer(rollDraw.state, { type: 'APPLY_DRAWN_CARD', playerId: 'p1' })
    expect(applyTrap.state.pendingCardAction?.kind).toBe('place_trap')

    const placed = gameReducer(applyTrap.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      targetTileId: 14,
      trapKind: 'cash_bomb',
    })
    expect(placed.state.hiddenTraps).toHaveLength(1)
    expect(placed.state.hiddenTraps?.[0]).toMatchObject({
      tileId: 14,
      ownerId: 'p1',
      kind: 'cash_bomb',
    })
    expect(placed.state.logs[0]).not.toContain('14')

    // 1) p2 at tile 10 rolls 6 (heading to #16) -> intercepted at #14 by cash_bomb!
    const afterEnd1 = gameReducer(placed.state, { type: 'END_TURN', playerId: 'p1' }).state
    const hitCashBomb = gameReducer(afterEnd1, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [2, 4],
    })
    expect(hitCashBomb.state.players[1].position).toBe(14)
    expect(hitCashBomb.state.hiddenTraps).toHaveLength(0)
    expect(hitCashBomb.state.players[0].cash).toBe(750) // +25% of 1000 ($250)
    expect(hitCashBomb.state.players[1].cash).toBe(750)
    expect(hitCashBomb.events.some((e) => e.type === 'TRAP_TRIGGERED' && e.kind === 'cash_bomb')).toBe(
      true,
    )

    // 2) teleport_owner bounces p2 onto p1's highest-rent property (#39) and charges rent ($200)
    const stateTeleport: GameState = {
      ...hitCashBomb.state,
      currentPlayerIndex: 1,
      phase: 'awaiting_roll',
      hiddenTraps: [{ id: 't-tele', tileId: 14, ownerId: 'p1', kind: 'teleport_owner' }],
      players: hitCashBomb.state.players.map((p) =>
        p.id === 'p2' ? { ...p, position: 10, cash: 800, angelCards: 0, heldAngelCards: [] } : p,
      ),
    }
    const hitTeleport = gameReducer(stateTeleport, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [2, 4],
    })
    expect(hitTeleport.state.players[1].position).toBe(39)
    expect(hitTeleport.state.players[1].cash).toBe(600) // paid $200 rent at #39
    expect(hitTeleport.state.players[0].cash).toBe(950)

    // 3) steal_card steals p2's held Angel card to p1
    const stateSteal: GameState = {
      ...hitCashBomb.state,
      currentPlayerIndex: 1,
      phase: 'awaiting_roll',
      hiddenTraps: [{ id: 't-steal', tileId: 14, ownerId: 'p1', kind: 'steal_card' }],
      players: hitCashBomb.state.players.map((p) =>
        p.id === 'p1'
          ? { ...p, angelCards: 0, heldAngelCards: [] }
          : {
              ...p,
              position: 10,
              angelCards: 1,
              heldAngelCards: [{ deck: 'chance', cardIndex: 0 }],
            },
      ),
    }
    const hitSteal = gameReducer(stateSteal, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [2, 4],
    })
    expect(hitSteal.state.players[1].position).toBe(14)
    expect(hitSteal.state.players[1].angelCards).toBe(0)
    expect(hitSteal.state.players[0].angelCards).toBe(1)

    // 4) jail_trap immediately sends p2 to jail on contact
    const stateJailTrap: GameState = {
      ...hitCashBomb.state,
      currentPlayerIndex: 1,
      phase: 'awaiting_roll',
      hiddenTraps: [{ id: 't-jail', tileId: 14, ownerId: 'p1', kind: 'jail_trap' }],
      players: hitCashBomb.state.players.map((p) =>
        p.id === 'p2' ? { ...p, position: 10, inJail: false } : p,
      ),
    }
    const hitJail = gameReducer(stateJailTrap, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [2, 4],
    })
    expect(hitJail.state.players[1].inJail).toBe(true)
    expect(hitJail.state.players[1].position).toBe(10)
    expect(hitJail.state.phase).toBe('awaiting_end_turn')

    // 5) Bot AI picks a valid trap tile & trapKind for place_trap
    const botTrapAction = decideBotAction({
      ...placed.state,
      currentPlayerIndex: 1,
      phase: 'awaiting_card_target',
      pendingCardAction: {
        kind: 'place_trap',
        playerId: 'p2',
        cardTitle: 'Ranjau Rahasia',
        nextPhaseAfter: 'awaiting_end_turn',
      },
    })
    expect(botTrapAction?.type).toBe('RESOLVE_CARD_TARGET')
    if (botTrapAction?.type === 'RESOLVE_CARD_TARGET') {
      expect(botTrapAction.targetTileId).toBeDefined()
      expect(botTrapAction.trapKind).toBeDefined()
    }
  })

  it('drafts 14 passive + 15 active skills simultaneously before turn-order roll and supports Bot AI', () => {
    expect(PASSIVE_SKILLS).toHaveLength(14)
    expect(ACTIVE_SKILLS).toHaveLength(15)

    const initial = createInitialGameState(PLAYERS, {
      config: { rollForOrder: true, skillsEnabled: true, firstRoundSafe: true },
    })
    expect(initial.phase).toBe('choosing_skills')

    // Bot p2 selects skills automatically via decideBotAction
    const botAct = decideBotAction(initial)
    expect(botAct?.type).toBe('SELECT_PLAYER_SKILLS')
    const afterBot = gameReducer(initial, botAct!)
    expect(afterBot.state.phase).toBe('choosing_skills')
    expect(afterBot.state.players[1].passiveSkill).toBeTruthy()
    expect(afterBot.state.players[1].activeSkill).toBeTruthy()

    // Human p1 picks Pengawal Aset (sabotage_ward) + Dadu Presisi (precision_roll) -> enters determining_order
    const afterHuman = gameReducer(afterBot.state, {
      type: 'SELECT_PLAYER_SKILLS',
      playerId: 'p1',
      passiveSkill: 'sabotage_ward',
      activeSkill: 'precision_roll',
    })
    expect(afterHuman.state.phase).toBe('determining_order')
    expect(afterHuman.state.players[0].cash).toBe(STARTING_CASH + 200)
    expect(afterHuman.state.players[0].takeoverShieldCards).toBe(1)
    expect(afterHuman.events.some((e) => e.type === 'SKILLS_DRAFT_COMPLETED')).toBe(true)

    // Roll for order: p2 wins (11 vs 5) -> both start with laps=0 so active skills are locked until passing START (laps >= 1)
    const r1 = gameReducer(afterHuman.state, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [2, 3] })
    const r2 = gameReducer(r1.state, { type: 'ROLL_DICE', playerId: 'p2', forcedDice: [5, 6] })
    expect(r2.state.phase).toBe('awaiting_roll')
    expect(r2.state.currentPlayerIndex).toBe(1) // p2 goes first
    expect(r2.state.players[1].activeSkillCooldown).toBe(0)
    expect(r2.state.players[1].laps).toBe(0)
    // p2 cannot activate active skill before passing START (laps < 1)
    expect(
      gameReducer(r2.state, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p2' }).events,
    ).toHaveLength(0)

    // Even on p1's next turn (after p2 ends turn), p1 still has laps=0 -> locked
    const p2RollT1 = gameReducer(r2.state, { type: 'ROLL_DICE', playerId: 'p2', forcedDice: [1, 3] })
    const p2EndT1 = gameReducer(p2RollT1.state, { type: 'END_TURN', playerId: 'p2' })
    expect(p2EndT1.state.currentPlayerIndex).toBe(0)
    expect(
      gameReducer(p2EndT1.state, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' }).events,
    ).toHaveLength(0)

    // Once p1 passes START (position 38 + 4 -> #2, laps = 1), active skill unlocks on next awaiting_roll!
    const nearStart: GameState = {
      ...p2EndT1.state,
      players: p2EndT1.state.players.map((p) => (p.id === 'p1' ? { ...p, position: 38 } : p)),
    }
    const crossedStart = gameReducer(nearStart, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 3] })
    expect(crossedStart.state.players[0].laps).toBe(1)
    const p1ReadyNextTurn: GameState = {
      ...crossedStart.state,
      currentPlayerIndex: 0,
      phase: 'awaiting_roll',
    }
    const unlockedAct = gameReducer(p1ReadyNextTurn, {
      type: 'ACTIVATE_ACTIVE_SKILL',
      playerId: 'p1',
    })
    expect(unlockedAct.state.phase).toBe('awaiting_card_target')
    expect(unlockedAct.state.pendingCardAction?.kind).toBe('precision_roll')
  })

  it('supports skillDraftMode random to auto-assign unique skills and skip choosing_skills', () => {
    const eightPlayers = Array.from({ length: 8 }, (_, idx) => ({
      id: `p${idx + 1}`,
      name: `Player ${idx + 1}`,
      isBot: idx > 0,
      color: PLAYER_COLORS[idx],
      token: 'crown' as const,
    }))
    const randomState = createInitialGameState(eightPlayers, {
      config: { rollForOrder: true, skillsEnabled: true, skillDraftMode: 'random' },
    })
    expect(randomState.config.skillDraftMode).toBe('random')
    expect(randomState.phase).toBe('determining_order')
    const passives = randomState.players.map((p) => p.passiveSkill)
    const actives = randomState.players.map((p) => p.activeSkill)
    expect(new Set(passives).size).toBe(8)
    expect(new Set(actives).size).toBe(8)
    const wardPlayer = randomState.players.find((p) => p.passiveSkill === 'sabotage_ward')
    if (wardPlayer) {
      expect(wardPlayer.cash).toBe(STARTING_CASH + 200)
      expect(wardPlayer.takeoverShieldCards).toBe(1)
    }
    for (const p of randomState.players) {
      if (p.passiveSkill !== 'sabotage_ward') {
        expect(p.cash).toBe(STARTING_CASH)
      }
    }

    const noOrderRandom = createInitialGameState(PLAYERS, {
      config: { rollForOrder: false, skillsEnabled: true, skillDraftMode: 'random' },
    })
    expect(noOrderRandom.phase).toBe('awaiting_roll')
    expect(noOrderRandom.players.every((p) => p.passiveSkill && p.activeSkill)).toBe(true)
  })

  it('executes passive skills, active skills, and cooldown decrements accurately', () => {
    const base = createInitialGameState(PLAYERS, { shuffleDecks: false, config: CLASSIC_CONFIG })

    // 1) Passive: land_broker (-10% buy), master_builder (-15% build), passport_vip (+$75 GO), lucky_double (+$100)
    const buyDiscountState: GameState = {
      ...base,
      owners: { 1: 'p1', 3: 'p1' },
      players: base.players.map((p) =>
        p.id === 'p1'
          ? {
              ...p,
              position: 38,
              cash: 1000,
              passiveSkill: 'land_broker',
            }
          : p,
      ),
    }
    const land39 = gameReducer(buyDiscountState, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 1], // 38 -> 0 -> no wait: 38 + 2 = 40 = 0 (GO)! Let's land 39 from 37
    })
    expect(land39.state.players[0].position).toBe(0)

    const before39: GameState = {
      ...buyDiscountState,
      players: buyDiscountState.players.map((p) =>
        p.id === 'p1' ? { ...p, position: 36, cash: 1000 } : p,
      ),
    }
    const offer39 = gameReducer(before39, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 2] })
    const bought39 = gameReducer(offer39.state, {
      type: 'BUY_PROPERTY',
      playerId: 'p1',
      tileId: 39,
    })
    expect(bought39.state.players[0].cash).toBe(1000 - 360) // 10% off $400 = $360

    // master_builder (-15% build on $50 = $42)
    const masterState: GameState = {
      ...base,
      owners: { 1: 'p1', 3: 'p1' },
      players: base.players.map((p) =>
        p.id === 'p1' ? { ...p, cash: 500, passiveSkill: 'master_builder' } : p,
      ),
    }
    const built = gameReducer(masterState, { type: 'BUILD_HOUSE', playerId: 'p1', tileId: 1 })
    expect(built.state.players[0].cash).toBe(458)

    // passport_vip (+$75 GO) + lucky_double (+$100)
    const passportDoubleState: GameState = {
      ...base,
      players: base.players.map((p) =>
        p.id === 'p1' ? { ...p, position: 38, cash: 500, passiveSkill: 'passport_vip' } : p,
      ),
    }
    const passedGo = gameReducer(passportDoubleState, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })
    expect(passedGo.state.players[0].cash).toBe(500 + GO_SALARY + 75)

    const doubleBonusState: GameState = {
      ...base,
      players: base.players.map((p) =>
        p.id === 'p1' ? { ...p, position: 0, cash: 500, passiveSkill: 'lucky_double' } : p,
      ),
    }
    const rolledDouble = gameReducer(doubleBonusState, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [5, 5],
    })
    expect(rolledDouble.state.players[0].cash).toBe(600)

    // tax_evader (0% tile tax / $0 & -50% bail) + rent_tycoon (+15%) + thick_shield (-25%)
    const taxState: GameState = {
      ...base,
      players: base.players.map((p) =>
        p.id === 'p1'
          ? { ...p, position: 0, cash: 500, passiveSkill: 'tax_evader' }
          : p,
      ),
    }
    const hitTax = gameReducer(taxState, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 3] }) // tile 4 tax $200 -> $0
    expect(hitTax.state.players[0].cash).toBe(500)

    const rentSkillState: GameState = {
      ...base,
      owners: { 1: 'p2' },
      houses: { 1: 1 }, // #1 base 1-house rent = 10; +15% tycoon = 11; -25% thick_shield = 8
      players: base.players.map((p) =>
        p.id === 'p1'
          ? { ...p, position: 0, cash: 500, passiveSkill: 'thick_shield' }
          : { ...p, cash: 500, passiveSkill: 'rent_tycoon' },
      ),
    }
    const landedTycoon = gameReducer(
      {
        ...rentSkillState,
        players: rentSkillState.players.map((p) =>
          p.id === 'p1' ? { ...p, position: 39 } : p,
        ),
      },
      { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 1] }, // 39+2 = #1
    )
    expect(landedTycoon.state.players[0].cash).toBe(500 + GO_SALARY - 8)
    expect(landedTycoon.state.players[1].cash).toBe(508)

    // 2) Active skills: precision_roll (odd/even) + cooldown decrement + rent_immunity (CD 4t) + instant_cash (catch-up) + pickpocket (10%) + turbo_boost (1.5x) + quick_upgrade (full group & even)
    const precState: GameState = {
      ...base,
      players: base.players.map((p) =>
        p.id === 'p1'
          ? {
              ...p,
              position: 0,
              laps: 1,
              cash: 500,
              activeSkill: 'precision_roll',
              activeSkillCooldown: 0,
            }
          : p,
      ),
    }
    const actPrec = gameReducer(precState, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' })
    expect(actPrec.state.phase).toBe('awaiting_card_target')
    expect(actPrec.state.pendingCardAction?.kind).toBe('precision_roll')
    expect(actPrec.state.players[0].activeSkillCooldown).toBe(4)

    const lockedOdd = gameReducer(actPrec.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      targetRollParity: 'odd',
    })
    expect(lockedOdd.state.phase).toBe('awaiting_roll')
    expect(lockedOdd.state.players[0].queuedRollParity).toBe('odd')

    // Cancelling a targeted skill via SKIP_CARD_ACTION refunds activeSkillCooldown back to 0
    const cancelPrec = gameReducer(actPrec.state, {
      type: 'SKIP_CARD_ACTION',
      playerId: 'p1',
    })
    expect(cancelPrec.state.phase).toBe('awaiting_roll')
    expect(cancelPrec.state.pendingCardAction).toBeNull()
    expect(cancelPrec.state.players[0].activeSkillCooldown).toBe(0)
    const rolledOdd = gameReducer(lockedOdd.state, { type: 'ROLL_DICE', playerId: 'p1' })
    const oddTotal = (rolledOdd.state.lastDice?.[0] ?? 0) + (rolledOdd.state.lastDice?.[1] ?? 0)
    expect(oddTotal % 2).toBe(1)
    expect(rolledOdd.state.players[0].position).toBe(oddTotal)
    expect(rolledOdd.state.players[0].queuedRollParity).toBeNull()

    const lockedEven = gameReducer(
      {
        ...base,
        players: base.players.map((p) =>
          p.id === 'p1'
            ? { ...p, position: 0, laps: 1, activeSkill: 'precision_roll', activeSkillCooldown: 0 }
            : p,
        ),
      },
      { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' },
    )
    const evenReady = gameReducer(lockedEven.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      targetRollParity: 'even',
    })
    expect(evenReady.state.players[0].queuedRollParity).toBe('even')
    const rolledEven = gameReducer(evenReady.state, { type: 'ROLL_DICE', playerId: 'p1' })
    const evenTotal = (rolledEven.state.lastDice?.[0] ?? 0) + (rolledEven.state.lastDice?.[1] ?? 0)
    expect(evenTotal % 2).toBe(0)
    expect(rolledEven.state.doublesCount).toBe(0)
    expect(rolledEven.state.players[0].queuedRollParity).toBeNull()

    // rent_immunity blocks rent ($0), CD 4t, and clears when turn ends
    const immState: GameState = {
      ...base,
      owners: { 5: 'p2' },
      players: base.players.map((p) =>
        p.id === 'p1'
          ? {
              ...p,
              position: 0,
              laps: 1,
              cash: 500,
              activeSkill: 'rent_immunity',
              activeSkillCooldown: 0,
            }
          : p,
      ),
    }
    const actImm = gameReducer(immState, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' })
    expect(actImm.state.players[0].rentImmunity).toBe(true)
    expect(actImm.state.players[0].activeSkillCooldown).toBe(4)
    const rolledImm = gameReducer(actImm.state, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [2, 3], // lands on tile 5
    })
    expect(rolledImm.state.players[0].cash).toBe(500)
    const endedImm = gameReducer(rolledImm.state, { type: 'END_TURN', playerId: 'p1' })
    expect(endedImm.state.players[0].rentImmunity).toBe(false)

    // instant_cash (catch-up: 240 - 20*owned, min 120, CD 5t) + pickpocket (10%, $30-$180, closest ahead)
    const cashSkillState: GameState = {
      ...base,
      owners: { 1: 'p1', 3: 'p1' },
      players: base.players.map((p) =>
        p.id === 'p1'
          ? { ...p, laps: 1, cash: 500, activeSkill: 'instant_cash', activeSkillCooldown: 2 }
          : p,
      ),
    }
    // Still on cooldown -> no-op
    expect(
      gameReducer(cashSkillState, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' }).events,
    ).toHaveLength(0)

    const cashReady = {
      ...cashSkillState,
      players: cashSkillState.players.map((p) =>
        p.id === 'p1' ? { ...p, activeSkillCooldown: 0 } : p,
      ),
    }
    const gotCash = gameReducer(cashReady, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' })
    expect(gotCash.state.players[0].cash).toBe(500 + 200) // 240 - 2*20
    expect(gotCash.state.players[0].activeSkillCooldown).toBe(5)

    // Many properties hits $120 floor
    const richCashReady: GameState = {
      ...base,
      owners: { 1: 'p1', 3: 'p1', 6: 'p1', 8: 'p1', 9: 'p1', 11: 'p1', 13: 'p1', 14: 'p1', 16: 'p1' },
      players: base.players.map((p) =>
        p.id === 'p1'
          ? { ...p, laps: 1, cash: 500, activeSkill: 'instant_cash', activeSkillCooldown: 0 }
          : p,
      ),
    }
    const gotRichCash = gameReducer(richCashReady, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' })
    expect(gotRichCash.state.players[0].cash).toBe(500 + 120)

    const pickState: GameState = {
      ...base,
      players: base.players.map((p) =>
        p.id === 'p1'
          ? { ...p, laps: 1, cash: 500, activeSkill: 'pickpocket', activeSkillCooldown: 0 }
          : { ...p, cash: 1000 },
      ),
    }
    const pickOpen = gameReducer(pickState, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' })
    const picked = gameReducer(pickOpen.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      targetPlayerId: 'p2',
    })
    expect(picked.state.players[0].cash).toBe(600) // 10% of 1000 = 100
    expect(picked.state.players[1].cash).toBe(900)

    // Pickpocket ±4 range rule: both ahead (+1..4) and behind (-1..4) are valid; outside ±4 is disabled/rejected
    const fourPlayers = createInitialGameState(
      [
        ...PLAYERS,
        { id: 'p3', name: 'Bot Beta', isBot: true, color: '#22c55e', token: 'car' },
        { id: 'p4', name: 'Bot Gamma', isBot: true, color: '#eab308', token: 'hat' },
      ],
      { shuffleDecks: false, config: CLASSIC_CONFIG },
    )
    const rangePickState: GameState = {
      ...fourPlayers,
      players: fourPlayers.players.map((p) => {
        if (p.id === 'p1') return { ...p, position: 1, laps: 1, cash: 500, activeSkill: 'pickpocket', activeSkillCooldown: 0 }
        if (p.id === 'p2') return { ...p, position: 5, cash: 2500 } // +4 ahead (in range)
        if (p.id === 'p3') return { ...p, position: 38, cash: 1200 } // -3 behind across START (in range)
        return { ...p, position: 15, cash: 4000 } // +14 ahead (out of range)
      }),
    }
    const candidates = getPickpocketCandidates(rangePickState.players, 'p1')
    expect(candidates).toHaveLength(3)
    expect(candidates.find((c) => c.player.id === 'p2')?.inRange).toBe(true)
    expect(candidates.find((c) => c.player.id === 'p3')?.inRange).toBe(true)
    expect(candidates.find((c) => c.player.id === 'p3')?.direction).toBe('behind')
    expect(candidates.find((c) => c.player.id === 'p4')?.inRange).toBe(false)
    expect(getPickpocketTargets(rangePickState.players, 'p1').map((t) => t.player.id)).toEqual([
      'p3',
      'p2',
    ])

    const openRangePick = gameReducer(rangePickState, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' })
    // Out-of-range p4 is rejected
    expect(
      gameReducer(openRangePick.state, {
        type: 'RESOLVE_CARD_TARGET',
        playerId: 'p1',
        targetPlayerId: 'p4',
      }).events,
    ).toHaveLength(0)
    // In-range p2 (+4 ahead) succeeds, capped at $180
    const pickedAhead = gameReducer(openRangePick.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      targetPlayerId: 'p2',
    })
    expect(pickedAhead.state.players[0].cash).toBe(680)
    expect(pickedAhead.state.players[1].cash).toBe(2320)

    // In-range p3 (-3 behind) also succeeds!
    const pickBehindState: GameState = {
      ...rangePickState,
      players: rangePickState.players.map((p) =>
        p.id === 'p2' ? { ...p, position: 20 } : p,
      ),
    }
    const openBehind = gameReducer(pickBehindState, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' })
    const pickedBehind = gameReducer(openBehind.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      targetPlayerId: 'p3',
    })
    expect(pickedBehind.state.players[0].cash).toBe(620) // 10% of 1200 = 120
    expect(pickedBehind.state.players[2].cash).toBe(1080)

    // When nobody is within ±4 tiles, pickpocket cannot activate
    const nobodyNear: GameState = {
      ...rangePickState,
      players: rangePickState.players.map((p) =>
        p.id === 'p1' ? p : { ...p, position: 20 },
      ),
    }
    expect(
      gameReducer(nobodyNear, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' }).events,
    ).toHaveLength(0)

    // turbo_boost (1.5x rent for 1 round, cleared when p1's turn starts again)
    const turboState: GameState = {
      ...base,
      owners: { 3: 'p1', 39: 'p1' },
      houses: { 39: 1 }, // #39 1-house rent = $200 -> 1.5x = $300
      players: base.players.map((p) =>
        p.id === 'p1'
          ? { ...p, position: 0, laps: 1, cash: 500, activeSkill: 'turbo_boost', activeSkillCooldown: 0 }
          : { ...p, position: 35, cash: 1000 },
      ),
    }
    const actTurbo = gameReducer(turboState, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' })
    expect(actTurbo.state.skillRentBoostByPlayer?.p1).toBe(true)
    const rollTurboP1 = gameReducer(actTurbo.state, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 2] })
    const endTurboP1 = gameReducer(rollTurboP1.state, { type: 'END_TURN', playerId: 'p1' })
    const p2HitTurbo = gameReducer(endTurboP1.state, { type: 'ROLL_DICE', playerId: 'p2', forcedDice: [1, 3] })
    expect(p2HitTurbo.state.players[1].cash).toBe(700) // paid $300 (1.5x of $200)
    const endTurboP2 = gameReducer(p2HitTurbo.state, { type: 'END_TURN', playerId: 'p2' })
    expect(endTurboP2.state.skillRentBoostByPlayer?.p1).toBeUndefined()

    // quick_upgrade requires full color group AND even build
    const incompleteQuick: GameState = {
      ...base,
      owners: { 39: 'p1' }, // missing #37 Singapura
      players: base.players.map((p) =>
        p.id === 'p1' ? { ...p, laps: 1, activeSkill: 'quick_upgrade', activeSkillCooldown: 0 } : p,
      ),
    }
    expect(
      gameReducer(incompleteQuick, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' }).events,
    ).toHaveLength(0)

    const completeQuick: GameState = {
      ...base,
      owners: { 37: 'p1', 39: 'p1' },
      houses: { 39: 1 }, // uneven: #37 has 0, #39 has 1 -> only #37 is valid
      players: base.players.map((p) =>
        p.id === 'p1' ? { ...p, laps: 1, activeSkill: 'quick_upgrade', activeSkillCooldown: 0 } : p,
      ),
    }
    const openQuick = gameReducer(completeQuick, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' })
    expect(openQuick.state.pendingCardAction?.requireFullGroupEven).toBe(true)
    // Trying to skip ahead on #39 is rejected
    expect(
      gameReducer(openQuick.state, {
        type: 'RESOLVE_CARD_TARGET',
        playerId: 'p1',
        targetTileId: 39,
      }).events,
    ).toHaveLength(0)
    // Upgrading #37 succeeds for $0
    const upgraded37 = gameReducer(openQuick.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      targetTileId: 37,
    })
    expect(upgraded37.state.houses[37]).toBe(1)
    expect(upgraded37.state.phase).toBe('awaiting_roll')
  })

  it('allows selling houses, mortgaging, and trading split complexes after swap/takeover while still blocking intact built monopolies', () => {
    const base = createInitialGameState(PLAYERS, { shuffleDecks: false, config: CLASSIC_CONFIG })

    // 1) Intact built monopoly (#37 + #39 owned by p1, #39 has 2 houses) -> Trade is blocked
    const intactBuilt: GameState = {
      ...base,
      owners: { 37: 'p1', 39: 'p1' },
      houses: { 37: 1, 39: 2 },
    }
    expect(isTileBlockedFromTrade(intactBuilt, 37)).toBe(true)
    expect(isTileBlockedFromTrade(intactBuilt, 39)).toBe(true)
    expect(
      gameReducer(intactBuilt, {
        type: 'PROPOSE_TRADE',
        playerId: 'p1',
        toPlayerId: 'p2',
        offerCash: 0,
        offerTileIds: [39],
        offerJailCards: 0,
        requestCash: 100,
        requestTileIds: [],
        requestJailCards: 0,
      }).state.pendingTrade,
    ).toBeNull()

    // 2) After swap/takeover splits the group (#37 p1 w/ 1 house, #39 p2 w/ 2 houses):
    const splitBuilt: GameState = {
      ...base,
      owners: { 37: 'p1', 39: 'p2' },
      houses: { 37: 1, 39: 2 },
    }
    // p1 is NOT deadlocked by p2's #39 when selling house or mortgaging #37
    expect(canSellHouse(splitBuilt, 'p1', 37).ok).toBe(true)
    const afterSell37 = gameReducer(splitBuilt, {
      type: 'SELL_HOUSE',
      playerId: 'p1',
      tileId: 37,
    })
    expect(afterSell37.state.houses[37]).toBeUndefined()
    expect(canMortgageProperty(afterSell37.state, 'p1', 37).ok).toBe(true)

    // Both #37 and #39 are tradeable once split (even if #39 still has houses)
    expect(isTileBlockedFromTrade(splitBuilt, 37)).toBe(false)
    expect(isTileBlockedFromTrade(splitBuilt, 39)).toBe(false)
    const proposed = gameReducer(splitBuilt, {
      type: 'PROPOSE_TRADE',
      playerId: 'p1',
      toPlayerId: 'p2',
      offerCash: 900,
      offerTileIds: [],
      offerJailCards: 0,
      requestCash: 0,
      requestTileIds: [39],
      requestJailCards: 0,
    })
    expect(proposed.state.pendingTrade?.requestTileIds).toEqual([39])
    const accepted = gameReducer(proposed.state, { type: 'ACCEPT_TRADE', playerId: 'p2' })
    expect(accepted.state.owners[39]).toBe('p1')
  })

  it('escalates rent multiplier (1 -> 1.2 -> 1.5 -> 1.7 -> 2) per START-lap round & RentPhasePace config (fast/medium/eternal)', () => {
    // 3 pace schedules: fast (5/15/35/75), medium default (10/30/70/150), eternal (30/90/210/450)
    expect(RENT_PHASE_BASE_TURNS).toBe(30)
    expect(getRentPhaseStartRound(1, 'fast')).toBe(1)
    expect(getRentPhaseStartRound(2, 'fast')).toBe(5)
    expect(getRentPhaseStartRound(3, 'fast')).toBe(15)
    expect(getRentPhaseStartRound(4, 'fast')).toBe(35)
    expect(getRentPhaseStartRound(5, 'fast')).toBe(75)

    expect(getRentPhaseStartRound(1, 'medium')).toBe(1)
    expect(getRentPhaseStartRound(2, 'medium')).toBe(10)
    expect(getRentPhaseStartRound(3, 'medium')).toBe(30)
    expect(getRentPhaseStartRound(4, 'medium')).toBe(70)
    expect(getRentPhaseStartRound(5, 'medium')).toBe(150)

    expect(getRentPhaseStartTurn(1, 'eternal')).toBe(1)
    expect(getRentPhaseStartTurn(2, 'eternal')).toBe(30)
    expect(getRentPhaseStartTurn(3, 'eternal')).toBe(90)
    expect(getRentPhaseStartTurn(4, 'eternal')).toBe(210)
    expect(getRentPhaseStartTurn(5, 'eternal')).toBe(450)
    expect(getRentPhaseFromTurn(1, 'eternal')).toBe(1)
    expect(getRentPhaseFromTurn(29, 'eternal')).toBe(1)
    expect(getRentPhaseFromTurn(30, 'eternal')).toBe(2)
    expect(getRentPhaseFromRound(9, 'medium')).toBe(1)
    expect(getRentPhaseFromRound(10, 'medium')).toBe(2)
    expect(getRentPhaseMultiplier(1)).toBe(1)
    expect(getRentPhaseMultiplier(2)).toBe(1.2)
    expect(getRentPhaseMultiplier(3)).toBe(1.5)
    expect(getRentPhaseMultiplier(4)).toBe(1.7)
    expect(getRentPhaseMultiplier(5)).toBe(2)
    expect(formatRentMultiplier(1.2)).toBe('1.2×')
    expect(formatRentMultiplier(1.5)).toBe('1.5×')
    expect(formatRentMultiplier(1.7)).toBe('1.7×')
    expect(formatRentMultiplier(2)).toBe('2×')

    const initial = createInitialGameState(PLAYERS, { shuffleDecks: false, config: CLASSIC_CONFIG })
    expect(initial.config.rentPhasePace).toBe('medium')
    expect(initial.rentPhase).toBe(1)
    expect(getBoardRoundFromPlayers(initial.players)).toBe(1)

    const tile3 = getTileById(3)! // Brown complex
    const airport5 = getTileById(5)! // Railroad
    const utility12 = getTileById(12)! // Utility
    const owners: Record<number, string> = { 3: 'p1', 5: 'p1', 12: 'p1' }

    const basePropRent = calculateTileRent(tile3, owners, 7, {}, {}, undefined, undefined, undefined, undefined, 1)
    expect(calculateTileRent(tile3, owners, 7, {}, {}, undefined, undefined, undefined, undefined, 2)).toBe(
      Math.floor(basePropRent * 1.2),
    )
    expect(calculateTileRent(tile3, owners, 7, {}, {}, undefined, undefined, undefined, undefined, 3)).toBe(
      Math.floor(basePropRent * 1.5),
    )
    expect(calculateTileRent(tile3, owners, 7, {}, {}, undefined, undefined, undefined, undefined, 4)).toBe(
      Math.floor(basePropRent * 1.7),
    )
    expect(calculateTileRent(tile3, owners, 7, {}, {}, undefined, undefined, undefined, undefined, 5)).toBe(
      basePropRent * 2,
    )

    // Full monopoly + houses + railroad + utility scale consistently
    const fullBrownOwners: Record<number, string> = { 1: 'p1', 3: 'p1', 5: 'p1', 12: 'p1' }
    const monopolyEmptyFase1 = calculateTileRent(tile3, fullBrownOwners, 7, {}, {}, undefined, undefined, undefined, undefined, 1)
    expect(monopolyEmptyFase1).toBe(basePropRent * 2)
    expect(calculateTileRent(tile3, fullBrownOwners, 7, {}, {}, undefined, undefined, undefined, undefined, 2)).toBe(
      Math.floor(monopolyEmptyFase1 * 1.2),
    )
    const railFase1 = calculateTileRent(airport5, fullBrownOwners, 7, {}, {}, undefined, undefined, undefined, undefined, 1)
    expect(calculateTileRent(airport5, fullBrownOwners, 7, {}, {}, undefined, undefined, undefined, undefined, 2)).toBe(
      Math.floor(railFase1 * 1.2),
    )
    const utilFase1 = calculateTileRent(utility12, fullBrownOwners, 8, {}, {}, undefined, undefined, undefined, undefined, 1)
    expect(calculateTileRent(utility12, fullBrownOwners, 8, {}, {}, undefined, undefined, undefined, undefined, 2)).toBe(
      Math.floor(utilFase1 * 1.2),
    )

    // Individual turns ending MUST NOT advance rentPhase while a player still hasn't crossed START!
    const fastInitial = createInitialGameState(PLAYERS, {
      shuffleDecks: false,
      config: { ...CLASSIC_CONFIG, rentPhasePace: 'fast' }, // Fase 2 at boardRound #5 (min laps >= 4)
    })
    // p1 has laps=5, p2 still at laps=3 -> min laps is 3 -> boardRound #4 (still Fase 1 even if turnNumber is 45!)
    const waitingSlowest: GameState = {
      ...fastInitial,
      turnNumber: 45,
      currentPlayerIndex: 1,
      rentPhase: 1,
      players: fastInitial.players.map((p, idx) =>
        idx === 0 ? { ...p, laps: 5 } : { ...p, position: 38, laps: 3 },
      ),
    }
    expect(getBoardRoundFromPlayers(waitingSlowest.players)).toBe(4)

    // When lagging player p2 crosses START (38 + 4 -> #2), p2 laps becomes 4 -> min laps = 4 -> boardRound #5 -> Fase 2!
    const enteredFase2 = gameReducer(waitingSlowest, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [1, 3],
    })
    expect(getBoardRoundFromPlayers(enteredFase2.state.players)).toBe(5)
    expect(enteredFase2.state.rentPhase).toBe(2)
    expect(
      enteredFase2.events.some(
        (e) => e.type === 'RENT_PHASE_ADVANCED' && e.phase === 2 && e.multiplier === 1.2,
      ),
    ).toBe(true)

    // p2 lands on #3 owned by p1 under Fase 2 -> pays 1.2x rent
    const setupRentLand: GameState = {
      ...enteredFase2.state,
      owners: { 3: 'p1' },
      currentPlayerIndex: 1,
      phase: 'awaiting_roll',
      players: enteredFase2.state.players.map((p, idx) => (idx === 1 ? { ...p, position: 0 } : p)),
    }
    const afterRentRoll = gameReducer(setupRentLand, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [1, 2],
    })
    const expectedRentFase2 = Math.floor(basePropRent * 1.2)
    expect(afterRentRoll.state.players[0].cash).toBe(STARTING_CASH + expectedRentFase2)
    expect(afterRentRoll.state.players[1].cash).toBe(STARTING_CASH + GO_SALARY - expectedRentFase2)
  })

  it('nerfs deploy_trap skill into Jaring Taktis (net_snare): pulls ±1 landings (4 or 6 -> 5) without mid-path interception', () => {
    const initial = createInitialGameState(PLAYERS, {
      config: { ...CLASSIC_CONFIG, skillsEnabled: true },
    })
    const withSkill: GameState = {
      ...initial,
      phase: 'awaiting_roll',
      owners: { 5: 'p1' },
      players: initial.players.map((p, idx) =>
        idx === 0
          ? { ...p, activeSkill: 'deploy_trap', activeSkillCooldown: 0, laps: 1 }
          : { ...p, position: 2, laps: 1 },
      ),
    }

    // p1 activates deploy_trap and places net on tile #5 (even if trapKind omitted/bomb sent)
    const castNet = gameReducer(withSkill, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' })
    expect(castNet.state.pendingCardAction?.sourceSkillId).toBe('deploy_trap')
    const placedNet = gameReducer(castNet.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      targetTileId: 5,
    })
    expect(placedNet.state.hiddenTraps).toHaveLength(1)
    expect(placedNet.state.hiddenTraps?.[0]).toMatchObject({
      ownerId: 'p1',
      tileId: 5,
      kind: 'net_snare',
    })

    // Placing a second net replaces the first (max 1 active net per player)
    const readySecondNet: GameState = {
      ...placedNet.state,
      players: placedNet.state.players.map((p, idx) =>
        idx === 0 ? { ...p, activeSkillCooldown: 0 } : p,
      ),
    }
    const castSecond = gameReducer(readySecondNet, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' })
    const movedNet = gameReducer(castSecond.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      targetTileId: 15,
    })
    expect(movedNet.state.hiddenTraps).toHaveLength(1)
    expect(movedNet.state.hiddenTraps?.[0]?.tileId).toBe(15)

    // 1) Passing OVER #4, #5, #6 (rolling 6 from #2 -> #8) must NOT trigger net at #5!
    const p2TurnWithNetAt5: GameState = {
      ...placedNet.state,
      currentPlayerIndex: 1,
    }
    const passOver = gameReducer(p2TurnWithNetAt5, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [2, 4],
    })
    expect(passOver.state.players[1].position).toBe(8)
    expect(passOver.state.hiddenTraps).toHaveLength(1)

    // 2) Landing at #4 (Bea Cukai, 2 + 2) pulls p2 forward onto #5 & charges #5 airport rent ($35) to p1 instead of #4 tax!
    const landAt4 = gameReducer(p2TurnWithNetAt5, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [1, 1],
    })
    expect(landAt4.state.players[1].position).toBe(5)
    expect(landAt4.state.hiddenTraps).toHaveLength(0)
    expect(
      landAt4.events.some(
        (e) => e.type === 'TRAP_TRIGGERED' && e.kind === 'net_snare' && e.tileId === 5,
      ),
    ).toBe(true)
    expect(landAt4.state.players[1].cash).toBe(STARTING_CASH - 35)
    expect(landAt4.state.players[0].cash).toBe(STARTING_CASH + 35)

    // 3) Landing at #6 (2 + 4 from #2 -> #6) pulls p2 backward onto #5 & charges #5 rent ($35)!
    const landAt6 = gameReducer(p2TurnWithNetAt5, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [1, 3],
    })
    expect(landAt6.state.players[1].position).toBe(5)
    expect(landAt6.state.hiddenTraps).toHaveLength(0)
    expect(landAt6.state.players[1].cash).toBe(STARTING_CASH - 35)
    expect(landAt6.state.players[0].cash).toBe(STARTING_CASH + 35)

    // 4) Landing directly at #5 (2 + 3 from #2 -> #5) consumes net & charges #5 rent ($35)!
    const landAt5 = gameReducer(p2TurnWithNetAt5, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [1, 2],
    })
    expect(landAt5.state.players[1].position).toBe(5)
    expect(landAt5.state.hiddenTraps).toHaveLength(0)
    expect(landAt5.state.players[1].cash).toBe(STARTING_CASH - 35)
    expect(landAt5.state.players[0].cash).toBe(STARTING_CASH + 35)
  })

  it('supports Kartu Investor Kompleks: landing offer (+25% premi), gratis sewa & Top-Up, +15% Korporat, anti-takeover, patungan/dilusi, trade utuh & bangkrut', () => {
    const threePlayers: PlayerSetupConfig[] = [
      { id: 'p1', name: 'Owner', isBot: false, color: '#ef4444', token: 'crown' },
      { id: 'p2', name: 'Investor', isBot: true, color: '#3b82f6', token: 'rocket' },
      { id: 'p3', name: 'Visitor', isBot: false, color: '#22c55e', token: 'car' },
    ]
    const investorCfg = { ...CLASSIC_CONFIG, investorCardsEnabled: true }
    const base = createInitialGameState(threePlayers, { shuffleDecks: false, config: investorCfg })
    expect(createInitialGameState(threePlayers).config.investorCardsEnabled).toBe(true)

    // p1 owns complete Brown group (#1=$60, #3=$60 -> valuation $120); #1 is mortgaged (still investable!)
    const setup: GameState = {
      ...base,
      currentPlayerIndex: 1,
      owners: { 1: 'p1', 3: 'p1', 37: 'p3' },
      mortgaged: { 1: true },
      players: base.players.map((p) => {
        if (p.id === 'p1') return { ...p, cash: 500, passiveSkill: 'rent_tycoon' }
        if (p.id === 'p2') return { ...p, position: 0, cash: 500 }
        return { ...p, position: 0, cash: 500 }
      }),
    }

    // 1) p2 lands on #3 (rent = 4 * 2 = 8 * 1.15(tycoon) = $9) -> pays rent first, then gets Investment Offer!
    const land1 = gameReducer(setup, { type: 'ROLL_DICE', playerId: 'p2', forcedDice: [1, 2] })
    expect(land1.state.phase).toBe('awaiting_investment_decision')
    expect(land1.state.pendingInvestmentOffer?.group).toBe('brown')
    expect(land1.state.pendingInvestmentOffer?.valuation).toBe(120)
    expect(land1.state.players[0].cash).toBe(509)
    expect(land1.state.players[1].cash).toBe(491)

    // Bot AI responds to offer
    const botAct = decideBotAction(land1.state)
    expect(botAct?.type).toBe('RESPOND_INVESTMENT_OFFER')

    // p2 invests 20%: cost = round(120 * 0.20 * 1.25) = $30 paid directly to p1!
    const invest20 = gameReducer(land1.state, {
      type: 'RESPOND_INVESTMENT_OFFER',
      playerId: 'p2',
      sharePercent: 20,
    })
    expect(invest20.state.phase).toBe('awaiting_end_turn')
    expect(invest20.state.complexInvestors?.brown?.sharePercent).toBe(20)
    expect(invest20.state.players[0].cash).toBe(539) // 509 + 30
    expect(invest20.state.players[1].cash).toBe(461) // 491 - 30

    // 2) Bonus Korporat +15% stacks with rent_tycoon (+15%) & 3rd party p3 splits rent!
    const unmortgaged: GameState = {
      ...invest20.state,
      mortgaged: {},
      currentPlayerIndex: 2, // p3 turn
      phase: 'awaiting_roll',
      players: invest20.state.players.map((p) => (p.id === 'p3' ? { ...p, position: 0, cash: 500 } : p)),
    }
    const tile3 = getTileById(3)
    const stackedRent = calculateTileRent(
      tile3,
      unmortgaged.owners,
      3,
      {},
      {},
      {},
      {},
      'rent_tycoon',
      {},
      1,
      unmortgaged.complexInvestors,
    )
    // base $4 * 2 (monopoly) = $8 -> *1.15 (tycoon) = 9 -> *1.15 (korporat) = $10
    expect(stackedRent).toBe(10)

    const p3Lands = gameReducer(unmortgaged, { type: 'ROLL_DICE', playerId: 'p3', forcedDice: [1, 2] })
    // Complex already has p2 as investor -> p3 does NOT get investment offer
    expect(p3Lands.state.phase).toBe('awaiting_end_turn')
    // Rent $10 split 20% ($2 to p2) & 80% ($8 to p1)
    expect(p3Lands.state.players[0].cash).toBe(539 + 8)
    expect(p3Lands.state.players[1].cash).toBe(461 + 2)
    expect(p3Lands.state.players[2].cash).toBe(490)

    // 3) Returning investor p2 at 20% (< 40%) lands on #3 -> pays partial rent Cara 2: ($10 * 0.5) * 0.8 = $4 to p1,
    // then gets Top-Up offer up to 40%! After reaching 40%, returning AGAIN gives FREE RENT ($0)!
    const p2ReturnState: GameState = {
      ...p3Lands.state,
      currentPlayerIndex: 1,
      phase: 'awaiting_roll',
      players: p3Lands.state.players.map((p) => (p.id === 'p2' ? { ...p, position: 0 } : p)),
    }
    const p2LandsAgain = gameReducer(p2ReturnState, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [1, 2],
    })
    expect(p2LandsAgain.state.phase).toBe('awaiting_investment_decision')
    expect(p2LandsAgain.state.pendingInvestmentOffer?.currentSharePercent).toBe(20)
    expect(p2LandsAgain.state.pendingInvestmentOffer?.maxAddPercent).toBe(20)
    expect(p2LandsAgain.state.players[0].cash).toBe(547 + 4) // 551 (+$4 partial rent)
    expect(p2LandsAgain.state.players[1].cash).toBe(463 - 4) // 459

    const topUpDone = gameReducer(p2LandsAgain.state, {
      type: 'RESPOND_INVESTMENT_OFFER',
      playerId: 'p2',
      sharePercent: 20, // +20% -> 40% max
    })
    expect(topUpDone.state.complexInvestors?.brown?.sharePercent).toBe(40)
    expect(topUpDone.state.players[0].cash).toBe(551 + 30) // 581
    expect(topUpDone.state.players[1].cash).toBe(459 - 30) // 429

    // Now at 40%, landing again charges $0 rent!
    const p2At40Lands = gameReducer(
      {
        ...topUpDone.state,
        currentPlayerIndex: 1,
        phase: 'awaiting_roll',
        players: topUpDone.state.players.map((p) => (p.id === 'p2' ? { ...p, position: 0 } : p)),
      },
      { type: 'ROLL_DICE', playerId: 'p2', forcedDice: [1, 2] },
    )
    expect(p2At40Lands.state.phase).toBe('awaiting_end_turn')
    expect(p2At40Lands.state.players[0].cash).toBe(581)
    expect(p2At40Lands.state.players[1].cash).toBe(429)

    // 4) Build House co-pay ($50 houseCost: p1 pays $30, p2 pays $20) + Sell House refund ($25: p1 +$15, p2 +$10)
    const ownerTurn: GameState = {
      ...topUpDone.state,
      currentPlayerIndex: 0,
      phase: 'awaiting_end_turn',
    }
    const built = gameReducer(ownerTurn, { type: 'BUILD_HOUSE', playerId: 'p1', tileId: 1 })
    expect(built.state.houses[1]).toBe(1)
    expect(built.state.players[0].cash).toBe(581 - 30) // 551
    expect(built.state.players[1].cash).toBe(429 - 20) // 409

    const sold = gameReducer(built.state, { type: 'SELL_HOUSE', playerId: 'p1', tileId: 1 })
    expect(sold.state.houses[1]).toBeUndefined()
    expect(sold.state.players[0].cash).toBe(551 + 15) // 566
    expect(sold.state.players[1].cash).toBe(409 + 10) // 419

    // 5) Anti-Takeover & Anti-Swap protect brown tiles #1 and #3
    const takeoverTry = gameReducer(
      {
        ...sold.state,
        currentPlayerIndex: 2,
        phase: 'awaiting_card_target',
        pendingCardAction: {
          kind: 'forced_takeover',
          playerId: 'p3',
          cardTitle: 'Ambil Alih Paksa!',
          nextPhaseAfter: 'awaiting_end_turn',
        },
      },
      { type: 'RESOLVE_CARD_TARGET', playerId: 'p3', targetTileId: 1 },
    )
    expect(takeoverTry.state.owners[1]).toBe('p1') // Blocked!

    // 6) Dilution when investor is broke during BUILD_HOUSE
    const brokeInvestor: GameState = {
      ...sold.state,
      currentPlayerIndex: 0,
      phase: 'awaiting_end_turn',
      players: sold.state.players.map((p) => (p.id === 'p2' ? { ...p, cash: 5 } : p)),
    }
    const builtWithDilution = gameReducer(brokeInvestor, {
      type: 'BUILD_HOUSE',
      playerId: 'p1',
      tileId: 1,
    })
    expect(builtWithDilution.state.players[0].cash).toBe(566 - 50) // Owner covered full $50
    expect(builtWithDilution.state.players[1].cash).toBe(5)
    expect(builtWithDilution.state.complexInvestors?.brown?.sharePercent).toBeLessThan(40)

    // 7) Trade: single tile of invested complex rejected; whole set allowed & merges if traded to investor!
    const unbuiltForTrade: GameState = {
      ...sold.state,
      currentPlayerIndex: 0,
      phase: 'awaiting_end_turn',
    }
    const partialTrade = gameReducer(unbuiltForTrade, {
      type: 'PROPOSE_TRADE',
      playerId: 'p1',
      toPlayerId: 'p2',
      offerCash: 0,
      offerTileIds: [1], // Missing #3!
      offerJailCards: 0,
      requestCash: 100,
      requestTileIds: [],
      requestJailCards: 0,
    })
    expect(partialTrade.state.pendingTrade).toBeNull()

    const fullTrade = gameReducer(unbuiltForTrade, {
      type: 'PROPOSE_TRADE',
      playerId: 'p1',
      toPlayerId: 'p2',
      offerCash: 0,
      offerTileIds: [1, 3], // Full Brown set!
      offerJailCards: 0,
      requestCash: 100,
      requestTileIds: [],
      requestJailCards: 0,
    })
    expect(fullTrade.state.pendingTrade).not.toBeNull()
    const accepted = gameReducer(fullTrade.state, { type: 'ACCEPT_TRADE', playerId: 'p2' })
    expect(accepted.state.owners[1]).toBe('p2')
    expect(accepted.state.owners[3]).toBe('p2')
    // Merged with p2 (who was the investor) -> investment dissolves into 100% ownership
    expect(accepted.state.complexInvestors?.brown).toBeUndefined()
  })

  it('handles Kartu Investor bankruptcy rules: unrelated creditor inherits shares, invested-complex creditor forfeits shares', () => {
    const fourPlayers: PlayerSetupConfig[] = [
      { id: 'p1', name: 'OwnerA', isBot: false, color: '#ef4444', token: 'crown' },
      { id: 'p2', name: 'InvestorB', isBot: false, color: '#3b82f6', token: 'rocket' },
      { id: 'p3', name: 'ThirdC', isBot: false, color: '#22c55e', token: 'car' },
      { id: 'p4', name: 'KeepD', isBot: false, color: '#facc15', token: 'hat' },
    ]
    const investorCfg = { ...CLASSIC_CONFIG, investorCardsEnabled: true }
    const base = createInitialGameState(fourPlayers, { shuffleDecks: false, config: investorCfg })

    // p2 invested 30% in p1's brown complex, AND 25% in p4's darkBlue complex
    const setup: GameState = {
      ...base,
      owners: { 1: 'p1', 3: 'p1', 37: 'p4', 39: 'p4', 5: 'p3' },
      complexInvestors: {
        brown: { group: 'brown', investorId: 'p2', sharePercent: 30, totalInvested: 45, investedAtTurn: 2 },
        darkBlue: { group: 'darkBlue', investorId: 'p2', sharePercent: 25, totalInvested: 200, investedAtTurn: 3 },
      },
      currentPlayerIndex: 1,
      phase: 'awaiting_debt_settlement',
    }

    // Case A: Investor p2 goes bankrupt to UNRELATED 3rd-party creditor p3 -> both shares transfer to p3!
    const bankruptToUnrelated = gameReducer(
      {
        ...setup,
        pendingDebt: {
          playerId: 'p2',
          amount: 9999,
          creditorId: 'p3',
          reasonLabel: 'Sewa Bandara',
          tileId: 5,
          taxTileId: null,
          nextPhaseAfter: 'awaiting_end_turn',
        },
      },
      { type: 'DECLARE_BANKRUPT', playerId: 'p2' },
    )
    expect(bankruptToUnrelated.state.complexInvestors?.brown?.investorId).toBe('p3')
    expect(bankruptToUnrelated.state.complexInvestors?.darkBlue?.investorId).toBe('p3')

    // Case B: Investor p2 goes bankrupt to p1 (whose brown complex p2 invested in):
    // p1's brown share FORFEITS (p1 becomes 100%), while p4's darkBlue share transfers to p1!
    const bankruptToInvestedOwner = gameReducer(
      {
        ...setup,
        pendingDebt: {
          playerId: 'p2',
          amount: 9999,
          creditorId: 'p1',
          reasonLabel: 'Sewa Teluk Ha Long',
          tileId: 3,
          taxTileId: null,
          nextPhaseAfter: 'awaiting_end_turn',
        },
      },
      { type: 'DECLARE_BANKRUPT', playerId: 'p2' },
    )
    expect(bankruptToInvestedOwner.state.complexInvestors?.brown).toBeUndefined()
    expect(bankruptToInvestedOwner.state.complexInvestors?.darkBlue?.investorId).toBe('p1')

    // Case C: Owner p1 goes bankrupt to unrelated creditor p3 -> p2 stays investor of brown with new owner p3!
    const ownerBankruptToThird = gameReducer(
      {
        ...setup,
        currentPlayerIndex: 0,
        pendingDebt: {
          playerId: 'p1',
          amount: 9999,
          creditorId: 'p3',
          reasonLabel: 'Sewa Bandara',
          tileId: 5,
          taxTileId: null,
          nextPhaseAfter: 'awaiting_end_turn',
        },
      },
      { type: 'DECLARE_BANKRUPT', playerId: 'p1' },
    )
    expect(ownerBankruptToThird.state.owners[1]).toBe('p3')
    expect(ownerBankruptToThird.state.owners[3]).toBe('p3')
    expect(ownerBankruptToThird.state.complexInvestors?.brown?.investorId).toBe('p2')
    expect(ownerBankruptToThird.state.complexInvestors?.brown?.sharePercent).toBe(30)
  })

  it('caps manual investor purchases at 2 complexes (allowing Top-Up & bankruptcy windfall) and splits 3rd-party bankrupt victim cash between owner & investor', () => {
    const fourPlayers: PlayerSetupConfig[] = [
      { id: 'p1', name: 'OwnerA', isBot: false, color: '#ef4444', token: 'crown' },
      { id: 'p2', name: 'InvestorB', isBot: false, color: '#3b82f6', token: 'rocket' },
      { id: 'p3', name: 'VictimC', isBot: false, color: '#22c55e', token: 'car' },
      { id: 'p4', name: 'OwnerD', isBot: false, color: '#facc15', token: 'hat' },
    ]
    const cfg = { ...CLASSIC_CONFIG, investorCardsEnabled: true }
    const base = createInitialGameState(fourPlayers, { shuffleDecks: false, config: cfg })

    // p2 ALREADY holds 2 invested complexes (brown 20% + pink 20%), while p4 owns complete lightBlue (#6, #8, #9)
    const setup: GameState = {
      ...base,
      owners: {
        1: 'p1',
        3: 'p1',
        11: 'p4',
        13: 'p4',
        14: 'p4',
        6: 'p4',
        8: 'p4',
        9: 'p4',
        5: 'p3',
      },
      complexInvestors: {
        brown: { group: 'brown', investorId: 'p2', sharePercent: 40, totalInvested: 60, investedAtTurn: 2 },
        pink: { group: 'pink', investorId: 'p2', sharePercent: 20, totalInvested: 110, investedAtTurn: 3 },
      },
      players: base.players.map((p) => {
        if (p.id === 'p1') return { ...p, cash: 500 }
        if (p.id === 'p2') return { ...p, cash: 1000, position: 0 }
        if (p.id === 'p3') return { ...p, cash: 100, position: 3 }
        return { ...p, cash: 1000, position: 0 }
      }),
    }

    // 1) p2 already has 2 complexes -> landing on p4's uninvested lightBlue (#6) MUST NOT offer 3rd complex!
    const tryThirdComplex = gameReducer(
      { ...setup, currentPlayerIndex: 1, phase: 'awaiting_roll' },
      { type: 'ROLL_DICE', playerId: 'p2', forcedDice: [2, 4] },
    )
    expect(tryThirdComplex.state.players[1].position).toBe(6)
    expect(tryThirdComplex.state.phase).toBe('awaiting_end_turn')
    expect(tryThirdComplex.state.pendingInvestmentOffer).toBeNull()

    // 2) p2 CAN still Top-Up existing 2nd complex (pink at #11) from 20% -> 40%!
    const topUpExisting = gameReducer(
      {
        ...setup,
        currentPlayerIndex: 1,
        phase: 'awaiting_roll',
        players: setup.players.map((p) => (p.id === 'p2' ? { ...p, position: 8 } : p)),
      },
      { type: 'ROLL_DICE', playerId: 'p2', forcedDice: [1, 2] }, // 8 + 3 = 11 (pink!)
    )
    expect(topUpExisting.state.phase).toBe('awaiting_investment_decision')
    expect(topUpExisting.state.pendingInvestmentOffer?.group).toBe('pink')
    expect(topUpExisting.state.pendingInvestmentOffer?.currentSharePercent).toBe(20)

    // 3) Bug fix verification: Victim p3 has $100 cash & declares bankrupt on p1's invested brown complex (#3, Investor p2 40%)
    // Remaining cash ($100) MUST split: +$60 to Owner p1, +$40 to Investor p2, while p3's property (#5) moves to creditor p1!
    const victimBankrupt = gameReducer(
      {
        ...setup,
        currentPlayerIndex: 2,
        phase: 'awaiting_debt_settlement',
        pendingDebt: {
          playerId: 'p3',
          amount: 9999,
          creditorId: 'p1',
          reasonLabel: 'Sewa Teluk Ha Long ke OwnerA',
          tileId: 3,
          taxTileId: null,
          nextPhaseAfter: 'awaiting_end_turn',
        },
      },
      { type: 'DECLARE_BANKRUPT', playerId: 'p3' },
    )
    expect(victimBankrupt.state.players[0].cash).toBe(560) // Owner p1: 500 + 60
    expect(victimBankrupt.state.players[1].cash).toBe(1040) // Investor p2: 1000 + 40!
    expect(victimBankrupt.state.owners[5]).toBe('p1') // Transferred property still moves to creditor p1
    expect(
      victimBankrupt.events.some(
        (e) => e.type === 'INVESTMENT_DIVIDEND_PAID' && e.investorId === 'p2' && e.amount === 40,
      ),
    ).toBe(true)

    // 4) Bankruptcy inheritance windfall (Opsi 1): even though p2 already has 2/2 complexes,
    // bankrupting p4 (who held lightBlue share? Or bankrupting investor p3 who held lightBlue share) transfers 3rd share to p2!
    const windfallSetup: GameState = {
      ...setup,
      owners: { ...setup.owners, 6: 'p4', 8: 'p4', 9: 'p4', 5: 'p2' },
      complexInvestors: {
        ...setup.complexInvestors,
        lightBlue: { group: 'lightBlue', investorId: 'p3', sharePercent: 30, totalInvested: 120, investedAtTurn: 2 },
      },
      currentPlayerIndex: 2,
      phase: 'awaiting_debt_settlement',
      pendingDebt: {
        playerId: 'p3',
        amount: 9999,
        creditorId: 'p2',
        reasonLabel: 'Sewa Bandara Soetta',
        tileId: 5,
        taxTileId: null,
        nextPhaseAfter: 'awaiting_end_turn',
      },
    }
    const windfall = gameReducer(windfallSetup, { type: 'DECLARE_BANKRUPT', playerId: 'p3' })
    expect(windfall.state.complexInvestors?.lightBlue?.investorId).toBe('p2')
    expect(windfall.state.complexInvestors?.brown?.investorId).toBe('p2')
    expect(windfall.state.complexInvestors?.pink?.investorId).toBe('p2')
  })

  it('applies +50% Full Hotel investor premium, Cara 2 (<40%) rent formula, and keeps demolish_house working', () => {
    const threePlayers: PlayerSetupConfig[] = [
      { id: 'p1', name: 'Sultan', isBot: false, color: '#ef4444', token: 'crown' },
      { id: 'p2', name: 'Investor', isBot: false, color: '#3b82f6', token: 'rocket' },
      { id: 'p3', name: 'Saboteur', isBot: false, color: '#22c55e', token: 'car' },
    ]
    const base = createInitialGameState(threePlayers, {
      shuffleDecks: false,
      config: { ...CLASSIC_CONFIG, investorCardsEnabled: true },
    })

    // Cara 2 formula sanity checks
    expect(computeInvestorPartialRent(1000, 20)).toBe(400)
    expect(computeInvestorPartialRent(1000, 10)).toBe(450)
    expect(computeInvestorPartialRent(1000, 39)).toBe(305)

    // darkBlue (#37=$350, #39=$400, houseCost=$200): 4 houses vs Full Hotel (5 on both)
    const partialHousesState: GameState = {
      ...base,
      owners: { 37: 'p1', 39: 'p1' },
      houses: { 37: 5, 39: 4 },
    }
    expect(getInvestorPremiumRate(partialHousesState, 'darkBlue')).toBe(0.25)

    const fullHotelState: GameState = {
      ...base,
      currentPlayerIndex: 1,
      owners: { 37: 'p1', 39: 'p1' },
      houses: { 37: 5, 39: 5 },
      players: base.players.map((p) => ({ ...p, cash: 5000, position: 34 })),
    }
    expect(getInvestorPremiumRate(fullHotelState, 'darkBlue')).toBe(0.5)
    const dbValuation = computeComplexValuation(fullHotelState, 'darkBlue')
    expect(computeInvestorPurchaseCost(dbValuation, 40, 0.5)).toBe(
      Math.round(dbValuation * 0.4 * 1.5),
    )

    // p2 rolls 3 from #34 -> lands on #37 -> pays hotel rent then sees Full Hotel offer with premiumRate = 0.5!
    const land37 = gameReducer(fullHotelState, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [1, 2],
    })
    expect(land37.state.phase).toBe('awaiting_investment_decision')
    expect(land37.state.pendingInvestmentOffer?.group).toBe('darkBlue')
    expect(land37.state.pendingInvestmentOffer?.premiumRate).toBe(0.5)

    const p2CashBeforeBuy = land37.state.players[1].cash
    const expected20Cost = computeInvestorPurchaseCost(dbValuation, 20, 0.5)
    const buy20 = gameReducer(land37.state, {
      type: 'RESPOND_INVESTMENT_OFFER',
      playerId: 'p2',
      sharePercent: 20,
    })
    expect(buy20.state.complexInvestors?.darkBlue?.sharePercent).toBe(20)
    expect(buy20.state.players[1].cash).toBe(p2CashBeforeBuy - expected20Cost)

    // demolish_house MUST still work on invested complexes!
    const demolishRes = gameReducer(
      {
        ...buy20.state,
        currentPlayerIndex: 2,
        phase: 'awaiting_card_target',
        pendingCardAction: {
          kind: 'demolish_house',
          playerId: 'p3',
          cardTitle: 'Bongkar Rumah',
          nextPhaseAfter: 'awaiting_end_turn',
        },
      },
      { type: 'RESOLVE_CARD_TARGET', playerId: 'p3', targetTileId: 39 },
    )
    expect(demolishRes.state.houses[39]).toBe(4)
  })

  it('supports selling investor shares to Bank (partial & full 75%) and Bot debt liquidation', () => {
    const players: PlayerSetupConfig[] = [
      { id: 'p1', name: 'Owner', isBot: false, color: '#ef4444', token: 'crown' },
      { id: 'p2', name: 'InvestorBot', isBot: true, color: '#3b82f6', token: 'rocket' },
    ]
    const base = createInitialGameState(players, {
      shuffleDecks: false,
      config: { ...CLASSIC_CONFIG, investorCardsEnabled: true },
    })

    // Brown (#1=$60, #3=$60 -> valuation $120); p2 owns 40% share
    const setup: GameState = {
      ...base,
      currentPlayerIndex: 1,
      phase: 'awaiting_end_turn',
      owners: { 1: 'p1', 3: 'p1', 5: 'p2' },
      complexInvestors: {
        brown: { group: 'brown', investorId: 'p2', sharePercent: 40, totalInvested: 60, investedAtTurn: 1 },
      },
      players: base.players.map((p) => (p.id === 'p2' ? { ...p, cash: 100 } : { ...p, cash: 500 })),
    }

    // 1) Partial sell 15% -> refund = round(120 * 0.15 * 0.75) = $14; share becomes 25%
    const partialSell = gameReducer(setup, {
      type: 'SELL_INVESTMENT_SHARE',
      playerId: 'p2',
      group: 'brown',
      sharePercent: 15,
    })
    expect(partialSell.state.complexInvestors?.brown?.sharePercent).toBe(25)
    expect(partialSell.state.players[1].cash).toBe(100 + computeInvestorSellRefund(120, 15))
    expect(
      partialSell.events.some(
        (e) => e.type === 'INVESTMENT_SOLD' && e.group === 'brown' && e.soldPercent === 15 && e.remainingPercent === 25,
      ),
    ).toBe(true)

    // Since share dropped < 40%, landing again charges Cara 2 rent instead of $0!
    const landAt25 = gameReducer(
      {
        ...partialSell.state,
        currentPlayerIndex: 1,
        phase: 'awaiting_roll',
        players: partialSell.state.players.map((p) => (p.id === 'p2' ? { ...p, position: 0 } : p)),
      },
      { type: 'ROLL_DICE', playerId: 'p2', forcedDice: [1, 2] },
    )
    const rawRent3 = calculateTileRent(
      getTileById(3),
      partialSell.state.owners,
      3,
      {},
      {},
      {},
      {},
      undefined,
      {},
      1,
      partialSell.state.complexInvestors,
    )
    const expectedPartialRent = computeInvestorPartialRent(rawRent3, 25)
    expect(landAt25.state.players[1].cash).toBe(partialSell.state.players[1].cash - expectedPartialRent)

    // 2) Full sell remaining 25% -> deletes investment & frees slot
    const fullSell = gameReducer(partialSell.state, {
      type: 'SELL_INVESTMENT_SHARE',
      playerId: 'p2',
      group: 'brown',
      sharePercent: 25,
    })
    expect(fullSell.state.complexInvestors?.brown).toBeUndefined()
    expect(fullSell.state.players[1].cash).toBe(
      partialSell.state.players[1].cash + computeInvestorSellRefund(120, 25),
    )

    // 3) Debt liquidation calculation + Bot AI selling share during debt settlement
    expect(calculateMaxLiquidationCash(setup, 'p2')).toBeGreaterThanOrEqual(
      100 + computeInvestorSellRefund(120, 40) + 100, // #5 mortgage $100 + brown 40% refund $36
    )

    const debtState: GameState = {
      ...setup,
      owners: { 1: 'p1', 3: 'p1', 37: 'p2', 39: 'p2' },
      phase: 'awaiting_debt_settlement',
      pendingDebt: {
        playerId: 'p2',
        amount: 120,
        creditorId: 'bank',
        reasonLabel: 'Pajak Bea Cukai',
        tileId: null,
        taxTileId: 4,
        nextPhaseAfter: 'awaiting_end_turn',
      },
    }
    const botAct = decideBotAction(debtState)
    expect(botAct?.type).toBe('SELL_INVESTMENT_SHARE')
    const afterBotSell = gameReducer(debtState, botAct!)
    expect(afterBotSell.state.players[1].cash).toBeGreaterThanOrEqual(120)
    // Bot only sold partial share (~23%) needed for $20 shortfall, keeping remaining stake intact!
    expect(afterBotSell.state.complexInvestors?.brown?.sharePercent).toBeGreaterThan(0)
    expect(afterBotSell.state.complexInvestors?.brown?.sharePercent).toBeLessThan(40)
  })

  it('supports trading full investor shares (merge to owner, transfer to 3rd party, enforce 2-complex limit)', () => {
    const players: PlayerSetupConfig[] = [
      { id: 'p1', name: 'OwnerA', isBot: false, color: '#ef4444', token: 'crown' },
      { id: 'p2', name: 'InvestorB', isBot: false, color: '#3b82f6', token: 'rocket' },
      { id: 'p3', name: 'ThirdC', isBot: false, color: '#22c55e', token: 'car' },
      { id: 'p4', name: 'OwnerD', isBot: false, color: '#facc15', token: 'hat' },
    ]
    const base = createInitialGameState(players, {
      shuffleDecks: false,
      config: { ...CLASSIC_CONFIG, investorCardsEnabled: true },
    })

    const setup: GameState = {
      ...base,
      currentPlayerIndex: 1, // p2 turn
      phase: 'awaiting_end_turn',
      owners: {
        1: 'p1',
        3: 'p1',
        11: 'p4',
        13: 'p4',
        14: 'p4',
        6: 'p4',
        8: 'p4',
        9: 'p4',
        16: 'p1',
        18: 'p1',
        19: 'p1',
      },
      complexInvestors: {
        brown: { group: 'brown', investorId: 'p2', sharePercent: 30, totalInvested: 45, investedAtTurn: 1 },
        pink: { group: 'pink', investorId: 'p2', sharePercent: 25, totalInvested: 120, investedAtTurn: 1 },
        lightBlue: { group: 'lightBlue', investorId: 'p3', sharePercent: 20, totalInvested: 80, investedAtTurn: 1 },
        orange: { group: 'orange', investorId: 'p3', sharePercent: 20, totalInvested: 100, investedAtTurn: 1 },
      },
      players: base.players.map((p) => ({ ...p, cash: 1000 })),
    }

    // 1) p2 offers brown share to p1 (owner of #1 & #3) -> merges into p1 100% ownership (brown investment deleted)!
    const mergeProposal = gameReducer(setup, {
      type: 'PROPOSE_TRADE',
      playerId: 'p2',
      toPlayerId: 'p1',
      offerCash: 0,
      offerTileIds: [],
      offerJailCards: 0,
      offerInvestorGroups: ['brown'],
      requestCash: 40,
      requestTileIds: [],
      requestJailCards: 0,
    })
    expect(mergeProposal.state.pendingTrade?.offerInvestorGroups).toEqual(['brown'])
    const mergeAccepted = gameReducer(mergeProposal.state, { type: 'ACCEPT_TRADE', playerId: 'p1' })
    expect(mergeAccepted.state.complexInvestors?.brown).toBeUndefined()
    expect(mergeAccepted.state.players[0].cash).toBe(960)
    expect(mergeAccepted.state.players[1].cash).toBe(1040)

    // 2) Reject trading pink share to p3 when p3 already holds 2 invested complexes (lightBlue + orange)
    const overCapTrade = gameReducer(mergeAccepted.state, {
      type: 'PROPOSE_TRADE',
      playerId: 'p2',
      toPlayerId: 'p3',
      offerCash: 0,
      offerTileIds: [],
      offerJailCards: 0,
      offerInvestorGroups: ['pink'],
      requestCash: 80,
      requestTileIds: [],
      requestJailCards: 0,
    })
    expect(overCapTrade.state.pendingTrade).toBeNull()

    // 3) Valid 3rd-party trade: p2 trades pink share to p1 (who holds 0 investor slots) -> p1 becomes investor!
    const validThirdParty = gameReducer(mergeAccepted.state, {
      type: 'PROPOSE_TRADE',
      playerId: 'p2',
      toPlayerId: 'p1',
      offerCash: 0,
      offerTileIds: [],
      offerJailCards: 0,
      offerInvestorGroups: ['pink'],
      requestCash: 80,
      requestTileIds: [],
      requestJailCards: 0,
    })
    expect(validThirdParty.state.pendingTrade).not.toBeNull()
    const validAccepted = gameReducer(validThirdParty.state, { type: 'ACCEPT_TRADE', playerId: 'p1' })
    expect(validAccepted.state.complexInvestors?.pink?.investorId).toBe('p1')
    expect(validAccepted.state.complexInvestors?.pink?.sharePercent).toBe(25)
  })

  it('supports Mode Team (flexible teams, $0 teammate rent, direct teammate build, Team Monopoly, immunity, asset inheritance & team win)', () => {
    // 2v2v1 (3 teams, uneven formation, shared team colors preserved)
    const teamPlayers = [
      { id: 'p1', name: 'Red 1', isBot: false, color: '#ef4444', teamId: 'team_1' as const, token: 'crown' as const },
      { id: 'p2', name: 'Red 2', isBot: false, color: '#ef4444', teamId: 'team_1' as const, token: 'rocket' as const },
      { id: 'p3', name: 'Blue 1', isBot: false, color: '#38bdf8', teamId: 'team_2' as const, token: 'car' as const },
      { id: 'p4', name: 'Blue 2', isBot: false, color: '#38bdf8', teamId: 'team_2' as const, token: 'hat' as const },
      { id: 'p5', name: 'Green Solo', isBot: false, color: '#22c55e', teamId: 'team_3' as const, token: 'ship' as const },
    ]
    const init = createInitialGameState(teamPlayers, {
      shuffleDecks: false,
      config: { rollForOrder: false, firstRoundSafe: false, teamMode: true, skillsEnabled: false },
    })
    expect(init.config.teamMode).toBe(true)
    expect(init.players[0].color).toBe('#ef4444')
    expect(init.players[1].color).toBe('#ef4444')
    expect(init.players[4].teamId).toBe('team_3')

    // Split brown complex between Team 1 members (p1 owns 1, p2 owns 3) -> Team Monopoly!
    const splitBrown: GameState = {
      ...init,
      owners: { 1: 'p1', 3: 'p2' },
      players: init.players.map((p) => ({ ...p, position: 38, cash: 1000, laps: 2 })),
    }

    // 1) p1 can directly build on teammate p2's tile 3 without landing there first!
    const helpBuild = gameReducer(splitBrown, { type: 'BUILD_HOUSE', playerId: 'p1', tileId: 3 })
    expect(helpBuild.state.houses[3]).toBe(1)
    expect(helpBuild.state.owners[3]).toBe('p2')
    expect(helpBuild.state.players[0].cash).toBeLessThan(1000)

    // 2) p2 lands on p1's tile 1 (38 + 3 = 1) -> $0 teammate rent & no investment offer!
    const p2TurnState: GameState = { ...helpBuild.state, currentPlayerIndex: 1, phase: 'awaiting_roll' }
    const p2LandsOnP1 = gameReducer(p2TurnState, { type: 'ROLL_DICE', playerId: 'p2', forcedDice: [1, 2] })
    expect(p2LandsOnP1.state.pendingRent).toBeNull()
    expect(p2LandsOnP1.state.pendingInvestmentOffer ?? null).toBeNull()
    expect(p2LandsOnP1.state.players[1].cash).toBe(1200) // +200 from passing START, $0 rent paid

    // 3) Enemy p3 lands on p1's unbuilt tile 1 (38 + 3 = 1) -> Team Monopoly doubles empty land rent!
    const tile1BaseRent = getTileById(1).baseRent ?? 2
    const p3TurnState: GameState = {
      ...helpBuild.state,
      currentPlayerIndex: 2,
      phase: 'awaiting_roll',
    }
    const p3LandsOnP1 = gameReducer(p3TurnState, {
      type: 'ROLL_DICE',
      playerId: 'p3',
      forcedDice: [1, 2],
    })
    const rentEv = p3LandsOnP1.events.find(
      (e): e is Extract<(typeof p3LandsOnP1.events)[number], { type: 'RENT_PAID' }> =>
        e.type === 'RENT_PAID',
    )
    expect(rentEv?.amount).toBe(tile1BaseRent * 2)

    // 4) Pickpocket & Net Snare & Forced Takeover ignore teammates
    expect(getPickpocketTargets(splitBrown.players, 'p1', true).some((t) => t.player.id === 'p2')).toBe(false)
    const netTrapState: GameState = {
      ...splitBrown,
      currentPlayerIndex: 1,
      phase: 'awaiting_roll',
      players: splitBrown.players.map((p) => (p.id === 'p2' ? { ...p, position: 0 } : p)),
      hiddenTraps: [{ id: 't-net', tileId: 5, ownerId: 'p1', kind: 'net_snare' }],
    }
    const p2WalksNearTeammateNet = gameReducer(netTrapState, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [1, 3],
    })
    expect(p2WalksNearTeammateNet.state.players[1].position).toBe(4)
    expect(p2WalksNearTeammateNet.events.some((e) => e.type === 'TRAP_TRIGGERED')).toBe(false)

    const takeoverTeamAttempt = gameReducer(
      {
        ...splitBrown,
        currentPlayerIndex: 0,
        phase: 'awaiting_card_target',
        pendingCardAction: {
          kind: 'forced_takeover',
          playerId: 'p1',
          cardTitle: 'Takeover',
          nextPhaseAfter: 'awaiting_end_turn',
        },
      },
      { type: 'RESOLVE_CARD_TARGET', playerId: 'p1', targetTileId: 3 },
    )
    expect(takeoverTeamAttempt.state.owners[3]).toBe('p2')

    // 5) Bankrupt to Bank (no creditor) while teammate survives -> teammate inherits properties intact!
    const bankDebtState: GameState = {
      ...helpBuild.state,
      currentPlayerIndex: 0,
      phase: 'awaiting_debt_settlement',
      pendingDebt: {
        playerId: 'p1',
        amount: 5000,
        creditorId: null,
        reasonLabel: 'Pajak Besar',
        tileId: null,
        taxTileId: 38,
        nextPhaseAfter: 'awaiting_end_turn',
      },
    }
    const p1Bankrupt = gameReducer(bankDebtState, { type: 'DECLARE_BANKRUPT', playerId: 'p1' })
    expect(p1Bankrupt.state.players[0].bankrupt).toBe(true)
    expect(p1Bankrupt.state.owners[1]).toBe('p2')
    expect(p1Bankrupt.state.houses[3]).toBe(1)
    expect(p1Bankrupt.state.phase).not.toBe('game_over')

    // 6) Eliminate Team 2 & Team 3 -> Team 1 wins!
    const almostWon: GameState = {
      ...p1Bankrupt.state,
      players: p1Bankrupt.state.players.map((p) =>
        p.teamId === 'team_2' || p.id === 'p5' ? (p.id === 'p5' ? p : { ...p, bankrupt: true }) : p,
      ),
      currentPlayerIndex: 4,
      phase: 'awaiting_debt_settlement',
      pendingDebt: {
        playerId: 'p5',
        amount: 5000,
        creditorId: 'p2',
        reasonLabel: 'Sewa',
        tileId: 3,
        taxTileId: null,
        nextPhaseAfter: 'awaiting_end_turn',
      },
    }
    const teamWin = gameReducer(almostWon, { type: 'DECLARE_BANKRUPT', playerId: 'p5' })
    expect(teamWin.state.phase).toBe('game_over')
    expect(teamWin.state.winnerTeamId).toBe('team_1')
    expect(teamWin.events.some((e) => e.type === 'GAME_WON' && e.winnerTeamId === 'team_1')).toBe(true)
  })

  it('executes new sneaky passive & active skills (toll_collector, rent_skimmer, hush_money, loan_shark, body_swap, rent_hijack, scapegoat_bill, curse_roll, police_trap)', () => {
    const threePlayers = [
      { id: 'p1', name: 'Alice', isBot: false, color: '#ef4444', token: 'crown' as const },
      { id: 'p2', name: 'Bob', isBot: false, color: '#3b82f6', token: 'car' as const },
      { id: 'p3', name: 'Cara', isBot: false, color: '#10b981', token: 'cat' as const },
    ]
    const base = createInitialGameState(threePlayers, {
      config: { ...CLASSIC_CONFIG, skillsEnabled: true, skillDraftMode: 'random', firstRoundSafe: false },
    })

    // 1) Passive: toll_collector ($15 when opponent passes over owned tile) + hush_money (+$100 on opponent jailed)
    let state: GameState = {
      ...base,
      currentPlayerIndex: 0,
      phase: 'awaiting_roll',
      owners: { 1: 'p2' },
      players: base.players.map((p) => {
        if (p.id === 'p1') return { ...p, position: 0, laps: 1, cash: 500, passiveSkill: 'hush_money', activeSkill: 'body_swap', activeSkillCooldown: 0 }
        if (p.id === 'p2') return { ...p, position: 8, laps: 1, cash: 500, passiveSkill: 'toll_collector', activeSkill: 'curse_roll', activeSkillCooldown: 0 }
        return { ...p, position: 5, laps: 1, cash: 1000, passiveSkill: 'rent_skimmer', activeSkill: 'rent_hijack', activeSkillCooldown: 0 }
      }),
    }

    // p1 rolls 3 (0 -> 3), passing p2's tile #1 -> p2 collects $15 toll_collector
    const rollToll = gameReducer(state, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 2] })
    expect(rollToll.state.players[0].cash).toBe(485)
    expect(rollToll.state.players[1].cash).toBe(515)

    // 2) Passive: hush_money (+$100 when opponent lands on Go To Jail #30)
    const jailSetup: GameState = {
      ...state,
      currentPlayerIndex: 1,
      phase: 'awaiting_roll',
      players: state.players.map((p) => (p.id === 'p2' ? { ...p, position: 27 } : p)),
    }
    const jailed = gameReducer(jailSetup, { type: 'ROLL_DICE', playerId: 'p2', forcedDice: [1, 2] })
    expect(jailed.state.players[1].inJail).toBe(true)
    expect(jailed.state.players[0].cash).toBe(600) // p1 got +$100 hush_money

    // 3) Passive: loan_shark (+$50 on opponent mortgage & +10% fee on opponent unmortgage)
    const sharkSetup: GameState = {
      ...state,
      currentPlayerIndex: 0,
      phase: 'awaiting_roll',
      owners: { 1: 'p1' },
      players: state.players.map((p) => {
        if (p.id === 'p1') return { ...p, cash: 500 }
        if (p.id === 'p2') return { ...p, cash: 500, passiveSkill: 'loan_shark' }
        return p
      }),
    }
    const mort = gameReducer(sharkSetup, { type: 'MORTGAGE_PROPERTY', playerId: 'p1', tileId: 1 })
    expect(mort.state.players[1].cash).toBe(550) // +$50 loan_shark commission
    const unmort = gameReducer(mort.state, { type: 'UNMORTGAGE_PROPERTY', playerId: 'p1', tileId: 1 })
    expect(unmort.state.players[1].cash).toBeGreaterThan(550) // +10% unmortgage shark fee

    // 4) Active: body_swap + curse_roll + police_trap
    const swapAct = gameReducer(state, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' })
    expect(swapAct.state.pendingCardAction?.kind).toBe('swap_position')
    const swapDone = gameReducer(swapAct.state, { type: 'RESOLVE_CARD_TARGET', playerId: 'p1', targetPlayerId: 'p2' })
    expect(swapDone.state.players[0].position).toBe(8)
    expect(swapDone.state.players[1].position).toBe(0)

    const curseState: GameState = {
      ...state,
      currentPlayerIndex: 1,
      phase: 'awaiting_roll',
    }
    const curseAct = gameReducer(curseState, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p2' })
    expect(curseAct.state.pendingCardAction?.kind).toBe('curse_roll')
    const curseDone = gameReducer(curseAct.state, { type: 'RESOLVE_CARD_TARGET', playerId: 'p2', targetPlayerId: 'p1' })
    expect(curseDone.state.players[0].cursedLowRoll).toBe(true)
    const cursedRoll = gameReducer(
      { ...curseDone.state, currentPlayerIndex: 0, phase: 'awaiting_roll' },
      { type: 'ROLL_DICE', playerId: 'p1' },
    )
    const [cd1, cd2] = cursedRoll.state.lastDice!
    expect(cd1 + cd2).toBeGreaterThanOrEqual(2)
    expect(cd1 + cd2).toBeLessThanOrEqual(5)
    expect(cursedRoll.state.players[0].cursedLowRoll).toBe(false)

    // 5) Active: rent_hijack + scapegoat_bill + Passive: rent_skimmer
    const hijackSetup: GameState = {
      ...state,
      currentPlayerIndex: 2,
      phase: 'awaiting_roll',
      owners: { 3: 'p2' },
      houses: { 3: 2 },
      players: state.players.map((p) => {
        if (p.id === 'p1') return { ...p, position: 0, cash: 500, activeSkill: 'scapegoat_bill', activeSkillCooldown: 0 }
        if (p.id === 'p2') return { ...p, position: 12, cash: 1200, passiveSkill: 'rent_skimmer' }
        return { ...p, position: 5, cash: 400, activeSkill: 'rent_hijack', activeSkillCooldown: 0 }
      }),
    }
    const hijAct = gameReducer(hijackSetup, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p3' })
    expect(hijAct.state.pendingCardAction?.kind).toBe('hijack_property')
    const hijDone = gameReducer(hijAct.state, { type: 'RESOLVE_CARD_TARGET', playerId: 'p3', targetTileId: 3 })
    expect(hijDone.state.hijackedProperties?.[3]).toBe('p3')

    // p1 activates scapegoat_bill, then lands on tile #3 (owned by p2, hijacked by p3!)
    const sgState: GameState = { ...hijDone.state, currentPlayerIndex: 0, phase: 'awaiting_roll' }
    const sgAct = gameReducer(sgState, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' })
    expect(sgAct.state.players[0].scapegoatBillActive).toBe(true)
    const sgLand = gameReducer(sgAct.state, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 2] })
    // p3 (hijacker) received the rent; p2 (richest opponent) paid 50% scapegoat share AND skimmed 10% as rent_skimmer!
    expect(sgLand.state.players[2].cash).toBeGreaterThan(400)
    expect(sgLand.state.players[0].scapegoatBillActive).toBe(false)

    // 6) Active: police_trap places jail_trap
    const polState: GameState = {
      ...state,
      currentPlayerIndex: 0,
      phase: 'awaiting_roll',
      players: state.players.map((p) =>
        p.id === 'p1' ? { ...p, activeSkill: 'police_trap', activeSkillCooldown: 0 } : p,
      ),
    }
    const polAct = gameReducer(polState, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' })
    expect(polAct.state.pendingCardAction?.kind).toBe('place_trap')
    const polDone = gameReducer(polAct.state, { type: 'RESOLVE_CARD_TARGET', playerId: 'p1', targetTileId: 6 })
    expect(polDone.state.hiddenTraps?.some((tr) => tr.tileId === 6 && tr.kind === 'jail_trap')).toBe(true)
  })
})

describe('Mega Board 56 Petak (boardPreset: mega_56)', () => {
  const MEGA_CONFIG = {
    ...CLASSIC_CONFIG,
    boardPreset: 'mega_56' as const,
    skillsEnabled: false,
    investorCardsEnabled: false,
  }

  it('exposes 56 tiles, 4 shifted corners, new Asian complexes, and remapped card targets', () => {
    expect(getBoardSize('mega_56')).toBe(56)
    expect(getBoardTiles('mega_56')).toHaveLength(56)
    expect(getCornerTileIds('mega_56')).toEqual({
      goTileId: 0,
      jailTileId: 14,
      freeParkingTileId: 28,
      goToJailTileId: 42,
    })
    expect(getTileById(4, 'mega_56').countryCode).toBe('kh')
    expect(getTileById(20, 'mega_56').countryCode).toBe('in')
    expect(getTileById(48, 'mega_56').countryCode).toBe('ae')
    expect(getTileById(12, 'mega_56').type).toBe('toll_bridge')
    expect(getTileById(26, 'mega_56').type).toBe('commercial_hub')
    expect(getTileById(33, 'mega_56').type).toBe('festival_zone')
    expect(getTileById(37, 'mega_56').type).toBe('district_economy')
    expect(getTileById(8, 'mega_56').type).toBe('global_auction')
    expect(getTileById(54, 'mega_56').type).toBe('monument')

    // Card target remapping (standard #39 Marina Bay -> #55, #10 Penjara -> #14)
    expect(resolveCardTargetTileId(39, 'mega_56')).toBe(55)
    expect(resolveCardTargetTileId(10, 'mega_56')).toBe(14)

    // Mega Board automatically defaults to startingCash 2000 and goSalary 400 when unspecified
    const megaDefaultState = createInitialGameState(PLAYERS, {
      config: { boardPreset: 'mega_56', skillsEnabled: false, rollForOrder: false },
    })
    expect(megaDefaultState.config.startingCash).toBe(2000)
    expect(megaDefaultState.config.goSalary).toBe(400)
    expect(megaDefaultState.players[0].cash).toBe(2000)
  })

  it('charges fixed toll ($100, price $500) when passing or landing directly on Toll Bridge (#12)', () => {
    const base = createInitialGameState(PLAYERS, { config: MEGA_CONFIG })
    const tollTile = getTileById(12, 'mega_56')
    expect(tollTile.price).toBe(500)
    expect(tollTile.baseRent).toBe(100)
    const baseToll = tollTile.baseRent ?? 100
    const withBridgeOwner: GameState = {
      ...base,
      owners: { 12: 'p1' },
      currentPlayerIndex: 1,
      players: base.players.map((p) => (p.id === 'p2' ? { ...p, position: 9 } : p)),
    }

    // Pass #12 forward (9 -> 15) -> pays fixed toll while continuing forward
    const passRes = gameReducer(withBridgeOwner, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [3, 3],
    })
    expect(passRes.state.players[1].position).toBe(15)
    expect(passRes.events.some((e) => e.type === 'TOLL_PAID' && e.amount === baseToll)).toBe(true)

    // Land directly on #12 (9 -> 12) -> pays fixed toll rent
    const landRes = gameReducer(withBridgeOwner, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [1, 2],
    })
    expect(landRes.state.players[1].position).toBe(12)
    expect(
      landRes.events.some(
        (e) => e.type === 'RENT_PAID' && e.tileId === 12 && e.amount === baseToll,
      ),
    ).toBe(true)
  })

  it('allows upgrading Commercial Hub (#26) at $150/level up to Lv.3 ($600 rent) and rejects Lv.4', () => {
    const base = createInitialGameState(PLAYERS, { config: MEGA_CONFIG })
    const mallTile = getTileById(26, 'mega_56')
    expect(mallTile.houseCost).toBe(150)
    expect(mallTile.rentLevels?.[3]).toBe(600)
    let state: GameState = {
      ...base,
      owners: { 26: 'p1' },
      players: base.players.map((p) => (p.id === 'p1' ? { ...p, cash: 5000 } : p)),
    }

    for (let lvl = 1; lvl <= 3; lvl++) {
      const res = gameReducer(state, { type: 'BUILD_HOUSE', playerId: 'p1', tileId: 26 })
      state = res.state
      expect(state.houses[26]).toBe(lvl)
    }

    const overRes = gameReducer(state, { type: 'BUILD_HOUSE', playerId: 'p1', tileId: 26 })
    expect(overRes.state.houses[26]).toBe(3)

    const lv3Rent = calculateTileRent(
      mallTile,
      overRes.state.owners,
      7,
      overRes.state.houses,
      {},
      {},
      {},
      undefined,
      {},
      1,
      {},
      false,
      { config: MEGA_CONFIG },
    )
    expect(lv3Rent).toBe(600)

    const sellRes = gameReducer(overRes.state, { type: 'SELL_HOUSE', playerId: 'p1', tileId: 26 })
    expect(sellRes.state.houses[26]).toBe(2)

    const lv2Rent = calculateTileRent(
      mallTile,
      sellRes.state.owners,
      7,
      sellRes.state.houses,
      {},
      {},
      {},
      undefined,
      {},
      1,
      {},
      false,
      { config: MEGA_CONFIG },
    )
    expect(lv2Rent).toBe(mallTile.rentLevels?.[2])
  })

  it('supports Festival Zone (2x rent), Global Auction, District Economy (+50%/-50% for 1 round), and Monument Buyout without Skills', () => {
    const base = createInitialGameState(PLAYERS, { config: MEGA_CONFIG })
    const propertyTile = getTileById(4, 'mega_56') // Kamboja ($60, baseRent $4)

    // 1) Festival Zone (#33) -> 1.5x rent on #4 (or #20 India baseRent $12 -> $18)
    const indiaTile = getTileById(20, 'mega_56') // baseRent $12 -> 1.5x = $18
    const atFestivalStart: GameState = {
      ...base,
      owners: { 20: 'p1' },
      players: base.players.map((p) => (p.id === 'p1' ? { ...p, position: 29 } : p)),
    }
    const landFestival = gameReducer(atFestivalStart, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3], // -> 33
    })
    expect(landFestival.state.phase).toBe('awaiting_special_action')
    expect(landFestival.state.pendingSpecialAction?.kind).toBe('festival_zone')

    const setFestival = gameReducer(landFestival.state, {
      type: 'RESOLVE_SPECIAL_ACTION',
      playerId: 'p1',
      targetTileId: 20,
    })
    expect(setFestival.state.festivalTileId).toBe(20)
    const festRent = calculateTileRent(
      indiaTile,
      setFestival.state.owners,
      7,
      {},
      {},
      {},
      {},
      undefined,
      {},
      1,
      {},
      false,
      { config: MEGA_CONFIG, festivalTileId: setFestival.state.festivalTileId },
    )
    expect(festRent).toBe(Math.floor((indiaTile.baseRent ?? 12) * 1.5))

    // 2) Global Auction (#8) -> immediately opens auction on unowned target
    const atAuctionStart: GameState = {
      ...base,
      players: base.players.map((p) => (p.id === 'p1' ? { ...p, position: 4 } : p)),
    }
    const landAuction = gameReducer(atAuctionStart, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [2, 2], // doubles -> #8, nextPhaseAfter awaiting_roll
    })
    expect(landAuction.state.phase).toBe('awaiting_special_action')
    expect(landAuction.state.pendingSpecialAction?.kind).toBe('global_auction')
    const startAuction = gameReducer(landAuction.state, {
      type: 'RESOLVE_SPECIAL_ACTION',
      playerId: 'p1',
      targetTileId: 5,
    })
    expect(startAuction.state.phase).toBe('awaiting_auction')
    expect(startAuction.state.auction?.tileId).toBe(5)

    // 3) District Economy (#37) -> Boom (+50%) then expires after 3 full rounds (6 turns for 2 players)
    const atEconStart: GameState = {
      ...base,
      owners: { 4: 'p1' },
      players: base.players.map((p) => (p.id === 'p1' ? { ...p, position: 32 } : p)),
    }
    const landEcon = gameReducer(atEconStart, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [2, 3], // -> 37
    })
    expect(landEcon.state.pendingSpecialAction?.kind).toBe('district_economy')
    const setEcon = gameReducer(landEcon.state, {
      type: 'RESOLVE_SPECIAL_ACTION',
      playerId: 'p1',
      sideIndex: 0,
      economyMode: 'boom',
    })
    expect(setEcon.state.districtEconomy?.turnsRemaining).toBe(8)
    const boomRent = calculateTileRent(
      propertyTile,
      setEcon.state.owners,
      7,
      {},
      {},
      {},
      {},
      undefined,
      {},
      1,
      {},
      false,
      { config: MEGA_CONFIG, districtEconomy: setEcon.state.districtEconomy },
    )
    expect(boomRent).toBe(Math.round((propertyTile.baseRent ?? 4) * 1.5))

    let econState = setEcon.state
    for (let t = 0; t < 7; t += 1) {
      const pid = econState.players[econState.currentPlayerIndex].id
      econState = gameReducer(
        { ...econState, phase: 'awaiting_end_turn' },
        { type: 'END_TURN', playerId: pid },
      ).state
    }
    expect(econState.districtEconomy?.turnsRemaining).toBe(1)
    const finalPid = econState.players[econState.currentPlayerIndex].id
    const endEcon = gameReducer(
      { ...econState, phase: 'awaiting_end_turn' },
      { type: 'END_TURN', playerId: finalPid },
    )
    expect(endEcon.state.districtEconomy).toBeNull()

    // 4) Monument Buyout (#54) -> initial price=200 & rent=200, pay rent first then buyout 1.5x (300), then escalates price & rent to 300 (-> next buyout 450)
    const monumentTile = getTileById(54, 'mega_56')
    expect(monumentTile.price).toBe(200)
    expect(monumentTile.baseRent).toBe(200)
    const expectedBuyout1 = Math.round(200 * 1.5) // 300
    const atMonumentStart: GameState = {
      ...base,
      owners: { 54: 'p1' },
      currentPlayerIndex: 1,
      players: base.players.map((p) =>
        p.id === 'p2' ? { ...p, position: 50, cash: 2500 } : p,
      ),
    }
    const landMonument = gameReducer(atMonumentStart, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [1, 3], // -> 54
    })
    // Paid $200 rent first before buyout prompt
    expect(landMonument.events.some((e) => e.type === 'RENT_PAID' && e.tileId === 54 && e.amount === 200)).toBe(true)
    expect(landMonument.state.players[1].cash).toBe(2300)
    expect(landMonument.state.phase).toBe('awaiting_special_action')
    expect(landMonument.state.pendingSpecialAction?.kind).toBe('monument_buyout')
    expect(landMonument.state.pendingSpecialAction?.buyoutPrice).toBe(expectedBuyout1)

    const acceptBuyout = gameReducer(landMonument.state, {
      type: 'RESOLVE_SPECIAL_ACTION',
      playerId: 'p2',
      acceptBuyout: true,
    })
    expect(acceptBuyout.state.owners[54]).toBe('p2')
    expect(acceptBuyout.state.players[1].cash).toBe(2000)
    expect(acceptBuyout.state.monumentPrices?.[54]).toBe(300)
    expect(acceptBuyout.events.some((e) => e.type === 'MONUMENT_BOUGHT_OUT' && e.price === 300)).toBe(true)

    // Next player landing pays the new $300 rent and gets offered 1.5x of 300 = $450 buyout
    const nextVisitorState: GameState = {
      ...acceptBuyout.state,
      currentPlayerIndex: 0,
      phase: 'awaiting_roll',
      players: acceptBuyout.state.players.map((p) =>
        p.id === 'p1' ? { ...p, position: 50, cash: 2500 } : p,
      ),
    }
    const landMonument2 = gameReducer(nextVisitorState, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3], // -> 54
    })
    expect(landMonument2.events.some((e) => e.type === 'RENT_PAID' && e.tileId === 54 && e.amount === 300)).toBe(true)
    expect(landMonument2.state.players[0].cash).toBe(2200)
    expect(landMonument2.state.pendingSpecialAction?.buyoutPrice).toBe(450)

    // 5) Bot AI picks valid action during awaiting_special_action
    const botSpecialState: GameState = {
      ...base,
      currentPlayerIndex: 1,
      phase: 'awaiting_special_action',
      owners: { 4: 'p2' },
      pendingSpecialAction: {
        kind: 'festival_zone',
        playerId: 'p2',
        tileId: 33,
        nextPhaseAfter: 'awaiting_end_turn',
      },
    }
    const botAction = decideBotAction(botSpecialState)
    expect(botAction?.type).toBe('RESOLVE_SPECIAL_ACTION')
  })

  it('supports airport-to-airport teleport in 56-tile modes (mega_56 and jateng_56) when owning >= 2 airports, and leaves standard_40 unchanged', () => {
    const megaAirports = getBoardTiles(MEGA_CONFIG).filter((t) => t.type === 'railroad')
    expect(megaAirports.length).toBeGreaterThanOrEqual(2)
    const [ap1, ap2, ap3] = megaAirports

    // 1) Owning 2 airports in mega_56 -> landing on own airport prompts airport_teleport
    const baseMega = createInitialGameState(PLAYERS, { config: MEGA_CONFIG })
    const startMega: GameState = {
      ...baseMega,
      owners: { [ap1.id]: 'p1', [ap2.id]: 'p1', [ap3.id]: 'p2' },
      players: baseMega.players.map((p) =>
        p.id === 'p1' ? { ...p, position: ap1.id - 4 } : p,
      ),
    }
    const landOwnAp = gameReducer(startMega, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3], // non-doubles -> ap1.id
    })
    expect(landOwnAp.state.phase).toBe('awaiting_special_action')
    expect(landOwnAp.state.pendingSpecialAction?.kind).toBe('airport_teleport')
    expect(landOwnAp.state.pendingSpecialAction?.tileId).toBe(ap1.id)
    expect(landOwnAp.state.pendingSpecialAction?.nextPhaseAfter).toBe('awaiting_end_turn')

    // Reject invalid targets (same airport, opponent airport, non-railroad)
    const rejectSame = gameReducer(landOwnAp.state, {
      type: 'RESOLVE_SPECIAL_ACTION',
      playerId: 'p1',
      targetTileId: ap1.id,
    })
    expect(rejectSame.state.phase).toBe('awaiting_special_action')
    const rejectOpponent = gameReducer(landOwnAp.state, {
      type: 'RESOLVE_SPECIAL_ACTION',
      playerId: 'p1',
      targetTileId: ap3.id,
    })
    expect(rejectOpponent.state.phase).toBe('awaiting_special_action')

    // Accept teleport to ap2 -> moves directly, no infinite re-trigger, no GO bonus
    const cashBefore = landOwnAp.state.players[0].cash
    const teleported = gameReducer(landOwnAp.state, {
      type: 'RESOLVE_SPECIAL_ACTION',
      playerId: 'p1',
      targetTileId: ap2.id,
    })
    expect(teleported.state.phase).toBe('awaiting_end_turn')
    expect(teleported.state.pendingSpecialAction).toBeNull()
    expect(teleported.state.players[0].position).toBe(ap2.id)
    expect(teleported.state.players[0].cash).toBe(cashBefore)
    expect(
      teleported.events.some(
        (e) => e.type === 'TOKEN_MOVED' && e.from === ap1.id && e.to === ap2.id && !e.passedGo,
      ),
    ).toBe(true)
    expect(
      teleported.events.some(
        (e) => e.type === 'AIRPORT_TELEPORTED' && e.fromTileId === ap1.id && e.toTileId === ap2.id,
      ),
    ).toBe(true)

    // 2) Doubles roll preserves awaiting_roll after SKIP_SPECIAL_ACTION (stay at airport)
    const doublesStart: GameState = {
      ...baseMega,
      owners: { [ap1.id]: 'p1', [ap2.id]: 'p1' },
      players: baseMega.players.map((p) =>
        p.id === 'p1' ? { ...p, position: ap1.id - 4 } : p,
      ),
    }
    const landDoubles = gameReducer(doublesStart, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [2, 2],
    })
    expect(landDoubles.state.pendingSpecialAction?.nextPhaseAfter).toBe('awaiting_roll')
    const stayHere = gameReducer(landDoubles.state, {
      type: 'SKIP_SPECIAL_ACTION',
      playerId: 'p1',
    })
    expect(stayHere.state.phase).toBe('awaiting_roll')
    expect(stayHere.state.pendingSpecialAction).toBeNull()
    expect(stayHere.state.players[0].position).toBe(ap1.id)

    // 3) Owning only 1 airport does NOT trigger airport_teleport
    const singleApStart: GameState = {
      ...baseMega,
      owners: { [ap1.id]: 'p1' },
      players: baseMega.players.map((p) =>
        p.id === 'p1' ? { ...p, position: ap1.id - 4 } : p,
      ),
    }
    const landSingle = gameReducer(singleApStart, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })
    expect(landSingle.state.phase).toBe('awaiting_end_turn')
    expect(landSingle.state.pendingSpecialAction).toBeNull()

    // 4) standard_40 even with 2 owned airports does NOT trigger airport_teleport
    const stdAirports = getBoardTiles('standard_40').filter((t) => t.type === 'railroad')
    const baseStd = createInitialGameState(PLAYERS, {
      config: { ...MEGA_CONFIG, boardPreset: 'standard_40' },
    })
    const stdStart: GameState = {
      ...baseStd,
      owners: { [stdAirports[0].id]: 'p1', [stdAirports[1].id]: 'p1' },
      players: baseStd.players.map((p) =>
        p.id === 'p1' ? { ...p, position: stdAirports[0].id - 4 } : p,
      ),
    }
    const landStd = gameReducer(stdStart, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 3],
    })
    expect(landStd.state.phase).toBe('awaiting_end_turn')
    expect(landStd.state.pendingSpecialAction).toBeNull()

    // 5) jateng_56 also supports airport_teleport + Bot AI returns valid action
    const jatengConfig = { ...MEGA_CONFIG, boardPreset: 'jateng_56' as const }
    const jatengAirports = getBoardTiles(jatengConfig).filter((t) => t.type === 'railroad')
    const [j1, j2] = jatengAirports
    const baseJateng = createInitialGameState(PLAYERS, { config: jatengConfig })
    const startJateng: GameState = {
      ...baseJateng,
      currentPlayerIndex: 1,
      owners: { [j1.id]: 'p2', [j2.id]: 'p2' },
      players: baseJateng.players.map((p) =>
        p.id === 'p2' ? { ...p, position: j1.id - 3 } : p,
      ),
    }
    const landJateng = gameReducer(startJateng, {
      type: 'ROLL_DICE',
      playerId: 'p2',
      forcedDice: [1, 2],
    })
    expect(landJateng.state.phase).toBe('awaiting_special_action')
    expect(landJateng.state.pendingSpecialAction?.kind).toBe('airport_teleport')

    const botChoice = decideBotAction(landJateng.state)
    expect(
      botChoice?.type === 'SKIP_SPECIAL_ACTION' ||
        (botChoice?.type === 'RESOLVE_SPECIAL_ACTION' && botChoice.targetTileId === j2.id),
    ).toBe(true)
  })

  it('supports Duel Suit Batu-Gunting-Kertas with mutual agreement, draw cancellation, cash/property/building stakes, and config toggle', () => {
    const base = createInitialGameState(PLAYERS, {
      config: { ...CLASSIC_CONFIG, duelEnabled: true },
    })
    const readyState: GameState = {
      ...base,
      phase: 'awaiting_end_turn',
      owners: { 1: 'p1', 3: 'p2' },
      houses: { 1: 2, 3: 1 },
      players: base.players.map((p) => ({ ...p, position: 2, laps: 1 })),
    }

    // 1) Propose & Reject -> cancels cleanly without moving cash
    const proposed = gameReducer(readyState, {
      type: 'PROPOSE_DUEL',
      playerId: 'p1',
      targetId: 'p2',
      stake: { kind: 'cash', amount: 150 },
    })
    expect(proposed.state.pendingDuel?.status).toBe('proposed')
    const rejected = gameReducer(proposed.state, { type: 'REJECT_DUEL', playerId: 'p2' })
    expect(rejected.state.pendingDuel).toBeNull()
    expect(rejected.state.players[0].cash).toBe(STARTING_CASH)

    // 2) Draw -> cancels safely with zero cash change
    const drawState: GameState = { ...readyState, duelUsedThisTurn: false }
    const p2 = gameReducer(drawState, {
      type: 'PROPOSE_DUEL',
      playerId: 'p1',
      targetId: 'p2',
      stake: { kind: 'cash', amount: 100 },
    }).state
    const accDraw = gameReducer(p2, { type: 'ACCEPT_DUEL', playerId: 'p2' }).state
    expect(accDraw.pendingDuel?.status).toBe('choosing')
    const c1Draw = gameReducer(accDraw, { type: 'SUBMIT_DUEL_CHOICE', playerId: 'p1', choice: 'rock' }).state
    const resDraw = gameReducer(c1Draw, { type: 'SUBMIT_DUEL_CHOICE', playerId: 'p2', choice: 'rock' }).state
    expect(resDraw.pendingDuel?.status).toBe('resolved')
    expect(resDraw.pendingDuel?.isDraw).toBe(true)
    expect(resDraw.players[0].cash).toBe(STARTING_CASH)
    expect(resDraw.players[1].cash).toBe(STARTING_CASH)

    // 3) Win building stake -> steals 1 house level
    const bState = gameReducer(resDraw, { type: 'CLOSE_DUEL_RESULT', playerId: 'p1' }).state
    const bReset: GameState = { ...bState, duelUsedThisTurn: false }
    const bProp = gameReducer(bReset, {
      type: 'PROPOSE_DUEL',
      playerId: 'p1',
      targetId: 'p2',
      stake: { kind: 'building', challengerTileId: 1, targetTileId: 3 },
    }).state
    const bAcc = gameReducer(bProp, { type: 'ACCEPT_DUEL', playerId: 'p2' }).state
    const bC1 = gameReducer(bAcc, { type: 'SUBMIT_DUEL_CHOICE', playerId: 'p1', choice: 'scissors' }).state
    const bRes = gameReducer(bC1, { type: 'SUBMIT_DUEL_CHOICE', playerId: 'p2', choice: 'paper' }).state
    expect(bRes.pendingDuel?.winnerId).toBe('p1')
    expect(bRes.houses[1]).toBe(3)
    expect(bRes.houses[3]).toBe(0)

    // 4) Disabled when duelEnabled: false
    const disabledState: GameState = {
      ...readyState,
      config: { ...readyState.config, duelEnabled: false },
    }
    const blocked = gameReducer(disabledState, {
      type: 'PROPOSE_DUEL',
      playerId: 'p1',
      targetId: 'p2',
      stake: { kind: 'cash', amount: 100 },
    })
    expect(blocked.state.pendingDuel).toBeNull()
  })

  it('executes Hacker/Cybersecurity skills (overclock, packet_sniffer, skill_spoof, packet_split)', () => {
    const base = createInitialGameState(PLAYERS, {
      config: { ...CLASSIC_CONFIG, skillsEnabled: true },
    })

    // 1) Overclock: double roll reduces activeSkillCooldown by extra 1
    const overclockState: GameState = {
      ...base,
      phase: 'awaiting_roll',
      players: base.players.map((p, i) =>
        i === 0 ? { ...p, passiveSkill: 'overclock', activeSkill: 'instant_cash', activeSkillCooldown: 3, laps: 1 } : p,
      ),
    }
    const ocRes = gameReducer(overclockState, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [2, 2],
    })
    expect(ocRes.state.players[0].activeSkillCooldown).toBe(2)

    // 2) Packet Split: activate, roll [2, 5], choose 2 steps instead of 7
    const splitState: GameState = {
      ...base,
      phase: 'awaiting_roll',
      players: base.players.map((p, i) =>
        i === 0 ? { ...p, activeSkill: 'packet_split', activeSkillCooldown: 0, laps: 1, position: 0 } : p,
      ),
    }
    const splitAct = gameReducer(splitState, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' })
    expect(splitAct.state.players[0].packetSplitActive).toBe(true)
    const splitRoll = gameReducer(splitAct.state, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [2, 5],
    })
    expect(splitRoll.state.phase).toBe('awaiting_card_target')
    expect(splitRoll.state.pendingCardAction?.kind).toBe('packet_split')
    const splitMove = gameReducer(splitRoll.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      targetRollTotal: 2,
    })
    expect(splitMove.state.players[0].position).toBe(2)

    // 3) Spoofing Skill: clone p2's instant_cash
    const spoofState: GameState = {
      ...base,
      phase: 'awaiting_roll',
      players: base.players.map((p, i) =>
        i === 0
          ? { ...p, activeSkill: 'skill_spoof', activeSkillCooldown: 0, laps: 1 }
          : { ...p, activeSkill: 'instant_cash', laps: 1 },
      ),
    }
    const spoofAct = gameReducer(spoofState, { type: 'ACTIVATE_ACTIVE_SKILL', playerId: 'p1' })
    expect(spoofAct.state.pendingCardAction?.kind).toBe('skill_spoof')
    const spoofDone = gameReducer(spoofAct.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      targetPlayerId: 'p2',
    })
    expect(spoofDone.state.players[0].cash).toBeGreaterThan(STARTING_CASH)
    expect(spoofDone.state.players[0].activeSkillCooldown).toBe(5)

    // 4) Packet Sniffer: landing on Community Chest (#2) peeks 2 cards and lets player pick 1
    const sniffState: GameState = {
      ...base,
      phase: 'awaiting_roll',
      players: base.players.map((p, i) =>
        i === 0 ? { ...p, passiveSkill: 'packet_sniffer', laps: 1, position: 0 } : p,
      ),
    }
    const sniffRoll = gameReducer(sniffState, {
      type: 'ROLL_DICE',
      playerId: 'p1',
      forcedDice: [1, 1],
    })
    expect(sniffRoll.state.phase).toBe('awaiting_card_target')
    expect(sniffRoll.state.pendingCardAction?.kind).toBe('packet_sniffer')
    expect(sniffRoll.state.pendingCardAction?.sniffRevealed).toBe(false)
    expect(sniffRoll.state.pendingCardAction?.sniffCardIndices).toHaveLength(2)

    // Skip saves uses (stays 0) and draws 1 card directly
    const sniffSkip = gameReducer(sniffRoll.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      choiceOption: 'sniff_skip',
    })
    expect(sniffSkip.state.players[0].packetSnifferUsesUsed ?? 0).toBe(0)
    expect(sniffSkip.state.pendingCardAction).toBeNull()

    // Reveal consumes 1 of 10 uses
    const sniffReveal = gameReducer(sniffRoll.state, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: 'p1',
      choiceOption: 'sniff_reveal',
    })
    expect(sniffReveal.state.pendingCardAction?.sniffRevealed).toBe(true)
    expect(sniffReveal.state.players[0].packetSnifferUsesUsed).toBe(1)

    // At 10/10 uses exhausted, landing on Community Chest draws directly without packet_sniffer
    const exhaustedRoll = gameReducer(
      {
        ...sniffState,
        players: sniffState.players.map((p, i) =>
          i === 0 ? { ...p, packetSnifferUsesUsed: 10 } : p,
        ),
      },
      { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 1] },
    )
    expect(exhaustedRoll.state.pendingCardAction).toBeNull()
  })

  it('supports symmetrical property_and_cash combo duel stakes when either challenger or target wins', () => {
    const base = createInitialGameState(PLAYERS, {
      config: { ...CLASSIC_CONFIG, duelEnabled: true },
    })
    const ready: GameState = {
      ...base,
      phase: 'awaiting_end_turn',
      owners: { 1: 'p1', 3: 'p2' },
      players: base.players.map((p) => ({ ...p, position: 2, laps: 1 })),
    }

    // Case A: Target (p2) wins -> Challenger (p1) loses tile 1 AND $150 to p2!
    const propA = gameReducer(ready, {
      type: 'PROPOSE_DUEL',
      playerId: 'p1',
      targetId: 'p2',
      stake: {
        kind: 'property_and_cash',
        challengerTileId: 1,
        challengerCash: 150,
        targetTileId: 3,
        targetCash: 100,
      },
    }).state
    const accA = gameReducer(propA, { type: 'ACCEPT_DUEL', playerId: 'p2' }).state
    const c1A = gameReducer(accA, { type: 'SUBMIT_DUEL_CHOICE', playerId: 'p1', choice: 'rock' }).state
    const resA = gameReducer(c1A, { type: 'SUBMIT_DUEL_CHOICE', playerId: 'p2', choice: 'paper' }).state
    expect(resA.pendingDuel?.winnerId).toBe('p2')
    expect(resA.owners[1]).toBe('p2')
    expect(resA.owners[3]).toBe('p2')
    expect(resA.players[0].cash).toBe(STARTING_CASH - 150)
    expect(resA.players[1].cash).toBe(STARTING_CASH + 150)

    // Case B: Challenger (p1) wins -> Target (p2) loses tile 3 AND $100 to p1!
    const propB = gameReducer(ready, {
      type: 'PROPOSE_DUEL',
      playerId: 'p1',
      targetId: 'p2',
      stake: {
        kind: 'property_and_cash',
        challengerTileId: 1,
        challengerCash: 150,
        targetTileId: 3,
        targetCash: 100,
      },
    }).state
    const accB = gameReducer(propB, { type: 'ACCEPT_DUEL', playerId: 'p2' }).state
    const c1B = gameReducer(accB, { type: 'SUBMIT_DUEL_CHOICE', playerId: 'p1', choice: 'scissors' }).state
    const resB = gameReducer(c1B, { type: 'SUBMIT_DUEL_CHOICE', playerId: 'p2', choice: 'paper' }).state
    expect(resB.pendingDuel?.winnerId).toBe('p1')
    expect(resB.owners[3]).toBe('p1')
    expect(resB.owners[1]).toBe('p1')
    expect(resB.players[0].cash).toBe(STARTING_CASH + 100)
    expect(resB.players[1].cash).toBe(STARTING_CASH - 100)
  })

  it('supports dynamic non-repeating coding challenges for Jail Hack, Bug Bounty card, and Speed Coding Duel', () => {
    const baseOff = createInitialGameState(PLAYERS, {
      config: { ...CLASSIC_CONFIG, duelEnabled: true },
    })
    expect(baseOff.config.codingEnabled).toBe(false)
    const blockedHack = gameReducer(
      {
        ...baseOff,
        phase: 'awaiting_roll',
        players: baseOff.players.map((p, i) => (i === 0 ? { ...p, inJail: true, jailTurns: 1 } : p)),
      },
      { type: 'START_JAIL_HACK', playerId: 'p1' },
    ).state
    expect(blockedHack.pendingCodingChallenge).toBeNull()

    const base = createInitialGameState(PLAYERS, {
      config: { ...CLASSIC_CONFIG, duelEnabled: true, codingEnabled: true },
    })

    // 1) Jail Hack: correct answer frees player immediately and records used pattern
    const jailedState: GameState = {
      ...base,
      phase: 'awaiting_roll',
      players: base.players.map((p, i) => (i === 0 ? { ...p, inJail: true, jailTurns: 1 } : p)),
    }
    const hackStart = gameReducer(jailedState, { type: 'START_JAIL_HACK', playerId: 'p1' }).state
    expect(hackStart.pendingCodingChallenge?.kind).toBe('jail_hack')
    const firstPattern = hackStart.pendingCodingChallenge!.challenge.patternId
    expect(hackStart.usedCodingPatterns).toContain(firstPattern)

    const hackWin = gameReducer(hackStart, {
      type: 'SUBMIT_CODING_ANSWER',
      playerId: 'p1',
      optionIndex: hackStart.pendingCodingChallenge!.challenge.correctIndex,
    }).state
    expect(hackWin.pendingCodingChallenge).toBeNull()
    expect(hackWin.players[0].inJail).toBe(false)

    // 2) Speed Coding Duel: uses a DIFFERENT pattern (never repeats!), first correct answer wins cash stake
    const duelReady: GameState = {
      ...hackWin,
      phase: 'awaiting_end_turn',
      players: hackWin.players.map((p) => ({ ...p, position: 5, laps: 1, inJail: false })),
    }
    const prop = gameReducer(duelReady, {
      type: 'PROPOSE_DUEL',
      playerId: 'p1',
      targetId: 'p2',
      stake: { kind: 'cash', amount: 150 },
      mode: 'coding',
    }).state
    const acc = gameReducer(prop, { type: 'ACCEPT_DUEL', playerId: 'p2' }).state
    expect(acc.pendingDuel?.mode).toBe('coding')
    expect(acc.pendingDuel?.codingChallenge).toBeTruthy()
    expect(acc.pendingDuel?.codingChallenge?.patternId).not.toBe(firstPattern)

    // p2 answers correctly first -> p2 wins $150 from p1!
    const winCoding = gameReducer(acc, {
      type: 'SUBMIT_DUEL_CODING_ANSWER',
      playerId: 'p2',
      optionIndex: acc.pendingDuel!.codingChallenge!.correctIndex,
    }).state
    expect(winCoding.pendingDuel?.winnerId).toBe('p2')
    expect(winCoding.players[0].cash).toBe(STARTING_CASH - 150)
    expect(winCoding.players[1].cash).toBe(STARTING_CASH + 150)
  })
})
