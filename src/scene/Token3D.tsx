import { useRef } from 'react'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Player, TokenShape } from '../engine'
import { useGameStore } from '../store/gameStore'
import { getTokenWorldTarget } from './boardLayout'

function TokenModel({ shape, color }: { shape: TokenShape; color: string }) {
  if (shape === 'crown') {
    return (
      <group>
        <mesh position={[0, 0.12, 0]} castShadow>
          <cylinderGeometry args={[0.24, 0.27, 0.16, 16]} />
          <meshStandardMaterial color={color} metalness={0.35} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.28, 0]} castShadow>
          <cylinderGeometry args={[0.26, 0.21, 0.22, 6]} />
          <meshStandardMaterial color="#facc15" metalness={0.5} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.44, 0]} castShadow>
          <octahedronGeometry args={[0.1, 0]} />
          <meshStandardMaterial color="#ffffff" emissive={color} emissiveIntensity={0.4} />
        </mesh>
      </group>
    )
  }

  if (shape === 'rocket') {
    return (
      <group>
        <mesh position={[0, 0.08, 0]} castShadow>
          <cylinderGeometry args={[0.22, 0.25, 0.1, 16]} />
          <meshStandardMaterial color={color} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.3, 0]} castShadow>
          <cylinderGeometry args={[0.14, 0.17, 0.34, 14]} />
          <meshStandardMaterial color="#f8fafc" metalness={0.2} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.56, 0]} castShadow>
          <coneGeometry args={[0.14, 0.22, 14]} />
          <meshStandardMaterial color={color} roughness={0.3} />
        </mesh>
        <mesh position={[0.15, 0.18, 0]} rotation={[0, 0, -0.3]} castShadow>
          <boxGeometry args={[0.08, 0.18, 0.04]} />
          <meshStandardMaterial color={color} />
        </mesh>
        <mesh position={[-0.15, 0.18, 0]} rotation={[0, 0, 0.3]} castShadow>
          <boxGeometry args={[0.08, 0.18, 0.04]} />
          <meshStandardMaterial color={color} />
        </mesh>
      </group>
    )
  }

  if (shape === 'car') {
    return (
      <group>
        <mesh position={[0, 0.14, 0]} castShadow>
          <boxGeometry args={[0.42, 0.14, 0.26]} />
          <meshStandardMaterial color={color} metalness={0.25} roughness={0.25} />
        </mesh>
        <mesh position={[-0.02, 0.26, 0]} castShadow>
          <boxGeometry args={[0.24, 0.12, 0.22]} />
          <meshStandardMaterial color="#e0f2fe" roughness={0.2} />
        </mesh>
        {[
          [-0.13, 0.07, 0.13],
          [0.13, 0.07, 0.13],
          [-0.13, 0.07, -0.13],
          [0.13, 0.07, -0.13],
        ].map(([wx, wy, wz], idx) => (
          <mesh key={idx} position={[wx, wy, wz]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.065, 0.065, 0.05, 12]} />
            <meshStandardMaterial color="#1e293b" roughness={0.8} />
          </mesh>
        ))}
      </group>
    )
  }

  if (shape === 'ship') {
    return (
      <group>
        {/* Boat hull */}
        <mesh position={[-0.03, 0.11, 0]} castShadow>
          <boxGeometry args={[0.36, 0.12, 0.24]} />
          <meshStandardMaterial color={color} metalness={0.2} roughness={0.3} />
        </mesh>
        {/* Pointed bow */}
        <mesh position={[0.2, 0.12, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
          <coneGeometry args={[0.13, 0.14, 4]} />
          <meshStandardMaterial color={color} metalness={0.2} roughness={0.3} />
        </mesh>
        {/* White upper deck cabin */}
        <mesh position={[-0.04, 0.23, 0]} castShadow>
          <boxGeometry args={[0.24, 0.12, 0.17]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.25} />
        </mesh>
        {/* Cabin glass strip */}
        <mesh position={[0.02, 0.24, 0]}>
          <boxGeometry args={[0.14, 0.05, 0.18]} />
          <meshStandardMaterial color="#38bdf8" roughness={0.15} />
        </mesh>
        {/* Golden smokestack */}
        <mesh position={[-0.08, 0.34, 0]} castShadow>
          <cylinderGeometry args={[0.045, 0.055, 0.12, 12]} />
          <meshStandardMaterial color="#facc15" metalness={0.4} roughness={0.25} />
        </mesh>
      </group>
    )
  }

  if (shape === 'plane') {
    return (
      <group>
        {/* Small stand base */}
        <mesh position={[0, 0.06, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.23, 0.06, 16]} />
          <meshStandardMaterial color="#1e293b" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.16, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.06, 0.16, 10]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.5} roughness={0.25} />
        </mesh>
        {/* Fuselage */}
        <mesh position={[0, 0.28, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <capsuleGeometry args={[0.075, 0.26, 8, 14]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.2} metalness={0.15} />
        </mesh>
        {/* Swept wings */}
        <mesh position={[0, 0.27, 0]} castShadow>
          <boxGeometry args={[0.13, 0.03, 0.48]} />
          <meshStandardMaterial color={color} roughness={0.25} />
        </mesh>
        {/* Tail fin */}
        <mesh position={[-0.14, 0.37, 0]} rotation={[0, 0, 0.25]} castShadow>
          <boxGeometry args={[0.09, 0.14, 0.03]} />
          <meshStandardMaterial color={color} roughness={0.25} />
        </mesh>
        {/* Cockpit visor */}
        <mesh position={[0.13, 0.31, 0]}>
          <sphereGeometry args={[0.055, 10, 8]} />
          <meshStandardMaterial color="#0284c7" roughness={0.1} metalness={0.3} />
        </mesh>
      </group>
    )
  }

  if (shape === 'gem') {
    return (
      <group>
        {/* Golden pedestal */}
        <mesh position={[0, 0.09, 0]} castShadow>
          <cylinderGeometry args={[0.21, 0.25, 0.12, 16]} />
          <meshStandardMaterial color="#facc15" metalness={0.55} roughness={0.2} />
        </mesh>
        {/* Faceted glowing crystal */}
        <mesh position={[0, 0.34, 0]} scale={[0.95, 1.35, 0.95]} castShadow>
          <octahedronGeometry args={[0.2, 0]} />
          <meshPhysicalMaterial
            color={color}
            emissive={color}
            emissiveIntensity={0.28}
            roughness={0.1}
            metalness={0.15}
            clearcoat={1}
          />
        </mesh>
      </group>
    )
  }

  if (shape === 'cat') {
    return (
      <group>
        {/* Sitting body */}
        <mesh position={[0, 0.14, 0]} castShadow>
          <cylinderGeometry args={[0.15, 0.2, 0.22, 16]} />
          <meshStandardMaterial color={color} roughness={0.35} />
        </mesh>
        {/* Golden collar bell */}
        <mesh position={[0, 0.24, 0.14]} castShadow>
          <sphereGeometry args={[0.045, 10, 10]} />
          <meshStandardMaterial color="#facc15" metalness={0.6} roughness={0.2} />
        </mesh>
        {/* Cute round head */}
        <mesh position={[0, 0.36, 0.01]} castShadow>
          <sphereGeometry args={[0.16, 16, 14]} />
          <meshStandardMaterial color={color} roughness={0.32} />
        </mesh>
        {/* Pointy cat ears */}
        <mesh position={[-0.1, 0.51, 0]} rotation={[0, 0, 0.28]} castShadow>
          <coneGeometry args={[0.065, 0.13, 4]} />
          <meshStandardMaterial color={color} roughness={0.32} />
        </mesh>
        <mesh position={[0.1, 0.51, 0]} rotation={[0, 0, -0.28]} castShadow>
          <coneGeometry args={[0.065, 0.13, 4]} />
          <meshStandardMaterial color={color} roughness={0.32} />
        </mesh>
        {/* Eyes */}
        <mesh position={[-0.06, 0.37, 0.14]}>
          <sphereGeometry args={[0.025, 8, 8]} />
          <meshStandardMaterial color="#0f172a" roughness={0.1} />
        </mesh>
        <mesh position={[0.06, 0.37, 0.14]}>
          <sphereGeometry args={[0.025, 8, 8]} />
          <meshStandardMaterial color="#0f172a" roughness={0.1} />
        </mesh>
        {/* Upright tail */}
        <mesh position={[0, 0.21, -0.18]} rotation={[-0.5, 0, 0]} castShadow>
          <capsuleGeometry args={[0.035, 0.18, 6, 8]} />
          <meshStandardMaterial color={color} roughness={0.35} />
        </mesh>
      </group>
    )
  }

  if (shape === 'turban') {
    return (
      <group>
        {/* Smooth pedestal & golden base ring */}
        <mesh position={[0, 0.04, 0]} castShadow>
          <cylinderGeometry args={[0.21, 0.245, 0.07, 32]} />
          <meshStandardMaterial color="#1e293b" metalness={0.35} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.075, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.212, 0.014, 16, 36]} />
          <meshStandardMaterial color="#facc15" metalness={0.65} roughness={0.2} />
        </mesh>

        {/* Draped shoulders & neck collar */}
        <mesh position={[0, 0.075, 0]} scale={[1.05, 0.72, 0.92]} castShadow>
          <sphereGeometry args={[0.175, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          <meshStandardMaterial color={color} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.165, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.105, 0.024, 16, 32]} />
          <meshStandardMaterial color="#facc15" metalness={0.5} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.18, 0]} castShadow>
          <cylinderGeometry args={[0.068, 0.088, 0.085, 24]} />
          <meshStandardMaterial color="#e4b48c" roughness={0.52} />
        </mesh>

        {/* Smooth sculpted head */}
        <mesh position={[0, 0.285, 0]} scale={[0.94, 1.08, 1.0]} castShadow>
          <sphereGeometry args={[0.14, 32, 24]} />
          <meshStandardMaterial color="#e4b48c" roughness={0.5} />
        </mesh>

        {/* Smooth ears */}
        <mesh position={[-0.132, 0.28, -0.008]} scale={[0.55, 1.0, 0.78]} castShadow>
          <sphereGeometry args={[0.032, 16, 12]} />
          <meshStandardMaterial color="#dba379" roughness={0.55} />
        </mesh>
        <mesh position={[0.132, 0.28, -0.008]} scale={[0.55, 1.0, 0.78]} castShadow>
          <sphereGeometry args={[0.032, 16, 12]} />
          <meshStandardMaterial color="#dba379" roughness={0.55} />
        </mesh>

        {/* Sculpted nose */}
        <mesh position={[0, 0.278, 0.138]} scale={[0.85, 1.15, 1.05]} castShadow>
          <sphereGeometry args={[0.024, 16, 14]} />
          <meshStandardMaterial color="#dba379" roughness={0.52} />
        </mesh>

        {/* Eyes with glossy catchlights & arched brows */}
        <mesh position={[-0.048, 0.305, 0.123]}>
          <sphereGeometry args={[0.021, 16, 14]} />
          <meshStandardMaterial color="#0f172a" roughness={0.12} />
        </mesh>
        <mesh position={[0.048, 0.305, 0.123]}>
          <sphereGeometry args={[0.021, 16, 14]} />
          <meshStandardMaterial color="#0f172a" roughness={0.12} />
        </mesh>
        <mesh position={[-0.042, 0.312, 0.141]}>
          <sphereGeometry args={[0.007, 10, 10]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0.054, 0.312, 0.141]}>
          <sphereGeometry args={[0.007, 10, 10]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[-0.05, 0.338, 0.126]} rotation={[0, 0, 1.38]}>
          <capsuleGeometry args={[0.008, 0.032, 8, 12]} />
          <meshStandardMaterial color="#1e293b" roughness={0.75} />
        </mesh>
        <mesh position={[0.05, 0.338, 0.126]} rotation={[0, 0, -1.38]}>
          <capsuleGeometry args={[0.008, 0.032, 8, 12]} />
          <meshStandardMaterial color="#1e293b" roughness={0.75} />
        </mesh>

        {/* Thin neat jawline beard, subtle smile & trimmed mustache */}
        <mesh position={[0, 0.232, 0.016]} rotation={[Math.PI / 2 + 0.46, 0, 0]} castShadow>
          <torusGeometry args={[0.114, 0.016, 16, 36, Math.PI]} />
          <meshStandardMaterial color="#1e293b" roughness={0.78} />
        </mesh>
        <mesh position={[-0.114, 0.278, 0.022]} rotation={[0.25, 0, 0.16]} castShadow>
          <capsuleGeometry args={[0.01, 0.052, 8, 12]} />
          <meshStandardMaterial color="#1e293b" roughness={0.78} />
        </mesh>
        <mesh position={[0.114, 0.278, 0.022]} rotation={[0.25, 0, -0.16]} castShadow>
          <capsuleGeometry args={[0.01, 0.052, 8, 12]} />
          <meshStandardMaterial color="#1e293b" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0.165, 0.088]} scale={[1.05, 0.65, 0.72]} castShadow>
          <sphereGeometry args={[0.042, 20, 16]} />
          <meshStandardMaterial color="#1e293b" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0.214, 0.126]} rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[0.006, 0.024, 8, 12]} />
          <meshStandardMaterial color="#b57456" roughness={0.6} />
        </mesh>
        <mesh position={[-0.024, 0.238, 0.132]} rotation={[0.12, 0.18, 1.32]} castShadow>
          <capsuleGeometry args={[0.009, 0.026, 10, 14]} />
          <meshStandardMaterial color="#0f172a" roughness={0.72} />
        </mesh>
        <mesh position={[0.024, 0.238, 0.132]} rotation={[0.12, -0.18, -1.32]} castShadow>
          <capsuleGeometry args={[0.009, 0.026, 10, 14]} />
          <meshStandardMaterial color="#0f172a" roughness={0.72} />
        </mesh>

        {/* Inner turban dome */}
        <mesh position={[0, 0.422, -0.005]} scale={[1.03, 0.88, 1.03]} castShadow>
          <sphereGeometry args={[0.164, 32, 24]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.62} />
        </mesh>

        {/* 4 smooth overlapping diagonal cloth folds */}
        <mesh position={[0, 0.365, -0.002]} rotation={[Math.PI / 2 + 0.18, 0, 0.22]} castShadow>
          <torusGeometry args={[0.154, 0.044, 20, 48]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.62} />
        </mesh>
        <mesh position={[0, 0.398, -0.002]} rotation={[Math.PI / 2 - 0.16, 0, -0.24]} castShadow>
          <torusGeometry args={[0.164, 0.048, 20, 48]} />
          <meshStandardMaterial color={color} roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.432, -0.003]} rotation={[Math.PI / 2 + 0.22, 0, -0.18]} castShadow>
          <torusGeometry args={[0.152, 0.046, 20, 48]} />
          <meshStandardMaterial color="#f1f5f9" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.464, -0.004]} rotation={[Math.PI / 2 - 0.14, 0, 0.2]} castShadow>
          <torusGeometry args={[0.132, 0.042, 20, 48]} />
          <meshStandardMaterial color={color} roughness={0.55} />
        </mesh>

        {/* Crown loop & top cap */}
        <mesh position={[0, 0.502, -0.008]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.086, 0.036, 18, 36]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.514, -0.008]} castShadow>
          <sphereGeometry args={[0.076, 24, 18]} />
          <meshStandardMaterial color={color} roughness={0.55} />
        </mesh>

        {/* Draped turban tail behind ear */}
        <mesh position={[-0.162, 0.312, -0.065]} rotation={[0.25, 0, 0.28]} castShadow>
          <capsuleGeometry args={[0.03, 0.15, 12, 20]} />
          <meshStandardMaterial color={color} roughness={0.58} />
        </mesh>

        {/* Front golden kalgi brooch, jewel & feather plume */}
        <mesh position={[0, 0.452, 0.186]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.038, 0.038, 0.02, 24]} />
          <meshStandardMaterial color="#facc15" metalness={0.65} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.452, 0.197]}>
          <sphereGeometry args={[0.022, 16, 16]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={0.45}
            metalness={0.2}
            roughness={0.15}
          />
        </mesh>
        <mesh position={[0, 0.514, 0.178]} rotation={[-0.18, 0, 0]} castShadow>
          <capsuleGeometry args={[0.011, 0.062, 10, 14]} />
          <meshStandardMaterial color="#fde047" metalness={0.45} roughness={0.25} />
        </mesh>
      </group>
    )
  }

  // Default: top hat
  return (
    <group>
      <mesh position={[0, 0.08, 0]} castShadow>
        <cylinderGeometry args={[0.28, 0.28, 0.06, 20]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.16, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.18, 0.08, 20]} />
        <meshStandardMaterial color={color} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.32, 0]} castShadow>
        <cylinderGeometry args={[0.19, 0.17, 0.26, 20]} />
        <meshStandardMaterial color="#0f172a" roughness={0.4} />
      </mesh>
    </group>
  )
}

