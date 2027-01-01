import { memo, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { withAssetVersion } from '../assetUrl'
import type { DiceSkinId } from '../engine'
import { useGameStore } from '../store/gameStore'
import { registerManagedTexture } from './boardTextures'

export type MythicDiceId = 'magic_moon' | 'card' | 'hisoka' | 'killua'

export function isMythicDiceId(skinId?: DiceSkinId | null): skinId is MythicDiceId {
  return (
    skinId === 'magic_moon' ||
    skinId === 'card' ||
    skinId === 'hisoka' ||
    skinId === 'killua'
  )
}

// ============================================================================
// Lazy Cached Procedural Canvas Textures & Shared Materials (Zero Duplication!)
// ============================================================================

const texCache = new Map<string, THREE.CanvasTexture>()
const matCache = new Map<string, THREE.Material>()

function getCachedCanvasTex(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const existing = texCache.get(key)
  if (existing) return existing
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const ctx = c.getContext('2d')!
  draw(ctx, width, height)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  registerManagedTexture(tex)
  tex.needsUpdate = true
  texCache.set(key, tex)
  return tex
}

function getCachedMat<T extends THREE.Material>(key: string, factory: () => T): T {
  const existing = matCache.get(key)
  if (existing) return existing as T
  const created = factory()
  matCache.set(key, created)
  return created
}

/** Mystical translucent cosmic-violet sky moonbeam (compact 32x96 VRAM) */
function getMoonbeamGradientTex(): THREE.CanvasTexture {
  return getCachedCanvasTex('epic:beam:moon:v2', 32, 96, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0.0, 'rgba(88, 28, 135, 0.0)')
    grad.addColorStop(0.2, 'rgba(139, 92, 246, 0.36)')
    grad.addColorStop(0.55, 'rgba(124, 58, 237, 0.28)')
    grad.addColorStop(0.88, 'rgba(168, 85, 247, 0.42)')
    grad.addColorStop(1.0, 'rgba(88, 28, 135, 0.0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)
  })
}

/** Silky glowing shooting star comet streak texture (compact 128x32) */
function getShootingStarTex(): THREE.CanvasTexture {
  return getCachedCanvasTex('epic:moon:comet:v2', 128, 32, (ctx, w, h) => {
    const cy = h / 2
    ctx.clearRect(0, 0, w, h)

    const tail = ctx.createLinearGradient(w - 16, cy, 4, cy)
    tail.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)')
    tail.addColorStop(0.2, 'rgba(254, 240, 138, 0.85)')
    tail.addColorStop(0.55, 'rgba(192, 132, 252, 0.45)')
    tail.addColorStop(1.0, 'rgba(139, 92, 246, 0.0)')
    ctx.fillStyle = tail
    ctx.beginPath()
    ctx.moveTo(w - 14, cy - 6)
    ctx.lineTo(4, cy)
    ctx.lineTo(w - 14, cy + 6)
    ctx.closePath()
    ctx.fill()

    ctx.save()
    ctx.shadowColor = '#fde047'
    ctx.shadowBlur = 10
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    for (let i = 0; i < 8; i += 1) {
      const r = i % 2 === 0 ? 13 : 3.6
      const a = (i / 8) * Math.PI * 2
      const x = w - 15 + Math.cos(a) * r
      const y = cy + Math.sin(a) * r
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  })
}

/** Soft radiant halo bloom sprite (compact 64x64 — 4x less VRAM, identical soft glow!) */
function getRadialGlowTex(key: string, core: string, mid: string): THREE.CanvasTexture {
  return getCachedCanvasTex(`epic:glow:64:${key}`, 64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2)
    g.addColorStop(0.0, core)
    g.addColorStop(0.4, mid)
    g.addColorStop(1.0, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  })
}

/** Roaring anime Hunter x Hunter Nen flame aura texture (96x144) */
function getHisokaNenWispTex(): THREE.CanvasTexture {
  return getCachedCanvasTex('epic:wisp:hisoka:v3', 96, 144, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h)
    const mist = ctx.createRadialGradient(w * 0.5, h * 0.68, 6, w * 0.5, h * 0.55, w * 0.52)
    mist.addColorStop(0.0, 'rgba(236, 72, 153, 0.72)')
    mist.addColorStop(0.45, 'rgba(147, 51, 234, 0.42)')
    mist.addColorStop(1.0, 'rgba(88, 28, 135, 0.0)')
    ctx.fillStyle = mist
    ctx.fillRect(0, 0, w, h)

    const drawTongue = (cx: number, topY: number, width: number, alpha: number) => {
      const grad = ctx.createLinearGradient(0, h, 0, topY)
      grad.addColorStop(0.0, 'rgba(88, 28, 135, 0.0)')
      grad.addColorStop(0.22, `rgba(255, 60, 172, ${alpha})`)
      grad.addColorStop(0.62, `rgba(168, 85, 247, ${alpha * 0.75})`)
      grad.addColorStop(1.0, 'rgba(88, 28, 135, 0.0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.moveTo(cx, topY)
      ctx.bezierCurveTo(cx + width * 0.6, topY + (h - topY) * 0.35, cx + width, h * 0.78, cx, h - 3)
      ctx.bezierCurveTo(cx - width, h * 0.78, cx - width * 0.6, topY + (h - topY) * 0.35, cx, topY)
      ctx.closePath()
      ctx.fill()
    }

    drawTongue(w * 0.5, 8, w * 0.38, 0.9)
    drawTongue(w * 0.3, 34, w * 0.24, 0.65)
    drawTongue(w * 0.72, 28, w * 0.24, 0.65)
  })
}

/** Razor-sharp forked anime Killua Godspeed lightning bolt sprite (96x192) */
function getKilluaLightningTex(variant: number): THREE.CanvasTexture {
  return getCachedCanvasTex(`epic:killua:bolt:v2:${variant}`, 96, 192, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h)

    const pts: Array<[number, number]> = []
    const segs = 9
    let x = w * 0.5
    for (let i = 0; i <= segs; i += 1) {
      const t = i / segs
      const y = 8 + t * (h - 16)
      if (i > 0 && i < segs) {
        const hash = Math.sin((i + 1) * 19.37 + variant * 41.7) * 43758.5453
        const r = (hash - Math.floor(hash)) * 2 - 1
        x = w * 0.5 + r * (w * 0.28)
      } else {
        x = w * 0.5 + (i === 0 ? -3 : 3) * ((variant % 2) * 2 - 1)
      }
      pts.push([x, y])
    }

    const branches: Array<Array<[number, number]>> = []
    for (const idx of [2, 4, 6]) {
      const [bx, by] = pts[idx]
      const dir = (idx + variant) % 2 === 0 ? 1 : -1
      const midX = bx + dir * (12 + ((variant * 7 + idx * 5) % 11))
      const midY = by + 14
      const endX = midX + dir * (9 + ((variant * 3 + idx * 9) % 10))
      const endY = midY + 18
      branches.push([
        [bx, by],
        [midX, midY],
        [endX, endY],
      ])
    }

    const strokePath = (
      path: Array<[number, number]>,
      width: number,
      color: string,
      blur: number,
      shadowCol: string,
    ) => {
      ctx.save()
      ctx.lineCap = 'round'
      ctx.lineJoin = 'miter'
      ctx.lineWidth = width
      ctx.strokeStyle = color
      ctx.shadowBlur = blur
      ctx.shadowColor = shadowCol
      ctx.beginPath()
      path.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      })
      ctx.stroke()
      ctx.restore()
    }

    strokePath(pts, 6.0, 'rgba(14, 165, 233, 0.55)', 14, '#0284c7')
    branches.forEach((b) => strokePath(b, 3.2, 'rgba(14, 165, 233, 0.45)', 9, '#0284c7'))
    strokePath(pts, 2.8, '#38bdf8', 8, '#38bdf8')
    branches.forEach((b) => strokePath(b, 1.6, '#7dd3fc', 5, '#38bdf8'))
    strokePath(pts, 1.2, '#ffffff', 3, '#e0f2fe')
    branches.forEach((b) => strokePath(b, 0.75, '#ffffff', 2, '#e0f2fe'))
  })
}

