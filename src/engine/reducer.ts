import {
  BOARD_SIZE,
  BOARD_TILES,
  COLOR_GROUP_LABELS,
  getColorGroupLabel,
  MAX_PLAYERS,
  MIN_PLAYERS,
  RAILROAD_RENT_LEVELS,
  TEAM_LABELS,
  UTILITY_DICE_MULTIPLIERS,
  formatRentMultiplier,
  getBoardRoundFromPlayers,
  getBoardSize,
  getBoardTiles,
  getCornerTileIds,
  getRentPhaseFromRound,
  getRentPhaseMultiplier,
  getTileById,
  getTileSideIndex,
  isOwnableTile,
  isTileLockedByCountryBuyFirst,
  normalizeGameConfig,
  normalizeTeamId,
  pickUnusedColor,
  resolveCardTargetTileId,
} from './boardData'
import { CHANCE_CARDS, COMMUNITY_CHEST_CARDS, localizeCardForBoard } from './cards'
import { generateDynamicCodingChallenge } from './codingChallenges'
import { normalizeDiceSkinId } from './diceCatalog'
import { createEmptyPlayerMatchStats } from './titles'
import {
  ACTIVE_SKILLS,
  MAX_PACKET_SNIFFER_USES,
  PASSIVE_SKILLS,
  getActiveSkill,
  getInstantCashBonus,
  getPassiveSkill,
  getPickpocketAmount,
} from './skills'
import type {
  ActiveSkillId,
  AmnestyOffer,
  AuctionState,
  CardDeckType,
  CashEndpoint,
  ColorGroup,
  ComplexInvestment,
  DistrictEconomyState,
  DuelMode,
  DuelStake,
  DuelState,
  GameAction,
  GameCard,
  GameConfig,
  GameEvent,
  GameState,
  HeldDeckCard,
  PendingCodingChallenge,
  PlayerMatchStats,
  RpsChoice,
  HiddenTrap,
  HiddenTrapKind,
  PassiveSkillId,
  PendingCardAction,
  PendingDebt,
  PendingDrawnCard,
  PendingInvestmentOffer,
  PendingRent,
  Player,
  PlayerSetupConfig,
  ReducerResult,
  TeamId,
  Tile,
  TradeOffer,
} from './types'

const MAX_LOGS = 40
export const AUCTION_MIN_STEP = 10
export const MAX_COMPLEX_INVESTOR_SHARE = 40
export const MAX_PLAYER_INVESTED_COMPLEXES = 2
export const INVESTOR_ENTRY_PREMIUM_RATE = 0.25
export const INVESTOR_HOTEL_PREMIUM_RATE = 0.5
export const INVESTOR_SELL_LIQUIDATION_RATE = 0.75
export const INVESTOR_CORPORATE_RENT_BONUS = 1.15

let tradeCounter = 1
let amnestyCounter = 1
let trapCounter = 1

function appendLog(logs: string[], entry: string): string[] {
  const next = [entry, ...logs]
  return next.length > MAX_LOGS ? next.slice(0, MAX_LOGS) : next
}

function pushCashFlow(
  events: GameEvent[],
  from: CashEndpoint,
  to: CashEndpoint,
  amount: number,
  reason: string,
): void {
  if (amount <= 0) return
  if (from.kind === 'player' && to.kind === 'player' && from.playerId === to.playerId) return
  events.push({ type: 'CASH_FLOW', from, to, amount, reason })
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
  tiles: readonly Tile[] = BOARD_TILES,
): number {
  let count = 0
  for (const tile of tiles) {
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
  tiles: readonly Tile[] = BOARD_TILES,
): boolean {
  if (!group) return false
  const groupTiles = tiles.filter((t) => t.group === group)
  return groupTiles.length > 0 && groupTiles.every((t) => owners[t.id] === ownerId)
}

export function isTeammate(
  state: Partial<Pick<GameState, 'players' | 'config'>>,
  playerIdA: string | null | undefined,
  playerIdB: string | null | undefined,
): boolean {
  if (!state.config?.teamMode || !playerIdA || !playerIdB || playerIdA === playerIdB) {
    return false
  }
  const players = state.players ?? []
  const pA = players.find((p) => p.id === playerIdA)
  const pB = players.find((p) => p.id === playerIdB)
  return Boolean(pA?.teamId && pB?.teamId && pA.teamId === pB.teamId)
}

export function teamOwnsFullColorGroup(
  state: Pick<GameState, 'owners'> & Partial<Pick<GameState, 'players' | 'config'>>,
  playerId: string,
  group: Tile['group'],
): boolean {
  if (!group) return false
  const tiles = getBoardTiles(state.config)
  if (!state.config?.teamMode) {
    return ownsFullColorGroup(state.owners, playerId, group, tiles)
  }
  const groupTiles = tiles.filter((t) => t.group === group)
  if (groupTiles.length === 0) return false
  return groupTiles.every((t) => {
    const owner = state.owners[t.id]
    return Boolean(owner && (owner === playerId || isTeammate(state, playerId, owner)))
  })
}

export function getColorGroupTiles(
  group: Tile['group'],
  configOrPreset?: Partial<GameConfig> | null,
): Tile[] {
  if (!group) return []
  return getBoardTiles(configOrPreset).filter((t) => t.group === group)
}

export function getComplexSingleOwner(
  owners: Record<number, string>,
  group?: ColorGroup | null,
  configOrPreset?: Partial<GameConfig> | null,
): string | null {
  if (!group) return null
  const groupTiles = getColorGroupTiles(group, configOrPreset)
  if (groupTiles.length === 0) return null
  const firstOwner = owners[groupTiles[0].id]
  if (!firstOwner) return null
  return groupTiles.every((t) => owners[t.id] === firstOwner) ? firstOwner : null
}

export function getComplexInvestment(
  state: Pick<GameState, 'complexInvestors' | 'owners'> & Partial<Pick<GameState, 'config'>>,
  group?: ColorGroup | null,
): ComplexInvestment | null {
  if (!group) return null
  const inv = state.complexInvestors?.[group]
  if (!inv || inv.sharePercent <= 0) return null
  const ownerId = getComplexSingleOwner(state.owners, group, state.config)
  if (!ownerId || ownerId === inv.investorId) return null
  return inv
}

export function isTileProtectedByInvestor(
  state: Pick<GameState, 'complexInvestors' | 'owners'> & Partial<Pick<GameState, 'config'>>,
  tileId: number,
): boolean {
  const tile = getTileById(tileId, state.config)
  return Boolean(tile.group && getComplexInvestment(state, tile.group))
}

export function countPlayerInvestments(
  state: Pick<GameState, 'complexInvestors' | 'owners'>,
  playerId: string,
): number {
  let count = 0
  for (const grp of Object.keys(state.complexInvestors ?? {}) as ColorGroup[]) {
    const inv = getComplexInvestment(state, grp)
    if (inv && inv.investorId === playerId) {
      count += 1
    }
  }
  return count
}

export function computeComplexValuation(
  state: Pick<GameState, 'houses'> & Partial<Pick<GameState, 'config'>>,
  group: ColorGroup,
): number {
  return getColorGroupTiles(group, state.config).reduce((sum, tile) => {
    const land = tile.price ?? 0
    const buildings = (state.houses[tile.id] ?? 0) * (tile.houseCost ?? 0)
    return sum + land + buildings
  }, 0)
}

export function isComplexFullHotel(
  state: Pick<GameState, 'houses'> & Partial<Pick<GameState, 'config'>>,
  group?: ColorGroup | null,
): boolean {
  if (!group) return false
  const tiles = getColorGroupTiles(group, state.config)
  return tiles.length > 0 && tiles.every((t) => (state.houses[t.id] ?? 0) >= 5)
}

export function getInvestorPremiumRate(
  state: Pick<GameState, 'houses'>,
  group?: ColorGroup | null,
): number {
  return isComplexFullHotel(state, group)
    ? INVESTOR_HOTEL_PREMIUM_RATE
    : INVESTOR_ENTRY_PREMIUM_RATE
}

export function computeInvestorPurchaseCost(
  valuation: number,
  deltaPercent: number,
  premiumRate = INVESTOR_ENTRY_PREMIUM_RATE,
): number {
  const pct = Math.max(0, Math.floor(deltaPercent))
  if (pct <= 0 || valuation <= 0) return 0
  return Math.max(1, Math.round(valuation * (pct / 100) * (1 + premiumRate)))
}

export function computeInvestorSellRefund(valuation: number, sellPercent: number): number {
  const pct = Math.max(0, Math.floor(sellPercent))
  if (pct <= 0 || valuation <= 0) return 0
  return Math.max(1, Math.round(valuation * (pct / 100) * INVESTOR_SELL_LIQUIDATION_RATE))
}

export function computeInvestorPartialRent(rawRent: number, sharePercent: number): number {
  const cleanRent = Math.max(0, Math.floor(rawRent))
  if (cleanRent <= 0) return 0
  const pct = Math.max(0, Math.floor(sharePercent))
  if (pct >= MAX_COMPLEX_INVESTOR_SHARE) return 0
  // Cara 2: (Sewa x 50%) - saham%
  const halfRent = cleanRent * 0.5
  return Math.max(1, Math.floor(halfRent * (1 - pct / 100)))
}

export function canSellInvestmentShare(
  state: Pick<GameState, 'phase' | 'complexInvestors' | 'owners' | 'houses'>,
  playerId: string,
  group: ColorGroup,
  sellPercent: number,
): {
  ok: boolean
  reason?: string
  investment?: ComplexInvestment
  valuation: number
  refund: number
  remainingPercent: number
} {
  const inv = getComplexInvestment(state, group)
  const valuation = computeComplexValuation(state, group)
  if (!canManageLiquidAssetsPhase(state.phase)) {
    return {
      ok: false,
      reason: 'Tidak dapat menjual saham pada fase ini.',
      valuation,
      refund: 0,
      remainingPercent: inv?.sharePercent ?? 0,
    }
  }
  if (!inv || inv.investorId !== playerId || inv.sharePercent <= 0) {
    return {
      ok: false,
      reason: 'Kamu bukan investor di komplek ini.',
      valuation,
      refund: 0,
      remainingPercent: 0,
    }
  }
  const cleanSell = Math.floor(sellPercent)
  if (!Number.isFinite(cleanSell) || cleanSell < 1 || cleanSell > inv.sharePercent) {
    return {
      ok: false,
      reason: `Persentase jual harus antara 1% dan ${inv.sharePercent}%.`,
      investment: inv,
      valuation,
      refund: 0,
      remainingPercent: inv.sharePercent,
    }
  }
  const refund = computeInvestorSellRefund(valuation, cleanSell)
  return {
    ok: true,
    investment: inv,
    valuation,
    refund,
    remainingPercent: inv.sharePercent - cleanSell,
  }
}

export function computeMaxAffordableInvestPercent(
  cash: number,
  valuation: number,
  maxAddPercent: number,
  premiumRate = INVESTOR_ENTRY_PREMIUM_RATE,
): number {
  const cap = Math.min(MAX_COMPLEX_INVESTOR_SHARE, Math.max(0, Math.floor(maxAddPercent)))
  for (let p = cap; p >= 1; p -= 1) {
    if (computeInvestorPurchaseCost(valuation, p, premiumRate) <= cash) {
      return p
    }
  }
  return 0
}

export function splitAmountByShare(
  amount: number,
  sharePercent: number,
): { ownerShare: number; investorShare: number } {
  const cleanAmount = Math.max(0, Math.floor(amount))
  const pct = Math.max(0, Math.min(MAX_COMPLEX_INVESTOR_SHARE, sharePercent))
  const investorShare = Math.floor(cleanAmount * (pct / 100))
  return {
    ownerShare: cleanAmount - investorShare,
    investorShare,
  }
}

export function getBuildPaymentSplit(
  state: Pick<GameState, 'players' | 'owners' | 'complexInvestors'>,
  ownerId: string,
  group: ColorGroup | undefined,
  grossCost: number,
): {
  ownerCost: number
  investorCost: number
  investorWillDilute: boolean
  investor: Player | null
  investment: ComplexInvestment | null
} {
  const inv = getComplexInvestment(state, group)
  if (!inv || inv.investorId === ownerId || grossCost <= 0) {
    return {
      ownerCost: grossCost,
      investorCost: 0,
      investorWillDilute: false,
      investor: null,
      investment: null,
    }
  }
  const investor = state.players.find((p) => p.id === inv.investorId && !p.bankrupt) ?? null
  if (!investor) {
    return {
      ownerCost: grossCost,
      investorCost: 0,
      investorWillDilute: false,
      investor: null,
      investment: null,
    }
  }
  const investorDue = Math.round(grossCost * (inv.sharePercent / 100))
  if (investor.cash >= investorDue) {
    return {
      ownerCost: grossCost - investorDue,
      investorCost: investorDue,
      investorWillDilute: false,
      investor,
      investment: inv,
    }
  }
  return {
    ownerCost: grossCost,
    investorCost: 0,
    investorWillDilute: investorDue > 0,
    investor,
    investment: inv,
  }
}

export function getEffectivePropertyBuyPrice(tile: Tile, buyer?: Player | null): number {
  const base = tile.price ?? 0
  return buyer?.passiveSkill === 'land_broker' ? Math.floor(base * 0.9) : base
}

export function getEffectiveHouseCost(
  baseCost: number,
  player?: Player | null,
  useCardDiscount = false,
): number {
  const afterPassive =
    player?.passiveSkill === 'master_builder' ? Math.floor(baseCost * 0.85) : baseCost
  const hasCard = Boolean(useCardDiscount && player && (player.buildDiscountCards ?? 0) > 0)
  return hasCard ? Math.floor(afterPassive / 2) : afterPassive
}

export function getEffectiveJailBailCost(config: GameConfig, player?: Player | null): number {
  return player?.passiveSkill === 'tax_evader'
    ? Math.floor(config.jailBailCost / 2)
    : config.jailBailCost
}

export function getEffectiveTaxAmount(baseTax: number, player?: Player | null): number {
  return player?.passiveSkill === 'tax_evader' ? 0 : baseTax
}

export function calculateTileRent(
  tile: Tile,
  owners: Record<number, string>,
  diceTotal: number,
  houses: Record<number, number> = {},
  mortgaged: Record<number, boolean> = {},
  rentBoostByPlayer: Record<string, boolean> = {},
  embargoedGroups: Partial<Record<ColorGroup, string>> = {},
  ownerPassiveSkill?: PassiveSkillId | null,
  skillRentBoostByPlayer: Record<string, boolean> = {},
  rentPhase = 1,
  complexInvestors: Partial<Record<ColorGroup, ComplexInvestment>> = {},
  isTeamFullGroup = false,
  boardOptions?: {
    config?: Partial<GameConfig>
    festivalTileId?: number | null
    districtEconomy?: DistrictEconomyState | null
    monumentPrices?: Record<number, number>
  },
): number {
  const ownerId = owners[tile.id]
  if (!ownerId || mortgaged[tile.id]) return 0
  if (tile.group && embargoedGroups[tile.group]) return 0

  const boardTiles = getBoardTiles(boardOptions?.config)
  const boardSize = boardTiles.length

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
      rent =
        ownsFullColorGroup(owners, ownerId, tile.group, boardTiles) || isTeamFullGroup
          ? base * 2
          : base
    }
  } else if (tile.type === 'railroad') {
    const count = countOwnedByType(owners, ownerId, 'railroad', boardTiles)
    rent =
      count > 0
        ? (RAILROAD_RENT_LEVELS[Math.min(count, RAILROAD_RENT_LEVELS.length) - 1] ?? 300)
        : 0
  } else if (tile.type === 'utility') {
    const count = countOwnedByType(owners, ownerId, 'utility', boardTiles)
    rent = diceTotal * (count >= 2 ? UTILITY_DICE_MULTIPLIERS[1] : UTILITY_DICE_MULTIPLIERS[0])
  } else if (tile.type === 'toll_bridge') {
    const count = countOwnedByType(owners, ownerId, 'toll_bridge', boardTiles)
    rent = (tile.baseRent ?? 45) * (count >= 2 ? 2 : 1)
  } else if (tile.type === 'commercial_hub') {
    const level = Math.max(0, Math.min(3, houses[tile.id] ?? 0))
    const levels = tile.rentLevels ?? [60, 170, 350, 600, 600, 600]
    rent = levels[level] ?? (tile.baseRent ?? 60)
  } else if (tile.type === 'monument') {
    rent = boardOptions?.monumentPrices?.[tile.id] ?? (tile.baseRent ?? 200)
  }

  if (ownerPassiveSkill === 'rent_tycoon' && rent > 0) {
    rent = Math.floor(rent * 1.15)
  }

  if (rentBoostByPlayer[ownerId]) {
    rent *= 2
  } else if (skillRentBoostByPlayer[ownerId]) {
    rent = Math.floor(rent * 1.5)
  }

  if (boardOptions?.festivalTileId === tile.id && rent > 0) {
    rent = Math.floor(rent * 1.5)
  }

  const distEcon = boardOptions?.districtEconomy
  if (distEcon && rent > 0 && getTileSideIndex(tile.id, boardSize) === distEcon.sideIndex) {
    rent =
      distEcon.mode === 'boom'
        ? Math.floor(rent * 1.5)
        : Math.max(1, Math.floor(rent * 0.5))
  }

  const phaseMultiplier = getRentPhaseMultiplier(rentPhase)
  if (phaseMultiplier > 1 && rent > 0) {
    rent = Math.floor(rent * phaseMultiplier)
  }
  if (
    rent > 0 &&
    tile.group &&
    complexInvestors[tile.group] &&
    (complexInvestors[tile.group]?.sharePercent ?? 0) > 0 &&
    ownsFullColorGroup(owners, ownerId, tile.group, boardTiles) &&
    complexInvestors[tile.group]?.investorId !== ownerId
  ) {
    rent = Math.floor(rent * INVESTOR_CORPORATE_RENT_BONUS)
  }
  return rent
}

export function canFreeUpgradeTile(
  state: Pick<GameState, 'owners' | 'houses' | 'mortgaged'> & Partial<Pick<GameState, 'players' | 'config'>>,
  playerId: string,
  tileId: number,
  requireFullGroupEven = false,
): boolean {
  const tile = getTileById(tileId, state.config)
  const currLevel = state.houses[tileId] ?? 0
  const ownerId = state.owners[tileId]
  const canAccessTile = Boolean(
    ownerId && (ownerId === playerId || isTeammate(state, playerId, ownerId)),
  )
  if (
    !canAccessTile ||
    tile.type !== 'property' ||
    state.mortgaged[tileId] ||
    currLevel >= 5
  ) {
    return false
  }
  if (!requireFullGroupEven) {
    return true
  }
  if (!tile.group || !teamOwnsFullColorGroup(state, playerId, tile.group)) {
    return false
  }
  const groupTiles = getColorGroupTiles(tile.group, state.config)
  if (groupTiles.some((t) => state.mortgaged[t.id])) {
    return false
  }
  const minLevel = Math.min(...groupTiles.map((t) => state.houses[t.id] ?? 0))
  return currLevel <= minLevel
}

export const PICKPOCKET_MAX_DISTANCE = 4

export interface PickpocketCandidate {
  player: Player
  distance: number
  direction: 'same' | 'ahead' | 'behind'
  inRange: boolean
}

export function getPickpocketCandidates(
  players: readonly Player[],
  casterId: string,
  teamMode = false,
  boardSize = BOARD_SIZE,
): PickpocketCandidate[] {
  const caster = players.find((p) => p.id === casterId)
  if (!caster) return []
  return players
    .filter((p) => {
      if (p.bankrupt || p.id === casterId) return false
      if (teamMode && caster.teamId && p.teamId && caster.teamId === p.teamId) return false
      return true
    })
    .map((p) => {
      const forward = (p.position - caster.position + boardSize) % boardSize
      const backward = (caster.position - p.position + boardSize) % boardSize
      const direction: PickpocketCandidate['direction'] =
        forward === 0 ? 'same' : forward <= backward ? 'ahead' : 'behind'
      const distance = forward === 0 ? 0 : Math.min(forward, backward)
      return {
        player: p,
        distance,
        direction,
        inRange: distance <= PICKPOCKET_MAX_DISTANCE && p.cash > 0,
      }
    })
    .sort((a, b) => {
      if (a.inRange !== b.inRange) return a.inRange ? -1 : 1
      return a.distance - b.distance
    })
}

export function getPickpocketTargets(
  players: readonly Player[],
  casterId: string,
  teamMode = false,
  boardSize = BOARD_SIZE,
): PickpocketCandidate[] {
  return getPickpocketCandidates(players, casterId, teamMode, boardSize).filter((c) => c.inRange)
}

