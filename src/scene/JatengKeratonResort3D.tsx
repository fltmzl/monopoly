import { memo, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useGameStore } from '../store/gameStore'
import { getSunlitTeakDeckTexture } from './boardTextures'

// ============================================================================
// Procedural High-Res Textures for Golden-Hour Jawa Tengah Panorama
// ============================================================================

let cachedJatengSkyTex: THREE.CanvasTexture | null = null
function getJatengSkyTexture(): THREE.CanvasTexture {
  if (cachedJatengSkyTex) return cachedJatengSkyTex
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  const ctx = c.getContext('2d')!

  // Bright, warm golden-hour sunrise over Central Java (matches Merapi / Borobudur morning glow!)
  const grad = ctx.createLinearGradient(0, 0, 0, 512)
  grad.addColorStop(0.0, '#78a2be') // Soft golden-morning sky blue
  grad.addColorStop(0.24, '#b5c8c4') // Pale sunlit turquoise-cream
  grad.addColorStop(0.46, '#e8d7ae') // Warm sunlit mist
  grad.addColorStop(0.68, '#fae2a6') // Golden glow
  grad.addColorStop(0.84, '#fde8b2') // Radiant horizon light
  grad.addColorStop(1.0, '#d8c58c') // Lower valley mist blend
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 1024, 512)

  // Warm radiant golden sun on upper-left horizon
  const sunX = 390
  const sunY = 310
  const sunHalo = ctx.createRadialGradient(sunX, sunY, 16, sunX, sunY, 270)
  sunHalo.addColorStop(0, 'rgba(255, 254, 240, 1)')
  sunHalo.addColorStop(0.2, 'rgba(255, 242, 188, 0.88)')
  sunHalo.addColorStop(0.55, 'rgba(253, 214, 134, 0.35)')
  sunHalo.addColorStop(1, 'rgba(253, 214, 134, 0)')
  ctx.fillStyle = sunHalo
  ctx.fillRect(0, 0, 1024, 512)

  // Soft sunlit golden clouds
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
    [160, 210, 145, 32, 0.48],
    [320, 240, 175, 36, 0.55],
    [560, 225, 190, 34, 0.45],
    [760, 215, 165, 36, 0.5],
    [910, 250, 130, 28, 0.4],
    [470, 175, 210, 30, 0.36],
  ]
  for (const [cx, cy, rx, ry, a] of clouds) {
    drawCloud(cx, cy, rx, ry, a)
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  cachedJatengSkyTex = tex
  return tex
}

