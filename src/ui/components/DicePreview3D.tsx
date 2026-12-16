import { useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import type * as THREE from 'three'
import { getDiceSkinMeta, type DiceSkinId, type DiceSkinRarity } from '../../engine'
import { DiceCubeVisual3D, DiceSkinAuraFX } from '../../scene/Dice3D'

export const DICE_RARITY_META: Record<
  DiceSkinRarity,
  { label: string; badgeClass: string; borderClass: string }
> = {
  common: {
    label: 'Bawaan',
    badgeClass: 'bg-slate-600/80 text-slate-100 border-slate-400/50',
    borderClass: 'border-slate-400/40',
  },
  rare: {
    label: 'Rare',
    badgeClass: 'bg-sky-600/80 text-sky-100 border-sky-300/60',
    borderClass: 'border-sky-400/50',
  },
  epic: {
    label: 'Epic',
    badgeClass: 'bg-purple-600/80 text-purple-100 border-purple-300/60',
    borderClass: 'border-purple-400/55',
  },
  legendary: {
    label: 'Legendary',
    badgeClass: 'bg-amber-500/90 text-slate-950 border-amber-200/80',
    borderClass: 'border-amber-300/70',
  },
  mythic: {
    label: 'Mythic',
    badgeClass: 'bg-gradient-to-r from-rose-500 via-amber-400 to-fuchsia-500 text-slate-950 border-white/80',
    borderClass: 'border-fuchsia-300/80',
  },
}

function SpinningDieShowcase({ skinId, spinFast }: { skinId: DiceSkinId; spinFast?: boolean }) {
  const groupRef = useRef<THREE.Group>(null)
  useFrame((_, delta) => {
    const g = groupRef.current
    if (!g) return
    const speed = spinFast ? 5.5 : 0.9
    g.rotation.y += delta * speed
    g.rotation.x = Math.sin(performance.now() * 0.0012) * 0.35 + (spinFast ? delta * 2 : 0)
  })
  return (
    <group ref={groupRef}>
      <DiceCubeVisual3D skinId={skinId} size={1.45} castShadow={false} receiveShadow={false} />
    </group>
  )
}

export function DicePreview3D({
  skinId,
  spinFast = false,
  className = 'h-36 w-36',
}: {
  skinId: DiceSkinId
  spinFast?: boolean
  className?: string
}) {
  return (
    <div className={className}>
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 0.3, 3.2], fov: 38 }}
        gl={{ alpha: true, antialias: true }}
      >
        <ambientLight intensity={1.35} />
        <directionalLight position={[3, 4, 4]} intensity={1.6} />
        <directionalLight position={[-3, -2, -2]} intensity={0.6} color="#bae6fd" />
        <SpinningDieShowcase skinId={skinId} spinFast={spinFast} />
        <DiceSkinAuraFX skinId={skinId} origin={[0, -0.15, 0]} scaleFactor={1.95} seedOffset={7} density={1.15} />
      </Canvas>
    </div>
  )
}

export function DiceMiniSwatch({
  skinId,
  className = 'h-8 w-8',
}: {
  skinId?: DiceSkinId
  className?: string
}) {
  const meta = getDiceSkinMeta(skinId)
  if (meta.faceTextureBasePath) {
    const ext = meta.faceTextureExt ?? 'png'
    return (
      <span
        className={`relative inline-flex shrink-0 overflow-hidden rounded-xl border-2 border-white/60 shadow ${className}`}
        title={`${meta.name} (${DICE_RARITY_META[meta.rarity].label})`}
      >
        <img
          src={`${meta.faceTextureBasePath}/face-1.${ext}`}
          alt={meta.name}
          className="h-full w-full object-cover"
        />
      </span>
    )
  }
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-xl border-2 border-white/60 shadow ${className}`}
      style={{ background: meta.previewGradient }}
      title={`${meta.name} (${DICE_RARITY_META[meta.rarity].label})`}
    >
      <span
        className="h-2.5 w-2.5 rounded-full shadow-xs"
        style={{ backgroundColor: meta.pipColorHighlight }}
      />
    </span>
  )
}
