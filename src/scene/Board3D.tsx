import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox, Text } from '@react-three/drei'
import * as THREE from 'three'
import {
  BOARD_SIZE,
  BOARD_TILES,
  COLOR_GROUP_HEX,
  formatRentMultiplier,
  getRentPhaseMultiplier,
  isOwnableTile,
} from '../engine'
import type { AsianCountryCode, HiddenTrapKind, Tile, TokenShape } from '../engine'
import {
  canViewPlayerHiddenTraps,
  useGameStore,
  type BuildFirework,
  type RentImpact,
} from '../store/gameStore'
import { BOARD_INNER_HALF, BOARD_OUTER_HALF, TILE_TRANSFORMS } from './boardLayout'
import { CenterPotMoney3D } from './CenterPotMoney3D'
import {
  getBuildingFacadeTexture,
  getCardDeckTexture,
  getFlagTexture,
  getLabelPillTexture,
  getMonasMarbleTexture,
  getOakFrameTexture,
  getOwnerFlagTexture,
  getPetronasTowerTexture,
  getTileHighlightTexture,
  getVignetteOverlayTexture,
  getWorldMapTexture,
} from './boardTextures'

const GAME_FONT_URL = '/fonts/LilitaOne.ttf'
const ART_PLANE_WIDTH = 0.94
const ART_PLANE_DEPTH = 1.18
const ART_ASPECT = ART_PLANE_WIDTH / ART_PLANE_DEPTH
const EMPTY_FIREWORKS: BuildFirework[] = []

const landmarkTexCache = new Map<string, THREE.Texture>()
const sharedLoader = new THREE.TextureLoader()

function applyCoverCrop(tex: THREE.Texture, targetAspect: number) {
  const img = tex.image as { width?: number; height?: number } | undefined
  const imgAspect =
    img && img.width && img.height && img.height > 0 ? img.width / img.height : 16 / 9

  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping

  if (imgAspect > targetAspect) {
    const repeatX = targetAspect / imgAspect
    tex.repeat.set(repeatX, 1)
    tex.offset.set((1 - repeatX) / 2, 0)
  } else {
    const repeatY = imgAspect / targetAspect
    tex.repeat.set(1, repeatY)
    tex.offset.set(0, (1 - repeatY) / 2)
  }
  tex.needsUpdate = true
}

function useSafeLandmarkTexture(url: string | undefined, targetAspect: number): THREE.Texture | null {
  const cacheKey = url ? `${url}::${targetAspect.toFixed(2)}` : ''
  const [tex, setTex] = useState<THREE.Texture | null>(() =>
    cacheKey ? (landmarkTexCache.get(cacheKey) ?? null) : null,
  )

  useEffect(() => {
    if (!url || !cacheKey) {
      setTex(null)
      return
    }
    const cached = landmarkTexCache.get(cacheKey)
    if (cached) {
      setTex(cached)
      return
    }
    let active = true

    if (url.endsWith('.svg')) {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => {
        if (!active) return
        const w = img.naturalWidth || 640
        const h = img.naturalHeight || 360
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h)
          const canvasTex = new THREE.CanvasTexture(canvas)
          canvasTex.colorSpace = THREE.SRGBColorSpace
          canvasTex.anisotropy = 4
          applyCoverCrop(canvasTex, targetAspect)
          landmarkTexCache.set(cacheKey, canvasTex)
          setTex(canvasTex)
        }
      }
      img.onerror = () => {
        if (active) setTex(null)
      }
      img.src = url
    } else {
      sharedLoader.load(
        url,
        (loaded) => {
          loaded.colorSpace = THREE.SRGBColorSpace
          loaded.anisotropy = 4
          applyCoverCrop(loaded, targetAspect)
          landmarkTexCache.set(cacheKey, loaded)
          if (active) setTex(loaded)
        },
        undefined,
        () => {
          if (active) setTex(null)
        },
      )
    }

    return () => {
      active = false
    }
  }, [url, cacheKey, targetAspect])

  return tex
}

function getTileSurfaceColor(tile: Tile): string {
  switch (tile.type) {
    case 'go':
      return '#7c2d12'
    case 'jail':
      return '#1e293b'
    case 'free_parking':
      return '#0c4a6e'
    case 'go_to_jail':
      return '#7f1d1d'
    case 'chance':
      return '#0f392b'
    case 'community_chest':
      return '#3b1525'
    case 'tax':
      return '#2e1a47'
    default:
      return '#132033'
  }
}

function getOuterStripColor(tile: Tile): string | null {
  if (tile.group) return COLOR_GROUP_HEX[tile.group]
  switch (tile.type) {
    case 'railroad':
      return '#d694ff'
    case 'utility':
      return '#06b6d4'
    case 'tax':
      return '#a855f7'
    case 'chance':
      return '#16a34a'
    case 'community_chest':
      return '#e11d48'
    default:
      return null
  }
}

function MiniAirplane({
  position,
  rotationY = 0,
}: {
  position: [number, number, number]
  rotationY?: number
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh castShadow>
        <capsuleGeometry args={[0.07, 0.42, 4, 8]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.3} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0]} castShadow>
        <boxGeometry args={[0.62, 0.03, 0.16]} />
        <meshStandardMaterial color="#d694ff" roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.08, -0.22]} castShadow>
        <boxGeometry args={[0.04, 0.16, 0.12]} />
        <meshStandardMaterial color="#0ea5e9" roughness={0.35} />
      </mesh>
    </group>
  )
}

function PhysicalCardDeck({
  position,
  rotationY,
  texture,
  accentColor,
}: {
  position: [number, number, number]
  rotationY: number
  texture: THREE.Texture
  accentColor: string
}) {
  const layers = [
    { y: 0.03, rot: -0.04, dx: -0.02, dz: 0.01 },
    { y: 0.075, rot: 0.02, dx: 0.015, dz: -0.01 },
    { y: 0.12, rot: -0.015, dx: -0.01, dz: 0.015 },
    { y: 0.165, rot: 0.025, dx: 0.01, dz: -0.01 },
    { y: 0.21, rot: 0, dx: 0, dz: 0 },
  ]

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {layers.map((layer, idx) => (
        <group key={idx} position={[layer.dx, layer.y, layer.dz]} rotation={[0, layer.rot, 0]}>
          <RoundedBox args={[2.16, 0.044, 1.42]} radius={0.014} smoothness={2} castShadow receiveShadow>
            <meshStandardMaterial
              color={idx === layers.length - 1 ? '#ffffff' : idx % 2 === 0 ? '#f1f5f9' : accentColor}
              roughness={0.42}
            />
          </RoundedBox>
        </group>
      ))}
      <mesh position={[0, 0.238, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.06, 1.33]} />
        <meshBasicMaterial map={texture} />
      </mesh>
    </group>
  )
}

const HOUSE_ROW_X: Record<number, number[]> = {
  1: [0],
  2: [-0.155, 0.155],
  3: [-0.235, 0, 0.235],
  4: [-0.295, -0.098, 0.098, 0.295],
}

const HOUSE_STAGE_SPECS: {
  width: number
  depth: number
  wallH: number
  roofH: number
  floors: number
}[] = [
  { width: 0.2, depth: 0.175, wallH: 0.14, roofH: 0.095, floors: 1 }, // Rumah ke-1 (1 lantai)
  { width: 0.19, depth: 0.17, wallH: 0.22, roofH: 0.1, floors: 2 }, // Rumah ke-2 (2 lantai)
  { width: 0.18, depth: 0.165, wallH: 0.3, roofH: 0.105, floors: 3 }, // Rumah ke-3 (3 lantai)
  { width: 0.17, depth: 0.16, wallH: 0.39, roofH: 0.11, floors: 4 }, // Rumah ke-4 (4 lantai)
]

function PitchedHipRoof({
  width,
  depth,
  height,
  position,
  color,
}: {
  width: number
  depth: number
  height: number
  position: [number, number, number]
  color: string
}) {
  return (
    <group position={position} scale={[width, 1, depth]}>
      <mesh rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[Math.SQRT1_2, height, 4]} />
        <meshStandardMaterial color={color} roughness={0.3} />
      </mesh>
    </group>
  )
}

function getHotelRegion(countryCode?: AsianCountryCode): 'east_asia' | 'asean_resort' | 'modern_hub' {
  if (countryCode === 'cn' || countryCode === 'kr' || countryCode === 'jp') return 'east_asia'
  if (countryCode === 'sg' || countryCode === 'my') return 'modern_hub'
  return 'asean_resort'
}

function FacadeBox({
  args,
  position,
  floors,
  cols,
  style = 'classic',
  capColor = '#ffffff',
}: {
  args: [number, number, number]
  position: [number, number, number]
  floors: number
  cols: number
  style?: 'classic' | 'palace' | 'glass'
  capColor?: string
}) {
  const facadeTex = useMemo(
    () => getBuildingFacadeTexture(floors, cols, style),
    [floors, cols, style],
  )
  return (
    <mesh position={position} castShadow receiveShadow>
      <boxGeometry args={args} />
      <meshStandardMaterial attach="material-0" map={facadeTex} roughness={0.35} />
      <meshStandardMaterial attach="material-1" map={facadeTex} roughness={0.35} />
      <meshStandardMaterial attach="material-2" color={capColor} roughness={0.4} />
      <meshStandardMaterial attach="material-3" color="#cbd5e1" roughness={0.6} />
      <meshStandardMaterial attach="material-4" map={facadeTex} roughness={0.35} />
      <meshStandardMaterial attach="material-5" map={facadeTex} roughness={0.35} />
    </mesh>
  )
}

function PopScaleGroup({
  position,
  children,
  triggerKey,
}: {
  position: [number, number, number]
  children: React.ReactNode
  triggerKey: string | number
}) {
  const ref = useRef<THREE.Group>(null)
  const animRef = useRef(0)

  useEffect(() => {
    animRef.current = 0
  }, [triggerKey])

  useFrame((_, delta) => {
    const g = ref.current
    if (!g) return
    animRef.current = Math.min(1, animRef.current + delta * 3.8)
    const t = animRef.current
    const scale =
      t < 0.65 ? (t / 0.65) * 1.2 : 1.2 - ((t - 0.65) / 0.35) * 0.2
    g.scale.setScalar(Math.max(0.01, scale))
  })

  return (
    <group ref={ref} position={position}>
      {children}
    </group>
  )
}

