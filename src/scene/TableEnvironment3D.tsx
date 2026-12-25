import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox, Text } from '@react-three/drei'
import * as THREE from 'three'
import {
  formatRentMultiplier,
  getBoardRoundFromPlayers,
  getBoardSize,
  getRentPhaseMultiplier,
  getRentPhaseStartRound,
} from '../engine'
import { useGameStore } from '../store/gameStore'
import { getBankVaultWorldPos } from './boardLayout'
import { TropicalResort3D } from './TropicalResort3D'
import { JatengKeratonResort3D } from './JatengKeratonResort3D'
import {
  getBoardAOShadowTexture,
  getFeltMatTexture,
  getSunlitTeakDeckTexture,
  getTropicalMatTexture,
  getTropicalOceanTexture,
  getWoodTableTexture,
} from './boardTextures'

const GAME_FONT_URL = '/fonts/LilitaOne.ttf'

function BanknoteStack({
  position,
  rotationY = 0,
  color,
  bandColor,
}: {
  position: [number, number, number]
  rotationY?: number
  color: string
  bandColor: string
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {[0, 0.045, 0.09].map((y, idx) => (
        <group key={idx} position={[idx * 0.03, y, idx * 0.02]} rotation={[0, idx * 0.06, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[1.15, 0.04, 0.56]} />
            <meshStandardMaterial color={color} roughness={0.65} />
          </mesh>
          <mesh position={[0, 0.002, 0]}>
            <boxGeometry args={[0.24, 0.043, 0.57]} />
            <meshStandardMaterial color={bandColor} roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function CoffeeMug({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[0, -0.6, 0]}>
      {/* Coaster */}
      <mesh position={[0, 0.02, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.68, 0.7, 0.04, 24]} />
        <meshStandardMaterial color="#b45309" roughness={0.7} />
      </mesh>
      {/* Ceramic Mug */}
      <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.42, 0.36, 0.8, 24]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.28} metalness={0.05} />
      </mesh>
      {/* Rich Coffee Liquid */}
      <mesh position={[0, 0.8, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.37, 24]} />
        <meshStandardMaterial color="#3e2212" roughness={0.18} />
      </mesh>
      {/* Mug Handle */}
      <mesh position={[0.42, 0.45, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
        <torusGeometry args={[0.2, 0.055, 10, 18, Math.PI]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.28} />
      </mesh>
    </group>
  )
}

function DeedCardFan({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
  const cards = [
    { color: '#ef4444', angle: -0.22, dx: -0.14 },
    { color: '#facc15', angle: -0.05, dx: 0 },
    { color: '#22c55e', angle: 0.14, dx: 0.14 },
  ]
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {cards.map((c, idx) => (
        <group key={idx} position={[c.dx, idx * 0.015, 0]} rotation={[0, c.angle, 0]}>
          <RoundedBox args={[0.85, 0.025, 1.18]} radius={0.008} smoothness={2} castShadow receiveShadow>
            <meshStandardMaterial color="#ffffff" roughness={0.45} />
          </RoundedBox>
          <mesh position={[0, 0.016, -0.34]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.72, 0.34]} />
            <meshBasicMaterial color={c.color} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function MiniGlobe({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[0, 0.4, 0]}>
      <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.36, 0.44, 0.12, 20]} />
        <meshStandardMaterial color="#78350f" roughness={0.45} metalness={0.2} />
      </mesh>
      <mesh position={[0, 0.42, 0]} castShadow>
        <torusGeometry args={[0.52, 0.035, 8, 24, Math.PI * 1.15]} />
        <meshStandardMaterial color="#eab308" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.58, 0]} castShadow>
        <sphereGeometry args={[0.4, 24, 20]} />
        <meshStandardMaterial color="#0284c7" roughness={0.35} />
      </mesh>
      <mesh position={[0.14, 0.64, 0.25]} castShadow>
        <sphereGeometry args={[0.16, 12, 10]} />
        <meshStandardMaterial color="#22c55e" roughness={0.6} />
      </mesh>
      <mesh position={[-0.18, 0.52, 0.2]} castShadow>
        <sphereGeometry args={[0.13, 12, 10]} />
        <meshStandardMaterial color="#f59e0b" roughness={0.6} />
      </mesh>
    </group>
  )
}

function TropicalCocktailCup({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[0, -0.55, 0]}>
      {/* Woven rattan coaster */}
      <mesh position={[0, 0.02, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.68, 0.72, 0.04, 24]} />
        <meshStandardMaterial color="#d4a373" roughness={0.78} />
      </mesh>
      {/* Frosted tropical glass with bright mango-coral drink */}
      <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.42, 0.3, 0.8, 24]} />
        <meshStandardMaterial color="#fffbeb" roughness={0.18} transparent opacity={0.45} />
      </mesh>
      <mesh position={[0, 0.38, 0]}>
        <cylinderGeometry args={[0.37, 0.27, 0.62, 24]} />
        <meshStandardMaterial color="#fb923c" roughness={0.22} />
      </mesh>
      {/* Lime slice on rim */}
      <mesh position={[0.36, 0.82, 0]} rotation={[0.2, 0, -0.5]} castShadow>
        <cylinderGeometry args={[0.16, 0.16, 0.04, 16]} />
        <meshStandardMaterial color="#4ade80" roughness={0.45} />
      </mesh>
      {/* Cocktail straw + cute beach umbrella */}
      <mesh position={[-0.12, 0.94, 0.08]} rotation={[0.15, 0, 0.22]} castShadow>
        <cylinderGeometry args={[0.018, 0.018, 0.65, 8]} />
        <meshStandardMaterial color="#fef08a" roughness={0.35} />
      </mesh>
      <mesh position={[-0.19, 1.24, 0.12]} rotation={[0.15, 0, 0.22]} castShadow>
        <coneGeometry args={[0.26, 0.14, 12]} />
        <meshStandardMaterial color="#06b6d4" roughness={0.45} />
      </mesh>
    </group>
  )
}

function BrassCoastalGlobe({ position }: { position: [number, number, number] }) {
  const globeRef = useRef<THREE.Group>(null)

  useFrame(({ clock }) => {
    if (globeRef.current) {
      globeRef.current.rotation.y = clock.elapsedTime * 0.26
    }
  })

  return (
    <group position={position} rotation={[0, 0.35, 0]}>
      <mesh position={[0, 0.07, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.38, 0.48, 0.14, 24]} />
        <meshStandardMaterial color="#9a6b3e" roughness={0.48} metalness={0.12} />
      </mesh>
      <mesh position={[0, 0.5, 0]} castShadow>
        <torusGeometry args={[0.52, 0.032, 10, 28, Math.PI * 1.18]} />
        <meshStandardMaterial color="#eab308" metalness={0.68} roughness={0.25} />
      </mesh>
      <group ref={globeRef} position={[0, 0.62, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.41, 24, 20]} />
          <meshStandardMaterial color="#0ea5e9" roughness={0.28} />
        </mesh>
        <mesh position={[0.15, 0.08, 0.26]} castShadow>
          <sphereGeometry args={[0.16, 12, 10]} />
          <meshStandardMaterial color="#22c55e" roughness={0.55} />
        </mesh>
        <mesh position={[-0.19, -0.05, 0.21]} castShadow>
          <sphereGeometry args={[0.13, 12, 10]} />
          <meshStandardMaterial color="#4ade80" roughness={0.55} />
        </mesh>
        <mesh position={[0.04, 0.18, -0.25]} castShadow>
          <sphereGeometry args={[0.14, 12, 10]} />
          <meshStandardMaterial color="#16a34a" roughness={0.55} />
        </mesh>
      </group>
    </group>
  )
}

function TropicalDeckLantern3D({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Teak base & post */}
      <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.44, 0.1, 0.44]} />
        <meshStandardMaterial color="#9a6b3e" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.28, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.16, 0.36, 8]} />
        <meshStandardMaterial color="#fde68a" emissive="#fbbf24" emissiveIntensity={0.85} roughness={0.25} />
      </mesh>
      {/* Wooden lantern pagoda cap */}
      <mesh position={[0, 0.5, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[0.28, 0.18, 4]} />
        <meshStandardMaterial color="#78350f" roughness={0.5} />
      </mesh>
    </group>
  )
}

