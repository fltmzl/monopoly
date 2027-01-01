import * as THREE from 'three'
import { withAssetVersion } from '../assetUrl'
import type { AsianCountryCode, TokenShape } from '../engine'

let cachedWorldMap: THREE.CanvasTexture | null = null
let cachedJatengMap: THREE.CanvasTexture | null = null
let cachedVignette: THREE.CanvasTexture | null = null
let cachedLabelPill: THREE.CanvasTexture | null = null
let cachedWoodTable: THREE.CanvasTexture | null = null
let cachedOakFrame: THREE.CanvasTexture | null = null
let cachedOakFrameVert: THREE.CanvasTexture | null = null
let cachedBambooFrame: THREE.CanvasTexture | null = null
let cachedBambooFrameVert: THREE.CanvasTexture | null = null
let cachedFeltMat: THREE.CanvasTexture | null = null
let cachedTropicalMat: THREE.CanvasTexture | null = null
let cachedSunlitDeck: THREE.CanvasTexture | null = null
let cachedTropicalOcean: THREE.CanvasTexture | null = null
let cachedSunsetSky: THREE.CanvasTexture | null = null
let cachedSunsetGlow: THREE.CanvasTexture | null = null
let cachedSunWaterReflection: THREE.CanvasTexture | null = null
let cachedBoardAO: THREE.CanvasTexture | null = null
const cachedFlags: Partial<Record<AsianCountryCode, THREE.CanvasTexture>> = {}
const cachedDecks: Record<string, THREE.CanvasTexture> = {}
const cachedFrames: Record<string, THREE.CanvasTexture> = {}
const cachedFacades: Record<string, THREE.CanvasTexture> = {}
const cachedDollarBills: Record<number, THREE.CanvasTexture> = {}
const cachedOwnerFlags: Record<string, THREE.CanvasTexture> = {}
let cachedMonasMarble: THREE.CanvasTexture | null = null
let cachedPetronasFacade: THREE.CanvasTexture | null = null
let cachedWatArunMosaic: THREE.CanvasTexture | null = null

function createCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  return [canvas, ctx]
}

const managedTextures = new Set<THREE.Texture>()

export function getPreferredTextureAnisotropy(): number {
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('battery-saver')) {
    return 1
  }
  return 4
}

export function registerManagedTexture(tex: THREE.Texture): THREE.Texture {
  tex.anisotropy = getPreferredTextureAnisotropy()
  managedTextures.add(tex)
  return tex
}

export function updateManagedTextureAnisotropy(batterySaver: boolean): void {
  const next = batterySaver ? 1 : 4
  for (const tex of managedTextures) {
    if (tex.anisotropy !== next) {
      tex.anisotropy = next
      tex.needsUpdate = true
    }
  }
}

function finalizeTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  registerManagedTexture(tex)
  tex.needsUpdate = true
  return tex
}

const COURTYARD_COLLAGE_SLOTS: {
  image: string
  gx: number
  gy: number
  accent: string
}[] = [
  { image: '/landmarks/tile-03-halong.webp', gx: 0, gy: 0, accent: '#a15324' }, // Vietnam
  { image: '/landmarks/tile-08-watarun.webp', gx: 1, gy: 0, accent: '#0ea5e9' }, // Thailand
  { image: '/landmarks/tile-13-petronas.webp', gx: 2, gy: 0, accent: '#ec4899' }, // Malaysia
  { image: '/landmarks/tile-18-borobudur.webp', gx: 0, gy: 1, accent: '#f97316' }, // Indonesia
  { image: '/landmarks/tile-23-greatwall.webp', gx: 2, gy: 1, accent: '#ef4444' }, // Tiongkok
  { image: '/landmarks/tile-27-nseoul.webp', gx: 0, gy: 2, accent: '#facc15' }, // Korea Selatan
  { image: '/landmarks/tile-32-fuji.webp', gx: 1, gy: 2, accent: '#22c55e' }, // Jepang
  { image: '/landmarks/tile-39-marinabay.webp', gx: 2, gy: 2, accent: '#2563eb' }, // Singapura
]

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
) {
  const iw = img.naturalWidth || img.width
  const ih = img.naturalHeight || img.height
  if (!iw || !ih) return
  const srcAspect = iw / ih
  const dstAspect = dw / dh
  let sx = 0
  let sy = 0
  let sw = iw
  let sh = ih
  if (srcAspect > dstAspect) {
    sw = ih * dstAspect
    sx = (iw - sw) / 2
  } else {
    sh = iw / dstAspect
    sy = (ih - sh) / 2
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh)
}

export function getWorldMapTexture(): THREE.CanvasTexture {
  if (cachedWorldMap) return cachedWorldMap

  const [canvas, ctx] = createCanvas(1024, 1024)
  const loadedImages = new Map<string, HTMLImageElement>()

  const renderCourtyard = () => {
    // Deep midnight slate base
    ctx.fillStyle = '#07111f'
    ctx.fillRect(0, 0, 1024, 1024)

    // 8-Country Landmark Collage around a 3x3 mosaic (center cell reserved for emblem)
    const pad = 26
    const gap = 14
    const cellSize = (1024 - pad * 2 - gap * 2) / 3

    for (const slot of COURTYARD_COLLAGE_SLOTS) {
      const x = pad + slot.gx * (cellSize + gap)
      const y = pad + slot.gy * (cellSize + gap)
      const img = loadedImages.get(slot.image)

      ctx.save()
      ctx.beginPath()
      ctx.roundRect(x, y, cellSize, cellSize, 26)
      ctx.clip()

      if (img && img.complete && img.naturalWidth > 0) {
        drawCoverImage(ctx, img, x, y, cellSize, cellSize)
      } else {
        const fallback = ctx.createLinearGradient(x, y, x + cellSize, y + cellSize)
        fallback.addColorStop(0, '#0f233c')
        fallback.addColorStop(1, '#081426')
        ctx.fillStyle = fallback
        ctx.fillRect(x, y, cellSize, cellSize)
      }

      // Soft dark atmospheric wash per panel so colors stay calm & cohesive
      ctx.fillStyle = 'rgba(7, 14, 28, 0.44)'
      ctx.fillRect(x, y, cellSize, cellSize)
      ctx.restore()

      // Subtle country-tinted bevel frame
      ctx.save()
      ctx.strokeStyle = slot.accent
      ctx.globalAlpha = 0.35
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.roundRect(x + 2, y + 2, cellSize - 4, cellSize - 4, 24)
      ctx.stroke()
      ctx.restore()
    }

    // Center dark medallion base behind logo
    const centerGrad = ctx.createRadialGradient(512, 512, 40, 512, 512, 310)
    centerGrad.addColorStop(0, 'rgba(8, 17, 33, 0.96)')
    centerGrad.addColorStop(0.65, 'rgba(8, 17, 33, 0.88)')
    centerGrad.addColorStop(1, 'rgba(8, 17, 33, 0)')
    ctx.fillStyle = centerGrad
    ctx.beginPath()
    ctx.arc(512, 512, 310, 0, Math.PI * 2)
    ctx.fill()

    // Global outer + inner dark vignette so the courtyard never overwhelms the eyes or 3D pawns
    const vignette = ctx.createRadialGradient(512, 512, 220, 512, 512, 720)
    vignette.addColorStop(0, 'rgba(6, 12, 24, 0.18)')
    vignette.addColorStop(0.58, 'rgba(6, 12, 24, 0.42)')
    vignette.addColorStop(1, 'rgba(4, 9, 18, 0.84)')
    ctx.fillStyle = vignette
    ctx.fillRect(0, 0, 1024, 1024)

    // Subtle golden compass ring around the central emblem
    ctx.save()
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.25)'
    ctx.lineWidth = 2.5
    ctx.setLineDash([10, 8])
    ctx.beginPath()
    ctx.arc(512, 512, 225, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()

    // Diagonal Adventure Logo in Center
    ctx.save()
    ctx.translate(512, 512)
    ctx.rotate(-Math.PI / 4)

    ctx.fillStyle = 'rgba(253, 224, 71, 0.92)'
    ctx.font = '900 32px "Lilita One", "Arial Rounded MT Bold", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('JELAJAH ASIA', 0, -54)

    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)'
    ctx.shadowBlur = 18
    ctx.shadowOffsetY = 8
    ctx.fillStyle = '#ffffff'
    ctx.font = '900 104px "Lilita One", "Arial Rounded MT Bold", sans-serif'
    ctx.fillText('POLYVILLE', 0, 34)

    // Red & gold accent ribbon under logo
    ctx.shadowBlur = 0
    ctx.fillStyle = '#ef4444'
    ctx.fillRect(-165, 50, 330, 11)
    ctx.fillStyle = '#facc15'
    ctx.fillRect(-165, 61, 330, 5)
    ctx.restore()
  }

  renderCourtyard()
  const tex = finalizeTexture(canvas)
  cachedWorldMap = tex

  let rafScheduled = false
  const scheduleRedraw = () => {
    if (rafScheduled) return
    rafScheduled = true
    requestAnimationFrame(() => {
      rafScheduled = false
      renderCourtyard()
      tex.needsUpdate = true
    })
  }

  // Load each country's iconic artwork and batch courtyard collage redraws per frame
  for (const slot of COURTYARD_COLLAGE_SLOTS) {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      loadedImages.set(slot.image, img)
      scheduleRedraw()
    }
    img.src = withAssetVersion(slot.image)
  }

  return tex
}

