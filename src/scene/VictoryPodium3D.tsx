import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { computeMatchTitles, getPlayerTitleMeta } from '../engine'
import type { Player } from '../engine'
import { useGameStore } from '../store/gameStore'
import { TokenModel } from './Token3D'

const CONFETTI_GEO = new THREE.BoxGeometry(0.11, 0.018, 0.065)
const CONFETTI_MAT = new THREE.MeshBasicMaterial({
  color: '#ffffff',
  toneMapped: false,
})

const FIREWORK_GEO = new THREE.OctahedronGeometry(0.065, 0)
const FIREWORK_MAT = new THREE.MeshBasicMaterial({
  color: '#ffffff',
  transparent: true,
  opacity: 0.92,
  toneMapped: false,
})

const CONFETTI_COLORS = [
  '#facc15',
  '#f43f5e',
  '#38bdf8',
  '#34d399',
  '#c084fc',
  '#fb923c',
  '#fef08a',
]

function createTrophyCupGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.19, 0.0),
    new THREE.Vector2(0.18, 0.045),
    new THREE.Vector2(0.11, 0.075),
    new THREE.Vector2(0.065, 0.13),
    new THREE.Vector2(0.055, 0.24),
    new THREE.Vector2(0.095, 0.285),
    new THREE.Vector2(0.07, 0.32),
    new THREE.Vector2(0.14, 0.37),
    new THREE.Vector2(0.24, 0.48),
    new THREE.Vector2(0.28, 0.64),
    new THREE.Vector2(0.31, 0.74),
    new THREE.Vector2(0.27, 0.74),
    new THREE.Vector2(0.24, 0.62),
    new THREE.Vector2(0.19, 0.49),
    new THREE.Vector2(0.0, 0.42),
  ]
  const geo = new THREE.LatheGeometry(pts, 32)
  geo.computeVertexNormals()
  return geo
}

const TROPHY_CUP_GEO = createTrophyCupGeometry()

function createRankPlaqueTexture(rank: 1 | 2 | 3): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 256, 256)

  const palettes = {
    1: { bg1: '#fef08a', bg2: '#d97706', rim: '#fffbeb', text: '#451a03' },
    2: { bg1: '#f8fafc', bg2: '#64748b', rim: '#ffffff', text: '#0f172a' },
    3: { bg1: '#fed7aa', bg2: '#9a3412', rim: '#ffedd5', text: '#431407' },
  }[rank]

  const grad = ctx.createLinearGradient(0, 20, 0, 236)
  grad.addColorStop(0, palettes.bg1)
  grad.addColorStop(1, palettes.bg2)

  ctx.beginPath()
  ctx.arc(128, 128, 108, 0, Math.PI * 2)
  ctx.fillStyle = grad
  ctx.fill()
  ctx.lineWidth = 12
  ctx.strokeStyle = palettes.rim
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(128, 128, 88, 0, Math.PI * 2)
  ctx.lineWidth = 3
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'
  ctx.stroke()

  ctx.fillStyle = palettes.text
  ctx.font = '900 116px "Fredoka", "Segoe UI", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(`${rank}`, 128, 134)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function createTrophyNameplateTexture(
  championName: string,
  titleText: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 240
  const ctx = canvas.getContext('2d')!

  // Brushed gold plate background
  const grad = ctx.createLinearGradient(0, 0, 512, 240)
  grad.addColorStop(0, '#fef08a')
  grad.addColorStop(0.5, '#f59e0b')
  grad.addColorStop(1, '#fde047')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 512, 240)

  // Inner engraved dark bronze border
  ctx.strokeStyle = '#78350f'
  ctx.lineWidth = 10
  ctx.strokeRect(12, 12, 488, 216)

  ctx.strokeStyle = 'rgba(255, 251, 235, 0.7)'
  ctx.lineWidth = 3
  ctx.strokeRect(22, 22, 468, 196)

  // Corner rivets
  const rivets = [
    [32, 32],
    [480, 32],
    [32, 208],
    [480, 208],
  ]
  ctx.fillStyle = '#92400e'
  for (const [rx, ry] of rivets) {
    ctx.beginPath()
    ctx.arc(rx, ry, 5, 0, Math.PI * 2)
    ctx.fill()
  }

  // Header
  ctx.fillStyle = '#78350f'
  ctx.font = '800 26px "Segoe UI", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('★ JUARA 1 ★', 256, 56)

  // Champion Name (auto-fit)
  const cleanName = championName.toUpperCase().slice(0, 20)
  ctx.fillStyle = '#291003'
  let nameSize = 54
  ctx.font = `900 ${nameSize}px "Fredoka", "Segoe UI", sans-serif`
  while (ctx.measureText(cleanName).width > 430 && nameSize > 26) {
    nameSize -= 2
    ctx.font = `900 ${nameSize}px "Fredoka", "Segoe UI", sans-serif`
  }
  ctx.fillText(cleanName, 256, 122)

  // Engraved Title
  const cleanTitle = titleText.slice(0, 28)
  let titleSize = 30
  ctx.fillStyle = '#5c2408'
  ctx.font = `800 ${titleSize}px "Segoe UI", sans-serif`
  while (ctx.measureText(cleanTitle).width > 430 && titleSize > 18) {
    titleSize -= 2
    ctx.font = `800 ${titleSize}px "Segoe UI", sans-serif`
  }
  ctx.fillText(cleanTitle, 256, 182)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