function JailCage3D() {
  const r = 0.29
  const h = 0.72
  const innerOffsets = [-0.145, 0, 0.145]
  const barPositions: [number, number, boolean][] = [
    // Corners
    [-r, -r, true],
    [r, -r, true],
    [-r, r, true],
    [r, r, true],
    // Inner bars on all 4 sides
    ...innerOffsets.map((o): [number, number, boolean] => [o, r, false]),
    ...innerOffsets.map((o): [number, number, boolean] => [o, -r, false]),
    ...innerOffsets.map((o): [number, number, boolean] => [r, o, false]),
    ...innerOffsets.map((o): [number, number, boolean] => [-r, o, false]),
  ]

  const railHeights = [0.04, 0.36, h]

  return (
    <group>
      {/* 16 Vertical iron bars */}
      {barPositions.map(([bx, bz, isCorner], idx) => (
        <mesh key={idx} position={[bx, h / 2 + 0.01, bz]} castShadow>
          <cylinderGeometry args={[isCorner ? 0.022 : 0.013, isCorner ? 0.022 : 0.013, h, 8]} />
          <meshStandardMaterial
            color={isCorner ? '#475569' : '#94a3b8'}
            metalness={0.75}
            roughness={0.28}
          />
        </mesh>
      ))}

      {/* Horizontal welded steel rails (bottom, middle, top) */}
      {railHeights.map((ry, rIdx) => (
        <group key={rIdx} position={[0, ry, 0]}>
          <mesh position={[0, 0, r]} castShadow>
            <boxGeometry args={[r * 2 + 0.04, 0.032, 0.032]} />
            <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0, -r]} castShadow>
            <boxGeometry args={[r * 2 + 0.04, 0.032, 0.032]} />
            <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.35} />
          </mesh>
          <mesh position={[r, 0, 0]} castShadow>
            <boxGeometry args={[0.032, 0.032, r * 2 + 0.04]} />
            <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.35} />
          </mesh>
          <mesh position={[-r, 0, 0]} castShadow>
            <boxGeometry args={[0.032, 0.032, r * 2 + 0.04]} />
            <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.35} />
          </mesh>
        </group>
      ))}

      {/* Top roof grille bars */}
      {innerOffsets.map((o, i) => (
        <mesh key={`roof-${i}`} position={[o, h, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.012, 0.012, r * 2, 8]} />
          <meshStandardMaterial color="#64748b" metalness={0.7} roughness={0.3} />
        </mesh>
      ))}

      {/* Golden padlock on front bar */}
      <group position={[0, 0.34, r + 0.025]}>
        <mesh position={[0, 0.045, 0]}>
          <torusGeometry args={[0.032, 0.009, 8, 14, Math.PI]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.2} />
        </mesh>
        <mesh castShadow>
          <boxGeometry args={[0.09, 0.08, 0.035]} />
          <meshStandardMaterial color="#facc15" metalness={0.45} roughness={0.25} />
        </mesh>
      </group>
    </group>
  )
}