const JATENG_COLLAGE_SLOTS: {
  image: string
  gx: number
  gy: number
  accent: string
}[] = [
  { image: '/landmarks/jateng/jt-55-baturraden.webp', gx: 0, gy: 0, accent: '#2563eb' }, // Purwokerto
  { image: '/landmarks/tile-18-borobudur.webp', gx: 1, gy: 0, accent: '#dc2626' },      // Borobudur
  { image: '/landmarks/jateng/jt-50-prambanan.webp', gx: 2, gy: 0, accent: '#f59e0b' },  // Prambanan
  { image: '/landmarks/jateng/jt-38-lawangsewu.webp', gx: 0, gy: 1, accent: '#eab308' }, // Semarang
  { image: '/landmarks/jateng/jt-44-keraton.webp', gx: 2, gy: 1, accent: '#10b981' },    // Solo
  { image: '/landmarks/jateng/jt-48-jogja.webp', gx: 0, gy: 2, accent: '#f97316' },      // Tugu Jogja
  { image: '/landmarks/jateng/jt-32-dieng.webp', gx: 1, gy: 2, accent: '#06b6d4' },      // Dieng
  { image: '/landmarks/jateng/jt-25-menarakudus.webp', gx: 2, gy: 2, accent: '#ea580c' }, // Kudus
]

export function getJatengCourtyardTexture(): THREE.CanvasTexture {
  if (cachedJatengMap) return cachedJatengMap

  const [canvas, ctx] = createCanvas(1024, 1024)
  const loadedImages = new Map<string, HTMLImageElement>()

  const renderCourtyard = () => {
    ctx.fillStyle = '#1b0f08'
    ctx.fillRect(0, 0, 1024, 1024)

    const pad = 26
    const gap = 14
    const cellSize = (1024 - pad * 2 - gap * 2) / 3

    for (const slot of JATENG_COLLAGE_SLOTS) {
      const x = pad + slot.gx * (cellSize + gap)
      const y = pad + slot.gy * (cellSize + gap)
      const img = loadedImages.get(slot.image)

      ctx.save()
      ctx.beginPath()
      ctx.roundRect(x, y, cellSize, cellSize, 26)
      ctx.clip()

      if (img && img.complete && img.naturalWidth > 0) {
        drawCoverImage(ctx, img, x, y, cellSize, cellSize)
      } else {
        const fallback = ctx.createLinearGradient(x, y, x + cellSize, y + cellSize)
        fallback.addColorStop(0, '#3b1d0e')
        fallback.addColorStop(1, '#1c0f08')
        ctx.fillStyle = fallback
        ctx.fillRect(x, y, cellSize, cellSize)
      }

      ctx.fillStyle = 'rgba(28, 14, 6, 0.42)'
      ctx.fillRect(x, y, cellSize, cellSize)
      ctx.restore()

      ctx.save()
      ctx.strokeStyle = slot.accent
      ctx.globalAlpha = 0.42
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.roundRect(x + 2, y + 2, cellSize - 4, cellSize - 4, 24)
      ctx.stroke()
      ctx.restore()
    }

    const centerGrad = ctx.createRadialGradient(512, 512, 40, 512, 512, 315)
    centerGrad.addColorStop(0, 'rgba(34, 16, 7, 0.96)')
    centerGrad.addColorStop(0.65, 'rgba(34, 16, 7, 0.88)')
    centerGrad.addColorStop(1, 'rgba(34, 16, 7, 0)')
    ctx.fillStyle = centerGrad
    ctx.beginPath()
    ctx.arc(512, 512, 315, 0, Math.PI * 2)
    ctx.fill()

    const vignette = ctx.createRadialGradient(512, 512, 220, 512, 512, 720)
    vignette.addColorStop(0, 'rgba(24, 12, 5, 0.16)')
    vignette.addColorStop(0.58, 'rgba(24, 12, 5, 0.38)')
    vignette.addColorStop(1, 'rgba(18, 9, 4, 0.8)')
    ctx.fillStyle = vignette
    ctx.fillRect(0, 0, 1024, 1024)

    ctx.save()
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)'
    ctx.lineWidth = 3
    ctx.setLineDash([10, 8])
    ctx.beginPath()
    ctx.arc(512, 512, 232, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()

    ctx.save()
    ctx.translate(512, 512)
    ctx.rotate(-Math.PI / 4)

    ctx.fillStyle = 'rgba(253, 224, 71, 0.96)'
    ctx.font = '900 30px "Lilita One", "Arial Rounded MT Bold", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('JELAJAH JAWA TENGAH', 0, -54)

    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)'
    ctx.shadowBlur = 18
    ctx.shadowOffsetY = 8
    ctx.fillStyle = '#ffffff'
    ctx.font = '900 104px "Lilita One", "Arial Rounded MT Bold", sans-serif'
    ctx.fillText('POLYVILLE', 0, 34)

    ctx.shadowBlur = 0
    ctx.fillStyle = '#d97706'
    ctx.fillRect(-175, 50, 350, 11)
    ctx.fillStyle = '#fde047'
    ctx.fillRect(-175, 61, 350, 5)
    ctx.restore()
  }

  renderCourtyard()
  const tex = finalizeTexture(canvas)
  cachedJatengMap = tex

  let rafScheduled = false
  const scheduleRedraw = () => {
    if (rafScheduled) return
    rafScheduled = true
    requestAnimationFrame(() => {
      rafScheduled = false
      renderCourtyard()
      tex.needsUpdate = true
    })
  }

  for (const slot of JATENG_COLLAGE_SLOTS) {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      loadedImages.set(slot.image, img)
      scheduleRedraw()
    }
    img.src = withAssetVersion(slot.image)
  }

  return tex
}

