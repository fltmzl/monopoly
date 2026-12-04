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
  AmnestyOffer,
  AuctionState,
  CardDeckType,
  GameAction,
  GameCard,
  GameConfig,
  GameEvent,
  GameState,
  HeldDeckCard,
  PendingCardAction,
  PendingDebt,
  PendingDrawnCard,
  PendingRent,
  Player,
  PlayerSetupConfig,
  ReducerResult,
  Tile,
  TradeOffer,
} from './types'

const MAX_LOGS = 40
export const AUCTION_MIN_STEP = 10

let tradeCounter = 1
let amnestyCounter = 1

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
  rentBoostByPlayer: Record<string, boolean> = {},
): number {
  const ownerId = owners[tile.id]
  if (!ownerId || mortgaged[tile.id]) return 0

  let rent = 0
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
      rent = levels[level] ?? base
    } else {
      rent = ownsFullColorGroup(owners, ownerId, tile.group) ? base * 2 : base
    }
  } else if (tile.type === 'railroad') {
    const count = countOwnedByType(owners, ownerId, 'railroad')
    rent = 25 * Math.pow(2, Math.max(0, count - 1))
  } else if (tile.type === 'utility') {
    const count = countOwnedByType(owners, ownerId, 'utility')
    rent = diceTotal * (count >= 2 ? 10 : 4)
  }

  return rentBoostByPlayer[ownerId] ? rent * 2 : rent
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