function PagodaHotelModel({ ownerColor }: { ownerColor: string }) {
  return (
    <group>
      {/* Elevated grand imperial stone podium */}
      <mesh position={[0, 0.022, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.7, 0.044, 0.34]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.048, 0]} castShadow>
        <boxGeometry args={[0.64, 0.012, 0.29]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.35} roughness={0.3} />
      </mesh>
      {/* Front & back red ceremonial staircases */}
      <mesh position={[0, 0.018, 0.185]} castShadow>
        <boxGeometry args={[0.18, 0.032, 0.045]} />
        <meshStandardMaterial color="#dc2626" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.018, -0.185]} castShadow>
        <boxGeometry args={[0.18, 0.032, 0.045]} />
        <meshStandardMaterial color="#dc2626" roughness={0.4} />
      </mesh>

      {/* Tier 1: Grand Lower Palace Hall (3 floors) + 4 tall vermilion pillars */}
      <FacadeBox
        args={[0.56, 0.25, 0.24]}
        position={[0, 0.179, 0]}
        floors={3}
        cols={4}
        style="palace"
        capColor="#fef3c7"
      />
      {[
        [-0.27, 0.179, 0.115],
        [0.27, 0.179, 0.115],
        [-0.27, 0.179, -0.115],
        [0.27, 0.179, -0.115],
      ].map(([px, py, pz], idx) => (
        <mesh key={idx} position={[px, py, pz]} castShadow>
          <cylinderGeometry args={[0.022, 0.026, 0.25, 10]} />
          <meshStandardMaterial color="#dc2626" roughness={0.35} />
        </mesh>
      ))}
      <mesh position={[0, 0.313, 0]} castShadow>
        <boxGeometry args={[0.66, 0.018, 0.31]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.35} roughness={0.28} />
      </mesh>
      <PitchedHipRoof width={0.64} depth={0.3} height={0.11} position={[0, 0.377, 0]} color={ownerColor} />

      {/* Tier 2: Middle Royal Pagoda Level (2 floors) */}
      <FacadeBox
        args={[0.4, 0.21, 0.19]}
        position={[0, 0.465, 0]}
        floors={2}
        cols={3}
        style="palace"
        capColor="#fef3c7"
      />
      <mesh position={[0, 0.578, 0]} castShadow>
        <boxGeometry args={[0.5, 0.016, 0.25]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.35} roughness={0.28} />
      </mesh>
      <PitchedHipRoof width={0.48} depth={0.24} height={0.1} position={[0, 0.636, 0]} color={ownerColor} />

      {/* Tier 3: Top Imperial Pavilion (2 floors) */}
      <FacadeBox
        args={[0.25, 0.18, 0.14]}
        position={[0, 0.71, 0]}
        floors={2}
        cols={2}
        style="palace"
        capColor="#fef3c7"
      />
      <mesh position={[0, 0.808, 0]} castShadow>
        <boxGeometry args={[0.33, 0.014, 0.19]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.35} roughness={0.28} />
      </mesh>
      <PitchedHipRoof width={0.32} depth={0.185} height={0.12} position={[0, 0.875, 0]} color={ownerColor} />

      {/* Tall gleaming golden pagoda spire */}
      <mesh position={[0, 1.005, 0]} castShadow>
        <cylinderGeometry args={[0.01, 0.03, 0.16, 10]} />
        <meshStandardMaterial
          color="#fde047"
          emissive="#f59e0b"
          emissiveIntensity={0.45}
          metalness={0.6}
          roughness={0.2}
        />
      </mesh>
      <mesh position={[0, 1.09, 0]} castShadow>
        <octahedronGeometry args={[0.038, 0]} />
        <meshStandardMaterial
          color="#fde047"
          emissive="#f59e0b"
          emissiveIntensity={0.55}
          metalness={0.6}
          roughness={0.2}
        />
      </mesh>
    </group>
  )
}

function ResortHotelModel({ ownerColor }: { ownerColor: string }) {
  return (
    <group>
      {/* Grand travertine luxury resort podium */}
      <mesh position={[0, 0.022, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.74, 0.044, 0.36]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.45} />
      </mesh>
      {/* Gold podium trim */}
      <mesh position={[0, 0.048, 0]}>
        <boxGeometry args={[0.75, 0.008, 0.37]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.35} roughness={0.3} />
      </mesh>

      {/* Glowing infinity pool + parasols on front terrace */}
      <mesh position={[-0.14, 0.052, 0.12]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.28, 0.09]} />
        <meshStandardMaterial color="#06b6d4" emissive="#0891b2" emissiveIntensity={0.28} roughness={0.15} />
      </mesh>
      {[0.12, 0.24].map((ux, idx) => (
        <group key={idx} position={[ux, 0.05, 0.125]}>
          <mesh position={[0, 0.038, 0]} castShadow>
            <cylinderGeometry args={[0.008, 0.008, 0.075, 6]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0, 0.08, 0]} castShadow>
            <coneGeometry args={[0.055, 0.028, 8]} />
            <meshStandardMaterial color={idx === 0 ? '#f43f5e' : '#f59e0b'} roughness={0.35} />
          </mesh>
        </group>
      ))}

      {/* Left & Right 5-story Luxury Resort Wings */}
      {[-0.22, 0.22].map((wx, idx) => (
        <group key={idx} position={[wx, 0, -0.045]}>
          <FacadeBox
            args={[0.21, 0.36, 0.18]}
            position={[0, 0.23, 0]}
            floors={5}
            cols={2}
            style="classic"
          />
          <mesh position={[0, 0.418, 0]} castShadow>
            <boxGeometry args={[0.24, 0.016, 0.21]} />
            <meshStandardMaterial color="#ffffff" roughness={0.35} />
          </mesh>
          <PitchedHipRoof width={0.23} depth={0.2} height={0.09} position={[0, 0.471, 0]} color={ownerColor} />
        </group>
      ))}

      {/* Grand Central 8-Story Resort Atrium Tower */}
      <FacadeBox
        args={[0.32, 0.68, 0.22]}
        position={[0, 0.39, -0.045]}
        floors={8}
        cols={4}
        style="glass"
        capColor="#ffffff"
      />
      {/* Upper Luxury Sky Penthouse Tier (2 floors) */}
      <FacadeBox
        args={[0.24, 0.15, 0.17]}
        position={[0, 0.805, -0.045]}
        floors={2}
        cols={3}
        style="glass"
        capColor="#ffffff"
      />
      {/* Double white + gold penthouse cornice */}
      <mesh position={[0, 0.888, -0.045]} castShadow>
        <boxGeometry args={[0.28, 0.018, 0.2]} />
        <meshStandardMaterial color="#ffffff" roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.902, -0.045]} castShadow>
        <boxGeometry args={[0.26, 0.01, 0.185]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.45} roughness={0.25} />
      </mesh>
      <PitchedHipRoof width={0.275} depth={0.195} height={0.13} position={[0, 0.972, -0.045]} color={ownerColor} />

      {/* Golden Luxury Crown Emblem at apex */}
      <mesh position={[0, 1.07, -0.045]} castShadow>
        <octahedronGeometry args={[0.052, 0]} />
        <meshStandardMaterial
          color="#fde047"
          emissive="#f59e0b"
          emissiveIntensity={0.5}
          metalness={0.55}
          roughness={0.2}
        />
      </mesh>

      {/* Grand Front & Back Porte-Cochère VIP Canopies */}
      <mesh position={[0, 0.095, 0.085]} castShadow>
        <boxGeometry args={[0.2, 0.022, 0.06]} />
        <meshStandardMaterial color={ownerColor} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.052, 0.1]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.09, 0.1]} />
        <meshStandardMaterial color="#dc2626" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.095, -0.175]} castShadow>
        <boxGeometry args={[0.2, 0.022, 0.05]} />
        <meshStandardMaterial color={ownerColor} roughness={0.3} />
      </mesh>
    </group>
  )
}

function ModernTowerHotelModel({ ownerColor }: { ownerColor: string }) {
  return (
    <group>
      {/* Sleek stepped marble podium */}
      <mesh position={[0, 0.025, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.72, 0.05, 0.34]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.35} />
      </mesh>
      {/* VIP glowing entrance canopy */}
      <mesh position={[0, 0.085, 0.13]} castShadow>
        <boxGeometry args={[0.26, 0.024, 0.07]} />
        <meshStandardMaterial color={ownerColor} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.085, -0.13]} castShadow>
        <boxGeometry args={[0.26, 0.024, 0.07]} />
        <meshStandardMaterial color={ownerColor} roughness={0.3} />
      </mesh>

      {/* Twin 9-Story Glass Skyscraper Towers */}
      {[-0.19, 0.19].map((tx, idx) => (
        <group key={idx} position={[tx, 0, 0]}>
          <FacadeBox
            args={[0.23, 0.84, 0.21]}
            position={[0, 0.47, 0]}
            floors={9}
            cols={3}
            style="glass"
            capColor="#f8fafc"
          />
          {/* Gold vertical architectural fins */}
          <mesh position={[0, 0.47, 0.108]}>
            <boxGeometry args={[0.024, 0.84, 0.01]} />
            <meshStandardMaterial color="#fbbf24" metalness={0.5} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.47, -0.108]}>
            <boxGeometry args={[0.024, 0.84, 0.01]} />
            <meshStandardMaterial color="#fbbf24" metalness={0.5} roughness={0.25} />
          </mesh>
        </group>
      ))}

      {/* Iconic Cantilevered SkyPark Deck bridging both towers (Marina Bay style) */}
      <mesh position={[0, 0.925, 0]} castShadow>
        <boxGeometry args={[0.7, 0.065, 0.25]} />
        <meshStandardMaterial color={ownerColor} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.965, 0]}>
        <boxGeometry args={[0.66, 0.016, 0.21]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.45} roughness={0.25} />
      </mesh>
      {/* Rooftop SkyPool */}
      <mesh position={[0, 0.976, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.42, 0.11]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.4} roughness={0.12} />
      </mesh>

      {/* Twin Tall Golden Skyline Spires */}
      {[-0.22, 0.22].map((sx, idx) => (
        <mesh key={idx} position={[sx, 1.06, 0]} castShadow>
          <cylinderGeometry args={[0.008, 0.024, 0.18, 8]} />
          <meshStandardMaterial
            color="#fde047"
            emissive="#f59e0b"
            emissiveIntensity={0.5}
            metalness={0.6}
            roughness={0.2}
          />
        </mesh>
      ))}
    </group>
  )
}