export function getCardDeckTexture(kind: 'undian' | 'paspor'): THREE.CanvasTexture {
  if (cachedDecks[kind]) return cachedDecks[kind]

  const [canvas, ctx] = createCanvas(512, 340)

  // White card border
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 512, 340)

  if (kind === 'undian') {
    const grad = ctx.createLinearGradient(0, 0, 512, 340)
    grad.addColorStop(0, '#16a34a')
    grad.addColorStop(1, '#065f46')
    ctx.fillStyle = grad
    ctx.fillRect(16, 16, 480, 308)

    // Target bullseye circle
    ctx.fillStyle = 'rgba(255,255,255,0.92)'
    ctx.beginPath()
    ctx.arc(355, 170, 90, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#22c55e'
    ctx.beginPath()
    ctx.arc(355, 170, 60, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#facc15'
    ctx.beginPath()
    ctx.arc(355, 170, 30, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = '#ffffff'
    ctx.font = '900 44px sans-serif'
    ctx.fillText('Kartu', 42, 130)
    ctx.fillText('Undian', 42, 185)
    ctx.fillStyle = '#fde047'
    ctx.font = '800 22px sans-serif'
    ctx.fillText('KEJUTAN!', 42, 235)
  } else {
    const grad = ctx.createLinearGradient(0, 0, 512, 340)
    grad.addColorStop(0, '#ef4444')
    grad.addColorStop(1, '#b91c1c')
    ctx.fillStyle = grad
    ctx.fillRect(16, 16, 480, 308)

    // Cute yellow suitcase graphic
    ctx.fillStyle = '#facc15'
    ctx.strokeStyle = '#78350f'
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.roundRect(295, 78, 160, 185, 22)
    ctx.fill()
    ctx.stroke()

    ctx.strokeStyle = '#fde047'
    ctx.lineWidth = 10
    ctx.strokeRect(345, 50, 60, 28)

    ctx.fillStyle = '#ef4444'
    ctx.fillRect(320, 125, 110, 14)
    ctx.fillStyle = '#0ea5e9'
    ctx.fillRect(320, 165, 110, 14)

    ctx.fillStyle = '#ffffff'
    ctx.font = '900 44px sans-serif'
    ctx.fillText('Paspor', 40, 132)
    ctx.fillText('Traveling', 40, 188)
    ctx.fillStyle = '#fde047'
    ctx.font = '800 22px sans-serif'
    ctx.fillText('BONUS TRIP!', 40, 238)
  }

  const tex = finalizeTexture(canvas)
  cachedDecks[kind] = tex
  return tex
}

export function getFlagTexture(code: AsianCountryCode): THREE.CanvasTexture {
  const existing = cachedFlags[code]
  if (existing) return existing

  const [canvas, ctx] = createCanvas(192, 128)
  const w = 192
  const h = 128

  switch (code) {
    case 'id': {
      ctx.fillStyle = '#ef4444'
      ctx.fillRect(0, 0, w, h / 2)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, h / 2, w, h / 2)
      break
    }
    case 'jp': {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#dc2626'
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, 34, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case 'vn': {
      ctx.fillStyle = '#dc2626'
      ctx.fillRect(0, 0, w, h)
      drawStar(ctx, w / 2, h / 2, 5, 32, 13, '#facc15')
      break
    }
    case 'cn': {
      ctx.fillStyle = '#dc2626'
      ctx.fillRect(0, 0, w, h)
      drawStar(ctx, 42, 40, 5, 20, 8, '#facc15')
      drawStar(ctx, 76, 20, 5, 7, 3, '#facc15')
      drawStar(ctx, 88, 36, 5, 7, 3, '#facc15')
      drawStar(ctx, 84, 56, 5, 7, 3, '#facc15')
      drawStar(ctx, 68, 70, 5, 7, 3, '#facc15')
      break
    }
    case 'th': {
      ctx.fillStyle = '#ef4444'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, h * 0.17, w, h * 0.66)
      ctx.fillStyle = '#1d4ed8'
      ctx.fillRect(0, h * 0.34, w, h * 0.32)
      break
    }
    case 'sg': {
      ctx.fillStyle = '#ef4444'
      ctx.fillRect(0, 0, w, h / 2)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, h / 2, w, h / 2)
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(42, 32, 18, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ef4444'
      ctx.beginPath()
      ctx.arc(49, 32, 15, 0, Math.PI * 2)
      ctx.fill()
      drawStar(ctx, 64, 24, 5, 5, 2, '#ffffff')
      drawStar(ctx, 76, 32, 5, 5, 2, '#ffffff')
      drawStar(ctx, 64, 42, 5, 5, 2, '#ffffff')
      break
    }
    case 'my': {
      for (let i = 0; i < 14; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#ffffff'
        ctx.fillRect(0, (i * h) / 14, w, h / 14 + 1)
      }
      ctx.fillStyle = '#1e3a8a'
      ctx.fillRect(0, 0, w * 0.52, h * 0.57)
      ctx.fillStyle = '#facc15'
      ctx.beginPath()
      ctx.arc(40, 36, 18, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#1e3a8a'
      ctx.beginPath()
      ctx.arc(47, 36, 15, 0, Math.PI * 2)
      ctx.fill()
      drawStar(ctx, 66, 36, 8, 12, 5, '#facc15')
      break
    }
    case 'kr': {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, w, h)
      // Taegeuk
      ctx.fillStyle = '#ef4444'
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, 26, Math.PI, 0)
      ctx.fill()
      ctx.fillStyle = '#1d4ed8'
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, 26, 0, Math.PI)
      ctx.fill()
      ctx.fillStyle = '#ef4444'
      ctx.beginPath()
      ctx.arc(w / 2 - 13, h / 2, 13, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#1d4ed8'
      ctx.beginPath()
      ctx.arc(w / 2 + 13, h / 2, 13, 0, Math.PI * 2)
      ctx.fill()
      // Corner bars
      ctx.fillStyle = '#0f172a'
      ctx.fillRect(26, 20, 26, 5)
      ctx.fillRect(26, 29, 26, 5)
      ctx.fillRect(140, 20, 26, 5)
      ctx.fillRect(140, 29, 26, 5)
      ctx.fillRect(26, 94, 26, 5)
      ctx.fillRect(26, 103, 26, 5)
      ctx.fillRect(140, 94, 26, 5)
      ctx.fillRect(140, 103, 26, 5)
      break
    }
    case 'kh': {
      ctx.fillStyle = '#032ea1'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#e00025'
      ctx.fillRect(0, h * 0.25, w, h * 0.5)
      // Stylized Angkor Wat silhouette
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(62, 76, 68, 12)
      ctx.fillRect(72, 62, 48, 14)
      ctx.fillRect(90, 40, 12, 24)
      ctx.fillRect(73, 48, 10, 16)
      ctx.fillRect(109, 48, 10, 16)
      break
    }
    case 'in': {
      ctx.fillStyle = '#ff9933'
      ctx.fillRect(0, 0, w, h / 3)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, h / 3, w, h / 3)
      ctx.fillStyle = '#138808'
      ctx.fillRect(0, (h * 2) / 3, w, h / 3)
      ctx.strokeStyle = '#000080'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, 16, 0, Math.PI * 2)
      ctx.stroke()
      break
    }
    case 'ae': {
      ctx.fillStyle = '#00732f'
      ctx.fillRect(0, 0, w, h / 3)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, h / 3, w, h / 3)
      ctx.fillStyle = '#000000'
      ctx.fillRect(0, (h * 2) / 3, w, h / 3)
      ctx.fillStyle = '#ff0000'
      ctx.fillRect(0, 0, w * 0.26, h)
      break
    }
    default: {
      if (code.startsWith('jt_')) {
        // Warm cream-gold royal badge backdrop so official kabupaten/kota seals pop clearly
        const drawBadgeBase = () => {
          const grad = ctx.createLinearGradient(0, 0, w, h)
          grad.addColorStop(0, '#fffbeb')
          grad.addColorStop(1, '#fef3c7')
          ctx.fillStyle = grad
          ctx.fillRect(0, 0, w, h)

          ctx.strokeStyle = '#b45309'
          ctx.lineWidth = 5
          ctx.strokeRect(4, 4, w - 8, h - 8)
        }

        drawBadgeBase()

        const tex = finalizeTexture(canvas)
        cachedFlags[code] = tex

        const img = new Image()
        img.crossOrigin = 'anonymous'
        img.onload = () => {
          const iw = img.naturalWidth || img.width
          const ih = img.naturalHeight || img.height
          if (!iw || !ih) return
          drawBadgeBase()
          const padX = 14
          const padY = 8
          const scale = Math.min((w - padX * 2) / iw, (h - padY * 2) / ih)
          const dw = iw * scale
          const dh = ih * scale
          ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh)
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)'
          ctx.lineWidth = 4
          ctx.strokeRect(0, 0, w, h)
          tex.needsUpdate = true
        }
        img.src = withAssetVersion(`/logos/jateng/${code}.webp`)
        return tex
      }
      break
    }
  }

  // Subtle flag border
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)'
  ctx.lineWidth = 4
  ctx.strokeRect(0, 0, w, h)

  const tex = finalizeTexture(canvas)
  cachedFlags[code] = tex
  return tex
}

export function getVignetteOverlayTexture(): THREE.CanvasTexture {
  if (cachedVignette) return cachedVignette

  const [canvas, ctx] = createCanvas(256, 320)

  // Radial vignette darkening outer edges smoothly
  const rad = ctx.createRadialGradient(128, 130, 38, 128, 150, 175)
  rad.addColorStop(0, 'rgba(8, 15, 29, 0.0)')
  rad.addColorStop(0.6, 'rgba(8, 15, 29, 0.22)')
  rad.addColorStop(1, 'rgba(8, 15, 29, 0.85)')
  ctx.fillStyle = rad
  ctx.fillRect(0, 0, 256, 320)

  // Bottom gradient fade so city/country name area sits cleanly on dark edge
  const bottomGrad = ctx.createLinearGradient(0, 160, 0, 320)
  bottomGrad.addColorStop(0, 'rgba(8, 15, 29, 0.0)')
  bottomGrad.addColorStop(0.55, 'rgba(8, 15, 29, 0.55)')
  bottomGrad.addColorStop(1, 'rgba(8, 15, 29, 0.92)')
  ctx.fillStyle = bottomGrad
  ctx.fillRect(0, 160, 256, 160)

  // Subtle top shadow behind flag & country pill
  const topGrad = ctx.createLinearGradient(0, 0, 0, 90)
  topGrad.addColorStop(0, 'rgba(8, 15, 29, 0.65)')
  topGrad.addColorStop(1, 'rgba(8, 15, 29, 0.0)')
  ctx.fillStyle = topGrad
  ctx.fillRect(0, 0, 256, 90)

  cachedVignette = finalizeTexture(canvas)
  return cachedVignette
}

export function getLabelPillTexture(): THREE.CanvasTexture {
  if (cachedLabelPill) return cachedLabelPill

  const [canvas, ctx] = createCanvas(256, 72)
  ctx.fillStyle = 'rgba(10, 19, 36, 0.88)'
  ctx.beginPath()
  ctx.roundRect(4, 4, 248, 64, 20)
  ctx.fill()

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.roundRect(4, 4, 248, 64, 20)
  ctx.stroke()

  cachedLabelPill = finalizeTexture(canvas)
  return cachedLabelPill
}

export function getTileHighlightTexture(
  hexColor: string,
  fillAlpha = 0.14,
): THREE.CanvasTexture {
  const key = `${hexColor}::${fillAlpha}`
  if (cachedFrames[key]) return cachedFrames[key]

  const [canvas, ctx] = createCanvas(256, 384)
  ctx.clearRect(0, 0, 256, 384)

  // Very subtle translucent tint across interior so artwork stays crisp & visible
  ctx.fillStyle = hexColor
  ctx.globalAlpha = fillAlpha
  ctx.fillRect(10, 10, 236, 364)

  // Crisp glowing outer frame
  ctx.globalAlpha = 0.92
  ctx.strokeStyle = hexColor
  ctx.lineWidth = 14
  ctx.strokeRect(7, 7, 242, 370)

  // Soft inner rim highlight
  ctx.globalAlpha = 0.55
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 4
  ctx.strokeRect(15, 15, 226, 354)

  const tex = finalizeTexture(canvas)
  cachedFrames[key] = tex
  return tex
}

export function getWoodTableTexture(): THREE.CanvasTexture {
  if (cachedWoodTable) return cachedWoodTable

  const [canvas, ctx] = createCanvas(512, 512)
  ctx.fillStyle = '#5c3a21'
  ctx.fillRect(0, 0, 512, 512)

  // Warm plank bands & wood grain streaks
  for (let p = 0; p < 8; p += 1) {
    const y = p * 64
    ctx.fillStyle = p % 2 === 0 ? 'rgba(139, 90, 43, 0.28)' : 'rgba(62, 36, 18, 0.25)'
    ctx.fillRect(0, y, 512, 64)
    ctx.fillStyle = 'rgba(28, 15, 7, 0.35)'
    ctx.fillRect(0, y, 512, 2)
  }

  for (let i = 0; i < 180; i += 1) {
    const y = (i * 29) % 512
    ctx.strokeStyle =
      i % 3 === 0 ? 'rgba(212, 163, 115, 0.12)' : 'rgba(38, 20, 9, 0.18)'
    ctx.lineWidth = 1 + (i % 3)
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(160, y + Math.sin(i) * 6, 340, y - Math.cos(i) * 6, 512, y)
    ctx.stroke()
  }

  const tex = finalizeTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(4, 4)
  cachedWoodTable = tex
  return tex
}

