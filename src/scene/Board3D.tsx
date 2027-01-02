import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox, Text } from '@react-three/drei'
import * as THREE from 'three'
import { withAssetVersion } from '../assetUrl'
import {
  SHARED_FLAG_WIND_UNIFORM,
  SHARED_LANDMARK_CYAN_GLASS_MAT,
  SHARED_LANDMARK_GOLD_GLOW_MAT,
  SHARED_LANDMARK_GOLD_MAT,
  SHARED_LANDMARK_METAL_MAT,
  SHARED_LANDMARK_STONE_MAT,
  createWavingFlagMaterial,
  getModernTowerStaticParts,
  getMonasMergedParts,
  getNSeoulMergedParts,
  getPagodaStaticParts,
  getPetronasMergedParts,
  getResortStaticParts,
  getSharedFlagPoleGeos,
  getSharedOwnerFlagClothGeo,
  getWatArunMergedParts,
} from './landmarkGeometry'
import {
  COLOR_GROUP_HEX,
  filterBoardTiles,
  formatRentMultiplier,
  getBoardSize,
  getBoardTiles,
  getRentPhaseMultiplier,
  getTileSideIndex,
  isOwnableTile,
} from '../engine'
import type { AsianCountryCode, HiddenTrapKind, Tile, TokenShape } from '../engine'
import {
  canViewPlayerHiddenTraps,
  useGameStore,
  type BuildFirework,
  type RentImpact,
} from '../store/gameStore'
import { getBoardMetrics, getTileTransforms, type TileTransform } from './boardLayout'
import { CenterPotMoney3D } from './CenterPotMoney3D'
import {
  getBambooCoralFrameTexture,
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
  getWatArunTexture,
  getJatengBatikCarvedFriezeTexture,
  getJatengCarvedWoodTrimTexture,
  getJatengCourtyardTexture,
  getWorldMapTexture,
  registerManagedTexture,
} from './boardTextures'

const GAME_FONT_URL = withAssetVersion('/fonts/LilitaOne.ttf')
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
          registerManagedTexture(canvasTex)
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
        withAssetVersion(url),
        (loaded) => {
          loaded.colorSpace = THREE.SRGBColorSpace
          registerManagedTexture(loaded)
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
    case 'festival_zone':
      return '#4a1238'
    case 'global_auction':
      return '#422006'
    case 'district_economy':
      return '#083344'
    case 'toll_bridge':
      return '#1e293b'
    case 'commercial_hub':
      return '#3f1024'
    case 'monument':
      return '#3b0764'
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
    case 'festival_zone':
      return '#ec4899'
    case 'global_auction':
      return '#eab308'
    case 'district_economy':
      return '#06b6d4'
    case 'toll_bridge':
      return '#64748b'
    case 'commercial_hub':
      return '#f43f5e'
    case 'monument':
      return '#a855f7'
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

const HOUSE_PLINTH_MAT = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.45 })
const HOUSE_CORNICE_MAT = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 })
const SHARED_HIP_ROOF_GEO = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4)
SHARED_HIP_ROOF_GEO.rotateY(Math.PI / 4)

