import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useGameStore } from '../store/gameStore'
import { AirportFlight3DFX } from './AirportFlight3DFX'
import { Board3D } from './Board3D'
import { CameraRig } from './CameraRig'
import { Dice3D } from './Dice3D'
import { ensureRapierReady } from './dicePhysics'
import { MoneyTransfer3DFX } from './MoneyTransfer3DFX'
import { TableEnvironment3D } from './TableEnvironment3D'
import { Token3D } from './Token3D'
import { VictoryPodium3D } from './VictoryPodium3D'

const SUNSET_SPARK_GEO = new THREE.OctahedronGeometry(0.055, 0)
const SUNSET_SPARK_MAT = new THREE.MeshBasicMaterial({
  color: '#ffffff',
  transparent: true,
  opacity: 0.74,
  toneMapped: false,
})

function SunsetBreezeParticles3D() {
  const instRef = useRef<THREE.InstancedMesh | null>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const specs = useMemo(() => {
    const items: {
      radius: number
      angle: number
      baseY: number
      speed: number
      phase: number
      scale: number
      color: string
    }[] = []
    for (let i = 0; i < 40; i += 1) {
      const radius = 11.2 + ((i * 37) % 100) / 10
      const angle = (i / 40) * Math.PI * 2 + (i % 3) * 0.25
      items.push({
        radius,
        angle,
        baseY: 0.45 + ((i * 19) % 100) / 26,
        speed: 0.13 + ((i * 13) % 10) * 0.018,
        phase: i * 0.73,
        scale: 0.5 + ((i * 23) % 100) / 135,
        color: i % 3 === 0 ? '#fde047' : i % 2 === 0 ? '#fdba74' : '#fef3c7',
      })
    }
    return items
  }, [])

  useLayoutEffect(() => {
    const inst = instRef.current
    if (!inst) return
    const c = new THREE.Color()
    for (let i = 0; i < specs.length; i += 1) {
      c.set(specs[i].color)
      inst.setColorAt(i, c)
    }
    if (inst.instanceColor) {
      inst.instanceColor.needsUpdate = true
    }
  }, [specs])

  useFrame(({ clock }) => {
    const inst = instRef.current
    if (!inst) return
    const t = clock.elapsedTime
    for (let i = 0; i < specs.length; i += 1) {
      const s = specs[i]
      const a = s.angle + t * 0.022
      const y = s.baseY + Math.sin(t * s.speed * 4 + s.phase) * 0.52
      dummy.position.set(Math.cos(a) * s.radius, y, Math.sin(a) * s.radius)
      dummy.rotation.set(t * 0.5 + s.phase, t * 0.7 + s.phase, 0)
      dummy.scale.setScalar(s.scale * (0.75 + 0.25 * Math.sin(t * 2.1 + s.phase)))
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    inst.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh
      ref={instRef}
      args={[SUNSET_SPARK_GEO, SUNSET_SPARK_MAT, specs.length]}
      frustumCulled={false}
      dispose={null}
    />
  )
}

function BatterySaverTicker({ active, fps = 30 }: { active: boolean; fps?: number }) {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    if (!active) return
    const intervalMs = Math.max(16, Math.round(1000 / fps))
    const tick = () => {
      if (typeof document !== 'undefined' && document.hidden) return
      invalidate()
    }
    tick()
    const id = window.setInterval(tick, intervalMs)
    return () => window.clearInterval(id)
  }, [active, fps, invalidate])
  return null
}