function MonasHotelModel({ ownerColor }: { ownerColor: string }) {
  const marbleTex = useMemo(() => getMonasMarbleTexture(), [])
  const flameMatRef = useRef<THREE.MeshStandardMaterial>(null)

  const flameGeo = useMemo(() => {
    // Smooth organic central golden flame ("Lidah Api Monas") via LatheGeometry
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.026, 0.008),
      new THREE.Vector2(0.044, 0.028),
      new THREE.Vector2(0.049, 0.055),
      new THREE.Vector2(0.04, 0.092),
      new THREE.Vector2(0.025, 0.128),
      new THREE.Vector2(0.012, 0.158),
      new THREE.Vector2(0.004, 0.18),
      new THREE.Vector2(0.0, 0.196),
    ]
    return new THREE.LatheGeometry(pts, 20)
  }, [])

  const flameTongueGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.015, 0.012),
      new THREE.Vector2(0.018, 0.036),
      new THREE.Vector2(0.011, 0.068),
      new THREE.Vector2(0.0, 0.098),
    ]
    return new THREE.LatheGeometry(pts, 12)
  }, [])

  useEffect(() => {
    return () => {
      flameGeo.dispose()
      flameTongueGeo.dispose()
    }
  }, [flameGeo, flameTongueGeo])

  useFrame((state) => {
    if (flameMatRef.current) {
      flameMatRef.current.emissiveIntensity = 0.42 + Math.sin(state.clock.elapsedTime * 3.2) * 0.14
    }
  })

  return (
    <group>
      {/* Clean Medan Merdeka granite plaza with sleek subtle ownerColor lower plinth rim */}
      <RoundedBox
        args={[0.68, 0.018, 0.34]}
        radius={0.008}
        smoothness={3}
        position={[0, 0.009, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color={ownerColor} emissive={ownerColor} emissiveIntensity={0.22} roughness={0.35} />
      </RoundedBox>
      <RoundedBox
        args={[0.64, 0.026, 0.305]}
        radius={0.009}
        smoothness={3}
        position={[0, 0.022, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#cbd5e1" roughness={0.48} metalness={0.08} />
      </RoundedBox>
      {/* Neat emerald park wings + crisp reflecting basins */}
      {[-0.225, 0.225].map((gx, idx) => (
        <group key={idx}>
          <RoundedBox
            args={[0.145, 0.012, 0.24]}
            radius={0.004}
            smoothness={2}
            position={[gx, 0.038, 0]}
            receiveShadow
          >
            <meshStandardMaterial color="#15803d" roughness={0.75} />
          </RoundedBox>
          <mesh position={[gx, 0.045, 0.05]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.09, 0.075]} />
            <meshStandardMaterial
              color="#38bdf8"
              emissive="#0284c7"
              emissiveIntensity={0.25}
              roughness={0.14}
              metalness={0.2}
            />
          </mesh>
        </group>
      ))}

      {/* Clean Stepped Marble Museum Platform ("Pelataran Bawah") */}
      <RoundedBox
        args={[0.34, 0.034, 0.27]}
        radius={0.008}
        smoothness={3}
        position={[0, 0.051, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial map={marbleTex} color="#f1f5f9" roughness={0.36} />
      </RoundedBox>
      <RoundedBox
        args={[0.26, 0.062, 0.22]}
        radius={0.008}
        smoothness={3}
        position={[0, 0.098, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial map={marbleTex} color="#f8fafc" roughness={0.34} />
      </RoundedBox>
      {/* Stepped stone staircases & recessed dark portals */}
      {[-1, 1].map((zSign) => (
        <group key={`stair-${zSign}`}>
          <mesh position={[0, 0.045, zSign * 0.142]} castShadow>
            <boxGeometry args={[0.135, 0.022, 0.048]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.42} />
          </mesh>
          <mesh position={[0, 0.092, zSign * 0.111]}>
            <boxGeometry args={[0.072, 0.046, 0.01]} />
            <meshStandardMaterial color="#1e293b" roughness={0.25} metalness={0.3} />
          </mesh>
        </group>
      ))}

      {/* Flared Marble Cup ("Cawan Monas") + subtle recessed ownerColor cove uplight underneath */}
      <mesh position={[0, 0.168, 0]} rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.23, 0.122, 0.092, 4]} />
        <meshStandardMaterial map={marbleTex} color="#f8fafc" roughness={0.3} metalness={0.05} />
      </mesh>
      {/* Subtle recessed architectural uplight band tucked cleanly beneath the Cawan overhang */}
      <mesh position={[0, 0.198, 0]}>
        <boxGeometry args={[0.285, 0.012, 0.285]} />
        <meshStandardMaterial
          color={ownerColor}
          emissive={ownerColor}
          emissiveIntensity={0.65}
          roughness={0.25}
        />
      </mesh>
      {/* Pure white marble Cawan terrace deck & crisp parapet rim */}
      <RoundedBox
        args={[0.33, 0.026, 0.33]}
        radius={0.006}
        smoothness={3}
        position={[0, 0.222, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial map={marbleTex} color="#ffffff" roughness={0.28} />
      </RoundedBox>
      <RoundedBox
        args={[0.305, 0.012, 0.305]}
        radius={0.004}
        smoothness={2}
        position={[0, 0.24, 0]}
        castShadow
      >
        <meshStandardMaterial color="#e2e8f0" roughness={0.35} />
      </RoundedBox>

      {/* Pure Marble Slender Obelisk ("Tugu Monas") — clean uninterrupted monumental lines */}
      <mesh position={[0, 0.268, 0]} rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.102, 0.124, 0.05, 4]} />
        <meshStandardMaterial map={marbleTex} color="#f1f5f9" roughness={0.32} />
      </mesh>
      <mesh position={[0, 0.655, 0]} rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.043, 0.095, 0.81, 4]} />
        <meshStandardMaterial map={marbleTex} color="#ffffff" roughness={0.26} metalness={0.04} />
      </mesh>

      {/* Upper Observation Balcony ("Pelataran Puncak") in clean marble + illuminated ownerColor glass band */}
      <RoundedBox
        args={[0.108, 0.018, 0.108]}
        radius={0.005}
        smoothness={2}
        position={[0, 1.064, 0]}
        castShadow
      >
        <meshStandardMaterial color="#f1f5f9" roughness={0.3} />
      </RoundedBox>
      <mesh position={[0, 1.084, 0]}>
        <boxGeometry args={[0.074, 0.024, 0.074]} />
        <meshStandardMaterial
          color={ownerColor}
          emissive={ownerColor}
          emissiveIntensity={0.65}
          roughness={0.18}
          metalness={0.25}
        />
      </mesh>
      <RoundedBox
        args={[0.116, 0.016, 0.116]}
        radius={0.004}
        smoothness={2}
        position={[0, 1.102, 0]}
        castShadow
      >
        <meshStandardMaterial color="#ffffff" roughness={0.28} />
      </RoundedBox>

      {/* Bronze Torch Brazier & Sculpted Multi-Tongue Golden Lidah Api */}
      <mesh position={[0, 1.124, 0]} castShadow>
        <cylinderGeometry args={[0.036, 0.024, 0.032, 16]} />
        <meshStandardMaterial color="#92400e" metalness={0.85} roughness={0.24} />
      </mesh>
      <mesh geometry={flameGeo} position={[0, 1.138, 0]} castShadow>
        <meshStandardMaterial
          ref={flameMatRef}
          color="#fde047"
          emissive="#f59e0b"
          emissiveIntensity={0.46}
          metalness={0.92}
          roughness={0.14}
        />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => {
        const ang = (i / 5) * Math.PI * 2
        return (
          <mesh
            key={`tongue-${i}`}
            geometry={flameTongueGeo}
            position={[Math.cos(ang) * 0.024, 1.138, Math.sin(ang) * 0.024]}
            rotation={[Math.sin(ang) * 0.24, ang, -Math.cos(ang) * 0.24]}
          >
            <meshStandardMaterial
              color="#facc15"
              emissive="#f59e0b"
              emissiveIntensity={0.38}
              metalness={0.9}
              roughness={0.16}
            />
          </mesh>
        )
      })}
    </group>
  )
}

function PetronasTowerColumn({
  x,
  ownerColor,
  facadeTex,
}: {
  x: number
  ownerColor: string
  facadeTex: THREE.Texture
}) {
  // 5 stepped tiers using intersecting offset 4-sided prisms (8-pointed Rub el Hizb star floorplan!)
  const tiers = [
    { y: 0.21, h: 0.34, rBot: 0.118, rTop: 0.11 },
    { y: 0.51, h: 0.26, rBot: 0.102, rTop: 0.094 },
    { y: 0.74, h: 0.2, rBot: 0.084, rTop: 0.076 },
    { y: 0.91, h: 0.14, rBot: 0.066, rTop: 0.058 },
    { y: 1.03, h: 0.1, rBot: 0.048, rTop: 0.038 },
  ]

  return (
    <group position={[x, 0, 0]}>
      {/* Circular stainless-steel tower lobby drum */}
      <mesh position={[0, 0.042, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.128, 0.136, 0.032, 16]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.65} roughness={0.25} />
      </mesh>

      {tiers.map((tier, idx) => (
        <group key={`pt-${idx}`}>
          {/* Two 45°-offset square prisms forming Petronas's signature 8-pointed star geometry */}
          <mesh position={[0, tier.y, 0]} rotation={[0, 0, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[tier.rTop, tier.rBot, tier.h, 4]} />
            <meshStandardMaterial
              map={facadeTex}
              color="#ffffff"
              metalness={0.48}
              roughness={0.22}
            />
          </mesh>
          <mesh position={[0, tier.y, 0]} rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[tier.rTop, tier.rBot, tier.h, 4]} />
            <meshStandardMaterial
              map={facadeTex}
              color="#ffffff"
              metalness={0.48}
              roughness={0.22}
            />
          </mesh>
          {/* Sleek metallic setback collar ring between floors */}
          <mesh position={[0, tier.y + tier.h / 2, 0]} castShadow>
            <cylinderGeometry args={[tier.rTop * 0.96, tier.rTop * 1.02, 0.016, 16]} />
            <meshStandardMaterial color="#f8fafc" metalness={0.78} roughness={0.18} />
          </mesh>
        </group>
      ))}

      {/* Crown steel lantern dome + tall tapered pinnacle needle spire */}
      <mesh position={[0, 1.11, 0]} castShadow>
        <cylinderGeometry args={[0.016, 0.038, 0.075, 16]} />
        <meshStandardMaterial color="#f1f5f9" metalness={0.82} roughness={0.16} />
      </mesh>
      <mesh position={[0, 1.225, 0]} castShadow>
        <cylinderGeometry args={[0.004, 0.014, 0.165, 12]} />
        <meshStandardMaterial color="#f8fafc" metalness={0.9} roughness={0.12} />
      </mesh>
      {/* Subtle glowing ownerColor aviation beacon tip atop spire */}
      <mesh position={[0, 1.312, 0]}>
        <sphereGeometry args={[0.013, 10, 8]} />
        <meshStandardMaterial
          color={ownerColor}
          emissive={ownerColor}
          emissiveIntensity={0.85}
          roughness={0.2}
        />
      </mesh>
    </group>
  )
}

