import { useRef } from 'react'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Player, TokenShape } from '../engine'
import { useGameStore } from '../store/gameStore'
import { getTokenWorldTarget } from './boardLayout'

function TokenModel({ shape, color }: { shape: TokenShape; color: string }) {
  if (shape === 'crown') {
    const prongAngles = Array.from({ length: 8 }, (_, i) => (i * Math.PI * 2) / 8)
    return (
      <group>
        {/* Sleek dark & player-colored pedestal */}
        <mesh position={[0, 0.036, 0]} castShadow>
          <cylinderGeometry args={[0.215, 0.245, 0.064, 36]} />
          <meshStandardMaterial color="#1e293b" metalness={0.35} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.068, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.216, 0.015, 16, 40]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.25} roughness={0.28} />
        </mesh>

        {/* Plush player-colored velvet dome cushion */}
        <mesh position={[0, 0.23, 0]} scale={[1.0, 0.72, 1.0]} castShadow>
          <sphereGeometry args={[0.175, 32, 24]} />
          <meshStandardMaterial color={color} roughness={0.78} />
        </mesh>

        {/* Sculpted golden crown circlet & lower beaded rim */}
        <mesh position={[0, 0.14, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.186, 0.018, 16, 40]} />
          <meshStandardMaterial color="#facc15" metalness={0.65} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.19, 0]} castShadow>
          <cylinderGeometry args={[0.215, 0.185, 0.11, 36, 1, true]} />
          <meshStandardMaterial color="#facc15" metalness={0.62} roughness={0.22} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0.19, 0]} castShadow>
          <cylinderGeometry args={[0.213, 0.183, 0.11, 36]} />
          <meshStandardMaterial color="#eab308" metalness={0.6} roughness={0.25} />
        </mesh>

        {/* 8 smooth golden prongs with pearl/gem tips & band jewels */}
        {prongAngles.map((ang, idx) => {
          const px = Math.cos(ang) * 0.215
          const pz = Math.sin(ang) * 0.215
          const jx = Math.cos(ang) * 0.204
          const jz = Math.sin(ang) * 0.204
          return (
            <group key={idx}>
              <mesh position={[px, 0.29, pz]} castShadow>
                <coneGeometry args={[0.036, 0.11, 16]} />
                <meshStandardMaterial color="#facc15" metalness={0.62} roughness={0.2} />
              </mesh>
              <mesh position={[px, 0.348, pz]} castShadow>
                <sphereGeometry args={[0.022, 16, 14]} />
                <meshStandardMaterial color="#fde047" metalness={0.5} roughness={0.18} />
              </mesh>
              <mesh position={[jx, 0.192, jz]}>
                <sphereGeometry args={[0.018, 14, 12]} />
                <meshStandardMaterial
                  color={idx % 2 === 0 ? color : '#ffffff'}
                  emissive={idx % 2 === 0 ? color : '#38bdf8'}
                  emissiveIntensity={0.45}
                  roughness={0.15}
                />
              </mesh>
            </group>
          )
        })}

        {/* Royal crown orb & finial jewel */}
        <mesh position={[0, 0.372, 0]} castShadow>
          <sphereGeometry args={[0.05, 24, 20]} />
          <meshStandardMaterial color="#facc15" metalness={0.65} roughness={0.18} />
        </mesh>
        <mesh position={[0, 0.432, 0]}>
          <sphereGeometry args={[0.032, 20, 18]} />
          <meshStandardMaterial
            color="#ffffff"
            emissive={color}
            emissiveIntensity={0.55}
            roughness={0.1}
          />
        </mesh>
      </group>
    )
  }

  if (shape === 'rocket') {
    const finAngles = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]
    return (
      <group>
        {/* Launchpad base & glowing exhaust flame */}
        <mesh position={[0, 0.03, 0]} castShadow>
          <cylinderGeometry args={[0.205, 0.235, 0.055, 36]} />
          <meshStandardMaterial color="#1e293b" metalness={0.4} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.058, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.206, 0.013, 16, 36]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.25} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.095, 0]}>
          <coneGeometry args={[0.09, 0.11, 24]} />
          <meshBasicMaterial color="#fb923c" />
        </mesh>
        <mesh position={[0, 0.105, 0]}>
          <coneGeometry args={[0.05, 0.08, 20]} />
          <meshBasicMaterial color="#fef08a" />
        </mesh>

        {/* Thruster nozzle */}
        <mesh position={[0, 0.155, 0]} castShadow>
          <cylinderGeometry args={[0.08, 0.11, 0.07, 28]} />
          <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.25} />
        </mesh>

        {/* Smooth contoured fuselage */}
        <mesh position={[0, 0.34, 0]} scale={[1.0, 1.55, 1.0]} castShadow>
          <sphereGeometry args={[0.145, 32, 24]} />
          <meshStandardMaterial color="#f8fafc" metalness={0.2} roughness={0.22} />
        </mesh>
        {/* Player-colored nose cap & mid ring */}
        <mesh position={[0, 0.515, 0]} castShadow>
          <coneGeometry args={[0.098, 0.16, 32]} />
          <meshStandardMaterial color={color} metalness={0.2} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.455, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.108, 0.015, 16, 36]} />
          <meshStandardMaterial color={color} roughness={0.28} />
        </mesh>

        {/* Circular porthole window */}
        <mesh position={[0, 0.365, 0.138]} castShadow>
          <torusGeometry args={[0.044, 0.012, 16, 28]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.75} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.365, 0.132]}>
          <sphereGeometry args={[0.042, 20, 18]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.35} roughness={0.1} metalness={0.2} />
        </mesh>

        {/* 3 smooth radial swept fins */}
        {finAngles.map((ang, idx) => (
          <group key={idx} rotation={[0, ang, 0]}>
            <mesh position={[0.145, 0.21, 0]} rotation={[0, 0, -0.34]} scale={[0.9, 1.45, 0.35]} castShadow>
              <sphereGeometry args={[0.075, 20, 16]} />
              <meshStandardMaterial color={color} roughness={0.3} />
            </mesh>
          </group>
        ))}
      </group>
    )
  }

  if (shape === 'car') {
    return (
      <group>
        {/* Sleek base shadow rim */}
        <mesh position={[0, 0.025, 0]} castShadow>
          <cylinderGeometry args={[0.23, 0.245, 0.032, 36]} />
          <meshStandardMaterial color="#0f172a" roughness={0.6} />
        </mesh>

        {/* Sculpted rounded sports car lower body */}
        <mesh position={[0, 0.125, 0]} scale={[1.65, 0.56, 1.0]} castShadow>
          <sphereGeometry args={[0.145, 32, 20]} />
          <meshStandardMaterial color={color} metalness={0.35} roughness={0.2} />
        </mesh>
        {/* Rounded front bumper & silver grille */}
        <mesh position={[0.215, 0.11, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <capsuleGeometry args={[0.03, 0.13, 10, 18]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.6} roughness={0.25} />
        </mesh>
        {/* Smooth streamlined glass cabin dome */}
        <mesh position={[-0.02, 0.205, 0]} scale={[1.25, 0.68, 0.92]} castShadow>
          <sphereGeometry args={[0.115, 32, 22]} />
          <meshPhysicalMaterial color="#bae6fd" roughness={0.08} metalness={0.15} clearcoat={1} />
        </mesh>
        {/* Painted roof cap strip */}
        <mesh position={[-0.025, 0.258, 0]} scale={[0.95, 0.34, 0.86]} castShadow>
          <sphereGeometry args={[0.095, 24, 16]} />
          <meshStandardMaterial color={color} metalness={0.35} roughness={0.22} />
        </mesh>

        {/* Sleek rounded rear spoiler */}
        <mesh position={[-0.205, 0.205, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <capsuleGeometry args={[0.015, 0.18, 8, 14]} />
          <meshStandardMaterial color={color} metalness={0.3} roughness={0.25} />
        </mesh>

        {/* Glowing warm headlights & ruby taillights */}
        <mesh position={[0.218, 0.132, 0.068]}>
          <sphereGeometry args={[0.02, 14, 12]} />
          <meshBasicMaterial color="#fef08a" />
        </mesh>
        <mesh position={[0.218, 0.132, -0.068]}>
          <sphereGeometry args={[0.02, 14, 12]} />
          <meshBasicMaterial color="#fef08a" />
        </mesh>
        <mesh position={[-0.22, 0.135, 0.065]}>
          <sphereGeometry args={[0.016, 12, 10]} />
          <meshBasicMaterial color="#ef4444" />
        </mesh>
        <mesh position={[-0.22, 0.135, -0.065]}>
          <sphereGeometry args={[0.016, 12, 10]} />
          <meshBasicMaterial color="#ef4444" />
        </mesh>

        {/* 4 smooth tires with metallic rims */}
        {[
          [-0.13, 0.072, 0.128],
          [0.13, 0.072, 0.128],
          [-0.13, 0.072, -0.128],
          [0.13, 0.072, -0.128],
        ].map(([wx, wy, wz], idx) => (
          <group key={idx} position={[wx, wy, wz]}>
            <mesh castShadow>
              <torusGeometry args={[0.048, 0.022, 16, 28]} />
              <meshStandardMaterial color="#0f172a" roughness={0.85} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.036, 0.036, 0.038, 20]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.2} />
            </mesh>
          </group>
        ))}
      </group>
    )
  }

  if (shape === 'ship') {
    return (
      <group>
        {/* Subtle ocean wave wake ring */}
        <mesh position={[0, 0.025, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.45, 0.92, 1.0]}>
          <torusGeometry args={[0.175, 0.016, 14, 36]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={0.2} roughness={0.2} />
        </mesh>

        {/* Sculpted smooth yacht hull */}
        <mesh position={[0.01, 0.105, 0]} scale={[1.85, 0.58, 0.96]} castShadow>
          <sphereGeometry args={[0.135, 32, 22]} />
          <meshStandardMaterial color={color} metalness={0.22} roughness={0.25} />
        </mesh>
        {/* Crisp white hull waterline stripe */}
        <mesh position={[0.01, 0.132, 0]} scale={[1.72, 0.25, 0.92]}>
          <sphereGeometry args={[0.136, 28, 16]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.35} />
        </mesh>

        {/* Rounded upper cabin & curved bridge glass */}
        <mesh position={[-0.03, 0.2, 0]} scale={[1.38, 0.65, 0.85]} castShadow>
          <sphereGeometry args={[0.11, 28, 20]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.28} />
        </mesh>
        <mesh position={[0.015, 0.212, 0]} scale={[1.15, 0.36, 0.87]}>
          <sphereGeometry args={[0.102, 24, 14]} />
          <meshPhysicalMaterial color="#38bdf8" roughness={0.1} metalness={0.15} clearcoat={1} />
        </mesh>
        <mesh position={[-0.04, 0.275, 0]} scale={[1.1, 0.5, 0.78]} castShadow>
          <sphereGeometry args={[0.075, 24, 16]} />
          <meshStandardMaterial color={color} roughness={0.3} />
        </mesh>

        {/* Twin angled golden-tipped smokestacks & radar mast */}
        <mesh position={[-0.08, 0.34, 0]} rotation={[0, 0, 0.12]} castShadow>
          <cylinderGeometry args={[0.034, 0.044, 0.11, 24]} />
          <meshStandardMaterial color="#facc15" metalness={0.5} roughness={0.22} />
        </mesh>
        <mesh position={[0.01, 0.345, 0]} castShadow>
          <cylinderGeometry args={[0.008, 0.012, 0.11, 12]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.2} />
        </mesh>
      </group>
    )
  }

  if (shape === 'plane') {
    return (
      <group>
        {/* Sleek display stand */}
        <mesh position={[0, 0.036, 0]} castShadow>
          <cylinderGeometry args={[0.185, 0.22, 0.056, 36]} />
          <meshStandardMaterial color="#1e293b" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.064, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.186, 0.012, 16, 36]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.25} roughness={0.3} />
        </mesh>
        <mesh position={[-0.02, 0.16, 0]} rotation={[0, 0, -0.15]} castShadow>
          <cylinderGeometry args={[0.026, 0.045, 0.18, 20]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.65} roughness={0.22} />
        </mesh>

        {/* Streamlined fuselage & pointed radome nose */}
        <mesh position={[0, 0.285, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <capsuleGeometry args={[0.068, 0.26, 16, 28]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.18} metalness={0.15} />
        </mesh>
        <mesh position={[0.195, 0.285, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
          <coneGeometry args={[0.056, 0.1, 28]} />
          <meshStandardMaterial color={color} roughness={0.25} />
        </mesh>
        {/* Glossy cockpit canopy */}
        <mesh position={[0.11, 0.328, 0]} scale={[1.35, 0.72, 0.85]}>
          <sphereGeometry args={[0.046, 20, 16]} />
          <meshPhysicalMaterial color="#0284c7" roughness={0.08} metalness={0.2} clearcoat={1} />
        </mesh>

        {/* Smooth swept wings + underwing jet turbines */}
        <mesh position={[0.01, 0.275, 0.13]} rotation={[Math.PI / 2, 0, 0.28]} scale={[0.9, 1.35, 0.22]} castShadow>
          <sphereGeometry args={[0.14, 24, 16]} />
          <meshStandardMaterial color={color} roughness={0.25} />
        </mesh>
        <mesh position={[0.01, 0.275, -0.13]} rotation={[Math.PI / 2, 0, -0.28]} scale={[0.9, 1.35, 0.22]} castShadow>
          <sphereGeometry args={[0.14, 24, 16]} />
          <meshStandardMaterial color={color} roughness={0.25} />
        </mesh>
        <mesh position={[0.03, 0.238, 0.125]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.025, 0.022, 0.09, 20]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.25} />
        </mesh>
        <mesh position={[0.03, 0.238, -0.125]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.025, 0.022, 0.09, 20]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.25} />
        </mesh>

        {/* Swept tail fin & horizontal stabilizers */}
        <mesh position={[-0.145, 0.375, 0]} rotation={[0, 0, 0.35]} scale={[0.9, 1.4, 0.24]} castShadow>
          <sphereGeometry args={[0.075, 20, 16]} />
          <meshStandardMaterial color={color} roughness={0.25} />
        </mesh>
        <mesh position={[-0.145, 0.295, 0]} scale={[0.65, 0.18, 1.4]} castShadow>
          <sphereGeometry args={[0.085, 20, 14]} />
          <meshStandardMaterial color={color} roughness={0.28} />
        </mesh>
      </group>
    )
  }

  if (shape === 'gem') {
    const prongAngles = [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2]
    return (
      <group>
        {/* Multi-tiered golden chalice pedestal */}
        <mesh position={[0, 0.036, 0]} castShadow>
          <cylinderGeometry args={[0.19, 0.235, 0.065, 36]} />
          <meshStandardMaterial color="#facc15" metalness={0.62} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.09, 0]} castShadow>
          <cylinderGeometry args={[0.11, 0.17, 0.055, 32]} />
          <meshStandardMaterial color="#eab308" metalness={0.6} roughness={0.22} />
        </mesh>
        <mesh position={[0, 0.125, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.12, 0.015, 16, 36]} />
          <meshStandardMaterial color="#fde047" metalness={0.65} roughness={0.18} />
        </mesh>

        {/* 4 golden setting claws */}
        {prongAngles.map((ang, idx) => (
          <mesh
            key={idx}
            position={[Math.cos(ang) * 0.145, 0.22, Math.sin(ang) * 0.145]}
            rotation={[Math.sin(ang) * 0.3, 0, -Math.cos(ang) * 0.3]}
            castShadow
          >
            <capsuleGeometry args={[0.014, 0.14, 10, 14]} />
            <meshStandardMaterial color="#facc15" metalness={0.7} roughness={0.18} />
          </mesh>
        ))}

        {/* Brilliant-cut multi-facet diamond */}
        <mesh position={[0, 0.22, 0]} rotation={[Math.PI, 0, 0]} castShadow>
          <coneGeometry args={[0.175, 0.17, 16]} />
          <meshPhysicalMaterial
            color={color}
            emissive={color}
            emissiveIntensity={0.32}
            roughness={0.06}
            metalness={0.15}
            clearcoat={1}
          />
        </mesh>
        <mesh position={[0, 0.34, 0]} castShadow>
          <cylinderGeometry args={[0.115, 0.175, 0.072, 16]} />
          <meshPhysicalMaterial
            color={color}
            emissive={color}
            emissiveIntensity={0.38}
            roughness={0.05}
            metalness={0.15}
            clearcoat={1}
          />
        </mesh>
        <mesh position={[0, 0.39, 0]}>
          <cylinderGeometry args={[0.075, 0.115, 0.032, 16]} />
          <meshPhysicalMaterial
            color="#ffffff"
            emissive={color}
            emissiveIntensity={0.45}
            roughness={0.04}
            clearcoat={1}
          />
        </mesh>
      </group>
    )
  }

  if (shape === 'cat') {
    return (
      <group>
        {/* Sleek pedestal & player-colored rim */}
        <mesh position={[0, 0.032, 0]} castShadow>
          <cylinderGeometry args={[0.195, 0.225, 0.056, 36]} />
          <meshStandardMaterial color="#1e293b" metalness={0.3} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.062, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.197, 0.014, 16, 36]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.22} roughness={0.3} />
        </mesh>

        {/* Smooth sitting body & soft cream belly */}
        <mesh position={[0, 0.155, -0.01]} scale={[0.96, 1.1, 1.02]} castShadow>
          <sphereGeometry args={[0.14, 32, 24]} />
          <meshStandardMaterial color={color} roughness={0.42} />
        </mesh>
        <mesh position={[0, 0.148, 0.05]} scale={[0.88, 0.95, 0.85]}>
          <sphereGeometry args={[0.102, 24, 18]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.55} />
        </mesh>

        {/* Cute front paws */}
        <mesh position={[-0.07, 0.088, 0.115]} scale={[0.95, 0.72, 1.2]} castShadow>
          <sphereGeometry args={[0.034, 16, 14]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.5} />
        </mesh>
        <mesh position={[0.07, 0.088, 0.115]} scale={[0.95, 0.72, 1.2]} castShadow>
          <sphereGeometry args={[0.034, 16, 14]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.5} />
        </mesh>

        {/* Red/gold collar & jingle bell */}
        <mesh position={[0, 0.248, 0.008]} rotation={[Math.PI / 2 + 0.15, 0, 0]} castShadow>
          <torusGeometry args={[0.098, 0.016, 14, 32]} />
          <meshStandardMaterial color="#ef4444" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.242, 0.116]} castShadow>
          <sphereGeometry args={[0.03, 18, 16]} />
          <meshStandardMaterial color="#facc15" metalness={0.65} roughness={0.18} />
        </mesh>

        {/* Smooth round head */}
        <mesh position={[0, 0.355, 0.006]} scale={[1.05, 0.96, 0.98]} castShadow>
          <sphereGeometry args={[0.142, 32, 24]} />
          <meshStandardMaterial color={color} roughness={0.4} />
        </mesh>

        {/* Smooth 24-segment rounded ears with pink inner triangles */}
        <mesh position={[-0.095, 0.485, -0.004]} rotation={[0.08, 0.2, 0.3]} castShadow>
          <coneGeometry args={[0.056, 0.115, 24]} />
          <meshStandardMaterial color={color} roughness={0.4} />
        </mesh>
        <mesh position={[-0.092, 0.48, 0.012]} rotation={[0.08, 0.2, 0.3]}>
          <coneGeometry args={[0.034, 0.08, 20]} />
          <meshStandardMaterial color="#fbcfe8" roughness={0.55} />
        </mesh>
        <mesh position={[0.095, 0.485, -0.004]} rotation={[0.08, -0.2, -0.3]} castShadow>
          <coneGeometry args={[0.056, 0.115, 24]} />
          <meshStandardMaterial color={color} roughness={0.4} />
        </mesh>
        <mesh position={[0.092, 0.48, 0.012]} rotation={[0.08, -0.2, -0.3]}>
          <coneGeometry args={[0.034, 0.08, 20]} />
          <meshStandardMaterial color="#fbcfe8" roughness={0.55} />
        </mesh>

        {/* Expressive eyes + catchlights, pink nose & rosy cheeks */}
        <mesh position={[-0.056, 0.368, 0.128]}>
          <sphereGeometry args={[0.025, 18, 16]} />
          <meshStandardMaterial color="#0f172a" roughness={0.1} />
        </mesh>
        <mesh position={[0.056, 0.368, 0.128]}>
          <sphereGeometry args={[0.025, 18, 16]} />
          <meshStandardMaterial color="#0f172a" roughness={0.1} />
        </mesh>
        <mesh position={[-0.05, 0.376, 0.149]}>
          <sphereGeometry args={[0.0085, 12, 12]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0.062, 0.376, 0.149]}>
          <sphereGeometry args={[0.0085, 12, 12]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0, 0.338, 0.146]} scale={[1.15, 0.85, 0.8]}>
          <sphereGeometry args={[0.017, 16, 14]} />
          <meshStandardMaterial color="#f472b6" roughness={0.3} />
        </mesh>
        <mesh position={[-0.082, 0.332, 0.118]}>
          <sphereGeometry args={[0.018, 12, 12]} />
          <meshStandardMaterial color="#fda4af" roughness={0.65} />
        </mesh>
        <mesh position={[0.082, 0.332, 0.118]}>
          <sphereGeometry args={[0.018, 12, 12]} />
          <meshStandardMaterial color="#fda4af" roughness={0.65} />
        </mesh>

        {/* Delicate cat whiskers */}
        {[-0.2, 0.15].map((ang, idx) => (
          <group key={idx}>
            <mesh position={[-0.085, 0.332 + idx * 0.012, 0.13]} rotation={[0, -0.2, Math.PI / 2 + ang]}>
              <capsuleGeometry args={[0.0032, 0.065, 6, 8]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.4} />
            </mesh>
            <mesh position={[0.085, 0.332 + idx * 0.012, 0.13]} rotation={[0, 0.2, Math.PI / 2 - ang]}>
              <capsuleGeometry args={[0.0032, 0.065, 6, 8]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.4} />
            </mesh>
          </group>
        ))}

        {/* Smooth curved upright tail */}
        <mesh position={[0, 0.195, -0.17]} rotation={[0.25, Math.PI / 2, -0.25]} castShadow>
          <torusGeometry args={[0.095, 0.024, 16, 32, Math.PI * 1.15]} />
          <meshStandardMaterial color={color} roughness={0.42} />
        </mesh>
      </group>
    )
  }

  if (shape === 'turban') {
    const turbanFolds: {
      y: number
      z: number
      r: number
      tube: number
      rx: number
      rz: number
      shade: string
    }[] = [
      { y: -0.046, z: 0.012, r: 0.146, tube: 0.022, rx: Math.PI / 2 + 0.16, rz: 0.18, shade: color },
      { y: -0.028, z: 0.009, r: 0.155, tube: 0.025, rx: Math.PI / 2 - 0.12, rz: -0.2, shade: '#ffffff' },
      { y: -0.006, z: 0.005, r: 0.162, tube: 0.026, rx: Math.PI / 2 + 0.14, rz: -0.15, shade: '#f1f5f9' },
      { y: 0.016, z: 0.001, r: 0.16, tube: 0.022, rx: Math.PI / 2 - 0.15, rz: 0.17, shade: color },
      { y: 0.036, z: -0.003, r: 0.154, tube: 0.025, rx: Math.PI / 2 + 0.13, rz: 0.14, shade: '#ffffff' },
      { y: 0.058, z: -0.007, r: 0.14, tube: 0.024, rx: Math.PI / 2 - 0.1, rz: -0.14, shade: '#f1f5f9' },
      { y: 0.08, z: -0.01, r: 0.118, tube: 0.023, rx: Math.PI / 2 + 0.08, rz: 0.12, shade: '#ffffff' },
      { y: 0.098, z: -0.012, r: 0.086, tube: 0.021, rx: Math.PI / 2 - 0.06, rz: -0.1, shade: '#e2e8f0' },
    ]

    return (
      <group>
        {/* Sleek pedestal & player-colored identification ring */}
        <mesh position={[0, 0.036, 0]} castShadow>
          <cylinderGeometry args={[0.21, 0.24, 0.064, 32]} />
          <meshStandardMaterial color="#1e293b" metalness={0.35} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.069, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.212, 0.015, 16, 36]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.25} roughness={0.3} />
        </mesh>

        {/* Crisp white mandarin-collar shirt bust with flush player-colored collar, placket & hem */}
        <mesh position={[0, 0.068, 0]} scale={[1.06, 0.72, 0.92]} castShadow>
          <sphereGeometry args={[0.175, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.58} />
        </mesh>
        <mesh position={[0, 0.078, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.05, 0.92, 1.0]}>
          <torusGeometry args={[0.171, 0.012, 14, 36]} />
          <meshStandardMaterial color={color} roughness={0.5} />
        </mesh>
        <mesh
          position={[0, 0.162, 0.002]}
          rotation={[Math.PI / 2, 0, Math.PI * 0.675]}
          castShadow
        >
          <torusGeometry args={[0.082, 0.015, 14, 32, Math.PI * 1.65]} />
          <meshStandardMaterial color={color} roughness={0.5} />
        </mesh>
        {/* Front chest placket accent strip & buttons */}
        <mesh position={[0, 0.118, 0.145]} rotation={[-0.48, 0, 0]} castShadow>
          <capsuleGeometry args={[0.014, 0.062, 10, 14]} />
          <meshStandardMaterial color={color} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.135, 0.146]}>
          <sphereGeometry args={[0.008, 12, 12]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.106, 0.16]}>
          <sphereGeometry args={[0.008, 12, 12]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.3} />
        </mesh>

        {/* Neck */}
        <mesh position={[0, 0.178, 0]} castShadow>
          <cylinderGeometry args={[0.068, 0.082, 0.085, 24]} />
          <meshStandardMaterial color="#e3b28e" roughness={0.52} />
        </mesh>

        {/* Smooth sculpted head & hairline */}
        <mesh position={[0, 0.285, 0]} scale={[0.93, 1.07, 1.0]} castShadow>
          <sphereGeometry args={[0.138, 32, 24]} />
          <meshStandardMaterial color="#e3b28e" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.326, -0.008]} scale={[0.95, 0.92, 0.98]}>
          <sphereGeometry args={[0.134, 28, 20]} />
          <meshStandardMaterial color="#1e293b" roughness={0.78} />
        </mesh>

        {/* Smooth ears */}
        <mesh position={[-0.13, 0.278, -0.008]} scale={[0.52, 0.95, 0.75]} castShadow>
          <sphereGeometry args={[0.03, 16, 12]} />
          <meshStandardMaterial color="#d8a079" roughness={0.55} />
        </mesh>
        <mesh position={[0.13, 0.278, -0.008]} scale={[0.52, 0.95, 0.75]} castShadow>
          <sphereGeometry args={[0.03, 16, 12]} />
          <meshStandardMaterial color="#d8a079" roughness={0.55} />
        </mesh>

        {/* Sculpted nose */}
        <mesh position={[0, 0.274, 0.138]} scale={[0.8, 1.15, 1.05]} castShadow>
          <sphereGeometry args={[0.022, 16, 14]} />
          <meshStandardMaterial color="#d8a079" roughness={0.52} />
        </mesh>

        {/* Eyes with glossy catchlights & dark arched brows */}
        <mesh position={[-0.047, 0.302, 0.123]}>
          <sphereGeometry args={[0.02, 16, 14]} />
          <meshStandardMaterial color="#0f172a" roughness={0.12} />
        </mesh>
        <mesh position={[0.047, 0.302, 0.123]}>
          <sphereGeometry args={[0.02, 16, 14]} />
          <meshStandardMaterial color="#0f172a" roughness={0.12} />
        </mesh>
        <mesh position={[-0.042, 0.309, 0.141]}>
          <sphereGeometry args={[0.0065, 10, 10]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0.052, 0.309, 0.141]}>
          <sphereGeometry args={[0.0065, 10, 10]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[-0.048, 0.333, 0.126]} rotation={[0, 0, 1.38]}>
          <capsuleGeometry args={[0.0085, 0.032, 8, 12]} />
          <meshStandardMaterial color="#1e293b" roughness={0.75} />
        </mesh>
        <mesh position={[0.048, 0.333, 0.126]} rotation={[0, 0, -1.38]}>
          <capsuleGeometry args={[0.0085, 0.032, 8, 12]} />
          <meshStandardMaterial color="#1e293b" roughness={0.75} />
        </mesh>

        {/* Subtle jawline stubble, mouth & neat thin mustache */}
        <mesh position={[0, 0.236, 0.015]} rotation={[Math.PI / 2 + 0.44, 0, 0]}>
          <torusGeometry args={[0.11, 0.008, 16, 36, Math.PI]} />
          <meshStandardMaterial color="#334155" roughness={0.82} />
        </mesh>
        <mesh position={[-0.11, 0.278, 0.018]} rotation={[0.25, 0, 0.16]}>
          <capsuleGeometry args={[0.006, 0.042, 8, 12]} />
          <meshStandardMaterial color="#334155" roughness={0.82} />
        </mesh>
        <mesh position={[0.11, 0.278, 0.018]} rotation={[0.25, 0, -0.16]}>
          <capsuleGeometry args={[0.006, 0.042, 8, 12]} />
          <meshStandardMaterial color="#334155" roughness={0.82} />
        </mesh>
        <mesh position={[0, 0.172, 0.095]} scale={[1.0, 0.5, 0.6]}>
          <sphereGeometry args={[0.022, 16, 12]} />
          <meshStandardMaterial color="#334155" roughness={0.82} />
        </mesh>
        <mesh position={[0, 0.214, 0.125]} rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[0.006, 0.024, 8, 12]} />
          <meshStandardMaterial color="#b57456" roughness={0.58} />
        </mesh>
        <mesh position={[-0.023, 0.236, 0.13]} rotation={[0.12, 0.18, 1.32]}>
          <capsuleGeometry args={[0.0075, 0.024, 10, 14]} />
          <meshStandardMaterial color="#1e293b" roughness={0.75} />
        </mesh>
        <mesh position={[0.023, 0.236, 0.13]} rotation={[0.12, -0.18, -1.32]}>
          <capsuleGeometry args={[0.0075, 0.024, 10, 14]} />
          <meshStandardMaterial color="#1e293b" roughness={0.75} />
        </mesh>

        {/* Authentic white tightly-wrapped sorban with subtle player-colored coil accents */}
        <group position={[0, 0.398, -0.014]} rotation={[-0.22, 0, 0]}>
          <mesh position={[0, 0.032, -0.004]} scale={[1.03, 0.78, 1.08]} castShadow>
            <sphereGeometry args={[0.154, 32, 24]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.68} />
          </mesh>
          {turbanFolds.map((f, idx) => (
            <mesh
              key={idx}
              position={[0, f.y, f.z]}
              rotation={[f.rx, 0, f.rz]}
              scale={[1.02, 1.08, 1.0]}
              castShadow
            >
              <torusGeometry args={[f.r, f.tube, 18, 48]} />
              <meshStandardMaterial color={f.shade} roughness={f.shade === color ? 0.55 : 0.66} />
            </mesh>
          ))}
          <mesh position={[0, 0.102, -0.012]} scale={[1.0, 0.5, 1.0]} castShadow>
            <sphereGeometry args={[0.08, 24, 18]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.66} />
          </mesh>
        </group>

        {/* Flowing white side-back cloth tail (ekor sorban) with player-colored trim */}
        <mesh
          position={[-0.152, 0.242, -0.075]}
          rotation={[0.16, 0.22, -0.22]}
          scale={[0.52, 1.0, 0.95]}
          castShadow
        >
          <coneGeometry args={[0.048, 0.24, 24]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.68} />
        </mesh>
        <mesh position={[-0.136, 0.268, -0.056]} rotation={[0.2, 0, 0.22]} castShadow>
          <capsuleGeometry args={[0.018, 0.14, 10, 16]} />
          <meshStandardMaterial color={color} roughness={0.58} />
        </mesh>
      </group>
    )
  }

  if (shape === 'mouse') {
    return (
      <group>
        {/* Sleek pedestal & glowing player-colored base ring */}
        <mesh position={[0, 0.034, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.23, 0.06, 32]} />
          <meshStandardMaterial color="#1e293b" metalness={0.35} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.065, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.202, 0.015, 16, 36]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.28} roughness={0.28} />
        </mesh>

        {/* Plump smooth sitting mouse body & cream tummy */}
        <mesh position={[0, 0.15, -0.015]} scale={[0.96, 1.05, 1.06]} castShadow>
          <sphereGeometry args={[0.142, 32, 24]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.62} />
        </mesh>
        <mesh position={[0, 0.142, 0.052]} scale={[0.9, 0.96, 0.85]} castShadow>
          <sphereGeometry args={[0.104, 24, 18]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.68} />
        </mesh>

        {/* Cute pink hind feet & tiny front paws */}
        <mesh position={[-0.088, 0.072, 0.09]} scale={[0.9, 0.62, 1.45]} castShadow>
          <sphereGeometry args={[0.036, 16, 12]} />
          <meshStandardMaterial color="#f9a8d4" roughness={0.55} />
        </mesh>
        <mesh position={[0.088, 0.072, 0.09]} scale={[0.9, 0.62, 1.45]} castShadow>
          <sphereGeometry args={[0.036, 16, 12]} />
          <meshStandardMaterial color="#f9a8d4" roughness={0.55} />
        </mesh>
        <mesh position={[-0.075, 0.162, 0.118]} scale={[0.9, 0.8, 1.1]} castShadow>
          <sphereGeometry args={[0.028, 16, 12]} />
          <meshStandardMaterial color="#fbcfe8" roughness={0.55} />
        </mesh>
        <mesh position={[0.075, 0.162, 0.118]} scale={[0.9, 0.8, 1.1]} castShadow>
          <sphereGeometry args={[0.028, 16, 12]} />
          <meshStandardMaterial color="#fbcfe8" roughness={0.55} />
        </mesh>

        {/* Tiny golden cheese slice in front */}
        <group position={[0, 0.112, 0.142]} rotation={[0.15, 0.25, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.044, 0.044, 0.036, 3]} />
            <meshStandardMaterial color="#facc15" roughness={0.42} />
          </mesh>
          <mesh position={[0.012, 0.016, 0.008]}>
            <sphereGeometry args={[0.008, 10, 10]} />
            <meshStandardMaterial color="#ca8a04" roughness={0.6} />
          </mesh>
          <mesh position={[-0.01, 0.016, -0.01]}>
            <sphereGeometry args={[0.007, 10, 10]} />
            <meshStandardMaterial color="#ca8a04" roughness={0.6} />
          </mesh>
        </group>

        {/* Stylish player-colored neck scarf & knot */}
        <mesh position={[0, 0.246, 0.008]} rotation={[Math.PI / 2 + 0.14, 0, 0]} castShadow>
          <torusGeometry args={[0.104, 0.021, 16, 36]} />
          <meshStandardMaterial color={color} roughness={0.48} />
        </mesh>
        <mesh position={[0.045, 0.228, 0.105]} rotation={[0.25, 0.1, -0.35]} castShadow>
          <capsuleGeometry args={[0.016, 0.048, 10, 14]} />
          <meshStandardMaterial color={color} roughness={0.48} />
        </mesh>

        {/* Smooth round head & tapered snout */}
        <mesh position={[0, 0.34, -0.01]} scale={[1.04, 0.96, 1.02]} castShadow>
          <sphereGeometry args={[0.128, 32, 24]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.58} />
        </mesh>
        <mesh position={[0, 0.312, 0.102]} scale={[0.92, 0.78, 1.24]} castShadow>
          <sphereGeometry args={[0.072, 24, 18]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.6} />
        </mesh>
        {/* Cute pink nose tip */}
        <mesh position={[0, 0.324, 0.19]} castShadow>
          <sphereGeometry args={[0.022, 16, 14]} />
          <meshStandardMaterial color="#f472b6" roughness={0.28} />
        </mesh>

        {/* Large iconic round mouse ears with soft pink inner pads */}
        <group position={[-0.122, 0.452, -0.025]} rotation={[0.16, 0.36, 0.22]}>
          <mesh scale={[1.0, 1.0, 0.32]} castShadow>
            <sphereGeometry args={[0.092, 28, 20]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.58} />
          </mesh>
          <mesh position={[0, -0.004, 0.015]} scale={[0.72, 0.72, 0.28]}>
            <sphereGeometry args={[0.088, 24, 18]} />
            <meshStandardMaterial color="#fbcfe8" roughness={0.55} />
          </mesh>
        </group>
        <group position={[0.122, 0.452, -0.025]} rotation={[0.16, -0.36, -0.22]}>
          <mesh scale={[1.0, 1.0, 0.32]} castShadow>
            <sphereGeometry args={[0.092, 28, 20]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.58} />
          </mesh>
          <mesh position={[0, -0.004, 0.015]} scale={[0.72, 0.72, 0.28]}>
            <sphereGeometry args={[0.088, 24, 18]} />
            <meshStandardMaterial color="#fbcfe8" roughness={0.55} />
          </mesh>
        </group>

        {/* Glossy eyes, catchlights & rosy cheeks */}
        <mesh position={[-0.056, 0.362, 0.098]}>
          <sphereGeometry args={[0.024, 18, 16]} />
          <meshStandardMaterial color="#0f172a" roughness={0.1} />
        </mesh>
        <mesh position={[0.056, 0.362, 0.098]}>
          <sphereGeometry args={[0.024, 18, 16]} />
          <meshStandardMaterial color="#0f172a" roughness={0.1} />
        </mesh>
        <mesh position={[-0.05, 0.37, 0.119]}>
          <sphereGeometry args={[0.008, 12, 12]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0.062, 0.37, 0.119]}>
          <sphereGeometry args={[0.008, 12, 12]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[-0.072, 0.312, 0.11]}>
          <sphereGeometry args={[0.017, 12, 12]} />
          <meshStandardMaterial color="#fda4af" roughness={0.65} />
        </mesh>
        <mesh position={[0.072, 0.312, 0.11]}>
          <sphereGeometry args={[0.017, 12, 12]} />
          <meshStandardMaterial color="#fda4af" roughness={0.65} />
        </mesh>

        {/* Delicate whiskers (3 per side) */}
        {[-0.22, 0, 0.22].map((angle, idx) => (
          <group key={idx}>
            <mesh
              position={[-0.076, 0.316 + idx * 0.006, 0.148]}
              rotation={[0, -0.25, Math.PI / 2 + angle]}
            >
              <capsuleGeometry args={[0.003, 0.068, 6, 8]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.4} />
            </mesh>
            <mesh
              position={[0.076, 0.316 + idx * 0.006, 0.148]}
              rotation={[0, 0.25, Math.PI / 2 - angle]}
            >
              <capsuleGeometry args={[0.003, 0.068, 6, 8]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.4} />
            </mesh>
          </group>
        ))}

        {/* Curved smooth pink tail sweeping up behind */}
        <mesh position={[0, 0.152, -0.178]} rotation={[0.3, Math.PI / 2, -0.2]} castShadow>
          <torusGeometry args={[0.095, 0.014, 14, 32, Math.PI * 1.15]} />
          <meshStandardMaterial color="#f9a8d4" roughness={0.5} />
        </mesh>
      </group>
    )
  }

  // Default: top hat (sculpted velvet magician top hat with curved brim & golden buckle)
  return (
    <group>
      {/* Sleek pedestal & player-colored rim */}
      <mesh position={[0, 0.028, 0]} castShadow>
        <cylinderGeometry args={[0.23, 0.25, 0.04, 36]} />
        <meshStandardMaterial color="#0f172a" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.064, 0]} scale={[1.05, 0.55, 0.96]} castShadow>
        <cylinderGeometry args={[0.26, 0.26, 0.04, 40]} />
        <meshStandardMaterial color="#1e293b" roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.072, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.05, 0.96, 1.0]}>
        <torusGeometry args={[0.256, 0.015, 16, 44]} />
        <meshStandardMaterial color="#334155" roughness={0.35} />
      </mesh>
      {/* Silk ribbon band & golden buckle */}
      <mesh position={[0, 0.12, 0]} castShadow>
        <cylinderGeometry args={[0.168, 0.175, 0.078, 36]} />
        <meshStandardMaterial color={color} roughness={0.32} />
      </mesh>
      <mesh position={[0, 0.122, 0.17]} castShadow>
        <torusGeometry args={[0.026, 0.008, 12, 24]} />
        <meshStandardMaterial color="#facc15" metalness={0.7} roughness={0.2} />
      </mesh>
      {/* Curved flared velvet crown */}
      <mesh position={[0, 0.265, 0]} castShadow>
        <cylinderGeometry args={[0.195, 0.162, 0.23, 36]} />
        <meshStandardMaterial color="#0f172a" roughness={0.48} />
      </mesh>
      <mesh position={[0, 0.382, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.19, 0.014, 16, 40]} />
        <meshStandardMaterial color="#1e293b" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.382, 0]} scale={[1.0, 0.22, 1.0]}>
        <sphereGeometry args={[0.188, 32, 16]} />
        <meshStandardMaterial color="#1e293b" roughness={0.48} />
      </mesh>
      {/* Stylish golden feather tucked on side */}
      <mesh position={[0.168, 0.215, 0.04]} rotation={[0.18, 0, -0.28]} castShadow>
        <capsuleGeometry args={[0.012, 0.12, 10, 14]} />
        <meshStandardMaterial color="#fde047" metalness={0.35} roughness={0.3} />
      </mesh>
    </group>
  )
}

