import type { ColorGroup, GameConfig, Player, RentPhasePace, TeamId, Tile } from './types'

export const TEAM_IDS: readonly TeamId[] = ['team_1', 'team_2', 'team_3', 'team_4'] as const

export const TEAM_LABELS: Record<TeamId, string> = {
  team_1: 'Tim 1',
  team_2: 'Tim 2',
  team_3: 'Tim 3',
  team_4: 'Tim 4',
}

export const DEFAULT_TEAM_COLORS: Record<TeamId, string> = {
  team_1: '#ef4444', // Merah
  team_2: '#38bdf8', // Biru Langit
  team_3: '#22c55e', // Hijau
  team_4: '#facc15', // Kuning
}

export function normalizeTeamId(raw: unknown, fallbackIndex = 0): TeamId {
  if (raw === 'team_1' || raw === 'team_2' || raw === 'team_3' || raw === 'team_4') {
    return raw
  }
  return TEAM_IDS[Math.abs(Math.trunc(fallbackIndex)) % 2] ?? 'team_1'
}

export const BOARD_SIZE = 40
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 8
export const STARTING_CASH = 1500
export const GO_SALARY = 200
export const JAIL_TILE_ID = 10
export const JAIL_BAIL_COST = 50
export const RAILROAD_RENT_LEVELS = [35, 75, 150, 300] as const
export const UTILITY_DICE_MULTIPLIERS = [10, 20] as const
export const RENT_PHASE_PACE_BASE_ROUNDS: Record<RentPhasePace, number> = {
  fast: 5,
  medium: 10,
  eternal: 30,
}
export const RENT_PHASE_PACE_LABELS: Record<
  RentPhasePace,
  { name: string; emoji: string; schedule: string; description: string }
> = {
  fast: {
    name: 'Kilat',
    emoji: '⚡',
    schedule: 'Putaran #5 → #15 → #35 → #75',
    description: 'Tempo cepat: eskalasi sewa tiap jarak 5 putaran START (5 → 15 → 35 → 75).',
  },
  medium: {
    name: 'Seimbang',
    emoji: '⚖️',
    schedule: 'Putaran #10 → #30 → #70 → #150',
    description: 'Standar PolyVille: eskalasi sewa tiap jarak 10 putaran START (10 → 30 → 70 → 150).',
  },
  eternal: {
    name: 'Dinasti Abadi',
    emoji: '👑',
    schedule: 'Putaran #30 → #90 → #210 → #450',
    description: 'Marathon Sultan: eskalasi sewa jarak epik (30 → 90 → 210 → 450 putaran START).',
  },
}
export const RENT_PHASE_BASE_TURNS = RENT_PHASE_PACE_BASE_ROUNDS.eternal

export function getRentPhaseBaseRounds(pace: RentPhasePace = 'medium'): number {
  return RENT_PHASE_PACE_BASE_ROUNDS[pace] ?? RENT_PHASE_PACE_BASE_ROUNDS.medium
}

export function getRentPhaseStartTurn(
  rentPhase = 1,
  pace: RentPhasePace = 'medium',
): number {
  const safePhase = Number.isFinite(rentPhase) ? Math.max(1, Math.trunc(rentPhase)) : 1
  if (safePhase <= 1) return 1
  return getRentPhaseBaseRounds(pace) * (2 ** (safePhase - 1) - 1)
}

export function getRentPhaseFromTurn(
  roundNumber = 1,
  pace: RentPhasePace = 'medium',
): number {
  const safeTurn = Number.isFinite(roundNumber) ? Math.max(1, Math.trunc(roundNumber)) : 1
  let phase = 1
  while (safeTurn >= getRentPhaseStartTurn(phase + 1, pace)) {
    phase += 1
  }
  return phase
}

export const getRentPhaseStartRound = getRentPhaseStartTurn
export const getRentPhaseFromRound = getRentPhaseFromTurn

export function getBoardRoundFromPlayers(
  players: readonly Pick<Player, 'bankrupt' | 'laps'>[],
): number {
  const active = players.filter((p) => !p.bankrupt)
  const pool = active.length > 0 ? active : players
  if (pool.length === 0) return 1
  const minLaps = Math.min(...pool.map((p) => Math.max(0, Math.trunc(p.laps ?? 0))))
  return minLaps + 1
}