function PitchedHipRoof({
  width,
  depth,
  height,
  position,
  color,
  castShadow = true,
}: {
  width: number
  depth: number
  height: number
  position: [number, number, number]
  color: string
  castShadow?: boolean
}) {
  return (
    <mesh position={position} scale={[width, height, depth]} geometry={SHARED_HIP_ROOF_GEO} castShadow={castShadow}>
      <meshStandardMaterial color={color} roughness={0.3} />
    </mesh>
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
    if (ref.current) ref.current.scale.setScalar(0.01)
  }, [triggerKey])

  useFrame((_, delta) => {
    if (animRef.current >= 1) return
    const g = ref.current
    if (!g) return
    animRef.current = Math.min(1, animRef.current + delta * 3.8)
    const t = animRef.current
    if (t >= 1) {
      g.scale.setScalar(1)
      return
    }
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
  const parts = useMemo(() => getPagodaStaticParts(), [])
  return (
    <group>
      <mesh geometry={parts.staticBodyGeo} material={SHARED_LANDMARK_STONE_MAT} castShadow receiveShadow />
      <mesh geometry={parts.goldTrimGeo}>
        <meshStandardMaterial color="#fbbf24" metalness={0.35} roughness={0.28} />
      </mesh>
      <mesh geometry={parts.goldSpireGeo}>
        <meshStandardMaterial
          color="#fde047"
          emissive="#f59e0b"
          emissiveIntensity={0.48}
          metalness={0.6}
          roughness={0.2}
        />
      </mesh>
      <mesh geometry={parts.ownerRoofsGeo} castShadow>
        <meshStandardMaterial color={ownerColor} roughness={0.3} />
      </mesh>

      <FacadeBox
        args={[0.56, 0.25, 0.24]}
        position={[0, 0.179, 0]}
        floors={3}
        cols={4}
        style="palace"
        capColor="#fef3c7"
      />
      <FacadeBox
        args={[0.4, 0.21, 0.19]}
        position={[0, 0.465, 0]}
        floors={2}
        cols={3}
        style="palace"
        capColor="#fef3c7"
      />
      <FacadeBox
        args={[0.25, 0.18, 0.14]}
        position={[0, 0.71, 0]}
        floors={2}
        cols={2}
        style="palace"
        capColor="#fef3c7"
      />
    </group>
  )
}

function ResortHotelModel({ ownerColor }: { ownerColor: string }) {
  const parts = useMemo(() => getResortStaticParts(), [])
  return (
    <group>
      <mesh geometry={parts.staticBodyGeo} material={SHARED_LANDMARK_STONE_MAT} receiveShadow />
      <mesh geometry={parts.goldTrimGeo}>
        <meshStandardMaterial color="#fbbf24" metalness={0.4} roughness={0.28} />
      </mesh>
      <mesh geometry={parts.poolGeo}>
        <meshStandardMaterial color="#06b6d4" emissive="#0891b2" emissiveIntensity={0.28} roughness={0.15} />
      </mesh>
      <mesh geometry={parts.crownGeo}>
        <meshStandardMaterial
          color="#fde047"
          emissive="#f59e0b"
          emissiveIntensity={0.5}
          metalness={0.55}
          roughness={0.2}
        />
      </mesh>
      <mesh geometry={parts.ownerPartsGeo} castShadow>
        <meshStandardMaterial color={ownerColor} roughness={0.3} />
      </mesh>

      <FacadeBox args={[0.21, 0.36, 0.18]} position={[-0.22, 0.23, -0.045]} floors={5} cols={2} style="classic" />
      <FacadeBox args={[0.21, 0.36, 0.18]} position={[0.22, 0.23, -0.045]} floors={5} cols={2} style="classic" />
      <FacadeBox
        args={[0.32, 0.68, 0.22]}
        position={[0, 0.39, -0.045]}
        floors={8}
        cols={4}
        style="glass"
        capColor="#ffffff"
      />
      <FacadeBox
        args={[0.24, 0.15, 0.17]}
        position={[0, 0.805, -0.045]}
        floors={2}
        cols={3}
        style="glass"
        capColor="#ffffff"
      />
    </group>
  )
}

function ModernTowerHotelModel({ ownerColor }: { ownerColor: string }) {
  const parts = useMemo(() => getModernTowerStaticParts(), [])
  return (
    <group>
      <mesh geometry={parts.podiumGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#e2e8f0" roughness={0.35} />
      </mesh>
      <mesh geometry={parts.goldTrimGeo}>
        <meshStandardMaterial color="#fbbf24" metalness={0.48} roughness={0.25} />
      </mesh>
      <mesh geometry={parts.poolGeo}>
        <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.4} roughness={0.12} />
      </mesh>
      <mesh geometry={parts.spiresGeo}>
        <meshStandardMaterial
          color="#fde047"
          emissive="#f59e0b"
          emissiveIntensity={0.5}
          metalness={0.6}
          roughness={0.2}
        />
      </mesh>
      <mesh geometry={parts.ownerPartsGeo} castShadow>
        <meshStandardMaterial color={ownerColor} roughness={0.28} />
      </mesh>

      <FacadeBox
        args={[0.23, 0.84, 0.21]}
        position={[-0.19, 0.47, 0]}
        floors={9}
        cols={3}
        style="glass"
        capColor="#f8fafc"
      />
      <FacadeBox
        args={[0.23, 0.84, 0.21]}
        position={[0.19, 0.47, 0]}
        floors={9}
        cols={3}
        style="glass"
        capColor="#f8fafc"
      />
    </group>
  )
}

function MonasHotelModel({ ownerColor }: { ownerColor: string }) {
  const marbleTex = useMemo(() => getMonasMarbleTexture(), [])
  const parts = useMemo(() => getMonasMergedParts(), [])
  const flameMatRef = useRef<THREE.MeshStandardMaterial>(null)

  useFrame((state) => {
    if (flameMatRef.current) {
      flameMatRef.current.emissiveIntensity = 0.42 + Math.sin(state.clock.elapsedTime * 3.2) * 0.14
    }
  })

  return (
    <group>
      {/* Sleek ownerColor base plinth */}
      <mesh geometry={parts.ownerPlinthGeo} receiveShadow>
        <meshStandardMaterial color={ownerColor} emissive={ownerColor} emissiveIntensity={0.22} roughness={0.35} />
      </mesh>
      {/* Merged granite plaza, parks, staircases, portals, parapet & balcony slabs */}
      <mesh geometry={parts.stoneMatteGeo} material={SHARED_LANDMARK_STONE_MAT} receiveShadow />
      {/* Merged marble museum platforms, Cawan & Obelisk shaft (primary shadow caster) */}
      <mesh geometry={parts.marbleShadowGeo} castShadow receiveShadow>
        <meshStandardMaterial map={marbleTex} vertexColors roughness={0.3} metalness={0.04} />
      </mesh>
      {/* Reflecting pools */}
      <mesh geometry={parts.waterGeo}>
        <meshStandardMaterial
          color="#38bdf8"
          emissive="#0284c7"
          emissiveIntensity={0.25}
          roughness={0.14}
          metalness={0.2}
        />
      </mesh>
      {/* Illuminated ownerColor Cawan cove uplight & peak balcony glass */}
      <mesh geometry={parts.ownerGlowGeo}>
        <meshStandardMaterial
          color={ownerColor}
          emissive={ownerColor}
          emissiveIntensity={0.65}
          roughness={0.22}
          metalness={0.15}
        />
      </mesh>
      {/* Bronze torch brazier + 5 golden side tongues */}
      <mesh geometry={parts.brazierGeo}>
        <meshStandardMaterial color="#92400e" metalness={0.85} roughness={0.24} />
      </mesh>
      <mesh geometry={parts.flameTonguesGeo}>
        <meshStandardMaterial
          color="#facc15"
          emissive="#f59e0b"
          emissiveIntensity={0.38}
          metalness={0.9}
          roughness={0.16}
        />
      </mesh>
      {/* Animated golden central flame ("Lidah Api Monas") */}
      <mesh geometry={parts.flameCenterGeo} position={[0, 1.138, 0]}>
        <meshStandardMaterial
          ref={flameMatRef}
          color="#fde047"
          emissive="#f59e0b"
          emissiveIntensity={0.46}
          metalness={0.92}
          roughness={0.14}
        />
      </mesh>
    </group>
  )
}

function PetronasHotelModel({ ownerColor }: { ownerColor: string }) {
  const facadeTex = useMemo(() => getPetronasTowerTexture(), [])
  const parts = useMemo(() => getPetronasMergedParts(), [])

  return (
    <group>
      <mesh geometry={parts.ownerPlinthGeo} receiveShadow>
        <meshStandardMaterial
          color={ownerColor}
          emissive={ownerColor}
          emissiveIntensity={0.26}
          roughness={0.34}
        />
      </mesh>
      <mesh geometry={parts.stoneMatteGeo} material={SHARED_LANDMARK_STONE_MAT} receiveShadow />
      <mesh geometry={parts.facadeShadowGeo} castShadow receiveShadow>
        <meshStandardMaterial map={facadeTex} color="#ffffff" metalness={0.48} roughness={0.22} />
      </mesh>
      <mesh geometry={parts.metalShadowGeo} material={SHARED_LANDMARK_METAL_MAT} castShadow receiveShadow />
      <mesh geometry={parts.glassGlowGeo} material={SHARED_LANDMARK_CYAN_GLASS_MAT} />
      <mesh geometry={parts.ownerGlowGeo}>
        <meshStandardMaterial
          color={ownerColor}
          emissive={ownerColor}
          emissiveIntensity={0.62}
          roughness={0.24}
        />
      </mesh>
    </group>
  )
}

function WatArunHotelModel({ ownerColor }: { ownerColor: string }) {
  const mosaicTex = useMemo(() => getWatArunTexture(), [])
  const parts = useMemo(() => getWatArunMergedParts(), [])

  return (
    <group>
      <mesh geometry={parts.ownerPlinthGeo} receiveShadow>
        <meshStandardMaterial
          color={ownerColor}
          emissive={ownerColor}
          emissiveIntensity={0.25}
          roughness={0.35}
        />
      </mesh>
      <mesh geometry={parts.mosaicShadowGeo} castShadow receiveShadow>
        <meshStandardMaterial map={mosaicTex} color="#ffffff" roughness={0.45} />
      </mesh>
      <mesh geometry={parts.stoneMatteGeo} material={SHARED_LANDMARK_STONE_MAT} />
      <mesh geometry={parts.goldMetalGeo} material={SHARED_LANDMARK_GOLD_MAT} />
      <mesh geometry={parts.goldGlowGeo} material={SHARED_LANDMARK_GOLD_GLOW_MAT} />
      <mesh geometry={parts.ownerDoorGeo}>
        <meshStandardMaterial
          color={ownerColor}
          emissive={ownerColor}
          emissiveIntensity={0.5}
          roughness={0.3}
        />
      </mesh>
    </group>
  )
}

function NSeoulTowerHotelModel({ ownerColor }: { ownerColor: string }) {
  const parts = useMemo(() => getNSeoulMergedParts(), [])
  const beaconMatRef = useRef<THREE.MeshStandardMaterial>(null)

  useFrame((state) => {
    if (beaconMatRef.current) {
      beaconMatRef.current.emissiveIntensity = 0.55 + Math.sin(state.clock.elapsedTime * 4.5) * 0.35
    }
  })

  return (
    <group>
      <mesh geometry={parts.ownerPlinthGeo} receiveShadow>
        <meshStandardMaterial
          color={ownerColor}
          emissive={ownerColor}
          emissiveIntensity={0.25}
          roughness={0.35}
        />
      </mesh>
      <mesh geometry={parts.towerShadowGeo} material={SHARED_LANDMARK_STONE_MAT} castShadow receiveShadow />
      <mesh geometry={parts.parkDecorGeo} material={SHARED_LANDMARK_STONE_MAT} />
      <mesh geometry={parts.glassPodGeo}>
        <meshStandardMaterial
          color="#bae6fd"
          emissive="#38bdf8"
          emissiveIntensity={0.42}
          roughness={0.14}
          metalness={0.35}
        />
      </mesh>
      <mesh geometry={parts.antennaGeo} material={SHARED_LANDMARK_METAL_MAT} />
      <mesh geometry={parts.ownerGlowGeo}>
        <meshStandardMaterial
          color={ownerColor}
          emissive={ownerColor}
          emissiveIntensity={0.6}
          roughness={0.24}
        />
      </mesh>
      <mesh geometry={parts.beaconGeo}>
        <meshStandardMaterial
          ref={beaconMatRef}
          color={ownerColor}
          emissive={ownerColor}
          emissiveIntensity={0.8}
          roughness={0.18}
        />
      </mesh>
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

function MenaraTerataiHotelModel({ ownerColor }: { ownerColor: string }) {
  return (
    <group>
      {/* Royal plaza plinth */}
      <mesh position={[0, 0.014, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.31, 0.34, 0.028, 16]} />
        <meshStandardMaterial color={ownerColor} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.044, 0]} receiveShadow>
        <cylinderGeometry args={[0.24, 0.27, 0.036, 16]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.45} />
      </mesh>
      {/* Ground pavilion */}
      <mesh position={[0, 0.1, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.18, 0.09, 12]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.35} />
      </mesh>
      {/* Sleek central tower shaft */}
      <mesh position={[0, 0.48, 0]} castShadow>
        <cylinderGeometry args={[0.048, 0.072, 0.72, 12]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.3} metalness={0.15} />
      </mesh>
      {/* 4 vertical architectural ribs */}
      {[0, 1, 2, 3].map((i) => {
        const ang = (i * Math.PI) / 2
        return (
          <mesh key={i} position={[Math.cos(ang) * 0.06, 0.45, Math.sin(ang) * 0.06]} castShadow>
            <boxGeometry args={[0.016, 0.66, 0.016]} />
            <meshStandardMaterial color={ownerColor} roughness={0.35} />
          </mesh>
        )
      })}
      {/* Glowing observation deck cylinder */}
      <mesh position={[0, 0.84, 0]} castShadow>
        <cylinderGeometry args={[0.145, 0.115, 0.09, 16]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.55} roughness={0.2} />
      </mesh>
      {/* Sculpted 8-petal Lotus (Teratai) crown */}
      {Array.from({ length: 8 }).map((_, i) => {
        const ang = (i / 8) * Math.PI * 2
        return (
          <mesh
            key={i}
            position={[Math.cos(ang) * 0.13, 0.88, Math.sin(ang) * 0.13]}
            rotation={[Math.sin(ang) * 0.45, -ang, -Math.cos(ang) * 0.45]}
            castShadow
          >
            <coneGeometry args={[0.055, 0.19, 4]} />
            <meshStandardMaterial color={ownerColor} roughness={0.3} metalness={0.2} />
          </mesh>
        )
      })}
      {/* Golden lotus heart & spire */}
      <mesh position={[0, 0.96, 0]} castShadow>
        <cylinderGeometry args={[0.008, 0.032, 0.24, 10]} />
        <meshStandardMaterial color="#facc15" emissive="#f59e0b" emissiveIntensity={0.4} metalness={0.75} roughness={0.2} />
      </mesh>
      <mesh position={[0, 1.09, 0]}>
        <sphereGeometry args={[0.022, 12, 10]} />
        <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={0.8} />
      </mesh>
    </group>
  )
}

function CandiBorobudurHotelModel({ ownerColor }: { ownerColor: string }) {
  return (
    <group>
      {/* Owner royal plinth */}
      <mesh position={[0, 0.014, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.68, 0.028, 0.46]} />
        <meshStandardMaterial color={ownerColor} roughness={0.4} />
      </mesh>
      {/* 3 stepped square volcanic-stone terraces */}
      <mesh position={[0, 0.075, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.58, 0.095, 0.38]} />
        <meshStandardMaterial color="#64748b" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.165, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.46, 0.09, 0.31]} />
        <meshStandardMaterial color="#78716c" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.35, 0.085, 0.24]} />
        <meshStandardMaterial color="#57534e" roughness={0.85} />
      </mesh>
      {/* 2 circular Arupadhatu terraces */}
      <mesh position={[0, 0.325, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.18, 0.065, 16]} />
        <meshStandardMaterial color="#78716c" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.385, 0]} castShadow>
        <cylinderGeometry args={[0.11, 0.13, 0.055, 16]} />
        <meshStandardMaterial color="#64748b" roughness={0.8} />
      </mesh>
      {/* Surrounding miniature bell stupas */}
      {Array.from({ length: 8 }).map((_, i) => {
        const ang = (i / 8) * Math.PI * 2
        return (
          <group key={i} position={[Math.cos(ang) * 0.135, 0.365, Math.sin(ang) * 0.135]}>
            <mesh castShadow>
              <coneGeometry args={[0.024, 0.065, 8]} />
              <meshStandardMaterial color="#44403c" roughness={0.8} />
            </mesh>
          </group>
        )
      })}
      {/* Grand central Stupa Induk */}
      <mesh position={[0, 0.48, 0]} castShadow>
        <cylinderGeometry args={[0.042, 0.082, 0.14, 16]} />
        <meshStandardMaterial color="#475569" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.61, 0]} castShadow>
        <coneGeometry args={[0.022, 0.14, 10]} />
        <meshStandardMaterial color="#facc15" emissive="#d97706" emissiveIntensity={0.35} metalness={0.7} roughness={0.25} />
      </mesh>
    </group>
  )
}

