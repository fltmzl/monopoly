import {
  getBoardTiles,
  getCornerTileIds,
  getTileById,
  getTileSideIndex,
  isOwnableTile,
  isTileLockedByCountryBuyFirst,
} from './boardData'
import { CHANCE_CARDS, COMMUNITY_CHEST_CARDS } from './cards'
import { ACTIVE_SKILLS, PASSIVE_SKILLS } from './skills'
import {
  AUCTION_MIN_STEP,
  calculateMaxLiquidationCash,
  calculateTileRent,
  canBuildHouse,
  canFreeUpgradeTile,
  canMortgageProperty,
  canSellHouse,
  canSellInvestmentShare,
  canUnmortgageProperty,
  computeComplexValuation,
  computeInvestorPurchaseCost,
  computeInvestorSellRefund,
  computeMaxAffordableInvestPercent,
  getComplexInvestment,
  getEffectiveJailBailCost,
  getEffectivePropertyBuyPrice,
  getInvestorPremiumRate,
  getPickpocketTargets,
  isTeammate,
  isTileProtectedByInvestor,
  ownsFullColorGroup,
  teamOwnsFullColorGroup,
} from './reducer'
import type {
  AmnestyOffer,
  ColorGroup,
  GameAction,
  GameState,
  HiddenTrapKind,
  TradeOffer,
} from './types'

const SAFETY_CASH_RESERVE = 120
const BUILD_CASH_RESERVE = 160
const UNMORTGAGE_CASH_RESERVE = 260

function estimateTileStrategicValue(
  state: GameState,
  tileId: number,
  forPlayerId: string,
  extraHeldTileIds: readonly number[] = [],
): number {
  const tiles = getBoardTiles(state.config)
  const tile = getTileById(tileId, state.config)
  const basePrice = tile.price ?? 100
  if (state.mortgaged[tileId]) return Math.round(basePrice * 0.55)

  let val = basePrice
  if (tile.group) {
    const groupTiles = tiles.filter((t) => t.group === tile.group)
    const extraSet = new Set(extraHeldTileIds)
    const ownedByTarget = groupTiles.filter(
      (t) => t.id !== tileId && (state.owners[t.id] === forPlayerId || extraSet.has(t.id)),
    ).length
    if (ownedByTarget === groupTiles.length - 1) {
      val = Math.round(basePrice * 2.1)
    } else if (ownedByTarget > 0) {
      val = Math.round(basePrice * 1.4)
    }
  }

  if (state.config.countryBuyFirst && tile.isCountryHub) {
    val = Math.round(val * 1.25)
  }

  return val
}

function seededTradeRoll(turnNumber: number, trade: TradeOffer): number {
  const key = `${turnNumber}:${trade.fromPlayerId}:${trade.toPlayerId}:${trade.offerCash}:${trade.requestCash}:${trade.offerJailCards}:${trade.requestJailCards}:${[...trade.offerTileIds].sort((a, b) => a - b).join(',')}:${[...trade.requestTileIds].sort((a, b) => a - b).join(',')}:${[...(trade.offerInvestorGroups ?? [])].sort().join(',')}:${[...(trade.requestInvestorGroups ?? [])].sort().join(',')}`
  let hash = 2166136261
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return ((hash >>> 0) % 10000) / 10000
}

export function computeBotTradeAcceptChance(state: GameState, trade: TradeOffer): number {
  const botId = trade.toPlayerId
  const giverId = trade.fromPlayerId
  const botPlayer = state.players.find((p) => p.id === botId)

  if (isTeammate(state, botId, giverId)) {
    const botCashAfter = (botPlayer?.cash ?? 0) - trade.requestCash + trade.offerCash
    if (botCashAfter < 60 && trade.requestCash > 0) return 0
    if (
      state.phase === 'awaiting_debt_settlement' &&
      state.pendingDebt?.playerId === giverId &&
      trade.requestCash > 0
    ) {
      return 1
    }
    return 1
  }

  const tiles = getBoardTiles(state.config)
  let receivedValue = trade.offerCash + trade.offerJailCards * 65
  let botGainsMonopoly = false
  for (const tid of trade.offerTileIds) {
    const tile = getTileById(tid, state.config)
    const houseLvl = state.houses[tid] ?? 0
    const buildingValue =
      (tile.type === 'property' || tile.type === 'commercial_hub') && houseLvl > 0
        ? Math.round(houseLvl * (tile.houseCost ?? 100) * (houseLvl >= 5 ? 1.15 : 1.0))
        : 0
    if (tile.group) {
      const groupTiles = tiles.filter((t) => t.group === tile.group)
      const offerSet = new Set(trade.offerTileIds)
      const afterOwned = groupTiles.filter(
        (t) => state.owners[t.id] === botId || offerSet.has(t.id),
      ).length
      if (afterOwned === groupTiles.length) botGainsMonopoly = true
    }
    receivedValue += estimateTileStrategicValue(state, tid, botId, trade.offerTileIds) + buildingValue
  }

  for (const grp of trade.offerInvestorGroups ?? []) {
    const inv = getComplexInvestment(state, grp)
    if (inv) {
      const val = computeComplexValuation(state, grp)
      const refund = computeInvestorSellRefund(val, inv.sharePercent)
      receivedValue += Math.round(refund * 1.15)
    }
  }

  let givenValue = trade.requestCash + trade.requestJailCards * 65
  let handsOverMonopoly = false
  const reqSet = new Set(trade.requestTileIds)

  for (const tid of trade.requestTileIds) {
    let val = estimateTileStrategicValue(state, tid, botId)
    const tile = getTileById(tid, state.config)
    const houseLvl = state.houses[tid] ?? 0
    const buildingValue =
      (tile.type === 'property' || tile.type === 'commercial_hub') && houseLvl > 0
        ? Math.round(houseLvl * (tile.houseCost ?? 100) * (houseLvl >= 5 ? 1.15 : 1.0))
        : 0
    // Penalize giving away tiles that complete or hand over an opponent's full complex (single or bundle)
    if (tile.group) {
      const groupTiles = tiles.filter((t) => t.group === tile.group)
      const oppAfterOwned = groupTiles.filter(
        (t) => state.owners[t.id] === giverId || reqSet.has(t.id),
      ).length
      if (oppAfterOwned === groupTiles.length) {
        handsOverMonopoly = true
        val = Math.round(val * 1.75)
      } else if (oppAfterOwned === groupTiles.length - 1) {
        val = Math.round(val * 1.3)
      }
    }
    givenValue += val + buildingValue
  }
  for (const grp of trade.requestInvestorGroups ?? []) {
    const inv = getComplexInvestment(state, grp)
    if (inv) {
      const val = computeComplexValuation(state, grp)
      const costEst = computeInvestorPurchaseCost(
        val,
        inv.sharePercent,
        getInvestorPremiumRate(state, grp),
      )
      givenValue += costEst
    }
  }

  if (receivedValue <= 0 || givenValue <= 0) return 0

  const ratio = receivedValue / givenValue
  // Never sell at a loss (< 98% strategic value), or hand over a monopoly below fair premium
  if (ratio < 0.98) return 0
  if (handsOverMonopoly && !botGainsMonopoly && ratio < 1.25) return 0

  let chance = 0
  if (ratio < 1.12) {
    // Near purchase/face value: low occasional chance (10% -> 24%), never an easy auto-yes
    chance = 0.1 + ((ratio - 0.98) / 0.14) * 0.14
  } else if (ratio < 1.35) {
    // Moderate profit (+12%..+35%): uncertain band (26% -> 62%)
    chance = 0.26 + ((ratio - 1.12) / 0.23) * 0.36
  } else if (ratio < 1.65) {
    // Strong profit (+35%..+65%): likely yes (65% -> 90%)
    chance = 0.65 + ((ratio - 1.35) / 0.3) * 0.25
  } else {
    // Very generous offer: 94%..100%
    chance = Math.min(1, 0.94 + (ratio - 1.65) * 0.2)
  }

  // Bot cash mood: cash-strapped Bots lean slightly more yes; wealthy Bots hold tighter
  const botCash = botPlayer?.cash ?? 500
  const netCashGain = trade.offerCash - trade.requestCash
  if (botCash < 220 && netCashGain > 0) {
    chance += 0.14
  } else if (botCash > 900 && trade.requestTileIds.length > 0 && !botGainsMonopoly) {
    chance -= 0.14
  }

  if (botGainsMonopoly && ratio >= 1.0) {
    chance = Math.max(chance, 0.85)
  }

  return Math.max(0, Math.min(1, chance))
}

