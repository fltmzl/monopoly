import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { Check, Crown, Bot, Clock, UserPlus, WifiOff } from 'lucide-react'
import { TEAM_LABELS, type DiceSkinId, type TeamId, type TokenShape } from '../engine'
import { useGameStore } from '../store/gameStore'
import { DiceCubeVisual3D, DiceSkinAuraFX } from './Dice3D'
import { TokenModel, type TokenMotionState } from './Token3D'

export interface LobbyStageSeat {
  key: string
  seatIndex: number
  name: string
  color: string
  teamId?: TeamId | null
  token: TokenShape
  diceSkin?: DiceSkinId
  filled: boolean
  isBot: boolean
  isHost: boolean
  isMe: boolean
  connected: boolean
  statusText?: string
  cashLabel?: string
}

// Smooth 48-segment LatheGeometry pedestal top cap with rounded bevel lip & chamfered underside
function createSmoothPedestalCapGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0, -0.16),
    new THREE.Vector2(0.49, -0.16),
    new THREE.Vector2(0.62, -0.11),
    new THREE.Vector2(0.71, -0.02),
    new THREE.Vector2(0.72, 0.05),
    new THREE.Vector2(0.69, 0.11),
    new THREE.Vector2(0.62, 0.145),
    new THREE.Vector2(0, 0.145),
  ]
  const geo = new THREE.LatheGeometry(pts, 48)
  geo.computeVertexNormals()
  return geo
}

// Smooth 48-segment flared arcade column with recessed neck collar & stepped ribs
function createSmoothPillarGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.65, -2.95),
    new THREE.Vector2(0.58, -2.65),
    new THREE.Vector2(0.55, -0.42),
    new THREE.Vector2(0.58, -0.34),
    new THREE.Vector2(0.51, -0.24),
    new THREE.Vector2(0.49, -0.14),
    new THREE.Vector2(0, -0.14),
  ]
  const geo = new THREE.LatheGeometry(pts, 48)
  geo.computeVertexNormals()
  return geo
}

const SHARED_CAP_GEO = createSmoothPedestalCapGeometry()
const SHARED_CAP_TRIM_GEO = new THREE.TorusGeometry(0.665, 0.032, 16, 48)
const SHARED_NECK_RING_GEO = new THREE.TorusGeometry(0.525, 0.034, 14, 48)
const SHARED_PILLAR_GEO = createSmoothPillarGeometry()
const SHARED_GLOW_RING_GEO = new THREE.RingGeometry(0.54, 0.63, 48)
const SHARED_BG_SHAPE_GEO = new THREE.OctahedronGeometry(1, 0)
const SHARED_STAGE_FLOOR_GEO = new THREE.CylinderGeometry(12.0, 12.6, 0.4, 64)
const SHARED_STAGE_RING_INNER = new THREE.RingGeometry(2.6, 2.76, 64)
const SHARED_STAGE_RING_OUTER = new THREE.RingGeometry(5.3, 5.46, 64)

function computeSeatLayout(
  count: number,
  heroCloseUp: boolean,
): { pos: [number, number, number]; rotY: number; scale: number; isHero: boolean }[] {
  if (heroCloseUp || count <= 1) {
    return [{ pos: [0, 0.14, 0.95], rotY: 0.16, scale: 2.05, isHero: true }]
  }

  // Symmetric Fall Guys arc: seat 0 always takes the center spotlight slightly forward
  const layouts: { pos: [number, number, number]; rotY: number; scale: number; isHero: boolean }[] = []

  // Alternate flanks cleanly: [-1, +1, -2, +2, ...]
  const sideOrder: number[] = []
  for (let step = 1; step <= count; step += 1) {
    sideOrder.push(-step, step)
  }

  const tightFormation = count >= 6
  const xStep = tightFormation ? 1.44 : count >= 4 ? 1.62 : 1.78

  // Center formation symmetrically around x = 0; camera gently offsets horizontally on wide desktop
  const xBias = count === 4 ? 0.8 : 0

  for (let i = 0; i < count; i += 1) {
    if (i === 0) {
      layouts.push({
        pos: [xBias, 0.22, tightFormation ? 1.25 : 1.02],
        rotY: 0.08,
        scale: tightFormation ? 1.65 : 1.85,
        isHero: true,
      })
      continue
    }

    const offset = sideOrder[i - 1]
    const absOff = Math.abs(offset)

    if (tightFormation && absOff >= 3) {
      // Back elevated tier for 6P-8P so nobody blocks front characters
      const backSign = offset < 0 ? -1 : 1
      const backStep = absOff === 3 ? 1.15 : 2.55
      layouts.push({
        pos: [backSign * backStep, 0.58, -1.25 - (absOff - 3) * 0.25],
        rotY: -backSign * 0.14,
        scale: 1.32,
        isHero: false,
      })
    } else {
      const zCurve = 0.56 - absOff * (tightFormation ? 0.45 : 0.56)
      const yLift = absOff === 1 ? 0.02 : -0.06
      layouts.push({
        pos: [offset * xStep + xBias, yLift, zCurve],
        rotY: -offset * 0.16,
        scale: tightFormation ? 1.4 : 1.54,
        isHero: false,
      })
    }
  }

  // Re-center group centroid around x = 0 so portrait view frames all seats evenly
  if (layouts.length > 1) {
    let minX = Infinity
    let maxX = -Infinity
    for (const l of layouts) {
      if (l.pos[0] < minX) minX = l.pos[0]
      if (l.pos[0] > maxX) maxX = l.pos[0]
    }
    const midX = (minX + maxX) / 2
    if (Math.abs(midX) > 0.01) {
      for (const l of layouts) l.pos[0] -= midX
    }
  }

  return layouts
}

