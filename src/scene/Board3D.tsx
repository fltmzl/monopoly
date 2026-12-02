import { useEffect, useMemo, useState } from 'react'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { BOARD_TILES, COLOR_GROUP_HEX } from '../engine'
import type { Tile } from '../engine'
import { useGameStore } from '../store/gameStore'
import { BOARD_INNER_HALF, BOARD_OUTER_HALF, TILE_TRANSFORMS } from './boardLayout'
import {
  getCardDeckTexture,
  getFlagTexture,
  getLabelPillTexture,
  getTileHighlightTexture,
  getVignetteOverlayTexture,
  getWorldMapTexture,
} from './boardTextures'

const GAME_FONT_URL = '/fonts/LilitaOne.ttf'
const ART_PLANE_WIDTH = 0.94
const ART_PLANE_DEPTH = 1.18
const ART_ASPECT = ART_PLANE_WIDTH / ART_PLANE_DEPTH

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
      return '#f97316'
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
        <meshStandardMaterial color="#f97316" roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.08, -0.22]} castShadow>
        <boxGeometry args={[0.04, 0.16, 0.12]} />
        <meshStandardMaterial color="#0ea5e9" roughness={0.35} />
      </mesh>
    </group>
  )
}

interface TileMeshProps {
  tile: Tile
  ownerColor?: string
  isMonopolyComplete?: boolean
  isCurrentLanding?: boolean
  isSelected: boolean
  onSelect: (tileId: number) => void
}