export function MonopolyScene() {
  const players = useGameStore((s) => s.game.players)
  const currentPlayerIndex = useGameStore((s) => s.game.currentPlayerIndex)
  const boardPreset = useGameStore((s) => s.game?.config?.boardPreset ?? 'standard_40')
  const graphicsQuality = useGameStore((s) => s.graphicsQuality)
  const batterySaver = useGameStore((s) => s.batterySaver)
  const currentPlayerId = players[currentPlayerIndex]?.id
  const isJateng = boardPreset === 'jateng_56'
  const isMegaTropical = boardPreset === 'mega_56'
  const isLargeBoard = isMegaTropical || isJateng

  useEffect(() => {
    void ensureRapierReady()
  }, [])

  const enableShadows = !batterySaver && graphicsQuality !== 'low'
  const dpr: [number, number] = batterySaver
    ? [1, 1]
    : graphicsQuality === 'low'
      ? [1, 1]
      : graphicsQuality === 'medium'
        ? [1, 1.25]
        : [1, 1.5]
  const shadowMapSize = graphicsQuality === 'high' ? 2048 : 1024
  const shadowBound = isLargeBoard ? 16 : 12

  return (
    <div className="absolute inset-0 h-full w-full touch-none">
      <Canvas
        key={`canvas-${graphicsQuality}-${batterySaver ? 'eco' : 'std'}`}
        frameloop={batterySaver ? 'demand' : 'always'}
        style={{ touchAction: 'none' }}
        shadows={enableShadows}
        dpr={dpr}
        gl={{
          powerPreference: batterySaver ? 'low-power' : 'high-performance',
          antialias: !batterySaver && graphicsQuality !== 'low',
        }}
        camera={{ position: [10.5, 13.0, 11.5], fov: 42, near: 0.5, far: 220 }}
      >
        <BatterySaverTicker active={batterySaver} fps={30} />
        <color
          attach="background"
          args={[isJateng ? '#f2d9a2' : isMegaTropical ? '#f4bc8e' : '#2b1b10']}
        />
        <fog
          attach="fog"
          args={[
            isJateng ? '#f0d8a4' : isMegaTropical ? '#f4bc8e' : '#2b1b10',
            isJateng ? 62 : isLargeBoard ? 56 : 28,
            isJateng ? 185 : isLargeBoard ? 168 : 60,
          ]}
        />

        <hemisphereLight
          args={[
            isJateng ? '#fff9e6' : '#fff7ed',
            isJateng ? '#5d8a42' : isMegaTropical ? '#0ea5e9' : '#2a180d',
            isJateng ? 1.55 : isMegaTropical ? 1.38 : 1.05,
          ]}
        />
        <directionalLight
          position={isLargeBoard ? [14, 16, -10] : [10, 18, 12]}
          intensity={isJateng ? 1.95 : isMegaTropical ? 1.8 : 1.65}
          color={isJateng ? '#fff4d4' : isMegaTropical ? '#fff2d6' : '#fffbeb'}
          castShadow={enableShadows}
          shadow-mapSize-width={shadowMapSize}
          shadow-mapSize-height={shadowMapSize}
          shadow-camera-near={1}
          shadow-camera-far={54}
          shadow-camera-left={-shadowBound}
          shadow-camera-right={shadowBound}
          shadow-camera-top={shadowBound}
          shadow-camera-bottom={-shadowBound}
          shadow-bias={-0.0003}
          shadow-normalBias={0.02}
        />
        <directionalLight
          position={[-12, 10, 12]}
          intensity={isMegaTropical ? 0.62 : 0.55}
          color={isMegaTropical ? '#bae6fd' : '#7dd3fc'}
        />
        {isMegaTropical && (
          <directionalLight position={[-14, 5, -14]} intensity={0.45} color="#fb923c" />
        )}

        <TableEnvironment3D />
        <Board3D />
        <Dice3D />
        <MoneyTransfer3DFX />
        <AirportFlight3DFX />

        {isMegaTropical && !batterySaver && graphicsQuality !== 'low' && (
          <SunsetBreezeParticles3D />
        )}

        {players.map((player, index) => (
          <Token3D
            key={player.id}
            player={player}
            slotIndex={index}
            isCurrentTurn={player.id === currentPlayerId}
          />
        ))}

        <VictoryPodium3D />

        <CameraRig />
      </Canvas>

      {/* Subtle atmospheric screen-edge vignette (disabled on Low for max FPS) */}
      {graphicsQuality !== 'low' && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            background: isMegaTropical
              ? 'radial-gradient(circle at center, transparent 62%, rgba(84, 42, 14, 0.16) 100%)'
              : 'radial-gradient(circle at center, transparent 58%, rgba(8, 12, 22, 0.52) 100%)',
          }}
        />
      )}
    </div>
  )
}