export function getRentPhaseMultiplier(rentPhase = 1): number {
  const safePhase = Number.isFinite(rentPhase) ? Math.max(1, Math.trunc(rentPhase)) : 1
  const tenths = 10 + Math.floor(((safePhase - 1) * 5) / 2)
  return tenths / 10
}

export function formatRentMultiplier(multiplier: number): string {
  return `${Number.isInteger(multiplier) ? multiplier : multiplier.toFixed(1)}×`
}

export const PLAYER_COLORS = [
  '#ef4444', // Merah
  '#38bdf8', // Biru Langit
  '#22c55e', // Hijau
  '#facc15', // Kuning
  '#a855f7', // Ungu
  '#ec4899', // Pink
  '#14b8a6', // Toska
  '#f97316', // Oranye
  '#2563eb', // Biru Royal
  '#84cc16', // Lime
  '#d946ef', // Magenta
  '#b45309', // Perunggu
] as const

export function pickUnusedColor(usedColors: Iterable<string>, preferred?: string): string {
  const used = new Set(Array.from(usedColors, (c) => c.toLowerCase()))
  if (preferred && !used.has(preferred.toLowerCase())) {
    return preferred
  }
  return (
    PLAYER_COLORS.find((c) => !used.has(c.toLowerCase())) ??
    PLAYER_COLORS[used.size % PLAYER_COLORS.length]
  )
}

export const DEFAULT_GAME_CONFIG: GameConfig = {
  startingCash: STARTING_CASH,
  goSalary: GO_SALARY,
  jailBailCost: JAIL_BAIL_COST,
  auctionEnabled: true,
  doubleGoBonus: false,
  freeParkingJackpot: true,
  firstRoundSafe: true,
  rollForOrder: true,
  countryBuyFirst: true,
  skillsEnabled: true,
  skillDraftMode: 'pick',
  investorCardsEnabled: true,
  rentPhasePace: 'medium',
  teamMode: false,
}

export function normalizeGameConfig(partial?: Partial<GameConfig>): GameConfig {
  const clampInt = (val: unknown, fallback: number, min: number, max: number) => {
    const num = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback
    return Math.max(min, Math.min(max, num))
  }
  return {
    startingCash: clampInt(partial?.startingCash, DEFAULT_GAME_CONFIG.startingCash, 200, 50000),
    goSalary: clampInt(partial?.goSalary, DEFAULT_GAME_CONFIG.goSalary, 0, 10000),
    jailBailCost: clampInt(partial?.jailBailCost, DEFAULT_GAME_CONFIG.jailBailCost, 0, 5000),
    auctionEnabled:
      typeof partial?.auctionEnabled === 'boolean'
        ? partial.auctionEnabled
        : DEFAULT_GAME_CONFIG.auctionEnabled,
    doubleGoBonus:
      typeof partial?.doubleGoBonus === 'boolean'
        ? partial.doubleGoBonus
        : DEFAULT_GAME_CONFIG.doubleGoBonus,
    freeParkingJackpot:
      typeof partial?.freeParkingJackpot === 'boolean'
        ? partial.freeParkingJackpot
        : DEFAULT_GAME_CONFIG.freeParkingJackpot,
    firstRoundSafe:
      typeof partial?.firstRoundSafe === 'boolean'
        ? partial.firstRoundSafe
        : DEFAULT_GAME_CONFIG.firstRoundSafe,
    rollForOrder:
      typeof partial?.rollForOrder === 'boolean'
        ? partial.rollForOrder
        : DEFAULT_GAME_CONFIG.rollForOrder,
    countryBuyFirst:
      typeof partial?.countryBuyFirst === 'boolean'
        ? partial.countryBuyFirst
        : DEFAULT_GAME_CONFIG.countryBuyFirst,
    skillsEnabled:
      typeof partial?.skillsEnabled === 'boolean'
        ? partial.skillsEnabled
        : DEFAULT_GAME_CONFIG.skillsEnabled,
    skillDraftMode:
      partial?.skillDraftMode === 'random' || partial?.skillDraftMode === 'pick'
        ? partial.skillDraftMode
        : DEFAULT_GAME_CONFIG.skillDraftMode,
    investorCardsEnabled:
      typeof partial?.investorCardsEnabled === 'boolean'
        ? partial.investorCardsEnabled
        : DEFAULT_GAME_CONFIG.investorCardsEnabled,
    rentPhasePace:
      partial?.rentPhasePace === 'fast' ||
      partial?.rentPhasePace === 'medium' ||
      partial?.rentPhasePace === 'eternal'
        ? partial.rentPhasePace
        : DEFAULT_GAME_CONFIG.rentPhasePace,
    teamMode:
      typeof partial?.teamMode === 'boolean'
        ? partial.teamMode
        : DEFAULT_GAME_CONFIG.teamMode,
  }
}

