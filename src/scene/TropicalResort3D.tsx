import { memo, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import {
  getSunsetGlowTexture,
  getSunsetSkyTexture,
  getSunWaterReflectionTexture,
} from './boardTextures'

const SHARED_COCONUT_GEO = new THREE.SphereGeometry(0.1, 7, 6)
const SHARED_FROND_BASE_GEO = new THREE.SphereGeometry(0.62, 7, 5)
const SHARED_FROND_TIP_GEO = new THREE.SphereGeometry(0.52, 6, 4)

function CoconutPalmTree3D({
  position = [0, 0, 0],
  scale = 1,
  leanAngle = 0.16,
  rotY = 0,
  swayPhase = 0,
  castShadow = false,
  sway = false,
}: {
  position?: [number, number, number]
  scale?: number
  leanAngle?: number
  rotY?: number
  swayPhase?: number
  castShadow?: boolean
  sway?: boolean
}) {
  const canopyRef = useRef<THREE.Group>(null)

  useFrame(({ clock }) => {
    if (!sway || !canopyRef.current) return
    const t = clock.elapsedTime + swayPhase
    canopyRef.current.rotation.z = Math.sin(t * 1.15) * 0.045
    canopyRef.current.rotation.x = Math.cos(t * 0.9) * 0.035
  })

  const frondAngles = [0, 1.05, 2.1, 3.14, 4.19, 5.24]
  const segments = [
    { y: 0.35, rTop: 0.16, rBot: 0.21, x: 0.03, rz: -leanAngle * 0.25 },
    { y: 0.95, rTop: 0.13, rBot: 0.16, x: 0.12, rz: -leanAngle * 0.55 },
    { y: 1.55, rTop: 0.1, rBot: 0.13, x: 0.26, rz: -leanAngle * 0.85 },
    { y: 2.12, rTop: 0.075, rBot: 0.1, x: 0.44, rz: -leanAngle * 1.1 },
  ]

  return (
    <group position={position} rotation={[0, rotY, 0]} scale={scale}>
      {segments.map((seg, idx) => (
        <mesh
          key={`trunk-${idx}`}
          position={[seg.x, seg.y, 0]}
          rotation={[0, 0, seg.rz]}
          castShadow={castShadow}
        >
          <cylinderGeometry args={[seg.rTop, seg.rBot, 0.68, 7]} />
          <meshStandardMaterial color={idx % 2 === 0 ? '#92582c' : '#7c4722'} roughness={0.82} />
        </mesh>
      ))}

      <group ref={canopyRef} position={[0.52, 2.42, 0]}>
        {/* Coconuts cluster */}
        {[
          [0.12, -0.06, 0.08],
          [-0.1, -0.08, 0.1],
          [0.02, -0.07, -0.13],
        ].map(([cx, cy, cz], cIdx) => (
          <mesh key={`coco-${cIdx}`} position={[cx, cy, cz]} geometry={SHARED_COCONUT_GEO}>
            <meshStandardMaterial color="#5c3317" roughness={0.75} />
          </mesh>
        ))}

        {/* Layered arched tropical palm fronds */}
        {frondAngles.map((ang, fIdx) => (
          <group key={`frond-${fIdx}`} rotation={[0, ang, 0]}>
            <mesh
              position={[0.62, 0.14, 0]}
              rotation={[0, 0, -0.22]}
              scale={[1.1, 0.16, 0.36]}
              geometry={SHARED_FROND_BASE_GEO}
            >
              <meshStandardMaterial
                color={fIdx % 2 === 0 ? '#16a34a' : '#22c55e'}
                roughness={0.62}
              />
            </mesh>
            <mesh
              position={[1.12, -0.14, 0]}
              rotation={[0, 0, -0.62]}
              scale={[0.85, 0.12, 0.28]}
              geometry={SHARED_FROND_TIP_GEO}
            >
              <meshStandardMaterial color="#15803d" roughness={0.65} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  )
}

function PottedCornerPalm3D({
  position,
  rotY = 0,
  swayPhase = 0,
}: {
  position: [number, number, number]
  rotY?: number
  swayPhase?: number
}) {
  return (
    <group position={position}>
      {/* Woven wood & terracotta resort planter */}
      <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.58, 0.44, 0.44, 12]} />
        <meshStandardMaterial color="#c27a48" roughness={0.65} />
      </mesh>
      <mesh position={[0, 0.45, 0]} castShadow>
        <cylinderGeometry args={[0.62, 0.6, 0.08, 12]} />
        <meshStandardMaterial color="#a16207" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.43, 0]}>
        <cylinderGeometry args={[0.52, 0.52, 0.06, 12]} />
        <meshStandardMaterial color="#5c3a21" roughness={0.9} />
      </mesh>

      <CoconutPalmTree3D
        position={[0, 0.4, 0]}
        scale={0.86}
        leanAngle={0.14}
        rotY={rotY}
        swayPhase={swayPhase}
        castShadow
        sway
      />
    </group>
  )
}