function MiniBankVault3D({
  position,
  tropical = false,
}: {
  position: [number, number, number]
  tropical?: boolean
}) {
  const spokeAngles = [0, Math.PI / 3, (Math.PI * 2) / 3]
  return (
    <group position={position} rotation={[0, -Math.PI / 2 - 0.12, 0]}>
      {/* Sandstone or dark slate plinth & front steps */}
      <RoundedBox args={[1.65, 0.14, 1.32]} position={[0, 0.07, 0]} radius={0.02} smoothness={2} castShadow receiveShadow>
        <meshStandardMaterial color={tropical ? '#e7d7bd' : '#1e293b'} roughness={0.5} metalness={0.12} />
      </RoundedBox>
      <mesh position={[0, 0.04, 0.72]} castShadow receiveShadow>
        <boxGeometry args={[1.05, 0.08, 0.24]} />
        <meshStandardMaterial color={tropical ? '#f3e7d3' : '#334155'} roughness={0.48} />
      </mesh>
      <mesh position={[0, 0.09, 0.66]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.06, 0.16]} />
        <meshStandardMaterial color={tropical ? '#faf3e6' : '#475569'} roughness={0.45} />
      </mesh>

      {/* Main bank vault body */}
      <RoundedBox args={[1.28, 0.9, 0.96]} position={[0, 0.59, -0.06]} radius={0.03} smoothness={2} castShadow receiveShadow>
        <meshStandardMaterial
          color={tropical ? '#fff8eb' : '#0f172a'}
          roughness={tropical ? 0.38 : 0.35}
          metalness={tropical ? 0.06 : 0.5}
        />
      </RoundedBox>

      {/* Ivory or honey-bamboo facade columns */}
      {[
        [-0.58, 0.44],
        [-0.36, 0.44],
        [0.36, 0.44],
        [0.58, 0.44],
      ].map(([cx, cz], idx) => (
        <group key={`col-${idx}`} position={[cx, 0.59, cz]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.048, 0.056, 0.86, 16]} />
            <meshStandardMaterial
              color={tropical ? '#d4a373' : '#f8fafc'}
              roughness={0.38}
            />
          </mesh>
          <mesh position={[0, 0.43, 0]}>
            <boxGeometry args={[0.13, 0.05, 0.13]} />
            <meshStandardMaterial color="#facc15" metalness={0.6} roughness={0.22} />
          </mesh>
          <mesh position={[0, -0.43, 0]}>
            <boxGeometry args={[0.13, 0.05, 0.13]} />
            <meshStandardMaterial color="#facc15" metalness={0.6} roughness={0.22} />
          </mesh>
        </group>
      ))}

      {/* Tropical turquoise/golden or gold roof cornice & pediment header */}
      <RoundedBox args={[1.44, 0.1, 1.1]} position={[0, 1.09, -0.02]} radius={0.02} smoothness={2} castShadow>
        <meshStandardMaterial color={tropical ? '#0d9488' : '#eab308'} metalness={0.35} roughness={0.28} />
      </RoundedBox>
      <mesh position={[0, 1.24, -0.02]} rotation={[0, Math.PI / 4, 0]} scale={[1.15, 0.34, 0.9]} castShadow>
        <coneGeometry args={[0.84, 0.65, 4]} />
        <meshStandardMaterial color={tropical ? '#f59e0b' : '#ca8a04'} metalness={0.35} roughness={0.3} />
      </mesh>

      {/* Bold "BANK" Signplate */}
      <mesh position={[0, 1.13, 0.55]}>
        <boxGeometry args={[0.64, 0.18, 0.04]} />
        <meshStandardMaterial color={tropical ? '#134e4a' : '#0f172a'} roughness={0.3} />
      </mesh>
      <Text
        font={GAME_FONT_URL}
        position={[0, 1.13, 0.576]}
        fontSize={0.125}
        color="#fde047"
        outlineWidth={0.01}
        outlineColor="#78350f"
        anchorX="center"
        anchorY="middle"
      >
        BANK
      </Text>

      {/* Circular Golden Safe Vault Door + Locking Spokes */}
      <group position={[0, 0.54, 0.43]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.29, 0.29, 0.06, 28]} />
          <meshStandardMaterial color="#facc15" metalness={0.72} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0, 0.025]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.23, 0.23, 0.03, 24]} />
          <meshStandardMaterial color={tropical ? '#0f766e' : '#334155'} metalness={0.55} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0, 0.046]}>
          <torusGeometry args={[0.12, 0.014, 10, 24]} />
          <meshStandardMaterial color="#fde047" metalness={0.8} roughness={0.18} />
        </mesh>
        {spokeAngles.map((ang, sIdx) => (
          <mesh key={`sp-${sIdx}`} position={[0, 0, 0.046]} rotation={[0, 0, ang]}>
            <boxGeometry args={[0.24, 0.02, 0.02]} />
            <meshStandardMaterial color="#fde047" metalness={0.8} roughness={0.18} />
          </mesh>
        ))}
        {/* Glowing vault emerald lock indicator */}
        <mesh position={[0.23, 0.22, 0.01]}>
          <sphereGeometry args={[0.028, 12, 10]} />
          <meshBasicMaterial color="#4ade80" />
        </mesh>
      </group>

      {/* Gold bullion ingots & cash stack right beside vault entrance */}
      <mesh position={[-0.68, 0.175, 0.25]} rotation={[0, 0.2, 0]} castShadow>
        <boxGeometry args={[0.24, 0.07, 0.14]} />
        <meshStandardMaterial color="#fde047" metalness={0.78} roughness={0.18} />
      </mesh>
      <mesh position={[-0.68, 0.24, 0.25]} rotation={[0, -0.1, 0]} castShadow>
        <boxGeometry args={[0.2, 0.06, 0.12]} />
        <meshStandardMaterial color="#facc15" metalness={0.78} roughness={0.18} />
      </mesh>
      <mesh position={[0.68, 0.16, 0.22]} rotation={[0, -0.25, 0]} castShadow>
        <boxGeometry args={[0.26, 0.05, 0.14]} />
        <meshStandardMaterial color="#86efac" roughness={0.55} />
      </mesh>
      <mesh position={[0.68, 0.165, 0.22]} rotation={[0, -0.25, 0]}>
        <boxGeometry args={[0.08, 0.056, 0.145]} />
        <meshStandardMaterial color="#facc15" roughness={0.4} />
      </mesh>
    </group>
  )
}