export function getOakFrameTexture(vertical = false): THREE.CanvasTexture {
  if (!vertical && cachedOakFrame) return cachedOakFrame
  if (vertical && cachedOakFrameVert) return cachedOakFrameVert

  const [canvas, ctx] = createCanvas(512, 256)

  // Warm honey-oak base
  const baseGrad = ctx.createLinearGradient(0, 0, 0, 256)
  baseGrad.addColorStop(0, '#ddb282')
  baseGrad.addColorStop(0.5, '#cfa06c')
  baseGrad.addColorStop(1, '#c08c54')
  ctx.fillStyle = baseGrad
  ctx.fillRect(0, 0, 512, 256)

  // Fine organic oak grain waves
  for (let i = 0; i < 110; i += 1) {
    const y = (i * 19) % 256
    ctx.strokeStyle =
      i % 3 === 0 ? 'rgba(120, 68, 28, 0.24)' : 'rgba(255, 232, 198, 0.16)'
    ctx.lineWidth = 1 + (i % 2)
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(150, y + Math.sin(i * 0.7) * 8, 360, y - Math.cos(i * 0.5) * 8, 512, y)
    ctx.stroke()
  }

  // Subtle wood knots
  const drawKnot = (kx: number, ky: number, rx: number, ry: number) => {
    ctx.save()
    ctx.strokeStyle = 'rgba(105, 55, 20, 0.28)'
    ctx.lineWidth = 2
    for (let r = 1; r <= 3; r += 1) {
      ctx.beginPath()
      ctx.ellipse(kx, ky, rx * r * 0.45, ry * r * 0.45, 0.1, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.restore()
  }
  drawKnot(140, 86, 22, 8)
  drawKnot(385, 174, 18, 7)

  const tex = finalizeTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping

  if (vertical) {
    tex.center.set(0.5, 0.5)
    tex.rotation = Math.PI / 2
    tex.repeat.set(3, 1)
    cachedOakFrameVert = tex
    return tex
  }

  tex.repeat.set(3, 1)
  cachedOakFrame = tex
  return tex
}

export function getFeltMatTexture(): THREE.CanvasTexture {
  if (cachedFeltMat) return cachedFeltMat

  const [canvas, ctx] = createCanvas(512, 512)
  const grad = ctx.createRadialGradient(256, 256, 60, 256, 256, 360)
  grad.addColorStop(0, '#134e4a')
  grad.addColorStop(0.75, '#0f3b3a')
  grad.addColorStop(1, '#0a2929')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 512, 512)

  // Subtle stitched golden-tan mat trim border
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)'
  ctx.lineWidth = 5
  ctx.setLineDash([14, 10])
  ctx.strokeRect(20, 20, 472, 472)

  cachedFeltMat = finalizeTexture(canvas)
  return cachedFeltMat
}

export function getSunlitTeakDeckTexture(): THREE.CanvasTexture {
  if (cachedSunlitDeck) return cachedSunlitDeck

  const [canvas, ctx] = createCanvas(512, 512)
  ctx.fillStyle = '#d9b184'
  ctx.fillRect(0, 0, 512, 512)

  // Warm sun-bleached resort teak plank boards
  const plankCount = 8
  const plankH = 512 / plankCount
  const tones = ['#e4c196', '#d8ae7e', '#dfb78a', '#cf9f6e']
  for (let p = 0; p < plankCount; p += 1) {
    const y = p * plankH
    ctx.fillStyle = tones[p % tones.length]
    ctx.fillRect(0, y, 512, plankH)

    // Warm golden sunlight wash along each plank
    const grad = ctx.createLinearGradient(0, y, 512, y + plankH)
    grad.addColorStop(0, 'rgba(255, 248, 231, 0.2)')
    grad.addColorStop(1, 'rgba(146, 64, 14, 0.1)')
    ctx.fillStyle = grad
    ctx.fillRect(0, y, 512, plankH)

    // Plank gap seam
    ctx.fillStyle = 'rgba(104, 62, 28, 0.42)'
    ctx.fillRect(0, y, 512, 2.5)

    // Staggered vertical plank end joints + brass nail dots
    const jointX = ((p * 173 + 96) % 440) + 36
    ctx.fillRect(jointX, y, 2, plankH)
    ctx.fillStyle = 'rgba(120, 72, 32, 0.45)'
    for (const dx of [-8, 10]) {
      ctx.beginPath()
      ctx.arc(jointX + dx, y + 12, 2, 0, Math.PI * 2)
      ctx.arc(jointX + dx, y + plankH - 12, 2, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Fine sunlit wood grain lines
  for (let i = 0; i < 150; i += 1) {
    const y = (i * 23) % 512
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(255, 244, 224, 0.2)' : 'rgba(130, 78, 36, 0.14)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(160, y + Math.sin(i) * 4, 350, y - Math.cos(i) * 4, 512, y)
    ctx.stroke()
  }

  const tex = finalizeTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(4, 4)
  cachedSunlitDeck = tex
  return tex
}

export function getTropicalOceanTexture(): THREE.CanvasTexture {
  if (cachedTropicalOcean) return cachedTropicalOcean

  const [canvas, ctx] = createCanvas(512, 512)
  // Uniform turquoise lagoon base so tile repeats have zero visible grid seams
  ctx.fillStyle = '#089ec4'
  ctx.fillRect(0, 0, 512, 512)

  // Wrap-safe soft sunlit & deep-teal caustic patches
  const patches = [
    { x: 120, y: 140, r: 145, color: 'rgba(56, 189, 248, 0.22)' },
    { x: 370, y: 360, r: 160, color: 'rgba(254, 240, 138, 0.16)' },
    { x: 390, y: 110, r: 130, color: 'rgba(14, 116, 144, 0.18)' },
    { x: 130, y: 390, r: 140, color: 'rgba(103, 232, 249, 0.2)' },
  ]
  for (const p of patches) {
    for (const ox of [-512, 0, 512]) {
      for (const oy of [-512, 0, 512]) {
        const px = p.x + ox
        const py = p.y + oy
        if (px + p.r < 0 || px - p.r > 512 || py + p.r < 0 || py - p.r > 512) continue
        const g = ctx.createRadialGradient(px, py, 8, px, py, p.r)
        g.addColorStop(0, p.color)
        g.addColorStop(1, 'rgba(8, 158, 196, 0)')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, 512, 512)
      }
    }
  }

  // Wrap-safe shimmering wave caustic arcs
  for (let i = 0; i < 64; i += 1) {
    const x = (i * 89) % 512
    const y = (i * 137) % 512
    const w = 38 + (i % 4) * 14
    ctx.strokeStyle =
      i % 3 === 0 ? 'rgba(254, 243, 199, 0.3)' : 'rgba(186, 230, 253, 0.28)'
    ctx.lineWidth = 2
    for (const ox of [-512, 0, 512]) {
      const wx = x + ox
      if (wx + w < 0 || wx - w > 512) continue
      ctx.beginPath()
      ctx.moveTo(wx - w, y)
      ctx.quadraticCurveTo(wx, y - 7, wx + w, y)
      ctx.stroke()
    }
  }

  const tex = finalizeTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(16, 16)
  cachedTropicalOcean = tex
  return tex
}

export function getSunsetSkyTexture(): THREE.CanvasTexture {
  if (cachedSunsetSky) return cachedSunsetSky

  const [canvas, ctx] = createCanvas(256, 512)
  // Realistic golden-hour tropical sky from twilight blue zenith down to warm sunset horizon
  const sky = ctx.createLinearGradient(0, 0, 0, 512)
  sky.addColorStop(0.0, '#2e5484')
  sky.addColorStop(0.24, '#4e6f98')
  sky.addColorStop(0.38, '#9a7e95')
  sky.addColorStop(0.46, '#e0957f')
  sky.addColorStop(0.51, '#f8be8b')
  sky.addColorStop(0.56, '#fde2a8')
  sky.addColorStop(1.0, '#f4bc8e')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 256, 512)

  // Soft warm atmospheric glow near horizon band
  const haze = ctx.createRadialGradient(128, 266, 8, 128, 266, 140)
  haze.addColorStop(0, 'rgba(254, 243, 199, 0.45)')
  haze.addColorStop(0.5, 'rgba(251, 146, 60, 0.2)')
  haze.addColorStop(1, 'rgba(251, 146, 60, 0)')
  ctx.fillStyle = haze
  ctx.fillRect(0, 0, 256, 512)

  const tex = finalizeTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  cachedSunsetSky = tex
  return tex
}

export function getSunsetGlowTexture(): THREE.CanvasTexture {
  if (cachedSunsetGlow) return cachedSunsetGlow

  const [canvas, ctx] = createCanvas(512, 512)
  ctx.clearRect(0, 0, 512, 512)

  // Continuous smooth radial atmospheric sunset bloom (no hard rings)
  const g = ctx.createRadialGradient(256, 256, 4, 256, 256, 252)
  g.addColorStop(0.0, 'rgba(255, 254, 242, 1.0)')
  g.addColorStop(0.11, 'rgba(254, 249, 195, 0.98)')
  g.addColorStop(0.16, 'rgba(253, 224, 71, 0.78)')
  g.addColorStop(0.28, 'rgba(251, 146, 60, 0.42)')
  g.addColorStop(0.48, 'rgba(244, 114, 182, 0.16)')
  g.addColorStop(0.75, 'rgba(244, 114, 182, 0.04)')
  g.addColorStop(1.0, 'rgba(244, 114, 182, 0.0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 512, 512)

  cachedSunsetGlow = finalizeTexture(canvas)
  return cachedSunsetGlow
}

export function getSunWaterReflectionTexture(): THREE.CanvasTexture {
  if (cachedSunWaterReflection) return cachedSunWaterReflection

  const [canvas, ctx] = createCanvas(256, 512)
  ctx.clearRect(0, 0, 256, 512)

  // Soft vertical atmospheric reflection column
  const col = ctx.createRadialGradient(128, 256, 12, 128, 256, 230)
  col.addColorStop(0.0, 'rgba(254, 240, 138, 0.34)')
  col.addColorStop(0.5, 'rgba(251, 191, 36, 0.14)')
  col.addColorStop(1.0, 'rgba(251, 191, 36, 0.0)')
  ctx.fillStyle = col
  ctx.fillRect(0, 0, 256, 512)

  // Broken sunlit ocean shimmer streaks tapering toward center
  for (let i = 0; i < 140; i += 1) {
    const t = (i * 19) % 512
    const yNorm = Math.sin((t / 512) * Math.PI)
    const spread = 14 + yNorm * 48
    const cx = 128 + Math.sin(i * 2.7) * spread * 0.6
    const w = (10 + (i % 6) * 8) * (0.4 + 0.6 * yNorm)
    const alpha = (0.18 + (i % 5) * 0.09) * yNorm
    ctx.strokeStyle =
      i % 3 === 0
        ? `rgba(255, 253, 232, ${alpha.toFixed(2)})`
        : `rgba(253, 224, 71, ${(alpha * 0.85).toFixed(2)})`
    ctx.lineWidth = 1.6 + (i % 2)
    ctx.beginPath()
    ctx.moveTo(cx - w, t)
    ctx.lineTo(cx + w, t)
    ctx.stroke()
  }

  cachedSunWaterReflection = finalizeTexture(canvas)
  return cachedSunWaterReflection
}

export function getTropicalMatTexture(): THREE.CanvasTexture {
  if (cachedTropicalMat) return cachedTropicalMat

  const [canvas, ctx] = createCanvas(512, 512)
  const grad = ctx.createRadialGradient(256, 256, 40, 256, 256, 365)
  grad.addColorStop(0, '#0f766e')
  grad.addColorStop(0.7, '#115e59')
  grad.addColorStop(1, '#134e4a')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 512, 512)

  // Subtle woven linen texture
  ctx.strokeStyle = 'rgba(255, 251, 235, 0.04)'
  ctx.lineWidth = 1
  for (let i = 0; i < 512; i += 6) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, 512)
    ctx.moveTo(0, i)
    ctx.lineTo(512, i)
    ctx.stroke()
  }

  // Sunlit sandy-gold double coastal border
  ctx.strokeStyle = '#fbbf24'
  ctx.lineWidth = 6
  ctx.strokeRect(16, 16, 480, 480)

  ctx.strokeStyle = 'rgba(254, 243, 199, 0.72)'
  ctx.lineWidth = 2.5
  ctx.setLineDash([14, 8])
  ctx.strokeRect(28, 28, 456, 456)
  ctx.setLineDash([])

  cachedTropicalMat = finalizeTexture(canvas)
  return cachedTropicalMat
}

