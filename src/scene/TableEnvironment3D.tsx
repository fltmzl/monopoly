import { memo, useMemo } from 'react'
import { RoundedBox, Text } from '@react-three/drei'
import { BANK_VAULT_WORLD_POS } from './boardLayout'
import { getBoardAOShadowTexture, getFeltMatTexture, getWoodTableTexture } from './boardTextures'

const GAME_FONT_URL = '/fonts/LilitaOne.ttf'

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

function MiniBankVault3D({ position }: { position: [number, number, number] }) {
  const spokeAngles = [0, Math.PI / 3, (Math.PI * 2) / 3]
  return (
    <group position={position} rotation={[0, -Math.PI / 2 - 0.12, 0]}>
      {/* Dark slate marble plinth & front steps */}
      <RoundedBox args={[1.65, 0.14, 1.32]} position={[0, 0.07, 0]} radius={0.02} smoothness={2} castShadow receiveShadow>
        <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.2} />
      </RoundedBox>
      <mesh position={[0, 0.04, 0.72]} castShadow receiveShadow>
        <boxGeometry args={[1.05, 0.08, 0.24]} />
        <meshStandardMaterial color="#334155" roughness={0.48} />
      </mesh>
      <mesh position={[0, 0.09, 0.66]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.06, 0.16]} />
        <meshStandardMaterial color="#475569" roughness={0.45} />
      </mesh>

      {/* Main steel bank vault body */}
      <RoundedBox args={[1.28, 0.9, 0.96]} position={[0, 0.59, -0.06]} radius={0.03} smoothness={2} castShadow receiveShadow>
        <meshStandardMaterial color="#0f172a" roughness={0.35} metalness={0.5} />
      </RoundedBox>

      {/* Classical ivory bank facade columns */}
      {[
        [-0.58, 0.44],
        [-0.36, 0.44],
        [0.36, 0.44],
        [0.58, 0.44],
      ].map(([cx, cz], idx) => (
        <group key={`col-${idx}`} position={[cx, 0.59, cz]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.048, 0.056, 0.86, 16]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.43, 0]}>
            <boxGeometry args={[0.13, 0.05, 0.13]} />
            <meshStandardMaterial color="#facc15" metalness={0.6} roughness={0.22} />
          </mesh>
          <mesh position={[0, -0.43, 0]}>
            <boxGeometry args={[0.13, 0.05, 0.13]} />
            <meshStandardMaterial color="#facc15" metalness={0.6} roughness={0.22} />
          </mesh>
        </group>
      ))}

      {/* Golden roof cornice & pediment header */}
      <RoundedBox args={[1.44, 0.1, 1.1]} position={[0, 1.09, -0.02]} radius={0.02} smoothness={2} castShadow>
        <meshStandardMaterial color="#eab308" metalness={0.55} roughness={0.24} />
      </RoundedBox>
      <mesh position={[0, 1.24, -0.02]} rotation={[0, Math.PI / 4, 0]} scale={[1.15, 0.34, 0.9]} castShadow>
        <coneGeometry args={[0.84, 0.65, 4]} />
        <meshStandardMaterial color="#ca8a04" metalness={0.5} roughness={0.28} />
      </mesh>

      {/* Bold "BANK" Signplate */}
      <mesh position={[0, 1.13, 0.55]}>
        <boxGeometry args={[0.64, 0.18, 0.04]} />
        <meshStandardMaterial color="#0f172a" roughness={0.3} />
      </mesh>
      <Text
        font={GAME_FONT_URL}
        position={[0, 1.13, 0.576]}
        fontSize={0.125}
        color="#fde047"
        outlineWidth={0.01}
        outlineColor="#78350f"
        anchorX="center"
        anchorY="middle"
      >
        BANK
      </Text>

      {/* Circular Golden Safe Vault Door + Locking Spokes */}
      <group position={[0, 0.54, 0.43]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.29, 0.29, 0.06, 28]} />
          <meshStandardMaterial color="#facc15" metalness={0.72} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0, 0.025]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.23, 0.23, 0.03, 24]} />
          <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0, 0.046]}>
          <torusGeometry args={[0.12, 0.014, 10, 24]} />
          <meshStandardMaterial color="#fde047" metalness={0.8} roughness={0.18} />
        </mesh>
        {spokeAngles.map((ang, sIdx) => (
          <mesh key={`sp-${sIdx}`} position={[0, 0, 0.046]} rotation={[0, 0, ang]}>
            <boxGeometry args={[0.24, 0.02, 0.02]} />
            <meshStandardMaterial color="#fde047" metalness={0.8} roughness={0.18} />
          </mesh>
        ))}
        {/* Glowing vault emerald lock indicator */}
        <mesh position={[0.23, 0.22, 0.01]}>
          <sphereGeometry args={[0.028, 12, 10]} />
          <meshBasicMaterial color="#4ade80" />
        </mesh>
      </group>

      {/* Gold bullion ingots & cash stack right beside vault entrance */}
      <mesh position={[-0.68, 0.175, 0.25]} rotation={[0, 0.2, 0]} castShadow>
        <boxGeometry args={[0.24, 0.07, 0.14]} />
        <meshStandardMaterial color="#fde047" metalness={0.78} roughness={0.18} />
      </mesh>
      <mesh position={[-0.68, 0.24, 0.25]} rotation={[0, -0.1, 0]} castShadow>
        <boxGeometry args={[0.2, 0.06, 0.12]} />
        <meshStandardMaterial color="#facc15" metalness={0.78} roughness={0.18} />
      </mesh>
      <mesh position={[0.68, 0.16, 0.22]} rotation={[0, -0.25, 0]} castShadow>
        <boxGeometry args={[0.26, 0.05, 0.14]} />
        <meshStandardMaterial color="#86efac" roughness={0.55} />
      </mesh>
      <mesh position={[0.68, 0.165, 0.22]} rotation={[0, -0.25, 0]}>
        <boxGeometry args={[0.08, 0.056, 0.145]} />
        <meshStandardMaterial color="#facc15" roughness={0.4} />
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
      <MiniBankVault3D position={BANK_VAULT_WORLD_POS} />
    </group>
  )
})