function JailCage3D() {
  const r = 0.29
  const h = 0.72
  const innerOffsets = [-0.145, 0, 0.145]
  const barPositions: [number, number, boolean][] = [
    // Corners
    [-r, -r, true],
    [r, -r, true],
    [-r, r, true],
    [r, r, true],
    // Inner bars on all 4 sides
    ...innerOffsets.map((o): [number, number, boolean] => [o, r, false]),
    ...innerOffsets.map((o): [number, number, boolean] => [o, -r, false]),
    ...innerOffsets.map((o): [number, number, boolean] => [r, o, false]),
    ...innerOffsets.map((o): [number, number, boolean] => [-r, o, false]),
  ]

  const railHeights = [0.04, 0.36, h]

  return (
    <group>
      {/* 16 Vertical iron bars */}
      {barPositions.map(([bx, bz, isCorner], idx) => (
        <mesh key={idx} position={[bx, h / 2 + 0.01, bz]} castShadow>
          <cylinderGeometry args={[isCorner ? 0.022 : 0.013, isCorner ? 0.022 : 0.013, h, 8]} />
          <meshStandardMaterial
            color={isCorner ? '#475569' : '#94a3b8'}
            metalness={0.75}
            roughness={0.28}
          />
        </mesh>
      ))}

      {/* Horizontal welded steel rails (bottom, middle, top) */}
      {railHeights.map((ry, rIdx) => (
        <group key={rIdx} position={[0, ry, 0]}>
          <mesh position={[0, 0, r]} castShadow>
            <boxGeometry args={[r * 2 + 0.04, 0.032, 0.032]} />
            <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0, -r]} castShadow>
            <boxGeometry args={[r * 2 + 0.04, 0.032, 0.032]} />
            <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.35} />
          </mesh>
          <mesh position={[r, 0, 0]} castShadow>
            <boxGeometry args={[0.032, 0.032, r * 2 + 0.04]} />
            <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.35} />
          </mesh>
          <mesh position={[-r, 0, 0]} castShadow>
            <boxGeometry args={[0.032, 0.032, r * 2 + 0.04]} />
            <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.35} />
          </mesh>
        </group>
      ))}

      {/* Top roof grille bars */}
      {innerOffsets.map((o, i) => (
        <mesh key={`roof-${i}`} position={[o, h, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.012, 0.012, r * 2, 8]} />
          <meshStandardMaterial color="#64748b" metalness={0.7} roughness={0.3} />
        </mesh>
      ))}

      {/* Golden padlock on front bar */}
      <group position={[0, 0.34, r + 0.025]}>
        <mesh position={[0, 0.045, 0]}>
          <torusGeometry args={[0.032, 0.009, 8, 14, Math.PI]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.2} />
        </mesh>
        <mesh castShadow>
          <boxGeometry args={[0.09, 0.08, 0.035]} />
          <meshStandardMaterial color="#facc15" metalness={0.45} roughness={0.25} />
        </mesh>
      </group>
    </group>
  )
}