function ChampionTrophy3D({
  position,
  championName,
  titleText,
}: {
  position: [number, number, number]
  championName: string
  titleText: string
}) {
  const cupGroupRef = useRef<THREE.Group>(null)
  const plateTex = useMemo(
    () => createTrophyNameplateTexture(championName, titleText),
    [championName, titleText],
  )

  useEffect(() => {
    return () => {
      plateTex.dispose()
    }
  }, [plateTex])

  useFrame(({ clock }) => {
    const g = cupGroupRef.current
    if (!g) return
    g.rotation.y = Math.sin(clock.elapsedTime * 1.1) * 0.18
  })

  return (
    <group position={position}>
      {/* Stepped dark mahogany wooden base */}
      <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.78, 0.1, 0.52]} />
        <meshStandardMaterial color="#3b1d0f" roughness={0.42} metalness={0.18} />
      </mesh>
      <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.68, 0.29, 0.44]} />
        <meshStandardMaterial color="#4a2514" roughness={0.38} metalness={0.2} />
      </mesh>
      {/* Top gold trim on wood base */}
      <mesh position={[0, 0.395, 0]} castShadow>
        <boxGeometry args={[0.71, 0.03, 0.47]} />
        <meshStandardMaterial color="#facc15" metalness={0.85} roughness={0.2} />
      </mesh>

      {/* Engraved Gold Nameplate on Front of Trophy Base */}
      <mesh position={[0, 0.24, 0.224]}>
        <planeGeometry args={[0.62, 0.27]} />
        <meshStandardMaterial
          map={plateTex}
          metalness={0.55}
          roughness={0.28}
        />
      </mesh>

      {/* Gleaming Sculpted Golden Chalice Cup */}
      <group ref={cupGroupRef} position={[0, 0.41, 0]}>
        <mesh geometry={TROPHY_CUP_GEO} castShadow receiveShadow>
          <meshStandardMaterial
            color="#facc15"
            emissive="#b45309"
            emissiveIntensity={0.24}
            metalness={0.88}
            roughness={0.16}
          />
        </mesh>
        {/* Left Handle */}
        <mesh position={[-0.27, 0.56, 0]} rotation={[0, 0, Math.PI * 0.46]} castShadow>
          <torusGeometry args={[0.13, 0.026, 12, 24, Math.PI * 1.2]} />
          <meshStandardMaterial
            color="#fde047"
            emissive="#b45309"
            emissiveIntensity={0.2}
            metalness={0.9}
            roughness={0.15}
          />
        </mesh>
        {/* Right Handle */}
        <mesh position={[0.27, 0.56, 0]} rotation={[0, Math.PI, Math.PI * 0.46]} castShadow>
          <torusGeometry args={[0.13, 0.026, 12, 24, Math.PI * 1.2]} />
          <meshStandardMaterial
            color="#fde047"
            emissive="#b45309"
            emissiveIntensity={0.2}
            metalness={0.9}
            roughness={0.15}
          />
        </mesh>
        {/* Crown Star Topper floating slightly above chalice rim */}
        <mesh position={[0, 0.84, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
          <octahedronGeometry args={[0.085, 0]} />
          <meshStandardMaterial
            color="#fef9c3"
            emissive="#facc15"
            emissiveIntensity={0.65}
            metalness={0.8}
            roughness={0.12}
          />
        </mesh>
      </group>
    </group>
  )
}