/** Menacing ghostly Nen projection of Hisoka's psychopath face (192x192) */
let cachedHisokaFaceTex: THREE.CanvasTexture | null = null
function getHisokaFaceProjectionTex(): THREE.CanvasTexture {
  if (cachedHisokaFaceTex) return cachedHisokaFaceTex
  const c = document.createElement('canvas')
  c.width = 192
  c.height = 192
  const ctx = c.getContext('2d')!
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  registerManagedTexture(tex)
  cachedHisokaFaceTex = tex

  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload = () => {
    const w = 192
    const h = 192
    ctx.clearRect(0, 0, w, h)

    const iw = img.naturalWidth || img.width
    const ih = img.naturalHeight || img.height
    const cropMarginX = iw * 0.19
    const cropMarginY = ih * 0.16
    const cropW = iw - cropMarginX * 2
    const cropH = ih - cropMarginY * 2

    ctx.save()
    ctx.beginPath()
    ctx.arc(w / 2, h / 2, w * 0.44, 0, Math.PI * 2)
    ctx.clip()
    ctx.drawImage(img, cropMarginX, cropMarginY, cropW, cropH, 9, 9, w - 18, h - 18)
    ctx.restore()

    ctx.save()
    ctx.globalCompositeOperation = 'destination-in'
    const mask = ctx.createRadialGradient(w / 2, h / 2, w * 0.22, w / 2, h / 2, w * 0.46)
    mask.addColorStop(0.0, 'rgba(255,255,255,0.96)')
    mask.addColorStop(0.62, 'rgba(255,255,255,0.82)')
    mask.addColorStop(0.86, 'rgba(255,255,255,0.28)')
    mask.addColorStop(1.0, 'rgba(255,255,255,0.0)')
    ctx.fillStyle = mask
    ctx.fillRect(0, 0, w, h)
    ctx.restore()

    ctx.save()
    ctx.globalCompositeOperation = 'destination-over'
    const rim = ctx.createRadialGradient(w / 2, h / 2, w * 0.24, w / 2, h / 2, w * 0.5)
    rim.addColorStop(0.0, 'rgba(236, 72, 153, 0.72)')
    rim.addColorStop(0.65, 'rgba(147, 51, 234, 0.45)')
    rim.addColorStop(1.0, 'rgba(88, 28, 135, 0.0)')
    ctx.fillStyle = rim
    ctx.fillRect(0, 0, w, h)
    ctx.restore()

    tex.needsUpdate = true
  }
  img.src = withAssetVersion('/dice-skins/hisoka/face-1.webp')
  return tex
}

/** Authentic Hunter x Hunter Kanmuru (Godspeed) spiky electric Nen aura flame texture (96x144) */
function getKilluaKanmuruAuraTex(): THREE.CanvasTexture {
  return getCachedCanvasTex('epic:killua:kanmuru:aura:v2', 96, 144, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h)

    const base = ctx.createRadialGradient(w * 0.5, h * 0.72, 4, w * 0.5, h * 0.58, w * 0.48)
    base.addColorStop(0.0, 'rgba(224, 242, 254, 0.9)')
    base.addColorStop(0.42, 'rgba(56, 189, 248, 0.55)')
    base.addColorStop(1.0, 'rgba(2, 132, 199, 0.0)')
    ctx.fillStyle = base
    ctx.fillRect(0, 0, w, h)

    const drawElectricSpike = (cx: number, topY: number, halfW: number, alpha: number) => {
      const grad = ctx.createLinearGradient(0, h, 0, topY)
      grad.addColorStop(0.0, 'rgba(2, 132, 199, 0.0)')
      grad.addColorStop(0.22, `rgba(56, 189, 248, ${alpha})`)
      grad.addColorStop(0.6, `rgba(224, 242, 254, ${alpha * 0.95})`)
      grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.moveTo(cx, topY)
      ctx.lineTo(cx + halfW * 0.45, topY + (h - topY) * 0.35)
      ctx.lineTo(cx + halfW * 0.25, topY + (h - topY) * 0.45)
      ctx.lineTo(cx + halfW, h * 0.84)
      ctx.lineTo(cx, h - 4)
      ctx.lineTo(cx - halfW, h * 0.84)
      ctx.lineTo(cx - halfW * 0.25, topY + (h - topY) * 0.45)
      ctx.lineTo(cx - halfW * 0.45, topY + (h - topY) * 0.35)
      ctx.closePath()
      ctx.fill()
    }

    drawElectricSpike(w * 0.5, 6, w * 0.34, 0.95)
    drawElectricSpike(w * 0.28, 32, w * 0.22, 0.72)
    drawElectricSpike(w * 0.74, 28, w * 0.22, 0.72)
  })
}

/** Authentic Hunter x Hunter Denko Sekka (Speed of Lightning) electric dash flash streak (96x32) */
function getKilluaDashStreakTex(): THREE.CanvasTexture {
  return getCachedCanvasTex('epic:killua:dash:v2', 96, 32, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h)
    const cy = h / 2
    const grad = ctx.createLinearGradient(6, cy, w - 6, cy)
    grad.addColorStop(0.0, 'rgba(56, 189, 248, 0.0)')
    grad.addColorStop(0.45, 'rgba(56, 189, 248, 0.85)')
    grad.addColorStop(0.82, 'rgba(255, 255, 255, 1.0)')
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.moveTo(6, cy)
    ctx.lineTo(w * 0.78, cy - 6)
    ctx.lineTo(w - 4, cy)
    ctx.lineTo(w * 0.78, cy + 6)
    ctx.closePath()
    ctx.fill()
  })
}

