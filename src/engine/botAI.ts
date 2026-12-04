import { BOARD_TILES, getTileById, isOwnableTile } from './boardData'
import {
  AUCTION_MIN_STEP,
  calculateMaxLiquidationCash,
  canBuildHouse,
  canMortgageProperty,
  canSellHouse,
  canUnmortgageProperty,
  ownsFullColorGroup,
} from './reducer'
import type { AmnestyOffer, GameAction, GameState, TradeOffer } from './types'

const SAFETY_CASH_RESERVE = 120
const BUILD_CASH_RESERVE = 160
const UNMORTGAGE_CASH_RESERVE = 260

function estimateTileStrategicValue(
  state: GameState,
  tileId: number,
  forPlayerId: string,
): number {
  const tile = getTileById(tileId)
  const basePrice = tile.price ?? 100
  if (state.mortgaged[tileId]) return Math.round(basePrice * 0.55)

  if (tile.group) {
    const groupTiles = BOARD_TILES.filter((t) => t.group === tile.group)
    const ownedByTarget = groupTiles.filter(
      (t) => t.id !== tileId && state.owners[t.id] === forPlayerId,
    ).length
    if (ownedByTarget === groupTiles.length - 1) {
      return Math.round(basePrice * 1.9)
    }
    if (ownedByTarget > 0) {
      return Math.round(basePrice * 1.3)
    }
  }

  return basePrice
}

function shouldBotAcceptTrade(state: GameState, trade: TradeOffer): boolean {
  const botId = trade.toPlayerId
  const giverId = trade.fromPlayerId

  let receivedValue = trade.offerCash + trade.offerJailCards * 50
  for (const tid of trade.offerTileIds) {
    receivedValue += estimateTileStrategicValue(state, tid, botId)
  }

  let givenValue = trade.requestCash + trade.requestJailCards * 50
  for (const tid of trade.requestTileIds) {
    let val = estimateTileStrategicValue(state, tid, botId)
    const tile = getTileById(tid)
    // Extra penalty if giving this property completes an opponent's monopoly
    if (tile.group) {
      const groupTiles = BOARD_TILES.filter((t) => t.group === tile.group)
      const oppOwned = groupTiles.filter(
        (t) => t.id !== tid && state.owners[t.id] === giverId,
      ).length
      if (oppOwned === groupTiles.length - 1) {
        val = Math.round(val * 1.65)
      }
    }
    givenValue += val
  }

  return receivedValue >= givenValue * 0.95 && receivedValue > 0
}

function estimateAmnestyOfferValue(state: GameState, amnesty: AmnestyOffer): number {
  let total = amnesty.offerCash
  for (const tid of amnesty.offerTileIds) {
    const tile = getTileById(tid)
    const houseLvl = state.houses[tid] ?? 0
    const buildingValue =
      tile.type === 'property' && houseLvl > 0
        ? Math.round(houseLvl * (tile.houseCost ?? 100) * 0.8)
        : 0
    total += estimateTileStrategicValue(state, tid, amnesty.creditorId) + buildingValue
  }
  return total
}

function shouldBotAcceptAmnesty(state: GameState, amnesty: AmnestyOffer, botId: string): boolean {
  const offerValue = estimateAmnestyOfferValue(state, amnesty)
  if (amnesty.creditorId === botId) {
    return offerValue >= amnesty.debtAmount * 0.78 && offerValue > 0
  }
  // Bot is the debtor receiving a counter-offer: accept if it avoids bankruptcy or is reasonable
  const maxLiquid = calculateMaxLiquidationCash(state, botId)
  if (maxLiquid < amnesty.debtAmount) {
    return true
  }
  return offerValue <= amnesty.debtAmount * 1.25
}

