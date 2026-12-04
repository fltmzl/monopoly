import {
  BOARD_SIZE,
  BOARD_TILES,
  JAIL_TILE_ID,
  MAX_PLAYERS,
  MIN_PLAYERS,
  getTileById,
  isOwnableTile,
  isTileLockedByCountryBuyFirst,
  normalizeGameConfig,
  pickUnusedColor,
} from './boardData'
import { CHANCE_CARDS, COMMUNITY_CHEST_CARDS } from './cards'
import type {
  AuctionState,
  CardDeckType,
  GameAction,
  GameCard,
  GameConfig,
  GameEvent,
  GameState,
  PendingDebt,
  Player,
  PlayerSetupConfig,
  ReducerResult,
  Tile,
  TradeOffer,
} from './types'

const MAX_LOGS = 40
export const AUCTION_MIN_STEP = 10

let tradeCounter = 1

function appendLog(logs: string[], entry: string): string[] {
  const next = [entry, ...logs]
  return next.length > MAX_LOGS ? next.slice(0, MAX_LOGS) : next
}

function rollSingleDie(): number {
  return Math.floor(Math.random() * 6) + 1
}

function createDeckOrder(length: number, shuffle: boolean): number[] {
  const order = Array.from({ length }, (_, idx) => idx)
  if (!shuffle) return order
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order
}

function countOwnedByType(
  owners: Record<number, string>,
  ownerId: string,
  type: Tile['type'],
): number {
  let count = 0
  for (const tile of BOARD_TILES) {
    if (tile.type === type && owners[tile.id] === ownerId) {
      count += 1
    }
  }
  return count
}

export function ownsFullColorGroup(
  owners: Record<number, string>,
  ownerId: string,
  group: Tile['group'],
): boolean {
  if (!group) return false
  const groupTiles = BOARD_TILES.filter((t) => t.group === group)
  return groupTiles.length > 0 && groupTiles.every((t) => owners[t.id] === ownerId)
}

export function getColorGroupTiles(group: Tile['group']): Tile[] {
  if (!group) return []
  return BOARD_TILES.filter((t) => t.group === group)
}

export function calculateTileRent(
  tile: Tile,
  owners: Record<number, string>,
  diceTotal: number,
  houses: Record<number, number> = {},
  mortgaged: Record<number, boolean> = {},
): number {
  const ownerId = owners[tile.id]
  if (!ownerId || mortgaged[tile.id]) return 0

  if (tile.type === 'property') {
    const level = Math.max(0, Math.min(5, houses[tile.id] ?? 0))
    const base = tile.baseRent ?? 0
    if (level > 0) {
      const levels = tile.rentLevels ?? [
        base,
        base * 4,
        base * 11,
        base * 24,
        base * 35,
        base * 48,
      ]
      return levels[level] ?? base
    }
    return ownsFullColorGroup(owners, ownerId, tile.group) ? base * 2 : base
  }

  if (tile.type === 'railroad') {
    const count = countOwnedByType(owners, ownerId, 'railroad')
    return 25 * Math.pow(2, Math.max(0, count - 1))
  }

  if (tile.type === 'utility') {
    const count = countOwnedByType(owners, ownerId, 'utility')
    return diceTotal * (count >= 2 ? 10 : 4)
  }

  return 0
}

export function canBuildHouse(
  state: GameState,
  playerId: string,
  tileId: number,
): { ok: boolean; reason?: string; cost: number; nextLevel: number } {
  const tile = getTileById(tileId)
  const cost = tile.houseCost ?? 100
  const currLevel = state.houses[tileId] ?? 0

  if (tile.type !== 'property' || !tile.group) {
    return { ok: false, reason: 'Bukan petak properti.', cost, nextLevel: currLevel }
  }
  if (state.owners[tileId] !== playerId) {
    return { ok: false, reason: 'Bukan milikmu.', cost, nextLevel: currLevel }
  }
  if (!ownsFullColorGroup(state.owners, playerId, tile.group)) {
    return { ok: false, reason: 'Harus punya 1 komplek warna lengkap.', cost, nextLevel: currLevel }
  }
  const groupTiles = getColorGroupTiles(tile.group)
  if (groupTiles.some((t) => state.mortgaged[t.id])) {
    return { ok: false, reason: 'Ada properti komplek ini yang sedang digadai.', cost, nextLevel: currLevel }
  }
  if (currLevel >= 5) {
    return { ok: false, reason: 'Sudah maksimal (Hotel).', cost, nextLevel: currLevel }
  }
  const minLevel = Math.min(...groupTiles.map((t) => state.houses[t.id] ?? 0))
  if (currLevel > minLevel) {
    return {
      ok: false,
      reason: 'Harus bangun merata di komplek warna ini.',
      cost,
      nextLevel: currLevel,
    }
  }
  const player = state.players.find((p) => p.id === playerId)
  if (!player || player.cash < cost) {
    return { ok: false, reason: `Uang kurang ($${cost}).`, cost, nextLevel: currLevel }
  }

  return { ok: true, cost, nextLevel: currLevel + 1 }
}

export function canBuildGroupHouses(
  state: GameState,
  playerId: string,
  group: Tile['group'],
): {
  ok: boolean
  reason?: string
  tileIds: number[]
  totalCost: number
  nextLevel: number
  isCatchUp: boolean
} {
  if (!group) {
    return { ok: false, reason: 'Tidak memiliki grup warna.', tileIds: [], totalCost: 0, nextLevel: 0, isCatchUp: false }
  }
  const groupTiles = getColorGroupTiles(group)
  if (!ownsFullColorGroup(state.owners, playerId, group)) {
    return {
      ok: false,
      reason: 'Harus punya 1 komplek warna lengkap.',
      tileIds: [],
      totalCost: 0,
      nextLevel: 0,
      isCatchUp: false,
    }
  }
  if (groupTiles.some((t) => state.mortgaged[t.id])) {
    return {
      ok: false,
      reason: 'Ada properti komplek ini yang sedang digadai.',
      tileIds: [],
      totalCost: 0,
      nextLevel: 0,
      isCatchUp: false,
    }
  }
  const minLevel = Math.min(...groupTiles.map((t) => state.houses[t.id] ?? 0))
  if (minLevel >= 5) {
    return {
      ok: false,
      reason: 'Komplek ini sudah maksimal (Hotel semua).',
      tileIds: [],
      totalCost: 0,
      nextLevel: 5,
      isCatchUp: false,
    }
  }
  const targetTiles = groupTiles.filter((t) => (state.houses[t.id] ?? 0) === minLevel)
  const totalCost = targetTiles.reduce((sum, t) => sum + (t.houseCost ?? 100), 0)
  const player = state.players.find((p) => p.id === playerId)
  const isCatchUp = targetTiles.length < groupTiles.length

  if (!player || player.cash < totalCost) {
    return {
      ok: false,
      reason: `Uang kurang ($${totalCost}).`,
      tileIds: targetTiles.map((t) => t.id),
      totalCost,
      nextLevel: minLevel + 1,
      isCatchUp,
    }
  }

  return {
    ok: true,
    tileIds: targetTiles.map((t) => t.id),
    totalCost,
    nextLevel: minLevel + 1,
    isCatchUp,
  }
}

export function canSellHouse(
  state: GameState,
  playerId: string,
  tileId: number,
): { ok: boolean; reason?: string; refund: number; nextLevel: number } {
  const tile = getTileById(tileId)
  const refund = Math.floor((tile.houseCost ?? 100) / 2)
  const currLevel = state.houses[tileId] ?? 0

  if (tile.type !== 'property' || !tile.group || state.owners[tileId] !== playerId) {
    return { ok: false, reason: 'Bukan propertimu.', refund, nextLevel: currLevel }
  }
  if (currLevel <= 0) {
    return { ok: false, reason: 'Belum ada bangunan.', refund, nextLevel: currLevel }
  }
  const groupTiles = getColorGroupTiles(tile.group)
  const maxLevel = Math.max(...groupTiles.map((t) => state.houses[t.id] ?? 0))
  if (currLevel < maxLevel) {
    return {
      ok: false,
      reason: 'Jual bangunan harus merata dari yang tertinggi di komplek.',
      refund,
      nextLevel: currLevel,
    }
  }

  return { ok: true, refund, nextLevel: currLevel - 1 }
}

export function canMortgageProperty(
  state: GameState,
  playerId: string,
  tileId: number,
): { ok: boolean; reason?: string; amount: number } {
  const tile = getTileById(tileId)
  const amount = tile.mortgageValue ?? Math.floor((tile.price ?? 0) / 2)

  if (!isOwnableTile(tile) || state.owners[tileId] !== playerId) {
    return { ok: false, reason: 'Bukan milikmu.', amount }
  }
  if (state.mortgaged[tileId]) {
    return { ok: false, reason: 'Sudah tergadai.', amount }
  }
  if (tile.group) {
    const groupTiles = getColorGroupTiles(tile.group)
    if (groupTiles.some((t) => (state.houses[t.id] ?? 0) > 0)) {
      return { ok: false, reason: 'Jual semua rumah di komplek ini sebelum menggadai.', amount }
    }
  } else if ((state.houses[tileId] ?? 0) > 0) {
    return { ok: false, reason: 'Jual bangunan dulu.', amount }
  }

  return { ok: true, amount }
}

/**
 * Total cash a player can raise immediately from current cash + selling all buildings + mortgaging unmortgaged tiles.
 */
export function calculateMaxLiquidationCash(state: GameState, playerId: string): number {
  const player = state.players.find((p) => p.id === playerId)
  if (!player) return 0
  let total = player.cash
  for (const [tidStr, ownerId] of Object.entries(state.owners)) {
    if (ownerId !== playerId) continue
    const tid = Number(tidStr)
    const tile = getTileById(tid)
    const houses = state.houses[tid] ?? 0
    if (tile.type === 'property' && houses > 0) {
      total += houses * Math.floor((tile.houseCost ?? 100) / 2)
    }
    if (!state.mortgaged[tid]) {
      total += tile.mortgageValue ?? Math.floor((tile.price ?? 0) / 2)
    }
  }
  return total
}

function canManageLiquidAssetsPhase(phase: GameState['phase']): boolean {
  return (
    phase === 'awaiting_roll' ||
    phase === 'awaiting_end_turn' ||
    phase === 'awaiting_debt_settlement'
  )
}