interface Token3DProps {
  player: Player
  slotIndex: number
  isCurrentTurn: boolean
}

const PARTICLE_ANGLES = Array.from({ length: 8 }, (_, i) => (i * Math.PI * 2) / 8)

function HopParticles({ triggerKey, color }: { triggerKey: string; color: string }) {
  const groupRef = useRef<THREE.Group>(null)
  const ageRef = useRef(1)
  const prevKeyRef = useRef(triggerKey)

  useFrame((_, delta) => {
    const g = groupRef.current
    if (!g) return

    if (triggerKey !== prevKeyRef.current) {
      prevKeyRef.current = triggerKey
      ageRef.current = 0
    }

    if (ageRef.current < 1) {
      ageRef.current = Math.min(1, ageRef.current + delta * 2.5)
      const p = ageRef.current
      const radius = 0.14 + p * 0.42
      const y = Math.sin(p * Math.PI) * 0.24
      const scale = Math.max(0.001, (1 - p) * 1.1)

      g.visible = true
      g.children.forEach((child, idx) => {
        const angle = PARTICLE_ANGLES[idx] ?? 0
        child.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
        child.scale.setScalar(scale)
      })
    } else {
      g.visible = false
    }
  })

  return (
    <group ref={groupRef} visible={false}>
      {PARTICLE_ANGLES.map((_, idx) => (
        <mesh key={idx}>
          <octahedronGeometry args={[0.045, 0]} />
          <meshBasicMaterial color={idx % 2 === 0 ? '#fde047' : color} />
        </mesh>
      ))}
    </group>
  )
}