export function decideBotAction(state: GameState): GameAction | null {
  if (state.phase === 'game_over') return null

  // 1. Evaluate incoming Trade proposal addressed to a Bot
  if (state.pendingTrade) {
    const recipient = state.players.find((p) => p.id === state.pendingTrade!.toPlayerId)
    if (!recipient || !recipient.isBot || recipient.bankrupt) return null
    return shouldBotAcceptTrade(state, state.pendingTrade)
      ? { type: 'ACCEPT_TRADE', playerId: recipient.id }
      : { type: 'REJECT_TRADE', playerId: recipient.id }
  }

  // 1b. Evaluate incoming Amnesty proposal addressed to a Bot
  if (state.pendingAmnesty) {
    const responder = state.players.find((p) => p.id === state.pendingAmnesty!.responderId)
    if (!responder || !responder.isBot || responder.bankrupt) return null
    return shouldBotAcceptAmnesty(state, state.pendingAmnesty, responder.id)
      ? { type: 'ACCEPT_AMNESTY', playerId: responder.id }
      : { type: 'REJECT_AMNESTY', playerId: responder.id }
  }

  // 2. Participate in active Auction turn if current bidder is a Bot
  if (state.phase === 'awaiting_auction' && state.auction) {
    const bidder = state.players[state.auction.currentBidderIndex]
    if (!bidder || !bidder.isBot || bidder.bankrupt) return null

    const minBid = state.auction.highestBidderId
      ? state.auction.highestBid + AUCTION_MIN_STEP
      : AUCTION_MIN_STEP
    const tile = getTileById(state.auction.tileId)
    const basePrice = tile.price ?? 100
    const completesGroup =
      tile.group !== undefined &&
      BOARD_TILES.filter((t) => t.group === tile.group && t.id !== tile.id).every(
        (t) => state.owners[t.id] === bidder.id,
      )
    const maxWilling = completesGroup
      ? Math.round(basePrice * 1.45)
      : Math.round(basePrice * 1.05)
    const reserve = completesGroup ? 60 : SAFETY_CASH_RESERVE

    if (minBid <= maxWilling && bidder.cash - minBid >= reserve) {
      return { type: 'PLACE_BID', playerId: bidder.id, amount: minBid }
    }
    return { type: 'PASS_AUCTION', playerId: bidder.id }
  }

  const currentPlayer = state.players[state.currentPlayerIndex]
  if (!currentPlayer || !currentPlayer.isBot || currentPlayer.bankrupt) {
    return null
  }

  // 3. Pre-roll Jail decisions or Roll Dice (including opening order roll)
  if (state.phase === 'determining_order') {
    return { type: 'ROLL_DICE', playerId: currentPlayer.id }
  }

  if (state.phase === 'awaiting_roll') {
    if (currentPlayer.inJail) {
      if (currentPlayer.jailCards > 0) {
        return { type: 'USE_JAIL_CARD', playerId: currentPlayer.id }
      }
      const bailCost = state.config.jailBailCost
      if (currentPlayer.cash >= bailCost + 200) {
        return { type: 'PAY_JAIL_BAIL', playerId: currentPlayer.id }
      }
    }
    return { type: 'ROLL_DICE', playerId: currentPlayer.id }
  }

  // 4. Unowned tile Buy vs Skip (which opens Auction)
  if (state.phase === 'awaiting_decision' && state.pendingPropertyTileId !== null) {
    const tileId = state.pendingPropertyTileId
    const tile = getTileById(tileId)
    const price = tile.price ?? 0

    if (currentPlayer.cash < price) {
      return { type: 'SKIP_PROPERTY', playerId: currentPlayer.id, tileId }
    }

    const ownedCount = Object.values(state.owners).filter(
      (ownerId) => ownerId === currentPlayer.id,
    ).length

    const completesGroup =
      tile.group !== undefined &&
      BOARD_TILES.filter((t) => t.group === tile.group && t.id !== tile.id).every(
        (t) => state.owners[t.id] === currentPlayer.id,
      )

    const keepsHealthyReserve = currentPlayer.cash - price >= SAFETY_CASH_RESERVE
    const earlyGameExpansion = ownedCount < 3 && currentPlayer.cash >= price

    if (completesGroup || keepsHealthyReserve || earlyGameExpansion) {
      return { type: 'BUY_PROPERTY', playerId: currentPlayer.id, tileId }
    }

    return { type: 'SKIP_PROPERTY', playerId: currentPlayer.id, tileId }
  }

  // 4b. Free Parking decision: take center pot OR teleport to strategic tile
  if (state.phase === 'awaiting_free_parking') {
    let bestTileId: number | null = null
    let bestScore = -1

    for (const tile of BOARD_TILES) {
      if (tile.id === currentPlayer.position || tile.type === 'go_to_jail') continue
      if (isOwnableTile(tile) && !state.owners[tile.id] && currentPlayer.cash >= (tile.price ?? 0)) {
        const completesGroup =
          tile.group !== undefined &&
          BOARD_TILES.filter((t) => t.group === tile.group && t.id !== tile.id).every(
            (t) => state.owners[t.id] === currentPlayer.id,
          )
        const val = estimateTileStrategicValue(state, tile.id, currentPlayer.id) + (completesGroup ? 400 : 0)
        if (val > bestScore) {
          bestScore = val
          bestTileId = tile.id
        }
      }
    }

    if (state.freeParkingPot >= 120 && (!bestTileId || bestScore < state.freeParkingPot * 2)) {
      return { type: 'FREE_PARKING_TAKE_POT', playerId: currentPlayer.id }
    }
    if (bestTileId !== null) {
      return { type: 'FREE_PARKING_TELEPORT', playerId: currentPlayer.id, targetTileId: bestTileId }
    }
    if (state.freeParkingPot > 0) {
      return { type: 'FREE_PARKING_TAKE_POT', playerId: currentPlayer.id }
    }
    return { type: 'FREE_PARKING_TELEPORT', playerId: currentPlayer.id, targetTileId: 0 }
  }

  // 4b-pre. Reveal drawn card -> apply its effect immediately for Bot
  if (
    state.phase === 'awaiting_card_reveal' &&
    state.pendingDrawnCard?.playerId === currentPlayer.id
  ) {
    return { type: 'APPLY_DRAWN_CARD', playerId: currentPlayer.id }
  }

  // 4b-bis. Rent decision: use Angel Card for expensive or unaffordable rent
  if (state.phase === 'awaiting_rent_decision' && state.pendingRent?.playerId === currentPlayer.id) {
    if (
      currentPlayer.angelCards > 0 &&
      (state.pendingRent.amount >= 80 || currentPlayer.cash < state.pendingRent.amount)
    ) {
      return { type: 'USE_ANGEL_CARD', playerId: currentPlayer.id }
    }
    return { type: 'PAY_NORMAL_RENT', playerId: currentPlayer.id }
  }

  // 4b-ter. Special comeback card target selection
  if (
    state.phase === 'awaiting_card_target' &&
    state.pendingCardAction?.playerId === currentPlayer.id
  ) {
    const kind = state.pendingCardAction.kind
    if (kind === 'forced_takeover') {
      let bestTileId: number | null = null
      let bestScore = -1
      for (const [tidStr, ownerId] of Object.entries(state.owners)) {
        const tid = Number(tidStr)
        const owner = state.players.find((p) => p.id === ownerId)
        if (!owner || owner.bankrupt || owner.id === currentPlayer.id) continue
        if ((state.houses[tid] ?? 0) >= 5) continue
        const score =
          estimateTileStrategicValue(state, tid, currentPlayer.id) +
          (state.houses[tid] ?? 0) * 120
        if (score > bestScore) {
          bestScore = score
          bestTileId = tid
        }
      }
      if (bestTileId !== null) {
        return {
          type: 'RESOLVE_CARD_TARGET',
          playerId: currentPlayer.id,
          targetTileId: bestTileId,
        }
      }
      return { type: 'SKIP_CARD_ACTION', playerId: currentPlayer.id }
    }

    if (kind === 'swap_property') {
      let bestGain = 0
      let bestPair: { sourceTileId: number; targetTileId: number } | null = null
      const myTiles = Object.entries(state.owners)
        .filter(
          ([tidStr, owner]) =>
            owner === currentPlayer.id && (state.houses[Number(tidStr)] ?? 0) < 5,
        )
        .map(([tidStr]) => Number(tidStr))
      const oppTiles = Object.entries(state.owners)
        .filter(([tidStr, owner]) => {
          const opp = state.players.find((p) => p.id === owner)
          return (
            Boolean(opp && !opp.bankrupt && opp.id !== currentPlayer.id) &&
            (state.houses[Number(tidStr)] ?? 0) < 5
          )
        })
        .map(([tidStr]) => Number(tidStr))

      for (const src of myTiles) {
        const srcTile = getTileById(src)
        const srcOwnGroup = srcTile.group
          ? ownsFullColorGroup(state.owners, currentPlayer.id, srcTile.group)
          : false
        const srcVal =
          estimateTileStrategicValue(state, src, currentPlayer.id) + (srcOwnGroup ? 300 : 0)
        for (const dst of oppTiles) {
          const dstVal = estimateTileStrategicValue(state, dst, currentPlayer.id)
          const gain = dstVal - srcVal
          if (gain > bestGain) {
            bestGain = gain
            bestPair = { sourceTileId: src, targetTileId: dst }
          }
        }
      }
      if (bestPair) {
        return {
          type: 'RESOLVE_CARD_TARGET',
          playerId: currentPlayer.id,
          sourceTileId: bestPair.sourceTileId,
          targetTileId: bestPair.targetTileId,
        }
      }
      return { type: 'SKIP_CARD_ACTION', playerId: currentPlayer.id }
    }

    if (kind === 'free_upgrade') {
      let bestTileId: number | null = null
      let bestScore = -1
      for (const tile of BOARD_TILES) {
        if (
          state.owners[tile.id] === currentPlayer.id &&
          tile.type === 'property' &&
          !state.mortgaged[tile.id] &&
          (state.houses[tile.id] ?? 0) < 5
        ) {
          const score = (tile.baseRent ?? 10) * 10 + (state.houses[tile.id] ?? 0) * 50
          if (score > bestScore) {
            bestScore = score
            bestTileId = tile.id
          }
        }
      }
      if (bestTileId !== null) {
        return {
          type: 'RESOLVE_CARD_TARGET',
          playerId: currentPlayer.id,
          targetTileId: bestTileId,
        }
      }
      return { type: 'SKIP_CARD_ACTION', playerId: currentPlayer.id }
    }

    if (kind === 'swap_position') {
      const candidates = state.players.filter(
        (p) => !p.bankrupt && p.id !== currentPlayer.id && !p.inJail,
      )
      if (candidates.length > 0) {
        const richest = [...candidates].sort((a, b) => b.cash - a.cash)[0]
        return {
          type: 'RESOLVE_CARD_TARGET',
          playerId: currentPlayer.id,
          targetPlayerId: richest.id,
        }
      }
      return { type: 'SKIP_CARD_ACTION', playerId: currentPlayer.id }
    }

    if (kind === 'force_mortgage') {
      let bestTileId: number | null = null
      let bestScore = -1
      for (const [tidStr, ownerId] of Object.entries(state.owners)) {
        const tid = Number(tidStr)
        const owner = state.players.find((p) => p.id === ownerId)
        if (!owner || owner.bankrupt || owner.id === currentPlayer.id || state.mortgaged[tid]) {
          continue
        }
        const t = getTileById(tid)
        const hasBuildings = t.group
          ? BOARD_TILES.some((gt) => gt.group === t.group && (state.houses[gt.id] ?? 0) > 0)
          : (state.houses[tid] ?? 0) > 0
        if (hasBuildings) continue
        const score = estimateTileStrategicValue(state, tid, owner.id)
        if (score > bestScore) {
          bestScore = score
          bestTileId = tid
        }
      }
      if (bestTileId !== null) {
        return {
          type: 'RESOLVE_CARD_TARGET',
          playerId: currentPlayer.id,
          targetTileId: bestTileId,
        }
      }
      return { type: 'SKIP_CARD_ACTION', playerId: currentPlayer.id }
    }
  }

  // 4c. Debt settlement: pay if able, liquidate isolated -> housed properties, else declare bankrupt
  if (state.phase === 'awaiting_debt_settlement' && state.pendingDebt?.playerId === currentPlayer.id) {
    if (currentPlayer.cash >= state.pendingDebt.amount) {
      return { type: 'PAY_DEBT', playerId: currentPlayer.id }
    }

    const maxRaiseable = calculateMaxLiquidationCash(state, currentPlayer.id)
    if (maxRaiseable >= state.pendingDebt.amount) {
      // Prefer mortgaging isolated / non-complete properties first
      for (const tile of BOARD_TILES) {
        if (state.owners[tile.id] === currentPlayer.id) {
          const isComplete = tile.group
            ? ownsFullColorGroup(state.owners, currentPlayer.id, tile.group)
            : false
          if (!isComplete) {
            const check = canMortgageProperty(state, currentPlayer.id, tile.id)
            if (check.ok) {
              return { type: 'MORTGAGE_PROPERTY', playerId: currentPlayer.id, tileId: tile.id }
            }
          }
        }
      }

      // Next sell buildings from lowest-tier properties first
      for (const tile of BOARD_TILES) {
        if (state.owners[tile.id] === currentPlayer.id && tile.type === 'property') {
          const check = canSellHouse(state, currentPlayer.id, tile.id)
          if (check.ok) {
            return { type: 'SELL_HOUSE', playerId: currentPlayer.id, tileId: tile.id }
          }
        }
      }

      // Finally mortgage any remaining properties
      for (const tile of BOARD_TILES) {
        if (state.owners[tile.id] === currentPlayer.id) {
          const check = canMortgageProperty(state, currentPlayer.id, tile.id)
          if (check.ok) {
            return { type: 'MORTGAGE_PROPERTY', playerId: currentPlayer.id, tileId: tile.id }
          }
        }
      }
    }

    return { type: 'DECLARE_BANKRUPT', playerId: currentPlayer.id }
  }

  // 5. End-turn management: Unmortgage -> Build Houses/Hotels -> Emergency Mortgage -> End Turn
  if (state.phase === 'awaiting_end_turn') {
    // 5a. Unmortgage properties when flush with cash
    for (const tile of BOARD_TILES) {
      if (state.owners[tile.id] === currentPlayer.id && state.mortgaged[tile.id]) {
        const check = canUnmortgageProperty(state, currentPlayer.id, tile.id)
        if (check.ok && currentPlayer.cash - check.cost >= UNMORTGAGE_CASH_RESERVE) {
          return { type: 'UNMORTGAGE_PROPERTY', playerId: currentPlayer.id, tileId: tile.id }
        }
      }
    }

    // 5b. Build houses/hotels evenly on complete color groups while keeping reserve
    for (const tile of BOARD_TILES) {
      if (state.owners[tile.id] === currentPlayer.id && tile.type === 'property') {
        const check = canBuildHouse(state, currentPlayer.id, tile.id)
        if (check.ok && currentPlayer.cash - check.cost >= BUILD_CASH_RESERVE) {
          return { type: 'BUILD_HOUSE', playerId: currentPlayer.id, tileId: tile.id }
        }
      }
    }

    // 5c. Emergency liquidity: mortgage isolated properties if dangerously low on cash
    if (currentPlayer.cash < 80) {
      for (const tile of BOARD_TILES) {
        if (state.owners[tile.id] === currentPlayer.id) {
          const isComplete = tile.group
            ? ownsFullColorGroup(state.owners, currentPlayer.id, tile.group)
            : false
          if (!isComplete) {
            const check = canMortgageProperty(state, currentPlayer.id, tile.id)
            if (check.ok) {
              return { type: 'MORTGAGE_PROPERTY', playerId: currentPlayer.id, tileId: tile.id }
            }
          }
        }
      }
    }

    return { type: 'END_TURN', playerId: currentPlayer.id }
  }

  return null
}
