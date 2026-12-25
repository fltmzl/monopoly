import { memo, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { getSunlitTeakDeckTexture } from './boardTextures'

// ============================================================================
// Procedural High-Res Textures for Jawa Tengah Golden-Hour Panorama
// ============================================================================

let cachedJatengSkyTex: THREE.CanvasTexture | null = null
function getJatengSkyTexture(): THREE.CanvasTexture {
  if (cachedJatengSkyTex) return cachedJatengSkyTex
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  const ctx = c.getContext('2d')!

  // Golden-hour Borobudur / Merapi twilight-sunrise sky gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 512)
  grad.addColorStop(0.0, '#1e2952') // Deep Javanese twilight indigo zenith
  grad.addColorStop(0.24, '#3b3c6e') // Soft mountain violet
  grad.addColorStop(0.45, '#8c5368') // Warm dusk rose
  grad.addColorStop(0.62, '#d9825b') // Terracotta sunset apricot
  grad.addColorStop(0.76, '#f6be7c') // Golden Borobudur mist
  grad.addColorStop(0.88, '#fde6b0') // Radiant warm horizon
  grad.addColorStop(1.0, '#d6a46d') // Lower mist blend
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 1024, 512)

  // Glowing golden sun behind Merapi
  const sunX = 512
  const sunY = 345
  const sunHalo = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 210)
  sunHalo.addColorStop(0, 'rgba(255, 252, 232, 0.98)')
  sunHalo.addColorStop(0.18, 'rgba(254, 232, 165, 0.82)')
  sunHalo.addColorStop(0.5, 'rgba(251, 178, 98, 0.32)')
  sunHalo.addColorStop(1, 'rgba(251, 178, 98, 0)')
  ctx.fillStyle = sunHalo
  ctx.fillRect(0, 0, 1024, 512)

  // Soft sunlit Javanese cloud wisps
  const drawCloud = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
    const cg = ctx.createRadialGradient(cx, cy, rx * 0.1, cx, cy, rx)
    cg.addColorStop(0, `rgba(255, 238, 205, ${alpha})`)
    cg.addColorStop(0.55, `rgba(248, 186, 134, ${alpha * 0.55})`)
    cg.addColorStop(1, 'rgba(248, 186, 134, 0)')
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
    [180, 235, 130, 28, 0.36],
    [340, 265, 155, 32, 0.42],
    [680, 245, 165, 34, 0.4],
    [850, 270, 130, 26, 0.32],
    [510, 205, 190, 30, 0.28],
    [110, 295, 120, 24, 0.3],
    [920, 220, 110, 24, 0.25],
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

  // Lush Central Java emerald valley base
  const baseGrad = ctx.createRadialGradient(512, 512, 90, 512, 512, 540)
  baseGrad.addColorStop(0, '#2d5a34')
  baseGrad.addColorStop(0.55, '#254c2e')
  baseGrad.addColorStop(0.85, '#3b5936')
  baseGrad.addColorStop(1, '#7c6f52') // Soft warm horizon mist blend
  ctx.fillStyle = baseGrad
  ctx.fillRect(0, 0, 1024, 1024)

  // Curved organic terraced rice paddies (Sawah Terasering)
  const terraceColors = [
    'rgba(74, 148, 68, 0.38)',
    'rgba(101, 163, 62, 0.32)',
    'rgba(154, 185, 76, 0.26)',
    'rgba(52, 118, 58, 0.35)',
    'rgba(180, 168, 72, 0.22)',
  ]
  for (let ring = 0; ring < 26; ring += 1) {
    const r = 115 + ring * 18
    ctx.strokeStyle = terraceColors[ring % terraceColors.length]
    ctx.lineWidth = 11
    ctx.beginPath()
    for (let a = 0; a <= 64; a += 1) {
      const ang = (a / 64) * Math.PI * 2
      const wobble =
        Math.sin(ang * 3 + ring * 0.55) * 16 +
        Math.cos(ang * 5 - ring * 0.35) * 9
      const x = 512 + Math.cos(ang) * (r + wobble)
      const y = 512 + Math.sin(ang) * (r + wobble)
      if (a === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.closePath()
    ctx.stroke()

    // Subtle sunlit mud-bund rim (pematang sawah)
    ctx.strokeStyle = 'rgba(217, 179, 112, 0.16)'
    ctx.lineWidth = 2
    ctx.stroke()
  }

  // Winding golden-reflected Kali Progo / Serayu river ribbon
  ctx.save()
  ctx.strokeStyle = 'rgba(130, 192, 198, 0.42)'
  ctx.lineWidth = 22
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(40, 210)
  ctx.bezierCurveTo(260, 160, 320, 340, 520, 290)
  ctx.bezierCurveTo(720, 240, 820, 410, 990, 330)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(253, 230, 170, 0.32)'
  ctx.lineWidth = 8
  ctx.stroke()
  ctx.restore()

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  cachedValleyTex = tex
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

  // Ornate leaf-shaped Gunungan / Kayon silhouette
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

  // Outer golden flame border
  drawKayonPath(0)
  const outerGrad = ctx.createLinearGradient(0, 30, 0, 590)
  outerGrad.addColorStop(0, '#fde047')
  outerGrad.addColorStop(0.5, '#d97706')
  outerGrad.addColorStop(1, '#92400e')
  ctx.fillStyle = outerGrad
  ctx.fill()

  // Deep royal sogan-maroon inner body
  drawKayonPath(18)
  const innerGrad = ctx.createLinearGradient(0, 50, 0, 570)
  innerGrad.addColorStop(0, '#5c1a0e')
  innerGrad.addColorStop(0.55, '#3b140b')
  innerGrad.addColorStop(1, '#260d07')
  ctx.fillStyle = innerGrad
  ctx.fill()

  // Intricate gold filigree inner trim
  drawKayonPath(28)
  ctx.strokeStyle = '#facc15'
  ctx.lineWidth = 4
  ctx.stroke()

  // Golden Keraton Joglo Gate at bottom of Gunungan
  ctx.fillStyle = '#f59e0b'
  ctx.fillRect(174, 470, 164, 96)
  ctx.fillStyle = '#451a03'
  ctx.fillRect(228, 496, 56, 70)
  ctx.strokeStyle = '#fde047'
  ctx.lineWidth = 4
  ctx.strokeRect(174, 470, 164, 96)

  // Stepped Candi roof above gate
  ctx.fillStyle = '#fbbf24'
  ctx.beginPath()
  ctx.moveTo(154, 470)
  ctx.lineTo(256, 412)
  ctx.lineTo(358, 470)
  ctx.closePath()
  ctx.fill()

  // Kalpataru / Pohon Hayat (Tree of Life) ornate golden trunk & symmetrical branches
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

      // Golden lotus/leaf medallion tips
      ctx.fillStyle = '#facc15'
      ctx.beginPath()
      ctx.arc(256 + dir * span, by - 8, 12 - idx * 1.2, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#b45309'
      ctx.beginPath()
      ctx.arc(256 + dir * span, by - 8, 5, 0, Math.PI * 2)
      ctx.fill()
    }
  })

  // Radiant golden star / Surya Majapahit at the top of the tree
  ctx.fillStyle = '#fef08a'
  ctx.beginPath()
  ctx.arc(256, 108, 18, 0, Math.PI * 2)
  ctx.fill()

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  cachedGununganTex = tex
  return tex
}