export function getBambooCoralFrameTexture(vertical = false): THREE.CanvasTexture {
  if (!vertical && cachedBambooFrame) return cachedBambooFrame
  if (vertical && cachedBambooFrameVert) return cachedBambooFrameVert

  const [canvas, ctx] = createCanvas(512, 256)

  // Sunlit honey-bamboo / golden teak frame base
  const baseGrad = ctx.createLinearGradient(0, 0, 0, 256)
  baseGrad.addColorStop(0, '#ecc99a')
  baseGrad.addColorStop(0.5, '#dfb37c')
  baseGrad.addColorStop(1, '#cc985c')
  ctx.fillStyle = baseGrad
  ctx.fillRect(0, 0, 512, 256)

  // Fine bamboo / teak grain streaks
  for (let i = 0; i < 95; i += 1) {
    const y = (i * 19) % 256
    ctx.strokeStyle =
      i % 3 === 0 ? 'rgba(146, 86, 36, 0.22)' : 'rgba(255, 247, 232, 0.22)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(160, y + Math.sin(i * 0.7) * 6, 350, y - Math.cos(i * 0.5) * 6, 512, y)
    ctx.stroke()
  }

  // Turquoise ocean & warm cream inlay pinstripe along frame edge
  ctx.fillStyle = '#0d9488'
  ctx.fillRect(0, 14, 512, 10)
  ctx.fillRect(0, 232, 512, 10)
  ctx.fillStyle = 'rgba(254, 243, 199, 0.85)'
  ctx.fillRect(0, 26, 512, 3)
  ctx.fillRect(0, 227, 512, 3)

  const tex = finalizeTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping

  if (vertical) {
    tex.center.set(0.5, 0.5)
    tex.rotation = Math.PI / 2
    tex.repeat.set(3, 1)
    cachedBambooFrameVert = tex
    return tex
  }

  tex.repeat.set(3, 1)
  cachedBambooFrame = tex
  return tex
}

export function getBoardAOShadowTexture(): THREE.CanvasTexture {
  if (cachedBoardAO) return cachedBoardAO

  const [canvas, ctx] = createCanvas(512, 512)
  ctx.clearRect(0, 0, 512, 512)

  const grad = ctx.createRadialGradient(256, 256, 165, 256, 256, 256)
  grad.addColorStop(0, 'rgba(5, 8, 15, 0.72)')
  grad.addColorStop(0.72, 'rgba(5, 8, 15, 0.42)')
  grad.addColorStop(1, 'rgba(5, 8, 15, 0.0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 512, 512)

  cachedBoardAO = finalizeTexture(canvas)
  return cachedBoardAO
}

export function getBuildingFacadeTexture(
  floors: number,
  cols: number,
  style: 'classic' | 'palace' | 'glass' = 'classic',
): THREE.CanvasTexture {
  const key = `${floors}x${cols}-${style}`
  if (cachedFacades[key]) return cachedFacades[key]

  const w = 128
  const h = Math.max(64, floors * 48)
  const [canvas, ctx] = createCanvas(w, h)

  // Base facade wall gradient
  const wallGrad = ctx.createLinearGradient(0, 0, 0, h)
  if (style === 'palace') {
    wallGrad.addColorStop(0, '#fef9c3')
    wallGrad.addColorStop(1, '#fde68a')
  } else if (style === 'glass') {
    wallGrad.addColorStop(0, '#f8fafc')
    wallGrad.addColorStop(1, '#e2e8f0')
  } else {
    wallGrad.addColorStop(0, '#ffffff')
    wallGrad.addColorStop(1, '#e2e8f0')
  }
  ctx.fillStyle = wallGrad
  ctx.fillRect(0, 0, w, h)

  // Corner pillar / structural trim
  if (style === 'palace') {
    ctx.fillStyle = '#991b1b'
    ctx.fillRect(0, 0, 8, h)
    ctx.fillRect(w - 8, 0, 8, h)
    ctx.fillStyle = '#d97706'
    ctx.fillRect(8, 0, 3, h)
    ctx.fillRect(w - 11, 0, 3, h)
  } else {
    ctx.fillStyle = '#cbd5e1'
    ctx.fillRect(0, 0, 5, h)
    ctx.fillRect(w - 5, 0, 5, h)
  }

  const floorH = h / floors
  const padX = style === 'palace' ? 14 : 10
  const usableW = w - padX * 2
  const cellW = usableW / cols

  for (let r = 0; r < floors; r += 1) {
    const fy = r * floorH

    // Floor divider band
    ctx.fillStyle = style === 'palace' ? '#b45309' : '#cbd5e1'
    ctx.fillRect(0, fy, w, style === 'palace' ? 4 : 3)

    for (let c = 0; c < cols; c += 1) {
      const winW = Math.max(10, cellW * 0.62)
      const winH = Math.max(12, floorH * 0.56)
      const wx = padX + c * cellW + (cellW - winW) / 2
      const wy = fy + (floorH - winH) / 2 + 1

      // Window outer frame
      ctx.fillStyle = style === 'palace' ? '#451a03' : '#94a3b8'
      ctx.fillRect(wx - 2, wy - 2, winW + 4, winH + 4)

      if (style === 'palace') {
        // Warm illuminated lattice shoji window
        const paneGrad = ctx.createLinearGradient(wx, wy, wx, wy + winH)
        paneGrad.addColorStop(0, '#fef08a')
        paneGrad.addColorStop(1, '#f59e0b')
        ctx.fillStyle = paneGrad
        ctx.fillRect(wx, wy, winW, winH)
        ctx.fillStyle = '#451a03'
        ctx.fillRect(wx + winW / 2 - 1, wy, 2, winH)
        ctx.fillRect(wx, wy + winH / 2 - 1, winW, 2)
      } else {
        // Glossy blue sky reflection window glass
        const glassGrad = ctx.createLinearGradient(wx, wy, wx + winW, wy + winH)
        if (style === 'glass') {
          glassGrad.addColorStop(0, '#0ea5e9')
          glassGrad.addColorStop(0.55, '#38bdf8')
          glassGrad.addColorStop(1, '#1e3a8a')
        } else {
          glassGrad.addColorStop(0, '#1d4ed8')
          glassGrad.addColorStop(0.5, '#38bdf8')
          glassGrad.addColorStop(1, '#0f172a')
        }
        ctx.fillStyle = glassGrad
        ctx.fillRect(wx, wy, winW, winH)

        // Crisp white highlight streak across pane
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)'
        ctx.beginPath()
        ctx.moveTo(wx + 2, wy + 2)
        ctx.lineTo(wx + winW * 0.55, wy + 2)
        ctx.lineTo(wx + 2, wy + winH * 0.55)
        ctx.closePath()
        ctx.fill()

        // White window sill
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(wx - 2, wy + winH + 1, winW + 4, 2)
      }
    }
  }

  // Ground stone plinth edge
  ctx.fillStyle = style === 'palace' ? '#78350f' : '#94a3b8'
  ctx.fillRect(0, h - 5, w, 5)

  const tex = finalizeTexture(canvas)
  cachedFacades[key] = tex
  return tex
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerRadius: number,
  innerRadius: number,
  color: string,
) {
  let rot = (Math.PI / 2) * 3
  const step = Math.PI / spikes
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(cx, cy - outerRadius)
  for (let i = 0; i < spikes; i += 1) {
    ctx.lineTo(cx + Math.cos(rot) * outerRadius, cy + Math.sin(rot) * outerRadius)
    rot += step
    ctx.lineTo(cx + Math.cos(rot) * innerRadius, cy + Math.sin(rot) * innerRadius)
    rot += step
  }
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  ctx.restore()
}