const FOUNTAIN_COLORS = ['#fef08a', '#fbbf24', '#fb923c', '#f43f5e', '#38bdf8', '#fde047'] as const
const FOUNTAIN_DURATION_SEC = 4.8
const SHARED_PHASE_SPARK_GEO = new THREE.OctahedronGeometry(0.068, 0)
const SHARED_PHASE_SPARK_MAT = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })

interface FountainSparkSpec {
  emitterX: number
  vx: number
  vy: number
  vz: number
  speed: number
  phaseOffset: number
  scale: number
  color: string
}

const PhaseFountainFireworksFX = memo(function PhaseFountainFireworksFX({
  burstId,
  accentColor,
}: {
  burstId: number
  accentColor: string
}) {
  const startTimeRef = useRef<number | null>(null)
  const sparkInstRef = useRef<THREE.InstancedMesh | null>(null)
  const nozzleLeftRef = useRef<THREE.Mesh | null>(null)
  const nozzleRightRef = useRef<THREE.Mesh | null>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const sparks = useMemo<FountainSparkSpec[]>(() => {
    const specs: FountainSparkSpec[] = []
    const perNozzle = 34
    const emitters = [-1.86, 1.86]
    emitters.forEach((emitterX, eIdx) => {
      for (let i = 0; i < perNozzle; i += 1) {
        const seed = burstId * 131 + eIdx * 73 + i * 19
        const angle = ((seed * 29) % 360) * (Math.PI / 180)
        const radial = 0.25 + ((seed * 17) % 100) / 110
        const outwardBias = emitterX < 0 ? -0.18 : 0.18
        specs.push({
          emitterX,
          vx: Math.cos(angle) * radial + outwardBias,
          vy: 4.5 + ((seed * 37) % 100) / 48,
          vz: Math.sin(angle) * radial * 0.72,
          speed: 1.05 + ((seed * 13) % 100) / 220,
          phaseOffset: i / perNozzle + ((seed % 17) / 170),
          scale: 0.75 + ((seed * 23) % 100) / 140,
          color: i % 5 === 0 ? accentColor : FOUNTAIN_COLORS[(seed + i) % FOUNTAIN_COLORS.length],
        })
      }
    })
    return specs
  }, [burstId, accentColor])

  useLayoutEffect(() => {
    startTimeRef.current = null
    const inst = sparkInstRef.current
    if (!inst) return
    const tmpColor = new THREE.Color()
    for (let i = 0; i < sparks.length; i += 1) {
      tmpColor.set(sparks[i].color)
      inst.setColorAt(i, tmpColor)
      dummy.position.set(0, -50, 0)
      dummy.scale.setScalar(0)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
    inst.instanceMatrix.needsUpdate = true
  }, [burstId, sparks, dummy])

  useFrame(({ clock }) => {
    if (startTimeRef.current === null) {
      startTimeRef.current = clock.elapsedTime
    }
    const elapsed = clock.elapsedTime - startTimeRef.current
    const active = elapsed < FOUNTAIN_DURATION_SEC
    const fadeTail =
      elapsed > FOUNTAIN_DURATION_SEC - 0.8
        ? Math.max(0, (FOUNTAIN_DURATION_SEC - elapsed) / 0.8)
        : 1
    const gravity = 5.4

    const inst = sparkInstRef.current
    if (inst) {
      for (let i = 0; i < sparks.length; i += 1) {
        if (!active) {
          dummy.position.set(0, -50, 0)
          dummy.scale.setScalar(0)
          dummy.updateMatrix()
          inst.setMatrixAt(i, dummy.matrix)
          continue
        }
        const sp = sparks[i]
        const rawCycle = elapsed * sp.speed + sp.phaseOffset
        const life = rawCycle % 1
        if (elapsed > FOUNTAIN_DURATION_SEC - 0.65 && life < 0.25) {
          dummy.position.set(0, -50, 0)
          dummy.scale.setScalar(0)
          dummy.updateMatrix()
          inst.setMatrixAt(i, dummy.matrix)
          continue
        }
        const x = sp.emitterX + sp.vx * life
        const y = 0.44 + sp.vy * life - 0.5 * gravity * life * life
        const z = 0.22 + sp.vz * life
        const vyInstant = sp.vy - gravity * life
        const stretch = 1 + Math.min(1.8, Math.abs(vyInstant) * 0.28)
        const size = sp.scale * Math.max(0.05, (1 - life * 0.72) * fadeTail)
        dummy.position.set(x, Math.max(0.18, y), z)
        dummy.rotation.set(elapsed * 8 + i, elapsed * 6, 0)
        dummy.scale.set(size * 0.85, size * stretch, size * 0.85)
        dummy.updateMatrix()
        inst.setMatrixAt(i, dummy.matrix)
      }
      inst.instanceMatrix.needsUpdate = true
    }

    const coreVisible = elapsed < FOUNTAIN_DURATION_SEC - 0.35
    const coreScaleY = coreVisible ? (0.85 + Math.sin(elapsed * 44) * 0.3) * fadeTail : 0
    for (const nozzle of [nozzleLeftRef.current, nozzleRightRef.current]) {
      if (!nozzle) continue
      nozzle.visible = coreVisible
      nozzle.scale.set(fadeTail, Math.max(0.01, coreScaleY), fadeTail)
    }
  })

  return (
    <group>
      {/* Glowing flame jets at both nozzle tips */}
      <mesh ref={nozzleLeftRef} position={[-1.86, 0.52, 0.22]}>
        <coneGeometry args={[0.11, 0.42, 8]} />
        <meshBasicMaterial color="#fef08a" transparent opacity={0.92} />
      </mesh>
      <mesh ref={nozzleRightRef} position={[1.86, 0.52, 0.22]}>
        <coneGeometry args={[0.11, 0.42, 8]} />
        <meshBasicMaterial color="#fef08a" transparent opacity={0.92} />
      </mesh>

      {/* Single InstancedMesh for all 68 fountain sparks */}
      <instancedMesh
        ref={sparkInstRef}
        args={[SHARED_PHASE_SPARK_GEO, SHARED_PHASE_SPARK_MAT, sparks.length]}
        frustumCulled={false}
        dispose={null}
      />
    </group>
  )
})

const RentPhaseBoard3D = memo(function RentPhaseBoard3D({
  position,
}: {
  position: [number, number, number]
}) {
  const rentPhase = useGameStore((s) => s.game.rentPhase ?? 1)
  const players = useGameStore((s) => s.game.players)
  const rentPhasePace = useGameStore((s) => s.game?.config?.rentPhasePace ?? 'medium')
  const prevPhaseRef = useRef(rentPhase)
  const [burstSeq, setBurstSeq] = useState(0)
  const [burstActive, setBurstActive] = useState(false)

  useEffect(() => {
    if (rentPhase > prevPhaseRef.current) {
      setBurstSeq((seq) => seq + 1)
      setBurstActive(true)
    } else if (rentPhase < prevPhaseRef.current) {
      setBurstActive(false)
    }
    prevPhaseRef.current = rentPhase
  }, [rentPhase])

  useEffect(() => {
    if (!burstActive) return
    const timer = setTimeout(() => setBurstActive(false), (FOUNTAIN_DURATION_SEC + 0.3) * 1000)
    return () => clearTimeout(timer)
  }, [burstActive, burstSeq])

  const boardRound = getBoardRoundFromPlayers(players)
  const nextPhaseAtRound = getRentPhaseStartRound(rentPhase + 1, rentPhasePace)
  const roundsUntilNextPhase = Math.max(1, nextPhaseAtRound - boardRound)
  const multiplier = getRentPhaseMultiplier(rentPhase)
  const multiplierLabel = formatRentMultiplier(multiplier)
  const accentColor = rentPhase >= 3 ? '#f43f5e' : rentPhase >= 2 ? '#f59e0b' : '#38bdf8'
  const textColor = rentPhase >= 3 ? '#fecdd3' : rentPhase >= 2 ? '#fde68a' : '#bae6fd'

  return (
    <group position={position}>
      {/* Stand base outside top board edge */}
      <RoundedBox args={[3.95, 0.16, 0.92]} radius={0.05} smoothness={3} position={[0, 0.08, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#1e293b" roughness={0.65} metalness={0.25} />
      </RoundedBox>
      <mesh position={[-1.05, 0.42, -0.05]} castShadow>
        <boxGeometry args={[0.12, 0.56, 0.12]} />
        <meshStandardMaterial color="#475569" roughness={0.45} metalness={0.55} />
      </mesh>
      <mesh position={[1.05, 0.42, -0.05]} castShadow>
        <boxGeometry args={[0.12, 0.56, 0.12]} />
        <meshStandardMaterial color="#475569" roughness={0.45} metalness={0.55} />
      </mesh>

      {/* Left & Right Fountain Firework Launch Tubes */}
      {[-1.86, 1.86].map((nozzleX) => (
        <group key={nozzleX} position={[nozzleX, 0.16, 0.22]}>
          <mesh position={[0, 0.14, 0]} castShadow>
            <cylinderGeometry args={[0.095, 0.125, 0.28, 12]} />
            <meshStandardMaterial color="#b91c1c" roughness={0.4} metalness={0.35} />
          </mesh>
          <mesh position={[0, 0.26, 0]}>
            <cylinderGeometry args={[0.1, 0.1, 0.04, 12]} />
            <meshStandardMaterial color="#fbbf24" roughness={0.28} metalness={0.75} />
          </mesh>
        </group>
      ))}

      {/* Celebratory Fountain Fireworks when advancing phase */}
      {burstActive && <PhaseFountainFireworksFX burstId={burstSeq} accentColor={accentColor} />}

      {/* Tilted Billboard Plaque facing camera */}
      <group position={[0, 0.98, 0.02]} rotation={[-0.36, 0, 0]}>
        <RoundedBox args={[3.45, 1.22, 0.14]} radius={0.06} smoothness={3} castShadow receiveShadow>
          <meshStandardMaterial color="#0f172a" roughness={0.55} metalness={0.28} />
        </RoundedBox>
        <RoundedBox args={[3.28, 1.06, 0.04]} radius={0.04} smoothness={2} position={[0, 0, 0.065]}>
          <meshStandardMaterial
            color="#0b1325"
            emissive={accentColor}
            emissiveIntensity={burstActive ? 0.45 : rentPhase >= 2 ? 0.22 : 0.08}
            roughness={0.4}
          />
        </RoundedBox>
        {/* Top trim bar */}
        <mesh position={[0, 0.49, 0.08]}>
          <boxGeometry args={[2.96, 0.07, 0.03]} />
          <meshStandardMaterial
            color={accentColor}
            emissive={accentColor}
            emissiveIntensity={burstActive ? 0.85 : 0.45}
          />
        </mesh>

        <Text
          position={[0, 0.25, 0.095]}
          font={GAME_FONT_URL}
          fontSize={0.25}
          color="#ffffff"
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.022}
          outlineColor="#020617"
        >
          {`FASE ${rentPhase}`}
        </Text>
        <Text
          position={[0, -0.04, 0.095]}
          font={GAME_FONT_URL}
          fontSize={0.22}
          color={textColor}
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.02}
          outlineColor="#020617"
        >
          {`SEWA ${multiplierLabel}`}
        </Text>
        <Text
          position={[0, -0.32, 0.095]}
          font={GAME_FONT_URL}
          fontSize={0.145}
          color="#cbd5e1"
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.015}
          outlineColor="#020617"
        >
          {`${roundsUntilNextPhase} PUTARAN LAGI -> FASE ${rentPhase + 1}`}
        </Text>
      </group>
    </group>
  )
})