/** Authentic JOKER Playing Card texture for Hisoka (128x184) */
function getHisokaJokerCardTex(variant: 'crimson' | 'obsidian' | 'ivory'): THREE.CanvasTexture {
  return getCachedCanvasTex(`epic:hisokajoker:v3:${variant}`, 128, 184, (ctx) => {
    ctx.scale(0.8, 0.807)
    const W = 160
    const H = 228
    const bg = variant === 'ivory' ? '#fffdf7' : variant === 'crimson' ? '#240514' : '#12031f'
    const border = variant === 'ivory' ? '#dc2626' : '#ff3cac'
    const textCol = variant === 'ivory' ? '#b91c1c' : '#fde047'
    const capLeft = variant === 'ivory' ? '#dc2626' : '#ec4899'
    const capRight = variant === 'ivory' ? '#1e1b4b' : '#7c3aed'
    const capMid = variant === 'ivory' ? '#eab308' : '#f43f5e'

    ctx.fillStyle = bg
    ctx.beginPath()
    ctx.roundRect(5, 5, W - 10, H - 10, 14)
    ctx.fill()

    ctx.strokeStyle = border
    ctx.lineWidth = 6
    ctx.stroke()
    ctx.strokeStyle = variant === 'ivory' ? '#f87171' : '#c084fc'
    ctx.lineWidth = 1.8
    ctx.strokeRect(14, 14, W - 28, H - 28)

    const letters = ['J', 'O', 'K', 'E', 'R']
    ctx.fillStyle = textCol
    ctx.font = '900 15px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    letters.forEach((ch, i) => {
      ctx.fillText(ch, 24, 30 + i * 16)
      ctx.fillText(ch, W - 24, H - 30 - (4 - i) * 16)
    })

    const cx = W / 2
    const cy = H / 2 + 6

    ctx.fillStyle = capLeft
    ctx.strokeStyle = '#0f172a'
    ctx.lineWidth = 2.4
    ctx.beginPath()
    ctx.moveTo(cx - 8, cy - 22)
    ctx.bezierCurveTo(cx - 34, cy - 58, cx - 58, cy - 32, cx - 50, cy + 2)
    ctx.bezierCurveTo(cx - 42, cy - 18, cx - 28, cy - 24, cx - 20, cy - 10)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = capRight
    ctx.beginPath()
    ctx.moveTo(cx + 8, cy - 22)
    ctx.bezierCurveTo(cx + 34, cy - 58, cx + 58, cy - 32, cx + 50, cy + 2)
    ctx.bezierCurveTo(cx + 42, cy - 18, cx + 28, cy - 24, cx + 20, cy - 10)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = capMid
    ctx.beginPath()
    ctx.moveTo(cx - 14, cy - 18)
    ctx.bezierCurveTo(cx - 18, cy - 66, cx + 18, cy - 78, cx + 30, cy - 50)
    ctx.bezierCurveTo(cx + 16, cy - 54, cx + 8, cy - 42, cx + 14, cy - 18)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = '#fde047'
    ctx.strokeStyle = '#92400e'
    ctx.lineWidth = 1.8
    for (const [bx, by] of [
      [cx - 50, cy + 4],
      [cx + 50, cy + 4],
      [cx + 31, cy - 49],
    ]) {
      ctx.beginPath()
      ctx.arc(bx, by, 6.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }

    ctx.fillStyle = '#fefce8'
    ctx.strokeStyle = '#0f172a'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.ellipse(cx, cy + 4, 24, 28, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()

    ctx.strokeStyle = '#0f172a'
    ctx.lineWidth = 2.6
    ctx.beginPath()
    ctx.moveTo(cx - 16, cy - 6)
    ctx.lineTo(cx - 5, cy - 1)
    ctx.moveTo(cx + 16, cy - 6)
    ctx.lineTo(cx + 5, cy - 1)
    ctx.stroke()

    ctx.fillStyle = '#dc2626'
    ctx.beginPath()
    ctx.ellipse(cx - 10, cy + 1, 4.2, 2.6, 0.25, 0, Math.PI * 2)
    ctx.ellipse(cx + 10, cy + 1, 4.2, 2.6, -0.25, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = '#ec4899'
    ctx.font = 'bold 11px sans-serif'
    ctx.fillText('★', cx - 14, cy + 11)
    ctx.fillStyle = '#0ea5e9'
    ctx.fillText('💧', cx + 14, cy + 11)

    ctx.strokeStyle = '#dc2626'
    ctx.lineWidth = 3.2
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(cx - 15, cy + 14)
    ctx.quadraticCurveTo(cx, cy + 27, cx + 15, cy + 14)
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.moveTo(cx - 11, cy + 16)
    ctx.quadraticCurveTo(cx, cy + 24, cx + 11, cy + 16)
    ctx.closePath()
    ctx.fill()

    ctx.fillStyle = capLeft
    ctx.strokeStyle = '#fde047'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(cx - 28, cy + 32)
    ctx.lineTo(cx - 34, cy + 52)
    ctx.lineTo(cx - 16, cy + 44)
    ctx.lineTo(cx, cy + 58)
    ctx.lineTo(cx + 16, cy + 44)
    ctx.lineTo(cx + 34, cy + 52)
    ctx.lineTo(cx + 28, cy + 32)
    ctx.quadraticCurveTo(cx, cy + 38, cx - 28, cy + 32)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  })
}

/** Vivid Neon Hisoka ★ Star & 💧 Teardrop Emblems (96x96) */
function getHisokaEmblemTex(kind: 'star' | 'teardrop'): THREE.CanvasTexture {
  return getCachedCanvasTex(`epic:hisoka:96:${kind}`, 96, 96, (ctx, w, h) => {
    const cx = w / 2
    const cy = h / 2
    if (kind === 'star') {
      ctx.shadowColor = '#ec4899'
      ctx.shadowBlur = 16
      ctx.fillStyle = '#ff2a85'
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 3.8
      ctx.beginPath()
      for (let i = 0; i < 10; i += 1) {
        const r = i % 2 === 0 ? 36 : 15
        const a = -Math.PI / 2 + (i / 10) * Math.PI * 2
        const x = cx + Math.cos(a) * r
        const y = cy + Math.sin(a) * r
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    } else {
      ctx.shadowColor = '#0ea5e9'
      ctx.shadowBlur = 16
      ctx.fillStyle = '#38bdf8'
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 3.8
      ctx.beginPath()
      ctx.moveTo(cx, 10)
      ctx.bezierCurveTo(cx + 32, 45, cx + 32, 81, cx, 86)
      ctx.bezierCurveTo(cx - 32, 81, cx - 32, 45, cx, 10)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
  })
}

/** High-Contrast Royal Flush VIP Playing Card Texture (96x136) */
function getRoyalCardTex(rank: string, suit: '♠' | '♥' | '♦' | '♣'): THREE.CanvasTexture {
  const isRed = suit === '♥' || suit === '♦'
  return getCachedCanvasTex(`epic:royalcard:v2:${rank}${suit}`, 96, 136, (ctx, w, h) => {
    ctx.fillStyle = '#fffdf7'
    ctx.beginPath()
    ctx.roundRect(3, 3, w - 6, h - 6, 9)
    ctx.fill()

    ctx.strokeStyle = '#eab308'
    ctx.lineWidth = 5
    ctx.stroke()
    ctx.strokeStyle = '#fef08a'
    ctx.lineWidth = 1.5
    ctx.strokeRect(9, 9, w - 18, h - 18)

    const fg = isRed ? '#dc2626' : '#0f172a'
    ctx.fillStyle = fg
    ctx.font = '900 22px Georgia, serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText(rank, 12, 11)
    ctx.font = 'bold 17px Georgia, serif'
    ctx.fillText(suit, 12, 34)

    ctx.font = 'bold 52px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(suit, w / 2, h / 2 + 9)
  })
}

/** Authentic Las Vegas Poker Chip top/bottom texture (96x96) */
function getPokerChipTex(variant: 'red' | 'black' | 'gold'): THREE.CanvasTexture {
  return getCachedCanvasTex(`epic:pokerchip:96:${variant}`, 96, 96, (ctx, w, h) => {
    const cx = w / 2
    const cy = h / 2
    const R = w * 0.48
    const rimCol =
      variant === 'red' ? '#dc2626' : variant === 'black' ? '#111827' : '#d97706'
    const label = variant === 'red' ? '$500' : variant === 'black' ? '$1K' : '$5K'
    const accent = variant === 'gold' ? '#fef08a' : '#facc15'

    ctx.clearRect(0, 0, w, h)

    ctx.fillStyle = rimCol
    ctx.beginPath()
    ctx.arc(cx, cy, R, 0, Math.PI * 2)
    ctx.fill()

    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, R, 0, Math.PI * 2)
    ctx.clip()
    ctx.fillStyle = '#ffffff'
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(a)
      ctx.fillRect(-5, -R, 10, 13)
      ctx.restore()
    }
    ctx.restore()

    ctx.strokeStyle = accent
    ctx.lineWidth = 2.4
    ctx.setLineDash([5, 4])
    ctx.beginPath()
    ctx.arc(cx, cy, R * 0.72, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])

    ctx.fillStyle = '#fffbeb'
    ctx.beginPath()
    ctx.arc(cx, cy, R * 0.56, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = rimCol
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.fillStyle = rimCol
    ctx.font = '900 17px "Arial Black", Impact, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, cx, cy + 1)
  })
}

/** Blazing Las Vegas Casino "JACKPOT!" Marquee Sign Texture (256x90) */
function getJackpotSignTex(): THREE.CanvasTexture {
  return getCachedCanvasTex('epic:jackpot:sign:v2', 256, 90, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h)

    ctx.save()
    ctx.shadowColor = '#f59e0b'
    ctx.shadowBlur = 12
    const bgGrad = ctx.createLinearGradient(0, 8, 0, h - 8)
    bgGrad.addColorStop(0, '#991b1b')
    bgGrad.addColorStop(0.5, '#7f1d1d')
    bgGrad.addColorStop(1, '#450a0a')
    ctx.fillStyle = bgGrad
    ctx.beginPath()
    ctx.roundRect(10, 11, w - 20, h - 22, 18)
    ctx.fill()
    ctx.restore()

    ctx.strokeStyle = '#fde047'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.roundRect(10, 11, w - 20, h - 22, 18)
    ctx.stroke()

    ctx.fillStyle = '#fef9c3'
    for (let x = 28; x <= w - 28; x += 18) {
      ctx.beginPath()
      ctx.arc(x, 17, 2.4, 0, Math.PI * 2)
      ctx.arc(x, h - 17, 2.4, 0, Math.PI * 2)
      ctx.fill()
    }

    const txtGrad = ctx.createLinearGradient(0, 26, 0, h - 26)
    txtGrad.addColorStop(0, '#ffffff')
    txtGrad.addColorStop(0.35, '#fef08a')
    txtGrad.addColorStop(0.75, '#f59e0b')
    txtGrad.addColorStop(1, '#d97706')

    ctx.font = '900 35px "Arial Black", Impact, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 5.5
    ctx.strokeStyle = '#1e0606'
    ctx.strokeText('JACKPOT!', w / 2, h / 2 + 2)
    ctx.fillStyle = txtGrad
    ctx.fillText('JACKPOT!', w / 2, h / 2 + 2)
  })
}