function BeachLoungerSet3D({
  position,
  rotY = 0,
  cushionColor = '#06b6d4',
  stripeColor = '#f43f5e',
}: {
  position: [number, number, number]
  rotY?: number
  cushionColor?: string
  stripeColor?: string
}) {
  const wedges = 8
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {/* Teak wood sun lounger frame */}
      <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.08, 1.92]} />
        <meshStandardMaterial color="#a16207" roughness={0.6} />
      </mesh>
      {/* Lounger legs */}
      {[
        [-0.38, -0.78],
        [0.38, -0.78],
        [-0.38, 0.78],
        [0.38, 0.78],
      ].map(([lx, lz], i) => (
        <mesh key={`leg-${i}`} position={[lx, 0.08, lz]} castShadow>
          <boxGeometry args={[0.08, 0.16, 0.08]} />
          <meshStandardMaterial color="#78350f" roughness={0.65} />
        </mesh>
      ))}
      {/* Flat mattress cushion */}
      <mesh position={[0, 0.23, 0.24]} castShadow receiveShadow>
        <boxGeometry args={[0.82, 0.08, 1.32]} />
        <meshStandardMaterial color={cushionColor} roughness={0.78} />
      </mesh>
      {/* Tilted backrest */}
      <group position={[0, 0.2, -0.45]} rotation={[-0.58, 0, 0]}>
        <mesh position={[0, 0.03, -0.32]} castShadow>
          <boxGeometry args={[0.82, 0.08, 0.68]} />
          <meshStandardMaterial color={cushionColor} roughness={0.78} />
        </mesh>
        {/* Rolled white towel pillow */}
        <mesh position={[0, 0.11, -0.48]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.08, 0.08, 0.52, 10]} />
          <meshStandardMaterial color="#fffbeb" roughness={0.8} />
        </mesh>
      </group>

      {/* Striped Resort Parasol Umbrella */}
      <group position={[0.68, 0, -0.45]} rotation={[0.08, 0, -0.1]}>
        <mesh position={[0, 0.04, 0]} castShadow>
          <cylinderGeometry args={[0.26, 0.3, 0.08, 12]} />
          <meshStandardMaterial color="#78350f" roughness={0.6} />
        </mesh>
        <mesh position={[0, 1.15, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.045, 2.25, 8]} />
          <meshStandardMaterial color="#d4a373" roughness={0.5} />
        </mesh>
        <group position={[0, 2.22, 0]}>
          {Array.from({ length: wedges }, (_, idx) => {
            const thetaStart = (idx / wedges) * Math.PI * 2
            const thetaLength = (Math.PI * 2) / wedges + 0.01
            return (
              <mesh key={`w-${idx}`} castShadow>
                <cylinderGeometry
                  args={[0.05, 1.32, 0.38, 3, 1, false, thetaStart, thetaLength]}
                />
                <meshStandardMaterial
                  color={idx % 2 === 0 ? stripeColor : '#fffbeb'}
                  roughness={0.58}
                  side={THREE.DoubleSide}
                />
              </mesh>
            )
          })}
          <mesh position={[0, 0.22, 0]}>
            <sphereGeometry args={[0.07, 8, 8]} />
            <meshStandardMaterial color="#eab308" metalness={0.5} roughness={0.3} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

function SurfboardRack3D({ position, rotY = 0 }: { position: [number, number, number]; rotY?: number }) {
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.04, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.15, 0.08, 0.52]} />
        <meshStandardMaterial color="#9a6b3e" roughness={0.68} />
      </mesh>
      {/* Turquoise & coral surfboards */}
      {[
        { x: -0.26, color: '#06b6d4', stripe: '#fde047', rz: 0.06 },
        { x: 0.26, color: '#fb7185', stripe: '#fffbeb', rz: -0.05 },
      ].map((b, i) => (
        <group key={`sb-${i}`} position={[b.x, 0.92, 0]} rotation={[0.14, 0, b.rz]}>
          <mesh scale={[0.32, 1.0, 0.1]} castShadow>
            <sphereGeometry args={[0.92, 12, 12]} />
            <meshStandardMaterial color={b.color} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0, 0.08]} scale={[0.09, 0.95, 0.04]}>
            <sphereGeometry args={[0.9, 8, 8]} />
            <meshStandardMaterial color={b.stripe} roughness={0.3} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function TikiTorchCorner3D({
  position,
  phase = 0,
}: {
  position: [number, number, number]
  phase?: number
}) {
  const flameRef = useRef<THREE.Mesh>(null)

  useFrame(({ clock }) => {
    if (!flameRef.current) return
    const t = clock.elapsedTime * 7 + phase
    const s = 0.88 + Math.sin(t) * 0.14 + Math.cos(t * 1.7) * 0.08
    flameRef.current.scale.set(1, s, 1)
  })

  return (
    <group position={position}>
      <mesh position={[0, 0.06, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.24, 0.12, 10]} />
        <meshStandardMaterial color="#78350f" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.88, 0]} castShadow>
        <cylinderGeometry args={[0.05, 0.065, 1.65, 8]} />
        <meshStandardMaterial color="#9a6b3e" roughness={0.65} />
      </mesh>
      {/* Woven bamboo basket head */}
      <mesh position={[0, 1.74, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.08, 0.26, 8]} />
        <meshStandardMaterial color="#b45309" roughness={0.72} />
      </mesh>
      {/* Animated warm flame */}
      <mesh ref={flameRef} position={[0, 2.02, 0]}>
        <coneGeometry args={[0.11, 0.34, 8]} />
        <meshBasicMaterial color="#fbbf24" toneMapped={false} />
      </mesh>
      <mesh position={[0, 1.96, 0]}>
        <sphereGeometry args={[0.09, 8, 8]} />
        <meshBasicMaterial color="#fb923c" toneMapped={false} />
      </mesh>
    </group>
  )
}

