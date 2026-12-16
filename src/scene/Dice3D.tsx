import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { soundFX } from '../audio/soundEffects'
import {
  DEFAULT_DICE_SKIN,
  getDiceSkinMeta,
  type DiceSkinDefinition,
  type DiceSkinId,
} from '../engine'
import { useGameStore } from '../store/gameStore'

const PIP_LAYOUTS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [
    [-0.118, -0.118],
    [0.118, 0.118],
  ],
  3: [
    [-0.118, -0.118],
    [0, 0],
    [0.118, 0.118],
  ],
  4: [
    [-0.118, -0.118],
    [0.118, -0.118],
    [-0.118, 0.118],
    [0.118, 0.118],
  ],
  5: [
    [-0.118, -0.118],
    [0.118, -0.118],
    [0, 0],
    [-0.118, 0.118],
    [0.118, 0.118],
  ],
  6: [
    [-0.118, -0.128],
    [0.118, -0.128],
    [-0.118, 0],
    [0.118, 0],
    [-0.118, 0.128],
    [0.118, 0.128],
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

const CORNER_SIGNS: [number, number, number][] = [
  [-1, -1, -1],
  [1, -1, -1],
  [-1, 1, -1],
  [1, 1, -1],
  [-1, -1, 1],
  [1, -1, 1],
  [-1, 1, 1],
  [1, 1, 1],
]

// Subdivided BoxGeometry inflated into a mathematical RoundedBox so all 6 Box face groups (+X,-X,+Y,-Y,+Z,-Z)
// and full-bleed 0..1 planar UVs wrap seamlessly over the beveled cube edges.
function createRoundedTexturedDiceGeometry(segments = 12, radius = 0.14): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(1, 1, 1, segments, segments, segments)
  const posAttr = geo.attributes.position
  const normAttr = geo.attributes.normal
  const inner = 0.5 - radius
  const v = new THREE.Vector3()
  const clamped = new THREE.Vector3()
  const dir = new THREE.Vector3()

  for (let i = 0; i < posAttr.count; i += 1) {
    v.fromBufferAttribute(posAttr, i)
    clamped.set(
      THREE.MathUtils.clamp(v.x, -inner, inner),
      THREE.MathUtils.clamp(v.y, -inner, inner),
      THREE.MathUtils.clamp(v.z, -inner, inner),
    )
    dir.subVectors(v, clamped)
    if (dir.lengthSq() > 1e-8) {
      dir.normalize()
      posAttr.setXYZ(
        i,
        clamped.x + dir.x * radius,
        clamped.y + dir.y * radius,
        clamped.z + dir.z * radius,
      )
      normAttr.setXYZ(i, dir.x, dir.y, dir.z)
    }
  }
  posAttr.needsUpdate = true
  normAttr.needsUpdate = true
  geo.computeBoundingSphere()
  return geo
}

const SHARED_TEXTURED_DICE_GEO = createRoundedTexturedDiceGeometry(20, 0.215)
const diceTextureLoader = new THREE.TextureLoader()
const diceMaterialsCache = new Map<string, THREE.MeshPhysicalMaterial[]>()
// Three.js BoxGeometry material groups: [+X, -X, +Y, -Y, +Z, -Z] -> dice values [3, 4, 1, 6, 2, 5]
const BOX_GROUP_FACE_VALUES = [3, 4, 1, 6, 2, 5] as const

function getTexturedDiceMaterials(skin: DiceSkinDefinition): THREE.MeshPhysicalMaterial[] | null {
  if (!skin.faceTextureBasePath) return null
  const ext = skin.faceTextureExt ?? 'png'
  const cacheKey = `${skin.id}:${skin.faceTextureBasePath}:${ext}`
  const cached = diceMaterialsCache.get(cacheKey)
  if (cached) return cached

  const isPoring = skin.id === 'poring'
  const isDragon = skin.id === 'dragon'
  const isFuture = skin.id === 'future'
  const isFirstPlace = skin.id === 'first_place'
  const isConqueror = skin.id === 'conqueror'
  const mats = BOX_GROUP_FACE_VALUES.map((faceVal) => {
    const tex = diceTextureLoader.load(`${skin.faceTextureBasePath}/face-${faceVal}.${ext}`)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    tex.wrapS = THREE.ClampToEdgeWrapping
    tex.wrapT = THREE.ClampToEdgeWrapping
    return new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: tex,
      roughness: isPoring
        ? 0.08
        : isDragon
          ? 0.28
          : isFuture
            ? 0.22
            : isFirstPlace
              ? 0.16
              : isConqueror
                ? 0.34
                : Math.max(0.12, skin.roughness),
      metalness: isDragon
        ? 0.32
        : isFuture
          ? 0.36
          : isFirstPlace
            ? 0.34
            : isConqueror
              ? 0.45
              : Math.min(0.25, skin.metalness),
      clearcoat: isDragon
        ? 0.55
        : isFuture
          ? 0.85
          : isFirstPlace
            ? 0.92
            : isConqueror
              ? 0.35
              : skin.clearcoat,
      clearcoatRoughness: isPoring ? 0.05 : isDragon || isConqueror ? 0.22 : isFuture ? 0.1 : 0.08,
      emissive: isPoring
        ? '#fbcfe8'
        : isDragon || isConqueror
          ? '#fb923c'
          : isFuture
            ? '#38bdf8'
            : isFirstPlace
              ? '#fef08a'
              : '#ffffff',
      emissiveMap: tex,
      emissiveIntensity: isPoring
        ? 0.08
        : isDragon
          ? 0.34
          : isFuture
            ? 0.36
            : isFirstPlace
              ? 0.16
              : isConqueror
                ? 0.42
                : 0.24,
      alphaTest: isPoring ? 0.18 : 0,
    })
  })
  diceMaterialsCache.set(cacheKey, mats)
  return mats
}

// Custom extruded 3D Golden Crescent Moon & 4-Point Star geometries for Magic Moon die
function createCrescentMoonGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape()
  const R = 0.056
  shape.absarc(0, 0, R, -Math.PI * 0.42, Math.PI * 0.42, false)
  shape.absarc(0.025, 0, R * 0.78, Math.PI * 0.44, -Math.PI * 0.44, true)
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 2,
    curveSegments: 14,
  })
  geo.center()
  return geo
}

function createFourPointStarGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape()
  const outer = 0.032
  const inner = 0.011
  for (let i = 0; i < 8; i += 1) {
    const r = i % 2 === 0 ? outer : inner
    const a = (i / 8) * Math.PI * 2
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.006,
    bevelEnabled: false,
  })
  geo.center()
  return geo
}

const SHARED_MOON_GEO = createCrescentMoonGeometry()
const SHARED_STAR_GEO = createFourPointStarGeometry()
const SHARED_GOLD_MAT = new THREE.MeshStandardMaterial({
  color: '#fde047',
  emissive: '#f59e0b',
  emissiveIntensity: 0.55,
  metalness: 0.85,
  roughness: 0.18,
})

// Face orientation placements for floating ornaments on the 6 faces
const FACE_PLACEMENTS: { pos: [number, number, number]; rot: [number, number, number] }[] = [
  { pos: [0, 1, 0], rot: [-Math.PI / 2, 0, 0] },
  { pos: [0, -1, 0], rot: [Math.PI / 2, 0, 0] },
  { pos: [0, 0, 1], rot: [0, 0, 0] },
  { pos: [0, 0, -1], rot: [0, Math.PI, 0] },
  { pos: [1, 0, 0], rot: [0, Math.PI / 2, 0] },
  { pos: [-1, 0, 0], rot: [0, -Math.PI / 2, 0] },
]

