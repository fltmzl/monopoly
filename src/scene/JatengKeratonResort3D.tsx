import { memo, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useGameStore } from '../store/gameStore'
import { getSunlitTeakDeckTexture, registerManagedTexture } from './boardTextures'

// ============================================================================
// Shared Geometries & Materials (eliminates hundreds of duplicate WebGL allocs)
// ============================================================================

const GEO_BALUSTER = new THREE.CylinderGeometry(0.075, 0.09, 0.78, 6)
const GEO_PILLAR_POST = new THREE.BoxGeometry(0.36, 1.24, 0.36)
const GEO_PILLAR_FINIAL = new THREE.SphereGeometry(0.16, 8, 6)
const GEO_STAIR_STEP = new THREE.BoxGeometry(3.4, 0.16, 0.48)
const GEO_STAIR_CHEEK = new THREE.BoxGeometry(0.34, 0.68, 1.9)

const GEO_CANDI_L1 = new THREE.BoxGeometry(2.1, 0.5, 2.1)
const GEO_CANDI_L2 = new THREE.BoxGeometry(1.65, 0.72, 1.65)
const GEO_CANDI_L3 = new THREE.BoxGeometry(1.28, 0.56, 1.28)
const GEO_CANDI_L4 = new THREE.BoxGeometry(0.92, 0.52, 0.92)
const GEO_CANDI_L5 = new THREE.BoxGeometry(0.58, 0.48, 0.58)
const GEO_CANDI_TOP = new THREE.ConeGeometry(0.32, 0.62, 4)

const GEO_BASIN_BOWL = new THREE.CylinderGeometry(0.65, 0.42, 0.5, 10)
const GEO_BASIN_WATER = new THREE.CylinderGeometry(0.56, 0.56, 0.06, 10)
const GEO_FLOWER_SMALL = new THREE.SphereGeometry(0.1, 6, 5)

const GEO_KAMBOJA_TRUNK = new THREE.CylinderGeometry(0.14, 0.22, 1.8, 6)
const GEO_KAMBOJA_CANOPY = new THREE.DodecahedronGeometry(0.62, 0)

const GEO_PALM_SEGMENTS = [0, 1, 2, 3, 4].map(
  (seg) => new THREE.CylinderGeometry(0.2 - seg * 0.02, 0.24 - seg * 0.02, 1.0, 6),
)
const GEO_PALM_FROND = new THREE.SphereGeometry(0.8, 7, 5)

const GEO_FIREFLY = new THREE.SphereGeometry(0.075, 6, 5)
const GEO_MIST_PUFF = new THREE.SphereGeometry(1, 10, 8)

const RICE_TIERS = [
  { r: 10.5, h: 0.75, y: 0.0, col: '#5c9438' },
  { r: 8.8, h: 0.75, y: 0.7, col: '#6fa842' },
  { r: 7.2, h: 0.75, y: 1.4, col: '#82ba4c' },
  { r: 5.6, h: 0.75, y: 2.1, col: '#6aa23e' },
  { r: 4.0, h: 0.7, y: 2.8, col: '#8ec455' },
] as const

const GEO_RICE_CYLS = RICE_TIERS.map(
  (tier) => new THREE.CylinderGeometry(tier.r * 0.95, tier.r, tier.h, 16),
)
const GEO_RICE_RIMS = RICE_TIERS.map(
  (tier) => new THREE.TorusGeometry(tier.r * 0.95, 0.08, 5, 18),
)
const MAT_RICE_TIERS = RICE_TIERS.map(
  (tier) => new THREE.MeshStandardMaterial({ color: tier.col, roughness: 0.86 }),
)
const MAT_RICE_RIM = new THREE.MeshStandardMaterial({ color: '#b9a468', roughness: 0.9 })

const MAT_VOLCANO = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.95,
  metalness: 0.0,
})
const MAT_TEAK_DARK = new THREE.MeshStandardMaterial({ color: '#6e3a1a', roughness: 0.58 })
const MAT_TEAK_MID = new THREE.MeshStandardMaterial({ color: '#7c4420', roughness: 0.6 })
const MAT_TEAK_LIGHT = new THREE.MeshStandardMaterial({ color: '#8f5126', roughness: 0.54 })
const MAT_TEAK_BALUSTER = new THREE.MeshStandardMaterial({ color: '#8a4c23', roughness: 0.58 })
const MAT_BRASS_FINIAL = new THREE.MeshStandardMaterial({
  color: '#b46a2c',
  roughness: 0.42,
  metalness: 0.25,
})
const MAT_GOLD_TRIM = new THREE.MeshStandardMaterial({
  color: '#eab308',
  metalness: 0.7,
  roughness: 0.28,
})

const MAT_STAIR_A = new THREE.MeshStandardMaterial({ color: '#b7a992', roughness: 0.82 })
const MAT_STAIR_B = new THREE.MeshStandardMaterial({ color: '#a89a84', roughness: 0.82 })
const MAT_STAIR_CHEEK = new THREE.MeshStandardMaterial({ color: '#968975', roughness: 0.85 })

const MAT_CANDI_DARK = new THREE.MeshStandardMaterial({ color: '#5c5752', roughness: 0.88 })
const MAT_CANDI_LIGHT = new THREE.MeshStandardMaterial({ color: '#6b655f', roughness: 0.86 })