function shouldBotAcceptTrade(
  state: GameState,
  trade: TradeOffer,
  rng?: () => number,
): boolean {
  const chance = computeBotTradeAcceptChance(state, trade)
  if (chance <= 0) return false
  if (chance >= 1) return true
  const roll = rng ? rng() : seededTradeRoll(state.turnNumber, trade)
  return roll < chance
}

function estimateAmnestyOfferValue(state: GameState, amnesty: AmnestyOffer): number {
  let total = amnesty.offerCash
  for (const tid of amnesty.offerTileIds) {
    const tile = getTileById(tid, state.config)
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

function resolveDebtLiquidationAction(state: GameState, playerId: string): GameAction | null {
  if (state.phase !== 'awaiting_debt_settlement' || state.pendingDebt?.playerId !== playerId) {
    return null
  }
  const currentPlayer = state.players.find((p) => p.id === playerId)
  if (!currentPlayer || currentPlayer.bankrupt) return null

  if (currentPlayer.cash >= state.pendingDebt.amount) {
    return { type: 'PAY_DEBT', playerId: currentPlayer.id }
  }

  const tiles = getBoardTiles(state.config)
  const maxRaiseable = calculateMaxLiquidationCash(state, currentPlayer.id)
  if (maxRaiseable >= state.pendingDebt.amount) {
    // Prefer mortgaging isolated / non-complete properties first
    for (const tile of tiles) {
      if (state.owners[tile.id] === currentPlayer.id) {
        const isComplete = tile.group
          ? teamOwnsFullColorGroup(state, currentPlayer.id, tile.group)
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
    for (const tile of tiles) {
      if (
        state.owners[tile.id] === currentPlayer.id &&
        (tile.type === 'property' || tile.type === 'commercial_hub')
      ) {
        const check = canSellHouse(state, currentPlayer.id, tile.id)
        if (check.ok) {
          return { type: 'SELL_HOUSE', playerId: currentPlayer.id, tileId: tile.id }
        }
      }
    }

    // Next sell investor shares partially/fully to cover debt shortfall before mortgaging complete monopolies
    const shortfall = Math.max(1, state.pendingDebt.amount - currentPlayer.cash)
    for (const grp of Object.keys(state.complexInvestors ?? {}) as ColorGroup[]) {
      const inv = getComplexInvestment(state, grp)
      if (!inv || inv.investorId !== currentPlayer.id || inv.sharePercent <= 0) continue
      const valuation = computeComplexValuation(state, grp)
      let sellPct = inv.sharePercent
      for (let p = 1; p <= inv.sharePercent; p += 1) {
        if (computeInvestorSellRefund(valuation, p) >= shortfall) {
          sellPct = p
          break
        }
      }
      const check = canSellInvestmentShare(state, currentPlayer.id, grp, sellPct)
      if (check.ok) {
        return {
          type: 'SELL_INVESTMENT_SHARE',
          playerId: currentPlayer.id,
          group: grp,
          sharePercent: sellPct,
        }
      }
    }

    // Finally mortgage any remaining properties
    for (const tile of tiles) {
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

export function decideBotAction(
  state: GameState,
  options?: { tradeRng?: () => number },
): GameAction | null {
  if (state.phase === 'game_over') return null

  // 0. Simultaneous pre-order skill selection for any Bot not yet locked in
  if (state.phase === 'choosing_skills') {
    const unpickedBot = state.players.find(
      (p) => !p.bankrupt && p.isBot && (!p.passiveSkill || !p.activeSkill),
    )
    if (!unpickedBot) return null
    const botIdx = Math.max(0, state.players.findIndex((p) => p.id === unpickedBot.id))
    const passiveSkill = PASSIVE_SKILLS[(botIdx * 3 + 1) % PASSIVE_SKILLS.length].id
    const activeSkill = ACTIVE_SKILLS[(botIdx * 5 + 2) % ACTIVE_SKILLS.length].id
    return {
      type: 'SELECT_PLAYER_SKILLS',
      playerId: unpickedBot.id,
      passiveSkill,
      activeSkill,
    }
  }

  // 1. Evaluate incoming Trade proposal addressed to a Bot
  if (state.pendingTrade) {
    const recipient = state.players.find((p) => p.id === state.pendingTrade!.toPlayerId)
    if (!recipient || !recipient.isBot || recipient.bankrupt) return null
    return shouldBotAcceptTrade(state, state.pendingTrade, options?.tradeRng)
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

  // 1b-2. Resolve pending Coding Challenge for a Bot (Bug Bounty / Jail Hack)
  if (state.pendingCodingChallenge) {
    const pc = state.pendingCodingChallenge
    const actor = state.players.find((p) => p.id === pc.playerId)
    if (!actor || !actor.isBot || actor.bankrupt) return null
    const correctIdx = pc.challenge.correctIndex
    const botRight = Math.random() < 0.6
    const optionIndex = botRight ? correctIdx : (correctIdx + 1) % 4
    return {
      type: 'SUBMIT_CODING_ANSWER',
      playerId: actor.id,
      optionIndex,
    }
  }

  // 1c. Evaluate or play active Duel RPS / Speed Coding
  if (state.pendingDuel) {
    const duel = state.pendingDuel
    const challenger = state.players.find((p) => p.id === duel.challengerId)
    const target = state.players.find((p) => p.id === duel.targetId)

    if (duel.status === 'proposed' && target && target.isBot && !target.bankrupt) {
      let accept = false
      if (duel.stake.kind === 'cash') {
        accept = target.cash >= duel.stake.amount * 1.5
      } else if (duel.stake.kind === 'cash_percent_10') {
        accept = target.cash >= 120
      } else if (duel.stake.kind === 'property') {
        const cTile = getTileById(duel.stake.challengerTileId, state.config)
        const tTile = getTileById(duel.stake.targetTileId, state.config)
        const cVal = (cTile.price ?? 100) + (state.houses[cTile.id] ?? 0) * (cTile.houseCost ?? 50)
        const tVal = (tTile.price ?? 100) + (state.houses[tTile.id] ?? 0) * (tTile.houseCost ?? 50)
        accept = cVal >= tVal * 0.75
      } else if (duel.stake.kind === 'property_and_cash') {
        const cTile = getTileById(duel.stake.challengerTileId, state.config)
        const tTile = getTileById(duel.stake.targetTileId, state.config)
        const cVal =
          (cTile.price ?? 100) +
          (state.houses[cTile.id] ?? 0) * (cTile.houseCost ?? 50) +
          duel.stake.challengerCash
        const tVal =
          (tTile.price ?? 100) +
          (state.houses[tTile.id] ?? 0) * (tTile.houseCost ?? 50) +
          duel.stake.targetCash
        accept = target.cash >= duel.stake.targetCash && cVal >= tVal * 0.75
      } else if (duel.stake.kind === 'building') {
        accept = true
      }
      return accept
        ? { type: 'ACCEPT_DUEL', playerId: target.id }
        : { type: 'REJECT_DUEL', playerId: target.id }
    }

    if (duel.status === 'choosing') {
      if (duel.mode === 'coding' && duel.codingChallenge) {
        const elapsedMs = duel.deadlineAt ? 20000 - (duel.deadlineAt - Date.now()) : 20000
        const botReady = elapsedMs >= 6500
        const humanAlreadyWrong =
          (challenger && !challenger.isBot && duel.challengerAnswerIndex !== null) ||
          (target && !target.isBot && duel.targetAnswerIndex !== null)
        if (!botReady && !humanAlreadyWrong) return null
        const correctIdx = duel.codingChallenge.correctIndex
        const pickIdx = Math.random() < 0.65 ? correctIdx : (correctIdx + 1) % 4
        if (challenger?.isBot && (duel.challengerAnswerIndex ?? null) === null) {
          return { type: 'SUBMIT_DUEL_CODING_ANSWER', playerId: challenger.id, optionIndex: pickIdx }
        }
        if (target?.isBot && (duel.targetAnswerIndex ?? null) === null) {
          return { type: 'SUBMIT_DUEL_CODING_ANSWER', playerId: target.id, optionIndex: pickIdx }
        }
        return null
      }
      const rpsChoices: ('rock' | 'paper' | 'scissors')[] = ['rock', 'paper', 'scissors']
      const pick = rpsChoices[Math.floor(Math.random() * rpsChoices.length)]
      if (challenger?.isBot && !duel.challengerChoice) {
        return { type: 'SUBMIT_DUEL_CHOICE', playerId: challenger.id, choice: pick }
      }
      if (target?.isBot && !duel.targetChoice) {
        return { type: 'SUBMIT_DUEL_CHOICE', playerId: target.id, choice: pick }
      }
      return null
    }

    if (duel.status === 'resolved') {
      if (challenger?.isBot && target?.isBot) {
        return { type: 'CLOSE_DUEL_RESULT', playerId: challenger.id }
      }
      return null
    }
    return null
  }

  const tiles = getBoardTiles(state.config)
  const boardSize = tiles.length
  const { jailTileId, freeParkingTileId, goToJailTileId } = getCornerTileIds(state.config)

  // 2. Participate in active Auction turn if current bidder is a Bot
  if (state.phase === 'awaiting_auction' && state.auction) {
    const bidder = state.players[state.auction.currentBidderIndex]
    if (!bidder || !bidder.isBot || bidder.bankrupt) return null

    if (
      state.auction.highestBidderId &&
      isTeammate(state, bidder.id, state.auction.highestBidderId)
    ) {
      return { type: 'PASS_AUCTION', playerId: bidder.id }
    }

    const minBid = state.auction.highestBidderId
      ? state.auction.highestBid + AUCTION_MIN_STEP
      : AUCTION_MIN_STEP
    const tile = getTileById(state.auction.tileId, state.config)
    const basePrice = tile.price ?? 100
    const completesGroup =
      tile.group !== undefined &&
      tiles.filter((t) => t.group === tile.group && t.id !== tile.id).every((t) => {
        const oId = state.owners[t.id]
        return Boolean(oId && (oId === bidder.id || isTeammate(state, bidder.id, oId)))
      })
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
      const bailCost = getEffectiveJailBailCost(state.config, currentPlayer)
      if (currentPlayer.cash >= bailCost + 200) {
        return { type: 'PAY_JAIL_BAIL', playerId: currentPlayer.id }
      }
    }

    // Activate ready Active Skill before rolling when advantageous (requires 1 full lap past START)
    if (
      currentPlayer.activeSkill &&
      currentPlayer.laps >= 1 &&
      (currentPlayer.activeSkillCooldown ?? 0) === 0
    ) {
      const sk = currentPlayer.activeSkill
      const pickpocketTargets = getPickpocketTargets(
        state.players,
        currentPlayer.id,
        Boolean(state.config.teamMode),
        boardSize,
      )
      const oppHasCash = pickpocketTargets.some((t) => t.player.cash >= 300)
      const hasHouseOnBoard = Object.entries(state.owners).some(
        ([tidStr, ownerId]) =>
          ownerId === currentPlayer.id && (state.houses[Number(tidStr)] ?? 0) >= 1,
      )
      const oppHasHouseAhead =
        !currentPlayer.inJail &&
        Array.from({ length: 11 }, (_, idx) => (currentPlayer.position + idx + 2) % boardSize).some(
          (tid) => {
            const oId = state.owners[tid]
            return Boolean(
              oId &&
                oId !== currentPlayer.id &&
                !isTeammate(state, currentPlayer.id, oId) &&
                !state.mortgaged[tid] &&
                (state.houses[tid] ?? 0) >= 1,
            )
          },
        )
      const canUpgradeAny = Object.entries(state.owners).some(
        ([tidStr, oId]) =>
          (oId === currentPlayer.id || isTeammate(state, currentPlayer.id, oId)) &&
          canFreeUpgradeTile(state, currentPlayer.id, Number(tidStr), true),
      )
      const activeOppIds = new Set(
        state.players
          .filter(
            (p) =>
              !p.bankrupt &&
              p.id !== currentPlayer.id &&
              !isTeammate(state, currentPlayer.id, p.id),
          )
          .map((p) => p.id),
      )
      const oppHasGroup = Object.entries(state.owners).some(
        ([tidStr, oId]) =>
          activeOppIds.has(oId) && Boolean(getTileById(Number(tidStr), state.config).group),
      )
      const hasOppHijackable = Object.entries(state.owners).some(
        ([tidStr, oId]) => activeOppIds.has(oId) && !state.mortgaged[Number(tidStr)],
      )
      const hasSwapOpp =
        !currentPlayer.inJail &&
        state.players.some((p) => activeOppIds.has(p.id) && !p.inJail)
      const hasCurseOpp = state.players.some(
        (p) => activeOppIds.has(p.id) && !p.cursedLowRoll,
      )
      const hasSpoofOpp = state.players.some(
        (p) =>
          !p.bankrupt &&
          p.id !== currentPlayer.id &&
          Boolean(p.activeSkill) &&
          p.activeSkill !== 'skill_spoof',
      )
      const shouldUse =
        (sk === 'instant_cash' && currentPlayer.cash <= 650) ||
        (sk === 'rent_immunity' && oppHasHouseAhead) ||
        (sk === 'scapegoat_bill' && oppHasHouseAhead) ||
        (sk === 'turbo_boost' && hasHouseOnBoard) ||
        (sk === 'pickpocket' && oppHasCash) ||
        sk === 'deploy_trap' ||
        sk === 'police_trap' ||
        (sk === 'freeze_rent' && oppHasGroup) ||
        (sk === 'rent_hijack' && hasOppHijackable) ||
        (sk === 'body_swap' && hasSwapOpp && oppHasHouseAhead) ||
        (sk === 'curse_roll' && hasCurseOpp) ||
        (sk === 'skill_spoof' && hasSpoofOpp) ||
        (sk === 'packet_split' && !currentPlayer.inJail && !currentPlayer.packetSplitActive) ||
        (sk === 'quick_upgrade' && canUpgradeAny) ||
        (sk === 'precision_roll' &&
          !currentPlayer.inJail &&
          currentPlayer.queuedRollParity == null &&
          currentPlayer.queuedRollTotal == null)
      if (shouldUse) {
        return { type: 'ACTIVATE_ACTIVE_SKILL', playerId: currentPlayer.id }
      }
    }

    return { type: 'ROLL_DICE', playerId: currentPlayer.id }
  }

  // 4. Unowned tile Buy vs Skip (which opens Auction)
  if (state.phase === 'awaiting_decision' && state.pendingPropertyTileId !== null) {
    const tileId = state.pendingPropertyTileId
    const tile = getTileById(tileId, state.config)
    const price = getEffectivePropertyBuyPrice(tile, currentPlayer)

    if (currentPlayer.cash < price) {
      return { type: 'SKIP_PROPERTY', playerId: currentPlayer.id, tileId }
    }

    const ownedCount = Object.values(state.owners).filter(
      (ownerId) => ownerId === currentPlayer.id,
    ).length

    const completesGroup =
      tile.group !== undefined &&
      tiles.filter((t) => t.group === tile.group && t.id !== tile.id).every((t) => {
        const oId = state.owners[t.id]
        return Boolean(oId && (oId === currentPlayer.id || isTeammate(state, currentPlayer.id, oId)))
      })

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

    for (const tile of tiles) {
      if (tile.id === currentPlayer.position || tile.type === 'go_to_jail') continue
      if (isOwnableTile(tile) && !state.owners[tile.id] && currentPlayer.cash >= (tile.price ?? 0)) {
        const completesGroup =
          tile.group !== undefined &&
          tiles.filter((t) => t.group === tile.group && t.id !== tile.id).every((t) => {
            const oId = state.owners[t.id]
            return Boolean(
              oId && (oId === currentPlayer.id || isTeammate(state, currentPlayer.id, oId)),
            )
          })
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

  // 4b-bis2. Investment offer decision when landing on opponent's complete complex
  if (
    state.phase === 'awaiting_investment_decision' &&
    state.pendingInvestmentOffer?.playerId === currentPlayer.id
  ) {
    const offer = state.pendingInvestmentOffer
    const spendableBudget = currentPlayer.cash - SAFETY_CASH_RESERVE
    if (spendableBudget <= 0 || offer.maxAddPercent <= 0) {
      return { type: 'RESPOND_INVESTMENT_OFFER', playerId: currentPlayer.id, sharePercent: 0 }
    }
    const maxAffordable = computeMaxAffordableInvestPercent(
      spendableBudget,
      offer.valuation,
      offer.maxAddPercent,
      offer.premiumRate,
    )
    if (maxAffordable <= 0) {
      return { type: 'RESPOND_INVESTMENT_OFFER', playerId: currentPlayer.id, sharePercent: 0 }
    }
    const preferredCap =
      maxAffordable >= offer.maxAddPercent
        ? offer.maxAddPercent
        : offer.currentSharePercent > 0
          ? Math.min(20, offer.maxAddPercent)
          : 30
    const chosenPercent = Math.min(preferredCap, maxAffordable)
    const entryCost = computeInvestorPurchaseCost(offer.valuation, chosenPercent, offer.premiumRate)
    if (chosenPercent >= 5 || currentPlayer.cash - entryCost >= 220) {
      return {
        type: 'RESPOND_INVESTMENT_OFFER',
        playerId: currentPlayer.id,
        sharePercent: chosenPercent,
      }
    }
    return { type: 'RESPOND_INVESTMENT_OFFER', playerId: currentPlayer.id, sharePercent: 0 }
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
        if (
          !owner ||
          owner.bankrupt ||
          owner.id === currentPlayer.id ||
          isTeammate(state, currentPlayer.id, owner.id)
        ) {
          continue
        }
        if ((state.houses[tid] ?? 0) >= 5 || isTileProtectedByInvestor(state, tid)) continue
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
        .filter(([tidStr, owner]) => {
          const tid = Number(tidStr)
          return (
            owner === currentPlayer.id &&
            (state.houses[tid] ?? 0) < 5 &&
            !isTileProtectedByInvestor(state, tid)
          )
        })
        .map(([tidStr]) => Number(tidStr))
      const oppTiles = Object.entries(state.owners)
        .filter(([tidStr, owner]) => {
          const tid = Number(tidStr)
          const opp = state.players.find((p) => p.id === owner)
          return (
            Boolean(
              opp &&
                !opp.bankrupt &&
                opp.id !== currentPlayer.id &&
                !isTeammate(state, currentPlayer.id, opp.id),
            ) &&
            (state.houses[tid] ?? 0) < 5 &&
            !isTileProtectedByInvestor(state, tid)
          )
        })
        .map(([tidStr]) => Number(tidStr))

      for (const src of myTiles) {
        const srcTile = getTileById(src, state.config)
        const srcOwnGroup = srcTile.group
          ? ownsFullColorGroup(state.owners, currentPlayer.id, srcTile.group, tiles)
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
      const requireEven = Boolean(state.pendingCardAction?.requireFullGroupEven)
      let bestTileId: number | null = null
      let bestScore = -1
      for (const tile of tiles) {
        if (canFreeUpgradeTile(state, currentPlayer.id, tile.id, requireEven)) {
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
        (p) =>
          !p.bankrupt &&
          p.id !== currentPlayer.id &&
          !isTeammate(state, currentPlayer.id, p.id) &&
          !p.inJail,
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
        if (
          !owner ||
          owner.bankrupt ||
          owner.id === currentPlayer.id ||
          isTeammate(state, currentPlayer.id, owner.id) ||
          state.mortgaged[tid]
        ) {
          continue
        }
        const t = getTileById(tid, state.config)
        const hasBuildings = t.group
          ? tiles.some((gt) => gt.group === t.group && (state.houses[gt.id] ?? 0) > 0)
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

    if (kind === 'demolish_house') {
      let bestTileId: number | null = null
      let bestScore = -1
      for (const [tidStr, ownerId] of Object.entries(state.owners)) {
        const tid = Number(tidStr)
        const lvl = state.houses[tid] ?? 0
        if (lvl <= 0) continue
        const owner = state.players.find((p) => p.id === ownerId)
        if (
          !owner ||
          owner.bankrupt ||
          owner.id === currentPlayer.id ||
          isTeammate(state, currentPlayer.id, owner.id)
        ) {
          continue
        }
        const tile = getTileById(tid, state.config)
        const shieldPenalty = (owner.takeoverShieldCards ?? 0) > 0 ? -400 : 0
        const score = lvl * 120 + (tile.baseRent ?? 20) * 5 + shieldPenalty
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

    if (kind === 'embargo_group') {
      const groupScores = new Map<ColorGroup, number>()
      for (const tile of tiles) {
        if (!tile.group) continue
        const ownerId = state.owners[tile.id]
        const owner = state.players.find((p) => p.id === ownerId)
        if (
          !owner ||
          owner.bankrupt ||
          owner.id === currentPlayer.id ||
          isTeammate(state, currentPlayer.id, owner.id)
        ) {
          continue
        }
        const lvl = state.houses[tile.id] ?? 0
        const val = (tile.baseRent ?? 15) * (1 + lvl * 4)
        groupScores.set(tile.group, (groupScores.get(tile.group) ?? 0) + val)
      }
      let bestGroup: ColorGroup | null = null
      let bestScore = -1
      for (const [grp, score] of groupScores.entries()) {
        if (score > bestScore) {
          bestScore = score
          bestGroup = grp
        }
      }
      if (bestGroup) {
        return {
          type: 'RESOLVE_CARD_TARGET',
          playerId: currentPlayer.id,
          targetGroup: bestGroup,
        }
      }
      return { type: 'SKIP_CARD_ACTION', playerId: currentPlayer.id }
    }

    if (kind === 'packet_sniffer') {
      if (!state.pendingCardAction?.sniffRevealed) {
        return {
          type: 'RESOLVE_CARD_TARGET',
          playerId: currentPlayer.id,
          choiceOption: 'sniff_reveal',
        }
      }
      const indices = state.pendingCardAction?.sniffCardIndices
      const deck = state.pendingCardAction?.sniffDeck
      if (indices && deck) {
        const cards = deck === 'chance' ? CHANCE_CARDS : COMMUNITY_CHEST_CARDS
        const scoreCard = (idx: number): number => {
          const eff = cards[idx]?.effect
          if (!eff) return 0
          if (eff.kind === 'cash') return eff.delta
          if (eff.kind === 'go_to_jail') return -200
          if (eff.kind === 'pay_per_building' || eff.kind === 'pay_all_players') return -120
          if (
            eff.kind === 'forced_takeover' ||
            eff.kind === 'free_upgrade' ||
            eff.kind === 'angel_card' ||
            eff.kind === 'get_out_of_jail_card' ||
            eff.kind === 'extra_turn' ||
            eff.kind === 'collect_from_all'
          ) {
            return 180
          }
          return 40
        }
        const bestIdx = scoreCard(indices[0]) >= scoreCard(indices[1]) ? indices[0] : indices[1]
        return {
          type: 'RESOLVE_CARD_TARGET',
          playerId: currentPlayer.id,
          targetTileId: bestIdx,
        }
      }
      return { type: 'SKIP_CARD_ACTION', playerId: currentPlayer.id }
    }

    if (kind === 'skill_spoof') {
      const spoofOpps = state.players.filter(
        (p) =>
          !p.bankrupt &&
          p.id !== currentPlayer.id &&
          Boolean(p.activeSkill) &&
          p.activeSkill !== 'skill_spoof',
      )
      if (spoofOpps.length > 0) {
        const preferred =
          spoofOpps.find((p) => p.activeSkill === 'instant_cash' || p.activeSkill === 'turbo_boost') ??
          spoofOpps[0]
        return {
          type: 'RESOLVE_CARD_TARGET',
          playerId: currentPlayer.id,
          targetPlayerId: preferred.id,
        }
      }
      return { type: 'SKIP_CARD_ACTION', playerId: currentPlayer.id }
    }

    if (kind === 'packet_split') {
      const splitDice = state.pendingCardAction?.splitDice
      if (splitDice) {
        const [d1, d2] = splitDice
        const stepOpts = Array.from(new Set([d1, d2, d1 + d2]))
        let bestSteps = d1 + d2
        let bestScore = -Infinity
        for (const steps of stepOpts) {
          const destId = (currentPlayer.position + steps) % boardSize
          const destTile = getTileById(destId, state.config)
          const ownerId = state.owners[destId]
          let score = 0
          if (destId === goToJailTileId) score -= 250
          else if (destTile.type === 'tax') score -= destTile.taxAmount ?? 100
          else if (destTile.type === 'free_parking' || destTile.type === 'go') score += 90
          else if (ownerId && ownerId !== currentPlayer.id && !isTeammate(state, currentPlayer.id, ownerId)) {
            score -= calculateTileRent(
              destTile,
              state.owners,
              steps,
              state.houses,
              state.mortgaged,
              state.rentBoostByPlayer,
              state.embargoedGroups,
            )
          } else if (!ownerId && isOwnableTile(destTile) && currentPlayer.cash >= (destTile.price ?? 0)) {
            score += 75
          }
          if (score > bestScore) {
            bestScore = score
            bestSteps = steps
          }
        }
        return {
          type: 'RESOLVE_CARD_TARGET',
          playerId: currentPlayer.id,
          targetRollTotal: bestSteps,
        }
      }
      return { type: 'SKIP_CARD_ACTION', playerId: currentPlayer.id }
    }

    if (kind === 'seize_investor') {
      let bestGroup: ColorGroup | null = null
      let bestScore = -1
      for (const [grpStr, inv] of Object.entries(state.complexInvestors ?? {})) {
        if (!inv || inv.sharePercent <= 0) continue
        if (
          inv.investorId === currentPlayer.id ||
          isTeammate(state, currentPlayer.id, inv.investorId)
        ) {
          continue
        }
        const grp = grpStr as ColorGroup
        const groupTiles = tiles.filter((t) => t.group === grp)
        const ownerId = groupTiles[0] ? state.owners[groupTiles[0].id] : null
        if (!ownerId || ownerId === inv.investorId) continue
        const totalHouses = groupTiles.reduce((sum, t) => sum + (state.houses[t.id] ?? 0), 0)
        const ownBonus = ownerId === currentPlayer.id ? 1.35 : 1
        const score = inv.sharePercent * (1 + totalHouses * 0.4) * ownBonus
        if (score > bestScore) {
          bestScore = score
          bestGroup = grp
        }
      }
      if (bestGroup) {
        return {
          type: 'RESOLVE_CARD_TARGET',
          playerId: currentPlayer.id,
          targetGroup: bestGroup,
        }
      }
      return { type: 'SKIP_CARD_ACTION', playerId: currentPlayer.id }
    }

    if (kind === 'deport_opponent' || kind === 'yeet_opponent') {
      const candidates = state.players.filter(
        (p) =>
          !p.bankrupt &&
          p.id !== currentPlayer.id &&
          !isTeammate(state, currentPlayer.id, p.id) &&
          !p.inJail,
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

    if (kind === 'charter_flight') {
      let bestTileId = freeParkingTileId
      let bestScore = state.freeParkingPot >= 180 ? state.freeParkingPot + 60 : 50
      for (const tile of tiles) {
        if (tile.id === goToJailTileId || tile.id === currentPlayer.position) continue
        if (!isOwnableTile(tile) || state.owners[tile.id]) continue
        const price = tile.price ?? 100
        if (currentPlayer.cash < price) continue
        const score = estimateTileStrategicValue(state, tile.id, currentPlayer.id)
        if (score > bestScore) {
          bestScore = score
          bestTileId = tile.id
        }
      }
      if (bestTileId === currentPlayer.position) {
        bestTileId = currentPlayer.position === 0 ? freeParkingTileId : 0
      }
      return {
        type: 'RESOLVE_CARD_TARGET',
        playerId: currentPlayer.id,
        targetTileId: bestTileId,
      }
    }

    if (kind === 'precision_roll') {
      const scoreStep = (step: number): number => {
        const tid = (currentPlayer.position + step) % boardSize
        const t = getTileById(tid, state.config)
        const ownerId = state.owners[tid]
        if (tid === goToJailTileId) return -500
        if (
          isOwnableTile(t) &&
          !ownerId &&
          currentPlayer.cash >= getEffectivePropertyBuyPrice(t, currentPlayer)
        ) {
          return estimateTileStrategicValue(state, tid, currentPlayer.id)
        }
        if (ownerId && ownerId !== currentPlayer.id && !state.mortgaged[tid]) {
          return -(100 + (state.houses[tid] ?? 0) * 150)
        }
        if (t.type === 'free_parking' && state.freeParkingPot > 100) {
          return state.freeParkingPot
        }
        return 0
      }

      const twoDiceWeight: Record<number, number> = {
        2: 1,
        3: 2,
        4: 3,
        5: 4,
        6: 5,
        7: 6,
        8: 5,
        9: 4,
        10: 3,
        11: 2,
        12: 1,
      }
      const oddScore = [3, 5, 7, 9, 11].reduce(
        (sum, s) => sum + scoreStep(s) * (twoDiceWeight[s] ?? 1),
        0,
      )
      const evenScore = [2, 4, 6, 8, 10, 12].reduce(
        (sum, s) => sum + scoreStep(s) * (twoDiceWeight[s] ?? 1),
        0,
      )
      return {
        type: 'RESOLVE_CARD_TARGET',
        playerId: currentPlayer.id,
        targetRollParity: oddScore >= evenScore ? 'odd' : 'even',
      }
    }

    if (kind === 'pickpocket') {
      const targets = getPickpocketTargets(
        state.players,
        currentPlayer.id,
        Boolean(state.config.teamMode),
        boardSize,
      ).sort((a, b) => b.player.cash - a.player.cash)
      if (targets.length > 0) {
        return {
          type: 'RESOLVE_CARD_TARGET',
          playerId: currentPlayer.id,
          targetPlayerId: targets[0].player.id,
        }
      }
      return { type: 'SKIP_CARD_ACTION', playerId: currentPlayer.id }
    }

    if (kind === 'risk_choice') {
      const loseCash = state.pendingCardAction.riskLoseCash ?? 150
      const choiceOption = currentPlayer.cash >= loseCash + 180 ? 'risk' : 'safe'
      return {
        type: 'RESOLVE_CARD_TARGET',
        playerId: currentPlayer.id,
        choiceOption,
      }
    }

    if (kind === 'hijack_property') {
      const oppTiles = tiles
        .filter((t) => {
          const oId = state.owners[t.id]
          const owner = state.players.find((p) => p.id === oId)
          return Boolean(
            owner &&
              !owner.bankrupt &&
              oId !== currentPlayer.id &&
              !isTeammate(state, currentPlayer.id, oId) &&
              !state.mortgaged[t.id],
          )
        })
        .sort(
          (a, b) =>
            (state.houses[b.id] ?? 0) * 500 + (b.price ?? 0) -
            ((state.houses[a.id] ?? 0) * 500 + (a.price ?? 0)),
        )
      if (oppTiles.length > 0) {
        return {
          type: 'RESOLVE_CARD_TARGET',
          playerId: currentPlayer.id,
          targetTileId: oppTiles[0].id,
        }
      }
      return { type: 'SKIP_CARD_ACTION', playerId: currentPlayer.id }
    }

    if (kind === 'curse_roll') {
      const opps = state.players
        .filter(
          (p) =>
            !p.bankrupt &&
            p.id !== currentPlayer.id &&
            !isTeammate(state, currentPlayer.id, p.id) &&
            !p.cursedLowRoll,
        )
        .sort((a, b) => b.cash - a.cash)
      if (opps.length > 0) {
        return {
          type: 'RESOLVE_CARD_TARGET',
          playerId: currentPlayer.id,
          targetPlayerId: opps[0].id,
        }
      }
      return { type: 'SKIP_CARD_ACTION', playerId: currentPlayer.id }
    }

    if (kind === 'place_trap') {
      const isNetSkill = state.pendingCardAction?.sourceSkillId === 'deploy_trap'
      const isPoliceSkill = state.pendingCardAction?.sourceSkillId === 'police_trap'
      const ownTrapTileIds = new Set(
        (state.hiddenTraps ?? [])
          .filter((tr) => tr.ownerId === currentPlayer.id)
          .map((tr) => tr.tileId),
      )
      const validTiles = tiles.filter(
        (t) => t.id !== jailTileId && t.id !== goToJailTileId && !ownTrapTileIds.has(t.id),
      )
      if (validTiles.length > 0) {
        const opponents = state.players.filter(
          (p) => !p.bankrupt && p.id !== currentPlayer.id && !isTeammate(state, currentPlayer.id, p.id),
        )
        const activeOnBoard = opponents.filter((p) => !p.inJail)
        const sortedOpps = [...(activeOnBoard.length > 0 ? activeOnBoard : opponents)].sort(
          (a, b) => b.cash - a.cash,
        )
        const primaryTarget = sortedOpps[0]

        let bestTileId = validTiles[0].id
        let bestScore = -1
        for (const tile of validTiles) {
          let score = 0
          for (const opp of opponents) {
            const ahead = (tile.id - opp.position + boardSize) % boardSize
            if (isNetSkill) {
              // Nets catch landings at tile-1, tile, tile+1 (dice 6-8 ahead -> covers 5..9)
              if (ahead >= 4 && ahead <= 9) {
                const weight = opp.id === primaryTarget?.id ? 2.5 : 1.3
                score += (ahead >= 5 && ahead <= 8 ? 22 : 12) * weight
              }
            } else if (ahead >= 4 && ahead <= 9) {
              const weight = opp.id === primaryTarget?.id ? 3 : 1.5
              const distanceBonus = ahead >= 6 && ahead <= 8 ? 25 : 14
              score += distanceBonus * weight
            }
          }
          if (state.owners[tile.id] === currentPlayer.id && !state.mortgaged[tile.id]) {
            score += (isNetSkill ? 34 : 18) + (state.houses[tile.id] ?? 0) * (isNetSkill ? 18 : 10)
          }
          if (score > bestScore) {
            bestScore = score
            bestTileId = tile.id
          }
        }

        if (isNetSkill) {
          return {
            type: 'RESOLVE_CARD_TARGET',
            playerId: currentPlayer.id,
            targetTileId: bestTileId,
            trapKind: 'net_snare',
          }
        }
        if (isPoliceSkill) {
          return {
            type: 'RESOLVE_CARD_TARGET',
            playerId: currentPlayer.id,
            targetTileId: bestTileId,
            trapKind: 'jail_trap',
          }
        }

        const botHasStrongProp = Object.entries(state.owners).some(
          ([tidStr, ownerId]) =>
            ownerId === currentPlayer.id &&
            !state.mortgaged[Number(tidStr)] &&
            (state.houses[Number(tidStr)] ?? 0) >= 1,
        )
        const oppHasHeldCards = opponents.some(
          (p) =>
            (p.angelCards ?? 0) > 0 ||
            (p.takeoverShieldCards ?? 0) > 0 ||
            (p.buildDiscountCards ?? 0) > 0,
        )
        let trapKind: HiddenTrapKind = 'jail_trap'
        if (botHasStrongProp) {
          trapKind = 'teleport_owner'
        } else if ((primaryTarget?.cash ?? 0) >= 600) {
          trapKind = 'cash_bomb'
        } else if (oppHasHeldCards) {
          trapKind = 'steal_card'
        }

        return {
          type: 'RESOLVE_CARD_TARGET',
          playerId: currentPlayer.id,
          targetTileId: bestTileId,
          trapKind,
        }
      }
      return { type: 'SKIP_CARD_ACTION', playerId: currentPlayer.id }
    }
  }

  // 4b-ter. Mega Board Special Tile Action (Festival, Global Auction, District Economy, Monument Buyout)
  if (
    state.phase === 'awaiting_special_action' &&
    state.pendingSpecialAction?.playerId === currentPlayer.id
  ) {
    const special = state.pendingSpecialAction
    if (special.kind === 'festival_zone') {
      let bestTileId: number | null = null
      let bestRent = -1
      for (const tile of tiles) {
        if (!isOwnableTile(tile)) continue
        const oid = state.owners[tile.id]
        if (!oid || (oid !== currentPlayer.id && !isTeammate(state, currentPlayer.id, oid))) {
          continue
        }
        const rent = calculateTileRent(
          tile,
          state.owners,
          7,
          state.houses,
          state.mortgaged,
          state.rentBoostByPlayer,
          state.embargoedGroups,
          null,
          state.skillRentBoostByPlayer,
          state.rentPhase ?? 1,
          state.complexInvestors,
          Boolean(tile.group && teamOwnsFullColorGroup(state, oid, tile.group)),
          { config: state.config, monumentPrices: state.monumentPrices },
        )
        if (rent > bestRent) {
          bestRent = rent
          bestTileId = tile.id
        }
      }
      if (bestTileId !== null) {
        return {
          type: 'RESOLVE_SPECIAL_ACTION',
          playerId: currentPlayer.id,
          targetTileId: bestTileId,
        }
      }
      return { type: 'SKIP_SPECIAL_ACTION', playerId: currentPlayer.id }
    }

    if (special.kind === 'global_auction') {
      let bestTileId: number | null = null
      let bestScore = -1
      for (const tile of tiles) {
        if (
          !isOwnableTile(tile) ||
          state.owners[tile.id] ||
          isTileLockedByCountryBuyFirst(tile, state.owners, state.config.countryBuyFirst, state.config)
        ) {
          continue
        }
        const score = estimateTileStrategicValue(state, tile.id, currentPlayer.id)
        if (score > bestScore) {
          bestScore = score
          bestTileId = tile.id
        }
      }
      if (bestTileId !== null) {
        return {
          type: 'RESOLVE_SPECIAL_ACTION',
          playerId: currentPlayer.id,
          targetTileId: bestTileId,
        }
      }
      return { type: 'SKIP_SPECIAL_ACTION', playerId: currentPlayer.id }
    }

    if (special.kind === 'district_economy') {
      const sideTeamRent: [number, number, number, number] = [0, 0, 0, 0]
      const sideOppRent: [number, number, number, number] = [0, 0, 0, 0]
      for (const tile of tiles) {
        if (!isOwnableTile(tile) || state.mortgaged[tile.id]) continue
        const oid = state.owners[tile.id]
        if (!oid) continue
        const sIdx = getTileSideIndex(tile.id, boardSize)
        const r = calculateTileRent(
          tile,
          state.owners,
          7,
          state.houses,
          state.mortgaged,
          state.rentBoostByPlayer,
          state.embargoedGroups,
          null,
          state.skillRentBoostByPlayer,
          state.rentPhase ?? 1,
          state.complexInvestors,
          Boolean(tile.group && teamOwnsFullColorGroup(state, oid, tile.group)),
          { config: state.config, monumentPrices: state.monumentPrices },
        )
        if (oid === currentPlayer.id || isTeammate(state, currentPlayer.id, oid)) {
          sideTeamRent[sIdx] += r
        } else {
          sideOppRent[sIdx] += r
        }
      }
      let bestSide: 0 | 1 | 2 | 3 = 0
      let bestMode: 'boom' | 'recession' = 'boom'
      let bestScore = -1
      for (const sIdx of [0, 1, 2, 3] as const) {
        const boomScore = sideTeamRent[sIdx] - sideOppRent[sIdx] * 0.6
        if (boomScore > bestScore) {
          bestScore = boomScore
          bestSide = sIdx
          bestMode = 'boom'
        }
        const recScore = sideOppRent[sIdx] - sideTeamRent[sIdx] * 0.6
        if (recScore > bestScore) {
          bestScore = recScore
          bestSide = sIdx
          bestMode = 'recession'
        }
      }
      return {
        type: 'RESOLVE_SPECIAL_ACTION',
        playerId: currentPlayer.id,
        sideIndex: bestSide,
        economyMode: bestMode,
      }
    }

    if (special.kind === 'airport_teleport') {
      const otherAirports = tiles.filter(
        (t) => t.type === 'railroad' && t.id !== special.tileId && state.owners[t.id] === currentPlayer.id,
      )
      if (otherAirports.length === 0) {
        return { type: 'SKIP_SPECIAL_ACTION', playerId: currentPlayer.id }
      }
      const boardSize = tiles.length
      const scoreAirportZone = (airportTileId: number): number => {
        let score = 0
        for (let step = 2; step <= 12; step += 1) {
          const lookId = (airportTileId + step) % boardSize
          const lookTile = tiles[lookId]
          if (!lookTile) continue
          if (lookTile.type === 'go_to_jail') {
            score -= 22
            continue
          }
          if (!isOwnableTile(lookTile)) continue
          const oid = state.owners[lookTile.id]
          if (!oid) {
            const price = lookTile.price ?? 120
            if (currentPlayer.cash >= price + 150) {
              score += 18
            }
          } else if (oid !== currentPlayer.id && !isTeammate(state, currentPlayer.id, oid)) {
            const rent = calculateTileRent(
              lookTile,
              state.owners,
              7,
              state.houses,
              state.mortgaged,
              state.rentBoostByPlayer,
              state.embargoedGroups,
              null,
              state.skillRentBoostByPlayer,
              state.rentPhase ?? 1,
              state.complexInvestors,
              Boolean(lookTile.group && teamOwnsFullColorGroup(state, oid, lookTile.group)),
              { config: state.config, festivalTileId: state.festivalTileId, districtEconomy: state.districtEconomy, monumentPrices: state.monumentPrices },
            )
            score -= Math.min(80, Math.round(rent * 0.28))
          }
        }
        return score
      }

      const stayScore = scoreAirportZone(special.tileId)
      let bestTargetId: number | null = null
      let bestScore = stayScore + 12
      for (const ap of otherAirports) {
        const s = scoreAirportZone(ap.id)
        if (s > bestScore) {
          bestScore = s
          bestTargetId = ap.id
        }
      }
      if (bestTargetId !== null) {
        return {
          type: 'RESOLVE_SPECIAL_ACTION',
          playerId: currentPlayer.id,
          targetTileId: bestTargetId,
        }
      }
      return { type: 'SKIP_SPECIAL_ACTION', playerId: currentPlayer.id }
    }

    if (special.kind === 'monument_buyout') {
      const buyoutPrice = special.buyoutPrice ?? 300
      const acceptBuyout = currentPlayer.cash - buyoutPrice >= 220
      return {
        type: 'RESOLVE_SPECIAL_ACTION',
        playerId: currentPlayer.id,
        acceptBuyout,
      }
    }
  }

  // 4c. Debt settlement: pay if able, liquidate isolated -> housed properties, else declare bankrupt
  if (state.phase === 'awaiting_debt_settlement' && state.pendingDebt?.playerId === currentPlayer.id) {
    return resolveDebtLiquidationAction(state, currentPlayer.id)
  }

  // 5. End-turn management: Unmortgage -> Build Houses/Hotels -> Emergency Mortgage -> End Turn
  if (state.phase === 'awaiting_end_turn') {
    // 5a. Unmortgage properties when flush with cash
    for (const tile of tiles) {
      if (state.owners[tile.id] === currentPlayer.id && state.mortgaged[tile.id]) {
        const check = canUnmortgageProperty(state, currentPlayer.id, tile.id)
        if (check.ok && currentPlayer.cash - check.cost >= UNMORTGAGE_CASH_RESERVE) {
          return { type: 'UNMORTGAGE_PROPERTY', playerId: currentPlayer.id, tileId: tile.id }
        }
      }
    }

    // 5b. Build houses/hotels evenly on complete team/own color groups or Mall while keeping reserve
    for (const tile of tiles) {
      const tileOwnerId = state.owners[tile.id]
      if (
        tileOwnerId &&
        (tileOwnerId === currentPlayer.id || isTeammate(state, currentPlayer.id, tileOwnerId)) &&
        (tile.type === 'property' || tile.type === 'commercial_hub')
      ) {
        const useDiscount =
          (currentPlayer.buildDiscountCards ?? 0) > 0 && (tile.houseCost ?? 100) >= 100
        const check = canBuildHouse(state, currentPlayer.id, tile.id, useDiscount)
        const ownerCost = check.ownerCost ?? check.cost
        if (check.ok && currentPlayer.cash - ownerCost >= BUILD_CASH_RESERVE) {
          return {
            type: 'BUILD_HOUSE',
            playerId: currentPlayer.id,
            tileId: tile.id,
            useDiscount,
          }
        }
      }
    }

    // 5c. Emergency liquidity: mortgage isolated properties if dangerously low on cash
    if (currentPlayer.cash < 80) {
      for (const tile of tiles) {
        if (state.owners[tile.id] === currentPlayer.id) {
          const isComplete = tile.group
            ? teamOwnsFullColorGroup(state, currentPlayer.id, tile.group)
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

export function getPendingHumanActorId(state: GameState): string | null {
  if (state.phase === 'game_over') return null

  if (state.phase === 'choosing_skills') {
    const unpickedHuman = state.players.find(
      (p) => !p.bankrupt && !p.isBot && (!p.passiveSkill || !p.activeSkill),
    )
    return unpickedHuman?.id ?? null
  }

  if (state.pendingTrade) {
    const recipient = state.players.find((p) => p.id === state.pendingTrade!.toPlayerId)
    return recipient && !recipient.isBot && !recipient.bankrupt ? recipient.id : null
  }

  if (state.pendingAmnesty) {
    const responder = state.players.find((p) => p.id === state.pendingAmnesty!.responderId)
    return responder && !responder.isBot && !responder.bankrupt ? responder.id : null
  }

  if (state.pendingCodingChallenge) {
    const actor = state.players.find((p) => p.id === state.pendingCodingChallenge!.playerId)
    return actor && !actor.isBot && !actor.bankrupt ? actor.id : null
  }

  if (state.pendingDuel) {
    const duel = state.pendingDuel
    const challenger = state.players.find((p) => p.id === duel.challengerId)
    const target = state.players.find((p) => p.id === duel.targetId)
    if (duel.status === 'proposed') {
      return target && !target.isBot && !target.bankrupt ? target.id : null
    }
    if (duel.status === 'choosing') {
      if (duel.mode === 'coding') {
        if (challenger && !challenger.isBot && (duel.challengerAnswerIndex ?? null) === null) {
          return challenger.id
        }
        if (target && !target.isBot && (duel.targetAnswerIndex ?? null) === null) {
          return target.id
        }
        return null
      }
      if (challenger && !challenger.isBot && !duel.challengerChoice) return challenger.id
      if (target && !target.isBot && !duel.targetChoice) return target.id
      return null
    }
    if (duel.status === 'resolved') {
      if (challenger && !challenger.isBot) return challenger.id
      if (target && !target.isBot) return target.id
      return null
    }
  }

  if (state.phase === 'awaiting_auction' && state.auction) {
    const bidder = state.players[state.auction.currentBidderIndex]
    return bidder && !bidder.isBot && !bidder.bankrupt ? bidder.id : null
  }

  const currentPlayer = state.players[state.currentPlayerIndex]
  if (!currentPlayer || currentPlayer.isBot || currentPlayer.bankrupt) return null
  return currentPlayer.id
}

/**
 * Returns true when the acting player is resolving debt or facing a rent/bill
 * that threatens immediate bankruptcy, so AFK timers must not pressure or rush them.
 */
export function isActorOnBrinkOfBankruptcy(state: GameState, actorId: string): boolean {
  if (
    state.phase === 'awaiting_debt_settlement' ||
    Boolean(state.pendingDebt) ||
    Boolean(state.pendingAmnesty)
  ) {
    return true
  }
  const actor = state.players.find((p) => p.id === actorId)
  if (!actor || actor.bankrupt) return false
  if (
    state.phase === 'awaiting_rent_decision' &&
    state.pendingRent?.playerId === actorId &&
    state.pendingRent.amount >= actor.cash
  ) {
    return true
  }
  return false
}

/**
 * AFK 30-second auto-play policy:
 * Automatically rolls dice (and finishes any consecutive double re-rolls),
 * resolves mandatory cards/rent/debts, declines ALL purchases/bids/investments,
 * and ends the turn without building or buying anything.
 */
export function decideAfkTurnAction(state: GameState): GameAction | null {
  if (state.phase === 'game_over') return null

  if (state.phase === 'choosing_skills') {
    const unpickedHuman = state.players.find(
      (p) => !p.bankrupt && !p.isBot && (!p.passiveSkill || !p.activeSkill),
    )
    if (!unpickedHuman) return null
    const idx = Math.max(0, state.players.findIndex((p) => p.id === unpickedHuman.id))
    return {
      type: 'SELECT_PLAYER_SKILLS',
      playerId: unpickedHuman.id,
      passiveSkill: PASSIVE_SKILLS[(idx * 3 + 1) % PASSIVE_SKILLS.length].id,
      activeSkill: ACTIVE_SKILLS[(idx * 5 + 2) % ACTIVE_SKILLS.length].id,
    }
  }

  if (state.pendingTrade) {
    const recipient = state.players.find((p) => p.id === state.pendingTrade!.toPlayerId)
    if (!recipient || recipient.isBot || recipient.bankrupt) return null
    return { type: 'REJECT_TRADE', playerId: recipient.id }
  }

  if (state.pendingAmnesty) {
    const responder = state.players.find((p) => p.id === state.pendingAmnesty!.responderId)
    if (!responder || responder.isBot || responder.bankrupt) return null
    return { type: 'REJECT_AMNESTY', playerId: responder.id }
  }

  if (state.phase === 'awaiting_auction' && state.auction) {
    const bidder = state.players[state.auction.currentBidderIndex]
    if (!bidder || bidder.isBot || bidder.bankrupt) return null
    return { type: 'PASS_AUCTION', playerId: bidder.id }
  }

  const currentPlayer = state.players[state.currentPlayerIndex]
  if (!currentPlayer || currentPlayer.isBot || currentPlayer.bankrupt) {
    return null
  }

  if (state.phase === 'determining_order' || state.phase === 'awaiting_roll') {
    return { type: 'ROLL_DICE', playerId: currentPlayer.id }
  }

  if (state.phase === 'awaiting_decision' && state.pendingPropertyTileId !== null) {
    return {
      type: 'SKIP_PROPERTY',
      playerId: currentPlayer.id,
      tileId: state.pendingPropertyTileId,
    }
  }

  if (
    state.phase === 'awaiting_investment_decision' &&
    state.pendingInvestmentOffer?.playerId === currentPlayer.id
  ) {
    return { type: 'RESPOND_INVESTMENT_OFFER', playerId: currentPlayer.id, sharePercent: 0 }
  }

  if (
    state.phase === 'awaiting_card_reveal' &&
    state.pendingDrawnCard?.playerId === currentPlayer.id
  ) {
    return { type: 'APPLY_DRAWN_CARD', playerId: currentPlayer.id }
  }

  if (state.phase === 'awaiting_rent_decision' && state.pendingRent?.playerId === currentPlayer.id) {
    return { type: 'PAY_NORMAL_RENT', playerId: currentPlayer.id }
  }

  if (state.phase === 'awaiting_free_parking') {
    return { type: 'FREE_PARKING_TAKE_POT', playerId: currentPlayer.id }
  }

  if (
    state.phase === 'awaiting_card_target' &&
    state.pendingCardAction?.playerId === currentPlayer.id
  ) {
    return { type: 'SKIP_CARD_ACTION', playerId: currentPlayer.id }
  }

  if (state.phase === 'awaiting_debt_settlement' && state.pendingDebt?.playerId === currentPlayer.id) {
    return resolveDebtLiquidationAction(state, currentPlayer.id)
  }

  if (state.phase === 'awaiting_end_turn') {
    return { type: 'END_TURN', playerId: currentPlayer.id }
  }

  return null
}