const BILL_PALETTES: Record<
  20 | 50 | 100 | 500,
  { paper: string; ink: string; accent: string; label: string }
> = {
  20: { paper: '#dcfce7', ink: '#15803d', accent: '#22c55e', label: '20' },
  50: { paper: '#fef3c7', ink: '#b45309', accent: '#f59e0b', label: '50' },
  100: { paper: '#cffafe', ink: '#0e7490', accent: '#06b6d4', label: '100' },
  500: { paper: '#f3e8ff', ink: '#6d28d9', accent: '#a855f7', label: '500' },
}

export function getDollarBillTexture(denom: 20 | 50 | 100 | 500): THREE.CanvasTexture {
  if (cachedDollarBills[denom]) return cachedDollarBills[denom]

  const pal = BILL_PALETTES[denom]
  const [canvas, ctx] = createCanvas(256, 128)

  ctx.fillStyle = pal.paper
  ctx.fillRect(0, 0, 256, 128)

  // Ornate inner bill border
  ctx.strokeStyle = pal.ink
  ctx.lineWidth = 6
  ctx.strokeRect(10, 10, 236, 108)
  ctx.lineWidth = 2
  ctx.strokeStyle = pal.accent
  ctx.strokeRect(18, 18, 220, 92)

  // Center medallion
  ctx.fillStyle = pal.accent
  ctx.globalAlpha = 0.22
  ctx.beginPath()
  ctx.ellipse(128, 64, 42, 34, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1

  ctx.strokeStyle = pal.ink
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.ellipse(128, 64, 42, 34, 0, 0, Math.PI * 2)
  ctx.stroke()

  ctx.fillStyle = pal.ink
  ctx.font = '900 34px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(`$${pal.label}`, 128, 66)

  // Four corner denomination numbers
  ctx.font = '900 18px sans-serif'
  ctx.fillText(pal.label, 36, 32)
  ctx.fillText(pal.label, 220, 32)
  ctx.fillText(pal.label, 36, 98)
  ctx.fillText(pal.label, 220, 98)

  const tex = finalizeTexture(canvas)
  cachedDollarBills[denom] = tex
  return tex
}

function drawFlagBase(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  ownerColor: string,
  isMortgaged: boolean,
  isMonopolyComplete: boolean,
) {
  ctx.clearRect(0, 0, w, h)

  const baseColor = isMortgaged ? '#475569' : ownerColor
  const grad = ctx.createLinearGradient(0, 0, w, h)
  grad.addColorStop(0, baseColor)
  grad.addColorStop(1, isMortgaged ? '#334155' : baseColor)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  // Subtle fabric shading overlay
  const gloss = ctx.createLinearGradient(0, 0, 0, h)
  gloss.addColorStop(0, 'rgba(255,255,255,0.22)')
  gloss.addColorStop(0.5, 'rgba(255,255,255,0.02)')
  gloss.addColorStop(1, 'rgba(0,0,0,0.24)')
  ctx.fillStyle = gloss
  ctx.fillRect(0, 0, w, h)

  // Complete monopoly gets crisp white championship top/bottom stripes (no yellow borders)
  if (isMonopolyComplete && !isMortgaged) {
    ctx.fillStyle = 'rgba(255,255,255,0.92)'
    ctx.fillRect(0, 0, w, 9)
    ctx.fillRect(0, h - 9, w, 9)
  }

  // Hoist stripe near pole edge (right side of canvas u = 1)
  ctx.fillStyle =
    isMonopolyComplete && !isMortgaged ? 'rgba(255,255,255,0.48)' : 'rgba(255,255,255,0.26)'
  ctx.fillRect(w - 12, 0, 12, h)

  // Rounded square avatar medallion matching HUD TokenIcon style (without yellow borders)
  const badgeSize = 90
  const bx = 140 - badgeSize / 2
  const by = 72 - badgeSize / 2
  const r = 20

  ctx.save()
  ctx.beginPath()
  ctx.moveTo(bx + r, by)
  ctx.lineTo(bx + badgeSize - r, by)
  ctx.quadraticCurveTo(bx + badgeSize, by, bx + badgeSize, by + r)
  ctx.lineTo(bx + badgeSize, by + badgeSize - r)
  ctx.quadraticCurveTo(bx + badgeSize, by + badgeSize, bx + badgeSize - r, by + badgeSize)
  ctx.lineTo(bx + r, by + badgeSize)
  ctx.quadraticCurveTo(bx, by + badgeSize, bx, by + badgeSize - r)
  ctx.lineTo(bx, by + r)
  ctx.quadraticCurveTo(bx, by, bx + r, by)
  ctx.closePath()
  ctx.fillStyle = isMortgaged ? 'rgba(15,23,42,0.45)' : 'rgba(255,255,255,0.14)'
  ctx.fill()
  ctx.lineWidth = 4.5
  ctx.strokeStyle = 'rgba(255,255,255,0.88)'
  ctx.stroke()
  ctx.restore()
}

function strokeSvgPaths(ctx: CanvasRenderingContext2D, paths: string[]) {
  for (const d of paths) {
    ctx.stroke(new Path2D(d))
  }
}

function drawCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  filled = false,
) {
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  if (filled) ctx.fill()
  else ctx.stroke()
}