export const COLOR_GROUP_HEX: Record<ColorGroup, string> = {
  brown: '#a15324',
  lightBlue: '#0ea5e9',
  pink: '#ec4899',
  orange: '#f97316',
  red: '#ef4444',
  yellow: '#facc15',
  green: '#22c55e',
  darkBlue: '#2563eb',
}

export const COLOR_GROUP_LABELS: Record<ColorGroup, string> = {
  brown: 'Cokelat (Vietnam)',
  lightBlue: 'Biru Muda (Thailand)',
  pink: 'Pink (Malaysia)',
  orange: 'Oranye (Indonesia)',
  red: 'Merah (Tiongkok)',
  yellow: 'Kuning (Korea Selatan)',
  green: 'Hijau (Jepang)',
  darkBlue: 'Biru Tua (Singapura)',
}

export function matchesTileSearchQuery(
  tile: Tile,
  rawQuery: string,
  extraText?: string,
): boolean {
  const q = rawQuery.trim().toLowerCase()
  if (!q) return true
  const groupLabel = tile.group ? COLOR_GROUP_LABELS[tile.group].toLowerCase() : ''
  const groupKey = tile.group ? tile.group.toLowerCase() : ''
  const typeLabel =
    tile.type === 'railroad' ? 'bandara' : tile.type === 'utility' ? 'utilitas' : ''
  const haystack =
    `${tile.id} #${tile.id} ${tile.name} ${tile.shortName} ${groupLabel} ${groupKey} ${typeLabel} ${extraText ?? ''}`.toLowerCase()
  return haystack.includes(q)
}

