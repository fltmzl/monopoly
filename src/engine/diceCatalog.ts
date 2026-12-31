export type DiceSkinId =
  | 'classic_ivory'
  | 'magic_moon'
  | 'future'
  | 'first_place'
  | 'conqueror'
  | 'poring'
  | 'soda_cat'
  | 'sakura'
  | 'dragon'
  | 'crystal'
  | 'card'
  | 'black_cat'
  | 'strawberry_milk'
  | 'boba_bear'
  | 'matcha_frog'
  | 'peach_bunny'
  | 'star_cloud'
  | 'hisoka'
  | 'killua'

export type DiceSkinRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic'
export type DicePipStyle = 'circle' | 'square' | 'diamond' | 'star'
export type DiceModelAccent =
  | 'none'
  | 'magic_moon'
  | 'future_tech'
  | 'first_place_gold'
  | 'conqueror_iron'
  | 'poring_cute'
  | 'soda_cat_cute'
  | 'sakura_blossom'
  | 'dragon_claws'
  | 'crystal_facets'
  | 'card_suits'
  | 'black_cat_charm'

export interface DiceSkinDefinition {
  id: DiceSkinId
  name: string
  rarity: DiceSkinRarity
  unlockMethod: 'starter' | 'gacha'
  gachaWeight: number
  description: string
  bodyColor: string
  roughness: number
  metalness: number
  clearcoat: number
  emissiveColor?: string
  emissiveIntensity?: number
  transparent?: boolean
  opacity?: number
  accent: DiceModelAccent
  accentColor: string
  pipStyle: DicePipStyle
  pipColorPrimary: string
  pipColorHighlight: string
  pipEmissive?: string
  pipEmissiveIntensity?: number
  previewGradient: string
  faceTextureBasePath?: string
  faceTextureExt?: 'png' | 'jpeg' | 'webp'
}

export const DEFAULT_DICE_SKIN: DiceSkinId = 'classic_ivory'