export function canUnmortgageProperty(
  state: GameState,
  playerId: string,
  tileId: number,
): { ok: boolean; reason?: string; cost: number } {
  const tile = getTileById(tileId)
  const mortgageVal = tile.mortgageValue ?? Math.floor((tile.price ?? 0) / 2)
  const cost = Math.ceil(mortgageVal * 1.1)

  if (!isOwnableTile(tile) || state.owners[tileId] !== playerId) {
    return { ok: false, reason: 'Bukan milikmu.', cost }
  }
  if (!state.mortgaged[tileId]) {
    return { ok: false, reason: 'Tidak sedang digadai.', cost }
  }
  const player = state.players.find((p) => p.id === playerId)
  if (!player || player.cash < cost) {
    return { ok: false, reason: `Uang tebus kurang ($${cost}).`, cost }
  }

  return { ok: true, cost }
}

function findNextActivePlayerIndex(players: Player[], fromIndex: number): number {
  const total = players.length
  for (let offset = 1; offset <= total; offset += 1) {
    const candidate = (fromIndex + offset) % total
    if (!players[candidate].bankrupt) {
      return candidate
    }
  }
  return fromIndex
}

function checkWinner(players: Player[]): Player | null {
  const active = players.filter((p) => !p.bankrupt)
  return active.length === 1 ? active[0] : null
}

function settleBankruptcy(
  players: Player[],
  owners: Record<number, string>,
  houses: Record<number, number>,
  mortgaged: Record<number, boolean>,
  bankruptPlayerId: string,
  creditorId?: string,
): {
  players: Player[]
  owners: Record<number, string>
  houses: Record<number, number>
  mortgaged: Record<number, boolean>
} {
  const bankruptPlayer = players.find((p) => p.id === bankruptPlayerId)
  const transferredJailCards = creditorId ? (bankruptPlayer?.jailCards ?? 0) : 0

  const nextPlayers = players.map((p) => {
    if (p.id === bankruptPlayerId) {
      return { ...p, cash: 0, jailCards: 0, bankrupt: true }
    }
    if (creditorId && p.id === creditorId && transferredJailCards > 0) {
      return { ...p, jailCards: p.jailCards + transferredJailCards }
    }
    return p
  })

  const nextOwners: Record<number, string> = {}
  const nextHouses: Record<number, number> = { ...houses }
  const nextMortgaged: Record<number, boolean> = { ...mortgaged }

  for (const [tileIdStr, owner] of Object.entries(owners)) {
    const tileId = Number(tileIdStr)
    if (owner === bankruptPlayerId) {
      if (creditorId) {
        nextOwners[tileId] = creditorId
      } else {
        delete nextHouses[tileId]
        delete nextMortgaged[tileId]
      }
    } else {
      nextOwners[tileId] = owner
    }
  }
  return { players: nextPlayers, owners: nextOwners, houses: nextHouses, mortgaged: nextMortgaged }
}

function computeGoPayout(config: GameConfig, passedGo: boolean, landedTileId: number): number {
  if (!passedGo) return 0
  if (config.doubleGoBonus && landedTileId === 0) {
    return config.goSalary * 2
  }
  return config.goSalary
}

function isPlayerBlockedFirstRound(state: GameState, player: Player): boolean {
  return Boolean(state.config.firstRoundSafe && player.laps < 1)
}

export function createInitialGameState(
  setups: PlayerSetupConfig[],
  options?: { shuffleDecks?: boolean; config?: Partial<GameConfig> },
): GameState {
  if (setups.length < MIN_PLAYERS || setups.length > MAX_PLAYERS) {
    throw new Error(`Monopoly supports between ${MIN_PLAYERS} and ${MAX_PLAYERS} players.`)
  }

  const shuffle = options?.shuffleDecks ?? true
  const config = normalizeGameConfig(options?.config)
  const assignedColors: string[] = []
  const players: Player[] = setups.map((s) => {
    const uniqueColor = pickUnusedColor(assignedColors, s.color)
    assignedColors.push(uniqueColor)
    return {
      id: s.id,
      name: s.name,
      isBot: s.isBot,
      color: uniqueColor,
      token: s.token,
      cash: config.startingCash,
      position: 0,
      laps: 0,
      inJail: false,
      jailTurns: 0,
      jailCards: 0,
      bankrupt: false,
    }
  })

  const determineOrder = config.rollForOrder
  return {
    config,
    freeParkingPot: 0,
    players,
    currentPlayerIndex: 0,
    phase: determineOrder ? 'determining_order' : 'awaiting_roll',
    orderRoll: determineOrder
      ? {
          contenderIds: players.map((p) => p.id),
          rolls: {},
          round: 1,
        }
      : null,
    turnNumber: 1,
    lastDice: null,
    doublesCount: 0,
    owners: {},
    houses: {},
    mortgaged: {},
    pendingPropertyTileId: null,
    auction: null,
    pendingTrade: null,
    pendingDebt: null,
    chanceOrder: createDeckOrder(CHANCE_CARDS.length, shuffle),
    communityChestOrder: createDeckOrder(COMMUNITY_CHEST_CARDS.length, shuffle),
    chanceCursor: 0,
    communityChestCursor: 0,
    lastDrawnCard: null,
    winnerId: null,
    logs: [
      determineOrder
        ? `Adu dadu penentu urutan dimulai! ${players[0].name} melempar dadu pertama.`
        : `Permainan dimulai! Giliran ${players[0].name} melempar dadu.`,
    ],
  }
}

function finalizeTurnOrBankruptAdvance(
  state: GameState,
  events: GameEvent[],
  currentPlayerIndex: number,
  currentTurnNumber: number,
  currentPhase: GameState['phase'],
  currentDoublesCount: number,
): GameState {
  const currentAfter = state.players[currentPlayerIndex]
  let nextPlayerIndex = currentPlayerIndex
  let nextTurnNumber = currentTurnNumber
  let nextPhase = currentPhase
  let nextDoublesCount = currentDoublesCount
  let logs = state.logs

  if (currentAfter?.bankrupt && nextPhase !== 'game_over') {
    nextPlayerIndex = findNextActivePlayerIndex(state.players, currentPlayerIndex)
    nextTurnNumber += 1
    nextPhase = 'awaiting_roll'
    nextDoublesCount = 0
    const nextPlayer = state.players[nextPlayerIndex]
    events.push({
      type: 'TURN_ENDED',
      fromPlayerId: currentAfter.id,
      nextPlayerId: nextPlayer.id,
      turnNumber: nextTurnNumber,
    })
    logs = appendLog(logs, `Giliran ${nextPlayer.name} melempar dadu.`)
  }

  return {
    ...state,
    currentPlayerIndex: nextPlayerIndex,
    turnNumber: nextTurnNumber,
    phase: nextPhase,
    doublesCount: nextDoublesCount,
    logs,
  }
}

export function gameReducer(state: GameState, action: GameAction): ReducerResult {
  if (state.phase === 'game_over') {
    return { state, events: [] }
  }

  // Trades can be responded to by recipient (or cancelled by proposer) regardless of turn owner
  if (
    action.type === 'ACCEPT_TRADE' ||
    action.type === 'REJECT_TRADE' ||
    action.type === 'COUNTER_TRADE'
  ) {
    if (!state.pendingTrade) return { state, events: [] }
    if (action.type === 'ACCEPT_TRADE') return handleAcceptTrade(state, action.playerId)
    if (action.type === 'REJECT_TRADE') return handleRejectTrade(state, action.playerId)
    return handleCounterTrade(state, action)
  }

  // Pending trade blocks regular turn actions except cancelling/responding to trade
  if (state.pendingTrade) {
    return { state, events: [] }
  }

  // Auction turns rotate among active non-passed bidders
  if (state.phase === 'awaiting_auction') {
    if (!state.auction) return { state, events: [] }
    if (action.type === 'PLACE_BID') {
      return handlePlaceBid(state, action.playerId, action.amount)
    }
    if (action.type === 'PASS_AUCTION') {
      return handlePassAuction(state, action.playerId)
    }
    return { state, events: [] }
  }

  // Normal turn-gated actions
  const currentPlayer = state.players[state.currentPlayerIndex]
  if (!currentPlayer || currentPlayer.bankrupt || currentPlayer.id !== action.playerId) {
    return { state, events: [] }
  }

  switch (action.type) {
    case 'ROLL_DICE':
      return handleRollDice(state, currentPlayer, action.forcedDice)
    case 'PAY_JAIL_BAIL':
      return handlePayJailBail(state, currentPlayer)
    case 'USE_JAIL_CARD':
      return handleUseJailCard(state, currentPlayer)
    case 'BUY_PROPERTY':
      return handleBuyProperty(state, currentPlayer, action.tileId)
    case 'SKIP_PROPERTY':
      return handleSkipProperty(state, currentPlayer, action.tileId)
    case 'BUILD_HOUSE':
      return handleBuildHouse(state, currentPlayer, action.tileId)
    case 'BUILD_GROUP_HOUSES':
      return handleBuildGroupHouses(state, currentPlayer, action.group)
    case 'SELL_HOUSE':
      return handleSellHouse(state, currentPlayer, action.tileId)
    case 'MORTGAGE_PROPERTY':
      return handleMortgageProperty(state, currentPlayer, action.tileId)
    case 'UNMORTGAGE_PROPERTY':
      return handleUnmortgageProperty(state, currentPlayer, action.tileId)
    case 'PROPOSE_TRADE':
      return handleProposeTrade(state, currentPlayer, action)
    case 'FREE_PARKING_TAKE_POT':
      return handleFreeParkingTakePot(state, currentPlayer)
    case 'FREE_PARKING_TELEPORT':
      return handleFreeParkingTeleport(state, currentPlayer, action.targetTileId)
    case 'PAY_DEBT':
      return handlePayDebt(state, currentPlayer)
    case 'DECLARE_BANKRUPT':
      return handleDeclareBankrupt(state, currentPlayer)
    case 'END_TURN':
      return handleEndTurn(state, currentPlayer)
    default:
      return { state, events: [] }
  }
}

function handlePayJailBail(state: GameState, currentPlayer: Player): ReducerResult {
  const bailCost = state.config.jailBailCost
  if (
    state.phase !== 'awaiting_roll' ||
    !currentPlayer.inJail ||
    currentPlayer.cash < bailCost
  ) {
    return { state, events: [] }
  }

  const nextPlayers = state.players.map((p) =>
    p.id === currentPlayer.id
      ? { ...p, cash: p.cash - bailCost, inJail: false, jailTurns: 0 }
      : p,
  )
  const nextPot = state.config.freeParkingJackpot ? state.freeParkingPot + bailCost : state.freeParkingPot

  const events: GameEvent[] = [
    { type: 'JAIL_BAIL_PAID', playerId: currentPlayer.id, amount: bailCost },
    { type: 'FREED_FROM_JAIL', playerId: currentPlayer.id, method: 'bail' },
  ]
  const logs = appendLog(
    state.logs,
    `${currentPlayer.name} membayar denda $${bailCost} dan bebas dari Penjara!`,
  )

  return {
    state: {
      ...state,
      players: nextPlayers,
      freeParkingPot: nextPot,
      logs,
    },
    events,
  }
}