function FloatingStageShapes() {
  const instRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const specs = useMemo(() => {
    const colors = ['#f472b6', '#38bdf8', '#fde047', '#a78bfa', '#34d399']
    return Array.from({ length: 24 }, (_, i) => {
      const angle = (i / 24) * Math.PI * 2
      const radius = 5.2 + (i % 4) * 1.4
      return {
        x: Math.cos(angle) * radius,
        y: 0.9 + (i % 5) * 0.85,
        z: -4.2 - (i % 3) * 1.8,
        scale: 0.12 + (i % 4) * 0.06,
        speed: 0.45 + (i % 5) * 0.15,
        phase: i * 0.77,
        color: colors[i % colors.length],
      }
    })
  }, [])

  useEffect(() => {
    const inst = instRef.current
    if (!inst) return
    const col = new THREE.Color()
    specs.forEach((s, i) => {
      col.set(s.color)
      inst.setColorAt(i, col)
    })
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
  }, [specs])

  useFrame((state) => {
    const inst = instRef.current
    if (!inst) return
    const t = state.clock.elapsedTime
    for (let i = 0; i < specs.length; i += 1) {
      const s = specs[i]
      dummy.position.set(
        s.x + Math.sin(t * s.speed * 0.5 + s.phase) * 0.35,
        s.y + Math.sin(t * s.speed + s.phase) * 0.42,
        s.z,
      )
      dummy.rotation.set(t * 0.4 + s.phase, t * 0.6 + s.phase, s.phase)
      dummy.scale.setScalar(s.scale)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    inst.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh
      ref={instRef}
      args={[SHARED_BG_SHAPE_GEO, undefined, specs.length]}
      frustumCulled={false}
      dispose={null}
    >
      <meshStandardMaterial
        roughness={0.35}
        metalness={0.1}
        transparent
        opacity={0.42}
        emissive="#ffffff"
        emissiveIntensity={0.22}
      />
    </instancedMesh>
  )
}

function HeroShowcaseDie({ skinId }: { skinId: DiceSkinId }) {
  const spinRef = useRef<THREE.Group>(null)

  useFrame((state, delta) => {
    const g = spinRef.current
    if (!g) return
    const t = state.clock.elapsedTime
    g.rotation.y += Math.min(delta, 0.1) * 1.15
    g.rotation.x = Math.sin(t * 1.4) * 0.25 + 0.18
    g.position.y = Math.sin(t * 2.4) * 0.08
  })

  return (
    <group position={[0.56, -0.06, 0.84]}>
      <group ref={spinRef}>
        <DiceCubeVisual3D skinId={skinId} size={0.36} castShadow={false} receiveShadow={false} />
      </group>
      <DiceSkinAuraFX skinId={skinId} origin={[0, 0, 0]} scaleFactor={0.7} seedOffset={30} density={0.75} />
    </group>
  )
}

function LobbyPedestal({
  seat,
  position,
  rotY,
  charScale,
  isHero,
  isSelected,
  hideHeroDie,
  onSelect,
}: {
  seat: LobbyStageSeat
  position: [number, number, number]
  rotY: number
  charScale: number
  isHero: boolean
  isSelected: boolean
  hideHeroDie: boolean
  onSelect: () => void
}) {
  const [hovered, setHovered] = useState(false)
  const charGroupRef = useRef<THREE.Group>(null)
  const ringRef = useRef<THREE.Mesh>(null)
  const celebrateAtRef = useRef<number>(0)
  const prevSigRef = useRef(`${seat.token}:${seat.color}:${seat.filled}`)

  const motionRef = useRef<TokenMotionState>({
    dx: 0,
    dz: 0,
    dist: 0,
    isMoving: false,
    moveBlend: 0,
    hopProgress: 1,
    isCurrentTurn: isHero || isSelected,
    inJail: false,
    bankrupt: false,
    slotSeed: seat.seatIndex * 1.61,
  })

  // Trigger joyful pedestal jump when token/color changes or player joins
  useEffect(() => {
    const sig = `${seat.token}:${seat.color}:${seat.filled}`
    if (sig !== prevSigRef.current) {
      prevSigRef.current = sig
      celebrateAtRef.current = performance.now()
    }
  }, [seat.token, seat.color, seat.filled])

  useEffect(() => {
    return () => {
      if (hovered) document.body.style.cursor = 'auto'
    }
  }, [hovered])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    motionRef.current.isCurrentTurn = isHero || isSelected || hovered
    motionRef.current.slotSeed = seat.seatIndex * 1.61

    const cg = charGroupRef.current
    if (cg) {
      let popY = 0
      let spinY = rotY
      const elapsed = (performance.now() - celebrateAtRef.current) / 1000
      if (celebrateAtRef.current > 0 && elapsed >= 0 && elapsed < 0.65) {
        const p = elapsed / 0.65
        popY = Math.sin(p * Math.PI) * 0.42
        spinY += (1 - Math.pow(1 - p, 2)) * Math.PI * 2
      } else {
        popY = Math.sin(t * 2.1 + seat.seatIndex * 1.4) * (isHero || isSelected ? 0.035 : 0.015)
        spinY += Math.sin(t * 0.75 + seat.seatIndex * 1.9) * 0.16
      }
      cg.position.set(0, 0.15 + popY, 0)
      cg.rotation.y = spinY
    }

    const ring = ringRef.current
    if (ring) {
      const pulse = isSelected ? 1.07 + Math.sin(t * 4.5) * 0.04 : 1 + Math.sin(t * 2.2) * 0.015
      ring.scale.set(pulse, pulse, 1)
    }
  })

  const capColor = !seat.filled
    ? '#334155'
    : isSelected
      ? '#ec4899'
      : isHero
        ? '#f43f8e'
        : '#db2777'

  const capEmissive = !seat.filled ? '#1e293b' : isSelected ? '#f472b6' : '#be185d'
  const pillarColor = !seat.filled ? '#1e293b' : isSelected ? '#0284c7' : '#2563eb'
  const ringColor = isSelected ? '#fde047' : seat.filled ? '#38bdf8' : '#64748b'

  // Determine Fall Guys status badge cleanly
  const badge = !seat.filled
    ? { label: 'KOSONG', bg: 'bg-slate-800/90 text-slate-300 border-slate-500/60', icon: 'open' as const }
    : !seat.connected && !seat.isBot
      ? { label: 'TERPUTUS', bg: 'bg-rose-600/90 text-white border-rose-300/70', icon: 'offline' as const }
      : seat.isBot
        ? { label: 'BOT SIAP!', bg: 'bg-sky-500/90 text-white border-sky-200/80', icon: 'bot' as const }
        : seat.isHost
          ? { label: seat.statusText ?? 'HOST SIAP!', bg: 'bg-pink-500 text-white border-pink-200', icon: 'host' as const }
          : { label: seat.statusText ?? 'READY!', bg: 'bg-emerald-500 text-white border-emerald-200', icon: 'ready' as const }

  const nameplateBg = !seat.filled ? '#334155' : seat.isMe ? '#0ea5e9' : seat.color

  return (
    <group
      position={position}
      onClick={(e) => {
        e.stopPropagation()
        celebrateAtRef.current = performance.now()
        onSelect()
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHovered(true)
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        setHovered(false)
        document.body.style.cursor = 'auto'
      }}
    >
      {/* High-poly 48-seg Smooth Beveled Crystal Top Cap */}
      <mesh geometry={SHARED_CAP_GEO} position={[0, 0, 0]} dispose={null}>
        <meshPhysicalMaterial
          color={capColor}
          emissive={capEmissive}
          emissiveIntensity={isSelected ? 0.5 : seat.filled ? 0.3 : 0.12}
          roughness={0.18}
          metalness={0.14}
          clearcoat={0.75}
          clearcoatRoughness={0.12}
          transparent={!seat.filled}
          opacity={seat.filled ? 1 : 0.72}
        />
      </mesh>

      {/* Smooth Torus Top Lip Rim */}
      <mesh
        geometry={SHARED_CAP_TRIM_GEO}
        position={[0, 0.115, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        dispose={null}
      >
        <meshStandardMaterial
          color={isSelected ? '#fde047' : seat.filled ? '#fbcfe8' : '#64748b'}
          emissive={isSelected ? '#facc15' : seat.filled ? '#f472b6' : '#334155'}
          emissiveIntensity={isSelected ? 0.55 : 0.25}
          roughness={0.2}
          metalness={0.35}
        />
      </mesh>

      {/* Glowing Neck Collar Ring */}
      <mesh
        geometry={SHARED_NECK_RING_GEO}
        position={[0, -0.24, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        dispose={null}
      >
        <meshStandardMaterial
          color="#38bdf8"
          emissive="#0ea5e9"
          emissiveIntensity={isSelected ? 0.85 : 0.45}
          roughness={0.22}
          metalness={0.4}
        />
      </mesh>

      {/* High-poly 48-seg Smooth Rounded Arcade Pipe Column */}
      <mesh geometry={SHARED_PILLAR_GEO} position={[0, 0, 0]} dispose={null}>
        <meshStandardMaterial
          color={pillarColor}
          emissive="#1d4ed8"
          emissiveIntensity={isSelected ? 0.4 : 0.2}
          roughness={0.26}
          metalness={0.25}
          transparent={!seat.filled}
          opacity={seat.filled ? 1 : 0.5}
        />
      </mesh>

      {/* Neon Stage Halo Ring tucked cleanly inside top bevel */}
      <mesh
        ref={ringRef}
        geometry={SHARED_GLOW_RING_GEO}
        position={[0, 0.148, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        dispose={null}
      >
        <meshBasicMaterial
          color={ringColor}
          transparent
          opacity={isSelected ? 0.95 : seat.filled ? 0.65 : 0.3}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Live 3D Character Standing on Pedestal */}
      {seat.filled ? (
        <group ref={charGroupRef} position={[0, 0.15, 0]} scale={charScale}>
          <TokenModel shape={seat.token} color={seat.color} motionRef={motionRef} />
        </group>
      ) : (
        <mesh position={[0, 0.65, 0]} rotation={[Math.PI / 4, Math.PI / 4, 0]}>
          <octahedronGeometry args={[0.32, 0]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#0ea5e9"
            emissiveIntensity={0.6}
            transparent
            opacity={0.45}
            wireframe
          />
        </mesh>
      )}

      {/* Equipped 3D Dice Showcase Floating Beside Hero */}
      {isHero && seat.filled && seat.diceSkin && !hideHeroDie && (
        <HeroShowcaseDie skinId={seat.diceSkin} />
      )}

      {/* Fall Guys Floating Nameplate & Status Tag */}
      <Html
        position={[0, isHero ? 1.85 : 1.58, 0]}
        center
        zIndexRange={[8, 0]}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            celebrateAtRef.current = performance.now()
            onSelect()
          }}
          className={`group flex cursor-pointer flex-col items-center select-none transition-transform duration-150 ${
            isSelected ? 'scale-105' : 'hover:scale-105'
          }`}
        >
          {/* Top Ready / Host / Bot Pill */}
          <div
            className={`mb-0.5 flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-black tracking-wide whitespace-nowrap shadow-md sm:mb-1 sm:px-2 sm:text-[10px] ${badge.bg}`}
          >
            {badge.icon === 'ready' && <Check className="h-2.5 w-2.5 stroke-[3] sm:h-3 sm:w-3" />}
            {badge.icon === 'host' && <Crown className="h-2.5 w-2.5 text-amber-200 sm:h-3 sm:w-3" />}
            {badge.icon === 'bot' && <Bot className="h-2.5 w-2.5 sm:h-3 sm:w-3" />}
            {badge.icon === 'offline' && <WifiOff className="h-2.5 w-2.5 sm:h-3 sm:w-3" />}
            {badge.icon === 'open' && <UserPlus className="h-2.5 w-2.5 sm:h-3 sm:w-3" />}
            <span>{badge.label}</span>
          </div>

          {/* Fall Guys Colored Nameplate Capsule */}
          <div
            className={`relative flex items-center gap-1 rounded-full border-2 px-2 py-0.5 font-display text-[10px] font-extrabold whitespace-nowrap text-white shadow-[0_4px_14px_rgba(15,23,42,0.45)] sm:gap-1.5 sm:px-3 sm:py-1 sm:text-xs ${
              isSelected ? 'border-amber-300 ring-2 ring-amber-300/75' : 'border-white/85'
            }`}
            style={{ backgroundColor: nameplateBg }}
          >
            {seat.teamId && (
              <span className="rounded-full bg-slate-950/55 px-1.5 py-0.2 text-[9px] font-black text-amber-200 uppercase">
                {TEAM_LABELS[seat.teamId]}
              </span>
            )}
            {seat.isMe && (
              <span className="hidden rounded-full bg-slate-950/35 px-1.5 py-0.2 text-[9px] font-black uppercase sm:inline">
                KAMU
              </span>
            )}
            <span className="max-w-[72px] truncate drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)] sm:max-w-[105px]">
              {seat.filled ? seat.name : `Kursi ${seat.seatIndex + 1}`}
            </span>
            {seat.cashLabel && (
              <span className="rounded-full bg-slate-950/45 px-1.5 text-[10px] text-amber-200">
                {seat.cashLabel}
              </span>
            )}
            <span
              className="absolute -bottom-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-white/85"
              style={{ backgroundColor: nameplateBg }}
            />
          </div>

          {!seat.connected && seat.filled && !seat.isBot && (
            <div className="mt-1.5 flex items-center gap-1 rounded-full bg-slate-950/80 px-2 py-0.5 text-[9px] font-bold text-amber-300">
              <Clock className="h-2.5 w-2.5" />
              Menunggu Reconnect
            </div>
          )}
        </button>
      </Html>
    </group>
  )
}

function LobbyCameraRig({
  seatCount,
  heroCloseUp,
}: {
  seatCount: number
  heroCloseUp: boolean
}) {
  const { camera, size } = useThree()
  const lookTarget = useMemo(() => new THREE.Vector3(), [])
  const desiredPos = useMemo(() => new THREE.Vector3(), [])

  useFrame((state, delta) => {
    const aspect = size.width / Math.max(1, size.height)
    const isPortrait = aspect < 0.92
    const isShortLandscape = size.height < 540 && size.width > size.height
    const horizontalScale = aspect < 1.15 ? Math.min(2.25, 1.15 / Math.max(0.42, aspect)) : 1

    let baseZ = 6.9
    let baseY = 2.35
    let targetY = 0.65
    let targetX = 0

    if (heroCloseUp || seatCount <= 1) {
      baseZ = 4.6 * (0.95 + (horizontalScale - 1) * 0.52) * (isShortLandscape ? 1.24 : 1)
      baseY = isPortrait ? 2.15 : isShortLandscape ? 2.1 : 1.95
      targetY = isPortrait ? -0.95 : isShortLandscape ? 0.72 : 0.78
      if (heroCloseUp && isShortLandscape) {
        targetX = -1.05
      }
    } else if (seatCount >= 6) {
      baseZ = 9.5 * (0.95 + (horizontalScale - 1) * 0.88) * (isShortLandscape ? 1.12 : 1)
      baseY = isPortrait ? 3.55 : 3.15
      targetY = isPortrait ? -1.45 : 0.72
    } else if (seatCount >= 4) {
      baseZ = 8.45 * (0.95 + (horizontalScale - 1) * 0.85) * (isShortLandscape ? 1.12 : 1)
      baseY = isPortrait ? 3.05 : 2.75
      targetY = isPortrait ? -1.4 : 0.68
    } else {
      baseZ = 6.9 * (0.95 + (horizontalScale - 1) * 0.8) * (isShortLandscape ? 1.12 : 1)
      baseY = isPortrait ? 2.65 : 2.35
      targetY = isPortrait ? -1.25 : 0.65
    }

    const px = THREE.MathUtils.clamp(state.pointer.x, -1, 1)
    const py = THREE.MathUtils.clamp(state.pointer.y, -1, 1)

    desiredPos.set(targetX + px * 0.38, baseY + py * 0.14, baseZ)
    const alpha = 1 - Math.exp(-Math.min(delta, 0.1) * 5)
    camera.position.lerp(desiredPos, alpha)
    lookTarget.set(targetX + px * 0.1, targetY, 0.15)
    camera.lookAt(lookTarget)
  })

  return null
}

function LobbyBatterySaverTicker({ active, fps = 30 }: { active: boolean; fps?: number }) {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    if (!active) return
    const intervalMs = Math.max(16, Math.round(1000 / fps))
    const tick = () => {
      if (typeof document !== 'undefined' && document.hidden) return
      invalidate()
    }
    tick()
    const id = window.setInterval(tick, intervalMs)
    return () => window.clearInterval(id)
  }, [active, fps, invalidate])
  return null
}

export function LobbyStage3D({
  seats,
  selectedSeatIndex,
  onSelectSeat,
  heroCloseUp = false,
  hideHeroDie = false,
}: {
  seats: LobbyStageSeat[]
  selectedSeatIndex: number
  onSelectSeat: (seatIndex: number) => void
  heroCloseUp?: boolean
  hideHeroDie?: boolean
}) {
  const graphicsQuality = useGameStore((s) => s.graphicsQuality)
  const batterySaver = useGameStore((s) => s.batterySaver)
  const dpr: [number, number] = batterySaver
    ? [1, 1]
    : graphicsQuality === 'low'
      ? [1, 1]
      : graphicsQuality === 'medium'
        ? [1, 1.5]
        : [1, 1.8]

  const displayedSeats = heroCloseUp ? seats.slice(0, 1) : seats
  const layout = computeSeatLayout(displayedSeats.length, heroCloseUp)

  return (
    <div className="absolute inset-0 z-0 isolate h-full w-full overflow-hidden">
      <Canvas
        key={`lobby-canvas-${batterySaver ? 'eco' : 'std'}`}
        frameloop={batterySaver ? 'demand' : 'always'}
        dpr={dpr}
        camera={{ position: [0, 2.5, 7.2], fov: 42, near: 0.2, far: 80 }}
        gl={{
          alpha: true,
          antialias: !batterySaver && graphicsQuality !== 'low',
          powerPreference: batterySaver ? 'low-power' : 'high-performance',
        }}
      >
        <LobbyBatterySaverTicker active={batterySaver} fps={30} />
        <ambientLight intensity={1.15} color="#f5f3ff" />
        <hemisphereLight args={['#a5f3fc', '#312e81', 1.1]} />
        <directionalLight position={[4, 9, 7]} intensity={1.65} color="#ffffff" />
        <directionalLight position={[-6, 5, -4]} intensity={0.85} color="#f472b6" />
        <directionalLight position={[6, 4, -5]} intensity={0.75} color="#38bdf8" />

        <LobbyCameraRig seatCount={displayedSeats.length} heroCloseUp={heroCloseUp} />
        {!batterySaver && graphicsQuality !== 'low' && <FloatingStageShapes />}

        {/* Glossy Fall Guys Studio Floor Platform */}
        <group position={[0, -2.9, 0]}>
          <mesh geometry={SHARED_STAGE_FLOOR_GEO} dispose={null}>
            <meshStandardMaterial color="#3b2f8f" roughness={0.42} metalness={0.22} />
          </mesh>
          <mesh
            geometry={SHARED_STAGE_RING_INNER}
            position={[0, 0.21, 0.5]}
            rotation={[-Math.PI / 2, 0, 0]}
            dispose={null}
          >
            <meshBasicMaterial color="#f472b6" transparent opacity={0.42} />
          </mesh>
          <mesh
            geometry={SHARED_STAGE_RING_OUTER}
            position={[0, 0.21, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            dispose={null}
          >
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.32} />
          </mesh>
        </group>

        {displayedSeats.map((seat, idx) => {
          const slot = layout[idx] ?? {
            pos: [0, 0, 0] as [number, number, number],
            rotY: 0,
            scale: 1.5,
            isHero: false,
          }
          return (
            <LobbyPedestal
              key={seat.key}
              seat={seat}
              position={slot.pos}
              rotY={slot.rotY}
              charScale={slot.scale}
              isHero={slot.isHero}
              isSelected={seat.seatIndex === selectedSeatIndex}
              hideHeroDie={hideHeroDie}
              onSelect={() => onSelectSeat(seat.seatIndex)}
            />
          )
        })}
      </Canvas>
    </div>
  )
}
