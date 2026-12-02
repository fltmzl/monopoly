import * as THREE from 'three'
import type { AsianCountryCode } from '../engine'

let cachedWorldMap: THREE.CanvasTexture | null = null
let cachedVignette: THREE.CanvasTexture | null = null
let cachedLabelPill: THREE.CanvasTexture | null = null
const cachedFlags: Partial<Record<AsianCountryCode, THREE.CanvasTexture>> = {}
const cachedDecks: Record<string, THREE.CanvasTexture> = {}
const cachedFrames: Record<string, THREE.CanvasTexture> = {}

function createCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  return [canvas, ctx]
}

function finalizeTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

export function getWorldMapTexture(): THREE.CanvasTexture {
  if (cachedWorldMap) return cachedWorldMap

  const [canvas, ctx] = createCanvas(1024, 1024)

  // Deep ocean gradient
  const oceanGrad = ctx.createRadialGradient(512, 512, 80, 512, 512, 680)
  oceanGrad.addColorStop(0, '#0f4c6e')
  oceanGrad.addColorStop(0.6, '#0a334d')
  oceanGrad.addColorStop(1, '#072235')
  ctx.fillStyle = oceanGrad
  ctx.fillRect(0, 0, 1024, 1024)

  // Subtle nautical latitude/longitude grid
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.08)'
  ctx.lineWidth = 2
  for (let i = 128; i < 1024; i += 128) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, 1024)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, i)
    ctx.lineTo(1024, i)
    ctx.stroke()
  }

  // Stylized colorful Asian landmasses & islands
  const drawIsland = (
    points: [number, number][],
    fill: string,
    glow: string,
    accent?: string,
  ) => {
    ctx.save()
    ctx.shadowColor = glow
    ctx.shadowBlur = 18
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.moveTo(points[0][0], points[0][1])
    for (let i = 1; i < points.length; i += 1) {
      ctx.lineTo(points[i][0], points[i][1])
    }
    ctx.closePath()
    ctx.fill()
    ctx.lineWidth = 4
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'
    ctx.stroke()
    if (accent) {
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.arc(points[0][0] + 45, points[0][1] + 45, 22, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  // Mainland East/South-East Asia stylized silhouette
  drawIsland(
    [
      [160, 180],
      [420, 120],
      [620, 180],
      [650, 340],
      [540, 440],
      [440, 460],
      [390, 560],
      [310, 520],
      [220, 410],
      [120, 320],
    ],
    '#22c55e',
    'rgba(34, 197, 94, 0.35)',
    '#f59e0b',
  )

  // Warm desert / western plateau patch
  drawIsland(
    [
      [130, 210],
      [290, 180],
      [310, 320],
      [170, 350],
    ],
    '#f59e0b',
    'rgba(245, 158, 11, 0.3)',
  )

  // Korean peninsula & Japan archipelago
  drawIsland(
    [
      [680, 210],
      [740, 190],
      [755, 290],
      [690, 305],
    ],
    '#eab308',
    'rgba(234, 179, 8, 0.3)',
  )
  drawIsland(
    [
      [810, 160],
      [885, 195],
      [860, 340],
      [785, 360],
      [775, 260],
    ],
    '#fb7185',
    'rgba(251, 113, 133, 0.35)',
  )

  // Indonesia / Nusantara & Philippines islands
  drawIsland(
    [
      [330, 670],
      [520, 650],
      [560, 740],
      [410, 790],
      [300, 740],
    ],
    '#f97316',
    'rgba(249, 115, 22, 0.35)',
  )
  drawIsland(
    [
      [590, 690],
      [760, 660],
      [820, 750],
      [690, 810],
      [580, 770],
    ],
    '#34d399',
    'rgba(52, 211, 153, 0.35)',
  )
  drawIsland(
    [
      [700, 490],
      [760, 480],
      [775, 580],
      [705, 595],
    ],
    '#38bdf8',
    'rgba(56, 189, 248, 0.35)',
  )

  // Dashed flight paths across Asia
  ctx.save()
  ctx.setLineDash([12, 10])
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.65)'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(420, 720)
  ctx.quadraticCurveTo(500, 520, 620, 360)
  ctx.quadraticCurveTo(730, 290, 830, 250)
  ctx.stroke()

  ctx.strokeStyle = 'rgba(244, 114, 182, 0.6)'
  ctx.beginPath()
  ctx.moveTo(240, 300)
  ctx.quadraticCurveTo(460, 250, 720, 250)
  ctx.stroke()
  ctx.restore()

  // Compass rose bottom-left
  ctx.save()
  ctx.translate(155, 860)
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(0, 0, 52, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = '#facc15'
  ctx.beginPath()
  ctx.moveTo(0, -45)
  ctx.lineTo(11, 0)
  ctx.lineTo(0, 12)
  ctx.lineTo(-11, 0)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#e2e8f0'
  ctx.font = 'bold 20px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('U', 0, -58)
  ctx.restore()

  // Diagonal Adventure Logo in Center
  ctx.save()
  ctx.translate(512, 512)
  ctx.rotate(-Math.PI / 4)

  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)'
  ctx.font = '900 34px "Lilita One", "Arial Rounded MT Bold", sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('JELAJAH ASIA', 0, -56)

  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)'
  ctx.shadowBlur = 16
  ctx.shadowOffsetY = 8
  ctx.fillStyle = '#ffffff'
  ctx.font = '900 108px "Lilita One", "Arial Rounded MT Bold", sans-serif'
  ctx.fillText('POLYVILLE', 0, 35)

  // Red travel hat / ribbon accent on logo
  ctx.shadowBlur = 0
  ctx.fillStyle = '#ef4444'
  ctx.fillRect(-165, 52, 330, 12)
  ctx.fillStyle = '#facc15'
  ctx.fillRect(-165, 64, 330, 6)
  ctx.restore()

  cachedWorldMap = finalizeTexture(canvas)
  return cachedWorldMap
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