function PodiumConfetti3D() {
  const instRef = useRef<THREE.InstancedMesh | null>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const colorsInitializedRef = useRef(false)

  const pieces = useMemo(() => {
    const arr: {
      angle: number
      radius: number
      yOffset: number
      fallSpeed: number
      swayPhase: number
      spinSpeed: number
      color: string
    }[] = []
    for (let i = 0; i < 110; i += 1) {
      arr.push({
        angle: ((i * 137.5) % 360) * (Math.PI / 180),
        radius: 0.6 + ((i * 29) % 100) / 28,
        yOffset: ((i * 17) % 100) / 14,
        fallSpeed: 0.95 + ((i * 11) % 10) * 0.12,
        swayPhase: i * 0.61,
        spinSpeed: 2.2 + ((i * 7) % 8) * 0.55,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      })
    }
    return arr
  }, [])

  useFrame(({ clock }) => {
    const inst = instRef.current
    if (!inst) return
    const t = clock.elapsedTime
    if (!colorsInitializedRef.current) {
      const c = new THREE.Color()
      for (let i = 0; i < pieces.length; i += 1) {
        c.set(pieces[i].color)
        inst.setColorAt(i, c)
      }
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true
      colorsInitializedRef.current = true
    }

    for (let i = 0; i < pieces.length; i += 1) {
      const p = pieces[i]
      const y = 6.8 - ((t * p.fallSpeed + p.yOffset) % 6.6)
      const sway = Math.sin(t * 2.4 + p.swayPhase) * 0.32
      const a = p.angle + t * 0.18
      dummy.position.set(
        Math.cos(a) * p.radius + sway,
        Math.max(0.25, y),
        Math.sin(a) * p.radius + Math.cos(t * 2 + p.swayPhase) * 0.25,
      )
      dummy.rotation.set(t * p.spinSpeed, t * p.spinSpeed * 0.7, p.swayPhase)
      dummy.scale.setScalar(1)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    inst.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh
      ref={instRef}
      args={[CONFETTI_GEO, CONFETTI_MAT, pieces.length]}
      frustumCulled={false}
      dispose={null}
    />
  )
}

function PodiumFireworks3D() {
  const instRef = useRef<THREE.InstancedMesh | null>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const colorsInitializedRef = useRef(false)

  const bursts = useMemo(
    () => [
      { cx: -2.2, cy: 4.1, cz: -1.4, period: 2.3, delay: 0, color: '#fde047' },
      { cx: 2.3, cy: 4.4, cz: -1.1, period: 2.5, delay: 0.85, color: '#f472b6' },
      { cx: 0.0, cy: 4.8, cz: -1.9, period: 2.7, delay: 1.6, color: '#38bdf8' },
    ],
    [],
  )

  const sparksPerBurst = 18
  const totalSparks = bursts.length * sparksPerBurst

  const dirs = useMemo(() => {
    const out: THREE.Vector3[] = []
    for (let i = 0; i < sparksPerBurst; i += 1) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / sparksPerBurst)
      const theta = Math.PI * (1 + Math.sqrt(5)) * i
      out.push(
        new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta),
          Math.cos(phi),
          Math.sin(phi) * Math.sin(theta),
        ),
      )
    }
    return out
  }, [])

  useFrame(({ clock }) => {
    const inst = instRef.current
    if (!inst) return
    const t = clock.elapsedTime

    if (!colorsInitializedRef.current) {
      const c = new THREE.Color()
      for (let b = 0; b < bursts.length; b += 1) {
        c.set(bursts[b].color)
        for (let s = 0; s < sparksPerBurst; s += 1) {
          inst.setColorAt(b * sparksPerBurst + s, c)
        }
      }
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true
      colorsInitializedRef.current = true
    }

    for (let b = 0; b < bursts.length; b += 1) {
      const burst = bursts[b]
      const cycle = ((t + burst.delay) % burst.period) / burst.period
      const expand = Math.pow(cycle, 0.55) * 1.45
      const gravityDrop = cycle * cycle * 0.95
      const sparkScale = cycle < 0.15 ? cycle / 0.15 : Math.max(0, 1 - (cycle - 0.15) / 0.85)

      for (let s = 0; s < sparksPerBurst; s += 1) {
        const d = dirs[s]
        dummy.position.set(
          burst.cx + d.x * expand,
          burst.cy + d.y * expand - gravityDrop,
          burst.cz + d.z * expand,
        )
        dummy.rotation.set(t * 4 + s, t * 3 + b, 0)
        dummy.scale.setScalar(sparkScale * 1.15)
        dummy.updateMatrix()
        inst.setMatrixAt(b * sparksPerBurst + s, dummy.matrix)
      }
    }
    inst.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh
      ref={instRef}
      args={[FIREWORK_GEO, FIREWORK_MAT, totalSparks]}
      frustumCulled={false}
      dispose={null}
    />
  )
}