function PetronasHotelModel({ ownerColor }: { ownerColor: string }) {
  const facadeTex = useMemo(() => getPetronasTowerTexture(), [])

  return (
    <group>
      {/* KLCC Plaza framed cleanly in ownerColor lower plinth rim */}
      <RoundedBox
        args={[0.74, 0.018, 0.36]}
        radius={0.009}
        smoothness={3}
        position={[0, 0.009, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color={ownerColor}
          emissive={ownerColor}
          emissiveIntensity={0.26}
          roughness={0.34}
        />
      </RoundedBox>
      <RoundedBox
        args={[0.7, 0.024, 0.325]}
        radius={0.009}
        smoothness={3}
        position={[0, 0.022, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#cbd5e1" roughness={0.44} metalness={0.12} />
      </RoundedBox>

      {/* KLCC Park Emerald Lawns on outer wings & Symphony Lake water pool in front */}
      {[-0.27, 0.27].map((kx, idx) => (
        <RoundedBox
          key={`park-${idx}`}
          args={[0.12, 0.01, 0.25]}
          radius={0.004}
          smoothness={2}
          position={[kx, 0.036, 0]}
          receiveShadow
        >
          <meshStandardMaterial color="#16a34a" roughness={0.75} />
        </RoundedBox>
      ))}
      <mesh position={[0, 0.036, 0.108]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.24, 0.065]} />
        <meshStandardMaterial
          color="#38bdf8"
          emissive="#0284c7"
          emissiveIntensity={0.35}
          roughness={0.12}
          metalness={0.25}
        />
      </mesh>

      {/* Suria KLCC Concourse Atrium linking the two tower bases */}
      <RoundedBox
        args={[0.24, 0.062, 0.14]}
        radius={0.008}
        smoothness={2}
        position={[0, 0.062, -0.02]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color="#bae6fd"
          emissive="#0ea5e9"
          emissiveIntensity={0.24}
          roughness={0.15}
          metalness={0.35}
        />
      </RoundedBox>
      <mesh position={[0, 0.095, -0.02]} castShadow>
        <boxGeometry args={[0.255, 0.012, 0.152]} />
        <meshStandardMaterial color="#f1f5f9" metalness={0.7} roughness={0.2} />
      </mesh>
      {/* Subtle ownerColor canopy strip over Suria KLCC entrance */}
      <mesh position={[0, 0.065, 0.056]} castShadow>
        <boxGeometry args={[0.16, 0.012, 0.025]} />
        <meshStandardMaterial
          color={ownerColor}
          emissive={ownerColor}
          emissiveIntensity={0.45}
          roughness={0.25}
        />
      </mesh>

      {/* Twin Petronas 8-Pointed Star Silver-Glass Towers */}
      <PetronasTowerColumn x={-0.155} ownerColor={ownerColor} facadeTex={facadeTex} />
      <PetronasTowerColumn x={0.155} ownerColor={ownerColor} facadeTex={facadeTex} />

      {/* Iconic Double-Decked Skybridge (Floors 41-42) */}
      <group position={[0, 0.515, 0]}>
        <RoundedBox args={[0.24, 0.044, 0.066]} radius={0.008} smoothness={2} castShadow>
          <meshStandardMaterial
            color="#e2e8f0"
            metalness={0.72}
            roughness={0.18}
          />
        </RoundedBox>
        {/* Skybridge reflective blue glass ribbon */}
        <mesh position={[0, 0.002, 0]}>
          <boxGeometry args={[0.215, 0.024, 0.07]} />
          <meshStandardMaterial
            color="#bae6fd"
            emissive="#38bdf8"
            emissiveIntensity={0.42}
            roughness={0.12}
            metalness={0.35}
          />
        </mesh>
        {/* Crisp ownerColor accent bar along middle of Skybridge */}
        <mesh position={[0, -0.014, 0]}>
          <boxGeometry args={[0.215, 0.008, 0.071]} />
          <meshStandardMaterial
            color={ownerColor}
            emissive={ownerColor}
            emissiveIntensity={0.55}
            roughness={0.25}
          />
        </mesh>
      </group>

      {/* Signature Angled V-Shaped Skybridge Steel Support Struts */}
      {[-1, 1].map((side) => (
        <mesh
          key={`strut-${side}`}
          position={[side * 0.068, 0.425, 0]}
          rotation={[0, 0, side * 0.62]}
          castShadow
        >
          <cylinderGeometry args={[0.009, 0.012, 0.175, 10]} />
          <meshStandardMaterial color="#f1f5f9" metalness={0.82} roughness={0.18} />
        </mesh>
      ))}
    </group>
  )
}

const COIN_BURST_DIRS = Array.from({ length: 10 }, (_, idx) => {
  const angle = (idx / 10) * Math.PI * 2 + (idx % 2) * 0.22
  return {
    dx: Math.cos(angle) * (0.45 + (idx % 3) * 0.16),
    dz: Math.sin(angle) * (0.45 + (idx % 3) * 0.16),
    peakY: 0.95 + (idx % 3) * 0.28,
    spin: (idx % 2 === 0 ? 1 : -1) * (8 + idx),
  }
})

function RentImpact3DFX({
  impact,
  accentColor,
}: {
  impact: RentImpact
  accentColor: string
}) {
  const elapsedRef = useRef(0)
  const ringRef = useRef<THREE.Mesh>(null)
  const textGroupRef = useRef<THREE.Group>(null)
  const coinsGroupRef = useRef<THREE.Group>(null)

  useEffect(() => {
    elapsedRef.current = 0
  }, [impact.id])

  useFrame((state, delta) => {
    elapsedRef.current += delta
    const t = elapsedRef.current

    // Expanding shockwave ring (0 -> 1.2s)
    const ring = ringRef.current
    if (ring) {
      const p = Math.min(1, t / 1.1)
      const s = 0.4 + p * (impact.isHeavy ? 2.1 : 1.55)
      ring.scale.set(s, s, 1)
      const mat = ring.material as THREE.MeshBasicMaterial
      mat.opacity = Math.max(0, (1 - p) * 0.85)
    }

    // Golden coin fountain burst (0 -> 1.35s)
    const coins = coinsGroupRef.current
    if (coins) {
      const p = Math.min(1, t / 1.35)
      coins.visible = p < 1
      coins.children.forEach((child, idx) => {
        const spec = COIN_BURST_DIRS[idx]
        if (!spec) return
        const arc = Math.sin(p * Math.PI)
        child.position.set(
          spec.dx * p,
          0.25 + arc * spec.peakY,
          spec.dz * p,
        )
        child.rotation.y = t * spec.spin
        child.rotation.x = t * 5
        const cs = p < 0.85 ? 1 : Math.max(0, (1 - p) / 0.15)
        child.scale.setScalar(cs)
      })
    }

    // Rising camera-facing floating rent text (-$X)
    const tg = textGroupRef.current
    if (tg) {
      const p = Math.min(1, t / 2.2)
      tg.visible = p < 1
      tg.position.y = (impact.houseLevel >= 5 ? 1.15 : 0.78) + p * 0.95
      tg.quaternion.copy(state.camera.quaternion)
      const scalePop = t < 0.18 ? 0.5 + (t / 0.18) * 0.7 : Math.max(0.85, 1.2 - (t - 0.18) * 0.2)
      tg.scale.setScalar(p > 0.85 ? scalePop * Math.max(0, (1 - p) / 0.15) : scalePop)
    }
  })

  return (
    <group position={[0, 0.1, 0]}>
      <mesh ref={ringRef} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.38, 0.54, 32]} />
        <meshBasicMaterial
          color={impact.isHeavy ? '#f43f5e' : accentColor}
          transparent
          opacity={0.85}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      <group ref={coinsGroupRef}>
        {COIN_BURST_DIRS.map((_, idx) => (
          <mesh key={idx} castShadow>
            <cylinderGeometry args={[0.075, 0.075, 0.024, 14]} />
            <meshStandardMaterial
              color="#facc15"
              emissive="#f59e0b"
              emissiveIntensity={0.45}
              metalness={0.75}
              roughness={0.2}
            />
          </mesh>
        ))}
      </group>

      <group ref={textGroupRef} position={[0, 0.9, 0]}>
        <Text
          font={GAME_FONT_URL}
          fontSize={impact.isHeavy ? 0.36 : 0.28}
          color={impact.isHeavy ? '#fb7185' : '#fde047'}
          outlineWidth={0.028}
          outlineColor="#0f172a"
          anchorX="center"
          anchorY="middle"
        >
          {`-$${impact.amount.toLocaleString()}`}
        </Text>
      </group>
    </group>
  )
}

const FIREWORK_PALETTE = [
  '#fde047',
  '#f43f5e',
  '#38bdf8',
  '#a855f7',
  '#4ade80',
  '#fb923c',
  '#f472b6',
]

// Shared GPU geometries & materials for fireworks so building houses/hotels triggers zero shader compiles or buffer stalls
const SHARED_FW_SPARK_GEO = new THREE.OctahedronGeometry(1, 0)
const SHARED_FW_ROCKET_GEO = new THREE.ConeGeometry(0.032, 0.14, 6)
const SHARED_FW_TAIL_GEO = new THREE.ConeGeometry(0.022, 0.24, 5)
const SHARED_FW_RING_GEO = new THREE.TorusGeometry(0.55, 0.024, 6, 20)
const SHARED_FW_CORE_GEO = new THREE.SphereGeometry(1, 8, 8)
const SHARED_FW_SPARK_MAT = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
const SHARED_FW_TAIL_MAT = new THREE.MeshBasicMaterial({
  color: '#fef08a',
  transparent: true,
  opacity: 0.85,
  toneMapped: false,
})

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

interface FireworkSparkSpec {
  dx: number
  dy: number
  dz: number
  speed: number
  color: string
  spin: number
  scaleBase: number
}

interface FireworkShellSpec {
  delay: number
  launchDur: number
  burstDur: number
  startX: number
  startZ: number
  peakX: number
  peakY: number
  peakZ: number
  ringColor: string
  sparks: FireworkSparkSpec[]
}

function BuildFireworks3DFX({
  firework,
  position,
  accentColor,
}: {
  firework: BuildFirework
  position: [number, number, number]
  accentColor: string
}) {
  const elapsedRef = useRef(0)
  const sparkInstRef = useRef<THREE.InstancedMesh>(null)
  const rocketInstRef = useRef<THREE.InstancedMesh>(null)
  const tailInstRef = useRef<THREE.InstancedMesh>(null)
  const ringRefs = useRef<(THREE.Mesh | null)[]>([])
  const coreRefs = useRef<(THREE.Mesh | null)[]>([])
  const dummy = useMemo(() => new THREE.Object3D(), [])

  useEffect(() => {
    elapsedRef.current = 0
  }, [firework.id])

  const { shells, fountainCount, fountainDur, totalSparks, sparkColors } = useMemo(() => {
    const isHotel = firework.isHotel
    const shellCount = isHotel ? 5 : 3
    const sparksPerShell = isHotel ? 20 : 14
    const fCount = isHotel ? 18 : 10
    const fDur = isHotel ? 2.4 : 1.45

    const builtShells: FireworkShellSpec[] = Array.from({ length: shellCount }, (_, sIdx) => {
      const baseSeed = firework.id * 97 + sIdx * 31
      const ang = (sIdx / shellCount) * Math.PI * 2 + seededRand(baseSeed) * 0.45
      const launchR = 0.24 + seededRand(baseSeed + 1) * 0.22
      const peakR = (isHotel ? 0.62 : 0.42) + seededRand(baseSeed + 2) * (isHotel ? 0.42 : 0.26)
      const peakY = (isHotel ? 2.0 : 1.52) + seededRand(baseSeed + 3) * (isHotel ? 0.9 : 0.45)
      const shellColor =
        sIdx % 3 === 0 ? accentColor : FIREWORK_PALETTE[sIdx % FIREWORK_PALETTE.length]

      const sparks: FireworkSparkSpec[] = Array.from({ length: sparksPerShell }, (__, pIdx) => {
        const pSeed = baseSeed * 13 + pIdx * 19
        const yUnit = 1 - ((pIdx + 0.5) / sparksPerShell) * 2
        const rUnit = Math.sqrt(Math.max(0, 1 - yUnit * yUnit))
        const theta = pIdx * 2.39996 + seededRand(pSeed) * 0.35
        const speedJitter = 0.68 + seededRand(pSeed + 2) * 0.55
        const baseSpread = isHotel ? 1.22 : 0.86
        return {
          dx: Math.cos(theta) * rUnit,
          dy: yUnit,
          dz: Math.sin(theta) * rUnit,
          speed: baseSpread * speedJitter,
          color:
            pIdx % 4 === 0
              ? '#ffffff'
              : pIdx % 3 === 0
                ? shellColor
                : FIREWORK_PALETTE[(sIdx + pIdx) % FIREWORK_PALETTE.length],
          spin: (pIdx % 2 === 0 ? 1 : -1) * (7 + (pIdx % 5) * 2),
          scaleBase: (isHotel ? 0.062 : 0.048) * (pIdx % 2 === 0 ? 1.15 : 0.85),
        }
      })

      return {
        delay: isHotel ? sIdx * 0.24 : sIdx * 0.28,
        launchDur: isHotel ? 0.36 : 0.33,
        burstDur: isHotel ? 1.8 : 1.5,
        startX: Math.cos(ang) * launchR,
        startZ: Math.sin(ang) * launchR * 0.72,
        peakX: Math.cos(ang) * peakR,
        peakY,
        peakZ: Math.sin(ang) * peakR * 0.72,
        ringColor: shellColor,
        sparks,
      }
    })

    const colors: string[] = []
    for (const sh of builtShells) {
      for (const sp of sh.sparks) colors.push(sp.color)
    }
    for (let i = 0; i < fCount; i += 1) {
      colors.push(i % 3 === 0 ? accentColor : '#fde047')
    }

    return {
      shells: builtShells,
      fountainCount: fCount,
      fountainDur: fDur,
      totalSparks: colors.length,
      sparkColors: colors,
    }
  }, [firework.id, firework.isHotel, accentColor])

  useLayoutEffect(() => {
    const tmpColor = new THREE.Color()
    const sparkInst = sparkInstRef.current
    if (sparkInst) {
      for (let i = 0; i < sparkColors.length; i += 1) {
        tmpColor.set(sparkColors[i])
        sparkInst.setColorAt(i, tmpColor)
        dummy.position.set(0, -50, 0)
        dummy.scale.setScalar(0)
        dummy.updateMatrix()
        sparkInst.setMatrixAt(i, dummy.matrix)
      }
      if (sparkInst.instanceColor) sparkInst.instanceColor.needsUpdate = true
      sparkInst.instanceMatrix.needsUpdate = true
    }

    const rocketInst = rocketInstRef.current
    const tailInst = tailInstRef.current
    for (let sIdx = 0; sIdx < shells.length; sIdx += 1) {
      if (rocketInst) {
        tmpColor.set(shells[sIdx].ringColor)
        rocketInst.setColorAt(sIdx, tmpColor)
        dummy.position.set(0, -50, 0)
        dummy.scale.setScalar(0)
        dummy.updateMatrix()
        rocketInst.setMatrixAt(sIdx, dummy.matrix)
      }
      if (tailInst) {
        dummy.position.set(0, -50, 0)
        dummy.scale.setScalar(0)
        dummy.updateMatrix()
        tailInst.setMatrixAt(sIdx, dummy.matrix)
      }
    }
    if (rocketInst) {
      if (rocketInst.instanceColor) rocketInst.instanceColor.needsUpdate = true
      rocketInst.instanceMatrix.needsUpdate = true
    }
    if (tailInst) {
      tailInst.instanceMatrix.needsUpdate = true
    }
  }, [shells, sparkColors, dummy])

  useFrame((_, delta) => {
    elapsedRef.current += Math.min(delta, 0.1)
    const t = elapsedRef.current
    const sparkInst = sparkInstRef.current
    const rocketInst = rocketInstRef.current
    const tailInst = tailInstRef.current

    let sparkIdx = 0
    for (let sIdx = 0; sIdx < shells.length; sIdx += 1) {
      const shell = shells[sIdx]
      const localT = t - shell.delay

      // Phase 1: Rising glowing firework rocket + tail
      const launching = localT >= 0 && localT < shell.launchDur
      if (rocketInst && tailInst) {
        if (launching) {
          const lp = localT / shell.launchDur
          const easeOut = 1 - Math.pow(1 - lp, 2)
          const rx = THREE.MathUtils.lerp(shell.startX, shell.peakX, easeOut)
          const ry = THREE.MathUtils.lerp(0.12, shell.peakY, easeOut)
          const rz = THREE.MathUtils.lerp(shell.startZ, shell.peakZ, easeOut)
          const rotX = (shell.peakZ - shell.startZ) * 0.35
          const rotZ = -(shell.peakX - shell.startX) * 0.35

          dummy.position.set(rx, ry, rz)
          dummy.rotation.set(rotX, 0, rotZ)
          dummy.scale.setScalar(1)
          dummy.updateMatrix()
          rocketInst.setMatrixAt(sIdx, dummy.matrix)

          dummy.position.set(rx, ry - 0.14, rz)
          dummy.rotation.set(rotX + Math.PI, 0, rotZ)
          dummy.scale.setScalar(1)
          dummy.updateMatrix()
          tailInst.setMatrixAt(sIdx, dummy.matrix)
        } else {
          dummy.position.set(0, -50, 0)
          dummy.scale.setScalar(0)
          dummy.updateMatrix()
          rocketInst.setMatrixAt(sIdx, dummy.matrix)
          tailInst.setMatrixAt(sIdx, dummy.matrix)
        }
      }

      // Phase 2: 3D Starburst sparks in single InstancedMesh
      const burstT = localT - shell.launchDur
      const inBurst = burstT >= 0 && burstT < shell.burstDur
      if (sparkInst) {
        if (inBurst) {
          const bp = burstT / shell.burstDur
          const expand = 1 - Math.pow(1 - bp, 2.2)
          const gravityDrop = -0.68 * bp * bp
          const twinkle = 0.8 + Math.sin(t * 28 + sIdx * 3) * 0.25
          const fadeScale = bp < 0.14 ? bp / 0.14 : bp > 0.65 ? Math.max(0, (1 - bp) / 0.35) : 1

          for (let pIdx = 0; pIdx < shell.sparks.length; pIdx += 1) {
            const spec = shell.sparks[pIdx]
            const dist = spec.speed * expand
            dummy.position.set(
              shell.peakX + spec.dx * dist,
              shell.peakY + spec.dy * dist + gravityDrop,
              shell.peakZ + spec.dz * dist,
            )
            dummy.rotation.set(t * spec.spin, t * spec.spin * 0.8, 0)
            dummy.scale.setScalar(Math.max(0.001, spec.scaleBase * fadeScale * twinkle))
            dummy.updateMatrix()
            sparkInst.setMatrixAt(sparkIdx++, dummy.matrix)
          }
        } else {
          for (let pIdx = 0; pIdx < shell.sparks.length; pIdx += 1) {
            dummy.position.set(0, -50, 0)
            dummy.scale.setScalar(0)
            dummy.updateMatrix()
            sparkInst.setMatrixAt(sparkIdx++, dummy.matrix)
          }
        }
      }

      const ring = ringRefs.current[sIdx]
      if (ring) {
        if (inBurst && burstT < 0.85) {
          ring.visible = true
          const rp = burstT / 0.85
          const maxRing = firework.isHotel ? 1.55 : 1.05
          ring.scale.setScalar(0.15 + rp * maxRing)
          ring.rotation.set(Math.PI / 2 + sIdx * 0.4, sIdx * 0.6, 0)
          ;(ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - rp) * 0.9)
        } else {
          ring.visible = false
        }
      }

      const core = coreRefs.current[sIdx]
      if (core) {
        if (inBurst && burstT < 0.32) {
          core.visible = true
          const cp = burstT / 0.32
          const flashSize = (firework.isHotel ? 0.36 : 0.24) * (1 - cp * 0.72)
          core.scale.setScalar(Math.max(0.01, flashSize))
          ;(core.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - cp) * 0.95)
        } else {
          core.visible = false
        }
      }
    }

    // Ground courtyard celebratory gold spark fountains flanking the complex (same InstancedMesh!)
    if (sparkInst) {
      const fScaleBase = firework.isHotel ? 0.046 : 0.036
      for (let i = 0; i < fountainCount; i += 1) {
        if (t >= fountainDur) {
          dummy.position.set(0, -50, 0)
          dummy.scale.setScalar(0)
          dummy.updateMatrix()
          sparkInst.setMatrixAt(sparkIdx++, dummy.matrix)
          continue
        }
        const life = ((t * 1.9 + i * (1 / fountainCount)) % 1 + 1) % 1
        const side = i % 2 === 0 ? -1 : 1
        const spreadX = (firework.isHotel ? 0.48 : 0.36) * side + Math.cos(i * 2.1) * 0.22 * life
        const spreadZ = 0.16 + Math.sin(i * 1.7) * 0.22 * life
        const maxH = firework.isHotel ? 1.25 : 0.78
        const arcY = 0.06 + Math.sin(life * Math.PI) * maxH
        const s =
          fScaleBase *
          Math.max(0.02, (1 - life * 0.75) * (t > fountainDur - 0.35 ? (fountainDur - t) / 0.35 : 1))
        dummy.position.set(spreadX, arcY, spreadZ)
        dummy.rotation.set(t * 9 + i, t * 7, 0)
        dummy.scale.setScalar(s)
        dummy.updateMatrix()
        sparkInst.setMatrixAt(sparkIdx++, dummy.matrix)
      }
      sparkInst.instanceMatrix.needsUpdate = true
    }

    if (rocketInst) rocketInst.instanceMatrix.needsUpdate = true
    if (tailInst) tailInst.instanceMatrix.needsUpdate = true
  })

  return (
    <group position={position}>
      <instancedMesh
        ref={sparkInstRef}
        args={[SHARED_FW_SPARK_GEO, SHARED_FW_SPARK_MAT, totalSparks]}
        frustumCulled={false}
        dispose={null}
      />
      <instancedMesh
        ref={rocketInstRef}
        args={[SHARED_FW_ROCKET_GEO, SHARED_FW_SPARK_MAT, shells.length]}
        frustumCulled={false}
        dispose={null}
      />
      <instancedMesh
        ref={tailInstRef}
        args={[SHARED_FW_TAIL_GEO, SHARED_FW_TAIL_MAT, shells.length]}
        frustumCulled={false}
        dispose={null}
      />

      {shells.map((shell, sIdx) => (
        <group key={`shell-fx-${firework.id}-${sIdx}`}>
          <mesh
            ref={(el) => {
              ringRefs.current[sIdx] = el
            }}
            geometry={SHARED_FW_RING_GEO}
            position={[shell.peakX, shell.peakY, shell.peakZ]}
            visible={false}
            dispose={null}
          >
            <meshBasicMaterial color={shell.ringColor} transparent opacity={0.9} depthWrite={false} />
          </mesh>
          <mesh
            ref={(el) => {
              coreRefs.current[sIdx] = el
            }}
            geometry={SHARED_FW_CORE_GEO}
            position={[shell.peakX, shell.peakY, shell.peakZ]}
            visible={false}
            dispose={null}
          >
            <meshBasicMaterial color="#ffffff" transparent opacity={0.95} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function PropertyBuildings3D({
  position,
  scale = 1,
  level,
  ownerColor,
  tileId,
  countryCode,
  bounceNonce = 0,
}: {
  position: [number, number, number]
  scale?: number
  level: number
  ownerColor: string
  tileId: number
  countryCode?: AsianCountryCode
  bounceNonce?: number
}) {
  if (level <= 0) return null

  if (level >= 5) {
    const region = getHotelRegion(countryCode)
    const landmarkKey = tileId === 16 ? 'monas' : tileId === 13 ? 'petronas' : region
    return (
      <group position={position} rotation={[0, Math.PI, 0]} scale={[scale, scale, scale]}>
        <PopScaleGroup
          position={[0, 0, 0]}
          triggerKey={`hotel-${landmarkKey}-${bounceNonce}`}
        >
          {tileId === 16 ? (
            <MonasHotelModel ownerColor={ownerColor} />
          ) : tileId === 13 ? (
            <PetronasHotelModel ownerColor={ownerColor} />
          ) : region === 'east_asia' ? (
            <PagodaHotelModel ownerColor={ownerColor} />
          ) : region === 'modern_hub' ? (
            <ModernTowerHotelModel ownerColor={ownerColor} />
          ) : (
            <ResortHotelModel ownerColor={ownerColor} />
          )}
        </PopScaleGroup>
      </group>
    )
  }

  const count = Math.min(4, Math.max(1, level))
  const offsets = HOUSE_ROW_X[count] ?? HOUSE_ROW_X[1]

  return (
    <group position={position} rotation={[0, Math.PI, 0]} scale={[scale, scale, scale]}>
      {offsets.map((x, idx) => {
        const spec = HOUSE_STAGE_SPECS[idx] ?? HOUSE_STAGE_SPECS[0]
        return (
          <PopScaleGroup key={idx} position={[x, 0, 0]} triggerKey={`house-${idx}-${bounceNonce}`}>
            {/* Stone plinth */}
            <mesh position={[0, 0.012, 0]} castShadow receiveShadow>
              <boxGeometry args={[spec.width + 0.018, 0.024, spec.depth + 0.018]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.45} />
            </mesh>
            {/* Stepped white building with glass window facade (1 -> 2 -> 3 -> 4 floors) */}
            <FacadeBox
              args={[spec.width, spec.wallH, spec.depth]}
              position={[0, 0.024 + spec.wallH / 2, 0]}
              floors={spec.floors}
              cols={2}
              style="classic"
            />
            {/* White roof cornice overhang */}
            <mesh position={[0, 0.024 + spec.wallH + 0.01, 0]} castShadow>
              <boxGeometry args={[spec.width + 0.03, 0.02, spec.depth + 0.03]} />
              <meshStandardMaterial color="#ffffff" roughness={0.35} />
            </mesh>
            {/* Owner-colored pitched hip roof cleanly matched to width & depth */}
            <PitchedHipRoof
              width={spec.width + 0.024}
              depth={spec.depth + 0.024}
              height={spec.roofH}
              position={[0, 0.024 + spec.wallH + 0.02 + spec.roofH / 2, 0]}
              color={ownerColor}
            />
            {/* Front & back entrance awnings */}
            <mesh position={[0, 0.056, spec.depth / 2 + 0.016]} castShadow>
              <boxGeometry args={[spec.width * 0.5, 0.016, 0.032]} />
              <meshStandardMaterial color={ownerColor} roughness={0.35} />
            </mesh>
            <mesh position={[0, 0.056, -spec.depth / 2 - 0.016]} castShadow>
              <boxGeometry args={[spec.width * 0.5, 0.016, 0.032]} />
              <meshStandardMaterial color={ownerColor} roughness={0.35} />
            </mesh>
          </PopScaleGroup>
        )
      })}
    </group>
  )
}

function HiddenTrapBeacon3D({
  position,
  kind,
}: {
  position: [number, number, number]
  kind: HiddenTrapKind
}) {
  const coreRef = useRef<THREE.Mesh>(null)
  const color =
    kind === 'net_snare'
      ? '#22d3ee'
      : kind === 'cash_bomb'
        ? '#ef4444'
        : kind === 'teleport_owner'
          ? '#a855f7'
          : kind === 'steal_card'
            ? '#f59e0b'
            : '#38bdf8'

  useFrame((state) => {
    const m = coreRef.current
    if (!m) return
    const pulse = 1 + Math.sin(state.clock.elapsedTime * 5.2) * 0.16
    m.scale.setScalar(pulse)
    m.rotation.y = state.clock.elapsedTime * 1.4
  })

  return (
    <group position={position}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} castShadow={false} receiveShadow={false}>
        <ringGeometry args={[0.075, 0.125, 16]} />
        <meshBasicMaterial color={color} transparent opacity={0.85} />
      </mesh>
      <mesh ref={coreRef} position={[0, 0.055, 0]} castShadow={false} receiveShadow={false}>
        <octahedronGeometry args={[0.072, 0]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={1.15}
          roughness={0.25}
          metalness={0.35}
        />
      </mesh>
    </group>
  )
}

function OwnerWavingFlag3D({
  position,
  ownerColor,
  ownerToken,
  isMortgaged,
  isMonopolyComplete,
  seed,
}: {
  position: [number, number, number]
  ownerColor: string
  ownerToken: TokenShape
  isMortgaged: boolean
  isMonopolyComplete: boolean
  seed: number
}) {
  const FLAG_W = 0.44
  const FLAG_H = 0.25
  const POLE_H = 0.68
  const flagY = isMortgaged ? 0.34 : 0.52

  const flagTex = useMemo(
    () => getOwnerFlagTexture(ownerToken, ownerColor, isMortgaged, isMonopolyComplete),
    [ownerToken, ownerColor, isMortgaged, isMonopolyComplete],
  )

  const { geometry, basePositions } = useMemo(() => {
    const geom = new THREE.PlaneGeometry(FLAG_W, FLAG_H, 8, 3)
    // Anchor left edge at x = 0 and extend flag inward (-X) over its own tile
    geom.translate(-FLAG_W / 2, 0, 0)
    const posAttr = geom.attributes.position as THREE.BufferAttribute
    // Slight pennant swallowtail notch at the fluttering tip (u -> 1)
    for (let i = 0; i < posAttr.count; i += 1) {
      const x = posAttr.getX(i)
      const y = posAttr.getY(i)
      const u = Math.min(1, Math.max(0, -x / FLAG_W))
      const centerFactor = 1 - Math.min(1, Math.abs(y) / (FLAG_H * 0.5))
      if (u > 0.85) {
        const notch = ((u - 0.85) / 0.15) * centerFactor * 0.065
        posAttr.setX(i, x + notch)
      }
    }
    geom.computeVertexNormals()
    return {
      geometry: geom,
      basePositions: new Float32Array(posAttr.array as Float32Array),
    }
  }, [])

  useEffect(() => {
    return () => {
      geometry.dispose()
    }
  }, [geometry])

  const flagMeshRef = useRef<THREE.Mesh>(null)

  useFrame((state) => {
    const t = state.clock.elapsedTime
    const windSpeed = isMortgaged ? 2.6 : isMonopolyComplete ? 7.4 : 6.0
    const ampScale = isMortgaged ? 0.34 : isMonopolyComplete ? 1.18 : 1.0

    const posAttr = geometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < posAttr.count; i += 1) {
      const bx = basePositions[i * 3]
      const by = basePositions[i * 3 + 1]
      const u = Math.min(1, Math.max(0, -bx / FLAG_W))
      if (u <= 0.001) {
        posAttr.setXYZ(i, bx, by, 0)
        continue
      }
      const wave1 = Math.sin(u * 6.4 - t * windSpeed + seed) * 0.088 * ampScale * Math.pow(u, 1.08)
      const wave2 =
        Math.sin(u * 11.8 - t * (windSpeed * 1.62) + seed * 1.37) * 0.024 * ampScale * u
      const yBillow =
        Math.sin(u * 4.3 - t * (windSpeed * 0.85) + seed * 0.8) * 0.03 * ampScale * u +
        (isMortgaged ? -0.065 * u : 0.018 * u)
      const xPull = Math.abs(wave1) * 0.14 * u
      posAttr.setXYZ(i, bx + xPull, by + yBillow, wave1 + wave2)
    }
    posAttr.needsUpdate = true
    geometry.computeVertexNormals()
  })

  return (
    <group position={position}>
      {/* Pole plinth (glows subtly in owner color when Monopoly is complete) */}
      <mesh position={[0, 0.018, 0]} castShadow>
        <cylinderGeometry args={[0.052, 0.062, 0.038, 12]} />
        <meshStandardMaterial
          color={isMonopolyComplete && !isMortgaged ? ownerColor : '#334155'}
          emissive={isMonopolyComplete && !isMortgaged ? ownerColor : '#000000'}
          emissiveIntensity={isMonopolyComplete && !isMortgaged ? 0.55 : 0}
          metalness={0.5}
          roughness={0.3}
        />
      </mesh>
      {/* Taller tapered metallic flagpole */}
      <mesh position={[0, POLE_H / 2, 0]} castShadow>
        <cylinderGeometry args={[0.02, 0.03, POLE_H, 10]} />
        <meshStandardMaterial color="#f8fafc" metalness={0.65} roughness={0.22} />
      </mesh>
      {/* Pole finial: sleek chrome/silver spearhead crest on complete monopoly, silver orb otherwise (zero yellow) */}
      {isMonopolyComplete && !isMortgaged ? (
        <group position={[0, POLE_H + 0.015, 0]}>
          <mesh position={[0, 0, 0]}>
            <cylinderGeometry args={[0.038, 0.038, 0.024, 12]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.18} />
          </mesh>
          <mesh position={[0, 0.058, 0]} castShadow>
            <coneGeometry args={[0.044, 0.1, 8]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive={ownerColor}
              emissiveIntensity={0.45}
              metalness={0.88}
              roughness={0.14}
            />
          </mesh>
        </group>
      ) : (
        <mesh position={[0, POLE_H + 0.022, 0]} castShadow>
          <sphereGeometry args={[0.04, 10, 8]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.78} roughness={0.22} />
        </mesh>
      )}
      {/* Silver hoist rings */}
      {[flagY + FLAG_H * 0.38, flagY - FLAG_H * 0.38].map((ry, idx) => (
        <mesh key={idx} position={[0, ry, 0]}>
          <cylinderGeometry args={[0.032, 0.032, 0.02, 8]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.22} />
        </mesh>
      ))}
      {/* Large animated waving cloth banner */}
      <mesh
        ref={flagMeshRef}
        geometry={geometry}
        position={[0, flagY, 0]}
        rotation={[0, -0.18, 0]}
        castShadow
      >
        <meshStandardMaterial
          map={flagTex}
          color="#ffffff"
          emissive="#ffffff"
          emissiveMap={flagTex}
          emissiveIntensity={isMortgaged ? 0.08 : isMonopolyComplete ? 0.38 : 0.25}
          roughness={0.38}
          metalness={0.05}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  )
}

interface TileMeshProps {
  tile: Tile
  ownerColor?: string
  ownerToken?: TokenShape
  houseLevel?: number
  isMortgaged?: boolean
  isMonopolyComplete?: boolean
  isCurrentLanding?: boolean
  isInPathTrail?: boolean
  isDangerZone?: boolean
  activeRentImpact?: RentImpact | null
  tileFireworks?: BuildFirework[]
  showBuyFirstBadge?: boolean
  hiddenTrapKind?: HiddenTrapKind | null
  rentPhase?: number
  isSelected: boolean
  onSelect: (tileId: number) => void
  onHoverChange: (tileId: number | null) => void
}

const TileMesh = memo(function TileMesh({
  tile,
  ownerColor,
  ownerToken = 'crown',
  houseLevel = 0,
  isMortgaged = false,
  isMonopolyComplete = false,
  isCurrentLanding = false,
  isInPathTrail = false,
  isDangerZone = false,
  activeRentImpact = null,
  tileFireworks = EMPTY_FIREWORKS,
  showBuyFirstBadge = false,
  hiddenTrapKind = null,
  rentPhase = 1,
  isSelected,
  onSelect,
  onHoverChange,
}: TileMeshProps) {
  const [hovered, setHovered] = useState(false)
  const liftGroupRef = useRef<THREE.Group>(null)
  const flagGroupRef = useRef<THREE.Group>(null)
  const transform = TILE_TRANSFORMS[tile.id]
  const surfaceColor = getTileSurfaceColor(tile)
  const stripColor = getOuterStripColor(tile)
  const w = transform.width - 0.04
  const d = transform.depth - 0.04
  const hasBuildings = Boolean(ownerColor && tile.type === 'property' && houseLevel > 0)
  // Tiles directly flanking a corner (id % 10 === 1 or 9) shift slightly away from the shared corner diagonal
  const cornerAdjSign = tile.id % 10 === 1 ? -1 : tile.id % 10 === 9 ? 1 : 0
  const buildingX = cornerAdjSign * 0.14
  const buildingZ = cornerAdjSign !== 0 ? -d / 2 - 0.165 : -d / 2 - 0.21
  const buildingScale = cornerAdjSign !== 0 ? 0.84 : 1
  const buyFirstBadgeZ = hasBuildings ? -d / 2 - 0.49 : -d / 2 - 0.14
  const targetFlagX = hasBuildings && cornerAdjSign !== 0 ? cornerAdjSign * 0.22 : 0
  const targetFlagZ = showBuyFirstBadge
    ? hasBuildings
      ? -d / 2 - 0.8
      : -d / 2 - 0.45
    : hasBuildings
      ? -d / 2 - 0.6
      : -d / 2 - 0.25

  const flagTex = useMemo(
    () => (tile.isCountryHub && tile.countryCode ? getFlagTexture(tile.countryCode) : null),
    [tile.isCountryHub, tile.countryCode],
  )
  const vignetteTex = useMemo(() => getVignetteOverlayTexture(), [])
  const labelPillTex = useMemo(() => getLabelPillTexture(), [])
  const landmarkTex = useSafeLandmarkTexture(tile.image, transform.isCorner ? 1 : ART_ASPECT)
  const darkTextOnYellow = tile.group === 'yellow'

  const highlightTex = useMemo(() => {
    if (activeRentImpact) return getTileHighlightTexture('#f43f5e', 0.35)
    if (isSelected) return getTileHighlightTexture('#fde047', 0.16)
    if (hovered) return getTileHighlightTexture('#ffffff', 0.12)
    if (isInPathTrail) return getTileHighlightTexture('#22d3ee', 0.22)
    if (isDangerZone) return getTileHighlightTexture('#fb7185', 0.22)
    if (isCurrentLanding) return getTileHighlightTexture('#38bdf8', 0.12)
    return null
  }, [
    activeRentImpact,
    isSelected,
    hovered,
    isInPathTrail,
    isDangerZone,
    isCurrentLanding,
  ])

  useFrame((state, delta) => {
    const g = liftGroupRef.current
    if (g) {
      const impactBump = activeRentImpact ? Math.sin(state.clock.elapsedTime * 16) * 0.025 + 0.04 : 0
      const targetY = hovered
        ? 0.095
        : activeRentImpact
          ? impactBump
          : isSelected
            ? 0.055
            : isInPathTrail
              ? 0.035
              : 0
      g.position.y = THREE.MathUtils.lerp(g.position.y, targetY, Math.min(1, delta * 14))
    }
    const fg = flagGroupRef.current
    if (fg) {
      fg.position.x = THREE.MathUtils.lerp(fg.position.x, targetFlagX, Math.min(1, delta * 10))
      fg.position.z = THREE.MathUtils.lerp(fg.position.z, targetFlagZ, Math.min(1, delta * 10))
    }
  })

  return (
    <group
      position={[transform.x, 0.21, transform.z]}
      rotation={[0, transform.rotationY, 0]}
      onClick={(e) => {
        e.stopPropagation()
        onSelect(tile.id)
      }}
      onPointerOver={(e) => {
        if (e.pointerType !== 'mouse') return
        e.stopPropagation()
        setHovered(true)
        onHoverChange(tile.id)
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        setHovered(false)
        onHoverChange(null)
        document.body.style.cursor = 'auto'
      }}
    >
      {/* Country Flag positioned ABOVE the complex on courtyard edge (slides deeper when houses/hotel or BUY FIRST badge are shown) */}
      {flagTex && !transform.isCorner && (
        <group ref={flagGroupRef} position={[0, 0.044, targetFlagZ]}>
          <mesh position={[0, -0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.58, 0.39]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.52, 0.34]} />
            <meshBasicMaterial map={flagTex} />
          </mesh>
        </group>
      )}

      {/* "BUY FIRST" badge right above the country complex and directly below the country flag */}
      {showBuyFirstBadge && !transform.isCorner && (
        <group position={[0, 0.056, buyFirstBadgeZ]}>
          <mesh position={[0, -0.003, 0]}>
            <boxGeometry args={[0.74, 0.012, 0.19]} />
            <meshStandardMaterial color="#78350f" roughness={0.4} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.7, 0.016, 0.16]} />
            <meshStandardMaterial
              color="#facc15"
              emissive="#f59e0b"
              emissiveIntensity={0.22}
              roughness={0.28}
            />
          </mesh>
          <Text
            font={GAME_FONT_URL}
            position={[0, 0.013, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            fontSize={0.095}
            color="#0f172a"
            outlineWidth={0.006}
            outlineColor="#fef08a"
            anchorX="center"
            anchorY="middle"
          >
            BUY FIRST
          </Text>
        </group>
      )}

      {/* Houses (1-4) & Hotel placed on courtyard lip above the tile so pawns never collide */}
      {hasBuildings && ownerColor && !transform.isCorner && (
        <PropertyBuildings3D
          position={[buildingX, 0.035, buildingZ]}
          scale={buildingScale}
          level={houseLevel}
          ownerColor={ownerColor}
          tileId={tile.id}
          countryCode={tile.countryCode}
          bounceNonce={activeRentImpact?.id ?? 0}
        />
      )}

      {/* Real 3D Fireworks erupting around the newly built house / hotel complex */}
      {tileFireworks.map((fw) => (
        <BuildFireworks3DFX
          key={fw.id}
          firework={fw}
          position={[buildingX, 0.035, buildingZ]}
          accentColor={ownerColor ?? '#facc15'}
        />
      ))}

      {/* 3D Rent Impact Shockwave, Coin Burst & Floating Cost Text */}
      {activeRentImpact && (
        <RentImpact3DFX impact={activeRentImpact} accentColor={ownerColor ?? '#facc15'} />
      )}

      {/* Entire tile elevates together smoothly on hover/select/path */}
      <group ref={liftGroupRef}>
        <mesh receiveShadow castShadow position={[0, 0, 0]}>
          <boxGeometry args={[w, 0.08, d]} />
          <meshStandardMaterial color={surfaceColor} roughness={0.45} metalness={0.1} />
        </mesh>

        {/* Translucent glowing border overlay */}
        {highlightTex && (
          <mesh position={[0, 0.082, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[w + 0.01, d + 0.01]} />
            <meshBasicMaterial map={highlightTex} transparent depthWrite={false} />
          </mesh>
        )}

        {/* Full-Cover Tile Artwork + Dark Vignette Overlay */}
        {landmarkTex && (
          <group position={[0, 0.046, transform.isCorner ? 0 : -0.19]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry
                args={
                  transform.isCorner
                    ? [w - 0.06, d - 0.06]
                    : [ART_PLANE_WIDTH, ART_PLANE_DEPTH]
                }
              />
              <meshBasicMaterial map={landmarkTex} />
            </mesh>
            <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry
                args={
                  transform.isCorner
                    ? [w - 0.06, d - 0.06]
                    : [ART_PLANE_WIDTH, ART_PLANE_DEPTH]
                }
              />
              <meshBasicMaterial map={vignetteTex} transparent />
            </mesh>
          </group>
        )}

        {/* Vibrant outer edge color strip (with subtle owner glow when monopoly is complete) */}
        {stripColor && !transform.isCorner && (
          <mesh castShadow position={[0, 0.052, d / 2 - 0.19]}>
            <boxGeometry args={[w - 0.02, 0.036, 0.36]} />
            <meshStandardMaterial
              color={stripColor}
              emissive={isMonopolyComplete && ownerColor && !isMortgaged ? ownerColor : '#000000'}
              emissiveIntensity={isMonopolyComplete && ownerColor && !isMortgaged ? 0.28 : 0}
              roughness={0.32}
              metalness={0.05}
            />
          </mesh>
        )}

        {/* "NEGARA" pill tag */}
        {tile.isCountryHub && (
          <group position={[0, 0.056, -d / 2 + 0.15]}>
            <mesh>
              <boxGeometry args={[0.5, 0.014, 0.15]} />
              <meshStandardMaterial color="#ef4444" roughness={0.35} />
            </mesh>
            <Text
              font={GAME_FONT_URL}
              position={[0, 0.012, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              fontSize={0.088}
              color="#ffffff"
              outlineWidth={0.008}
              outlineColor="#7f1d1d"
              anchorX="center"
              anchorY="middle"
            >
              NEGARA
            </Text>
          </group>
        )}

        {/* "HANYA LEWAT" clarifying tag on Penjara corner (Tile #10) */}
        {tile.type === 'jail' && (
          <group position={[0, 0.058, 0.14]}>
            <mesh>
              <boxGeometry args={[0.92, 0.015, 0.2]} />
              <meshStandardMaterial color="#facc15" roughness={0.35} />
            </mesh>
            <Text
              font={GAME_FONT_URL}
              position={[0, 0.012, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              fontSize={0.115}
              color="#0f172a"
              anchorX="center"
              anchorY="middle"
            >
              HANYA LEWAT
            </Text>
          </group>
        )}

        {/* Owner-only secret hidden trap indicator */}
        {hiddenTrapKind && (
          <HiddenTrapBeacon3D
            position={[-w / 2 + 0.16, 0.068, d / 2 - 0.18]}
            kind={hiddenTrapKind}
          />
        )}

        {/* Owner territory marker (unifies seamlessly across complete monopoly groups) & taller waving flagpole */}
        {ownerColor && (() => {
          const prevTile = tile.id > 0 ? BOARD_TILES[tile.id - 1] : null
          const nextTile = tile.id < BOARD_SIZE - 1 ? BOARD_TILES[tile.id + 1] : null
          const bridgePrev = Boolean(
            isMonopolyComplete && !transform.isCorner && tile.group && prevTile?.group === tile.group,
          )
          const bridgeNext = Boolean(
            isMonopolyComplete && !transform.isCorner && tile.group && nextTile?.group === tile.group,
          )
          const curbStartX = isMonopolyComplete ? (bridgeNext ? -w / 2 - 0.024 : -w / 2 + 0.01) : -w / 2 + 0.04
          const curbEndX = isMonopolyComplete ? (bridgePrev ? w / 2 + 0.024 : w / 2 - 0.01) : w / 2 - 0.04
          const curbWidth = curbEndX - curbStartX
          const curbCenterX = (curbStartX + curbEndX) / 2
          const curbHeight = isMonopolyComplete && !isMortgaged ? 0.048 : 0.03
          const curbDepth = isMonopolyComplete && !isMortgaged ? 0.115 : 0.08

          return (
            <group position={[0, 0.056, -d / 2 + 0.06]}>
              <mesh position={[curbCenterX, isMonopolyComplete && !isMortgaged ? 0.008 : 0, 0]}>
                <boxGeometry args={[curbWidth, curbHeight, curbDepth]} />
                <meshStandardMaterial
                  color={isMortgaged ? '#475569' : ownerColor}
                  emissive={isMortgaged ? '#0f172a' : ownerColor}
                  emissiveIntensity={isMortgaged ? 0.1 : isMonopolyComplete ? 0.62 : 0.35}
                />
              </mesh>
              {isMonopolyComplete && !isMortgaged && (
                <mesh position={[curbCenterX, 0.035, 0]}>
                  <boxGeometry args={[curbWidth, 0.01, 0.045]} />
                  <meshStandardMaterial
                    color="#f8fafc"
                    emissive={ownerColor}
                    emissiveIntensity={0.35}
                    metalness={0.65}
                    roughness={0.2}
                  />
                </mesh>
              )}
              <OwnerWavingFlag3D
                position={[w * 0.38, 0, 0.09]}
                ownerColor={ownerColor}
                ownerToken={ownerToken}
                isMortgaged={isMortgaged}
                isMonopolyComplete={isMonopolyComplete}
                seed={tile.id * 0.93}
              />
              {isMortgaged && (
                <group position={[0, 0.02, 0.2]}>
                  <mesh>
                    <boxGeometry args={[0.48, 0.016, 0.15]} />
                    <meshStandardMaterial color="#be123c" roughness={0.4} />
                  </mesh>
                  <Text
                    font={GAME_FONT_URL}
                    position={[0, 0.012, 0]}
                    rotation={[-Math.PI / 2, 0, 0]}
                    fontSize={0.085}
                    color="#ffffff"
                    outlineWidth={0.008}
                    outlineColor="#4c0519"
                    anchorX="center"
                    anchorY="middle"
                  >
                    GADAI
                  </Text>
                </group>
              )}
            </group>
          )
        })()}

        {/* Rent multiplier badge directly on ownable complexes/tiles */}
        {!transform.isCorner && isOwnableTile(tile) && !isMortgaged && (() => {
          const phaseMultiplier = getRentPhaseMultiplier(rentPhase)
          const emptyMonopolyDoubled = tile.type === 'property' && isMonopolyComplete && houseLevel === 0
          const effectiveMultiplier = emptyMonopolyDoubled ? phaseMultiplier * 2 : phaseMultiplier
          if (effectiveMultiplier <= 1) return null
          const multLabel = `${formatRentMultiplier(effectiveMultiplier)} SEWA`
          const badgeColor =
            rentPhase >= 3 ? '#be123c' : rentPhase >= 2 ? '#d97706' : '#0284c7'
          return (
            <group position={[0, 0.062, -0.06]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[w - 0.16, 0.21]} />
                <meshBasicMaterial color={badgeColor} transparent opacity={0.92} />
              </mesh>
              <Text
                font={GAME_FONT_URL}
                position={[0, 0.008, 0]}
                rotation={[-Math.PI / 2, 0, 0]}
                fontSize={0.115}
                maxWidth={w - 0.18}
                textAlign="center"
                anchorX="center"
                anchorY="middle"
                color="#fef08a"
                outlineWidth={0.015}
                outlineColor="#090f1d"
              >
                {multLabel}
              </Text>
            </group>
          )
        })()}

        {/* Dark rounded pill backdrop behind city/country/corner name */}
        <mesh
          position={[0, 0.054, transform.isCorner ? 0.44 : 0.22]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry
            args={[transform.isCorner ? 1.24 : w - 0.08, transform.isCorner ? 0.32 : 0.25]}
          />
          <meshBasicMaterial map={labelPillTex} transparent />
        </mesh>

        {/* Tile name */}
        <Text
          font={GAME_FONT_URL}
          position={[0, 0.062, transform.isCorner ? 0.44 : 0.22]}
          rotation={[-Math.PI / 2, 0, 0]}
          fontSize={transform.isCorner ? 0.175 : 0.132}
          maxWidth={transform.isCorner ? 1.15 : w - 0.14}
          textAlign="center"
          anchorX="center"
          anchorY="middle"
          color="#ffffff"
          outlineWidth={0.015}
          outlineColor="#070e1a"
        >
          {tile.shortName}
        </Text>

        {/* Price inside outer vibrant color block */}
        {(tile.price || tile.taxAmount) && (
          <Text
            font={GAME_FONT_URL}
            position={[0, 0.078, d / 2 - 0.19]}
            rotation={[-Math.PI / 2, 0, 0]}
            fontSize={0.205}
            anchorX="center"
            anchorY="middle"
            color={darkTextOnYellow ? '#0f172a' : '#ffffff'}
            outlineWidth={darkTextOnYellow ? 0.01 : 0.016}
            outlineColor={darkTextOnYellow ? '#fef08a' : '#090f1d'}
          >
            {`${tile.price ?? tile.taxAmount}`}
          </Text>
        )}
      </group>
    </group>
  )
})

export const Board3D = memo(function Board3D() {
  const owners = useGameStore((s) => s.game.owners)
  const houses = useGameStore((s) => s.game.houses)
  const mortgaged = useGameStore((s) => s.game.mortgaged)
  const hiddenTraps = useGameStore((s) => s.game.hiddenTraps ?? [])
  const countryBuyFirst = useGameStore((s) => s.game?.config?.countryBuyFirst ?? true)
  const rentPhase = useGameStore((s) => s.game.rentPhase ?? 1)
  const phase = useGameStore((s) => s.game.phase)
  const players = useGameStore((s) => s.game.players)
  const currentPlayerIndex = useGameStore((s) => s.game.currentPlayerIndex)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const visualPositions = useGameStore((s) => s.visualPositions)
  const pathTrailTileIds = useGameStore((s) => s.pathTrailTileIds)
  const rentImpact = useGameStore((s) => s.rentImpact)
  const buildFireworks = useGameStore((s) => s.buildFireworks)
  const selectedTileId = useGameStore((s) => s.selectedTileId)
  const setSelectedTileId = useGameStore((s) => s.setSelectedTileId)
  const setHoveredTileId = useGameStore((s) => s.setHoveredTileId)

  const worldMapTex = useMemo(() => getWorldMapTexture(), [])
  const undianTex = useMemo(() => getCardDeckTexture('undian'), [])
  const pasporTex = useMemo(() => getCardDeckTexture('paspor'), [])
  const oakTexH = useMemo(() => getOakFrameTexture(false), [])
  const oakTexV = useMemo(() => getOakFrameTexture(true), [])

  const playerColorById: Record<string, string> = {}
  const playerTokenById: Record<string, TokenShape> = {}
  for (const p of players) {
    playerColorById[p.id] = p.color
    playerTokenById[p.id] = p.token
  }

  const monopolyTileIds = useMemo(() => {
    const completeSet = new Set<number>()
    const byGroup = new Map<string, Tile[]>()
    for (const tile of BOARD_TILES) {
      if (tile.group) {
        const list = byGroup.get(tile.group) ?? []
        list.push(tile)
        byGroup.set(tile.group, list)
      }
    }
    for (const tiles of byGroup.values()) {
      const firstOwner = owners[tiles[0].id]
      if (firstOwner && tiles.every((t) => owners[t.id] === firstOwner)) {
        for (const t of tiles) completeSet.add(t.id)
      }
    }
    return completeSet
  }, [owners])

  const pathTrailSet = useMemo(() => new Set(pathTrailTileIds), [pathTrailTileIds])

  const fireworksByTile = useMemo(() => {
    const map: Record<number, BuildFirework[]> = {}
    for (const fw of buildFireworks) {
      ;(map[fw.tileId] ??= []).push(fw)
    }
    return map
  }, [buildFireworks])

  const currentPlayer = players[currentPlayerIndex]
  const currentLandingTileId = currentPlayer
    ? (visualPositions[currentPlayer.id] ?? currentPlayer.position)
    : null

  const visibleTrapByTile = useMemo(() => {
    const map: Record<number, HiddenTrapKind> = {}
    for (const tr of hiddenTraps) {
      if (
        canViewPlayerHiddenTraps(
          playMode,
          localPlayerId,
          players,
          currentPlayer?.id,
          tr.ownerId,
        )
      ) {
        map[tr.tileId] = tr.kind
      }
    }
    return map
  }, [hiddenTraps, playMode, localPlayerId, players, currentPlayer?.id])

  const dangerZoneTileIds = useMemo(() => {
    const danger = new Set<number>()
    if (phase !== 'awaiting_roll' || !currentPlayer || currentPlayer.inJail) {
      return danger
    }
    for (let step = 2; step <= 12; step += 1) {
      const tid = (currentPlayer.position + step) % BOARD_SIZE
      const ownerId = owners[tid]
      if (!ownerId || ownerId === currentPlayer.id || mortgaged[tid]) continue
      const owner = players.find((p) => p.id === ownerId)
      if (!owner || owner.bankrupt) continue
      if ((houses[tid] ?? 0) > 0) {
        danger.add(tid)
      }
    }
    return danger
  }, [phase, currentPlayer, owners, players, houses, mortgaged])

  const railThickness = 0.36
  const railHeight = 0.405
  const railOffset = BOARD_OUTER_HALF + 0.04 + railThickness / 2
  const railSpan = (BOARD_OUTER_HALF + 0.04 + railThickness) * 2

  return (
    <group>
      {/* 4 Separate Oak Wooden Outer Frame Rails with directional wood grain */}
      <mesh position={[0, 0.0525, railOffset]} receiveShadow castShadow>
        <boxGeometry args={[railSpan, railHeight, railThickness]} />
        <meshStandardMaterial map={oakTexH} roughness={0.54} metalness={0.05} />
      </mesh>
      <mesh position={[0, 0.0525, -railOffset]} receiveShadow castShadow>
        <boxGeometry args={[railSpan, railHeight, railThickness]} />
        <meshStandardMaterial map={oakTexH} roughness={0.54} metalness={0.05} />
      </mesh>
      <mesh position={[railOffset, 0.0525, 0]} receiveShadow castShadow>
        <boxGeometry args={[railThickness, railHeight, BOARD_OUTER_HALF * 2 + 0.08]} />
        <meshStandardMaterial map={oakTexV} roughness={0.54} metalness={0.05} />
      </mesh>
      <mesh position={[-railOffset, 0.0525, 0]} receiveShadow castShadow>
        <boxGeometry args={[railThickness, railHeight, BOARD_OUTER_HALF * 2 + 0.08]} />
        <meshStandardMaterial map={oakTexV} roughness={0.54} metalness={0.05} />
      </mesh>

      {/* Dark midnight board tray cleanly below tiles (top y = 0.168 < tile bottom 0.170) */}
      <mesh position={[0, 0.018, 0]} receiveShadow>
        <boxGeometry args={[BOARD_OUTER_HALF * 2 + 0.08, 0.3, BOARD_OUTER_HALF * 2 + 0.08]} />
        <meshStandardMaterial color="#0b1726" roughness={0.7} />
      </mesh>

      {/* Inner courtyard plinth cleanly below map plane (top y = 0.23 < map 0.242) */}
      <mesh position={[0, 0.09, 0]} receiveShadow>
        <boxGeometry args={[BOARD_INNER_HALF * 2, 0.28, BOARD_INNER_HALF * 2]} />
        <meshStandardMaterial color="#0b1726" roughness={0.7} />
      </mesh>

      {/* Illustrated Asia World Map Center Courtyard */}
      <mesh
        position={[0, 0.242, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        onClick={() => setSelectedTileId(null)}
      >
        <planeGeometry args={[BOARD_INNER_HALF * 2, BOARD_INNER_HALF * 2]} />
        <meshStandardMaterial map={worldMapTex} roughness={0.55} metalness={0.05} />
      </mesh>

      {/* Decorative miniature airplanes */}
      <MiniAirplane position={[-2.1, 0.36, 1.4]} rotationY={0.8} />
      <MiniAirplane position={[2.2, 0.36, -1.6]} rotationY={-2.3} />

      {/* Physical Center Money Pot Pile (grows taller with stacked dollar bills & gold coins) */}
      <CenterPotMoney3D />

      {/* Thick Multi-Layered Physical Card Decks */}
      <PhysicalCardDeck
        position={[-2.15, 0.245, -2.15]}
        rotationY={Math.PI / 4}
        texture={undianTex}
        accentColor="#16a34a"
      />
      <PhysicalCardDeck
        position={[2.15, 0.245, 2.15]}
        rotationY={Math.PI / 4}
        texture={pasporTex}
        accentColor="#dc2626"
      />

      {/* 40 Board Tiles */}
      {BOARD_TILES.map((tile) => {
        const ownerId = owners[tile.id]
        return (
          <TileMesh
            key={tile.id}
            tile={tile}
            ownerColor={ownerId ? playerColorById[ownerId] : undefined}
            ownerToken={ownerId ? playerTokenById[ownerId] : undefined}
            houseLevel={houses[tile.id] ?? 0}
            isMortgaged={Boolean(mortgaged[tile.id])}
            isMonopolyComplete={monopolyTileIds.has(tile.id)}
            isCurrentLanding={currentLandingTileId === tile.id}
            isInPathTrail={pathTrailSet.has(tile.id)}
            isDangerZone={dangerZoneTileIds.has(tile.id)}
            activeRentImpact={rentImpact && rentImpact.tileId === tile.id ? rentImpact : null}
            tileFireworks={fireworksByTile[tile.id] ?? EMPTY_FIREWORKS}
            showBuyFirstBadge={Boolean(tile.isCountryHub && countryBuyFirst)}
            hiddenTrapKind={visibleTrapByTile[tile.id] ?? null}
            rentPhase={rentPhase}
            isSelected={selectedTileId === tile.id}
            onSelect={setSelectedTileId}
            onHoverChange={setHoveredTileId}
          />
        )
      })}
    </group>
  )
})
