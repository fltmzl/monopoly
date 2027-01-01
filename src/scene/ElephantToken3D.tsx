import { useRef, type MutableRefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { TokenMotionState } from './Token3D'

// ============================================================================
// Shared Low-Poly Geometries & Materials (Ultra-Lightweight Baby Elephant!)
// ============================================================================

const GEO_STAND_BASE = new THREE.CylinderGeometry(0.205, 0.225, 0.036, 20)
const GEO_STAND_MEADOW = new THREE.CylinderGeometry(0.195, 0.205, 0.022, 20)
const GEO_STAND_RING = new THREE.TorusGeometry(0.202, 0.011, 8, 24)
const GEO_DAISY_CENTER = new THREE.SphereGeometry(0.013, 6, 6)
const GEO_DAISY_PETAL = new THREE.SphereGeometry(0.011, 6, 5)
const GEO_BELL = new THREE.SphereGeometry(0.028, 10, 8)
const GEO_BELL_RING = new THREE.TorusGeometry(0.027, 0.0045, 6, 14)
const GEO_NECKLACE_BEAD = new THREE.SphereGeometry(0.012, 8, 6)
const GEO_BODY = new THREE.SphereGeometry(0.155, 16, 12)
const GEO_TUMMY = new THREE.SphereGeometry(0.115, 12, 10)
const GEO_HEAD = new THREE.SphereGeometry(0.132, 16, 12)
const GEO_EAR_OUTER = new THREE.SphereGeometry(0.112, 14, 10)
const GEO_EAR_INNER = new THREE.SphereGeometry(0.082, 12, 8)
const GEO_EYE = new THREE.SphereGeometry(0.022, 10, 8)
const GEO_EYE_SHINE = new THREE.SphereGeometry(0.008, 6, 6)
const GEO_CHEEK = new THREE.SphereGeometry(0.024, 8, 6)
const GEO_TUSK = new THREE.ConeGeometry(0.014, 0.052, 8)
const GEO_FOOT = new THREE.CylinderGeometry(0.044, 0.048, 0.072, 18)
const GEO_HIP_CAP = new THREE.SphereGeometry(0.044, 18, 14)
const GEO_PAW_PAD = new THREE.CylinderGeometry(0.042, 0.042, 0.008, 14)
const GEO_TOENAIL = new THREE.SphereGeometry(0.0115, 8, 6)
const GEO_TAIL_CURVED = (() => {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -0.028, -0.036),
    new THREE.Vector3(0, -0.072, -0.048),
    new THREE.Vector3(0, -0.105, -0.042),
  ])
  return new THREE.TubeGeometry(curve, 10, 0.0085, 6, false)
})()
const GEO_TAIL_HAIR = new THREE.SphereGeometry(0.013, 8, 6)
const GEO_SCARF = new THREE.TorusGeometry(0.118, 0.022, 8, 18)

// Colorful Bamboo Propeller (Baling-Baling Bambu Warna-Warni) geometries
const GEO_PROP_BASE = new THREE.CylinderGeometry(0.036, 0.048, 0.02, 12)
const GEO_PROP_STEM = new THREE.CylinderGeometry(0.009, 0.011, 0.068, 8)
const GEO_PROP_HUB = new THREE.SphereGeometry(0.018, 8, 6)
const GEO_PROP_BLADE = new THREE.BoxGeometry(0.095, 0.007, 0.026)