export function canBuildHouse(
  state: GameState,
  playerId: string,
  tileId: number,
  useDiscount = false,
): {
  ok: boolean
  reason?: string
  cost: number
  ownerCost?: number
  investorCost?: number
  investorWillDilute?: boolean
  nextLevel: number
} {
  const tile = getTileById(tileId, state.config)
  const baseCost = tile.houseCost ?? 100
  const currLevel = state.houses[tileId] ?? 0
  const player = state.players.find((p) => p.id === playerId)
  const ownerId = state.owners[tileId]
  const cost = getEffectiveHouseCost(baseCost, player, useDiscount)
  const split = getBuildPaymentSplit(state, ownerId ?? playerId, tile.group, cost)

  const canAccess = Boolean(ownerId && (ownerId === playerId || isTeammate(state, playerId, ownerId)))

  if (tile.type === 'commercial_hub') {
    if (!canAccess) {
      return { ok: false, reason: 'Bukan milik tim kamu.', cost, nextLevel: currLevel }
    }
    if (state.mortgaged[tileId]) {
      return { ok: false, reason: 'Mall sedang digadai.', cost, nextLevel: currLevel }
    }
    if (currLevel >= 3) {
      return { ok: false, reason: 'Sudah maksimal (Mall Lv.3).', cost, nextLevel: currLevel }
    }
    if (!player || player.cash < cost) {
      return { ok: false, reason: `Uang kurang ($${cost}).`, cost, ownerCost: cost, nextLevel: currLevel }
    }
    return { ok: true, cost, ownerCost: cost, investorCost: 0, investorWillDilute: false, nextLevel: currLevel + 1 }
  }

  if (tile.type !== 'property' || !tile.group) {
    return { ok: false, reason: 'Bukan petak properti.', cost, nextLevel: currLevel }
  }
  if (!canAccess) {
    return { ok: false, reason: 'Bukan milik tim kamu.', cost, nextLevel: currLevel }
  }
  if (!teamOwnsFullColorGroup(state, playerId, tile.group)) {
    return { ok: false, reason: 'Harus punya 1 komplek warna lengkap.', cost, nextLevel: currLevel }
  }
  const groupTiles = getColorGroupTiles(tile.group, state.config)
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
  if (!player || player.cash < split.ownerCost) {
    return {
      ok: false,
      reason: `Uang kurang ($${split.ownerCost}).`,
      cost,
      ownerCost: split.ownerCost,
      investorCost: split.investorCost,
      investorWillDilute: split.investorWillDilute,
      nextLevel: currLevel,
    }
  }

  return {
    ok: true,
    cost,
    ownerCost: split.ownerCost,
    investorCost: split.investorCost,
    investorWillDilute: split.investorWillDilute,
    nextLevel: currLevel + 1,
  }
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
  ownerCost?: number
  investorCost?: number
  investorWillDilute?: boolean
  nextLevel: number
  isCatchUp: boolean
} {
  if (!group) {
    return { ok: false, reason: 'Tidak memiliki grup warna.', tileIds: [], totalCost: 0, nextLevel: 0, isCatchUp: false }
  }
  const groupTiles = getColorGroupTiles(group, state.config)
  if (!teamOwnsFullColorGroup(state, playerId, group)) {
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
  const player = state.players.find((p) => p.id === playerId)
  const totalCost = targetTiles.reduce(
    (sum, t) => sum + getEffectiveHouseCost(t.houseCost ?? 100, player, false),
    0,
  )
  const complexOwnerId = getComplexSingleOwner(state.owners, group, state.config) ?? playerId
  const split = getBuildPaymentSplit(state, complexOwnerId, group, totalCost)
  const isCatchUp = targetTiles.length < groupTiles.length

  if (!player || player.cash < split.ownerCost) {
    return {
      ok: false,
      reason: `Uang kurang ($${split.ownerCost}).`,
      tileIds: targetTiles.map((t) => t.id),
      totalCost,
      ownerCost: split.ownerCost,
      investorCost: split.investorCost,
      investorWillDilute: split.investorWillDilute,
      nextLevel: minLevel + 1,
      isCatchUp,
    }
  }

  return {
    ok: true,
    tileIds: targetTiles.map((t) => t.id),
    totalCost,
    ownerCost: split.ownerCost,
    investorCost: split.investorCost,
    investorWillDilute: split.investorWillDilute,
    nextLevel: minLevel + 1,
    isCatchUp,
  }
}

export function canSellHouse(
  state: GameState,
  playerId: string,
  tileId: number,
): { ok: boolean; reason?: string; refund: number; nextLevel: number } {
  const tile = getTileById(tileId, state.config)
  const refund = Math.floor((tile.houseCost ?? 100) / 2)
  const currLevel = state.houses[tileId] ?? 0

  if (tile.type === 'commercial_hub') {
    if (state.owners[tileId] !== playerId) {
      return { ok: false, reason: 'Bukan milikmu.', refund, nextLevel: currLevel }
    }
    if (currLevel <= 0) {
      return { ok: false, reason: 'Belum ada upgrade Mall.', refund, nextLevel: currLevel }
    }
    return { ok: true, refund, nextLevel: currLevel - 1 }
  }

  if (tile.type !== 'property' || !tile.group || state.owners[tileId] !== playerId) {
    return { ok: false, reason: 'Bukan propertimu.', refund, nextLevel: currLevel }
  }
  if (currLevel <= 0) {
    return { ok: false, reason: 'Belum ada bangunan.', refund, nextLevel: currLevel }
  }
  const ownedGroupTiles = getColorGroupTiles(tile.group, state.config).filter(
    (t) => state.owners[t.id] === playerId,
  )
  const maxLevel = Math.max(...ownedGroupTiles.map((t) => state.houses[t.id] ?? 0))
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
  const tile = getTileById(tileId, state.config)
  const amount = tile.mortgageValue ?? Math.floor((tile.price ?? 0) / 2)

  if (!isOwnableTile(tile) || state.owners[tileId] !== playerId) {
    return { ok: false, reason: 'Bukan milikmu.', amount }
  }
  if (state.mortgaged[tileId]) {
    return { ok: false, reason: 'Sudah tergadai.', amount }
  }
  if (tile.group) {
    const ownedGroupTiles = getColorGroupTiles(tile.group, state.config).filter(
      (t) => state.owners[t.id] === playerId,
    )
    if (ownedGroupTiles.some((t) => (state.houses[t.id] ?? 0) > 0)) {
      return { ok: false, reason: 'Jual semua rumah di komplek milikmu sebelum menggadai.', amount }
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
    const tile = getTileById(tid, state.config)
    const houses = state.houses[tid] ?? 0
    if ((tile.type === 'property' || tile.type === 'commercial_hub') && houses > 0) {
      total += houses * Math.floor((tile.houseCost ?? 100) / 2)
    }
    if (!state.mortgaged[tid]) {
      total += tile.mortgageValue ?? Math.floor((tile.price ?? 0) / 2)
    }
  }
  for (const grp of Object.keys(state.complexInvestors ?? {}) as ColorGroup[]) {
    const inv = getComplexInvestment(state, grp)
    if (inv && inv.investorId === playerId && inv.sharePercent > 0) {
      const valuation = computeComplexValuation(state, grp)
      total += computeInvestorSellRefund(valuation, inv.sharePercent)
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
): { ok: boolean; reason?: string; cost: number; loanSharkFee?: number } {
  const tile = getTileById(tileId, state.config)
  const mortgageVal = tile.mortgageValue ?? Math.floor((tile.price ?? 0) / 2)
  const hasLoanSharkOpp = state.players.some(
    (p) =>
      !p.bankrupt &&
      p.id !== playerId &&
      !isTeammate(state, playerId, p.id) &&
      p.passiveSkill === 'loan_shark',
  )
  const loanSharkFee = hasLoanSharkOpp ? Math.ceil(mortgageVal * 0.1) : 0
  const cost = Math.ceil(mortgageVal * 1.1) + loanSharkFee

  if (!isOwnableTile(tile) || state.owners[tileId] !== playerId) {
    return { ok: false, reason: 'Bukan milikmu.', cost, loanSharkFee }
  }
  if (!state.mortgaged[tileId]) {
    return { ok: false, reason: 'Tidak sedang digadai.', cost, loanSharkFee }
  }
  const player = state.players.find((p) => p.id === playerId)
  if (!player || player.cash < cost) {
    return { ok: false, reason: `Uang tebus kurang ($${cost}).`, cost, loanSharkFee }
  }

  return { ok: true, cost, loanSharkFee }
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

function checkWinner(
  players: Player[],
  teamMode = false,
): { player: Player; teamId: TeamId | null } | null {
  const active = players.filter((p) => !p.bankrupt)
  if (active.length === 0) return null
  if (!teamMode) {
    return active.length === 1 ? { player: active[0], teamId: null } : null
  }
  const activeTeams = new Set(active.map((p) => p.teamId).filter((tid): tid is TeamId => Boolean(tid)))
  if (activeTeams.size <= 1) {
    return { player: active[0], teamId: active[0].teamId ?? null }
  }
  return null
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
  complexInvestors: Partial<Record<ColorGroup, ComplexInvestment>> = {},
  config?: Partial<GameConfig>,
): {
  players: Player[]
  owners: Record<number, string>
  houses: Record<number, number>
  mortgaged: Record<number, boolean>
  returnedCards: HeldDeckCard[]
  complexInvestors: Partial<Record<ColorGroup, ComplexInvestment>>
  investmentEvents: GameEvent[]
  investmentLogs: string[]
} {
  const preGroupOwners: Partial<Record<ColorGroup, string>> = {}
  for (const grp of Object.keys(complexInvestors) as ColorGroup[]) {
    const owner = getComplexSingleOwner(owners, grp, config)
    if (owner) preGroupOwners[grp] = owner
  }

  const bankruptPlayer = players.find((p) => p.id === bankruptPlayerId)
  const transferredJailCards = creditorId ? (bankruptPlayer?.jailCards ?? 0) : 0
  const transferredAngelCards = creditorId ? (bankruptPlayer?.angelCards ?? 0) : 0
  const transferredDiscountCards = creditorId ? (bankruptPlayer?.buildDiscountCards ?? 0) : 0
  const transferredShieldCards = creditorId ? (bankruptPlayer?.takeoverShieldCards ?? 0) : 0
  const heldJailEntries = bankruptPlayer?.heldJailCards ?? []
  const heldAngelEntries = bankruptPlayer?.heldAngelCards ?? []
  const heldDiscountEntries = bankruptPlayer?.heldBuildDiscountCards ?? []
  const heldShieldEntries = bankruptPlayer?.heldTakeoverShieldCards ?? []
  const returnedCards: HeldDeckCard[] = creditorId
    ? []
    : [...heldJailEntries, ...heldAngelEntries, ...heldDiscountEntries, ...heldShieldEntries]

  const nextPlayers = players.map((p) => {
    if (p.id === bankruptPlayerId) {
      return {
        ...p,
        cash: 0,
        jailCards: 0,
        angelCards: 0,
        buildDiscountCards: 0,
        takeoverShieldCards: 0,
        heldJailCards: [],
        heldAngelCards: [],
        heldBuildDiscountCards: [],
        heldTakeoverShieldCards: [],
        bankrupt: true,
      }
    }
    if (
      creditorId &&
      p.id === creditorId &&
      (transferredJailCards > 0 ||
        transferredAngelCards > 0 ||
        transferredDiscountCards > 0 ||
        transferredShieldCards > 0)
    ) {
      return {
        ...p,
        jailCards: p.jailCards + transferredJailCards,
        angelCards: p.angelCards + transferredAngelCards,
        buildDiscountCards: (p.buildDiscountCards ?? 0) + transferredDiscountCards,
        takeoverShieldCards: (p.takeoverShieldCards ?? 0) + transferredShieldCards,
        heldJailCards: [...(p.heldJailCards ?? []), ...heldJailEntries],
        heldAngelCards: [...(p.heldAngelCards ?? []), ...heldAngelEntries],
        heldBuildDiscountCards: [...(p.heldBuildDiscountCards ?? []), ...heldDiscountEntries],
        heldTakeoverShieldCards: [...(p.heldTakeoverShieldCards ?? []), ...heldShieldEntries],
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
  const nextComplexInvestors: Partial<Record<ColorGroup, ComplexInvestment>> = {}
  const investmentEvents: GameEvent[] = []
  const investmentLogs: string[] = []
  const creditorName = creditorId ? players.find((p) => p.id === creditorId)?.name : undefined

  for (const [grpStr, inv] of Object.entries(complexInvestors)) {
    const grp = grpStr as ColorGroup
    if (!inv || inv.sharePercent <= 0) continue
    const preOwnerId = preGroupOwners[grp] ?? null
    const label = COLOR_GROUP_LABELS[grp]

    if (inv.investorId === bankruptPlayerId) {
      if (!creditorId || creditorId === preOwnerId) {
        investmentEvents.push({
          type: 'INVESTMENT_FORFEITED',
          investorId: bankruptPlayerId,
          ownerId: preOwnerId,
          group: grp,
          sharePercent: inv.sharePercent,
          reason: creditorId ? 'Bangkrut oleh pemilik komplek' : 'Bangkrut ke Bank',
        })
        investmentLogs.push(
          `📉 Saham investor ${inv.sharePercent}% di ${label} HANGUS karena ${bankruptPlayer?.name ?? 'investor'} bangkrut${creditorName ? ` ke pemiliknya (${creditorName})` : ''}.`,
        )
      } else {
        nextComplexInvestors[grp] = { ...inv, investorId: creditorId }
        investmentEvents.push({
          type: 'INVESTMENT_TRANSFERRED',
          fromInvestorId: bankruptPlayerId,
          toInvestorId: creditorId,
          group: grp,
          sharePercent: inv.sharePercent,
        })
        investmentLogs.push(
          `📜 Saham investor ${inv.sharePercent}% di ${label} berpindah ke ${creditorName ?? 'kreditur'}!`,
        )
      }
      continue
    }

    if (preOwnerId === bankruptPlayerId) {
      if (!creditorId || creditorId === inv.investorId) {
        investmentEvents.push({
          type: 'INVESTMENT_FORFEITED',
          investorId: inv.investorId,
          ownerId: bankruptPlayerId,
          group: grp,
          sharePercent: inv.sharePercent,
          reason: creditorId ? 'Kepemilikan komplek menyatu dengan investor' : 'Pemilik bangkrut ke Bank',
        })
        investmentLogs.push(
          creditorId
            ? `🤝 ${creditorName ?? 'Investor'} menyita penuh komplek ${label} — saham ${inv.sharePercent}% melebur menjadi kepemilikan 100%!`
            : `📉 Saham investor ${inv.sharePercent}% di ${label} hangus karena pemilik bangkrut ke Bank.`,
        )
      } else {
        nextComplexInvestors[grp] = inv
        investmentLogs.push(
          `💼 Kepemilikan ${label} berpindah ke ${creditorName ?? 'kreditur'}, saham investor ${inv.sharePercent}% tetap melekat!`,
        )
      }
      continue
    }

    nextComplexInvestors[grp] = inv
  }

  return {
    players: nextPlayers,
    owners: nextOwners,
    houses: nextHouses,
    mortgaged: nextMortgaged,
    returnedCards,
    complexInvestors: nextComplexInvestors,
    investmentEvents,
    investmentLogs,
  }
}

function computeGoPayout(
  config: GameConfig,
  passedGo: boolean,
  landedTileId: number,
  player?: Player | null,
): number {
  if (!passedGo) return 0
  const base = config.doubleGoBonus && landedTileId === 0 ? config.goSalary * 2 : config.goSalary
  const withVoucher = player?.doubleGoSalary ? base * 2 : base
  return withVoucher + (player?.passiveSkill === 'passport_vip' ? 75 : 0)
}

function isPlayerBlockedFirstRound(state: GameState, player: Player): boolean {
  return Boolean(state.config.firstRoundSafe && player.laps < 1)
}

function applyStartPassivesForPlayer(p: Player): Player {
  if (p.bankrupt) return p
  const nextCash = p.passiveSkill === 'sabotage_ward' ? p.cash + 200 : p.cash
  const nextShields =
    p.passiveSkill === 'sabotage_ward'
      ? (p.takeoverShieldCards ?? 0) + 1
      : p.takeoverShieldCards
  return {
    ...p,
    cash: nextCash,
    takeoverShieldCards: nextShields,
    activeSkillCooldown: 0,
  }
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
  const useRandomSkills = Boolean(config.skillsEnabled && config.skillDraftMode === 'random')
  const passiveOrder = useRandomSkills ? createDeckOrder(PASSIVE_SKILLS.length, shuffle) : []
  const activeOrder = useRandomSkills ? createDeckOrder(ACTIVE_SKILLS.length, shuffle) : []
  const assignedColors: string[] = []
  const players: Player[] = setups.map((s, idx) => {
    const uniqueColor = config.teamMode
      ? s.color
      : pickUnusedColor(assignedColors, s.color)
    assignedColors.push(uniqueColor)
    const teamId: TeamId | null = config.teamMode ? normalizeTeamId(s.teamId, idx) : null
    const passiveSkill = useRandomSkills
      ? PASSIVE_SKILLS[passiveOrder[idx % passiveOrder.length]].id
      : null
    const activeSkill = useRandomSkills
      ? ACTIVE_SKILLS[activeOrder[idx % activeOrder.length]].id
      : null
    const basePlayer: Player = {
      id: s.id,
      name: s.name,
      isBot: s.isBot,
      color: uniqueColor,
      teamId,
      token: s.token,
      diceSkin: normalizeDiceSkinId(s.diceSkin),
      careerTitle: s.careerTitle ?? null,
      cash: config.startingCash,
      position: 0,
      laps: 0,
      inJail: false,
      jailTurns: 0,
      jailCards: 0,
      angelCards: 0,
      buildDiscountCards: 0,
      takeoverShieldCards: 0,
      heldJailCards: [],
      heldAngelCards: [],
      heldBuildDiscountCards: [],
      heldTakeoverShieldCards: [],
      passiveSkill,
      activeSkill,
      activeSkillCooldown: 0,
      rentImmunity: false,
      scapegoatBillActive: false,
      cursedLowRoll: false,
      queuedRollTotal: null,
      queuedRollParity: null,
      bankrupt: false,
    }
    return useRandomSkills ? applyStartPassivesForPlayer(basePlayer) : basePlayer
  })

  const chooseSkills = Boolean(config.skillsEnabled && config.skillDraftMode !== 'random')
  const determineOrder = config.rollForOrder
  const randomSkillLogs = useRandomSkills
    ? players
        .map((p) => {
          const pDef = getPassiveSkill(p.passiveSkill)
          const aDef = getActiveSkill(p.activeSkill)
          return pDef && aDef
            ? `🎲 Skill Acak ${p.name}: ${pDef.emoji} ${pDef.name} & ${aDef.emoji} ${aDef.name}`
            : null
        })
        .filter((msg): msg is string => Boolean(msg))
    : []
  return {
    config,
    freeParkingPot: 0,
    players,
    currentPlayerIndex: 0,
    phase: chooseSkills
      ? 'choosing_skills'
      : determineOrder
        ? 'determining_order'
        : 'awaiting_roll',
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
    pendingDuel: null,
    duelUsedThisTurn: false,
    pendingCodingChallenge: null,
    jailHackTriedThisTurn: false,
    usedCodingPatterns: [],
    pendingDebt: null,
    pendingRent: null,
    pendingInvestmentOffer: null,
    pendingCardAction: null,
    pendingDrawnCard: null,
    pendingSpecialAction: null,
    festivalTileId: null,
    districtEconomy: null,
    monumentPrices: {},
    complexInvestors: {},
    rentBoostByPlayer: {},
    skillRentBoostByPlayer: {},
    embargoedGroups: {},
    hijackedProperties: {},
    reverseRentCasterId: null,
    hiddenTraps: [],
    bonusRolls: 0,
    rentPhase: 1,
    chanceOrder: createDeckOrder(CHANCE_CARDS.length, shuffle),
    communityChestOrder: createDeckOrder(COMMUNITY_CHEST_CARDS.length, shuffle),
    chanceCursor: 0,
    communityChestCursor: 0,
    lastDrawnCard: null,
    winnerId: null,
    winnerTeamId: null,
    playerStats: Object.fromEntries(players.map((p) => [p.id, createEmptyPlayerMatchStats()])),
    logs: [
      chooseSkills
        ? 'Persiapan Skill: Setiap pemain memilih 1 Skill Pasif & 1 Skill Aktif sebelum undi urutan!'
        : determineOrder
          ? `Adu dadu penentu urutan dimulai! ${players[0].name} melempar dadu pertama.`
          : `Permainan dimulai! Giliran ${players[0].name} melempar dadu.`,
      ...randomSkillLogs,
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
  const boardSize = getBoardSize(config)
  const { jailTileId, goToJailTileId } = getCornerTileIds(config)
  const players: Player[] = Array.isArray(raw.players)
    ? raw.players.map((p, idx) => {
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
        const heldBuildDiscountCards = Array.isArray(p.heldBuildDiscountCards)
          ? p.heldBuildDiscountCards.filter(
              (c): c is HeldDeckCard =>
                Boolean(c) &&
                (c.deck === 'chance' || c.deck === 'community_chest') &&
                typeof c.cardIndex === 'number' &&
                Number.isInteger(c.cardIndex) &&
                c.cardIndex >= 0,
            )
          : []
        const heldTakeoverShieldCards = Array.isArray(p.heldTakeoverShieldCards)
          ? p.heldTakeoverShieldCards.filter(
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
          teamId: config.teamMode ? normalizeTeamId(p.teamId, idx) : null,
          diceSkin: normalizeDiceSkinId(p.diceSkin),
          cash: typeof p.cash === 'number' && Number.isFinite(p.cash) ? p.cash : config.startingCash,
          position:
            typeof p.position === 'number' && Number.isInteger(p.position)
              ? ((p.position % boardSize) + boardSize) % boardSize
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
          buildDiscountCards:
            typeof p.buildDiscountCards === 'number' && Number.isFinite(p.buildDiscountCards)
              ? Math.max(0, p.buildDiscountCards)
              : heldBuildDiscountCards.length,
          takeoverShieldCards:
            typeof p.takeoverShieldCards === 'number' && Number.isFinite(p.takeoverShieldCards)
              ? Math.max(0, p.takeoverShieldCards)
              : heldTakeoverShieldCards.length,
          heldJailCards,
          heldAngelCards,
          heldBuildDiscountCards,
          heldTakeoverShieldCards,
          passiveSkill: getPassiveSkill(p.passiveSkill)?.id ?? null,
          activeSkill: getActiveSkill(p.activeSkill)?.id ?? null,
          activeSkillCooldown:
            typeof p.activeSkillCooldown === 'number' && Number.isFinite(p.activeSkillCooldown)
              ? Math.max(0, Math.trunc(p.activeSkillCooldown))
              : 0,
          rentImmunity: Boolean(p.rentImmunity),
          scapegoatBillActive: Boolean(p.scapegoatBillActive),
          cursedLowRoll: Boolean(p.cursedLowRoll),
          queuedRollTotal:
            typeof p.queuedRollTotal === 'number' &&
            Number.isInteger(p.queuedRollTotal) &&
            p.queuedRollTotal >= 2 &&
            p.queuedRollTotal <= 12
              ? p.queuedRollTotal
              : null,
          queuedRollParity:
            p.queuedRollParity === 'odd' || p.queuedRollParity === 'even'
              ? p.queuedRollParity
              : null,
          bankrupt: Boolean(p.bankrupt),
        }
      })
    : []

  const heldChanceIndices = new Set<number>()
  const heldChestIndices = new Set<number>()
  for (const p of players) {
    for (const c of [
      ...(p.heldJailCards ?? []),
      ...(p.heldAngelCards ?? []),
      ...(p.heldBuildDiscountCards ?? []),
      ...(p.heldTakeoverShieldCards ?? []),
    ]) {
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
  const pendingInvestmentOffer = raw.pendingInvestmentOffer
    ? {
        ...raw.pendingInvestmentOffer,
        premiumRate:
          typeof raw.pendingInvestmentOffer.premiumRate === 'number' &&
          Number.isFinite(raw.pendingInvestmentOffer.premiumRate)
            ? raw.pendingInvestmentOffer.premiumRate
            : INVESTOR_ENTRY_PREMIUM_RATE,
      }
    : null
  const pendingCardAction = raw.pendingCardAction ?? null
  const pendingDrawnCard = raw.pendingDrawnCard ?? null
  const pendingSpecialAction = raw.pendingSpecialAction ?? null

  let phase = raw.phase
  if (
    (phase === 'awaiting_card_reveal' && !pendingDrawnCard) ||
    (phase === 'awaiting_decision' && pendingPropertyTileId === null) ||
    (phase === 'awaiting_auction' && !auction) ||
    (phase === 'awaiting_debt_settlement' && !pendingDebt) ||
    (phase === 'awaiting_rent_decision' && !pendingRent) ||
    (phase === 'awaiting_investment_decision' && !pendingInvestmentOffer) ||
    (phase === 'awaiting_card_target' && !pendingCardAction) ||
    (phase === 'awaiting_special_action' && !pendingSpecialAction)
  ) {
    phase = 'awaiting_end_turn'
  } else if (phase === 'determining_order' && !orderRoll) {
    phase = 'awaiting_roll'
  } else if (phase === 'choosing_skills' && !config.skillsEnabled) {
    phase = config.rollForOrder && orderRoll ? 'determining_order' : 'awaiting_roll'
  }

  const maxIdx = Math.max(0, players.length - 1)
  const rawIdx = typeof raw.currentPlayerIndex === 'number' ? raw.currentPlayerIndex : 0
  const currentPlayerIndex = Math.max(0, Math.min(maxIdx, Math.trunc(rawIdx)))

  const validTrapKinds = new Set<HiddenTrapKind>([
    'cash_bomb',
    'teleport_owner',
    'steal_card',
    'jail_trap',
    'net_snare',
  ])
  const activePlayerIds = new Set(players.filter((p) => !p.bankrupt).map((p) => p.id))
  const hiddenTraps: HiddenTrap[] = Array.isArray(raw.hiddenTraps)
    ? raw.hiddenTraps.filter(
        (t): t is HiddenTrap =>
          Boolean(t) &&
          typeof t.id === 'string' &&
          typeof t.tileId === 'number' &&
          Number.isInteger(t.tileId) &&
          t.tileId >= 0 &&
          t.tileId < boardSize &&
          t.tileId !== jailTileId &&
          t.tileId !== goToJailTileId &&
          typeof t.ownerId === 'string' &&
          activePlayerIds.has(t.ownerId) &&
          validTrapKinds.has(t.kind),
      )
    : []
  const reverseRentCasterId =
    typeof raw.reverseRentCasterId === 'string' && activePlayerIds.has(raw.reverseRentCasterId)
      ? raw.reverseRentCasterId
      : null

  const rawOwners = raw.owners && typeof raw.owners === 'object' ? raw.owners : {}
  const complexInvestors: Partial<Record<ColorGroup, ComplexInvestment>> = {}
  if (raw.complexInvestors && typeof raw.complexInvestors === 'object') {
    for (const [grpKey, rawInv] of Object.entries(raw.complexInvestors)) {
      const grp = grpKey as ColorGroup
      if (!rawInv || typeof rawInv !== 'object') continue
      const investorId = typeof rawInv.investorId === 'string' ? rawInv.investorId : ''
      const sharePercent =
        typeof rawInv.sharePercent === 'number' && Number.isFinite(rawInv.sharePercent)
          ? Math.max(0, Math.min(MAX_COMPLEX_INVESTOR_SHARE, Math.round(rawInv.sharePercent)))
          : 0
      const ownerId = getComplexSingleOwner(rawOwners, grp, config)
      if (
        sharePercent > 0 &&
        activePlayerIds.has(investorId) &&
        ownerId &&
        ownerId !== investorId &&
        activePlayerIds.has(ownerId)
      ) {
        complexInvestors[grp] = {
          group: grp,
          investorId,
          sharePercent,
          totalInvested:
            typeof rawInv.totalInvested === 'number' && Number.isFinite(rawInv.totalInvested)
              ? Math.max(0, Math.round(rawInv.totalInvested))
              : 0,
          investedAtTurn:
            typeof rawInv.investedAtTurn === 'number' && rawInv.investedAtTurn >= 1
              ? Math.trunc(rawInv.investedAtTurn)
              : 1,
        }
      }
    }
  }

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
    pendingDuel: raw.pendingDuel ?? null,
    duelUsedThisTurn: Boolean(raw.duelUsedThisTurn),
    pendingCodingChallenge: raw.pendingCodingChallenge ?? null,
    jailHackTriedThisTurn: Boolean(raw.jailHackTriedThisTurn),
    usedCodingPatterns: Array.isArray(raw.usedCodingPatterns) ? raw.usedCodingPatterns : [],
    pendingDebt,
    pendingRent,
    pendingInvestmentOffer,
    pendingCardAction,
    pendingDrawnCard,
    pendingSpecialAction,
    festivalTileId:
      typeof raw.festivalTileId === 'number' &&
      Number.isInteger(raw.festivalTileId) &&
      raw.festivalTileId >= 0 &&
      raw.festivalTileId < boardSize
        ? raw.festivalTileId
        : null,
    districtEconomy:
      raw.districtEconomy &&
      typeof raw.districtEconomy === 'object' &&
      (raw.districtEconomy.sideIndex === 0 ||
        raw.districtEconomy.sideIndex === 1 ||
        raw.districtEconomy.sideIndex === 2 ||
        raw.districtEconomy.sideIndex === 3) &&
      (raw.districtEconomy.mode === 'boom' || raw.districtEconomy.mode === 'recession') &&
      typeof raw.districtEconomy.turnsRemaining === 'number' &&
      raw.districtEconomy.turnsRemaining > 0
        ? raw.districtEconomy
        : null,
    complexInvestors,
    rentBoostByPlayer:
      raw.rentBoostByPlayer && typeof raw.rentBoostByPlayer === 'object' ? raw.rentBoostByPlayer : {},
    skillRentBoostByPlayer:
      raw.skillRentBoostByPlayer && typeof raw.skillRentBoostByPlayer === 'object'
        ? raw.skillRentBoostByPlayer
        : {},
    hijackedProperties:
      raw.hijackedProperties && typeof raw.hijackedProperties === 'object'
        ? raw.hijackedProperties
        : {},
    embargoedGroups:
      raw.embargoedGroups && typeof raw.embargoedGroups === 'object' ? raw.embargoedGroups : {},
    reverseRentCasterId,
    hiddenTraps,
    bonusRolls:
      typeof raw.bonusRolls === 'number' && Number.isFinite(raw.bonusRolls)
        ? Math.max(0, Math.trunc(raw.bonusRolls))
        : 0,
    rentPhase: Math.max(
      typeof raw.rentPhase === 'number' && Number.isFinite(raw.rentPhase) && raw.rentPhase >= 1
        ? Math.trunc(raw.rentPhase)
        : 1,
      getRentPhaseFromRound(getBoardRoundFromPlayers(players), config.rentPhasePace),
    ),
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
    winnerTeamId: config.teamMode && raw.winnerTeamId ? normalizeTeamId(raw.winnerTeamId) : null,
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
  let nextSkillRentBoostByPlayer = state.skillRentBoostByPlayer ?? {}
  let nextEmbargoedGroups = state.embargoedGroups ?? {}
  let nextHijackedProperties = state.hijackedProperties ?? {}
  let nextReverseRentCasterId = state.reverseRentCasterId ?? null
  let nextHiddenTraps = state.hiddenTraps ?? []
  let nextBonusRolls = state.bonusRolls ?? 0
  const nextRentPhase = state.rentPhase ?? 1
  let nextPlayers = state.players
  if (currentAfter?.bankrupt && nextPhase !== 'game_over') {
    nextPlayerIndex = findNextActivePlayerIndex(state.players, currentPlayerIndex)
    nextTurnNumber += 1
    nextPhase = 'awaiting_roll'
    nextDoublesCount = 0
    nextBonusRolls = 0
    const nextPlayer = state.players[nextPlayerIndex]
    nextPlayers = state.players.map((p) => {
      if (p.id === currentAfter.id) {
        return { ...p, rentImmunity: false, queuedRollTotal: null, queuedRollParity: null }
        return {
          ...p,
          rentImmunity: false,
          scapegoatBillActive: false,
          queuedRollTotal: null,
          queuedRollParity: null,
        }
      }
      if (p.id === nextPlayer.id) {
        return {
          ...p,
          activeSkillCooldown: Math.max(0, (p.activeSkillCooldown ?? 0) - 1),
          rentImmunity: false,
          scapegoatBillActive: false,
          queuedRollTotal: null,
          queuedRollParity: null,
        }
      }
      return p
    })
    if (nextRentBoostByPlayer[nextPlayer.id]) {
      nextRentBoostByPlayer = { ...nextRentBoostByPlayer }
      delete nextRentBoostByPlayer[nextPlayer.id]
    }
    if (nextSkillRentBoostByPlayer[nextPlayer.id]) {
      nextSkillRentBoostByPlayer = { ...nextSkillRentBoostByPlayer }
      delete nextSkillRentBoostByPlayer[nextPlayer.id]
    }
    const cleanedEmbargoes: Partial<Record<ColorGroup, string>> = {}
    for (const [grp, casterId] of Object.entries(nextEmbargoedGroups)) {
      if (casterId && casterId !== nextPlayer.id && casterId !== currentAfter.id) {
        cleanedEmbargoes[grp as ColorGroup] = casterId
      }
    }
    nextEmbargoedGroups = cleanedEmbargoes
    const cleanedHijacks: Record<number, string> = {}
    for (const [tidStr, hijackerId] of Object.entries(nextHijackedProperties)) {
      if (hijackerId && hijackerId !== nextPlayer.id && hijackerId !== currentAfter.id) {
        cleanedHijacks[Number(tidStr)] = hijackerId
      }
    }
    nextHijackedProperties = cleanedHijacks
    if (nextReverseRentCasterId === nextPlayer.id || nextReverseRentCasterId === currentAfter.id) {
      nextReverseRentCasterId = null
    }
    let nextDistrictEconomy = state.districtEconomy ?? null
    if (nextDistrictEconomy) {
      const rem = nextDistrictEconomy.turnsRemaining - 1
      nextDistrictEconomy = rem > 0 ? { ...nextDistrictEconomy, turnsRemaining: rem } : null
    }
    nextHiddenTraps = nextHiddenTraps.filter((t) => t.ownerId !== currentAfter.id)
    events.push({
      type: 'TURN_ENDED',
      fromPlayerId: currentAfter.id,
      nextPlayerId: nextPlayer.id,
      turnNumber: nextTurnNumber,
    })
    logs = appendLog(logs, `Giliran ${nextPlayer.name} melempar dadu.`)
    return {
      ...state,
      players: nextPlayers,
      currentPlayerIndex: nextPlayerIndex,
      turnNumber: nextTurnNumber,
      phase: nextPhase,
      doublesCount: nextDoublesCount,
      rentBoostByPlayer: nextRentBoostByPlayer,
      skillRentBoostByPlayer: nextSkillRentBoostByPlayer,
      embargoedGroups: nextEmbargoedGroups,
      hijackedProperties: nextHijackedProperties,
      reverseRentCasterId: nextReverseRentCasterId,
      districtEconomy: nextDistrictEconomy,
      hiddenTraps: nextHiddenTraps,
      bonusRolls: nextBonusRolls,
      rentPhase: nextRentPhase,
      logs,
    }
  }

  return {
    ...state,
    players: nextPlayers,
    currentPlayerIndex: nextPlayerIndex,
    turnNumber: nextTurnNumber,
    phase: nextPhase,
    doublesCount: nextDoublesCount,
    rentBoostByPlayer: nextRentBoostByPlayer,
    skillRentBoostByPlayer: nextSkillRentBoostByPlayer,
    embargoedGroups: nextEmbargoedGroups,
    reverseRentCasterId: nextReverseRentCasterId,
    hiddenTraps: nextHiddenTraps,
    bonusRolls: nextBonusRolls,
    rentPhase: nextRentPhase,
    logs,
  }
}

function syncRentPhaseFromBoardRound(result: ReducerResult): ReducerResult {
  const { state, events } = result
  if (state.phase === 'game_over') return result
  const boardRound = getBoardRoundFromPlayers(state.players)
  const prevPhase = state.rentPhase ?? 1
  const targetPhase = getRentPhaseFromRound(boardRound, state.config.rentPhasePace)
  if (targetPhase <= prevPhase) return result

  const multiplier = getRentPhaseMultiplier(targetPhase)
  return {
    state: {
      ...state,
      rentPhase: targetPhase,
      logs: appendLog(
        state.logs,
        `🔥 Putaran START #${boardRound} tercapai! Memasuki FASE ${targetPhase} — Tarif sewa seluruh properti sekarang dikali ${formatRentMultiplier(multiplier)}!`,
      ),
    },
    events: [...events, { type: 'RENT_PHASE_ADVANCED', phase: targetPhase, multiplier }],
  }
}

function accumulatePlayerMatchStats(
  prevState: GameState,
  result: ReducerResult,
  action: GameAction,
): ReducerResult {
  const { state, events } = result
  if (state === prevState && events.length === 0) return result

  let stats: Record<string, PlayerMatchStats> | null = null
  const ensureStats = () => {
    if (!stats) {
      stats = { ...(state.playerStats ?? {}) }
    }
    return stats
  }
  const bump = (
    playerId: string | null | undefined,
    mutate: (entry: PlayerMatchStats) => void,
  ) => {
    if (!playerId) return
    const map = ensureStats()
    const current = map[playerId]
      ? { ...map[playerId] }
      : createEmptyPlayerMatchStats()
    mutate(current)
    map[playerId] = current
  }

  if (action.type === 'ACTIVATE_ACTIVE_SKILL' && state !== prevState) {
    bump(action.playerId, (s) => {
      s.skillsUsed += 1
    })
  }

  for (const ev of events) {
    switch (ev.type) {
      case 'RENT_PAID':
        if (ev.amount > 0) {
          bump(ev.fromPlayerId, (s) => {
            s.rentPaid += ev.amount
          })
          bump(ev.toPlayerId, (s) => {
            s.rentCollected += ev.amount
          })
        }
        break
      case 'SENT_TO_JAIL':
        bump(ev.playerId, (s) => {
          s.timesJailed += 1
        })
        break
      case 'PROPERTY_BOUGHT':
        bump(ev.playerId, (s) => {
          s.propertiesBought += 1
        })
        break
      case 'HOUSE_BUILT':
        bump(ev.playerId, (s) => {
          s.buildingsBuilt += 1
        })
        break
      case 'TRADE_COMPLETED':
        bump(ev.trade.fromPlayerId, (s) => {
          s.tradesCompleted += 1
        })
        bump(ev.trade.toPlayerId, (s) => {
          s.tradesCompleted += 1
        })
        break
      case 'AUCTION_ENDED':
        if (ev.winnerId) {
          bump(ev.winnerId, (s) => {
            s.auctionsWon += 1
          })
        }
        break
      case 'DICE_ROLLED':
        if (ev.isDouble) {
          bump(ev.playerId, (s) => {
            s.doublesRolled += 1
          })
        }
        break
      case 'PLAYER_BANKRUPT':
        bump(ev.playerId, (s) => {
          if (s.bankruptAtTurn === null) {
            s.bankruptAtTurn = state.turnNumber
          }
        })
        break
      default:
        break
    }
  }

  if (!stats) return result
  return {
    ...result,
    state: {
      ...state,
      playerStats: stats,
    },
  }
}

function applyOverclockPassive(result: ReducerResult): ReducerResult {
  const { state, events } = result
  if (events.length === 0) return result

  const jailedIds = new Set(
    events
      .filter((e): e is Extract<GameEvent, { type: 'SENT_TO_JAIL' }> => e.type === 'SENT_TO_JAIL')
      .map((e) => e.playerId),
  )

  const reductions = new Map<string, number>()
  for (const ev of events) {
    if (ev.type === 'PASSED_GO') {
      reductions.set(ev.playerId, (reductions.get(ev.playerId) ?? 0) + 1)
    } else if (ev.type === 'DICE_ROLLED' && ev.isDouble && !jailedIds.has(ev.playerId)) {
      reductions.set(ev.playerId, (reductions.get(ev.playerId) ?? 0) + 1)
    }
  }
  if (reductions.size === 0) return result

  let changed = false
  let logs = state.logs
  const players = state.players.map((p) => {
    const dec = reductions.get(p.id) ?? 0
    if (dec <= 0 || p.passiveSkill !== 'overclock') return p
    const curCd = p.activeSkillCooldown ?? 0
    if (curCd <= 0) return p
    changed = true
    const nextCd = Math.max(0, curCd - dec)
    const actualDec = curCd - nextCd
    logs = appendLog(
      logs,
      `⚡ Overclock CPU! Cooldown skill ${p.name} berkurang ekstra -${actualDec} (sisa ${nextCd}).`,
    )
    return { ...p, activeSkillCooldown: nextCd }
  })

  if (!changed) return result
  return {
    ...result,
    state: {
      ...state,
      players,
      logs,
    },
  }
}

export function gameReducer(state: GameState, action: GameAction): ReducerResult {
  const reduced = syncRentPhaseFromBoardRound(reduceGameAction(state, action))
  const overclocked = applyOverclockPassive(reduced)
  return accumulatePlayerMatchStats(state, overclocked, action)
}

function reduceGameAction(state: GameState, action: GameAction): ReducerResult {
  if (state.phase === 'game_over') {
    return { state, events: [] }
  }

  // Simultaneous skill selection before turn-order roll / match start
  if (state.phase === 'choosing_skills') {
    if (action.type === 'SELECT_PLAYER_SKILLS') {
      return handleSelectPlayerSkills(state, action)
    }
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

  // Coding challenge (Jail Hack or Bug Bounty card)
  if (
    action.type === 'SUBMIT_CODING_ANSWER' ||
    action.type === 'TIMEOUT_CODING_CHALLENGE'
  ) {
    if (!state.pendingCodingChallenge) return { state, events: [] }
    if (action.type === 'SUBMIT_CODING_ANSWER') {
      return handleSubmitCodingAnswer(state, action.playerId, action.optionIndex)
    }
    return handleTimeoutCodingChallenge(state)
  }

  if (state.pendingCodingChallenge) {
    return { state, events: [] }
  }

  // Duel RPS / Speed Coding actions can be sent by either challenger or target regardless of turn owner
  if (
    action.type === 'ACCEPT_DUEL' ||
    action.type === 'REJECT_DUEL' ||
    action.type === 'SUBMIT_DUEL_CHOICE' ||
    action.type === 'SUBMIT_DUEL_CODING_ANSWER' ||
    action.type === 'TIMEOUT_DUEL' ||
    action.type === 'CLOSE_DUEL_RESULT'
  ) {
    if (!state.pendingDuel) return { state, events: [] }
    if (action.type === 'ACCEPT_DUEL') return handleAcceptDuel(state, action.playerId)
    if (action.type === 'REJECT_DUEL') return handleRejectDuel(state, action.playerId)
    if (action.type === 'SUBMIT_DUEL_CHOICE') {
      return handleSubmitDuelChoice(state, action.playerId, action.choice)
    }
    if (action.type === 'SUBMIT_DUEL_CODING_ANSWER') {
      return handleSubmitDuelCodingAnswer(state, action.playerId, action.optionIndex)
    }
    if (action.type === 'TIMEOUT_DUEL') return handleTimeoutDuel(state)
    return handleCloseDuelResult(state, action.playerId)
  }

  if (state.pendingDuel) {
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
    case 'ACTIVATE_ACTIVE_SKILL':
      return handleActivateActiveSkill(state, currentPlayer)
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
      return handleBuildHouse(state, currentPlayer, action.tileId, Boolean(action.useDiscount))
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
    case 'RESPOND_INVESTMENT_OFFER':
      return handleRespondInvestmentOffer(state, currentPlayer, action.sharePercent)
    case 'SELL_INVESTMENT_SHARE':
      return handleSellInvestmentShare(state, currentPlayer, action.group, action.sharePercent)
    case 'RESOLVE_CARD_TARGET':
      return handleResolveCardTarget(state, currentPlayer, action)
    case 'SKIP_CARD_ACTION':
      return handleSkipCardAction(state, currentPlayer)
    case 'APPLY_DRAWN_CARD':
      return handleApplyDrawnCard(state, currentPlayer)
    case 'RESOLVE_SPECIAL_ACTION':
      return handleResolveSpecialAction(state, currentPlayer, action)
    case 'SKIP_SPECIAL_ACTION':
      return handleSkipSpecialAction(state, currentPlayer)
    case 'PROPOSE_DUEL':
      return handleProposeDuel(state, currentPlayer, action.targetId, action.stake, action.mode)
    case 'START_JAIL_HACK':
      return handleStartJailHack(state, currentPlayer)
    case 'END_TURN':
      return handleEndTurn(state, currentPlayer)
    default:
      return { state, events: [] }
  }
}

function buildPrecisionDicePair(rawTotal: number): [number, number] {
  const total = Math.max(2, Math.min(12, Math.round(rawTotal)))
  const pairs: [number, number][] = []
  for (let d1 = 1; d1 <= 6; d1 += 1) {
    const d2 = total - d1
    if (d2 >= 1 && d2 <= 6 && (d1 !== d2 || total === 2 || total === 12)) {
      pairs.push([d1, d2])
    }
  }
  return pairs[Math.floor(Math.random() * pairs.length)] ?? [1, 1]
}

function buildParityDicePair(parity: 'odd' | 'even'): [number, number] {
  const targetMod = parity === 'odd' ? 1 : 0
  const pairs: [number, number][] = []
  for (let d1 = 1; d1 <= 6; d1 += 1) {
    for (let d2 = 1; d2 <= 6; d2 += 1) {
      const total = d1 + d2
      if (total % 2 === targetMod && (d1 !== d2 || total === 2 || total === 12)) {
        pairs.push([d1, d2])
      }
    }
  }
  return pairs[Math.floor(Math.random() * pairs.length)] ?? (parity === 'odd' ? [3, 4] : [2, 4])
}

function handleSelectPlayerSkills(
  state: GameState,
  action: Extract<GameAction, { type: 'SELECT_PLAYER_SKILLS' }>,
): ReducerResult {
  if (state.phase !== 'choosing_skills') return { state, events: [] }
  const player = state.players.find((p) => p.id === action.playerId && !p.bankrupt)
  const passiveDef = getPassiveSkill(action.passiveSkill)
  const activeDef = getActiveSkill(action.activeSkill)
  if (!player || !passiveDef || !activeDef) return { state, events: [] }

  const updatedPlayers = state.players.map((p) =>
    p.id === player.id
      ? {
          ...p,
          passiveSkill: passiveDef.id,
          activeSkill: activeDef.id,
          activeSkillCooldown: 0,
          rentImmunity: false,
          queuedRollTotal: null,
          queuedRollParity: null,
        }
      : p,
  )

  const allReady = updatedPlayers.every(
    (p) => p.bankrupt || (Boolean(p.passiveSkill) && Boolean(p.activeSkill)),
  )

  if (!allReady) {
    return {
      state: {
        ...state,
        players: updatedPlayers,
        logs: appendLog(
          state.logs,
          `✨ ${player.name} memilih ${passiveDef.emoji} ${passiveDef.name} & ${activeDef.emoji} ${activeDef.name}.`,
        ),
      },
      events: [],
    }
  }

  // Draft complete -> apply game-start passives (e.g. Pengawal Aset) & proceed
  const finalPlayers = updatedPlayers.map(applyStartPassivesForPlayer)

  const nextPhase: 'determining_order' | 'awaiting_roll' = state.config.rollForOrder
    ? 'determining_order'
    : 'awaiting_roll'
  const firstPlayer = finalPlayers[0]

  return {
    state: {
      ...state,
      players: finalPlayers,
      phase: nextPhase,
      orderRoll: state.config.rollForOrder
        ? {
            contenderIds: finalPlayers.filter((p) => !p.bankrupt).map((p) => p.id),
            rolls: {},
            round: 1,
          }
        : null,
      logs: appendLog(
        state.logs,
        state.config.rollForOrder
          ? `⚔️ Semua pemain siap dengan Skill! Adu dadu penentu urutan dimulai — ${firstPlayer.name} melempar pertama.`
          : `⚔️ Semua pemain siap dengan Skill! Permainan dimulai — giliran ${firstPlayer.name}.`,
      ),
    },
    events: [{ type: 'SKILLS_DRAFT_COMPLETED', nextPhase }],
  }
}

function handleActivateActiveSkill(state: GameState, currentPlayer: Player): ReducerResult {
  if (state.phase !== 'awaiting_roll') return { state, events: [] }
  if (currentPlayer.laps < 1) return { state, events: [] }
  const skillDef = getActiveSkill(currentPlayer.activeSkill)
  if (!skillDef || (currentPlayer.activeSkillCooldown ?? 0) > 0) {
    return { state, events: [] }
  }
  return executeActiveSkillById(state, currentPlayer, skillDef.id, skillDef.cooldown)
}

function executeActiveSkillById(
  state: GameState,
  currentPlayer: Player,
  skillId: ActiveSkillId,
  cooldownToApply: number,
): ReducerResult {
  const skillDef = getActiveSkill(skillId)
  if (!skillDef) return { state, events: [] }

  const withCooldownPlayers = state.players.map((p) =>
    p.id === currentPlayer.id ? { ...p, activeSkillCooldown: cooldownToApply } : p,
  )

  if (skillDef.id === 'packet_split') {
    if (currentPlayer.inJail || currentPlayer.packetSplitActive) {
      return { state, events: [] }
    }
    const players = withCooldownPlayers.map((p) =>
      p.id === currentPlayer.id ? { ...p, packetSplitActive: true } : p,
    )
    const summary = 'Setelah lempar dadu, bebas pilih langkah Dadu 1, Dadu 2, atau Total!'
    return {
      state: {
        ...state,
        players,
        logs: appendLog(
          state.logs,
          `🎯 ${currentPlayer.name} mengaktifkan Packet Split — bebas pilih langkah Dadu 1 / Dadu 2 / Total!`,
        ),
      },
      events: [
        { type: 'ACTIVE_SKILL_USED', playerId: currentPlayer.id, skillId: skillDef.id, summary },
      ],
    }
  }

  if (skillDef.id === 'skill_spoof') {
    const spoofableOpponents = state.players.filter(
      (p) =>
        !p.bankrupt &&
        p.id !== currentPlayer.id &&
        Boolean(p.activeSkill) &&
        p.activeSkill !== 'skill_spoof',
    )
    if (spoofableOpponents.length === 0) return { state, events: [] }
    return {
      state: {
        ...state,
        players: withCooldownPlayers,
        phase: 'awaiting_card_target',
        pendingCardAction: {
          kind: 'skill_spoof',
          playerId: currentPlayer.id,
          cardTitle: `${skillDef.emoji} ${skillDef.name}`,
          sourceSkillId: skillDef.id,
          nextPhaseAfter: 'awaiting_roll',
        },
        logs: appendLog(
          state.logs,
          `🎭 ${currentPlayer.name} mengaktifkan Spoofing Skill — pilih 1 lawan untuk dikloning Skill Aktifnya!`,
        ),
      },
      events: [],
    }
  }

  if (skillDef.id === 'precision_roll') {
    if (
      currentPlayer.inJail ||
      currentPlayer.queuedRollParity != null ||
      currentPlayer.queuedRollTotal != null
    ) {
      return { state, events: [] }
    }
    return {
      state: {
        ...state,
        players: withCooldownPlayers,
        phase: 'awaiting_card_target',
        pendingCardAction: {
          kind: 'precision_roll',
          playerId: currentPlayer.id,
          cardTitle: `${skillDef.emoji} ${skillDef.name}`,
          sourceSkillId: skillDef.id,
          nextPhaseAfter: 'awaiting_roll',
        },
        logs: appendLog(
          state.logs,
          `🎯 ${currentPlayer.name} mengaktifkan Dadu Ganjil / Genap — pilih Ganjil atau Genap!`,
        ),
      },
      events: [],
    }
  }

  if (skillDef.id === 'instant_cash') {
    const ownedCount = Object.values(state.owners).filter(
      (ownerId) => ownerId === currentPlayer.id,
    ).length
    const bonus = getInstantCashBonus(ownedCount)
    const players = withCooldownPlayers.map((p) =>
      p.id === currentPlayer.id ? { ...p, cash: p.cash + bonus } : p,
    )
    const summary = `+ $${bonus} masuk ke kas!`
    const skillEvents: GameEvent[] = [
      { type: 'CASH_ADJUSTED', playerId: currentPlayer.id, delta: bonus, reason: skillDef.name },
      { type: 'ACTIVE_SKILL_USED', playerId: currentPlayer.id, skillId: skillDef.id, summary },
    ]
    pushCashFlow(skillEvents, { kind: 'bank' }, { kind: 'player', playerId: currentPlayer.id }, bonus, skillDef.name)
    return {
      state: {
        ...state,
        players,
        logs: appendLog(state.logs, `💰 ${currentPlayer.name} memakai Dana Darurat (+$${bonus})!`),
      },
      events: skillEvents,
    }
  }

  if (skillDef.id === 'rent_immunity') {
    const players = withCooldownPlayers.map((p) =>
      p.id === currentPlayer.id ? { ...p, rentImmunity: true } : p,
    )
    const summary = 'Kebal sewa ($0) sepanjang giliran ini!'
    return {
      state: {
        ...state,
        players,
        logs: appendLog(
          state.logs,
          `🕊️ ${currentPlayer.name} mengaktifkan Kebal Sewa — bebas biaya sewa ($0) di giliran ini!`,
        ),
      },
      events: [
        { type: 'ACTIVE_SKILL_USED', playerId: currentPlayer.id, skillId: skillDef.id, summary },
      ],
    }
  }

  if (skillDef.id === 'turbo_boost') {
    const summary = 'Semua properti menagih sewa 1.5× (+50%) selama 1 putaran!'
    return {
      state: {
        ...state,
        players: withCooldownPlayers,
        skillRentBoostByPlayer: {
          ...(state.skillRentBoostByPlayer ?? {}),
          [currentPlayer.id]: true,
        },
        logs: appendLog(
          state.logs,
          `⚡ ${currentPlayer.name} mengaktifkan Overdrive 1.5× Sewa selama 1 putaran!`,
        ),
      },
      events: [
        { type: 'RENT_BOOST_ACTIVATED', playerId: currentPlayer.id, cardTitle: skillDef.name },
        { type: 'ACTIVE_SKILL_USED', playerId: currentPlayer.id, skillId: skillDef.id, summary },
      ],
    }
  }

  if (skillDef.id === 'pickpocket') {
    const targets = getPickpocketTargets(
      state.players,
      currentPlayer.id,
      Boolean(state.config.teamMode),
      getBoardSize(state.config),
    )
    if (targets.length === 0) return { state, events: [] }
    return {
      state: {
        ...state,
        players: withCooldownPlayers,
        phase: 'awaiting_card_target',
        pendingCardAction: {
          kind: 'pickpocket',
          playerId: currentPlayer.id,
          cardTitle: `${skillDef.emoji} ${skillDef.name}`,
          sourceSkillId: skillDef.id,
          nextPhaseAfter: 'awaiting_roll',
        },
        logs: appendLog(
          state.logs,
          `🦊 ${currentPlayer.name} mengincar kas lawan dalam jarak ±${PICKPOCKET_MAX_DISTANCE} petak dengan Copet!`,
        ),
      },
      events: [],
    }
  }

  if (skillDef.id === 'deploy_trap') {
    const { jailTileId, goToJailTileId } = getCornerTileIds(state.config)
    const validTrapTiles = getBoardTiles(state.config).filter(
      (t) =>
        t.id !== jailTileId &&
        t.id !== goToJailTileId &&
        !(state.hiddenTraps ?? []).some(
          (tr) => tr.tileId === t.id && tr.ownerId === currentPlayer.id,
        ),
    )
    if (validTrapTiles.length === 0) return { state, events: [] }
    return {
      state: {
        ...state,
        players: withCooldownPlayers,
        phase: 'awaiting_card_target',
        pendingCardAction: {
          kind: 'place_trap',
          playerId: currentPlayer.id,
          cardTitle: `${skillDef.emoji} ${skillDef.name}`,
          sourceSkillId: skillDef.id,
          nextPhaseAfter: 'awaiting_roll',
        },
        logs: appendLog(
          state.logs,
          `🕸️ ${currentPlayer.name} menyiapkan Jaring Taktis (±1 petak) sebelum melempar dadu!`,
        ),
      },
      events: [],
    }
  }

  if (skillDef.id === 'freeze_rent') {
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
    const hasOppGroup = Object.entries(state.owners).some(([tidStr, owner]) => {
      if (!activeOppIds.has(owner)) return false
      return Boolean(getTileById(Number(tidStr), state.config).group)
    })
    if (!hasOppGroup) return { state, events: [] }
    return {
      state: {
        ...state,
        players: withCooldownPlayers,
        phase: 'awaiting_card_target',
        pendingCardAction: {
          kind: 'embargo_group',
          playerId: currentPlayer.id,
          cardTitle: `${skillDef.emoji} ${skillDef.name}`,
          sourceSkillId: skillDef.id,
          nextPhaseAfter: 'awaiting_roll',
        },
        logs: appendLog(
          state.logs,
          `❄️ ${currentPlayer.name} mengaktifkan Sabotase Blokade — pilih grup negara lawan!`,
        ),
      },
      events: [],
    }
  }

  if (skillDef.id === 'body_swap') {
    if (currentPlayer.inJail) return { state, events: [] }
    const hasSwapOpp = state.players.some(
      (p) =>
        !p.bankrupt &&
        !p.inJail &&
        p.id !== currentPlayer.id &&
        !isTeammate(state, currentPlayer.id, p.id),
    )
    if (!hasSwapOpp) return { state, events: [] }
    return {
      state: {
        ...state,
        players: withCooldownPlayers,
        phase: 'awaiting_card_target',
        pendingCardAction: {
          kind: 'swap_position',
          playerId: currentPlayer.id,
          cardTitle: `${skillDef.emoji} ${skillDef.name}`,
          sourceSkillId: skillDef.id,
          nextPhaseAfter: 'awaiting_roll',
        },
        logs: appendLog(
          state.logs,
          `🔄 ${currentPlayer.name} mengaktifkan Tukar Posisi — pilih 1 lawan untuk bertukar tempat!`,
        ),
      },
      events: [],
    }
  }

  if (skillDef.id === 'rent_hijack') {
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
    const hasHijackable = Object.entries(state.owners).some(
      ([tidStr, owner]) => activeOppIds.has(owner) && !state.mortgaged[Number(tidStr)],
    )
    if (!hasHijackable) return { state, events: [] }
    return {
      state: {
        ...state,
        players: withCooldownPlayers,
        phase: 'awaiting_card_target',
        pendingCardAction: {
          kind: 'hijack_property',
          playerId: currentPlayer.id,
          cardTitle: `${skillDef.emoji} ${skillDef.name}`,
          sourceSkillId: skillDef.id,
          nextPhaseAfter: 'awaiting_roll',
        },
        logs: appendLog(
          state.logs,
          `🏴‍☠️ ${currentPlayer.name} mengaktifkan Bajak Sewa — pilih 1 properti lawan!`,
        ),
      },
      events: [],
    }
  }

  if (skillDef.id === 'scapegoat_bill') {
    const players = withCooldownPlayers.map((p) =>
      p.id === currentPlayer.id ? { ...p, scapegoatBillActive: true } : p,
    )
    const summary = '50% tagihan sewa/pajak giliran ini dilempar ke pemain terkaya!'
    return {
      state: {
        ...state,
        players,
        logs: appendLog(
          state.logs,
          `💸 ${currentPlayer.name} mengaktifkan Lempar Tagihan — 50% sewa/pajak giliran ini akan ditanggung pemain terkaya!`,
        ),
      },
      events: [
        { type: 'ACTIVE_SKILL_USED', playerId: currentPlayer.id, skillId: skillDef.id, summary },
      ],
    }
  }

  if (skillDef.id === 'curse_roll') {
    const hasCurseTarget = state.players.some(
      (p) =>
        !p.bankrupt &&
        p.id !== currentPlayer.id &&
        !isTeammate(state, currentPlayer.id, p.id) &&
        !p.cursedLowRoll,
    )
    if (!hasCurseTarget) return { state, events: [] }
    return {
      state: {
        ...state,
        players: withCooldownPlayers,
        phase: 'awaiting_card_target',
        pendingCardAction: {
          kind: 'curse_roll',
          playerId: currentPlayer.id,
          cardTitle: `${skillDef.emoji} ${skillDef.name}`,
          sourceSkillId: skillDef.id,
          nextPhaseAfter: 'awaiting_roll',
        },
        logs: appendLog(
          state.logs,
          `🎲 ${currentPlayer.name} menyiapkan Dadu Terkutuk — pilih 1 lawan untuk dikutuk dadunya!`,
        ),
      },
      events: [],
    }
  }

  if (skillDef.id === 'police_trap') {
    const { jailTileId, goToJailTileId } = getCornerTileIds(state.config)
    const validTrapTiles = getBoardTiles(state.config).filter(
      (t) =>
        t.id !== jailTileId &&
        t.id !== goToJailTileId &&
        !(state.hiddenTraps ?? []).some(
          (tr) => tr.tileId === t.id && tr.ownerId === currentPlayer.id,
        ),
    )
    if (validTrapTiles.length === 0) return { state, events: [] }
    return {
      state: {
        ...state,
        players: withCooldownPlayers,
        phase: 'awaiting_card_target',
        pendingCardAction: {
          kind: 'place_trap',
          playerId: currentPlayer.id,
          cardTitle: `${skillDef.emoji} ${skillDef.name}`,
          sourceSkillId: skillDef.id,
          nextPhaseAfter: 'awaiting_roll',
        },
        logs: appendLog(
          state.logs,
          `🚓 ${currentPlayer.name} menyiapkan jebakan Razia Polisi tersembunyi di papan!`,
        ),
      },
      events: [],
    }
  }

  // quick_upgrade (wajib set lengkap + bangun merata; izinkan bantu bangun petak rekan setim)
  const hasUpgradeable = Object.entries(state.owners).some(([tidStr, owner]) => {
    if (owner !== currentPlayer.id && !isTeammate(state, currentPlayer.id, owner)) return false
    return canFreeUpgradeTile(state, currentPlayer.id, Number(tidStr), true)
  })
  if (!hasUpgradeable) return { state, events: [] }

  return {
    state: {
      ...state,
      players: withCooldownPlayers,
      phase: 'awaiting_card_target',
      pendingCardAction: {
        kind: 'free_upgrade',
        playerId: currentPlayer.id,
        cardTitle: `${skillDef.emoji} ${skillDef.name}`,
        sourceSkillId: skillDef.id,
        nextPhaseAfter: 'awaiting_roll',
        requireFullGroupEven: true,
      },
      logs: appendLog(
        state.logs,
        `🔨 ${currentPlayer.name} memakai Renovasi Ekspres — pilih properti di komplek lengkapmu untuk +1 bangunan gratis!`,
      ),
    },
    events: [],
  }
}

function handlePayJailBail(state: GameState, currentPlayer: Player): ReducerResult {
  const bailCost = getEffectiveJailBailCost(state.config, currentPlayer)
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
  pushCashFlow(
    events,
    { kind: 'player', playerId: currentPlayer.id },
    { kind: state.config.freeParkingJackpot ? 'pot' : 'bank' },
    bailCost,
    'Tebusan Penjara',
  )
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

  const usedCursedLow =
    !forcedDice &&
    !currentPlayer.inJail &&
    Boolean(currentPlayer.cursedLowRoll)

  const usedParity =
    !forcedDice &&
    !currentPlayer.inJail &&
    !usedCursedLow &&
    (currentPlayer.queuedRollParity === 'odd' || currentPlayer.queuedRollParity === 'even')

  const usedPrecision =
    !forcedDice &&
    !currentPlayer.inJail &&
    !usedCursedLow &&
    !usedParity &&
    typeof currentPlayer.queuedRollTotal === 'number' &&
    currentPlayer.queuedRollTotal >= 2 &&
    currentPlayer.queuedRollTotal <= 12

  const cursedLowPairs: readonly [number, number][] = [
    [1, 1],
    [1, 2],
    [2, 1],
    [1, 3],
    [3, 1],
    [1, 4],
    [4, 1],
    [2, 3],
    [3, 2],
  ]
  const cursedPair = usedCursedLow
    ? cursedLowPairs[Math.floor(Math.random() * cursedLowPairs.length)]
    : null

  const precisionPair = cursedPair
    ? cursedPair
    : usedParity
      ? buildParityDicePair(currentPlayer.queuedRollParity as 'odd' | 'even')
      : usedPrecision
        ? buildPrecisionDicePair(currentPlayer.queuedRollTotal as number)
        : null

  const d1 = forcedDice ? forcedDice[0] : precisionPair ? precisionPair[0] : rollSingleDie()
  const d2 = forcedDice ? forcedDice[1] : precisionPair ? precisionPair[1] : rollSingleDie()
  const dice: [number, number] = [d1, d2]
  const diceTotal = d1 + d2
  const isDouble = usedCursedLow || usedParity || usedPrecision ? false : d1 === d2

  const workingState: GameState =
    currentPlayer.queuedRollTotal != null ||
    currentPlayer.queuedRollParity != null ||
    currentPlayer.cursedLowRoll
      ? {
          ...state,
          players: state.players.map((p) =>
            p.id === currentPlayer.id
              ? { ...p, queuedRollTotal: null, queuedRollParity: null, cursedLowRoll: false }
              : p,
          ),
        }
      : state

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

    const { jailTileId } = getCornerTileIds(state.config)
    if (!isDouble) {
      const nextJailTurns = currentPlayer.jailTurns + 1
      if (nextJailTurns < 3) {
        const nextPlayers = state.players.map((p) =>
          p.id === currentPlayer.id ? { ...p, jailTurns: nextJailTurns } : p,
        )
        events.push({
          type: 'INFO_NOTICE',
          playerId: currentPlayer.id,
          tileId: jailTileId,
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

      const bailCost = getEffectiveJailBailCost(workingState.config, currentPlayer)
      if (currentPlayer.cash < bailCost) {
        const pendingDebt: PendingDebt = {
          playerId: currentPlayer.id,
          amount: bailCost,
          creditorId: null,
          reasonLabel: `Denda Penjara ($${bailCost})`,
          tileId: jailTileId,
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
            ...workingState,
            phase: 'awaiting_debt_settlement',
            pendingDebt,
            lastDice: dice,
            doublesCount: 0,
            logs,
          },
          events,
        }
      }

      const freedPlayers = workingState.players.map((p) =>
        p.id === currentPlayer.id
          ? { ...p, cash: p.cash - bailCost, inJail: false, jailTurns: 0 }
          : p,
      )
      const nextPot = workingState.config.freeParkingJackpot
        ? workingState.freeParkingPot + bailCost
        : workingState.freeParkingPot
      events.push({ type: 'JAIL_BAIL_PAID', playerId: currentPlayer.id, amount: bailCost })
      events.push({ type: 'FREED_FROM_JAIL', playerId: currentPlayer.id, method: 'third_turn' })
      pushCashFlow(
        events,
        { kind: 'player', playerId: currentPlayer.id },
        { kind: workingState.config.freeParkingJackpot ? 'pot' : 'bank' },
        bailCost,
        'Tebusan Penjara',
      )
      logs = appendLog(
        logs,
        `${currentPlayer.name} membayar denda wajib $${bailCost} (giliran ke-3) dan keluar Penjara!`,
      )

      return resolveBoardMovement(
        {
          ...workingState,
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

    const freedPlayers = workingState.players.map((p) =>
      p.id === currentPlayer.id ? { ...p, inJail: false, jailTurns: 0 } : p,
    )
    events.push({ type: 'FREED_FROM_JAIL', playerId: currentPlayer.id, method: 'double' })
    return resolveBoardMovement(
      { ...workingState, players: freedPlayers, lastDice: dice, doublesCount: 0, logs },
      currentPlayer.id,
      dice,
      diceTotal,
      false,
      events,
    )
  }

  const rawDoublesCount = isDouble ? workingState.doublesCount + 1 : 0
  const hitMaxDoubles = rawDoublesCount >= 3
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
    workingState.logs,
    usedCursedLow
      ? `🎲 Dadu Terkutuk! ${currentPlayer.name} terpaksa melempar angka kecil ${d1} + ${d2} (${diceTotal})!`
      : usedParity
        ? `🎯 Dadu ${currentPlayer.queuedRollParity === 'odd' ? 'Ganjil' : 'Genap'}: ${currentPlayer.name} melempar ${d1} + ${d2} (${diceTotal})!`
        : usedPrecision
          ? `🎯 Dadu Presisi: ${currentPlayer.name} melangkah tepat ${diceTotal} petak (${d1} + ${d2})!`
          : `${currentPlayer.name} melempar ${d1} + ${d2} (${diceTotal})${isDouble ? ' — KEMBAR!' : ''}`,
  )

  if (hitMaxDoubles) {
    const { jailTileId } = getCornerTileIds(workingState.config)
    const jailedPlayers = workingState.players.map((p) =>
      p.id === currentPlayer.id
        ? { ...p, position: jailTileId, inJail: true, jailTurns: 0 }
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
    const hush = applyHushMoneyOnJail(workingState, jailedPlayers, currentPlayer.id, events, logs)
    return {
      state: {
        ...workingState,
        players: hush.players,
        phase: 'awaiting_end_turn',
        lastDice: dice,
        doublesCount: 0,
        pendingPropertyTileId: null,
        logs: hush.logs,
      },
      events,
    }
  }

  let nextStateForMove = workingState
  if (isDouble && currentPlayer.passiveSkill === 'lucky_double') {
    nextStateForMove = {
      ...workingState,
      players: workingState.players.map((p) =>
        p.id === currentPlayer.id ? { ...p, cash: p.cash + 100 } : p,
      ),
    }
    events.push({
      type: 'CASH_ADJUSTED',
      playerId: currentPlayer.id,
      delta: 100,
      reason: 'Raja Kembar (+$100)',
    })
    logs = appendLog(logs, `🎲 Raja Kembar! ${currentPlayer.name} mendapat bonus +$100!`)
  }

  if (currentPlayer.packetSplitActive) {
    const splitPlayers = nextStateForMove.players.map((p) =>
      p.id === currentPlayer.id ? { ...p, packetSplitActive: false } : p,
    )
    return {
      state: {
        ...nextStateForMove,
        players: splitPlayers,
        lastDice: dice,
        doublesCount: nextDoublesCount,
        phase: 'awaiting_card_target',
        pendingCardAction: {
          kind: 'packet_split',
          playerId: currentPlayer.id,
          cardTitle: '🎯 Packet Split — Pilih Langkah',
          nextPhaseAfter: isDouble ? 'awaiting_roll' : 'awaiting_end_turn',
          splitDice: dice,
          allowDoubleRollAgain: isDouble,
        },
        logs: appendLog(
          logs,
          `🎯 Packet Split! ${currentPlayer.name} melempar ${d1} & ${d2} — pilih maju ${d1}, ${d2}, atau ${diceTotal} petak!`,
        ),
      },
      events,
    }
  }

  return resolveBoardMovement(
    { ...nextStateForMove, lastDice: dice, doublesCount: nextDoublesCount, logs },
    currentPlayer.id,
    dice,
    diceTotal,
    isDouble,
    events,
  )
}

function findFirstOpponentTrapAlongPath(
  state: GameState,
  player: Player,
  from: number,
  forwardSteps: number,
): { trap: HiddenTrap; stepsTaken: number; passedGoUpToTrap: boolean } | null {
  if (forwardSteps <= 0 || isPlayerBlockedFirstRound(state, player)) return null
  const traps = state.hiddenTraps ?? []
  if (traps.length === 0) return null
  const boardSize = getBoardSize(state.config)
  for (let step = 1; step <= forwardSteps; step += 1) {
    const cand = (from + step) % boardSize
    const trap = traps.find((tr) => {
      if (tr.kind === 'net_snare') return false // Nets only trigger on exact/±1 landing, never mid-roll pass
      if (
        tr.tileId !== cand ||
        tr.ownerId === player.id ||
        isTeammate(state, player.id, tr.ownerId)
      ) {
        return false
      }
      const owner = state.players.find((p) => p.id === tr.ownerId)
      return Boolean(owner && !owner.bankrupt)
    })
    if (trap) {
      return {
        trap,
        stepsTaken: step,
        passedGoUpToTrap: from + step >= boardSize,
      }
    }
  }
  return null
}

function findMatchingOpponentNetSnare(
  state: GameState,
  player: Player,
  landingTileId: number,
): HiddenTrap | null {
  const traps = state.hiddenTraps ?? []
  if (traps.length === 0) return null
  const boardSize = getBoardSize(state.config)
  const isOwnerActive = (ownerId: string) => {
    if (ownerId === player.id || isTeammate(state, player.id, ownerId)) return false
    const owner = state.players.find((p) => p.id === ownerId)
    return Boolean(owner && !owner.bankrupt)
  }

  // Prefer exact tile match before ±1 adjacent pull
  const exact = traps.find(
    (tr) => tr.kind === 'net_snare' && tr.tileId === landingTileId && isOwnerActive(tr.ownerId),
  )
  if (exact) return exact

  return (
    traps.find((tr) => {
      if (tr.kind !== 'net_snare' || !isOwnerActive(tr.ownerId)) return false
      const prevTile = (tr.tileId - 1 + boardSize) % boardSize
      const nextTile = (tr.tileId + 1) % boardSize
      return landingTileId === prevTile || landingTileId === nextTile
    }) ?? null
  )
}

function stealOneHeldCardFromPlayer(
  victim: Player,
  owner: Player,
): { nextVictim: Player; nextOwner: Player; label: string } | null {
  const slots = [
    { entriesKey: 'heldAngelCards', countKey: 'angelCards', label: 'Kartu Angel' },
    {
      entriesKey: 'heldTakeoverShieldCards',
      countKey: 'takeoverShieldCards',
      label: 'Perisai Anti-Takeover',
    },
    {
      entriesKey: 'heldBuildDiscountCards',
      countKey: 'buildDiscountCards',
      label: 'Voucher Diskon Bangun',
    },
    { entriesKey: 'heldJailCards', countKey: 'jailCards', label: 'Kartu Bebas Penjara' },
  ] as const

  for (const slot of slots) {
    const victimEntries = victim[slot.entriesKey] ?? []
    const victimCount = victim[slot.countKey] ?? 0
    if (victimEntries.length > 0 || victimCount > 0) {
      const stolenEntry = victimEntries.length > 0 ? victimEntries[victimEntries.length - 1] : null
      const restVictimEntries = victimEntries.length > 0 ? victimEntries.slice(0, -1) : []
      const nextVictimCount = Math.max(0, victimCount - 1)
      const ownerEntries = owner[slot.entriesKey] ?? []
      const nextOwnerEntries = stolenEntry ? [...ownerEntries, stolenEntry] : ownerEntries
      const nextOwnerCount = (owner[slot.countKey] ?? 0) + 1
      return {
        nextVictim: {
          ...victim,
          [slot.entriesKey]: restVictimEntries,
          [slot.countKey]: nextVictimCount,
        },
        nextOwner: {
          ...owner,
          [slot.entriesKey]: nextOwnerEntries,
          [slot.countKey]: nextOwnerCount,
        },
        label: slot.label,
      }
    }
  }
  return null
}

function triggerHiddenTrap(
  state: GameState,
  victimId: string,
  trap: HiddenTrap,
  diceTotal: number,
  allowDoubleRollAgain: boolean,
  events: GameEvent[],
  cardDepth: number,
): ReducerResult {
  const victim = state.players.find((p) => p.id === victimId)
  const owner = state.players.find((p) => p.id === trap.ownerId)
  const remainingTraps = (state.hiddenTraps ?? []).filter((t) => t.id !== trap.id)
  if (!victim || !owner || owner.bankrupt) {
    return resolveTileLanding(
      { ...state, hiddenTraps: remainingTraps },
      victimId,
      trap.tileId,
      diceTotal,
      allowDoubleRollAgain,
      events,
      cardDepth,
    )
  }

  const trapTile = getTileById(trap.tileId, state.config)
  const { jailTileId } = getCornerTileIds(state.config)
  const boardSize = getBoardSize(state.config)
  const baseWithRemovedTrap: GameState = { ...state, hiddenTraps: remainingTraps }

  if (trap.kind === 'cash_bomb') {
    const cashDelta = Math.min(
      victim.cash,
      Math.max(40, Math.min(350, Math.round(victim.cash * 0.25))),
    )
    const players = baseWithRemovedTrap.players.map((p) => {
      if (p.id === victim.id) return { ...p, cash: p.cash - cashDelta }
      if (p.id === owner.id) return { ...p, cash: p.cash + cashDelta }
      return p
    })
    events.push({
      type: 'TRAP_TRIGGERED',
      tileId: trap.tileId,
      kind: trap.kind,
      ownerId: owner.id,
      victimId: victim.id,
      cashDelta,
    })
    pushCashFlow(
      events,
      { kind: 'player', playerId: victim.id },
      { kind: 'player', playerId: owner.id },
      cashDelta,
      'Ranjau Bom Tunai',
    )
    const logs = appendLog(
      baseWithRemovedTrap.logs,
      `💣 RANJAU BOM TUNAI meledak di ${trapTile.name}! ${victim.name} terpaksa menyerahkan $${cashDelta} ke ${owner.name}!`,
    )
    return resolveTileLanding(
      { ...baseWithRemovedTrap, players, logs },
      victimId,
      trap.tileId,
      diceTotal,
      allowDoubleRollAgain,
      events,
      cardDepth,
    )
  }

  if (trap.kind === 'jail_trap') {
    const players = baseWithRemovedTrap.players.map((p) =>
      p.id === victim.id ? { ...p, position: jailTileId, inJail: true, jailTurns: 0 } : p,
    )
    events.push({
      type: 'TRAP_TRIGGERED',
      tileId: trap.tileId,
      kind: trap.kind,
      ownerId: owner.id,
      victimId: victim.id,
      cashDelta: 0,
      bouncedToTileId: jailTileId,
    })
    events.push({
      type: 'SENT_TO_JAIL',
      playerId: victim.id,
      fromTileId: trap.tileId,
      reason: 'card',
    })
    const trapLogs = appendLog(
      baseWithRemovedTrap.logs,
      `🚔 RANJAU PENJARA di ${trapTile.name}! ${victim.name} langsung dijebloskan ${owner.name} ke Imigrasi/Penjara!`,
    )
    const hush = applyHushMoneyOnJail(baseWithRemovedTrap, players, victim.id, events, trapLogs)
    return {
      state: {
        ...baseWithRemovedTrap,
        players: hush.players,
        phase: 'awaiting_end_turn',
        doublesCount: 0,
        pendingPropertyTileId: null,
        logs: hush.logs,
      },
      events,
    }
  }

  if (trap.kind === 'steal_card') {
    const stolen = stealOneHeldCardFromPlayer(victim, owner)
    if (stolen) {
      const players = baseWithRemovedTrap.players.map((p) => {
        if (p.id === victim.id) return stolen.nextVictim
        if (p.id === owner.id) return stolen.nextOwner
        return p
      })
      events.push({
        type: 'TRAP_TRIGGERED',
        tileId: trap.tileId,
        kind: trap.kind,
        ownerId: owner.id,
        victimId: victim.id,
        cashDelta: 0,
        stolenCardLabel: stolen.label,
      })
      const logs = appendLog(
        baseWithRemovedTrap.logs,
        `🃏 RANJAU SABOTASE KARTU di ${trapTile.name}! ${owner.name} merampas 1 ${stolen.label} milik ${victim.name}!`,
      )
      return resolveTileLanding(
        { ...baseWithRemovedTrap, players, logs },
        victimId,
        trap.tileId,
        diceTotal,
        allowDoubleRollAgain,
        events,
        cardDepth,
      )
    }

    const cashDelta = Math.min(victim.cash, 120)
    const players = baseWithRemovedTrap.players.map((p) => {
      if (p.id === victim.id) return { ...p, cash: p.cash - cashDelta }
      if (p.id === owner.id) return { ...p, cash: p.cash + cashDelta }
      return p
    })
    events.push({
      type: 'TRAP_TRIGGERED',
      tileId: trap.tileId,
      kind: trap.kind,
      ownerId: owner.id,
      victimId: victim.id,
      cashDelta,
    })
    pushCashFlow(
      events,
      { kind: 'player', playerId: victim.id },
      { kind: 'player', playerId: owner.id },
      cashDelta,
      'Ranjau Bom Tunai',
    )
    const logs = appendLog(
      baseWithRemovedTrap.logs,
      `🃏 RANJAU SABOTASE KARTU di ${trapTile.name}! ${victim.name} tidak punya kartu simpanan sehingga rugi $${cashDelta} ke ${owner.name}!`,
    )
    return resolveTileLanding(
      { ...baseWithRemovedTrap, players, logs },
      victimId,
      trap.tileId,
      diceTotal,
      allowDoubleRollAgain,
      events,
      cardDepth,
    )
  }

  // teleport_owner
  let bestTileId: number | null = null
  let bestRent = -1
  for (const [tidStr, tidOwner] of Object.entries(baseWithRemovedTrap.owners)) {
    if (tidOwner !== owner.id) continue
    const tid = Number(tidStr)
    if (baseWithRemovedTrap.mortgaged[tid]) continue
    const t = getTileById(tid, baseWithRemovedTrap.config)
    if (t.group && baseWithRemovedTrap.embargoedGroups?.[t.group]) continue
    const rent = calculateTileRent(
      t,
      baseWithRemovedTrap.owners,
      diceTotal,
      baseWithRemovedTrap.houses,
      baseWithRemovedTrap.mortgaged,
      baseWithRemovedTrap.rentBoostByPlayer,
      baseWithRemovedTrap.embargoedGroups,
      owner.passiveSkill,
      baseWithRemovedTrap.skillRentBoostByPlayer,
      baseWithRemovedTrap.rentPhase ?? 1,
      baseWithRemovedTrap.complexInvestors,
      false,
      {
        config: baseWithRemovedTrap.config,
        festivalTileId: baseWithRemovedTrap.festivalTileId,
        districtEconomy: baseWithRemovedTrap.districtEconomy,
        monumentPrices: baseWithRemovedTrap.monumentPrices,
      },
    )
    if (rent > bestRent) {
      bestRent = rent
      bestTileId = tid
    }
  }

  const destTileId =
    bestTileId !== null ? bestTileId : ((trap.tileId - 6) % boardSize + boardSize) % boardSize
  const destTile = getTileById(destTileId, baseWithRemovedTrap.config)
  const players = baseWithRemovedTrap.players.map((p) =>
    p.id === victim.id ? { ...p, position: destTileId } : p,
  )

  events.push({
    type: 'TRAP_TRIGGERED',
    tileId: trap.tileId,
    kind: trap.kind,
    ownerId: owner.id,
    victimId: victim.id,
    cashDelta: 0,
    bouncedToTileId: destTileId,
  })

  if (destTileId !== trap.tileId) {
    events.push({
      type: 'TOKEN_MOVED',
      playerId: victim.id,
      from: trap.tileId,
      to: destTileId,
      steps: bestTileId !== null ? (destTileId - trap.tileId + boardSize) % boardSize : -6,
      passedGo: false,
    })
  }

  const logs = appendLog(
    baseWithRemovedTrap.logs,
    bestTileId !== null
      ? `🌀 RANJAU PORTAL di ${trapTile.name}! ${victim.name} dilempar ${owner.name} ke properti termahalnya: ${destTile.name}!`
      : `🌀 RANJAU PORTAL di ${trapTile.name}! ${victim.name} terpental mundur 6 petak ke ${destTile.name}!`,
  )

  return resolveTileLanding(
    { ...baseWithRemovedTrap, players, logs },
    victimId,
    destTileId,
    diceTotal,
    allowDoubleRollAgain,
    events,
    cardDepth,
  )
}

function applyHushMoneyOnJail(
  state: GameState,
  players: Player[],
  jailedPlayerId: string,
  events: GameEvent[],
  logs: string[],
): { players: Player[]; logs: string[] } {
  const jailed = players.find((p) => p.id === jailedPlayerId)
  if (!jailed) return { players, logs }
  const beneficiaries = players.filter(
    (p) =>
      !p.bankrupt &&
      p.id !== jailedPlayerId &&
      !isTeammate(state, jailedPlayerId, p.id) &&
      p.passiveSkill === 'hush_money',
  )
  if (beneficiaries.length === 0) return { players, logs }

  const hushAmount = 100
  const beneficiaryIds = new Set(beneficiaries.map((p) => p.id))
  const nextPlayers = players.map((p) =>
    beneficiaryIds.has(p.id) ? { ...p, cash: p.cash + hushAmount } : p,
  )
  let nextLogs = logs
  for (const ben of beneficiaries) {
    events.push({
      type: 'CASH_ADJUSTED',
      playerId: ben.id,
      delta: hushAmount,
      reason: 'Uang Tutup Mulut',
    })
    pushCashFlow(
      events,
      { kind: 'bank' },
      { kind: 'player', playerId: ben.id },
      hushAmount,
      'Uang Tutup Mulut',
    )
    nextLogs = appendLog(
      nextLogs,
      `⚖️ Uang Tutup Mulut: ${ben.name} mendapat +$${hushAmount} karena ${jailed.name} masuk Penjara!`,
    )
  }
  return { players: nextPlayers, logs: nextLogs }
}

function applyScapegoatBillShift(
  state: GameState,
  payer: Player,
  amount: number,
  creditorId: string | null,
  reasonLabel: string,
  events: GameEvent[],
): { state: GameState; remainingAmount: number } {
  if (!payer.scapegoatBillActive || amount <= 0) {
    return { state, remainingAmount: amount }
  }
  const opponents = state.players
    .filter(
      (p) =>
        !p.bankrupt &&
        p.id !== payer.id &&
        !isTeammate(state, payer.id, p.id) &&
        p.cash > 0,
    )
    .sort((a, b) => b.cash - a.cash)
  const richest = opponents[0]
  if (!richest) {
    return {
      state: {
        ...state,
        players: state.players.map((p) =>
          p.id === payer.id ? { ...p, scapegoatBillActive: false } : p,
        ),
      },
      remainingAmount: amount,
    }
  }
  const shifted = Math.min(richest.cash, Math.floor(amount * 0.5))
  if (shifted <= 0) {
    return {
      state: {
        ...state,
        players: state.players.map((p) =>
          p.id === payer.id ? { ...p, scapegoatBillActive: false } : p,
        ),
      },
      remainingAmount: amount,
    }
  }

  let nextPot = state.freeParkingPot
  const nextPlayers = state.players.map((p) => {
    if (p.id === payer.id) return { ...p, scapegoatBillActive: false }
    if (p.id === richest.id && richest.id !== creditorId) {
      return { ...p, cash: p.cash - shifted }
    }
    if (creditorId && p.id === creditorId && richest.id !== creditorId) {
      return { ...p, cash: p.cash + shifted }
    }
    return p
  })

  if (!creditorId && state.config.freeParkingJackpot) {
    nextPot += shifted
  }

  if (richest.id !== creditorId) {
    events.push({
      type: 'CASH_ADJUSTED',
      playerId: richest.id,
      delta: -shifted,
      reason: `Lempar Tagihan (${payer.name})`,
    })
    pushCashFlow(
      events,
      { kind: 'player', playerId: richest.id },
      creditorId
        ? { kind: 'player', playerId: creditorId }
        : state.config.freeParkingJackpot
          ? { kind: 'pot' }
          : { kind: 'bank' },
      shifted,
      `Lempar Tagihan: ${reasonLabel}`,
    )
  }

  return {
    state: {
      ...state,
      players: nextPlayers,
      freeParkingPot: nextPot,
      logs: appendLog(
        state.logs,
        `💸 Lempar Tagihan! ${richest.name} (pemain terkaya) dipaksa menanggung $${shifted} (50%) dari ${reasonLabel} milik ${payer.name}!`,
      ),
    },
    remainingAmount: Math.max(0, amount - shifted),
  }
}

function applyTollBridgePassCharges(
  state: GameState,
  playerId: string,
  from: number,
  forwardSteps: number,
  diceTotal: number,
  events: GameEvent[],
): GameState {
  if (forwardSteps <= 1) return state
  const movingPlayer = state.players.find((p) => p.id === playerId)
  if (!movingPlayer || movingPlayer.bankrupt || isPlayerBlockedFirstRound(state, movingPlayer)) {
    return state
  }
  if (movingPlayer.rentImmunity) return state

  const tiles = getBoardTiles(state.config)
  const boardSize = tiles.length
  let workingPlayers = state.players
  let logs = state.logs

  // Strictly intermediate tiles (landing directly on toll_bridge is settled by resolveTileLanding)
  for (let step = 1; step < forwardSteps; step += 1) {
    const midId = (from + step) % boardSize
    const tile = tiles[midId]
    if (!tile) continue
    const ownerId = state.owners[midId]
    if (!ownerId || ownerId === playerId || isTeammate(state, playerId, ownerId) || state.mortgaged[midId]) {
      continue
    }
    const owner = workingPlayers.find((p) => p.id === ownerId && !p.bankrupt)
    if (!owner) continue
    const moverNow = workingPlayers.find((p) => p.id === playerId)!

    if (tile.type !== 'toll_bridge') {
      // Passive: Pungli Jalanan (toll_collector) charges $15 when opponents pass over owned tiles
      if (owner.passiveSkill !== 'toll_collector') continue
      const paidPungli = Math.min(moverNow.cash, 15)
      if (paidPungli > 0) {
        workingPlayers = workingPlayers.map((p) => {
          if (p.id === playerId) return { ...p, cash: p.cash - paidPungli }
          if (p.id === ownerId) return { ...p, cash: p.cash + paidPungli }
          return p
        })
        events.push({
          type: 'TOLL_PAID',
          fromPlayerId: playerId,
          toPlayerId: ownerId,
          tileId: midId,
          amount: paidPungli,
        })
        pushCashFlow(
          events,
          { kind: 'player', playerId },
          { kind: 'player', playerId: ownerId },
          paidPungli,
          `Pungli ${tile.shortName}`,
        )
        logs = appendLog(
          logs,
          `🚧 Pungli Jalanan: ${moverNow.name} melewati ${tile.name} dan dipalak $${paidPungli} oleh ${owner.name}!`,
        )
      }
      continue
    }
    const rawToll = calculateTileRent(
      tile,
      state.owners,
      diceTotal,
      state.houses,
      state.mortgaged,
      state.rentBoostByPlayer,
      state.embargoedGroups,
      owner.passiveSkill,
      state.skillRentBoostByPlayer,
      state.rentPhase ?? 1,
      state.complexInvestors,
      false,
      {
        config: state.config,
        festivalTileId: state.festivalTileId,
        districtEconomy: state.districtEconomy,
        monumentPrices: state.monumentPrices,
      },
    )
    const tollAfterShield =
      moverNow.passiveSkill === 'thick_shield' ? Math.max(1, Math.floor(rawToll * 0.75)) : rawToll
    const paid = Math.min(moverNow.cash, tollAfterShield)
    if (paid > 0) {
      workingPlayers = workingPlayers.map((p) => {
        if (p.id === playerId) return { ...p, cash: p.cash - paid }
        if (p.id === ownerId) return { ...p, cash: p.cash + paid }
        return p
      })
      events.push({
        type: 'TOLL_PAID',
        fromPlayerId: playerId,
        toPlayerId: ownerId,
        tileId: midId,
        amount: paid,
      })
      pushCashFlow(
        events,
        { kind: 'player', playerId },
        { kind: 'player', playerId: ownerId },
        paid,
        `Tol ${tile.shortName}`,
      )
      logs = appendLog(
        logs,
        `🌉 ${moverNow.name} melintasi ${tile.name} dan membayar tol $${paid} ke ${owner.name}!`,
      )
    }
  }

  return workingPlayers === state.players ? state : { ...state, players: workingPlayers, logs }
}

function tryInterceptForwardMoveByTrap(
  state: GameState,
  player: Player,
  from: number,
  forwardSteps: number,
  allowCollectGo: boolean,
  diceTotal: number,
  allowDoubleRollAgain: boolean,
  events: GameEvent[],
  cardDepth: number,
  extraPatch?: Partial<GameState>,
): ReducerResult | null {
  const trapHit = findFirstOpponentTrapAlongPath(state, player, from, forwardSteps)
  if (!trapHit) return null
  const stopTileId = trapHit.trap.tileId
  const passedGo = allowCollectGo && trapHit.passedGoUpToTrap
  const goPayout = computeGoPayout(state.config, passedGo, stopTileId, player)
  let logs = state.logs
  const players = state.players.map((p) =>
    p.id === player.id
      ? {
          ...p,
          position: stopTileId,
          laps: passedGo ? p.laps + 1 : p.laps,
          cash: p.cash + goPayout,
          ...(passedGo && p.doubleGoSalary ? { doubleGoSalary: false } : {}),
        }
      : p,
  )
  events.push({
    type: 'TOKEN_MOVED',
    playerId: player.id,
    from,
    to: stopTileId,
    steps: trapHit.stepsTaken,
    passedGo,
  })
  if (passedGo && goPayout > 0) {
    events.push({ type: 'PASSED_GO', playerId: player.id, amount: goPayout })
    pushCashFlow(events, { kind: 'start' }, { kind: 'player', playerId: player.id }, goPayout, 'Gaji MULAI')
    logs = appendLog(
      logs,
      state.config.doubleGoBonus && stopTileId === 0
        ? `${player.name} mendarat tepat di MULAI dan mendapat bonus 2x ($${goPayout})!`
        : `${player.name} melewati MULAI dan mendapat $${goPayout}!`,
    )
  }
  const afterTollState = applyTollBridgePassCharges(
    { ...state, ...(extraPatch ?? {}), players, logs },
    player.id,
    from,
    trapHit.stepsTaken,
    diceTotal,
    events,
  )
  return triggerHiddenTrap(
    afterTollState,
    player.id,
    trapHit.trap,
    diceTotal,
    allowDoubleRollAgain,
    events,
    cardDepth,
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
  const intercepted = tryInterceptForwardMoveByTrap(
    state,
    player,
    from,
    diceTotal,
    true,
    diceTotal,
    allowDoubleRollAgain,
    events,
    0,
    { lastDice: dice },
  )
  if (intercepted) return intercepted

  const boardSize = getBoardSize(state.config)
  const rawNext = from + diceTotal
  const to = ((rawNext % boardSize) + boardSize) % boardSize
  const passedGo = rawNext >= boardSize
  const goPayout = computeGoPayout(state.config, passedGo, to, player)

  let logs = state.logs
  const players = state.players.map((p) =>
    p.id === playerId
      ? {
          ...p,
          position: to,
          laps: passedGo ? p.laps + 1 : p.laps,
          cash: p.cash + goPayout,
          ...(passedGo && p.doubleGoSalary ? { doubleGoSalary: false } : {}),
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
    pushCashFlow(events, { kind: 'start' }, { kind: 'player', playerId }, goPayout, 'Gaji MULAI')
    logs = appendLog(
      logs,
      state.config.doubleGoBonus && to === 0
        ? `${player.name} mendarat tepat di MULAI dan mendapat bonus 2x ($${goPayout})!`
        : `${player.name} melewati MULAI dan mendapat $${goPayout}!`,
    )
  }

  const nextState = applyTollBridgePassCharges(
    {
      ...state,
      players,
      lastDice: dice,
      logs,
    },
    playerId,
    from,
    diceTotal,
    diceTotal,
    events,
  )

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
    pushCashFlow(
      events,
      { kind: 'player', playerId },
      { kind: state.config.freeParkingJackpot ? 'pot' : 'bank' },
      amount,
      reasonLabel,
    )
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
  return (
    card.effect.kind === 'get_out_of_jail_card' ||
    card.effect.kind === 'angel_card' ||
    card.effect.kind === 'build_discount_card' ||
    card.effect.kind === 'takeover_shield_card'
  )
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
  const rawCard = cards[idx]
  if (!rawCard) {
    return { card: null, cardIndex: -1, state }
  }
  const card = localizeCardForBoard(rawCard, state.config)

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

function applyDilutionToInvestor(
  complexInvestors: Partial<Record<ColorGroup, ComplexInvestment>>,
  players: Player[],
  group: ColorGroup,
  valuationBeforeAddition: number,
  addedCapital: number,
  shortfall: number,
  ownerId: string,
  reason: string,
  events: GameEvent[],
): { complexInvestors: Partial<Record<ColorGroup, ComplexInvestment>>; logs: string[] } {
  const inv = complexInvestors[group]
  if (!inv || inv.sharePercent <= 0) {
    return { complexInvestors, logs: [] }
  }
  const nextComplexInvestors = { ...complexInvestors }
  const oldPercent = inv.sharePercent
  const investorEquity = Math.max(0, valuationBeforeAddition) * (oldPercent / 100)
  const newBase = Math.max(1, valuationBeforeAddition + Math.max(0, addedCapital))
  const computedPct = Math.floor((investorEquity / newBase) * 100)
  const newPercent = Math.max(0, Math.min(oldPercent - 1, computedPct))
  const label = COLOR_GROUP_LABELS[group]
  const investorName = players.find((p) => p.id === inv.investorId)?.name ?? 'Investor'

  if (newPercent <= 0) {
    delete nextComplexInvestors[group]
    events.push({
      type: 'INVESTMENT_FORFEITED',
      investorId: inv.investorId,
      ownerId,
      group,
      sharePercent: oldPercent,
      reason: `Dilusi 0% (${reason})`,
    })
    return {
      complexInvestors: nextComplexInvestors,
      logs: [
        `📉 Saham ${investorName} (${oldPercent}% → 0%) di ${label} GUGUR karena gagal patungan ${reason} ($${shortfall})!`,
      ],
    }
  }

  nextComplexInvestors[group] = { ...inv, sharePercent: newPercent }
  events.push({
    type: 'INVESTMENT_DILUTED',
    investorId: inv.investorId,
    ownerId,
    group,
    oldPercent,
    newPercent,
    shortfall,
    reason,
  })
  return {
    complexInvestors: nextComplexInvestors,
    logs: [
      `📉 Dilusi Saham! ${investorName} gagal patungan ${reason} ($${shortfall}), saham di ${label} menyusut ${oldPercent}% → ${newPercent}%.`,
    ],
  }
}

function maybeTransitionToInvestmentOffer(
  state: GameState,
  playerId: string,
  tileId: number,
  fallbackPhase: GameState['phase'],
  events: GameEvent[],
): ReducerResult {
  if (state.config.investorCardsEnabled === false || state.pendingInvestmentOffer) {
    return { state: { ...state, phase: fallbackPhase }, events }
  }
  const tile = getTileById(tileId, state.config)
  if (!tile.group) {
    return { state: { ...state, phase: fallbackPhase }, events }
  }
  const player = state.players.find((p) => p.id === playerId && !p.bankrupt)
  if (!player || player.inJail) {
    return { state: { ...state, phase: fallbackPhase }, events }
  }
  const ownerId = state.owners[tileId]
  if (!ownerId || ownerId === playerId || isTeammate(state, playerId, ownerId)) {
    return { state: { ...state, phase: fallbackPhase }, events }
  }
  const owner = state.players.find((p) => p.id === ownerId && !p.bankrupt)
  if (!owner || !ownsFullColorGroup(state.owners, ownerId, tile.group, getBoardTiles(state.config))) {
    return { state: { ...state, phase: fallbackPhase }, events }
  }
  const existingInv = getComplexInvestment(state, tile.group)
  if (existingInv && existingInv.investorId !== playerId) {
    return { state: { ...state, phase: fallbackPhase }, events }
  }
  const isNewComplexEntry = !existingInv || existingInv.investorId !== playerId
  if (
    isNewComplexEntry &&
    countPlayerInvestments(state, playerId) >= MAX_PLAYER_INVESTED_COMPLEXES
  ) {
    return { state: { ...state, phase: fallbackPhase }, events }
  }
  const currentSharePercent = existingInv?.investorId === playerId ? existingInv.sharePercent : 0
  const maxAddPercent = MAX_COMPLEX_INVESTOR_SHARE - currentSharePercent
  if (maxAddPercent <= 0) {
    return { state: { ...state, phase: fallbackPhase }, events }
  }
  const valuation = computeComplexValuation(state, tile.group)
  const premiumRate = getInvestorPremiumRate(state, tile.group)
  const minCost = computeInvestorPurchaseCost(valuation, 1, premiumRate)
  if (player.cash < minCost) {
    return { state: { ...state, phase: fallbackPhase }, events }
  }

  const nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn' =
    fallbackPhase === 'awaiting_roll' ? 'awaiting_roll' : 'awaiting_end_turn'
  const offer: PendingInvestmentOffer = {
    playerId,
    ownerId,
    group: tile.group,
    tileId,
    currentSharePercent,
    maxAddPercent,
    valuation,
    premiumRate,
    nextPhaseAfter,
  }
  return {
    state: {
      ...state,
      phase: 'awaiting_investment_decision',
      pendingInvestmentOffer: offer,
    },
    events,
  }
}

function handleRespondInvestmentOffer(
  state: GameState,
  currentPlayer: Player,
  rawSharePercent: number,
): ReducerResult {
  const offer = state.pendingInvestmentOffer
  if (
    state.phase !== 'awaiting_investment_decision' ||
    !offer ||
    offer.playerId !== currentPlayer.id
  ) {
    return { state, events: [] }
  }

  const label = getColorGroupLabel(offer.group, state.config)
  const requestedDelta = Number.isFinite(rawSharePercent) ? Math.floor(rawSharePercent) : 0
  if (requestedDelta <= 0) {
    return {
      state: {
        ...state,
        pendingInvestmentOffer: null,
        phase: offer.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `${currentPlayer.name} melewati penawaran ${offer.currentSharePercent > 0 ? 'Top-Up' : 'Investasi'} di ${label}.`,
        ),
      },
      events: [],
    }
  }

  const owner = state.players.find((p) => p.id === offer.ownerId && !p.bankrupt)
  if (!owner || !ownsFullColorGroup(state.owners, owner.id, offer.group, getBoardTiles(state.config))) {
    return {
      state: {
        ...state,
        pendingInvestmentOffer: null,
        phase: offer.nextPhaseAfter,
      },
      events: [],
    }
  }

  const existingInv = getComplexInvestment(state, offer.group)
  if (existingInv && existingInv.investorId !== currentPlayer.id) {
    return {
      state: {
        ...state,
        pendingInvestmentOffer: null,
        phase: offer.nextPhaseAfter,
      },
      events: [],
    }
  }
  const isNewComplexEntry = !existingInv || existingInv.investorId !== currentPlayer.id
  if (
    isNewComplexEntry &&
    countPlayerInvestments(state, currentPlayer.id) >= MAX_PLAYER_INVESTED_COMPLEXES
  ) {
    return {
      state: {
        ...state,
        pendingInvestmentOffer: null,
        phase: offer.nextPhaseAfter,
      },
      events: [],
    }
  }

  const currentSharePercent = existingInv?.investorId === currentPlayer.id ? existingInv.sharePercent : 0
  const maxAddPercent = MAX_COMPLEX_INVESTOR_SHARE - currentSharePercent
  const deltaPercent = Math.min(maxAddPercent, requestedDelta)
  if (deltaPercent < 1) {
    return {
      state: {
        ...state,
        pendingInvestmentOffer: null,
        phase: offer.nextPhaseAfter,
      },
      events: [],
    }
  }

  const valuation = computeComplexValuation(state, offer.group)
  const premiumRate = getInvestorPremiumRate(state, offer.group)
  const cost = computeInvestorPurchaseCost(valuation, deltaPercent, premiumRate)
  if (cost <= 0 || currentPlayer.cash < cost) {
    return { state, events: [] }
  }

  const totalPercent = currentSharePercent + deltaPercent
  const isTopUp = currentSharePercent > 0
  const players = state.players.map((p) => {
    if (p.id === currentPlayer.id) return { ...p, cash: p.cash - cost }
    if (p.id === owner.id) return { ...p, cash: p.cash + cost }
    return p
  })
  const nextComplexInvestors: Partial<Record<ColorGroup, ComplexInvestment>> = {
    ...(state.complexInvestors ?? {}),
    [offer.group]: {
      group: offer.group,
      investorId: currentPlayer.id,
      sharePercent: totalPercent,
      totalInvested: (existingInv?.totalInvested ?? 0) + cost,
      investedAtTurn: existingInv?.investedAtTurn ?? state.turnNumber,
    },
  }

  const events: GameEvent[] = [
    {
      type: 'COMPLEX_INVESTED',
      playerId: currentPlayer.id,
      ownerId: owner.id,
      group: offer.group,
      tileId: offer.tileId,
      addedPercent: deltaPercent,
      totalPercent,
      cost,
      isTopUp,
    },
  ]
  pushCashFlow(
    events,
    { kind: 'player', playerId: currentPlayer.id },
    { kind: 'player', playerId: owner.id },
    cost,
    isTopUp ? `Top-Up Saham ${label}` : `Investasi ${label}`,
  )

  const premiLabel = Math.round(premiumRate * 100)
  const logMsg = isTopUp
    ? `📈 TOP-UP INVESTOR! ${currentPlayer.name} menambah +${deltaPercent}% (total ${totalPercent}%) saham di ${label} senilai $${cost} (premi +${premiLabel}%) dibayar langsung ke ${owner.name}!`
    : `💼 INVESTOR MASUK! ${currentPlayer.name} membeli ${totalPercent}% saham di ${label} senilai $${cost} (premi +${premiLabel}%) langsung ke kas ${owner.name}!`

  return {
    state: {
      ...state,
      players,
      complexInvestors: nextComplexInvestors,
      pendingInvestmentOffer: null,
      phase: offer.nextPhaseAfter,
      logs: appendLog(state.logs, logMsg),
    },
    events,
  }
}

function handleSellInvestmentShare(
  state: GameState,
  currentPlayer: Player,
  group: ColorGroup,
  rawSharePercent: number,
): ReducerResult {
  const check = canSellInvestmentShare(state, currentPlayer.id, group, rawSharePercent)
  if (!check.ok || !check.investment) return { state, events: [] }

  const soldPercent = Math.floor(rawSharePercent)
  const remainingPercent = check.remainingPercent
  const refund = check.refund
  const label = getColorGroupLabel(group, state.config)
  const ownerId = getComplexSingleOwner(state.owners, group)
  const owner = ownerId ? state.players.find((p) => p.id === ownerId) : undefined

  const players = state.players.map((p) =>
    p.id === currentPlayer.id ? { ...p, cash: p.cash + refund } : p,
  )
  const nextComplexInvestors: Partial<Record<ColorGroup, ComplexInvestment>> = {
    ...(state.complexInvestors ?? {}),
  }
  if (remainingPercent <= 0) {
    delete nextComplexInvestors[group]
  } else {
    nextComplexInvestors[group] = {
      ...check.investment,
      sharePercent: remainingPercent,
      totalInvested: Math.round(
        check.investment.totalInvested * (remainingPercent / check.investment.sharePercent),
      ),
    }
  }

  const events: GameEvent[] = [
    {
      type: 'INVESTMENT_SOLD',
      investorId: currentPlayer.id,
      ownerId,
      group,
      soldPercent,
      remainingPercent,
      refund,
    },
  ]
  pushCashFlow(
    events,
    { kind: 'bank' },
    { kind: 'player', playerId: currentPlayer.id },
    refund,
    `Jual Saham ${label} (${soldPercent}%)`,
  )

  const msg =
    remainingPercent <= 0
      ? `💵 JUAL SAHAM PENUH! ${currentPlayer.name} melepas ${soldPercent}% saham ${label} ke Bank (+$${refund}) — ${owner?.name ?? 'Pemilik'} kembali pegang 100%!`
      : `💵 JUAL SAHAM SEBAGIAN! ${currentPlayer.name} mencairkan ${soldPercent}% saham ${label} ke Bank (+$${refund}), sisa ${remainingPercent}%.`

  return {
    state: {
      ...state,
      players,
      complexInvestors: nextComplexInvestors,
      logs: appendLog(state.logs, msg),
    },
    events,
  }
}

function hasCompleteInvestedGroupsInSet(
  state: Pick<GameState, 'complexInvestors' | 'owners'> & Partial<Pick<GameState, 'config'>>,
  tileIds: number[],
): boolean {
  const seenGroups = new Set<ColorGroup>()
  for (const tid of tileIds) {
    const t = getTileById(tid, state.config)
    if (t.group && getComplexInvestment(state, t.group)) {
      seenGroups.add(t.group)
    }
  }
  for (const grp of seenGroups) {
    if (!getColorGroupTiles(grp, state.config).every((gt) => tileIds.includes(gt.id))) {
      return false
    }
  }
  return true
}

function resolveTradeComplexInvestors(
  state: GameState,
  nextOwners: Record<number, string>,
  events: GameEvent[],
  tradeInvestorTransfers?: {
    fromPlayerId: string
    toPlayerId: string
    offerInvestorGroups: ColorGroup[]
    requestInvestorGroups: ColorGroup[]
  },
): { complexInvestors: Partial<Record<ColorGroup, ComplexInvestment>>; logs: string[] } {
  const prevInv = state.complexInvestors ?? {}
  const nextInv: Partial<Record<ColorGroup, ComplexInvestment>> = {}
  const logs: string[] = []
  const offerGrpSet = new Set(tradeInvestorTransfers?.offerInvestorGroups ?? [])
  const requestGrpSet = new Set(tradeInvestorTransfers?.requestInvestorGroups ?? [])

  for (const [grpStr, inv] of Object.entries(prevInv)) {
    const grp = grpStr as ColorGroup
    if (!inv || inv.sharePercent <= 0) continue
    const newOwnerId = getComplexSingleOwner(nextOwners, grp, state.config)
    if (!newOwnerId) {
      events.push({
        type: 'INVESTMENT_FORFEITED',
        investorId: inv.investorId,
        ownerId: null,
        group: grp,
        sharePercent: inv.sharePercent,
        reason: 'Kompleks tidak utuh',
      })
      continue
    }

    let nextInvestorId = inv.investorId
    const wasTraded = offerGrpSet.has(grp) || requestGrpSet.has(grp)
    if (tradeInvestorTransfers && offerGrpSet.has(grp) && inv.investorId === tradeInvestorTransfers.fromPlayerId) {
      nextInvestorId = tradeInvestorTransfers.toPlayerId
    } else if (
      tradeInvestorTransfers &&
      requestGrpSet.has(grp) &&
      inv.investorId === tradeInvestorTransfers.toPlayerId
    ) {
      nextInvestorId = tradeInvestorTransfers.fromPlayerId
    }

    const label = getColorGroupLabel(grp, state.config)
    if (newOwnerId === nextInvestorId) {
      const ownerName = state.players.find((p) => p.id === newOwnerId)?.name ?? 'Pemilik'
      events.push({
        type: 'INVESTMENT_FORFEITED',
        investorId: inv.investorId,
        ownerId: newOwnerId,
        group: grp,
        sharePercent: inv.sharePercent,
        reason: 'Kepemilikan komplek menyatu dengan investor',
      })
      logs.push(
        `🤝 Kepemilikan ${label} menyatu ke ${ownerName} — saham investor ${inv.sharePercent}% melebur menjadi 100%!`,
      )
      continue
    }

    if (wasTraded && nextInvestorId !== inv.investorId) {
      const newInvName = state.players.find((p) => p.id === nextInvestorId)?.name ?? 'Pemain'
      events.push({
        type: 'INVESTMENT_TRANSFERRED',
        fromInvestorId: inv.investorId,
        toInvestorId: nextInvestorId,
        group: grp,
        sharePercent: inv.sharePercent,
      })
      logs.push(
        `📜 Saham investor ${inv.sharePercent}% di ${label} berpindah lewat Trade ke ${newInvName}!`,
      )
      nextInv[grp] = { ...inv, investorId: nextInvestorId }
      continue
    }

    nextInv[grp] = inv
  }
  return { complexInvestors: nextInv, logs }
}

function resolveTileLanding(
  inputState: GameState,
  playerId: string,
  tileId: number,
  diceTotal: number,
  allowDoubleRollAgain: boolean,
  events: GameEvent[],
  cardDepth: number,
  allowNetSnare = true,
): ReducerResult {
  let state = inputState
  const player = state.players.find((p) => p.id === playerId)!
  const landedTile = getTileById(tileId, state.config)
  const boardSize = getBoardSize(state.config)
  const { jailTileId } = getCornerTileIds(state.config)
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

  // Skill Jaring Taktis (net_snare): catches opponents who STOP on trap tile or ±1 neighbor tile
  if (allowNetSnare) {
    const netSnare = findMatchingOpponentNetSnare(state, player, tileId)
    if (netSnare) {
      const owner = state.players.find((p) => p.id === netSnare.ownerId)!
      const trapTile = getTileById(netSnare.tileId, state.config)
      const pulledFromNeighbor = tileId !== netSnare.tileId
      const remainingTraps = (state.hiddenTraps ?? []).filter((tr) => tr.id !== netSnare.id)
      const nextPlayers = pulledFromNeighbor
        ? state.players.map((p) => (p.id === playerId ? { ...p, position: netSnare.tileId } : p))
        : state.players

      if (pulledFromNeighbor) {
        const pullStep = netSnare.tileId === (tileId + 1) % boardSize ? 1 : -1
        events.push({
          type: 'TOKEN_MOVED',
          playerId,
          from: tileId,
          to: netSnare.tileId,
          steps: pullStep,
          passedGo: false,
        })
      }

      events.push({
        type: 'TRAP_TRIGGERED',
        tileId: netSnare.tileId,
        kind: 'net_snare',
        ownerId: owner.id,
        victimId: playerId,
        cashDelta: 0,
        bouncedToTileId: netSnare.tileId,
      })

      const logs = appendLog(
        state.logs,
        pulledFromNeighbor
          ? `🕸️ JARING TAKTIS! ${player.name} berhenti di ${landedTile.name} dan langsung ketarik jaring ${owner.name} ke ${trapTile.name}!`
          : `🕸️ JARING TAKTIS! ${player.name} mendarat tepat di jaring ${owner.name} di ${trapTile.name}!`,
      )

      return resolveTileLanding(
        {
          ...state,
          players: nextPlayers,
          hiddenTraps: remainingTraps,
          logs,
        },
        playerId,
        netSnare.tileId,
        diceTotal,
        allowDoubleRollAgain,
        events,
        cardDepth,
        false,
      )
    }
  }

  if (landedTile.type === 'go_to_jail') {
    const players = state.players.map((p) =>
      p.id === playerId ? { ...p, position: jailTileId, inJail: true, jailTurns: 0 } : p,
    )
    events.push({
      type: 'SENT_TO_JAIL',
      playerId,
      fromTileId: landedTile.id,
      reason: 'go_to_jail_tile',
    })
    const jailLog = appendLog(
      state.logs,
      `${player.name} menginjak Masuk Penjara dan langsung dikirim ke Penjara!`,
    )
    const hush = applyHushMoneyOnJail(state, players, playerId, events, jailLog)
    return {
      state: {
        ...state,
        players: hush.players,
        phase: 'awaiting_end_turn',
        doublesCount: 0,
        pendingPropertyTileId: null,
        logs: hush.logs,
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
        state.config,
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

      const price = getEffectivePropertyBuyPrice(landedTile, player)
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
      if (getBoardSize(state.config) >= 56 && landedTile.type === 'railroad') {
        const otherOwnedAirports = getBoardTiles(state.config).filter(
          (t) =>
            t.type === 'railroad' &&
            t.id !== landedTile.id &&
            state.owners[t.id] === playerId,
        )
        if (otherOwnedAirports.length > 0) {
          const nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn' =
            fallbackPhase === 'awaiting_roll' ? 'awaiting_roll' : 'awaiting_end_turn'
          const airportNotice = `Singgah di ${landedTile.name} — pilih tetap di sini atau terbang ke bandara lain milikmu!`
          events.push({ type: 'INFO_NOTICE', playerId, tileId: landedTile.id, message: airportNotice })
          return {
            state: {
              ...state,
              phase: 'awaiting_special_action',
              pendingSpecialAction: {
                kind: 'airport_teleport',
                playerId,
                tileId: landedTile.id,
                nextPhaseAfter,
              },
              logs: appendLog(state.logs, `✈️ ${player.name}: ${airportNotice}`),
            },
            events,
          }
        }
      }
      const message = `Singgah aman di ${landedTile.name} milik sendiri.`
      events.push({ type: 'INFO_NOTICE', playerId, tileId: landedTile.id, message })
      return {
        state: { ...state, phase: fallbackPhase },
        events,
      }
    }

    if (isTeammate(state, playerId, ownerId)) {
      const ownerName = state.players.find((p) => p.id === ownerId)?.name ?? 'rekan setim'
      const message = `🤝 Singgah gratis ($0) di ${landedTile.name} milik rekan setim (${ownerName})!`
      events.push({ type: 'INFO_NOTICE', playerId, tileId: landedTile.id, message })
      return {
        state: {
          ...state,
          phase: fallbackPhase,
          logs: appendLog(state.logs, message),
        },
        events,
      }
    }

    if (state.mortgaged[landedTile.id]) {
      const message = `${landedTile.name} sedang digadaikan — bebas sewa!`
      events.push({ type: 'INFO_NOTICE', playerId, tileId: landedTile.id, message })
      const baseMortState: GameState = {
        ...state,
        phase: fallbackPhase,
        logs: appendLog(state.logs, `${player.name}: ${message}`),
      }
      return maybeTransitionToInvestmentOffer(
        baseMortState,
        playerId,
        landedTile.id,
        fallbackPhase,
        events,
      )
    }

    if (landedTile.group && state.embargoedGroups?.[landedTile.group]) {
      const message = `${landedTile.name} sedang dalam Embargo Wisata — sewa $0!`
      events.push({ type: 'INFO_NOTICE', playerId, tileId: landedTile.id, message })
      const baseEmbState: GameState = {
        ...state,
        phase: fallbackPhase,
        logs: appendLog(state.logs, `🚫 ${player.name}: ${message}`),
      }
      return maybeTransitionToInvestmentOffer(
        baseEmbState,
        playerId,
        landedTile.id,
        fallbackPhase,
        events,
      )
    }

    const owner = state.players.find((p) => p.id === ownerId)
    const activeInv = landedTile.group ? getComplexInvestment(state, landedTile.group) : null
    const isReturningInvestor = Boolean(
      owner &&
        !owner.bankrupt &&
        activeInv &&
        activeInv.investorId === playerId &&
        !state.reverseRentCasterId,
    )
    if (isReturningInvestor && activeInv && activeInv.sharePercent >= MAX_COMPLEX_INVESTOR_SHARE) {
      const label = landedTile.group
        ? getColorGroupLabel(landedTile.group, state.config)
        : landedTile.shortName
      const message = `💼 Investor Bebas Sewa! ${player.name} (${activeInv.sharePercent}% saham ${label}) singgah gratis ($0) di ${landedTile.name}!`
      events.push({ type: 'INFO_NOTICE', playerId, tileId: landedTile.id, message })
      const baseFreeInvState: GameState = {
        ...state,
        phase: fallbackPhase,
        logs: appendLog(state.logs, message),
      }
      return maybeTransitionToInvestmentOffer(
        baseFreeInvState,
        playerId,
        landedTile.id,
        fallbackPhase,
        events,
      )
    }

    const ownerPassive = state.reverseRentCasterId ? null : owner?.passiveSkill
    const isTeamFullGroup = Boolean(
      landedTile.group && teamOwnsFullColorGroup(state, ownerId, landedTile.group),
    )
    const rawRent = calculateTileRent(
      landedTile,
      state.owners,
      diceTotal,
      state.houses,
      state.mortgaged,
      state.rentBoostByPlayer,
      state.embargoedGroups,
      ownerPassive,
      state.skillRentBoostByPlayer,
      state.rentPhase ?? 1,
      state.complexInvestors,
      isTeamFullGroup,
      {
        config: state.config,
        festivalTileId: state.festivalTileId,
        districtEconomy: state.districtEconomy,
        monumentPrices: state.monumentPrices,
      },
    )
    if (owner && !owner.bankrupt && rawRent > 0) {
      if (state.reverseRentCasterId) {
        if (activeInv && landedTile.group) {
          const split = splitAmountByShare(rawRent, activeInv.sharePercent)
          const invPlayer = state.players.find((p) => p.id === activeInv.investorId && !p.bankrupt)
          let ownerPaid = 0
          let investorPaid = 0
          let nextComplexInvestors = state.complexInvestors ?? {}
          let extraLogs: string[] = []

          if (invPlayer && invPlayer.cash >= split.investorShare) {
            investorPaid = split.investorShare
            ownerPaid = Math.min(owner.cash, split.ownerShare)
          } else {
            ownerPaid = Math.min(owner.cash, rawRent)
            if (split.investorShare > 0) {
              const dil = applyDilutionToInvestor(
                nextComplexInvestors,
                state.players,
                landedTile.group,
                computeComplexValuation(state, landedTile.group),
                split.investorShare,
                split.investorShare,
                owner.id,
                `Sewa Terbalik di ${landedTile.shortName}`,
                events,
              )
              nextComplexInvestors = dil.complexInvestors
              extraLogs = dil.logs
            }
          }

          const totalReversed = ownerPaid + investorPaid
          const players = state.players.map((p) => {
            if (p.id === owner.id) return { ...p, cash: p.cash - ownerPaid }
            if (p.id === activeInv.investorId && investorPaid > 0) {
              return { ...p, cash: p.cash - investorPaid }
            }
            if (p.id === player.id) return { ...p, cash: p.cash + totalReversed }
            return p
          })
          events.push({
            type: 'RENT_PAID',
            fromPlayerId: owner.id,
            toPlayerId: player.id,
            tileId: landedTile.id,
            amount: ownerPaid,
          })
          if (investorPaid > 0) {
            pushCashFlow(
              events,
              { kind: 'player', playerId: activeInv.investorId },
              { kind: 'player', playerId: player.id },
              investorPaid,
              `Sewa Terbalik Investor (${landedTile.shortName})`,
            )
          }
          let logs = appendLog(
            state.logs,
            `🔁 SEWA TERBALIK! ${owner.name} ($${ownerPaid}) & Investor ${invPlayer?.name ?? ''} ($${investorPaid}) membayar total $${totalReversed} ke ${player.name} di ${landedTile.name}!`,
          )
          for (const l of extraLogs) logs = appendLog(logs, l)
          const baseRevState: GameState = {
            ...state,
            players,
            complexInvestors: nextComplexInvestors,
            phase: fallbackPhase,
            logs,
          }
          return maybeTransitionToInvestmentOffer(
            baseRevState,
            playerId,
            landedTile.id,
            fallbackPhase,
            events,
          )
        }

        const reversedPaid = Math.min(owner.cash, rawRent)
        const players = state.players.map((p) => {
          if (p.id === owner.id) return { ...p, cash: p.cash - reversedPaid }
          if (p.id === player.id) return { ...p, cash: p.cash + reversedPaid }
          return p
        })
        events.push({
          type: 'RENT_PAID',
          fromPlayerId: owner.id,
          toPlayerId: player.id,
          tileId: landedTile.id,
          amount: reversedPaid,
        })
        const baseRevState: GameState = {
          ...state,
          players,
          phase: fallbackPhase,
          logs: appendLog(
            state.logs,
            `🔁 SEWA TERBALIK! ${owner.name} justru membayar $${reversedPaid} ke ${player.name} di ${landedTile.name}!`,
          ),
        }
        return maybeTransitionToInvestmentOffer(
          baseRevState,
          playerId,
          landedTile.id,
          fallbackPhase,
          events,
        )
      }

      if (player.rentImmunity) {
        const message = `🕊️ Kebal Sewa! ${player.name} bebas biaya sewa $${rawRent} di ${landedTile.name}!`
        events.push({ type: 'INFO_NOTICE', playerId, tileId: landedTile.id, message })
        const baseImmState: GameState = {
          ...state,
          phase: fallbackPhase,
          logs: appendLog(state.logs, message),
        }
        return maybeTransitionToInvestmentOffer(
          baseImmState,
          playerId,
          landedTile.id,
          fallbackPhase,
          events,
        )
      }

      const investorBaseRent =
        isReturningInvestor && activeInv && activeInv.sharePercent < MAX_COMPLEX_INVESTOR_SHARE
          ? computeInvestorPartialRent(rawRent, activeInv.sharePercent)
          : rawRent
      const rent =
        player.passiveSkill === 'thick_shield'
          ? Math.max(1, Math.floor(investorBaseRent * 0.75))
          : investorBaseRent
      const partialInvHint =
        isReturningInvestor && activeInv && activeInv.sharePercent < MAX_COMPLEX_INVESTOR_SHARE
          ? ` (Diskon Investor ${activeInv.sharePercent}%: ($${rawRent} × 50%) - ${activeInv.sharePercent}% → $${investorBaseRent}; butuh 40% untuk Gratis $0)`
          : ''

      const nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn' =
        fallbackPhase === 'awaiting_roll' ? 'awaiting_roll' : 'awaiting_end_turn'

      const hasBuildings = (state.houses[landedTile.id] ?? 0) > 0
      const cannotAffordRent = player.cash < rent
      if (player.angelCards > 0 && (hasBuildings || cannotAffordRent)) {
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
              `${player.name} singgah di ${landedTile.name} (sewa $${rent}${partialInvHint} ke ${owner.name}) — punya Kartu Angel!`,
            ),
          },
          events,
        }
      }

      const hijackerId = state.hijackedProperties?.[landedTile.id]
      const hijackerPlayer = hijackerId
        ? state.players.find((p) => p.id === hijackerId && !p.bankrupt)
        : undefined
      if (hijackerPlayer && (hijackerPlayer.id === playerId || isTeammate(state, playerId, hijackerPlayer.id))) {
        const message = `🏴‍☠️ Bajak Sewa! ${player.name} bebas sewa di ${landedTile.name} karena sedang dibajak!`
        events.push({ type: 'INFO_NOTICE', playerId, tileId: landedTile.id, message })
        return maybeTransitionToInvestmentOffer(
          {
            ...state,
            phase: fallbackPhase,
            logs: appendLog(state.logs, message),
          },
          playerId,
          landedTile.id,
          fallbackPhase,
          events,
        )
      }
      const effectiveCreditor = hijackerPlayer ?? owner

      const stateForPayBase = partialInvHint
        ? {
            ...state,
            logs: appendLog(state.logs, `💼 ${player.name} kena sewa Investor <40%${partialInvHint}.`),
          }
        : state

      const stateForPayHijack = hijackerPlayer
        ? {
            ...stateForPayBase,
            logs: appendLog(
              stateForPayBase.logs,
              `🏴‍☠️ BAJAK SEWA! Sewa ${landedTile.name} ($${rent}) dialihkan dari ${owner.name} ke ${hijackerPlayer.name}!`,
            ),
          }
        : stateForPayBase

      const scapegoatRes = applyScapegoatBillShift(
        stateForPayHijack,
        player,
        rent,
        effectiveCreditor.id,
        `Sewa ${landedTile.shortName}`,
        events,
      )
      const updatedPayer =
        scapegoatRes.state.players.find((p) => p.id === player.id) ?? player
      const updatedCreditor =
        scapegoatRes.state.players.find((p) => p.id === effectiveCreditor.id) ?? effectiveCreditor
      if (scapegoatRes.remainingAmount <= 0) {
        return maybeOfferMonumentBuyout(
          { ...scapegoatRes.state, pendingRent: null, phase: nextPhaseAfter },
          player.id,
          landedTile.id,
          nextPhaseAfter,
          events,
        )
      }

      return applyRentPaymentOrDebt(
        scapegoatRes.state,
        updatedPayer,
        updatedCreditor,
        landedTile.id,
        scapegoatRes.remainingAmount,
        nextPhaseAfter,
        events,
      )
    }

    return maybeTransitionToInvestmentOffer(state, playerId, landedTile.id, fallbackPhase, events)
  }

  if (landedTile.type === 'tax') {
    const taxAmount = getEffectiveTaxAmount(landedTile.taxAmount ?? 0, player)
    if (taxAmount <= 0) {
      const freeMsg = `Diplomat Bebas Pajak: bebas ${landedTile.name} ($0)!`
      events.push({ type: 'INFO_NOTICE', playerId, tileId: landedTile.id, message: freeMsg })
      const exemptState: GameState = {
        ...state,
        phase: fallbackPhase,
        logs: appendLog(state.logs, `🧾 ${player.name}: ${freeMsg}`),
      }
      return {
        state: finalizeTurnOrBankruptAdvance(
          exemptState,
          events,
          state.currentPlayerIndex,
          state.turnNumber,
          fallbackPhase,
          state.doublesCount,
        ),
        events,
      }
    }
    const scapegoatTax = applyScapegoatBillShift(
      state,
      player,
      taxAmount,
      null,
      landedTile.name,
      events,
    )
    if (scapegoatTax.remainingAmount <= 0) {
      return {
        state: finalizeTurnOrBankruptAdvance(
          { ...scapegoatTax.state, phase: fallbackPhase },
          events,
          state.currentPlayerIndex,
          state.turnNumber,
          fallbackPhase,
          state.doublesCount,
        ),
        events,
      }
    }
    const res = applyBankDebitOrBankrupt(
      scapegoatTax.state,
      playerId,
      scapegoatTax.remainingAmount,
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
    const snifferUsed = player.packetSnifferUsesUsed ?? 0
    if (player.passiveSkill === 'packet_sniffer' && snifferUsed < MAX_PACKET_SNIFFER_USES) {
      const order = deck === 'chance' ? state.chanceOrder : state.communityChestOrder
      if (order.length >= 2) {
        const cursor = deck === 'chance' ? state.chanceCursor : state.communityChestCursor
        const pos0 = cursor > 0 && cursor < order.length ? cursor : 0
        const pos1 = (pos0 + 1) % order.length
        const idx0 = order[pos0]
        const idx1 = order[pos1]
        if (idx0 !== idx1) {
          const remaining = MAX_PACKET_SNIFFER_USES - snifferUsed
          return {
            state: {
              ...state,
              phase: 'awaiting_card_target',
              pendingCardAction: {
                kind: 'packet_sniffer',
                playerId,
                cardTitle:
                  deck === 'chance'
                    ? '🕵️ Packet Sniffer — Kartu Undian'
                    : '🕵️ Packet Sniffer — Paspor Traveling',
                nextPhaseAfter:
                  fallbackPhase === 'awaiting_roll' ? 'awaiting_roll' : 'awaiting_end_turn',
                diceTotal,
                allowDoubleRollAgain,
                cardDepth,
                sniffDeck: deck,
                sniffCardIndices: [idx0, idx1],
                sniffTileId: landedTile.id,
                sniffRevealed: false,
              },
              logs: appendLog(
                state.logs,
                `🕵️ Packet Sniffer siap! ${player.name} bisa memilih intip 2 kartu (sisa ${remaining}/${MAX_PACKET_SNIFFER_USES}) atau ambil langsung.`,
              ),
            },
            events,
          }
        }
      }
    }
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

  if (landedTile.type === 'festival_zone') {
    const nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn' =
      fallbackPhase === 'awaiting_roll' ? 'awaiting_roll' : 'awaiting_end_turn'
    const hasFestivalCandidates = getBoardTiles(state.config).some((t) => {
      if (!isOwnableTile(t)) return false
      const oid = state.owners[t.id]
      return Boolean(oid && (oid === playerId || isTeammate(state, playerId, oid)))
    })
    if (!hasFestivalCandidates) {
      const msg = 'Belum ada properti milik timmu untuk dijadikan Kota Festival.'
      events.push({ type: 'INFO_NOTICE', playerId, tileId: landedTile.id, message: msg })
      return {
        state: {
          ...state,
          phase: fallbackPhase,
          logs: appendLog(state.logs, `🎪 ${player.name}: ${msg}`),
        },
        events,
      }
    }
    return {
      state: {
        ...state,
        phase: 'awaiting_special_action',
        pendingSpecialAction: {
          kind: 'festival_zone',
          playerId,
          tileId: landedTile.id,
          nextPhaseAfter,
        },
        logs: appendLog(
          state.logs,
          `🎪 ${player.name} tiba di Zona Festival — pilih 1 properti untuk sewa 1.5×!`,
        ),
      },
      events,
    }
  }

  if (landedTile.type === 'global_auction') {
    const nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn' =
      fallbackPhase === 'awaiting_roll' ? 'awaiting_roll' : 'awaiting_end_turn'
    const hasUnowned = getBoardTiles(state.config).some(
      (t) =>
        isOwnableTile(t) &&
        !state.owners[t.id] &&
        !isTileLockedByCountryBuyFirst(t, state.owners, state.config.countryBuyFirst, state.config),
    )
    if (!hasUnowned) {
      const msg = 'Semua properti tersedia di papan sudah dimiliki pemain.'
      events.push({ type: 'INFO_NOTICE', playerId, tileId: landedTile.id, message: msg })
      return {
        state: {
          ...state,
          phase: fallbackPhase,
          logs: appendLog(state.logs, `🔨 ${player.name}: ${msg}`),
        },
        events,
      }
    }
    return {
      state: {
        ...state,
        phase: 'awaiting_special_action',
        pendingSpecialAction: {
          kind: 'global_auction',
          playerId,
          tileId: landedTile.id,
          nextPhaseAfter,
        },
        logs: appendLog(
          state.logs,
          `🔨 ${player.name} tiba di Balai Lelang Global — pilih 1 tanah kosong untuk dilelang sekarang!`,
        ),
      },
      events,
    }
  }

  if (landedTile.type === 'district_economy') {
    const nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn' =
      fallbackPhase === 'awaiting_roll' ? 'awaiting_roll' : 'awaiting_end_turn'
    return {
      state: {
        ...state,
        phase: 'awaiting_special_action',
        pendingSpecialAction: {
          kind: 'district_economy',
          playerId,
          tileId: landedTile.id,
          nextPhaseAfter,
        },
        logs: appendLog(
          state.logs,
          `🌪️ ${player.name} tiba di Zona Ekonomi Wilayah — atur Boom (+50%) atau Resesi (-50%) di 1 sisi papan!`,
        ),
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
    pushCashFlow(
      events,
      { kind: 'pot' },
      { kind: 'player', playerId: currentPlayer.id },
      jackpot,
      'Jackpot Transit Bebas',
    )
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

  const boardSize = getBoardSize(state.config)
  const targetTileId = Math.round(rawTargetTileId)
  if (
    !Number.isInteger(targetTileId) ||
    targetTileId < 0 ||
    targetTileId >= boardSize ||
    targetTileId === currentPlayer.position
  ) {
    return { state, events: [] }
  }

  const from = currentPlayer.position
  const steps = (targetTileId - from + boardSize) % boardSize
  const diceTotal = state.lastDice ? state.lastDice[0] + state.lastDice[1] : 7
  const allowDoubleRollAgain = state.doublesCount > 0
  const events: GameEvent[] = []
  const intercepted = tryInterceptForwardMoveByTrap(
    state,
    currentPlayer,
    from,
    steps,
    true,
    diceTotal,
    allowDoubleRollAgain,
    events,
    0,
  )
  if (intercepted) return intercepted

  const passedGo = targetTileId < from
  const goPayout = computeGoPayout(state.config, passedGo, targetTileId, currentPlayer)
  const targetTile = getTileById(targetTileId, state.config)

  const players = state.players.map((p) =>
    p.id === currentPlayer.id
      ? {
          ...p,
          position: targetTileId,
          laps: passedGo ? p.laps + 1 : p.laps,
          cash: p.cash + goPayout,
          ...(passedGo && p.doubleGoSalary ? { doubleGoSalary: false } : {}),
        }
      : p,
  )

  events.push({
    type: 'TOKEN_MOVED',
    playerId: currentPlayer.id,
    from,
    to: targetTileId,
    steps,
    passedGo,
  })

  let logs = appendLog(
    state.logs,
    `${currentPlayer.name} teleport dari Transit Bebas ke ${targetTile.name}!`,
  )
  if (passedGo && goPayout > 0) {
    events.push({ type: 'PASSED_GO', playerId: currentPlayer.id, amount: goPayout })
    pushCashFlow(events, { kind: 'start' }, { kind: 'player', playerId: currentPlayer.id }, goPayout, 'Gaji MULAI')
    logs = appendLog(
      logs,
      state.config.doubleGoBonus && targetTileId === 0
        ? `${currentPlayer.name} mendarat tepat di MULAI dan mendapat bonus 2x ($${goPayout})!`
        : `${currentPlayer.name} melewati MULAI dan mendapat $${goPayout}!`,
    )
  }

  const afterTollState = applyTollBridgePassCharges(
    { ...state, players, logs },
    currentPlayer.id,
    from,
    steps,
    diceTotal,
    events,
  )

  return resolveTileLanding(
    afterTollState,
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

  const tile = getTileById(tileId, state.config)
  const price = getEffectivePropertyBuyPrice(tile, currentPlayer)
  if (
    !isOwnableTile(tile) ||
    state.owners[tileId] ||
    currentPlayer.cash < price ||
    isTileLockedByCountryBuyFirst(tile, state.owners, state.config.countryBuyFirst, state.config)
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

  const tile = getTileById(tileId, state.config)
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
  const tile = getTileById(auction.tileId, state.config)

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

  const tile = getTileById(auction.tileId, state.config)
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

  const tile = getTileById(auction.tileId, state.config)
  const logs = appendLog(state.logs, `${bidder.name} mundur dari lelang ${tile.shortName}.`)

  return finalizeOrAdvanceAuction(state, { ...auction, passedPlayerIds }, [], logs)
}

function handleBuildHouse(
  state: GameState,
  currentPlayer: Player,
  tileId: number,
  useDiscount = false,
): ReducerResult {
  if (state.phase !== 'awaiting_roll' && state.phase !== 'awaiting_end_turn') {
    return { state, events: [] }
  }
  const willUseDiscount = Boolean(useDiscount && (currentPlayer.buildDiscountCards ?? 0) > 0)
  const check = canBuildHouse(state, currentPlayer.id, tileId, willUseDiscount)
  if (!check.ok) return { state, events: [] }

  const tile = getTileById(tileId, state.config)
  const tileOwnerId = state.owners[tileId] ?? currentPlayer.id
  const tileOwnerName = state.players.find((p) => p.id === tileOwnerId)?.name ?? 'rekan'
  const isHelpingTeammate = tileOwnerId !== currentPlayer.id
  const costWithoutCard = getEffectiveHouseCost(tile.houseCost ?? 100, currentPlayer, false)
  const savedAmount = willUseDiscount ? Math.max(0, costWithoutCard - check.cost) : 0
  const split = getBuildPaymentSplit(state, tileOwnerId, tile.group, check.cost)

  let nextChanceOrder = state.chanceOrder
  let nextChestOrder = state.communityChestOrder
  let nextHeldDiscounts = currentPlayer.heldBuildDiscountCards ?? []
  if (willUseDiscount) {
    const [usedEntry, ...rest] = nextHeldDiscounts
    nextHeldDiscounts = rest
    const decks = returnCardsToDeckBottom(
      state.chanceOrder,
      state.communityChestOrder,
      usedEntry ? [usedEntry] : [],
    )
    nextChanceOrder = decks.chanceOrder
    nextChestOrder = decks.communityChestOrder
  }

  const players = state.players.map((p) => {
    if (p.id === currentPlayer.id) {
      return {
        ...p,
        cash: p.cash - split.ownerCost,
        buildDiscountCards: willUseDiscount
          ? Math.max(0, (p.buildDiscountCards ?? 0) - 1)
          : p.buildDiscountCards,
        heldBuildDiscountCards: willUseDiscount ? nextHeldDiscounts : p.heldBuildDiscountCards,
      }
    }
    if (split.investor && p.id === split.investor.id && split.investorCost > 0) {
      return { ...p, cash: p.cash - split.investorCost }
    }
    return p
  })
  const houses = { ...state.houses, [tileId]: check.nextLevel }
  const label =
    tile.type === 'commercial_hub'
      ? `Mall Lv.${check.nextLevel}`
      : check.nextLevel >= 5
        ? 'Hotel'
        : `${check.nextLevel} Rumah`
  const events: GameEvent[] = []
  if (willUseDiscount && savedAmount > 0) {
    events.push({
      type: 'BUILD_DISCOUNT_USED',
      playerId: currentPlayer.id,
      tileId,
      savedAmount,
    })
  }
  events.push({
    type: 'HOUSE_BUILT',
    playerId: currentPlayer.id,
    tileId,
    level: check.nextLevel,
    cost: check.cost,
  })
  if (split.investor && split.investorCost > 0) {
    pushCashFlow(
      events,
      { kind: 'player', playerId: split.investor.id },
      { kind: 'bank' },
      split.investorCost,
      `Patungan Bangun ${tile.shortName}`,
    )
  }

  let nextComplexInvestors = state.complexInvestors ?? {}
  let dilutionLogs: string[] = []
  if (split.investorWillDilute && tile.group && split.investment) {
    const preVal = computeComplexValuation(state, tile.group)
    const shortfall = Math.round(check.cost * (split.investment.sharePercent / 100))
    const dil = applyDilutionToInvestor(
      nextComplexInvestors,
      state.players,
      tile.group,
      preVal,
      check.cost,
      shortfall,
      tileOwnerId,
      `Bangun ${label} di ${tile.shortName}`,
      events,
    )
    nextComplexInvestors = dil.complexInvestors
    dilutionLogs = dil.logs
  }

  const coPaySuffix =
    split.investor && split.investorCost > 0
      ? ` (Tim $${split.ownerCost}, Investor ${split.investor.name} $${split.investorCost})`
      : ''
  const buildActionVerb = isHelpingTeammate ? `bantu bangun` : `membangun`
  const ownerNote = isHelpingTeammate ? ` milik ${tileOwnerName}` : ''
  let logs = appendLog(
    state.logs,
    willUseDiscount
      ? `🏷️ ${currentPlayer.name} pakai Voucher Diskon 50% ${buildActionVerb} ${label} di ${tile.name}${ownerNote} ($${check.cost}, hemat $${savedAmount})${coPaySuffix}!`
      : `${currentPlayer.name} ${buildActionVerb} ${label} di ${tile.name}${ownerNote} ($${check.cost})${coPaySuffix}.`,
  )
  for (const dl of dilutionLogs) logs = appendLog(logs, dl)

  return {
    state: {
      ...state,
      players,
      houses,
      complexInvestors: nextComplexInvestors,
      chanceOrder: nextChanceOrder,
      communityChestOrder: nextChestOrder,
      logs,
    },
    events,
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

  const complexOwnerId = getComplexSingleOwner(state.owners, group, state.config) ?? currentPlayer.id
  const split = getBuildPaymentSplit(state, complexOwnerId, group, plan.totalCost)
  const players = state.players.map((p) => {
    if (p.id === currentPlayer.id) return { ...p, cash: p.cash - split.ownerCost }
    if (split.investor && p.id === split.investor.id && split.investorCost > 0) {
      return { ...p, cash: p.cash - split.investorCost }
    }
    return p
  })
  const houses = { ...state.houses }
  const events: GameEvent[] = []
  for (const tid of plan.tileIds) {
    houses[tid] = plan.nextLevel
    const tile = getTileById(tid, state.config)
    events.push({
      type: 'HOUSE_BUILT',
      playerId: currentPlayer.id,
      tileId: tid,
      level: plan.nextLevel,
      cost: tile.houseCost ?? 100,
    })
  }
  if (split.investor && split.investorCost > 0) {
    const grpLabel = group ? getColorGroupLabel(group, state.config) : 'Komplek'
    pushCashFlow(
      events,
      { kind: 'player', playerId: split.investor.id },
      { kind: 'bank' },
      split.investorCost,
      `Patungan Bangun ${grpLabel}`,
    )
  }

  let nextComplexInvestors = state.complexInvestors ?? {}
  let dilutionLogs: string[] = []
  if (split.investorWillDilute && group && split.investment) {
    const preVal = computeComplexValuation(state, group)
    const shortfall = Math.round(plan.totalCost * (split.investment.sharePercent / 100))
    const dil = applyDilutionToInvestor(
      nextComplexInvestors,
      state.players,
      group,
      preVal,
      plan.totalCost,
      shortfall,
      complexOwnerId,
      `Bangun Sekomplek ${getColorGroupLabel(group, state.config)}`,
      events,
    )
    nextComplexInvestors = dil.complexInvestors
    dilutionLogs = dil.logs
  }

  const label = plan.nextLevel >= 5 ? 'Hotel' : `${plan.nextLevel} Rumah`
  const coPaySuffix =
    split.investor && split.investorCost > 0
      ? ` (Pemilik $${split.ownerCost}, Investor ${split.investor.name} $${split.investorCost})`
      : ''
  let logs = appendLog(
    state.logs,
    `${currentPlayer.name} membangun sekomplek (${plan.tileIds.length} petak ke ${label}, $${plan.totalCost})${coPaySuffix}.`,
  )
  for (const dl of dilutionLogs) logs = appendLog(logs, dl)

  return {
    state: {
      ...state,
      players,
      houses,
      complexInvestors: nextComplexInvestors,
      logs,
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

  const tile = getTileById(tileId, state.config)
  const activeInv = tile.group ? getComplexInvestment(state, tile.group) : null
  const investorPlayer = activeInv
    ? state.players.find((p) => p.id === activeInv.investorId && !p.bankrupt)
    : undefined
  const split =
    activeInv && investorPlayer
      ? splitAmountByShare(check.refund, activeInv.sharePercent)
      : { ownerShare: check.refund, investorShare: 0 }

  const players = state.players.map((p) => {
    if (p.id === currentPlayer.id) return { ...p, cash: p.cash + split.ownerShare }
    if (investorPlayer && p.id === investorPlayer.id && split.investorShare > 0) {
      return { ...p, cash: p.cash + split.investorShare }
    }
    return p
  })
  const houses = { ...state.houses }
  if (check.nextLevel <= 0) {
    delete houses[tileId]
  } else {
    houses[tileId] = check.nextLevel
  }

  const sellEvents: GameEvent[] = [
    {
      type: 'HOUSE_SOLD',
      playerId: currentPlayer.id,
      tileId,
      level: check.nextLevel,
      refund: split.ownerShare,
    },
  ]
  if (split.ownerShare > 0) {
    pushCashFlow(
      sellEvents,
      { kind: 'bank' },
      { kind: 'player', playerId: currentPlayer.id },
      split.ownerShare,
      `Jual Bangunan (${tile.name})`,
    )
  }
  if (investorPlayer && split.investorShare > 0) {
    pushCashFlow(
      sellEvents,
      { kind: 'bank' },
      { kind: 'player', playerId: investorPlayer.id },
      split.investorShare,
      `Bagi Hasil Jual Bangunan (${tile.name})`,
    )
  }

  const logMsg =
    investorPlayer && split.investorShare > 0
      ? `${currentPlayer.name} menjual bangunan di ${tile.name} (Pemilik +$${split.ownerShare}, Investor ${investorPlayer.name} +$${split.investorShare}).`
      : `${currentPlayer.name} menjual bangunan di ${tile.name} (+$${check.refund}).`

  return {
    state: {
      ...state,
      players,
      houses,
      logs: appendLog(state.logs, logMsg),
    },
    events: sellEvents,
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

  const tile = getTileById(tileId, state.config)
  const loanSharks = state.players.filter(
    (p) =>
      !p.bankrupt &&
      p.id !== currentPlayer.id &&
      !isTeammate(state, currentPlayer.id, p.id) &&
      p.passiveSkill === 'loan_shark',
  )
  const sharkIds = new Set(loanSharks.map((p) => p.id))
  const players = state.players.map((p) => {
    if (p.id === currentPlayer.id) return { ...p, cash: p.cash + check.amount }
    if (sharkIds.has(p.id)) return { ...p, cash: p.cash + 50 }
    return p
  })
  const mortgaged = { ...state.mortgaged, [tileId]: true }

  const mortgageEvents: GameEvent[] = [
    {
      type: 'PROPERTY_MORTGAGED',
      playerId: currentPlayer.id,
      tileId,
      amount: check.amount,
    },
  ]
  pushCashFlow(mortgageEvents, { kind: 'bank' }, { kind: 'player', playerId: currentPlayer.id }, check.amount, `Gadai (${tile.name})`)
  let logs = appendLog(
    state.logs,
    `${currentPlayer.name} menggadaikan ${tile.name} (+$${check.amount}).`,
  )
  for (const shark of loanSharks) {
    mortgageEvents.push({
      type: 'CASH_ADJUSTED',
      playerId: shark.id,
      delta: 50,
      reason: 'Lintah Hipotek',
    })
    pushCashFlow(
      mortgageEvents,
      { kind: 'bank' },
      { kind: 'player', playerId: shark.id },
      50,
      `Komisi Gadai (${tile.shortName})`,
    )
    logs = appendLog(
      logs,
      `🏚️ Lintah Hipotek: ${shark.name} mendapat komisi +$50 karena ${currentPlayer.name} menggadaikan ${tile.name}!`,
    )
  }

  return {
    state: {
      ...state,
      players,
      mortgaged,
      logs,
    },
    events: mortgageEvents,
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

  const tile = getTileById(tileId, state.config)
  const loanSharks = state.players.filter(
    (p) =>
      !p.bankrupt &&
      p.id !== currentPlayer.id &&
      !isTeammate(state, currentPlayer.id, p.id) &&
      p.passiveSkill === 'loan_shark',
  )
  const sharkFee = check.loanSharkFee ?? 0
  const feePerShark =
    loanSharks.length > 0 && sharkFee > 0 ? Math.max(1, Math.floor(sharkFee / loanSharks.length)) : 0
  const sharkIds = new Set(loanSharks.map((p) => p.id))
  const players = state.players.map((p) => {
    if (p.id === currentPlayer.id) return { ...p, cash: p.cash - check.cost }
    if (feePerShark > 0 && sharkIds.has(p.id)) return { ...p, cash: p.cash + feePerShark }
    return p
  })
  const mortgaged = { ...state.mortgaged }
  delete mortgaged[tileId]

  const unmortgageEvents: GameEvent[] = [
    {
      type: 'PROPERTY_UNMORTGAGED',
      playerId: currentPlayer.id,
      tileId,
      cost: check.cost,
    },
  ]
  let logs = appendLog(
    state.logs,
    `${currentPlayer.name} menebus gadai ${tile.name} ($${check.cost}).`,
  )
  if (feePerShark > 0) {
    for (const shark of loanSharks) {
      unmortgageEvents.push({
        type: 'CASH_ADJUSTED',
        playerId: shark.id,
        delta: feePerShark,
        reason: 'Bunga Lintah Hipotek',
      })
      pushCashFlow(
        unmortgageEvents,
        { kind: 'player', playerId: currentPlayer.id },
        { kind: 'player', playerId: shark.id },
        feePerShark,
        `Bunga Tebus (${tile.shortName})`,
      )
      logs = appendLog(
        logs,
        `🏚️ Lintah Hipotek: ${shark.name} menarik bunga tebus +$${feePerShark} dari ${currentPlayer.name}!`,
      )
    }
  }

  return {
    state: {
      ...state,
      players,
      mortgaged,
      logs,
    },
    events: unmortgageEvents,
  }
}

export function isTileBlockedFromTrade(
  state: Pick<GameState, 'owners' | 'houses'> & Partial<Pick<GameState, 'config'>>,
  tileId: number,
): boolean {
  const ownerId = state.owners[tileId]
  if (!ownerId) return false
  const tile = getTileById(tileId, state.config)
  if (!tile.group) {
    return (state.houses[tileId] ?? 0) > 0
  }
  if (!ownsFullColorGroup(state.owners, ownerId, tile.group, getBoardTiles(state.config))) {
    return false
  }
  return getColorGroupTiles(tile.group, state.config).some((t) => (state.houses[t.id] ?? 0) > 0)
}

function buildValidatedTradeOffer(
  state: GameState,
  fromPlayer: Player,
  toPlayer: Player,
  terms: {
    offerCash: number
    offerTileIds: number[]
    offerJailCards: number
    offerInvestorGroups?: ColorGroup[]
    requestCash: number
    requestTileIds: number[]
    requestJailCards: number
    requestInvestorGroups?: ColorGroup[]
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
  const offerInvestorGroups = Array.from(new Set(terms.offerInvestorGroups ?? []))
  const requestInvestorGroups = Array.from(new Set(terms.requestInvestorGroups ?? []))

  if (
    offerCash + offerTileIds.length + offerJailCards + offerInvestorGroups.length === 0 &&
    requestCash + requestTileIds.length + requestJailCards + requestInvestorGroups.length === 0
  ) {
    return null
  }

  const validOfferTiles = offerTileIds.every(
    (tid) => state.owners[tid] === fromPlayer.id && !isTileBlockedFromTrade(state, tid),
  )
  const validRequestTiles = requestTileIds.every(
    (tid) => state.owners[tid] === toPlayer.id && !isTileBlockedFromTrade(state, tid),
  )
  if (!validOfferTiles || !validRequestTiles) return null
  if (
    !hasCompleteInvestedGroupsInSet(state, offerTileIds) ||
    !hasCompleteInvestedGroupsInSet(state, requestTileIds)
  ) {
    return null
  }

  const validOfferInv = offerInvestorGroups.every(
    (grp) => getComplexInvestment(state, grp)?.investorId === fromPlayer.id,
  )
  const validRequestInv = requestInvestorGroups.every(
    (grp) => getComplexInvestment(state, grp)?.investorId === toPlayer.id,
  )
  if (!validOfferInv || !validRequestInv) return null

  if (offerInvestorGroups.length > 0 || requestInvestorGroups.length > 0) {
    const simOwners = { ...state.owners }
    for (const tid of offerTileIds) simOwners[tid] = toPlayer.id
    for (const tid of requestTileIds) simOwners[tid] = fromPlayer.id
    const simRes = resolveTradeComplexInvestors(state, simOwners, [], {
      fromPlayerId: fromPlayer.id,
      toPlayerId: toPlayer.id,
      offerInvestorGroups,
      requestInvestorGroups,
    })
    const countSim = (pid: string) =>
      Object.values(simRes.complexInvestors).filter((inv) => inv && inv.investorId === pid).length
    const toReceivesNonMerged = offerInvestorGroups.some(
      (grp) => simRes.complexInvestors[grp]?.investorId === toPlayer.id,
    )
    const fromReceivesNonMerged = requestInvestorGroups.some(
      (grp) => simRes.complexInvestors[grp]?.investorId === fromPlayer.id,
    )
    if (
      (toReceivesNonMerged && countSim(toPlayer.id) > MAX_PLAYER_INVESTED_COMPLEXES) ||
      (fromReceivesNonMerged && countSim(fromPlayer.id) > MAX_PLAYER_INVESTED_COMPLEXES)
    ) {
      return null
    }
  }

  return {
    id: `trade-${tradeCounter++}`,
    fromPlayerId: fromPlayer.id,
    toPlayerId: toPlayer.id,
    offerCash,
    offerTileIds,
    offerJailCards,
    ...(offerInvestorGroups.length > 0 ? { offerInvestorGroups } : {}),
    requestCash,
    requestTileIds,
    requestJailCards,
    ...(requestInvestorGroups.length > 0 ? { requestInvestorGroups } : {}),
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

  const events: GameEvent[] = [{ type: 'TRADE_COMPLETED', trade }]
  const tradeInv = resolveTradeComplexInvestors(state, owners, events, {
    fromPlayerId: fromPlayer.id,
    toPlayerId: toPlayer.id,
    offerInvestorGroups: trade.offerInvestorGroups ?? [],
    requestInvestorGroups: trade.requestInvestorGroups ?? [],
  })
  let logs = appendLog(
    state.logs,
    `Trade berhasil disepakati antara ${fromPlayer.name} & ${toPlayer.name}!`,
  )
  for (const l of tradeInv.logs) logs = appendLog(logs, l)

  return {
    state: {
      ...state,
      players,
      owners,
      complexInvestors: tradeInv.complexInvestors,
      pendingTrade: null,
      logs,
    },
    events,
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
    (tid) => isOwnableTile(getTileById(tid, state.config)) && state.owners[tid] === debtor.id,
  )
  if (!validTiles || !hasCompleteInvestedGroupsInSet(state, offerTileIds)) return null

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

  const events: GameEvent[] = [{ type: 'AMNESTY_ACCEPTED', amnesty }]
  const amnestyInv = resolveTradeComplexInvestors(state, owners, events)

  const assetNames = amnesty.offerTileIds.map((tid) => getTileById(tid, state.config).shortName)
  if (amnesty.offerCash > 0) assetNames.push(`$${amnesty.offerCash}`)
  const summaryText = assetNames.length > 0 ? assetNames.join(', ') : '$0'
  let logs = appendLog(
    state.logs,
    `🤝 AMNESTI SEPAKAT! ${creditor.name} menganggap tagihan $${debt.amount} (${debt.reasonLabel}) milik ${debtor.name} LUNAS dengan ${summaryText}!`,
  )
  for (const l of amnestyInv.logs) logs = appendLog(logs, l)

  const afterAmnestyState: GameState = {
    ...state,
    players,
    owners,
    complexInvestors: amnestyInv.complexInvestors,
    pendingDebt: null,
    pendingAmnesty: null,
    phase: debt.nextPhaseAfter,
    logs,
  }
  if (debt.creditorId && debt.tileId !== null) {
    return maybeTransitionToInvestmentOffer(
      afterAmnestyState,
      debtor.id,
      debt.tileId,
      debt.nextPhaseAfter,
      events,
    )
  }
  return {
    state: afterAmnestyState,
    events,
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
    pushCashFlow(
      events,
      { kind: 'player', playerId: currentPlayer.id },
      { kind: state.config.freeParkingJackpot ? 'pot' : 'bank' },
      debt.amount,
      debt.reasonLabel,
    )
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
    const settledState = settleCreditorRentPayment(
      {
        ...state,
        pendingDebt: null,
        pendingAmnesty: null,
      },
      currentPlayer,
      creditor,
      debt.tileId ?? currentPlayer.position,
      debt.amount,
      debt.nextPhaseAfter,
      events,
      `${currentPlayer.name} melunasi ${debt.reasonLabel} ($${debt.amount})`,
    )
    return settledState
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
    for (const r of state.players) {
      if (!r.bankrupt && r.id !== currentPlayer.id) {
        pushCashFlow(
          events,
          { kind: 'player', playerId: currentPlayer.id },
          { kind: 'player', playerId: r.id },
          perOpp,
          debt.reasonLabel,
        )
      }
    }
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
  pushCashFlow(
    events,
    { kind: 'player', playerId: currentPlayer.id },
    { kind: state.config.freeParkingJackpot ? 'pot' : 'bank' },
    debt.amount,
    debt.reasonLabel,
  )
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

  let bankruptDividendLog: string | null = null
  if (creditor) {
    const debtTileId = debt.tileId ?? currentPlayer.position
    const debtTile = debt.tileId !== null ? getTileById(debt.tileId, state.config) : null
    const activeInv = debtTile?.group ? getComplexInvestment(state, debtTile.group) : null
    const investorPlayer =
      activeInv && activeInv.investorId !== creditor.id && activeInv.investorId !== currentPlayer.id
        ? state.players.find((p) => p.id === activeInv.investorId && !p.bankrupt)
        : undefined
    const cashSplit =
      activeInv && investorPlayer && paid > 0
        ? splitAmountByShare(paid, activeInv.sharePercent)
        : { ownerShare: paid, investorShare: 0 }

    workingPlayers = state.players.map((p) => {
      if (p.id === creditor.id) return { ...p, cash: p.cash + cashSplit.ownerShare }
      if (investorPlayer && p.id === investorPlayer.id && cashSplit.investorShare > 0) {
        return { ...p, cash: p.cash + cashSplit.investorShare }
      }
      return p
    })
    events.push({
      type: 'RENT_PAID',
      fromPlayerId: currentPlayer.id,
      toPlayerId: creditor.id,
      tileId: debtTileId,
      amount: cashSplit.ownerShare,
    })
    if (activeInv && investorPlayer && cashSplit.investorShare > 0 && debtTile?.group) {
      events.push({
        type: 'INVESTMENT_DIVIDEND_PAID',
        investorId: investorPlayer.id,
        ownerId: creditor.id,
        payerId: currentPlayer.id,
        group: debtTile.group,
        tileId: debtTileId,
        amount: cashSplit.investorShare,
      })
      pushCashFlow(
        events,
        { kind: 'player', playerId: currentPlayer.id },
        { kind: 'player', playerId: investorPlayer.id },
        cashSplit.investorShare,
        `Bagi Hasil Sisa Kas Bangkrut (${getColorGroupLabel(debtTile.group, state.config)})`,
      )
      bankruptDividendLog = `💼 Sisa kas bangkrut $${paid} dibagi: ${creditor.name} +$${cashSplit.ownerShare}, Investor ${investorPlayer.name} +$${cashSplit.investorShare} (aset properti tetap ke ${creditor.name}).`
    }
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
    if (paid > 0) {
      pushCashFlow(
        events,
        { kind: 'player', playerId: currentPlayer.id },
        { kind: state.config.freeParkingJackpot ? 'pot' : 'bank' },
        paid,
        debt.reasonLabel,
      )
    }
  }

  const teamInheritor =
    !creditor && state.config.teamMode && currentPlayer.teamId
      ? workingPlayers
          .filter(
            (p) => !p.bankrupt && p.id !== currentPlayer.id && p.teamId === currentPlayer.teamId,
          )
          .sort((a, b) => b.cash - a.cash)[0]
      : undefined
  const assetRecipientId = creditor?.id ?? teamInheritor?.id

  const settled = settleBankruptcy(
    workingPlayers,
    state.owners,
    state.houses,
    state.mortgaged,
    currentPlayer.id,
    assetRecipientId,
    state.complexInvestors ?? {},
    state.config,
  )
  const nextFestivalTileId =
    state.festivalTileId !== null &&
    state.festivalTileId !== undefined &&
    !settled.owners[state.festivalTileId]
      ? null
      : (state.festivalTileId ?? null)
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
  for (const invEv of settled.investmentEvents) events.push(invEv)
  let logs = appendLog(
    state.logs,
    `${currentPlayer.name} menyatakan BANGKRUT (tidak sanggup melunasi ${debt.reasonLabel})!`,
  )
  if (teamInheritor) {
    logs = appendLog(
      logs,
      `🤝 Harta warisan tim: aset properti & kartu ${currentPlayer.name} diwariskan ke rekan setim (${teamInheritor.name})!`,
    )
  }
  if (bankruptDividendLog) logs = appendLog(logs, bankruptDividendLog)
  for (const invLog of settled.investmentLogs) logs = appendLog(logs, invLog)

  const winResult = checkWinner(settled.players, Boolean(state.config.teamMode))
  if (winResult) {
    const winLabel =
      winResult.teamId && state.config.teamMode
        ? `${TEAM_LABELS[winResult.teamId]} (${settled.players
            .filter((p) => p.teamId === winResult.teamId)
            .map((p) => p.name)
            .join(' & ')})`
        : winResult.player.name
    events.push({
      type: 'GAME_WON',
      winnerId: winResult.player.id,
      ...(winResult.teamId ? { winnerTeamId: winResult.teamId } : {}),
    })
    logs = appendLog(logs, `${winLabel} memenangkan permainan!`)
    return {
      state: {
        ...state,
        players: settled.players,
        owners: settled.owners,
        houses: settled.houses,
        mortgaged: settled.mortgaged,
        festivalTileId: nextFestivalTileId,
        complexInvestors: settled.complexInvestors,
        chanceOrder: decksAfterBankrupt.chanceOrder,
        communityChestOrder: decksAfterBankrupt.communityChestOrder,
        freeParkingPot: nextPot,
        pendingDebt: null,
        pendingAmnesty: null,
        phase: 'game_over',
        winnerId: winResult.player.id,
        winnerTeamId: winResult.teamId,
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
        festivalTileId: nextFestivalTileId,
        complexInvestors: settled.complexInvestors,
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

function maybeOfferMonumentBuyout(
  state: GameState,
  playerId: string,
  tileId: number,
  nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn',
  events: GameEvent[],
): ReducerResult {
  const tile = getTileById(tileId, state.config)
  if (tile.type !== 'monument' || state.reverseRentCasterId) {
    return maybeTransitionToInvestmentOffer(state, playerId, tileId, nextPhaseAfter, events)
  }
  const ownerId = state.owners[tileId]
  const buyer = state.players.find((p) => p.id === playerId && !p.bankrupt)
  const owner = ownerId ? state.players.find((p) => p.id === ownerId && !p.bankrupt) : undefined
  const currentPrice = state.monumentPrices?.[tileId] ?? (tile.price ?? 200)
  const buyoutPrice = Math.round(currentPrice * 1.5)
  if (
    !buyer ||
    !owner ||
    owner.id === buyer.id ||
    isTeammate(state, buyer.id, owner.id) ||
    buyer.cash < buyoutPrice
  ) {
    return { state: { ...state, phase: nextPhaseAfter }, events }
  }
  return {
    state: {
      ...state,
      phase: 'awaiting_special_action',
      pendingSpecialAction: {
        kind: 'monument_buyout',
        playerId: buyer.id,
        tileId,
        ownerId: owner.id,
        buyoutPrice,
        nextPhaseAfter,
      },
      logs: appendLog(
        state.logs,
        `👑 ${buyer.name} berkesempatan Buyout ${tile.name} milik ${owner.name} seharga $${buyoutPrice}!`,
      ),
    },
    events,
  }
}

function settleCreditorRentPayment(
  state: GameState,
  payer: Player,
  owner: Player,
  tileId: number,
  rent: number,
  nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn',
  events: GameEvent[],
  logPrefix?: string,
): ReducerResult {
  const tile = getTileById(tileId, state.config)
  const activeInv = tile.group ? getComplexInvestment(state, tile.group) : null
  const investorPlayer =
    activeInv && activeInv.investorId !== owner.id && activeInv.investorId !== payer.id
      ? state.players.find((p) => p.id === activeInv.investorId && !p.bankrupt)
      : undefined
  const split =
    activeInv && investorPlayer
      ? splitAmountByShare(rent, activeInv.sharePercent)
      : { ownerShare: rent, investorShare: 0 }

  const skimmers = state.players.filter(
    (p) =>
      !p.bankrupt &&
      p.id !== payer.id &&
      p.id !== owner.id &&
      p.passiveSkill === 'rent_skimmer',
  )
  const skimAmount = skimmers.length > 0 ? Math.max(15, Math.min(60, Math.round(rent * 0.1))) : 0
  const skimmerIds = new Set(skimmers.map((p) => p.id))

  const players = state.players.map((p) => {
    if (p.id === payer.id) return { ...p, cash: p.cash - rent }
    if (p.id === owner.id) return { ...p, cash: p.cash + split.ownerShare }
    if (investorPlayer && p.id === investorPlayer.id && split.investorShare > 0) {
      return { ...p, cash: p.cash + split.investorShare }
      return { ...p, cash: p.cash + split.investorShare + (skimmerIds.has(p.id) ? skimAmount : 0) }
    }
    if (skimAmount > 0 && skimmerIds.has(p.id)) {
      return { ...p, cash: p.cash + skimAmount }
    }
    return p
  })

  events.push({
    type: 'RENT_PAID',
    fromPlayerId: payer.id,
    toPlayerId: owner.id,
    tileId,
    amount: split.ownerShare,
  })
  if (activeInv && investorPlayer && split.investorShare > 0 && tile.group) {
    events.push({
      type: 'INVESTMENT_DIVIDEND_PAID',
      investorId: investorPlayer.id,
      ownerId: owner.id,
      payerId: payer.id,
      group: tile.group,
      tileId,
      amount: split.investorShare,
    })
    pushCashFlow(
      events,
      { kind: 'player', playerId: payer.id },
      { kind: 'player', playerId: investorPlayer.id },
      split.investorShare,
      `Dividen Investor ${getColorGroupLabel(tile.group, state.config)}`,
    )
  }

  const baseMessage = logPrefix
    ? `${logPrefix}${investorPlayer && split.investorShare > 0 ? ` — Pemilik +$${split.ownerShare}, Investor ${investorPlayer.name} +$${split.investorShare}` : ''}.`
    : investorPlayer && split.investorShare > 0
      ? `${payer.name} membayar sewa $${rent} untuk ${tile.name} (Pemilik ${owner.name} +$${split.ownerShare}, Investor ${investorPlayer.name} +$${split.investorShare}).`
      : `${payer.name} membayar sewa $${rent} ke ${owner.name} untuk ${tile.name}.`

  let settleLogs = appendLog(state.logs, baseMessage)
  if (skimAmount > 0) {
    for (const sk of skimmers) {
      events.push({
        type: 'CASH_ADJUSTED',
        playerId: sk.id,
        delta: skimAmount,
        reason: 'Parasit Sewa',
      })
      pushCashFlow(
        events,
        { kind: 'bank' },
        { kind: 'player', playerId: sk.id },
        skimAmount,
        `Parasit Sewa (${tile.shortName})`,
      )
      settleLogs = appendLog(
        settleLogs,
        `🕵️ Parasit Sewa: ${sk.name} menyedot komisi gelap +$${skimAmount} dari pembayaran sewa ${payer.name}!`,
      )
    }
  }

  const nextState: GameState = {
    ...state,
    players,
    pendingRent: null,
    phase: nextPhaseAfter,
    logs: settleLogs,
  }

  return maybeOfferMonumentBuyout(nextState, payer.id, tileId, nextPhaseAfter, events)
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
  const tile = getTileById(tileId, state.config)
  if (player.cash >= rent) {
    return settleCreditorRentPayment(state, player, owner, tileId, rent, nextPhaseAfter, events)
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

  const tile = getTileById(pending.tileId, state.config)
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

  const afterAngelEvents: GameEvent[] = [
    {
      type: 'ANGEL_CARD_USED',
      playerId: currentPlayer.id,
      ownerId: pending.ownerId,
      tileId: pending.tileId,
      savedAmount: pending.amount,
    },
  ]
  const afterAngelState: GameState = {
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
  }
  return maybeOfferMonumentBuyout(
    afterAngelState,
    currentPlayer.id,
    pending.tileId,
    pending.nextPhaseAfter,
    afterAngelEvents,
  )
}

function handleResolveSpecialAction(
  state: GameState,
  currentPlayer: Player,
  action: Extract<GameAction, { type: 'RESOLVE_SPECIAL_ACTION' }>,
): ReducerResult {
  const pending = state.pendingSpecialAction
  if (
    state.phase !== 'awaiting_special_action' ||
    !pending ||
    pending.playerId !== currentPlayer.id
  ) {
    return { state, events: [] }
  }

  if (pending.kind === 'festival_zone') {
    const tid = action.targetTileId
    if (tid === undefined) return { state, events: [] }
    const tile = getTileById(tid, state.config)
    const ownerId = state.owners[tid]
    if (
      !isOwnableTile(tile) ||
      !ownerId ||
      (ownerId !== currentPlayer.id && !isTeammate(state, currentPlayer.id, ownerId))
    ) {
      return { state, events: [] }
    }
    return {
      state: {
        ...state,
        festivalTileId: tid,
        pendingSpecialAction: null,
        phase: pending.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `🎪 FESTIVAL KOTA! ${currentPlayer.name} menetapkan ${tile.name} sebagai Kota Festival (Sewa 1.5×)!`,
        ),
      },
      events: [{ type: 'FESTIVAL_SET', playerId: currentPlayer.id, tileId: tid }],
    }
  }

  if (pending.kind === 'global_auction') {
    const tid = action.targetTileId
    if (tid === undefined) return { state, events: [] }
    const tile = getTileById(tid, state.config)
    if (
      !isOwnableTile(tile) ||
      state.owners[tid] ||
      isTileLockedByCountryBuyFirst(tile, state.owners, state.config.countryBuyFirst, state.config)
    ) {
      return { state, events: [] }
    }
    const auction = createAuctionState(state, tid, pending.nextPhaseAfter)
    if (!auction) {
      return {
        state: { ...state, pendingSpecialAction: null, phase: pending.nextPhaseAfter },
        events: [],
      }
    }
    return {
      state: {
        ...state,
        pendingSpecialAction: null,
        phase: 'awaiting_auction',
        auction,
        logs: appendLog(
          state.logs,
          `🔨 BALAI LELANG GLOBAL! ${currentPlayer.name} membuka lelang untuk ${tile.name}!`,
        ),
      },
      events: [{ type: 'AUCTION_STARTED', tileId: tid, startingBid: AUCTION_MIN_STEP }],
    }
  }

  if (pending.kind === 'district_economy') {
    const sideIndex = action.sideIndex
    const mode = action.economyMode
    if (
      (sideIndex !== 0 && sideIndex !== 1 && sideIndex !== 2 && sideIndex !== 3) ||
      (mode !== 'boom' && mode !== 'recession')
    ) {
      return { state, events: [] }
    }
    const activeCount = Math.max(1, state.players.filter((p) => !p.bankrupt).length)
    const durationRounds = 4
    const sideLabel = `Sisi ${sideIndex + 1}`
    const modeLabel = mode === 'boom' ? 'Boom Wisata (+50% Sewa)' : 'Resesi Pasar (-50% Sewa)'
    return {
      state: {
        ...state,
        districtEconomy: {
          sideIndex,
          mode,
          casterId: currentPlayer.id,
          turnsRemaining: activeCount * durationRounds,
        },
        pendingSpecialAction: null,
        phase: pending.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `🌪️ EKONOMI WILAYAH! ${currentPlayer.name} menerapkan ${modeLabel} di ${sideLabel} selama ${durationRounds} putaran!`,
        ),
      },
      events: [
        { type: 'DISTRICT_ECONOMY_SET', playerId: currentPlayer.id, sideIndex, mode },
      ],
    }
  }

  if (pending.kind === 'airport_teleport') {
    if (getBoardSize(state.config) < 56) {
      return { state, events: [] }
    }
    const targetTileId = action.targetTileId
    if (
      targetTileId === undefined ||
      !Number.isInteger(targetTileId) ||
      targetTileId === pending.tileId
    ) {
      return { state, events: [] }
    }
    const targetTile = getTileById(targetTileId, state.config)
    if (targetTile.type !== 'railroad' || state.owners[targetTileId] !== currentPlayer.id) {
      return { state, events: [] }
    }
    const fromTile = getTileById(pending.tileId, state.config)
    const players = state.players.map((p) =>
      p.id === currentPlayer.id ? { ...p, position: targetTileId } : p,
    )
    return {
      state: {
        ...state,
        players,
        pendingSpecialAction: null,
        phase: pending.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `✈️ ${currentPlayer.name} terbang langsung dari ${fromTile.shortName} ke ${targetTile.name}!`,
        ),
      },
      events: [
        {
          type: 'TOKEN_MOVED',
          playerId: currentPlayer.id,
          from: pending.tileId,
          to: targetTileId,
          steps: 0,
          passedGo: false,
        },
        {
          type: 'AIRPORT_TELEPORTED',
          playerId: currentPlayer.id,
          fromTileId: pending.tileId,
          toTileId: targetTileId,
        },
      ],
    }
  }

  // monument_buyout
  if (!action.acceptBuyout) {
    return handleSkipSpecialAction(state, currentPlayer)
  }
  const tile = getTileById(pending.tileId, state.config)
  const prevOwnerId = state.owners[pending.tileId]
  const currentPrice = state.monumentPrices?.[pending.tileId] ?? (tile.price ?? 200)
  const buyoutPrice = pending.buyoutPrice ?? Math.round(currentPrice * 1.5)
  const prevOwner = prevOwnerId
    ? state.players.find((p) => p.id === prevOwnerId && !p.bankrupt)
    : undefined
  if (
    !prevOwner ||
    prevOwner.id === currentPlayer.id ||
    isTeammate(state, currentPlayer.id, prevOwner.id) ||
    currentPlayer.cash < buyoutPrice
  ) {
    return { state, events: [] }
  }
  const players = state.players.map((p) => {
    if (p.id === currentPlayer.id) return { ...p, cash: p.cash - buyoutPrice }
    if (p.id === prevOwner.id) return { ...p, cash: p.cash + buyoutPrice }
    return p
  })
  const owners = { ...state.owners, [pending.tileId]: currentPlayer.id }
  const events: GameEvent[] = [
    {
      type: 'MONUMENT_BOUGHT_OUT',
      buyerId: currentPlayer.id,
      previousOwnerId: prevOwner.id,
      tileId: pending.tileId,
      price: buyoutPrice,
    },
  ]
  pushCashFlow(
    events,
    { kind: 'player', playerId: currentPlayer.id },
    { kind: 'player', playerId: prevOwner.id },
    buyoutPrice,
    `Buyout ${tile.shortName}`,
  )
  return {
    state: {
      ...state,
      players,
      owners,
      monumentPrices: {
        ...(state.monumentPrices ?? {}),
        [pending.tileId]: buyoutPrice,
      },
      pendingSpecialAction: null,
      phase: pending.nextPhaseAfter,
      logs: appendLog(
        state.logs,
        `👑 BUYOUT MONUMEN! ${currentPlayer.name} membeli alih ${tile.name} dari ${prevOwner.name} seharga $${buyoutPrice}! (Harga & sewa kini menjadi $${buyoutPrice})`,
      ),
    },
    events,
  }
}

function handleSkipSpecialAction(state: GameState, currentPlayer: Player): ReducerResult {
  const pending = state.pendingSpecialAction
  if (
    state.phase !== 'awaiting_special_action' ||
    !pending ||
    pending.playerId !== currentPlayer.id
  ) {
    return { state, events: [] }
  }
  const tile = getTileById(pending.tileId, state.config)
  const skipMessage =
    pending.kind === 'airport_teleport'
      ? `✈️ ${currentPlayer.name} memilih tetap berada di ${tile.name}.`
      : `${currentPlayer.name} melewati aksi di ${tile.name}.`
  return {
    state: {
      ...state,
      pendingSpecialAction: null,
      phase: pending.nextPhaseAfter,
      logs: appendLog(state.logs, skipMessage),
    },
    events: [],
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

function tryConsumeDefenderShield(
  state: GameState,
  attacker: Player,
  defender: Player,
  cardAct: PendingCardAction,
): ReducerResult | null {
  if ((defender.takeoverShieldCards ?? 0) <= 0) return null

  const heldShields = defender.heldTakeoverShieldCards ?? []
  const [usedShield, ...restShields] = heldShields
  const decks = returnCardsToDeckBottom(
    state.chanceOrder,
    state.communityChestOrder,
    usedShield ? [usedShield] : [],
  )
  const consolation = 60
  const players = state.players.map((p) => {
    if (p.id === defender.id) {
      return {
        ...p,
        takeoverShieldCards: Math.max(0, (p.takeoverShieldCards ?? 0) - 1),
        heldTakeoverShieldCards: restShields,
      }
    }
    if (p.id === attacker.id) {
      return { ...p, cash: p.cash + consolation }
    }
    return p
  })

  return {
    state: {
      ...state,
      players,
      chanceOrder: decks.chanceOrder,
      communityChestOrder: decks.communityChestOrder,
      pendingCardAction: null,
      phase: cardAct.nextPhaseAfter,
      logs: appendLog(
        state.logs,
        `🛡️ Perisai ${defender.name} AKTIF! Membatalkan ${cardAct.cardTitle} dari ${attacker.name} (+$${consolation} kompensasi).`,
      ),
    },
    events: [
      {
        type: 'SHIELD_BLOCKED_SABOTAGE',
        defenderId: defender.id,
        attackerId: attacker.id,
        cardTitle: cardAct.cardTitle,
      },
      {
        type: 'CASH_ADJUSTED',
        playerId: attacker.id,
        delta: consolation,
        reason: `${cardAct.cardTitle} (Diblokir Perisai)`,
      },
    ],
  }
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
      isTeammate(state, currentPlayer.id, fromOwner.id) ||
      fromOwner.bankrupt ||
      (state.houses[tid] ?? 0) >= 5 ||
      isTileProtectedByInvestor(state, tid)
    ) {
      return { state, events: [] }
    }
    const blocked = tryConsumeDefenderShield(state, currentPlayer, fromOwner, cardAct)
    if (blocked) return blocked
    const tile = getTileById(tid, state.config)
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
    if (
      state.owners[sourceId] !== currentPlayer.id ||
      (state.houses[sourceId] ?? 0) >= 5 ||
      isTileProtectedByInvestor(state, sourceId)
    ) {
      return { state, events: [] }
    }
    const oppId = state.owners[targetId]
    const opp = state.players.find((p) => p.id === oppId)
    if (
      !opp ||
      opp.id === currentPlayer.id ||
      isTeammate(state, currentPlayer.id, opp.id) ||
      opp.bankrupt ||
      (state.houses[targetId] ?? 0) >= 5 ||
      isTileProtectedByInvestor(state, targetId)
    ) {
      return { state, events: [] }
    }
    const blocked = tryConsumeDefenderShield(state, currentPlayer, opp, cardAct)
    if (blocked) return blocked
    const nextOwners = {
      ...state.owners,
      [sourceId]: opp.id,
      [targetId]: currentPlayer.id,
    }
    const sourceTile = getTileById(sourceId, state.config)
    const targetTile = getTileById(targetId, state.config)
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
    if (!canFreeUpgradeTile(state, currentPlayer.id, tid, Boolean(cardAct.requireFullGroupEven))) {
      return { state, events: [] }
    }
    const tile = getTileById(tid, state.config)
    const currLevel = state.houses[tid] ?? 0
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
    if (
      !owner ||
      owner.id === currentPlayer.id ||
      isTeammate(state, currentPlayer.id, owner.id) ||
      owner.bankrupt ||
      state.mortgaged[tid]
    ) {
      return { state, events: [] }
    }
    const tile = getTileById(tid, state.config)
    const hasBuildings = tile.group
      ? getColorGroupTiles(tile.group, state.config).some((gt) => (state.houses[gt.id] ?? 0) > 0)
      : (state.houses[tid] ?? 0) > 0
    if (hasBuildings) return { state, events: [] }
    const blocked = tryConsumeDefenderShield(state, currentPlayer, owner, cardAct)
    if (blocked) return blocked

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

  if (cardAct.kind === 'demolish_house') {
    const tid = action.targetTileId
    if (tid === undefined) return { state, events: [] }
    const ownerId = state.owners[tid]
    const owner = state.players.find((p) => p.id === ownerId)
    const currLevel = state.houses[tid] ?? 0
    if (
      !owner ||
      owner.id === currentPlayer.id ||
      isTeammate(state, currentPlayer.id, owner.id) ||
      owner.bankrupt ||
      currLevel <= 0
    ) {
      return { state, events: [] }
    }
    const blocked = tryConsumeDefenderShield(state, currentPlayer, owner, cardAct)
    if (blocked) return blocked

    const tile = getTileById(tid, state.config)
    const nextLevel = Math.max(0, currLevel - 1)
    const nextHouses = { ...state.houses, [tid]: nextLevel }
    if (nextLevel === 0) delete nextHouses[tid]

    return {
      state: {
        ...state,
        houses: nextHouses,
        pendingCardAction: null,
        phase: cardAct.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `🏚️ ${cardAct.cardTitle}: ${currentPlayer.name} membongkar 1 bangunan di ${tile.name} milik ${owner.name} (sisa ${nextLevel >= 5 ? 'Hotel' : `${nextLevel} Rumah`})!`,
        ),
      },
      events: [
        {
          type: 'HOUSE_DEMOLISHED',
          playerId: currentPlayer.id,
          ownerId: owner.id,
          tileId: tid,
          remainingLevel: nextLevel,
          cardTitle: cardAct.cardTitle,
        },
      ],
    }
  }

  if (cardAct.kind === 'embargo_group') {
    const group = action.targetGroup
    if (!group) return { state, events: [] }
    const groupTiles = getColorGroupTiles(group, state.config)
    const hasOppOwner = groupTiles.some((t) => {
      const o = state.owners[t.id]
      return Boolean(o && o !== currentPlayer.id && !isTeammate(state, currentPlayer.id, o))
    })
    if (!hasOppOwner) return { state, events: [] }

    return {
      state: {
        ...state,
        embargoedGroups: { ...(state.embargoedGroups ?? {}), [group]: currentPlayer.id },
        pendingCardAction: null,
        phase: cardAct.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `🚫 ${cardAct.cardTitle}: ${currentPlayer.name} meng-embargo grup ${group.toUpperCase()} — seluruh sewanya $0 selama 1 putaran!`,
        ),
      },
      events: [
        {
          type: 'GROUP_EMBARGOED',
          playerId: currentPlayer.id,
          group,
          cardTitle: cardAct.cardTitle,
        },
      ],
    }
  }

  if (cardAct.kind === 'packet_sniffer') {
    const deck = cardAct.sniffDeck
    const indices = cardAct.sniffCardIndices
    if (!deck || !indices) return { state, events: [] }

    // Step 1: Player chooses whether to spend 1 of 10 uses to peek, or skip to save uses
    if (!cardAct.sniffRevealed) {
      if (action.choiceOption === 'sniff_skip') {
        const clearedState: GameState = { ...state, pendingCardAction: null }
        const drawn = drawCardFromDeck(clearedState, deck)
        const card = drawn.card
        if (!card) {
          const fallbackPhase = cardAct.nextPhaseAfter ?? 'awaiting_end_turn'
          return {
            state: {
              ...clearedState,
              phase: fallbackPhase,
              logs: appendLog(
                clearedState.logs,
                `🎴 ${currentPlayer.name} melewati Packet Sniffer (hemat jatah), namun tumpukan kartu kosong.`,
              ),
            },
            events: [],
          }
        }
        const pendingDrawnCard: PendingDrawnCard = {
          card,
          deck,
          cardIndex: drawn.cardIndex,
          playerId: currentPlayer.id,
          tileId: cardAct.sniffTileId ?? currentPlayer.position,
          diceTotal: cardAct.diceTotal ?? 0,
          allowDoubleRollAgain: Boolean(cardAct.allowDoubleRollAgain),
          cardDepth: cardAct.cardDepth ?? 0,
        }
        const remaining = Math.max(
          0,
          MAX_PACKET_SNIFFER_USES - (currentPlayer.packetSnifferUsesUsed ?? 0),
        )
        return {
          state: {
            ...drawn.state,
            phase: 'awaiting_card_reveal',
            lastDrawnCard: { card, playerId: currentPlayer.id },
            pendingDrawnCard,
            logs: appendLog(
              drawn.state.logs,
              `🎴 ${currentPlayer.name} skip intip (sisa ${remaining}/${MAX_PACKET_SNIFFER_USES}) dan menarik kartu: "${card.title}"!`,
            ),
          },
          events: [{ type: 'CARD_DRAWN', playerId: currentPlayer.id, card }],
        }
      }

      if (action.choiceOption === 'sniff_reveal') {
        const nextUsed = Math.min(
          MAX_PACKET_SNIFFER_USES,
          (currentPlayer.packetSnifferUsesUsed ?? 0) + 1,
        )
        const remaining = Math.max(0, MAX_PACKET_SNIFFER_USES - nextUsed)
        const nextPlayers = state.players.map((p) =>
          p.id === currentPlayer.id ? { ...p, packetSnifferUsesUsed: nextUsed } : p,
        )
        return {
          state: {
            ...state,
            players: nextPlayers,
            pendingCardAction: {
              ...cardAct,
              sniffRevealed: true,
              cardTitle:
                deck === 'chance'
                  ? '🕵️ Packet Sniffer — Pilih 1 dari 2 Kartu Undian'
                  : '🕵️ Packet Sniffer — Pilih 1 dari 2 Paspor Traveling',
            },
            logs: appendLog(
              state.logs,
              `🕵️ Packet Sniffer! ${currentPlayer.name} mengintip 2 kartu teratas (sisa ${remaining}/${MAX_PACKET_SNIFFER_USES})!`,
            ),
          },
          events: [],
        }
      }

      return { state, events: [] }
    }

    const chosenIndex =
      typeof action.targetTileId === 'number' && indices.includes(action.targetTileId)
        ? action.targetTileId
        : indices[0]
    const unchosenIndex = indices[0] === chosenIndex ? indices[1] : indices[0]
    const cards = deck === 'chance' ? CHANCE_CARDS : COMMUNITY_CHEST_CARDS
    const rawCard = cards[chosenIndex]
    if (!rawCard) return { state, events: [] }
    const card = localizeCardForBoard(rawCard, state.config)

    const order = deck === 'chance' ? state.chanceOrder : state.communityChestOrder
    const filtered = order.filter((idx) => idx !== chosenIndex && idx !== unchosenIndex)
    const nextOrder = isHoldableCard(card)
      ? [...filtered, unchosenIndex]
      : [...filtered, unchosenIndex, chosenIndex]

    const deckUpdatedState: GameState =
      deck === 'chance'
        ? { ...state, chanceOrder: nextOrder, chanceCursor: 0, pendingCardAction: null }
        : { ...state, communityChestOrder: nextOrder, communityChestCursor: 0, pendingCardAction: null }

    const pendingDrawnCard: PendingDrawnCard = {
      card,
      deck,
      cardIndex: chosenIndex,
      playerId: currentPlayer.id,
      tileId: cardAct.sniffTileId ?? currentPlayer.position,
      diceTotal: cardAct.diceTotal ?? 0,
      allowDoubleRollAgain: Boolean(cardAct.allowDoubleRollAgain),
      cardDepth: cardAct.cardDepth ?? 0,
    }
    const applied = handleApplyDrawnCard(
      {
        ...deckUpdatedState,
        phase: 'awaiting_card_reveal',
        lastDrawnCard: { card, playerId: currentPlayer.id },
        pendingDrawnCard,
        logs: appendLog(
          deckUpdatedState.logs,
          `🕵️ Packet Sniffer: ${currentPlayer.name} memilih kartu "${card.title}"!`,
        ),
      },
      currentPlayer,
    )
    return {
      state: applied.state,
      events: [{ type: 'CARD_DRAWN', playerId: currentPlayer.id, card }, ...applied.events],
    }
  }

  if (cardAct.kind === 'skill_spoof') {
    const targetPid = action.targetPlayerId
    const target = state.players.find(
      (p) => p.id === targetPid && !p.bankrupt && p.id !== currentPlayer.id,
    )
    if (!target || !target.activeSkill || target.activeSkill === 'skill_spoof') {
      return { state, events: [] }
    }
    const spoofCooldown = getActiveSkill('skill_spoof')?.cooldown ?? 5
    const clearedState: GameState = {
      ...state,
      pendingCardAction: null,
      phase: 'awaiting_roll',
      logs: appendLog(
        state.logs,
        `🎭 Spoofing Skill! ${currentPlayer.name} mengkloning ${getActiveSkill(target.activeSkill)?.name ?? 'Skill'} milik ${target.name}!`,
      ),
    }
    const executed = executeActiveSkillById(
      clearedState,
      currentPlayer,
      target.activeSkill,
      spoofCooldown,
    )
    // If cloned skill has no valid targets right now, give data ransom fallback (+$120) so Spoof never stalls
    if (executed.state === clearedState && executed.events.length === 0) {
      const fallbackCash = 120
      const players = clearedState.players.map((p) =>
        p.id === currentPlayer.id
          ? { ...p, cash: p.cash + fallbackCash, activeSkillCooldown: spoofCooldown }
          : p,
      )
      const fallbackEvents: GameEvent[] = [
        {
          type: 'CASH_ADJUSTED',
          playerId: currentPlayer.id,
          delta: fallbackCash,
          reason: 'Spoofing Skill (Data Ransom)',
        },
        {
          type: 'ACTIVE_SKILL_USED',
          playerId: currentPlayer.id,
          skillId: 'skill_spoof',
          summary: `Kloning gagal target — dapat kompensasi +$${fallbackCash}!`,
        },
      ]
      pushCashFlow(
        fallbackEvents,
        { kind: 'bank' },
        { kind: 'player', playerId: currentPlayer.id },
        fallbackCash,
        'Spoofing Skill',
      )
      return {
        state: {
          ...clearedState,
          players,
          logs: appendLog(
            clearedState.logs,
            `🎭 Spoofing Skill: target skill kloning belum tersedia — ${currentPlayer.name} menyedot data +$${fallbackCash}!`,
          ),
        },
        events: fallbackEvents,
      }
    }
    return executed
  }

  if (cardAct.kind === 'packet_split') {
    const splitDice = cardAct.splitDice
    if (!splitDice) return { state, events: [] }
    const [d1, d2] = splitDice
    const allowedSteps = new Set([d1, d2, d1 + d2])
    const chosenSteps =
      typeof action.targetRollTotal === 'number' && allowedSteps.has(action.targetRollTotal)
        ? action.targetRollTotal
        : d1 + d2
    const clearedState: GameState = {
      ...state,
      pendingCardAction: null,
      logs: appendLog(
        state.logs,
        `🎯 Packet Split: ${currentPlayer.name} memilih melangkah ${chosenSteps} petak!`,
      ),
    }
    return resolveBoardMovement(
      clearedState,
      currentPlayer.id,
      splitDice,
      chosenSteps,
      Boolean(cardAct.allowDoubleRollAgain),
      [],
    )
  }

  if (cardAct.kind === 'seize_investor') {
    const group = action.targetGroup
    if (!group) return { state, events: [] }
    const inv = getComplexInvestment(state, group)
    if (
      !inv ||
      inv.sharePercent <= 0 ||
      inv.investorId === currentPlayer.id ||
      isTeammate(state, currentPlayer.id, inv.investorId)
    ) {
      return { state, events: [] }
    }
    const prevInvestor = state.players.find((p) => p.id === inv.investorId)
    if (prevInvestor) {
      const blocked = tryConsumeDefenderShield(state, currentPlayer, prevInvestor, cardAct)
      if (blocked) return blocked
    }

    const ownerId = getComplexSingleOwner(state.owners, group, state.config)
    const isReclaimingOwnComplex =
      Boolean(ownerId) &&
      (ownerId === currentPlayer.id || isTeammate(state, currentPlayer.id, ownerId!))
    const nextInvestors = { ...(state.complexInvestors ?? {}) }
    if (isReclaimingOwnComplex) {
      delete nextInvestors[group]
    } else {
      nextInvestors[group] = {
        ...inv,
        investorId: currentPlayer.id,
        investedAtTurn: state.turnNumber,
      }
    }

    const groupLabel = getColorGroupLabel(group, state.config)
    const prevName = prevInvestor?.name ?? 'Lawan'
    const firstTileId = getColorGroupTiles(group, state.config)[0]?.id ?? currentPlayer.position
    const noticeMsg = isReclaimingOwnComplex
      ? `💼 ${cardAct.cardTitle}: ${currentPlayer.name} mengusir investor ${prevName} (${inv.sharePercent}%) dari komplek ${groupLabel} miliknya sendiri!`
      : `💼 ${cardAct.cardTitle}: ${currentPlayer.name} merebut paksa saham Investor ${inv.sharePercent}% di komplek ${groupLabel} dari ${prevName}!`

    return {
      state: {
        ...state,
        complexInvestors: nextInvestors,
        pendingCardAction: null,
        phase: cardAct.nextPhaseAfter,
        logs: appendLog(state.logs, noticeMsg),
      },
      events: [
        {
          type: 'INFO_NOTICE',
          playerId: currentPlayer.id,
          tileId: firstTileId,
          message: noticeMsg,
        },
      ],
    }
  }

  if (cardAct.kind === 'deport_opponent') {
    const targetPid = action.targetPlayerId
    if (!targetPid || targetPid === currentPlayer.id || isTeammate(state, currentPlayer.id, targetPid)) {
      return { state, events: [] }
    }
    const targetPlayer = state.players.find((p) => p.id === targetPid)
    if (!targetPlayer || targetPlayer.bankrupt || targetPlayer.inJail) {
      return { state, events: [] }
    }
    const { jailTileId } = getCornerTileIds(state.config)
    const fromTileId = targetPlayer.position
    const players = state.players.map((p) =>
      p.id === targetPlayer.id
        ? { ...p, position: jailTileId, inJail: true, jailTurns: 0 }
        : p,
    )
    const deportEvents: GameEvent[] = [
      {
        type: 'SENT_TO_JAIL',
        playerId: targetPlayer.id,
        fromTileId,
        reason: 'card',
      },
    ]
    const deportLogs = appendLog(
      state.logs,
      `🚔 ${cardAct.cardTitle}: ${currentPlayer.name} mendeportasi ${targetPlayer.name} langsung ke Penjara!`,
    )
    const hush = applyHushMoneyOnJail(state, players, targetPlayer.id, deportEvents, deportLogs)
    return {
      state: {
        ...state,
        players: hush.players,
        pendingCardAction: null,
        phase: cardAct.nextPhaseAfter,
        logs: hush.logs,
      },
      events: deportEvents,
    }
  }

  if (cardAct.kind === 'yeet_opponent') {
    const targetPid = action.targetPlayerId
    if (!targetPid || targetPid === currentPlayer.id || isTeammate(state, currentPlayer.id, targetPid)) {
      return { state, events: [] }
    }
    const targetPlayer = state.players.find((p) => p.id === targetPid)
    if (!targetPlayer || targetPlayer.bankrupt || targetPlayer.inJail) {
      return { state, events: [] }
    }
    const boardSize = getBoardSize(state.config)
    const { jailTileId, goToJailTileId } = getCornerTileIds(state.config)
    const validTiles: number[] = []
    for (let tid = 0; tid < boardSize; tid += 1) {
      if (tid === targetPlayer.position || tid === jailTileId || tid === goToJailTileId) continue
      validTiles.push(tid)
    }
    const destTileId = validTiles[Math.floor(Math.random() * validTiles.length)] ?? 0
    const destTile = getTileById(destTileId, state.config)
    const fromTileId = targetPlayer.position
    const steps = (destTileId - fromTileId + boardSize) % boardSize

    const yeetEvents: GameEvent[] = [
      {
        type: 'TOKEN_MOVED',
        playerId: targetPlayer.id,
        from: fromTileId,
        to: destTileId,
        steps,
        passedGo: false,
      },
    ]

    let nextPlayers = state.players.map((p) =>
      p.id === targetPlayer.id ? { ...p, position: destTileId } : p,
    )
    let nextLogs = appendLog(
      state.logs,
      `✈️ ${cardAct.cardTitle}: ${currentPlayer.name} melempar ${targetPlayer.name} ke ${destTile.name}!`,
    )

    // If the yeeted opponent lands on an active opponent-owned property, charge immediate rent (capped at cash)
    const ownerId = state.owners[destTileId]
    if (
      ownerId &&
      ownerId !== targetPlayer.id &&
      !isTeammate(state, targetPlayer.id, ownerId) &&
      !state.mortgaged[destTileId]
    ) {
      const rent = calculateTileRent(
        destTile,
        state.owners,
        cardAct.diceTotal ?? 7,
        state.houses,
        state.mortgaged,
        state.rentBoostByPlayer,
      )
      const paid = Math.min(targetPlayer.cash, rent)
      if (paid > 0) {
        nextPlayers = nextPlayers.map((p) => {
          if (p.id === targetPlayer.id) return { ...p, cash: p.cash - paid }
          if (p.id === ownerId) return { ...p, cash: p.cash + paid }
          return p
        })
        const ownerName = state.players.find((p) => p.id === ownerId)?.name ?? 'Pemilik'
        yeetEvents.push({
          type: 'RENT_PAID',
          fromPlayerId: targetPlayer.id,
          toPlayerId: ownerId,
          tileId: destTileId,
          amount: paid,
        })
        pushCashFlow(
          yeetEvents,
          { kind: 'player', playerId: targetPlayer.id },
          { kind: 'player', playerId: ownerId },
          paid,
          `Sewa ${destTile.shortName}`,
        )
        nextLogs = appendLog(
          nextLogs,
          `💸 ${targetPlayer.name} apes mendarat di ${destTile.name} dan langsung bayar sewa $${paid} ke ${ownerName}!`,
        )
      }
    }

    return {
      state: {
        ...state,
        players: nextPlayers,
        pendingCardAction: null,
        phase: cardAct.nextPhaseAfter,
        logs: nextLogs,
      },
      events: yeetEvents,
    }
  }

  if (cardAct.kind === 'charter_flight') {
    const rawTarget = action.targetTileId
    if (rawTarget === undefined) return { state, events: [] }
    const boardSize = getBoardSize(state.config)
    const { goToJailTileId } = getCornerTileIds(state.config)
    const targetTileId = Math.round(rawTarget)
    if (
      !Number.isInteger(targetTileId) ||
      targetTileId < 0 ||
      targetTileId >= boardSize ||
      targetTileId === goToJailTileId ||
      targetTileId === currentPlayer.position
    ) {
      return { state, events: [] }
    }

    const from = currentPlayer.position
    const steps = (targetTileId - from + boardSize) % boardSize
    const diceTotal = cardAct.diceTotal ?? (state.lastDice ? state.lastDice[0] + state.lastDice[1] : 7)
    const allowDoubleRollAgain = cardAct.allowDoubleRollAgain ?? state.doublesCount > 0
    const events: GameEvent[] = []
    const intercepted = tryInterceptForwardMoveByTrap(
      state,
      currentPlayer,
      from,
      steps,
      true,
      diceTotal,
      allowDoubleRollAgain,
      events,
      (cardAct.cardDepth ?? 0) + 1,
      { pendingCardAction: null },
    )
    if (intercepted) return intercepted

    const passedGo = targetTileId < from
    const goPayout = computeGoPayout(state.config, passedGo, targetTileId, currentPlayer)
    const targetTile = getTileById(targetTileId, state.config)

    const players = state.players.map((p) =>
      p.id === currentPlayer.id
        ? {
            ...p,
            position: targetTileId,
            laps: passedGo ? p.laps + 1 : p.laps,
            cash: p.cash + goPayout,
            ...(passedGo && p.doubleGoSalary ? { doubleGoSalary: false } : {}),
          }
        : p,
    )

    events.push({
      type: 'TOKEN_MOVED',
      playerId: currentPlayer.id,
      from,
      to: targetTileId,
      steps,
      passedGo,
    })

    let logs = appendLog(
      state.logs,
      `🛩️ ${cardAct.cardTitle}: ${currentPlayer.name} terbang ke ${targetTile.name}!`,
    )
    if (passedGo && goPayout > 0) {
      events.push({ type: 'PASSED_GO', playerId: currentPlayer.id, amount: goPayout })
      pushCashFlow(events, { kind: 'start' }, { kind: 'player', playerId: currentPlayer.id }, goPayout, 'Gaji MULAI')
      logs = appendLog(
        logs,
        state.config.doubleGoBonus && targetTileId === 0
          ? `${currentPlayer.name} mendarat tepat di MULAI dan mendapat bonus 2x ($${goPayout})!`
          : `${currentPlayer.name} melewati MULAI dan mendapat $${goPayout}!`,
      )
    }

    const baseState = applyTollBridgePassCharges(
      {
        ...state,
        players,
        pendingCardAction: null,
        logs,
      },
      currentPlayer.id,
      from,
      steps,
      diceTotal,
      events,
    )

    return resolveTileLanding(
      baseState,
      currentPlayer.id,
      targetTileId,
      diceTotal,
      allowDoubleRollAgain,
      events,
      (cardAct.cardDepth ?? 0) + 1,
    )
  }

  if (cardAct.kind === 'precision_roll') {
    const parity = action.targetRollParity
    if (parity !== 'odd' && parity !== 'even') {
      return { state, events: [] }
    }
    const parityLabel = parity === 'odd' ? 'Ganjil' : 'Genap'
    const players = state.players.map((p) =>
      p.id === currentPlayer.id
        ? { ...p, queuedRollParity: parity, queuedRollTotal: null }
        : p,
    )
    const summary = `Lemparan dadu berikutnya dikunci ke hasil ${parityLabel}!`
    return {
      state: {
        ...state,
        players,
        pendingCardAction: null,
        phase: cardAct.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `🎯 ${currentPlayer.name} mengunci Dadu Ganjil / Genap ke hasil ${parityLabel}!`,
        ),
      },
      events: [
        {
          type: 'ACTIVE_SKILL_USED',
          playerId: currentPlayer.id,
          skillId: 'precision_roll',
          summary,
        },
      ],
    }
  }

  if (cardAct.kind === 'pickpocket') {
    const targetPid = action.targetPlayerId
    const validTargets = getPickpocketTargets(
      state.players,
      currentPlayer.id,
      Boolean(state.config.teamMode),
      getBoardSize(state.config),
    )
    const match = validTargets.find((t) => t.player.id === targetPid)
    if (!match) {
      return { state, events: [] }
    }
    const targetPlayer = match.player
    const stolen = getPickpocketAmount(targetPlayer.cash)
    const players = state.players.map((p) => {
      if (p.id === targetPlayer.id) return { ...p, cash: p.cash - stolen }
      if (p.id === currentPlayer.id) return { ...p, cash: p.cash + stolen }
      return p
    })
    const summary = `Mencuri $${stolen} dari ${targetPlayer.name}!`
    return {
      state: {
        ...state,
        players,
        pendingCardAction: null,
        phase: cardAct.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `🦊 ${currentPlayer.name} mencopet $${stolen} dari ${targetPlayer.name}!`,
        ),
      },
      events: [
        {
          type: 'CASH_ADJUSTED',
          playerId: targetPlayer.id,
          delta: -stolen,
          reason: `Dicopet ${currentPlayer.name}`,
        },
        {
          type: 'CASH_ADJUSTED',
          playerId: currentPlayer.id,
          delta: stolen,
          reason: `Copet ${targetPlayer.name}`,
        },
        ...(stolen > 0
          ? [
              {
                type: 'CASH_FLOW' as const,
                from: { kind: 'player' as const, playerId: targetPlayer.id },
                to: { kind: 'player' as const, playerId: currentPlayer.id },
                amount: stolen,
                reason: 'Copet Uang',
              },
            ]
          : []),
        {
          type: 'ACTIVE_SKILL_USED',
          playerId: currentPlayer.id,
          skillId: 'pickpocket',
          summary,
        },
      ],
    }
  }

  if (cardAct.kind === 'place_trap') {
    const isNetSkill = cardAct.sourceSkillId === 'deploy_trap'
    const isPoliceSkill = cardAct.sourceSkillId === 'police_trap'
    const rawTarget = action.targetTileId
    const trapKind: HiddenTrapKind = isNetSkill
      ? 'net_snare'
      : isPoliceSkill
        ? 'jail_trap'
        : (action.trapKind ?? 'cash_bomb')
    const validKinds = new Set<HiddenTrapKind>([
      'cash_bomb',
      'teleport_owner',
      'steal_card',
      'jail_trap',
      'net_snare',
    ])
    if (rawTarget === undefined || !validKinds.has(trapKind)) {
      return { state, events: [] }
    }
    const boardSize = getBoardSize(state.config)
    const { jailTileId, goToJailTileId } = getCornerTileIds(state.config)
    const targetTileId = Math.round(rawTarget)
    if (
      !Number.isInteger(targetTileId) ||
      targetTileId < 0 ||
      targetTileId >= boardSize ||
      targetTileId === jailTileId ||
      targetTileId === goToJailTileId
    ) {
      return { state, events: [] }
    }
    const existingOwn = (state.hiddenTraps ?? []).some(
      (tr) => tr.tileId === targetTileId && tr.ownerId === currentPlayer.id,
    )
    if (existingOwn) return { state, events: [] }

    // Max 1 active net snare / police trap per owner: deploying a new one replaces their older one
    const baseTraps = isNetSkill
      ? (state.hiddenTraps ?? []).filter(
          (tr) => !(tr.ownerId === currentPlayer.id && tr.kind === 'net_snare'),
        )
      : isPoliceSkill
        ? (state.hiddenTraps ?? []).filter(
            (tr) => !(tr.ownerId === currentPlayer.id && tr.kind === 'jail_trap'),
          )
        : (state.hiddenTraps ?? [])

    const newTrap: HiddenTrap = {
      id: `trap-${trapCounter++}`,
      tileId: targetTileId,
      ownerId: currentPlayer.id,
      kind: trapKind,
    }
    const trapEvents: GameEvent[] = [
      {
        type: 'TRAP_PLACED',
        playerId: currentPlayer.id,
        tileId: targetTileId,
        kind: trapKind,
        cardTitle: cardAct.cardTitle,
      },
    ]
    if (isPoliceSkill) {
      trapEvents.push({
        type: 'ACTIVE_SKILL_USED',
        playerId: currentPlayer.id,
        skillId: 'police_trap',
        summary: 'Memasang 1 jebakan Razia Polisi tersembunyi di papan!',
      })
    }
    return {
      state: {
        ...state,
        hiddenTraps: [...baseTraps, newTrap],
        pendingCardAction: null,
        phase: cardAct.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          isNetSkill
            ? `🕸️ ${cardAct.cardTitle}: ${currentPlayer.name} memasang 1 Jaring Taktis di papan (±1 petak)!`
            : isPoliceSkill
              ? `🚓 ${cardAct.cardTitle}: ${currentPlayer.name} memasang 1 jebakan Razia Polisi tersembunyi di papan!`
              : `💣 ${cardAct.cardTitle}: ${currentPlayer.name} menanam 1 Ranjau Rahasia di papan!`,
        ),
      },
      events: trapEvents,
    }
  }

  if (cardAct.kind === 'hijack_property') {
    const rawTarget = action.targetTileId
    if (rawTarget === undefined) return { state, events: [] }
    const targetTileId = Math.round(rawTarget)
    const ownerId = state.owners[targetTileId]
    if (
      !ownerId ||
      ownerId === currentPlayer.id ||
      isTeammate(state, currentPlayer.id, ownerId) ||
      state.mortgaged[targetTileId]
    ) {
      return { state, events: [] }
    }
    const owner = state.players.find((p) => p.id === ownerId)
    if (!owner || owner.bankrupt) return { state, events: [] }
    const tile = getTileById(targetTileId, state.config)
    const summary = `Membajak sewa ${tile.name} milik ${owner.name} selama 1 putaran!`
    return {
      state: {
        ...state,
        hijackedProperties: {
          ...(state.hijackedProperties ?? {}),
          [targetTileId]: currentPlayer.id,
        },
        pendingCardAction: null,
        phase: cardAct.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `🏴‍☠️ ${cardAct.cardTitle}: ${currentPlayer.name} membajak sewa ${tile.name} milik ${owner.name} selama 1 putaran!`,
        ),
      },
      events: [
        {
          type: 'ACTIVE_SKILL_USED',
          playerId: currentPlayer.id,
          skillId: 'rent_hijack',
          summary,
        },
      ],
    }
  }

  if (cardAct.kind === 'curse_roll') {
    const targetPid = action.targetPlayerId
    if (!targetPid || targetPid === currentPlayer.id || isTeammate(state, currentPlayer.id, targetPid)) {
      return { state, events: [] }
    }
    const targetPlayer = state.players.find((p) => p.id === targetPid)
    if (!targetPlayer || targetPlayer.bankrupt || targetPlayer.cursedLowRoll) {
      return { state, events: [] }
    }
    const players = state.players.map((p) =>
      p.id === targetPlayer.id ? { ...p, cursedLowRoll: true } : p,
    )
    const summary = `Mengutuk dadu berikutnya ${targetPlayer.name} jadi kecil (2–5)!`
    return {
      state: {
        ...state,
        players,
        pendingCardAction: null,
        phase: cardAct.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `🎲 ${cardAct.cardTitle}: ${currentPlayer.name} mengutuk ${targetPlayer.name} — lemparan dadu berikutnya dipaksa 2–5!`,
        ),
      },
      events: [
        {
          type: 'ACTIVE_SKILL_USED',
          playerId: currentPlayer.id,
          skillId: 'curse_roll',
          summary,
        },
      ],
    }
  }

  if (cardAct.kind === 'risk_choice') {
    const choice = action.choiceOption ?? 'safe'
    const safeCash = cardAct.safeCash ?? 100
    const riskWinCash = cardAct.riskWinCash ?? 350
    const riskLoseCash = cardAct.riskLoseCash ?? 140
    const riskMinRoll = cardAct.riskMinRoll ?? 4

    if (choice === 'safe') {
      const players = state.players.map((p) =>
        p.id === currentPlayer.id ? { ...p, cash: p.cash + safeCash } : p,
      )
      return {
        state: {
          ...state,
          players,
          pendingCardAction: null,
          phase: cardAct.nextPhaseAfter,
          logs: appendLog(
            state.logs,
            `💼 ${cardAct.cardTitle}: ${currentPlayer.name} memilih opsi aman dan menerima $${safeCash}.`,
          ),
        },
        events: [
          {
            type: 'RISK_CARD_RESOLVED',
            playerId: currentPlayer.id,
            choiceOption: 'safe',
            delta: safeCash,
            cardTitle: cardAct.cardTitle,
          },
          {
            type: 'CASH_ADJUSTED',
            playerId: currentPlayer.id,
            delta: safeCash,
            reason: cardAct.cardTitle,
          },
          ...(safeCash > 0
            ? [
                {
                  type: 'CASH_FLOW' as const,
                  from: { kind: 'bank' as const },
                  to: { kind: 'player' as const, playerId: currentPlayer.id },
                  amount: safeCash,
                  reason: cardAct.cardTitle,
                },
              ]
            : []),
        ],
      }
    }

    const roll =
      typeof action.forcedRiskRoll === 'number' && Number.isFinite(action.forcedRiskRoll)
        ? Math.max(1, Math.min(6, Math.round(action.forcedRiskRoll)))
        : rollSingleDie()

    if (roll >= riskMinRoll) {
      const players = state.players.map((p) =>
        p.id === currentPlayer.id ? { ...p, cash: p.cash + riskWinCash } : p,
      )
      return {
        state: {
          ...state,
          players,
          pendingCardAction: null,
          phase: cardAct.nextPhaseAfter,
          logs: appendLog(
            state.logs,
            `🎲 ${cardAct.cardTitle}: ${currentPlayer.name} bertaruh & melempar ${roll}! MENANG BESAR +$${riskWinCash}!`,
          ),
        },
        events: [
          {
            type: 'RISK_CARD_RESOLVED',
            playerId: currentPlayer.id,
            choiceOption: 'risk',
            roll,
            delta: riskWinCash,
            cardTitle: cardAct.cardTitle,
          },
          {
            type: 'CASH_ADJUSTED',
            playerId: currentPlayer.id,
            delta: riskWinCash,
            reason: `${cardAct.cardTitle} (Dadu ${roll})`,
          },
          ...(riskWinCash > 0
            ? [
                {
                  type: 'CASH_FLOW' as const,
                  from: { kind: 'bank' as const },
                  to: { kind: 'player' as const, playerId: currentPlayer.id },
                  amount: riskWinCash,
                  reason: cardAct.cardTitle,
                },
              ]
            : []),
        ],
      }
    }

    const events: GameEvent[] = [
      {
        type: 'RISK_CARD_RESOLVED',
        playerId: currentPlayer.id,
        choiceOption: 'risk',
        roll,
        delta: -riskLoseCash,
        cardTitle: cardAct.cardTitle,
      },
    ]
    const cleanState: GameState = { ...state, pendingCardAction: null }
    const debitRes = applyBankDebitOrBankrupt(
      cleanState,
      currentPlayer.id,
      riskLoseCash,
      `${cardAct.cardTitle} (Dadu ${roll})`,
      null,
      cardAct.nextPhaseAfter,
      events,
    )
    const finalState = finalizeTurnOrBankruptAdvance(
      {
        ...debitRes.state,
        logs: appendLog(
          debitRes.state.logs,
          `🎲 ${cardAct.cardTitle}: ${currentPlayer.name} melempar ${roll} — gagal & rugi $${riskLoseCash}!`,
        ),
      },
      events,
      state.currentPlayerIndex,
      state.turnNumber,
      debitRes.state.phase,
      state.doublesCount,
    )
    return { state: finalState, events }
  }

  if (cardAct.kind === 'swap_position') {
    const targetPid = action.targetPlayerId
    if (!targetPid || targetPid === currentPlayer.id || isTeammate(state, currentPlayer.id, targetPid)) {
      return { state, events: [] }
    }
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
    const swapEvents: GameEvent[] = [
      {
        type: 'POSITIONS_SWAPPED',
        playerId: currentPlayer.id,
        targetPlayerId: targetPlayer.id,
        playerTileId: myOldPos,
        targetTileId: oppOldPos,
      },
    ]
    if (cardAct.sourceSkillId === 'body_swap') {
      swapEvents.push({
        type: 'ACTIVE_SKILL_USED',
        playerId: currentPlayer.id,
        skillId: 'body_swap',
        summary: `Bertukar posisi papan dengan ${targetPlayer.name}!`,
      })
    }
    return {
      state: {
        ...state,
        players,
        pendingCardAction: null,
        phase: cardAct.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `🔄 ${currentPlayer.name} bertukar posisi papan dengan ${targetPlayer.name}!`,
        ),
      },
      events: swapEvents,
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

  if (effect.kind === 'coding_bounty') {
    if (!baseState.config.codingEnabled) {
      const fallbackBonus = 100
      const players = baseState.players.map((p) =>
        p.id === playerId ? { ...p, cash: p.cash + fallbackBonus } : p,
      )
      events.push({
        type: 'CASH_ADJUSTED',
        playerId,
        delta: fallbackBonus,
        reason: 'Bonus Proyek Sampingan',
      })
      pushCashFlow(events, { kind: 'bank' }, { kind: 'player', playerId }, fallbackBonus, 'Bonus Proyek')
      return {
        state: {
          ...baseState,
          players,
          phase: fallbackPhase,
          logs: appendLog(
            baseState.logs,
            `💼 ${player.name} menerima bonus proyek sampingan +$${fallbackBonus}!`,
          ),
        },
        events,
      }
    }
    const usedPatterns = baseState.usedCodingPatterns ?? []
    const challenge = generateDynamicCodingChallenge(usedPatterns)
    const now = Date.now()
    const nextUsed = usedPatterns.includes(challenge.patternId)
      ? [challenge.patternId]
      : [...usedPatterns, challenge.patternId]
    const pendingCodingChallenge: PendingCodingChallenge = {
      id: `bounty-${baseState.turnNumber}-${playerId}-${now.toString(36)}`,
      kind: 'bounty_card',
      playerId,
      challenge,
      startedAt: now,
      deadlineAt: now + CODING_CHALLENGE_DURATION_MS,
      nextPhaseAfter: fallbackPhase === 'awaiting_roll' ? 'awaiting_roll' : 'awaiting_end_turn',
      rewardCash: effect.rewardCash,
      speedBonusCash: effect.speedBonusCash,
    }
    return {
      state: {
        ...baseState,
        pendingCodingChallenge,
        usedCodingPatterns: nextUsed,
        logs: appendLog(
          baseState.logs,
          `💻 ${player.name} mendapat ${card.title} — selesaikan tantangan ngoding dalam 20 detik!`,
        ),
      },
      events,
    }
  }

  if (effect.kind === 'cash') {
    if (effect.delta >= 0) {
      const players = baseState.players.map((p) =>
        p.id === playerId ? { ...p, cash: p.cash + effect.delta } : p,
      )
      events.push({ type: 'CASH_ADJUSTED', playerId, delta: effect.delta, reason: card.title })
      pushCashFlow(events, { kind: 'bank' }, { kind: 'player', playerId }, effect.delta, card.title)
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
      if (gift > 0) {
        pushCashFlow(
          events,
          { kind: 'player', playerId: p.id },
          { kind: 'player', playerId },
          gift,
          card.title,
        )
      }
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
    let nonInvestedDue = 0
    const investedGroupDue = new Map<ColorGroup, number>()

    for (const [tidStr, owner] of Object.entries(baseState.owners)) {
      if (owner !== playerId) continue
      const tid = Number(tidStr)
      const lvl = baseState.houses[tid] ?? 0
      if (lvl <= 0) continue
      const tile = getTileById(tid, baseState.config)
      let tileDue = 0
      if (lvl >= 5) {
        hotelCount += 1
        tileDue = effect.hotelCost
      } else {
        houseCount += lvl
        tileDue = lvl * effect.houseCost
      }
      if (tile.group && getComplexInvestment(baseState, tile.group)) {
        investedGroupDue.set(tile.group, (investedGroupDue.get(tile.group) ?? 0) + tileDue)
      } else {
        nonInvestedDue += tileDue
      }
    }

    const totalDue =
      nonInvestedDue +
      Array.from(investedGroupDue.values()).reduce((sum, amt) => sum + amt, 0)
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

    let workingState = baseState
    let ownerDue = nonInvestedDue
    let workingPot = workingState.freeParkingPot
    let workingPlayers = workingState.players
    let workingComplexInvestors = workingState.complexInvestors ?? {}
    const extraLogs: string[] = []

    for (const [grp, grpCost] of investedGroupDue.entries()) {
      const inv = getComplexInvestment(workingState, grp)
      if (!inv || inv.investorId === playerId) {
        ownerDue += grpCost
        continue
      }
      const investorPlayer = workingPlayers.find((p) => p.id === inv.investorId && !p.bankrupt)
      const investorPart = Math.round(grpCost * (inv.sharePercent / 100))
      if (investorPlayer && investorPlayer.cash >= investorPart) {
        ownerDue += grpCost - investorPart
        if (investorPart > 0) {
          workingPlayers = workingPlayers.map((p) =>
            p.id === investorPlayer.id ? { ...p, cash: p.cash - investorPart } : p,
          )
          if (workingState.config.freeParkingJackpot) {
            workingPot += investorPart
          }
          events.push({
            type: 'CASH_ADJUSTED',
            playerId: investorPlayer.id,
            delta: -investorPart,
            reason: `Patungan ${card.title} (${getColorGroupLabel(grp, workingState.config)})`,
          })
          pushCashFlow(
            events,
            { kind: 'player', playerId: investorPlayer.id },
            { kind: workingState.config.freeParkingJackpot ? 'pot' : 'bank' },
            investorPart,
            `Patungan ${card.title}`,
          )
          extraLogs.push(
            `💼 Investor ${investorPlayer.name} ikut menanggung $${investorPart} biaya ${card.title} di ${COLOR_GROUP_LABELS[grp]}.`,
          )
        }
      } else {
        ownerDue += grpCost
        if (investorPart > 0) {
          const dil = applyDilutionToInvestor(
            workingComplexInvestors,
            workingPlayers,
            grp,
            computeComplexValuation(workingState, grp),
            investorPart,
            investorPart,
            playerId,
            card.title,
            events,
          )
          workingComplexInvestors = dil.complexInvestors
          extraLogs.push(...dil.logs)
        }
      }
    }

    let nextLogs = workingState.logs
    for (const l of extraLogs) nextLogs = appendLog(nextLogs, l)
    workingState = {
      ...workingState,
      players: workingPlayers,
      freeParkingPot: workingPot,
      complexInvestors: workingComplexInvestors,
      logs: nextLogs,
    }

    const debitRes = applyBankDebitOrBankrupt(
      workingState,
      playerId,
      ownerDue,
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

  if (effect.kind === 'build_discount_card') {
    const players = baseState.players.map((p) =>
      p.id === playerId
        ? {
            ...p,
            buildDiscountCards: (p.buildDiscountCards ?? 0) + 1,
            heldBuildDiscountCards: [...(p.heldBuildDiscountCards ?? []), { deck, cardIndex }],
          }
        : p,
    )
    return {
      state: {
        ...baseState,
        players,
        phase: fallbackPhase,
        logs: appendLog(
          baseState.logs,
          `🏷️ ${player.name} menyimpan 1 Voucher Diskon Bangun 50%!`,
        ),
      },
      events,
    }
  }

  if (effect.kind === 'takeover_shield_card') {
    const players = baseState.players.map((p) =>
      p.id === playerId
        ? {
            ...p,
            takeoverShieldCards: (p.takeoverShieldCards ?? 0) + 1,
            heldTakeoverShieldCards: [...(p.heldTakeoverShieldCards ?? []), { deck, cardIndex }],
          }
        : p,
    )
    return {
      state: {
        ...baseState,
        players,
        phase: fallbackPhase,
        logs: appendLog(
          baseState.logs,
          `🛡️ ${player.name} menyimpan 1 Perisai Anti-Takeover!`,
        ),
      },
      events,
    }
  }

  if (effect.kind === 'reverse_rent') {
    events.push({
      type: 'REVERSE_RENT_ACTIVATED',
      playerId,
      cardTitle: card.title,
    })
    return {
      state: {
        ...baseState,
        reverseRentCasterId: playerId,
        phase: fallbackPhase,
        logs: appendLog(
          baseState.logs,
          `🔁 ${card.title}: ${player.name} mengaktifkan SEWA TERBALIK selama 1 putaran penuh — pemilik properti wajib membayar sewa ke tamu!`,
        ),
      },
      events,
    }
  }

  if (effect.kind === 'extra_turn') {
    events.push({ type: 'EXTRA_TURN_GRANTED', playerId, cardTitle: card.title })
    if (!allowDoubleRollAgain) {
      return {
        state: {
          ...baseState,
          phase: 'awaiting_roll',
          doublesCount: 0,
          logs: appendLog(
            baseState.logs,
            `⚡ ${card.title}: ${player.name} langsung mendapat 1× lemparan dadu ekstra!`,
          ),
        },
        events,
      }
    }
    return {
      state: {
        ...baseState,
        bonusRolls: (baseState.bonusRolls ?? 0) + 1,
        phase: fallbackPhase,
        logs: appendLog(
          baseState.logs,
          `⚡ ${card.title}: ${player.name} menyimpan +1 Giliran Ekstra setelah selesai!`,
        ),
      },
      events,
    }
  }

  if (effect.kind === 'summon_all') {
    let totalFee = 0
    let movedCount = 0
    const playersAfterPull = baseState.players.map((p) => {
      if (p.bankrupt || p.id === playerId || p.inJail) return p
      const fee = Math.min(p.cash, effect.feePerPlayer)
      totalFee += fee
      if (fee > 0) {
        pushCashFlow(
          events,
          { kind: 'player', playerId: p.id },
          { kind: 'player', playerId },
          fee,
          card.title,
        )
      }
      if (p.position !== tileId) {
        movedCount += 1
        const boardSize = getBoardSize(baseState.config)
        const steps = (tileId - p.position + boardSize) % boardSize
        events.push({
          type: 'TOKEN_MOVED',
          playerId: p.id,
          from: p.position,
          to: tileId,
          steps,
          passedGo: false,
        })
      }
      return { ...p, position: tileId, cash: p.cash - fee }
    })
    const players = playersAfterPull.map((p) =>
      p.id === playerId ? { ...p, cash: p.cash + totalFee } : p,
    )
    if (totalFee > 0) {
      events.push({
        type: 'CASH_ADJUSTED',
        playerId,
        delta: totalFee,
        reason: card.title,
      })
    }
    events.push({
      type: 'SUMMON_ALL_TRIGGERED',
      playerId,
      tileId,
      movedCount,
      totalFee,
      cardTitle: card.title,
    })
    const tile = getTileById(tileId, baseState.config)
    return {
      state: {
        ...baseState,
        players,
        phase: fallbackPhase,
        logs: appendLog(
          baseState.logs,
          `🧲 ${card.title}: Semua lawan terseret ke ${tile.name}! ${player.name} memungut total $${totalFee}.`,
        ),
      },
      events,
    }
  }

  if (effect.kind === 'shuffle_positions') {
    const mobile = baseState.players.filter((p) => !p.bankrupt && !p.inJail)
    if (mobile.length < 2) {
      const bonus = 100
      const players = baseState.players.map((p) =>
        p.id === playerId ? { ...p, cash: p.cash + bonus } : p,
      )
      events.push({ type: 'CASH_ADJUSTED', playerId, delta: bonus, reason: `${card.title} (Kompensasi)` })
      pushCashFlow(events, { kind: 'bank' }, { kind: 'player', playerId }, bonus, card.title)
      return {
        state: {
          ...baseState,
          players,
          phase: fallbackPhase,
          logs: appendLog(baseState.logs, `🎰 ${card.title}: kurang pemain aktif — ${player.name} terima $${bonus}!`),
        },
        events,
      }
    }
    const origPos = mobile.map((p) => p.position)
    const rotated = [...origPos.slice(1), origPos[0]]
    // Extra random swap when 3+ mobile players so it feels truly shuffled
    if (rotated.length >= 3) {
      const idx = 1 + Math.floor(Math.random() * (rotated.length - 1))
      const tmp = rotated[0]
      rotated[0] = rotated[idx]
      rotated[idx] = tmp
    }
    const newPosById = new Map<string, number>()
    const boardSize = getBoardSize(baseState.config)
    mobile.forEach((p, idx) => {
      const dest = rotated[idx]
      newPosById.set(p.id, dest)
      if (dest !== p.position) {
        events.push({
          type: 'TOKEN_MOVED',
          playerId: p.id,
          from: p.position,
          to: dest,
          steps: (dest - p.position + boardSize) % boardSize,
          passedGo: false,
        })
      }
    })
    const players = baseState.players.map((p) =>
      newPosById.has(p.id) ? { ...p, position: newPosById.get(p.id)! } : p,
    )
    return {
      state: {
        ...baseState,
        players,
        phase: fallbackPhase,
        logs: appendLog(
          baseState.logs,
          `🎰 ${card.title}: posisi ${mobile.length} pemain aktif diacak bertukar petak di seluruh papan!`,
        ),
      },
      events,
    }
  }

  if (effect.kind === 'reverse_dice_walk') {
    const d1 = 1 + Math.floor(Math.random() * 6)
    const d2 = 1 + Math.floor(Math.random() * 6)
    const backSteps = d1 + d2
    const boardSize = getBoardSize(baseState.config)
    const targetTileId = ((tileId - backSteps) % boardSize + boardSize) % boardSize
    const targetTile = getTileById(targetTileId, baseState.config)
    const players = baseState.players.map((p) =>
      p.id === playerId ? { ...p, position: targetTileId } : p,
    )
    events.push({
      type: 'TOKEN_MOVED',
      playerId,
      from: tileId,
      to: targetTileId,
      steps: -backSteps,
      passedGo: false,
    })
    const nextLogs = appendLog(
      baseState.logs,
      `🧭 ${card.title}: dadu keluar ${d1}+${d2}=${backSteps} — ${player.name} jalan MUNDUR ke ${targetTile.name}!`,
    )
    return resolveTileLanding(
      { ...baseState, players, logs: nextLogs },
      playerId,
      targetTileId,
      backSteps,
      allowDoubleRollAgain,
      events,
      cardDepth + 1,
    )
  }

  if (effect.kind === 'typhoon_downgrade') {
    const builtByPlayer = new Map<string, number[]>()
    for (const [tidStr, owner] of Object.entries(baseState.owners)) {
      const tid = Number(tidStr)
      if ((baseState.houses[tid] ?? 0) > 0) {
        const list = builtByPlayer.get(owner) ?? []
        list.push(tid)
        builtByPlayer.set(owner, list)
      }
    }
    let victimId: string | null = null
    let maxTotal = 0
    for (const [owner, tids] of builtByPlayer.entries()) {
      const total = tids.reduce((sum, tid) => sum + (baseState.houses[tid] ?? 0), 0)
      const prefer = owner !== playerId ? 0.5 : 0
      if (total + prefer > maxTotal) {
        maxTotal = total + prefer
        victimId = owner
      }
    }
    if (!victimId) {
      const bonus = 100
      const players = baseState.players.map((p) =>
        p.id === playerId ? { ...p, cash: p.cash + bonus } : p,
      )
      events.push({ type: 'CASH_ADJUSTED', playerId, delta: bonus, reason: `${card.title} (Papan Aman)` })
      pushCashFlow(events, { kind: 'bank' }, { kind: 'player', playerId }, bonus, card.title)
      return {
        state: {
          ...baseState,
          players,
          phase: fallbackPhase,
          logs: appendLog(
            baseState.logs,
            `🌪️ ${card.title}: belum ada bangunan di papan — ${player.name} terima dana siaga $${bonus}!`,
          ),
        },
        events,
      }
    }
    const victimTiles = builtByPlayer.get(victimId) ?? []
    const hitTileId = [...victimTiles].sort((a, b) => (baseState.houses[b] ?? 0) - (baseState.houses[a] ?? 0))[0]
    const prevHouses = baseState.houses[hitTileId] ?? 1
    const nextHouses = Math.max(0, prevHouses - 1)
    const hitTile = getTileById(hitTileId, baseState.config)
    const victimName = baseState.players.find((p) => p.id === victimId)?.name ?? 'Pemain'
    const houses = { ...baseState.houses, [hitTileId]: nextHouses }
    events.push({
      type: 'HOUSE_BUILT',
      playerId: victimId,
      tileId: hitTileId,
      level: nextHouses,
      cost: 0,
    })
    return {
      state: {
        ...baseState,
        houses,
        phase: fallbackPhase,
        logs: appendLog(
          baseState.logs,
          `🌪️ ${card.title}: Badai menghantam ${hitTile.name} milik ${victimName} — bangunan turun -1 level!`,
        ),
      },
      events,
    }
  }

  if (effect.kind === 'rent_mirror') {
    let maxRent = 0
    for (const tidStr of Object.keys(baseState.owners)) {
      const tid = Number(tidStr)
      if (baseState.mortgaged[tid]) continue
      const r = calculateTileRent(
        getTileById(tid, baseState.config),
        baseState.owners,
        diceTotal,
        baseState.houses,
        baseState.mortgaged,
        baseState.rentBoostByPlayer,
      )
      if (r > maxRent) maxRent = r
    }
    const bonus =
      maxRent > 0
        ? Math.min(effect.maxAmount, Math.max(effect.fallbackCash, Math.round((maxRent * effect.percent) / 100 / 5) * 5))
        : effect.fallbackCash
    const players = baseState.players.map((p) =>
      p.id === playerId ? { ...p, cash: p.cash + bonus } : p,
    )
    events.push({ type: 'CASH_ADJUSTED', playerId, delta: bonus, reason: card.title })
    pushCashFlow(events, { kind: 'bank' }, { kind: 'player', playerId }, bonus, card.title)
    return {
      state: {
        ...baseState,
        players,
        phase: fallbackPhase,
        logs: appendLog(
          baseState.logs,
          `🪞 ${card.title}: sewa tertinggi papan $${maxRent} — ${player.name} menerima bonus $${bonus}!`,
        ),
      },
      events,
    }
  }

  if (effect.kind === 'transfer_mistake') {
    const active = baseState.players.filter((p) => !p.bankrupt)
    const sorted = [...active].sort((a, b) => b.cash - a.cash)
    const richest = sorted[0]
    const poorest = sorted[sorted.length - 1]
    let transferAmt = 0
    let players = baseState.players
    if (richest && poorest && richest.id !== poorest.id && richest.cash > poorest.cash) {
      const diff = richest.cash - poorest.cash
      transferAmt = Math.min(richest.cash, Math.max(effect.minAmount, Math.round((diff * effect.percent) / 100 / 5) * 5))
      players = players.map((p) => {
        if (p.id === richest.id) return { ...p, cash: p.cash - transferAmt }
        if (p.id === poorest.id) return { ...p, cash: p.cash + transferAmt }
        return p
      })
      pushCashFlow(
        events,
        { kind: 'player', playerId: richest.id },
        { kind: 'player', playerId: poorest.id },
        transferAmt,
        card.title,
      )
    }
    players = players.map((p) =>
      p.id === playerId ? { ...p, cash: p.cash + effect.finderBonus } : p,
    )
    events.push({ type: 'CASH_ADJUSTED', playerId, delta: effect.finderBonus, reason: `${card.title} (Komisi)` })
    pushCashFlow(events, { kind: 'bank' }, { kind: 'player', playerId }, effect.finderBonus, card.title)
    return {
      state: {
        ...baseState,
        players,
        phase: fallbackPhase,
        logs: appendLog(
          baseState.logs,
          transferAmt > 0
            ? `💸 ${card.title}: $${transferAmt} nyasar dari ${richest.name} ke ${poorest.name}! ${player.name} dapat komisi $${effect.finderBonus}!`
            : `💸 ${card.title}: ${player.name} menerima komisi $${effect.finderBonus}!`,
        ),
      },
      events,
    }
  }

  if (effect.kind === 'steal_saved_card') {
    const candidates = baseState.players.filter(
      (p) =>
        !p.bankrupt &&
        p.id !== playerId &&
        !isTeammate(baseState, playerId, p.id) &&
        (p.angelCards > 0 || p.takeoverShieldCards > 0 || p.buildDiscountCards > 0 || p.jailCards > 0),
    )
    if (candidates.length === 0) {
      const players = baseState.players.map((p) =>
        p.id === playerId ? { ...p, cash: p.cash + effect.fallbackCash } : p,
      )
      events.push({ type: 'CASH_ADJUSTED', playerId, delta: effect.fallbackCash, reason: card.title })
      pushCashFlow(events, { kind: 'bank' }, { kind: 'player', playerId }, effect.fallbackCash, card.title)
      return {
        state: {
          ...baseState,
          players,
          phase: fallbackPhase,
          logs: appendLog(
            baseState.logs,
            `🧳 ${card.title}: belum ada lawan pegang kartu simpanan — ${player.name} dapat kompensasi $${effect.fallbackCash}!`,
          ),
        },
        events,
      }
    }
    const victim = [...candidates].sort(
      (a, b) =>
        b.angelCards + b.takeoverShieldCards + b.buildDiscountCards + b.jailCards -
        (a.angelCards + a.takeoverShieldCards + a.buildDiscountCards + a.jailCards),
    )[0]
    let stolenLabel = 'Kartu Simpanan'
    const players = baseState.players.map((p) => {
      if (victim.angelCards > 0) {
        stolenLabel = 'Kartu Angel Pelindung'
        if (p.id === victim.id) {
          return { ...p, angelCards: p.angelCards - 1, heldAngelCards: (p.heldAngelCards ?? []).slice(1) }
        }
        if (p.id === playerId) {
          const moved = (victim.heldAngelCards ?? [])[0]
          return {
            ...p,
            angelCards: p.angelCards + 1,
            heldAngelCards: moved ? [...(p.heldAngelCards ?? []), moved] : p.heldAngelCards,
          }
        }
      } else if (victim.takeoverShieldCards > 0) {
        stolenLabel = 'Perisai Anti-Takeover'
        if (p.id === victim.id) {
          return {
            ...p,
            takeoverShieldCards: p.takeoverShieldCards - 1,
            heldTakeoverShieldCards: (p.heldTakeoverShieldCards ?? []).slice(1),
          }
        }
        if (p.id === playerId) {
          const moved = (victim.heldTakeoverShieldCards ?? [])[0]
          return {
            ...p,
            takeoverShieldCards: p.takeoverShieldCards + 1,
            heldTakeoverShieldCards: moved ? [...(p.heldTakeoverShieldCards ?? []), moved] : p.heldTakeoverShieldCards,
          }
        }
      } else if (victim.buildDiscountCards > 0) {
        stolenLabel = 'Voucher Diskon Bangun 50%'
        if (p.id === victim.id) {
          return {
            ...p,
            buildDiscountCards: p.buildDiscountCards - 1,
            heldBuildDiscountCards: (p.heldBuildDiscountCards ?? []).slice(1),
          }
        }
        if (p.id === playerId) {
          const moved = (victim.heldBuildDiscountCards ?? [])[0]
          return {
            ...p,
            buildDiscountCards: p.buildDiscountCards + 1,
            heldBuildDiscountCards: moved ? [...(p.heldBuildDiscountCards ?? []), moved] : p.heldBuildDiscountCards,
          }
        }
      } else if (victim.jailCards > 0) {
        stolenLabel = 'Kartu Bebas Penjara'
        if (p.id === victim.id) {
          return { ...p, jailCards: p.jailCards - 1, heldJailCards: (p.heldJailCards ?? []).slice(1) }
        }
        if (p.id === playerId) {
          const moved = (victim.heldJailCards ?? [])[0]
          return {
            ...p,
            jailCards: p.jailCards + 1,
            heldJailCards: moved ? [...(p.heldJailCards ?? []), moved] : p.heldJailCards,
          }
        }
      }
      return p
    })
    return {
      state: {
        ...baseState,
        players,
        phase: fallbackPhase,
        logs: appendLog(
          baseState.logs,
          `🧳 ${card.title}: ${player.name} mencuri ${stolenLabel} dari koper milik ${victim.name}!`,
        ),
      },
      events,
    }
  }

  if (effect.kind === 'fly_best_unowned') {
    const unowned = getBoardTiles(baseState.config).filter(
      (t) => isOwnableTile(t) && !baseState.owners[t.id],
    )
    if (unowned.length === 0) {
      const players = baseState.players.map((p) =>
        p.id === playerId ? { ...p, cash: p.cash + effect.fallbackCash } : p,
      )
      events.push({ type: 'CASH_ADJUSTED', playerId, delta: effect.fallbackCash, reason: card.title })
      pushCashFlow(events, { kind: 'bank' }, { kind: 'player', playerId }, effect.fallbackCash, card.title)
      return {
        state: {
          ...baseState,
          players,
          phase: fallbackPhase,
          logs: appendLog(
            baseState.logs,
            `🌍 ${card.title}: semua properti sudah laku — ${player.name} dapat bonus turis $${effect.fallbackCash}!`,
          ),
        },
        events,
      }
    }
    const best = [...unowned].sort((a, b) => (b.price ?? 0) - (a.price ?? 0))[0]
    const boardSize = getBoardSize(baseState.config)
    const steps = (best.id - tileId + boardSize) % boardSize
    const passedGo = best.id < tileId
    const goPayout = computeGoPayout(baseState.config, passedGo, best.id, player)
    const players = baseState.players.map((p) =>
      p.id === playerId
        ? {
            ...p,
            position: best.id,
            laps: passedGo ? p.laps + 1 : p.laps,
            cash: p.cash + goPayout,
            ...(passedGo && p.doubleGoSalary ? { doubleGoSalary: false } : {}),
          }
        : p,
    )
    events.push({
      type: 'TOKEN_MOVED',
      playerId,
      from: tileId,
      to: best.id,
      steps,
      passedGo,
    })
    let nextLogs = appendLog(
      baseState.logs,
      `🌍 ${card.title}: ${player.name} terbang langsung ke properti kosong termahal (${best.name})!`,
    )
    if (passedGo && goPayout > 0) {
      events.push({ type: 'PASSED_GO', playerId, amount: goPayout })
      pushCashFlow(events, { kind: 'start' }, { kind: 'player', playerId }, goPayout, 'Gaji MULAI')
      nextLogs = appendLog(nextLogs, `${player.name} melewati MULAI dan mendapat $${goPayout}!`)
    }
    return resolveTileLanding(
      { ...baseState, players, logs: nextLogs },
      playerId,
      best.id,
      diceTotal,
      allowDoubleRollAgain,
      events,
      cardDepth + 1,
    )
  }

  if (effect.kind === 'double_go_salary_card') {
    const players = baseState.players.map((p) =>
      p.id === playerId ? { ...p, doubleGoSalary: true } : p,
    )
    return {
      state: {
        ...baseState,
        players,
        phase: fallbackPhase,
        logs: appendLog(
          baseState.logs,
          `🎫 ${card.title}: ${player.name} mengaktifkan gaji 2× lipat saat melewati MULAI berikutnya!`,
        ),
      },
      events,
    }
  }

  if (effect.kind === 'tax_free_refund') {
    const propCounts = new Map<string, number>()
    for (const owner of Object.values(baseState.owners)) {
      propCounts.set(owner, (propCounts.get(owner) ?? 0) + 1)
    }
    const myCount = propCounts.get(playerId) ?? 0
    const richerOpps = baseState.players.filter(
      (p) =>
        !p.bankrupt &&
        p.id !== playerId &&
        !isTeammate(baseState, playerId, p.id) &&
        (propCounts.get(p.id) ?? 0) > myCount &&
        p.cash > 0,
    )
    if (richerOpps.length === 0) {
      const players = baseState.players.map((p) =>
        p.id === playerId ? { ...p, cash: p.cash + effect.fallbackCash } : p,
      )
      events.push({ type: 'CASH_ADJUSTED', playerId, delta: effect.fallbackCash, reason: card.title })
      pushCashFlow(events, { kind: 'bank' }, { kind: 'player', playerId }, effect.fallbackCash, card.title)
      return {
        state: {
          ...baseState,
          players,
          phase: fallbackPhase,
          logs: appendLog(
            baseState.logs,
            `🛃 ${card.title}: ${player.name} raja properti — terima bonus Tax-Free $${effect.fallbackCash}!`,
          ),
        },
        events,
      }
    }
    let collected = 0
    const paidBy = new Map<string, number>()
    for (const opp of richerOpps) {
      const amt = Math.min(opp.cash, effect.amountPerRicherOpponent)
      if (amt > 0) {
        paidBy.set(opp.id, amt)
        collected += amt
        pushCashFlow(events, { kind: 'player', playerId: opp.id }, { kind: 'player', playerId }, amt, card.title)
      }
    }
    const players = baseState.players.map((p) => {
      if (p.id === playerId) return { ...p, cash: p.cash + collected }
      const paid = paidBy.get(p.id) ?? 0
      return paid > 0 ? { ...p, cash: p.cash - paid } : p
    })
    events.push({ type: 'CASH_ADJUSTED', playerId, delta: collected, reason: card.title })
    return {
      state: {
        ...baseState,
        players,
        phase: fallbackPhase,
        logs: appendLog(
          baseState.logs,
          `🛃 ${card.title}: ${player.name} memungut total $${collected} dari ${richerOpps.length} pemilik properti terbanyak!`,
        ),
      },
      events,
    }
  }

  if (effect.kind === 'robin_hood') {
    const activePlayers = baseState.players.filter((p) => !p.bankrupt)
    if (activePlayers.length <= 1) {
      return { state: { ...baseState, phase: fallbackPhase }, events }
    }
    let pool = 0
    const contributions = new Map<string, number>()
    for (const p of activePlayers) {
      const cut = Math.floor((p.cash * effect.sharePercent) / 100)
      contributions.set(p.id, cut)
      pool += cut
    }
    const baseShare = Math.floor(pool / activePlayers.length)
    const remainder = pool - baseShare * activePlayers.length
    const poorest = [...activePlayers].sort((a, b) => a.cash - b.cash)[0]
    const players = baseState.players.map((p) => {
      if (p.bankrupt) return p
      const cut = contributions.get(p.id) ?? 0
      const extra = p.id === poorest.id ? remainder : 0
      return { ...p, cash: p.cash - cut + baseShare + extra }
    })
    events.push({
      type: 'ROBIN_HOOD_TRIGGERED',
      playerId,
      poolAmount: pool,
      cardTitle: card.title,
    })
    return {
      state: {
        ...baseState,
        players,
        phase: fallbackPhase,
        logs: appendLog(
          baseState.logs,
          `⚖️ ${card.title}: $${pool} dikumpulkan (${effect.sharePercent}% kas) & dibagi rata $${baseShare} ke setiap pemain!`,
        ),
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
    pushCashFlow(events, { kind: 'player', playerId: leader.id }, { kind: 'player', playerId }, amount, card.title)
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
        const ta = getTileById(a, baseState.config)
        const tb = getTileById(b, baseState.config)
        const va = ta.mortgageValue ?? Math.floor((ta.price ?? 0) / 2)
        const vb = tb.mortgageValue ?? Math.floor((tb.price ?? 0) / 2)
        return vb - va
      })
      const redeemedId = mortgagedTileIds[0]
      const redeemedTile = getTileById(redeemedId, baseState.config)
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
    pushCashFlow(events, { kind: 'bank' }, { kind: 'player', playerId }, effect.fallbackCash, card.title)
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
    pushCashFlow(
      events,
      { kind: potTake > 0 ? 'pot' : 'bank' },
      { kind: 'player', playerId },
      payout,
      card.title,
    )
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
    pushCashFlow(events, { kind: 'bank' }, { kind: 'player', playerId }, payout, card.title)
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
      for (const r of recipients) {
        pushCashFlow(
          events,
          { kind: 'player', playerId },
          { kind: 'player', playerId: r.id },
          effect.amountPerPlayer,
          card.title,
        )
      }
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
    effect.kind === 'force_mortgage' ||
    effect.kind === 'charter_flight' ||
    effect.kind === 'demolish_house' ||
    effect.kind === 'embargo_group' ||
    effect.kind === 'seize_investor' ||
    effect.kind === 'deport_opponent' ||
    effect.kind === 'yeet_opponent' ||
    effect.kind === 'risk_choice' ||
    effect.kind === 'place_trap'
  ) {
    const nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn' =
      fallbackPhase === 'awaiting_roll' ? 'awaiting_roll' : 'awaiting_end_turn'

    const activeOpponentIds = new Set(
      baseState.players
        .filter(
          (p) => !p.bankrupt && p.id !== playerId && !isTeammate(baseState, playerId, p.id),
        )
        .map((p) => p.id),
    )
    const myNonHotelTiles = Object.entries(baseState.owners)
      .filter(([tidStr, owner]) => {
        const tid = Number(tidStr)
        return (
          owner === playerId &&
          (baseState.houses[tid] ?? 0) < 5 &&
          !isTileProtectedByInvestor(baseState, tid)
        )
      })
      .map(([tidStr]) => Number(tidStr))
    const oppNonHotelTiles = Object.entries(baseState.owners)
      .filter(([tidStr, owner]) => {
        const tid = Number(tidStr)
        return (
          activeOpponentIds.has(owner) &&
          (baseState.houses[tid] ?? 0) < 5 &&
          !isTileProtectedByInvestor(baseState, tid)
        )
      })
      .map(([tidStr]) => Number(tidStr))
    const myUpgradeableTiles = Object.entries(baseState.owners)
      .filter(([tidStr, owner]) => {
        const tid = Number(tidStr)
        const t = getTileById(tid, baseState.config)
        return (
          (owner === playerId || isTeammate(baseState, playerId, owner)) &&
          t.type === 'property' &&
          !baseState.mortgaged[tid] &&
          (baseState.houses[tid] ?? 0) < 5
        )
      })
      .map(([tidStr]) => Number(tidStr))
    const swappableOpponents = baseState.players.filter(
      (p) =>
        !p.bankrupt &&
        p.id !== playerId &&
        !isTeammate(baseState, playerId, p.id) &&
        !p.inJail,
    )
    const oppMortgageableTiles = Object.entries(baseState.owners)
      .filter(([tidStr, owner]) => {
        const tid = Number(tidStr)
        if (!activeOpponentIds.has(owner) || baseState.mortgaged[tid]) return false
        const t = getTileById(tid, baseState.config)
        if (t.group) {
          return !getColorGroupTiles(t.group, baseState.config).some((gt) => (baseState.houses[gt.id] ?? 0) > 0)
        }
        return (baseState.houses[tid] ?? 0) === 0
      })
      .map(([tidStr]) => Number(tidStr))
    const oppDemolishableTiles = Object.entries(baseState.owners)
      .filter(([tidStr, owner]) => activeOpponentIds.has(owner) && (baseState.houses[Number(tidStr)] ?? 0) > 0)
      .map(([tidStr]) => Number(tidStr))
    const oppEmbargoGroups = new Set<ColorGroup>()
    for (const [tidStr, owner] of Object.entries(baseState.owners)) {
      if (!activeOpponentIds.has(owner)) continue
      const t = getTileById(Number(tidStr), baseState.config)
      if (t.group) oppEmbargoGroups.add(t.group)
    }
    const seizableInvestorGroups: ColorGroup[] = []
    for (const grp of Object.keys(baseState.complexInvestors ?? {}) as ColorGroup[]) {
      const inv = getComplexInvestment(baseState, grp)
      if (inv && inv.sharePercent > 0 && activeOpponentIds.has(inv.investorId)) {
        seizableInvestorGroups.push(grp)
      }
    }
    const { jailTileId, goToJailTileId } = getCornerTileIds(baseState.config)
    const validTrapTiles = getBoardTiles(baseState.config).filter(
      (t) =>
        t.id !== jailTileId &&
        t.id !== goToJailTileId &&
        !(baseState.hiddenTraps ?? []).some((tr) => tr.tileId === t.id && tr.ownerId === playerId),
    )

    const hasValidTargets =
      (effect.kind === 'forced_takeover' && oppNonHotelTiles.length > 0) ||
      (effect.kind === 'swap_property' &&
        myNonHotelTiles.length > 0 &&
        oppNonHotelTiles.length > 0) ||
      (effect.kind === 'free_upgrade' && myUpgradeableTiles.length > 0) ||
      (effect.kind === 'swap_position' && swappableOpponents.length > 0) ||
      (effect.kind === 'force_mortgage' && oppMortgageableTiles.length > 0) ||
      (effect.kind === 'demolish_house' && oppDemolishableTiles.length > 0) ||
      (effect.kind === 'embargo_group' && oppEmbargoGroups.size > 0) ||
      (effect.kind === 'seize_investor' && seizableInvestorGroups.length > 0) ||
      (effect.kind === 'deport_opponent' && swappableOpponents.length > 0) ||
      (effect.kind === 'yeet_opponent' && swappableOpponents.length > 0) ||
      (effect.kind === 'place_trap' && validTrapTiles.length > 0) ||
      effect.kind === 'charter_flight' ||
      effect.kind === 'risk_choice'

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
      pushCashFlow(events, { kind: 'bank' }, { kind: 'player', playerId }, consolation, card.title)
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
      ...(effect.kind === 'charter_flight'
        ? { diceTotal, allowDoubleRollAgain, cardDepth }
        : {}),
      ...(effect.kind === 'risk_choice'
        ? {
            safeCash: effect.safeCash,
            riskWinCash: effect.riskWinCash,
            riskLoseCash: effect.riskLoseCash,
            riskMinRoll: effect.riskMinRoll,
          }
        : {}),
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
    const { jailTileId } = getCornerTileIds(baseState.config)
    const players = baseState.players.map((p) =>
      p.id === playerId ? { ...p, position: jailTileId, inJail: true, jailTurns: 0 } : p,
    )
    events.push({
      type: 'SENT_TO_JAIL',
      playerId,
      fromTileId: tileId,
      reason: 'card',
    })
    const cardJailLog = appendLog(baseState.logs, `${player.name} dikirim ke Penjara oleh kartu!`)
    const hush = applyHushMoneyOnJail(baseState, players, playerId, events, cardJailLog)
    return {
      state: {
        ...baseState,
        players: hush.players,
        phase: 'awaiting_end_turn',
        doublesCount: 0,
        pendingPropertyTileId: null,
        logs: hush.logs,
      },
      events,
    }
  }

  if (effect.kind === 'move_to' || effect.kind === 'nearest_railroad' || effect.kind === 'move_steps') {
    const boardSize = getBoardSize(baseState.config)
    let targetTileId = tileId
    let steps = 0
    let passedGo = false

    if (effect.kind === 'move_to') {
      targetTileId = resolveCardTargetTileId(effect.tileId, baseState.config)
      steps = (targetTileId - tileId + boardSize) % boardSize
      if (steps === 0 && targetTileId === 0) steps = boardSize
      passedGo = effect.collectGo && (targetTileId <= tileId || targetTileId === 0)
    } else if (effect.kind === 'nearest_railroad') {
      for (let off = 1; off <= boardSize; off += 1) {
        const cand = (tileId + off) % boardSize
        if (getTileById(cand, baseState.config).type === 'railroad') {
          targetTileId = cand
          steps = off
          passedGo = tileId + off >= boardSize
          break
        }
      }
    } else {
      steps = effect.steps
      targetTileId = ((tileId + steps) % boardSize + boardSize) % boardSize
    }

    if (steps > 0) {
      const allowCollectGoOnPath =
        effect.kind === 'move_steps'
          ? false
          : effect.kind === 'move_to'
            ? Boolean(effect.collectGo)
            : true
      const intercepted = tryInterceptForwardMoveByTrap(
        baseState,
        player,
        tileId,
        steps,
        allowCollectGoOnPath,
        diceTotal,
        allowDoubleRollAgain,
        events,
        cardDepth + 1,
      )
      if (intercepted) return intercepted
    }

    const goPayout = computeGoPayout(baseState.config, passedGo, targetTileId, player)
    const players = baseState.players.map((p) =>
      p.id === playerId
        ? {
            ...p,
            position: targetTileId,
            laps: passedGo ? p.laps + 1 : p.laps,
            cash: p.cash + goPayout,
            ...(passedGo && p.doubleGoSalary ? { doubleGoSalary: false } : {}),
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
      pushCashFlow(events, { kind: 'start' }, { kind: 'player', playerId }, goPayout, 'Gaji MULAI')
      nextLogs = appendLog(
        nextLogs,
        baseState.config.doubleGoBonus && targetTileId === 0
          ? `${player.name} mendarat tepat di MULAI dan mendapat bonus 2x ($${goPayout})!`
          : `${player.name} melewati MULAI dan mendapat $${goPayout}!`,
      )
    }

    const afterTollState =
      steps > 0
        ? applyTollBridgePassCharges(
            { ...baseState, players, logs: nextLogs },
            playerId,
            tileId,
            steps,
            diceTotal,
            events,
          )
        : { ...baseState, players, logs: nextLogs }

    return resolveTileLanding(
      afterTollState,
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
  const isCancellingSkill = Boolean(cardAct.sourceSkillId)
  if (cardAct.kind === 'packet_sniffer' && cardAct.sniffCardIndices) {
    if (!cardAct.sniffRevealed) {
      return handleResolveCardTarget(state, currentPlayer, {
        type: 'RESOLVE_CARD_TARGET',
        playerId: currentPlayer.id,
        choiceOption: 'sniff_skip',
      })
    }
    return handleResolveCardTarget(state, currentPlayer, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: currentPlayer.id,
      targetTileId: cardAct.sniffCardIndices[0],
    })
  }
  if (cardAct.kind === 'packet_split' && cardAct.splitDice) {
    return handleResolveCardTarget(state, currentPlayer, {
      type: 'RESOLVE_CARD_TARGET',
      playerId: currentPlayer.id,
      targetRollTotal: cardAct.splitDice[0] + cardAct.splitDice[1],
    })
  }
  const players = isCancellingSkill
    ? state.players.map((p) =>
        p.id === currentPlayer.id ? { ...p, activeSkillCooldown: 0 } : p,
      )
    : state.players
  return {
    state: {
      ...state,
      players,
      pendingCardAction: null,
      phase: cardAct.nextPhaseAfter,
      logs: appendLog(
        state.logs,
        isCancellingSkill
          ? `${currentPlayer.name} membatalkan penggunaan ${cardAct.cardTitle}.`
          : `${currentPlayer.name} melewati aksi ${cardAct.cardTitle}.`,
      ),
    },
    events: [],
  }
}

function handleEndTurn(state: GameState, currentPlayer: Player): ReducerResult {
  if (state.phase !== 'awaiting_end_turn') {
    return { state, events: [] }
  }

  if ((state.bonusRolls ?? 0) > 0 && !currentPlayer.bankrupt) {
    const nextBonusRolls = Math.max(0, (state.bonusRolls ?? 0) - 1)
    return {
      state: {
        ...state,
        phase: 'awaiting_roll',
        doublesCount: 0,
        bonusRolls: nextBonusRolls,
        pendingPropertyTileId: null,
        duelUsedThisTurn: false,
        logs: appendLog(
          state.logs,
          `⚡ Giliran Ekstra! ${currentPlayer.name} melempar dadu lagi.`,
        ),
      },
      events: [],
    }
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
  const prevSkillBoost = state.skillRentBoostByPlayer ?? {}
  const nextSkillRentBoostByPlayer = prevSkillBoost[nextPlayer.id]
    ? (() => {
        const copy = { ...prevSkillBoost }
        delete copy[nextPlayer.id]
        return copy
      })()
    : prevSkillBoost

  const prevEmbargoes = state.embargoedGroups ?? {}
  const nextEmbargoedGroups: Partial<Record<ColorGroup, string>> = {}
  for (const [grp, casterId] of Object.entries(prevEmbargoes)) {
    if (casterId && casterId !== nextPlayer.id) {
      nextEmbargoedGroups[grp as ColorGroup] = casterId
    }
  }
  const prevHijacks = state.hijackedProperties ?? {}
  const nextHijackedProperties: Record<number, string> = {}
  for (const [tidStr, hijackerId] of Object.entries(prevHijacks)) {
    if (hijackerId && hijackerId !== nextPlayer.id) {
      nextHijackedProperties[Number(tidStr)] = hijackerId
    }
  }
  const reverseRentExpired = state.reverseRentCasterId === nextPlayer.id
  const nextReverseRentCasterId = reverseRentExpired ? null : (state.reverseRentCasterId ?? null)
  let nextDistrictEconomy = state.districtEconomy ?? null
  let districtEconomyExpired = false
  if (nextDistrictEconomy) {
    const rem = nextDistrictEconomy.turnsRemaining - 1
    if (rem <= 0) {
      nextDistrictEconomy = null
      districtEconomyExpired = true
    } else {
      nextDistrictEconomy = { ...nextDistrictEconomy, turnsRemaining: rem }
    }
  }

  const events: GameEvent[] = [
    {
      type: 'TURN_ENDED',
      fromPlayerId: currentPlayer.id,
      nextPlayerId: nextPlayer.id,
      turnNumber: nextTurnNumber,
    },
  ]

  let logs = appendLog(state.logs, `Giliran ${nextPlayer.name} melempar dadu.`)
  if (reverseRentExpired) {
    logs = appendLog(logs, `🔁 Efek Sewa Terbalik ${nextPlayer.name} telah berakhir.`)
  }
  if (districtEconomyExpired) {
    logs = appendLog(logs, `🌪️ Efek Zona Ekonomi Wilayah telah berakhir.`)
  }

  const nextRentPhase = state.rentPhase ?? 1

  const nextPlayers = state.players.map((p) => {
    if (p.id === nextPlayer.id) {
      return {
        ...p,
        activeSkillCooldown: Math.max(0, (p.activeSkillCooldown ?? 0) - 1),
        rentImmunity: false,
        scapegoatBillActive: false,
        packetSplitActive: false,
        queuedRollTotal: null,
        queuedRollParity: null,
      }
    }
    if (p.id === currentPlayer.id) {
      return {
        ...p,
        rentImmunity: false,
        scapegoatBillActive: false,
        packetSplitActive: false,
        queuedRollTotal: null,
        queuedRollParity: null,
      }
    }
    return p
  })

  return {
    state: {
      ...state,
      players: nextPlayers,
      currentPlayerIndex: nextIndex,
      phase: 'awaiting_roll',
      turnNumber: nextTurnNumber,
      doublesCount: 0,
      pendingPropertyTileId: null,
      duelUsedThisTurn: false,
      jailHackTriedThisTurn: false,
      rentBoostByPlayer: nextRentBoostByPlayer,
      skillRentBoostByPlayer: nextSkillRentBoostByPlayer,
      embargoedGroups: nextEmbargoedGroups,
      hijackedProperties: nextHijackedProperties,
      reverseRentCasterId: nextReverseRentCasterId,
      districtEconomy: nextDistrictEconomy,
      rentPhase: nextRentPhase,
      logs,
    },
    events,
  }
}

export const DUEL_CHOOSE_DURATION_MS = 10000
export const CODING_CHALLENGE_DURATION_MS = 20000
export const DUEL_MAX_FIXED_CASH = 200
export const DUEL_MAX_PERCENT_CASH = 250

export function getDuelEligibleOpponents(state: GameState, playerId: string): Player[] {
  if (state.config.duelEnabled === false) return []
  const player = state.players.find((p) => p.id === playerId)
  if (!player || player.bankrupt || player.inJail) return []
  const { jailTileId } = getCornerTileIds(state.config)
  if (player.position === jailTileId) return []
  if (state.config.firstRoundSafe && player.laps < 1) return []

  return state.players.filter(
    (other) =>
      other.id !== player.id &&
      !other.bankrupt &&
      !other.inJail &&
      other.position === player.position &&
      !isTeammate(state, player.id, other.id) &&
      !(state.config.firstRoundSafe && other.laps < 1),
  )
}

function validateDuelStake(
  state: GameState,
  challenger: Player,
  target: Player,
  rawStake: DuelStake,
): DuelStake | null {
  if (!rawStake || typeof rawStake !== 'object') return null

  if (rawStake.kind === 'cash') {
    const amount = Math.round(Number(rawStake.amount) || 0)
    if (amount < 25 || amount > DUEL_MAX_FIXED_CASH) return null
    if (challenger.cash < amount || target.cash < amount) return null
    return { kind: 'cash', amount }
  }

  if (rawStake.kind === 'cash_percent_10') {
    if (challenger.cash < 10 || target.cash < 10) return null
    return { kind: 'cash_percent_10' }
  }

  if (rawStake.kind === 'property') {
    const cTid = Number(rawStake.challengerTileId)
    const tTid = Number(rawStake.targetTileId)
    if (
      state.owners[cTid] !== challenger.id ||
      state.owners[tTid] !== target.id ||
      state.mortgaged[cTid] ||
      state.mortgaged[tTid] ||
      isTileProtectedByInvestor(state, cTid) ||
      isTileProtectedByInvestor(state, tTid)
    ) {
      return null
    }
    return { kind: 'property', challengerTileId: cTid, targetTileId: tTid }
  }

  if (rawStake.kind === 'property_and_cash') {
    const cTid = Number(rawStake.challengerTileId)
    const tTid = Number(rawStake.targetTileId)
    const cCash = Math.round(Number(rawStake.challengerCash) || 0)
    const tCash = Math.round(Number(rawStake.targetCash) || 0)
    if (
      cCash < 0 ||
      cCash > DUEL_MAX_FIXED_CASH ||
      tCash < 0 ||
      tCash > DUEL_MAX_FIXED_CASH ||
      (cCash === 0 && tCash === 0) ||
      challenger.cash < cCash ||
      target.cash < tCash ||
      state.owners[cTid] !== challenger.id ||
      state.owners[tTid] !== target.id ||
      state.mortgaged[cTid] ||
      state.mortgaged[tTid] ||
      isTileProtectedByInvestor(state, cTid) ||
      isTileProtectedByInvestor(state, tTid)
    ) {
      return null
    }
    return {
      kind: 'property_and_cash',
      challengerTileId: cTid,
      challengerCash: cCash,
      targetTileId: tTid,
      targetCash: tCash,
    }
  }

  if (rawStake.kind === 'building') {
    const cTid = Number(rawStake.challengerTileId)
    const tTid = Number(rawStake.targetTileId)
    if (
      state.owners[cTid] !== challenger.id ||
      state.owners[tTid] !== target.id ||
      state.mortgaged[cTid] ||
      state.mortgaged[tTid] ||
      (state.houses[cTid] ?? 0) < 1 ||
      (state.houses[tTid] ?? 0) < 1
    ) {
      return null
    }
    return { kind: 'building', challengerTileId: cTid, targetTileId: tTid }
  }

  return null
}

function formatDuelStakeLabel(state: GameState, stake: DuelStake): string {
  if (stake.kind === 'cash') return `$${stake.amount}`
  if (stake.kind === 'cash_percent_10') return `10% Kas (maks $${DUEL_MAX_PERCENT_CASH})`
  if (stake.kind === 'property') {
    const cTile = getTileById(stake.challengerTileId, state.config)
    const tTile = getTileById(stake.targetTileId, state.config)
    return `Properti (${cTile.shortName} vs ${tTile.shortName})`
  }
  if (stake.kind === 'property_and_cash') {
    const cTile = getTileById(stake.challengerTileId, state.config)
    const tTile = getTileById(stake.targetTileId, state.config)
    const cPart = stake.challengerCash > 0 ? `${cTile.shortName} + $${stake.challengerCash}` : cTile.shortName
    const tPart = stake.targetCash > 0 ? `${tTile.shortName} + $${stake.targetCash}` : tTile.shortName
    return `Properti + Uang (${cPart} vs ${tPart})`
  }
  const cTile = getTileById(stake.challengerTileId, state.config)
  const tTile = getTileById(stake.targetTileId, state.config)
  const cLvl = (state.houses[stake.challengerTileId] ?? 1) >= 5 ? 'Hotel' : 'Rumah'
  const tLvl = (state.houses[stake.targetTileId] ?? 1) >= 5 ? 'Hotel' : 'Rumah'
  return `1 Bangunan (${cLvl} ${cTile.shortName} vs ${tLvl} ${tTile.shortName})`
}

function handleProposeDuel(
  state: GameState,
  challenger: Player,
  targetId: string,
  rawStake: DuelStake,
  rawMode?: DuelMode,
): ReducerResult {
  if (
    state.config.duelEnabled === false ||
    state.phase !== 'awaiting_end_turn' ||
    state.pendingDuel ||
    state.duelUsedThisTurn
  ) {
    return { state, events: [] }
  }

  const eligible = getDuelEligibleOpponents(state, challenger.id)
  const target = eligible.find((p) => p.id === targetId)
  if (!target) return { state, events: [] }

  const stake = validateDuelStake(state, challenger, target, rawStake)
  if (!stake) return { state, events: [] }

  const mode: DuelMode = rawMode === 'coding' && state.config.codingEnabled ? 'coding' : 'rps'
  const duel: DuelState = {
    id: `duel-${state.turnNumber}-${challenger.id}-${target.id}`,
    tileId: challenger.position,
    challengerId: challenger.id,
    targetId: target.id,
    mode,
    stake,
    status: 'proposed',
    deadlineAt: null,
    challengerChoice: null,
    targetChoice: null,
    codingChallenge: null,
    challengerAnswerIndex: null,
    targetAnswerIndex: null,
    winnerId: null,
    isDraw: false,
  }

  const stakeLabel = formatDuelStakeLabel(state, stake)
  const modeLabel = mode === 'coding' ? 'Duel Ngoding' : 'Duel Suit'
  return {
    state: {
      ...state,
      pendingDuel: duel,
      duelUsedThisTurn: true,
      logs: appendLog(
        state.logs,
        `⚔️ ${challenger.name} menantang ${target.name} ${modeLabel} (${stakeLabel})! Menunggu persetujuan...`,
      ),
    },
    events: [{ type: 'DUEL_PROPOSED', duel }],
  }
}

function handleAcceptDuel(state: GameState, playerId: string): ReducerResult {
  const duel = state.pendingDuel
  if (!duel || duel.status !== 'proposed' || duel.targetId !== playerId) {
    return { state, events: [] }
  }

  const challenger = state.players.find((p) => p.id === duel.challengerId)
  const target = state.players.find((p) => p.id === duel.targetId)
  if (!challenger || !target || challenger.bankrupt || target.bankrupt) {
    return { state: { ...state, pendingDuel: null }, events: [] }
  }

  const validStake = validateDuelStake(state, challenger, target, duel.stake)
  if (!validStake) {
    return { state: { ...state, pendingDuel: null }, events: [] }
  }

  if (duel.mode === 'coding') {
    const usedPatterns = state.usedCodingPatterns ?? []
    const challenge = generateDynamicCodingChallenge(usedPatterns)
    const nextUsed = usedPatterns.includes(challenge.patternId)
      ? [challenge.patternId]
      : [...usedPatterns, challenge.patternId]
    const acceptedDuel: DuelState = {
      ...duel,
      status: 'choosing',
      deadlineAt: Date.now() + CODING_CHALLENGE_DURATION_MS,
      codingChallenge: challenge,
      challengerAnswerIndex: null,
      targetAnswerIndex: null,
    }
    return {
      state: {
        ...state,
        pendingDuel: acceptedDuel,
        usedCodingPatterns: nextUsed,
        logs: appendLog(
          state.logs,
          `💻 ${target.name} menerima Duel Ngoding vs ${challenger.name}! Siapa tercepat & benar dalam 20 detik, dia menang!`,
        ),
      },
      events: [{ type: 'DUEL_ACCEPTED', duel: acceptedDuel }],
    }
  }

  const acceptedDuel: DuelState = {
    ...duel,
    status: 'choosing',
    deadlineAt: Date.now() + DUEL_CHOOSE_DURATION_MS,
  }

  return {
    state: {
      ...state,
      pendingDuel: acceptedDuel,
      logs: appendLog(
        state.logs,
        `🤝 ${target.name} menerima tantangan Suit ${challenger.name}! Pilih Batu / Gunting / Kertas!`,
      ),
    },
    events: [{ type: 'DUEL_ACCEPTED', duel: acceptedDuel }],
  }
}

function handleRejectDuel(state: GameState, playerId: string): ReducerResult {
  const duel = state.pendingDuel
  if (!duel || duel.status !== 'proposed') return { state, events: [] }
  if (duel.targetId !== playerId && duel.challengerId !== playerId) {
    return { state, events: [] }
  }

  const rejector = state.players.find((p) => p.id === playerId)
  return {
    state: {
      ...state,
      pendingDuel: null,
      logs: appendLog(
        state.logs,
        `🛡️ ${rejector?.name ?? 'Pemain'} menolak tantangan Duel Suit. Permainan berlanjut aman.`,
      ),
    },
    events: [{ type: 'DUEL_REJECTED', duel }],
  }
}

function randomRpsChoice(): RpsChoice {
  const opts: RpsChoice[] = ['rock', 'paper', 'scissors']
  return opts[Math.floor(Math.random() * opts.length)]
}

function resolveRpsWinner(
  challengerId: string,
  targetId: string,
  cChoice: RpsChoice,
  tChoice: RpsChoice,
): string | null {
  if (cChoice === tChoice) return null
  const cWins =
    (cChoice === 'rock' && tChoice === 'scissors') ||
    (cChoice === 'paper' && tChoice === 'rock') ||
    (cChoice === 'scissors' && tChoice === 'paper')
  return cWins ? challengerId : targetId
}

function finalizeDuelResolution(
  state: GameState,
  duel: DuelState,
  cChoice: RpsChoice,
  tChoice: RpsChoice,
): ReducerResult {
  const challenger = state.players.find((p) => p.id === duel.challengerId)
  const target = state.players.find((p) => p.id === duel.targetId)
  if (!challenger || !target) {
    return { state: { ...state, pendingDuel: null }, events: [] }
  }

  const winnerId = resolveRpsWinner(challenger.id, target.id, cChoice, tChoice)
  if (!winnerId) {
    const resolvedDuel: DuelState = {
      ...duel,
      status: 'resolved',
      deadlineAt: null,
      challengerChoice: cChoice,
      targetChoice: tChoice,
      winnerId: null,
      isDraw: true,
      summaryText: 'SERI! Duel dibatalkan aman, tidak ada taruhan yang berpindah.',
    }
    return {
      state: {
        ...state,
        pendingDuel: resolvedDuel,
        logs: appendLog(
          state.logs,
          `🤝 Duel Suit ${challenger.name} vs ${target.name} berakhir SERI! Duel dibatalkan aman.`,
        ),
      },
      events: [{ type: 'DUEL_RESOLVED', duel: resolvedDuel }],
    }
  }

  const winner = winnerId === challenger.id ? challenger : target
  const loser = winnerId === challenger.id ? target : challenger
  const events: GameEvent[] = []
  let nextPlayers = state.players
  let nextOwners = state.owners
  let nextHouses = state.houses
  let summaryText = ''

  if (duel.stake.kind === 'cash' || duel.stake.kind === 'cash_percent_10') {
    const rawAmount =
      duel.stake.kind === 'cash'
        ? duel.stake.amount
        : Math.min(DUEL_MAX_PERCENT_CASH, Math.max(10, Math.floor(loser.cash * 0.1)))
    const actual = Math.min(Math.max(0, loser.cash), rawAmount)
    nextPlayers = state.players.map((p) => {
      if (p.id === loser.id) return { ...p, cash: p.cash - actual }
      if (p.id === winner.id) return { ...p, cash: p.cash + actual }
      return p
    })
    if (actual > 0) {
      events.push(
        {
          type: 'CASH_ADJUSTED',
          playerId: loser.id,
          delta: -actual,
          reason: `Kalah Duel Suit vs ${winner.name}`,
        },
        {
          type: 'CASH_ADJUSTED',
          playerId: winner.id,
          delta: actual,
          reason: `Menang Duel Suit vs ${loser.name}`,
        },
      )
      pushCashFlow(
        events,
        { kind: 'player', playerId: loser.id },
        { kind: 'player', playerId: winner.id },
        actual,
        'Duel Suit',
      )
    }
    summaryText = `${winner.name} menang Suit & merebut $${actual.toLocaleString()} dari ${loser.name}!`
  } else if (duel.stake.kind === 'property') {
    const loserTileId =
      winner.id === challenger.id ? duel.stake.targetTileId : duel.stake.challengerTileId
    const loserTile = getTileById(loserTileId, state.config)
    if (state.owners[loserTileId] === loser.id && !state.mortgaged[loserTileId]) {
      nextOwners = { ...state.owners, [loserTileId]: winner.id }
      events.push({
        type: 'PROPERTY_TAKEN_OVER',
        fromPlayerId: loser.id,
        toPlayerId: winner.id,
        tileId: loserTileId,
        cardTitle: 'Duel Suit Batu Gunting Kertas',
      })
      summaryText = `${winner.name} menang Suit & merebut properti ${loserTile.name} dari ${loser.name}!`
    } else {
      summaryText = `${winner.name} menang Suit! (Status properti taruhan berubah sehingga tidak berpindah)`
    }
  } else if (duel.stake.kind === 'property_and_cash') {
    const loserTileId =
      winner.id === challenger.id ? duel.stake.targetTileId : duel.stake.challengerTileId
    const loserCashStake =
      winner.id === challenger.id ? duel.stake.targetCash : duel.stake.challengerCash
    const loserTile = getTileById(loserTileId, state.config)
    const wonParts: string[] = []

    if (state.owners[loserTileId] === loser.id && !state.mortgaged[loserTileId]) {
      nextOwners = { ...state.owners, [loserTileId]: winner.id }
      events.push({
        type: 'PROPERTY_TAKEN_OVER',
        fromPlayerId: loser.id,
        toPlayerId: winner.id,
        tileId: loserTileId,
        cardTitle: 'Duel Suit Batu Gunting Kertas',
      })
      wonParts.push(`properti ${loserTile.name}`)
    }

    const actualCash = Math.min(Math.max(0, loser.cash), Math.max(0, loserCashStake))
    if (actualCash > 0) {
      nextPlayers = state.players.map((p) => {
        if (p.id === loser.id) return { ...p, cash: p.cash - actualCash }
        if (p.id === winner.id) return { ...p, cash: p.cash + actualCash }
        return p
      })
      events.push(
        {
          type: 'CASH_ADJUSTED',
          playerId: loser.id,
          delta: -actualCash,
          reason: `Kalah Duel Suit vs ${winner.name}`,
        },
        {
          type: 'CASH_ADJUSTED',
          playerId: winner.id,
          delta: actualCash,
          reason: `Menang Duel Suit vs ${loser.name}`,
        },
      )
      pushCashFlow(
        events,
        { kind: 'player', playerId: loser.id },
        { kind: 'player', playerId: winner.id },
        actualCash,
        'Duel Suit',
      )
      wonParts.push(`$${actualCash.toLocaleString()}`)
    }

    summaryText =
      wonParts.length > 0
        ? `${winner.name} menang Suit & merebut ${wonParts.join(' + ')} dari ${loser.name}!`
        : `${winner.name} menang Suit!`
  } else if (duel.stake.kind === 'building') {
    const loserTileId =
      winner.id === challenger.id ? duel.stake.targetTileId : duel.stake.challengerTileId
    const winnerTileId =
      winner.id === challenger.id ? duel.stake.challengerTileId : duel.stake.targetTileId
    const loserTile = getTileById(loserTileId, state.config)
    const winnerTile = getTileById(winnerTileId, state.config)
    const loserLevel = state.houses[loserTileId] ?? 0
    const winnerLevel = state.houses[winnerTileId] ?? 0
    if (loserLevel >= 1 && state.owners[loserTileId] === loser.id) {
      const updatedHouses = { ...state.houses, [loserTileId]: loserLevel - 1 }
      if (state.owners[winnerTileId] === winner.id && winnerLevel < 5) {
        updatedHouses[winnerTileId] = winnerLevel + 1
        nextHouses = updatedHouses
        const gainedLabel = winnerLevel + 1 >= 5 ? 'Hotel' : '1 Rumah'
        summaryText = `${winner.name} menang Suit! 1 bangunan ${loserTile.shortName} dipindahkan jadi ${gainedLabel} di ${winnerTile.shortName}!`
      } else {
        nextHouses = updatedHouses
        const bonusCash = loserTile.houseCost ?? 100
        nextPlayers = state.players.map((p) =>
          p.id === winner.id ? { ...p, cash: p.cash + bonusCash } : p,
        )
        events.push({
          type: 'CASH_ADJUSTED',
          playerId: winner.id,
          delta: bonusCash,
          reason: `Kompensasi bangunan Duel Suit`,
        })
        pushCashFlow(events, { kind: 'bank' }, { kind: 'player', playerId: winner.id }, bonusCash, 'Duel Suit')
        summaryText = `${winner.name} menang Suit! Merobohkan 1 bangunan ${loserTile.shortName} & dapat +$${bonusCash}!`
      }
    } else {
      summaryText = `${winner.name} menang Suit!`
    }
  }

  const resolvedDuel: DuelState = {
    ...duel,
    status: 'resolved',
    deadlineAt: null,
    challengerChoice: cChoice,
    targetChoice: tChoice,
    winnerId: winner.id,
    isDraw: false,
    summaryText,
  }
  events.push({ type: 'DUEL_RESOLVED', duel: resolvedDuel })

  return {
    state: {
      ...state,
      players: nextPlayers,
      owners: nextOwners,
      houses: nextHouses,
      pendingDuel: resolvedDuel,
      logs: appendLog(state.logs, `⚔️ ${summaryText}`),
    },
    events,
  }
}

function handleSubmitDuelChoice(
  state: GameState,
  playerId: string,
  choice: RpsChoice,
): ReducerResult {
  const duel = state.pendingDuel
  if (!duel || duel.status !== 'choosing') return { state, events: [] }
  if (choice !== 'rock' && choice !== 'paper' && choice !== 'scissors') {
    return { state, events: [] }
  }

  let nextChallengerChoice = duel.challengerChoice
  let nextTargetChoice = duel.targetChoice

  if (playerId === duel.challengerId && !nextChallengerChoice) {
    nextChallengerChoice = choice
  } else if (playerId === duel.targetId && !nextTargetChoice) {
    nextTargetChoice = choice
  } else {
    return { state, events: [] }
  }

  if (nextChallengerChoice && nextTargetChoice) {
    return finalizeDuelResolution(state, duel, nextChallengerChoice, nextTargetChoice)
  }

  return {
    state: {
      ...state,
      pendingDuel: {
        ...duel,
        challengerChoice: nextChallengerChoice,
        targetChoice: nextTargetChoice,
      },
    },
    events: [],
  }
}

function handleSubmitDuelCodingAnswer(
  state: GameState,
  playerId: string,
  optionIndex: number,
): ReducerResult {
  const duel = state.pendingDuel
  if (!duel || duel.status !== 'choosing' || duel.mode !== 'coding' || !duel.codingChallenge) {
    return { state, events: [] }
  }
  if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex > 3) {
    return { state, events: [] }
  }

  let nextCAns = duel.challengerAnswerIndex ?? null
  let nextTAns = duel.targetAnswerIndex ?? null

  if (playerId === duel.challengerId && nextCAns === null) {
    nextCAns = optionIndex
  } else if (playerId === duel.targetId && nextTAns === null) {
    nextTAns = optionIndex
  } else {
    return { state, events: [] }
  }

  const isCorrect = optionIndex === duel.codingChallenge.correctIndex
  const updatedDuel: DuelState = {
    ...duel,
    challengerAnswerIndex: nextCAns,
    targetAnswerIndex: nextTAns,
  }

  if (isCorrect) {
    // First correct answer wins immediately! Reuse finalizeDuelResolution stake transfer by mapping winner via dummy RPS
    const cChoice: RpsChoice = playerId === duel.challengerId ? 'rock' : 'scissors'
    const tChoice: RpsChoice = playerId === duel.challengerId ? 'scissors' : 'rock'
    const res = finalizeDuelResolution(state, updatedDuel, cChoice, tChoice)
    if (res.state.pendingDuel) {
      res.state.pendingDuel = {
        ...res.state.pendingDuel,
        challengerChoice: null,
        targetChoice: null,
        summaryText: res.state.pendingDuel.summaryText?.replace(/menang Suit/g, 'menang Duel Ngoding'),
      }
    }
    return res
  }

  // Wrong answer: if BOTH have answered wrong -> Draw (Batal Aman)
  if (nextCAns !== null && nextTAns !== null) {
    const drawDuel: DuelState = {
      ...updatedDuel,
      status: 'resolved',
      deadlineAt: null,
      winnerId: null,
      isDraw: true,
      summaryText: 'Keduanya salah menjawab! Duel Ngoding dibatalkan aman, tidak ada taruhan yang berpindah.',
    }
    return {
      state: {
        ...state,
        pendingDuel: drawDuel,
        logs: appendLog(state.logs, `💻 Duel Ngoding berakhir SERI (keduanya salah) — dibatalkan aman.`),
      },
      events: [{ type: 'DUEL_RESOLVED', duel: drawDuel }],
    }
  }

  return {
    state: {
      ...state,
      pendingDuel: updatedDuel,
    },
    events: [],
  }
}

function handleTimeoutDuel(state: GameState): ReducerResult {
  const duel = state.pendingDuel
  if (!duel || duel.status !== 'choosing') return { state, events: [] }
  if (duel.mode === 'coding') {
    const drawDuel: DuelState = {
      ...duel,
      status: 'resolved',
      deadlineAt: null,
      winnerId: null,
      isDraw: true,
      summaryText: 'Waktu habis tanpa jawaban benar! Duel Ngoding dibatalkan aman.',
    }
    return {
      state: {
        ...state,
        pendingDuel: drawDuel,
        logs: appendLog(state.logs, `⏱️ Waktu Duel Ngoding habis — dibatalkan aman.`),
      },
      events: [{ type: 'DUEL_RESOLVED', duel: drawDuel }],
    }
  }
  const cChoice = duel.challengerChoice ?? randomRpsChoice()
  const tChoice = duel.targetChoice ?? randomRpsChoice()
  return finalizeDuelResolution(state, duel, cChoice, tChoice)
}

function handleCloseDuelResult(state: GameState, playerId: string): ReducerResult {
  const duel = state.pendingDuel
  if (!duel || duel.status !== 'resolved') return { state, events: [] }
  if (duel.challengerId !== playerId && duel.targetId !== playerId) {
    return { state, events: [] }
  }
  return {
    state: {
      ...state,
      pendingDuel: null,
    },
    events: [],
  }
}

function handleStartJailHack(state: GameState, currentPlayer: Player): ReducerResult {
  if (
    !state.config.codingEnabled ||
    state.phase !== 'awaiting_roll' ||
    !currentPlayer.inJail ||
    state.jailHackTriedThisTurn ||
    state.pendingCodingChallenge
  ) {
    return { state, events: [] }
  }

  const usedPatterns = state.usedCodingPatterns ?? []
  const challenge = generateDynamicCodingChallenge(usedPatterns)
  const now = Date.now()
  const nextUsed = usedPatterns.includes(challenge.patternId)
    ? [challenge.patternId]
    : [...usedPatterns, challenge.patternId]

  const pendingCodingChallenge: PendingCodingChallenge = {
    id: `jailhack-${state.turnNumber}-${currentPlayer.id}-${now.toString(36)}`,
    kind: 'jail_hack',
    playerId: currentPlayer.id,
    challenge,
    startedAt: now,
    deadlineAt: now + CODING_CHALLENGE_DURATION_MS,
    nextPhaseAfter: 'awaiting_roll',
    rewardCash: 0,
    speedBonusCash: 0,
  }

  return {
    state: {
      ...state,
      jailHackTriedThisTurn: true,
      pendingCodingChallenge,
      usedCodingPatterns: nextUsed,
      logs: appendLog(
        state.logs,
        `💻 ${currentPlayer.name} mencoba meretas sistem pintu Penjara (20 detik)!`,
      ),
    },
    events: [],
  }
}

function handleSubmitCodingAnswer(
  state: GameState,
  playerId: string,
  optionIndex: number,
): ReducerResult {
  const pending = state.pendingCodingChallenge
  if (!pending || pending.playerId !== playerId) return { state, events: [] }
  const player = state.players.find((p) => p.id === playerId)
  if (!player) return { state: { ...state, pendingCodingChallenge: null }, events: [] }

  const isCorrect = optionIndex === pending.challenge.correctIndex
  const elapsedMs = Math.max(0, Date.now() - pending.startedAt)

  if (pending.kind === 'jail_hack') {
    if (isCorrect) {
      const players = state.players.map((p) =>
        p.id === playerId ? { ...p, inJail: false, jailTurns: 0 } : p,
      )
      return {
        state: {
          ...state,
          players,
          pendingCodingChallenge: null,
          phase: 'awaiting_roll',
          logs: appendLog(
            state.logs,
            `🔓 Hack Berhasil! ${player.name} membobol pintu Penjara gratis & langsung bisa melempar dadu!`,
          ),
        },
        events: [{ type: 'FREED_FROM_JAIL', playerId, method: 'card' }],
      }
    }
    return {
      state: {
        ...state,
        pendingCodingChallenge: null,
        phase: 'awaiting_roll',
        logs: appendLog(
          state.logs,
          `❌ Hack Penjara gagal! ${player.name} tetap di dalam sel (masih bisa bayar denda atau lempar dadu).`,
        ),
      },
      events: [],
    }
  }

  // bounty_card
  if (isCorrect) {
    const gotSpeedBonus = elapsedMs <= 8000 && pending.speedBonusCash > 0
    const totalReward = pending.rewardCash + (gotSpeedBonus ? pending.speedBonusCash : 0)
    const players = state.players.map((p) =>
      p.id === playerId ? { ...p, cash: p.cash + totalReward } : p,
    )
    const events: GameEvent[] = [
      {
        type: 'CASH_ADJUSTED',
        playerId,
        delta: totalReward,
        reason: gotSpeedBonus ? 'Bug Bounty + Bonus Kilat!' : 'Honor Bug Bounty',
      },
    ]
    pushCashFlow(events, { kind: 'bank' }, { kind: 'player', playerId }, totalReward, 'Bug Bounty')
    return {
      state: {
        ...state,
        players,
        pendingCodingChallenge: null,
        phase: pending.nextPhaseAfter,
        logs: appendLog(
          state.logs,
          `💻 Bug Bounty Selesai! ${player.name} menjawab benar${gotSpeedBonus ? ' (Bonus Kilat!)' : ''} dan menerima +$${totalReward}!`,
        ),
      },
      events,
    }
  }

  return {
    state: {
      ...state,
      pendingCodingChallenge: null,
      phase: pending.nextPhaseAfter,
      logs: appendLog(
        state.logs,
        `❌ Proyek Bug Bounty gagal — ${player.name} tidak mendapat honor ($0).`,
      ),
    },
    events: [],
  }
}

function handleTimeoutCodingChallenge(state: GameState): ReducerResult {
  const pending = state.pendingCodingChallenge
  if (!pending) return { state, events: [] }
  return handleSubmitCodingAnswer(state, pending.playerId, -1)
}