function drawTokenIconVector(
  ctx: CanvasRenderingContext2D,
  shape: TokenShape,
  centerX: number,
  centerY: number,
  size: number,
) {
  const scale = size / 24
  ctx.save()
  ctx.translate(centerX - size / 2, centerY - size / 2)
  ctx.scale(scale, scale)
  ctx.strokeStyle = '#ffffff'
  ctx.fillStyle = '#ffffff'
  ctx.lineWidth = 2.2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.shadowColor = 'rgba(0,0,0,0.4)'
  ctx.shadowBlur = 3
  ctx.shadowOffsetY = 1.5

  switch (shape) {
    case 'crown':
      strokeSvgPaths(ctx, [
        'M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z',
        'M5 21h14',
      ])
      break
    case 'rocket':
      strokeSvgPaths(ctx, [
        'M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5',
        'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09',
        'M9 12a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.4 22.4 0 0 1-4 2z',
        'M9 12H4s.55-3.03 2-4c1.62-1.08 5 .05 5 .05',
      ])
      break
    case 'car':
      strokeSvgPaths(ctx, [
        'M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2',
        'M9 17h6',
      ])
      drawCircle(ctx, 7, 17, 2)
      drawCircle(ctx, 17, 17, 2)
      break
    case 'hat':
      strokeSvgPaths(ctx, [
        'M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z',
        'M20 2v4',
        'M22 4h-4',
      ])
      drawCircle(ctx, 4, 20, 2)
      break
    case 'ship':
      strokeSvgPaths(ctx, [
        'M12 2v2',
        'M12 9.189V13',
        'M19 12V6a2 2 0 00-2-2H7a2 2 0 00-2 2v6',
        'M19.38 19A11.6 11.6 0 0021 13l-8.188-3.639a2 2 0 00-1.624 0L3 13.001a11.6 11.6 0 002.81 7.76',
        'M2 20c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1',
      ])
      break
    case 'plane':
      strokeSvgPaths(ctx, [
        'M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2',
      ])
      break
    case 'gem':
      strokeSvgPaths(ctx, [
        'M10.5 3 8 9l4 13 4-13-2.5-6',
        'M17 3a2 2 0 0 1 1.6.8l3 4a2 2 0 0 1 .013 2.382l-7.99 10.986a2 2 0 0 1-3.247 0l-7.99-10.986A2 2 0 0 1 2.4 7.8l2.998-3.997A2 2 0 0 1 7 3z',
        'M2 9h20',
      ])
      break
    case 'cat':
      strokeSvgPaths(ctx, [
        'M12 5c.67 0 1.35.09 2 .26 1.78-2 5.03-2.84 6.42-2.26 1.4.58-.42 7-.42 7 .57 1.07 1 2.24 1 3.44C21 17.9 16.97 21 12 21s-9-3-9-7.56c0-1.25.5-2.4 1-3.44 0 0-1.89-6.42-.5-7s4.72.23 6.5 2.23A9 9 0 0 1 12 5',
        'M8 14v.5',
        'M16 14v.5',
        'M11.25 16.25h1.5L12 17z',
      ])
      break
    case 'turban':
      strokeSvgPaths(ctx, [
        'M5 11a7 7 0 0 1 14 0',
        'M4.5 11c2.5 1.8 12.5 1.8 15 0',
        'M5.8 8.2c3 2.1 9 2.2 12.4 0',
        'M7.5 5.8c2.4 1.3 6.6 1.3 9 0',
        'M6.2 12l-1.5 7.5 3-1.2',
        'M7.5 12.5v2a4.5 4.5 0 0 0 9 0v-2',
      ])
      break
    case 'mouse':
      drawCircle(ctx, 7, 7.5, 3.5)
      drawCircle(ctx, 17, 7.5, 3.5)
      strokeSvgPaths(ctx, [
        'M6.5 11.5c0 4.2 2.4 7.5 5.5 7.5s5.5-3.3 5.5-7.5a5.5 5.5 0 0 0-11 0Z',
        'M4 14.5h3M17 14.5h3M4.5 16.5l2.5-.5M19.5 16.5l-2.5-.5',
      ])
      drawCircle(ctx, 12, 15.5, 1, true)
      break
    case 'pig':
      strokeSvgPaths(ctx, [
        'M5.5 9.5L4 5.5l4 1.8',
        'M18.5 9.5L20 5.5l-4 1.8',
      ])
      drawCircle(ctx, 12, 13, 7)
      ctx.beginPath()
      ctx.ellipse(12, 14.5, 3.5, 2.4, 0, 0, Math.PI * 2)
      ctx.stroke()
      drawCircle(ctx, 10.7, 14.5, 0.65, true)
      drawCircle(ctx, 13.3, 14.5, 0.65, true)
      drawCircle(ctx, 9.2, 10.8, 0.75, true)
      drawCircle(ctx, 14.8, 10.8, 0.75, true)
      break
    case 'caping':
      strokeSvgPaths(ctx, [
        'M2.5 11.5L12 4.5l9.5 7z',
        'M7.5 11.5v2.5a4.5 4.5 0 0 0 9 0v-2.5',
        'M9.5 18l-2 2.5M14.5 18l2 2.5',
      ])
      break
    case 'cowboy':
      strokeSvgPaths(ctx, [
        'M7.5 11L8.8 5.2Q12 6.6 15.2 5.2L16.5 11',
        'M7.8 9.2h8.4',
        'M3 9.6Q5.5 12.6 12 12.6Q18.5 12.6 21 9.6',
        'M8 12.3v1.6a4 4 0 0 0 8 0v-1.6',
        'M7.5 16.5L12 21l4.5-4.5z',
      ])
      break
    case 'barbie':
      drawCircle(ctx, 12, 7.5, 3.2)
      strokeSvgPaths(ctx, [
        'M15 6.5c2.2-.8 4.2.5 4.2 2.8 0 1.6-.9 2.7-1.6 3.5',
        'M9.5 11.5L12 13l2.5-1.5',
        'M9.5 12.5L7 20.5h10l-2.5-8',
      ])
      break
    case 'lion':
      drawCircle(ctx, 12, 12, 5)
      strokeSvgPaths(ctx, [
        'M12 3l1.8 2.4L16.5 4l.3 3 2.8 1.2-1.2 2.8 2 2.2-2.4 1.8.2 3-3 .2L13.5 21 12 19.2 10.5 21l-1.7-2.8-3-.2.2-3-2.4-1.8 2-2.2L4.4 8.2 7.2 7l.3-3 2.7 1.4z',
        'M10.5 13.5h3l-1.5 1.8z',
      ])
      break
    case 'monkey':
      drawCircle(ctx, 12, 12, 6)
      drawCircle(ctx, 4.5, 11.5, 2.2)
      drawCircle(ctx, 19.5, 11.5, 2.2)
      strokeSvgPaths(ctx, [
        'M8.5 9.5l2 1.2M15.5 9.5l-2 1.2',
        'M14.5 7.5l2 4',
        'M9 15.2c1.5 1.2 4.5 1.2 6 0',
      ])
      break
    case 'supra':
      drawCircle(ctx, 6.5, 17.5, 3)
      drawCircle(ctx, 17.5, 17.5, 3)
      drawCircle(ctx, 11.5, 7, 2.2)
      strokeSvgPaths(ctx, [
        'M6.5 17.5L10 12h4.5l3 5.5',
        'M14.5 12l1.8-4.5H19',
      ])
      break
    case 'shinchan':
      drawCircle(ctx, 12, 12, 7.2)
      strokeSvgPaths(ctx, [
        'M7.8 9.2h3.1M13.1 9.2h3.1',
        'M11 15.8a1 1 0 1 0 2 0',
      ])
      break
    case 'elephant':
      drawCircle(ctx, 12, 11.5, 5.5)
      strokeSvgPaths(ctx, [
        'M6.5 9.5C3.5 9 3 14.5 6.5 14.5',
        'M17.5 9.5C20.5 9 21 14.5 17.5 14.5',
        'M12 14.5v3.5c0 1.4 1.8 1.6 2.4 0.6',
      ])
      break
  }

  ctx.restore()
}

export function getOwnerFlagTexture(
  tokenShape: TokenShape,
  ownerColor: string,
  isMortgaged: boolean,
  isMonopolyComplete = false,
): THREE.CanvasTexture {
  const key = `${tokenShape}:${ownerColor}:${isMortgaged ? 1 : 0}:${isMonopolyComplete ? 1 : 0}`
  const existing = cachedOwnerFlags[key]
  if (existing) return existing

  const W = 256
  const H = 144
  const [canvas, ctx] = createCanvas(W, H)
  drawFlagBase(ctx, W, H, ownerColor, isMortgaged, isMonopolyComplete)
  drawTokenIconVector(ctx, tokenShape, 140, 72, 60)

  const tex = finalizeTexture(canvas)
  cachedOwnerFlags[key] = tex
  return tex
}

export function getMonasMarbleTexture(): THREE.CanvasTexture {
  if (cachedMonasMarble) return cachedMonasMarble

  const W = 128
  const H = 256
  const [canvas, ctx] = createCanvas(W, H)

  // Warm Italian-marble vertical gradient
  const grad = ctx.createLinearGradient(0, 0, W, H)
  grad.addColorStop(0, '#f8fafc')
  grad.addColorStop(0.5, '#f1f5f9')
  grad.addColorStop(1, '#e2e8f0')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, H)

  // Soft natural stone veining
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)'
  ctx.lineWidth = 1.5
  for (let i = 0; i < 6; i += 1) {
    ctx.beginPath()
    const startX = (i * 23 + 11) % W
    ctx.moveTo(startX, 0)
    ctx.bezierCurveTo(
      (startX + 18) % W,
      H * 0.33,
      (startX - 14 + W) % W,
      H * 0.66,
      (startX + 8) % W,
      H,
    )
    ctx.stroke()
  }

  // Carved horizontal stone slab courses
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.26)'
  ctx.lineWidth = 1.2
  for (let y = 16; y < H; y += 16) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(W, y)
    ctx.stroke()
  }

  // Center architectural vertical groove & side chamfer bevel
  ctx.fillStyle = 'rgba(100, 116, 139, 0.14)'
  ctx.fillRect(W / 2 - 2, 0, 4, H)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)'
  ctx.fillRect(2, 0, 5, H)
  ctx.fillStyle = 'rgba(71, 85, 105, 0.12)'
  ctx.fillRect(W - 6, 0, 6, H)

  const tex = finalizeTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  cachedMonasMarble = tex
  return tex
}

export function getPetronasTowerTexture(): THREE.CanvasTexture {
  if (cachedPetronasFacade) return cachedPetronasFacade

  const W = 128
  const H = 256
  const [canvas, ctx] = createCanvas(W, H)

  // Reflective brushed stainless-steel base
  const metalGrad = ctx.createLinearGradient(0, 0, W, 0)
  metalGrad.addColorStop(0, '#cbd5e1')
  metalGrad.addColorStop(0.5, '#f1f5f9')
  metalGrad.addColorStop(1, '#94a3b8')
  ctx.fillStyle = metalGrad
  ctx.fillRect(0, 0, W, H)

  // Alternating silver steel spandrel bands & ice-blue curtain-wall glass strips
  const floorH = 16
  for (let y = 0; y < H; y += floorH) {
    // Glass band
    const glassGrad = ctx.createLinearGradient(0, y + 4, 0, y + floorH - 2)
    glassGrad.addColorStop(0, '#0284c7')
    glassGrad.addColorStop(0.45, '#38bdf8')
    glassGrad.addColorStop(1, '#bae6fd')
    ctx.fillStyle = glassGrad
    ctx.fillRect(0, y + 4, W, floorH - 6)

    // Bright metallic steel visor fin above glass
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(0, y + 2, W, 2)

    // Crisp vertical steel mullions across windows
    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)'
    for (let x = 0; x < W; x += 16) {
      ctx.fillRect(x, y + 4, 2.5, floorH - 6)
    }
  }

  const tex = finalizeTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(2, 2)
  cachedPetronasFacade = tex
  return tex
}

