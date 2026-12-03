import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { useGameStore } from '../store/gameStore'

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

// Initial fallback rotations before first throw (puts targetValue facing +Y)
const VALUE_ROTATIONS: Record<number, [number, number, number]> = {
  1: [0, 0, 0],
  2: [-Math.PI / 2, 0, 0],
  3: [0, 0, Math.PI / 2],
  4: [0, 0, -Math.PI / 2],
  5: [Math.PI / 2, 0, 0],
  6: [Math.PI, 0, 0],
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
          <mesh position={[0, 0, -0.002]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[pipRadius * 1.12, pipRadius * 1.12, 0.008, 18]} />
            <meshStandardMaterial color="#e2dcd0" roughness={0.6} />
          </mesh>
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

function SimulatedDie({
  index,
  defaultPos,
  defaultYaw,
  defaultValue,
}: {
  index: 0 | 1
  defaultPos: [number, number, number]
  defaultYaw: number
  defaultValue: number
}) {
  const rollNonce = useGameStore((s) => s.rollNonce)
  const animationSpeed = useGameStore((s) => s.animationSpeed)
  const activeDiceSim = useGameStore((s) => s.activeDiceSim)

  const outerRef = useRef<THREE.Group>(null)
  const innerOffsetRef = useRef<THREE.Group>(null)
  const shadowRef = useRef<THREE.Mesh>(null)
  const rollStartMsRef = useRef(0)

  const pA = useMemo(() => new THREE.Vector3(), [])
  const pB = useMemo(() => new THREE.Vector3(), [])
  const qA = useMemo(() => new THREE.Quaternion(), [])
  const qB = useMemo(() => new THREE.Quaternion(), [])

  // Reset wall-clock start time and apply pre-aligned 90-deg cube orientation at frame 0 (zero snap at landing!)
  useEffect(() => {
    rollStartMsRef.current = performance.now()
    const inner = innerOffsetRef.current
    if (!inner) return

    if (activeDiceSim) {
      const o = index === 0 ? activeDiceSim.visualOffset1 : activeDiceSim.visualOffset2
      inner.quaternion.set(o[0], o[1], o[2], o[3])
    } else {
      inner.quaternion.identity()
    }
  }, [rollNonce, activeDiceSim, index])

  useFrame(() => {
    const outer = outerRef.current
    const shadow = shadowRef.current
    if (!outer) return

    if (!activeDiceSim || activeDiceSim.frames.length === 0) {
      outer.position.set(defaultPos[0], defaultPos[1], defaultPos[2])
      const [fx, fy, fz] = VALUE_ROTATIONS[defaultValue] ?? [0, 0, 0]
      const faceQ = qA.setFromEuler(new THREE.Euler(fx, fy, fz))
      const yawQ = qB.setFromAxisAngle(new THREE.Vector3(0, 1, 0), defaultYaw)
      outer.quaternion.multiplyQuaternions(yawQ, faceQ)
      if (shadow) {
        shadow.position.set(defaultPos[0], 0.245, defaultPos[2])
        shadow.scale.set(1, 1, 1)
        ;(shadow.material as THREE.MeshBasicMaterial).opacity = 0.4
      }
      return
    }

    const frames = activeDiceSim.frames
    const maxIdx = frames.length - 1
    // Wall-clock timing keeps dice playback locked in real time even if an unfocused browser window drops frames
    const elapsedSec = Math.max(0, (performance.now() - rollStartMsRef.current) / 1000) * animationSpeed
    const frameFloat = Math.min(maxIdx, elapsedSec * 60)
    const i0 = Math.floor(frameFloat)
    const i1 = Math.min(maxIdx, i0 + 1)
    const alpha = frameFloat - i0

    const f0 = frames[i0]
    const f1 = frames[i1]
    const pos0 = index === 0 ? f0.p1 : f0.p2
    const pos1 = index === 0 ? f1.p1 : f1.p2
    const rot0 = index === 0 ? f0.q1 : f0.q2
    const rot1 = index === 0 ? f1.q1 : f1.q2

    pA.set(pos0[0], pos0[1], pos0[2])
    pB.set(pos1[0], pos1[1], pos1[2])
    outer.position.lerpVectors(pA, pB, alpha)

    qA.set(rot0[0], rot0[1], rot0[2], rot0[3])
    qB.set(rot1[0], rot1[1], rot1[2], rot1[3])
    outer.quaternion.slerpQuaternions(qA, qB, alpha)

    if (shadow) {
      const heightOffset = Math.max(0, outer.position.y - 0.522)
      const s = Math.max(0.42, 1 - heightOffset * 0.3)
      shadow.scale.set(s, s, 1)
      shadow.position.set(outer.position.x, 0.245, outer.position.z)
      ;(shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(
        0.1,
        0.42 - heightOffset * 0.18,
      )
    }
  })

  const size = 0.56
  const half = size / 2 + 0.001

  return (
    <group>
      <mesh
        ref={shadowRef}
        position={[defaultPos[0], 0.245, defaultPos[2]]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <circleGeometry args={[0.38, 24]} />
        <meshBasicMaterial color="#040914" transparent opacity={0.4} depthWrite={false} />
      </mesh>

      <group ref={outerRef} position={defaultPos}>
        <group ref={innerOffsetRef}>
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
    </group>
  )
}

export function Dice3D() {
  const displayDice = useGameStore((s) => s.displayDice)

  return (
    <group>
      <SimulatedDie
        index={0}
        defaultPos={[-0.68, 0.525, 1.5]}
        defaultYaw={0.28}
        defaultValue={displayDice[0]}
      />
      <SimulatedDie
        index={1}
        defaultPos={[0.68, 0.525, 1.58]}
        defaultYaw={-0.38}
        defaultValue={displayDice[1]}
      />
    </group>
  )
}