function PierBollardsAndRope3D({ halfSize }: { halfSize: number }) {
  const stepPositions = [-10, -5, 0, 5, 10]
  const sides: { pos: [number, number, number]; rotY: number }[] = [
    { pos: [0, -0.22, -halfSize + 0.35], rotY: 0 },
    { pos: [0, -0.22, halfSize - 0.35], rotY: Math.PI },
    { pos: [halfSize - 0.35, -0.22, 0], rotY: -Math.PI / 2 },
    { pos: [-halfSize + 0.35, -0.22, 0], rotY: Math.PI / 2 },
  ]

  return (
    <group>
      {sides.map((side, sIdx) => (
        <group key={`pier-side-${sIdx}`} position={side.pos} rotation={[0, side.rotY, 0]}>
          {stepPositions.map((px, i) => (
            <group key={`bol-${i}`} position={[px, 0, 0]}>
              <mesh position={[0, 0.22, 0]} castShadow>
                <cylinderGeometry args={[0.085, 0.1, 0.44, 8]} />
                <meshStandardMaterial color="#854d0e" roughness={0.68} />
              </mesh>
              <mesh position={[0, 0.45, 0]}>
                <sphereGeometry args={[0.095, 8, 6]} />
                <meshStandardMaterial color="#d4a373" roughness={0.55} />
              </mesh>
            </group>
          ))}
          {/* Horizontal maritime rope rails connecting bollards */}
          <mesh position={[0, 0.34, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.024, 0.024, 20, 6]} />
            <meshStandardMaterial color="#e7d3b0" roughness={0.85} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function createSculptedHullGeometry(
  halfLen: number,
  halfW: number,
  depth: number,
  sternWidthRatio: number,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape()
  shape.moveTo(0, halfLen)
  shape.bezierCurveTo(
    halfW * 0.42,
    halfLen * 0.68,
    halfW * 0.92,
    halfLen * 0.24,
    halfW,
    -halfLen * 0.18,
  )
  shape.quadraticCurveTo(
    halfW * 0.96,
    -halfLen * 0.72,
    halfW * sternWidthRatio,
    -halfLen,
  )
  shape.lineTo(-halfW * sternWidthRatio, -halfLen)
  shape.quadraticCurveTo(
    -halfW * 0.96,
    -halfLen * 0.72,
    -halfW,
    -halfLen * 0.18,
  )
  shape.bezierCurveTo(
    -halfW * 0.92,
    halfLen * 0.24,
    -halfW * 0.42,
    halfLen * 0.68,
    0,
    halfLen,
  )

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.075,
    bevelSegments: 3,
    curveSegments: 14,
  })
  geo.rotateX(Math.PI / 2)
  geo.translate(0, depth * 0.5, 0)
  geo.computeVertexNormals()
  return geo
}

function createYachtCabinGeometry(): THREE.ExtrudeGeometry {
  const profile = new THREE.Shape()
  profile.moveTo(-0.78, 0)
  profile.lineTo(0.88, 0)
  profile.quadraticCurveTo(0.62, 0.42, 0.22, 0.46)
  profile.lineTo(-0.62, 0.44)
  profile.quadraticCurveTo(-0.78, 0.24, -0.78, 0)

  const geo = new THREE.ExtrudeGeometry(profile, {
    depth: 1.04,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 10,
  })
  geo.center()
  geo.rotateY(-Math.PI / 2)
  geo.computeVertexNormals()
  return geo
}

function createYachtBowRailGeometry(): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.66, 0.14, 0.62),
    new THREE.Vector3(-0.46, 0.26, 1.38),
    new THREE.Vector3(0, 0.3, 1.98),
    new THREE.Vector3(0.46, 0.26, 1.38),
    new THREE.Vector3(0.66, 0.14, 0.62),
  ])
  return new THREE.TubeGeometry(curve, 24, 0.022, 6, false)
}

