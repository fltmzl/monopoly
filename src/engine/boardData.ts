import type { ColorGroup, GameConfig, Tile } from './types'

export const BOARD_SIZE = 40
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 8
export const STARTING_CASH = 1500
export const GO_SALARY = 200
export const JAIL_TILE_ID = 10
export const JAIL_BAIL_COST = 50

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

export const BOARD_TILES: readonly Tile[] = [
  {
    id: 0,
    name: 'BERANGKAT (MULAI)',
    shortName: 'MULAI',
    type: 'go',
    image: '/landmarks/tile-00-start.jpg',
  },
  {
    id: 1,
    name: 'Negara Vietnam',
    shortName: 'Vietnam',
    type: 'property',
    group: 'brown',
    countryCode: 'vn',
    isCountryHub: true,
    image: '/landmarks/tile-01-vietnam.jpg',
    price: 60,
    baseRent: 10,
    rentLevels: [10, 40, 110, 260, 400, 560],
    houseCost: 50,
    mortgageValue: 30,
  },
  {
    id: 2,
    name: 'Paspor Traveling',
    shortName: 'Paspor',
    type: 'community_chest',
    image: '/landmarks/tile-02-paspor.jpg',
  },
  {
    id: 3,
    name: 'Teluk Ha Long',
    shortName: 'Ha Long',
    type: 'property',
    group: 'brown',
    countryCode: 'vn',
    image: '/landmarks/tile-03-halong.jpg',
    price: 60,
    baseRent: 12,
    rentLevels: [12, 50, 140, 320, 480, 650],
    houseCost: 50,
    mortgageValue: 30,
  },
  {
    id: 4,
    name: 'Bea Cukai',
    shortName: 'Bea Cukai',
    type: 'tax',
    taxAmount: 200,
    image: '/landmarks/tile-04-beacukai.svg',
  },
  {
    id: 5,
    name: 'Bandara Soekarno-Hatta',
    shortName: 'Bandara Soetta',
    type: 'railroad',
    image: '/landmarks/tile-05-bandara.svg',
    price: 200,
    baseRent: 25,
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
    image: '/landmarks/tile-06-thailand.jpg',
    price: 100,
    baseRent: 16,
    rentLevels: [16, 70, 180, 420, 620, 800],
    houseCost: 50,
    mortgageValue: 50,
  },
  {
    id: 7,
    name: 'Kartu Undian',
    shortName: 'Undian',
    type: 'chance',
    image: '/landmarks/tile-07-undian.svg',
  },
  {
    id: 8,
    name: 'Wat Arun',
    shortName: 'Wat Arun',
    type: 'property',
    group: 'lightBlue',
    countryCode: 'th',
    image: '/landmarks/tile-08-watarun.jpg',
    price: 100,
    baseRent: 16,
    rentLevels: [16, 70, 180, 420, 620, 800],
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
    image: '/landmarks/tile-09-phiphi.jpg',
    price: 120,
    baseRent: 20,
    rentLevels: [20, 85, 220, 500, 720, 920],
    houseCost: 50,
    mortgageValue: 60,
  },
  {
    id: 10,
    name: 'Penjara (Hanya Lewat)',
    shortName: 'PENJARA',
    type: 'jail',
    image: '/landmarks/tile-10-imigrasi.svg',
  },
  {
    id: 11,
    name: 'Negara Malaysia',
    shortName: 'Malaysia',
    type: 'property',
    group: 'pink',
    countryCode: 'my',
    isCountryHub: true,
    image: '/landmarks/tile-11-malaysia.jpg',
    price: 140,
    baseRent: 24,
    rentLevels: [24, 110, 290, 640, 880, 1120],
    houseCost: 100,
    mortgageValue: 70,
  },
  {
    id: 12,
    name: 'Listrik Tenaga Surya',
    shortName: 'Listrik',
    type: 'utility',
    image: '/landmarks/tile-12-listrik.svg',
    price: 150,
    baseRent: 25,
    mortgageValue: 75,
  },
  {
    id: 13,
    name: 'Menara Petronas',
    shortName: 'Petronas',
    type: 'property',
    group: 'pink',
    countryCode: 'my',
    image: '/landmarks/tile-13-petronas.jpg',
    price: 140,
    baseRent: 24,
    rentLevels: [24, 110, 290, 640, 880, 1120],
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
    image: '/landmarks/tile-14-batucaves.jpg',
    price: 160,
    baseRent: 28,
    rentLevels: [28, 130, 340, 740, 980, 1240],
    houseCost: 100,
    mortgageValue: 80,
  },
  {
    id: 15,
    name: 'Bandara Changi',
    shortName: 'Changi',
    type: 'railroad',
    image: '/landmarks/tile-05-bandara.svg',
    price: 200,
    baseRent: 25,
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
    image: '/landmarks/tile-16-indonesia.jpg',
    price: 180,
    baseRent: 32,
    rentLevels: [32, 145, 380, 820, 1080, 1350],
    houseCost: 100,
    mortgageValue: 90,
  },
  {
    id: 17,
    name: 'Paspor Traveling',
    shortName: 'Paspor',
    type: 'community_chest',
    image: '/landmarks/tile-02-paspor.jpg',
  },
  {
    id: 18,
    name: 'Candi Borobudur',
    shortName: 'Borobudur',
    type: 'property',
    group: 'orange',
    countryCode: 'id',
    image: '/landmarks/tile-18-borobudur.jpg',
    price: 180,
    baseRent: 32,
    rentLevels: [32, 145, 380, 820, 1080, 1350],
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
    image: '/landmarks/tile-19-rajaampat.jpg',
    price: 200,
    baseRent: 36,
    rentLevels: [36, 165, 430, 900, 1180, 1480],
    houseCost: 100,
    mortgageValue: 100,
  },
  {
    id: 20,
    name: 'Transit Bebas',
    shortName: 'TRANSIT',
    type: 'free_parking',
    image: '/landmarks/tile-20-transit.svg',
  },
  {
    id: 21,
    name: 'Negara Tiongkok',
    shortName: 'Tiongkok',
    type: 'property',
    group: 'red',
    countryCode: 'cn',
    isCountryHub: true,
    image: '/landmarks/tile-21-china.jpg',
    price: 220,
    baseRent: 40,
    rentLevels: [40, 185, 480, 980, 1280, 1580],
    houseCost: 150,
    mortgageValue: 110,
  },
  {
    id: 22,
    name: 'Kartu Undian',
    shortName: 'Undian',
    type: 'chance',
    image: '/landmarks/tile-07-undian.svg',
  },
  {
    id: 23,
    name: 'Tembok Besar',
    shortName: 'Tembok Bsr',
    type: 'property',
    group: 'red',
    countryCode: 'cn',
    image: '/landmarks/tile-23-greatwall.jpg',
    price: 220,
    baseRent: 40,
    rentLevels: [40, 185, 480, 980, 1280, 1580],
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
    image: '/landmarks/tile-24-forbiddencity.jpg',
    price: 240,
    baseRent: 44,
    rentLevels: [44, 210, 520, 1060, 1380, 1700],
    houseCost: 150,
    mortgageValue: 120,
  },
  {
    id: 25,
    name: 'Bandara Incheon',
    shortName: 'Incheon',
    type: 'railroad',
    image: '/landmarks/tile-05-bandara.svg',
    price: 200,
    baseRent: 25,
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
    image: '/landmarks/tile-26-korea.jpg',
    price: 260,
    baseRent: 48,
    rentLevels: [48, 230, 580, 1160, 1480, 1820],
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
    image: '/landmarks/tile-27-nseoul.jpg',
    price: 260,
    baseRent: 48,
    rentLevels: [48, 230, 580, 1160, 1480, 1820],
    houseCost: 150,
    mortgageValue: 130,
  },
  {
    id: 28,
    name: 'Air Bersih Asia',
    shortName: 'Air Bersih',
    type: 'utility',
    image: '/landmarks/tile-28-air.svg',
    price: 150,
    baseRent: 25,
    mortgageValue: 75,
  },
  {
    id: 29,
    name: 'Istana Gyeongbokgung',
    shortName: 'Gyeongbok',
    type: 'property',
    group: 'yellow',
    countryCode: 'kr',
    image: '/landmarks/tile-29-gyeongbok.jpg',
    price: 280,
    baseRent: 52,
    rentLevels: [52, 255, 640, 1260, 1580, 1940],
    houseCost: 150,
    mortgageValue: 140,
  },
  {
    id: 30,
    name: 'Masuk Penjara',
    shortName: 'MASUK PENJARA',
    type: 'go_to_jail',
    image: '/landmarks/tile-30-ditahan.svg',
  },
  {
    id: 31,
    name: 'Negara Jepang',
    shortName: 'Jepang',
    type: 'property',
    group: 'green',
    countryCode: 'jp',
    isCountryHub: true,
    image: '/landmarks/tile-31-japan.jpg',
    price: 300,
    baseRent: 56,
    rentLevels: [56, 280, 700, 1360, 1700, 2060],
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
    image: '/landmarks/tile-32-fuji.jpg',
    price: 300,
    baseRent: 56,
    rentLevels: [56, 280, 700, 1360, 1700, 2060],
    houseCost: 200,
    mortgageValue: 150,
  },
  {
    id: 33,
    name: 'Paspor Traveling',
    shortName: 'Paspor',
    type: 'community_chest',
    image: '/landmarks/tile-02-paspor.jpg',
  },
  {
    id: 34,
    name: 'Persimpangan Shibuya',
    shortName: 'Shibuya',
    type: 'property',
    group: 'green',
    countryCode: 'jp',
    image: '/landmarks/tile-34-shibuya.jpg',
    price: 320,
    baseRent: 60,
    rentLevels: [60, 310, 760, 1460, 1820, 2200],
    houseCost: 200,
    mortgageValue: 160,
  },
  {
    id: 35,
    name: 'Bandara Haneda',
    shortName: 'Haneda',
    type: 'railroad',
    image: '/landmarks/tile-05-bandara.svg',
    price: 200,
    baseRent: 25,
    mortgageValue: 100,
  },
  {
    id: 36,
    name: 'Kartu Undian',
    shortName: 'Undian',
    type: 'chance',
    image: '/landmarks/tile-07-undian.svg',
  },
  {
    id: 37,
    name: 'Negara Singapura',
    shortName: 'Singapura',
    type: 'property',
    group: 'darkBlue',
    countryCode: 'sg',
    isCountryHub: true,
    image: '/landmarks/tile-37-singapore.jpg',
    price: 350,
    baseRent: 70,
    rentLevels: [70, 340, 820, 1560, 1950, 2380],
    houseCost: 200,
    mortgageValue: 175,
  },
  {
    id: 38,
    name: 'Pajak Wisata',
    shortName: 'Pajak $100',
    type: 'tax',
    taxAmount: 100,
    image: '/landmarks/tile-38-pajak.svg',
  },
  {
    id: 39,
    name: 'Marina Bay Sands',
    shortName: 'Marina Bay',
    type: 'property',
    group: 'darkBlue',
    countryCode: 'sg',
    image: '/landmarks/tile-39-marinabay.jpg',
    price: 400,
    baseRent: 85,
    rentLevels: [85, 420, 980, 1800, 2250, 2700],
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