export function Token3D({ player, slotIndex, isCurrentTurn }: Token3DProps) {
  const visualTileId = useGameStore((s) => s.visualPositions[player.id] ?? player.position)
  const emote = useGameStore((s) => s.playerEmotes[player.id])
  const groupRef = useRef<THREE.Group>(null)
  const haloRef = useRef<THREE.Mesh>(null)
  const [targetX, targetZ] = getTokenWorldTarget(visualTileId, slotIndex)
  const currentPosRef = useRef(new THREE.Vector3(targetX, 0.25, targetZ))
  const hopProgressRef = useRef(1)
  const lastTargetRef = useRef(`${targetX.toFixed(2)},${targetZ.toFixed(2)}`)

  useFrame((state, delta) => {
    const group = groupRef.current
    if (!group) return

    const key = `${targetX.toFixed(2)},${targetZ.toFixed(2)}`
    if (key !== lastTargetRef.current) {
      lastTargetRef.current = key
      hopProgressRef.current = 0
    }

    const dt = Math.min(delta, 0.1)
    const lerpSpeed = 1 - Math.exp(-16 * dt)
    currentPosRef.current.x = THREE.MathUtils.lerp(currentPosRef.current.x, targetX, lerpSpeed)
    currentPosRef.current.z = THREE.MathUtils.lerp(currentPosRef.current.z, targetZ, lerpSpeed)

    const dist = Math.hypot(targetX - currentPosRef.current.x, targetZ - currentPosRef.current.z)
    let hopY = 0
    if (dist > 0.03) {
      hopProgressRef.current = Math.min(1, hopProgressRef.current + dt * 6.5)
      hopY = Math.sin(hopProgressRef.current * Math.PI) * 0.55
    } else {
      hopProgressRef.current = 1
    }

    const idleBob = isCurrentTurn && !player.bankrupt ? Math.sin(state.clock.elapsedTime * 4) * 0.04 : 0
    group.position.set(currentPosRef.current.x, 0.25 + hopY + idleBob, currentPosRef.current.z)

    if (player.bankrupt) {
      group.scale.setScalar(0.55)
      group.rotation.z = 0.65
    } else {
      group.scale.setScalar(1)
      group.rotation.z = 0
    }

    if (haloRef.current && isCurrentTurn && !player.bankrupt) {
      const pulse = 1 + Math.sin(state.clock.elapsedTime * 5) * 0.12
      haloRef.current.scale.set(pulse, pulse, 1)
    }
  })

  return (
    <group ref={groupRef} position={[targetX, 0.25, targetZ]}>
      {isCurrentTurn && !player.bankrupt && (
        <mesh ref={haloRef} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.28, 0.37, 24]} />
          <meshStandardMaterial
            color={player.color}
            emissive={player.color}
            emissiveIntensity={0.85}
            transparent
            opacity={0.9}
          />
        </mesh>
      )}
      {player.inJail && !player.bankrupt && <JailCage3D />}
      <HopParticles triggerKey={`${visualTileId}`} color={player.color} />
      <TokenModel shape={player.token} color={player.color} />
      {emote && (
        <Html
          position={[0, 1.32, 0]}
          center
          zIndexRange={[25, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div className="flex items-center gap-2 whitespace-nowrap rounded-2xl border-[3px] border-slate-900 bg-gradient-to-br from-amber-100 via-white to-sky-50 px-3.5 py-2 text-slate-950 shadow-2xl ring-2 ring-amber-300/80">
            <span className="text-3xl leading-none">{emote.text}</span>
            {emote.caption && (
              <span className="max-w-[190px] truncate font-display text-sm font-black">
                {emote.caption}
              </span>
            )}
          </div>
        </Html>
      )}
    </group>
  )
}