const MAT_BASIN_BOWL = new THREE.MeshStandardMaterial({ color: '#8c6844', roughness: 0.72 })
const MAT_BASIN_WATER = new THREE.MeshStandardMaterial({
  color: '#3b8268',
  roughness: 0.25,
  metalness: 0.15,
})
const MAT_FLOWER = new THREE.MeshStandardMaterial({
  color: '#fef9c3',
  emissive: '#fde047',
  emissiveIntensity: 0.25,
  roughness: 0.4,
})

const MAT_KAMBOJA_TRUNK = new THREE.MeshStandardMaterial({ color: '#6e5642', roughness: 0.86 })
const MAT_KAMBOJA_LEAF = new THREE.MeshStandardMaterial({ color: '#3c8236', roughness: 0.75 })
const MAT_PALM_TRUNK = new THREE.MeshStandardMaterial({ color: '#7c5636', roughness: 0.88 })
const MAT_PALM_FROND_A = new THREE.MeshStandardMaterial({ color: '#3f8a36', roughness: 0.76 })
const MAT_PALM_FROND_B = new THREE.MeshStandardMaterial({ color: '#4fa13f', roughness: 0.76 })
const MAT_FIREFLY = new THREE.MeshBasicMaterial({ color: '#fef08a' })

// ============================================================================
// Procedural Optimized Textures for Golden-Hour Jawa Tengah Panorama
// ============================================================================