function createCamberedSailGeometry(
  footLen: number,
  height: number,
  camber: number,
  isJib = false,
): THREE.BufferGeometry {
  const segU = 7
  const segV = 8
  const positions: number[] = []
  const indices: number[] = []

  for (let iv = 0; iv <= segV; iv += 1) {
    const v = iv / segV
    const y = v * height
    // Roach curve for mainsail vs straight taper for jib
    const span = isJib
      ? footLen * (1 - v)
      : footLen * (1 - Math.pow(v, 1.28) * 0.92)
    for (let iu = 0; iu <= segU; iu += 1) {
      const u = iu / segU
      const z = isJib ? (1 - u) * span : -u * span
      const billow = Math.sin(u * Math.PI) * Math.sin(v * Math.PI * 0.9) * camber
      positions.push(billow, y, z)
    }
  }

  for (let iv = 0; iv < segV; iv += 1) {
    for (let iu = 0; iu < segU; iu += 1) {
      const a = iv * (segU + 1) + iu
      const b = a + 1
      const c = a + (segU + 1)
      const d = c + 1
      indices.push(a, b, c, b, d, c)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// Shared med-poly boat geometries (created once for top performance)
const YACHT_HULL_GEO = createSculptedHullGeometry(2.05, 0.82, 0.34, 0.78)
const YACHT_CABIN_GEO = createYachtCabinGeometry()
const YACHT_RAIL_GEO = createYachtBowRailGeometry()

const SAIL_HULL_GEO = createSculptedHullGeometry(1.32, 0.44, 0.22, 0.56)
const SAIL_MAIN_GEO = createCamberedSailGeometry(1.06, 1.82, 0.18, false)
const SAIL_JIB_GEO = createCamberedSailGeometry(0.92, 1.65, 0.13, true)

function MooredYachtDock3D({ position }: { position: [number, number, number] }) {
  const boatRef = useRef<THREE.Group>(null)

  useFrame(({ clock }) => {
    if (!boatRef.current) return
    const t = clock.elapsedTime
    boatRef.current.position.y = -0.18 + Math.sin(t * 1.35) * 0.048
    boatRef.current.rotation.z = Math.sin(t * 1.05) * 0.032
    boatRef.current.rotation.x = Math.cos(t * 0.85) * 0.022
  })

  return (
    <group position={position}>
      {/* Wooden resort jetty extending from right side of deck onto lagoon */}
      <mesh position={[1.4, -0.27, 0]} receiveShadow>
        <boxGeometry args={[3.2, 0.12, 2.25]} />
        <meshStandardMaterial color="#c89966" roughness={0.6} />
      </mesh>
      {[
        [2.75, -0.95],
        [2.75, 0.95],
        [0.95, -0.95],
        [0.95, 0.95],
      ].map(([px, pz], idx) => (
        <mesh key={`dock-post-${idx}`} position={[px, -0.08, pz]} castShadow>
          <cylinderGeometry args={[0.095, 0.115, 0.68, 10]} />
          <meshStandardMaterial color="#78350f" roughness={0.68} />
        </mesh>
      ))}
      {/* Warm pier lantern on jetty tip */}
      <mesh position={[2.75, 0.3, 0.95]}>
        <sphereGeometry args={[0.09, 10, 8]} />
        <meshBasicMaterial color="#fde047" toneMapped={false} />
      </mesh>

      {/* Sculpted Med-Poly Luxury Resort Yacht moored beside jetty */}
      <group ref={boatRef} position={[3.35, -0.18, 2.2]} rotation={[0, -0.32, 0]}>
        {/* Gentle foam waterline wake ring */}
        <mesh position={[0, -0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.52, 1.15, 1]}>
          <ringGeometry args={[1.65, 1.95, 24]} />
          <meshBasicMaterial color="#e0f2fe" transparent opacity={0.42} depthWrite={false} />
        </mesh>

        {/* Sculpted curved white V-hull */}
        <mesh geometry={YACHT_HULL_GEO} castShadow receiveShadow>
          <meshStandardMaterial color="#fffdf7" roughness={0.22} metalness={0.08} />
        </mesh>
        {/* Teal-navy waterline accent stripe wrapping the hull */}
        <mesh
          geometry={YACHT_HULL_GEO}
          position={[0, 0.04, 0]}
          scale={[1.018, 0.26, 1.012]}
        >
          <meshStandardMaterial color="#0284c7" roughness={0.25} metalness={0.18} />
        </mesh>
        {/* Teak wood aft cockpit & foredeck */}
        <mesh
          geometry={YACHT_HULL_GEO}
          position={[0, 0.24, -0.06]}
          scale={[0.84, 0.34, 0.88]}
          receiveShadow
        >
          <meshStandardMaterial color="#c8945e" roughness={0.56} />
        </mesh>

        {/* Streamlined tinted wrap-around cabin superstructure */}
        <mesh geometry={YACHT_CABIN_GEO} position={[0, 0.44, 0.28]} castShadow>
          <meshStandardMaterial color="#0f172a" roughness={0.12} metalness={0.55} />
        </mesh>
        {/* White hardtop sun canopy & radar arch */}
        <mesh
          geometry={YACHT_CABIN_GEO}
          position={[0, 0.67, 0.08]}
          scale={[0.96, 0.22, 0.88]}
          castShadow
        >
          <meshStandardMaterial color="#fffbeb" roughness={0.26} />
        </mesh>
        {/* Mast & glowing anchor beacon */}
        <mesh position={[0, 0.88, -0.25]} rotation={[-0.25, 0, 0]}>
          <cylinderGeometry args={[0.02, 0.03, 0.36, 8]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.75} roughness={0.2} />
        </mesh>
        <mesh position={[0, 1.04, -0.3]}>
          <sphereGeometry args={[0.045, 8, 8]} />
          <meshBasicMaterial color="#fde047" toneMapped={false} />
        </mesh>

        {/* Chrome bow safety rail */}
        <mesh geometry={YACHT_RAIL_GEO} position={[0, 0.22, 0]} castShadow>
          <meshStandardMaterial color="#e2e8f0" metalness={0.82} roughness={0.18} />
        </mesh>

        {/* Cream sun-pad cushion on bow + aft seating bench */}
        <mesh position={[0, 0.34, 0.92]} castShadow>
          <boxGeometry args={[0.74, 0.08, 0.72]} />
          <meshStandardMaterial color="#fef3c7" roughness={0.65} />
        </mesh>
        <mesh position={[0, 0.42, -1.35]} castShadow>
          <boxGeometry args={[1.18, 0.24, 0.42]} />
          <meshStandardMaterial color="#fef3c7" roughness={0.65} />
        </mesh>
        {/* Twin outboard motors on stern transom */}
        {[-0.28, 0.28].map((mx, idx) => (
          <mesh key={`ob-${idx}`} position={[mx, 0.24, -2.05]} castShadow>
            <boxGeometry args={[0.2, 0.34, 0.24]} />
            <meshStandardMaterial color="#334155" roughness={0.32} metalness={0.45} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

interface IslandSpec {
  x: number
  z: number
  radius: number
  rotY: number
  palms: { x: number; z: number; scale: number; lean: number; rotY: number }[]
  hasTikiHut?: boolean
  hasLighthouse?: boolean
}

function TropicalIsland3D({ spec, index }: { spec: IslandSpec; index: number }) {
  return (
    <group position={[spec.x, -0.34, spec.z]} rotation={[0, spec.rotY, 0]}>
      {/* Shoreline white surf foam ring */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[spec.radius * 0.94, spec.radius * 1.16, 24]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.58} depthWrite={false} />
      </mesh>
      {/* Golden sand beach mound */}
      <mesh position={[0, 0.18, 0]} scale={[1, 0.28, 0.88]}>
        <sphereGeometry args={[spec.radius, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
        <meshStandardMaterial color="#f5d08a" roughness={0.85} />
      </mesh>
      {/* Lush green tropical grass hill */}
      <mesh
        position={[spec.radius * 0.08, 0.42, 0]}
        scale={[1, 0.42, 0.85]}
      >
        <sphereGeometry args={[spec.radius * 0.66, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
        <meshStandardMaterial color="#22c55e" roughness={0.78} />
      </mesh>
      {/* Secondary boulder outcrop */}
      <mesh position={[-spec.radius * 0.52, 0.32, spec.radius * 0.22]}>
        <dodecahedronGeometry args={[spec.radius * 0.22, 0]} />
        <meshStandardMaterial color="#78716c" roughness={0.85} />
      </mesh>

      {/* Coconut Palm Trees */}
      {spec.palms.map((p, pIdx) => (
        <CoconutPalmTree3D
          key={`p-${pIdx}`}
          position={[p.x, 0.85, p.z]}
          scale={p.scale}
          leanAngle={p.lean}
          rotY={p.rotY}
          swayPhase={index * 1.7 + pIdx * 0.9}
        />
      ))}

      {/* Cute Thatched Tiki Cabana */}
      {spec.hasTikiHut && (
        <group position={[0.4, 0.82, 0.3]}>
          <mesh position={[0, 0.36, 0]}>
            <boxGeometry args={[1.1, 0.72, 1.0]} />
            <meshStandardMaterial color="#fde68a" roughness={0.75} />
          </mesh>
          <mesh position={[0, 0.96, 0]} rotation={[0, Math.PI / 4, 0]}>
            <coneGeometry args={[1.05, 0.75, 4]} />
            <meshStandardMaterial color="#b45309" roughness={0.82} />
          </mesh>
        </group>
      )}

      {/* Coastal Red & White Lighthouse */}
      {spec.hasLighthouse && (
        <group position={[0.2, 0.92, -0.2]}>
          <mesh position={[0, 0.6, 0]}>
            <cylinderGeometry args={[0.32, 0.48, 1.2, 12]} />
            <meshStandardMaterial color="#fffbeb" roughness={0.5} />
          </mesh>
          <mesh position={[0, 1.4, 0]}>
            <cylinderGeometry args={[0.28, 0.32, 0.45, 12]} />
            <meshStandardMaterial color="#ef4444" roughness={0.45} />
          </mesh>
          <mesh position={[0, 1.78, 0]}>
            <cylinderGeometry args={[0.24, 0.24, 0.32, 10]} />
            <meshBasicMaterial color="#fef08a" toneMapped={false} />
          </mesh>
          <mesh position={[0, 2.08, 0]}>
            <coneGeometry args={[0.34, 0.32, 12]} />
            <meshStandardMaterial color="#ef4444" roughness={0.45} />
          </mesh>
        </group>
      )}
    </group>
  )
}

function CruisingSailboats3D() {
  const boatRefs = useRef<(THREE.Group | null)[]>([])
  const boats = useMemo(
    () => [
      { radius: 22.8, speed: 0.052, phase: 0.4, hull: '#fffdf7', trim: '#0284c7', sail: '#f43f5e' },
      { radius: 25.8, speed: -0.042, phase: 2.3, hull: '#f0f9ff', trim: '#0d9488', sail: '#fbbf24' },
      { radius: 28.0, speed: 0.036, phase: 4.1, hull: '#fffdf7', trim: '#e11d48', sail: '#06b6d4' },
      { radius: 24.2, speed: -0.046, phase: 5.4, hull: '#fefce8', trim: '#1d4ed8', sail: '#fb923c' },
    ],
    [],
  )

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    for (let i = 0; i < boats.length; i += 1) {
      const grp = boatRefs.current[i]
      if (!grp) continue
      const b = boats[i]
      const a = b.phase + t * b.speed
      const x = Math.cos(a) * b.radius
      const z = Math.sin(a) * b.radius
      const vx = -Math.sin(a) * b.speed
      const vz = Math.cos(a) * b.speed
      grp.position.set(x, -0.3 + Math.sin(t * 1.55 + i) * 0.038, z)
      // Orient pointed bow (+Z) cleanly along velocity tangent
      grp.rotation.y = Math.atan2(vx, vz)
      grp.rotation.z = (b.speed >= 0 ? -0.075 : 0.075) + Math.sin(t * 1.35 + i) * 0.035
    }
  })

  return (
    <group>
      {boats.map((b, i) => (
        <group
          key={`sail-${i}`}
          ref={(el) => {
            boatRefs.current[i] = el
          }}
        >
          {/* Trailing V-wake foam widening behind stern */}
          <mesh position={[0, -0.015, -1.95]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 0.02]}>
            <coneGeometry args={[0.52, 1.75, 4]} />
            <meshBasicMaterial color="#e0f2fe" transparent opacity={0.34} depthWrite={false} />
          </mesh>

          {/* Sculpted sailing hull + waterline trim + teak deck */}
          <mesh geometry={SAIL_HULL_GEO}>
            <meshStandardMaterial color={b.hull} roughness={0.26} metalness={0.06} />
          </mesh>
          <mesh geometry={SAIL_HULL_GEO} position={[0, 0.03, 0]} scale={[1.025, 0.28, 1.015]}>
            <meshStandardMaterial color={b.trim} roughness={0.3} />
          </mesh>
          <mesh geometry={SAIL_HULL_GEO} position={[0, 0.16, -0.05]} scale={[0.8, 0.3, 0.86]}>
            <meshStandardMaterial color="#c8945e" roughness={0.58} />
          </mesh>

          {/* Raised cockpit cabin coachroof */}
          <mesh position={[0, 0.28, 0.05]}>
            <boxGeometry args={[0.42, 0.16, 0.72]} />
            <meshStandardMaterial color="#ffffff" roughness={0.3} />
          </mesh>

          {/* Mast, horizontal boom & bowsprit */}
          <mesh position={[0, 1.18, 0.15]}>
            <cylinderGeometry args={[0.024, 0.035, 1.98, 8]} />
            <meshStandardMaterial color="#9a6b3e" roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.44, -0.38]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.018, 0.022, 1.12, 8]} />
            <meshStandardMaterial color="#78350f" roughness={0.6} />
          </mesh>

          {/* Wind-cambered Mainsail + Front Jib Sail */}
          <mesh geometry={SAIL_MAIN_GEO} position={[0, 0.44, 0.15]}>
            <meshStandardMaterial color={b.sail} roughness={0.55} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={SAIL_JIB_GEO} position={[0, 0.38, 0.2]}>
            <meshStandardMaterial color="#fffdf7" roughness={0.55} side={THREE.DoubleSide} />
          </mesh>

          {/* Masthead fluttering pennant */}
          <mesh position={[0, 2.16, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.05, 0.28, 3]} />
            <meshBasicMaterial color="#fde047" />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function GlidingSeagulls3D() {
  const flockRef = useRef<(THREE.Group | null)[]>([])
  const wingLeftRefs = useRef<(THREE.Mesh | null)[]>([])
  const wingRightRefs = useRef<(THREE.Mesh | null)[]>([])

  const birds = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => ({
        radius: 17 + (i % 3) * 4.5,
        y: 9.2 + (i % 3) * 1.4,
        speed: 0.14 + (i % 2) * 0.04,
        phase: (i / 7) * Math.PI * 2,
      })),
    [],
  )

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    for (let i = 0; i < birds.length; i += 1) {
      const grp = flockRef.current[i]
      if (!grp) continue
      const b = birds[i]
      const a = b.phase + t * b.speed
      grp.position.set(Math.cos(a) * b.radius, b.y + Math.sin(t * 1.3 + i) * 0.35, Math.sin(a) * b.radius)
      grp.rotation.y = -a
      const flap = Math.sin(t * 5.2 + i * 1.3) * 0.42
      if (wingLeftRefs.current[i]) wingLeftRefs.current[i]!.rotation.z = flap
      if (wingRightRefs.current[i]) wingRightRefs.current[i]!.rotation.z = -flap
    }
  })

  return (
    <group>
      {birds.map((_, i) => (
        <group
          key={`gull-${i}`}
          ref={(el) => {
            flockRef.current[i] = el
          }}
        >
          <mesh>
            <boxGeometry args={[0.14, 0.08, 0.42]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh
            ref={(el) => {
              wingLeftRefs.current[i] = el
            }}
            position={[-0.24, 0.02, 0]}
          >
            <boxGeometry args={[0.42, 0.03, 0.18]} />
            <meshBasicMaterial color="#f8fafc" />
          </mesh>
          <mesh
            ref={(el) => {
              wingRightRefs.current[i] = el
            }}
            position={[0.24, 0.02, 0]}
          >
            <boxGeometry args={[0.42, 0.03, 0.18]} />
            <meshBasicMaterial color="#f8fafc" />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function createVolcanicRangeGeometry(
  seed: number,
  width: number,
  depth: number,
  maxHeight: number,
): THREE.BufferGeometry {
  const segX = 28
  const segZ = 24
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ)
  geo.rotateX(-Math.PI / 2)

  const pos = geo.attributes.position as THREE.BufferAttribute
  const colors = new Float32Array(pos.count * 3)
  const cJungle = new THREE.Color('#355e4f')
  const cRock = new THREE.Color('#64526b')
  const cPeak = new THREE.Color('#a47a7d')
  const cTmp = new THREE.Color()

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const nx = x / (width * 0.5)
    const nz = z / (depth * 0.5)
    const r = Math.hypot(nx * 0.92, nz * 1.08)

    if (r >= 1) {
      pos.setY(i, -0.8)
      cTmp.copy(cJungle)
    } else {
      const envelope = Math.pow(Math.max(0, 1 - r * r), 1.45)
      // Asymmetric twin-peak volcanic silhouette + secondary shoulder
      const peakA = Math.exp(-((nx + 0.16) ** 2 * 5.2 + (nz + 0.05) ** 2 * 7.5))
      const peakB = 0.72 * Math.exp(-((nx - 0.34) ** 2 * 6.5 + (nz - 0.08) ** 2 * 8.0))
      // Multi-octave ridged erosion gullies
      const r1 = 1 - Math.abs(Math.sin(nx * 4.8 + seed * 1.3 + Math.cos(nz * 4.2) * 0.9))
      const r2 = 1 - Math.abs(Math.sin(nz * 7.4 - nx * 3.6 + seed * 2.1))
      const ridgeDetail = 0.55 + 0.32 * Math.pow(r1, 1.5) + 0.18 * r2

      const h = (envelope * 0.45 + (peakA + peakB) * 0.85) * ridgeDetail * maxHeight - 0.35
      pos.setY(i, h)

      const hNorm = THREE.MathUtils.clamp((h + 0.2) / maxHeight, 0, 1)
      if (hNorm < 0.3) {
        cTmp.copy(cJungle).lerp(cRock, hNorm / 0.3)
      } else if (hNorm < 0.68) {
        cTmp.copy(cRock).lerp(cPeak, (hNorm - 0.3) / 0.38)
      } else {
        cTmp.copy(cPeak)
      }
    }

    colors[i * 3] = cTmp.r
    colors[i * 3 + 1] = cTmp.g
    colors[i * 3 + 2] = cTmp.b
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}

const VOLCANO_RANGE_A = createVolcanicRangeGeometry(1.2, 46, 26, 13.8)
const VOLCANO_RANGE_B = createVolcanicRangeGeometry(3.7, 52, 28, 11.8)
const VOLCANO_RANGE_C = createVolcanicRangeGeometry(6.4, 42, 24, 10.6)

function SunsetHorizonBackdrop3D() {
  const skyTex = useMemo(() => getSunsetSkyTexture(), [])
  const sunGlowTex = useMemo(() => getSunsetGlowTexture(), [])
  const waterReflTex = useMemo(() => getSunWaterReflectionTexture(), [])
  const cloudRefs = useRef<(THREE.Group | null)[]>([])

  const clouds = useMemo(
    () => [
      { pos: [-42, 16, -64] as [number, number, number], scale: 1.45, speed: 0.008 },
      { pos: [6, 18.5, -72] as [number, number, number], scale: 1.75, speed: 0.006 },
      { pos: [38, 15, -58] as [number, number, number], scale: 1.35, speed: 0.009 },
      { pos: [60, 17, -14] as [number, number, number], scale: 1.5, speed: 0.007 },
      { pos: [36, 16, 56] as [number, number, number], scale: 1.45, speed: 0.008 },
      { pos: [-28, 17, 60] as [number, number, number], scale: 1.55, speed: 0.007 },
      { pos: [-62, 15, 12] as [number, number, number], scale: 1.4, speed: 0.009 },
    ],
    [],
  )

  const mountainRanges = useMemo(
    () => [
      { pos: [-44, -0.35, -74] as [number, number, number], rotY: 0.25, geo: VOLCANO_RANGE_A },
      { pos: [8, -0.35, -80] as [number, number, number], rotY: -0.35, geo: VOLCANO_RANGE_B },
      { pos: [58, -0.35, -48] as [number, number, number], rotY: -1.1, geo: VOLCANO_RANGE_C },
      { pos: [68, -0.35, 22] as [number, number, number], rotY: -2.0, geo: VOLCANO_RANGE_B },
      { pos: [-2, -0.35, 76] as [number, number, number], rotY: 3.1, geo: VOLCANO_RANGE_C },
      { pos: [-66, -0.35, 24] as [number, number, number], rotY: 1.45, geo: VOLCANO_RANGE_A },
    ],
    [],
  )

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    for (let i = 0; i < clouds.length; i += 1) {
      const grp = cloudRefs.current[i]
      if (!grp) continue
      const c = clouds[i]
      grp.position.x = c.pos[0] + Math.sin(t * c.speed * 10 + i) * 3.5
    }
  })

  return (
    <group>
      {/* Realistic Tropical Golden-Hour Sky Dome */}
      <mesh position={[0, -4, 0]}>
        <sphereGeometry args={[152, 32, 20]} />
        <meshBasicMaterial map={skyTex} side={THREE.BackSide} fog={false} depthWrite={false} />
      </mesh>

      {/* Soft Radial Sunset Sun & Atmospheric Glow positioned behind mountain silhouettes */}
      <sprite position={[-22, 12.2, -104]} scale={[44, 44, 1]}>
        <spriteMaterial
          map={sunGlowTex}
          transparent
          depthWrite={false}
          fog={false}
          toneMapped={false}
        />
      </sprite>

      {/* Broken Shimmering Golden Sun Reflection across lagoon waves */}
      <mesh position={[-11, -0.324, -38]} rotation={[-Math.PI / 2, 0, -0.28]}>
        <planeGeometry args={[16, 52]} />
        <meshBasicMaterial
          map={waterReflTex}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Sculpted Ridged Volcanic Island Ranges receiving golden-hour directional sunlight */}
      {mountainRanges.map((m, idx) => (
        <mesh
          key={`volc-${idx}`}
          geometry={m.geo}
          position={m.pos}
          rotation={[0, m.rotY, 0]}
          receiveShadow
        >
          <meshStandardMaterial vertexColors roughness={0.92} metalness={0.02} />
        </mesh>
      ))}

      {/* Softly shaded multi-puff Cumulus Clouds catching sunset warmth */}
      {clouds.map((c, i) => (
        <group
          key={`cloud-${i}`}
          ref={(el) => {
            cloudRefs.current[i] = el
          }}
          position={c.pos}
          scale={c.scale}
        >
          <mesh position={[0, 0, 0]}>
            <sphereGeometry args={[2.3, 12, 10]} />
            <meshStandardMaterial color="#fff4ea" emissive="#fb923c" emissiveIntensity={0.22} roughness={0.95} />
          </mesh>
          <mesh position={[-2.2, -0.35, 0.3]}>
            <sphereGeometry args={[1.7, 12, 10]} />
            <meshStandardMaterial color="#ffe8d8" emissive="#f472b6" emissiveIntensity={0.16} roughness={0.95} />
          </mesh>
          <mesh position={[2.3, -0.28, -0.2]}>
            <sphereGeometry args={[1.8, 12, 10]} />
            <meshStandardMaterial color="#ffe8d8" emissive="#fb923c" emissiveIntensity={0.18} roughness={0.95} />
          </mesh>
          <mesh position={[0.7, 0.72, 0.1]}>
            <sphereGeometry args={[1.65, 12, 10]} />
            <meshStandardMaterial color="#fffaf4" emissive="#fde047" emissiveIntensity={0.16} roughness={0.95} />
          </mesh>
          <mesh position={[-1.0, 0.55, -0.25]}>
            <sphereGeometry args={[1.4, 12, 10]} />
            <meshStandardMaterial color="#fff7ed" emissive="#fb923c" emissiveIntensity={0.15} roughness={0.95} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

export const TropicalResort3D = memo(function TropicalResort3D({
  deckHalf = 15.5,
}: {
  deckHalf?: number
}) {
  const islandRefs = useRef<(THREE.Group | null)[]>([])

  const islands = useMemo<
    { spec: IslandSpec; bounds: THREE.Sphere }[]
  >(() => {
    const specs: IslandSpec[] = [
      {
        x: -24,
        z: -25,
        radius: 4.4,
        rotY: 0.4,
        hasTikiHut: true,
        palms: [
          { x: -1.4, z: -0.9, scale: 1.15, lean: 0.18, rotY: 0.5 },
          { x: 1.6, z: -1.1, scale: 0.92, lean: 0.22, rotY: 2.3 },
          { x: -0.4, z: 1.5, scale: 0.85, lean: 0.16, rotY: 4.1 },
        ],
      },
      {
        x: 22,
        z: -27,
        radius: 3.9,
        rotY: 1.1,
        hasLighthouse: true,
        palms: [
          { x: -1.2, z: 0.8, scale: 1.05, lean: 0.2, rotY: 1.2 },
          { x: 1.4, z: 0.6, scale: 0.88, lean: 0.15, rotY: 3.8 },
        ],
      },
      {
        x: -31,
        z: 10,
        radius: 4.0,
        rotY: 2.1,
        palms: [
          { x: 0.3, z: -0.8, scale: 1.18, lean: 0.22, rotY: 0.9 },
          { x: -1.4, z: 0.7, scale: 0.9, lean: 0.18, rotY: 3.1 },
          { x: 1.4, z: 0.9, scale: 0.96, lean: 0.14, rotY: 5.0 },
        ],
      },
      {
        x: 29,
        z: 16,
        radius: 3.6,
        rotY: 3.4,
        hasTikiHut: true,
        palms: [
          { x: -0.9, z: -0.8, scale: 1.08, lean: 0.2, rotY: 1.9 },
          { x: 1.1, z: 0.7, scale: 0.88, lean: 0.16, rotY: 4.5 },
        ],
      },
      {
        x: -8,
        z: 33,
        radius: 4.2,
        rotY: 0.8,
        palms: [
          { x: -1.3, z: -0.6, scale: 1.1, lean: 0.19, rotY: 2.4 },
          { x: 1.2, z: -0.9, scale: 0.95, lean: 0.15, rotY: 0.3 },
        ],
      },
      {
        x: 6,
        z: -39,
        radius: 4.8,
        rotY: 4.2,
        palms: [
          { x: -1.5, z: -0.4, scale: 1.2, lean: 0.22, rotY: 1.1 },
          { x: 1.4, z: 0.3, scale: 1.0, lean: 0.18, rotY: 3.9 },
          { x: 0.1, z: -1.5, scale: 0.9, lean: 0.15, rotY: 5.2 },
        ],
      },
    ]

    return specs.map((spec) => ({
      spec,
      bounds: new THREE.Sphere(new THREE.Vector3(spec.x, 2.2, spec.z), spec.radius + 3.5),
    }))
  }, [])

  const scratch = useMemo(
    () => ({
      projScreen: new THREE.Matrix4(),
      frustum: new THREE.Frustum(),
      camDir: new THREE.Vector3(),
      toIsland: new THREE.Vector3(),
      lastCamPos: new THREE.Vector3(Infinity, Infinity, Infinity),
      lastCamQuat: new THREE.Quaternion(),
    }),
    [],
  )

  useFrame(({ camera }) => {
    if (
      camera.position.distanceToSquared(scratch.lastCamPos) < 1e-4 &&
      Math.abs(camera.quaternion.dot(scratch.lastCamQuat)) > 0.999995
    ) {
      return
    }
    scratch.lastCamPos.copy(camera.position)
    scratch.lastCamQuat.copy(camera.quaternion)
    camera.updateMatrixWorld()
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
    scratch.projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    scratch.frustum.setFromProjectionMatrix(scratch.projScreen)
    camera.getWorldDirection(scratch.camDir)
    const camDistToCenter = camera.position.length()

    for (let i = 0; i < islands.length; i += 1) {
      const grp = islandRefs.current[i]
      if (!grp) continue
      const isl = islands[i]
      scratch.toIsland.subVectors(isl.bounds.center, camera.position)
      const dist = scratch.toIsland.length()
      const inFront =
        dist < isl.bounds.radius || scratch.toIsland.dot(scratch.camDir) > -isl.bounds.radius
      const blocksBoard = camDistToCenter > 25 && dist < camDistToCenter * 0.62
      grp.visible = inFront && !blocksBoard && scratch.frustum.intersectsSphere(isl.bounds)
    }
  })

  const torchOffset = deckHalf - 0.55

  return (
    <group>
      {/* Gentle shoreline white-turquoise surf glow framing the resort pier */}
      <mesh position={[0, -0.328, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 4]}>
        <ringGeometry args={[deckHalf * 1.414, deckHalf * 1.47, 4]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.38} depthWrite={false} />
      </mesh>

      {/* Low wooden pier bollards & maritime rope border */}
      <PierBollardsAndRope3D halfSize={deckHalf} />

      {/* 4 Warm Tiki Torches at pier corners */}
      {(
        [
          [-torchOffset, -0.22, -torchOffset],
          [torchOffset, -0.22, -torchOffset],
          [-torchOffset, -0.22, torchOffset],
          [torchOffset, -0.22, torchOffset],
        ] as [number, number, number][]
      ).map((pos, idx) => (
        <TikiTorchCorner3D key={`torch-${idx}`} position={pos} phase={idx * 1.4} />
      ))}

      {/* Potted Corner Palm Trees framing the resort deck cleanly outside the board mat */}
      <PottedCornerPalm3D position={[-13.4, -0.22, -13.2]} rotY={0.5} swayPhase={0} />
      <PottedCornerPalm3D position={[13.4, -0.22, -13.2]} rotY={2.4} swayPhase={1.4} />
      <PottedCornerPalm3D position={[-13.4, -0.22, 13.2]} rotY={4.2} swayPhase={2.8} />
      <PottedCornerPalm3D position={[13.4, -0.22, 13.2]} rotY={5.6} swayPhase={4.1} />

      {/* Two Sunlit Resort Beach Lounger + Striped Parasol Sets along wide deck margins */}
      <BeachLoungerSet3D
        position={[-13.4, -0.22, 5.2]}
        rotY={Math.PI / 2 - 0.15}
        cushionColor="#06b6d4"
        stripeColor="#f43f5e"
      />
      <BeachLoungerSet3D
        position={[13.4, -0.22, -5.6]}
        rotY={-Math.PI / 2 + 0.18}
        cushionColor="#fb923c"
        stripeColor="#0ea5e9"
      />

      {/* Surfboard rack on back-left deck edge */}
      <SurfboardRack3D position={[-13.5, -0.22, -5.4]} rotY={Math.PI / 2} />

      {/* Side Boat Jetty & Bobbing Speedboat moored on right edge */}
      <MooredYachtDock3D position={[deckHalf - 0.1, 0, 4.2]} />

      {/* Surrounding Tropical Islands with Camera-POV Frustum Culling */}
      {islands.map((isl, idx) => (
        <group
          key={`island-${idx}`}
          ref={(el) => {
            islandRefs.current[idx] = el
          }}
        >
          <TropicalIsland3D spec={isl.spec} index={idx} />
        </group>
      ))}

      {/* Cruising Lagoon Sailboats, Circling Seagulls & Sunset Horizon */}
      <CruisingSailboats3D />
      <GlidingSeagulls3D />
      <SunsetHorizonBackdrop3D />
    </group>
  )
})