export function getWatArunTexture(): THREE.CanvasTexture {
  if (cachedWatArunMosaic) return cachedWatArunMosaic

  const W = 128
  const H = 256
  const [canvas, ctx] = createCanvas(W, H)

  // Warm stone-ivory base matching Wat Arun's exterior stucco
  const grad = ctx.createLinearGradient(0, 0, 0, H)
  grad.addColorStop(0, '#f3efe6')
  grad.addColorStop(0.55, '#e2dbd0')
  grad.addColorStop(1, '#cbc2b5')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, H)

  // Alternating horizontal sandstone-amber cornices, teal-blue porcelain niches & white stucco ribs
  const bandH = 20
  for (let row = 0; row * bandH < H; row += 1) {
    const y = row * bandH
    // Warm amber/terracotta cornice molding band
    ctx.fillStyle = row % 2 === 0 ? '#d97706' : '#b45309'
    ctx.fillRect(0, y, W, 3.5)

    // Deep recessed shadow under cornice
    ctx.fillStyle = 'rgba(51, 65, 85, 0.35)'
    ctx.fillRect(0, y + 3.5, W, 2)

    // Delicate teal/slate-blue porcelain niche inlays across each tier
    for (let x = 4; x < W; x += 16) {
      ctx.fillStyle = row % 3 === 0 ? '#0284c7' : '#0f766e'
      ctx.fillRect(x, y + 8, 8, 8)
      ctx.fillStyle = '#f8fafc'
      ctx.fillRect(x + 2, y + 10, 4, 4)
    }
  }

  const tex = finalizeTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  cachedWatArunMosaic = tex
  return tex
}

let cachedJatengBatikFrieze: THREE.CanvasTexture | null = null
let cachedJatengCarvedWoodH: THREE.CanvasTexture | null = null
let cachedJatengCarvedWoodV: THREE.CanvasTexture | null = null

export function getJatengBatikCarvedFriezeTexture(): THREE.CanvasTexture {
  if (cachedJatengBatikFrieze) return cachedJatengBatikFrieze

  const W = 1024
  const H = 192
  const [canvas, ctx] = createCanvas(W, H)

  // Deep carved Keraton mahogany / sogan-teak recessed background
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#2a1307')
  bg.addColorStop(0.18, '#4a230e')
  bg.addColorStop(0.5, '#3b1b0a')
  bg.addColorStop(0.84, '#47210d')
  bg.addColorStop(1, '#241005')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // Subtle wood grain horizontal streaks
  for (let i = 0; i < 48; i += 1) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 200, 120, 0.04)' : 'rgba(15, 6, 2, 0.12)'
    ctx.lineWidth = 1.5
    const y = (i / 48) * H
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(W * 0.33, y + 3, W * 0.66, y - 3, W, y)
    ctx.stroke()
  }

  // Top & Bottom ornate golden carved border moldings
  const drawGoldBorder = (yTop: number, height: number) => {
    const g = ctx.createLinearGradient(0, yTop, 0, yTop + height)
    g.addColorStop(0, '#fef08a')
    g.addColorStop(0.4, '#d97706')
    g.addColorStop(0.8, '#92400e')
    g.addColorStop(1, '#451a03')
    ctx.fillStyle = g
    ctx.fillRect(0, yTop, W, height)
  }
  drawGoldBorder(4, 14)
  drawGoldBorder(H - 18, 14)

  // Inner thin golden bead lines
  ctx.fillStyle = '#f59e0b'
  ctx.fillRect(0, 24, W, 3)
  ctx.fillRect(0, H - 27, W, 3)

  // Repeating Javanese Ukiran Jepara / Batik Sulur golden scrollwork
  const drawScrollMotif = (cx: number, cy: number, flipX: number) => {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(flipX, 1)

    // Recessed drop shadow for carved 3D relief
    ctx.strokeStyle = 'rgba(18, 7, 2, 0.85)'
    ctx.lineWidth = 10
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(-58, 22)
    ctx.bezierCurveTo(-36, -38, 14, -40, 42, -8)
    ctx.bezierCurveTo(60, 14, 34, 42, 12, 24)
    ctx.bezierCurveTo(-4, 10, 12, -12, 26, -2)
    ctx.stroke()

    // Golden embossed vine body
    const vineGrad = ctx.createLinearGradient(0, -40, 0, 40)
    vineGrad.addColorStop(0, '#fef08a')
    vineGrad.addColorStop(0.45, '#f59e0b')
    vineGrad.addColorStop(1, '#b45309')
    ctx.strokeStyle = vineGrad
    ctx.lineWidth = 6.5
    ctx.beginPath()
    ctx.moveTo(-58, 20)
    ctx.bezierCurveTo(-36, -40, 14, -42, 42, -10)
    ctx.bezierCurveTo(60, 12, 34, 40, 12, 22)
    ctx.bezierCurveTo(-4, 8, 12, -14, 26, -4)
    ctx.stroke()

    // Secondary lower leaf flourish
    ctx.lineWidth = 4.5
    ctx.beginPath()
    ctx.moveTo(-42, 28)
    ctx.quadraticCurveTo(-12, 44, 16, 26)
    ctx.stroke()

    // Carved petal buds (Kawung accents)
    ctx.fillStyle = '#fde047'
    for (const [px, py, rx, ry, rot] of [
      [-14, -22, 10, 5, -0.5],
      [8, -28, 9, 4.5, 0.3],
      [-26, 8, 9, 4.5, 0.4],
      [44, 14, 8, 4, -0.4],
    ] as [number, number, number, number, number][]) {
      ctx.beginPath()
      ctx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  // Draw 6 symmetrical scroll pairs along the frieze
  const pairs = [92, 232, 372, 652, 792, 932]
  pairs.forEach((px, idx) => {
    drawScrollMotif(px, H / 2, idx % 2 === 0 ? 1 : -1)
  })

  // Prominent Central Golden Keraton Lotus / Gunungan Crest Medallion
  ctx.save()
  ctx.translate(W / 2, H / 2)
  // Dark carved recess halo
  ctx.fillStyle = 'rgba(20, 8, 2, 0.85)'
  ctx.beginPath()
  ctx.ellipse(0, 2, 68, 52, 0, 0, Math.PI * 2)
  ctx.fill()

  const medGrad = ctx.createRadialGradient(0, -8, 6, 0, 0, 62)
  medGrad.addColorStop(0, '#fef9c3')
  medGrad.addColorStop(0.45, '#f59e0b')
  medGrad.addColorStop(1, '#92400e')
  ctx.fillStyle = medGrad
  ctx.strokeStyle = '#fef08a'
  ctx.lineWidth = 3.5

  // 8-petal Javanese lotus medallion
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2
    ctx.save()
    ctx.rotate(a)
    ctx.beginPath()
    ctx.ellipse(28, 0, 22, 10, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }
  ctx.beginPath()
  ctx.arc(0, 0, 16, 0, Math.PI * 2)
  ctx.fillStyle = '#fde047'
  ctx.fill()
  ctx.strokeStyle = '#78350f'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.restore()

  // Corner carved diamond studs
  for (const sx of [16, W - 16]) {
    ctx.fillStyle = '#fbbf24'
    ctx.beginPath()
    ctx.moveTo(sx, H / 2 - 22)
    ctx.lineTo(sx + 12, H / 2)
    ctx.lineTo(sx, H / 2 + 22)
    ctx.lineTo(sx - 12, H / 2)
    ctx.closePath()
    ctx.fill()
  }

  const tex = finalizeTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.repeat.set(2, 1)
  cachedJatengBatikFrieze = tex
  return tex
}

export function getJatengCarvedWoodTrimTexture(vertical = false): THREE.CanvasTexture {
  if (!vertical && cachedJatengCarvedWoodH) return cachedJatengCarvedWoodH
  if (vertical && cachedJatengCarvedWoodV) return cachedJatengCarvedWoodV

  const [canvas, ctx] = createCanvas(512, 128)
  const g = ctx.createLinearGradient(0, 0, 0, 128)
  g.addColorStop(0, '#6e3a1a')
  g.addColorStop(0.5, '#542a11')
  g.addColorStop(1, '#3b1c0a')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 512, 128)

  // Warm golden batik accent pinstripe along both edges
  ctx.fillStyle = '#f59e0b'
  ctx.fillRect(0, 10, 512, 5)
  ctx.fillRect(0, 113, 512, 5)

  // Subtle carved gold kawung dots down the center
  for (let x = 24; x < 512; x += 48) {
    ctx.fillStyle = 'rgba(250, 204, 21, 0.55)'
    ctx.beginPath()
    ctx.arc(x, 64, 5, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.45)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(x, 64, 14, 0, Math.PI * 2)
    ctx.stroke()
  }

  const tex = finalizeTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  if (vertical) {
    tex.center.set(0.5, 0.5)
    tex.rotation = Math.PI / 2
    tex.repeat.set(3, 1)
    cachedJatengCarvedWoodV = tex
    return tex
  }
  tex.repeat.set(3, 1)
  cachedJatengCarvedWoodH = tex
  return tex
}