function DieFace({
  value,
  position,
  rotation,
  skin,
  scaleFactor,
}: {
  value: number
  position: [number, number, number]
  rotation: [number, number, number]
  skin: DiceSkinDefinition
  scaleFactor: number
}) {
  const pips = PIP_LAYOUTS[value]
  const isHighlight = value === 1 || value === 4
  const pipColor = isHighlight ? skin.pipColorHighlight : skin.pipColorPrimary
  const pipRadius = (value === 1 ? 0.068 : 0.048) * scaleFactor
  const emissive = skin.pipEmissive ?? '#000000'
  const emissiveIntensity = skin.pipEmissiveIntensity ?? 0

  return (
    <group position={position} rotation={rotation}>
      {pips.map(([rawPx, rawPy], idx) => {
        const px = rawPx * scaleFactor
        const py = rawPy * scaleFactor
        return (
          <group key={idx} position={[px, py, 0]}>
            <mesh position={[0, 0, -0.002 * scaleFactor]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[pipRadius * 1.18, pipRadius * 1.18, 0.01 * scaleFactor, 16]} />
              <meshStandardMaterial
                color={skin.accentColor}
                metalness={skin.id === 'magic_moon' || skin.id === 'first_place' ? 0.78 : 0.15}
                roughness={skin.id === 'magic_moon' || skin.id === 'first_place' ? 0.22 : 0.5}
              />
            </mesh>
            {skin.pipStyle === 'square' ? (
              <mesh position={[0, 0, 0.003 * scaleFactor]}>
                <boxGeometry args={[pipRadius * 1.65, pipRadius * 1.65, 0.016 * scaleFactor]} />
                <meshPhysicalMaterial
                  color={pipColor}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                  roughness={0.18}
                  metalness={0.12}
                  clearcoat={0.75}
                />
              </mesh>
            ) : skin.pipStyle === 'diamond' ? (
              <mesh position={[0, 0, 0.003 * scaleFactor]} rotation={[0, 0, Math.PI / 4]}>
                <boxGeometry args={[pipRadius * 1.55, pipRadius * 1.55, 0.018 * scaleFactor]} />
                <meshPhysicalMaterial
                  color={pipColor}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                  roughness={0.12}
                  metalness={0.22}
                  clearcoat={0.85}
                />
              </mesh>
            ) : (
              <mesh position={[0, 0, 0.003 * scaleFactor]} scale={[1, 1, 0.42]}>
                <sphereGeometry args={[pipRadius, 16, 10]} />
                <meshPhysicalMaterial
                  color={pipColor}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                  roughness={0.14}
                  metalness={0.08}
                  clearcoat={0.85}
                />
              </mesh>
            )}
          </group>
        )
      })}
    </group>
  )
}

function MagicMoonOrnaments({ size }: { size: number }) {
  const s = size / 0.56
  const innerSize = size * 0.82
  const layerOffset = size * 0.445
  const cornerDist = size / 2 - 0.036 * s

  return (
    <group>
      {/* Inner deep cosmic violet nebula core visible through the translucent crystal shell */}
      <RoundedBox args={[innerSize, innerSize, innerSize]} radius={0.065 * s} smoothness={4}>
        <meshStandardMaterial
          color="#2e1065"
          emissive="#581c87"
          emissiveIntensity={0.65}
          roughness={0.25}
          metalness={0.15}
        />
      </RoundedBox>

      {/* Subtle golden corner star studs */}
      {CORNER_SIGNS.map(([sx, sy, sz], idx) => (
        <mesh
          key={`mm-star-corner-${idx}`}
          geometry={SHARED_STAR_GEO}
          material={SHARED_GOLD_MAT}
          position={[sx * cornerDist, sy * cornerDist, sz * cornerDist]}
          scale={s * 0.72}
          dispose={null}
        />
      ))}

      {/* Golden Crescent Moons & Sparkle Stars suspended inside the 6 crystal faces */}
      {FACE_PLACEMENTS.map((face, fIdx) => (
        <group
          key={`mm-face-${fIdx}`}
          position={[face.pos[0] * layerOffset, face.pos[1] * layerOffset, face.pos[2] * layerOffset]}
          rotation={face.rot}
        >
          {/* Twin golden crescent moons framing top & bottom open gaps of each face (never blocked by pips 1-6) */}
          <mesh
            geometry={SHARED_MOON_GEO}
            material={SHARED_GOLD_MAT}
            position={[-0.045 * s, 0.165 * s, 0]}
            rotation={[0, 0, -0.45 + fIdx * 0.25]}
            scale={s * 0.88}
            dispose={null}
          />
          <mesh
            geometry={SHARED_MOON_GEO}
            material={SHARED_GOLD_MAT}
            position={[0.045 * s, -0.165 * s, 0]}
            rotation={[0, 0, Math.PI - 0.35 + fIdx * 0.2]}
            scale={s * 0.82}
            dispose={null}
          />
          {/* Embedded starry twinkles in inner open gaps */}
          <mesh
            geometry={SHARED_STAR_GEO}
            material={SHARED_GOLD_MAT}
            position={[0.07 * s, 0.085 * s, 0.004 * s]}
            scale={s * 0.72}
            dispose={null}
          />
          <mesh
            geometry={SHARED_STAR_GEO}
            material={SHARED_GOLD_MAT}
            position={[-0.07 * s, -0.085 * s, 0.004 * s]}
            scale={s * 0.62}
            dispose={null}
          />
        </group>
      ))}
    </group>
  )
}