function CandiPrambananHotelModel({ ownerColor }: { ownerColor: string }) {
  const towers: { x: number; h: number; w: number }[] = [
    { x: -0.19, h: 0.56, w: 0.13 },
    { x: 0, h: 0.78, w: 0.17 },
    { x: 0.19, h: 0.56, w: 0.13 },
  ]
  return (
    <group>
      <mesh position={[0, 0.014, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.68, 0.028, 0.38]} />
        <meshStandardMaterial color={ownerColor} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.052, 0]} receiveShadow>
        <boxGeometry args={[0.6, 0.05, 0.31]} />
        <meshStandardMaterial color="#57534e" roughness={0.85} />
      </mesh>
      {towers.map((t, idx) => (
        <group key={idx} position={[t.x, 0.077, 0]}>
          <mesh position={[0, t.h * 0.22, 0]} castShadow>
            <boxGeometry args={[t.w, t.h * 0.44, t.w]} />
            <meshStandardMaterial color="#44403c" roughness={0.85} />
          </mesh>
          <mesh position={[0, t.h * 0.54, 0]} castShadow>
            <boxGeometry args={[t.w * 0.78, t.h * 0.22, t.w * 0.78]} />
            <meshStandardMaterial color="#57534e" roughness={0.85} />
          </mesh>
          <mesh position={[0, t.h * 0.74, 0]} castShadow>
            <coneGeometry args={[t.w * 0.48, t.h * 0.32, 4]} />
            <meshStandardMaterial color="#292524" roughness={0.8} />
          </mesh>
          <mesh position={[0, t.h * 0.93, 0]}>
            <coneGeometry args={[0.018, 0.08, 8]} />
            <meshStandardMaterial color="#facc15" emissive="#f59e0b" emissiveIntensity={0.4} metalness={0.7} roughness={0.25} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function TuguJogjaHotelModel({ ownerColor }: { ownerColor: string }) {
  return (
    <group>
      <mesh position={[0, 0.014, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.3, 0.33, 0.028, 16]} />
        <meshStandardMaterial color={ownerColor} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.3, 0.07, 0.3]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.14, 0]} castShadow>
        <boxGeometry args={[0.21, 0.09, 0.21]} />
        <meshStandardMaterial color="#ffffff" roughness={0.35} />
      </mesh>
      {/* Classic white Tugu obelisk with gold trim */}
      <mesh position={[0, 0.44, 0]} castShadow>
        <cylinderGeometry args={[0.055, 0.082, 0.52, 8]} />
        <meshStandardMaterial color="#ffffff" roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.42, 0]}>
        <torusGeometry args={[0.072, 0.011, 8, 16]} />
        <meshStandardMaterial color="#facc15" metalness={0.75} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.72, 0]} castShadow>
        <boxGeometry args={[0.14, 0.04, 0.14]} />
        <meshStandardMaterial color="#facc15" metalness={0.65} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.85, 0]} castShadow>
        <coneGeometry args={[0.048, 0.22, 8]} />
        <meshStandardMaterial color="#ffffff" roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.99, 0]}>
        <sphereGeometry args={[0.032, 12, 10]} />
        <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={0.85} metalness={0.7} roughness={0.2} />
      </mesh>
    </group>
  )
}

function LawangSewuHotelModel({ ownerColor }: { ownerColor: string }) {
  return (
    <group>
      <mesh position={[0, 0.014, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.7, 0.028, 0.38]} />
        <meshStandardMaterial color={ownerColor} roughness={0.35} />
      </mesh>
      {/* Main colonial wing */}
      <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.62, 0.26, 0.24]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.45} />
      </mesh>
      {/* Terracotta main hip roof */}
      <PitchedHipRoof
        width={0.65}
        depth={0.27}
        height={0.14}
        position={[0, 0.36, 0]}
        color="#c2410c"
      />
      {/* Twin iconic Lawang Sewu corner towers & domes */}
      {[-0.24, 0.24].map((x) => (
        <group key={x} position={[x, 0.29, 0.04]}>
          <mesh position={[0, 0.12, 0]} castShadow>
            <cylinderGeometry args={[0.072, 0.08, 0.24, 8]} />
            <meshStandardMaterial color="#fffbeb" roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.27, 0]} castShadow>
            <sphereGeometry args={[0.072, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color={ownerColor} roughness={0.35} metalness={0.25} />
          </mesh>
          <mesh position={[0, 0.37, 0]}>
            <coneGeometry args={[0.012, 0.1, 8]} />
            <meshStandardMaterial color="#facc15" metalness={0.75} roughness={0.2} />
          </mesh>
        </group>
      ))}
      {/* Arched doors ("seribu pintu") */}
      {[-0.14, -0.05, 0.05, 0.14].map((x) => (
        <mesh key={x} position={[x, 0.13, 0.123]}>
          <boxGeometry args={[0.045, 0.14, 0.01]} />
          <meshStandardMaterial color="#1e3a8a" emissive="#38bdf8" emissiveIntensity={0.25} />
        </mesh>
      ))}
    </group>
  )
}

function MenaraKudusHotelModel({ ownerColor }: { ownerColor: string }) {
  return (
    <group>
      <mesh position={[0, 0.014, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.56, 0.028, 0.38]} />
        <meshStandardMaterial color={ownerColor} roughness={0.4} />
      </mesh>
      {/* Red-brick Hindu-Javanese stepped base */}
      <mesh position={[0, 0.09, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.3, 0.13, 0.26]} />
        <meshStandardMaterial color="#b45309" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.24, 0]} castShadow>
        <boxGeometry args={[0.22, 0.18, 0.2]} />
        <meshStandardMaterial color="#9a3412" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.42, 0]} castShadow>
        <boxGeometry args={[0.16, 0.2, 0.16]} />
        <meshStandardMaterial color="#b45309" roughness={0.85} />
      </mesh>
      {/* Upper wooden bedug pavilion */}
      <mesh position={[0, 0.56, 0]} castShadow>
        <boxGeometry args={[0.13, 0.1, 0.13]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.5} />
      </mesh>
      {/* 2-tier Javanese Meru roof in ownerColor */}
      <PitchedHipRoof width={0.26} depth={0.26} height={0.1} position={[0, 0.65, 0]} color={ownerColor} />
      <PitchedHipRoof width={0.17} depth={0.17} height={0.11} position={[0, 0.74, 0]} color={ownerColor} />
      <mesh position={[0, 0.83, 0]}>
        <coneGeometry args={[0.018, 0.08, 8]} />
        <meshStandardMaterial color="#facc15" metalness={0.75} roughness={0.2} />
      </mesh>
    </group>
  )
}

function PendopoKeratonHotelModel({ ownerColor }: { ownerColor: string }) {
  return (
    <group>
      {/* Royal Pendopo courtyard plinth */}
      <mesh position={[0, 0.014, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.68, 0.028, 0.42]} />
        <meshStandardMaterial color={ownerColor} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.048, 0]} receiveShadow>
        <boxGeometry args={[0.58, 0.04, 0.34]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.5} />
      </mesh>
      {/* Inner carved Dalem wall */}
      <mesh position={[0, 0.145, 0]} castShadow>
        <boxGeometry args={[0.32, 0.16, 0.2]} />
        <meshStandardMaterial color="#78350f" roughness={0.65} />
      </mesh>
      {/* 4 Soko Guru teak pillars */}
      {[
        [-0.22, -0.12],
        [0.22, -0.12],
        [-0.22, 0.12],
        [0.22, 0.12],
      ].map(([px, pz], idx) => (
        <mesh key={idx} position={[px, 0.15, pz]} castShadow>
          <cylinderGeometry args={[0.018, 0.022, 0.17, 8]} />
          <meshStandardMaterial color="#92400e" roughness={0.55} />
        </mesh>
      ))}
      {/* Grand 2-tier Joglo roof: wide lower skirt + soaring upper brunjung */}
      <PitchedHipRoof width={0.64} depth={0.4} height={0.11} position={[0, 0.285, 0]} color={ownerColor} />
      <PitchedHipRoof width={0.34} depth={0.24} height={0.22} position={[0, 0.44, 0]} color={ownerColor} />
      {/* Golden mustaka ridge crown */}
      <mesh position={[0, 0.57, 0]}>
        <boxGeometry args={[0.14, 0.026, 0.026]} />
        <meshStandardMaterial color="#facc15" emissive="#d97706" emissiveIntensity={0.35} metalness={0.75} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.62, 0]}>
        <coneGeometry args={[0.022, 0.09, 8]} />
        <meshStandardMaterial color="#facc15" metalness={0.8} roughness={0.2} />
      </mesh>
    </group>
  )
}

