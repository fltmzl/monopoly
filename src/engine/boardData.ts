import type { BoardPreset, ColorGroup, GameConfig, Player, RentPhasePace, TeamId, Tile } from './types'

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
  boardPreset: 'standard_40',
  startingCash: STARTING_CASH,
  goSalary: GO_SALARY,
  jailBailCost: JAIL_BAIL_COST,
  auctionEnabled: true,
  doubleGoBonus: true,
  freeParkingJackpot: true,
  firstRoundSafe: true,
  rollForOrder: true,
  countryBuyFirst: true,
  skillsEnabled: true,
  skillDraftMode: 'pick',
  investorCardsEnabled: true,
  rentPhasePace: 'medium',
  teamMode: false,
  duelEnabled: true,
  codingEnabled: false,
}

export function getPresetEconomyDefaults(preset: BoardPreset): {
  startingCash: number
  goSalary: number
} {
  return preset === 'mega_56' || preset === 'jateng_56'
    ? { startingCash: 2000, goSalary: 400 }
    : { startingCash: STARTING_CASH, goSalary: GO_SALARY }
}

export function normalizeGameConfig(partial?: Partial<GameConfig>): GameConfig {
  const clampInt = (val: unknown, fallback: number, min: number, max: number) => {
    const num = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback
    return Math.max(min, Math.min(max, num))
  }
  const boardPreset: BoardPreset =
    partial?.boardPreset === 'mega_56' ||
    partial?.boardPreset === 'jateng_56' ||
    partial?.boardPreset === 'standard_40'
      ? partial.boardPreset
      : (DEFAULT_GAME_CONFIG.boardPreset ?? 'standard_40')
  const economyDefaults = getPresetEconomyDefaults(boardPreset)
  return {
    boardPreset,
    startingCash: clampInt(partial?.startingCash, economyDefaults.startingCash, 200, 50000),
    goSalary: clampInt(partial?.goSalary, economyDefaults.goSalary, 0, 10000),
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
    duelEnabled:
      typeof partial?.duelEnabled === 'boolean'
        ? partial.duelEnabled
        : DEFAULT_GAME_CONFIG.duelEnabled,
    codingEnabled:
      typeof partial?.codingEnabled === 'boolean'
        ? partial.codingEnabled
        : DEFAULT_GAME_CONFIG.codingEnabled,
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
  teal: '#14b8a6',
  violet: '#8b5cf6',
  amber: '#f59e0b',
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
  teal: 'Toska (Kamboja)',
  violet: 'Ungu (India)',
  amber: 'Emas (Uni Emirat Arab)',
}

export const JATENG_COLOR_GROUP_LABELS: Record<ColorGroup, string> = {
  brown: 'Cokelat (Brebes)',
  teal: 'Toska (Pemalang)',
  lightBlue: 'Biru Muda (Pekalongan)',
  pink: 'Pink (Cilacap)',
  violet: 'Ungu (Kebumen)',
  orange: 'Oranye (Kudus)',
  red: 'Merah (Magelang)',
  yellow: 'Kuning (Semarang)',
  green: 'Hijau (Solo)',
  amber: 'Emas (Yogyakarta)',
  darkBlue: 'Biru Tua (Purwokerto)',
}

export function getColorGroupLabel(
  group: ColorGroup,
  configOrPreset?: Partial<GameConfig> | BoardPreset | null,
): string {
  if (getBoardPreset(configOrPreset) === 'jateng_56') {
    return JATENG_COLOR_GROUP_LABELS[group] ?? COLOR_GROUP_LABELS[group]
  }
  return COLOR_GROUP_LABELS[group]
}

export function matchesTileSearchQuery(
  tile: Tile,
  rawQuery: string,
  extraText?: string,
): boolean {
  const q = rawQuery.trim().toLowerCase()
  if (!q) return true
  const groupLabel = tile.group
    ? `${COLOR_GROUP_LABELS[tile.group]} ${JATENG_COLOR_GROUP_LABELS[tile.group]}`.toLowerCase()
    : ''
  const groupKey = tile.group ? tile.group.toLowerCase() : ''
  const typeLabel =
    tile.type === 'railroad'
      ? 'bandara'
      : tile.type === 'utility'
        ? 'utilitas'
        : tile.type === 'toll_bridge'
          ? 'jembatan tol'
          : tile.type === 'commercial_hub'
            ? 'mall komersial'
            : tile.type === 'monument'
              ? 'monumen dunia'
              : ''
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

const cloneWithId = (src: Tile, id: number): Tile => ({ ...src, id })
const srcTile = (id: number): Tile => BOARD_TILES[id]

export const MEGA_BOARD_TILES: readonly Tile[] = [
  // SISI 1 (0..13) - Sudut #0 MULAI
  cloneWithId(srcTile(0), 0),
  cloneWithId(srcTile(1), 1), // Vietnam
  cloneWithId(srcTile(2), 2), // Paspor
  cloneWithId(srcTile(3), 3), // Ha Long
  {
    id: 4,
    name: 'Negara Kamboja',
    shortName: 'Kamboja',
    type: 'property',
    group: 'teal',
    countryCode: 'kh',
    isCountryHub: true,
    image: '/landmarks/tile-mega-cambodia.webp',
    price: 80,
    baseRent: 4,
    rentLevels: [4, 20, 60, 180, 320, 450],
    houseCost: 50,
    mortgageValue: 40,
  },
  {
    id: 5,
    name: 'Angkor Wat',
    shortName: 'Angkor Wat',
    type: 'property',
    group: 'teal',
    countryCode: 'kh',
    image: '/landmarks/tile-mega-angkorwat.webp',
    price: 90,
    baseRent: 5,
    rentLevels: [5, 25, 75, 225, 360, 500],
    houseCost: 50,
    mortgageValue: 45,
  },
  cloneWithId(srcTile(4), 6), // Bea Cukai
  cloneWithId(srcTile(5), 7), // Bandara Soetta
  {
    id: 8,
    name: 'Balai Lelang Global',
    shortName: 'Lelang Global',
    type: 'global_auction',
    image: '/landmarks/tile-mega-auction.webp',
  },
  cloneWithId(srcTile(6), 9), // Thailand
  cloneWithId(srcTile(7), 10), // Undian
  cloneWithId(srcTile(8), 11), // Wat Arun
  {
    id: 12,
    name: 'Jembatan Tol Selat',
    shortName: 'Jembatan Tol',
    type: 'toll_bridge',
    image: '/landmarks/tile-mega-tollbridge.webp',
    price: 500,
    baseRent: 100,
    mortgageValue: 250,
  },
  cloneWithId(srcTile(9), 13), // Phi Phi

  // SISI 2 (14..27) - Sudut #14 PENJARA
  cloneWithId(srcTile(10), 14), // Penjara
  cloneWithId(srcTile(11), 15), // Malaysia
  cloneWithId(srcTile(12), 16), // Listrik
  cloneWithId(srcTile(13), 17), // Petronas
  cloneWithId(srcTile(14), 18), // Batu Caves
  cloneWithId(srcTile(15), 19), // Bandara Changi
  {
    id: 20,
    name: 'Negara India',
    shortName: 'India',
    type: 'property',
    group: 'violet',
    countryCode: 'in',
    isCountryHub: true,
    image: '/landmarks/tile-mega-india.webp',
    price: 170,
    baseRent: 12,
    rentLevels: [12, 60, 180, 500, 700, 900],
    houseCost: 100,
    mortgageValue: 85,
  },
  {
    id: 21,
    name: 'Taj Mahal',
    shortName: 'Taj Mahal',
    type: 'property',
    group: 'violet',
    countryCode: 'in',
    image: '/landmarks/tile-mega-tajmahal.webp',
    price: 170,
    baseRent: 12,
    rentLevels: [12, 60, 180, 500, 700, 900],
    houseCost: 100,
    mortgageValue: 85,
  },
  {
    id: 22,
    name: 'Hawa Mahal (Jaipur)',
    shortName: 'Jaipur',
    type: 'property',
    group: 'violet',
    countryCode: 'in',
    image: '/landmarks/tile-mega-jaipur.webp',
    price: 180,
    baseRent: 14,
    rentLevels: [14, 70, 200, 550, 750, 950],
    houseCost: 100,
    mortgageValue: 90,
  },
  cloneWithId(srcTile(16), 23), // Indonesia
  cloneWithId(srcTile(17), 24), // Paspor
  cloneWithId(srcTile(18), 25), // Borobudur
  {
    id: 26,
    name: 'Grand Asia Mall',
    shortName: 'Asia Mall',
    type: 'commercial_hub',
    image: '/landmarks/tile-mega-mall.webp',
    price: 250,
    baseRent: 60,
    rentLevels: [60, 170, 350, 600, 600, 600],
    houseCost: 150,
    mortgageValue: 125,
  },
  cloneWithId(srcTile(19), 27), // Raja Ampat

  // SISI 3 (28..41) - Sudut #28 TRANSIT BEBAS
  cloneWithId(srcTile(20), 28), // Transit Bebas
  cloneWithId(srcTile(21), 29), // Tiongkok
  cloneWithId(srcTile(22), 30), // Undian
  cloneWithId(srcTile(23), 31), // Tembok Besar
  cloneWithId(srcTile(24), 32), // Kota Terlarang
  {
    id: 33,
    name: 'Zona Festival',
    shortName: 'Festival 1.5×',
    type: 'festival_zone',
    image: '/landmarks/tile-mega-festival.webp',
  },
  cloneWithId(srcTile(33), 34), // Paspor ekstra
  cloneWithId(srcTile(25), 35), // Bandara Incheon
  cloneWithId(srcTile(26), 36), // Korea Selatan
  {
    id: 37,
    name: 'Zona Ekonomi Wilayah',
    shortName: 'Ekonomi Sisi',
    type: 'district_economy',
    image: '/landmarks/tile-mega-economy.webp',
  },
  cloneWithId(srcTile(27), 38), // N Seoul
  cloneWithId(srcTile(28), 39), // Air Bersih
  cloneWithId(srcTile(36), 40), // Undian ekstra
  cloneWithId(srcTile(29), 41), // Gyeongbokgung

  // SISI 4 (42..55) - Sudut #42 MASUK PENJARA
  cloneWithId(srcTile(30), 42), // Masuk Penjara
  cloneWithId(srcTile(31), 43), // Jepang
  cloneWithId(srcTile(32), 44), // Gn. Fuji
  cloneWithId(srcTile(33), 45), // Paspor
  cloneWithId(srcTile(34), 46), // Shibuya
  cloneWithId(srcTile(35), 47), // Bandara Haneda
  {
    id: 48,
    name: 'Negara Uni Emirat Arab',
    shortName: 'UEA',
    type: 'property',
    group: 'amber',
    countryCode: 'ae',
    isCountryHub: true,
    image: '/landmarks/tile-mega-uae.webp',
    price: 340,
    baseRent: 30,
    rentLevels: [30, 150, 450, 1000, 1200, 1400],
    houseCost: 200,
    mortgageValue: 170,
  },
  {
    id: 49,
    name: 'Burj Khalifa',
    shortName: 'Burj Khalifa',
    type: 'property',
    group: 'amber',
    countryCode: 'ae',
    image: '/landmarks/tile-mega-burjkhalifa.webp',
    price: 340,
    baseRent: 30,
    rentLevels: [30, 150, 450, 1000, 1200, 1400],
    houseCost: 200,
    mortgageValue: 170,
  },
  {
    id: 50,
    name: 'Palm Jumeirah',
    shortName: 'Palm Jumeirah',
    type: 'property',
    group: 'amber',
    countryCode: 'ae',
    image: '/landmarks/tile-mega-palmjumeirah.webp',
    price: 360,
    baseRent: 32,
    rentLevels: [32, 165, 480, 1050, 1250, 1450],
    houseCost: 200,
    mortgageValue: 180,
  },
  cloneWithId(srcTile(36), 51), // Undian
  cloneWithId(srcTile(37), 52), // Singapura
  cloneWithId(srcTile(38), 53), // Pajak Wisata
  {
    id: 54,
    name: 'Monumen Keajaiban Dunia',
    shortName: 'Monumen Dunia',
    type: 'monument',
    image: '/landmarks/tile-mega-monument.webp',
    price: 200,
    baseRent: 200,
    mortgageValue: 100,
  },
  cloneWithId(srcTile(39), 55), // Marina Bay Sands
]

// Peta Mega 56 Petak — JAWA TENGAH (dengan Purwokerto sebagai properti paling mahal!)
export const JATENG_BOARD_TILES: readonly Tile[] = [
  // SISI 1 (0..13) — Pantura Barat & Pesisir Utara Barat
  cloneWithId(srcTile(0), 0), // BERANGKAT (MULAI)
  {
    id: 1,
    name: 'Kota Brebes',
    shortName: 'Brebes',
    type: 'property',
    group: 'brown',
    countryCode: 'jt_brebes',
    isCountryHub: true,
    image: '/landmarks/jateng/jt-01-brebes.webp',
    price: 60,
    baseRent: 2,
    rentLevels: [2, 10, 30, 90, 160, 250],
    houseCost: 50,
    mortgageValue: 30,
  },
  cloneWithId(srcTile(2), 2), // Paspor Traveling
  {
    id: 3,
    name: 'Telaga Renjeng Brebes',
    shortName: 'Telaga Renjeng',
    type: 'property',
    group: 'brown',
    countryCode: 'jt_brebes',
    image: '/landmarks/jateng/jt-01-brebes.webp',
    price: 60,
    baseRent: 4,
    rentLevels: [4, 20, 60, 180, 320, 450],
    houseCost: 50,
    mortgageValue: 30,
  },
  {
    id: 4,
    name: 'Kota Pemalang',
    shortName: 'Pemalang',
    type: 'property',
    group: 'teal',
    countryCode: 'jt_pemalang',
    isCountryHub: true,
    image: '/landmarks/jateng/jt-04-pemalang.webp',
    price: 80,
    baseRent: 4,
    rentLevels: [4, 20, 60, 180, 320, 450],
    houseCost: 50,
    mortgageValue: 40,
  },
  {
    id: 5,
    name: 'Pantai Widuri',
    shortName: 'Widuri',
    type: 'property',
    group: 'teal',
    countryCode: 'jt_pemalang',
    image: '/landmarks/jateng/jt-05-widuri.webp',
    price: 90,
    baseRent: 5,
    rentLevels: [5, 25, 75, 225, 360, 500],
    houseCost: 50,
    mortgageValue: 45,
  },
  {
    id: 6,
    name: 'Pajak Daerah Jateng',
    shortName: 'Pajak Daerah',
    type: 'tax',
    image: '/landmarks/tile-04-beacukai.webp',
    taxAmount: 200,
  },
  {
    id: 7,
    name: 'Bandara Jenderal Soedirman',
    shortName: 'B. Soedirman',
    type: 'railroad',
    image: '/landmarks/jateng/jt-07-soedirman.webp',
    price: 200,
    baseRent: 25,
    mortgageValue: 100,
  },
  {
    id: 8,
    name: 'Balai Lelang Jateng',
    shortName: 'Lelang Jateng',
    type: 'global_auction',
    image: '/landmarks/tile-mega-auction.webp',
  },
  {
    id: 9,
    name: 'Kota Pekalongan',
    shortName: 'Pekalongan',
    type: 'property',
    group: 'lightBlue',
    countryCode: 'jt_pekalongan',
    isCountryHub: true,
    image: '/landmarks/jateng/jt-09-kotapekalongan.webp',
    price: 100,
    baseRent: 6,
    rentLevels: [6, 30, 90, 270, 400, 550],
    houseCost: 50,
    mortgageValue: 50,
  },
  cloneWithId(srcTile(7), 10), // Kartu Undian
  {
    id: 11,
    name: 'Museum Batik Pekalongan',
    shortName: 'Museum Batik',
    type: 'property',
    group: 'lightBlue',
    countryCode: 'jt_pekalongan',
    image: '/landmarks/jateng/jt-09-pekalongan.webp',
    price: 100,
    baseRent: 6,
    rentLevels: [6, 30, 90, 270, 400, 550],
    houseCost: 50,
    mortgageValue: 50,
  },
  {
    id: 12,
    name: 'Tol Trans-Jawa Pejagan',
    shortName: 'Tol Pejagan',
    type: 'toll_bridge',
    image: '/landmarks/tile-mega-tollbridge.webp',
    price: 500,
    baseRent: 100,
    mortgageValue: 250,
  },
  {
    id: 13,
    name: 'Pantai Slamaran',
    shortName: 'Slamaran',
    type: 'property',
    group: 'lightBlue',
    countryCode: 'jt_pekalongan',
    image: '/landmarks/jateng/jt-13-slamaran.webp',
    price: 120,
    baseRent: 8,
    rentLevels: [8, 40, 100, 300, 450, 600],
    houseCost: 50,
    mortgageValue: 60,
  },

  // SISI 2 (14..27) — Cilacap, Kebumen & Kudus-Karimunjawa
  cloneWithId(srcTile(10), 14), // Penjara
  {
    id: 15,
    name: 'Kota Cilacap',
    shortName: 'Cilacap',
    type: 'property',
    group: 'pink',
    countryCode: 'jt_cilacap',
    isCountryHub: true,
    image: '/landmarks/jateng/jt-15-cilacap.webp',
    price: 140,
    baseRent: 10,
    rentLevels: [10, 50, 150, 450, 625, 750],
    houseCost: 100,
    mortgageValue: 70,
  },
  {
    id: 16,
    name: 'PLN Jawa Tengah',
    shortName: 'PLN Jateng',
    type: 'utility',
    image: '/landmarks/tile-12-listrik.webp',
    price: 150,
    mortgageValue: 75,
  },
  {
    id: 17,
    name: 'Pantai Teluk Penyu',
    shortName: 'Teluk Penyu',
    type: 'property',
    group: 'pink',
    countryCode: 'jt_cilacap',
    image: '/landmarks/jateng/jt-17-telukpenyu.webp',
    price: 140,
    baseRent: 10,
    rentLevels: [10, 50, 150, 450, 625, 750],
    houseCost: 100,
    mortgageValue: 70,
  },
  {
    id: 18,
    name: 'Benteng Pendem',
    shortName: 'Benteng Pendem',
    type: 'property',
    group: 'pink',
    countryCode: 'jt_cilacap',
    image: '/landmarks/jateng/jt-18-benteng.webp',
    price: 160,
    baseRent: 12,
    rentLevels: [12, 60, 180, 500, 700, 900],
    houseCost: 100,
    mortgageValue: 80,
  },
  {
    id: 19,
    name: 'Bandara Ahmad Yani',
    shortName: 'B. Ahmad Yani',
    type: 'railroad',
    image: '/landmarks/jateng/jt-19-ahmadyani.webp',
    price: 200,
    baseRent: 25,
    mortgageValue: 100,
  },
  {
    id: 20,
    name: 'Kota Kebumen',
    shortName: 'Kebumen',
    type: 'property',
    group: 'violet',
    countryCode: 'jt_kebumen',
    isCountryHub: true,
    image: '/landmarks/jateng/jt-20-kebumen.webp',
    price: 170,
    baseRent: 12,
    rentLevels: [12, 60, 180, 500, 700, 900],
    houseCost: 100,
    mortgageValue: 85,
  },
  {
    id: 21,
    name: 'Pantai Menganti',
    shortName: 'P. Menganti',
    type: 'property',
    group: 'violet',
    countryCode: 'jt_kebumen',
    image: '/landmarks/jateng/jt-21-menganti.webp',
    price: 170,
    baseRent: 12,
    rentLevels: [12, 60, 180, 500, 700, 900],
    houseCost: 100,
    mortgageValue: 85,
  },
  {
    id: 22,
    name: 'Goa Jatijajar',
    shortName: 'Goa Jatijajar',
    type: 'property',
    group: 'violet',
    countryCode: 'jt_kebumen',
    image: '/landmarks/jateng/jt-22-jatijajar.webp',
    price: 180,
    baseRent: 14,
    rentLevels: [14, 70, 200, 550, 750, 950],
    houseCost: 100,
    mortgageValue: 90,
  },
  {
    id: 23,
    name: 'Kota Kudus',
    shortName: 'Kudus',
    type: 'property',
    group: 'orange',
    countryCode: 'jt_kudus',
    isCountryHub: true,
    image: '/landmarks/jateng/jt-23-kudus.webp',
    price: 180,
    baseRent: 14,
    rentLevels: [14, 70, 200, 550, 750, 950],
    houseCost: 100,
    mortgageValue: 90,
  },
  cloneWithId(srcTile(17), 24), // Paspor Traveling
  {
    id: 25,
    name: 'Menara Kudus',
    shortName: 'Menara Kudus',
    type: 'property',
    group: 'orange',
    countryCode: 'jt_kudus',
    image: '/landmarks/jateng/jt-25-menarakudus.webp',
    price: 180,
    baseRent: 14,
    rentLevels: [14, 70, 200, 550, 750, 950],
    houseCost: 100,
    mortgageValue: 90,
  },
  {
    id: 26,
    name: 'Paragon Mall Semarang',
    shortName: 'Paragon Mall',
    type: 'commercial_hub',
    image: '/landmarks/jateng/jt-26-paragon.webp',
    price: 250,
    baseRent: 60,
    rentLevels: [60, 170, 350, 600, 600, 600],
    houseCost: 150,
    mortgageValue: 125,
  },
  {
    id: 27,
    name: 'Museum Kretek Kudus',
    shortName: 'Museum Kretek',
    type: 'property',
    group: 'orange',
    countryCode: 'jt_kudus',
    image: '/landmarks/jateng/jt-27-museumkretek.webp',
    price: 200,
    baseRent: 16,
    rentLevels: [16, 80, 220, 600, 800, 1000],
    houseCost: 100,
    mortgageValue: 100,
  },

  // SISI 3 (28..41) — Magelang, Borobudur, Dieng & SEMARANG
  cloneWithId(srcTile(20), 28), // Transit Bebas
  {
    id: 29,
    name: 'Kota Magelang',
    shortName: 'Magelang',
    type: 'property',
    group: 'red',
    countryCode: 'jt_magelang',
    isCountryHub: true,
    image: '/landmarks/jateng/jt-29-magelang.webp',
    price: 220,
    baseRent: 18,
    rentLevels: [18, 90, 250, 700, 875, 1050],
    houseCost: 150,
    mortgageValue: 110,
  },
  cloneWithId(srcTile(22), 30), // Kartu Undian
  {
    id: 31,
    name: 'Candi Borobudur',
    shortName: 'Borobudur',
    type: 'property',
    group: 'red',
    countryCode: 'jt_magelang',
    image: '/landmarks/tile-18-borobudur.webp',
    price: 220,
    baseRent: 18,
    rentLevels: [18, 90, 250, 700, 875, 1050],
    houseCost: 150,
    mortgageValue: 110,
  },
  {
    id: 32,
    name: 'Candi Mendut Magelang',
    shortName: 'Candi Mendut',
    type: 'property',
    group: 'red',
    countryCode: 'jt_magelang',
    image: '/landmarks/jateng/jt-32-mendut.webp',
    price: 240,
    baseRent: 20,
    rentLevels: [20, 100, 300, 750, 925, 1100],
    houseCost: 150,
    mortgageValue: 120,
  },
  {
    id: 33,
    name: 'Festival Budaya Jateng',
    shortName: 'Festival 1.5×',
    type: 'festival_zone',
    image: '/landmarks/tile-mega-festival.webp',
  },
  cloneWithId(srcTile(33), 34), // Paspor ekstra
  {
    id: 35,
    name: 'Bandara Adi Soemarmo',
    shortName: 'B. Adi Soemarmo',
    type: 'railroad',
    image: '/landmarks/jateng/jt-35-adisoemarmo.webp',
    price: 200,
    baseRent: 25,
    mortgageValue: 100,
  },
  {
    id: 36,
    name: 'Kota Semarang',
    shortName: 'Semarang',
    type: 'property',
    group: 'yellow',
    countryCode: 'jt_semarang',
    isCountryHub: true,
    image: '/landmarks/jateng/jt-36-semarang.webp',
    price: 260,
    baseRent: 22,
    rentLevels: [22, 110, 330, 800, 975, 1150],
    houseCost: 150,
    mortgageValue: 130,
  },
  {
    id: 37,
    name: 'Zona Ekonomi Jateng',
    shortName: 'Ekonomi Sisi',
    type: 'district_economy',
    image: '/landmarks/tile-mega-economy.webp',
  },
  {
    id: 38,
    name: 'Lawang Sewu',
    shortName: 'Lawang Sewu',
    type: 'property',
    group: 'yellow',
    countryCode: 'jt_semarang',
    image: '/landmarks/jateng/jt-38-lawangsewu.webp',
    price: 260,
    baseRent: 22,
    rentLevels: [22, 110, 330, 800, 975, 1150],
    houseCost: 150,
    mortgageValue: 130,
  },
  {
    id: 39,
    name: 'PDAM Tirta Moedal',
    shortName: 'PDAM Jateng',
    type: 'utility',
    image: '/landmarks/tile-28-air.webp',
    price: 150,
    mortgageValue: 75,
  },
  cloneWithId(srcTile(36), 40), // Undian ekstra
  {
    id: 41,
    name: 'Kota Lama Semarang',
    shortName: 'Kota Lama',
    type: 'property',
    group: 'yellow',
    countryCode: 'jt_semarang',
    image: '/landmarks/jateng/jt-41-kotalama.webp',
    price: 280,
    baseRent: 24,
    rentLevels: [24, 120, 360, 850, 1025, 1200],
    houseCost: 150,
    mortgageValue: 140,
  },

  // SISI 4 (42..55) — SOLO, YOGYAKARTA & PURWOKERTO (PALING MAHAL!)
  cloneWithId(srcTile(30), 42), // Masuk Penjara
  {
    id: 43,
    name: 'Kota Solo (Surakarta)',
    shortName: 'Solo',
    type: 'property',
    group: 'green',
    countryCode: 'jt_solo',
    isCountryHub: true,
    image: '/landmarks/jateng/jt-43-solo.webp',
    price: 300,
    baseRent: 26,
    rentLevels: [26, 130, 390, 900, 1100, 1275],
    houseCost: 200,
    mortgageValue: 150,
  },
  {
    id: 44,
    name: 'Keraton Surakarta',
    shortName: 'Keraton Solo',
    type: 'property',
    group: 'green',
    countryCode: 'jt_solo',
    image: '/landmarks/jateng/jt-44-keraton.webp',
    price: 300,
    baseRent: 26,
    rentLevels: [26, 130, 390, 900, 1100, 1275],
    houseCost: 200,
    mortgageValue: 150,
  },
  cloneWithId(srcTile(33), 45), // Paspor Traveling
  {
    id: 46,
    name: 'Kampung Batik Kauman',
    shortName: 'Batik Kauman',
    type: 'property',
    group: 'green',
    countryCode: 'jt_solo',
    image: '/landmarks/jateng/jt-46-kaumansolo.webp',
    price: 320,
    baseRent: 28,
    rentLevels: [28, 150, 450, 1000, 1200, 1400],
    houseCost: 200,
    mortgageValue: 160,
  },
  {
    id: 47,
    name: 'Bandara YIA Kulon Progo',
    shortName: 'Bandara YIA',
    type: 'railroad',
    image: '/landmarks/jateng/jt-47-yia.webp',
    price: 200,
    baseRent: 25,
    mortgageValue: 100,
  },
  {
    id: 48,
    name: 'Kota Yogyakarta',
    shortName: 'Yogyakarta',
    type: 'property',
    group: 'amber',
    countryCode: 'jt_jogja',
    isCountryHub: true,
    image: '/landmarks/jateng/jt-48-jogja.webp',
    price: 340,
    baseRent: 30,
    rentLevels: [30, 150, 450, 1000, 1200, 1400],
    houseCost: 200,
    mortgageValue: 170,
  },
  {
    id: 49,
    name: 'Jalan Malioboro',
    shortName: 'Malioboro',
    type: 'property',
    group: 'amber',
    countryCode: 'jt_jogja',
    image: '/landmarks/jateng/jt-49-malioboro.webp',
    price: 340,
    baseRent: 30,
    rentLevels: [30, 150, 450, 1000, 1200, 1400],
    houseCost: 200,
    mortgageValue: 170,
  },
  {
    id: 50,
    name: 'Candi Prambanan',
    shortName: 'Prambanan',
    type: 'property',
    group: 'amber',
    countryCode: 'jt_jogja',
    image: '/landmarks/jateng/jt-50-prambanan.webp',
    price: 360,
    baseRent: 32,
    rentLevels: [32, 165, 480, 1050, 1250, 1450],
    houseCost: 200,
    mortgageValue: 180,
  },
  cloneWithId(srcTile(36), 51), // Kartu Undian
  {
    id: 52,
    name: 'Kota Purwokerto',
    shortName: 'Purwokerto',
    type: 'property',
    group: 'darkBlue',
    countryCode: 'jt_purwokerto',
    isCountryHub: true,
    image: '/landmarks/jateng/jt-52-purwokerto.webp',
    price: 380,
    baseRent: 40,
    rentLevels: [40, 200, 550, 1150, 1400, 1750],
    houseCost: 200,
    mortgageValue: 190,
  },
  {
    id: 53,
    name: 'Pajak Wisata Jateng',
    shortName: 'Pajak Wisata',
    type: 'tax',
    image: '/landmarks/tile-38-pajak.webp',
    taxAmount: 100,
  },
  {
    id: 54,
    name: 'Menara Pandang Teratai',
    shortName: 'Menara Teratai',
    type: 'monument',
    image: '/landmarks/jateng/jt-54-teratai.webp',
    price: 200,
    baseRent: 200,
    mortgageValue: 100,
  },
  {
    id: 55,
    name: 'Baturraden Purwokerto',
    shortName: 'Baturraden',
    type: 'property',
    group: 'darkBlue',
    countryCode: 'jt_purwokerto',
    image: '/landmarks/jateng/jt-55-baturraden.webp',
    price: 450,
    baseRent: 55,
    rentLevels: [55, 250, 700, 1500, 1850, 2200],
    houseCost: 200,
    mortgageValue: 225,
  },
]

export function getBoardPreset(
  configOrPreset?: Partial<GameConfig> | BoardPreset | null,
): BoardPreset {
  if (
    configOrPreset === 'mega_56' ||
    configOrPreset === 'jateng_56' ||
    configOrPreset === 'standard_40'
  ) {
    return configOrPreset
  }
  if (configOrPreset?.boardPreset === 'jateng_56') return 'jateng_56'
  return configOrPreset?.boardPreset === 'mega_56' ? 'mega_56' : 'standard_40'
}

export function getBoardTiles(
  configOrPreset?: Partial<GameConfig> | BoardPreset | null,
): readonly Tile[] {
  const preset = getBoardPreset(configOrPreset)
  if (preset === 'jateng_56') return JATENG_BOARD_TILES
  return preset === 'mega_56' ? MEGA_BOARD_TILES : BOARD_TILES
}

export function getBoardSize(
  configOrPreset?: Partial<GameConfig> | BoardPreset | null,
): number {
  return getBoardTiles(configOrPreset).length
}

export function getCornerTileIds(
  configOrPreset?: Partial<GameConfig> | BoardPreset | null,
): {
  goTileId: number
  jailTileId: number
  freeParkingTileId: number
  goToJailTileId: number
} {
  const preset = getBoardPreset(configOrPreset)
  if (preset === 'mega_56' || preset === 'jateng_56') {
    return { goTileId: 0, jailTileId: 14, freeParkingTileId: 28, goToJailTileId: 42 }
  }
  return { goTileId: 0, jailTileId: 10, freeParkingTileId: 20, goToJailTileId: 30 }
}

export function getTileSideIndex(tileId: number, boardSize = BOARD_SIZE): 0 | 1 | 2 | 3 {
  const sideLen = Math.max(1, Math.floor(boardSize / 4))
  return Math.min(3, Math.max(0, Math.floor(tileId / sideLen))) as 0 | 1 | 2 | 3
}

const JATENG_CARD_TARGET_MAP: Record<number, number> = {
  0: 0,   // MULAI -> MULAI
  3: 3,   // Ha Long -> Alun-Alun Tegal
  9: 21,  // Pulau Phi Phi -> Pantai Menganti
  13: 38, // Petronas -> Lawang Sewu
  15: 19, // Bandara Changi -> Bandara Ahmad Yani
  16: 48, // Indonesia -> Kota Yogyakarta
  19: 27, // Raja Ampat -> Kepulauan Karimunjawa
  20: 28, // Transit Bebas -> Transit Bebas
  23: 31, // Tembok Besar -> Candi Borobudur
  29: 44, // Gyeongbokgung -> Keraton Surakarta
  32: 32, // Gunung Fuji -> Dataran Tinggi Dieng
  34: 49, // Shibuya -> Jalan Malioboro
  37: 52, // Singapura -> Kota Purwokerto
  39: 55, // Marina Bay Sands -> Baturraden Purwokerto
}

export function resolveCardTargetTileId(
  standardTileId: number,
  configOrPreset?: Partial<GameConfig> | BoardPreset | null,
): number {
  const preset = getBoardPreset(configOrPreset)
  if (preset === 'standard_40') return standardTileId
  if (preset === 'jateng_56') {
    return JATENG_CARD_TARGET_MAP[standardTileId] ?? standardTileId
  }
  const stdTile = BOARD_TILES[standardTileId]
  if (!stdTile) return standardTileId
  const match = MEGA_BOARD_TILES.find((t) => t.name === stdTile.name)
  return match ? match.id : standardTileId
}

export function isOwnableTile(tile: Tile): boolean {
  return (
    tile.type === 'property' ||
    tile.type === 'railroad' ||
    tile.type === 'utility' ||
    tile.type === 'toll_bridge' ||
    tile.type === 'commercial_hub' ||
    tile.type === 'monument'
  )
}

export function getTileById(
  tileId: number,
  configOrPreset?: Partial<GameConfig> | BoardPreset | null,
): Tile {
  const tiles = getBoardTiles(configOrPreset)
  const tile = tiles[tileId]
  if (!tile) {
    throw new Error(`Invalid tile id: ${tileId}`)
  }
  return tile
}

export function getCountryHubForTile(
  tile: Tile,
  configOrPreset?: Partial<GameConfig> | BoardPreset | null,
): Tile | null {
  if (!tile.group || tile.isCountryHub) return null
  return (
    getBoardTiles(configOrPreset).find((t) => t.group === tile.group && t.isCountryHub) ?? null
  )
}

export function isTileLockedByCountryBuyFirst(
  tile: Tile,
  owners: Record<number, string>,
  countryBuyFirst: boolean,
  configOrPreset?: Partial<GameConfig> | BoardPreset | null,
): Tile | null {
  if (!countryBuyFirst) return null
  const hub = getCountryHubForTile(tile, configOrPreset)
  if (!hub || owners[hub.id]) return null
  return hub
}
