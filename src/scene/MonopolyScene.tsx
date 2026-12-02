import { Canvas } from '@react-three/fiber'
import { useGameStore } from '../store/gameStore'
import { Board3D } from './Board3D'
import { CameraRig } from './CameraRig'
import { Dice3D } from './Dice3D'
import { Token3D } from './Token3D'

export function MonopolyScene() {
  const players = useGameStore((s) => s.game.players)
  const currentPlayerIndex = useGameStore((s) => s.game.currentPlayerIndex)
  const visualPositions = useGameStore((s) => s.visualPositions)
  const currentPlayerId = players[currentPlayerIndex]?.id

  return (
    <div className="absolute inset-0 h-full w-full">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [10.5, 13.0, 11.5], fov: 42, near: 0.1, far: 120 }}
      >
        <color attach="background" args={['#102036']} />
        <fog attach="fog" args={['#102036', 24, 52]} />

        <hemisphereLight args={['#e0f2fe', '#1e293b', 0.95]} />
        <directionalLight
          position={[10, 18, 12]}
          intensity={1.55}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-near={1}
          shadow-camera-far={45}
          shadow-camera-left={-10}
          shadow-camera-right={10}
          shadow-camera-top={10}
          shadow-camera-bottom={-10}
          shadow-bias={-0.0005}
        />
        <directionalLight position={[-9, 8, -10]} intensity={0.45} color="#93c5fd" />

        <Board3D />
        <Dice3D />

        {players.map((player, index) => (
          <Token3D
            key={player.id}
            player={player}
            visualTileId={visualPositions[player.id] ?? player.position}
            slotIndex={index}
            isCurrentTurn={player.id === currentPlayerId}
          />
        ))}

        <CameraRig />
      </Canvas>
    </div>
  )
}
