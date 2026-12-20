import { Canvas } from '@react-three/fiber'
import { useGameStore } from '../store/gameStore'
import { Board3D } from './Board3D'
import { CameraRig } from './CameraRig'
import { Dice3D } from './Dice3D'
import { MoneyTransfer3DFX } from './MoneyTransfer3DFX'
import { TableEnvironment3D } from './TableEnvironment3D'
import { Token3D } from './Token3D'

export function MonopolyScene() {
  const players = useGameStore((s) => s.game.players)
  const currentPlayerIndex = useGameStore((s) => s.game.currentPlayerIndex)
  const graphicsQuality = useGameStore((s) => s.graphicsQuality)
  const currentPlayerId = players[currentPlayerIndex]?.id

  const enableShadows = graphicsQuality !== 'low'
  const dpr: [number, number] =
    graphicsQuality === 'low'
      ? [1, 1]
      : graphicsQuality === 'medium'
        ? [1, 1.25]
        : [1, 1.5]
  const shadowMapSize = graphicsQuality === 'high' ? 2048 : 1024

  return (
    <div className="absolute inset-0 h-full w-full touch-none">
      <Canvas
        key={`canvas-${graphicsQuality}`}
        style={{ touchAction: 'none' }}
        shadows={enableShadows}
        dpr={dpr}
        gl={{ powerPreference: 'high-performance', antialias: graphicsQuality !== 'low' }}
        camera={{ position: [10.5, 13.0, 11.5], fov: 42, near: 0.5, far: 100 }}
      >
        <color attach="background" args={['#2b1b10']} />
        <fog attach="fog" args={['#2b1b10', 28, 60]} />

        <hemisphereLight args={['#fff7ed', '#2a180d', 1.05]} />
        <directionalLight
          position={[10, 18, 12]}
          intensity={1.65}
          color="#fffbeb"
          castShadow={enableShadows}
          shadow-mapSize-width={shadowMapSize}
          shadow-mapSize-height={shadowMapSize}
          shadow-camera-near={1}
          shadow-camera-far={48}
          shadow-camera-left={-12}
          shadow-camera-right={12}
          shadow-camera-top={12}
          shadow-camera-bottom={-12}
          shadow-bias={-0.0003}
          shadow-normalBias={0.02}
        />
        <directionalLight position={[-10, 9, -10]} intensity={0.55} color="#7dd3fc" />

        <TableEnvironment3D />
        <Board3D />
        <Dice3D />
        <MoneyTransfer3DFX />

        {players.map((player, index) => (
          <Token3D
            key={player.id}
            player={player}
            slotIndex={index}
            isCurrentTurn={player.id === currentPlayerId}
          />
        ))}

        <CameraRig />
      </Canvas>

      {/* Subtle atmospheric screen-edge vignette (disabled on Low for max FPS) */}
      {graphicsQuality !== 'low' && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            background:
              'radial-gradient(circle at center, transparent 58%, rgba(8, 12, 22, 0.52) 100%)',
          }}
        />
      )}
    </div>
  )
}