function DiceModelAccents({ skin, size }: { skin: DiceSkinDefinition; size: number }) {
  const s = size / 0.56
  const half = size / 2
  const edgeSpan = size * 0.62
  const edgeOffset = half - 0.042 * s
  const cornerDist = half - 0.068 * s

  switch (skin.accent) {
    case 'magic_moon':
      return <MagicMoonOrnaments size={size} />

    case 'future_tech':
      return (
        <group>
          {[-1, 1].map((ySign) =>
            [-1, 1].map((zSign) => (
              <mesh
                key={`fx-${ySign}-${zSign}`}
                position={[0, ySign * edgeOffset, zSign * edgeOffset]}
              >
                <boxGeometry args={[edgeSpan, 0.026 * s, 0.026 * s]} />
                <meshStandardMaterial color="#f1f5f9" roughness={0.25} metalness={0.25} />
              </mesh>
            )),
          )}
          {[-1, 1].map((xSign) =>
            [-1, 1].map((zSign) => (
              <mesh
                key={`fy-${xSign}-${zSign}`}
                position={[xSign * edgeOffset, 0, zSign * edgeOffset]}
              >
                <boxGeometry args={[0.026 * s, edgeSpan, 0.026 * s]} />
                <meshStandardMaterial color="#f1f5f9" roughness={0.25} metalness={0.25} />
              </mesh>
            )),
          )}
          {[-1, 1].map((xSign) =>
            [-1, 1].map((ySign) => (
              <mesh
                key={`fz-${xSign}-${ySign}`}
                position={[xSign * edgeOffset, ySign * edgeOffset, 0]}
              >
                <boxGeometry args={[0.026 * s, 0.026 * s, edgeSpan]} />
                <meshStandardMaterial color="#f1f5f9" roughness={0.25} metalness={0.25} />
              </mesh>
            )),
          )}
        </group>
      )

    case 'first_place_gold':
    case 'card_suits':
      return (
        <group>
          {CORNER_SIGNS.map(([sx, sy, sz], idx) => (
            <mesh key={idx} position={[sx * cornerDist, sy * cornerDist, sz * cornerDist]}>
              <sphereGeometry args={[0.052 * s, 10, 8]} />
              <meshStandardMaterial color={skin.accentColor} metalness={0.88} roughness={0.18} />
            </mesh>
          ))}
          {[-1, 1].map((a) =>
            [-1, 1].map((b) => (
              <group key={`bar-${a}-${b}`}>
                <mesh position={[0, a * edgeOffset, b * edgeOffset]}>
                  <boxGeometry args={[edgeSpan, 0.024 * s, 0.024 * s]} />
                  <meshStandardMaterial color="#eab308" metalness={0.88} roughness={0.2} />
                </mesh>
                <mesh position={[a * edgeOffset, 0, b * edgeOffset]}>
                  <boxGeometry args={[0.024 * s, edgeSpan, 0.024 * s]} />
                  <meshStandardMaterial color="#eab308" metalness={0.88} roughness={0.2} />
                </mesh>
                <mesh position={[a * edgeOffset, b * edgeOffset, 0]}>
                  <boxGeometry args={[0.024 * s, 0.024 * s, edgeSpan]} />
                  <meshStandardMaterial color="#eab308" metalness={0.88} roughness={0.2} />
                </mesh>
              </group>
            )),
          )}
        </group>
      )

    case 'conqueror_iron':
    case 'dragon_claws':
      return (
        <group>
          {CORNER_SIGNS.map(([sx, sy, sz], idx) => (
            <mesh key={idx} position={[sx * cornerDist, sy * cornerDist, sz * cornerDist]}>
              {skin.accent === 'dragon_claws' ? (
                <octahedronGeometry args={[0.068 * s, 0]} />
              ) : (
                <sphereGeometry args={[0.045 * s, 10, 8]} />
              )}
              <meshStandardMaterial color={skin.accentColor} metalness={0.78} roughness={0.26} />
            </mesh>
          ))}
        </group>
      )

    case 'poring_cute':
    case 'soda_cat_cute':
      // Cute blush / face badge on face 2 (front facing +Z)
      return (
        <group position={[0, 0, half + 0.005 * s]}>
          {/* Left & right dark shiny eyes */}
          <mesh position={[-0.08 * s, 0.04 * s, 0]}>
            <sphereGeometry args={[0.024 * s, 10, 8]} />
            <meshBasicMaterial color="#1e293b" />
          </mesh>
          <mesh position={[0.08 * s, 0.04 * s, 0]}>
            <sphereGeometry args={[0.024 * s, 10, 8]} />
            <meshBasicMaterial color="#1e293b" />
          </mesh>
          {/* Cute smile mouth */}
          <mesh position={[0, -0.025 * s, 0]} rotation={[0, 0, Math.PI]}>
            <torusGeometry args={[0.032 * s, 0.008 * s, 6, 12, Math.PI]} />
            <meshBasicMaterial color="#1e293b" />
          </mesh>
        </group>
      )

    case 'crystal_facets':
      return (
        <mesh rotation={[Math.PI / 4, Math.PI / 4, 0]}>
          <octahedronGeometry args={[size * 0.34, 0]} />
          <meshStandardMaterial
            color="#e0f2fe"
            emissive="#38bdf8"
            emissiveIntensity={0.65}
            roughness={0.1}
            metalness={0.25}
          />
        </mesh>
      )

    case 'sakura_blossom':
      return (
        <group position={[0, half + 0.004 * s, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <mesh position={[0.14 * s, -0.14 * s, 0]}>
            <circleGeometry args={[0.045 * s, 5]} />
            <meshBasicMaterial color="#f472b6" />
          </mesh>
        </group>
      )

    default:
      return null
  }
}

export function DiceCubeVisual3D({
  skinId,
  size = 0.56,
  castShadow = true,
  receiveShadow = true,
}: {
  skinId?: DiceSkinId
  size?: number
  castShadow?: boolean
  receiveShadow?: boolean
}) {
  const skin = getDiceSkinMeta(skinId)
  const texturedMaterials = useMemo(() => getTexturedDiceMaterials(skin), [skin])
  const scaleFactor = size / 0.56
  const half = size / 2 + 0.001 * scaleFactor

  if (texturedMaterials) {
    return (
      <group>
        {skin.id === 'poring' && (
          <RoundedBox
            args={[size * 0.985, size * 0.985, size * 0.985]}
            radius={size * 0.21}
            smoothness={5}
          >
            <meshPhysicalMaterial
              color="#f472b6"
              roughness={0.08}
              metalness={0.04}
              clearcoat={1}
              emissive="#f472b6"
              emissiveIntensity={0.08}
            />
          </RoundedBox>
        )}
        <mesh
          geometry={SHARED_TEXTURED_DICE_GEO}
          material={texturedMaterials}
          scale={[size, size, size]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
          dispose={null}
        />
      </group>
    )
  }

  return (
    <group>
      <RoundedBox
        args={[size, size, size]}
        radius={0.118 * scaleFactor}
        smoothness={6}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <meshPhysicalMaterial
          color={skin.bodyColor}
          roughness={skin.roughness}
          metalness={skin.metalness}
          clearcoat={skin.clearcoat}
          clearcoatRoughness={0.08}
          emissive={skin.emissiveColor ?? '#000000'}
          emissiveIntensity={skin.emissiveIntensity ?? 0}
          transparent={Boolean(skin.transparent)}
          opacity={skin.opacity ?? 1}
          depthWrite={!skin.transparent}
        />
      </RoundedBox>
      <DiceModelAccents skin={skin} size={size} />
      <DieFace
        value={1}
        position={[0, half, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        skin={skin}
        scaleFactor={scaleFactor}
      />
      <DieFace
        value={6}
        position={[0, -half, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        skin={skin}
        scaleFactor={scaleFactor}
      />
      <DieFace
        value={2}
        position={[0, 0, half]}
        rotation={[0, 0, 0]}
        skin={skin}
        scaleFactor={scaleFactor}
      />
      <DieFace
        value={5}
        position={[0, 0, -half]}
        rotation={[0, Math.PI, 0]}
        skin={skin}
        scaleFactor={scaleFactor}
      />
      <DieFace
        value={3}
        position={[half, 0, 0]}
        rotation={[0, Math.PI / 2, 0]}
        skin={skin}
        scaleFactor={scaleFactor}
      />
      <DieFace
        value={4}
        position={[-half, 0, 0]}
        rotation={[0, -Math.PI / 2, 0]}
        skin={skin}
        scaleFactor={scaleFactor}
      />
    </group>
  )
}

const DICE_SWAP_SHRINK_MS = 280
const DICE_SWAP_POP_MS = 500
const DICE_SWAP_TOTAL_MS = DICE_SWAP_SHRINK_MS + DICE_SWAP_POP_MS
const SHARED_SWAP_SPARK_GEO = new THREE.OctahedronGeometry(0.055, 0)
const SHARED_SWAP_SPARK_MAT = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
const SHARED_SWAP_RING_GEO = new THREE.RingGeometry(0.28, 0.39, 24)
const SWAP_SPARK_PALETTE = ['#fde047', '#ffffff', '#38bdf8', '#f472b6', '#fbbf24'] as const

const SHARED_PORING_BUBBLE_GEO = new THREE.SphereGeometry(1, 14, 10)
const SHARED_PORING_BUBBLE_MAT = new THREE.MeshStandardMaterial({
  color: '#ffe4f2',
  emissive: '#fbcfe8',
  emissiveIntensity: 0.4,
  transparent: true,
  opacity: 0.56,
  roughness: 0.08,
  metalness: 0.12,
  depthWrite: false,
})

interface PoringBubbleSpec {
  phaseOffset: number
  speed: number
  radialAngle: number
  radialDist: number
  baseRadius: number
  wobbleAmp: number
  wobbleFreq: number
  colorHex: string
}

const PORING_BUBBLE_COLORS = ['#ffe4f2', '#fbcfe8', '#ffffff', '#f9a8d4'] as const

const SHARED_DRAGON_EMBER_GEO = new THREE.OctahedronGeometry(1, 0)
const SHARED_DRAGON_EMBER_MAT = new THREE.MeshBasicMaterial({
  color: '#ffffff',
  transparent: true,
  opacity: 0.94,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  toneMapped: false,
})
const DRAGON_EMBER_COLORS = ['#fde047', '#fbbf24', '#fb923c', '#f97316', '#ef4444', '#fef08a'] as const

const SHARED_FUTURE_HOLO_GEO = new THREE.BoxGeometry(1, 1, 1)
const SHARED_FUTURE_HOLO_MAT = new THREE.MeshBasicMaterial({
  color: '#ffffff',
  transparent: true,
  opacity: 0.88,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  toneMapped: false,
})
const SHARED_FUTURE_SCAN_RING_GEO = new THREE.RingGeometry(0.41, 0.445, 32)
const FUTURE_HOLO_COLORS = ['#38bdf8', '#67e8f9', '#e0f2fe', '#0ea5e9'] as const

const SHARED_CHAMPION_STAR_GEO = new THREE.OctahedronGeometry(1, 0)
const SHARED_CHAMPION_STAR_MAT = new THREE.MeshBasicMaterial({
  color: '#ffffff',
  transparent: true,
  opacity: 0.94,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  toneMapped: false,
})
const SHARED_CHAMPION_HALO_GEO = new THREE.TorusGeometry(0.32, 0.018, 10, 36)
const CHAMPION_GLINT_COLORS = ['#fef08a', '#fde047', '#facc15', '#ffffff'] as const

const SHARED_FORGE_SPARK_GEO = new THREE.BoxGeometry(1, 1, 1)
const SHARED_FORGE_SPARK_MAT = new THREE.MeshBasicMaterial({
  color: '#ffffff',
  transparent: true,
  opacity: 0.95,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  toneMapped: false,
})
const SHARED_FORGE_HEAT_RING_GEO = new THREE.RingGeometry(0.32, 0.39, 32)
const FORGE_SPARK_COLORS = ['#fff7ed', '#fde047', '#fb923c', '#f97316', '#ef4444'] as const

function hash01(seedValue: number): number {
  const x = Math.sin(seedValue) * 43758.5453123
  return x - Math.floor(x)
}

export function PoringBubblesFX({
  active,
  targetRef,
  origin = [0, 0, 0],
  scaleFactor = 1,
  count = 14,
  seed = 0,
}: {
  active: boolean
  targetRef?: React.RefObject<THREE.Object3D | null>
  origin?: [number, number, number]
  scaleFactor?: number
  count?: number
  seed?: number
}) {
  const instRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const bubbles = useMemo<PoringBubbleSpec[]>(() => {
    const items: PoringBubbleSpec[] = []
    for (let i = 0; i < count; i++) {
      const r1 = hash01((i + 1) * 12.9898 + seed * 78.233)
      const r2 = hash01((i + 1) * 45.164 + seed * 19.73)
      const r3 = hash01((i + 1) * 93.719 + seed * 53.11)
      items.push({
        phaseOffset: (i / count + r1 * 0.12) % 1,
        speed: 0.36 + r2 * 0.34,
        radialAngle: (i / count) * Math.PI * 2 + r3 * 1.1,
        radialDist: 0.24 + r1 * 0.28,
        baseRadius: 0.032 + r2 * 0.046,
        wobbleAmp: 0.035 + r3 * 0.045,
        wobbleFreq: 2.2 + r1 * 1.9,
        colorHex: PORING_BUBBLE_COLORS[i % PORING_BUBBLE_COLORS.length],
      })
    }
    return items
  }, [count, seed])

  useEffect(() => {
    const inst = instRef.current
    if (!inst) return
    const col = new THREE.Color()
    bubbles.forEach((b, i) => {
      col.set(b.colorHex)
      inst.setColorAt(i, col)
    })
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
  }, [bubbles])

  useFrame((state) => {
    const inst = instRef.current
    if (!inst) return
    if (!active) {
      inst.visible = false
      return
    }
    inst.visible = true

    const t = state.clock.elapsedTime
    const targetObj = targetRef?.current
    const ox = targetObj ? targetObj.position.x : origin[0]
    const oy = targetObj ? targetObj.position.y : origin[1]
    const oz = targetObj ? targetObj.position.z : origin[2]

    for (let i = 0; i < bubbles.length; i++) {
      const b = bubbles[i]
      const life = (t * b.speed + b.phaseOffset) % 1

      // Smoothly grow in, gently pulse like a jelly soap bubble, and pop before disappearing
      let envelope = 1
      if (life < 0.16) {
        envelope = life / 0.16
      } else if (life > 0.82) {
        const tail = (life - 0.82) / 0.18
        envelope = tail < 0.35 ? 1 + tail * 0.45 : Math.max(0.001, (1 - tail) / 0.65)
      }
      const squash = 1 + Math.sin(t * 4.6 + b.phaseOffset * 14) * 0.08
      const r = b.baseRadius * scaleFactor * envelope

      const spread = 0.72 + life * 0.62
      const bx =
        ox +
        Math.cos(b.radialAngle) * b.radialDist * scaleFactor * spread +
        Math.sin(t * b.wobbleFreq + b.phaseOffset * 10) * b.wobbleAmp * scaleFactor
      const by = oy + (-0.06 + life * 1.18) * scaleFactor
      const bz =
        oz +
        Math.sin(b.radialAngle) * b.radialDist * scaleFactor * spread +
        Math.cos(t * b.wobbleFreq * 0.85 + b.phaseOffset * 7) * b.wobbleAmp * scaleFactor

      dummy.position.set(bx, by, bz)
      dummy.scale.set(r * squash, r / squash, r * squash)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    inst.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh
      ref={instRef}
      args={[SHARED_PORING_BUBBLE_GEO, SHARED_PORING_BUBBLE_MAT, bubbles.length]}
      frustumCulled={false}
      dispose={null}
    />
  )
}

interface DragonEmberSpec {
  phaseOffset: number
  speed: number
  baseAngle: number
  radialDist: number
  spreadOut: number
  swirlSpeed: number
  baseRadius: number
  streakStretch: number
  flickerFreq: number
  colorHex: string
}

/**
 * Rising golden fire embers & sparks orbiting and drifting upward from the Dragon die.
 * Shares a single InstancedMesh + AdditiveBlending material for glow without dynamic pointLights.
 */
export function DragonEmbersFX({
  active,
  targetRef,
  origin = [0, 0, 0],
  scaleFactor = 1,
  count = 18,
  seed = 0,
}: {
  active: boolean
  targetRef?: React.RefObject<THREE.Object3D | null>
  origin?: [number, number, number]
  scaleFactor?: number
  count?: number
  seed?: number
}) {
  const instRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const embers = useMemo<DragonEmberSpec[]>(() => {
    const items: DragonEmberSpec[] = []
    for (let i = 0; i < count; i++) {
      const r1 = hash01((i + 1) * 17.31 + seed * 61.17)
      const r2 = hash01((i + 1) * 39.77 + seed * 29.43)
      const r3 = hash01((i + 1) * 81.19 + seed * 47.89)
      const isSparkStreak = i % 3 === 0
      items.push({
        phaseOffset: (i / count + r1 * 0.15) % 1,
        speed: (isSparkStreak ? 0.68 : 0.44) + r2 * 0.42,
        baseAngle: (i / count) * Math.PI * 2 + r3 * 1.4,
        radialDist: 0.22 + r1 * 0.24,
        spreadOut: (0.45 + r2 * 0.65) * (isSparkStreak ? 1.25 : 0.85),
        swirlSpeed: (r3 > 0.5 ? 1 : -1) * (1.2 + r1 * 2.1),
        baseRadius: (isSparkStreak ? 0.015 : 0.022) + r2 * 0.022,
        streakStretch: isSparkStreak ? 2.1 : 1.15,
        flickerFreq: 9 + r3 * 11,
        colorHex: DRAGON_EMBER_COLORS[i % DRAGON_EMBER_COLORS.length],
      })
    }
    return items
  }, [count, seed])

  useEffect(() => {
    const inst = instRef.current
    if (!inst) return
    const col = new THREE.Color()
    embers.forEach((e, i) => {
      col.set(e.colorHex)
      inst.setColorAt(i, col)
    })
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
  }, [embers])

  useFrame((state) => {
    const inst = instRef.current
    if (!inst) return
    if (!active) {
      inst.visible = false
      return
    }
    inst.visible = true

    const t = state.clock.elapsedTime
    const targetObj = targetRef?.current
    const ox = targetObj ? targetObj.position.x : origin[0]
    const oy = targetObj ? targetObj.position.y : origin[1]
    const oz = targetObj ? targetObj.position.z : origin[2]

    for (let i = 0; i < embers.length; i++) {
      const e = embers[i]
      const life = (t * e.speed + e.phaseOffset) % 1

      // Fast hot ignition flare -> sparkling rise -> burn-out shrink
      const fadeIn = Math.min(1, life / 0.1)
      const fadeOut = life > 0.65 ? Math.max(0.001, 1 - (life - 0.65) / 0.35) : 1
      const flicker = 0.68 + 0.32 * Math.sin(t * e.flickerFreq + e.phaseOffset * 20)
      const s = e.baseRadius * scaleFactor * fadeIn * fadeOut * flicker

      const angle = e.baseAngle + life * e.swirlSpeed
      const radius = (e.radialDist + Math.pow(life, 0.75) * 0.22 * e.spreadOut) * scaleFactor
      const jitterX = Math.sin(t * 7.5 + i * 3.1) * 0.028 * scaleFactor * life
      const jitterZ = Math.cos(t * 6.8 + i * 2.7) * 0.028 * scaleFactor * life

      dummy.position.set(
        ox + Math.cos(angle) * radius + jitterX,
        oy + (-0.16 + Math.pow(life, 0.85) * 1.28) * scaleFactor,
        oz + Math.sin(angle) * radius + jitterZ,
      )
      dummy.rotation.set(t * 3.5 + i, angle, t * 2.2)
      dummy.scale.set(s, s * e.streakStretch, s)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    inst.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh
      ref={instRef}
      args={[SHARED_DRAGON_EMBER_GEO, SHARED_DRAGON_EMBER_MAT, embers.length]}
      frustumCulled={false}
      dispose={null}
    />
  )
}

interface FutureHoloShardSpec {
  orbitAngle: number
  orbitSpeed: number
  orbitRadius: number
  yLane: number
  floatFreq: number
  floatAmp: number
  blinkFreq: number
  w: number
  h: number
  phaseOffset: number
  colorHex: string
}

/**
 * Orbiting cyber data shards & holographic scanner ring for the Future die.
 * Uses 1 shared InstancedMesh + 1 lightweight additive scan ring with zero dynamic lights.
 */
export function FutureHoloFX({
  active,
  targetRef,
  origin = [0, 0, 0],
  scaleFactor = 1,
  count = 16,
  seed = 0,
}: {
  active: boolean
  targetRef?: React.RefObject<THREE.Object3D | null>
  origin?: [number, number, number]
  scaleFactor?: number
  count?: number
  seed?: number
}) {
  const instRef = useRef<THREE.InstancedMesh>(null)
  const scanRingRef = useRef<THREE.Mesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const shards = useMemo<FutureHoloShardSpec[]>(() => {
    const items: FutureHoloShardSpec[] = []
    for (let i = 0; i < count; i++) {
      const r1 = hash01((i + 1) * 23.17 + seed * 41.91)
      const r2 = hash01((i + 1) * 57.83 + seed * 13.37)
      const r3 = hash01((i + 1) * 71.49 + seed * 89.23)
      const isDataBar = i % 3 === 0
      items.push({
        orbitAngle: (i / count) * Math.PI * 2 + r1 * 0.6,
        orbitSpeed: (i % 2 === 0 ? 1 : -0.78) * (0.75 + r2 * 0.85),
        orbitRadius: 0.42 + r1 * 0.17,
        yLane: (r3 - 0.5) * 0.68,
        floatFreq: 1.8 + r2 * 2.2,
        floatAmp: 0.04 + r1 * 0.06,
        blinkFreq: 5.5 + r3 * 6.5,
        w: isDataBar ? 0.052 + r1 * 0.03 : 0.02 + r2 * 0.016,
        h: isDataBar ? 0.014 : 0.02 + r2 * 0.016,
        phaseOffset: r2 * Math.PI * 2,
        colorHex: FUTURE_HOLO_COLORS[i % FUTURE_HOLO_COLORS.length],
      })
    }
    return items
  }, [count, seed])

  useEffect(() => {
    const inst = instRef.current
    if (!inst) return
    const col = new THREE.Color()
    shards.forEach((s, i) => {
      col.set(s.colorHex)
      inst.setColorAt(i, col)
    })
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
  }, [shards])

  useFrame((state) => {
    const inst = instRef.current
    const ring = scanRingRef.current
    if (!inst || !ring) return
    if (!active) {
      inst.visible = false
      ring.visible = false
      return
    }
    inst.visible = true
    ring.visible = true

    const t = state.clock.elapsedTime
    const targetObj = targetRef?.current
    const ox = targetObj ? targetObj.position.x : origin[0]
    const oy = targetObj ? targetObj.position.y : origin[1]
    const oz = targetObj ? targetObj.position.z : origin[2]

    for (let i = 0; i < shards.length; i++) {
      const sh = shards[i]
      const angle = sh.orbitAngle + t * sh.orbitSpeed
      const pulse = 0.55 + 0.45 * Math.sin(t * sh.blinkFreq + sh.phaseOffset)
      const r = sh.orbitRadius * scaleFactor
      const by = oy + (sh.yLane + Math.sin(t * sh.floatFreq + sh.phaseOffset) * sh.floatAmp) * scaleFactor

      dummy.position.set(ox + Math.cos(angle) * r, by, oz + Math.sin(angle) * r)
      dummy.rotation.set(0, -angle, 0)
      dummy.scale.set(sh.w * scaleFactor * pulse, sh.h * scaleFactor * pulse, 0.012 * scaleFactor)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    inst.instanceMatrix.needsUpdate = true

    // Sweeping horizontal hologram scan ring moving smoothly up & down over the die
    const scanPhase = (t * 0.55 + seed * 0.17) % 1
    const scanWave = Math.sin(scanPhase * Math.PI)
    const scanY = oy + (-0.34 + scanPhase * 0.68) * scaleFactor
    ring.position.set(ox, scanY, oz)
    ring.scale.setScalar((0.92 + scanWave * 0.12) * scaleFactor)
    ring.rotation.z = t * 1.1
    ;(ring.material as THREE.MeshBasicMaterial).opacity = 0.12 + scanWave * 0.58
  })

  return (
    <group>
      <instancedMesh
        ref={instRef}
        args={[SHARED_FUTURE_HOLO_GEO, SHARED_FUTURE_HOLO_MAT, shards.length]}
        frustumCulled={false}
        dispose={null}
      />
      <mesh
        ref={scanRingRef}
        geometry={SHARED_FUTURE_SCAN_RING_GEO}
        rotation={[-Math.PI / 2, 0, 0]}
        dispose={null}
      >
        <meshBasicMaterial
          color="#38bdf8"
          transparent
          opacity={0.5}
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

interface ChampionGlintSpec {
  orbitAngle: number
  orbitSpeed: number
  orbitRadius: number
  yOffset: number
  pulseFreq: number
  phaseOffset: number
  baseScale: number
  colorHex: string
}

/**
 * Royal golden starburst glints & floating champion halo for the 1st Place die.
 * Renders via a single InstancedMesh + shared TorusGeometry halo without dynamic lights.
 */
export function FirstPlaceCrownFX({
  active,
  targetRef,
  origin = [0, 0, 0],
  scaleFactor = 1,
  count = 14,
  seed = 0,
}: {
  active: boolean
  targetRef?: React.RefObject<THREE.Object3D | null>
  origin?: [number, number, number]
  scaleFactor?: number
  count?: number
  seed?: number
}) {
  const instRef = useRef<THREE.InstancedMesh>(null)
  const haloRef = useRef<THREE.Mesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const glints = useMemo<ChampionGlintSpec[]>(() => {
    const items: ChampionGlintSpec[] = []
    for (let i = 0; i < count; i += 1) {
      const r1 = hash01((i + 1) * 19.73 + seed * 37.13)
      const r2 = hash01((i + 1) * 43.29 + seed * 67.41)
      const r3 = hash01((i + 1) * 73.91 + seed * 23.59)
      items.push({
        orbitAngle: (i / count) * Math.PI * 2 + r1 * 0.5,
        orbitSpeed: (i % 2 === 0 ? 0.65 : -0.45) + (r2 - 0.5) * 0.25,
        orbitRadius: 0.39 + r1 * 0.16,
        yOffset: -0.22 + r3 * 0.68,
        pulseFreq: 3.4 + r2 * 3.6,
        phaseOffset: r3 * Math.PI * 2,
        baseScale: 0.02 + r1 * 0.024,
        colorHex: CHAMPION_GLINT_COLORS[i % CHAMPION_GLINT_COLORS.length],
      })
    }
    return items
  }, [count, seed])

  useEffect(() => {
    const inst = instRef.current
    if (!inst) return
    const col = new THREE.Color()
    glints.forEach((g, i) => {
      col.set(g.colorHex)
      inst.setColorAt(i, col)
    })
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
  }, [glints])

  useFrame((state) => {
    const inst = instRef.current
    const halo = haloRef.current
    if (!inst || !halo) return
    if (!active) {
      inst.visible = false
      halo.visible = false
      return
    }
    inst.visible = true
    halo.visible = true

    const t = state.clock.elapsedTime
    const targetObj = targetRef?.current
    const ox = targetObj ? targetObj.position.x : origin[0]
    const oy = targetObj ? targetObj.position.y : origin[1]
    const oz = targetObj ? targetObj.position.z : origin[2]

    for (let i = 0; i < glints.length; i += 1) {
      const gl = glints[i]
      const angle = gl.orbitAngle + t * gl.orbitSpeed
      const flash = Math.pow(Math.max(0, Math.sin(t * gl.pulseFreq + gl.phaseOffset)), 2)
      const sc = gl.baseScale * scaleFactor * (0.25 + flash * 1.15)
      const r = gl.orbitRadius * scaleFactor

      dummy.position.set(
        ox + Math.cos(angle) * r,
        oy + (gl.yOffset + Math.sin(t * 1.9 + gl.phaseOffset) * 0.06) * scaleFactor,
        oz + Math.sin(angle) * r,
      )
      dummy.rotation.set(t * 2.1 + i, t * 2.8, 0)
      dummy.scale.set(sc * 0.72, sc * 1.65, sc * 0.72)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    inst.instanceMatrix.needsUpdate = true

    halo.position.set(ox, oy + (0.43 + Math.sin(t * 2.4) * 0.03) * scaleFactor, oz)
    halo.rotation.set(Math.PI / 2 + Math.sin(t * 1.6) * 0.14, Math.cos(t * 1.3) * 0.14, t * 0.95)
    halo.scale.setScalar(scaleFactor)
  })

  return (
    <group>
      <instancedMesh
        ref={instRef}
        args={[SHARED_CHAMPION_STAR_GEO, SHARED_CHAMPION_STAR_MAT, glints.length]}
        frustumCulled={false}
        dispose={null}
      />
      <mesh ref={haloRef} geometry={SHARED_CHAMPION_HALO_GEO} dispose={null}>
        <meshBasicMaterial
          color="#fde047"
          transparent
          opacity={0.78}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

interface ForgeSparkSpec {
  phaseOffset: number
  speed: number
  angle: number
  startRadius: number
  outSpeed: number
  upSpeed: number
  yStart: number
  streakLen: number
  thickness: number
  colorHex: string
}

/**
 * Ballistic tungsten-orange anvil & welding sparks + subtle magma heat pulse for the Conqueror die.
 * Shares 1 InstancedMesh + 1 heat-wave ring with zero dynamic pointLights.
 */
export function ConquerorForgeFX({
  active,
  targetRef,
  origin = [0, 0, 0],
  scaleFactor = 1,
  count = 20,
  seed = 0,
}: {
  active: boolean
  targetRef?: React.RefObject<THREE.Object3D | null>
  origin?: [number, number, number]
  scaleFactor?: number
  count?: number
  seed?: number
}) {
  const instRef = useRef<THREE.InstancedMesh>(null)
  const heatRingRef = useRef<THREE.Mesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const sparks = useMemo<ForgeSparkSpec[]>(() => {
    const items: ForgeSparkSpec[] = []
    for (let i = 0; i < count; i += 1) {
      const r1 = hash01((i + 1) * 31.41 + seed * 17.29)
      const r2 = hash01((i + 1) * 53.87 + seed * 43.19)
      const r3 = hash01((i + 1) * 89.13 + seed * 71.03)
      items.push({
        phaseOffset: (i / count + r1 * 0.14) % 1,
        speed: 0.95 + r2 * 0.85,
        angle: (i / count) * Math.PI * 2 + r3 * 0.9,
        startRadius: 0.24 + r1 * 0.1,
        outSpeed: 0.34 + r2 * 0.38,
        upSpeed: 0.28 + r3 * 0.42,
        yStart: -0.14 + r1 * 0.34,
        streakLen: 0.045 + r2 * 0.045,
        thickness: 0.008 + r3 * 0.007,
        colorHex: FORGE_SPARK_COLORS[i % FORGE_SPARK_COLORS.length],
      })
    }
    return items
  }, [count, seed])

  useEffect(() => {
    const inst = instRef.current
    if (!inst) return
    const col = new THREE.Color()
    sparks.forEach((s, i) => {
      col.set(s.colorHex)
      inst.setColorAt(i, col)
    })
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
  }, [sparks])

  useFrame((state) => {
    const inst = instRef.current
    const ring = heatRingRef.current
    if (!inst || !ring) return
    if (!active) {
      inst.visible = false
      ring.visible = false
      return
    }
    inst.visible = true
    ring.visible = true

    const t = state.clock.elapsedTime
    const targetObj = targetRef?.current
    const ox = targetObj ? targetObj.position.x : origin[0]
    const oy = targetObj ? targetObj.position.y : origin[1]
    const oz = targetObj ? targetObj.position.z : origin[2]

    const gravity = 0.65
    for (let i = 0; i < sparks.length; i += 1) {
      const sp = sparks[i]
      const life = (t * sp.speed + sp.phaseOffset) % 1

      // Ballistic outward & upward burst followed by realistic downward arc
      const r = (sp.startRadius + sp.outSpeed * life) * scaleFactor
      const arcY = sp.yStart + sp.upSpeed * life - 0.5 * gravity * life * life
      const vy = sp.upSpeed - gravity * life
      const pitch = Math.atan2(vy, sp.outSpeed)

      const fade = life < 0.12 ? life / 0.12 : Math.max(0.001, 1 - Math.pow(life, 1.8))
      const len = sp.streakLen * scaleFactor * (0.45 + 0.55 * fade)
      const thick = sp.thickness * scaleFactor * fade

      dummy.position.set(
        ox + Math.cos(sp.angle) * r,
        oy + arcY * scaleFactor,
        oz + Math.sin(sp.angle) * r,
      )
      dummy.rotation.set(0, -sp.angle, pitch)
      dummy.scale.set(len, thick, thick)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    inst.instanceMatrix.needsUpdate = true

    const heatPulse = (t * 0.9 + seed * 0.13) % 1
    const heatOpacity = Math.sin(heatPulse * Math.PI) * 0.45
    ring.position.set(ox, oy - 0.24 * scaleFactor, oz)
    ring.scale.setScalar((0.85 + heatPulse * 0.55) * scaleFactor)
    ;(ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0.04, heatOpacity)
  })

  return (
    <group>
      <instancedMesh
        ref={instRef}
        args={[SHARED_FORGE_SPARK_GEO, SHARED_FORGE_SPARK_MAT, sparks.length]}
        frustumCulled={false}
        dispose={null}
      />
      <mesh
        ref={heatRingRef}
        geometry={SHARED_FORGE_HEAT_RING_GEO}
        rotation={[-Math.PI / 2, 0, 0]}
        dispose={null}
      >
        <meshBasicMaterial
          color="#f97316"
          transparent
          opacity={0.35}
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

/**
 * Shared aura dispatcher for animated dice skins (board dice, preview cards, and lobby hero).
 */
export function DiceSkinAuraFX({
  skinId,
  targetRef,
  origin = [0, 0, 0],
  scaleFactor = 1,
  seedOffset = 0,
  density = 1,
}: {
  skinId?: DiceSkinId
  targetRef?: React.RefObject<THREE.Object3D | null>
  origin?: [number, number, number]
  scaleFactor?: number
  seedOffset?: number
  density?: number
}) {
  const scaleCount = (base: number) => Math.max(6, Math.round(base * density))

  if (skinId === 'poring') {
    return (
      <PoringBubblesFX
        active
        targetRef={targetRef}
        origin={[origin[0], origin[1] - 0.15 * scaleFactor, origin[2]]}
        scaleFactor={scaleFactor}
        count={scaleCount(12)}
        seed={seedOffset + 1}
      />
    )
  }
  if (skinId === 'dragon') {
    return (
      <DragonEmbersFX
        active
        targetRef={targetRef}
        origin={[origin[0], origin[1] - 0.15 * scaleFactor, origin[2]]}
        scaleFactor={scaleFactor}
        count={scaleCount(18)}
        seed={seedOffset + 11}
      />
    )
  }
  if (skinId === 'future') {
    return (
      <FutureHoloFX
        active
        targetRef={targetRef}
        origin={origin}
        scaleFactor={scaleFactor}
        count={scaleCount(16)}
        seed={seedOffset + 21}
      />
    )
  }
  if (skinId === 'first_place') {
    return (
      <FirstPlaceCrownFX
        active
        targetRef={targetRef}
        origin={origin}
        scaleFactor={scaleFactor}
        count={scaleCount(14)}
        seed={seedOffset + 31}
      />
    )
  }
  if (skinId === 'conqueror') {
    return (
      <ConquerorForgeFX
        active
        targetRef={targetRef}
        origin={origin}
        scaleFactor={scaleFactor}
        count={scaleCount(20)}
        seed={seedOffset + 41}
      />
    )
  }
  return null
}

interface SwapSparkSpec {
  dieIdx: 0 | 1
  angle: number
  radius: number
  lift: number
  spinSpeed: number
  delay: number
  scale: number
  color: string
}

function DiceSwapSparklesFX({
  morphNonce,
  morphStartMs,
  pos1,
  pos2,
  accentColor,
}: {
  morphNonce: number
  morphStartMs: number
  pos1: [number, number, number]
  pos2: [number, number, number]
  accentColor: string
}) {
  const sparkInstRef = useRef<THREE.InstancedMesh>(null)
  const ring1Ref = useRef<THREE.Mesh>(null)
  const ring2Ref = useRef<THREE.Mesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const sparks = useMemo<SwapSparkSpec[]>(() => {
    const list: SwapSparkSpec[] = []
    for (let dieIdx = 0; dieIdx < 2; dieIdx += 1) {
      for (let i = 0; i < 14; i += 1) {
        const seed = morphNonce * 53 + dieIdx * 29 + i * 17
        list.push({
          dieIdx: dieIdx as 0 | 1,
          angle: (i / 14) * Math.PI * 2 + (seed % 7) * 0.14,
          radius: 0.42 + ((seed * 13) % 100) / 160,
          lift: 0.35 + ((seed * 19) % 100) / 140,
          spinSpeed: (i % 2 === 0 ? 1 : -1) * (6 + (i % 4) * 2),
          delay: (i % 5) * 0.04,
          scale: 0.65 + ((seed * 11) % 100) / 150,
          color: i % 4 === 0 ? accentColor : SWAP_SPARK_PALETTE[(seed + i) % SWAP_SPARK_PALETTE.length],
        })
      }
    }
    return list
  }, [morphNonce, accentColor])

  useLayoutEffect(() => {
    const inst = sparkInstRef.current
    if (!inst) return
    const c = new THREE.Color()
    for (let i = 0; i < sparks.length; i += 1) {
      c.set(sparks[i].color)
      inst.setColorAt(i, c)
      dummy.position.set(0, -50, 0)
      dummy.scale.setScalar(0)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
    inst.instanceMatrix.needsUpdate = true
  }, [sparks, dummy])

  useFrame(() => {
    const elapsedSec = (performance.now() - morphStartMs) / 1000
    const active = morphNonce > 0 && elapsedSec >= 0 && elapsedSec < DICE_SWAP_TOTAL_MS / 1000 + 0.15
    const inst = sparkInstRef.current
    if (inst) {
      if (!active) {
        inst.visible = false
      } else {
        inst.visible = true
        for (let i = 0; i < sparks.length; i += 1) {
          const sp = sparks[i]
          const base = sp.dieIdx === 0 ? pos1 : pos2
          // Burst peaks right around skin swap moment (0.28s) and glitters outward
          const localT = Math.max(0, elapsedSec - 0.12 - sp.delay)
          const dur = 0.68
          if (localT <= 0 || localT >= dur) {
            dummy.position.set(0, -50, 0)
            dummy.scale.setScalar(0)
            dummy.updateMatrix()
            inst.setMatrixAt(i, dummy.matrix)
            continue
          }
          const p = localT / dur
          const easeOut = 1 - Math.pow(1 - p, 2.2)
          const r = 0.12 + sp.radius * easeOut
          const swirl = sp.angle + elapsedSec * 3.2
          const twinkle = 0.72 + Math.sin(elapsedSec * 34 + i * 2.3) * 0.35
          const fade = p < 0.2 ? p / 0.2 : Math.max(0, (1 - p) / 0.8)

          dummy.position.set(
            base[0] + Math.cos(swirl) * r,
            Math.max(0.28, base[1] + Math.sin(p * Math.PI) * sp.lift),
            base[2] + Math.sin(swirl) * r,
          )
          dummy.rotation.set(elapsedSec * sp.spinSpeed, elapsedSec * sp.spinSpeed * 0.8, 0)
          dummy.scale.setScalar(Math.max(0.01, sp.scale * twinkle * fade))
          dummy.updateMatrix()
          inst.setMatrixAt(i, dummy.matrix)
        }
        inst.instanceMatrix.needsUpdate = true
      }
    }

    // Expanding golden "Cling!" ring under each die right when skin morphs (0.26s -> 0.72s)
    const ringT = elapsedSec - DICE_SWAP_SHRINK_MS / 1000 + 0.03
    const ringPairs: [THREE.Mesh | null, [number, number, number]][] = [
      [ring1Ref.current, pos1],
      [ring2Ref.current, pos2],
    ]
    for (const [ring, base] of ringPairs) {
      if (!ring) continue
      if (active && ringT >= 0 && ringT < 0.48) {
        const rp = ringT / 0.48
        ring.visible = true
        ring.position.set(base[0], 0.26, base[2])
        ring.scale.setScalar(0.4 + rp * 1.9)
        ;(ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - rp) * 0.9)
      } else {
        ring.visible = false
      }
    }
  })

  return (
    <group>
      <instancedMesh
        ref={sparkInstRef}
        args={[SHARED_SWAP_SPARK_GEO, SHARED_SWAP_SPARK_MAT, sparks.length]}
        frustumCulled={false}
        dispose={null}
      />
      <mesh
        ref={ring1Ref}
        geometry={SHARED_SWAP_RING_GEO}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
        dispose={null}
      >
        <meshBasicMaterial color="#fde047" transparent opacity={0.9} depthWrite={false} />
      </mesh>
      <mesh
        ref={ring2Ref}
        geometry={SHARED_SWAP_RING_GEO}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
        dispose={null}
      >
        <meshBasicMaterial color={accentColor} transparent opacity={0.9} depthWrite={false} />
      </mesh>
    </group>
  )
}

function SimulatedDie({
  index,
  defaultPos,
  defaultYaw,
  defaultValue,
  skinId,
  morphStartMs,
}: {
  index: 0 | 1
  defaultPos: [number, number, number]
  defaultYaw: number
  defaultValue: number
  skinId: DiceSkinId
  morphStartMs: number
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
  const qSwirl = useMemo(() => new THREE.Quaternion(), [])
  const eSwirl = useMemo(() => new THREE.Euler(), [])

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

    const nowMs = performance.now()
    let baseShadowOpacity = 0.4

    if (!activeDiceSim || activeDiceSim.frames.length === 0) {
      outer.position.set(defaultPos[0], defaultPos[1], defaultPos[2])
      const [fx, fy, fz] = VALUE_ROTATIONS[defaultValue] ?? [0, 0, 0]
      eSwirl.set(fx, fy, fz)
      const faceQ = qA.setFromEuler(eSwirl)
      pA.set(0, 1, 0)
      const yawQ = qB.setFromAxisAngle(pA, defaultYaw)
      outer.quaternion.multiplyQuaternions(yawQ, faceQ)
      if (shadow) {
        shadow.position.set(defaultPos[0], 0.245, defaultPos[2])
        shadow.scale.set(1, 1, 1)
      }
    } else {
      const frames = activeDiceSim.frames
      const maxIdx = frames.length - 1
      // Wall-clock timing keeps dice playback locked in real time even if an unfocused browser window drops frames
      const elapsedSec = Math.max(0, (nowMs - rollStartMsRef.current) / 1000) * animationSpeed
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
        baseShadowOpacity = Math.max(0.1, 0.42 - heightOffset * 0.18)
      }
    }

    // Apply "Shrink/Swirl -> Cling Bling-Bling Pop-In" transform when switching turns/skins
    let morphScale = 1
    if (morphStartMs > 0 && morphStartMs >= rollStartMsRef.current) {
      const morphElapsed = nowMs - morphStartMs
      if (morphElapsed >= 0 && morphElapsed < DICE_SWAP_SHRINK_MS) {
        const p = morphElapsed / DICE_SWAP_SHRINK_MS
        morphScale = Math.max(0.04, 1 - Math.pow(p, 1.65) * 0.96)
        outer.position.y += Math.sin(p * Math.PI * 0.5) * 0.24
        eSwirl.set(p * 1.6, p * Math.PI * 1.85 * (index === 0 ? 1 : -1), p * 0.85)
        qSwirl.setFromEuler(eSwirl)
        outer.quaternion.multiply(qSwirl)
      } else if (morphElapsed >= DICE_SWAP_SHRINK_MS && morphElapsed < DICE_SWAP_TOTAL_MS) {
        const p = (morphElapsed - DICE_SWAP_SHRINK_MS) / DICE_SWAP_POP_MS
        const c1 = 1.70158
        const c3 = c1 + 1
        const backOut = 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2)
        morphScale = Math.max(0.05, backOut)
        outer.position.y += Math.sin(p * Math.PI) * 0.28 * (1 - p)
        const remainSpin = (1 - Math.pow(p, 0.5)) * Math.PI * 1.4
        eSwirl.set(remainSpin * 0.4, remainSpin * (index === 0 ? 1 : -1), 0)
        qSwirl.setFromEuler(eSwirl)
        outer.quaternion.multiply(qSwirl)
      }
    }

    outer.scale.setScalar(morphScale)
    if (shadow) {
      shadow.scale.multiplyScalar(morphScale)
      ;(shadow.material as THREE.MeshBasicMaterial).opacity = baseShadowOpacity * Math.min(1, morphScale)
    }
  })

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
          <DiceCubeVisual3D skinId={skinId} size={0.56} />
        </group>
      </group>

      <DiceSkinAuraFX skinId={skinId} targetRef={outerRef} scaleFactor={1} seedOffset={index} />
    </group>
  )
}

export function Dice3D() {
  const displayDice = useGameStore((s) => s.displayDice)
  const activeDiceSim = useGameStore((s) => s.activeDiceSim)
  const activePlayerDiceSkin = useGameStore(
    (s) => s.game.players[s.game.currentPlayerIndex]?.diceSkin ?? DEFAULT_DICE_SKIN,
  )

  const [renderedSkinId, setRenderedSkinId] = useState<DiceSkinId>(activePlayerDiceSkin)
  const [morphNonce, setMorphNonce] = useState(0)
  const [morphStartMs, setMorphStartMs] = useState(0)
  const prevTargetSkinRef = useRef<DiceSkinId>(activePlayerDiceSkin)

  useEffect(() => {
    if (activePlayerDiceSkin === prevTargetSkinRef.current) return
    prevTargetSkinRef.current = activePlayerDiceSkin

    const startedAt = performance.now()
    setMorphStartMs(startedAt)
    setMorphNonce((n) => n + 1)

    const timer = setTimeout(() => {
      setRenderedSkinId(activePlayerDiceSkin)
      soundFX.playDiceMorph()
    }, DICE_SWAP_SHRINK_MS)

    return () => clearTimeout(timer)
  }, [activePlayerDiceSkin])

  const lastFrame =
    activeDiceSim && activeDiceSim.frames.length > 0
      ? activeDiceSim.frames[activeDiceSim.frames.length - 1]
      : null
  const restPos1: [number, number, number] = lastFrame ? lastFrame.p1 : [-0.68, 0.525, 1.5]
  const restPos2: [number, number, number] = lastFrame ? lastFrame.p2 : [0.68, 0.525, 1.58]
  const accentColor = getDiceSkinMeta(activePlayerDiceSkin).accentColor

  return (
    <group>
      <SimulatedDie
        index={0}
        defaultPos={[-0.68, 0.525, 1.5]}
        defaultYaw={0.28}
        defaultValue={displayDice[0]}
        skinId={renderedSkinId}
        morphStartMs={morphStartMs}
      />
      <SimulatedDie
        index={1}
        defaultPos={[0.68, 0.525, 1.58]}
        defaultYaw={-0.38}
        defaultValue={displayDice[1]}
        skinId={renderedSkinId}
        morphStartMs={morphStartMs}
      />
      <DiceSwapSparklesFX
        morphNonce={morphNonce}
        morphStartMs={morphStartMs}
        pos1={restPos1}
        pos2={restPos2}
        accentColor={accentColor}
      />
    </group>
  )
}
