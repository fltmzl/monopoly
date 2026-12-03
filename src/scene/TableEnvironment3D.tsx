import { memo, useMemo } from 'react'
import { RoundedBox } from '@react-three/drei'
import { getBoardAOShadowTexture, getFeltMatTexture, getWoodTableTexture } from './boardTextures'

function BanknoteStack({
  position,
  rotationY = 0,
  color,
  bandColor,
}: {
  position: [number, number, number]
  rotationY?: number
  color: string
  bandColor: string
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {[0, 0.045, 0.09].map((y, idx) => (
        <group key={idx} position={[idx * 0.03, y, idx * 0.02]} rotation={[0, idx * 0.06, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[1.15, 0.04, 0.56]} />
            <meshStandardMaterial color={color} roughness={0.65} />
          </mesh>
          <mesh position={[0, 0.002, 0]}>
            <boxGeometry args={[0.24, 0.043, 0.57]} />
            <meshStandardMaterial color={bandColor} roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function CoffeeMug({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[0, -0.6, 0]}>
      {/* Coaster */}
      <mesh position={[0, 0.02, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.68, 0.7, 0.04, 24]} />
        <meshStandardMaterial color="#b45309" roughness={0.7} />
      </mesh>
      {/* Ceramic Mug */}
      <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.42, 0.36, 0.8, 24]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.28} metalness={0.05} />
      </mesh>
      {/* Rich Coffee Liquid */}
      <mesh position={[0, 0.8, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.37, 24]} />
        <meshStandardMaterial color="#3e2212" roughness={0.18} />
      </mesh>
      {/* Mug Handle */}
      <mesh position={[0.42, 0.45, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
        <torusGeometry args={[0.2, 0.055, 10, 18, Math.PI]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.28} />
      </mesh>
    </group>
  )
}

function DeedCardFan({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
  const cards = [
    { color: '#ef4444', angle: -0.22, dx: -0.14 },
    { color: '#facc15', angle: -0.05, dx: 0 },
    { color: '#22c55e', angle: 0.14, dx: 0.14 },
  ]
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {cards.map((c, idx) => (
        <group key={idx} position={[c.dx, idx * 0.015, 0]} rotation={[0, c.angle, 0]}>
          <RoundedBox args={[0.85, 0.025, 1.18]} radius={0.008} smoothness={2} castShadow receiveShadow>
            <meshStandardMaterial color="#ffffff" roughness={0.45} />
          </RoundedBox>
          <mesh position={[0, 0.016, -0.34]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.72, 0.34]} />
            <meshBasicMaterial color={c.color} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function MiniGlobe({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[0, 0.4, 0]}>
      <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.36, 0.44, 0.12, 20]} />
        <meshStandardMaterial color="#78350f" roughness={0.45} metalness={0.2} />
      </mesh>
      <mesh position={[0, 0.42, 0]} castShadow>
        <torusGeometry args={[0.52, 0.035, 8, 24, Math.PI * 1.15]} />
        <meshStandardMaterial color="#eab308" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.58, 0]} castShadow>
        <sphereGeometry args={[0.4, 24, 20]} />
        <meshStandardMaterial color="#0284c7" roughness={0.35} />
      </mesh>
      <mesh position={[0.14, 0.64, 0.25]} castShadow>
        <sphereGeometry args={[0.16, 12, 10]} />
        <meshStandardMaterial color="#22c55e" roughness={0.6} />
      </mesh>
      <mesh position={[-0.18, 0.52, 0.2]} castShadow>
        <sphereGeometry args={[0.13, 12, 10]} />
        <meshStandardMaterial color="#f59e0b" roughness={0.6} />
      </mesh>
    </group>
  )
}

export const TableEnvironment3D = memo(function TableEnvironment3D() {
  const woodTex = useMemo(() => getWoodTableTexture(), [])
  const feltTex = useMemo(() => getFeltMatTexture(), [])
  const aoTex = useMemo(() => getBoardAOShadowTexture(), [])

  return (
    <group>
      {/* Expansive warm wooden board-game tabletop */}
      <mesh position={[0, -0.22, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[52, 52]} />
        <meshStandardMaterial map={woodTex} roughness={0.68} metalness={0.04} />
      </mesh>

      {/* Premium teal felt gaming mat underneath the board */}
      <mesh position={[0, -0.19, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[17.8, 17.8]} />
        <meshStandardMaterial map={feltTex} roughness={0.88} />
      </mesh>

      {/* Soft Ambient Occlusion contact shadow directly under the wooden board frame */}
      <mesh position={[0, -0.155, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[14.8, 14.8]} />
        <meshBasicMaterial map={aoTex} transparent depthWrite={false} />
      </mesh>

      {/* Decorative Tabletop Props outside board perimeter */}
      <BanknoteStack position={[-7.8, -0.18, 4.4]} rotationY={0.32} color="#86efac" bandColor="#facc15" />
      <BanknoteStack position={[-7.6, -0.18, 2.9]} rotationY={-0.18} color="#93c5fd" bandColor="#ef4444" />
      <DeedCardFan position={[7.9, -0.18, 3.8]} rotationY={-0.45} />

      <CoffeeMug position={[7.8, -0.19, -5.2]} />
      <MiniGlobe position={[-7.9, -0.19, -5.0]} />

      <BanknoteStack position={[5.2, -0.18, 7.6]} rotationY={1.35} color="#fde68a" bandColor="#0ea5e9" />
    </group>
  )
})
