import { memo, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { useGameStore } from '../store/gameStore'
import { getDollarBillTexture } from './boardTextures'

import { withAssetVersion } from '../assetUrl'
const GAME_FONT_URL = withAssetVersion('/fonts/LilitaOne.ttf')

interface StackSpec {
  x: number
  y: number
  z: number
  rotY: number
  height: number
  denom: 20 | 50 | 100 | 500
  bandColor: string
}

interface LooseBillSpec {
  x: number
  y: number
  z: number
  rotY: number
  rotZ: number
  denom: 20 | 50 | 100 | 500
}

interface CoinSpec {
  x: number
  y: number
  z: number
}

// Deterministic layout slots for up to 9 criss-crossed bundled banknote stacks
const STACK_SLOTS: Omit<StackSpec, 'height'>[] = [
  { x: -0.22, y: 0, z: 0.06, rotY: 0.25, denom: 100, bandColor: '#facc15' },
  { x: 0.24, y: 0, z: -0.05, rotY: -0.35, denom: 50, bandColor: '#ef4444' },
  { x: 0.02, y: 0, z: -0.24, rotY: 1.38, denom: 500, bandColor: '#0ea5e9' },
  { x: -0.04, y: 0, z: 0.22, rotY: -0.1, denom: 20, bandColor: '#22c55e' },
  // Tier 2 stacked on top
  { x: -0.1, y: 0.085, z: -0.02, rotY: 0.85, denom: 500, bandColor: '#facc15' },
  { x: 0.16, y: 0.085, z: 0.08, rotY: -0.75, denom: 100, bandColor: '#f97316' },
  { x: -0.18, y: 0.085, z: 0.12, rotY: 0.05, denom: 50, bandColor: '#38bdf8' },
  // Tier 3 high jackpot crown stacks
  { x: 0.02, y: 0.17, z: 0.0, rotY: 0.42, denom: 500, bandColor: '#fde047' },
  { x: 0.08, y: 0.255, z: -0.04, rotY: -0.55, denom: 500, bandColor: '#ef4444' },
]

const LOOSE_BILL_SLOTS: LooseBillSpec[] = [
  { x: -0.05, y: 0.022, z: 0.04, rotY: 0.4, rotZ: 0.02, denom: 20 },
  { x: 0.12, y: 0.032, z: -0.08, rotY: -0.45, rotZ: -0.03, denom: 50 },
  { x: -0.18, y: 0.042, z: -0.1, rotY: 0.9, rotZ: 0.02, denom: 100 },
  { x: 0.18, y: 0.052, z: 0.16, rotY: -0.15, rotZ: -0.02, denom: 20 },
  { x: -0.26, y: 0.06, z: 0.18, rotY: 0.65, rotZ: 0.03, denom: 100 },
  { x: 0.05, y: 0.068, z: 0.24, rotY: -0.8, rotZ: 0.02, denom: 500 },
]

const COIN_PILLAR_BASES: [number, number][] = [
  [-0.56, 0.28],
  [0.54, 0.3],
  [-0.52, -0.3],
  [0.56, -0.24],
]

export const CenterPotMoney3D = memo(function CenterPotMoney3D() {
  const freeParkingPot = useGameStore((s) => s.game.freeParkingPot)
  const freeParkingJackpot = useGameStore((s) => s.game?.config?.freeParkingJackpot ?? true)
  const pileRef = useRef<THREE.Group>(null)
  const lastPotRef = useRef(freeParkingPot)
  const pulseRef = useRef(0)

  const tex20 = useMemo(() => getDollarBillTexture(20), [])
  const tex50 = useMemo(() => getDollarBillTexture(50), [])
  const tex100 = useMemo(() => getDollarBillTexture(100), [])
  const tex500 = useMemo(() => getDollarBillTexture(500), [])

  const getBillTex = (denom: 20 | 50 | 100 | 500) => {
    if (denom === 500) return tex500
    if (denom === 100) return tex100
    if (denom === 50) return tex50
    return tex20
  }

  // Trigger subtle bounce when pot grows
  useFrame((_, delta) => {
    if (freeParkingPot !== lastPotRef.current) {
      if (freeParkingPot > lastPotRef.current) {
        pulseRef.current = 1
      }
      lastPotRef.current = freeParkingPot
    }
    const g = pileRef.current
    if (!g) return
    if (pulseRef.current > 0) {
      pulseRef.current = Math.max(0, pulseRef.current - delta * 3.5)
      const s = 1 + Math.sin(pulseRef.current * Math.PI) * 0.16
      g.scale.set(s, s, s)
    } else {
      g.scale.set(1, 1, 1)
    }
  })

  if (!freeParkingJackpot && freeParkingPot <= 0) {
    return null
  }

  // Dynamic visual progression based on accumulated POT amount
  const looseCount =
    freeParkingPot <= 0
      ? 0
      : Math.min(LOOSE_BILL_SLOTS.length, Math.max(1, Math.ceil(freeParkingPot / 45)))

  const stackCount =
    freeParkingPot < 100
      ? 0
      : freeParkingPot < 220
        ? 1
        : freeParkingPot < 380
          ? 2
          : freeParkingPot < 560
            ? 3
            : freeParkingPot < 760
              ? 4
              : freeParkingPot < 980
                ? 6
                : freeParkingPot < 1300
                  ? 7
                  : 9

  const stackThickness = freeParkingPot >= 600 ? 0.082 : 0.068

  const coinCount =
    freeParkingPot <= 0
      ? 0
      : Math.min(20, Math.max(2, Math.round(freeParkingPot / 65)))

  const coins: CoinSpec[] = []
  for (let i = 0; i < coinCount; i += 1) {
    const pillarIdx = i % COIN_PILLAR_BASES.length
    const tier = Math.floor(i / COIN_PILLAR_BASES.length)
    const [bx, bz] = COIN_PILLAR_BASES[pillarIdx]
    coins.push({
      x: bx,
      y: 0.025 + tier * 0.026,
      z: bz,
    })
  }

  const topStackY =
    stackCount > 0
      ? (STACK_SLOTS[stackCount - 1]?.y ?? 0) + stackThickness + 0.04
      : looseCount > 0
        ? 0.09
        : 0.03

  return (
    <group position={[0, 0.244, -1.25]}>
      {/* Pot platter coaster on center courtyard */}
      <mesh position={[0, 0.008, 0]} receiveShadow>
        <cylinderGeometry args={[0.88, 0.92, 0.018, 32]} />
        <meshStandardMaterial color="#0b2434" roughness={0.65} metalness={0.15} />
      </mesh>
      <mesh position={[0, 0.018, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.8, 0.87, 32]} />
        <meshStandardMaterial color="#f59e0b" metalness={0.55} roughness={0.28} />
      </mesh>

      <group ref={pileRef}>
        {/* Loose fanned bills (visible right from small pot amounts like $50) */}
        {LOOSE_BILL_SLOTS.slice(0, looseCount).map((bill, idx) => (
          <group
            key={`loose-${idx}`}
            position={[bill.x, bill.y + (stackCount > 0 ? 0.03 : 0), bill.z]}
            rotation={[0, bill.rotY, bill.rotZ]}
          >
            <mesh castShadow receiveShadow>
              <boxGeometry args={[0.78, 0.01, 0.39]} />
              <meshStandardMaterial color="#f1f5f9" roughness={0.55} />
            </mesh>
            <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.76, 0.37]} />
              <meshStandardMaterial map={getBillTex(bill.denom)} roughness={0.5} />
            </mesh>
          </group>
        ))}

        {/* Bundled thick dollar stacks rising higher as pot grows */}
        {STACK_SLOTS.slice(0, stackCount).map((st, idx) => (
          <group
            key={`stack-${idx}`}
            position={[st.x, st.y + stackThickness / 2 + 0.018, st.z]}
            rotation={[0, st.rotY, 0]}
          >
            {/* Paper stack edges */}
            <mesh castShadow receiveShadow>
              <boxGeometry args={[0.78, stackThickness, 0.39]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.65} />
            </mesh>
            {/* Top printed dollar face */}
            <mesh position={[0, stackThickness / 2 + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.76, 0.37]} />
              <meshStandardMaterial map={getBillTex(st.denom)} roughness={0.45} />
            </mesh>
            {/* Currency strap / paper band */}
            <mesh position={[0, 0.002, 0]} castShadow>
              <boxGeometry args={[0.14, stackThickness + 0.005, 0.402]} />
              <meshStandardMaterial color={st.bandColor} roughness={0.4} />
            </mesh>
          </group>
        ))}

        {/* Stacked golden coins around the bills */}
        {coins.map((c, idx) => (
          <mesh key={`coin-${idx}`} position={[c.x, c.y, c.z]} castShadow receiveShadow>
            <cylinderGeometry args={[0.1, 0.1, 0.022, 16]} />
            <meshStandardMaterial color="#facc15" metalness={0.65} roughness={0.22} />
          </mesh>
        ))}
      </group>

      {/* Live 3D Pot counter floating cleanly above/beside tray */}
      <Text
        font={GAME_FONT_URL}
        position={[0, topStackY + 0.16, 0.62]}
        rotation={[-Math.PI / 4, 0, 0]}
        fontSize={0.22}
        color={freeParkingPot > 0 ? '#fde047' : '#94a3b8'}
        outlineWidth={0.022}
        outlineColor="#070e1a"
        anchorX="center"
        anchorY="middle"
      >
        {freeParkingPot > 0 ? `POT $${freeParkingPot.toLocaleString()}` : 'POT $0'}
      </Text>
    </group>
  )
})