function handleUseJailCard(state: GameState, currentPlayer: Player): ReducerResult {
  if (state.phase !== 'awaiting_roll' || !currentPlayer.inJail || currentPlayer.jailCards <= 0) {
    return { state, events: [] }
  }

  const nextPlayers = state.players.map((p) =>
    p.id === currentPlayer.id
      ? { ...p, jailCards: p.jailCards - 1, inJail: false, jailTurns: 0 }
      : p,
  )

  const events: GameEvent[] = [
    { type: 'FREED_FROM_JAIL', playerId: currentPlayer.id, method: 'card' },
  ]
  const logs = appendLog(
    state.logs,
    `${currentPlayer.name} menggunakan Kartu Bebas Penjara dan langsung bebas!`,
  )

  return {
    state: {
      ...state,
      players: nextPlayers,
      logs,
    },
    events,
  }
}

function handleDeterminingOrderRoll(
  state: GameState,
  currentPlayer: Player,
  forcedDice?: [number, number],
): ReducerResult {
  const orderRoll = state.orderRoll
  if (!orderRoll || !orderRoll.contenderIds.includes(currentPlayer.id)) {
    return { state, events: [] }
  }

  const d1 = forcedDice ? forcedDice[0] : rollSingleDie()
  const d2 = forcedDice ? forcedDice[1] : rollSingleDie()
  const dice: [number, number] = [d1, d2]
  const total = d1 + d2
  const nextRolls = {
    ...orderRoll.rolls,
    [currentPlayer.id]: { dice, total },
  }

  const events: GameEvent[] = [
    {
      type: 'DICE_ROLLED',
      playerId: currentPlayer.id,
      dice,
      isDouble: d1 === d2,
      doublesCount: 0,
    },
    {
      type: 'ORDER_ROLL_RECORDED',
      playerId: currentPlayer.id,
      dice,
      total,
      round: orderRoll.round,
    },
  ]

  const unrolled = orderRoll.contenderIds.filter((id) => !nextRolls[id])
  if (unrolled.length > 0) {
    const curPos = orderRoll.contenderIds.indexOf(currentPlayer.id)
    let nextContenderId = unrolled[0]
    for (let offset = 1; offset <= orderRoll.contenderIds.length; offset += 1) {
      const candidateId =
        orderRoll.contenderIds[(curPos + offset) % orderRoll.contenderIds.length]
      if (!nextRolls[candidateId]) {
        nextContenderId = candidateId
        break
      }
    }
    const nextIdx = state.players.findIndex((p) => p.id === nextContenderId)
    const nextPlayer = state.players[nextIdx]
    const logs = appendLog(
      state.logs,
      `${currentPlayer.name} melempar ${d1} + ${d2} = ${total}. Giliran ${nextPlayer.name} mengundi!`,
    )
    return {
      state: {
        ...state,
        orderRoll: { ...orderRoll, rolls: nextRolls },
        currentPlayerIndex: nextIdx,
        lastDice: dice,
        doublesCount: 0,
        logs,
      },
      events,
    }
  }

  // Everyone in contenderIds rolled: find highest score
  let maxTotal = -1
  for (const id of orderRoll.contenderIds) {
    maxTotal = Math.max(maxTotal, nextRolls[id].total)
  }
  const winners = orderRoll.contenderIds.filter((id) => nextRolls[id].total === maxTotal)

  if (winners.length === 1) {
    const winnerId = winners[0]
    const winnerIdx = state.players.findIndex((p) => p.id === winnerId)
    const winnerPlayer = state.players[winnerIdx]
    events.push({
      type: 'ORDER_DETERMINED',
      winnerId,
      highestTotal: maxTotal,
    })
    const logs = appendLog(
      state.logs,
      `${currentPlayer.name} melempar ${d1} + ${d2} = ${total}. ${winnerPlayer.name} tertinggi (${maxTotal}) dan mendapat giliran pertama!`,
    )
    return {
      state: {
        ...state,
        phase: 'awaiting_roll',
        orderRoll: null,
        currentPlayerIndex: winnerIdx,
        turnNumber: 1,
        lastDice: dice,
        doublesCount: 0,
        logs,
      },
      events,
    }
  }

  // Tie-breaker round among highest scorers
  const nextRound = orderRoll.round + 1
  const firstTieIdx = state.players.findIndex((p) => p.id === winners[0])
  const winnerNames = winners
    .map((id) => state.players.find((p) => p.id === id)?.name ?? id)
    .join(', ')
  events.push({
    type: 'ORDER_TIEBREAKER',
    contenderIds: winners,
    highestTotal: maxTotal,
    round: nextRound,
  })
  const logs = appendLog(
    state.logs,
    `${currentPlayer.name} melempar ${d1} + ${d2} = ${total}. Seri di angka ${maxTotal} (${winnerNames})! Ronde ulang #${nextRound}.`,
  )
  return {
    state: {
      ...state,
      phase: 'determining_order',
      orderRoll: {
        contenderIds: winners,
        rolls: {},
        round: nextRound,
      },
      currentPlayerIndex: firstTieIdx,
      lastDice: dice,
      doublesCount: 0,
      logs,
    },
    events,
  }
}

function handleRollDice(
  state: GameState,
  currentPlayer: Player,
  forcedDice?: [number, number],
): ReducerResult {
  if (state.phase === 'determining_order') {
    return handleDeterminingOrderRoll(state, currentPlayer, forcedDice)
  }

  if (state.phase !== 'awaiting_roll') {
    return { state, events: [] }
  }

  const d1 = forcedDice ? forcedDice[0] : rollSingleDie()
  const d2 = forcedDice ? forcedDice[1] : rollSingleDie()
  const dice: [number, number] = [d1, d2]
  const diceTotal = d1 + d2
  const isDouble = d1 === d2

  // Jail handling
  if (currentPlayer.inJail) {
    const events: GameEvent[] = [
      {
        type: 'DICE_ROLLED',
        playerId: currentPlayer.id,
        dice,
        isDouble,
        doublesCount: 0,
      },
    ]
    let logs = appendLog(
      state.logs,
      `${currentPlayer.name} (di Penjara) melempar ${d1} + ${d2}${isDouble ? ' — KEMBAR!' : ''}`,
    )

    if (!isDouble) {
      const nextJailTurns = currentPlayer.jailTurns + 1
      if (nextJailTurns < 3) {
        const nextPlayers = state.players.map((p) =>
          p.id === currentPlayer.id ? { ...p, jailTurns: nextJailTurns } : p,
        )
        events.push({
          type: 'INFO_NOTICE',
          playerId: currentPlayer.id,
          tileId: JAIL_TILE_ID,
          message: `Gagal lempar kembar (${nextJailTurns}/3). Tetap di Penjara.`,
        })
        logs = appendLog(
          logs,
          `${currentPlayer.name} gagal kembar (${nextJailTurns}/3) dan tetap di Penjara.`,
        )
        return {
          state: {
            ...state,
            players: nextPlayers,
            phase: 'awaiting_end_turn',
            lastDice: dice,
            doublesCount: 0,
            logs,
          },
          events,
        }
      }

      const bailCost = state.config.jailBailCost
      if (currentPlayer.cash < bailCost) {
        const pendingDebt: PendingDebt = {
          playerId: currentPlayer.id,
          amount: bailCost,
          creditorId: null,
          reasonLabel: `Denda Penjara ($${bailCost})`,
          tileId: JAIL_TILE_ID,
          taxTileId: null,
          nextPhaseAfter: 'awaiting_end_turn',
          jailReleaseDiceTotal: diceTotal,
        }
        events.push({
          type: 'DEBT_INCURRED',
          playerId: currentPlayer.id,
          amount: bailCost,
          creditorId: null,
          reasonLabel: pendingDebt.reasonLabel,
        })
        logs = appendLog(
          logs,
          `${currentPlayer.name} kekurangan uang untuk denda Penjara ($${bailCost}). Jual aset, trade, atau nyatakan bangkrut!`,
        )
        return {
          state: {
            ...state,
            phase: 'awaiting_debt_settlement',
            pendingDebt,
            lastDice: dice,
            doublesCount: 0,
            logs,
          },
          events,
        }
      }

      const freedPlayers = state.players.map((p) =>
        p.id === currentPlayer.id
          ? { ...p, cash: p.cash - bailCost, inJail: false, jailTurns: 0 }
          : p,
      )
      const nextPot = state.config.freeParkingJackpot
        ? state.freeParkingPot + bailCost
        : state.freeParkingPot
      events.push({ type: 'JAIL_BAIL_PAID', playerId: currentPlayer.id, amount: bailCost })
      events.push({ type: 'FREED_FROM_JAIL', playerId: currentPlayer.id, method: 'third_turn' })
      logs = appendLog(
        logs,
        `${currentPlayer.name} membayar denda wajib $${bailCost} (giliran ke-3) dan keluar Penjara!`,
      )

      return resolveBoardMovement(
        {
          ...state,
          players: freedPlayers,
          freeParkingPot: nextPot,
          lastDice: dice,
          doublesCount: 0,
          logs,
        },
        currentPlayer.id,
        dice,
        diceTotal,
        false,
        events,
      )
    }

    const freedPlayers = state.players.map((p) =>
      p.id === currentPlayer.id ? { ...p, inJail: false, jailTurns: 0 } : p,
    )
    events.push({ type: 'FREED_FROM_JAIL', playerId: currentPlayer.id, method: 'double' })
    return resolveBoardMovement(
      { ...state, players: freedPlayers, lastDice: dice, doublesCount: 0, logs },
      currentPlayer.id,
      dice,
      diceTotal,
      false,
      events,
    )
  }

  const rawDoublesCount = isDouble ? state.doublesCount + 1 : 0
  const hitMaxDoubles = !isPlayerBlockedFirstRound(state, currentPlayer) && rawDoublesCount >= 3
  const nextDoublesCount = hitMaxDoubles ? 0 : rawDoublesCount

  const events: GameEvent[] = [
    {
      type: 'DICE_ROLLED',
      playerId: currentPlayer.id,
      dice,
      isDouble,
      doublesCount: nextDoublesCount,
    },
  ]

  let logs = appendLog(
    state.logs,
    `${currentPlayer.name} melempar ${d1} + ${d2} (${diceTotal})${isDouble ? ' — KEMBAR!' : ''}`,
  )

  if (hitMaxDoubles) {
    const jailedPlayers = state.players.map((p) =>
      p.id === currentPlayer.id
        ? { ...p, position: JAIL_TILE_ID, inJail: true, jailTurns: 0 }
        : p,
    )
    events.push({
      type: 'SENT_TO_JAIL',
      playerId: currentPlayer.id,
      fromTileId: currentPlayer.position,
      reason: 'three_doubles',
    })
    logs = appendLog(
      logs,
      `${currentPlayer.name} lempar kembar 3x berturut-turut dan langsung masuk Penjara!`,
    )
    return {
      state: {
        ...state,
        players: jailedPlayers,
        phase: 'awaiting_end_turn',
        lastDice: dice,
        doublesCount: 0,
        pendingPropertyTileId: null,
        logs,
      },
      events,
    }
  }

  return resolveBoardMovement(
    { ...state, lastDice: dice, doublesCount: nextDoublesCount, logs },
    currentPlayer.id,
    dice,
    diceTotal,
    isDouble,
    events,
  )
}