// Authentic tapered drooping-then-curled-up baby elephant trunk (thick at face, tapers smoothly to curled tip!)
const GEO_TRUNK_TAPERED = (() => {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.025, -0.01),
    new THREE.Vector3(0, -0.015, 0.055),
    new THREE.Vector3(0, -0.085, 0.088),
    new THREE.Vector3(0, -0.132, 0.108),
    new THREE.Vector3(0, -0.128, 0.148),
    new THREE.Vector3(0, -0.092, 0.168),
  ])
  const tubularSegs = 18
  const radialSegs = 10
  const frames = curve.computeFrenetFrames(tubularSegs, false)
  const positions: number[] = []
  const indices: number[] = []
  const v = new THREE.Vector3()
  const normal = new THREE.Vector3()
  const binormal = new THREE.Vector3()

  for (let i = 0; i <= tubularSegs; i += 1) {
    const u = i / tubularSegs
    const p = curve.getPointAt(u)
    // Thick at base (0.054), tapers smoothly to cute narrow tip (0.023) with subtle wrinkle ripples
    const baseRadius = THREE.MathUtils.lerp(0.054, 0.023, Math.pow(u, 0.78))
    const wrinkle = u > 0.15 && u < 0.85 ? Math.sin(u * Math.PI * 10) * 0.0022 : 0
    const radius = baseRadius + wrinkle
    normal.copy(frames.normals[i])
    binormal.copy(frames.binormals[i])

    for (let j = 0; j <= radialSegs; j += 1) {
      const theta = (j / radialSegs) * Math.PI * 2
      const sin = Math.sin(theta)
      const cos = -Math.cos(theta)
      v.copy(p)
        .addScaledVector(normal, radius * cos)
        .addScaledVector(binormal, radius * sin)
      positions.push(v.x, v.y, v.z)
    }
  }

  const stride = radialSegs + 1
  for (let i = 0; i < tubularSegs; i += 1) {
    for (let j = 0; j < radialSegs; j += 1) {
      const a = i * stride + j
      const b = a + stride
      const c = a + 1
      const d = b + 1
      indices.push(a, b, c)
      indices.push(c, b, d)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
})()
const GEO_TRUNK_TIP_CAP = new THREE.SphereGeometry(0.023, 10, 8)
const GEO_NOSTRIL = new THREE.SphereGeometry(0.0055, 6, 6)

const MAT_STAND_WOOD = new THREE.MeshStandardMaterial({ color: '#d9a066', roughness: 0.58 })
const MAT_STAND_MEADOW = new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.72 })
const MAT_DAISY_YELLOW = new THREE.MeshStandardMaterial({
  color: '#facc15',
  emissive: '#eab308',
  emissiveIntensity: 0.25,
  roughness: 0.4,
})
const MAT_DAISY_PINK = new THREE.MeshStandardMaterial({ color: '#fbcfe8', roughness: 0.55 })
const MAT_BELL_GOLD = new THREE.MeshStandardMaterial({
  color: '#fde047',
  emissive: '#d97706',
  emissiveIntensity: 0.35,
  metalness: 0.78,
  roughness: 0.2,
})
const MAT_ELEPHANT_SKIN = new THREE.MeshStandardMaterial({
  color: '#9db7cf',
  roughness: 0.62,
  metalness: 0.02,
})
const MAT_ELEPHANT_BELLY = new THREE.MeshStandardMaterial({
  color: '#e2eef7',
  roughness: 0.72,
})
const MAT_EAR_PINK = new THREE.MeshStandardMaterial({
  color: '#fda4af',
  roughness: 0.65,
})
const MAT_EYE_DARK = new THREE.MeshStandardMaterial({
  color: '#0f172a',
  roughness: 0.12,
  metalness: 0.1,
})
const MAT_WHITE = new THREE.MeshBasicMaterial({ color: '#ffffff' })
const MAT_CHEEK_BLUSH = new THREE.MeshStandardMaterial({
  color: '#fb7185',
  emissive: '#f43f5e',
  emissiveIntensity: 0.18,
  roughness: 0.6,
})
const MAT_IVORY = new THREE.MeshStandardMaterial({
  color: '#fefce8',
  roughness: 0.3,
})
const MAT_TAIL_TUFT = new THREE.MeshStandardMaterial({
  color: '#64748b',
  roughness: 0.78,
})
const MAT_PROP_BAMBOO = new THREE.MeshStandardMaterial({
  color: '#eab308',
  roughness: 0.35,
  metalness: 0.15,
})
const MAT_PROP_BLADES = [
  new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 0.15, roughness: 0.3 }),
  new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#eab308', emissiveIntensity: 0.15, roughness: 0.3 }),
  new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.15, roughness: 0.3 }),
  new THREE.MeshStandardMaterial({ color: '#4ade80', emissive: '#16a34a', emissiveIntensity: 0.15, roughness: 0.3 }),
]

