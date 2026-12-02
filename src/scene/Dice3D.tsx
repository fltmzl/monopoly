import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { useGameStore } from '../store/gameStore'

// Rotation [rx, ry, rz] that puts each die value (1..6) facing +Y (upward)
// Faces placed on cube:
// +Y = 1, -Y = 6, +Z = 2, -Z = 5, +X = 3, -X = 4
const VALUE_ROTATIONS: Record<number, [number, number, number]> = {
  1: [0, 0, 0],
  2: [-Math.PI / 2, 0, 0],
  3: [0, 0, Math.PI / 2],
  4: [0, 0, -Math.PI / 2],
  5: [Math.PI / 2, 0, 0],
  6: [Math.PI, 0, 0],
}

const PIP_LAYOUTS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [
    [-0.135, -0.135],
    [0.135, 0.135],
  ],
  3: [
    [-0.135, -0.135],
    [0, 0],
    [0.135, 0.135],
  ],
  4: [
    [-0.135, -0.135],
    [0.135, -0.135],
    [-0.135, 0.135],
    [0.135, 0.135],
  ],
  5: [
    [-0.135, -0.135],
    [0.135, -0.135],
    [0, 0],
    [-0.135, 0.135],
    [0.135, 0.135],
  ],
  6: [
    [-0.135, -0.145],
    [0.135, -0.145],
    [-0.135, 0],
    [0.135, 0],
    [-0.135, 0.145],
    [0.135, 0.145],
  ],
}

function DieFace({
  value,
  position,
  rotation,
}: {
  value: number
  position: [number, number, number]
  rotation: [number, number, number]
}) {
  const pips = PIP_LAYOUTS[value]
  const isRed = value === 1 || value === 4
  const pipColor = isRed ? '#e11d48' : '#1d4ed8'
  const pipRadius = value === 1 ? 0.068 : 0.048

  return (
    <group position={position} rotation={rotation}>
      {pips.map(([px, py], idx) => (
        <group key={idx} position={[px, py, 0]}>
          {/* Subtle dimple rim */}
          <mesh position={[0, 0, -0.002]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[pipRadius * 1.12, pipRadius * 1.12, 0.008, 18]} />
            <meshStandardMaterial color="#e2dcd0" roughness={0.6} />
          </mesh>
          {/* Glossy 3D hemispherical pip */}
          <mesh position={[0, 0, 0.002]} scale={[1, 1, 0.38]}>
            <sphereGeometry args={[pipRadius, 18, 12]} />
            <meshPhysicalMaterial
              color={pipColor}
              roughness={0.18}
              metalness={0.05}
              clearcoat={0.7}
            />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function SingleDie({
  basePos,
  restYaw,
  targetValue,
  isRolling,
  spinSeed,
}: {
  basePos: [number, number, number]
  restYaw: number
  targetValue: number
  isRolling: boolean
  spinSeed: number
}) {
  const dieRef = useRef<THREE.Group>(null)
  const shadowRef = useRef<THREE.Mesh>(null)
  const rollTimeRef = useRef(0)

  useFrame((_, delta) => {
    const die = dieRef.current
    const shadow = shadowRef.current
    if (!die) return

    let heightOffset = 0

    if (isRolling) {
      rollTimeRef.current += delta * 11.5
      const t = rollTimeRef.current
      heightOffset = Math.abs(Math.sin(t * 1.35 + spinSeed)) * 1.18
      die.position.set(
        Math.sin(t * 1.1 + spinSeed) * 0.24,
        basePos[1] + heightOffset,
        Math.cos(t * 1.25 + spinSeed) * 0.24,
      )
      die.rotation.x += delta * (14 + spinSeed * 3)
      die.rotation.y += delta * (11 + spinSeed * 2)
      die.rotation.z += delta * 9
    } else {
      rollTimeRef.current = 0
      const [tx, ty, tz] = VALUE_ROTATIONS[targetValue] ?? [0, 0, 0]
      const k = Math.min(1, delta * 15)
      die.position.x = THREE.MathUtils.lerp(die.position.x, 0, k)
      die.position.y = THREE.MathUtils.lerp(die.position.y, basePos[1], k)
      die.position.z = THREE.MathUtils.lerp(die.position.z, 0, k)
      die.rotation.x = THREE.MathUtils.lerp(die.rotation.x, tx, k)
      die.rotation.y = THREE.MathUtils.lerp(die.rotation.y, ty, k)
      die.rotation.z = THREE.MathUtils.lerp(die.rotation.z, tz, k)
      heightOffset = Math.max(0, die.position.y - basePos[1])
    }

    if (shadow) {
      const s = Math.max(0.45, 1 - heightOffset * 0.35)
      shadow.scale.set(s, s, 1)
      shadow.position.set(die.position.x, 0.245, die.position.z)
      const mat = shadow.material as THREE.MeshBasicMaterial
      mat.opacity = Math.max(0.12, 0.42 - heightOffset * 0.22)
    }
  })

  const size = 0.56
  const half = size / 2 + 0.001

  return (
    <group position={[basePos[0], 0, basePos[2]]} rotation={[0, restYaw, 0]}>
      {/* Soft contact shadow on board map */}
      <mesh ref={shadowRef} position={[0, 0.245, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.38, 24]} />
        <meshBasicMaterial color="#040914" transparent opacity={0.4} depthWrite={false} />
      </mesh>

      <group ref={dieRef} position={[0, basePos[1], 0]}>
        <RoundedBox args={[size, size, size]} radius={0.095} smoothness={5} castShadow receiveShadow>
          <meshPhysicalMaterial
            color="#fffdf5"
            roughness={0.14}
            metalness={0.02}
            clearcoat={0.9}
            clearcoatRoughness={0.12}
          />
        </RoundedBox>
        <DieFace value={1} position={[0, half, 0]} rotation={[-Math.PI / 2, 0, 0]} />
        <DieFace value={6} position={[0, -half, 0]} rotation={[Math.PI / 2, 0, 0]} />
        <DieFace value={2} position={[0, 0, half]} rotation={[0, 0, 0]} />
        <DieFace value={5} position={[0, 0, -half]} rotation={[0, Math.PI, 0]} />
        <DieFace value={3} position={[half, 0, 0]} rotation={[0, Math.PI / 2, 0]} />
        <DieFace value={4} position={[-half, 0, 0]} rotation={[0, -Math.PI / 2, 0]} />
      </group>
    </group>
  )
}

export function Dice3D() {
  const isRollingDice = useGameStore((s) => s.isRollingDice)
  const displayDice = useGameStore((s) => s.displayDice)

  return (
    <group>
      <SingleDie
        basePos={[-0.75, 0.526, 1.55]}
        restYaw={0.28}
        targetValue={displayDice[0]}
        isRolling={isRollingDice}
        spinSeed={1}
      />
      <SingleDie
        basePos={[0.75, 0.526, 1.55]}
        restYaw={-0.38}
        targetValue={displayDice[1]}
        isRolling={isRollingDice}
        spinSeed={2.4}
      />
    </group>
  )
}