export const DICE_SKINS: readonly DiceSkinDefinition[] = [
  {
    id: 'classic_ivory',
    name: 'Gading Klasik',
    rarity: 'common',
    unlockMethod: 'starter',
    gachaWeight: 0,
    description: 'Dadu klasik bawaan warna putih gading dengan titik merah-biru mengilap.',
    bodyColor: '#fffdf5',
    roughness: 0.14,
    metalness: 0.02,
    clearcoat: 0.9,
    accent: 'none',
    accentColor: '#e2dcd0',
    pipStyle: 'circle',
    pipColorPrimary: '#1d4ed8',
    pipColorHighlight: '#e11d48',
    previewGradient: 'linear-gradient(135deg, #fffdf5 0%, #fde68a 100%)',
  },
  {
    id: 'magic_moon',
    name: 'Magic Moon',
    rarity: 'mythic',
    unlockMethod: 'gacha',
    gachaWeight: 10,
    description:
      'Dadu kristal ungu galaksi transparan bertabur bulan sabit & bintang emas bercahaya di dalamnya.',
    bodyColor: '#7c3aed',
    roughness: 0.08,
    metalness: 0.12,
    clearcoat: 1,
    emissiveColor: '#4c1d95',
    emissiveIntensity: 0.42,
    transparent: true,
    opacity: 0.84,
    accent: 'magic_moon',
    accentColor: '#fbbf24',
    pipStyle: 'circle',
    pipColorPrimary: '#fde047',
    pipColorHighlight: '#fef08a',
    pipEmissive: '#f59e0b',
    pipEmissiveIntensity: 0.9,
    previewGradient: 'linear-gradient(135deg, #3b0764 0%, #7c3aed 55%, #fde047 100%)',
    faceTextureBasePath: '/dice-skins/magic-moon',
    faceTextureExt: 'webp',
  },
  {
    id: 'future',
    name: 'Future',
    rarity: 'epic',
    unlockMethod: 'gacha',
    gachaWeight: 18,
    description:
      'Pelindung putih futuristik berbingkai siku mekanis membungkus inti panel biru neon cyber.',
    bodyColor: '#0f172a',
    roughness: 0.24,
    metalness: 0.6,
    clearcoat: 0.85,
    emissiveColor: '#0c4a6e',
    emissiveIntensity: 0.28,
    accent: 'future_tech',
    accentColor: '#e2e8f0',
    pipStyle: 'circle',
    pipColorPrimary: '#38bdf8',
    pipColorHighlight: '#67e8f9',
    pipEmissive: '#0ea5e9',
    pipEmissiveIntensity: 1.0,
    previewGradient: 'linear-gradient(135deg, #0f172a 0%, #38bdf8 55%, #f1f5f9 100%)',
    faceTextureBasePath: '/dice-skins/future',
    faceTextureExt: 'webp',
  },
  {
    id: 'first_place',
    name: '1st Place',
    rarity: 'legendary',
    unlockMethod: 'gacha',
    gachaWeight: 12,
    description:
      'Dadu juara merah beludru mewah berbingkai ukiran emas kerajaan & pip permata emas.',
    bodyColor: '#991b1b',
    roughness: 0.22,
    metalness: 0.28,
    clearcoat: 0.88,
    emissiveColor: '#7f1d1d',
    emissiveIntensity: 0.16,
    accent: 'first_place_gold',
    accentColor: '#facc15',
    pipStyle: 'circle',
    pipColorPrimary: '#fde047',
    pipColorHighlight: '#fef08a',
    pipEmissive: '#eab308',
    pipEmissiveIntensity: 0.45,
    previewGradient: 'linear-gradient(135deg, #991b1b 0%, #dc2626 50%, #facc15 100%)',
    faceTextureBasePath: '/dice-skins/first-place',
    faceTextureExt: 'webp',
  },
  {
    id: 'conqueror',
    name: 'Conqueror',
    rarity: 'legendary',
    unlockMethod: 'gacha',
    gachaWeight: 12,
    description:
      'Besi baja gelap berpaku keling dengan inti bara api panas oranye menyala di setiap titik.',
    bodyColor: '#334155',
    roughness: 0.42,
    metalness: 0.78,
    clearcoat: 0.35,
    emissiveColor: '#431407',
    emissiveIntensity: 0.15,
    accent: 'conqueror_iron',
    accentColor: '#64748b',
    pipStyle: 'circle',
    pipColorPrimary: '#fb923c',
    pipColorHighlight: '#fde047',
    pipEmissive: '#ea580c',
    pipEmissiveIntensity: 1.15,
    previewGradient: 'linear-gradient(135deg, #1e293b 0%, #64748b 50%, #ea580c 100%)',
    faceTextureBasePath: '/dice-skins/conqueror',
    faceTextureExt: 'webp',
  },
  {
    id: 'poring',
    name: 'Poring',
    rarity: 'rare',
    unlockMethod: 'gacha',
    gachaWeight: 28,
    description:
      'Dadu jelly pink imut mengilap lengkap dengan ekspresi wajah manis & gelembung lembut.',
    bodyColor: '#f472b6',
    roughness: 0.1,
    metalness: 0.04,
    clearcoat: 1,
    emissiveColor: '#be185d',
    emissiveIntensity: 0.12,
    transparent: true,
    opacity: 0.9,
    accent: 'poring_cute',
    accentColor: '#fbcfe8',
    pipStyle: 'circle',
    pipColorPrimary: '#ffffff',
    pipColorHighlight: '#fff1f2',
    previewGradient: 'linear-gradient(135deg, #f472b6 0%, #fbcfe8 100%)',
    faceTextureBasePath: '/dice-skins/poring',
    faceTextureExt: 'webp',
  },
  {
    id: 'soda_cat',
    name: 'Soda Cat',
    rarity: 'rare',
    unlockMethod: 'gacha',
    gachaWeight: 28,
    description:
      'Dadu soda biru segar sebening es dengan wajah kucing manis (^ω^) & titik gelembung soda.',
    bodyColor: '#38bdf8',
    roughness: 0.08,
    metalness: 0.05,
    clearcoat: 1,
    emissiveColor: '#0369a1',
    emissiveIntensity: 0.16,
    transparent: true,
    opacity: 0.88,
    accent: 'soda_cat_cute',
    accentColor: '#e0f2fe',
    pipStyle: 'circle',
    pipColorPrimary: '#ffffff',
    pipColorHighlight: '#f0f9ff',
    previewGradient: 'linear-gradient(135deg, #0ea5e9 0%, #bae6fd 100%)',
    faceTextureBasePath: '/dice-skins/soda-cat',
    faceTextureExt: 'webp',
  },
  {
    id: 'sakura',
    name: 'Sakura',
    rarity: 'rare',
    unlockMethod: 'gacha',
    gachaWeight: 28,
    description:
      'Porselen putih blush lembut berhias kelopak bunga sakura merah muda nan elegan.',
    bodyColor: '#fce7f3',
    roughness: 0.14,
    metalness: 0.04,
    clearcoat: 0.92,
    accent: 'sakura_blossom',
    accentColor: '#f472b6',
    pipStyle: 'circle',
    pipColorPrimary: '#f472b6',
    pipColorHighlight: '#ec4899',
    previewGradient: 'linear-gradient(135deg, #fff1f2 0%, #f9a8d4 100%)',
    faceTextureBasePath: '/dice-skins/sakura',
    faceTextureExt: 'webp',
  },
  {
    id: 'dragon',
    name: 'Dragon',
    rarity: 'legendary',
    unlockMethod: 'gacha',
    gachaWeight: 12,
    description:
      'Sisik hitam naga gelap dijepit cakar emas tajam dengan mata bara emas menyala.',
    bodyColor: '#18181b',
    roughness: 0.36,
    metalness: 0.45,
    clearcoat: 0.5,
    accent: 'dragon_claws',
    accentColor: '#d97706',
    pipStyle: 'diamond',
    pipColorPrimary: '#fbbf24',
    pipColorHighlight: '#fde047',
    pipEmissive: '#f59e0b',
    pipEmissiveIntensity: 1.0,
    previewGradient: 'linear-gradient(135deg, #09090b 0%, #3f3f46 50%, #f59e0b 100%)',
    faceTextureBasePath: '/dice-skins/dragon',
    faceTextureExt: 'webp',
  },
  {
    id: 'crystal',
    name: 'Crystal',
    rarity: 'epic',
    unlockMethod: 'gacha',
    gachaWeight: 18,
    description:
      'Kristal es berlian biru muda transparan penuh faset kilau yang memantulkan cahaya.',
    bodyColor: '#93c5fd',
    roughness: 0.05,
    metalness: 0.18,
    clearcoat: 1,
    emissiveColor: '#1d4ed8',
    emissiveIntensity: 0.18,
    transparent: true,
    opacity: 0.82,
    accent: 'crystal_facets',
    accentColor: '#e0f2fe',
    pipStyle: 'diamond',
    pipColorPrimary: '#ffffff',
    pipColorHighlight: '#e0f2fe',
    pipEmissive: '#bae6fd',
    pipEmissiveIntensity: 0.75,
    previewGradient: 'linear-gradient(135deg, #3b82f6 0%, #bae6fd 55%, #ffffff 100%)',
    faceTextureBasePath: '/dice-skins/crystal',
    faceTextureExt: 'webp',
  },
  {
    id: 'card',
    name: 'Card',
    rarity: 'mythic',
    unlockMethod: 'gacha',
    gachaWeight: 10,
    description:
      'Dadu kasino VIP hitam-merah berlis emas dengan simbol kartu remi (♠ ♥ ♦ ♣) di tiap sisi.',
    bodyColor: '#111827',
    roughness: 0.18,
    metalness: 0.32,
    clearcoat: 0.9,
    accent: 'card_suits',
    accentColor: '#eab308',
    pipStyle: 'diamond',
    pipColorPrimary: '#facc15',
    pipColorHighlight: '#dc2626',
    pipEmissive: '#b91c1c',
    pipEmissiveIntensity: 0.3,
    previewGradient: 'linear-gradient(135deg, #111827 0%, #991b1b 52%, #eab308 100%)',
    faceTextureBasePath: '/dice-skins/card',
    faceTextureExt: 'webp',
  },
  {
    id: 'black_cat',
    name: 'Black Cat',
    rarity: 'epic',
    unlockMethod: 'gacha',
    gachaWeight: 18,
    description:
      'Dadu kucing hitam misterius bermata emas berkilau, hidung pink imut & jejak cakar emas.',
    bodyColor: '#1c1c21',
    roughness: 0.2,
    metalness: 0.18,
    clearcoat: 0.9,
    emissiveColor: '#422006',
    emissiveIntensity: 0.16,
    accent: 'black_cat_charm',
    accentColor: '#fbbf24',
    pipStyle: 'circle',
    pipColorPrimary: '#fbbf24',
    pipColorHighlight: '#f472b6',
    pipEmissive: '#f59e0b',
    pipEmissiveIntensity: 0.55,
    previewGradient: 'linear-gradient(135deg, #18181b 0%, #27272a 55%, #fbbf24 100%)',
    faceTextureBasePath: '/dice-skins/black-cat',
    faceTextureExt: 'webp',
  },
  {
    id: 'strawberry_milk',
    name: 'Strawberry Milk',
    rarity: 'rare',
    unlockMethod: 'gacha',
    gachaWeight: 26,
    description:
      'Dadu susu stroberi pink pastel lembut berkilau dengan wajah stroberi imut & gelembung susu.',
    bodyColor: '#fda4af',
    roughness: 0.16,
    metalness: 0.04,
    clearcoat: 0.72,
    emissiveColor: '#e11d48',
    emissiveIntensity: 0.05,
    transparent: false,
    opacity: 1,
    accent: 'poring_cute',
    accentColor: '#ffe4e6',
    pipStyle: 'circle',
    pipColorPrimary: '#9f1239',
    pipColorHighlight: '#be123c',
    previewGradient: 'linear-gradient(135deg, #fda4af 0%, #ffe4e6 100%)',
    faceTextureBasePath: '/dice-skins/strawberry-milk',
    faceTextureExt: 'webp',
  },
  {
    id: 'boba_bear',
    name: 'Boba Bear',
    rarity: 'epic',
    unlockMethod: 'gacha',
    gachaWeight: 18,
    description:
      'Dadu milk-tea karamel manis berwajah beruang chubby lengkap dengan mutiara boba kenyal!',
    bodyColor: '#d4a373',
    roughness: 0.12,
    metalness: 0.05,
    clearcoat: 0.96,
    emissiveColor: '#78350f',
    emissiveIntensity: 0.1,
    transparent: true,
    opacity: 0.92,
    accent: 'poring_cute',
    accentColor: '#fef3c7',
    pipStyle: 'circle',
    pipColorPrimary: '#3b1f14',
    pipColorHighlight: '#78350f',
    previewGradient: 'linear-gradient(135deg, #b07d4f 0%, #f5deb3 100%)',
    faceTextureBasePath: '/dice-skins/boba-bear',
    faceTextureExt: 'webp',
  },
  {
    id: 'matcha_frog',
    name: 'Matcha Frog',
    rarity: 'rare',
    unlockMethod: 'gacha',
    gachaWeight: 26,
    description:
      'Dadu matcha latte hijau pastel segar dengan kodok mungil pipi merah & tunas daun imut.',
    bodyColor: '#86efac',
    roughness: 0.16,
    metalness: 0.04,
    clearcoat: 0.72,
    emissiveColor: '#15803d',
    emissiveIntensity: 0.05,
    transparent: false,
    opacity: 1,
    accent: 'poring_cute',
    accentColor: '#ecfccb',
    pipStyle: 'circle',
    pipColorPrimary: '#14532d',
    pipColorHighlight: '#15803d',
    previewGradient: 'linear-gradient(135deg, #4ade80 0%, #ecfccb 100%)',
    faceTextureBasePath: '/dice-skins/matcha-frog',
    faceTextureExt: 'webp',
  },
  {
    id: 'peach_bunny',
    name: 'Peach Bunny',
    rarity: 'epic',
    unlockMethod: 'gacha',
    gachaWeight: 18,
    description:
      'Dadu jelly persik manis berwarna pastel lembut dengan kelinci putih imut & kilau hati.',
    bodyColor: '#fdba74',
    roughness: 0.16,
    metalness: 0.04,
    clearcoat: 0.72,
    emissiveColor: '#ea580c',
    emissiveIntensity: 0.05,
    transparent: false,
    opacity: 1,
    accent: 'sakura_blossom',
    accentColor: '#ffedd5',
    pipStyle: 'circle',
    pipColorPrimary: '#9a3412',
    pipColorHighlight: '#c2410c',
    previewGradient: 'linear-gradient(135deg, #fdba74 0%, #fecdd3 100%)',
    faceTextureBasePath: '/dice-skins/peach-bunny',
    faceTextureExt: 'webp',
  },
  {
    id: 'star_cloud',
    name: 'Star Cloud',
    rarity: 'legendary',
    unlockMethod: 'gacha',
    gachaWeight: 12,
    description:
      'Dadu langit cotton-candy pastel biru-pink berkilau dengan awan imut memeluk bintang emas.',
    bodyColor: '#a5b4fc',
    roughness: 0.15,
    metalness: 0.06,
    clearcoat: 0.72,
    emissiveColor: '#4338ca',
    emissiveIntensity: 0.07,
    transparent: false,
    opacity: 1,
    accent: 'magic_moon',
    accentColor: '#fde047',
    pipStyle: 'star',
    pipColorPrimary: '#d97706',
    pipColorHighlight: '#b45309',
    pipEmissive: '#f59e0b',
    pipEmissiveIntensity: 0.35,
    previewGradient: 'linear-gradient(135deg, #93c5fd 0%, #c4b5fd 52%, #fbcfe8 100%)',
    faceTextureBasePath: '/dice-skins/star-cloud',
    faceTextureExt: 'webp',
  },
  {
    id: 'hisoka',
    name: 'Hisoka',
    rarity: 'mythic',
    unlockMethod: 'gacha',
    gachaWeight: 10,
    description:
      'Dadu Joker ungu-magenta berbalut aura Nen Bungee Gum, kartu remi tajam, serta simbol Bintang ★ & Air Mata 💧 khas Hisoka!',
    bodyColor: '#3b0764',
    roughness: 0.14,
    metalness: 0.36,
    clearcoat: 0.96,
    emissiveColor: '#be185d',
    emissiveIntensity: 0.34,
    accent: 'card_suits',
    accentColor: '#ec4899',
    pipStyle: 'diamond',
    pipColorPrimary: '#f43f5e',
    pipColorHighlight: '#38bdf8',
    pipEmissive: '#ec4899',
    pipEmissiveIntensity: 0.85,
    previewGradient: 'linear-gradient(135deg, #1e0533 0%, #be185d 52%, #38bdf8 100%)',
    faceTextureBasePath: '/dice-skins/hisoka',
    faceTextureExt: 'webp',
  },
  {
    id: 'killua',
    name: 'Killua',
    rarity: 'mythic',
    unlockMethod: 'gacha',
    gachaWeight: 10,
    description:
      'Dadu Mythic Kanmuru (Godspeed) khas Killua Zoldyck! Berbalut petir listrik biru-putih, cincin Yo-Yo baja, dan efek kejut Narukami ke semua pemain!',
    bodyColor: '#0c1a36',
    roughness: 0.13,
    metalness: 0.44,
    clearcoat: 0.96,
    emissiveColor: '#0284c7',
    emissiveIntensity: 0.36,
    accent: 'future_tech',
    accentColor: '#38bdf8',
    pipStyle: 'star',
    pipColorPrimary: '#38bdf8',
    pipColorHighlight: '#e0f2fe',
    pipEmissive: '#38bdf8',
    pipEmissiveIntensity: 0.9,
    previewGradient: 'linear-gradient(135deg, #050a18 0%, #0284c7 52%, #e0f2fe 100%)',
    faceTextureBasePath: '/dice-skins/killua',
    faceTextureExt: 'webp',
  },
] as const

export const GACHA_DICE_SKINS: readonly DiceSkinDefinition[] = DICE_SKINS.filter(
  (s) => s.unlockMethod === 'gacha',
)

const DICE_SKIN_MAP = new Map<string, DiceSkinDefinition>(DICE_SKINS.map((s) => [s.id, s]))

export function isValidDiceSkinId(raw: unknown): raw is DiceSkinId {
  return typeof raw === 'string' && DICE_SKIN_MAP.has(raw)
}

export function normalizeDiceSkinId(raw: unknown): DiceSkinId {
  return isValidDiceSkinId(raw) ? raw : DEFAULT_DICE_SKIN
}

export function getDiceSkinMeta(id?: DiceSkinId | null): DiceSkinDefinition {
  if (id && DICE_SKIN_MAP.has(id)) {
    return DICE_SKIN_MAP.get(id)!
  }
  return DICE_SKINS[0]
}
