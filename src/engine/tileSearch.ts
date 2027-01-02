import type { AsianCountryCode, ColorGroup, Tile, TileType } from './types'

export const TILE_TYPE_LABELS_ID: Record<TileType, string> = {
  go: 'Start',
  property: 'Properti',
  railroad: 'Bandara / Stasiun',
  utility: 'Utilitas',
  tax: 'Pajak',
  chance: 'Undian',
  community_chest: 'Paspor',
  jail: 'Penjara',
  free_parking: 'Parkir Gratis',
  go_to_jail: 'Masuk Penjara',
  toll_bridge: 'Jembatan Tol',
  commercial_hub: 'Pusat Niaga',
  monument: 'Monumen',
  district_economy: 'Ekonomi Distrik',
  festival_zone: 'Zona Festival',
  global_auction: 'Lelang Global',
}

const TILE_TYPE_KEYWORDS_ID: Record<TileType, string> = {
  go: 'start go mulai gaji',
  property: 'properti kota negara daerah',
  railroad: 'bandara stasiun railroad airport kereta pesawat',
  utility: 'utilitas listrik air pln pdam utility',
  tax: 'pajak tax bea cukai',
  chance: 'undian chance kartu',
  community_chest: 'paspor community chest dana umum kartu',
  jail: 'penjara jail kunjungi',
  free_parking: 'parkir gratis free parking jackpot',
  go_to_jail: 'masuk penjara go to jail polisi',
  toll_bridge: 'jembatan tol bridge',
  commercial_hub: 'pusat niaga commercial hub pasar mall',
  monument: 'monumen monument tugu candi',
  district_economy: 'ekonomi distrik district economy boom resesi',
  festival_zone: 'zona festival zone pesta',
  global_auction: 'lelang global auction',
}

const COLOR_GROUP_KEYWORDS: Record<ColorGroup, string> = {
  brown: 'coklat brown',
  lightBlue: 'biru muda light blue cyan',
  pink: 'pink merah muda magenta',
  orange: 'oranye orange jingga',
  red: 'merah red',
  yellow: 'kuning yellow emas',
  green: 'hijau green',
  darkBlue: 'biru tua dark blue navy',
  teal: 'tosca teal',
  violet: 'ungu violet purple',
  amber: 'amber emas jingga',
}

const COUNTRY_KEYWORDS: Record<AsianCountryCode, string> = {
  vn: 'vietnam vn',
  th: 'thailand th',
  my: 'malaysia my',
  id: 'indonesia id',
  cn: 'china tiongkok cn',
  kr: 'korea selatan kr',
  jp: 'jepang japan jp',
  sg: 'singapura singapore sg',
  kh: 'kamboja cambodia kh',
  in: 'india in',
  ae: 'uni emirat arab dubai uae ae',
  jt_brebes: 'brebes jawa tengah jateng',
  jt_pemalang: 'pemalang jawa tengah jateng',
  jt_pekalongan: 'pekalongan jawa tengah jateng',
  jt_cilacap: 'cilacap jawa tengah jateng',
  jt_kebumen: 'kebumen jawa tengah jateng',
  jt_kudus: 'kudus jawa tengah jateng',
  jt_magelang: 'magelang jawa tengah jateng',
  jt_semarang: 'semarang jawa tengah jateng',
  jt_solo: 'solo surakarta jawa tengah jateng',
  jt_jogja: 'jogja yogyakarta diy jawa tengah jateng',
  jt_purwokerto: 'purwokerto banyumas jawa tengah jateng',
}

export function getTileTypeLabel(type: TileType): string {
  return TILE_TYPE_LABELS_ID[type] ?? type
}

export function matchesTileSearch(tile: Tile, normalizedQuery: string): boolean {
  const q = normalizedQuery.trim().toLowerCase()
  if (!q) return true

  const tokens = q.split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return true

  const haystack = [
    `#${tile.id}`,
    String(tile.id),
    tile.name,
    tile.shortName,
    TILE_TYPE_KEYWORDS_ID[tile.type] ?? tile.type,
    tile.group ? COLOR_GROUP_KEYWORDS[tile.group] : '',
    tile.countryCode ? COUNTRY_KEYWORDS[tile.countryCode] : '',
    tile.price !== undefined ? `$${tile.price} ${tile.price}` : '',
  ]
    .join(' ')
    .toLowerCase()

  return tokens.every((token) => haystack.includes(token))
}

export function filterBoardTiles(tiles: readonly Tile[], query: string): Tile[] {
  const trimmed = query.trim().toLowerCase()
  if (!trimmed) return [...tiles]
  return tiles.filter((tile) => matchesTileSearch(tile, trimmed))
}