// ============================================================================
// Sculpted Organic Volcanic Mountain (Merapi / Slamet / Menoreh)
// ============================================================================

function createOrganicMountainGeometry(
  baseRadius: number,
  height: number,
  seed: number,
  hasCrater = false,
): THREE.BufferGeometry {
  const radialSegs = 40
  const heightSegs = 16
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []

  const cFoot = new THREE.Color('#2d5e36') // Lush emerald tropical foothill
  const cMid = new THREE.Color('#32543d')  // Deep mossy highland forest
  const cUpper = new THREE.Color('#4d5368') // Misty volcanic andesite slope
  const cPeak = new THREE.Color('#7a6e7c')  // Warm twilight-lit summit
  const tmpColor = new THREE.Color()

  for (let iy = 0; iy <= heightSegs; iy += 1) {
    const t = iy / heightSegs // 0 at base -> 1 at peak
    // Concave realistic stratovolcano curve (like Gunung Merapi & Gunung Slamet!)
    const profile = Math.pow(1 - t, 1.22)
    const y = t * height - (hasCrater && t > 0.94 ? (t - 0.94) * height * 2.2 : 0)

    for (let ix = 0; ix <= radialSegs; ix += 1) {
      const ang = (ix / radialSegs) * Math.PI * 2
      // Organic mountain ridges & valleys (smooth, zero faceted flat cones!)
      const ridge =
        Math.sin(ang * 3 + seed) * 0.14 +
        Math.sin(ang * 5 - seed * 1.7 + t * 2.2) * 0.08 +
        Math.cos(ang * 8 + seed * 0.8 - t * 3.0) * 0.045
      const r = Math.max(
        hasCrater ? baseRadius * 0.065 : 0.15,
        baseRadius * profile * (1 + ridge * (1 - t * 0.55)),
      )
      const x = Math.cos(ang) * r
      const z = Math.sin(ang) * r
      positions.push(x, y, z)

      // Altitude-based lush vegetation -> misty volcanic peak vertex colors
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
    mistRef.current.position.y = height * 0.96 + Math.sin(t * 0.5 + seed) * 0.45
    mistRef.current.rotation.y = t * 0.08
  })

  return (
    <group position={position}>
      <mesh geometry={geo} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.92} metalness={0.02} />
      </mesh>
      {withMist && (
        <group ref={mistRef} position={[0, height * 0.96, 0]}>
          {[
            [0, 0, 0, 2.2, 0.9, 0.28],
            [1.6, 0.7, 0.5, 2.8, 1.0, 0.22],
            [-1.3, 1.3, -0.4, 3.2, 1.1, 0.16],
          ].map(([mx, my, mz, rx, ry, op], idx) => (
            <mesh key={idx} position={[mx, my, mz]} scale={[rx, ry, rx * 0.75]}>
              <sphereGeometry args={[1, 14, 10]} />
              <meshBasicMaterial color="#fde6c4" transparent opacity={op} depthWrite={false} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  )
}

// ============================================================================
// Lush Organic Javanese Trees (Beringin Kembar & Kamboja Keraton)
// ============================================================================

function BeringinKeratonTree3D({
  position,
  scale = 1,
  swayPhase = 0,
}: {
  position: [number, number, number]
  scale?: number
  swayPhase?: number
}) {
  const canopyRef = useRef<THREE.Group>(null)

  useFrame(({ clock }) => {
    if (!canopyRef.current) return
    const t = clock.elapsedTime + swayPhase
    canopyRef.current.rotation.z = Math.sin(t * 0.9) * 0.028
    canopyRef.current.rotation.x = Math.cos(t * 0.75) * 0.02
  })

  return (
    <group position={position} scale={scale}>
      {/* Flared banyan roots & gnarled trunk */}
      <mesh position={[0, 0.35, 0]} castShadow>
        <cylinderGeometry args={[0.38, 0.62, 0.8, 10]} />
        <meshStandardMaterial color="#5c3a21" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.3, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.4, 1.4, 10]} />
        <meshStandardMaterial color="#6b4423" roughness={0.88} />
      </mesh>
      {/* Hanging aerial banyan roots */}
      {[-0.65, -0.35, 0.4, 0.72].map((rx, idx) => (
        <mesh key={idx} position={[rx, 1.25, idx % 2 === 0 ? 0.42 : -0.38]}>
          <cylinderGeometry args={[0.025, 0.018, 1.75, 6]} />
          <meshStandardMaterial color="#5c3a21" roughness={0.9} />
        </mesh>
      ))}
      {/* Multi-layered lush organic banyan canopy */}
      <group ref={canopyRef} position={[0, 2.35, 0]}>
        {[
          [0, 0.45, 0, 1.35, '#1b5e20'],
          [-0.95, 0.1, 0.35, 1.0, '#2e7d32'],
          [0.95, 0.15, -0.25, 1.05, '#256c29'],
          [0.15, 0.15, 0.9, 0.95, '#388e3c'],
          [-0.2, 0.2, -0.85, 0.98, '#1e6924'],
          [0.55, 0.65, 0.45, 0.82, '#43a047'],
          [-0.55, 0.6, -0.35, 0.78, '#2e7d32'],
        ].map(([cx, cy, cz, r, col], idx) => (
          <mesh key={idx} position={[cx as number, cy as number, cz as number]} scale={[1.15, 0.78, 1.1]} castShadow>
            <dodecahedronGeometry args={[r as number, 1]} />
            <meshStandardMaterial color={col as string} roughness={0.78} />
          </mesh>
        ))}
      </group>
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
      {/* Sculpted curved stone planter */}
      <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.56, 0.44, 0.44, 14]} />
        <meshStandardMaterial color="#78716c" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.46, 0]}>
        <cylinderGeometry args={[0.6, 0.56, 0.08, 14]} />
        <meshStandardMaterial color="#d97706" metalness={0.45} roughness={0.45} />
      </mesh>
      {/* Forked Kamboja branches */}
      <mesh position={[0, 0.85, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.14, 0.85, 8]} />
        <meshStandardMaterial color="#6b5b4d" roughness={0.85} />
      </mesh>
      <mesh position={[-0.26, 1.38, 0.1]} rotation={[0.1, 0, 0.48]} castShadow>
        <cylinderGeometry args={[0.055, 0.085, 0.7, 8]} />
        <meshStandardMaterial color="#7c6b5c" roughness={0.85} />
      </mesh>
      <mesh position={[0.28, 1.4, -0.12]} rotation={[-0.12, 0, -0.5]} castShadow>
        <cylinderGeometry args={[0.055, 0.085, 0.72, 8]} />
        <meshStandardMaterial color="#7c6b5c" roughness={0.85} />
      </mesh>
      {/* Lush leaf clusters + warm cream-yellow Frangipani blossoms */}
      {[
        [-0.45, 1.72, 0.16],
        [0.48, 1.76, -0.18],
        [0.05, 1.88, 0.22],
      ].map(([bx, by, bz], idx) => (
        <group key={idx} position={[bx, by, bz]}>
          <mesh scale={[1.25, 0.75, 1.15]} castShadow>
            <dodecahedronGeometry args={[0.42, 1]} />
            <meshStandardMaterial color="#2e7d32" roughness={0.72} />
          </mesh>
          {[
            [0.2, 0.24, 0.15],
            [-0.18, 0.22, 0.18],
            [0.05, 0.28, -0.16],
          ].map(([fx, fy, fz], fIdx) => (
            <mesh key={fIdx} position={[fx, fy, fz]}>
              <sphereGeometry args={[0.085, 8, 6]} />
              <meshStandardMaterial color="#fef9c3" emissive="#facc15" emissiveIntensity={0.25} roughness={0.4} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

// ============================================================================
// Smooth Sculpted Borobudur Bell Stupa & Ornate Gunungan Wayang
// ============================================================================

let cachedStupaBellGeo: THREE.LatheGeometry | null = null
function getStupaBellGeo(): THREE.LatheGeometry {
  if (cachedStupaBellGeo) return cachedStupaBellGeo
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.54, 0.0),
    new THREE.Vector2(0.56, 0.12),
    new THREE.Vector2(0.48, 0.22),
    new THREE.Vector2(0.46, 0.44),
    new THREE.Vector2(0.39, 0.64),
    new THREE.Vector2(0.25, 0.8),
    new THREE.Vector2(0.14, 0.9),
    new THREE.Vector2(0.16, 0.98),
    new THREE.Vector2(0.09, 1.05),
    new THREE.Vector2(0.055, 1.38),
    new THREE.Vector2(0.015, 1.56),
    new THREE.Vector2(0.0, 1.62),
  ]
  cachedStupaBellGeo = new THREE.LatheGeometry(pts, 24)
  return cachedStupaBellGeo
}

function BorobudurStupaOrnament3D({ position }: { position: [number, number, number] }) {
  const bellGeo = useMemo(() => getStupaBellGeo(), [])
  return (
    <group position={position}>
      {/* Stepped octagonal carved volcanic-stone lotus pedestal */}
      <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.92, 1.04, 0.28, 8]} />
        <meshStandardMaterial color="#57534e" roughness={0.86} />
      </mesh>
      <mesh position={[0, 0.36, 0]} castShadow>
        <cylinderGeometry args={[0.74, 0.84, 0.18, 12]} />
        <meshStandardMaterial color="#78716c" roughness={0.84} />
      </mesh>
      {/* Golden lotus collar */}
      <mesh position={[0, 0.47, 0]}>
        <torusGeometry args={[0.56, 0.045, 8, 20]} />
        <meshStandardMaterial color="#d97706" metalness={0.65} roughness={0.3} />
      </mesh>
      {/* Smooth sculpted LatheGeometry Borobudur bell dome */}
      <mesh position={[0, 0.48, 0]} geometry={bellGeo} castShadow>
        <meshStandardMaterial color="#64748b" roughness={0.8} />
      </mesh>
      {/* Glowing warm golden light inside perforated stupa */}
      <mesh position={[0, 0.92, 0]}>
        <cylinderGeometry args={[0.45, 0.48, 0.16, 16]} />
        <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={0.45} transparent opacity={0.32} />
      </mesh>
    </group>
  )
}

function GununganWayang3D({ position }: { position: [number, number, number] }) {
  const gununganTex = useMemo(() => getGununganWayangTexture(), [])
  return (
    <group position={position}>
      {/* Carved teak & gold royal pedestal */}
      <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.1, 0.32, 0.64]} />
        <meshStandardMaterial color="#451a03" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.35, 0]}>
        <boxGeometry args={[1.85, 0.08, 0.52]} />
        <meshStandardMaterial color="#f59e0b" metalness={0.75} roughness={0.25} />
      </mesh>
      {/* Ornate painted Wayang Purwa Gunungan panel (front & back double-sided) */}
      <mesh position={[0, 1.85, 0]} castShadow>
        <planeGeometry args={[2.45, 3.05]} />
        <meshStandardMaterial
          map={gununganTex}
          transparent
          alphaTest={0.2}
          side={THREE.DoubleSide}
          roughness={0.35}
          metalness={0.38}
        />
      </mesh>
    </group>
  )
}