interface Token3DProps {
  player: Player
  slotIndex: number
  isCurrentTurn: boolean
}

const PARTICLE_ANGLES = Array.from({ length: 8 }, (_, i) => (i * Math.PI * 2) / 8)

function HopParticles({ triggerKey, color }: { triggerKey: string; color: string }) {
  const groupRef = useRef<THREE.Group>(null)
  const ageRef = useRef(1)
  const prevKeyRef = useRef(triggerKey)

  useFrame((_, delta) => {
    const g = groupRef.current
    if (!g) return

    if (triggerKey !== prevKeyRef.current) {
      prevKeyRef.current = triggerKey
      ageRef.current = 0
    }

    if (ageRef.current < 1) {
      ageRef.current = Math.min(1, ageRef.current + delta * 2.5)
      const p = ageRef.current
      const radius = 0.14 + p * 0.42
      const y = Math.sin(p * Math.PI) * 0.24
      const scale = Math.max(0.001, (1 - p) * 1.1)

      g.visible = true
      g.children.forEach((child, idx) => {
        const angle = PARTICLE_ANGLES[idx] ?? 0
        child.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
        child.scale.setScalar(scale)
      })
    } else {
      g.visible = false
    }
  })

  return (
    <group ref={groupRef} visible={false}>
      {PARTICLE_ANGLES.map((_, idx) => (
        <mesh key={idx}>
          <octahedronGeometry args={[0.045, 0]} />
          <meshBasicMaterial color={idx % 2 === 0 ? '#fde047' : color} />
        </mesh>
      ))}
    </group>
  )
}