// ============================================================================
// Shared Low-Poly 3D Geometries & Reusable Scratch Objects (Zero Per-Frame GC!)
// ============================================================================

function createTrueCrescentMoonGeo(R = 0.22, r = 0.188, d = 0.098): THREE.ExtrudeGeometry {
  const ix = (R * R - r * r + d * d) / (2 * d)
  const iy = Math.sqrt(Math.max(1e-6, R * R - ix * ix))
  const aTopOuter = Math.atan2(iy, ix)
  const aBotOuter = Math.PI * 2 - aTopOuter
  const aTopInner = Math.atan2(iy, ix - d)
  const aBotInner = Math.PI * 2 - aTopInner

  const shape = new THREE.Shape()
  const steps = 18
  for (let i = 0; i <= steps; i += 1) {
    const a = aTopOuter + (i / steps) * (aBotOuter - aTopOuter)
    const x = Math.cos(a) * R
    const y = Math.sin(a) * R
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  for (let i = 0; i <= steps; i += 1) {
    const a = aBotInner - (i / steps) * (aBotInner - aTopInner)
    const x = d + Math.cos(a) * r
    const y = Math.sin(a) * r
    shape.lineTo(x, y)
  }
  shape.closePath()

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.004,
    bevelSegments: 1,
  })
  geo.center()
  return geo
}