function resolveBoardMovement(
  state: GameState,
  playerId: string,
  dice: [number, number],
  diceTotal: number,
  allowDoubleRollAgain: boolean,
  events: GameEvent[],
): ReducerResult {
  const player = state.players[state.currentPlayerIndex]
  const from = player.position
  const rawNext = from + diceTotal
  const to = ((rawNext % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE
  const passedGo = rawNext >= BOARD_SIZE
  const goPayout = computeGoPayout(state.config, passedGo, to)

  let logs = state.logs
  const players = state.players.map((p) =>
    p.id === playerId
      ? {
          ...p,
          position: to,
          laps: passedGo ? p.laps + 1 : p.laps,
          cash: p.cash + goPayout,
        }
      : p,
  )

  events.push({
    type: 'TOKEN_MOVED',
    playerId,
    from,
    to,
    steps: diceTotal,
    passedGo,
  })

  if (passedGo && goPayout > 0) {
    events.push({
      type: 'PASSED_GO',
      playerId,
      amount: goPayout,
    })
    logs = appendLog(
      logs,
      state.config.doubleGoBonus && to === 0
        ? `${player.name} mendarat tepat di MULAI dan mendapat bonus 2x ($${goPayout})!`
        : `${player.name} melewati MULAI dan mendapat $${goPayout}!`,
    )
  }

  const nextState: GameState = {
    ...state,
    players,
    lastDice: dice,
    logs,
  }

  return resolveTileLanding(nextState, playerId, to, diceTotal, allowDoubleRollAgain, events, 0)
}

function applyBankDebitOrBankrupt(
  state: GameState,
  playerId: string,
  amount: number,
  reasonLabel: string,
  taxTileId: number | null,
  fallbackPhase: GameState['phase'],
  events: GameEvent[],
): { state: GameState; bankrupt: boolean } {
  const player = state.players.find((p) => p.id === playerId)!
  if (player.cash >= amount) {
    const players = state.players.map((p) =>
      p.id === playerId ? { ...p, cash: p.cash - amount } : p,
    )
    const nextPot = state.config.freeParkingJackpot ? state.freeParkingPot + amount : state.freeParkingPot
    if (taxTileId !== null) {
      events.push({ type: 'TAX_PAID', playerId, tileId: taxTileId, amount })
    } else {
      events.push({ type: 'CASH_ADJUSTED', playerId, delta: -amount, reason: reasonLabel })
    }
    return {
      state: {
        ...state,
        players,
        freeParkingPot: nextPot,
        phase: fallbackPhase,
        logs: appendLog(state.logs, `${player.name} membayar $${amount} (${reasonLabel}).`),
      },
      bankrupt: false,
    }
  }

  const nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn' =
    fallbackPhase === 'awaiting_roll' ? 'awaiting_roll' : 'awaiting_end_turn'
  const pendingDebt: PendingDebt = {
    playerId,
    amount,
    creditorId: null,
    reasonLabel,
    tileId: taxTileId,
    taxTileId,
    nextPhaseAfter,
  }
  events.push({
    type: 'DEBT_INCURRED',
    playerId,
    amount,
    creditorId: null,
    reasonLabel,
  })
  return {
    state: {
      ...state,
      phase: 'awaiting_debt_settlement',
      pendingDebt,
      logs: appendLog(
        state.logs,
        `${player.name} harus membayar $${amount} (${reasonLabel}). Jual aset, trade, atau nyatakan bangkrut!`,
      ),
    },
    bankrupt: false,
  }
}

function drawCardFromDeck(state: GameState, deck: CardDeckType): { card: GameCard; state: GameState } {
  if (deck === 'chance') {
    const idx = state.chanceOrder[state.chanceCursor % state.chanceOrder.length]
    const card = CHANCE_CARDS[idx]
    return {
      card,
      state: { ...state, chanceCursor: (state.chanceCursor + 1) % state.chanceOrder.length },
    }
  }

  const idx = state.communityChestOrder[state.communityChestCursor % state.communityChestOrder.length]
  const card = COMMUNITY_CHEST_CARDS[idx]
  return {
    card,
    state: {
      ...state,
      communityChestCursor: (state.communityChestCursor + 1) % state.communityChestOrder.length,
    },
  }
}

function createAuctionState(
  state: GameState,
  tileId: number,
  nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn',
): AuctionState | null {
  const passedPlayerIds: string[] = []
  for (const p of state.players) {
    if (p.bankrupt || p.cash < AUCTION_MIN_STEP) {
      passedPlayerIds.push(p.id)
    }
  }

  const eligibleCount = state.players.filter(
    (p) => !p.bankrupt && !passedPlayerIds.includes(p.id),
  ).length
  if (eligibleCount === 0) return null

  // Start bidding from next active player after current player (or current if needed)
  let startIdx = state.currentPlayerIndex
  for (let offset = 1; offset <= state.players.length; offset += 1) {
    const candidateIdx = (state.currentPlayerIndex + offset) % state.players.length
    const cand = state.players[candidateIdx]
    if (!cand.bankrupt && !passedPlayerIds.includes(cand.id)) {
      startIdx = candidateIdx
      break
    }
  }

  return {
    tileId,
    highestBid: 0,
    highestBidderId: null,
    passedPlayerIds,
    currentBidderIndex: startIdx,
    nextPhaseAfter,
  }
}

function resolveTileLanding(
  inputState: GameState,
  playerId: string,
  tileId: number,
  diceTotal: number,
  allowDoubleRollAgain: boolean,
  events: GameEvent[],
  cardDepth: number,
): ReducerResult {
  let state = inputState
  const player = state.players.find((p) => p.id === playerId)!
  const landedTile = getTileById(tileId)
  const fallbackPhase: GameState['phase'] = allowDoubleRollAgain ? 'awaiting_roll' : 'awaiting_end_turn'

  if (isPlayerBlockedFirstRound(state, player)) {
    const message = `Putaran 1 aman di ${landedTile.name} — bebas pajak, sewa, & penjara; belum boleh beli atau ambil apa pun.`
    events.push({ type: 'INFO_NOTICE', playerId, tileId: landedTile.id, message })
    return {
      state: {
        ...state,
        phase: fallbackPhase,
        pendingPropertyTileId: null,
        logs: appendLog(state.logs, `${player.name}: ${message}`),
      },
      events,
    }
  }

  if (landedTile.type === 'go_to_jail') {
    const players = state.players.map((p) =>
      p.id === playerId ? { ...p, position: JAIL_TILE_ID, inJail: true, jailTurns: 0 } : p,
    )
    events.push({
      type: 'SENT_TO_JAIL',
      playerId,
      fromTileId: landedTile.id,
      reason: 'go_to_jail_tile',
    })
    return {
      state: {
        ...state,
        players,
        phase: 'awaiting_end_turn',
        doublesCount: 0,
        pendingPropertyTileId: null,
        logs: appendLog(
          state.logs,
          `${player.name} menginjak Masuk Penjara dan langsung dikirim ke Penjara!`,
        ),
      },
      events,
    }
  }

  if (isOwnableTile(landedTile)) {
    const ownerId = state.owners[landedTile.id]
    if (!ownerId) {
      const blockingCountry = isTileLockedByCountryBuyFirst(
        landedTile,
        state.owners,
        state.config.countryBuyFirst,
      )
      if (blockingCountry) {
        const message = `Buy First: ${blockingCountry.name} harus terbeli dulu sebelum ${landedTile.name} bisa dibeli!`
        events.push({ type: 'INFO_NOTICE', playerId, tileId: landedTile.id, message })
        return {
          state: {
            ...state,
            phase: fallbackPhase,
            pendingPropertyTileId: null,
            logs: appendLog(state.logs, `${player.name}: ${message}`),
          },
          events,
        }
      }

      const price = landedTile.price ?? 0
      if (player.cash >= price) {
        events.push({
          type: 'PROPERTY_OFFERED',
          playerId,
          tileId: landedTile.id,
          price,
        })
        return {
          state: {
            ...state,
            phase: fallbackPhase === 'awaiting_roll' ? 'awaiting_decision' : 'awaiting_decision',
            pendingPropertyTileId: landedTile.id,
          },
          events,
        }
      }

      // Cannot afford -> trigger Auction among other players if auctions are enabled
      const nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn' = allowDoubleRollAgain
        ? 'awaiting_roll'
        : 'awaiting_end_turn'
      const auction = state.config.auctionEnabled
        ? createAuctionState(state, landedTile.id, nextPhaseAfter)
        : null
      if (auction) {
        events.push({
          type: 'AUCTION_STARTED',
          tileId: landedTile.id,
          startingBid: AUCTION_MIN_STEP,
        })
        return {
          state: {
            ...state,
            phase: 'awaiting_auction',
            pendingPropertyTileId: null,
            auction,
            logs: appendLog(
              state.logs,
              `${player.name} tidak cukup uang ($${price}) untuk ${landedTile.name}. Lelang dimulai!`,
            ),
          },
          events,
        }
      }

      const message = `Uang tidak cukup ($${price}) untuk membeli ${landedTile.name}.`
      events.push({ type: 'INFO_NOTICE', playerId, tileId: landedTile.id, message })
      return {
        state: {
          ...state,
          phase: fallbackPhase,
          logs: appendLog(state.logs, `${player.name} singgah di ${landedTile.name} (${message})`),
        },
        events,
      }
    }

    if (ownerId === playerId) {
      const message = `Singgah aman di ${landedTile.name} milik sendiri.`
      events.push({ type: 'INFO_NOTICE', playerId, tileId: landedTile.id, message })
      return {
        state: { ...state, phase: fallbackPhase },
        events,
      }
    }

    if (state.mortgaged[landedTile.id]) {
      const message = `${landedTile.name} sedang digadaikan — bebas sewa!`
      events.push({ type: 'INFO_NOTICE', playerId, tileId: landedTile.id, message })
      return {
        state: {
          ...state,
          phase: fallbackPhase,
          logs: appendLog(state.logs, `${player.name}: ${message}`),
        },
        events,
      }
    }

    const rent = calculateTileRent(landedTile, state.owners, diceTotal, state.houses, state.mortgaged)
    const owner = state.players.find((p) => p.id === ownerId)
    if (owner && !owner.bankrupt && rent > 0) {
      if (player.cash >= rent) {
        const players = state.players.map((p) => {
          if (p.id === playerId) return { ...p, cash: p.cash - rent }
          if (p.id === owner.id) return { ...p, cash: p.cash + rent }
          return p
        })
        events.push({
          type: 'RENT_PAID',
          fromPlayerId: playerId,
          toPlayerId: owner.id,
          tileId: landedTile.id,
          amount: rent,
        })
        return {
          state: {
            ...state,
            players,
            phase: fallbackPhase,
            logs: appendLog(
              state.logs,
              `${player.name} membayar sewa $${rent} ke ${owner.name} untuk ${landedTile.name}.`,
            ),
          },
          events,
        }
      }

      const nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn' =
        fallbackPhase === 'awaiting_roll' ? 'awaiting_roll' : 'awaiting_end_turn'
      const pendingDebt: PendingDebt = {
        playerId,
        amount: rent,
        creditorId: owner.id,
        reasonLabel: `Sewa ${landedTile.name} ke ${owner.name}`,
        tileId: landedTile.id,
        taxTileId: null,
        nextPhaseAfter,
      }
      events.push({
        type: 'DEBT_INCURRED',
        playerId,
        amount: rent,
        creditorId: owner.id,
        reasonLabel: pendingDebt.reasonLabel,
      })
      return {
        state: {
          ...state,
          phase: 'awaiting_debt_settlement',
          pendingDebt,
          logs: appendLog(
            state.logs,
            `${player.name} kekurangan uang untuk membayar sewa $${rent} ke ${owner.name} (${landedTile.name}). Jual aset, trade, atau nyatakan bangkrut!`,
          ),
        },
        events,
      }
    }

    return { state: { ...state, phase: fallbackPhase }, events }
  }

  if (landedTile.type === 'tax') {
    const taxAmount = landedTile.taxAmount ?? 0
    const res = applyBankDebitOrBankrupt(
      state,
      playerId,
      taxAmount,
      landedTile.name,
      landedTile.id,
      fallbackPhase,
      events,
    )
    return {
      state: finalizeTurnOrBankruptAdvance(
        res.state,
        events,
        state.currentPlayerIndex,
        state.turnNumber,
        res.state.phase,
        state.doublesCount,
      ),
      events,
    }
  }

  if ((landedTile.type === 'chance' || landedTile.type === 'community_chest') && cardDepth < 2) {
    const deck: CardDeckType = landedTile.type === 'chance' ? 'chance' : 'community_chest'
    const drawn = drawCardFromDeck(state, deck)
    const card = drawn.card
    state = {
      ...drawn.state,
      lastDrawnCard: { card, playerId },
      logs: appendLog(drawn.state.logs, `${player.name} menarik kartu: "${card.title}"!`),
    }
    events.push({ type: 'CARD_DRAWN', playerId, card })

    const effect = card.effect
    if (effect.kind === 'cash') {
      if (effect.delta >= 0) {
        const players = state.players.map((p) =>
          p.id === playerId ? { ...p, cash: p.cash + effect.delta } : p,
        )
        events.push({ type: 'CASH_ADJUSTED', playerId, delta: effect.delta, reason: card.title })
        return {
          state: {
            ...state,
            players,
            phase: fallbackPhase,
            logs: appendLog(state.logs, `${player.name} menerima $${effect.delta} (${card.title}).`),
          },
          events,
        }
      }

      const debitRes = applyBankDebitOrBankrupt(
        state,
        playerId,
        Math.abs(effect.delta),
        card.title,
        null,
        fallbackPhase,
        events,
      )
      return {
        state: finalizeTurnOrBankruptAdvance(
          debitRes.state,
          events,
          state.currentPlayerIndex,
          state.turnNumber,
          debitRes.state.phase,
          state.doublesCount,
        ),
        events,
      }
    }

    if (effect.kind === 'collect_from_all') {
      let totalCollected = 0
      const players = state.players.map((p) => {
        if (p.bankrupt || p.id === playerId) return p
        const gift = Math.min(p.cash, effect.amountPerPlayer)
        totalCollected += gift
        return { ...p, cash: p.cash - gift }
      })
      const updatedPlayers = players.map((p) =>
        p.id === playerId ? { ...p, cash: p.cash + totalCollected } : p,
      )
      if (totalCollected > 0) {
        events.push({
          type: 'CASH_ADJUSTED',
          playerId,
          delta: totalCollected,
          reason: card.title,
        })
      }
      return {
        state: {
          ...state,
          players: updatedPlayers,
          phase: fallbackPhase,
          logs: appendLog(state.logs, `${player.name} mengumpulkan total $${totalCollected}!`),
        },
        events,
      }
    }

    if (effect.kind === 'pay_per_building') {
      let houseCount = 0
      let hotelCount = 0
      for (const [tidStr, owner] of Object.entries(state.owners)) {
        if (owner !== playerId) continue
        const lvl = state.houses[Number(tidStr)] ?? 0
        if (lvl >= 5) hotelCount += 1
        else if (lvl >= 1) houseCount += lvl
      }
      const totalDue = houseCount * effect.houseCost + hotelCount * effect.hotelCost
      if (totalDue === 0) {
        return {
          state: {
            ...state,
            phase: fallbackPhase,
            logs: appendLog(state.logs, `${player.name} belum punya bangunan, bebas biaya renovasi!`),
          },
          events,
        }
      }
      const debitRes = applyBankDebitOrBankrupt(
        state,
        playerId,
        totalDue,
        `${card.title} (${houseCount} rumah, ${hotelCount} hotel)`,
        null,
        fallbackPhase,
        events,
      )
      return {
        state: finalizeTurnOrBankruptAdvance(
          debitRes.state,
          events,
          state.currentPlayerIndex,
          state.turnNumber,
          debitRes.state.phase,
          state.doublesCount,
        ),
        events,
      }
    }

    if (effect.kind === 'get_out_of_jail_card') {
      const players = state.players.map((p) =>
        p.id === playerId ? { ...p, jailCards: p.jailCards + 1 } : p,
      )
      return {
        state: {
          ...state,
          players,
          phase: fallbackPhase,
          logs: appendLog(state.logs, `${player.name} menyimpan 1 Kartu Bebas Penjara!`),
        },
        events,
      }
    }

    if (effect.kind === 'go_to_jail') {
      const players = state.players.map((p) =>
        p.id === playerId ? { ...p, position: JAIL_TILE_ID, inJail: true, jailTurns: 0 } : p,
      )
      events.push({
        type: 'SENT_TO_JAIL',
        playerId,
        fromTileId: tileId,
        reason: 'card',
      })
      return {
        state: {
          ...state,
          players,
          phase: 'awaiting_end_turn',
          doublesCount: 0,
          pendingPropertyTileId: null,
          logs: appendLog(state.logs, `${player.name} dikirim ke Penjara oleh kartu!`),
        },
        events,
      }
    }

    if (effect.kind === 'move_to' || effect.kind === 'nearest_railroad' || effect.kind === 'move_steps') {
      let targetTileId = tileId
      let steps = 0
      let passedGo = false

      if (effect.kind === 'move_to') {
        targetTileId = effect.tileId
        steps = (targetTileId - tileId + BOARD_SIZE) % BOARD_SIZE
        if (steps === 0 && targetTileId === 0) steps = BOARD_SIZE
        passedGo = effect.collectGo && (targetTileId <= tileId || targetTileId === 0)
      } else if (effect.kind === 'nearest_railroad') {
        for (let off = 1; off <= BOARD_SIZE; off += 1) {
          const cand = (tileId + off) % BOARD_SIZE
          if (getTileById(cand).type === 'railroad') {
            targetTileId = cand
            steps = off
            passedGo = tileId + off >= BOARD_SIZE
            break
          }
        }
      } else {
        steps = effect.steps
        targetTileId = ((tileId + steps) % BOARD_SIZE + BOARD_SIZE) % BOARD_SIZE
      }

      const goPayout = computeGoPayout(state.config, passedGo, targetTileId)
      const players = state.players.map((p) =>
        p.id === playerId
          ? {
              ...p,
              position: targetTileId,
              laps: passedGo ? p.laps + 1 : p.laps,
              cash: p.cash + goPayout,
            }
          : p,
      )
      events.push({
        type: 'TOKEN_MOVED',
        playerId,
        from: tileId,
        to: targetTileId,
        steps,
        passedGo,
      })
      let nextLogs = state.logs
      if (passedGo && goPayout > 0) {
        events.push({ type: 'PASSED_GO', playerId, amount: goPayout })
        nextLogs = appendLog(
          nextLogs,
          state.config.doubleGoBonus && targetTileId === 0
            ? `${player.name} mendarat tepat di MULAI dan mendapat bonus 2x ($${goPayout})!`
            : `${player.name} melewati MULAI dan mendapat $${goPayout}!`,
        )
      }

      return resolveTileLanding(
        { ...state, players, logs: nextLogs },
        playerId,
        targetTileId,
        diceTotal,
        allowDoubleRollAgain,
        events,
        cardDepth + 1,
      )
    }
  }

  if (landedTile.type === 'free_parking') {
    const potText =
      state.freeParkingPot > 0
        ? `Pilih ambil Pot ($${state.freeParkingPot}) atau teleport ke petak pilihan!`
        : 'Pilih ambil Pot atau teleport ke petak pilihan!'
    events.push({
      type: 'INFO_NOTICE',
      playerId,
      tileId: landedTile.id,
      message: potText,
    })
    return {
      state: {
        ...state,
        phase: 'awaiting_free_parking',
        pendingPropertyTileId: null,
        logs: appendLog(state.logs, `${player.name} tiba di Transit Bebas — ${potText}`),
      },
      events,
    }
  }

  if (landedTile.type !== 'go') {
    const noticeByType: Partial<Record<Tile['type'], string>> = {
      jail: 'Penjara (Hanya Lewat) — cuma berkunjung, aman!',
    }
    const message = noticeByType[landedTile.type] ?? `Singgah di ${landedTile.name}.`
    events.push({
      type: 'INFO_NOTICE',
      playerId,
      tileId: landedTile.id,
      message,
    })
    state = {
      ...state,
      logs: appendLog(state.logs, `${player.name}: ${message}`),
    }
  }

  return {
    state: { ...state, phase: fallbackPhase },
    events,
  }
}

function handleFreeParkingTakePot(state: GameState, currentPlayer: Player): ReducerResult {
  if (state.phase !== 'awaiting_free_parking') {
    return { state, events: [] }
  }

  const nextPhase: GameState['phase'] =
    state.doublesCount > 0 ? 'awaiting_roll' : 'awaiting_end_turn'
  const jackpot = state.freeParkingPot
  const events: GameEvent[] = []
  let players = state.players

  if (jackpot > 0) {
    players = state.players.map((p) =>
      p.id === currentPlayer.id ? { ...p, cash: p.cash + jackpot } : p,
    )
    events.push({
      type: 'CASH_ADJUSTED',
      playerId: currentPlayer.id,
      delta: jackpot,
      reason: 'Jackpot Transit Bebas',
    })
  } else {
    events.push({
      type: 'INFO_NOTICE',
      playerId: currentPlayer.id,
      tileId: currentPlayer.position,
      message: 'Beristirahat di Transit Bebas.',
    })
  }

  const logs = appendLog(
    state.logs,
    jackpot > 0
      ? `${currentPlayer.name} mengambil uang Pot Transit Bebas sebesar $${jackpot}!`
      : `${currentPlayer.name} beristirahat sejenak di Transit Bebas.`,
  )

  return {
    state: {
      ...state,
      players,
      freeParkingPot: 0,
      phase: nextPhase,
      logs,
    },
    events,
  }
}

function handleFreeParkingTeleport(
  state: GameState,
  currentPlayer: Player,
  rawTargetTileId: number,
): ReducerResult {
  if (state.phase !== 'awaiting_free_parking') {
    return { state, events: [] }
  }

  const targetTileId = Math.round(rawTargetTileId)
  if (
    !Number.isInteger(targetTileId) ||
    targetTileId < 0 ||
    targetTileId >= BOARD_SIZE ||
    targetTileId === currentPlayer.position
  ) {
    return { state, events: [] }
  }

  const from = currentPlayer.position
  const steps = (targetTileId - from + BOARD_SIZE) % BOARD_SIZE
  const passedGo = targetTileId < from
  const goPayout = computeGoPayout(state.config, passedGo, targetTileId)
  const targetTile = getTileById(targetTileId)

  const players = state.players.map((p) =>
    p.id === currentPlayer.id
      ? {
          ...p,
          position: targetTileId,
          laps: passedGo ? p.laps + 1 : p.laps,
          cash: p.cash + goPayout,
        }
      : p,
  )

  const events: GameEvent[] = [
    {
      type: 'TOKEN_MOVED',
      playerId: currentPlayer.id,
      from,
      to: targetTileId,
      steps,
      passedGo,
    },
  ]

  let logs = appendLog(
    state.logs,
    `${currentPlayer.name} teleport dari Transit Bebas ke ${targetTile.name}!`,
  )
  if (passedGo && goPayout > 0) {
    events.push({ type: 'PASSED_GO', playerId: currentPlayer.id, amount: goPayout })
    logs = appendLog(
      logs,
      state.config.doubleGoBonus && targetTileId === 0
        ? `${currentPlayer.name} mendarat tepat di MULAI dan mendapat bonus 2x ($${goPayout})!`
        : `${currentPlayer.name} melewati MULAI dan mendapat $${goPayout}!`,
    )
  }

  const diceTotal = state.lastDice ? state.lastDice[0] + state.lastDice[1] : 7
  const allowDoubleRollAgain = state.doublesCount > 0

  return resolveTileLanding(
    { ...state, players, logs },
    currentPlayer.id,
    targetTileId,
    diceTotal,
    allowDoubleRollAgain,
    events,
    0,
  )
}

function handleBuyProperty(
  state: GameState,
  currentPlayer: Player,
  tileId: number,
): ReducerResult {
  if (state.phase !== 'awaiting_decision' || state.pendingPropertyTileId !== tileId) {
    return { state, events: [] }
  }

  const tile = getTileById(tileId)
  const price = tile.price ?? 0
  if (
    !isOwnableTile(tile) ||
    state.owners[tileId] ||
    currentPlayer.cash < price ||
    isTileLockedByCountryBuyFirst(tile, state.owners, state.config.countryBuyFirst)
  ) {
    return { state, events: [] }
  }

  const players = state.players.map((p) =>
    p.id === currentPlayer.id ? { ...p, cash: p.cash - price } : p,
  )
  const owners = { ...state.owners, [tileId]: currentPlayer.id }
  const canRollAgain = state.doublesCount > 0
  const nextPhase: GameState['phase'] = canRollAgain ? 'awaiting_roll' : 'awaiting_end_turn'

  const events: GameEvent[] = [
    {
      type: 'PROPERTY_BOUGHT',
      playerId: currentPlayer.id,
      tileId,
      price,
    },
  ]

  const logs = appendLog(
    state.logs,
    `${currentPlayer.name} membeli ${tile.name} seharga $${price}!${
      canRollAgain ? ' (Lempar lagi karena kembar!)' : ''
    }`,
  )

  return {
    state: {
      ...state,
      players,
      owners,
      phase: nextPhase,
      pendingPropertyTileId: null,
      logs,
    },
    events,
  }
}

function handleSkipProperty(
  state: GameState,
  currentPlayer: Player,
  tileId: number,
): ReducerResult {
  if (state.phase !== 'awaiting_decision' || state.pendingPropertyTileId !== tileId) {
    return { state, events: [] }
  }

  const tile = getTileById(tileId)
  const canRollAgain = state.doublesCount > 0
  const nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn' = canRollAgain
    ? 'awaiting_roll'
    : 'awaiting_end_turn'

  const events: GameEvent[] = [
    {
      type: 'PROPERTY_SKIPPED',
      playerId: currentPlayer.id,
      tileId,
    },
  ]

  const auction = state.config.auctionEnabled
    ? createAuctionState(state, tileId, nextPhaseAfter)
    : null
  if (!auction) {
    return {
      state: {
        ...state,
        phase: nextPhaseAfter,
        pendingPropertyTileId: null,
        logs: appendLog(state.logs, `${currentPlayer.name} melewati ${tile.name}.`),
      },
      events,
    }
  }

  events.push({
    type: 'AUCTION_STARTED',
    tileId,
    startingBid: AUCTION_MIN_STEP,
  })

  return {
    state: {
      ...state,
      phase: 'awaiting_auction',
      pendingPropertyTileId: null,
      auction,
      logs: appendLog(
        state.logs,
        `${currentPlayer.name} melepas ${tile.name} — Lelang dimulai dari $${AUCTION_MIN_STEP}!`,
      ),
    },
    events,
  }
}

function finalizeOrAdvanceAuction(
  state: GameState,
  auction: AuctionState,
  events: GameEvent[],
  logs: string[],
): ReducerResult {
  const minNextBid = auction.highestBidderId ? auction.highestBid + AUCTION_MIN_STEP : AUCTION_MIN_STEP
  const passedSet = new Set(auction.passedPlayerIds)

  // Auto-pass players who cannot afford minNextBid (unless they are already highestBidder)
  for (const p of state.players) {
    if (p.bankrupt) {
      passedSet.add(p.id)
    } else if (p.id !== auction.highestBidderId && p.cash < minNextBid) {
      passedSet.add(p.id)
    }
  }

  const activeContenders = state.players.filter((p) => !p.bankrupt && !passedSet.has(p.id))
  const tile = getTileById(auction.tileId)

  // Winner determined when highestBidder exists and all other players have passed
  const onlyWinnerRemains =
    auction.highestBidderId !== null &&
    activeContenders.every((p) => p.id === auction.highestBidderId)

  if (onlyWinnerRemains && auction.highestBidderId) {
    const winnerId = auction.highestBidderId
    const amount = auction.highestBid
    const winner = state.players.find((p) => p.id === winnerId)!
    const players = state.players.map((p) =>
      p.id === winnerId ? { ...p, cash: p.cash - amount } : p,
    )
    const owners = { ...state.owners, [auction.tileId]: winnerId }

    events.push({ type: 'AUCTION_ENDED', tileId: auction.tileId, winnerId, amount })
    events.push({ type: 'PROPERTY_BOUGHT', playerId: winnerId, tileId: auction.tileId, price: amount })

    return {
      state: {
        ...state,
        players,
        owners,
        phase: auction.nextPhaseAfter,
        auction: null,
        logs: appendLog(logs, `${winner.name} memenangkan lelang ${tile.name} seharga $${amount}!`),
      },
      events,
    }
  }

  if (activeContenders.length === 0) {
    events.push({ type: 'AUCTION_ENDED', tileId: auction.tileId, winnerId: null, amount: 0 })
    return {
      state: {
        ...state,
        phase: auction.nextPhaseAfter,
        auction: null,
        logs: appendLog(logs, `Lelang ${tile.name} selesai tanpa pemenang.`),
      },
      events,
    }
  }

  // Rotate to next eligible contender
  let nextIdx = auction.currentBidderIndex
  for (let offset = 1; offset <= state.players.length; offset += 1) {
    const candIdx = (auction.currentBidderIndex + offset) % state.players.length
    const cand = state.players[candIdx]
    if (!cand.bankrupt && !passedSet.has(cand.id) && cand.id !== auction.highestBidderId) {
      nextIdx = candIdx
      break
    }
    if (!cand.bankrupt && !passedSet.has(cand.id)) {
      nextIdx = candIdx
    }
  }

  return {
    state: {
      ...state,
      auction: {
        ...auction,
        passedPlayerIds: Array.from(passedSet),
        currentBidderIndex: nextIdx,
      },
      logs,
    },
    events,
  }
}

function handlePlaceBid(state: GameState, playerId: string, amount: number): ReducerResult {
  const auction = state.auction
  if (!auction) return { state, events: [] }

  const bidder = state.players[auction.currentBidderIndex]
  if (!bidder || bidder.id !== playerId || bidder.bankrupt) return { state, events: [] }
  if (auction.passedPlayerIds.includes(playerId)) return { state, events: [] }

  const minBid = auction.highestBidderId ? auction.highestBid + AUCTION_MIN_STEP : AUCTION_MIN_STEP
  if (amount < minBid || bidder.cash < amount) return { state, events: [] }

  const tile = getTileById(auction.tileId)
  const events: GameEvent[] = [
    { type: 'AUCTION_BID', playerId, tileId: auction.tileId, amount },
  ]
  const logs = appendLog(state.logs, `${bidder.name} menawar ${tile.shortName} sebesar $${amount}.`)

  return finalizeOrAdvanceAuction(
    state,
    { ...auction, highestBid: amount, highestBidderId: playerId },
    events,
    logs,
  )
}

function handlePassAuction(state: GameState, playerId: string): ReducerResult {
  const auction = state.auction
  if (!auction) return { state, events: [] }

  const bidder = state.players[auction.currentBidderIndex]
  if (!bidder || bidder.id !== playerId) return { state, events: [] }

  const passedPlayerIds = auction.passedPlayerIds.includes(playerId)
    ? auction.passedPlayerIds
    : [...auction.passedPlayerIds, playerId]

  const tile = getTileById(auction.tileId)
  const logs = appendLog(state.logs, `${bidder.name} mundur dari lelang ${tile.shortName}.`)

  return finalizeOrAdvanceAuction(state, { ...auction, passedPlayerIds }, [], logs)
}

function handleBuildHouse(state: GameState, currentPlayer: Player, tileId: number): ReducerResult {
  if (state.phase !== 'awaiting_roll' && state.phase !== 'awaiting_end_turn') {
    return { state, events: [] }
  }
  const check = canBuildHouse(state, currentPlayer.id, tileId)
  if (!check.ok) return { state, events: [] }

  const tile = getTileById(tileId)
  const players = state.players.map((p) =>
    p.id === currentPlayer.id ? { ...p, cash: p.cash - check.cost } : p,
  )
  const houses = { ...state.houses, [tileId]: check.nextLevel }
  const label = check.nextLevel >= 5 ? 'Hotel' : `${check.nextLevel} Rumah`

  return {
    state: {
      ...state,
      players,
      houses,
      logs: appendLog(
        state.logs,
        `${currentPlayer.name} membangun ${label} di ${tile.name} ($${check.cost}).`,
      ),
    },
    events: [
      {
        type: 'HOUSE_BUILT',
        playerId: currentPlayer.id,
        tileId,
        level: check.nextLevel,
        cost: check.cost,
      },
    ],
  }
}

function handleBuildGroupHouses(
  state: GameState,
  currentPlayer: Player,
  group: Tile['group'],
): ReducerResult {
  if (state.phase !== 'awaiting_roll' && state.phase !== 'awaiting_end_turn') {
    return { state, events: [] }
  }
  const plan = canBuildGroupHouses(state, currentPlayer.id, group)
  if (!plan.ok || plan.tileIds.length === 0) return { state, events: [] }

  const players = state.players.map((p) =>
    p.id === currentPlayer.id ? { ...p, cash: p.cash - plan.totalCost } : p,
  )
  const houses = { ...state.houses }
  const events: GameEvent[] = []
  for (const tid of plan.tileIds) {
    houses[tid] = plan.nextLevel
    const tile = getTileById(tid)
    events.push({
      type: 'HOUSE_BUILT',
      playerId: currentPlayer.id,
      tileId: tid,
      level: plan.nextLevel,
      cost: tile.houseCost ?? 100,
    })
  }

  const label = plan.nextLevel >= 5 ? 'Hotel' : `${plan.nextLevel} Rumah`
  return {
    state: {
      ...state,
      players,
      houses,
      logs: appendLog(
        state.logs,
        `${currentPlayer.name} membangun sekomplek (${plan.tileIds.length} petak ke ${label}, $${plan.totalCost}).`,
      ),
    },
    events,
  }
}

function handleSellHouse(state: GameState, currentPlayer: Player, tileId: number): ReducerResult {
  if (!canManageLiquidAssetsPhase(state.phase)) {
    return { state, events: [] }
  }
  const check = canSellHouse(state, currentPlayer.id, tileId)
  if (!check.ok) return { state, events: [] }

  const tile = getTileById(tileId)
  const players = state.players.map((p) =>
    p.id === currentPlayer.id ? { ...p, cash: p.cash + check.refund } : p,
  )
  const houses = { ...state.houses }
  if (check.nextLevel <= 0) {
    delete houses[tileId]
  } else {
    houses[tileId] = check.nextLevel
  }

  return {
    state: {
      ...state,
      players,
      houses,
      logs: appendLog(
        state.logs,
        `${currentPlayer.name} menjual bangunan di ${tile.name} (+$${check.refund}).`,
      ),
    },
    events: [
      {
        type: 'HOUSE_SOLD',
        playerId: currentPlayer.id,
        tileId,
        level: check.nextLevel,
        refund: check.refund,
      },
    ],
  }
}

function handleMortgageProperty(
  state: GameState,
  currentPlayer: Player,
  tileId: number,
): ReducerResult {
  if (!canManageLiquidAssetsPhase(state.phase)) {
    return { state, events: [] }
  }
  const check = canMortgageProperty(state, currentPlayer.id, tileId)
  if (!check.ok) return { state, events: [] }

  const tile = getTileById(tileId)
  const players = state.players.map((p) =>
    p.id === currentPlayer.id ? { ...p, cash: p.cash + check.amount } : p,
  )
  const mortgaged = { ...state.mortgaged, [tileId]: true }

  return {
    state: {
      ...state,
      players,
      mortgaged,
      logs: appendLog(
        state.logs,
        `${currentPlayer.name} menggadaikan ${tile.name} (+$${check.amount}).`,
      ),
    },
    events: [
      {
        type: 'PROPERTY_MORTGAGED',
        playerId: currentPlayer.id,
        tileId,
        amount: check.amount,
      },
    ],
  }
}

function handleUnmortgageProperty(
  state: GameState,
  currentPlayer: Player,
  tileId: number,
): ReducerResult {
  if (state.phase !== 'awaiting_roll' && state.phase !== 'awaiting_end_turn') {
    return { state, events: [] }
  }
  const check = canUnmortgageProperty(state, currentPlayer.id, tileId)
  if (!check.ok) return { state, events: [] }

  const tile = getTileById(tileId)
  const players = state.players.map((p) =>
    p.id === currentPlayer.id ? { ...p, cash: p.cash - check.cost } : p,
  )
  const mortgaged = { ...state.mortgaged }
  delete mortgaged[tileId]

  return {
    state: {
      ...state,
      players,
      mortgaged,
      logs: appendLog(
        state.logs,
        `${currentPlayer.name} menebus gadai ${tile.name} ($${check.cost}).`,
      ),
    },
    events: [
      {
        type: 'PROPERTY_UNMORTGAGED',
        playerId: currentPlayer.id,
        tileId,
        cost: check.cost,
      },
    ],
  }
}

function groupHasAnyBuildings(state: GameState, tileId: number): boolean {
  const tile = getTileById(tileId)
  if (tile.group) {
    return getColorGroupTiles(tile.group).some((t) => (state.houses[t.id] ?? 0) > 0)
  }
  return (state.houses[tileId] ?? 0) > 0
}

function buildValidatedTradeOffer(
  state: GameState,
  fromPlayer: Player,
  toPlayer: Player,
  terms: {
    offerCash: number
    offerTileIds: number[]
    offerJailCards: number
    requestCash: number
    requestTileIds: number[]
    requestJailCards: number
  },
): TradeOffer | null {
  if (fromPlayer.bankrupt || toPlayer.bankrupt || toPlayer.id === fromPlayer.id) {
    return null
  }

  const offerCash = Math.max(0, Math.floor(terms.offerCash))
  const requestCash = Math.max(0, Math.floor(terms.requestCash))
  const offerJailCards = Math.max(0, Math.floor(terms.offerJailCards))
  const requestJailCards = Math.max(0, Math.floor(terms.requestJailCards))

  if (offerCash > fromPlayer.cash || requestCash > toPlayer.cash) return null
  if (offerJailCards > fromPlayer.jailCards || requestJailCards > toPlayer.jailCards) {
    return null
  }

  const offerTileIds = Array.from(new Set(terms.offerTileIds))
  const requestTileIds = Array.from(new Set(terms.requestTileIds))

  if (
    offerCash + offerTileIds.length + offerJailCards === 0 &&
    requestCash + requestTileIds.length + requestJailCards === 0
  ) {
    return null
  }

  const validOfferTiles = offerTileIds.every(
    (tid) => state.owners[tid] === fromPlayer.id && !groupHasAnyBuildings(state, tid),
  )
  const validRequestTiles = requestTileIds.every(
    (tid) => state.owners[tid] === toPlayer.id && !groupHasAnyBuildings(state, tid),
  )
  if (!validOfferTiles || !validRequestTiles) return null

  return {
    id: `trade-${tradeCounter++}`,
    fromPlayerId: fromPlayer.id,
    toPlayerId: toPlayer.id,
    offerCash,
    offerTileIds,
    offerJailCards,
    requestCash,
    requestTileIds,
    requestJailCards,
  }
}

function handleProposeTrade(
  state: GameState,
  fromPlayer: Player,
  action: Extract<GameAction, { type: 'PROPOSE_TRADE' }>,
): ReducerResult {
  if (!canManageLiquidAssetsPhase(state.phase)) {
    return { state, events: [] }
  }
  const toPlayer = state.players.find((p) => p.id === action.toPlayerId)
  if (!toPlayer) return { state, events: [] }

  const trade = buildValidatedTradeOffer(state, fromPlayer, toPlayer, action)
  if (!trade) return { state, events: [] }

  return {
    state: {
      ...state,
      pendingTrade: trade,
      logs: appendLog(state.logs, `${fromPlayer.name} mengajukan penawaran Trade ke ${toPlayer.name}.`),
    },
    events: [{ type: 'TRADE_PROPOSED', trade }],
  }
}

function handleCounterTrade(
  state: GameState,
  action: Extract<GameAction, { type: 'COUNTER_TRADE' }>,
): ReducerResult {
  const prev = state.pendingTrade
  if (!prev || prev.toPlayerId !== action.playerId) return { state, events: [] }

  const newFromPlayer = state.players.find((p) => p.id === action.playerId)
  const newToPlayer = state.players.find((p) => p.id === prev.fromPlayerId)
  if (!newFromPlayer || !newToPlayer) return { state, events: [] }

  const counterTrade = buildValidatedTradeOffer(state, newFromPlayer, newToPlayer, action)
  if (!counterTrade) return { state, events: [] }

  return {
    state: {
      ...state,
      pendingTrade: counterTrade,
      logs: appendLog(
        state.logs,
        `${newFromPlayer.name} mengirim tawaran balik Trade ke ${newToPlayer.name}!`,
      ),
    },
    events: [{ type: 'TRADE_COUNTERED', trade: counterTrade }],
  }
}

function handleAcceptTrade(state: GameState, playerId: string): ReducerResult {
  const trade = state.pendingTrade
  if (!trade || trade.toPlayerId !== playerId) return { state, events: [] }

  const fromPlayer = state.players.find((p) => p.id === trade.fromPlayerId)
  const toPlayer = state.players.find((p) => p.id === trade.toPlayerId)
  if (!fromPlayer || !toPlayer || fromPlayer.bankrupt || toPlayer.bankrupt) {
    return { state: { ...state, pendingTrade: null }, events: [] }
  }

  const players = state.players.map((p) => {
    if (p.id === fromPlayer.id) {
      return {
        ...p,
        cash: p.cash - trade.offerCash + trade.requestCash,
        jailCards: p.jailCards - trade.offerJailCards + trade.requestJailCards,
      }
    }
    if (p.id === toPlayer.id) {
      return {
        ...p,
        cash: p.cash - trade.requestCash + trade.offerCash,
        jailCards: p.jailCards - trade.requestJailCards + trade.offerJailCards,
      }
    }
    return p
  })

  const owners = { ...state.owners }
  for (const tid of trade.offerTileIds) owners[tid] = toPlayer.id
  for (const tid of trade.requestTileIds) owners[tid] = fromPlayer.id

  return {
    state: {
      ...state,
      players,
      owners,
      pendingTrade: null,
      logs: appendLog(state.logs, `Trade berhasil disepakati antara ${fromPlayer.name} & ${toPlayer.name}!`),
    },
    events: [{ type: 'TRADE_COMPLETED', trade }],
  }
}

function handleRejectTrade(state: GameState, playerId: string): ReducerResult {
  const trade = state.pendingTrade
  if (!trade || (trade.toPlayerId !== playerId && trade.fromPlayerId !== playerId)) {
    return { state, events: [] }
  }

  const rejector = state.players.find((p) => p.id === playerId)
  return {
    state: {
      ...state,
      pendingTrade: null,
      logs: appendLog(state.logs, `${rejector?.name ?? 'Pemain'} menolak penawaran Trade.`),
    },
    events: [{ type: 'TRADE_REJECTED', trade }],
  }
}

function handlePayDebt(state: GameState, currentPlayer: Player): ReducerResult {
  const debt = state.pendingDebt
  if (
    state.phase !== 'awaiting_debt_settlement' ||
    !debt ||
    debt.playerId !== currentPlayer.id ||
    currentPlayer.cash < debt.amount
  ) {
    return { state, events: [] }
  }

  const events: GameEvent[] = []

  if (debt.jailReleaseDiceTotal !== undefined) {
    const freedPlayers = state.players.map((p) =>
      p.id === currentPlayer.id
        ? { ...p, cash: p.cash - debt.amount, inJail: false, jailTurns: 0 }
        : p,
    )
    const nextPot = state.config.freeParkingJackpot
      ? state.freeParkingPot + debt.amount
      : state.freeParkingPot
    events.push({ type: 'JAIL_BAIL_PAID', playerId: currentPlayer.id, amount: debt.amount })
    events.push({ type: 'FREED_FROM_JAIL', playerId: currentPlayer.id, method: 'third_turn' })
    const logs = appendLog(
      state.logs,
      `${currentPlayer.name} melunasi denda Penjara $${debt.amount} dan keluar Penjara!`,
    )
    const dice: [number, number] = state.lastDice ?? [
      Math.floor(debt.jailReleaseDiceTotal / 2),
      debt.jailReleaseDiceTotal - Math.floor(debt.jailReleaseDiceTotal / 2),
    ]
    return resolveBoardMovement(
      {
        ...state,
        players: freedPlayers,
        freeParkingPot: nextPot,
        pendingDebt: null,
        logs,
      },
      currentPlayer.id,
      dice,
      debt.jailReleaseDiceTotal,
      false,
      events,
    )
  }

  const creditor = debt.creditorId
    ? state.players.find((p) => p.id === debt.creditorId && !p.bankrupt)
    : null

  if (creditor) {
    const players = state.players.map((p) => {
      if (p.id === currentPlayer.id) return { ...p, cash: p.cash - debt.amount }
      if (p.id === creditor.id) return { ...p, cash: p.cash + debt.amount }
      return p
    })
    events.push({
      type: 'RENT_PAID',
      fromPlayerId: currentPlayer.id,
      toPlayerId: creditor.id,
      tileId: debt.tileId ?? currentPlayer.position,
      amount: debt.amount,
    })
    return {
      state: {
        ...state,
        players,
        pendingDebt: null,
        phase: debt.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `${currentPlayer.name} melunasi ${debt.reasonLabel} ($${debt.amount}).`,
        ),
      },
      events,
    }
  }

  const players = state.players.map((p) =>
    p.id === currentPlayer.id ? { ...p, cash: p.cash - debt.amount } : p,
  )
  const nextPot = state.config.freeParkingJackpot
    ? state.freeParkingPot + debt.amount
    : state.freeParkingPot
  if (debt.taxTileId !== null) {
    events.push({
      type: 'TAX_PAID',
      playerId: currentPlayer.id,
      tileId: debt.taxTileId,
      amount: debt.amount,
    })
  } else {
    events.push({
      type: 'CASH_ADJUSTED',
      playerId: currentPlayer.id,
      delta: -debt.amount,
      reason: debt.reasonLabel,
    })
  }
  return {
    state: {
      ...state,
      players,
      freeParkingPot: nextPot,
      pendingDebt: null,
      phase: debt.nextPhaseAfter,
      logs: appendLog(
        state.logs,
        `${currentPlayer.name} melunasi $${debt.amount} (${debt.reasonLabel}).`,
      ),
    },
    events,
  }
}

function handleDeclareBankrupt(state: GameState, currentPlayer: Player): ReducerResult {
  const debt = state.pendingDebt
  if (
    state.phase !== 'awaiting_debt_settlement' ||
    !debt ||
    debt.playerId !== currentPlayer.id
  ) {
    return { state, events: [] }
  }

  const events: GameEvent[] = []
  const paid = currentPlayer.cash
  const creditor = debt.creditorId
    ? state.players.find((p) => p.id === debt.creditorId && !p.bankrupt)
    : undefined

  let nextPot = state.freeParkingPot
  let workingPlayers = state.players

  if (creditor) {
    workingPlayers = state.players.map((p) =>
      p.id === creditor.id ? { ...p, cash: p.cash + paid } : p,
    )
    events.push({
      type: 'RENT_PAID',
      fromPlayerId: currentPlayer.id,
      toPlayerId: creditor.id,
      tileId: debt.tileId ?? currentPlayer.position,
      amount: paid,
    })
  } else {
    if (state.config.freeParkingJackpot) {
      nextPot += paid
    }
    if (debt.jailReleaseDiceTotal !== undefined) {
      events.push({ type: 'JAIL_BAIL_PAID', playerId: currentPlayer.id, amount: paid })
    } else if (debt.taxTileId !== null) {
      events.push({
        type: 'TAX_PAID',
        playerId: currentPlayer.id,
        tileId: debt.taxTileId,
        amount: paid,
      })
    } else if (paid > 0) {
      events.push({
        type: 'CASH_ADJUSTED',
        playerId: currentPlayer.id,
        delta: -paid,
        reason: debt.reasonLabel,
      })
    }
  }

  const settled = settleBankruptcy(
    workingPlayers,
    state.owners,
    state.houses,
    state.mortgaged,
    currentPlayer.id,
    creditor?.id,
  )

  events.push({
    type: 'PLAYER_BANKRUPT',
    playerId: currentPlayer.id,
    creditorId: creditor?.id,
  })
  let logs = appendLog(
    state.logs,
    `${currentPlayer.name} menyatakan BANGKRUT (tidak sanggup melunasi ${debt.reasonLabel})!`,
  )

  const winner = checkWinner(settled.players)
  if (winner) {
    events.push({ type: 'GAME_WON', winnerId: winner.id })
    logs = appendLog(logs, `${winner.name} memenangkan permainan!`)
    return {
      state: {
        ...state,
        players: settled.players,
        owners: settled.owners,
        houses: settled.houses,
        mortgaged: settled.mortgaged,
        freeParkingPot: nextPot,
        pendingDebt: null,
        phase: 'game_over',
        winnerId: winner.id,
        logs,
      },
      events,
    }
  }

  return {
    state: finalizeTurnOrBankruptAdvance(
      {
        ...state,
        players: settled.players,
        owners: settled.owners,
        houses: settled.houses,
        mortgaged: settled.mortgaged,
        freeParkingPot: nextPot,
        pendingDebt: null,
        logs,
      },
      events,
      state.currentPlayerIndex,
      state.turnNumber,
      'awaiting_end_turn',
      state.doublesCount,
    ),
    events,
  }
}

function handleEndTurn(state: GameState, currentPlayer: Player): ReducerResult {
  if (state.phase !== 'awaiting_end_turn') {
    return { state, events: [] }
  }

  const nextIndex = findNextActivePlayerIndex(state.players, state.currentPlayerIndex)
  const nextPlayer = state.players[nextIndex]
  const nextTurnNumber = state.turnNumber + 1

  const events: GameEvent[] = [
    {
      type: 'TURN_ENDED',
      fromPlayerId: currentPlayer.id,
      nextPlayerId: nextPlayer.id,
      turnNumber: nextTurnNumber,
    },
  ]

  const logs = appendLog(state.logs, `Giliran ${nextPlayer.name} melempar dadu.`)

  return {
    state: {
      ...state,
      currentPlayerIndex: nextIndex,
      phase: 'awaiting_roll',
      turnNumber: nextTurnNumber,
      doublesCount: 0,
      pendingPropertyTileId: null,
      logs,
    },
    events,
  }
}