function MonumenBawangTegalHotelModel({ ownerColor }: { ownerColor: string }) {
  return (
    <group>
      {/* Maritime coastal plaza plinth */}
      <mesh position={[0, 0.014, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.31, 0.34, 0.028, 16]} />
        <meshStandardMaterial color={ownerColor} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.055, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.22, 0.26, 0.06, 12]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.4} />
      </mesh>
      {/* Sculpted crimson-gold Bawang Merah Brebes monument dome */}
      <mesh position={[0, 0.24, 0]} scale={[1, 1.15, 1]} castShadow>
        <sphereGeometry args={[0.16, 14, 12]} />
        <meshStandardMaterial color="#9f1239" roughness={0.35} metalness={0.2} />
      </mesh>
      {/* Golden onion-shoot crown spire */}
      <mesh position={[0, 0.48, 0]} castShadow>
        <coneGeometry args={[0.065, 0.26, 8]} />
        <meshStandardMaterial color="#facc15" emissive="#d97706" emissiveIntensity={0.35} metalness={0.75} roughness={0.2} />
      </mesh>
      {/* 4 coastal monument pillars around plaza */}
      {[0, 1, 2, 3].map((i) => {
        const ang = (i * Math.PI) / 2 + Math.PI / 4
        return (
          <mesh key={i} position={[Math.cos(ang) * 0.22, 0.17, Math.sin(ang) * 0.22]} castShadow>
            <cylinderGeometry args={[0.022, 0.028, 0.22, 8]} />
            <meshStandardMaterial color={ownerColor} roughness={0.35} />
          </mesh>
        )
      })}
    </group>
  )
}

function MercusuarPantaiWiduriHotelModel({ ownerColor }: { ownerColor: string }) {
  return (
    <group>
      {/* Turquoise sea & wooden pier base */}
      <mesh position={[0, 0.012, 0]} receiveShadow>
        <boxGeometry args={[0.68, 0.024, 0.42]} />
        <meshStandardMaterial color="#0284c7" roughness={0.25} />
      </mesh>
      <mesh position={[-0.08, 0.04, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.46, 0.04, 0.3]} />
        <meshStandardMaterial color="#b45309" roughness={0.7} />
      </mesh>
      {/* Tall striped coastal Lighthouse (Mercusuar) */}
      <mesh position={[-0.14, 0.16, 0]} castShadow>
        <cylinderGeometry args={[0.095, 0.115, 0.2, 12]} />
        <meshStandardMaterial color={ownerColor} roughness={0.35} />
      </mesh>
      <mesh position={[-0.14, 0.35, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.095, 0.19, 12]} />
        <meshStandardMaterial color="#ffffff" roughness={0.35} />
      </mesh>
      <mesh position={[-0.14, 0.53, 0]} castShadow>
        <cylinderGeometry args={[0.068, 0.08, 0.18, 12]} />
        <meshStandardMaterial color={ownerColor} roughness={0.35} />
      </mesh>
      {/* Glowing lighthouse beacon room + domed cap */}
      <mesh position={[-0.14, 0.67, 0]}>
        <cylinderGeometry args={[0.062, 0.062, 0.1, 12]} />
        <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={1.1} roughness={0.15} />
      </mesh>
      <mesh position={[-0.14, 0.76, 0]} castShadow>
        <coneGeometry args={[0.082, 0.11, 12]} />
        <meshStandardMaterial color={ownerColor} roughness={0.35} />
      </mesh>
      {/* Seaside beach cottage beside lighthouse */}
      <mesh position={[0.14, 0.13, 0.02]} castShadow>
        <boxGeometry args={[0.2, 0.14, 0.18]} />
        <meshStandardMaterial color="#fffbeb" roughness={0.45} />
      </mesh>
      <PitchedHipRoof width={0.24} depth={0.22} height={0.1} position={[0.14, 0.25, 0.02]} color={ownerColor} />
    </group>
  )
}

function MuseumBatikPekalonganHotelModel({ ownerColor }: { ownerColor: string }) {
  return (
    <group>
      <mesh position={[0, 0.014, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.7, 0.028, 0.4]} />
        <meshStandardMaterial color={ownerColor} roughness={0.35} />
      </mesh>
      {/* Wide heritage gallery main wing */}
      <mesh position={[0, 0.15, -0.02]} castShadow receiveShadow>
        <boxGeometry args={[0.62, 0.24, 0.24]} />
        <meshStandardMaterial color="#ffffff" roughness={0.4} />
      </mesh>
      {/* Front white neoclassical colonnade pillars */}
      {[-0.22, -0.11, 0.11, 0.22].map((x) => (
        <mesh key={x} position={[x, 0.14, 0.13]} castShadow>
          <cylinderGeometry args={[0.018, 0.02, 0.22, 8]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.35} />
        </mesh>
      ))}
      {/* Central grand Batik pediment portico */}
      <mesh position={[0, 0.21, 0.11]} castShadow>
        <boxGeometry args={[0.22, 0.22, 0.12]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.45} />
      </mesh>
      {/* Golden Batik Kawung medallion emblem on pediment */}
      <mesh position={[0, 0.26, 0.175]}>
        <torusGeometry args={[0.048, 0.014, 8, 16]} />
        <meshStandardMaterial color="#facc15" emissive="#d97706" emissiveIntensity={0.35} metalness={0.75} roughness={0.2} />
      </mesh>
      {/* Mansard heritage roof in ownerColor */}
      <PitchedHipRoof width={0.66} depth={0.3} height={0.16} position={[0, 0.35, -0.01]} color={ownerColor} />
      <mesh position={[0, 0.47, -0.01]} castShadow>
        <sphereGeometry args={[0.065, 12, 10]} />
        <meshStandardMaterial color="#facc15" metalness={0.75} roughness={0.22} />
      </mesh>
    </group>
  )
}

function BentengPendemCilacapHotelModel({ ownerColor }: { ownerColor: string }) {
  return (
    <group>
      <mesh position={[0, 0.014, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.7, 0.028, 0.42]} />
        <meshStandardMaterial color={ownerColor} roughness={0.4} />
      </mesh>
      {/* Historic red-brick & stone fortress main bastion */}
      <mesh position={[0, 0.13, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.56, 0.2, 0.3]} />
        <meshStandardMaterial color="#78716c" roughness={0.88} />
      </mesh>
      {/* Dark arched fortress tunnel entrance */}
      <mesh position={[0, 0.1, 0.154]}>
        <boxGeometry args={[0.12, 0.14, 0.015]} />
        <meshStandardMaterial color="#1c1917" roughness={0.9} />
      </mesh>
      {/* Battlement merlons along front & back ramparts */}
      {[-0.2, -0.09, 0.09, 0.2].map((x) => (
        <mesh key={x} position={[x, 0.255, 0.13]} castShadow>
          <boxGeometry args={[0.06, 0.05, 0.04]} />
          <meshStandardMaterial color="#a8a29e" roughness={0.85} />
        </mesh>
      ))}
      {/* Twin circular stone bastion watchtowers with ownerColor conical roofs */}
      {[-0.27, 0.27].map((x) => (
        <group key={x} position={[x, 0.028, 0.02]}>
          <mesh position={[0, 0.19, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.105, 0.38, 12]} />
            <meshStandardMaterial color="#9a3412" roughness={0.82} />
          </mesh>
          <mesh position={[0, 0.43, 0]} castShadow>
            <coneGeometry args={[0.11, 0.14, 12]} />
            <meshStandardMaterial color={ownerColor} roughness={0.35} />
          </mesh>
        </group>
      ))}
      {/* Central fortress command keep */}
      <mesh position={[0, 0.29, -0.03]} castShadow>
        <boxGeometry args={[0.24, 0.14, 0.16]} />
        <meshStandardMaterial color="#a8a29e" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.43, -0.03]}>
        <cylinderGeometry args={[0.01, 0.01, 0.18, 6]} />
        <meshStandardMaterial color="#facc15" metalness={0.75} roughness={0.25} />
      </mesh>
    </group>
  )
}