function createFourPointStarGeo(outer = 0.082, inner = 0.022): THREE.ShapeGeometry {
  const shape = new THREE.Shape()
  for (let i = 0; i < 8; i += 1) {
    const rad = i % 2 === 0 ? outer : inner
    const a = (i / 8) * Math.PI * 2
    const x = Math.cos(a) * rad
    const y = Math.sin(a) * rad
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  return new THREE.ShapeGeometry(shape)
}

const GEO_MOON_CREST = createTrueCrescentMoonGeo(0.22, 0.188, 0.098)
const GEO_MOON_SHARD = createTrueCrescentMoonGeo(0.105, 0.09, 0.048)
const GEO_FOUR_STAR = createFourPointStarGeo(0.082, 0.022)
const GEO_MOONBEAM_CONE = new THREE.CylinderGeometry(0.24, 0.62, 2.15, 16, 1, true)
const GEO_MOONBEAM_INNER = new THREE.CylinderGeometry(0.12, 0.34, 1.85, 14, 1, true)
const GEO_COMET_QUAD = new THREE.PlaneGeometry(0.72, 0.22)
const GEO_HALO_QUAD = new THREE.PlaneGeometry(1.05, 1.05)

const GEO_ROYAL_CARD = new THREE.PlaneGeometry(0.25, 0.355)
const GEO_CASINO_CHIP = new THREE.CylinderGeometry(0.082, 0.082, 0.022, 12)
const GEO_JACKPOT_SIGN = new THREE.PlaneGeometry(0.84, 0.3)

const GEO_NEN_WISP = new THREE.PlaneGeometry(0.42, 1.08)
const GEO_EMBLEM_QUAD = new THREE.PlaneGeometry(0.24, 0.24)
const GEO_HISOKA_CARD = new THREE.PlaneGeometry(0.22, 0.31)
const GEO_HISOKA_FACE = new THREE.PlaneGeometry(0.68, 0.68)

const GEO_KILLUA_BOLT_COMPACT = new THREE.PlaneGeometry(0.32, 0.62)
const GEO_KILLUA_AURA_SPIKE = new THREE.PlaneGeometry(0.34, 0.72)
const GEO_KILLUA_DASH_FLASH = new THREE.PlaneGeometry(0.52, 0.16)
const GEO_KILLUA_SPARK_DOT = new THREE.OctahedronGeometry(0.022, 0)
const GEO_KILLUA_FLOOR_GLOW = new THREE.PlaneGeometry(0.58, 0.58)

const MAT_MOON_GOLD_VIVID = new THREE.MeshStandardMaterial({
  color: '#facc15',
  emissive: '#d97706',
  emissiveIntensity: 0.72,
  metalness: 0.58,
  roughness: 0.2,
})
const MAT_MOON_VIOLET_SHARD = new THREE.MeshStandardMaterial({
  color: '#c084fc',
  emissive: '#7c3aed',
  emissiveIntensity: 0.65,
  metalness: 0.45,
  roughness: 0.25,
})
const MAT_INSTANCED_STAR = new THREE.MeshBasicMaterial({
  color: '#ffffff',
  transparent: true,
  opacity: 0.96,
  side: THREE.DoubleSide,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  toneMapped: false,
})
const MAT_INSTANCED_SPARK = new THREE.MeshBasicMaterial({
  color: '#ffffff',
  transparent: true,
  opacity: 0.94,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  toneMapped: false,
})

const MAT_CHIP_SIDE_RED = new THREE.MeshStandardMaterial({
  color: '#dc2626',
  emissive: '#991b1b',
  emissiveIntensity: 0.45,
  roughness: 0.3,
})
const MAT_CHIP_SIDE_BLACK = new THREE.MeshStandardMaterial({
  color: '#1f2937',
  emissive: '#0f172a',
  emissiveIntensity: 0.35,
  roughness: 0.3,
})
const MAT_CHIP_SIDE_GOLD = new THREE.MeshStandardMaterial({
  color: '#f59e0b',
  emissive: '#b45309',
  emissiveIntensity: 0.55,
  metalness: 0.65,
  roughness: 0.22,
})

const SHARED_DUMMY = new THREE.Object3D()
const SHARED_QUAT = new THREE.Quaternion()
const SHARED_Z_AXIS = new THREE.Vector3(0, 0, 1)
const SHARED_WORLD_POS = new THREE.Vector3()
const COLOR_GOLD_STAR = new THREE.Color('#fef08a')
const COLOR_VIOLET_STAR = new THREE.Color('#c4b5fd')
const COLOR_WHITE_SPARK = new THREE.Color('#ffffff')
const COLOR_CYAN_SPARK = new THREE.Color('#38bdf8')

// ============================================================================
// 1. MAGIC MOON — Chaotic Lunar Eclipse Meteor Storm (18 Stars -> 1 InstancedMesh!)
// ============================================================================

const MAGIC_MOON_STAR_SEEDS = Array.from({ length: 18 }, (_, i) => ({
  ang: (i / 18) * Math.PI * 2 + (i % 4) * 0.55,
  r: 0.16 + (i % 5) * 0.125,
  speed: 0.72 + (i % 4) * 0.26,
  spinDir: i % 2 === 0 ? 1 : -1,
  offset: i * 0.09,
}))

const MAGIC_MOON_COMET_SPECS = [
  { phase: 0.0, dirX: 1, zOff: -0.18, speed: 0.72, tilt: -2.52 },
  { phase: 0.27, dirX: -1, zOff: 0.16, speed: 0.85, tilt: -0.62 },
  { phase: 0.53, dirX: 1, zOff: 0.22, speed: 0.68, tilt: -2.38 },
  { phase: 0.78, dirX: -1, zOff: -0.22, speed: 0.92, tilt: -0.78 },
] as const

function MagicMoonPawnAura({ reduced, boost }: { reduced: boolean; boost: number }) {
  const { beamOuterMat, beamInnerMat, darkHaloMat, cometMat } = useMemo(() => {
    const beamTex = getMoonbeamGradientTex()
    return {
      beamOuterMat: getCachedMat('moon:beamOuter', () =>
        new THREE.MeshBasicMaterial({
          map: beamTex,
          transparent: true,
          opacity: 0.46,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      ),
      beamInnerMat: getCachedMat('moon:beamInner', () =>
        new THREE.MeshBasicMaterial({
          map: beamTex,
          transparent: true,
          opacity: 0.32,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      ),
      darkHaloMat: getCachedMat('moon:darkHalo', () =>
        new THREE.MeshBasicMaterial({
          map: getRadialGlowTex('moon:darkhalo', 'rgba(30,10,60,0.72)', 'rgba(88,28,135,0.35)'),
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      ),
      cometMat: getCachedMat('moon:comet', () =>
        new THREE.MeshBasicMaterial({
          map: getShootingStarTex(),
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        }),
      ),
    }
  }, [])

  const moonGroupRef = useRef<THREE.Group>(null)
  const beamOuterRef = useRef<THREE.Mesh>(null)
  const beamInnerRef = useRef<THREE.Mesh>(null)
  const shardsRef = useRef<THREE.Group>(null)
  const cometsRef = useRef<THREE.Group>(null)
  const starsInstRef = useRef<THREE.InstancedMesh>(null)
  const starCount = reduced ? 8 : 18
  const cometCount = reduced ? 2 : 4

  useLayoutEffect(() => {
    const inst = starsInstRef.current
    if (!inst) return
    for (let i = 0; i < starCount; i += 1) {
      inst.setColorAt(i, i % 2 === 0 ? COLOR_GOLD_STAR : COLOR_VIOLET_STAR)
    }
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
  }, [starCount])

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    const supernova = Math.pow(Math.max(0, Math.sin(t * 1.65)), 5)

    if (moonGroupRef.current) {
      moonGroupRef.current.position.y = 1.15 + Math.sin(t * 2.8) * 0.09
      moonGroupRef.current.rotation.y = Math.sin(t * 1.5) * 0.55
      moonGroupRef.current.rotation.z = -0.22 + Math.sin(t * 2.2) * 0.16
      moonGroupRef.current.scale.setScalar((1.02 + supernova * 0.36) * boost)
    }

    if (beamOuterRef.current) {
      const s = 1 + supernova * 0.32 + Math.sin(t * 4.2) * 0.08
      beamOuterRef.current.scale.set(s, 1, s)
      beamOuterRef.current.rotation.y = t * 1.8
    }
    if (beamInnerRef.current) {
      const s = 1 + supernova * 0.45 + Math.cos(t * 5.6) * 0.12
      beamInnerRef.current.scale.set(s, 1, s)
      beamInnerRef.current.rotation.y = -t * 3.1
    }

    if (shardsRef.current) {
      const children = shardsRef.current.children
      for (let idx = 0; idx < children.length; idx += 1) {
        const shard = children[idx]
        const dir = idx === 0 ? 1 : -1
        const ang = t * (3.2 + idx * 0.8) * dir + idx * Math.PI
        const r = 0.44 + Math.sin(t * 4.5 + idx) * 0.12 + supernova * 0.12
        shard.position.set(
          Math.cos(ang) * r,
          0.58 + Math.sin(t * 3.8 + idx * 2.0) * 0.36,
          Math.sin(ang) * r,
        )
        shard.rotation.set(t * 2.6 * dir, -ang, t * 3.4)
        shard.scale.setScalar((0.95 + supernova * 0.35) * boost)
      }
    }

    if (cometsRef.current) {
      const children = cometsRef.current.children
      for (let idx = 0; idx < children.length; idx += 1) {
        const comet = children[idx]
        const spec = MAGIC_MOON_COMET_SPECS[idx]
        if (!spec) continue
        const cycle = (t * spec.speed + spec.phase) % 1
        if (cycle < 0.46) {
          const u = cycle / 0.46
          comet.visible = true
          comet.position.set(
            spec.dirX * (1.1 - u * 2.15),
            1.95 - u * 1.55,
            spec.zOff + Math.sin(u * Math.PI) * 0.18,
          )
          comet.quaternion.copy(camera.quaternion)
          SHARED_QUAT.setFromAxisAngle(SHARED_Z_AXIS, spec.tilt)
          comet.quaternion.multiply(SHARED_QUAT)
          comet.scale.setScalar(Math.sin(u * Math.PI) * (1.2 + supernova * 0.35) * boost)
        } else {
          comet.visible = false
        }
      }
    }

    // 1 single InstancedMesh draw call for all 18 chaotic spiraling stars!
    const inst = starsInstRef.current
    if (inst) {
      for (let idx = 0; idx < starCount; idx += 1) {
        const s = MAGIC_MOON_STAR_SEEDS[idx]
        const u = (t * s.speed + s.offset) % 1
        const y = 1.95 - u * 1.85
        const swirl = s.ang + t * 2.4 * s.spinDir + u * 2.2 * s.spinDir
        const rad = s.r * (0.7 + u * 0.65) + supernova * 0.12
        SHARED_DUMMY.position.set(Math.cos(swirl) * rad, y, Math.sin(swirl) * rad)
        SHARED_DUMMY.quaternion.copy(camera.quaternion)
        SHARED_QUAT.setFromAxisAngle(SHARED_Z_AXIS, t * 4.5 * s.spinDir + idx)
        SHARED_DUMMY.quaternion.multiply(SHARED_QUAT)
        const flare = Math.sin(u * Math.PI) * (0.85 + 0.65 * Math.sin(t * 11 + idx * 2.3))
        SHARED_DUMMY.scale.setScalar(Math.max(0.01, flare * (1 + supernova * 0.35)))
        SHARED_DUMMY.updateMatrix()
        inst.setMatrixAt(idx, SHARED_DUMMY.matrix)
      }
      inst.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <group>
      <mesh ref={beamOuterRef} position={[0, 1.05, 0]} geometry={GEO_MOONBEAM_CONE} material={beamOuterMat} />
      <mesh ref={beamInnerRef} position={[0, 0.92, 0]} geometry={GEO_MOONBEAM_INNER} material={beamInnerMat} />

      <group ref={moonGroupRef} position={[0, 1.16, 0.04]}>
        <mesh position={[0, 0, -0.05]} scale={[0.78, 0.78, 1]} geometry={GEO_HALO_QUAD} material={darkHaloMat} />
        <mesh geometry={GEO_MOON_CREST} material={MAT_MOON_GOLD_VIVID} renderOrder={6} />
      </group>

      {!reduced && (
        <group ref={shardsRef}>
          <mesh geometry={GEO_MOON_SHARD} material={MAT_MOON_GOLD_VIVID} />
          <mesh geometry={GEO_MOON_SHARD} material={MAT_MOON_VIOLET_SHARD} />
        </group>
      )}

      <group ref={cometsRef}>
        {Array.from({ length: cometCount }, (_, i) => (
          <mesh key={i} geometry={GEO_COMET_QUAD} material={cometMat} />
        ))}
      </group>

      <instancedMesh
        ref={starsInstRef}
        args={[GEO_FOUR_STAR, MAT_INSTANCED_STAR, starCount]}
        frustumCulled={false}
        dispose={null}
      />
    </group>
  )
}

// ============================================================================
// 2. CARD — Royal Flush Fan + JACKPOT! Sign + Instanced Poker Chip Fountain!
// ============================================================================

const ROYAL_FLUSH: Array<{ rank: string; suit: '♠' | '♥' | '♦' | '♣' }> = [
  { rank: '10', suit: '♠' },
  { rank: 'J', suit: '♣' },
  { rank: 'Q', suit: '♦' },
  { rank: 'K', suit: '♥' },
  { rank: 'A', suit: '♠' },
]
const POKER_CHIP_VARIANTS: Array<'red' | 'black' | 'gold'> = ['red', 'black', 'gold']

const CARD_CHIP_SEEDS = Array.from({ length: 12 }, (_, i) => ({
  ang: (i / 12) * Math.PI * 2 + 0.25,
  outDist: 0.48 + (i % 3) * 0.16,
  peakY: 1.05 + (i % 4) * 0.22,
  speed: 0.68 + (i % 3) * 0.16,
  offset: i * 0.083,
}))

function CardPawnAura({ reduced, boost }: { reduced: boolean; boost: number }) {
  const { cardMats, jackpotMat, glowMat, chipMatGroups } = useMemo(() => {
    const cMats = ROYAL_FLUSH.map((c) =>
      getCachedMat(`card:royal:${c.rank}${c.suit}`, () =>
        new THREE.MeshBasicMaterial({
          map: getRoyalCardTex(c.rank, c.suit),
          side: THREE.DoubleSide,
          toneMapped: false,
        }),
      ),
    )
    const jMat = getCachedMat('card:jackpot', () =>
      new THREE.MeshBasicMaterial({
        map: getJackpotSignTex(),
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    )
    const gMat = getCachedMat('card:glow', () =>
      new THREE.MeshBasicMaterial({
        map: getRadialGlowTex('card', 'rgba(253,224,71,0.9)', 'rgba(220,38,38,0.45)'),
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    )
    const pMats = POKER_CHIP_VARIANTS.map((v) => {
      const capMat = getCachedMat(`card:chipCap:${v}`, () =>
        new THREE.MeshBasicMaterial({ map: getPokerChipTex(v), toneMapped: false }),
      )
      const sideMat =
        v === 'red'
          ? MAT_CHIP_SIDE_RED
          : v === 'black'
            ? MAT_CHIP_SIDE_BLACK
            : MAT_CHIP_SIDE_GOLD
      return [sideMat, capMat, capMat]
    })
    return { cardMats: cMats, jackpotMat: jMat, glowMat: gMat, chipMatGroups: pMats }
  }, [])

  const fanGroupRef = useRef<THREE.Group>(null)
  const jackpotRef = useRef<THREE.Mesh>(null)
  const chipInstRefs = useRef<(THREE.InstancedMesh | null)[]>([null, null, null])
  const perVariantCount = reduced ? 2 : 4

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    const fanSurge = Math.pow(Math.max(0, Math.sin(t * 1.25)), 4)

    if (fanGroupRef.current) {
      fanGroupRef.current.position.y = 0.56 + Math.sin(t * 2.4) * 0.055
      fanGroupRef.current.getWorldPosition(SHARED_WORLD_POS)
      const camYaw = Math.atan2(
        camera.position.x - SHARED_WORLD_POS.x,
        camera.position.z - SHARED_WORLD_POS.z,
      )
      fanGroupRef.current.rotation.set(0, camYaw + Math.sin(t * 1.1) * 0.08, 0)
      const spread = (1.0 + Math.sin(t * 2.4) * 0.14 + fanSurge * 0.22) * boost
      const children = fanGroupRef.current.children
      for (let idx = 0; idx < 5; idx += 1) {
        const child = children[idx]
        if (!child) continue
        const centered = idx - 2
        const angle = centered * 0.38 * spread
        const arcR = 0.46
        child.position.set(
          Math.sin(angle) * arcR,
          Math.cos(angle) * arcR - 0.16,
          -0.28 - Math.abs(centered) * 0.022,
        )
        child.rotation.set(-0.14, 0, -angle)
      }
    }

    if (jackpotRef.current) {
      jackpotRef.current.position.set(0, 1.18 + Math.sin(t * 3.0) * 0.055, -0.1)
      jackpotRef.current.quaternion.copy(camera.quaternion)
      jackpotRef.current.scale.setScalar((0.96 + fanSurge * 0.25) * boost)
    }

    // 3 InstancedMeshes (1 per chip color) instead of 12 separate meshes!
    for (let vIdx = 0; vIdx < 3; vIdx += 1) {
      const inst = chipInstRefs.current[vIdx]
      if (!inst) continue
      for (let k = 0; k < perVariantCount; k += 1) {
        const seedIdx = k * 3 + vIdx
        const s = CARD_CHIP_SEEDS[seedIdx]
        const u = (t * s.speed + s.offset) % 1
        const r = 0.08 + u * s.outDist
        const y = 0.15 + 4 * s.peakY * u * (1 - u)
        SHARED_DUMMY.position.set(Math.cos(s.ang) * r, Math.max(0.05, y), Math.sin(s.ang) * r)
        SHARED_DUMMY.rotation.set(t * 5.2 + seedIdx, t * 3.4, t * 4.1)
        SHARED_DUMMY.scale.setScalar(Math.max(0.01, Math.sin(u * Math.PI) * 1.1))
        SHARED_DUMMY.updateMatrix()
        inst.setMatrixAt(k, SHARED_DUMMY.matrix)
      }
      inst.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <group>
      <group ref={fanGroupRef} position={[0, 0.56, 0]}>
        {ROYAL_FLUSH.map((card, idx) => (
          <mesh key={`${card.rank}${card.suit}`} geometry={GEO_ROYAL_CARD} material={cardMats[idx]} />
        ))}
        <mesh position={[0, 0.22, -0.36]} scale={[1.55, 1.35, 1]} geometry={GEO_HALO_QUAD} material={glowMat} />
      </group>

      <mesh ref={jackpotRef} position={[0, 1.18, -0.1]} geometry={GEO_JACKPOT_SIGN} material={jackpotMat} />

      {chipMatGroups.map((mats, vIdx) => (
        <instancedMesh
          key={POKER_CHIP_VARIANTS[vIdx]}
          ref={(el) => {
            chipInstRefs.current[vIdx] = el
          }}
          args={[GEO_CASINO_CHIP, undefined, perVariantCount]}
          material={mats}
          frustumCulled={false}
          dispose={null}
        />
      ))}
    </group>
  )
}

// ============================================================================
// 3. HISOKA — Psychopath Face + Authentic JOKER Cards + Shared-Material Nen Aura!
// ============================================================================

const HISOKA_JOKER_VARIANTS: Array<'ivory' | 'crimson' | 'obsidian'> = [
  'ivory',
  'crimson',
  'obsidian',
]

function HisokaPawnAura({ reduced, boost }: { reduced: boolean; boost: number }) {
  const { nenWispMat, faceMat, starMat, tearMat, glowMat, jokerCardMats } = useMemo(() => ({
    nenWispMat: getCachedMat('hisoka:nenWisp', () =>
      new THREE.MeshBasicMaterial({
        map: getHisokaNenWispTex(),
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    ),
    faceMat: getCachedMat('hisoka:face', () =>
      new THREE.MeshBasicMaterial({
        map: getHisokaFaceProjectionTex(),
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        toneMapped: false,
      }),
    ),
    starMat: getCachedMat('hisoka:star', () =>
      new THREE.MeshBasicMaterial({
        map: getHisokaEmblemTex('star'),
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    ),
    tearMat: getCachedMat('hisoka:tear', () =>
      new THREE.MeshBasicMaterial({
        map: getHisokaEmblemTex('teardrop'),
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    ),
    glowMat: getCachedMat('hisoka:glow', () =>
      new THREE.MeshBasicMaterial({
        map: getRadialGlowTex('hisoka', 'rgba(255,42,133,0.9)', 'rgba(126,34,206,0.5)'),
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    ),
    jokerCardMats: HISOKA_JOKER_VARIANTS.map((v) =>
      getCachedMat(`hisoka:joker:${v}`, () =>
        new THREE.MeshBasicMaterial({
          map: getHisokaJokerCardTex(v),
          side: THREE.DoubleSide,
          toneMapped: false,
        }),
      ),
    ),
  }), [])

  const wispsInstRef = useRef<THREE.InstancedMesh>(null)
  const cardsRef = useRef<THREE.Group>(null)
  const faceRef = useRef<THREE.Mesh>(null)
  const starRef = useRef<THREE.Mesh>(null)
  const tearRef = useRef<THREE.Mesh>(null)
  const surgeGlowRef = useRef<THREE.Mesh>(null)
  const wispCount = reduced ? 4 : 7

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    const nenSurge = Math.pow(Math.max(0, Math.sin(t * 1.45)), 5)

    if (faceRef.current) {
      faceRef.current.position.set(0, 1.08 + Math.sin(t * 2.1) * 0.06, -0.08)
      faceRef.current.quaternion.copy(camera.quaternion)
      faceRef.current.scale.setScalar((0.98 + nenSurge * 0.28 + Math.sin(t * 3.4) * 0.04) * boost)
    }

    // 1 single InstancedMesh draw call for all billowing Nen wisps!
    const wInst = wispsInstRef.current
    if (wInst) {
      for (let idx = 0; idx < wispCount; idx += 1) {
        const u = (t * 1.25 + idx / wispCount) % 1
        const ang = (idx / wispCount) * Math.PI * 2 + Math.sin(t * 2.0 + idx) * 0.22
        const r = 0.22 + (1 - u) * 0.12 + nenSurge * 0.06
        const env = Math.sin(u * Math.PI)
        SHARED_DUMMY.position.set(Math.cos(ang) * r, 0.2 + u * 0.68, Math.sin(ang) * r)
        SHARED_DUMMY.rotation.set(0, -ang + Math.PI / 2, 0)
        SHARED_DUMMY.scale.set(
          Math.max(0.01, env * (1.05 + nenSurge * 0.35)),
          Math.max(0.01, env * (1.15 + nenSurge * 0.5) * boost),
          1,
        )
        SHARED_DUMMY.updateMatrix()
        wInst.setMatrixAt(idx, SHARED_DUMMY.matrix)
      }
      wInst.instanceMatrix.needsUpdate = true
    }

    if (cardsRef.current) {
      const children = cardsRef.current.children
      for (let idx = 0; idx < children.length; idx += 1) {
        const card = children[idx]
        const ang = t * 1.9 + (idx / children.length) * Math.PI * 2
        const r = 0.4 + nenSurge * 0.08
        card.position.set(
          Math.cos(ang) * r,
          0.42 + Math.sin(t * 3.2 + idx * 2.1) * 0.14,
          Math.sin(ang) * r,
        )
        card.rotation.set(0.22, -ang + Math.PI / 2, -0.35 + Math.sin(t * 2.8 + idx) * 0.18)
      }
    }

    if (surgeGlowRef.current) {
      const s = (1.05 + nenSurge * 0.55 + Math.sin(t * 5) * 0.08) * boost
      surgeGlowRef.current.scale.set(s, s, 1)
    }

    if (starRef.current) {
      starRef.current.position.set(0.48, 0.72 + Math.sin(t * 2.8) * 0.07, 0.1)
      starRef.current.quaternion.copy(camera.quaternion)
      starRef.current.scale.setScalar((1.0 + nenSurge * 0.35) * boost)
    }
    if (tearRef.current) {
      tearRef.current.position.set(-0.48, 0.68 + Math.cos(t * 2.8) * 0.07, 0.1)
      tearRef.current.quaternion.copy(camera.quaternion)
      tearRef.current.scale.setScalar((1.0 + nenSurge * 0.35) * boost)
    }
  })

  return (
    <group>
      <mesh
        ref={surgeGlowRef}
        position={[0, 0.03, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        geometry={GEO_HALO_QUAD}
        material={glowMat}
      />

      <mesh ref={faceRef} position={[0, 1.08, -0.08]} geometry={GEO_HISOKA_FACE} material={faceMat} />

      <instancedMesh
        ref={wispsInstRef}
        args={[GEO_NEN_WISP, nenWispMat, wispCount]}
        frustumCulled={false}
        dispose={null}
      />

      <group ref={cardsRef}>
        {jokerCardMats.slice(0, reduced ? 2 : 3).map((mat, i) => (
          <mesh key={i} geometry={GEO_HISOKA_CARD} material={mat} />
        ))}
      </group>

      <mesh ref={starRef} position={[0.48, 0.72, 0.1]} geometry={GEO_EMBLEM_QUAD} material={starMat} />
      <mesh ref={tearRef} position={[-0.48, 0.68, 0.1]} geometry={GEO_EMBLEM_QUAD} material={tearMat} />
    </group>
  )
}

// ============================================================================
// 4. KILLUA — Authentic Hunter x Hunter Kanmuru (Instanced Spikes, Dashes & Sparks!)
// ============================================================================

function KilluaPawnAura({ reduced, boost }: { reduced: boolean; boost: number }) {
  const { boltMats, kanmuruAuraMat, dashStreakMat, glowMat } = useMemo(() => ({
    boltMats: [0, 1, 2, 3].map((v) =>
      getCachedMat(`killua:bolt:${v}`, () =>
        new THREE.MeshBasicMaterial({
          map: getKilluaLightningTex(v),
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        }),
      ),
    ),
    kanmuruAuraMat: getCachedMat('killua:kanmuruAura', () =>
      new THREE.MeshBasicMaterial({
        map: getKilluaKanmuruAuraTex(),
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    ),
    dashStreakMat: getCachedMat('killua:dashStreak', () =>
      new THREE.MeshBasicMaterial({
        map: getKilluaDashStreakTex(),
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    ),
    glowMat: getCachedMat('killua:glow', () =>
      new THREE.MeshBasicMaterial({
        map: getRadialGlowTex('killua', 'rgba(224,242,254,0.9)', 'rgba(56,189,248,0.48)'),
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    ),
  }), [])

  const auraSpikesInstRef = useRef<THREE.InstancedMesh>(null)
  const dashFlashesInstRef = useRef<THREE.InstancedMesh>(null)
  const bodyBoltsRef = useRef<THREE.Group>(null)
  const sparksInstRef = useRef<THREE.InstancedMesh>(null)
  const floorGlowRef = useRef<THREE.Mesh>(null)
  const spikeCount = reduced ? 4 : 6
  const boltCount = reduced ? 4 : 6
  const dashCount = reduced ? 2 : 4
  const sparkCount = reduced ? 4 : 8

  useLayoutEffect(() => {
    const inst = sparksInstRef.current
    if (!inst) return
    for (let i = 0; i < sparkCount; i += 1) {
      inst.setColorAt(i, i % 2 === 0 ? COLOR_WHITE_SPARK : COLOR_CYAN_SPARK)
    }
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
  }, [sparkCount])

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    const strobe = Math.floor(t * 26)
    const surge = Math.pow(Math.max(0, Math.sin(t * 1.9)), 5)

    // 1. 1 InstancedMesh for all spiky Kanmuru electric Nen aura sheets!
    const sInst = auraSpikesInstRef.current
    if (sInst) {
      for (let idx = 0; idx < spikeCount; idx += 1) {
        const u = (t * 2.1 + idx / spikeCount) % 1
        const ang = (idx / spikeCount) * Math.PI * 2 + Math.sin(t * 4.2 + idx) * 0.2
        const rad = 0.16 + (1 - u) * 0.08
        const env = Math.sin(u * Math.PI)
        SHARED_DUMMY.position.set(Math.cos(ang) * rad, 0.18 + u * 0.42, Math.sin(ang) * rad)
        SHARED_DUMMY.rotation.set(0, -ang + Math.PI / 2, 0)
        SHARED_DUMMY.scale.set(
          Math.max(0.01, env * (0.9 + surge * 0.3)),
          Math.max(0.01, env * (0.95 + surge * 0.45) * boost),
          1,
        )
        SHARED_DUMMY.updateMatrix()
        sInst.setMatrixAt(idx, SHARED_DUMMY.matrix)
      }
      sInst.instanceMatrix.needsUpdate = true
    }

    // 2. 1 InstancedMesh for all Denko Sekka hyper-speed dash flashes!
    const dInst = dashFlashesInstRef.current
    if (dInst) {
      for (let idx = 0; idx < dashCount; idx += 1) {
        const cycle = (t * (1.8 + idx * 0.35) + idx * 0.27) % 1
        if (cycle < 0.32) {
          const u = cycle / 0.32
          const dir = idx % 2 === 0 ? 1 : -1
          SHARED_DUMMY.position.set(
            dir * (-0.32 + u * 0.64),
            0.22 + (idx % 3) * 0.18,
            ((idx % 2) - 0.5) * 0.22,
          )
          SHARED_DUMMY.quaternion.copy(camera.quaternion)
          SHARED_QUAT.setFromAxisAngle(SHARED_Z_AXIS, dir > 0 ? 0.12 : Math.PI - 0.12)
          SHARED_DUMMY.quaternion.multiply(SHARED_QUAT)
          SHARED_DUMMY.scale.set(Math.sin(u * Math.PI) * (1.0 + surge * 0.35), 1, 1)
        } else {
          SHARED_DUMMY.scale.set(0.0001, 0.0001, 0.0001)
        }
        SHARED_DUMMY.updateMatrix()
        dInst.setMatrixAt(idx, SHARED_DUMMY.matrix)
      }
      dInst.instanceMatrix.needsUpdate = true
    }

    if (floorGlowRef.current) {
      const s = (0.88 + surge * 0.35 + (strobe % 3 === 0 ? 0.1 : 0)) * boost
      floorGlowRef.current.scale.set(s, s, 1)
    }

    // 3. Tight, chaotic, razor-sharp forked lightning hugging the pawn
    if (bodyBoltsRef.current) {
      const children = bodyBoltsRef.current.children
      for (let idx = 0; idx < children.length; idx += 1) {
        const bolt = children[idx]
        const h1 = Math.sin(strobe * 12.9898 + idx * 78.233) * 43758.5453
        const r1 = h1 - Math.floor(h1)
        const h2 = Math.sin(strobe * 39.346 + idx * 19.19) * 23421.631
        const r2 = h2 - Math.floor(h2)

        const ang = (idx / boltCount) * Math.PI * 2 + r1 * 2.1
        const rad = 0.12 + r2 * 0.18
        bolt.position.set(
          Math.cos(ang) * rad,
          0.36 + (r1 - 0.5) * 0.32,
          Math.sin(ang) * rad,
        )
        bolt.quaternion.copy(camera.quaternion)
        SHARED_QUAT.setFromAxisAngle(SHARED_Z_AXIS, (r2 - 0.5) * 1.35)
        bolt.quaternion.multiply(SHARED_QUAT)

        const active = r1 > 0.16 ? (0.76 + r2 * 0.42 + surge * 0.35) * boost : 0.001
        bolt.scale.set(active, active, 1)
      }
    }

    // 4. 1 InstancedMesh for all electric sparks!
    const pInst = sparksInstRef.current
    if (pInst) {
      for (let idx = 0; idx < sparkCount; idx += 1) {
        const u = (t * (2.6 + (idx % 3) * 0.7) + idx / sparkCount) % 1
        const ang = t * 5.6 * (idx % 2 === 0 ? 1 : -1) + idx * 1.9
        const rad = 0.16 + Math.sin(u * Math.PI) * 0.2
        SHARED_DUMMY.position.set(Math.cos(ang) * rad, 0.14 + u * 0.58, Math.sin(ang) * rad)
        SHARED_DUMMY.rotation.set(t * 9, t * 11, idx)
        SHARED_DUMMY.scale.setScalar(Math.max(0.01, Math.sin(u * Math.PI) * (0.85 + surge * 0.5)))
        SHARED_DUMMY.updateMatrix()
        pInst.setMatrixAt(idx, SHARED_DUMMY.matrix)
      }
      pInst.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <group>
      <mesh
        ref={floorGlowRef}
        position={[0, 0.025, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        geometry={GEO_KILLUA_FLOOR_GLOW}
        material={glowMat}
      />

      <instancedMesh
        ref={auraSpikesInstRef}
        args={[GEO_KILLUA_AURA_SPIKE, kanmuruAuraMat, spikeCount]}
        frustumCulled={false}
        dispose={null}
      />

      <instancedMesh
        ref={dashFlashesInstRef}
        args={[GEO_KILLUA_DASH_FLASH, dashStreakMat, dashCount]}
        frustumCulled={false}
        dispose={null}
      />

      <group ref={bodyBoltsRef}>
        {Array.from({ length: boltCount }, (_, i) => (
          <mesh key={i} geometry={GEO_KILLUA_BOLT_COMPACT} material={boltMats[i % boltMats.length]} />
        ))}
      </group>

      <instancedMesh
        ref={sparksInstRef}
        args={[GEO_KILLUA_SPARK_DOT, MAT_INSTANCED_SPARK, sparkCount]}
        frustumCulled={false}
        dispose={null}
      />
    </group>
  )
}

// ============================================================================
// Main Dispatcher Component Mounted on In-Game Pawn (Token3D)
// ============================================================================

export const MythicPawnAura3D = memo(function MythicPawnAura3D({
  diceSkin,
  isCurrentTurn,
}: {
  diceSkin?: DiceSkinId | null
  isCurrentTurn: boolean
}) {
  const batterySaver = useGameStore((s) => s.batterySaver)
  const graphicsQuality = useGameStore((s) => s.graphicsQuality)
  if (!isMythicDiceId(diceSkin)) return null

  const reduced = batterySaver || graphicsQuality === 'low'
  const boost = isCurrentTurn ? 1.25 : 0.96

  switch (diceSkin) {
    case 'magic_moon':
      return <MagicMoonPawnAura reduced={reduced} boost={boost} />
    case 'card':
      return <CardPawnAura reduced={reduced} boost={boost} />
    case 'hisoka':
      return <HisokaPawnAura reduced={reduced} boost={boost} />
    case 'killua':
      return <KilluaPawnAura reduced={reduced} boost={boost} />
  }
})