function PodiumCharacter({
  player,
  position,
  isChampion,
  titleBadge,
}: {
  player: Player
  position: [number, number, number]
  isChampion: boolean
  titleBadge: { emoji: string; label: string } | null
}) {
  const charRef = useRef<THREE.Group>(null)

  useFrame(({ clock }) => {
    const g = charRef.current
    if (!g) return
    const t = clock.elapsedTime
    if (isChampion) {
      const jump = Math.abs(Math.sin(t * 4.4)) * 0.2
      g.position.set(position[0], position[1] + jump, position[2])
      g.rotation.y = Math.sin(t * 1.8) * 0.42
    } else {
      const bob = Math.sin(t * 2.6 + position[0]) * 0.04
      g.position.set(position[0], position[1] + bob, position[2])
      g.rotation.y = position[0] < 0 ? 0.22 : -0.22
    }
  })

  return (
    <group ref={charRef} position={position} scale={isChampion ? 1.2 : 1.02}>
      <TokenModel shape={player.token} color={player.color} />
      {isChampion && (
        <Html
          position={[0, 1.15, 0]}
          center
          zIndexRange={[18, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div className="flex flex-col items-center whitespace-nowrap select-none">
            <div className="rounded-full border-2 border-amber-200 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 px-3 py-0.5 font-display text-xs font-black text-slate-950 shadow-[0_4px_16px_rgba(251,191,36,0.65)]">
              👑 {player.name}
            </div>
            {titleBadge && (
              <div className="mt-1 rounded-full border border-white/30 bg-slate-950/90 px-2.5 py-0.5 text-[10px] font-black text-amber-200 shadow-lg">
                {titleBadge.emoji} {titleBadge.label}
              </div>
            )}
          </div>
        </Html>
      )}
    </group>
  )
}

export function VictoryPodium3D() {
  const game = useGameStore((s) => s.game)
  const graphicsQuality = useGameStore((s) => s.graphicsQuality)
  const rootRef = useRef<THREE.Group>(null)
  const riseProgressRef = useRef(0)

  const isGameOver = game.phase === 'game_over' && Boolean(game.winnerId)

  const rankTextures = useMemo(() => {
    if (!isGameOver) return null
    return {
      1: createRankPlaqueTexture(1),
      2: createRankPlaqueTexture(2),
      3: createRankPlaqueTexture(3),
    }
  }, [isGameOver])

  useEffect(() => {
    return () => {
      if (!rankTextures) return
      rankTextures[1].dispose()
      rankTextures[2].dispose()
      rankTextures[3].dispose()
    }
  }, [rankTextures])

  const podiumData = useMemo(() => {
    if (!isGameOver) return null
    const isTeamWin = Boolean(game.config.teamMode && game.winnerTeamId)
    const sorted = [...game.players].sort((a, b) => {
      if (isTeamWin) {
        const aWin = a.teamId === game.winnerTeamId ? 1 : 0
        const bWin = b.teamId === game.winnerTeamId ? 1 : 0
        if (aWin !== bWin) return bWin - aWin
      }
      if (a.id === game.winnerId) return -1
      if (b.id === game.winnerId) return 1
      if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1
      return b.cash - a.cash
    })

    const champions = isTeamWin
      ? sorted.filter((p) => p.teamId === game.winnerTeamId).slice(0, 2)
      : sorted.slice(0, 1)
    const championIds = new Set(champions.map((c) => c.id))
    const runnerUps = sorted.filter((p) => !championIds.has(p.id))
    const second = runnerUps[0] ?? null
    const third = runnerUps[1] ?? null
    const awards = computeMatchTitles(game)

    return { champions, second, third, awards }
  }, [isGameOver, game])

  useFrame((_, delta) => {
    const root = rootRef.current
    if (!root) return
    if (!isGameOver) {
      riseProgressRef.current = 0
      return
    }
    riseProgressRef.current = Math.min(1, riseProgressRef.current + delta * 1.45)
    const p = riseProgressRef.current
    const eased = 1 - Math.pow(1 - p, 3)
    root.scale.set(1, Math.max(0.01, eased), 1)
    root.position.y = 0.22 + (1 - eased) * -0.35
  })

  if (!isGameOver || !podiumData || !rankTextures) return null

  const { champions, second, third, awards } = podiumData
  const firstHeight = 1.48
  const firstWidth = champions.length > 1 ? 2.25 : 1.88
  const secondHeight = 1.0
  const thirdHeight = 0.68

  const primaryChamp = champions[0]
  const primaryAward = primaryChamp ? awards[primaryChamp.id] : undefined
  const primaryTitleMeta = getPlayerTitleMeta(primaryAward?.titleId ?? primaryChamp?.careerTitle)
  const trophyName =
    champions.length > 1
      ? champions.map((c) => c.name).join(' & ')
      : (primaryChamp?.name ?? 'JUARA')
  const trophyTitle = primaryTitleMeta
    ? `${primaryTitleMeta.emoji} ${primaryTitleMeta.label}`
    : '👑 Taipan PolyVille'

  return (
    <group ref={rootRef} position={[0, 0.22, 0]}>
      {/* Circular royal carpet base */}
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <cylinderGeometry args={[3.35, 3.55, 0.08, 40]} />
        <meshStandardMaterial color="#7f1d1d" roughness={0.65} metalness={0.15} />
      </mesh>
      <mesh position={[0, 0.085, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.16, 3.36, 40]} />
        <meshStandardMaterial
          color="#fbbf24"
          emissive="#f59e0b"
          emissiveIntensity={0.45}
          metalness={0.75}
          roughness={0.25}
        />
      </mesh>

      {/* #1 Center Gold Tier */}
      <group position={[0, firstHeight / 2 + 0.08, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[firstWidth, firstHeight, 1.56]} />
          <meshStandardMaterial color="#b45309" metalness={0.55} roughness={0.3} />
        </mesh>
        {/* Gold top cap */}
        <mesh position={[0, firstHeight / 2 + 0.04, 0]} castShadow receiveShadow>
          <boxGeometry args={[firstWidth + 0.14, 0.09, 1.7]} />
          <meshStandardMaterial
            color="#fde047"
            emissive="#f59e0b"
            emissiveIntensity={0.28}
            metalness={0.78}
            roughness={0.2}
          />
        </mesh>
        {/* Crisp Vertical #1 Medal Plaque */}
        <mesh position={[0, 0.06, 0.79]}>
          <planeGeometry args={[0.72, 0.72]} />
          <meshBasicMaterial map={rankTextures[1]} transparent />
        </mesh>
      </group>

      {/* #2 Left Silver Tier */}
      {second && (
        <group position={[-1.82, secondHeight / 2 + 0.08, 0.12]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[1.32, secondHeight, 1.32]} />
            <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.32} />
          </mesh>
          <mesh position={[0, secondHeight / 2 + 0.04, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.44, 0.08, 1.44]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.75} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.02, 0.67]}>
            <planeGeometry args={[0.56, 0.56]} />
            <meshBasicMaterial map={rankTextures[2]} transparent />
          </mesh>
        </group>
      )}

      {/* #3 Right Bronze Tier */}
      {third && (
        <group position={[1.82, thirdHeight / 2 + 0.08, 0.18]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[1.26, thirdHeight, 1.26]} />
            <meshStandardMaterial color="#7c2d12" metalness={0.52} roughness={0.36} />
          </mesh>
          <mesh position={[0, thirdHeight / 2 + 0.04, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.38, 0.08, 1.38]} />
            <meshStandardMaterial color="#fdba74" metalness={0.65} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0.0, 0.64]}>
            <planeGeometry args={[0.48, 0.48]} />
            <meshBasicMaterial map={rankTextures[3]} transparent />
          </mesh>
        </group>
      )}

      {/* Golden Victory Spotlight Cone */}
      <mesh position={[0, 3.6, 0]}>
        <coneGeometry args={[2.2, 6.2, 28, 1, true]} />
        <meshBasicMaterial
          color="#fde047"
          transparent
          opacity={0.09}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Champion(s) on #1 Gold Tier */}
      {champions.map((champ, idx) => {
        const offsetX =
          champions.length > 1 ? (idx === 0 ? -0.62 : 0.62) : -0.36
        const offsetZ = champions.length > 1 ? -0.18 : -0.08
        const award = awards[champ.id]
        const titleMeta = getPlayerTitleMeta(award?.titleId ?? champ.careerTitle)
        return (
          <PodiumCharacter
            key={`podium-1-${champ.id}`}
            player={champ}
            position={[offsetX, firstHeight + 0.17, offsetZ]}
            isChampion
            titleBadge={titleMeta ? { emoji: titleMeta.emoji, label: titleMeta.label } : null}
          />
        )
      })}

      {/* Gleaming 3D Golden Trophy with Engraved Name & Title */}
      <ChampionTrophy3D
        position={
          champions.length > 1
            ? [0, firstHeight + 0.16, 0.36]
            : [0.44, firstHeight + 0.16, 0.2]
        }
        championName={trophyName}
        titleText={trophyTitle}
      />

      {/* #2 Runner-Up */}
      {second && (
        <PodiumCharacter
          player={second}
          position={[-1.82, secondHeight + 0.16, 0.12]}
          isChampion={false}
          titleBadge={null}
        />
      )}

      {/* #3 Runner-Up */}
      {third && (
        <PodiumCharacter
          player={third}
          position={[1.82, thirdHeight + 0.16, 0.18]}
          isChampion={false}
          titleBadge={null}
        />
      )}

      {/* Confetti & Fireworks (skip heavy particles on low quality) */}
      <PodiumConfetti3D />
      {graphicsQuality !== 'low' && <PodiumFireworks3D />}
    </group>
  )
}
