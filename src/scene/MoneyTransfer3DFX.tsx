import { memo, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { getBoardSize, type CashEndpoint, type Player } from '../engine'
import { useGameStore, type MoneyTransferFX } from '../store/gameStore'
import {
  POT_WORLD_POS,
  getBankVaultWorldPos,
  getTileTransforms,
  getTokenWorldTarget,
} from './boardLayout'
import { getDollarBillTexture } from './boardTextures'

function seededUnit(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

interface BillFlightSpec {
  delay: number
  duration: number
  burstDx: number
  burstDy: number
  burstDz: number
  peakY: number
  sideCurve: number
  wobbleAmp: number
  phase: number
  phase2: number
  flutterFreq: number
  spinX: number
  spinY: number
  spinZ: number
  scaleBase: number
  denom: 20 | 50 | 100 | 500
}

type AmountTier = 'tiny' | 'light' | 'medium' | 'hotel'

interface TierVisualConfig {
  scatterMin: number
  scatterSpan: number
  burstHMin: number
  burstHSpan: number
  peakMin: number
  peakSpan: number
  sideSpread: number
  wobbleBase: number
  staggerStep: number
  durMin: number
  durSpan: number
  scaleBase: number
  sendDur: number
  sendMaxScale: number
  sendOpacity: number
  recvStart: number
  recvDur: number
  recvBaseScale: number
  recvOpacity: number
}

const TIER_CONFIG: Record<AmountTier, TierVisualConfig> = {
  tiny: {
    scatterMin: 0.14,
    scatterSpan: 0.12,
    burstHMin: 0.28,
    burstHSpan: 0.18,
    peakMin: 0.85,
    peakSpan: 0.32,
    sideSpread: 0.65,
    wobbleBase: 0.18,
    staggerStep: 0.12,
    durMin: 1.7,
    durSpan: 0.5,
    scaleBase: 0.8,
    sendDur: 0.75,
    sendMaxScale: 0.85,
    sendOpacity: 0.48,
    recvStart: 1.35,
    recvDur: 1.8,
    recvBaseScale: 0.55,
    recvOpacity: 0.55,
  },
  light: {
    scatterMin: 0.22,
    scatterSpan: 0.24,
    burstHMin: 0.48,
    burstHSpan: 0.32,
    peakMin: 1.25,
    peakSpan: 0.55,
    sideSpread: 1.15,
    wobbleBase: 0.28,
    staggerStep: 0.08,
    durMin: 2.05,
    durSpan: 0.7,
    scaleBase: 0.94,
    sendDur: 1.1,
    sendMaxScale: 1.2,
    sendOpacity: 0.75,
    recvStart: 1.7,
    recvDur: 2.0,
    recvBaseScale: 0.8,
    recvOpacity: 0.8,
  },
  medium: {
    scatterMin: 0.45,
    scatterSpan: 0.55,
    burstHMin: 0.85,
    burstHSpan: 0.7,
    peakMin: 1.85,
    peakSpan: 0.95,
    sideSpread: 2.45,
    wobbleBase: 0.45,
    staggerStep: 0.055,
    durMin: 2.9,
    durSpan: 0.95,
    scaleBase: 1.08,
    sendDur: 1.8,
    sendMaxScale: 1.65,
    sendOpacity: 0.82,
    recvStart: 2.2,
    recvDur: 3.6,
    recvBaseScale: 1.0,
    recvOpacity: 0.88,
  },
  hotel: {
    scatterMin: 0.6,
    scatterSpan: 0.95,
    burstHMin: 1.05,
    burstHSpan: 1.05,
    peakMin: 2.45,
    peakSpan: 1.35,
    sideSpread: 3.2,
    wobbleBase: 0.58,
    staggerStep: 0.045,
    durMin: 3.4,
    durSpan: 1.25,
    scaleBase: 1.2,
    sendDur: 2.6,
    sendMaxScale: 2.25,
    sendOpacity: 0.88,
    recvStart: 2.4,
    recvDur: 5.4,
    recvBaseScale: 1.35,
    recvOpacity: 0.92,
  },
}

function buildAmountDenominations(amount: number): {
  denoms: Array<20 | 50 | 100 | 500>
  tier: AmountTier
} {
  if (amount <= 40) {
    const count = Math.max(2, Math.min(4, Math.ceil(amount / 12)))
    return {
      denoms: Array.from({ length: count }, () => 20 as const),
      tier: 'tiny',
    }
  }

  if (amount < 150) {
    const count = Math.round(6 + ((amount - 40) / 110) * 5) // 6..11
    const pool: Array<20 | 50 | 100 | 500> = [20, 50, 20, 100, 50]
    return {
      denoms: Array.from({ length: count }, (_, i) => pool[i % pool.length]),
      tier: 'light',
    }
  }

  if (amount < 400) {
    const count = Math.round(26 + ((amount - 150) / 250) * 12) // 26..38 bills
    const pool: Array<20 | 50 | 100 | 500> =
      amount >= 250 ? [100, 50, 500, 100, 50] : [100, 50, 100, 20, 50]
    return {
      denoms: Array.from({ length: count }, (_, i) => pool[i % pool.length]),
      tier: 'medium',
    }
  }

  // Hotel / massive rent: dense prolonged blizzard of $100 and $500 bills (52..76 bills)
  const count = Math.min(76, Math.round(52 + ((amount - 400) / 800) * 24))
  const pool: Array<20 | 50 | 100 | 500> =
    amount >= 750 ? [500, 500, 100, 500, 100] : [500, 100, 500, 100, 50]
  return {
    denoms: Array.from({ length: count }, (_, i) => pool[i % pool.length]),
    tier: 'hotel',
  }
}

interface ResolvedWorldPoint {
  x: number
  y: number
  z: number
  ringY: number
  ringColor: string
}

function resolveEndpointWorld(
  endpoint: CashEndpoint,
  players: Player[],
  visualPositions: Record<string, number>,
  isSender: boolean,
  boardSize: number,
): ResolvedWorldPoint {
  if (endpoint.kind === 'player') {
    const idx = Math.max(
      0,
      players.findIndex((p) => p.id === endpoint.playerId),
    )
    const player = players[idx]
    const tileId = player ? (visualPositions[player.id] ?? player.position) : 0
    const [wx, wz] = getTokenWorldTarget(tileId, idx, boardSize)
    return {
      x: wx,
      y: 0.48,
      z: wz,
      ringY: 0.29,
      ringColor: isSender ? '#fb7185' : (player?.color ?? '#22c55e'),
    }
  }
  if (endpoint.kind === 'pot') {
    return {
      x: POT_WORLD_POS[0],
      y: POT_WORLD_POS[1] + 0.26,
      z: POT_WORLD_POS[2],
      ringY: POT_WORLD_POS[1] + 0.035,
      ringColor: '#f59e0b',
    }
  }
  if (endpoint.kind === 'start') {
    const goTile = getTileTransforms(boardSize)[0]
    return {
      x: goTile.x,
      y: 0.42,
      z: goTile.z,
      ringY: 0.29,
      ringColor: '#22c55e',
    }
  }
  const vaultPos = getBankVaultWorldPos(boardSize)
  return {
    x: vaultPos[0],
    y: vaultPos[1] + 0.85,
    z: vaultPos[2],
    ringY: vaultPos[1] + 0.04,
    ringColor: '#facc15',
  }
}

function SingleMoneyTransfer3D({ transfer }: { transfer: MoneyTransferFX }) {
  const elapsedRef = useRef(0)
  const billRefs = useRef<(THREE.Mesh | null)[]>([])
  const sendRingRef = useRef<THREE.Mesh>(null)
  const receiveRingRef = useRef<THREE.Mesh>(null)

  useEffect(() => {
    elapsedRef.current = 0
  }, [transfer.id])

  // Gently arched paper banknote geometry so fluttering bills look organic rather than flat planks
  const billGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(0.4, 0.21, 8, 2)
    geo.rotateX(-Math.PI / 2)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i += 1) {
      const px = pos.getX(i)
      const pz = pos.getZ(i)
      const arch =
        Math.sin((px / 0.2) * Math.PI * 0.5) * 0.022 +
        Math.cos((pz / 0.105) * Math.PI * 0.5) * 0.01
      pos.setY(i, arch)
    }
    geo.computeVertexNormals()
    return geo
  }, [])

  const { fromPoint, toPoint, tier, bills } = useMemo(() => {
    const state = useGameStore.getState()
    const boardSize = getBoardSize(state.game.config)
    const fromPt = resolveEndpointWorld(
      transfer.from,
      state.game.players,
      state.visualPositions,
      true,
      boardSize,
    )
    const toPt = resolveEndpointWorld(
      transfer.to,
      state.game.players,
      state.visualPositions,
      false,
      boardSize,
    )

    const { denoms, tier: amountTier } = buildAmountDenominations(transfer.amount)
    const cfg = TIER_CONFIG[amountTier]
    const billCount = denoms.length

    const builtBills: BillFlightSpec[] = denoms.map((denom, idx) => {
      const seed = transfer.id * 53 + idx * 17
      const ang = (idx / billCount) * Math.PI * 2 + seededUnit(seed) * 0.7
      const scatterR = cfg.scatterMin + seededUnit(seed + 1) * cfg.scatterSpan
      return {
        delay: idx * cfg.staggerStep,
        duration: cfg.durMin + seededUnit(seed + 2) * cfg.durSpan,
        burstDx: Math.cos(ang) * scatterR,
        burstDy: cfg.burstHMin + seededUnit(seed + 3) * cfg.burstHSpan,
        burstDz: Math.sin(ang) * scatterR,
        peakY: cfg.peakMin + seededUnit(seed + 4) * cfg.peakSpan,
        sideCurve: (seededUnit(seed + 5) - 0.5) * cfg.sideSpread,
        wobbleAmp: cfg.wobbleBase + seededUnit(seed + 10) * 0.38,
        phase: seededUnit(seed + 11) * Math.PI * 2,
        phase2: seededUnit(seed + 12) * Math.PI * 2,
        flutterFreq: 6.2 + seededUnit(seed + 6) * 5.0,
        spinX: (seededUnit(seed + 7) - 0.5) * 5.5,
        spinY: (seededUnit(seed + 8) >= 0.5 ? 1 : -1) * (3.2 + seededUnit(seed + 13) * 4.5),
        spinZ: (seededUnit(seed + 9) - 0.5) * 5.2,
        scaleBase: cfg.scaleBase,
        denom,
      }
    })

    return {
      fromPoint: fromPt,
      toPoint: toPt,
      tier: amountTier,
      bills: builtBills,
    }
  }, [transfer.id, transfer.from, transfer.to, transfer.amount])

  const dxWorld = toPoint.x - fromPoint.x
  const dzWorld = toPoint.z - fromPoint.z
  const distWorld = Math.hypot(dxWorld, dzWorld)
  const dirX = distWorld > 0.01 ? dxWorld / distWorld : 1
  const dirZ = distWorld > 0.01 ? dzWorld / distWorld : 0
  const perpX = -dirZ
  const perpZ = dirX

  const billTextures = useMemo(
    () => ({
      20: getDollarBillTexture(20),
      50: getDollarBillTexture(50),
      100: getDollarBillTexture(100),
      500: getDollarBillTexture(500),
    }),
    [],
  )

  useFrame((_, delta) => {
    elapsedRef.current += Math.min(delta, 0.1)
    const t = elapsedRef.current
    const cfg = TIER_CONFIG[tier]

    // Pulse ring at origin endpoint
    const sendRing = sendRingRef.current
    if (sendRing) {
      if (t < cfg.sendDur) {
        sendRing.visible = true
        const sp = t / cfg.sendDur
        sendRing.scale.setScalar(0.35 + sp * cfg.sendMaxScale)
        const mat = sendRing.material as THREE.MeshBasicMaterial
        mat.opacity = Math.max(0, (1 - sp) * cfg.sendOpacity)
      } else {
        sendRing.visible = false
      }
    }

    // Pulse ring at destination endpoint
    const receiveRing = receiveRingRef.current
    if (receiveRing) {
      const recvT = t - cfg.recvStart
      if (recvT >= 0 && recvT < cfg.recvDur) {
        receiveRing.visible = true
        const rp = recvT / cfg.recvDur
        const ringScale = cfg.recvBaseScale + Math.sin(rp * Math.PI) * 0.9
        receiveRing.scale.setScalar(ringScale + Math.sin(t * 7) * 0.08)
        const mat = receiveRing.material as THREE.MeshBasicMaterial
        mat.opacity = Math.sin(rp * Math.PI) * cfg.recvOpacity
      } else {
        receiveRing.visible = false
      }
    }

    // Animate each Monopoly bill: scatter up from origin -> swirl, wobble & flutter slowly -> settle onto destination
    for (let i = 0; i < bills.length; i += 1) {
      const mesh = billRefs.current[i]
      const b = bills[i]
      if (!mesh) continue

      const localT = t - b.delay
      if (localT < 0 || localT >= b.duration) {
        mesh.visible = false
        continue
      }

      mesh.visible = true
      const u = localT / b.duration

      let x = fromPoint.x
      let y = fromPoint.y
      let z = fromPoint.z

      if (u < 0.24) {
        const bp = 1 - Math.pow(1 - u / 0.24, 2.2)
        const swirlAng = bp * 1.4
        const bx = b.burstDx * Math.cos(swirlAng) - b.burstDz * Math.sin(swirlAng)
        const bz = b.burstDx * Math.sin(swirlAng) + b.burstDz * Math.cos(swirlAng)
        x = fromPoint.x + bx * bp
        y = fromPoint.y + b.burstDy * bp
        z = fromPoint.z + bz * bp
      } else {
        const fp = (u - 0.24) / 0.76
        const ease = fp < 0.5 ? 2 * fp * fp : 1 - Math.pow(-2 * fp + 2, 2) / 2
        const env = Math.sin(fp * Math.PI)

        const sx = fromPoint.x + (b.burstDx * Math.cos(1.4) - b.burstDz * Math.sin(1.4))
        const sy = fromPoint.y + b.burstDy
        const sz = fromPoint.z + (b.burstDx * Math.sin(1.4) + b.burstDz * Math.cos(1.4))

        const arcLift = env * b.peakY + Math.sin(fp * Math.PI * 3.8 + b.phase) * 0.28 * env
        const driftPerp = env * (b.sideCurve + Math.sin(fp * Math.PI * 3.2 + b.phase) * b.wobbleAmp)
        const surgeAlong = Math.sin(fp * Math.PI * 2.4 + b.phase2) * 0.36 * env

        x = THREE.MathUtils.lerp(sx, toPoint.x, ease) + perpX * driftPerp + dirX * surgeAlong
        y = THREE.MathUtils.lerp(sy, toPoint.y, ease) + arcLift
        z = THREE.MathUtils.lerp(sz, toPoint.z, ease) + perpZ * driftPerp + dirZ * surgeAlong
      }

      mesh.position.set(x, y, z)

      const rockPitch = Math.sin(localT * b.flutterFreq + b.phase) * 0.92
      const rockRoll = Math.cos(localT * (b.flutterFreq * 0.82) + b.phase2) * 0.85
      mesh.rotation.set(
        localT * b.spinX * 0.45 + rockPitch,
        localT * b.spinY + Math.sin(localT * 3.2 + b.phase) * 1.1,
        localT * b.spinZ * 0.4 + rockRoll,
      )

      const scalePop = u < 0.08 ? u / 0.08 : u > 0.88 ? Math.max(0.01, (1 - u) / 0.12) : 1
      mesh.scale.setScalar(scalePop * b.scaleBase)
    }
  })

  return (
    <group>
      {/* Burst halo ring under source */}
      <mesh
        ref={sendRingRef}
        position={[fromPoint.x, fromPoint.ringY, fromPoint.z]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <ringGeometry args={[0.24, 0.34, 24]} />
        <meshBasicMaterial
          color={fromPoint.ringColor}
          transparent
          opacity={0.75}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Collect halo ring under destination */}
      <mesh
        ref={receiveRingRef}
        position={[toPoint.x, toPoint.ringY, toPoint.z]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <ringGeometry args={[0.25, 0.38, 24]} />
        <meshBasicMaterial
          color={toPoint.ringColor}
          transparent
          opacity={0.85}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Curved fluttering double-sided Monopoly dollar bills */}
      {bills.map((bill, idx) => (
        <mesh
          key={`bill-${transfer.id}-${idx}`}
          geometry={billGeo}
          ref={(el) => {
            billRefs.current[idx] = el
          }}
          visible={false}
          castShadow={false}
          receiveShadow={false}
        >
          <meshStandardMaterial
            map={billTextures[bill.denom]}
            side={THREE.DoubleSide}
            roughness={0.42}
            metalness={0.04}
            emissive="#fef9c3"
            emissiveIntensity={0.14}
          />
        </mesh>
      ))}
    </group>
  )
}

export const MoneyTransfer3DFX = memo(function MoneyTransfer3DFX() {
  const moneyTransfers = useGameStore((s) => s.moneyTransfers)
  if (moneyTransfers.length === 0) return null

  return (
    <group>
      {moneyTransfers.map((tx) => (
        <SingleMoneyTransfer3D key={tx.id} transfer={tx} />
      ))}
    </group>
  )
})