export const BOARD_TILES: readonly Tile[] = [
  {
    id: 0,
    name: 'BERANGKAT (MULAI)',
    shortName: 'MULAI',
    type: 'go',
    image: '/landmarks/tile-00-start.webp',
  },
  {
    id: 1,
    name: 'Negara Vietnam',
    shortName: 'Vietnam',
    type: 'property',
    group: 'brown',
    countryCode: 'vn',
    isCountryHub: true,
    image: '/landmarks/tile-01-vietnam.webp',
    price: 60,
    baseRent: 2,
    rentLevels: [2, 10, 30, 90, 160, 250],
    houseCost: 50,
    mortgageValue: 30,
  },
  {
    id: 2,
    name: 'Paspor Traveling',
    shortName: 'Paspor',
    type: 'community_chest',
    image: '/landmarks/tile-02-paspor.webp',
  },
  {
    id: 3,
    name: 'Teluk Ha Long',
    shortName: 'Ha Long',
    type: 'property',
    group: 'brown',
    countryCode: 'vn',
    image: '/landmarks/tile-03-halong.webp',
    price: 60,
    baseRent: 4,
    rentLevels: [4, 20, 60, 180, 320, 450],
    houseCost: 50,
    mortgageValue: 30,
  },
  {
    id: 4,
    name: 'Bea Cukai',
    shortName: 'Bea Cukai',
    type: 'tax',
    taxAmount: 200,
    image: '/landmarks/tile-04-beacukai.webp',
  },
  {
    id: 5,
    name: 'Bandara Soekarno-Hatta',
    shortName: 'Bandara Soetta',
    type: 'railroad',
    image: '/landmarks/tile-05-soetta.webp',
    price: 200,
    baseRent: 35,
    mortgageValue: 100,
  },
  {
    id: 6,
    name: 'Negara Thailand',
    shortName: 'Thailand',
    type: 'property',
    group: 'lightBlue',
    countryCode: 'th',
    isCountryHub: true,
    image: '/landmarks/tile-06-thailand.webp',
    price: 100,
    baseRent: 6,
    rentLevels: [6, 30, 90, 270, 400, 550],
    houseCost: 50,
    mortgageValue: 50,
  },
  {
    id: 7,
    name: 'Kartu Undian',
    shortName: 'Undian',
    type: 'chance',
    image: '/landmarks/tile-07-undian.webp',
  },
  {
    id: 8,
    name: 'Wat Arun',
    shortName: 'Wat Arun',
    type: 'property',
    group: 'lightBlue',
    countryCode: 'th',
    image: '/landmarks/tile-08-watarun.webp',
    price: 100,
    baseRent: 6,
    rentLevels: [6, 30, 90, 270, 400, 550],
    houseCost: 50,
    mortgageValue: 50,
  },
  {
    id: 9,
    name: 'Pulau Phi Phi',
    shortName: 'Phi Phi',
    type: 'property',
    group: 'lightBlue',
    countryCode: 'th',
    image: '/landmarks/tile-09-phiphi.webp',
    price: 120,
    baseRent: 8,
    rentLevels: [8, 40, 100, 300, 450, 600],
    houseCost: 50,
    mortgageValue: 60,
  },
  {
    id: 10,
    name: 'Penjara (Hanya Lewat)',
    shortName: 'PENJARA',
    type: 'jail',
    image: '/landmarks/tile-10-imigrasi.webp',
  },
  {
    id: 11,
    name: 'Negara Malaysia',
    shortName: 'Malaysia',
    type: 'property',
    group: 'pink',
    countryCode: 'my',
    isCountryHub: true,
    image: '/landmarks/tile-11-malaysia.webp',
    price: 140,
    baseRent: 10,
    rentLevels: [10, 50, 150, 450, 625, 750],
    houseCost: 100,
    mortgageValue: 70,
  },
  {
    id: 12,
    name: 'Listrik Tenaga Surya',
    shortName: 'Listrik',
    type: 'utility',
    image: '/landmarks/tile-12-listrik.webp',
    price: 150,
    baseRent: 35,
    mortgageValue: 75,
  },
  {
    id: 13,
    name: 'Menara Petronas',
    shortName: 'Petronas',
    type: 'property',
    group: 'pink',
    countryCode: 'my',
    image: '/landmarks/tile-13-petronas.webp',
    price: 140,
    baseRent: 10,
    rentLevels: [10, 50, 150, 450, 625, 750],
    houseCost: 100,
    mortgageValue: 70,
  },
  {
    id: 14,
    name: 'Batu Caves',
    shortName: 'Batu Caves',
    type: 'property',
    group: 'pink',
    countryCode: 'my',
    image: '/landmarks/tile-14-batucaves.webp',
    price: 160,
    baseRent: 12,
    rentLevels: [12, 60, 180, 500, 700, 900],
    houseCost: 100,
    mortgageValue: 80,
  },
  {
    id: 15,
    name: 'Bandara Changi',
    shortName: 'Changi',
    type: 'railroad',
    image: '/landmarks/tile-15-changi.webp',
    price: 200,
    baseRent: 35,
    mortgageValue: 100,
  },
  {
    id: 16,
    name: 'Negara Indonesia',
    shortName: 'Indonesia',
    type: 'property',
    group: 'orange',
    countryCode: 'id',
    isCountryHub: true,
    image: '/landmarks/tile-16-indonesia.webp',
    price: 180,
    baseRent: 14,
    rentLevels: [14, 70, 200, 550, 750, 950],
    houseCost: 100,
    mortgageValue: 90,
  },
  {
    id: 17,
    name: 'Paspor Traveling',
    shortName: 'Paspor',
    type: 'community_chest',
    image: '/landmarks/tile-02-paspor.webp',
  },
  {
    id: 18,
    name: 'Candi Borobudur',
    shortName: 'Borobudur',
    type: 'property',
    group: 'orange',
    countryCode: 'id',
    image: '/landmarks/tile-18-borobudur.webp',
    price: 180,
    baseRent: 14,
    rentLevels: [14, 70, 200, 550, 750, 950],
    houseCost: 100,
    mortgageValue: 90,
  },
  {
    id: 19,
    name: 'Raja Ampat',
    shortName: 'Raja Ampat',
    type: 'property',
    group: 'orange',
    countryCode: 'id',
    image: '/landmarks/tile-19-rajaampat.webp',
    price: 200,
    baseRent: 16,
    rentLevels: [16, 80, 220, 600, 800, 1000],
    houseCost: 100,
    mortgageValue: 100,
  },
  {
    id: 20,
    name: 'Transit Bebas',
    shortName: 'TRANSIT',
    type: 'free_parking',
    image: '/landmarks/tile-20-transit.webp',
  },
  {
    id: 21,
    name: 'Negara Tiongkok',
    shortName: 'Tiongkok',
    type: 'property',
    group: 'red',
    countryCode: 'cn',
    isCountryHub: true,
    image: '/landmarks/tile-21-china.webp',
    price: 220,
    baseRent: 18,
    rentLevels: [18, 90, 250, 700, 875, 1050],
    houseCost: 150,
    mortgageValue: 110,
  },
  {
    id: 22,
    name: 'Kartu Undian',
    shortName: 'Undian',
    type: 'chance',
    image: '/landmarks/tile-07-undian.webp',
  },
  {
    id: 23,
    name: 'Tembok Besar',
    shortName: 'Tembok Bsr',
    type: 'property',
    group: 'red',
    countryCode: 'cn',
    image: '/landmarks/tile-23-greatwall.webp',
    price: 220,
    baseRent: 18,
    rentLevels: [18, 90, 250, 700, 875, 1050],
    houseCost: 150,
    mortgageValue: 110,
  },
  {
    id: 24,
    name: 'Kota Terlarang',
    shortName: 'Terlarang',
    type: 'property',
    group: 'red',
    countryCode: 'cn',
    image: '/landmarks/tile-24-forbiddencity.webp',
    price: 240,
    baseRent: 20,
    rentLevels: [20, 100, 300, 750, 925, 1100],
    houseCost: 150,
    mortgageValue: 120,
  },
  {
    id: 25,
    name: 'Bandara Incheon',
    shortName: 'Incheon',
    type: 'railroad',
    image: '/landmarks/tile-25-incheon.webp',
    price: 200,
    baseRent: 35,
    mortgageValue: 100,
  },
  {
    id: 26,
    name: 'Negara Korea Selatan',
    shortName: 'Korsel',
    type: 'property',
    group: 'yellow',
    countryCode: 'kr',
    isCountryHub: true,
    image: '/landmarks/tile-26-korea.webp',
    price: 260,
    baseRent: 22,
    rentLevels: [22, 110, 330, 800, 975, 1150],
    houseCost: 150,
    mortgageValue: 130,
  },
  {
    id: 27,
    name: 'Menara N Seoul',
    shortName: 'N Seoul',
    type: 'property',
    group: 'yellow',
    countryCode: 'kr',
    image: '/landmarks/tile-27-nseoul.webp',
    price: 260,
    baseRent: 22,
    rentLevels: [22, 110, 330, 800, 975, 1150],
    houseCost: 150,
    mortgageValue: 130,
  },
  {
    id: 28,
    name: 'Air Bersih Asia',
    shortName: 'Air Bersih',
    type: 'utility',
    image: '/landmarks/tile-28-air.webp',
    price: 150,
    baseRent: 35,
    mortgageValue: 75,
  },
  {
    id: 29,
    name: 'Istana Gyeongbokgung',
    shortName: 'Gyeongbok',
    type: 'property',
    group: 'yellow',
    countryCode: 'kr',
    image: '/landmarks/tile-29-gyeongbok.webp',
    price: 280,
    baseRent: 24,
    rentLevels: [24, 120, 360, 850, 1025, 1200],
    houseCost: 150,
    mortgageValue: 140,
  },
  {
    id: 30,
    name: 'Masuk Penjara',
    shortName: 'MASUK PENJARA',
    type: 'go_to_jail',
    image: '/landmarks/tile-30-ditahan.webp',
  },
  {
    id: 31,
    name: 'Negara Jepang',
    shortName: 'Jepang',
    type: 'property',
    group: 'green',
    countryCode: 'jp',
    isCountryHub: true,
    image: '/landmarks/tile-31-japan.webp',
    price: 300,
    baseRent: 26,
    rentLevels: [26, 130, 390, 900, 1100, 1275],
    houseCost: 200,
    mortgageValue: 150,
  },
  {
    id: 32,
    name: 'Gunung Fuji',
    shortName: 'Gn. Fuji',
    type: 'property',
    group: 'green',
    countryCode: 'jp',
    image: '/landmarks/tile-32-fuji.webp',
    price: 300,
    baseRent: 26,
    rentLevels: [26, 130, 390, 900, 1100, 1275],
    houseCost: 200,
    mortgageValue: 150,
  },
  {
    id: 33,
    name: 'Paspor Traveling',
    shortName: 'Paspor',
    type: 'community_chest',
    image: '/landmarks/tile-02-paspor.webp',
  },
  {
    id: 34,
    name: 'Persimpangan Shibuya',
    shortName: 'Shibuya',
    type: 'property',
    group: 'green',
    countryCode: 'jp',
    image: '/landmarks/tile-34-shibuya.webp',
    price: 320,
    baseRent: 28,
    rentLevels: [28, 150, 450, 1000, 1200, 1400],
    houseCost: 200,
    mortgageValue: 160,
  },
  {
    id: 35,
    name: 'Bandara Haneda',
    shortName: 'Haneda',
    type: 'railroad',
    image: '/landmarks/tile-35-haneda.webp',
    price: 200,
    baseRent: 35,
    mortgageValue: 100,
  },
  {
    id: 36,
    name: 'Kartu Undian',
    shortName: 'Undian',
    type: 'chance',
    image: '/landmarks/tile-07-undian.webp',
  },
  {
    id: 37,
    name: 'Negara Singapura',
    shortName: 'Singapura',
    type: 'property',
    group: 'darkBlue',
    countryCode: 'sg',
    isCountryHub: true,
    image: '/landmarks/tile-37-singapore.webp',
    price: 350,
    baseRent: 35,
    rentLevels: [35, 175, 500, 1100, 1300, 1500],
    houseCost: 200,
    mortgageValue: 175,
  },
  {
    id: 38,
    name: 'Pajak Wisata',
    shortName: 'Pajak $100',
    type: 'tax',
    taxAmount: 100,
    image: '/landmarks/tile-38-pajak.webp',
  },
  {
    id: 39,
    name: 'Marina Bay Sands',
    shortName: 'Marina Bay',
    type: 'property',
    group: 'darkBlue',
    countryCode: 'sg',
    image: '/landmarks/tile-39-marinabay.webp',
    price: 400,
    baseRent: 50,
    rentLevels: [50, 200, 600, 1400, 1700, 2000],
    houseCost: 200,
    mortgageValue: 200,
  },
]

export function isOwnableTile(tile: Tile): boolean {
  return tile.type === 'property' || tile.type === 'railroad' || tile.type === 'utility'
}

export function getTileById(tileId: number): Tile {
  const tile = BOARD_TILES[tileId]
  if (!tile) {
    throw new Error(`Invalid tile id: ${tileId}`)
  }
  return tile
}

export function getCountryHubForTile(tile: Tile): Tile | null {
  if (!tile.group || tile.isCountryHub) return null
  return BOARD_TILES.find((t) => t.group === tile.group && t.isCountryHub) ?? null
}

export function isTileLockedByCountryBuyFirst(
  tile: Tile,
  owners: Record<number, string>,
  countryBuyFirst: boolean,
): Tile | null {
  if (!countryBuyFirst) return null
  const hub = getCountryHubForTile(tile)
  if (!hub || owners[hub.id]) return null
  return hub
}