let cachedJatengSkyTex: THREE.CanvasTexture | null = null
function getJatengSkyTexture(): THREE.CanvasTexture {
  if (cachedJatengSkyTex) return cachedJatengSkyTex
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const ctx = c.getContext('2d')!

  const grad = ctx.createLinearGradient(0, 0, 0, 256)
  grad.addColorStop(0.0, '#78a2be')
  grad.addColorStop(0.24, '#b5c8c4')
  grad.addColorStop(0.46, '#e8d7ae')
  grad.addColorStop(0.68, '#fae2a6')
  grad.addColorStop(0.84, '#fde8b2')
  grad.addColorStop(1.0, '#d8c58c')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 512, 256)

  const sunX = 195
  const sunY = 155
  const sunHalo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 135)
  sunHalo.addColorStop(0, 'rgba(255, 254, 240, 1)')
  sunHalo.addColorStop(0.2, 'rgba(255, 242, 188, 0.88)')
  sunHalo.addColorStop(0.55, 'rgba(253, 214, 134, 0.35)')
  sunHalo.addColorStop(1, 'rgba(253, 214, 134, 0)')
  ctx.fillStyle = sunHalo
  ctx.fillRect(0, 0, 512, 256)

  const drawCloud = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
    const cg = ctx.createRadialGradient(cx, cy, rx * 0.1, cx, cy, rx)
    cg.addColorStop(0, `rgba(255, 250, 232, ${alpha})`)
    cg.addColorStop(0.55, `rgba(252, 224, 166, ${alpha * 0.6})`)
    cg.addColorStop(1, 'rgba(252, 224, 166, 0)')
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(1, ry / rx)
    ctx.fillStyle = cg
    ctx.beginPath()
    ctx.arc(0, 0, rx, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  const clouds = [
    [80, 105, 72, 16, 0.48],
    [160, 120, 88, 18, 0.55],
    [280, 112, 95, 17, 0.45],
    [380, 108, 82, 18, 0.5],
    [455, 125, 65, 14, 0.4],
    [235, 88, 105, 15, 0.36],
  ]
  for (const [cx, cy, rx, ry, a] of clouds) {
    drawCloud(cx, cy, rx, ry, a)
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  registerManagedTexture(tex)
  cachedJatengSkyTex = tex
  return tex
}

let cachedValleyTex: THREE.CanvasTexture | null = null
function getJatengValleyTexture(): THREE.CanvasTexture {
  if (cachedValleyTex) return cachedValleyTex
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')!

  const baseGrad = ctx.createRadialGradient(256, 256, 48, 256, 256, 270)
  baseGrad.addColorStop(0, '#4f8536')
  baseGrad.addColorStop(0.45, '#5d963e')
  baseGrad.addColorStop(0.78, '#6fa048')
  baseGrad.addColorStop(1, '#c8c488')
  ctx.fillStyle = baseGrad
  ctx.fillRect(0, 0, 512, 512)

  const terraceColors = [
    'rgba(126, 178, 66, 0.55)',
    'rgba(95, 152, 52, 0.5)',
    'rgba(154, 196, 82, 0.48)',
    'rgba(74, 130, 46, 0.48)',
    'rgba(176, 204, 94, 0.42)',
  ]
  for (let ring = 0; ring < 20; ring += 1) {
    const r = 55 + ring * 11.2
    ctx.strokeStyle = terraceColors[ring % terraceColors.length]
    ctx.lineWidth = 7.5
    ctx.beginPath()
    for (let a = 0; a <= 48; a += 1) {
      const ang = (a / 48) * Math.PI * 2
      const wobble =
        Math.sin(ang * 3 + ring * 0.48) * 9 +
        Math.cos(ang * 5 - ring * 0.3) * 5
      const x = 256 + Math.cos(ang) * (r + wobble)
      const y = 256 + Math.sin(ang) * (r + wobble)
      if (a === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.closePath()
    ctx.stroke()

    ctx.strokeStyle = 'rgba(235, 210, 145, 0.28)'
    ctx.lineWidth = 1.4
    ctx.stroke()
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  registerManagedTexture(tex)
  cachedValleyTex = tex
  return tex
}

let cachedStonePlazaTex: THREE.CanvasTexture | null = null
function getStonePlazaTexture(): THREE.CanvasTexture {
  if (cachedStonePlazaTex) return cachedStonePlazaTex
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!

  ctx.fillStyle = '#b4a58d'
  ctx.fillRect(0, 0, 256, 256)

  const tileSize = 32
  for (let y = 0; y < 256; y += tileSize) {
    const offset = (y / tileSize) % 2 === 0 ? 0 : tileSize / 2
    for (let x = -tileSize; x < 256 + tileSize; x += tileSize) {
      const shade = ((x * 13 + y * 29) % 24) - 12
      ctx.fillStyle = `rgb(${182 + shade}, ${166 + shade}, ${140 + shade})`
      ctx.fillRect(x + offset + 1, y + 1, tileSize - 2, tileSize - 2)
      ctx.strokeStyle = 'rgba(72, 86, 54, 0.38)'
      ctx.lineWidth = 1.2
      ctx.strokeRect(x + offset + 1, y + 1, tileSize - 2, tileSize - 2)
    }
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(5, 5)
  registerManagedTexture(tex)
  cachedStonePlazaTex = tex
  return tex
}

let cachedGununganTex: THREE.CanvasTexture | null = null
function getGununganWayangTexture(): THREE.CanvasTexture {
  if (cachedGununganTex) return cachedGununganTex
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 320
  const ctx = c.getContext('2d')!
  ctx.scale(0.5, 0.5)
  ctx.clearRect(0, 0, 512, 640)

  const drawKayonPath = (inset = 0) => {
    ctx.beginPath()
    ctx.moveTo(256, 26 + inset)
    ctx.bezierCurveTo(335 - inset * 0.4, 150, 442 - inset, 330, 428 - inset, 495 - inset * 0.4)
    ctx.quadraticCurveTo(420 - inset, 565 - inset * 0.5, 360 - inset, 585 - inset * 0.5)
    ctx.lineTo(152 + inset, 585 - inset * 0.5)
    ctx.quadraticCurveTo(92 + inset, 565 - inset * 0.5, 84 + inset, 495 - inset * 0.4)
    ctx.bezierCurveTo(70 + inset, 330, 177 + inset * 0.4, 150, 256, 26 + inset)
    ctx.closePath()
  }

  drawKayonPath(0)
  const outerGrad = ctx.createLinearGradient(0, 30, 0, 590)
  outerGrad.addColorStop(0, '#fef08a')
  outerGrad.addColorStop(0.5, '#eab308')
  outerGrad.addColorStop(1, '#a16207')
  ctx.fillStyle = outerGrad
  ctx.fill()

  drawKayonPath(16)
  const innerGrad = ctx.createLinearGradient(0, 50, 0, 570)
  innerGrad.addColorStop(0, '#b45309')
  innerGrad.addColorStop(0.55, '#78350f')
  innerGrad.addColorStop(1, '#451a03')
  ctx.fillStyle = innerGrad
  ctx.fill()

  drawKayonPath(26)
  ctx.strokeStyle = '#fde047'
  ctx.lineWidth = 4
  ctx.stroke()

  ctx.fillStyle = '#f59e0b'
  ctx.fillRect(174, 470, 164, 96)
  ctx.fillStyle = '#451a03'
  ctx.fillRect(228, 496, 56, 70)
  ctx.strokeStyle = '#fde047'
  ctx.lineWidth = 4
  ctx.strokeRect(174, 470, 164, 96)

  ctx.fillStyle = '#fbbf24'
  ctx.beginPath()
  ctx.moveTo(154, 470)
  ctx.lineTo(256, 412)
  ctx.lineTo(358, 470)
  ctx.closePath()
  ctx.fill()

  ctx.strokeStyle = '#fde047'
  ctx.lineCap = 'round'
  ctx.lineWidth = 14
  ctx.beginPath()
  ctx.moveTo(256, 415)
  ctx.lineTo(256, 120)
  ctx.stroke()

  const branchYs = [365, 315, 265, 215, 165]
  branchYs.forEach((by, idx) => {
    const span = 128 - idx * 20
    ctx.lineWidth = 9 - idx
    for (const dir of [-1, 1]) {
      ctx.beginPath()
      ctx.moveTo(256, by)
      ctx.quadraticCurveTo(256 + dir * span * 0.55, by - 30, 256 + dir * span, by - 8)
      ctx.stroke()
      ctx.fillStyle = '#fef08a'
      ctx.beginPath()
      ctx.arc(256 + dir * span, by - 8, 11 - idx * 1.1, 0, Math.PI * 2)
      ctx.fill()
    }
  })

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  registerManagedTexture(tex)
  cachedGununganTex = tex
  return tex
}

// ============================================================================
// Sunlit Misty Javanese Volcano (Optimized Mesh, No Distant Shadow Overhead)
// ============================================================================

function createOrganicMountainGeometry(
  baseRadius: number,
  height: number,
  seed: number,
  hasCrater = false,
): THREE.BufferGeometry {
  const radialSegs = 28
  const heightSegs = 12
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []

  const cFoot = new THREE.Color('#6a9752')
  const cMid = new THREE.Color('#77966d')
  const cUpper = new THREE.Color('#97a495')
  const cPeak = new THREE.Color('#cbbd9e')
  const tmpColor = new THREE.Color()

  for (let iy = 0; iy <= heightSegs; iy += 1) {
    const t = iy / heightSegs
    const profile = Math.pow(1 - t, 1.32)
    const y = t * height - (hasCrater && t > 0.93 ? (t - 0.93) * height * 2.0 : 0)

    for (let ix = 0; ix <= radialSegs; ix += 1) {
      const ang = (ix / radialSegs) * Math.PI * 2
      const ridge =
        Math.sin(ang * 3 + seed) * 0.1 +
        Math.sin(ang * 5 - seed * 1.6 + t * 1.8) * 0.055 +
        Math.cos(ang * 7 + seed * 0.7) * 0.03
      const r = Math.max(
        hasCrater ? baseRadius * 0.075 : 0.25,
        baseRadius * profile * (1 + ridge * (1 - t * 0.6)),
      )
      positions.push(Math.cos(ang) * r, y, Math.sin(ang) * r)

      if (t < 0.35) {
        tmpColor.lerpColors(cFoot, cMid, t / 0.35)
      } else if (t < 0.72) {
        tmpColor.lerpColors(cMid, cUpper, (t - 0.35) / 0.37)
      } else {
        tmpColor.lerpColors(cUpper, cPeak, (t - 0.72) / 0.28)
      }
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b)
    }
  }

  const stride = radialSegs + 1
  for (let iy = 0; iy < heightSegs; iy += 1) {
    for (let ix = 0; ix < radialSegs; ix += 1) {
      const a = iy * stride + ix
      const b = a + stride
      const c = a + 1
      const d = b + 1
      indices.push(a, c, b)
      indices.push(c, d, b)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function OrganicVolcano3D({
  position,
  baseRadius,
  height,
  seed,
  hasCrater = false,
  withMist = false,
  animate = true,
}: {
  position: [number, number, number]
  baseRadius: number
  height: number
  seed: number
  hasCrater?: boolean
  withMist?: boolean
  animate?: boolean
}) {
  const geo = useMemo(
    () => createOrganicMountainGeometry(baseRadius, height, seed, hasCrater),
    [baseRadius, height, seed, hasCrater],
  )
  const mistRef = useRef<THREE.Group>(null)

  useFrame(({ clock }) => {
    if (!animate || !mistRef.current) return
    const t = clock.elapsedTime
    mistRef.current.position.y = height * 0.94 + Math.sin(t * 0.45 + seed) * 0.35
    mistRef.current.rotation.y = t * 0.06
  })

  return (
    <group position={position}>
      <mesh geometry={geo} material={MAT_VOLCANO} />
      {withMist && (
        <group ref={mistRef} position={[0, height * 0.94, 0]}>
          {[
            [0, 0, 0, 2.8, 0.9, 0.24],
            [2.0, 0.6, 0.5, 3.4, 1.0, 0.18],
            [-1.6, 1.1, -0.4, 3.6, 1.1, 0.14],
          ].map(([mx, my, mz, rx, ry, op], idx) => (
            <mesh key={idx} position={[mx, my, mz]} scale={[rx, ry, rx * 0.75]} geometry={GEO_MIST_PUFF}>
              <meshBasicMaterial color="#fff3d1" transparent opacity={op} depthWrite={false} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  )
}

// ============================================================================
// 3D Sculpted Sawah Terasering (Shared Geometries & Materials)
// ============================================================================

function RiceTerraceHill3D({
  position,
  scale = 1,
  rotY = 0,
  showRims = true,
}: {
  position: [number, number, number]
  scale?: number
  rotY?: number
  showRims?: boolean
}) {
  return (
    <group position={position} rotation={[0, rotY, 0]} scale={[scale * 1.35, scale, scale * 0.85]}>
      {RICE_TIERS.map((tier, idx) => (
        <group key={idx} position={[0, tier.y, 0]}>
          <mesh geometry={GEO_RICE_CYLS[idx]} material={MAT_RICE_TIERS[idx]} />
          {showRims && (
            <mesh
              position={[0, tier.h * 0.46, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              geometry={GEO_RICE_RIMS[idx]}
              material={MAT_RICE_RIM}
            />
          )}
        </group>
      ))}
    </group>
  )
}

// ============================================================================
// Instanced Javanese Teakwood Balustrade Perimeter (152 meshes -> ~11 draw calls!)
// ============================================================================

interface BalustradeSegmentSpec {
  position: [number, number, number]
  length: number
  rotY?: number
}

function InstancedTeakBalustrades3D({ segments }: { segments: BalustradeSegmentSpec[] }) {
  const balusterRef = useRef<THREE.InstancedMesh>(null)
  const pillarRef = useRef<THREE.InstancedMesh>(null)
  const finialRef = useRef<THREE.InstancedMesh>(null)

  const { balusterMatrices, pillarMatrices, finialMatrices } = useMemo(() => {
    const bMats: THREE.Matrix4[] = []
    const pMats: THREE.Matrix4[] = []
    const fMats: THREE.Matrix4[] = []
    const dummy = new THREE.Object3D()
    const segGroup = new THREE.Object3D()

    for (const seg of segments) {
      segGroup.position.set(seg.position[0], seg.position[1], seg.position[2])
      segGroup.rotation.set(0, seg.rotY ?? 0, 0)
      segGroup.updateMatrix()

      // 2 end pillars + 2 finials per segment
      for (const px of [-seg.length / 2, seg.length / 2]) {
        dummy.position.set(px, 0.62, 0)
        dummy.rotation.set(0, 0, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        pMats.push(new THREE.Matrix4().multiplyMatrices(segGroup.matrix, dummy.matrix))

        dummy.position.set(px, 1.32, 0)
        dummy.updateMatrix()
        fMats.push(new THREE.Matrix4().multiplyMatrices(segGroup.matrix, dummy.matrix))
      }

      // Turned balusters spaced along segment
      const count = Math.max(2, Math.floor(seg.length / 0.95))
      for (let i = 1; i < count; i += 1) {
        const bx = -seg.length / 2 + (i / count) * seg.length
        dummy.position.set(bx, 0.58, 0)
        dummy.rotation.set(0, 0, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        bMats.push(new THREE.Matrix4().multiplyMatrices(segGroup.matrix, dummy.matrix))
      }
    }

    return { balusterMatrices: bMats, pillarMatrices: pMats, finialMatrices: fMats }
  }, [segments])

  useLayoutEffect(() => {
    if (balusterRef.current) {
      balusterMatrices.forEach((m, i) => balusterRef.current!.setMatrixAt(i, m))
      balusterRef.current.instanceMatrix.needsUpdate = true
    }
    if (pillarRef.current) {
      pillarMatrices.forEach((m, i) => pillarRef.current!.setMatrixAt(i, m))
      pillarRef.current.instanceMatrix.needsUpdate = true
    }
    if (finialRef.current) {
      finialMatrices.forEach((m, i) => finialRef.current!.setMatrixAt(i, m))
      finialRef.current.instanceMatrix.needsUpdate = true
    }
  }, [balusterMatrices, pillarMatrices, finialMatrices])

  return (
    <group>
      {/* Top & bottom rails per segment (lightweight boxes, no shadow casting) */}
      {segments.map((seg, idx) => (
        <group key={idx} position={seg.position} rotation={[0, seg.rotY ?? 0, 0]}>
          <mesh position={[0, 0.14, 0]} material={MAT_TEAK_MID}>
            <boxGeometry args={[seg.length, 0.24, 0.24]} />
          </mesh>
          <mesh position={[0, 1.02, 0]} material={MAT_TEAK_LIGHT}>
            <boxGeometry args={[seg.length, 0.16, 0.28]} />
          </mesh>
        </group>
      ))}
      <instancedMesh
        ref={balusterRef}
        args={[GEO_BALUSTER, MAT_TEAK_BALUSTER, balusterMatrices.length]}
        dispose={null}
      />
      <instancedMesh
        ref={pillarRef}
        args={[GEO_PILLAR_POST, MAT_TEAK_DARK, pillarMatrices.length]}
        dispose={null}
      />
      <instancedMesh
        ref={finialRef}
        args={[GEO_PILLAR_FINIAL, MAT_BRASS_FINIAL, finialMatrices.length]}
        dispose={null}
      />
    </group>
  )
}

function StoneCourtyardStairs3D({
  position,
  rotY = 0,
}: {
  position: [number, number, number]
  rotY?: number
}) {
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {[0, 1, 2, 3].map((step) => (
        <mesh
          key={step}
          position={[0, -0.05 - step * 0.14, 0.32 + step * 0.42]}
          geometry={GEO_STAIR_STEP}
          material={step % 2 === 0 ? MAT_STAIR_A : MAT_STAIR_B}
        />
      ))}
      {[-1.85, 1.85].map((sx, idx) => (
        <mesh key={idx} position={[sx, -0.2, 0.95]} geometry={GEO_STAIR_CHEEK} material={MAT_STAIR_CHEEK} />
      ))}
    </group>
  )
}

// ============================================================================
// Authentic 3D Javanese Pendopo Joglo Pavilion (Right Side of Courtyard)
// ============================================================================

const GEO_PENDOPO_PILLAR_BASE = new THREE.CylinderGeometry(0.24, 0.3, 0.32, 8)
const GEO_PENDOPO_PILLAR_INNER = new THREE.CylinderGeometry(0.16, 0.2, 3.2, 8)
const GEO_PENDOPO_PILLAR_OUTER = new THREE.CylinderGeometry(0.16, 0.2, 2.6, 8)
const GEO_BENCH_LEG = new THREE.BoxGeometry(0.16, 0.36, 0.16)
const MAT_PENDOPO_STONE = new THREE.MeshStandardMaterial({ color: '#a69882', roughness: 0.82 })
const MAT_PENDOPO_FLOOR = new THREE.MeshStandardMaterial({ color: '#c99765', roughness: 0.58 })
const MAT_PENDOPO_BASE = new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.82 })
const MAT_BENCH_LEG = new THREE.MeshStandardMaterial({ color: '#5c2f14', roughness: 0.62 })
const MAT_JOGLO_ROOF_A = new THREE.MeshStandardMaterial({ color: '#b85a2b', roughness: 0.72 })
const MAT_JOGLO_ROOF_B = new THREE.MeshStandardMaterial({ color: '#c46230', roughness: 0.68 })

function PendopoJogloPavilion3D({
  position,
  rotY = 0,
}: {
  position: [number, number, number]
  rotY?: number
}) {
  const pillars: [number, number][] = [
    [-2.8, -2.8],
    [2.8, -2.8],
    [-2.8, 2.8],
    [2.8, 2.8],
    [-1.2, -1.2],
    [1.2, -1.2],
    [-1.2, 1.2],
    [1.2, 1.2],
  ]

  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.25, 0]} material={MAT_PENDOPO_STONE}>
        <boxGeometry args={[7.4, 0.5, 7.4]} />
      </mesh>
      <mesh position={[0, 0.54, 0]} material={MAT_PENDOPO_FLOOR}>
        <boxGeometry args={[6.9, 0.12, 6.9]} />
      </mesh>

      <mesh position={[0.4, 0.95, 0]} material={MAT_TEAK_MID}>
        <boxGeometry args={[2.6, 0.16, 1.5]} />
      </mesh>
      {[
        [-0.7, 0.72, -0.55],
        [1.5, 0.72, -0.55],
        [-0.7, 0.72, 0.55],
        [1.5, 0.72, 0.55],
      ].map(([lx, ly, lz], idx) => (
        <mesh key={idx} position={[lx, ly, lz]} geometry={GEO_BENCH_LEG} material={MAT_BENCH_LEG} />
      ))}

      {pillars.map(([px, pz], idx) => {
        const isInner = Math.abs(px) < 2
        return (
          <group key={idx} position={[px, 0.6, pz]}>
            <mesh position={[0, 0.16, 0]} geometry={GEO_PENDOPO_PILLAR_BASE} material={MAT_PENDOPO_BASE} />
            <mesh
              position={[0, isInner ? 1.85 : 1.55, 0]}
              geometry={isInner ? GEO_PENDOPO_PILLAR_INNER : GEO_PENDOPO_PILLAR_OUTER}
              material={MAT_TEAK_DARK}
            />
          </group>
        )
      })}

      <mesh position={[0, 4.15, 0]} rotation={[0, Math.PI / 4, 0]} material={MAT_JOGLO_ROOF_A}>
        <coneGeometry args={[6.2, 2.2, 4]} />
      </mesh>
      <mesh position={[0, 5.85, 0]} rotation={[0, Math.PI / 4, 0]} material={MAT_JOGLO_ROOF_B}>
        <coneGeometry args={[3.1, 2.35, 4]} />
      </mesh>
      <mesh position={[0, 7.15, 0]} material={MAT_GOLD_TRIM}>
        <coneGeometry args={[0.22, 0.55, 6]} />
      </mesh>
    </group>
  )
}

// ============================================================================
// Carved Javanese Stone Candi Shrine + Palm Grove + Kamboja Basin & Trees
// ============================================================================

function CandiShrine3D({
  position,
  scale = 1,
}: {
  position: [number, number, number]
  scale?: number
}) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.25, 0]} geometry={GEO_CANDI_L1} material={MAT_CANDI_DARK} />
      <mesh position={[0, 0.85, 0]} geometry={GEO_CANDI_L2} material={MAT_CANDI_LIGHT} />
      <mesh position={[0, 1.48, 0]} geometry={GEO_CANDI_L3} material={MAT_CANDI_DARK} />
      <mesh position={[0, 2.02, 0]} geometry={GEO_CANDI_L4} material={MAT_CANDI_LIGHT} />
      <mesh position={[0, 2.52, 0]} geometry={GEO_CANDI_L5} material={MAT_CANDI_DARK} />
      <mesh position={[0, 3.0, 0]} geometry={GEO_CANDI_TOP} material={MAT_CANDI_LIGHT} />
    </group>
  )
}

interface PalmSpec {
  position: [number, number, number]
  scale: number
  rotY: number
}

function JatengPalmGrove3D({
  palms,
  animate = true,
}: {
  palms: PalmSpec[]
  animate?: boolean
}) {
  const crownRefs = useRef<(THREE.Group | null)[]>([])

  useFrame(({ clock }) => {
    if (!animate) return
    const t = clock.elapsedTime * 1.1
    for (let i = 0; i < palms.length; i += 1) {
      const crown = crownRefs.current[i]
      if (crown) {
        crown.rotation.z = Math.sin(t + palms[i].rotY) * 0.04
      }
    }
  })

  return (
    <group>
      {palms.map((palm, pIdx) => (
        <group key={pIdx} position={palm.position} rotation={[0, palm.rotY, 0]} scale={palm.scale}>
          {GEO_PALM_SEGMENTS.map((geo, seg) => (
            <mesh
              key={seg}
              position={[seg * 0.14, 0.5 + seg * 0.92, 0]}
              rotation={[0, 0, -0.07 * seg]}
              geometry={geo}
              material={MAT_PALM_TRUNK}
            />
          ))}
          <group
            ref={(el) => {
              crownRefs.current[pIdx] = el
            }}
            position={[0.62, 4.95, 0]}
          >
            {[0, 1, 2, 3, 4, 5, 6].map((idx) => {
              const ang = (idx / 7) * Math.PI * 2
              return (
                <group key={idx} rotation={[0, ang, 0]}>
                  <mesh
                    position={[1.15, -0.15, 0]}
                    rotation={[0, 0, -0.35]}
                    scale={[1.6, 0.12, 0.48]}
                    geometry={GEO_PALM_FROND}
                    material={idx % 2 === 0 ? MAT_PALM_FROND_A : MAT_PALM_FROND_B}
                  />
                </group>
              )
            })}
          </group>
        </group>
      ))}
    </group>
  )
}

function KambojaFlowerBasin3D({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.25, 0]} geometry={GEO_BASIN_BOWL} material={MAT_BASIN_BOWL} />
      <mesh position={[0, 0.5, 0]} geometry={GEO_BASIN_WATER} material={MAT_BASIN_WATER} />
      {[
        [-0.2, 0.55, 0.12],
        [0.18, 0.55, -0.14],
        [0.04, 0.55, 0.22],
        [-0.14, 0.55, -0.18],
        [0.24, 0.55, 0.08],
      ].map(([fx, fy, fz], idx) => (
        <mesh key={idx} position={[fx, fy, fz]} geometry={GEO_FLOWER_SMALL} material={MAT_FLOWER} />
      ))}
    </group>
  )
}

function KambojaTree3D({
  position,
  scale = 1,
  rotY = 0,
}: {
  position: [number, number, number]
  scale?: number
  rotY?: number
}) {
  return (
    <group position={position} rotation={[0, rotY, 0]} scale={scale}>
      <mesh position={[0, 0.9, 0]} geometry={GEO_KAMBOJA_TRUNK} material={MAT_KAMBOJA_TRUNK} />
      {[
        [-0.55, 1.9, 0.2],
        [0.55, 2.0, -0.18],
        [0.0, 2.25, 0.12],
      ].map(([bx, by, bz], idx) => (
        <group key={idx} position={[bx, by, bz]}>
          <mesh scale={[1.3, 0.78, 1.2]} geometry={GEO_KAMBOJA_CANOPY} material={MAT_KAMBOJA_LEAF} />
          {[
            [0.28, 0.3, 0.2],
            [-0.24, 0.28, 0.24],
            [0.06, 0.34, -0.22],
          ].map(([fx, fy, fz], fIdx) => (
            <mesh key={fIdx} position={[fx, fy, fz]} geometry={GEO_FLOWER_SMALL} material={MAT_FLOWER} />
          ))}
        </group>
      ))}
    </group>
  )
}

function GununganWayang3D({ position }: { position: [number, number, number] }) {
  const gununganTex = useMemo(() => getGununganWayangTexture(), [])
  return (
    <group position={position}>
      <mesh position={[0, 0.18, 0]} material={MAT_TEAK_DARK}>
        <boxGeometry args={[2.2, 0.36, 0.68]} />
      </mesh>
      <mesh position={[0, 0.39, 0]} material={MAT_GOLD_TRIM}>
        <boxGeometry args={[1.95, 0.08, 0.56]} />
      </mesh>
      <mesh position={[0, 1.95, 0]}>
        <planeGeometry args={[2.55, 3.2]} />
        <meshStandardMaterial
          map={gununganTex}
          transparent
          alphaTest={0.2}
          side={THREE.DoubleSide}
          roughness={0.32}
          metalness={0.36}
        />
      </mesh>
    </group>
  )
}

function FloatingFireflies3D() {
  const instRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const seeds = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => {
        const ang = (i / 16) * Math.PI * 2
        const r = 13.0 + (i % 4) * 1.6
        return {
          x: Math.cos(ang) * r,
          z: Math.sin(ang) * r,
          y: 1.2 + (i % 5) * 0.65,
          phase: i * 1.37,
        }
      }),
    [],
  )

  useFrame(({ clock }) => {
    const inst = instRef.current
    if (!inst) return
    const t = clock.elapsedTime
    for (let i = 0; i < seeds.length; i += 1) {
      const s = seeds[i]
      const pulse = 0.65 + Math.sin(t * 3.0 + s.phase) * 0.35
      dummy.position.set(
        s.x + Math.cos(t * 0.65 + s.phase) * 0.25,
        s.y + Math.sin(t * 1.3 + s.phase) * 0.32,
        s.z,
      )
      dummy.scale.setScalar(pulse)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    inst.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh
      ref={instRef}
      args={[GEO_FIREFLY, MAT_FIREFLY, seeds.length]}
      frustumCulled={false}
      dispose={null}
    />
  )
}

const JATENG_PALMS: PalmSpec[] = [
  { position: [-22.0, -0.75, -18.0], scale: 1.45, rotY: 0.4 },
  { position: [21.5, -0.75, -16.5], scale: 1.35, rotY: -0.8 },
  { position: [-24.0, -0.75, 8.5], scale: 1.25, rotY: 1.6 },
  { position: [24.5, -0.75, -6.0], scale: 1.3, rotY: -2.1 },
]

// ============================================================================
// Main Jawa Tengah & Keraton Jogja 3D Environment
// ============================================================================

export const JatengKeratonResort3D = memo(function JatengKeratonResort3D({
  deckHalf = 15.5,
}: {
  deckHalf?: number
}) {
  const skyTex = useMemo(() => getJatengSkyTexture(), [])
  const valleyTex = useMemo(() => getJatengValleyTexture(), [])
  const teakDeckTex = useMemo(() => getSunlitTeakDeckTexture(), [])
  const stonePlazaTex = useMemo(() => getStonePlazaTexture(), [])
  const batterySaver = useGameStore((s) => s.batterySaver)
  const graphicsQuality = useGameStore((s) => s.graphicsQuality)
  const isLightMode = batterySaver || graphicsQuality === 'low'
  const railEdge = deckHalf - 0.35

  const balustradeSegments = useMemo<BalustradeSegmentSpec[]>(
    () => [
      { position: [-7.6, -0.19, -railEdge], length: 15.0 },
      { position: [7.6, -0.19, -railEdge], length: 15.0 },
      { position: [-9.5, -0.19, railEdge], length: 11.4 },
      { position: [9.5, -0.19, railEdge], length: 11.4 },
      { position: [-railEdge, -0.19, -9.5], length: 11.4, rotY: Math.PI / 2 },
      { position: [-railEdge, -0.19, 9.5], length: 11.4, rotY: Math.PI / 2 },
      { position: [railEdge, -0.19, -9.5], length: 11.4, rotY: Math.PI / 2 },
      { position: [railEdge, -0.19, 9.5], length: 11.4, rotY: Math.PI / 2 },
    ],
    [railEdge],
  )

  return (
    <group position={[0, -1.07, 0]}>
      {/* Golden-hour Central Java Sky Dome */}
      <mesh position={[0, 14, 0]}>
        <sphereGeometry args={[165, 24, 14]} />
        <meshBasicMaterial map={skyTex} side={THREE.BackSide} fog={false} />
      </mesh>

      {/* Lush Sunlit Emerald Valley & Curved Rice Paddies */}
      <mesh position={[0, -0.78, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[280, 280]} />
        <meshStandardMaterial map={valleyTex} roughness={0.88} metalness={0.02} />
      </mesh>

      {/* Sculpted 3D Sawah Terasering Hills rising gently behind left & back */}
      <RiceTerraceHill3D position={[-25, -0.82, -24]} scale={1.25} rotY={0.4} showRims={!isLightMode} />
      <RiceTerraceHill3D position={[23, -0.82, -28]} scale={1.15} rotY={-0.35} showRims={!isLightMode} />
      <RiceTerraceHill3D position={[-32, -0.82, -2]} scale={1.05} rotY={0.9} showRims={!isLightMode} />

      {/* Misty Golden-Hour Volcanic Mountain Panorama (Merapi / Slamet / Menoreh) */}
      <OrganicVolcano3D
        position={[16, -0.9, -68]}
        baseRadius={34}
        height={24.5}
        seed={2.4}
        hasCrater
        withMist
        animate={!isLightMode}
      />
      <OrganicVolcano3D position={[-28, -0.9, -62]} baseRadius={30} height={17.5} seed={1.1} animate={false} />
      <OrganicVolcano3D position={[-62, -0.9, -30]} baseRadius={28} height={14.5} seed={4.2} animate={false} />
      <OrganicVolcano3D position={[62, -0.9, -28]} baseRadius={26} height={15.0} seed={5.6} animate={false} />

      {/* Lower Carved Sandstone Courtyard Plaza */}
      <mesh position={[0, -0.7, 0]}>
        <boxGeometry args={[40, 0.2, 40]} />
        <meshStandardMaterial map={stonePlazaTex} roughness={0.84} />
      </mesh>

      {/* Elevated Warm Sunlit Teakwood Pendopo Courtyard Deck */}
      <mesh position={[0, -0.44, 0]}>
        <boxGeometry args={[32.2, 0.34, 32.2]} />
        <meshStandardMaterial color="#8f6338" roughness={0.72} />
      </mesh>
      <mesh position={[0, -0.27, 0]}>
        <boxGeometry args={[31.26, 0.1, 31.26]} />
        <meshStandardMaterial color="#d97706" metalness={0.55} roughness={0.35} />
      </mesh>
      <mesh position={[0, -0.25, 0]} receiveShadow>
        <boxGeometry args={[31, 0.14, 31]} />
        <meshStandardMaterial map={teakDeckTex} color="#e6bf8a" roughness={0.52} metalness={0.04} />
      </mesh>

      {/* Instanced Carved Javanese Teakwood Balustrade Railings */}
      <InstancedTeakBalustrades3D segments={balustradeSegments} />

      {/* Carved Stone Stairways descending from the terrace */}
      <StoneCourtyardStairs3D position={[0, -0.19, deckHalf + 0.1]} rotY={0} />
      <StoneCourtyardStairs3D position={[-deckHalf - 0.1, -0.19, 0]} rotY={-Math.PI / 2} />
      <StoneCourtyardStairs3D position={[deckHalf + 0.1, -0.19, 0]} rotY={Math.PI / 2} />

      {/* Authentic 3D Javanese Pendopo Joglo Pavilion on the right courtyard */}
      <PendopoJogloPavilion3D position={[deckHalf + 5.8, -0.6, -1.5]} rotY={-0.12} />

      {/* Ornate Golden Gunungan Wayang centered at the back balustrade */}
      <GununganWayang3D position={[0, -0.19, -railEdge + 0.25]} />

      {/* Carved Stone Candi Shrines flanking the courtyard */}
      <CandiShrine3D position={[-12.5, -0.6, -deckHalf - 2.6]} scale={1.15} />
      <CandiShrine3D position={[11.8, -0.6, -deckHalf - 2.6]} scale={1.15} />
      <CandiShrine3D position={[-deckHalf - 2.8, -0.6, -11.0]} scale={1.0} />
      <CandiShrine3D position={[-deckHalf - 2.8, -0.6, 12.2]} scale={1.05} />

      {/* Stone Flower Basins with floating Kamboja blossoms */}
      <KambojaFlowerBasin3D position={[-13.8, -0.19, -4.4]} />
      <KambojaFlowerBasin3D position={[13.8, -0.19, -4.4]} />
      <KambojaFlowerBasin3D position={[-13.8, -0.19, 4.4]} />
      <KambojaFlowerBasin3D position={[13.8, -0.19, 4.4]} />

      {/* Blossoming Kamboja Trees & Tropical Palm Grove */}
      <KambojaTree3D position={[-17.6, -0.6, -5.2]} scale={1.15} rotY={0.5} />
      <KambojaTree3D position={[5.8, -0.6, -deckHalf - 2.4]} scale={1.0} rotY={-0.4} />
      <KambojaTree3D position={[18.2, -0.6, 11.2]} scale={1.05} rotY={1.1} />

      <JatengPalmGrove3D palms={JATENG_PALMS} animate={!isLightMode} />

      {/* Gently drifting golden fireflies (1 InstancedMesh; disabled in Battery Saver / Low) */}
      {!isLightMode && <FloatingFireflies3D />}
    </group>
  )
})