export function Token3D({ player, slotIndex, isCurrentTurn }: Token3DProps) {
  const visualTileId = useGameStore((s) => s.visualPositions[player.id] ?? player.position)
  const emote = useGameStore((s) => s.playerEmotes[player.id])
  const groupRef = useRef<THREE.Group>(null)
  const haloRef = useRef<THREE.Mesh>(null)
  const [targetX, targetZ] = getTokenWorldTarget(visualTileId, slotIndex)
  const currentPosRef = useRef(new THREE.Vector3(targetX, 0.25, targetZ))
  const hopProgressRef = useRef(1)
  const lastTargetRef = useRef(`${targetX.toFixed(2)},${targetZ.toFixed(2)}`)

  useFrame((state, delta) => {
    const group = groupRef.current
    if (!group) return

    const key = `${targetX.toFixed(2)},${targetZ.toFixed(2)}`
    if (key !== lastTargetRef.current) {
      lastTargetRef.current = key
      hopProgressRef.current = 0
    }

    const dt = Math.min(delta, 0.1)
    const lerpSpeed = 1 - Math.exp(-16 * dt)
    currentPosRef.current.x = THREE.MathUtils.lerp(currentPosRef.current.x, targetX, lerpSpeed)
    currentPosRef.current.z = THREE.MathUtils.lerp(currentPosRef.current.z, targetZ, lerpSpeed)

    const dist = Math.hypot(targetX - currentPosRef.current.x, targetZ - currentPosRef.current.z)
    let hopY = 0
    if (dist > 0.03) {
      hopProgressRef.current = Math.min(1, hopProgressRef.current + dt * 6.5)
      hopY = Math.sin(hopProgressRef.current * Math.PI) * 0.55
    } else {
      hopProgressRef.current = 1
    }

    const idleBob = isCurrentTurn && !player.bankrupt ? Math.sin(state.clock.elapsedTime * 4) * 0.04 : 0
    group.position.set(currentPosRef.current.x, 0.25 + hopY + idleBob, currentPosRef.current.z)

    if (player.bankrupt) {
      group.scale.setScalar(0.55)
      group.rotation.z = 0.65
    } else {
      group.scale.setScalar(1)
      group.rotation.z = 0
    }

    if (haloRef.current && isCurrentTurn && !player.bankrupt) {
      const pulse = 1 + Math.sin(state.clock.elapsedTime * 5) * 0.12
      haloRef.current.scale.set(pulse, pulse, 1)
    }
  })

  return (
    <group ref={groupRef} position={[targetX, 0.25, targetZ]}>
      {isCurrentTurn && !player.bankrupt && (
        <mesh ref={haloRef} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.28, 0.37, 24]} />
          <meshStandardMaterial
            color={player.color}
            emissive={player.color}
            emissiveIntensity={0.85}
            transparent
            opacity={0.9}
          />
        </mesh>
      )}
      {player.inJail && !player.bankrupt && <JailCage3D />}
      <HopParticles triggerKey={`${visualTileId}`} color={player.color} />
      <TokenModel shape={player.token} color={player.color} />
      {emote && (
        <Html
          position={[0, 1.32, 0]}
          center
          zIndexRange={[25, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div className="flex items-center gap-2 whitespace-nowrap rounded-2xl border-[3px] border-slate-900 bg-gradient-to-br from-amber-100 via-white to-sky-50 px-3.5 py-2 text-slate-950 shadow-2xl ring-2 ring-amber-300/80">
            <span className="text-3xl leading-none">{emote.text}</span>
            {emote.caption && (
              <span className="max-w-[190px] truncate font-display text-sm font-black">
                {emote.caption}
              </span>
            )}
          </div>
        </Html>
      )}
    </group>
  )
}