function TebingMengantiGoaHotelModel({ ownerColor }: { ownerColor: string }) {
  return (
    <group>
      {/* Ocean lagoon plinth */}
      <mesh position={[0, 0.012, 0]} receiveShadow>
        <boxGeometry args={[0.7, 0.024, 0.42]} />
        <meshStandardMaterial color="#0ea5e9" roughness={0.22} />
      </mesh>
      {/* Dramatic sculpted coastal Karst cliff & cave arch */}
      <mesh position={[-0.14, 0.18, -0.02]} castShadow receiveShadow>
        <dodecahedronGeometry args={[0.22, 0]} />
        <meshStandardMaterial color="#57534e" roughness={0.9} />
      </mesh>
      <mesh position={[0.14, 0.15, -0.02]} castShadow receiveShadow>
        <dodecahedronGeometry args={[0.19, 0]} />
        <meshStandardMaterial color="#78716c" roughness={0.9} />
      </mesh>
      {/* Lush emerald grass hilltop cap */}
      <mesh position={[-0.08, 0.34, -0.02]} scale={[1.3, 0.45, 0.95]} castShadow>
        <dodecahedronGeometry args={[0.2, 1]} />
        <meshStandardMaterial color="#16a34a" roughness={0.78} />
      </mesh>
      {/* Iconic white & ownerColor hilltop Menganti viewing gazebo */}
      <mesh position={[-0.08, 0.46, -0.02]} castShadow>
        <cylinderGeometry args={[0.09, 0.1, 0.12, 8]} />
        <meshStandardMaterial color="#ffffff" roughness={0.35} />
      </mesh>
      <mesh position={[-0.08, 0.58, -0.02]} castShadow>
        <coneGeometry args={[0.15, 0.14, 8]} />
        <meshStandardMaterial color={ownerColor} roughness={0.35} />
      </mesh>
      {/* Glowing golden cave crystal arch light */}
      <mesh position={[0.02, 0.1, 0.1]}>
        <sphereGeometry args={[0.065, 10, 8]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.8} />
      </mesh>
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

  const isJateng = Boolean(countryCode?.startsWith('jt_'))

  if (level >= 5) {
    if (isJateng) {
      const jtLandmarkKey =
        countryCode === 'jt_purwokerto'
          ? 'jt_teratai'
          : tileId === 50
            ? 'jt_prambanan'
            : countryCode === 'jt_jogja'
              ? 'jt_tugu'
              : countryCode === 'jt_magelang'
                ? 'jt_borobudur'
                : countryCode === 'jt_semarang'
                  ? 'jt_lawangsewu'
                  : countryCode === 'jt_kudus'
                    ? 'jt_menarakudus'
                    : countryCode === 'jt_brebes'
                      ? 'jt_bawang'
                      : countryCode === 'jt_pemalang'
                        ? 'jt_mercusuar'
                        : countryCode === 'jt_pekalongan'
                          ? 'jt_batik'
                          : countryCode === 'jt_cilacap'
                            ? 'jt_benteng'
                            : countryCode === 'jt_kebumen'
                              ? 'jt_menganti'
                              : 'jt_pendopo'
      return (
        <group position={position} rotation={[0, Math.PI, 0]} scale={[scale, scale, scale]}>
          <PopScaleGroup
            position={[0, 0, 0]}
            triggerKey={`hotel-${jtLandmarkKey}-${bounceNonce}`}
          >
            {jtLandmarkKey === 'jt_teratai' ? (
              <MenaraTerataiHotelModel ownerColor={ownerColor} />
            ) : jtLandmarkKey === 'jt_prambanan' ? (
              <CandiPrambananHotelModel ownerColor={ownerColor} />
            ) : jtLandmarkKey === 'jt_tugu' ? (
              <TuguJogjaHotelModel ownerColor={ownerColor} />
            ) : jtLandmarkKey === 'jt_borobudur' ? (
              <CandiBorobudurHotelModel ownerColor={ownerColor} />
            ) : jtLandmarkKey === 'jt_lawangsewu' ? (
              <LawangSewuHotelModel ownerColor={ownerColor} />
            ) : jtLandmarkKey === 'jt_menarakudus' ? (
              <MenaraKudusHotelModel ownerColor={ownerColor} />
            ) : jtLandmarkKey === 'jt_bawang' ? (
              <MonumenBawangTegalHotelModel ownerColor={ownerColor} />
            ) : jtLandmarkKey === 'jt_mercusuar' ? (
              <MercusuarPantaiWiduriHotelModel ownerColor={ownerColor} />
            ) : jtLandmarkKey === 'jt_batik' ? (
              <MuseumBatikPekalonganHotelModel ownerColor={ownerColor} />
            ) : jtLandmarkKey === 'jt_benteng' ? (
              <BentengPendemCilacapHotelModel ownerColor={ownerColor} />
            ) : jtLandmarkKey === 'jt_menganti' ? (
              <TebingMengantiGoaHotelModel ownerColor={ownerColor} />
            ) : (
              <PendopoKeratonHotelModel ownerColor={ownerColor} />
            )}
          </PopScaleGroup>
        </group>
      )
    }

    const region = getHotelRegion(countryCode)
    const landmarkKey =
      tileId === 8
        ? 'watarun'
        : tileId === 13
          ? 'petronas'
          : tileId === 16
            ? 'monas'
            : tileId === 27
              ? 'nseoul'
              : region
    return (
      <group position={position} rotation={[0, Math.PI, 0]} scale={[scale, scale, scale]}>
        <PopScaleGroup
          position={[0, 0, 0]}
          triggerKey={`hotel-${landmarkKey}-${bounceNonce}`}
        >
          {tileId === 8 ? (
            <WatArunHotelModel ownerColor={ownerColor} />
          ) : tileId === 13 ? (
            <PetronasHotelModel ownerColor={ownerColor} />
          ) : tileId === 16 ? (
            <MonasHotelModel ownerColor={ownerColor} />
          ) : tileId === 27 ? (
            <NSeoulTowerHotelModel ownerColor={ownerColor} />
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

  if (isJateng) {
    const jtHouseStyle =
      countryCode === 'jt_brebes' ||
      countryCode === 'jt_pemalang' ||
      countryCode === 'jt_cilacap' ||
      countryCode === 'jt_kebumen'
        ? 'coastal'
        : countryCode === 'jt_pekalongan' || countryCode === 'jt_semarang'
          ? 'colonial'
          : countryCode === 'jt_magelang' || countryCode === 'jt_kudus'
            ? 'highland'
            : 'joglo'

    return (
      <group position={position} rotation={[0, Math.PI, 0]} scale={[scale, scale, scale]}>
        {offsets.map((x, idx) => {
          const spec = HOUSE_STAGE_SPECS[idx] ?? HOUSE_STAGE_SPECS[0]
          const wallH = Math.min(spec.wallH, 0.18 + idx * 0.03)
          if (jtHouseStyle === 'coastal') {
            // Villa Pesisir / Rumah Panggung Pantai
            return (
              <PopScaleGroup key={idx} position={[x, 0, 0]} triggerKey={`house-jt-c-${idx}-${bounceNonce}`}>
                <mesh position={[0, 0.025, 0]} castShadow receiveShadow>
                  <boxGeometry args={[spec.width + 0.02, 0.05, spec.depth + 0.02]} />
                  <meshStandardMaterial color="#92400e" roughness={0.75} />
                </mesh>
                <mesh position={[0, 0.05 + wallH / 2, 0]} castShadow>
                  <boxGeometry args={[spec.width * 0.9, wallH, spec.depth * 0.88]} />
                  <meshStandardMaterial color="#f0f9ff" roughness={0.4} />
                </mesh>
                <mesh position={[0, 0.05 + wallH * 0.55, spec.depth * 0.45]}>
                  <boxGeometry args={[spec.width * 0.52, wallH * 0.42, 0.012]} />
                  <meshStandardMaterial color="#0284c7" emissive="#38bdf8" emissiveIntensity={0.25} />
                </mesh>
                <mesh position={[0, 0.05 + wallH + spec.roofH * 0.45, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
                  <coneGeometry args={[spec.width * 0.82, spec.roofH * 1.05, 4]} />
                  <meshStandardMaterial color={ownerColor} roughness={0.4} />
                </mesh>
              </PopScaleGroup>
            )
          }
          if (jtHouseStyle === 'colonial') {
            // Rumah Indis / Heritage Kota Lama & Batik Pekalongan
            return (
              <PopScaleGroup key={idx} position={[x, 0, 0]} triggerKey={`house-jt-i-${idx}-${bounceNonce}`}>
                <mesh position={[0, 0.015, 0]} castShadow receiveShadow>
                  <boxGeometry args={[spec.width + 0.024, 0.03, spec.depth + 0.024]} />
                  <meshStandardMaterial color="#e7e5e4" roughness={0.5} />
                </mesh>
                <mesh position={[0, 0.03 + (wallH + 0.04) / 2, 0]} castShadow>
                  <boxGeometry args={[spec.width, wallH + 0.04, spec.depth]} />
                  <meshStandardMaterial color="#ffffff" roughness={0.38} />
                </mesh>
                <mesh position={[0, 0.03 + wallH + 0.045, 0]}>
                  <boxGeometry args={[spec.width + 0.028, 0.02, spec.depth + 0.028]} />
                  <meshStandardMaterial color={ownerColor} roughness={0.35} />
                </mesh>
                <PitchedHipRoof
                  width={spec.width + 0.02}
                  depth={spec.depth + 0.02}
                  height={spec.roofH * 0.9}
                  position={[0, 0.03 + wallH + 0.055 + (spec.roofH * 0.9) / 2, 0]}
                  color="#c2410c"
                />
              </PopScaleGroup>
            )
          }
          if (jtHouseStyle === 'highland') {
            // Cottage Batu Candi / Meru Magelang & Kudus
            return (
              <PopScaleGroup key={idx} position={[x, 0, 0]} triggerKey={`house-jt-h-${idx}-${bounceNonce}`}>
                <mesh position={[0, 0.04, 0]} castShadow receiveShadow>
                  <boxGeometry args={[spec.width + 0.025, 0.08, spec.depth + 0.025]} />
                  <meshStandardMaterial color="#57534e" roughness={0.88} />
                </mesh>
                <mesh position={[0, 0.08 + wallH * 0.45, 0]} castShadow>
                  <boxGeometry args={[spec.width * 0.86, wallH * 0.9, spec.depth * 0.86]} />
                  <meshStandardMaterial color="#b45309" roughness={0.75} />
                </mesh>
                <PitchedHipRoof
                  width={spec.width + 0.04}
                  depth={spec.depth + 0.04}
                  height={spec.roofH * 0.6}
                  position={[0, 0.08 + wallH * 0.9 + spec.roofH * 0.3, 0]}
                  color={ownerColor}
                />
                <PitchedHipRoof
                  width={spec.width * 0.7}
                  depth={spec.depth * 0.7}
                  height={spec.roofH * 0.6}
                  position={[0, 0.08 + wallH * 0.9 + spec.roofH * 0.78, 0]}
                  color={ownerColor}
                />
                <PitchedHipRoof
                  width={spec.width * 0.42}
                  depth={spec.depth * 0.42}
                  height={spec.roofH * 0.55}
                  position={[0, 0.08 + wallH * 0.9 + spec.roofH * 1.22, 0]}
                  color={ownerColor}
                />
              </PopScaleGroup>
            )
          }
          // Rumah Joglo Keraton (Solo, Jogja, Purwokerto)
          return (
            <PopScaleGroup key={idx} position={[x, 0, 0]} triggerKey={`house-jt-${idx}-${bounceNonce}`}>
              <mesh position={[0, 0.014, 0]} castShadow receiveShadow>
                <boxGeometry args={[spec.width + 0.028, 0.028, spec.depth + 0.028]} />
                <meshStandardMaterial color="#d6d3d1" roughness={0.65} />
              </mesh>
              <mesh position={[0, 0.028 + wallH / 2, 0]} castShadow receiveShadow>
                <boxGeometry args={[spec.width * 0.92, wallH, spec.depth * 0.92]} />
                <meshStandardMaterial color="#fef3c7" roughness={0.55} />
              </mesh>
              <mesh position={[0, 0.028 + wallH - 0.012, 0]}>
                <boxGeometry args={[spec.width + 0.01, 0.022, spec.depth + 0.01]} />
                <meshStandardMaterial color="#78350f" roughness={0.6} />
              </mesh>
              <PitchedHipRoof
                width={spec.width + 0.06}
                depth={spec.depth + 0.06}
                height={spec.roofH * 0.65}
                position={[0, 0.028 + wallH + (spec.roofH * 0.65) / 2, 0]}
                color={ownerColor}
              />
              <PitchedHipRoof
                width={spec.width * 0.62}
                depth={spec.depth * 0.62}
                height={spec.roofH * 0.95}
                position={[0, 0.028 + wallH + spec.roofH * 0.6 + (spec.roofH * 0.95) / 2 - 0.015, 0]}
                color={ownerColor}
              />
              <mesh position={[0, 0.028 + wallH + spec.roofH * 1.55, 0]}>
                <sphereGeometry args={[0.014, 8, 8]} />
                <meshStandardMaterial color="#facc15" metalness={0.75} roughness={0.25} />
              </mesh>
            </PopScaleGroup>
          )
        })}
      </group>
    )
  }

  return (
    <group position={position} rotation={[0, Math.PI, 0]} scale={[scale, scale, scale]}>
      {offsets.map((x, idx) => {
        const spec = HOUSE_STAGE_SPECS[idx] ?? HOUSE_STAGE_SPECS[0]
        return (
          <PopScaleGroup key={idx} position={[x, 0, 0]} triggerKey={`house-${idx}-${bounceNonce}`}>
            {/* Stone plinth */}
            <mesh position={[0, 0.012, 0]} material={HOUSE_PLINTH_MAT} castShadow receiveShadow>
              <boxGeometry args={[spec.width + 0.018, 0.024, spec.depth + 0.018]} />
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
            <mesh position={[0, 0.024 + spec.wallH + 0.01, 0]} material={HOUSE_CORNICE_MAT}>
              <boxGeometry args={[spec.width + 0.03, 0.02, spec.depth + 0.03]} />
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
            <mesh position={[0, 0.056, spec.depth / 2 + 0.016]}>
              <boxGeometry args={[spec.width * 0.5, 0.016, 0.032]} />
              <meshStandardMaterial color={ownerColor} roughness={0.35} />
            </mesh>
            <mesh position={[0, 0.056, -spec.depth / 2 - 0.016]}>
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

const SHARED_FLAG_PLINTH_GEO = new THREE.CylinderGeometry(0.052, 0.062, 0.038, 12)
const SHARED_FLAG_RING_GEO = new THREE.CylinderGeometry(0.032, 0.032, 0.02, 8)
const SHARED_FLAG_POLE_MAT = new THREE.MeshStandardMaterial({
  color: '#f8fafc',
  metalness: 0.65,
  roughness: 0.22,
})
const SHARED_FLAG_SILVER_MAT = new THREE.MeshStandardMaterial({
  color: '#e2e8f0',
  metalness: 0.82,
  roughness: 0.2,
})
const SHARED_FLAG_DARK_PLINTH_MAT = new THREE.MeshStandardMaterial({
  color: '#334155',
  metalness: 0.5,
  roughness: 0.3,
})

function FlagWindClock() {
  useFrame((state) => {
    SHARED_FLAG_WIND_UNIFORM.value = state.clock.elapsedTime
  })
  return null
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
  const FLAG_H = 0.25
  const flagY = isMortgaged ? 0.34 : 0.52

  const flagTex = useMemo(
    () => getOwnerFlagTexture(ownerToken, ownerColor, isMortgaged, isMonopolyComplete),
    [ownerToken, ownerColor, isMortgaged, isMonopolyComplete],
  )

  const clothGeo = useMemo(() => getSharedOwnerFlagClothGeo(), [])
  const poleGeos = useMemo(() => getSharedFlagPoleGeos(), [])
  const clothMat = useMemo(
    () => createWavingFlagMaterial(flagTex, isMortgaged, isMonopolyComplete, seed),
    [flagTex, isMortgaged, isMonopolyComplete, seed],
  )

  useEffect(() => {
    return () => {
      clothMat.dispose()
    }
  }, [clothMat])

  return (
    <group position={position}>
      {/* Pole plinth (glows subtly in owner color when Monopoly is complete) */}
      {isMonopolyComplete && !isMortgaged ? (
        <mesh position={[0, 0.018, 0]} geometry={SHARED_FLAG_PLINTH_GEO}>
          <meshStandardMaterial
            color={ownerColor}
            emissive={ownerColor}
            emissiveIntensity={0.55}
            metalness={0.5}
            roughness={0.3}
          />
        </mesh>
      ) : (
        <mesh
          position={[0, 0.018, 0]}
          geometry={SHARED_FLAG_PLINTH_GEO}
          material={SHARED_FLAG_DARK_PLINTH_MAT}
        />
      )}
      {/* Taller tapered metallic flagpole */}
      <mesh geometry={poleGeos.poleGeo} material={SHARED_FLAG_POLE_MAT} />
      {/* Pole finial: sleek chrome/silver spearhead crest on complete monopoly, silver orb otherwise */}
      {isMonopolyComplete && !isMortgaged ? (
        <group>
          <mesh geometry={poleGeos.spearNeckGeo} material={SHARED_FLAG_SILVER_MAT} />
          <mesh geometry={poleGeos.spearTipGeo}>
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
        <mesh geometry={poleGeos.orbGeo} material={SHARED_FLAG_SILVER_MAT} />
      )}
      {/* Silver hoist rings */}
      <mesh
        position={[0, flagY + FLAG_H * 0.38, 0]}
        geometry={SHARED_FLAG_RING_GEO}
        material={SHARED_FLAG_SILVER_MAT}
      />
      <mesh
        position={[0, flagY - FLAG_H * 0.38, 0]}
        geometry={SHARED_FLAG_RING_GEO}
        material={SHARED_FLAG_SILVER_MAT}
      />
      {/* Large GPU shader-animated waving cloth banner */}
      <mesh
        geometry={clothGeo}
        material={clothMat}
        position={[0, flagY, 0]}
        rotation={[0, -0.18, 0]}
      />
    </group>
  )
}

interface TileMeshProps {
  tile: Tile
  transform: TileTransform
  boardTiles: readonly Tile[]
  sideLen: number
  ownerColor?: string
  ownerToken?: TokenShape
  houseLevel?: number
  isMortgaged?: boolean
  isMonopolyComplete?: boolean
  isFestival?: boolean
  districtEffectMode?: 'boom' | 'recession' | null
  isCurrentLanding?: boolean
  isInPathTrail?: boolean
  isDangerZone?: boolean
  activeRentImpact?: RentImpact | null
  tileFireworks?: BuildFirework[]
  showBuyFirstBadge?: boolean
  hiddenTrapKind?: HiddenTrapKind | null
  rentPhase?: number
  isSelected: boolean
  isSearchMatch?: boolean
  onSelect: (tileId: number) => void
  onHoverChange: (tileId: number | null) => void
}

const TileMesh = memo(function TileMesh({
  tile,
  transform,
  boardTiles,
  sideLen,
  ownerColor,
  ownerToken = 'crown',
  houseLevel = 0,
  isMortgaged = false,
  isMonopolyComplete = false,
  isFestival = false,
  districtEffectMode = null,
  isCurrentLanding = false,
  isInPathTrail = false,
  isDangerZone = false,
  activeRentImpact = null,
  tileFireworks = EMPTY_FIREWORKS,
  showBuyFirstBadge = false,
  hiddenTrapKind = null,
  rentPhase = 1,
  isSelected,
  isSearchMatch = false,
  onSelect,
  onHoverChange,
}: TileMeshProps) {
  const [hovered, setHovered] = useState(false)
  const liftGroupRef = useRef<THREE.Group>(null)
  const flagGroupRef = useRef<THREE.Group>(null)
  const surfaceColor = getTileSurfaceColor(tile)
  const stripColor = getOuterStripColor(tile)
  const w = transform.width - 0.04
  const d = transform.depth - 0.04
  const hasBuildings = Boolean(
    ownerColor && (tile.type === 'property' || tile.type === 'commercial_hub') && houseLevel > 0,
  )
  // Tiles directly flanking a corner shift slightly away from the shared corner diagonal
  const posInSide = tile.id % sideLen
  const cornerAdjSign = posInSide === 1 ? -1 : posInSide === sideLen - 1 ? 1 : 0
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
    if (isSelected) return getTileHighlightTexture('#fde047', 0.22)
    if (isSearchMatch) return getTileHighlightTexture('#f97316', 0.38)
    if (hovered) return getTileHighlightTexture('#ffffff', 0.12)
    if (isFestival) return getTileHighlightTexture('#f472b6', 0.28)
    if (isInPathTrail) return getTileHighlightTexture('#22d3ee', 0.22)
    if (isDangerZone) return getTileHighlightTexture('#fb7185', 0.22)
    if (districtEffectMode === 'boom') return getTileHighlightTexture('#34d399', 0.16)
    if (districtEffectMode === 'recession') return getTileHighlightTexture('#94a3b8', 0.16)
    if (isCurrentLanding) return getTileHighlightTexture('#38bdf8', 0.12)
    return null
  }, [
    activeRentImpact,
    isSelected,
    isSearchMatch,
    hovered,
    isFestival,
    isInPathTrail,
    isDangerZone,
    districtEffectMode,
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
            ? 0.065
            : isSearchMatch
              ? 0.055
              : isInPathTrail
                ? 0.035
                : 0
      if (activeRentImpact || Math.abs(g.position.y - targetY) > 0.0005) {
        const nextY = THREE.MathUtils.lerp(g.position.y, targetY, Math.min(1, delta * 14))
        g.position.y = !activeRentImpact && Math.abs(nextY - targetY) < 0.0008 ? targetY : nextY
      }
    }
    const fg = flagGroupRef.current
    if (
      fg &&
      (Math.abs(fg.position.x - targetFlagX) > 0.0005 ||
        Math.abs(fg.position.z - targetFlagZ) > 0.0005)
    ) {
      const k = Math.min(1, delta * 10)
      const nx = THREE.MathUtils.lerp(fg.position.x, targetFlagX, k)
      const nz = THREE.MathUtils.lerp(fg.position.z, targetFlagZ, k)
      fg.position.x = Math.abs(nx - targetFlagX) < 0.0008 ? targetFlagX : nx
      fg.position.z = Math.abs(nz - targetFlagZ) < 0.0008 ? targetFlagZ : nz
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
          <mesh position={[0, 0.052, d / 2 - 0.19]}>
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
          const prevTile = tile.id > 0 ? boardTiles[tile.id - 1] : null
          const nextTile = tile.id < boardTiles.length - 1 ? boardTiles[tile.id + 1] : null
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
          const festivalMult = isFestival ? 1.5 : 1
          const districtMult =
            districtEffectMode === 'boom' ? 1.5 : districtEffectMode === 'recession' ? 0.5 : 1
          const effectiveMultiplier =
            (emptyMonopolyDoubled ? phaseMultiplier * 2 : phaseMultiplier) *
            festivalMult *
            districtMult
          if (effectiveMultiplier === 1 && !isFestival && !districtEffectMode) return null
          const multLabel = isFestival
            ? `🎪 ${formatRentMultiplier(effectiveMultiplier)}`
            : `${formatRentMultiplier(effectiveMultiplier)} SEWA`
          const badgeColor = isFestival
            ? '#db2777'
            : districtEffectMode === 'recession'
              ? '#475569'
              : rentPhase >= 3
                ? '#be123c'
                : rentPhase >= 2
                  ? '#d97706'
                  : '#0284c7'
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
  const boardPreset = useGameStore((s) => s.game?.config?.boardPreset ?? 'standard_40')
  const festivalTileId = useGameStore((s) => s.game.festivalTileId ?? null)
  const districtEconomy = useGameStore((s) => s.game.districtEconomy ?? null)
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
  const tileSearchQuery = useGameStore((s) => s.tileSearchQuery)
  const tileSearchFilter = useGameStore((s) => s.tileSearchFilter)
  const isSpectating = useGameStore((s) => s.isSpectating)
  const setSelectedTileId = useGameStore((s) => s.setSelectedTileId)
  const setHoveredTileId = useGameStore((s) => s.setHoveredTileId)

  const boardTiles = useMemo(() => getBoardTiles(boardPreset), [boardPreset])
  const mySearchPlayerId = isSpectating
    ? null
    : playMode === 'online'
      ? localPlayerId
      : (players[currentPlayerIndex]?.id ?? null)
  const searchMatchSet = useMemo(() => {
    const hasQuery = tileSearchQuery.trim().length > 0
    const isMortgagedFilter = tileSearchFilter === 'mortgaged' && Boolean(mySearchPlayerId)
    if (!hasQuery && !isMortgagedFilter) return new Set<number>()
    let matches = filterBoardTiles(boardTiles, tileSearchQuery)
    if (isMortgagedFilter && mySearchPlayerId) {
      matches = matches.filter((t) => owners[t.id] === mySearchPlayerId && Boolean(mortgaged[t.id]))
    }
    return new Set(matches.map((t) => t.id))
  }, [boardTiles, tileSearchQuery, tileSearchFilter, mySearchPlayerId, owners, mortgaged])
  const boardSize = getBoardSize(boardPreset)
  const metrics = useMemo(() => getBoardMetrics(boardSize), [boardSize])
  const transforms = useMemo(() => getTileTransforms(boardSize), [boardSize])

  const worldMapTex = useMemo(
    () => (boardPreset === 'jateng_56' ? getJatengCourtyardTexture() : getWorldMapTexture()),
    [boardPreset],
  )
  const undianTex = useMemo(() => getCardDeckTexture('undian'), [])
  const pasporTex = useMemo(() => getCardDeckTexture('paspor'), [])
  const oakTexH = useMemo(() => getOakFrameTexture(false), [])
  const oakTexV = useMemo(() => getOakFrameTexture(true), [])
  const bambooTexH = useMemo(() => getBambooCoralFrameTexture(false), [])
  const bambooTexV = useMemo(() => getBambooCoralFrameTexture(true), [])
  const jatengTrimH = useMemo(() => getJatengCarvedWoodTrimTexture(false), [])
  const jatengTrimV = useMemo(() => getJatengCarvedWoodTrimTexture(true), [])
  const jatengBatikFriezeTex = useMemo(() => getJatengBatikCarvedFriezeTexture(), [])

  const playerColorById: Record<string, string> = {}
  const playerTokenById: Record<string, TokenShape> = {}
  for (const p of players) {
    playerColorById[p.id] = p.color
    playerTokenById[p.id] = p.token
  }

  const monopolyTileIds = useMemo(() => {
    const completeSet = new Set<number>()
    const byGroup = new Map<string, Tile[]>()
    for (const tile of boardTiles) {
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
  }, [owners, boardTiles])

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
      const tid = (currentPlayer.position + step) % boardSize
      const ownerId = owners[tid]
      if (!ownerId || ownerId === currentPlayer.id || mortgaged[tid]) continue
      const owner = players.find((p) => p.id === ownerId)
      if (!owner || owner.bankrupt) continue
      if ((houses[tid] ?? 0) > 0) {
        danger.add(tid)
      }
    }
    return danger
  }, [phase, currentPlayer, owners, players, houses, mortgaged, boardSize])

  const isMegaBoard = boardSize >= 56
  const isJatengBoard = boardPreset === 'jateng_56'
  const frameTexH = isJatengBoard ? jatengTrimH : isMegaBoard ? bambooTexH : oakTexH
  const frameTexV = isJatengBoard ? jatengTrimV : isMegaBoard ? bambooTexV : oakTexV
  const frameRoughness = isJatengBoard ? 0.42 : isMegaBoard ? 0.44 : 0.54
  const frameMetalness = isJatengBoard ? 0.16 : isMegaBoard ? 0.08 : 0.05
  const railThickness = 0.36
  const railHeight = 0.405
  const railOffset = metrics.boardOuterHalf + 0.04 + railThickness / 2
  const railSpan = (metrics.boardOuterHalf + 0.04 + railThickness) * 2
  const deckDiag = isMegaBoard ? 2.65 : 2.15

  return (
    <group>
      <FlagWindClock />
      {/* 4 Separate Outer Frame Rails: Carved Keraton Teak (Jateng) vs Bamboo (Mega 56) vs Honey Oak (40) */}
      <mesh position={[0, 0.0525, railOffset]} receiveShadow castShadow>
        <boxGeometry args={[railSpan, railHeight, railThickness]} />
        <meshStandardMaterial map={frameTexH} roughness={frameRoughness} metalness={frameMetalness} />
      </mesh>
      <mesh position={[0, 0.0525, -railOffset]} receiveShadow castShadow>
        <boxGeometry args={[railSpan, railHeight, railThickness]} />
        <meshStandardMaterial map={frameTexH} roughness={frameRoughness} metalness={frameMetalness} />
      </mesh>
      <mesh position={[railOffset, 0.0525, 0]} receiveShadow castShadow>
        <boxGeometry args={[railThickness, railHeight, metrics.boardOuterHalf * 2 + 0.08]} />
        <meshStandardMaterial map={frameTexV} roughness={frameRoughness} metalness={frameMetalness} />
      </mesh>
      <mesh position={[-railOffset, 0.0525, 0]} receiveShadow castShadow>
        <boxGeometry args={[railThickness, railHeight, metrics.boardOuterHalf * 2 + 0.08]} />
        <meshStandardMaterial map={frameTexV} roughness={frameRoughness} metalness={frameMetalness} />
      </mesh>

      {/* Warm Teak & Brass Corner Caps for Mega 56 Tropical / Jateng Board */}
      {isMegaBoard &&
        (
          [
            [-railOffset, -railOffset],
            [railOffset, -railOffset],
            [-railOffset, railOffset],
            [railOffset, railOffset],
          ] as [number, number][]
        ).map(([cx, cz], idx) => (
          <mesh key={`tropical-corner-${idx}`} position={[cx, 0.06, cz]} castShadow receiveShadow>
            <boxGeometry args={[railThickness + 0.05, railHeight + 0.02, railThickness + 0.05]} />
            <meshStandardMaterial
              color={isJatengBoard ? '#eab308' : '#d97706'}
              metalness={isJatengBoard ? 0.58 : 0.45}
              roughness={isJatengBoard ? 0.28 : 0.32}
            />
          </mesh>
        ))}

      {/* Elevated Multi-Tiered Carved Golden Batik Keraton Pedestal for Jawa Tengah Map */}
      {isJatengBoard && (
        <group>
          {/* Upper Golden Carved Molding Lip right below board rail */}
          <mesh position={[0, -0.14, 0]} castShadow receiveShadow>
            <boxGeometry args={[railSpan + 0.12, 0.09, railSpan + 0.12]} />
            <meshStandardMaterial color="#b45309" metalness={0.48} roughness={0.35} />
          </mesh>

          {/* Tall Main Pedestal Core */}
          <mesh position={[0, -0.52, 0]} castShadow receiveShadow>
            <boxGeometry args={[railSpan + 0.02, 0.68, railSpan + 0.02]} />
            <meshStandardMaterial color="#3b1b0a" roughness={0.62} />
          </mesh>

          {/* 4 Ornate Golden Carved Batik Frieze Panels wrapping all 4 sides */}
          <mesh position={[0, -0.52, railSpan / 2 + 0.025]} castShadow receiveShadow>
            <planeGeometry args={[railSpan, 0.66]} />
            <meshStandardMaterial
              map={jatengBatikFriezeTex}
              roughness={0.42}
              metalness={0.28}
            />
          </mesh>
          <mesh
            position={[0, -0.52, -(railSpan / 2 + 0.025)]}
            rotation={[0, Math.PI, 0]}
            castShadow
            receiveShadow
          >
            <planeGeometry args={[railSpan, 0.66]} />
            <meshStandardMaterial
              map={jatengBatikFriezeTex}
              roughness={0.42}
              metalness={0.28}
            />
          </mesh>
          <mesh
            position={[railSpan / 2 + 0.025, -0.52, 0]}
            rotation={[0, Math.PI / 2, 0]}
            castShadow
            receiveShadow
          >
            <planeGeometry args={[railSpan, 0.66]} />
            <meshStandardMaterial
              map={jatengBatikFriezeTex}
              roughness={0.42}
              metalness={0.28}
            />
          </mesh>
          <mesh
            position={[-(railSpan / 2 + 0.025), -0.52, 0]}
            rotation={[0, -Math.PI / 2, 0]}
            castShadow
            receiveShadow
          >
            <planeGeometry args={[railSpan, 0.66]} />
            <meshStandardMaterial
              map={jatengBatikFriezeTex}
              roughness={0.42}
              metalness={0.28}
            />
          </mesh>

          {/* 4 Carved Corner Pilasters framing the Batik Frieze */}
          {(
            [
              [-railSpan / 2, -railSpan / 2],
              [railSpan / 2, -railSpan / 2],
              [-railSpan / 2, railSpan / 2],
              [railSpan / 2, railSpan / 2],
            ] as [number, number][]
          ).map(([px, pz], idx) => (
            <group key={`jateng-pilaster-${idx}`} position={[px, -0.52, pz]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[0.38, 0.72, 0.38]} />
                <meshStandardMaterial color="#592e14" roughness={0.5} />
              </mesh>
              <mesh position={[0, 0, 0]}>
                <boxGeometry args={[0.42, 0.12, 0.42]} />
                <meshStandardMaterial color="#eab308" metalness={0.58} roughness={0.28} />
              </mesh>
            </group>
          ))}

          {/* Stepped Tier 1: Golden Accent Cornice + Carved Mahogany Step Ledge */}
          <mesh position={[0, -0.87, 0]} castShadow receiveShadow>
            <boxGeometry args={[railSpan + 0.36, 0.07, railSpan + 0.36]} />
            <meshStandardMaterial color="#d97706" metalness={0.52} roughness={0.32} />
          </mesh>
          <mesh position={[0, -0.99, 0]} castShadow receiveShadow>
            <boxGeometry args={[railSpan + 0.68, 0.18, railSpan + 0.68]} />
            <meshStandardMaterial color="#5c2f15" roughness={0.62} />
          </mesh>

          {/* Stepped Tier 2: Wide Keraton Foundation Step resting on Teak Courtyard (bottom y = -1.25) */}
          <mesh position={[0, -1.165, 0]} castShadow receiveShadow>
            <boxGeometry args={[railSpan + 1.18, 0.17, railSpan + 1.18]} />
            <meshStandardMaterial color="#42200c" roughness={0.72} />
          </mesh>
        </group>
      )}

      {/* Dark midnight board tray cleanly below tiles (top y = 0.168 < tile bottom 0.170) */}
      <mesh position={[0, 0.018, 0]} receiveShadow>
        <boxGeometry args={[metrics.boardOuterHalf * 2 + 0.08, 0.3, metrics.boardOuterHalf * 2 + 0.08]} />
        <meshStandardMaterial color="#0b1726" roughness={0.7} />
      </mesh>

      {/* Inner courtyard plinth cleanly below map plane (top y = 0.23 < map 0.242) */}
      <mesh position={[0, 0.09, 0]} receiveShadow>
        <boxGeometry args={[metrics.boardInnerHalf * 2, 0.28, metrics.boardInnerHalf * 2]} />
        <meshStandardMaterial color="#0b1726" roughness={0.7} />
      </mesh>

      {/* Illustrated Asia World Map Center Courtyard */}
      <mesh
        position={[0, 0.242, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        onClick={() => setSelectedTileId(null)}
      >
        <planeGeometry args={[metrics.boardInnerHalf * 2, metrics.boardInnerHalf * 2]} />
        <meshStandardMaterial map={worldMapTex} roughness={0.55} metalness={0.05} />
      </mesh>

      {/* Decorative miniature airplanes */}
      <MiniAirplane position={[-2.1, 0.36, 1.4]} rotationY={0.8} />
      <MiniAirplane position={[2.2, 0.36, -1.6]} rotationY={-2.3} />

      {/* Physical Center Money Pot Pile (grows taller with stacked dollar bills & gold coins) */}
      <CenterPotMoney3D />

      {/* Thick Multi-Layered Physical Card Decks */}
      <PhysicalCardDeck
        position={[-deckDiag, 0.245, -deckDiag]}
        rotationY={Math.PI / 4}
        texture={undianTex}
        accentColor="#16a34a"
      />
      <PhysicalCardDeck
        position={[deckDiag, 0.245, deckDiag]}
        rotationY={Math.PI / 4}
        texture={pasporTex}
        accentColor="#dc2626"
      />

      {/* Board Tiles (40 or 56) */}
      {boardTiles.map((tile) => {
        const ownerId = owners[tile.id]
        const tileSide = getTileSideIndex(tile.id, boardSize)
        const districtEffectMode =
          districtEconomy && districtEconomy.sideIndex === tileSide ? districtEconomy.mode : null
        return (
          <TileMesh
            key={`${boardSize}-${tile.id}`}
            tile={tile}
            transform={transforms[tile.id]}
            boardTiles={boardTiles}
            sideLen={metrics.sideLen}
            ownerColor={ownerId ? playerColorById[ownerId] : undefined}
            ownerToken={ownerId ? playerTokenById[ownerId] : undefined}
            houseLevel={houses[tile.id] ?? 0}
            isMortgaged={Boolean(mortgaged[tile.id])}
            isMonopolyComplete={monopolyTileIds.has(tile.id)}
            isFestival={festivalTileId === tile.id}
            districtEffectMode={districtEffectMode}
            isCurrentLanding={currentLandingTileId === tile.id}
            isInPathTrail={pathTrailSet.has(tile.id)}
            isDangerZone={dangerZoneTileIds.has(tile.id)}
            activeRentImpact={rentImpact && rentImpact.tileId === tile.id ? rentImpact : null}
            tileFireworks={fireworksByTile[tile.id] ?? EMPTY_FIREWORKS}
            showBuyFirstBadge={Boolean(tile.isCountryHub && countryBuyFirst)}
            hiddenTrapKind={visibleTrapByTile[tile.id] ?? null}
            rentPhase={rentPhase}
            isSelected={selectedTileId === tile.id}
            isSearchMatch={searchMatchSet.has(tile.id)}
            onSelect={setSelectedTileId}
            onHoverChange={setHoveredTileId}
          />
        )
      })}
    </group>
  )
})
