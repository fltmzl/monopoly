import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { getBoardSize } from '../engine'
import { useGameStore } from '../store/gameStore'
import { getTokenWorldTarget } from './boardLayout'

function createJaggedSkyBoltGeometry(seed: number, radius: number): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = []
  const segments = 11
  let s = seed
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return (s / 4294967296) - 0.5
  }
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments
    const y = 8.4 * (1 - t) + 0.18
    const spread = i === 0 || i === segments ? 0 : 0.42 * Math.sin(t * Math.PI)
    pts.push(new THREE.Vector3(rand() * spread * 2, y, rand() * spread * 2))
  }
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.1)
  return new THREE.TubeGeometry(curve, 22, radius, 5, false)
}

const BOLT_VARIANTS_OUTER = [
  createJaggedSkyBoltGeometry(101, 0.095),
  createJaggedSkyBoltGeometry(202, 0.095),
  createJaggedSkyBoltGeometry(303, 0.095),
]
const BOLT_VARIANTS_CORE = [
  createJaggedSkyBoltGeometry(101, 0.038),
  createJaggedSkyBoltGeometry(202, 0.038),
  createJaggedSkyBoltGeometry(303, 0.038),
]
const SHOCK_RING_GEO = new THREE.RingGeometry(0.32, 0.46, 24)
const SPARK_GEO = new THREE.OctahedronGeometry(0.065, 0)

interface StrikeTarget {
  id: string
  x: number
  z: number
  variant: number
}

function StruckOpponentBolt({
  target,
  startedAtMs,
}: {
  target: StrikeTarget
  startedAtMs: number
}) {
  const outerRef = useRef<THREE.Mesh>(null)
  const coreRef = useRef<THREE.Mesh>(null)
  const ringRef = useRef<THREE.Mesh>(null)
  const sparksRef = useRef<THREE.Group>(null)

  const outerMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [],
  )
  const coreMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 1,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [],
  )
  const ringMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#7dd3fc',
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [],
  )

  useEffect(() => {
    return () => {
      outerMat.dispose()
      coreMat.dispose()
      ringMat.dispose()
    }
  }, [outerMat, coreMat, ringMat])

  useFrame(({ clock }) => {
    const elapsed = (performance.now() - startedAtMs) / 1000
    const dur = 1.25
    const p = Math.min(1, Math.max(0, elapsed / dur))
    const t = clock.elapsedTime

    // Realistic double-strobe anime lightning flicker
    const flicker =
      p < 0.14
        ? 1
        : p < 0.24
          ? 0.25
          : p < 0.45
            ? 0.95
            : Math.max(0, (1 - p) * (0.65 + 0.35 * Math.sin(t * 48)))

    if (outerRef.current && coreRef.current) {
      outerMat.opacity = flicker * 0.85
      coreMat.opacity = flicker
      // Snap bolt rotation slightly each strobe for electric crackle
      const rotY = Math.floor(t * 18) * 1.1 + target.variant
      outerRef.current.rotation.y = rotY
      coreRef.current.rotation.y = rotY
    }

    if (ringRef.current) {
      const ringScale = 0.6 + p * 2.4
      ringRef.current.scale.setScalar(ringScale)
      ringMat.opacity = Math.max(0, (1 - p) * 0.95)
    }

    if (sparksRef.current) {
      sparksRef.current.rotation.y = t * 9
      const sparkScale = Math.sin(p * Math.PI) * 1.15
      sparksRef.current.scale.setScalar(Math.max(0.001, sparkScale))
    }
  })

  return (
    <group position={[target.x, 0.18, target.z]}>
      <mesh
        ref={outerRef}
        geometry={BOLT_VARIANTS_OUTER[target.variant % BOLT_VARIANTS_OUTER.length]}
        material={outerMat}
      />
      <mesh
        ref={coreRef}
        geometry={BOLT_VARIANTS_CORE[target.variant % BOLT_VARIANTS_CORE.length]}
        material={coreMat}
      />
      <mesh
        ref={ringRef}
        geometry={SHOCK_RING_GEO}
        material={ringMat}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.04, 0]}
      />
      <group ref={sparksRef} position={[0, 0.45, 0]}>
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const a = (i / 6) * Math.PI * 2
          return (
            <mesh
              key={i}
              geometry={SPARK_GEO}
              material={coreMat}
              position={[Math.cos(a) * 0.42, (i % 2 === 0 ? 0.18 : -0.1), Math.sin(a) * 0.42]}
            />
          )
        })}
      </group>
    </group>
  )
}

export function KilluaLightning3DFX() {
  const rollNonce = useGameStore((s) => s.rollNonce)
  const players = useGameStore((s) => s.game.players)
  const currentPlayerIndex = useGameStore((s) => s.game.currentPlayerIndex)
  const config = useGameStore((s) => s.game.config)
  const hisokaCharge = useGameStore((s) => s.hisokaCharge)

  const [strike, setStrike] = useState<{
    id: number
    startedAtMs: number
    targets: StrikeTarget[]
  } | null>(null)
  const lastNonceRef = useRef(rollNonce)
  const boardSize = getBoardSize(config)

  // Trigger 3D sky lightning bolts onto EVERY opponent pawn when Killua rolls!
  useEffect(() => {
    if (rollNonce <= 0 || rollNonce === lastNonceRef.current) return
    lastNonceRef.current = rollNonce

    const roller = players[currentPlayerIndex]
    if (!roller || roller.diceSkin !== 'killua') return

    const targets: StrikeTarget[] = []
    players.forEach((p, idx) => {
      if (p.bankrupt || p.id === roller.id) return
      const [wx, wz] = getTokenWorldTarget(p.position, idx, boardSize)
      targets.push({ id: p.id, x: wx, z: wz, variant: idx })
    })
    if (targets.length === 0) return

    const now = performance.now()
    setStrike({ id: rollNonce, startedAtMs: now, targets })
    const timer = window.setTimeout(() => {
      setStrike((prev) => (prev && prev.id === rollNonce ? null : prev))
    }, 1350)
    return () => window.clearTimeout(timer)
  }, [rollNonce, players, currentPlayerIndex, boardSize])

  // Target lock-on rings under opponent pawns while Killua is charging Kanmuru!
  const chargeTargets = useMemo(() => {
    if (!hisokaCharge?.active || hisokaCharge.skinId !== 'killua') return []
    const list: StrikeTarget[] = []
    players.forEach((p, idx) => {
      if (p.bankrupt || p.id === hisokaCharge.playerId) return
      const [wx, wz] = getTokenWorldTarget(p.position, idx, boardSize)
      list.push({ id: p.id, x: wx, z: wz, variant: idx })
    })
    return list
  }, [hisokaCharge?.active, hisokaCharge?.skinId, hisokaCharge?.playerId, players, boardSize])

  return (
    <>
      {chargeTargets.map((t) => (
        <mesh
          key={`lock-${t.id}`}
          position={[t.x, 0.22, t.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          geometry={SHOCK_RING_GEO}
        >
          <meshBasicMaterial
            color="#38bdf8"
            transparent
            opacity={0.45 + (hisokaCharge?.power ?? 0) * 0.45}
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
          />
        </mesh>
      ))}
      {strike?.targets.map((t) => (
        <StruckOpponentBolt key={`${strike.id}-${t.id}`} target={t} startedAtMs={strike.startedAtMs} />
      ))}
    </>
  )
}