function TileMesh({
  tile,
  ownerColor,
  isMonopolyComplete = false,
  isCurrentLanding = false,
  isSelected,
  onSelect,
}: TileMeshProps) {
  const [hovered, setHovered] = useState(false)
  const transform = TILE_TRANSFORMS[tile.id]
  const surfaceColor = getTileSurfaceColor(tile)
  const stripColor = getOuterStripColor(tile)
  const w = transform.width - 0.04
  const d = transform.depth - 0.04

  const flagTex = useMemo(
    () => (tile.isCountryHub && tile.countryCode ? getFlagTexture(tile.countryCode) : null),
    [tile.isCountryHub, tile.countryCode],
  )
  const vignetteTex = useMemo(() => getVignetteOverlayTexture(), [])
  const labelPillTex = useMemo(() => getLabelPillTexture(), [])
  const landmarkTex = useSafeLandmarkTexture(tile.image, transform.isCorner ? 1 : ART_ASPECT)
  const darkTextOnYellow = tile.group === 'yellow'

  const highlightTex = useMemo(() => {
    if (isSelected) return getTileHighlightTexture('#fde047', 0.16)
    if (hovered) return getTileHighlightTexture('#ffffff', 0.12)
    if (isCurrentLanding) return getTileHighlightTexture('#38bdf8', 0.12)
    if (isMonopolyComplete) return getTileHighlightTexture('#facc15', 0.05)
    return null
  }, [isSelected, hovered, isCurrentLanding, isMonopolyComplete])

  return (
    <group
      position={[transform.x, 0.21, transform.z]}
      rotation={[0, transform.rotationY, 0]}
      onClick={(e) => {
        e.stopPropagation()
        onSelect(tile.id)
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHovered(true)
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        setHovered(false)
        document.body.style.cursor = 'auto'
      }}
    >
      {/* Sleek dark tile slab (stays fixed at y=0 so it never covers artwork) */}
      <mesh receiveShadow castShadow position={[0, 0, 0]}>
        <boxGeometry args={[w, 0.08, d]} />
        <meshStandardMaterial color={surfaceColor} roughness={0.45} metalness={0.1} />
      </mesh>

      {/* Translucent glowing border overlay for hover / select / active landing / monopoly */}
      {highlightTex && (
        <mesh position={[0, 0.082, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w + 0.01, d + 0.01]} />
          <meshBasicMaterial map={highlightTex} transparent depthWrite={false} />
        </mesh>
      )}

      {/* Full-Cover Tile Artwork + Dark Vignette Overlay (all 40 tiles!) */}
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

      {/* Vibrant outer edge color strip (holds price) */}
      {stripColor && !transform.isCorner && (
        <mesh castShadow position={[0, 0.052, d / 2 - 0.19]}>
          <boxGeometry args={[w - 0.02, 0.036, 0.36]} />
          <meshStandardMaterial color={stripColor} roughness={0.32} metalness={0.05} />
        </mesh>
      )}

      {/* Country Flag positioned ABOVE the country complex (outside the card on courtyard edge) */}
      {flagTex && !transform.isCorner && (
        <group position={[0, 0.06, -d / 2 - 0.25]}>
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

      {/* "NEGARA" pill tag centered near top edge inside Country Hub cards */}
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

      {/* Owner territory marker & flag */}
      {ownerColor && (
        <group position={[0, 0.056, -d / 2 + 0.06]}>
          <mesh>
            <boxGeometry args={[w - 0.08, 0.03, 0.08]} />
            <meshStandardMaterial
              color={ownerColor}
              emissive={ownerColor}
              emissiveIntensity={0.35}
            />
          </mesh>
          <mesh position={[w * 0.36, 0.16, 0.12]} castShadow>
            <cylinderGeometry args={[0.025, 0.025, 0.32, 8]} />
            <meshStandardMaterial color="#f8fafc" metalness={0.5} roughness={0.25} />
          </mesh>
          <mesh position={[w * 0.36 + 0.09, 0.27, 0.12]} castShadow>
            <boxGeometry args={[0.18, 0.12, 0.03]} />
            <meshStandardMaterial
              color={ownerColor}
              emissive={ownerColor}
              emissiveIntensity={0.3}
            />
          </mesh>
          {isMonopolyComplete && (
            <mesh position={[w * 0.36, 0.38, 0.12]} castShadow>
              <octahedronGeometry args={[0.07, 0]} />
              <meshStandardMaterial
                color="#fde047"
                emissive="#facc15"
                emissiveIntensity={0.7}
                metalness={0.4}
                roughness={0.2}
              />
            </mesh>
          )}
        </group>
      )}

      {/* Dark rounded pill backdrop behind city/country/corner name */}
      <mesh
        position={[0, 0.054, transform.isCorner ? 0.44 : 0.22]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <planeGeometry args={[transform.isCorner ? 1.24 : w - 0.08, transform.isCorner ? 0.32 : 0.25]} />
        <meshBasicMaterial map={labelPillTex} transparent />
      </mesh>

      {/* Tile name in playful Lilita One game font with bold dark outline */}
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

      {/* Price inside the outer vibrant color block */}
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
  )
}

export function Board3D() {
  const owners = useGameStore((s) => s.game.owners)
  const players = useGameStore((s) => s.game.players)
  const currentPlayerIndex = useGameStore((s) => s.game.currentPlayerIndex)
  const visualPositions = useGameStore((s) => s.visualPositions)
  const selectedTileId = useGameStore((s) => s.selectedTileId)
  const setSelectedTileId = useGameStore((s) => s.setSelectedTileId)

  const worldMapTex = useMemo(() => getWorldMapTexture(), [])
  const undianTex = useMemo(() => getCardDeckTexture('undian'), [])
  const pasporTex = useMemo(() => getCardDeckTexture('paspor'), [])

  const playerColorById: Record<string, string> = {}
  for (const p of players) {
    playerColorById[p.id] = p.color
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

  const currentPlayer = players[currentPlayerIndex]
  const currentLandingTileId = currentPlayer
    ? (visualPositions[currentPlayer.id] ?? currentPlayer.position)
    : null

  return (
    <group>
      {/* Tabletop studio base */}
      <mesh position={[0, -0.25, 0]} receiveShadow>
        <cylinderGeometry args={[14.5, 15.5, 0.4, 48]} />
        <meshStandardMaterial color="#0b1829" roughness={0.85} />
      </mesh>

      {/* Warm natural oak wooden outer frame */}
      <mesh position={[0, 0.04, 0]} receiveShadow castShadow>
        <boxGeometry args={[BOARD_OUTER_HALF * 2 + 0.65, 0.36, BOARD_OUTER_HALF * 2 + 0.65]} />
        <meshStandardMaterial color="#d4a373" roughness={0.55} metalness={0.05} />
      </mesh>

      {/* Dark midnight board tray */}
      <mesh position={[0, 0.14, 0]} receiveShadow>
        <boxGeometry args={[BOARD_OUTER_HALF * 2 + 0.08, 0.16, BOARD_OUTER_HALF * 2 + 0.08]} />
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

      {/* Kartu Undian Deck */}
      <group position={[-2.15, 0.32, -2.15]} rotation={[0, Math.PI / 4, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[2.1, 0.14, 1.38]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.072, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.08, 1.36]} />
          <meshBasicMaterial map={undianTex} />
        </mesh>
      </group>

      {/* Paspor Traveling Deck */}
      <group position={[2.15, 0.32, 2.15]} rotation={[0, Math.PI / 4, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[2.1, 0.14, 1.38]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.072, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.08, 1.36]} />
          <meshBasicMaterial map={pasporTex} />
        </mesh>
      </group>

      {/* 40 Board Tiles */}
      {BOARD_TILES.map((tile) => {
        const ownerId = owners[tile.id]
        return (
          <TileMesh
            key={tile.id}
            tile={tile}
            ownerColor={ownerId ? playerColorById[ownerId] : undefined}
            isMonopolyComplete={monopolyTileIds.has(tile.id)}
            isCurrentLanding={currentLandingTileId === tile.id}
            isSelected={selectedTileId === tile.id}
            onSelect={setSelectedTileId}
          />
        )
      })}
    </group>
  )
}