function FloatingFireflies3D() {
  const groupRef = useRef<THREE.Group>(null)
  const seeds = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => {
        const ang = (i / 18) * Math.PI * 2
        const r = 12.2 + (i % 4) * 1.4
        return {
          x: Math.cos(ang) * r,
          z: Math.sin(ang) * r,
          y: 0.9 + (i % 5) * 0.65,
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
      child.position.y = s.y + Math.sin(t * 1.4 + s.phase) * 0.35
      child.position.x = s.x + Math.cos(t * 0.7 + s.phase) * 0.28
      const pulse = 0.65 + Math.sin(t * 3.2 + s.phase) * 0.35
      child.scale.setScalar(pulse)
    })
  })

  return (
    <group ref={groupRef}>
      {seeds.map((s, idx) => (
        <mesh key={idx} position={[s.x, s.y, s.z]}>
          <sphereGeometry args={[0.08, 8, 6]} />
          <meshBasicMaterial color="#fef08a" />
        </mesh>
      ))}
    </group>
  )
}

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
  const pillarCoord = deckHalf - 1.15

  return (
    <group>
      {/* Golden-hour Borobudur / Merapi Sky Dome */}
      <mesh position={[0, 14, 0]}>
        <sphereGeometry args={[155, 32, 20]} />
        <meshBasicMaterial map={skyTex} side={THREE.BackSide} fog={false} />
      </mesh>

      {/* Lush Emerald Sawah Terasering & Shimmering River Valley */}
      <mesh position={[0, -0.38, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[260, 260]} />
        <meshStandardMaterial map={valleyTex} roughness={0.88} metalness={0.04} />
      </mesh>

      {/* Sculpted Organic Javanese Volcanic Mountain Panorama (Merapi, Slamet, Sindoro-Sumbing, Menoreh) */}
      <OrganicVolcano3D position={[-24, -0.5, -52]} baseRadius={26} height={19.5} seed={1.2} hasCrater withMist />
      <OrganicVolcano3D position={[28, -0.5, -56]} baseRadius={30} height={22.0} seed={2.9} hasCrater withMist />
      <OrganicVolcano3D position={[58, -0.5, -24]} baseRadius={24} height={15.0} seed={4.4} />
      <OrganicVolcano3D position={[-56, -0.5, -22]} baseRadius={25} height={14.5} seed={5.8} />
      <OrganicVolcano3D position={[0, -0.5, -68]} baseRadius={34} height={13.5} seed={7.1} />
      <OrganicVolcano3D position={[-42, -0.5, 42]} baseRadius={22} height={11.0} seed={8.6} />
      <OrganicVolcano3D position={[44, -0.5, 44]} baseRadius={24} height={12.0} seed={9.9} />

      {/* Lush Pohon Beringin Kembar Keraton framing the outer valley */}
      <BeringinKeratonTree3D position={[-20.5, -0.35, -18.5]} scale={1.55} swayPhase={0.4} />
      <BeringinKeratonTree3D position={[20.5, -0.35, -18.5]} scale={1.65} swayPhase={1.8} />
      <BeringinKeratonTree3D position={[-22.0, -0.35, 11.5]} scale={1.35} swayPhase={3.1} />
      <BeringinKeratonTree3D position={[22.0, -0.35, 12.0]} scale={1.4} swayPhase={4.6} />
      <BeringinKeratonTree3D position={[0, -0.35, -24.5]} scale={1.75} swayPhase={2.4} />

      {/* Elevated Royal Pendopo Joglo Sunlit Teak Deck + Carved Sandstone Steps */}
      <mesh position={[0, -0.34, 0]} receiveShadow>
        <boxGeometry args={[32.2, 0.14, 32.2]} />
        <meshStandardMaterial color="#a8a29e" roughness={0.72} />
      </mesh>
      <mesh position={[0, -0.26, 0]} receiveShadow>
        <boxGeometry args={[31, 0.14, 31]} />
        <meshStandardMaterial map={teakDeckTex} color="#c99768" roughness={0.54} metalness={0.06} />
      </mesh>
      {/* Subtle gilded brass border trim */}
      <mesh position={[0, -0.2, 0]}>
        <boxGeometry args={[31.18, 0.04, 31.18]} />
        <meshStandardMaterial color="#d97706" metalness={0.68} roughness={0.28} />
      </mesh>

      {/* 4 Royal Soko Guru Pendopo Columns with Carved Umpak Bases & Glowing Keraton Lanterns */}
      {(
        [
          [-pillarCoord, 0, -pillarCoord],
          [pillarCoord, 0, -pillarCoord],
          [-pillarCoord, 0, pillarCoord],
          [pillarCoord, 0, pillarCoord],
        ] as [number, number, number][]
      ).map(([px, , pz], pIdx) => (
        <group key={`soko-${pIdx}`} position={[px, -0.19, pz]}>
          {/* Carved stone & gold umpak pedestal */}
          <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.48, 0.62, 0.5, 8]} />
            <meshStandardMaterial color="#44403c" roughness={0.78} />
          </mesh>
          <mesh position={[0, 0.54, 0]}>
            <cylinderGeometry args={[0.46, 0.5, 0.12, 8]} />
            <meshStandardMaterial color="#f59e0b" metalness={0.78} roughness={0.22} />
          </mesh>
          {/* Turned polished teak Soko Guru column */}
          <mesh position={[0, 2.35, 0]} castShadow>
            <cylinderGeometry args={[0.28, 0.33, 3.5, 12]} />
            <meshStandardMaterial color="#5c2d14" roughness={0.48} />
          </mesh>
          {/* Ornate tiered golden capital */}
          <mesh position={[0, 4.05, 0]}>
            <cylinderGeometry args={[0.48, 0.34, 0.28, 8]} />
            <meshStandardMaterial color="#eab308" metalness={0.78} roughness={0.22} />
          </mesh>
          {/* Hanging Keraton glass-and-brass lantern */}
          <group position={[px > 0 ? -0.58 : 0.58, 3.25, pz > 0 ? -0.58 : 0.58]}>
            <mesh position={[0, 0.28, 0]}>
              <cylinderGeometry args={[0.03, 0.03, 0.52, 8]} />
              <meshStandardMaterial color="#b45309" metalness={0.82} roughness={0.25} />
            </mesh>
            <mesh>
              <cylinderGeometry args={[0.24, 0.19, 0.48, 8]} />
              <meshStandardMaterial
                color="#fef9c3"
                emissive="#f59e0b"
                emissiveIntensity={1.25}
                roughness={0.18}
              />
            </mesh>
            <mesh position={[0, 0.28, 0]}>
              <coneGeometry args={[0.32, 0.2, 8]} />
              <meshStandardMaterial color="#78350f" metalness={0.72} roughness={0.28} />
            </mesh>
          </group>
        </group>
      ))}

      {/* Ornate Painted Gunungan Wayang + Smooth LatheGeometry Borobudur Stupas framing the back terrace */}
      <GununganWayang3D position={[0, -0.19, -deckHalf + 1.05]} />
      <BorobudurStupaOrnament3D position={[-6.8, -0.19, -deckHalf + 1.35]} />
      <BorobudurStupaOrnament3D position={[6.8, -0.19, -deckHalf + 1.35]} />

      {/* Potted Kamboja (Frangipani) Keraton trees near deck corners */}
      <KambojaTree3D position={[-13.4, -0.19, -11.4]} scale={1.1} rotY={0.5} />
      <KambojaTree3D position={[13.4, -0.19, -11.4]} scale={1.1} rotY={-0.6} />
      <KambojaTree3D position={[-13.4, -0.19, 11.4]} scale={1.0} rotY={1.4} />
      <KambojaTree3D position={[13.4, -0.19, 11.4]} scale={1.0} rotY={-1.3} />

      {/* Gently drifting golden fireflies (Kunang-Kunang) */}
      <FloatingFireflies3D />
    </group>
  )
})