function shortestAngleDiff(current: number, target: number): number {
  let diff = (target - current) % (Math.PI * 2)
  if (diff > Math.PI) diff -= Math.PI * 2
  if (diff < -Math.PI) diff += Math.PI * 2
  return diff
}

export function ElephantTokenModel({
  color,
  motionRef,
}: {
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  const rootRef = useRef<THREE.Group>(null)
  const bodyRef = useRef<THREE.Group>(null)
  const headRef = useRef<THREE.Group>(null)
  const earLeftRef = useRef<THREE.Group>(null)
  const earRightRef = useRef<THREE.Group>(null)
  const trunkRef = useRef<THREE.Group>(null)
  const tailRef = useRef<THREE.Group>(null)
  const bellRef = useRef<THREE.Group>(null)
  const propellerRef = useRef<THREE.Group>(null)
  const feetRefs = useRef<(THREE.Group | null)[]>([null, null, null, null])
  const yawRef = useRef(0.35)

  useFrame(({ clock }, delta) => {
    const root = rootRef.current
    const body = bodyRef.current
    if (!root || !body) return

    const m = motionRef?.current
    const dt = Math.min(delta, 0.1)
    const t = clock.elapsedTime
    const seed = m?.slotSeed ?? 0
    const blend = m?.moveBlend ?? 0
    const isTurn = m?.isCurrentTurn ?? false
    const inJail = m?.inJail ?? false
    const bankrupt = m?.bankrupt ?? false

    if (bankrupt) {
      body.position.set(0, 0.15, 0)
      body.rotation.set(0.25, 0, -0.35)
      return
    }

    // Face movement direction smoothly (+Z is elephant front)
    if (m && m.dist > 0.05) {
      const targetYaw = Math.atan2(m.dx, m.dz)
      yawRef.current += shortestAngleDiff(yawRef.current, targetYaw) * (1 - Math.exp(-12 * dt))
    } else {
      yawRef.current += shortestAngleDiff(yawRef.current, 0.35) * (1 - Math.exp(-4 * dt))
    }
    root.rotation.y = yawRef.current

    // Realistic elephant gait: heavy, rhythmic lumbering stomp (ambling left-right weight shift!)
    const stridePhase = t * 7.8 + seed
    const leftLift = Math.max(0, Math.sin(stridePhase))
    const rightLift = Math.max(0, -Math.sin(stridePhase))
    const stompDip = (1 - Math.abs(Math.sin(stridePhase))) * 0.016 * blend
    const stepRise = Math.max(leftLift, rightLift) * 0.034 * blend
    const weightShiftRoll = Math.sin(stridePhase) * 0.13 * blend
    const forwardLean = (0.06 + Math.cos(stridePhase * 2) * 0.035) * blend

    // Cute idle "Bamboo Propeller Mini-Hover" gag every ~6 seconds when standing still!
    const hoverCycle = (t * 0.165 + seed * 0.37) % 1
    const isIdleHovering = !inJail && blend < 0.08 && hoverCycle > 0.72 && hoverCycle < 0.96
    const hoverU = isIdleHovering ? (hoverCycle - 0.72) / 0.24 : 0
    const idleHoverLift = isIdleHovering ? Math.sin(hoverU * Math.PI) * 0.078 : 0
    const idleHoverEnv = isIdleHovering ? Math.sin(hoverU * Math.PI) : 0

    // Calm deep elephant breathing when idle (curious sway + periodic mini propeller liftoff!)
    const idleBreath = Math.sin(t * 1.9 + seed) * 0.007
    const turnEager = !inJail && isTurn ? Math.pow(Math.max(0, Math.sin(t * 2.2 + seed)), 4) * 0.016 : 0

    // Base Y = 0.205 so all 4 feet & cream toenails stand cleanly ON TOP of the grass meadow (y=0.051)!
    body.position.set(
      0,
      0.205 + (idleBreath + turnEager + idleHoverLift) * (1 - blend) + stepRise - stompDip,
      0,
    )
    body.rotation.set(
      forwardLean - idleHoverEnv * 0.08 * (1 - blend),
      Math.sin(t * 0.9 + seed) * 0.08 * (1 - blend),
      weightShiftRoll + Math.sin(t * 1.3 + seed) * 0.035 * (1 - blend) + Math.sin(t * 12) * 0.05 * idleHoverEnv,
    )
    // Subtle weighty compression on foot-plant & gentle stretch when lifted by propeller
    const compress =
      1 +
      Math.sin(t * 1.9 + seed) * 0.02 * (1 - blend) +
      idleHoverEnv * 0.045 -
      stompDip * 2.6
    body.scale.set(1 / Math.sqrt(compress), compress, 1 / Math.sqrt(compress))

    // Realistic periodic ear-fanning + excited Dumbo ear flapping during mini-hover!
    const fanBurst = Math.pow(Math.max(0, Math.sin(t * 0.65 + seed)), 3)
    const hoverEarFlap = Math.sin(t * 18 + seed) * 0.42 * idleHoverEnv
    const idleEarFlap = inJail
      ? Math.sin(t * 1.2 + seed) * 0.04
      : Math.sin(t * (isTurn ? 5.2 : 4.2) + seed) * (0.08 + fanBurst * (isTurn ? 0.3 : 0.2)) + hoverEarFlap
    const walkEarFlap = Math.sin(stridePhase) * 0.24 * blend + blend * 0.18
    const totalEarFlap = idleEarFlap * (1 - blend) + walkEarFlap
    if (earLeftRef.current) earLeftRef.current.rotation.y = -0.22 - totalEarFlap
    if (earRightRef.current) earRightRef.current.rotation.y = 0.22 + totalEarFlap

    // Playful trunk: swings on walk, curls up happily in a trumpet during idle & mini-hover!
    const trumpetCycle = !inJail ? Math.pow(Math.max(0, Math.sin(t * 0.55 + seed * 1.7)), 8) : 0
    if (trunkRef.current) {
      const idleTrunkX =
        -0.06 -
        Math.sin(t * 1.8 + seed) * 0.08 -
        trumpetCycle * (isTurn ? 0.52 : 0.32) -
        idleHoverEnv * 0.42
      const walkTrunkX = -0.14 - Math.cos(stridePhase) * 0.16 - blend * 0.18
      trunkRef.current.rotation.x = THREE.MathUtils.lerp(idleTrunkX, walkTrunkX, blend)
      trunkRef.current.rotation.z =
        Math.sin(t * 1.5 + seed) * 0.1 * (1 - blend) + Math.sin(stridePhase) * 0.14 * blend
    }

    // Curious head tilt & happy look-around when idle
    if (headRef.current) {
      headRef.current.rotation.x =
        -(trumpetCycle * 0.16 + idleHoverEnv * 0.1) * (1 - blend) + Math.cos(stridePhase * 2) * 0.06 * blend
      headRef.current.rotation.y = Math.sin(t * 0.85 + seed) * 0.14 * (1 - blend)
      headRef.current.rotation.z =
        Math.sin(t * 1.3 + seed) * 0.075 * (1 - blend) - weightShiftRoll * 0.45
    }

    // Lazy fly-swatting elephant tail swish (wags fast during mini-hover!)
    if (tailRef.current) {
      const swat = Math.pow(Math.max(0, Math.sin(t * 0.8 + seed)), 4)
      tailRef.current.rotation.z =
        Math.sin(t * (3.8 + idleHoverEnv * 10) + seed) * (0.14 + swat * 0.32 + idleHoverEnv * 0.35 + blend * 0.22)
    }

    // Golden necklace bell jingles gently on steps & during mini-hover!
    if (bellRef.current) {
      bellRef.current.rotation.z =
        Math.sin(stridePhase) * 0.32 * blend +
        Math.sin(t * 14) * 0.24 * idleHoverEnv +
        Math.sin(t * 2.4 + seed) * 0.06
    }

    // Colorful bamboo propeller spins smoothly on idle, revs into full helicopter turbo during hover & walk!
    if (propellerRef.current) {
      const spinSpeed = inJail ? 2.5 : 8 + (isTurn ? 8 : 0) + idleHoverEnv * 28 + blend * 22
      propellerRef.current.rotation.y += dt * spinSpeed
    }

    // 4 chubby feet pivoted cleanly at the hip joint (never pops out or looks cut off!)
    const footPhases = [stridePhase, stridePhase + Math.PI, stridePhase + 0.55, stridePhase + Math.PI + 0.55]
    feetRefs.current.forEach((foot, idx) => {
      if (!foot) return
      const walkS = Math.sin(footPhases[idx])
      const hoverKick = Math.sin(t * 16 + idx * 1.6) * 0.42 * idleHoverEnv * (1 - blend)
      foot.rotation.x = walkS * 0.36 * blend + hoverKick
      foot.position.y = -0.072 + Math.max(0, walkS) * 0.02 * blend
    })
  })

  return (
    <group>
      {/* Cute Pastel Flower Meadow Pedestal (Warm wood rim + lush green grass + mini blooming daisies!) */}
      <mesh position={[0, 0.018, 0]} geometry={GEO_STAND_BASE} material={MAT_STAND_WOOD} castShadow />
      <mesh position={[0, 0.04, 0]} geometry={GEO_STAND_MEADOW} material={MAT_STAND_MEADOW} />
      <mesh position={[0, 0.046, 0]} rotation={[Math.PI / 2, 0, 0]} geometry={GEO_STAND_RING}>
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.32} roughness={0.3} />
      </mesh>
      {/* 4 Tiny Cute Daisies blooming around the meadow edge */}
      {[
        [-0.145, 0.054, 0.09, false],
        [0.148, 0.054, 0.085, true],
        [-0.135, 0.054, -0.105, true],
        [0.138, 0.054, -0.1, false],
      ].map(([fx, fy, fz, isPink], idx) => (
        <group key={idx} position={[fx as number, fy as number, fz as number]}>
          <mesh geometry={GEO_DAISY_CENTER} material={MAT_DAISY_YELLOW} />
          {[0, 1, 2, 3, 4].map((pIdx) => {
            const a = (pIdx / 5) * Math.PI * 2
            return (
              <mesh
                key={pIdx}
                position={[Math.cos(a) * 0.015, -0.002, Math.sin(a) * 0.015]}
                scale={[1, 0.5, 1]}
                geometry={GEO_DAISY_PETAL}
                material={isPink ? MAT_DAISY_PINK : MAT_WHITE}
              />
            )
          })}
        </group>
      ))}

      <group ref={rootRef}>
        <group ref={bodyRef} position={[0, 0.205, 0]}>
          {/* Plump Chubby Body */}
          <mesh scale={[1.05, 0.94, 1.15]} geometry={GEO_BODY} material={MAT_ELEPHANT_SKIN} castShadow />
          {/* Soft Cream Chubby Tummy Patch */}
          <mesh position={[0, -0.025, 0.078]} scale={[0.92, 0.88, 0.65]} geometry={GEO_TUMMY} material={MAT_ELEPHANT_BELLY} />

          {/* Cute Player-Colored Collar Necklace with Dangling Golden Bell & Pearl Beads! */}
          <mesh position={[0, 0.095, 0.055]} rotation={[Math.PI / 2 + 0.35, 0, 0]} geometry={GEO_SCARF}>
            <meshStandardMaterial color={color} roughness={0.34} />
          </mesh>
          {/* Golden beads flanking the bell */}
          <mesh position={[-0.044, 0.064, 0.162]} geometry={GEO_NECKLACE_BEAD} material={MAT_BELL_GOLD} />
          <mesh position={[0.044, 0.064, 0.162]} geometry={GEO_NECKLACE_BEAD} material={MAT_BELL_GOLD} />
          {/* Dangling Shiny Golden Bell Charm */}
          <group ref={bellRef} position={[0, 0.068, 0.172]}>
            <mesh position={[0, -0.022, 0]} geometry={GEO_BELL} material={MAT_BELL_GOLD} />
            <mesh position={[0, -0.022, 0]} rotation={[Math.PI / 2, 0, 0]} geometry={GEO_BELL_RING} material={MAT_BELL_GOLD} />
            <mesh position={[0, -0.036, 0.022]} geometry={GEO_NOSTRIL} material={MAT_EYE_DARK} />
          </group>

          {/* 4 Stubby Chubby Legs pivoted at smooth rounded hip joints */}
          {[
            [-0.078, -0.072, 0.074],
            [0.078, -0.072, 0.074],
            [-0.078, -0.072, -0.074],
            [0.078, -0.072, -0.074],
          ].map(([fx, fy, fz], idx) => (
            <group
              key={idx}
              ref={(el) => {
                feetRefs.current[idx] = el
              }}
              position={[fx, fy, fz]}
            >
              <mesh position={[0, 0, 0]} geometry={GEO_HIP_CAP} material={MAT_ELEPHANT_SKIN} />
              <mesh position={[0, -0.036, 0]} geometry={GEO_FOOT} material={MAT_ELEPHANT_SKIN} castShadow />
              <mesh position={[0, -0.072, 0]} geometry={GEO_PAW_PAD} material={MAT_ELEPHANT_BELLY} />
              <mesh position={[-0.015, -0.064, 0.043]} geometry={GEO_TOENAIL} material={MAT_IVORY} />
              <mesh position={[0.015, -0.064, 0.043]} geometry={GEO_TOENAIL} material={MAT_IVORY} />
            </group>
          ))}

          {/* Realistic Curved Elephant Tail with Soft Hair-Tuft Brush (No triangle cone!) */}
          <group ref={tailRef} position={[0, -0.005, -0.155]}>
            <mesh geometry={GEO_TAIL_CURVED} material={MAT_ELEPHANT_SKIN} />
            <group position={[0, -0.112, -0.041]}>
              <mesh scale={[0.72, 1.55, 0.72]} geometry={GEO_TAIL_HAIR} material={MAT_TAIL_TUFT} />
              <mesh position={[-0.008, -0.006, -0.004]} rotation={[0, 0, 0.25]} scale={[0.55, 1.3, 0.55]} geometry={GEO_TAIL_HAIR} material={MAT_TAIL_TUFT} />
              <mesh position={[0.008, -0.006, -0.004]} rotation={[0, 0, -0.25]} scale={[0.55, 1.3, 0.55]} geometry={GEO_TAIL_HAIR} material={MAT_TAIL_TUFT} />
            </group>
          </group>

          {/* Big Cute Chubby Baby Elephant Head */}
          <group ref={headRef} position={[0, 0.175, 0.09]}>
            <mesh scale={[1.06, 0.98, 1.02]} geometry={GEO_HEAD} material={MAT_ELEPHANT_SKIN} castShadow />

            {/* Colorful Spinning Bamboo Propeller (Baling-Baling Bambu Warna-Warni!) */}
            <group position={[0, 0.128, 0.005]}>
              <mesh position={[0, 0.004, 0]} geometry={GEO_PROP_BASE} material={MAT_PROP_BAMBOO} />
              <mesh position={[0, 0.04, 0]} geometry={GEO_PROP_STEM} material={MAT_PROP_BAMBOO} />
              <group ref={propellerRef} position={[0, 0.074, 0]}>
                <mesh geometry={GEO_PROP_HUB} material={MAT_PROP_BAMBOO} />
                {[0, 1, 2, 3].map((bIdx) => (
                  <group key={bIdx} rotation={[0, (bIdx * Math.PI) / 2, 0]}>
                    <mesh
                      position={[0.052, 0, 0]}
                      rotation={[0.24, 0, 0]}
                      geometry={GEO_PROP_BLADE}
                      material={MAT_PROP_BLADES[bIdx]}
                    />
                  </group>
                ))}
              </group>
            </group>

            {/* Huge Floppy Dumbo Left Ear */}
            <group ref={earLeftRef} position={[-0.125, 0.015, -0.015]}>
              <mesh position={[-0.06, 0, 0]} scale={[1.1, 1.05, 0.24]} geometry={GEO_EAR_OUTER} material={MAT_ELEPHANT_SKIN} castShadow />
              <mesh position={[-0.055, -0.005, 0.02]} scale={[1.0, 0.95, 0.16]} geometry={GEO_EAR_INNER} material={MAT_EAR_PINK} />
            </group>

            {/* Huge Floppy Dumbo Right Ear */}
            <group ref={earRightRef} position={[0.125, 0.015, -0.015]}>
              <mesh position={[0.06, 0, 0]} scale={[1.1, 1.05, 0.24]} geometry={GEO_EAR_OUTER} material={MAT_ELEPHANT_SKIN} castShadow />
              <mesh position={[0.055, -0.005, 0.02]} scale={[1.0, 0.95, 0.16]} geometry={GEO_EAR_INNER} material={MAT_EAR_PINK} />
            </group>

            {/* Big Glossy Kawaii Eyes with Starlight Highlights */}
            {[-0.058, 0.058].map((ex, idx) => (
              <group key={idx} position={[ex, 0.025, 0.115]}>
                <mesh geometry={GEO_EYE} material={MAT_EYE_DARK} />
                <mesh position={[0.007, 0.008, 0.018]} geometry={GEO_EYE_SHINE} material={MAT_WHITE} />
              </group>
            ))}

            {/* Rosy Pink Blushing Cheeks */}
            <mesh position={[-0.088, -0.018, 0.095]} scale={[1.1, 0.7, 0.45]} geometry={GEO_CHEEK} material={MAT_CHEEK_BLUSH} />
            <mesh position={[0.088, -0.018, 0.095]} scale={[1.1, 0.7, 0.45]} geometry={GEO_CHEEK} material={MAT_CHEEK_BLUSH} />

            {/* Two Tiny Cute Baby Ivory Tusks */}
            <mesh position={[-0.046, -0.052, 0.125]} rotation={[1.15, 0, 0.22]} geometry={GEO_TUSK} material={MAT_IVORY} />
            <mesh position={[0.046, -0.052, 0.125]} rotation={[1.15, 0, -0.22]} geometry={GEO_TUSK} material={MAT_IVORY} />

            {/* Authentic Tapered Baby Elephant Trunk (hangs down then curls up with tiny nostrils!) */}
            <group ref={trunkRef} position={[0, -0.02, 0.1]}>
              <mesh geometry={GEO_TRUNK_TAPERED} material={MAT_ELEPHANT_SKIN} castShadow />
              <mesh position={[0, -0.092, 0.168]} geometry={GEO_TRUNK_TIP_CAP} material={MAT_ELEPHANT_SKIN} />
              <mesh position={[-0.008, -0.088, 0.186]} geometry={GEO_NOSTRIL} material={MAT_EYE_DARK} />
              <mesh position={[0.008, -0.088, 0.186]} geometry={GEO_NOSTRIL} material={MAT_EYE_DARK} />
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}