function returnCardsToDeckBottom(
  chanceOrder: number[],
  communityChestOrder: number[],
  entries: HeldDeckCard[],
): { chanceOrder: number[]; communityChestOrder: number[] } {
  let nextChance = chanceOrder
  let nextChest = communityChestOrder
  for (const entry of entries) {
    if (entry.deck === 'chance') {
      if (!nextChance.includes(entry.cardIndex)) {
        nextChance = [...nextChance, entry.cardIndex]
      }
    } else if (!nextChest.includes(entry.cardIndex)) {
      nextChest = [...nextChest, entry.cardIndex]
    }
  }
  return { chanceOrder: nextChance, communityChestOrder: nextChest }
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
  returnedCards: HeldDeckCard[]
} {
  const bankruptPlayer = players.find((p) => p.id === bankruptPlayerId)
  const transferredJailCards = creditorId ? (bankruptPlayer?.jailCards ?? 0) : 0
  const transferredAngelCards = creditorId ? (bankruptPlayer?.angelCards ?? 0) : 0
  const heldJailEntries = bankruptPlayer?.heldJailCards ?? []
  const heldAngelEntries = bankruptPlayer?.heldAngelCards ?? []
  const returnedCards: HeldDeckCard[] = creditorId ? [] : [...heldJailEntries, ...heldAngelEntries]

  const nextPlayers = players.map((p) => {
    if (p.id === bankruptPlayerId) {
      return {
        ...p,
        cash: 0,
        jailCards: 0,
        angelCards: 0,
        heldJailCards: [],
        heldAngelCards: [],
        bankrupt: true,
      }
    }
    if (creditorId && p.id === creditorId && (transferredJailCards > 0 || transferredAngelCards > 0)) {
      return {
        ...p,
        jailCards: p.jailCards + transferredJailCards,
        angelCards: p.angelCards + transferredAngelCards,
        heldJailCards: [...(p.heldJailCards ?? []), ...heldJailEntries],
        heldAngelCards: [...(p.heldAngelCards ?? []), ...heldAngelEntries],
      }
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
  return {
    players: nextPlayers,
    owners: nextOwners,
    houses: nextHouses,
    mortgaged: nextMortgaged,
    returnedCards,
  }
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
      angelCards: 0,
      heldJailCards: [],
      heldAngelCards: [],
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
    pendingAmnesty: null,
    pendingDebt: null,
    pendingRent: null,
    pendingCardAction: null,
    pendingDrawnCard: null,
    rentBoostByPlayer: {},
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

function normalizeDeckOrder(
  rawOrder: unknown,
  deckLength: number,
  heldIndices: Set<number>,
): number[] {
  const seen = new Set<number>()
  const filtered: number[] = []
  if (Array.isArray(rawOrder)) {
    for (const item of rawOrder) {
      if (
        typeof item === 'number' &&
        Number.isInteger(item) &&
        item >= 0 &&
        item < deckLength &&
        !heldIndices.has(item) &&
        !seen.has(item)
      ) {
        seen.add(item)
        filtered.push(item)
      }
    }
  }
  if (filtered.length > 0 || heldIndices.size >= deckLength) {
    return filtered
  }
  const rebuilt: number[] = []
  for (let i = 0; i < deckLength; i += 1) {
    if (!heldIndices.has(i)) rebuilt.push(i)
  }
  return rebuilt
}

export function normalizeGameState(
  raw: GameState,
  fallbackConfig?: Partial<GameConfig>,
): GameState {
  const config = normalizeGameConfig(raw.config ?? fallbackConfig)
  const players: Player[] = Array.isArray(raw.players)
    ? raw.players.map((p) => {
        const heldJailCards = Array.isArray(p.heldJailCards)
          ? p.heldJailCards.filter(
              (c): c is HeldDeckCard =>
                Boolean(c) &&
                (c.deck === 'chance' || c.deck === 'community_chest') &&
                typeof c.cardIndex === 'number' &&
                Number.isInteger(c.cardIndex) &&
                c.cardIndex >= 0,
            )
          : []
        const heldAngelCards = Array.isArray(p.heldAngelCards)
          ? p.heldAngelCards.filter(
              (c): c is HeldDeckCard =>
                Boolean(c) &&
                (c.deck === 'chance' || c.deck === 'community_chest') &&
                typeof c.cardIndex === 'number' &&
                Number.isInteger(c.cardIndex) &&
                c.cardIndex >= 0,
            )
          : []
        return {
          ...p,
          cash: typeof p.cash === 'number' && Number.isFinite(p.cash) ? p.cash : config.startingCash,
          position:
            typeof p.position === 'number' && Number.isInteger(p.position)
              ? ((p.position % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE
              : 0,
          laps: typeof p.laps === 'number' && Number.isFinite(p.laps) ? p.laps : 0,
          inJail: Boolean(p.inJail),
          jailTurns: typeof p.jailTurns === 'number' && Number.isFinite(p.jailTurns) ? p.jailTurns : 0,
          jailCards:
            typeof p.jailCards === 'number' && Number.isFinite(p.jailCards)
              ? Math.max(0, p.jailCards)
              : heldJailCards.length,
          angelCards:
            typeof p.angelCards === 'number' && Number.isFinite(p.angelCards)
              ? Math.max(0, p.angelCards)
              : heldAngelCards.length,
          heldJailCards,
          heldAngelCards,
          bankrupt: Boolean(p.bankrupt),
        }
      })
    : []

  const heldChanceIndices = new Set<number>()
  const heldChestIndices = new Set<number>()
  for (const p of players) {
    for (const c of [...(p.heldJailCards ?? []), ...(p.heldAngelCards ?? [])]) {
      if (c.deck === 'chance') heldChanceIndices.add(c.cardIndex)
      else heldChestIndices.add(c.cardIndex)
    }
  }

  const chanceOrder = normalizeDeckOrder(raw.chanceOrder, CHANCE_CARDS.length, heldChanceIndices)
  const communityChestOrder = normalizeDeckOrder(
    raw.communityChestOrder,
    COMMUNITY_CHEST_CARDS.length,
    heldChestIndices,
  )

  const orderRoll = raw.orderRoll ?? null
  const pendingPropertyTileId =
    typeof raw.pendingPropertyTileId === 'number' ? raw.pendingPropertyTileId : null
  const auction = raw.auction ?? null
  const pendingTrade = raw.pendingTrade ?? null
  const pendingDebt = raw.pendingDebt ?? null
  const rawPendingAmnesty = raw.pendingAmnesty ?? null
  const pendingRent = raw.pendingRent ?? null
  const pendingCardAction = raw.pendingCardAction ?? null
  const pendingDrawnCard = raw.pendingDrawnCard ?? null

  let phase = raw.phase
  if (
    (phase === 'awaiting_card_reveal' && !pendingDrawnCard) ||
    (phase === 'awaiting_decision' && pendingPropertyTileId === null) ||
    (phase === 'awaiting_auction' && !auction) ||
    (phase === 'awaiting_debt_settlement' && !pendingDebt) ||
    (phase === 'awaiting_rent_decision' && !pendingRent) ||
    (phase === 'awaiting_card_target' && !pendingCardAction)
  ) {
    phase = 'awaiting_end_turn'
  } else if (phase === 'determining_order' && !orderRoll) {
    phase = 'awaiting_roll'
  }

  const maxIdx = Math.max(0, players.length - 1)
  const rawIdx = typeof raw.currentPlayerIndex === 'number' ? raw.currentPlayerIndex : 0
  const currentPlayerIndex = Math.max(0, Math.min(maxIdx, Math.trunc(rawIdx)))

  return {
    ...raw,
    config,
    freeParkingPot:
      typeof raw.freeParkingPot === 'number' && Number.isFinite(raw.freeParkingPot)
        ? Math.max(0, raw.freeParkingPot)
        : 0,
    players,
    currentPlayerIndex,
    phase,
    orderRoll,
    turnNumber: typeof raw.turnNumber === 'number' && raw.turnNumber >= 1 ? raw.turnNumber : 1,
    lastDice:
      Array.isArray(raw.lastDice) && raw.lastDice.length === 2
        ? [Number(raw.lastDice[0]) || 1, Number(raw.lastDice[1]) || 1]
        : null,
    doublesCount: typeof raw.doublesCount === 'number' && raw.doublesCount >= 0 ? raw.doublesCount : 0,
    owners: raw.owners && typeof raw.owners === 'object' ? raw.owners : {},
    houses: raw.houses && typeof raw.houses === 'object' ? raw.houses : {},
    mortgaged: raw.mortgaged && typeof raw.mortgaged === 'object' ? raw.mortgaged : {},
    pendingPropertyTileId,
    auction,
    pendingTrade,
    pendingAmnesty:
      phase === 'awaiting_debt_settlement' && pendingDebt?.creditorId ? rawPendingAmnesty : null,
    pendingDebt,
    pendingRent,
    pendingCardAction,
    pendingDrawnCard,
    rentBoostByPlayer:
      raw.rentBoostByPlayer && typeof raw.rentBoostByPlayer === 'object' ? raw.rentBoostByPlayer : {},
    chanceOrder,
    communityChestOrder,
    chanceCursor:
      typeof raw.chanceCursor === 'number' &&
      Number.isInteger(raw.chanceCursor) &&
      raw.chanceCursor >= 0 &&
      raw.chanceCursor < chanceOrder.length
        ? raw.chanceCursor
        : 0,
    communityChestCursor:
      typeof raw.communityChestCursor === 'number' &&
      Number.isInteger(raw.communityChestCursor) &&
      raw.communityChestCursor >= 0 &&
      raw.communityChestCursor < communityChestOrder.length
        ? raw.communityChestCursor
        : 0,
    lastDrawnCard: raw.lastDrawnCard ?? null,
    winnerId: raw.winnerId ?? null,
    logs: Array.isArray(raw.logs) ? raw.logs.slice(0, MAX_LOGS) : [],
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

  let nextRentBoostByPlayer = state.rentBoostByPlayer
  if (currentAfter?.bankrupt && nextPhase !== 'game_over') {
    nextPlayerIndex = findNextActivePlayerIndex(state.players, currentPlayerIndex)
    nextTurnNumber += 1
    nextPhase = 'awaiting_roll'
    nextDoublesCount = 0
    const nextPlayer = state.players[nextPlayerIndex]
    if (nextRentBoostByPlayer[nextPlayer.id]) {
      nextRentBoostByPlayer = { ...nextRentBoostByPlayer }
      delete nextRentBoostByPlayer[nextPlayer.id]
    }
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
    rentBoostByPlayer: nextRentBoostByPlayer,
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

  // Amnesty proposals can be accepted/rejected/countered by the active responder regardless of turn owner
  if (
    action.type === 'ACCEPT_AMNESTY' ||
    action.type === 'REJECT_AMNESTY' ||
    action.type === 'COUNTER_AMNESTY'
  ) {
    if (!state.pendingAmnesty) return { state, events: [] }
    if (action.type === 'ACCEPT_AMNESTY') return handleAcceptAmnesty(state, action.playerId)
    if (action.type === 'REJECT_AMNESTY') return handleRejectAmnesty(state, action.playerId)
    return handleCounterAmnesty(state, action)
  }

  if (state.pendingAmnesty) {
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
    case 'PROPOSE_AMNESTY':
      return handleProposeAmnesty(state, currentPlayer, action)
    case 'FREE_PARKING_TAKE_POT':
      return handleFreeParkingTakePot(state, currentPlayer)
    case 'FREE_PARKING_TELEPORT':
      return handleFreeParkingTeleport(state, currentPlayer, action.targetTileId)
    case 'PAY_DEBT':
      return handlePayDebt(state, currentPlayer)
    case 'DECLARE_BANKRUPT':
      return handleDeclareBankrupt(state, currentPlayer)
    case 'USE_ANGEL_CARD':
      return handleUseAngelCard(state, currentPlayer)
    case 'PAY_NORMAL_RENT':
      return handlePayNormalRent(state, currentPlayer)
    case 'RESOLVE_CARD_TARGET':
      return handleResolveCardTarget(state, currentPlayer, action)
    case 'SKIP_CARD_ACTION':
      return handleSkipCardAction(state, currentPlayer)
    case 'APPLY_DRAWN_CARD':
      return handleApplyDrawnCard(state, currentPlayer)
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

  const heldEntries = currentPlayer.heldJailCards ?? []
  const [usedEntry, ...restHeld] = heldEntries
  const decks = returnCardsToDeckBottom(
    state.chanceOrder,
    state.communityChestOrder,
    usedEntry ? [usedEntry] : [],
  )

  const nextPlayers = state.players.map((p) =>
    p.id === currentPlayer.id
      ? {
          ...p,
          jailCards: p.jailCards - 1,
          heldJailCards: restHeld,
          inJail: false,
          jailTurns: 0,
        }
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
      chanceOrder: decks.chanceOrder,
      communityChestOrder: decks.communityChestOrder,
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

function isHoldableCard(card: GameCard): boolean {
  return card.effect.kind === 'get_out_of_jail_card' || card.effect.kind === 'angel_card'
}

function drawCardFromDeck(
  state: GameState,
  deck: CardDeckType,
): { card: GameCard | null; cardIndex: number; state: GameState } {
  const cards = deck === 'chance' ? CHANCE_CARDS : COMMUNITY_CHEST_CARDS
  const order = deck === 'chance' ? state.chanceOrder : state.communityChestOrder
  if (order.length === 0) {
    return { card: null, cardIndex: -1, state }
  }

  const cursor =
    deck === 'chance' ? state.chanceCursor : state.communityChestCursor
  const startPos = cursor > 0 && cursor < order.length ? cursor : 0
  const idx = order[startPos]
  const card = cards[idx]
  if (!card) {
    return { card: null, cardIndex: -1, state }
  }

  const remaining = [...order.slice(0, startPos), ...order.slice(startPos + 1)]
  // Held cards stay out of the stack until played; normal cards return to the bottom
  const nextOrder = isHoldableCard(card) ? remaining : [...remaining, idx]

  if (deck === 'chance') {
    return {
      card,
      cardIndex: idx,
      state: { ...state, chanceOrder: nextOrder, chanceCursor: 0 },
    }
  }

  return {
    card,
    cardIndex: idx,
    state: {
      ...state,
      communityChestOrder: nextOrder,
      communityChestCursor: 0,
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

    const rent = calculateTileRent(
      landedTile,
      state.owners,
      diceTotal,
      state.houses,
      state.mortgaged,
      state.rentBoostByPlayer,
    )
    const owner = state.players.find((p) => p.id === ownerId)
    if (owner && !owner.bankrupt && rent > 0) {
      const nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn' =
        fallbackPhase === 'awaiting_roll' ? 'awaiting_roll' : 'awaiting_end_turn'

      if (player.angelCards > 0) {
        const pendingRent: PendingRent = {
          playerId,
          ownerId: owner.id,
          tileId: landedTile.id,
          amount: rent,
          nextPhaseAfter,
        }
        return {
          state: {
            ...state,
            phase: 'awaiting_rent_decision',
            pendingRent,
            logs: appendLog(
              state.logs,
              `${player.name} singgah di ${landedTile.name} (sewa $${rent} ke ${owner.name}) — punya Kartu Angel!`,
            ),
          },
          events,
        }
      }

      return applyRentPaymentOrDebt(
        state,
        player,
        owner,
        landedTile.id,
        rent,
        nextPhaseAfter,
        events,
      )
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
    if (!card) {
      const emptyMsg = 'Semua kartu pelindung di tumpukan sedang dipegang pemain!'
      events.push({ type: 'INFO_NOTICE', playerId, tileId: landedTile.id, message: emptyMsg })
      return {
        state: {
          ...state,
          phase: fallbackPhase,
          logs: appendLog(state.logs, `${player.name}: ${emptyMsg}`),
        },
        events,
      }
    }
    const pendingDrawnCard: PendingDrawnCard = {
      card,
      deck,
      cardIndex: drawn.cardIndex,
      playerId,
      tileId: landedTile.id,
      diceTotal,
      allowDoubleRollAgain,
      cardDepth,
    }
    events.push({ type: 'CARD_DRAWN', playerId, card })
    return {
      state: {
        ...drawn.state,
        phase: 'awaiting_card_reveal',
        lastDrawnCard: { card, playerId },
        pendingDrawnCard,
        logs: appendLog(drawn.state.logs, `${player.name} menarik kartu: "${card.title}"!`),
      },
      events,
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
  if (!canManageLiquidAssetsPhase(state.phase) || state.pendingAmnesty) {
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

  const fromHeldJail = fromPlayer.heldJailCards ?? []
  const toHeldJail = toPlayer.heldJailCards ?? []
  const offeredEntries = fromHeldJail.slice(0, trade.offerJailCards)
  const remainingFromEntries = fromHeldJail.slice(trade.offerJailCards)
  const requestedEntries = toHeldJail.slice(0, trade.requestJailCards)
  const remainingToEntries = toHeldJail.slice(trade.requestJailCards)

  const players = state.players.map((p) => {
    if (p.id === fromPlayer.id) {
      return {
        ...p,
        cash: p.cash - trade.offerCash + trade.requestCash,
        jailCards: p.jailCards - trade.offerJailCards + trade.requestJailCards,
        heldJailCards: [...remainingFromEntries, ...requestedEntries],
      }
    }
    if (p.id === toPlayer.id) {
      return {
        ...p,
        cash: p.cash - trade.requestCash + trade.offerCash,
        jailCards: p.jailCards - trade.requestJailCards + trade.offerJailCards,
        heldJailCards: [...remainingToEntries, ...offeredEntries],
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

function buildValidatedAmnestyOffer(
  state: GameState,
  debtor: Player,
  creditor: Player,
  responderId: string,
  debtAmount: number,
  reasonLabel: string,
  terms: { offerCash: number; offerTileIds: number[] },
): AmnestyOffer | null {
  if (
    debtor.bankrupt ||
    creditor.bankrupt ||
    debtor.id === creditor.id ||
    (responderId !== debtor.id && responderId !== creditor.id)
  ) {
    return null
  }

  const offerCash = Math.max(0, Math.floor(Number.isFinite(terms.offerCash) ? terms.offerCash : 0))
  if (offerCash > debtor.cash) return null

  const offerTileIds = Array.from(new Set(terms.offerTileIds))
  if (offerCash === 0 && offerTileIds.length === 0) return null

  const validTiles = offerTileIds.every(
    (tid) => isOwnableTile(getTileById(tid)) && state.owners[tid] === debtor.id,
  )
  if (!validTiles) return null

  return {
    id: `amnesty-${amnestyCounter++}`,
    debtorId: debtor.id,
    creditorId: creditor.id,
    responderId,
    debtAmount,
    reasonLabel,
    offerCash,
    offerTileIds,
  }
}

function handleProposeAmnesty(
  state: GameState,
  currentPlayer: Player,
  action: Extract<GameAction, { type: 'PROPOSE_AMNESTY' }>,
): ReducerResult {
  const debt = state.pendingDebt
  if (
    state.phase !== 'awaiting_debt_settlement' ||
    !debt ||
    !debt.creditorId ||
    debt.playerId !== currentPlayer.id ||
    state.pendingTrade ||
    state.pendingAmnesty
  ) {
    return { state, events: [] }
  }

  const creditor = state.players.find((p) => p.id === debt.creditorId && !p.bankrupt)
  if (!creditor) return { state, events: [] }

  const amnesty = buildValidatedAmnestyOffer(
    state,
    currentPlayer,
    creditor,
    creditor.id,
    debt.amount,
    debt.reasonLabel,
    action,
  )
  if (!amnesty) return { state, events: [] }

  return {
    state: {
      ...state,
      pendingAmnesty: amnesty,
      logs: appendLog(
        state.logs,
        `🕊️ ${currentPlayer.name} mengajukan AMNESTI pelunasan $${debt.amount} kepada ${creditor.name}!`,
      ),
    },
    events: [{ type: 'AMNESTY_PROPOSED', amnesty }],
  }
}

function handleCounterAmnesty(
  state: GameState,
  action: Extract<GameAction, { type: 'COUNTER_AMNESTY' }>,
): ReducerResult {
  const prev = state.pendingAmnesty
  const debt = state.pendingDebt
  if (
    state.phase !== 'awaiting_debt_settlement' ||
    !prev ||
    !debt ||
    prev.responderId !== action.playerId
  ) {
    return { state, events: [] }
  }

  const debtor = state.players.find((p) => p.id === prev.debtorId && !p.bankrupt)
  const creditor = state.players.find((p) => p.id === prev.creditorId && !p.bankrupt)
  if (!debtor || !creditor) return { state, events: [] }

  const nextResponderId = action.playerId === creditor.id ? debtor.id : creditor.id
  const counterOffer = buildValidatedAmnestyOffer(
    state,
    debtor,
    creditor,
    nextResponderId,
    debt.amount,
    debt.reasonLabel,
    action,
  )
  if (!counterOffer) return { state, events: [] }

  const actor = action.playerId === creditor.id ? creditor : debtor
  const target = nextResponderId === creditor.id ? creditor : debtor
  return {
    state: {
      ...state,
      pendingAmnesty: counterOffer,
      logs: appendLog(
        state.logs,
        `🕊️ ${actor.name} mengirim syarat balik AMNESTI ke ${target.name}.`,
      ),
    },
    events: [{ type: 'AMNESTY_COUNTERED', amnesty: counterOffer }],
  }
}

function handleAcceptAmnesty(state: GameState, playerId: string): ReducerResult {
  const amnesty = state.pendingAmnesty
  const debt = state.pendingDebt
  if (
    state.phase !== 'awaiting_debt_settlement' ||
    !amnesty ||
    !debt ||
    amnesty.responderId !== playerId
  ) {
    return { state, events: [] }
  }

  const debtor = state.players.find((p) => p.id === amnesty.debtorId && !p.bankrupt)
  const creditor = state.players.find((p) => p.id === amnesty.creditorId && !p.bankrupt)
  if (!debtor || !creditor || amnesty.offerCash > debtor.cash) {
    return { state: { ...state, pendingAmnesty: null }, events: [] }
  }

  const validOwnership = amnesty.offerTileIds.every((tid) => state.owners[tid] === debtor.id)
  if (!validOwnership) {
    return { state: { ...state, pendingAmnesty: null }, events: [] }
  }

  const players = state.players.map((p) => {
    if (p.id === debtor.id) return { ...p, cash: p.cash - amnesty.offerCash }
    if (p.id === creditor.id) return { ...p, cash: p.cash + amnesty.offerCash }
    return p
  })

  const owners = { ...state.owners }
  for (const tid of amnesty.offerTileIds) {
    owners[tid] = creditor.id
  }

  const assetNames = amnesty.offerTileIds.map((tid) => getTileById(tid).shortName)
  if (amnesty.offerCash > 0) assetNames.push(`$${amnesty.offerCash}`)
  const summaryText = assetNames.length > 0 ? assetNames.join(', ') : '$0'

  return {
    state: {
      ...state,
      players,
      owners,
      pendingDebt: null,
      pendingAmnesty: null,
      phase: debt.nextPhaseAfter,
      logs: appendLog(
        state.logs,
        `🤝 AMNESTI SEPAKAT! ${creditor.name} menganggap tagihan $${debt.amount} (${debt.reasonLabel}) milik ${debtor.name} LUNAS dengan ${summaryText}!`,
      ),
    },
    events: [{ type: 'AMNESTY_ACCEPTED', amnesty }],
  }
}

function handleRejectAmnesty(state: GameState, playerId: string): ReducerResult {
  const amnesty = state.pendingAmnesty
  if (!amnesty || (amnesty.responderId !== playerId && amnesty.debtorId !== playerId)) {
    return { state, events: [] }
  }

  const rejector = state.players.find((p) => p.id === playerId)
  return {
    state: {
      ...state,
      pendingAmnesty: null,
      logs: appendLog(
        state.logs,
        `${rejector?.name ?? 'Pemain'} menolak/membatalkan tawaran Amnesti.`,
      ),
    },
    events: [{ type: 'AMNESTY_REJECTED', amnesty }],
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
        pendingAmnesty: null,
        phase: debt.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `${currentPlayer.name} melunasi ${debt.reasonLabel} ($${debt.amount}).`,
        ),
      },
      events,
    }
  }

  if (debt.payAllPerPlayer !== undefined) {
    const perOpp = debt.payAllPerPlayer
    const players = state.players.map((p) => {
      if (p.id === currentPlayer.id) return { ...p, cash: p.cash - debt.amount }
      if (!p.bankrupt) return { ...p, cash: p.cash + perOpp }
      return p
    })
    events.push({
      type: 'CASH_ADJUSTED',
      playerId: currentPlayer.id,
      delta: -debt.amount,
      reason: debt.reasonLabel,
    })
    return {
      state: {
        ...state,
        players,
        pendingDebt: null,
        pendingAmnesty: null,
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
  const decksAfterBankrupt = returnCardsToDeckBottom(
    state.chanceOrder,
    state.communityChestOrder,
    settled.returnedCards,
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
        chanceOrder: decksAfterBankrupt.chanceOrder,
        communityChestOrder: decksAfterBankrupt.communityChestOrder,
        freeParkingPot: nextPot,
        pendingDebt: null,
        pendingAmnesty: null,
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
        chanceOrder: decksAfterBankrupt.chanceOrder,
        communityChestOrder: decksAfterBankrupt.communityChestOrder,
        freeParkingPot: nextPot,
        pendingDebt: null,
        pendingAmnesty: null,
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

function applyRentPaymentOrDebt(
  state: GameState,
  player: Player,
  owner: Player,
  tileId: number,
  rent: number,
  nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn',
  events: GameEvent[],
): ReducerResult {
  const tile = getTileById(tileId)
  if (player.cash >= rent) {
    const players = state.players.map((p) => {
      if (p.id === player.id) return { ...p, cash: p.cash - rent }
      if (p.id === owner.id) return { ...p, cash: p.cash + rent }
      return p
    })
    events.push({
      type: 'RENT_PAID',
      fromPlayerId: player.id,
      toPlayerId: owner.id,
      tileId,
      amount: rent,
    })
    return {
      state: {
        ...state,
        players,
        pendingRent: null,
        phase: nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `${player.name} membayar sewa $${rent} ke ${owner.name} untuk ${tile.name}.`,
        ),
      },
      events,
    }
  }

  const pendingDebt: PendingDebt = {
    playerId: player.id,
    amount: rent,
    creditorId: owner.id,
    reasonLabel: `Sewa ${tile.name} ke ${owner.name}`,
    tileId,
    taxTileId: null,
    nextPhaseAfter,
  }
  events.push({
    type: 'DEBT_INCURRED',
    playerId: player.id,
    amount: rent,
    creditorId: owner.id,
    reasonLabel: pendingDebt.reasonLabel,
  })
  return {
    state: {
      ...state,
      pendingRent: null,
      phase: 'awaiting_debt_settlement',
      pendingDebt,
      logs: appendLog(
        state.logs,
        `${player.name} kekurangan uang untuk membayar sewa $${rent} ke ${owner.name} (${tile.name}). Jual aset, trade, atau nyatakan bangkrut!`,
      ),
    },
    events,
  }
}

function handleUseAngelCard(state: GameState, currentPlayer: Player): ReducerResult {
  const pending = state.pendingRent
  if (
    state.phase !== 'awaiting_rent_decision' ||
    !pending ||
    pending.playerId !== currentPlayer.id ||
    currentPlayer.angelCards <= 0
  ) {
    return { state, events: [] }
  }

  const tile = getTileById(pending.tileId)
  const owner = state.players.find((p) => p.id === pending.ownerId)
  const heldAngelEntries = currentPlayer.heldAngelCards ?? []
  const [usedAngelEntry, ...restAngelEntries] = heldAngelEntries
  const decksAfterAngel = returnCardsToDeckBottom(
    state.chanceOrder,
    state.communityChestOrder,
    usedAngelEntry ? [usedAngelEntry] : [],
  )
  const players = state.players.map((p) =>
    p.id === currentPlayer.id
      ? {
          ...p,
          angelCards: Math.max(0, p.angelCards - 1),
          heldAngelCards: restAngelEntries,
        }
      : p,
  )

  return {
    state: {
      ...state,
      players,
      chanceOrder: decksAfterAngel.chanceOrder,
      communityChestOrder: decksAfterAngel.communityChestOrder,
      pendingRent: null,
      phase: pending.nextPhaseAfter,
      logs: appendLog(
        state.logs,
        `😇 ${currentPlayer.name} menggunakan Kartu Angel di ${tile.name}! Sewa $${pending.amount} ke ${owner?.name ?? 'lawan'} menjadi GRATIS!`,
      ),
    },
    events: [
      {
        type: 'ANGEL_CARD_USED',
        playerId: currentPlayer.id,
        ownerId: pending.ownerId,
        tileId: pending.tileId,
        savedAmount: pending.amount,
      },
    ],
  }
}

function handlePayNormalRent(state: GameState, currentPlayer: Player): ReducerResult {
  const pending = state.pendingRent
  if (
    state.phase !== 'awaiting_rent_decision' ||
    !pending ||
    pending.playerId !== currentPlayer.id
  ) {
    return { state, events: [] }
  }

  const owner = state.players.find((p) => p.id === pending.ownerId)
  if (!owner || owner.bankrupt) {
    return {
      state: { ...state, pendingRent: null, phase: pending.nextPhaseAfter },
      events: [],
    }
  }

  return applyRentPaymentOrDebt(
    state,
    currentPlayer,
    owner,
    pending.tileId,
    pending.amount,
    pending.nextPhaseAfter,
    [],
  )
}

function handleResolveCardTarget(
  state: GameState,
  currentPlayer: Player,
  action: Extract<GameAction, { type: 'RESOLVE_CARD_TARGET' }>,
): ReducerResult {
  const cardAct = state.pendingCardAction
  if (
    state.phase !== 'awaiting_card_target' ||
    !cardAct ||
    cardAct.playerId !== currentPlayer.id
  ) {
    return { state, events: [] }
  }

  if (cardAct.kind === 'forced_takeover') {
    const tid = action.targetTileId
    if (tid === undefined) return { state, events: [] }
    const fromOwnerId = state.owners[tid]
    const fromOwner = state.players.find((p) => p.id === fromOwnerId)
    if (
      !fromOwner ||
      fromOwner.id === currentPlayer.id ||
      fromOwner.bankrupt ||
      (state.houses[tid] ?? 0) >= 5
    ) {
      return { state, events: [] }
    }
    const tile = getTileById(tid)
    const nextOwners = { ...state.owners, [tid]: currentPlayer.id }
    return {
      state: {
        ...state,
        owners: nextOwners,
        pendingCardAction: null,
        phase: cardAct.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `⚡ ${currentPlayer.name} mengambil alih paksa ${tile.name} dari ${fromOwner.name}!`,
        ),
      },
      events: [
        {
          type: 'PROPERTY_TAKEN_OVER',
          fromPlayerId: fromOwner.id,
          toPlayerId: currentPlayer.id,
          tileId: tid,
          cardTitle: cardAct.cardTitle,
        },
      ],
    }
  }

  if (cardAct.kind === 'swap_property') {
    const sourceId = action.sourceTileId
    const targetId = action.targetTileId
    if (sourceId === undefined || targetId === undefined || sourceId === targetId) {
      return { state, events: [] }
    }
    if (state.owners[sourceId] !== currentPlayer.id || (state.houses[sourceId] ?? 0) >= 5) {
      return { state, events: [] }
    }
    const oppId = state.owners[targetId]
    const opp = state.players.find((p) => p.id === oppId)
    if (!opp || opp.id === currentPlayer.id || opp.bankrupt || (state.houses[targetId] ?? 0) >= 5) {
      return { state, events: [] }
    }
    const nextOwners = {
      ...state.owners,
      [sourceId]: opp.id,
      [targetId]: currentPlayer.id,
    }
    const sourceTile = getTileById(sourceId)
    const targetTile = getTileById(targetId)
    return {
      state: {
        ...state,
        owners: nextOwners,
        pendingCardAction: null,
        phase: cardAct.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `🔄 ${currentPlayer.name} menukar paksa ${sourceTile.name} dengan ${targetTile.name} milik ${opp.name}!`,
        ),
      },
      events: [
        {
          type: 'PROPERTIES_SWAPPED',
          playerId: currentPlayer.id,
          targetPlayerId: opp.id,
          sourceTileId: sourceId,
          targetTileId: targetId,
        },
      ],
    }
  }

  if (cardAct.kind === 'free_upgrade') {
    const tid = action.targetTileId
    if (tid === undefined) return { state, events: [] }
    const tile = getTileById(tid)
    const currLevel = state.houses[tid] ?? 0
    if (
      state.owners[tid] !== currentPlayer.id ||
      tile.type !== 'property' ||
      state.mortgaged[tid] ||
      currLevel >= 5
    ) {
      return { state, events: [] }
    }
    const nextLevel = currLevel + 1
    return {
      state: {
        ...state,
        houses: { ...state.houses, [tid]: nextLevel },
        pendingCardAction: null,
        phase: cardAct.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `🏗️ ${cardAct.cardTitle}: ${currentPlayer.name} meng-upgrade ${tile.name} GRATIS (${nextLevel >= 5 ? 'Hotel' : `${nextLevel} Rumah`})!`,
        ),
      },
      events: [
        {
          type: 'HOUSE_BUILT',
          playerId: currentPlayer.id,
          tileId: tid,
          level: nextLevel,
          cost: 0,
        },
      ],
    }
  }

  if (cardAct.kind === 'force_mortgage') {
    const tid = action.targetTileId
    if (tid === undefined) return { state, events: [] }
    const ownerId = state.owners[tid]
    const owner = state.players.find((p) => p.id === ownerId)
    if (!owner || owner.id === currentPlayer.id || owner.bankrupt || state.mortgaged[tid]) {
      return { state, events: [] }
    }
    const tile = getTileById(tid)
    const hasBuildings = tile.group
      ? getColorGroupTiles(tile.group).some((gt) => (state.houses[gt.id] ?? 0) > 0)
      : (state.houses[tid] ?? 0) > 0
    if (hasBuildings) return { state, events: [] }

    return {
      state: {
        ...state,
        mortgaged: { ...state.mortgaged, [tid]: true },
        pendingCardAction: null,
        phase: cardAct.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `💣 ${cardAct.cardTitle}: ${currentPlayer.name} memaksa ${tile.name} milik ${owner.name} menjadi tergadai!`,
        ),
      },
      events: [
        {
          type: 'PROPERTY_FORCED_MORTGAGED',
          playerId: currentPlayer.id,
          ownerId: owner.id,
          tileId: tid,
          cardTitle: cardAct.cardTitle,
        },
      ],
    }
  }

  if (cardAct.kind === 'swap_position') {
    const targetPid = action.targetPlayerId
    if (!targetPid || targetPid === currentPlayer.id) return { state, events: [] }
    const targetPlayer = state.players.find((p) => p.id === targetPid)
    if (!targetPlayer || targetPlayer.bankrupt || targetPlayer.inJail) {
      return { state, events: [] }
    }
    const myOldPos = currentPlayer.position
    const oppOldPos = targetPlayer.position
    const players = state.players.map((p) => {
      if (p.id === currentPlayer.id) return { ...p, position: oppOldPos }
      if (p.id === targetPlayer.id) return { ...p, position: myOldPos }
      return p
    })
    return {
      state: {
        ...state,
        players,
        pendingCardAction: null,
        phase: cardAct.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `✈️ ${currentPlayer.name} bertukar posisi papan dengan ${targetPlayer.name}!`,
        ),
      },
      events: [
        {
          type: 'POSITIONS_SWAPPED',
          playerId: currentPlayer.id,
          targetPlayerId: targetPlayer.id,
          playerTileId: myOldPos,
          targetTileId: oppOldPos,
        },
      ],
    }
  }

  return { state, events: [] }
}

function handleApplyDrawnCard(state: GameState, currentPlayer: Player): ReducerResult {
  const pending = state.pendingDrawnCard
  if (
    state.phase !== 'awaiting_card_reveal' ||
    !pending ||
    pending.playerId !== currentPlayer.id
  ) {
    return { state, events: [] }
  }

  const baseState: GameState = { ...state, pendingDrawnCard: null }
  const { card, deck, cardIndex, playerId, tileId, diceTotal, allowDoubleRollAgain, cardDepth } =
    pending
  const player = baseState.players.find((p) => p.id === playerId)
  if (!player) return { state: baseState, events: [] }

  const fallbackPhase: GameState['phase'] = allowDoubleRollAgain
    ? 'awaiting_roll'
    : 'awaiting_end_turn'
  const events: GameEvent[] = []
  const effect = card.effect

  if (effect.kind === 'cash') {
    if (effect.delta >= 0) {
      const players = baseState.players.map((p) =>
        p.id === playerId ? { ...p, cash: p.cash + effect.delta } : p,
      )
      events.push({ type: 'CASH_ADJUSTED', playerId, delta: effect.delta, reason: card.title })
      return {
        state: {
          ...baseState,
          players,
          phase: fallbackPhase,
          logs: appendLog(baseState.logs, `${player.name} menerima $${effect.delta} (${card.title}).`),
        },
        events,
      }
    }

    const debitRes = applyBankDebitOrBankrupt(
      baseState,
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
        baseState.currentPlayerIndex,
        baseState.turnNumber,
        debitRes.state.phase,
        baseState.doublesCount,
      ),
      events,
    }
  }

  if (effect.kind === 'collect_from_all') {
    let totalCollected = 0
    const players = baseState.players.map((p) => {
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
        ...baseState,
        players: updatedPlayers,
        phase: fallbackPhase,
        logs: appendLog(baseState.logs, `${player.name} mengumpulkan total $${totalCollected}!`),
      },
      events,
    }
  }

  if (effect.kind === 'pay_per_building') {
    let houseCount = 0
    let hotelCount = 0
    for (const [tidStr, owner] of Object.entries(baseState.owners)) {
      if (owner !== playerId) continue
      const lvl = baseState.houses[Number(tidStr)] ?? 0
      if (lvl >= 5) hotelCount += 1
      else if (lvl >= 1) houseCount += lvl
    }
    const totalDue = houseCount * effect.houseCost + hotelCount * effect.hotelCost
    if (totalDue === 0) {
      return {
        state: {
          ...baseState,
          phase: fallbackPhase,
          logs: appendLog(baseState.logs, `${player.name} belum punya bangunan, bebas biaya renovasi!`),
        },
        events,
      }
    }
    const debitRes = applyBankDebitOrBankrupt(
      baseState,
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
        baseState.currentPlayerIndex,
        baseState.turnNumber,
        debitRes.state.phase,
        baseState.doublesCount,
      ),
      events,
    }
  }

  if (effect.kind === 'get_out_of_jail_card') {
    const players = baseState.players.map((p) =>
      p.id === playerId
        ? {
            ...p,
            jailCards: p.jailCards + 1,
            heldJailCards: [...(p.heldJailCards ?? []), { deck, cardIndex }],
          }
        : p,
    )
    return {
      state: {
        ...baseState,
        players,
        phase: fallbackPhase,
        logs: appendLog(baseState.logs, `${player.name} menyimpan 1 Kartu Bebas Penjara!`),
      },
      events,
    }
  }

  if (effect.kind === 'angel_card') {
    const players = baseState.players.map((p) =>
      p.id === playerId
        ? {
            ...p,
            angelCards: (p.angelCards ?? 0) + 1,
            heldAngelCards: [...(p.heldAngelCards ?? []), { deck, cardIndex }],
          }
        : p,
    )
    return {
      state: {
        ...baseState,
        players,
        phase: fallbackPhase,
        logs: appendLog(baseState.logs, `${player.name} menyimpan 1 Kartu Angel Pelindung!`),
      },
      events,
    }
  }

  if (effect.kind === 'rent_boost') {
    events.push({ type: 'RENT_BOOST_ACTIVATED', playerId, cardTitle: card.title })
    return {
      state: {
        ...baseState,
        rentBoostByPlayer: { ...baseState.rentBoostByPlayer, [playerId]: true },
        phase: fallbackPhase,
        logs: appendLog(
          baseState.logs,
          `${player.name} mengaktifkan ${card.title}: seluruh propertinya 2× sewa hingga giliran berikutnya!`,
        ),
      },
      events,
    }
  }

  if (effect.kind === 'tax_leader') {
    const candidates = baseState.players.filter((p) => !p.bankrupt && p.id !== playerId && p.cash > 0)
    if (candidates.length === 0) {
      return {
        state: {
          ...baseState,
          phase: fallbackPhase,
          logs: appendLog(baseState.logs, `${player.name} menarik ${card.title}, namun belum ada lawan berdana.`),
        },
        events,
      }
    }
    const leader = [...candidates].sort((a, b) => b.cash - a.cash)[0]
    const rawCut = Math.round((leader.cash * effect.percent) / 100 / 5) * 5
    const amount = Math.min(leader.cash, Math.max(effect.minAmount, rawCut))
    const players = baseState.players.map((p) => {
      if (p.id === leader.id) return { ...p, cash: p.cash - amount }
      if (p.id === playerId) return { ...p, cash: p.cash + amount }
      return p
    })
    events.push({
      type: 'CASH_ADJUSTED',
      playerId,
      delta: amount,
      reason: `${card.title} dari ${leader.name}`,
    })
    return {
      state: {
        ...baseState,
        players,
        phase: fallbackPhase,
        logs: appendLog(
          baseState.logs,
          `${card.title}! ${leader.name} mentransfer $${amount} ke ${player.name}.`,
        ),
      },
      events,
    }
  }

  if (effect.kind === 'free_unmortgage') {
    const mortgagedTileIds = Object.keys(baseState.mortgaged)
      .map(Number)
      .filter((tid) => baseState.mortgaged[tid] && baseState.owners[tid] === playerId)

    if (mortgagedTileIds.length > 0) {
      mortgagedTileIds.sort((a, b) => {
        const ta = getTileById(a)
        const tb = getTileById(b)
        const va = ta.mortgageValue ?? Math.floor((ta.price ?? 0) / 2)
        const vb = tb.mortgageValue ?? Math.floor((tb.price ?? 0) / 2)
        return vb - va
      })
      const redeemedId = mortgagedTileIds[0]
      const redeemedTile = getTileById(redeemedId)
      const nextMortgaged = { ...baseState.mortgaged }
      delete nextMortgaged[redeemedId]
      events.push({
        type: 'PROPERTY_UNMORTGAGED',
        playerId,
        tileId: redeemedId,
        cost: 0,
      })
      return {
        state: {
          ...baseState,
          mortgaged: nextMortgaged,
          phase: fallbackPhase,
          logs: appendLog(
            baseState.logs,
            `${card.title}: ${player.name} menebus gadai ${redeemedTile.name} GRATIS!`,
          ),
        },
        events,
      }
    }

    const players = baseState.players.map((p) =>
      p.id === playerId ? { ...p, cash: p.cash + effect.fallbackCash } : p,
    )
    events.push({
      type: 'CASH_ADJUSTED',
      playerId,
      delta: effect.fallbackCash,
      reason: card.title,
    })
    return {
      state: {
        ...baseState,
        players,
        phase: fallbackPhase,
        logs: appendLog(
          baseState.logs,
          `${card.title}: tidak ada gadai, ${player.name} mendapat bonus $${effect.fallbackCash}!`,
        ),
      },
      events,
    }
  }

  if (effect.kind === 'steal_pot_percent') {
    const potTake =
      baseState.freeParkingPot > 0
        ? Math.max(20, Math.round((baseState.freeParkingPot * effect.percent) / 100))
        : 0
    const payout = potTake > 0 ? Math.min(baseState.freeParkingPot, potTake) : effect.fallbackCash
    const nextPot = potTake > 0 ? baseState.freeParkingPot - payout : baseState.freeParkingPot
    const players = baseState.players.map((p) =>
      p.id === playerId ? { ...p, cash: p.cash + payout } : p,
    )
    events.push({
      type: 'CASH_ADJUSTED',
      playerId,
      delta: payout,
      reason: card.title,
    })
    return {
      state: {
        ...baseState,
        players,
        freeParkingPot: nextPot,
        phase: fallbackPhase,
        logs: appendLog(
          baseState.logs,
          potTake > 0
            ? `${card.title}: ${player.name} menarik $${payout} dari Pot Tengah!`
            : `${card.title}: Pot Tengah kosong, ${player.name} menerima bonus $${payout}!`,
        ),
      },
      events,
    }
  }

  if (effect.kind === 'cash_per_property') {
    const ownedCount = Object.values(baseState.owners).filter((o) => o === playerId).length
    const payout =
      ownedCount > 0
        ? Math.min(effect.maxAmount, ownedCount * effect.amountPerProperty)
        : effect.fallbackCash
    const players = baseState.players.map((p) =>
      p.id === playerId ? { ...p, cash: p.cash + payout } : p,
    )
    events.push({
      type: 'CASH_ADJUSTED',
      playerId,
      delta: payout,
      reason: card.title,
    })
    return {
      state: {
        ...baseState,
        players,
        phase: fallbackPhase,
        logs: appendLog(
          baseState.logs,
          ownedCount > 0
            ? `${card.title}: ${player.name} menerima $${payout} (${ownedCount} properti).`
            : `${card.title}: ${player.name} menerima dana awal $${payout}.`,
        ),
      },
      events,
    }
  }

  if (effect.kind === 'pay_all_players') {
    const recipients = baseState.players.filter((p) => !p.bankrupt && p.id !== playerId)
    const totalDue = recipients.length * effect.amountPerPlayer
    if (totalDue === 0) {
      return { state: { ...baseState, phase: fallbackPhase }, events }
    }
    if (player.cash >= totalDue) {
      const players = baseState.players.map((p) => {
        if (p.id === playerId) return { ...p, cash: p.cash - totalDue }
        if (!p.bankrupt) return { ...p, cash: p.cash + effect.amountPerPlayer }
        return p
      })
      events.push({
        type: 'CASH_ADJUSTED',
        playerId,
        delta: -totalDue,
        reason: card.title,
      })
      return {
        state: {
          ...baseState,
          players,
          phase: fallbackPhase,
          logs: appendLog(
            baseState.logs,
            `${card.title}: ${player.name} mentraktir $${effect.amountPerPlayer} ke setiap pemain lain (total $${totalDue}).`,
          ),
        },
        events,
      }
    }

    const nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn' =
      fallbackPhase === 'awaiting_roll' ? 'awaiting_roll' : 'awaiting_end_turn'
    const pendingDebt: PendingDebt = {
      playerId,
      amount: totalDue,
      creditorId: null,
      reasonLabel: `${card.title} ($${effect.amountPerPlayer}/pemain)`,
      tileId,
      taxTileId: null,
      nextPhaseAfter,
      payAllPerPlayer: effect.amountPerPlayer,
    }
    events.push({
      type: 'DEBT_INCURRED',
      playerId,
      amount: totalDue,
      creditorId: null,
      reasonLabel: pendingDebt.reasonLabel,
    })
    return {
      state: {
        ...baseState,
        phase: 'awaiting_debt_settlement',
        pendingDebt,
        logs: appendLog(
          baseState.logs,
          `${player.name} harus membayar $${totalDue} (${card.title}). Jual aset, trade, atau nyatakan bangkrut!`,
        ),
      },
      events,
    }
  }

  if (
    effect.kind === 'forced_takeover' ||
    effect.kind === 'swap_property' ||
    effect.kind === 'free_upgrade' ||
    effect.kind === 'swap_position' ||
    effect.kind === 'force_mortgage'
  ) {
    const nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn' =
      fallbackPhase === 'awaiting_roll' ? 'awaiting_roll' : 'awaiting_end_turn'

    const activeOpponentIds = new Set(
      baseState.players.filter((p) => !p.bankrupt && p.id !== playerId).map((p) => p.id),
    )
    const myNonHotelTiles = Object.entries(baseState.owners)
      .filter(([tidStr, owner]) => owner === playerId && (baseState.houses[Number(tidStr)] ?? 0) < 5)
      .map(([tidStr]) => Number(tidStr))
    const oppNonHotelTiles = Object.entries(baseState.owners)
      .filter(
        ([tidStr, owner]) =>
          activeOpponentIds.has(owner) && (baseState.houses[Number(tidStr)] ?? 0) < 5,
      )
      .map(([tidStr]) => Number(tidStr))
    const myUpgradeableTiles = Object.entries(baseState.owners)
      .filter(([tidStr, owner]) => {
        const tid = Number(tidStr)
        const t = getTileById(tid)
        return (
          owner === playerId &&
          t.type === 'property' &&
          !baseState.mortgaged[tid] &&
          (baseState.houses[tid] ?? 0) < 5
        )
      })
      .map(([tidStr]) => Number(tidStr))
    const swappableOpponents = baseState.players.filter(
      (p) => !p.bankrupt && p.id !== playerId && !p.inJail,
    )
    const oppMortgageableTiles = Object.entries(baseState.owners)
      .filter(([tidStr, owner]) => {
        const tid = Number(tidStr)
        if (!activeOpponentIds.has(owner) || baseState.mortgaged[tid]) return false
        const t = getTileById(tid)
        if (t.group) {
          return !getColorGroupTiles(t.group).some((gt) => (baseState.houses[gt.id] ?? 0) > 0)
        }
        return (baseState.houses[tid] ?? 0) === 0
      })
      .map(([tidStr]) => Number(tidStr))

    const hasValidTargets =
      (effect.kind === 'forced_takeover' && oppNonHotelTiles.length > 0) ||
      (effect.kind === 'swap_property' &&
        myNonHotelTiles.length > 0 &&
        oppNonHotelTiles.length > 0) ||
      (effect.kind === 'free_upgrade' && myUpgradeableTiles.length > 0) ||
      (effect.kind === 'swap_position' && swappableOpponents.length > 0) ||
      (effect.kind === 'force_mortgage' && oppMortgageableTiles.length > 0)

    if (!hasValidTargets) {
      const consolation = 100
      const players = baseState.players.map((p) =>
        p.id === playerId ? { ...p, cash: p.cash + consolation } : p,
      )
      events.push({
        type: 'CASH_ADJUSTED',
        playerId,
        delta: consolation,
        reason: `${card.title} (Kompensasi)`,
      })
      return {
        state: {
          ...baseState,
          players,
          phase: fallbackPhase,
          logs: appendLog(
            baseState.logs,
            `${card.title}: target tidak tersedia — ${player.name} menerima kompensasi $${consolation}.`,
          ),
        },
        events,
      }
    }

    const pendingCardAction: PendingCardAction = {
      kind: effect.kind,
      playerId,
      cardTitle: card.title,
      nextPhaseAfter,
    }
    return {
      state: {
        ...baseState,
        phase: 'awaiting_card_target',
        pendingCardAction,
        logs: appendLog(
          baseState.logs,
          `${player.name} menarik ${card.title} — pilih target aksi!`,
        ),
      },
      events,
    }
  }

  if (effect.kind === 'go_to_jail') {
    const players = baseState.players.map((p) =>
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
        ...baseState,
        players,
        phase: 'awaiting_end_turn',
        doublesCount: 0,
        pendingPropertyTileId: null,
        logs: appendLog(baseState.logs, `${player.name} dikirim ke Penjara oleh kartu!`),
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

    const goPayout = computeGoPayout(baseState.config, passedGo, targetTileId)
    const players = baseState.players.map((p) =>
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
    let nextLogs = baseState.logs
    if (passedGo && goPayout > 0) {
      events.push({ type: 'PASSED_GO', playerId, amount: goPayout })
      nextLogs = appendLog(
        nextLogs,
        baseState.config.doubleGoBonus && targetTileId === 0
          ? `${player.name} mendarat tepat di MULAI dan mendapat bonus 2x ($${goPayout})!`
          : `${player.name} melewati MULAI dan mendapat $${goPayout}!`,
      )
    }

    return resolveTileLanding(
      { ...baseState, players, logs: nextLogs },
      playerId,
      targetTileId,
      diceTotal,
      allowDoubleRollAgain,
      events,
      cardDepth + 1,
    )
  }

  return { state: { ...baseState, phase: fallbackPhase }, events }
}

function handleSkipCardAction(state: GameState, currentPlayer: Player): ReducerResult {
  const cardAct = state.pendingCardAction
  if (
    state.phase !== 'awaiting_card_target' ||
    !cardAct ||
    cardAct.playerId !== currentPlayer.id
  ) {
    return { state, events: [] }
  }
  return {
    state: {
      ...state,
      pendingCardAction: null,
      phase: cardAct.nextPhaseAfter,
      logs: appendLog(state.logs, `${currentPlayer.name} melewati aksi ${cardAct.cardTitle}.`),
    },
    events: [],
  }
}

function handleEndTurn(state: GameState, currentPlayer: Player): ReducerResult {
  if (state.phase !== 'awaiting_end_turn') {
    return { state, events: [] }
  }

  const nextIndex = findNextActivePlayerIndex(state.players, state.currentPlayerIndex)
  const nextPlayer = state.players[nextIndex]
  const nextTurnNumber = state.turnNumber + 1
  const nextRentBoostByPlayer = state.rentBoostByPlayer[nextPlayer.id]
    ? (() => {
        const copy = { ...state.rentBoostByPlayer }
        delete copy[nextPlayer.id]
        return copy
      })()
    : state.rentBoostByPlayer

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
      rentBoostByPlayer: nextRentBoostByPlayer,
      logs,
    },
    events,
  }
}