let cachedBatikKeratonMatTex: THREE.CanvasTexture | null = null
function getBatikKeratonMatTexture(): THREE.CanvasTexture {
  if (cachedBatikKeratonMatTex) return cachedBatikKeratonMatTex
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')!

  // Rich royal Keraton sogan-brown base
  ctx.fillStyle = '#3b1d0e'
  ctx.fillRect(0, 0, 512, 512)

  // Classic Javanese Batik Kawung geometric golden-sogan motif
  const step = 64
  for (let gx = 0; gx <= 512; gx += step) {
    for (let gy = 0; gy <= 512; gy += step) {
      ctx.fillStyle = 'rgba(217, 119, 6, 0.24)'
      for (const [dx, dy] of [
        [-16, -16],
        [16, -16],
        [-16, 16],
        [16, 16],
      ]) {
        ctx.beginPath()
        ctx.ellipse(gx + dx, gy + dy, 13, 8, Math.atan2(dy, dx), 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.fillStyle = 'rgba(250, 204, 21, 0.35)'
      ctx.beginPath()
      ctx.arc(gx, gy, 4.5, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Ornate double royal gold Keraton border frame
  ctx.strokeStyle = '#f59e0b'
  ctx.lineWidth = 10
  ctx.strokeRect(14, 14, 484, 484)
  ctx.strokeStyle = '#fde047'
  ctx.lineWidth = 3
  ctx.strokeRect(28, 28, 456, 456)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  cachedBatikKeratonMatTex = tex
  return tex
}

export const TableEnvironment3D = memo(function TableEnvironment3D() {
  const woodTex = useMemo(() => getWoodTableTexture(), [])
  const teakDeckTex = useMemo(() => getSunlitTeakDeckTexture(), [])
  const oceanTex = useMemo(() => getTropicalOceanTexture(), [])
  const feltTex = useMemo(() => getFeltMatTexture(), [])
  const tropicalMatTex = useMemo(() => getTropicalMatTexture(), [])
  const batikKeratonMatTex = useMemo(() => getBatikKeratonMatTexture(), [])
  const aoTex = useMemo(() => getBoardAOShadowTexture(), [])
  const boardPreset = useGameStore((s) => s.game?.config?.boardPreset ?? 'standard_40')
  const boardSize = getBoardSize(boardPreset)
  const isJateng = boardPreset === 'jateng_56'
  const isTropical = boardPreset === 'mega_56'
  const isMega = boardSize >= 56
  const propOffset = isMega ? 2.05 : 0
  const feltSize = isMega ? 21.8 : 17.8
  const aoSize = isMega ? 19.2 : 14.8
  const cornerCoord = feltSize / 2 - 0.55

  useFrame((_, delta) => {
    if (!isTropical) return
    oceanTex.offset.x = (oceanTex.offset.x + delta * 0.014) % 1
    oceanTex.offset.y = (oceanTex.offset.y + delta * 0.007) % 1
  })

  return (
    <group>
      {isJateng ? (
        <JatengKeratonResort3D deckHalf={15.5} />
      ) : isTropical ? (
        <>
          {/* Shimmering turquoise tropical lagoon extending continuously to the sunset horizon */}
          <mesh position={[0, -0.34, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[240, 240]} />
            <meshStandardMaterial map={oceanTex} roughness={0.22} metalness={0.14} />
          </mesh>

          {/* Grounded sunlit teak resort pier deck resting solidly into the water (no floating gap) */}
          <mesh position={[0, -0.29, 0]} receiveShadow>
            <boxGeometry args={[31, 0.14, 31]} />
            <meshStandardMaterial map={teakDeckTex} roughness={0.58} metalness={0.04} />
          </mesh>
          <mesh position={[0, -0.33, 0]}>
            <boxGeometry args={[31.35, 0.06, 31.35]} />
            <meshStandardMaterial color="#b4834e" roughness={0.62} />
          </mesh>

          <TropicalResort3D deckHalf={15.5} />
        </>
      ) : (
        <mesh position={[0, -0.22, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[56, 56]} />
          <meshStandardMaterial map={woodTex} roughness={0.68} metalness={0.04} />
        </mesh>
      )}

      {/* Gaming Mat underneath the board: Batik Kawung Keraton (Jateng) vs Coastal Lagoon (Mega) vs Classic Teal */}
      <mesh position={[0, -0.19, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[feltSize, feltSize]} />
        <meshStandardMaterial
          map={isJateng ? batikKeratonMatTex : isTropical ? tropicalMatTex : feltTex}
          roughness={0.86}
        />
      </mesh>

      {/* Soft Ambient Occlusion contact shadow directly under the board frame */}
      <mesh position={[0, -0.155, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[aoSize, aoSize]} />
        <meshBasicMaterial map={aoTex} transparent depthWrite={false} />
      </mesh>

      {/* 4 Warm Sunset Deck Lanterns at mat corners */}
      {isMega &&
        (
          [
            [-cornerCoord, -0.19, -cornerCoord],
            [cornerCoord, -0.19, -cornerCoord],
            [-cornerCoord, -0.19, cornerCoord],
            [cornerCoord, -0.19, cornerCoord],
          ] as [number, number, number][]
        ).map((pos, idx) => <TropicalDeckLantern3D key={`lantern-${idx}`} position={pos} />)}

      {/* Decorative Tabletop Props outside board perimeter */}
      <BanknoteStack
        position={[-7.8 - propOffset, -0.18, 4.4]}
        rotationY={0.32}
        color={isMega ? '#fef3c7' : '#86efac'}
        bandColor={isMega ? '#0d9488' : '#facc15'}
      />
      <BanknoteStack
        position={[-7.6 - propOffset, -0.18, 2.9]}
        rotationY={-0.18}
        color={isMega ? '#bae6fd' : '#93c5fd'}
        bandColor={isMega ? '#f59e0b' : '#ef4444'}
      />
      <DeedCardFan position={[7.9 + propOffset, -0.18, 3.8]} rotationY={-0.45} />

      {isMega ? (
        <>
          <TropicalCocktailCup position={[7.8 + propOffset, -0.19, -5.2 - propOffset * 0.5]} />
          <BrassCoastalGlobe position={[-7.9 - propOffset, -0.19, -5.0 - propOffset * 0.5]} />
        </>
      ) : (
        <>
          <CoffeeMug position={[7.8 + propOffset, -0.19, -5.2 - propOffset * 0.5]} />
          <MiniGlobe position={[-7.9 - propOffset, -0.19, -5.0 - propOffset * 0.5]} />
        </>
      )}

      <BanknoteStack
        position={[5.2, -0.18, 7.6 + propOffset]}
        rotationY={1.35}
        color="#fde68a"
        bandColor={isMega ? '#0284c7' : '#0ea5e9'}
      />
      <MiniBankVault3D position={getBankVaultWorldPos(boardSize)} tropical={isMega} />
      <RentPhaseBoard3D position={[0, -0.18, -7.45 - propOffset]} />
    </group>
  )
})