let cachedValleyTex: THREE.CanvasTexture | null = null
function getJatengValleyTexture(): THREE.CanvasTexture {
  if (cachedValleyTex) return cachedValleyTex
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 1024
  const ctx = c.getContext('2d')!

  // Bright lush sunlit Central Java emerald valley
  const baseGrad = ctx.createRadialGradient(512, 512, 95, 512, 512, 540)
  baseGrad.addColorStop(0, '#4f8536')
  baseGrad.addColorStop(0.45, '#5d963e')
  baseGrad.addColorStop(0.78, '#6fa048')
  baseGrad.addColorStop(1, '#c8c488') // Golden horizon mist blend
  ctx.fillStyle = baseGrad
  ctx.fillRect(0, 0, 1024, 1024)

  // Organic curved Sawah Terasering (terraced rice paddies)
  const terraceColors = [
    'rgba(126, 178, 66, 0.55)',
    'rgba(95, 152, 52, 0.5)',
    'rgba(154, 196, 82, 0.48)',
    'rgba(74, 130, 46, 0.48)',
    'rgba(176, 204, 94, 0.42)',
  ]
  for (let ring = 0; ring < 28; ring += 1) {
    const r = 110 + ring * 16.5
    ctx.strokeStyle = terraceColors[ring % terraceColors.length]
    ctx.lineWidth = 12
    ctx.beginPath()
    for (let a = 0; a <= 72; a += 1) {
      const ang = (a / 72) * Math.PI * 2
      const wobble =
        Math.sin(ang * 3 + ring * 0.48) * 18 +
        Math.cos(ang * 5 - ring * 0.3) * 10
      const x = 512 + Math.cos(ang) * (r + wobble)
      const y = 512 + Math.sin(ang) * (r + wobble)
      if (a === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.closePath()
    ctx.stroke()

    // Warm sunlit pematang sawah bund lines
    ctx.strokeStyle = 'rgba(235, 210, 145, 0.28)'
    ctx.lineWidth = 2.2
    ctx.stroke()
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  cachedValleyTex = tex
  return tex
}

let cachedStonePlazaTex: THREE.CanvasTexture | null = null
function getStonePlazaTexture(): THREE.CanvasTexture {
  if (cachedStonePlazaTex) return cachedStonePlazaTex
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')!

  ctx.fillStyle = '#b4a58d'
  ctx.fillRect(0, 0, 512, 512)

  // Warm Javanese carved sandstone flagstones with subtle moss joints
  const tileSize = 64
  for (let y = 0; y < 512; y += tileSize) {
    const offset = (y / tileSize) % 2 === 0 ? 0 : tileSize / 2
    for (let x = -tileSize; x < 512 + tileSize; x += tileSize) {
      const shade = ((x * 13 + y * 29) % 24) - 12
      ctx.fillStyle = `rgb(${182 + shade}, ${166 + shade}, ${140 + shade})`
      ctx.fillRect(x + offset + 2, y + 2, tileSize - 4, tileSize - 4)
      ctx.strokeStyle = 'rgba(72, 86, 54, 0.38)'
      ctx.lineWidth = 2
      ctx.strokeRect(x + offset + 2, y + 2, tileSize - 4, tileSize - 4)
    }
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(5, 5)
  tex.anisotropy = 4
  cachedStonePlazaTex = tex
  return tex
}

let cachedGununganTex: THREE.CanvasTexture | null = null
function getGununganWayangTexture(): THREE.CanvasTexture {
  if (cachedGununganTex) return cachedGununganTex
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 640
  const ctx = c.getContext('2d')!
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

  // Radiant golden carved Gunungan (matches artwork!)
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
  tex.anisotropy = 4
  cachedGununganTex = tex
  return tex
}

// ============================================================================
// Sunlit Misty Javanese Volcano (Smooth Merapi / Slamet Silhouette)
// ============================================================================

function createOrganicMountainGeometry(
  baseRadius: number,
  height: number,
  seed: number,
  hasCrater = false,
): THREE.BufferGeometry {
  const radialSegs = 44
  const heightSegs = 18
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []

  // Soft sunlit pastel atmospheric colors matching golden-hour Central Java artwork!
  const cFoot = new THREE.Color('#6a9752') // Sunlit lush green foothill
  const cMid = new THREE.Color('#77966d') // Misty sage-olive mid-slope
  const cUpper = new THREE.Color('#97a495') // Soft sunlit mountain haze
  const cPeak = new THREE.Color('#cbbd9e') // Warm golden-lit volcanic summit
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
}: {
  position: [number, number, number]
  baseRadius: number
  height: number
  seed: number
  hasCrater?: boolean
  withMist?: boolean
}) {
  const geo = useMemo(
    () => createOrganicMountainGeometry(baseRadius, height, seed, hasCrater),
    [baseRadius, height, seed, hasCrater],
  )
  const mistRef = useRef<THREE.Group>(null)

  useFrame(({ clock }) => {
    if (!mistRef.current) return
    const t = clock.elapsedTime
    mistRef.current.position.y = height * 0.94 + Math.sin(t * 0.45 + seed) * 0.35
    mistRef.current.rotation.y = t * 0.06
  })

  return (
    <group position={position}>
      <mesh geometry={geo} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.95} metalness={0.0} />
      </mesh>
      {withMist && (
        <group ref={mistRef} position={[0, height * 0.94, 0]}>
          {[
            [0, 0, 0, 2.8, 0.9, 0.24],
            [2.0, 0.6, 0.5, 3.4, 1.0, 0.18],
            [-1.6, 1.1, -0.4, 3.6, 1.1, 0.14],
          ].map(([mx, my, mz, rx, ry, op], idx) => (
            <mesh key={idx} position={[mx, my, mz]} scale={[rx, ry, rx * 0.75]}>
              <sphereGeometry args={[1, 14, 10]} />
              <meshBasicMaterial color="#fff3d1" transparent opacity={op} depthWrite={false} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  )
}

// ============================================================================
// 3D Sculpted Sawah Terasering (Layered Curved Green Rice Terrace Hills)
// ============================================================================

function RiceTerraceHill3D({
  position,
  scale = 1,
  rotY = 0,
}: {
  position: [number, number, number]
  scale?: number
  rotY?: number
}) {
  const tiers = [
    { r: 10.5, h: 0.75, y: 0.0, col: '#5c9438' },
    { r: 8.8, h: 0.75, y: 0.7, col: '#6fa842' },
    { r: 7.2, h: 0.75, y: 1.4, col: '#82ba4c' },
    { r: 5.6, h: 0.75, y: 2.1, col: '#6aa23e' },
    { r: 4.0, h: 0.7, y: 2.8, col: '#8ec455' },
  ]
  return (
    <group position={position} rotation={[0, rotY, 0]} scale={[scale * 1.35, scale, scale * 0.85]}>
      {tiers.map((tier, idx) => (
        <group key={idx} position={[0, tier.y, 0]}>
          <mesh receiveShadow>
            <cylinderGeometry args={[tier.r * 0.95, tier.r, tier.h, 24]} />
            <meshStandardMaterial color={tier.col} roughness={0.86} />
          </mesh>
          {/* Warm sunlit mud-bund rim */}
          <mesh position={[0, tier.h * 0.46, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[tier.r * 0.95, 0.08, 6, 28]} />
            <meshStandardMaterial color="#b9a468" roughness={0.9} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

// ============================================================================
// Carved Javanese Teakwood Balustrade & Stone Courtyard Stairs
// ============================================================================

function TeakBalustradeSegment3D({
  position,
  length,
  rotY = 0,
}: {
  position: [number, number, number]
  length: number
  rotY?: number
}) {
  const balusterCount = Math.max(2, Math.floor(length / 0.85))
  const balusters = useMemo(() => {
    const arr: number[] = []
    for (let i = 1; i < balusterCount; i += 1) {
      arr.push(-length / 2 + (i / balusterCount) * length)
    }
    return arr
  }, [balusterCount, length])

  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {/* Bottom carved plinth rail */}
      <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, 0.24, 0.24]} />
        <meshStandardMaterial color="#7c4420" roughness={0.62} />
      </mesh>
      {/* Top rounded handrail */}
      <mesh position={[0, 1.02, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, 0.16, 0.28]} />
        <meshStandardMaterial color="#8f5126" roughness={0.52} />
      </mesh>
      {/* End pillars with golden ball finials */}
      {[-length / 2, length / 2].map((px, idx) => (
        <group key={idx} position={[px, 0, 0]}>
          <mesh position={[0, 0.62, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.36, 1.24, 0.36]} />
            <meshStandardMaterial color="#6e3a1a" roughness={0.58} />
          </mesh>
          <mesh position={[0, 1.32, 0]} castShadow>
            <sphereGeometry args={[0.16, 10, 8]} />
            <meshStandardMaterial color="#b46a2c" roughness={0.42} metalness={0.25} />
          </mesh>
        </group>
      ))}
      {/* Turned teak balusters */}
      {balusters.map((bx, idx) => (
        <mesh key={idx} position={[bx, 0.58, 0]} castShadow>
          <cylinderGeometry args={[0.075, 0.09, 0.78, 8]} />
          <meshStandardMaterial color="#8a4c23" roughness={0.58} />
        </mesh>
      ))}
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
          castShadow
          receiveShadow
        >
          <boxGeometry args={[3.4, 0.16, 0.48]} />
          <meshStandardMaterial color={step % 2 === 0 ? '#b7a992' : '#a89a84'} roughness={0.82} />
        </mesh>
      ))}
      {/* Carved stone side cheek walls */}
      {[-1.85, 1.85].map((sx, idx) => (
        <mesh key={idx} position={[sx, -0.2, 0.95]} castShadow receiveShadow>
          <boxGeometry args={[0.34, 0.68, 1.9]} />
          <meshStandardMaterial color="#968975" roughness={0.85} />
        </mesh>
      ))}
    </group>
  )
}

// ============================================================================
// Authentic 3D Javanese Pendopo Joglo Pavilion (Right Side of Courtyard)
// ============================================================================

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
      {/* Raised stone & teak pendopo floor */}
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
        <boxGeometry args={[7.4, 0.5, 7.4]} />
        <meshStandardMaterial color="#a69882" roughness={0.82} />
      </mesh>
      <mesh position={[0, 0.54, 0]} receiveShadow>
        <boxGeometry args={[6.9, 0.12, 6.9]} />
        <meshStandardMaterial color="#c99765" roughness={0.58} />
      </mesh>

      {/* Low Javanese wooden bale-bale bench inside */}
      <mesh position={[0.4, 0.95, 0]} castShadow>
        <boxGeometry args={[2.6, 0.16, 1.5]} />
        <meshStandardMaterial color="#7c4420" roughness={0.55} />
      </mesh>
      {[
        [-0.7, 0.72, -0.55],
        [1.5, 0.72, -0.55],
        [-0.7, 0.72, 0.55],
        [1.5, 0.72, 0.55],
      ].map(([lx, ly, lz], idx) => (
        <mesh key={idx} position={[lx, ly, lz]}>
          <boxGeometry args={[0.16, 0.36, 0.16]} />
          <meshStandardMaterial color="#5c2f14" roughness={0.62} />
        </mesh>
      ))}

      {/* Carved teak Soko Guru & outer columns */}
      {pillars.map(([px, pz], idx) => {
        const isInner = Math.abs(px) < 2
        return (
          <group key={idx} position={[px, 0.6, pz]}>
            <mesh position={[0, 0.16, 0]}>
              <cylinderGeometry args={[0.24, 0.3, 0.32, 8]} />
              <meshStandardMaterial color="#57534e" roughness={0.82} />
            </mesh>
            <mesh position={[0, isInner ? 1.85 : 1.55, 0]} castShadow>
              <cylinderGeometry args={[0.16, 0.2, isInner ? 3.2 : 2.6, 10]} />
              <meshStandardMaterial color="#6e3a1a" roughness={0.52} />
            </mesh>
          </group>
        )
      })}

      {/* Lower wide terracotta Joglo roof (Penanggap) */}
      <mesh position={[0, 4.15, 0]} rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
        <coneGeometry args={[6.2, 2.2, 4]} />
        <meshStandardMaterial color="#b85a2b" roughness={0.72} />
      </mesh>
      {/* Upper steep Joglo crown roof (Brunjung) */}
      <mesh position={[0, 5.85, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[3.1, 2.35, 4]} />
        <meshStandardMaterial color="#c46230" roughness={0.68} />
      </mesh>
      {/* Golden ridge finial (Mustaka) */}
      <mesh position={[0, 7.15, 0]}>
        <coneGeometry args={[0.22, 0.55, 8]} />
        <meshStandardMaterial color="#eab308" metalness={0.7} roughness={0.28} />
      </mesh>
    </group>
  )
}

// ============================================================================
// Carved Javanese Stone Candi Shrine + Palm Tree + Kamboja Flower Basin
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
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.1, 0.5, 2.1]} />
        <meshStandardMaterial color="#5c5752" roughness={0.88} />
      </mesh>
      <mesh position={[0, 0.85, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.65, 0.72, 1.65]} />
        <meshStandardMaterial color="#69635d" roughness={0.86} />
      </mesh>
      <mesh position={[0, 1.48, 0]} castShadow>
        <boxGeometry args={[1.28, 0.56, 1.28]} />
        <meshStandardMaterial color="#59544e" roughness={0.88} />
      </mesh>
      <mesh position={[0, 2.02, 0]} castShadow>
        <boxGeometry args={[0.92, 0.52, 0.92]} />
        <meshStandardMaterial color="#6b655f" roughness={0.86} />
      </mesh>
      <mesh position={[0, 2.52, 0]} castShadow>
        <boxGeometry args={[0.58, 0.48, 0.58]} />
        <meshStandardMaterial color="#57524c" roughness={0.88} />
      </mesh>
      <mesh position={[0, 3.0, 0]} castShadow>
        <coneGeometry args={[0.32, 0.62, 4]} />
        <meshStandardMaterial color="#736c65" roughness={0.85} />
      </mesh>
    </group>
  )
}

function JatengPalmTree3D({
  position,
  scale = 1,
  rotY = 0,
}: {
  position: [number, number, number]
  scale?: number
  rotY?: number
}) {
  const crownRef = useRef<THREE.Group>(null)

  useFrame(({ clock }) => {
    if (!crownRef.current) return
    crownRef.current.rotation.z = Math.sin(clock.elapsedTime * 1.1 + rotY) * 0.04
  })

  return (
    <group position={position} rotation={[0, rotY, 0]} scale={scale}>
      {[0, 1, 2, 3, 4].map((seg) => (
        <mesh
          key={seg}
          position={[seg * 0.14, 0.5 + seg * 0.92, 0]}
          rotation={[0, 0, -0.07 * seg]}
          castShadow
        >
          <cylinderGeometry args={[0.2 - seg * 0.02, 0.24 - seg * 0.02, 1.0, 8]} />
          <meshStandardMaterial color="#7c5636" roughness={0.88} />
        </mesh>
      ))}
      <group ref={crownRef} position={[0.62, 4.95, 0]}>
        {[0, 1, 2, 3, 4, 5, 6].map((idx) => {
          const ang = (idx / 7) * Math.PI * 2
          return (
            <group key={idx} rotation={[0, ang, 0]}>
              <mesh position={[1.15, -0.15, 0]} rotation={[0, 0, -0.35]} scale={[1.6, 0.12, 0.48]} castShadow>
                <sphereGeometry args={[0.8, 10, 6]} />
                <meshStandardMaterial color={idx % 2 === 0 ? '#3f8a36' : '#4fa13f'} roughness={0.76} />
              </mesh>
            </group>
          )
        })}
      </group>
    </group>
  )
}

function KambojaFlowerBasin3D({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Carved stone lotus bowl */}
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.65, 0.42, 0.5, 14]} />
        <meshStandardMaterial color="#8c6844" roughness={0.72} />
      </mesh>
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.56, 0.56, 0.06, 14]} />
        <meshStandardMaterial color="#3b8268" roughness={0.25} metalness={0.15} />
      </mesh>
      {/* Floating white & yellow frangipani flowers */}
      {[
        [-0.2, 0.55, 0.12],
        [0.18, 0.55, -0.14],
        [0.04, 0.55, 0.22],
        [-0.14, 0.55, -0.18],
        [0.24, 0.55, 0.08],
      ].map(([fx, fy, fz], idx) => (
        <mesh key={idx} position={[fx, fy, fz]}>
          <sphereGeometry args={[0.1, 8, 6]} />
          <meshStandardMaterial color="#fef9c3" emissive="#fde047" emissiveIntensity={0.25} roughness={0.4} />
        </mesh>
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
      <mesh position={[0, 0.9, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.22, 1.8, 8]} />
        <meshStandardMaterial color="#6e5642" roughness={0.86} />
      </mesh>
      {[
        [-0.55, 1.9, 0.2],
        [0.55, 2.0, -0.18],
        [0.0, 2.25, 0.12],
      ].map(([bx, by, bz], idx) => (
        <group key={idx} position={[bx, by, bz]}>
          <mesh scale={[1.3, 0.78, 1.2]} castShadow>
            <dodecahedronGeometry args={[0.62, 1]} />
            <meshStandardMaterial color="#3c8236" roughness={0.75} />
          </mesh>
          {[
            [0.28, 0.3, 0.2],
            [-0.24, 0.28, 0.24],
            [0.06, 0.34, -0.22],
          ].map(([fx, fy, fz], fIdx) => (
            <mesh key={fIdx} position={[fx, fy, fz]}>
              <sphereGeometry args={[0.11, 8, 6]} />
              <meshStandardMaterial color="#fefce8" emissive="#facc15" emissiveIntensity={0.25} roughness={0.4} />
            </mesh>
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
      <mesh position={[0, 0.18, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.2, 0.36, 0.68]} />
        <meshStandardMaterial color="#6e3a1a" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.39, 0]}>
        <boxGeometry args={[1.95, 0.08, 0.56]} />
        <meshStandardMaterial color="#eab308" metalness={0.72} roughness={0.25} />
      </mesh>
      <mesh position={[0, 1.95, 0]} castShadow>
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
  const groupRef = useRef<THREE.Group>(null)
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
    const g = groupRef.current
    if (!g) return
    const t = clock.elapsedTime
    g.children.forEach((child, idx) => {
      const s = seeds[idx]
      if (!s) return
      child.position.y = s.y + Math.sin(t * 1.3 + s.phase) * 0.32
      child.position.x = s.x + Math.cos(t * 0.65 + s.phase) * 0.25
      const pulse = 0.65 + Math.sin(t * 3.0 + s.phase) * 0.35
      child.scale.setScalar(pulse)
    })
  })

  return (
    <group ref={groupRef}>
      {seeds.map((s, idx) => (
        <mesh key={idx} position={[s.x, s.y, s.z]}>
          <sphereGeometry args={[0.075, 8, 6]} />
          <meshBasicMaterial color="#fef08a" />
        </mesh>
      ))}
    </group>
  )
}

// ============================================================================
// Main Jawa Tengah & Keraton Jogja 3D Environment (Matches Golden-Hour Artwork!)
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
  const railEdge = deckHalf - 0.35

  return (
    <group position={[0, -1.07, 0]}>
      {/* Golden-hour Central Java Sky Dome */}
      <mesh position={[0, 14, 0]}>
        <sphereGeometry args={[165, 32, 20]} />
        <meshBasicMaterial map={skyTex} side={THREE.BackSide} fog={false} />
      </mesh>

      {/* Lush Sunlit Emerald Valley & Curved Rice Paddies */}
      <mesh position={[0, -0.78, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[280, 280]} />
        <meshStandardMaterial map={valleyTex} roughness={0.88} metalness={0.02} />
      </mesh>

      {/* Sculpted 3D Sawah Terasering Hills rising gently behind left & back */}
      <RiceTerraceHill3D position={[-25, -0.82, -24]} scale={1.25} rotY={0.4} />
      <RiceTerraceHill3D position={[23, -0.82, -28]} scale={1.15} rotY={-0.35} />
      <RiceTerraceHill3D position={[-32, -0.82, -2]} scale={1.05} rotY={0.9} />

      {/* Misty Golden-Hour Volcanic Mountain Panorama (Merapi / Slamet / Menoreh) */}
      <OrganicVolcano3D position={[16, -0.9, -68]} baseRadius={34} height={24.5} seed={2.4} hasCrater withMist />
      <OrganicVolcano3D position={[-28, -0.9, -62]} baseRadius={30} height={17.5} seed={1.1} />
      <OrganicVolcano3D position={[-62, -0.9, -30]} baseRadius={28} height={14.5} seed={4.2} />
      <OrganicVolcano3D position={[62, -0.9, -28]} baseRadius={26} height={15.0} seed={5.6} />

      {/* Lower Carved Sandstone Courtyard Plaza (extends beyond main teak deck) */}
      <mesh position={[0, -0.7, 0]} receiveShadow>
        <boxGeometry args={[40, 0.2, 40]} />
        <meshStandardMaterial map={stonePlazaTex} roughness={0.84} />
      </mesh>

      {/* Elevated Warm Sunlit Teakwood Pendopo Courtyard Deck */}
      <mesh position={[0, -0.44, 0]} receiveShadow>
        <boxGeometry args={[32.2, 0.34, 32.2]} />
        <meshStandardMaterial color="#8f6338" roughness={0.72} />
      </mesh>
      {/* Subtle gilded brass rim framing the teak deck perimeter */}
      <mesh position={[0, -0.27, 0]}>
        <boxGeometry args={[31.26, 0.1, 31.26]} />
        <meshStandardMaterial color="#d97706" metalness={0.55} roughness={0.35} />
      </mesh>
      <mesh position={[0, -0.25, 0]} receiveShadow>
        <boxGeometry args={[31, 0.14, 31]} />
        <meshStandardMaterial map={teakDeckTex} color="#e6bf8a" roughness={0.52} metalness={0.04} />
      </mesh>

      {/* Carved Javanese Teakwood Balustrade Railings framing all 4 edges (with stair openings!) */}
      {/* Back side (full carved railing framing the Gunungan!) */}
      <TeakBalustradeSegment3D position={[-7.6, -0.19, -railEdge]} length={15.0} />
      <TeakBalustradeSegment3D position={[7.6, -0.19, -railEdge]} length={15.0} />
      {/* Front side (with central stair entryway) */}
      <TeakBalustradeSegment3D position={[-9.5, -0.19, railEdge]} length={11.4} />
      <TeakBalustradeSegment3D position={[9.5, -0.19, railEdge]} length={11.4} />
      {/* Left side (with central stair entryway) */}
      <TeakBalustradeSegment3D position={[-railEdge, -0.19, -9.5]} length={11.4} rotY={Math.PI / 2} />
      <TeakBalustradeSegment3D position={[-railEdge, -0.19, 9.5]} length={11.4} rotY={Math.PI / 2} />
      {/* Right side (with stairway to the Pendopo Joglo!) */}
      <TeakBalustradeSegment3D position={[railEdge, -0.19, -9.5]} length={11.4} rotY={Math.PI / 2} />
      <TeakBalustradeSegment3D position={[railEdge, -0.19, 9.5]} length={11.4} rotY={Math.PI / 2} />

      {/* Carved Stone Stairways descending from the terrace */}
      <StoneCourtyardStairs3D position={[0, -0.19, deckHalf + 0.1]} rotY={0} />
      <StoneCourtyardStairs3D position={[-deckHalf - 0.1, -0.19, 0]} rotY={-Math.PI / 2} />
      <StoneCourtyardStairs3D position={[deckHalf + 0.1, -0.19, 0]} rotY={Math.PI / 2} />

      {/* Authentic 3D Javanese Pendopo Joglo Pavilion on the right courtyard */}
      <PendopoJogloPavilion3D position={[deckHalf + 5.8, -0.6, -1.5]} rotY={-0.12} />

      {/* Ornate Golden Gunungan Wayang centered at the back balustrade */}
      <GununganWayang3D position={[0, -0.19, -railEdge + 0.25]} />

      {/* Carved Stone Candi Shrines flanking the courtyard (like Borobudur/Prambanan in the artwork) */}
      <CandiShrine3D position={[-12.5, -0.6, -deckHalf - 2.6]} scale={1.15} />
      <CandiShrine3D position={[11.8, -0.6, -deckHalf - 2.6]} scale={1.15} />
      <CandiShrine3D position={[-deckHalf - 2.8, -0.6, -11.0]} scale={1.0} />
      <CandiShrine3D position={[-deckHalf - 2.8, -0.6, 12.2]} scale={1.05} />

      {/* Stone Flower Basins with floating white/yellow Kamboja blossoms at terrace edges */}
      <KambojaFlowerBasin3D position={[-13.8, -0.19, -4.4]} />
      <KambojaFlowerBasin3D position={[13.8, -0.19, -4.4]} />
      <KambojaFlowerBasin3D position={[-13.8, -0.19, 4.4]} />
      <KambojaFlowerBasin3D position={[13.8, -0.19, 4.4]} />

      {/* Blossoming Kamboja Trees & Tropical Palm Trees framing the valley */}
      <KambojaTree3D position={[-17.6, -0.6, -5.2]} scale={1.15} rotY={0.5} />
      <KambojaTree3D position={[5.8, -0.6, -deckHalf - 2.4]} scale={1.0} rotY={-0.4} />
      <KambojaTree3D position={[18.2, -0.6, 11.2]} scale={1.05} rotY={1.1} />

      <JatengPalmTree3D position={[-22.0, -0.75, -18.0]} scale={1.45} rotY={0.4} />
      <JatengPalmTree3D position={[21.5, -0.75, -16.5]} scale={1.35} rotY={-0.8} />
      <JatengPalmTree3D position={[-24.0, -0.75, 8.5]} scale={1.25} rotY={1.6} />
      <JatengPalmTree3D position={[24.5, -0.75, -6.0]} scale={1.3} rotY={-2.1} />

      {/* Gently drifting golden fireflies (disabled in Battery Saver / Low graphics) */}
      {!batterySaver && graphicsQuality !== 'low' && <FloatingFireflies3D />}
    </group>
  )
})
