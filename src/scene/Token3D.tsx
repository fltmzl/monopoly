import { useEffect, useMemo, useRef, useState, type MutableRefObject, type RefObject } from 'react'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { withAssetVersion } from '../assetUrl'
import { getBoardSize, type Player, type TokenShape } from '../engine'
import { useGameStore } from '../store/gameStore'
import { sampleAirportFlightFrame } from './AirportFlight3DFX'
import { getTokenWorldTarget } from './boardLayout'
import { registerManagedTexture } from './boardTextures'
import { ElephantTokenModel } from './ElephantToken3D'
import { MythicPawnAura3D } from './MythicPawnAura3D'

export interface TokenMotionState {
  dx: number
  dz: number
  dist: number
  isMoving: boolean
  moveBlend: number
  hopProgress: number
  isCurrentTurn: boolean
  inJail: boolean
  bankrupt: boolean
  slotSeed: number
  hasNearbyPlayer?: boolean
  hasSameTilePlayer?: boolean
  nearbyTargetYaw?: number
}

function shortestAngleDiff(current: number, target: number): number {
  let diff = (target - current) % (Math.PI * 2)
  if (diff > Math.PI) diff -= Math.PI * 2
  if (diff < -Math.PI) diff += Math.PI * 2
  return diff
}

function lerpAngle(current: number, target: number, alpha: number): number {
  return current + shortestAngleDiff(current, target) * alpha
}

const CUSTOM_MOTION_TOKENS = new Set<TokenShape>([
  'plane',
  'car',
  'turban',
  'ship',
  'rocket',
  'cat',
  'mouse',
  'crown',
  'gem',
  'hat',
  'pig',
  'caping',
  'cowboy',
  'barbie',
  'lion',
  'monkey',
  'supra',
  'shinchan',
  'elephant',
])

function PlaneTokenModel({
  color,
  motionRef,
}: {
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  const airframeRef = useRef<THREE.Group>(null)
  const poleRef = useRef<THREE.Mesh>(null)
  const flameLeftRef = useRef<THREE.Group>(null)
  const flameRightRef = useRef<THREE.Group>(null)
  const yawRef = useRef(0.35)

  useFrame((state, delta) => {
    const airframe = airframeRef.current
    if (!airframe) return

    if (airframe.rotation.order !== 'YZX') {
      airframe.rotation.order = 'YZX'
    }

    const m = motionRef?.current
    const dt = Math.min(delta, 0.1)
    const t = state.clock.elapsedTime
    const seed = m?.slotSeed ?? 0
    const blend = m?.moveBlend ?? 0
    const isTurn = m?.isCurrentTurn ?? false
    const inJail = m?.inJail ?? false
    const bankrupt = m?.bankrupt ?? false

    if (bankrupt) {
      airframe.position.set(0, 0.24, 0)
      airframe.rotation.set(0.15, yawRef.current, -0.25)
      if (poleRef.current) poleRef.current.scale.set(1, 0.75, 1)
      if (flameLeftRef.current) flameLeftRef.current.visible = false
      if (flameRightRef.current) flameRightRef.current.visible = false
      return
    }

    // Smooth yaw heading into movement direction (+X is plane nose)
    let yawDiff = 0
    if (m && m.dist > 0.06) {
      const targetYaw = Math.atan2(-m.dz, m.dx)
      const nextYaw = lerpAngle(yawRef.current, targetYaw, 1 - Math.exp(-14 * dt))
      yawDiff = nextYaw - yawRef.current
      yawRef.current = nextYaw
    } else {
      yawRef.current = lerpAngle(yawRef.current, 0.35, 1 - Math.exp(-4 * dt))
    }

    // Idle hover + gentle air banking (calmer if jailed)
    const idleAmp = inJail ? 0.01 : isTurn ? 0.032 : 0.016
    const idleHover = Math.sin(t * 2.5 + seed) * idleAmp
    const idleRoll = inJail ? 0 : Math.sin(t * 1.6 + seed) * (isTurn ? 0.085 : 0.045)
    const idlePitch = inJail ? 0 : Math.cos(t * 2.0 + seed) * (isTurn ? 0.045 : 0.02)

    // Continuous cruise flight with lively lateral bank/weave & vertical wave
    const cruiseLift = blend * 0.54
    const climbDelta = (m?.isMoving ? 1 : 0) - blend
    const flightBobY = Math.sin(t * 5.2 + seed) * 0.075 * blend
    const flightSwayPitch = Math.cos(t * 5.2 + seed) * 0.095 * blend
    const flightSwayRoll = Math.sin(t * 3.8 + seed) * 0.22 * blend
    const lateralSway = Math.sin(t * 3.8 + seed - 0.5) * 0.055 * blend
    const swayX = Math.sin(yawRef.current) * lateralSway
    const swayZ = Math.cos(yawRef.current) * lateralSway

    const flightPitch = THREE.MathUtils.clamp(climbDelta * 0.42, -0.28, 0.34) + flightSwayPitch
    const turnBank = THREE.MathUtils.clamp(yawDiff * 2.6, -0.45, 0.45)
    const flightRoll = turnBank * blend + flightSwayRoll

    airframe.position.set(
      swayX,
      0.292 + idleHover * (1 - blend * 0.7) + cruiseLift + flightBobY,
      swayZ,
    )
    airframe.rotation.set(
      idleRoll * (1 - blend) + flightRoll,
      yawRef.current,
      idlePitch * (1 - blend) + flightPitch,
    )

    // Retract support pole smoothly while plane is airborne
    if (poleRef.current) {
      const targetPoleScale = THREE.MathUtils.lerp(1, 0.22, blend)
      poleRef.current.scale.y = THREE.MathUtils.lerp(
        poleRef.current.scale.y,
        targetPoleScale,
        1 - Math.exp(-12 * dt),
      )
      poleRef.current.position.y = 0.068 + 0.09 * poleRef.current.scale.y
    }

    // Dual turbine afterburner pulse
    const flicker = 0.88 + Math.sin(t * 34 + seed) * 0.16
    const flameLen = (inJail ? 0.18 : 0.42 + blend * 1.45) * flicker
    const flameRad = 0.72 + blend * 0.55
    for (const flame of [flameLeftRef.current, flameRightRef.current]) {
      if (!flame) continue
      flame.visible = !inJail
      flame.scale.set(flameRad, flameLen, flameRad)
    }
  })

  return (
    <group>
      {/* Sleek display stand grounded on tile */}
      <mesh position={[0, 0.036, 0]} castShadow>
        <cylinderGeometry args={[0.185, 0.22, 0.056, 36]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.064, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.186, 0.012, 16, 36]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.25} roughness={0.3} />
      </mesh>
      <mesh ref={poleRef} position={[-0.015, 0.158, 0]} castShadow>
        <cylinderGeometry args={[0.024, 0.042, 0.18, 20]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.65} roughness={0.22} />
      </mesh>

      {/* Animated jet airframe (hovers in idle, banks & flies along heading when moving) */}
      <group ref={airframeRef} position={[0, 0.292, 0]}>
        {/* Streamlined fuselage & pointed radome nose */}
        <mesh position={[0, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <capsuleGeometry args={[0.068, 0.26, 16, 28]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.18} metalness={0.15} />
        </mesh>
        <mesh position={[0.195, 0, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
          <coneGeometry args={[0.056, 0.1, 28]} />
          <meshStandardMaterial color={color} roughness={0.25} />
        </mesh>
        {/* Glossy cockpit canopy */}
        <mesh position={[0.11, 0.043, 0]} scale={[1.35, 0.72, 0.85]}>
          <sphereGeometry args={[0.046, 20, 16]} />
          <meshPhysicalMaterial color="#0284c7" roughness={0.08} metalness={0.2} clearcoat={1} />
        </mesh>

        {/* Smooth swept wings + underwing jet turbines + afterburners */}
        <mesh position={[0.01, -0.01, 0.13]} rotation={[Math.PI / 2, 0, 0.28]} scale={[0.9, 1.35, 0.22]} castShadow>
          <sphereGeometry args={[0.14, 24, 16]} />
          <meshStandardMaterial color={color} roughness={0.25} />
        </mesh>
        <mesh position={[0.01, -0.01, -0.13]} rotation={[Math.PI / 2, 0, -0.28]} scale={[0.9, 1.35, 0.22]} castShadow>
          <sphereGeometry args={[0.14, 24, 16]} />
          <meshStandardMaterial color={color} roughness={0.25} />
        </mesh>
        <mesh position={[0.03, -0.047, 0.125]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.025, 0.022, 0.09, 20]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.25} />
        </mesh>
        <mesh position={[0.03, -0.047, -0.125]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.025, 0.022, 0.09, 20]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.25} />
        </mesh>

        {/* Twin turbine exhaust flames */}
        <group ref={flameLeftRef} position={[-0.02, -0.047, 0.125]} rotation={[0, 0, Math.PI / 2]}>
          <mesh position={[0, 0.03, 0]}>
            <coneGeometry args={[0.022, 0.07, 14]} />
            <meshBasicMaterial color="#fb923c" transparent opacity={0.85} />
          </mesh>
          <mesh position={[0, 0.022, 0]}>
            <coneGeometry args={[0.012, 0.048, 12]} />
            <meshBasicMaterial color="#fef08a" />
          </mesh>
        </group>
        <group ref={flameRightRef} position={[-0.02, -0.047, -0.125]} rotation={[0, 0, Math.PI / 2]}>
          <mesh position={[0, 0.03, 0]}>
            <coneGeometry args={[0.022, 0.07, 14]} />
            <meshBasicMaterial color="#fb923c" transparent opacity={0.85} />
          </mesh>
          <mesh position={[0, 0.022, 0]}>
            <coneGeometry args={[0.012, 0.048, 12]} />
            <meshBasicMaterial color="#fef08a" />
          </mesh>
        </group>

        {/* Swept tail fin & horizontal stabilizers */}
        <mesh position={[-0.145, 0.09, 0]} rotation={[0, 0, 0.35]} scale={[0.9, 1.4, 0.24]} castShadow>
          <sphereGeometry args={[0.075, 20, 16]} />
          <meshStandardMaterial color={color} roughness={0.25} />
        </mesh>
        <mesh position={[-0.145, 0.01, 0]} scale={[0.65, 0.18, 1.4]} castShadow>
          <sphereGeometry args={[0.085, 20, 14]} />
          <meshStandardMaterial color={color} roughness={0.28} />
        </mesh>
      </group>
    </group>
  )
}

function CarTokenModel({
  color,
  motionRef,
}: {
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  const carRootRef = useRef<THREE.Group>(null)
  const chassisRef = useRef<THREE.Group>(null)
  const frontSteerRefs = useRef<(THREE.Group | null)[]>([null, null])
  const wheelSpinRefs = useRef<(THREE.Group | null)[]>([null, null, null, null])
  const exhaustLeftRef = useRef<THREE.Group>(null)
  const exhaustRightRef = useRef<THREE.Group>(null)
  const yawRef = useRef(0.35)
  const steerRef = useRef(0)
  const spinAngleRef = useRef(0)

  useFrame((state, delta) => {
    const carRoot = carRootRef.current
    const chassis = chassisRef.current
    if (!carRoot || !chassis) return

    const m = motionRef?.current
    const dt = Math.min(delta, 0.1)
    const t = state.clock.elapsedTime
    const seed = m?.slotSeed ?? 0
    const blend = m?.moveBlend ?? 0
    const isTurn = m?.isCurrentTurn ?? false
    const inJail = m?.inJail ?? false
    const bankrupt = m?.bankrupt ?? false

    if (bankrupt) {
      carRoot.position.set(0, 0, 0)
      carRoot.rotation.set(0, yawRef.current, 0)
      chassis.position.set(0, -0.015, 0)
      chassis.rotation.set(-0.14, 0, -0.07)
      for (const fg of frontSteerRefs.current) {
        if (fg) fg.rotation.y = 0
      }
      if (exhaustLeftRef.current) exhaustLeftRef.current.visible = false
      if (exhaustRightRef.current) exhaustRightRef.current.visible = false
      return
    }

    // Smooth yaw heading into movement direction (+X is racecar nose)
    let yawDiff = 0
    if (m && m.dist > 0.06) {
      const targetYaw = Math.atan2(-m.dz, m.dx)
      const alpha = 1 - Math.exp(-14 * dt)
      yawDiff = shortestAngleDiff(yawRef.current, targetYaw) * alpha
      yawRef.current += yawDiff
    } else {
      yawRef.current = lerpAngle(yawRef.current, 0.35, 1 - Math.exp(-4 * dt))
    }

    // Arrogant S-curve swerve weave & lateral drift while cruising (fades smoothly to 0 on park)
    const swervePhase = t * 4.4 + seed
    const swerveYaw = Math.sin(swervePhase) * 0.24 * blend
    const swerveDrift = Math.sin(swervePhase - 0.55) * 0.068 * blend
    const driftX = Math.sin(yawRef.current) * swerveDrift
    const driftZ = Math.cos(yawRef.current) * swerveDrift
    carRoot.position.set(driftX, 0, driftZ)
    carRoot.rotation.set(0, yawRef.current + swerveYaw, 0)

    // Front wheel steering follows cornering + arrogant weave carve, while all 4 slicks spin forward
    const swerveSteer = Math.cos(swervePhase) * 0.34 * blend
    const targetSteer =
      m && m.dist > 0.06
        ? THREE.MathUtils.clamp(yawDiff * 4.5 + swerveSteer, -0.48, 0.48)
        : 0
    steerRef.current = THREE.MathUtils.lerp(steerRef.current, targetSteer, 1 - Math.exp(-16 * dt))
    for (const fg of frontSteerRefs.current) {
      if (fg) fg.rotation.y = steerRef.current
    }

    if (blend > 0.005) {
      spinAngleRef.current += dt * (3.0 + blend * 20.0) * blend
    }
    for (const wg of wheelSpinRefs.current) {
      if (wg) wg.rotation.z = -spinAngleRef.current
    }

    // Idle racing-engine purr + impatient throttle pulse vs aggressive suspension squat, body roll & weave lean
    const idleAmp = inJail ? 0.3 : isTurn ? 1.35 : 0.65
    const throttlePulse = !inJail && isTurn ? Math.pow(Math.max(0, Math.sin(t * 2.4 + seed)), 6) : 0
    const enginePurr = Math.sin(t * 32 + seed) * 0.0024 * idleAmp
    const idleBreath = Math.sin(t * 3.6 + seed) * 0.0045 * idleAmp
    const idleRoll = inJail ? 0 : Math.sin(t * 2.2 + seed) * (isTurn ? 0.028 : 0.01) + throttlePulse * 0.025
    const idlePitch = inJail ? 0 : Math.cos(t * 3.6 + seed) * (isTurn ? 0.018 : 0.008) + throttlePulse * 0.032

    const roadBounce = (Math.sin(t * 16 + seed) * 0.0075 + Math.sin(t * 7.0 + seed) * 0.0055) * blend
    const swerveRoll = Math.cos(swervePhase) * 0.11 * blend
    const driveSwayPitch = Math.cos(t * 16 + seed) * 0.022 * blend
    const climbDelta = (m?.isMoving ? 1 : 0) - blend
    const accelPitch = THREE.MathUtils.clamp(climbDelta * 0.25, -0.14, 0.18)
    const turnRoll = THREE.MathUtils.clamp(yawDiff * 2.9, -0.28, 0.28) * blend

    chassis.position.set(
      0,
      enginePurr * (1 - blend * 0.35) + idleBreath * (1 - blend * 0.5) + roadBounce,
      0,
    )
    chassis.rotation.set(
      idleRoll * (1 - blend) + turnRoll + swerveRoll,
      0,
      idlePitch * (1 - blend) + accelPitch + driveSwayPitch,
    )

    // Twin racing exhaust afterburner flare on throttle idle & high-speed weave
    const showExhaust = !inJail && (isTurn || blend > 0.05)
    const exhaustFlicker = 0.85 + Math.sin(t * 36 + seed) * 0.22
    const exhaustLen = ((isTurn ? 0.4 + throttlePulse * 0.55 : 0.14) + blend * 1.35) * exhaustFlicker
    const exhaustRad = 0.78 + blend * 0.5 + throttlePulse * 0.25
    for (const ex of [exhaustLeftRef.current, exhaustRightRef.current]) {
      if (!ex) continue
      ex.visible = showExhaust
      ex.scale.set(exhaustRad, exhaustLen, exhaustRad)
    }
  })

  const wheelConfigs: Array<{ pos: [number, number, number]; frontIndex: number | null }> = [
    { pos: [-0.145, 0.068, 0.142], frontIndex: null },
    { pos: [0.148, 0.068, 0.138], frontIndex: 0 },
    { pos: [-0.145, 0.068, -0.142], frontIndex: null },
    { pos: [0.148, 0.068, -0.138], frontIndex: 1 },
  ]

  return (
    <group>
      {/* Sleek circular pit-pad grounded on tile */}
      <mesh position={[0, 0.02, 0]} castShadow>
        <cylinderGeometry args={[0.245, 0.26, 0.024, 40]} />
        <meshStandardMaterial color="#0f172a" roughness={0.62} />
      </mesh>
      <mesh position={[0, 0.032, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.242, 0.008, 12, 40]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.25} roughness={0.3} />
      </mesh>

      <group ref={carRootRef}>
        {/* Animated low-slung GT / racing supercar chassis */}
        <group ref={chassisRef}>
          {/* Carbon fiber aero undertray & side skirts */}
          <mesh position={[0.005, 0.066, 0]} castShadow>
            <boxGeometry args={[0.47, 0.024, 0.285]} />
            <meshStandardMaterial color="#0f172a" metalness={0.45} roughness={0.45} />
          </mesh>
          {/* Protruding shark front aero splitter lip */}
          <mesh position={[0.242, 0.064, 0]} scale={[0.7, 0.24, 1.55]} castShadow>
            <cylinderGeometry args={[0.09, 0.105, 0.055, 24]} />
            <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.35} />
          </mesh>
          <mesh position={[0.246, 0.073, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <capsuleGeometry args={[0.007, 0.21, 8, 14]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.22} roughness={0.25} />
          </mesh>

          {/* Low wide sculpted aerodynamic supercar monocoque body */}
          <mesh position={[-0.005, 0.106, 0]} scale={[1.88, 0.38, 1.05]} castShadow>
            <sphereGeometry args={[0.145, 34, 22]} />
            <meshStandardMaterial color={color} metalness={0.45} roughness={0.16} />
          </mesh>
          {/* Sloped aggressive nose hood */}
          <mesh position={[0.145, 0.102, 0]} rotation={[0, 0, -0.14]} scale={[1.15, 0.36, 0.92]} castShadow>
            <sphereGeometry args={[0.115, 28, 18]} />
            <meshStandardMaterial color={color} metalness={0.45} roughness={0.16} />
          </mesh>
          {/* Twin crisp white racing stripes over hood & roof */}
          <mesh position={[0.135, 0.135, 0.022]} rotation={[0, 0, -0.14]}>
            <boxGeometry args={[0.16, 0.008, 0.02]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.2} />
          </mesh>
          <mesh position={[0.135, 0.135, -0.022]} rotation={[0, 0, -0.14]}>
            <boxGeometry args={[0.16, 0.008, 0.02]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.2} />
          </mesh>

          {/* Muscular flared wheel-arch haunches (front & rear) */}
          {[
            [-0.145, 0.108, 0.115],
            [-0.145, 0.108, -0.115],
            [0.145, 0.102, 0.11],
            [0.145, 0.102, -0.11],
          ].map(([fx, fy, fz], idx) => (
            <mesh key={`fender-${idx}`} position={[fx, fy, fz]} scale={[1.15, 0.62, 0.62]} castShadow>
              <sphereGeometry args={[0.072, 20, 14]} />
              <meshStandardMaterial color={color} metalness={0.45} roughness={0.18} />
            </mesh>
          ))}

          {/* Dark sculpted side air intakes */}
          <mesh position={[-0.03, 0.106, 0.136]} rotation={[0, 0.12, 0]}>
            <boxGeometry args={[0.095, 0.038, 0.018]} />
            <meshStandardMaterial color="#0f172a" roughness={0.5} />
          </mesh>
          <mesh position={[-0.03, 0.106, -0.136]} rotation={[0, -0.12, 0]}>
            <boxGeometry args={[0.095, 0.038, 0.018]} />
            <meshStandardMaterial color="#0f172a" roughness={0.5} />
          </mesh>

          {/* Sleek teardrop smoked-glass racing canopy & roof air scoop */}
          <mesh position={[-0.018, 0.172, 0]} scale={[1.38, 0.56, 0.88]} castShadow>
            <sphereGeometry args={[0.105, 32, 22]} />
            <meshPhysicalMaterial color="#0f172a" roughness={0.06} metalness={0.25} clearcoat={1} />
          </mesh>
          <mesh position={[0.02, 0.17, 0]} scale={[1.1, 0.52, 0.82]}>
            <sphereGeometry args={[0.092, 24, 16]} />
            <meshPhysicalMaterial color="#38bdf8" roughness={0.08} metalness={0.15} clearcoat={1} />
          </mesh>
          {/* Roof air intake scoop */}
          <mesh position={[-0.045, 0.222, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <capsuleGeometry args={[0.018, 0.055, 8, 14]} />
            <meshStandardMaterial color={color} metalness={0.45} roughness={0.18} />
          </mesh>
          {/* Sleek aerodynamic side mirrors */}
          <mesh position={[0.055, 0.15, 0.138]} rotation={[0, -0.25, 0]}>
            <boxGeometry args={[0.028, 0.016, 0.034]} />
            <meshStandardMaterial color={color} metalness={0.4} roughness={0.22} />
          </mesh>
          <mesh position={[0.055, 0.15, -0.138]} rotation={[0, 0.25, 0]}>
            <boxGeometry args={[0.028, 0.016, 0.034]} />
            <meshStandardMaterial color={color} metalness={0.4} roughness={0.22} />
          </mesh>

          {/* Mid-rear engine louver slats */}
          {[-0.105, -0.135, -0.165].map((lx, idx) => (
            <mesh key={`louver-${idx}`} position={[lx, 0.152 - idx * 0.008, 0]}>
              <boxGeometry args={[0.014, 0.01, 0.11]} />
              <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.35} />
            </mesh>
          ))}

          {/* Elevated GT carbon-fiber racing rear wing + pylons + endplates */}
          <mesh position={[-0.205, 0.18, 0.055]} rotation={[0, 0, 0.18]} castShadow>
            <boxGeometry args={[0.028, 0.085, 0.012]} />
            <meshStandardMaterial color="#0f172a" metalness={0.5} roughness={0.3} />
          </mesh>
          <mesh position={[-0.205, 0.18, -0.055]} rotation={[0, 0, 0.18]} castShadow>
            <boxGeometry args={[0.028, 0.085, 0.012]} />
            <meshStandardMaterial color="#0f172a" metalness={0.5} roughness={0.3} />
          </mesh>
          <mesh position={[-0.225, 0.224, 0]} rotation={[0, 0, -0.14]} castShadow>
            <boxGeometry args={[0.068, 0.014, 0.305]} />
            <meshStandardMaterial color="#0f172a" metalness={0.45} roughness={0.28} />
          </mesh>
          <mesh position={[-0.225, 0.224, 0.154]} rotation={[0, 0, -0.08]} castShadow>
            <boxGeometry args={[0.085, 0.046, 0.01]} />
            <meshStandardMaterial color={color} metalness={0.4} roughness={0.2} />
          </mesh>
          <mesh position={[-0.225, 0.224, -0.154]} rotation={[0, 0, -0.08]} castShadow>
            <boxGeometry args={[0.085, 0.046, 0.01]} />
            <meshStandardMaterial color={color} metalness={0.4} roughness={0.2} />
          </mesh>

          {/* Sharp angled LED racing headlights & wide LED taillight blades */}
          <mesh position={[0.232, 0.104, 0.072]} rotation={[0, -0.35, 0]}>
            <boxGeometry args={[0.03, 0.014, 0.046]} />
            <meshBasicMaterial color="#fef9c3" />
          </mesh>
          <mesh position={[0.232, 0.104, -0.072]} rotation={[0, 0.35, 0]}>
            <boxGeometry args={[0.03, 0.014, 0.046]} />
            <meshBasicMaterial color="#fef9c3" />
          </mesh>
          <mesh position={[-0.242, 0.122, 0.07]}>
            <boxGeometry args={[0.016, 0.014, 0.054]} />
            <meshBasicMaterial color="#ef4444" />
          </mesh>
          <mesh position={[-0.242, 0.122, -0.07]}>
            <boxGeometry args={[0.016, 0.014, 0.054]} />
            <meshBasicMaterial color="#ef4444" />
          </mesh>

          {/* Rear diffuser fins + twin large chrome exhaust pipes & afterburner pops */}
          <mesh position={[-0.245, 0.084, 0.048]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.015, 0.017, 0.04, 16]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.18} />
          </mesh>
          <mesh position={[-0.245, 0.084, -0.048]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.015, 0.017, 0.04, 16]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.18} />
          </mesh>
          <group ref={exhaustLeftRef} position={[-0.268, 0.084, 0.048]} rotation={[0, 0, Math.PI / 2]}>
            <mesh position={[0, 0.026, 0]}>
              <coneGeometry args={[0.019, 0.062, 14]} />
              <meshBasicMaterial color="#fb923c" transparent opacity={0.85} />
            </mesh>
            <mesh position={[0, 0.019, 0]}>
              <coneGeometry args={[0.01, 0.04, 12]} />
              <meshBasicMaterial color="#fef08a" />
            </mesh>
          </group>
          <group ref={exhaustRightRef} position={[-0.268, 0.084, -0.048]} rotation={[0, 0, Math.PI / 2]}>
            <mesh position={[0, 0.026, 0]}>
              <coneGeometry args={[0.019, 0.062, 14]} />
              <meshBasicMaterial color="#fb923c" transparent opacity={0.85} />
            </mesh>
            <mesh position={[0, 0.019, 0]}>
              <coneGeometry args={[0.01, 0.04, 12]} />
              <meshBasicMaterial color="#fef08a" />
            </mesh>
          </group>
        </group>

        {/* 4 wide low-profile racing slicks with multi-spoke rims & center-lock nuts */}
        {wheelConfigs.map(({ pos, frontIndex }, idx) => (
          <group
            key={idx}
            position={pos}
            ref={(el) => {
              if (frontIndex !== null) {
                frontSteerRefs.current[frontIndex] = el
              }
            }}
          >
            <group
              ref={(el) => {
                wheelSpinRefs.current[idx] = el
              }}
            >
              <mesh castShadow>
                <torusGeometry args={[0.048, 0.024, 18, 30]} />
                <meshStandardMaterial color="#090d16" roughness={0.85} />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.036, 0.036, 0.044, 22]} />
                <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.22} />
              </mesh>
              {[0, Math.PI / 3, (Math.PI * 2) / 3].map((spokeAngle, sIdx) => (
                <mesh key={sIdx} rotation={[0, 0, spokeAngle]}>
                  <boxGeometry args={[0.064, 0.008, 0.046]} />
                  <meshStandardMaterial color="#e2e8f0" metalness={0.75} roughness={0.2} />
                </mesh>
              ))}
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.012, 0.012, 0.05, 14]} />
                <meshStandardMaterial color={color} metalness={0.5} roughness={0.22} />
              </mesh>
            </group>
          </group>
        ))}
      </group>
    </group>
  )
}

function TurbanTokenModel({
  color,
  motionRef,
}: {
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  const bodyRef = useRef<THREE.Group>(null)
  const headRef = useRef<THREE.Group>(null)
  const tailRef = useRef<THREE.Group>(null)
  const yawRef = useRef(0.3)

  useFrame((state, delta) => {
    const body = bodyRef.current
    const head = headRef.current
    if (!body || !head) return

    const m = motionRef?.current
    const dt = Math.min(delta, 0.1)
    const t = state.clock.elapsedTime
    const seed = m?.slotSeed ?? 0
    const blend = m?.moveBlend ?? 0
    const isTurn = m?.isCurrentTurn ?? false
    const inJail = m?.inJail ?? false
    const bankrupt = m?.bankrupt ?? false

    if (bankrupt) {
      body.position.set(0, 0.02, 0)
      body.rotation.set(0.35, yawRef.current, 0.42)
      head.rotation.set(0.28, 0, 0.12)
      if (tailRef.current) tailRef.current.rotation.set(0, 0, 0)
      return
    }

    // Smooth yaw heading into movement direction (+Z is Sorban character front)
    let yawDiff = 0
    if (m && m.dist > 0.06) {
      const targetYaw = Math.atan2(m.dx, m.dz)
      const alpha = 1 - Math.exp(-13 * dt)
      yawDiff = shortestAngleDiff(yawRef.current, targetYaw) * alpha
      yawRef.current += yawDiff
    } else {
      yawRef.current = lerpAngle(yawRef.current, 0.3, 1 - Math.exp(-4 * dt))
    }

    // Idle breathing, dignified nod & gentle stance sway vs brisk charismatic walking stride
    const idleAmp = inJail ? 0.35 : isTurn ? 1.25 : 0.7
    const idleBreathY = Math.sin(t * 2.4 + seed) * 0.008 * idleAmp
    const idleSwayRoll = inJail ? 0 : Math.sin(t * 1.35 + seed) * (isTurn ? 0.045 : 0.02)
    const nodPulse = !inJail && isTurn ? Math.pow(Math.max(0, Math.sin(t * 1.4 + seed)), 6) * 0.14 : 0

    const stridePhase = t * 11.5 + seed
    const walkBounce = Math.abs(Math.sin(stridePhase)) * 0.058 * blend
    const walkWaddleRoll = Math.sin(stridePhase) * 0.14 * blend
    const walkStepTwist = Math.cos(stridePhase) * 0.12 * blend
    const walkLeanForward = 0.18 * blend

    body.position.set(0, idleBreathY * (1 - blend * 0.5) + walkBounce, 0)
    body.rotation.set(
      walkLeanForward,
      yawRef.current + walkStepTwist,
      idleSwayRoll * (1 - blend) + walkWaddleRoll,
    )

    // Head glances smoothly, nods with authority on turn, and stays upright/balanced while striding
    const headIdleYaw = inJail ? 0 : Math.sin(t * 1.15 + seed) * (isTurn ? 0.18 : 0.08)
    const headIdlePitch = Math.sin(t * 2.1 + seed) * 0.045 * idleAmp + nodPulse
    const headTurnLook = THREE.MathUtils.clamp(yawDiff * 2.2, -0.35, 0.35) * blend
    const headWalkBob = Math.sin(stridePhase * 2) * 0.055 * blend
    const headCounterRoll = -Math.sin(stridePhase) * 0.065 * blend

    head.rotation.set(
      headIdlePitch * (1 - blend) - walkLeanForward * 0.45 + headWalkBob,
      headIdleYaw * (1 - blend) + headTurnLook,
      headCounterRoll,
    )

    // Flowing ekor sorban cloth streams backward & billows with every step
    if (tailRef.current) {
      const tailIdleZ = inJail ? 0 : Math.sin(t * 2.3 + seed) * 0.06
      const tailIdleX = inJail ? 0 : Math.cos(t * 1.8 + seed) * 0.04
      const tailWalkX = 0.32 * blend + Math.cos(stridePhase) * 0.11 * blend
      const tailWalkZ = Math.sin(stridePhase) * 0.16 * blend
      tailRef.current.rotation.set(
        tailIdleX * (1 - blend) + tailWalkX,
        0,
        tailIdleZ * (1 - blend) + tailWalkZ,
      )
    }
  })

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
      {/* Sleek pedestal & player-colored identification ring grounded on tile */}
      <mesh position={[0, 0.036, 0]} castShadow>
        <cylinderGeometry args={[0.21, 0.24, 0.064, 32]} />
        <meshStandardMaterial color="#1e293b" metalness={0.35} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.069, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.212, 0.015, 16, 36]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.25} roughness={0.3} />
      </mesh>

      <group ref={bodyRef}>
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

        {/* Expressive animated head + sorban pivoted at neck */}
        <group ref={headRef} position={[0, 0.21, 0]}>
          {/* Smooth sculpted head & hairline */}
          <mesh position={[0, 0.075, 0]} scale={[0.93, 1.07, 1.0]} castShadow>
            <sphereGeometry args={[0.138, 32, 24]} />
            <meshStandardMaterial color="#e3b28e" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.116, -0.008]} scale={[0.95, 0.92, 0.98]}>
            <sphereGeometry args={[0.134, 28, 20]} />
            <meshStandardMaterial color="#1e293b" roughness={0.78} />
          </mesh>

          {/* Smooth ears */}
          <mesh position={[-0.13, 0.068, -0.008]} scale={[0.52, 0.95, 0.75]} castShadow>
            <sphereGeometry args={[0.03, 16, 12]} />
            <meshStandardMaterial color="#d8a079" roughness={0.55} />
          </mesh>
          <mesh position={[0.13, 0.068, -0.008]} scale={[0.52, 0.95, 0.75]} castShadow>
            <sphereGeometry args={[0.03, 16, 12]} />
            <meshStandardMaterial color="#d8a079" roughness={0.55} />
          </mesh>

          {/* Sculpted nose */}
          <mesh position={[0, 0.064, 0.138]} scale={[0.8, 1.15, 1.05]} castShadow>
            <sphereGeometry args={[0.022, 16, 14]} />
            <meshStandardMaterial color="#d8a079" roughness={0.52} />
          </mesh>

          {/* Eyes with glossy catchlights & dark arched brows */}
          <mesh position={[-0.047, 0.092, 0.123]}>
            <sphereGeometry args={[0.02, 16, 14]} />
            <meshStandardMaterial color="#0f172a" roughness={0.12} />
          </mesh>
          <mesh position={[0.047, 0.092, 0.123]}>
            <sphereGeometry args={[0.02, 16, 14]} />
            <meshStandardMaterial color="#0f172a" roughness={0.12} />
          </mesh>
          <mesh position={[-0.042, 0.099, 0.141]}>
            <sphereGeometry args={[0.0065, 10, 10]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0.052, 0.099, 0.141]}>
            <sphereGeometry args={[0.0065, 10, 10]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[-0.048, 0.123, 0.126]} rotation={[0, 0, 1.38]}>
            <capsuleGeometry args={[0.0085, 0.032, 8, 12]} />
            <meshStandardMaterial color="#1e293b" roughness={0.75} />
          </mesh>
          <mesh position={[0.048, 0.123, 0.126]} rotation={[0, 0, -1.38]}>
            <capsuleGeometry args={[0.0085, 0.032, 8, 12]} />
            <meshStandardMaterial color="#1e293b" roughness={0.75} />
          </mesh>

          {/* Subtle jawline stubble, mouth & neat thin mustache */}
          <mesh position={[0, 0.026, 0.015]} rotation={[Math.PI / 2 + 0.44, 0, 0]}>
            <torusGeometry args={[0.11, 0.008, 16, 36, Math.PI]} />
            <meshStandardMaterial color="#334155" roughness={0.82} />
          </mesh>
          <mesh position={[-0.11, 0.068, 0.018]} rotation={[0.25, 0, 0.16]}>
            <capsuleGeometry args={[0.006, 0.042, 8, 12]} />
            <meshStandardMaterial color="#334155" roughness={0.82} />
          </mesh>
          <mesh position={[0.11, 0.068, 0.018]} rotation={[0.25, 0, -0.16]}>
            <capsuleGeometry args={[0.006, 0.042, 8, 12]} />
            <meshStandardMaterial color="#334155" roughness={0.82} />
          </mesh>
          <mesh position={[0, -0.038, 0.095]} scale={[1.0, 0.5, 0.6]}>
            <sphereGeometry args={[0.022, 16, 12]} />
            <meshStandardMaterial color="#334155" roughness={0.82} />
          </mesh>
          <mesh position={[0, 0.004, 0.125]} rotation={[0, 0, Math.PI / 2]}>
            <capsuleGeometry args={[0.006, 0.024, 8, 12]} />
            <meshStandardMaterial color="#b57456" roughness={0.58} />
          </mesh>
          <mesh position={[-0.023, 0.026, 0.13]} rotation={[0.12, 0.18, 1.32]}>
            <capsuleGeometry args={[0.0075, 0.024, 10, 14]} />
            <meshStandardMaterial color="#1e293b" roughness={0.75} />
          </mesh>
          <mesh position={[0.023, 0.026, 0.13]} rotation={[0.12, -0.18, -1.32]}>
            <capsuleGeometry args={[0.0075, 0.024, 10, 14]} />
            <meshStandardMaterial color="#1e293b" roughness={0.75} />
          </mesh>

          {/* Authentic white tightly-wrapped sorban with subtle player-colored coil accents */}
          <group position={[0, 0.188, -0.014]} rotation={[-0.22, 0, 0]}>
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

          {/* Animated flowing white side-back cloth tail (ekor sorban) with player-colored trim */}
          <group ref={tailRef} position={[-0.142, 0.135, -0.055]}>
            <mesh
              position={[-0.01, -0.103, -0.02]}
              rotation={[0.16, 0.22, -0.22]}
              scale={[0.52, 1.0, 0.95]}
              castShadow
            >
              <coneGeometry args={[0.048, 0.24, 24]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.68} />
            </mesh>
            <mesh position={[0.006, -0.077, -0.001]} rotation={[0.2, 0, 0.22]} castShadow>
              <capsuleGeometry args={[0.018, 0.14, 10, 16]} />
              <meshStandardMaterial color={color} roughness={0.58} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  )
}

function ShipTokenModel({
  color,
  motionRef,
}: {
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  const shipRootRef = useRef<THREE.Group>(null)
  const hullRef = useRef<THREE.Group>(null)
  const waterPadRef = useRef<THREE.Group>(null)
  const wakeRippleRef = useRef<THREE.Mesh>(null)
  const bowWakeLeftRef = useRef<THREE.Mesh>(null)
  const bowWakeRightRef = useRef<THREE.Mesh>(null)
  const sternFoamRefs = useRef<(THREE.Mesh | null)[]>([null, null, null, null])
  const radarRef = useRef<THREE.Mesh>(null)
  const yawRef = useRef(0.35)

  const { hullGeo, deckGeo } = useMemo(() => {
    const createBoatOutline = (scaleX: number, scaleZ: number) => {
      const s = new THREE.Shape()
      s.moveTo(-0.22 * scaleX, -0.088 * scaleZ)
      s.lineTo(-0.22 * scaleX, 0.088 * scaleZ)
      s.quadraticCurveTo(0.04 * scaleX, 0.148 * scaleZ, 0.278 * scaleX, 0)
      s.quadraticCurveTo(0.04 * scaleX, -0.148 * scaleZ, -0.22 * scaleX, -0.088 * scaleZ)
      return s
    }

    const hull = new THREE.ExtrudeGeometry(createBoatOutline(1, 1), {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.012,
      bevelSegments: 3,
      curveSegments: 20,
    })

    const deck = new THREE.ExtrudeGeometry(createBoatOutline(0.92, 0.87), {
      depth: 0.012,
      bevelEnabled: false,
      curveSegments: 18,
    })

    return { hullGeo: hull, deckGeo: deck }
  }, [])

  useFrame((state, delta) => {
    const shipRoot = shipRootRef.current
    const hull = hullRef.current
    if (!shipRoot || !hull) return

    if (hull.rotation.order !== 'YZX') {
      hull.rotation.order = 'YZX'
    }

    const m = motionRef?.current
    const dt = Math.min(delta, 0.1)
    const t = state.clock.elapsedTime
    const seed = m?.slotSeed ?? 0
    const blend = m?.moveBlend ?? 0
    const isTurn = m?.isCurrentTurn ?? false
    const inJail = m?.inJail ?? false
    const bankrupt = m?.bankrupt ?? false

    if (bankrupt) {
      shipRoot.position.set(0, 0, 0)
      shipRoot.rotation.set(0, yawRef.current, 0)
      hull.position.set(0, -0.025, 0)
      hull.rotation.set(0.48, 0, -0.16)
      if (waterPadRef.current) waterPadRef.current.visible = false
      return
    }
    if (waterPadRef.current) waterPadRef.current.visible = !inJail

    // Smooth yaw heading into sailing direction (+X is pointed yacht bow)
    let yawDiff = 0
    if (m && m.dist > 0.06) {
      const targetYaw = Math.atan2(-m.dz, m.dx)
      const alpha = 1 - Math.exp(-12 * dt)
      yawDiff = shortestAngleDiff(yawRef.current, targetYaw) * alpha
      yawRef.current += yawDiff
    } else {
      yawRef.current = lerpAngle(yawRef.current, 0.35, 1 - Math.exp(-4 * dt))
    }

    // Lively S-curve sea carving zig-zag weave while cruising
    const swayPhase = t * 4.2 + seed
    const seaDrift = Math.sin(swayPhase - 0.5) * 0.068 * blend
    const seaWeaveYaw = Math.sin(swayPhase) * 0.23 * blend
    shipRoot.position.set(Math.sin(yawRef.current) * seaDrift, 0, Math.cos(yawRef.current) * seaDrift)
    shipRoot.rotation.set(0, yawRef.current + seaWeaveYaw, 0)

    const idleAmp = inJail ? 0.3 : isTurn ? 1.25 : 0.75
    const idleFloatY = Math.sin(t * 2.1 + seed) * 0.018 * idleAmp
    const idleRoll = inJail ? 0 : Math.sin(t * 1.7 + seed) * 0.06 * idleAmp
    const idlePitch = inJail ? 0 : Math.cos(t * 2.1 + seed) * 0.036 * idleAmp

    const cruiseFloatY = Math.sin(t * 5.2 + seed) * 0.038 * blend
    const bowLift = 0.13 * blend
    const cruisePitch = Math.cos(t * 5.2 + seed) * 0.065 * blend + bowLift
    const cruiseRoll =
      Math.cos(swayPhase) * 0.19 * blend +
      THREE.MathUtils.clamp(yawDiff * 2.6, -0.35, 0.35) * blend

    hull.position.set(0, idleFloatY * (1 - blend * 0.5) + cruiseFloatY, 0)
    hull.rotation.set(idleRoll * (1 - blend) + cruiseRoll, 0, idlePitch * (1 - blend) + cruisePitch)

    // Animated ocean water patch, V-bow waves & trailing stern foam bubbles
    if (wakeRippleRef.current) {
      const ripple = 1 + Math.sin(t * 3.2 + seed) * 0.05 + blend * 0.14
      wakeRippleRef.current.scale.set(1.55 * ripple, 0.96 * ripple, 1.0)
    }
    const bowWavePulse = 0.85 + Math.sin(t * 14 + seed) * 0.18
    for (const [idx, bowWave] of [bowWakeLeftRef.current, bowWakeRightRef.current].entries()) {
      if (!bowWave) continue
      bowWave.visible = !inJail && blend > 0.06
      const sideSign = idx === 0 ? 1 : -1
      bowWave.position.set(0.02 - blend * 0.04, 0.024, sideSign * (0.115 + blend * 0.035))
      bowWave.scale.set(0.45 + blend * 0.85 * bowWavePulse, 1, 0.7 + blend * 0.6)
    }

    for (let i = 0; i < sternFoamRefs.current.length; i += 1) {
      const foam = sternFoamRefs.current[i]
      if (!foam) continue
      if (inJail || blend < 0.08) {
        foam.visible = false
        continue
      }
      foam.visible = true
      const life = ((t * 2.8 + i * 0.25 + seed) % 1 + 1) % 1
      const spreadSide = (i % 2 === 0 ? 1 : -1) * (0.028 + life * 0.075)
      foam.position.set(-0.22 - life * 0.24, 0.024 + (1 - life) * 0.008, spreadSide)
      const s = (0.45 + life * 1.15) * blend * (1 - life * 0.55)
      foam.scale.set(s * 1.35, s * 0.55, s)
    }

    if (radarRef.current) {
      radarRef.current.rotation.y += dt * (inJail ? 0.4 : isTurn ? 4.2 : 2.2 + blend * 4.5)
    }
  })

  return (
    <group ref={shipRootRef}>
      {/* Glossy ocean water surface + dynamic bow waves + trailing stern foam */}
      <group ref={waterPadRef}>
        <mesh position={[-0.02, 0.012, 0]} scale={[1.55, 1.0, 0.98]}>
          <cylinderGeometry args={[0.195, 0.21, 0.014, 40]} />
          <meshPhysicalMaterial
            color="#0284c7"
            emissive="#0369a1"
            emissiveIntensity={0.28}
            roughness={0.08}
            metalness={0.12}
            clearcoat={1}
            transparent
            opacity={0.78}
          />
        </mesh>
        <mesh ref={wakeRippleRef} position={[-0.02, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.55, 0.96, 1.0]}>
          <torusGeometry args={[0.195, 0.011, 12, 40]} />
          <meshStandardMaterial color="#7dd3fc" emissive="#38bdf8" emissiveIntensity={0.4} transparent opacity={0.85} />
        </mesh>
        {/* V-shaped foamy bow wake streaks */}
        <mesh
          ref={bowWakeLeftRef}
          position={[0.02, 0.024, 0.12]}
          rotation={[0, 0.36, 0]}
        >
          <boxGeometry args={[0.26, 0.012, 0.022]} />
          <meshStandardMaterial color="#e0f2fe" emissive="#bae6fd" emissiveIntensity={0.45} transparent opacity={0.85} />
        </mesh>
        <mesh
          ref={bowWakeRightRef}
          position={[0.02, 0.024, -0.12]}
          rotation={[0, -0.36, 0]}
        >
          <boxGeometry args={[0.26, 0.012, 0.022]} />
          <meshStandardMaterial color="#e0f2fe" emissive="#bae6fd" emissiveIntensity={0.45} transparent opacity={0.85} />
        </mesh>
        {/* Churning stern wake foam puffs */}
        {[0, 1, 2, 3].map((idx) => (
          <mesh
            key={`foam-${idx}`}
            ref={(el) => {
              sternFoamRefs.current[idx] = el
            }}
            position={[-0.25, 0.024, 0]}
          >
            <sphereGeometry args={[0.03, 12, 10]} />
            <meshStandardMaterial color="#f0f9ff" emissive="#bae6fd" emissiveIntensity={0.35} transparent opacity={0.8} />
          </mesh>
        ))}
      </group>

      <group ref={hullRef}>
        {/* Sharp V-hull marine body + crisp white waterline stripe + warm teak deck */}
        <mesh geometry={hullGeo} position={[0, 0.036, 0]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
          <meshStandardMaterial color={color} metalness={0.28} roughness={0.24} />
        </mesh>
        <mesh geometry={hullGeo} position={[0, 0.034, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1.015, 1.015, 0.24]}>
          <meshStandardMaterial color="#0f172a" roughness={0.5} />
        </mesh>
        <mesh geometry={deckGeo} position={[0, 0.118, 0]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
          <meshStandardMaterial color="#d97706" roughness={0.62} />
        </mesh>

        {/* Sleek chrome bow anchor & V-shaped foredeck guard rail */}
        <mesh position={[0.215, 0.145, 0.038]} rotation={[0.12, -0.35, Math.PI / 2]}>
          <capsuleGeometry args={[0.005, 0.11, 6, 10]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.2} />
        </mesh>
        <mesh position={[0.215, 0.145, -0.038]} rotation={[-0.12, 0.35, Math.PI / 2]}>
          <capsuleGeometry args={[0.005, 0.11, 6, 10]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.2} />
        </mesh>
        <mesh position={[0.19, 0.136, 0]} castShadow>
          <cylinderGeometry args={[0.015, 0.018, 0.016, 14]} />
          <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.3} />
        </mesh>

        {/* Crisp white lower cabin deckhouse with slanted bow brow & panoramic dark glass */}
        <mesh position={[-0.035, 0.162, 0]} castShadow>
          <boxGeometry args={[0.23, 0.068, 0.165]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.26} />
        </mesh>
        <mesh position={[0.082, 0.158, 0]} rotation={[0, 0, -0.45]} castShadow>
          <boxGeometry args={[0.055, 0.066, 0.158]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.26} />
        </mesh>
        {/* Dark wraparound cabin windows */}
        <mesh position={[0.02, 0.168, 0]}>
          <boxGeometry args={[0.18, 0.026, 0.171]} />
          <meshPhysicalMaterial color="#0f172a" roughness={0.06} metalness={0.25} clearcoat={1} />
        </mesh>
        <mesh position={[0.085, 0.168, 0]} rotation={[0, 0, -0.45]}>
          <boxGeometry args={[0.042, 0.03, 0.162]} />
          <meshPhysicalMaterial color="#38bdf8" roughness={0.08} metalness={0.18} clearcoat={1} />
        </mesh>

        {/* Upper captain's bridge / sun deck with tinted bridge windshield & colored sunshade */}
        <mesh position={[-0.055, 0.222, 0]} castShadow>
          <boxGeometry args={[0.145, 0.052, 0.128]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.25} />
        </mesh>
        <mesh position={[0.018, 0.219, 0]} rotation={[0, 0, -0.35]} castShadow>
          <boxGeometry args={[0.036, 0.05, 0.122]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.25} />
        </mesh>
        <mesh position={[0.024, 0.224, 0]} rotation={[0, 0, -0.35]}>
          <boxGeometry args={[0.026, 0.026, 0.126]} />
          <meshPhysicalMaterial color="#0284c7" roughness={0.06} metalness={0.2} clearcoat={1} />
        </mesh>
        <mesh position={[-0.058, 0.254, 0]} castShadow>
          <boxGeometry args={[0.155, 0.014, 0.136]} />
          <meshStandardMaterial color={color} roughness={0.28} />
        </mesh>

        {/* Port (red) & starboard (green) navigation lights */}
        <mesh position={[0.075, 0.182, -0.086]}>
          <sphereGeometry args={[0.01, 10, 10]} />
          <meshBasicMaterial color="#ef4444" />
        </mesh>
        <mesh position={[0.075, 0.182, 0.086]}>
          <sphereGeometry args={[0.01, 10, 10]} />
          <meshBasicMaterial color="#22c55e" />
        </mesh>

        {/* Stern swim deck steps */}
        <mesh position={[-0.21, 0.095, 0]} castShadow>
          <boxGeometry args={[0.045, 0.035, 0.165]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.3} />
        </mesh>

        {/* Twin sleek angled cruise funnels (smokestacks) + spinning radar mast */}
        <group position={[-0.082, 0.295, 0]} rotation={[0, 0, 0.22]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.026, 0.034, 0.085, 22]} />
            <meshStandardMaterial color="#facc15" metalness={0.45} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.046, 0]}>
            <cylinderGeometry args={[0.024, 0.027, 0.016, 20]} />
            <meshStandardMaterial color="#0f172a" roughness={0.5} />
          </mesh>
        </group>
        <group position={[-0.138, 0.288, 0]} rotation={[0, 0, 0.22]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.022, 0.03, 0.074, 22]} />
            <meshStandardMaterial color="#facc15" metalness={0.45} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.04, 0]}>
            <cylinderGeometry args={[0.02, 0.023, 0.014, 20]} />
            <meshStandardMaterial color="#0f172a" roughness={0.5} />
          </mesh>
        </group>

        {/* Tall communication mast + spinning radar bar */}
        <mesh position={[-0.015, 0.31, 0]} castShadow>
          <cylinderGeometry args={[0.007, 0.011, 0.115, 12]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.2} />
        </mesh>
        <mesh ref={radarRef} position={[-0.015, 0.365, 0]}>
          <boxGeometry args={[0.062, 0.011, 0.014]} />
          <meshStandardMaterial color="#f8fafc" metalness={0.6} roughness={0.22} />
        </mesh>
      </group>
    </group>
  )
}

function RocketTokenModel({
  color,
  motionRef,
}: {
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  const yawGroupRef = useRef<THREE.Group>(null)
  const tiltGroupRef = useRef<THREE.Group>(null)
  const hullSpinRef = useRef<THREE.Group>(null)
  const flameRef = useRef<THREE.Group>(null)
  const yawRef = useRef(0.3)
  const spinRef = useRef(0)

  useFrame((state, delta) => {
    const yawGroup = yawGroupRef.current
    const tiltGroup = tiltGroupRef.current
    const hullSpin = hullSpinRef.current
    if (!yawGroup || !tiltGroup || !hullSpin) return

    const m = motionRef?.current
    const dt = Math.min(delta, 0.1)
    const t = state.clock.elapsedTime
    const seed = m?.slotSeed ?? 0
    const blend = m?.moveBlend ?? 0
    const isTurn = m?.isCurrentTurn ?? false
    const inJail = m?.inJail ?? false
    const bankrupt = m?.bankrupt ?? false

    if (bankrupt) {
      yawGroup.position.set(0, 0, 0)
      yawGroup.rotation.set(0, yawRef.current, 0)
      tiltGroup.position.set(0, 0.06, 0)
      tiltGroup.rotation.set(0.35, 0, 0.92)
      if (flameRef.current) flameRef.current.visible = false
      return
    }

    // Smooth yaw alignment (+Z is porthole face & pitch-forward direction in flight)
    let yawDiff = 0
    if (m && m.dist > 0.06) {
      const targetYaw = Math.atan2(m.dx, m.dz)
      const alpha = 1 - Math.exp(-13 * dt)
      yawDiff = shortestAngleDiff(yawRef.current, targetYaw) * alpha
      yawRef.current += yawDiff
    } else {
      yawRef.current = lerpAngle(yawRef.current, 0.3, 1 - Math.exp(-4 * dt))
    }

    // Flight sway & altitude lift
    const swayPhase = t * 4.4 + seed
    const lateralSway = Math.sin(swayPhase) * 0.055 * blend
    yawGroup.position.set(Math.cos(yawRef.current) * lateralSway, 0, -Math.sin(yawRef.current) * lateralSway)
    yawGroup.rotation.set(0, yawRef.current, 0)

    const idleAmp = inJail ? 0.25 : isTurn ? 1.3 : 0.7
    const preLaunchTremble = !inJail && isTurn ? Math.sin(t * 36 + seed) * 0.003 : 0
    const idleHoverY = 0.03 + Math.sin(t * 2.6 + seed) * 0.022 * idleAmp
    const idleTiltX = inJail ? 0 : Math.sin(t * 1.9 + seed) * 0.045 * idleAmp
    const idleTiltZ = inJail ? 0 : Math.cos(t * 1.7 + seed) * 0.045 * idleAmp

    const cruiseLift = blend * 0.48
    const flightBobY = Math.sin(t * 5.6 + seed) * 0.065 * blend
    const forwardPitch = 0.68 * blend + Math.cos(t * 5.6 + seed) * 0.08 * blend
    const bankRoll = Math.sin(swayPhase) * 0.16 * blend - THREE.MathUtils.clamp(yawDiff * 2.4, -0.35, 0.35) * blend

    tiltGroup.position.set(
      preLaunchTremble * (1 - blend),
      idleHoverY * (1 - blend * 0.6) + cruiseLift + flightBobY,
      0,
    )
    tiltGroup.rotation.set(
      idleTiltX * (1 - blend) + forwardPitch,
      0,
      idleTiltZ * (1 - blend) + bankRoll,
    )

    // Gentle axial roll spin while blasting across board, settling forward on pad
    if (blend > 0.05) {
      spinRef.current = (spinRef.current + dt * 2.4 * blend) % (Math.PI * 2)
    } else {
      spinRef.current = lerpAngle(spinRef.current, 0, 1 - Math.exp(-5 * dt))
    }
    hullSpin.rotation.y = spinRef.current

    // Thruster flame flare
    if (flameRef.current) {
      flameRef.current.visible = !inJail
      const flicker = 0.88 + Math.sin(t * 42 + seed) * 0.18
      const flameLen = (inJail ? 0.25 : (isTurn ? 0.75 : 0.45) + blend * 1.5) * flicker
      const flameRad = 0.8 + blend * 0.45
      flameRef.current.scale.set(flameRad, flameLen, flameRad)
    }
  })

  const finAngles = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]

  return (
    <group>
      {/* Grounded launchpad base */}
      <mesh position={[0, 0.03, 0]} castShadow>
        <cylinderGeometry args={[0.205, 0.235, 0.055, 36]} />
        <meshStandardMaterial color="#1e293b" metalness={0.4} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.058, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.206, 0.013, 16, 36]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.25} roughness={0.3} />
      </mesh>

      <group ref={yawGroupRef}>
        <group ref={tiltGroupRef}>
          <group ref={hullSpinRef}>
            {/* Thruster nozzle */}
            <mesh position={[0, 0.155, 0]} castShadow>
              <cylinderGeometry args={[0.08, 0.11, 0.07, 28]} />
              <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.25} />
            </mesh>

            {/* Glowing plasma exhaust plume blasting down out of nozzle */}
            <group ref={flameRef} position={[0, 0.125, 0]}>
              <mesh position={[0, -0.065, 0]} rotation={[Math.PI, 0, 0]}>
                <coneGeometry args={[0.088, 0.14, 24]} />
                <meshBasicMaterial color="#fb923c" transparent opacity={0.86} />
              </mesh>
              <mesh position={[0, -0.045, 0]} rotation={[Math.PI, 0, 0]}>
                <coneGeometry args={[0.048, 0.095, 20]} />
                <meshBasicMaterial color="#fef08a" />
              </mesh>
            </group>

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
        </group>
      </group>
    </group>
  )
}

function CatTokenModel({
  color,
  motionRef,
}: {
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  const bodyRef = useRef<THREE.Group>(null)
  const torsoRef = useRef<THREE.Group>(null)
  const collarRef = useRef<THREE.Group>(null)
  const headRef = useRef<THREE.Group>(null)
  const leftEarRef = useRef<THREE.Group>(null)
  const rightEarRef = useRef<THREE.Group>(null)
  const leftFrontLegRef = useRef<THREE.Group>(null)
  const rightFrontLegRef = useRef<THREE.Group>(null)
  const leftHindLegRef = useRef<THREE.Group>(null)
  const rightHindLegRef = useRef<THREE.Group>(null)
  const bellRef = useRef<THREE.Mesh>(null)
  const tailRef = useRef<THREE.Group>(null)
  const yawRef = useRef(0.3)

  useFrame((state, delta) => {
    const body = bodyRef.current
    const torso = torsoRef.current
    const collar = collarRef.current
    const head = headRef.current
    if (!body || !torso || !collar || !head) return

    const m = motionRef?.current
    const dt = Math.min(delta, 0.1)
    const t = state.clock.elapsedTime
    const seed = m?.slotSeed ?? 0
    const blend = m?.moveBlend ?? 0
    const isTurn = m?.isCurrentTurn ?? false
    const inJail = m?.inJail ?? false
    const bankrupt = m?.bankrupt ?? false

    if (bankrupt) {
      body.position.set(0, 0.02, 0)
      body.rotation.set(0.32, yawRef.current, 0.48)
      torso.position.set(0, 0.155, -0.01)
      torso.rotation.set(0, 0, 0)
      torso.scale.set(0.96, 1.1, 1.02)
      collar.position.set(0, 0.248, 0.008)
      collar.rotation.set(0.15, 0, 0)
      head.position.set(0, 0.255, 0.006)
      head.rotation.set(0.25, 0.2, 0.15)
      if (tailRef.current) {
        tailRef.current.position.set(0, 0.115, -0.11)
        tailRef.current.rotation.set(0.35, 0, 0.2)
      }
      return
    }

    // Smooth yaw heading into movement direction (+Z is cat front)
    let yawDiff = 0
    if (m && m.dist > 0.06) {
      const targetYaw = Math.atan2(m.dx, m.dz)
      const alpha = 1 - Math.exp(-13 * dt)
      yawDiff = shortestAngleDiff(yawRef.current, targetYaw) * alpha
      yawRef.current += yawDiff
    } else {
      yawRef.current = lerpAngle(yawRef.current, 0.3, 1 - Math.exp(-4 * dt))
    }

    // Idle sitting posture vs realistic 4-legged quadrupedal cat walk pose morph (controlled by blend 0..1)
    const idleAmp = inJail ? 0.3 : isTurn ? 1.25 : 0.75
    const idleBreathY = Math.sin(t * 2.5 + seed) * 0.008 * idleAmp
    const idleShiftRoll = inJail ? 0 : Math.sin(t * 1.4 + seed) * 0.035 * idleAmp

    const stridePhase = t * 11.0 + seed
    const weavePhase = t * 4.4 + seed
    const catWeaveYaw = Math.sin(weavePhase) * 0.13 * blend
    const lateralDrift = Math.sin(weavePhase - 0.4) * 0.04 * blend
    const walkBobY = Math.abs(Math.sin(stridePhase)) * 0.022 * blend
    const walkRoll = Math.sin(stridePhase) * 0.075 * blend

    body.position.set(
      Math.cos(yawRef.current) * lateralDrift,
      idleBreathY * (1 - blend * 0.5) + walkBobY,
      -Math.sin(yawRef.current) * lateralDrift,
    )
    body.rotation.set(0, yawRef.current + catWeaveYaw, idleShiftRoll * (1 - blend) + walkRoll)

    // Smoothly transition torso from upright sitting (blend=0) to horizontal quadruped spine (blend=1)
    torso.position.set(
      0,
      THREE.MathUtils.lerp(0.155, 0.195, blend),
      THREE.MathUtils.lerp(-0.01, 0, blend),
    )
    torso.rotation.set(
      1.24 * blend + Math.cos(stridePhase * 2) * 0.07 * blend,
      0,
      0,
    )
    torso.scale.set(
      THREE.MathUtils.lerp(0.96, 0.88, blend),
      THREE.MathUtils.lerp(1.1, 1.38, blend),
      THREE.MathUtils.lerp(1.02, 0.92, blend),
    )

    // Collar + bell follow forward chest/neck shift
    collar.position.set(
      0,
      0.248,
      THREE.MathUtils.lerp(0.008, 0.145, blend),
    )
    collar.rotation.set(THREE.MathUtils.lerp(0.15, 0.56, blend), 0, 0)
    if (bellRef.current) {
      bellRef.current.position.set(Math.sin(stridePhase) * 0.012 * blend, -0.006, 0.108)
    }

    // 4 articulated cat legs: tucked sitting pose -> synchronized diagonal quadrupedal cat gait
    const swingAmp = 0.62 * blend
    const frontSwingL = Math.sin(stridePhase) * swingAmp
    const frontSwingR = -Math.sin(stridePhase) * swingAmp
    const hindSwingL = -Math.sin(stridePhase) * swingAmp
    const hindSwingR = Math.sin(stridePhase) * swingAmp

    const idlePawWave = !inJail && isTurn ? Math.pow(Math.max(0, Math.sin(t * 2.2 + seed)), 6) * 0.35 : 0
    if (leftFrontLegRef.current) {
      const lift = Math.max(0, -frontSwingL) * 0.018
      leftFrontLegRef.current.position.set(
        THREE.MathUtils.lerp(-0.07, -0.068, blend),
        THREE.MathUtils.lerp(0.155, 0.168, blend) + lift,
        THREE.MathUtils.lerp(0.085, 0.112, blend),
      )
      leftFrontLegRef.current.rotation.set(
        THREE.MathUtils.lerp(-0.35 - idlePawWave, frontSwingL, blend),
        0,
        0,
      )
    }
    if (rightFrontLegRef.current) {
      const lift = Math.max(0, -frontSwingR) * 0.018
      rightFrontLegRef.current.position.set(
        THREE.MathUtils.lerp(0.07, 0.068, blend),
        THREE.MathUtils.lerp(0.155, 0.168, blend) + lift,
        THREE.MathUtils.lerp(0.085, 0.112, blend),
      )
      rightFrontLegRef.current.rotation.set(
        THREE.MathUtils.lerp(-0.35, frontSwingR, blend),
        0,
        0,
      )
    }
    if (leftHindLegRef.current) {
      const lift = Math.max(0, -hindSwingL) * 0.018
      const hindScale = THREE.MathUtils.lerp(0.84, 1.0, blend)
      leftHindLegRef.current.position.set(
        THREE.MathUtils.lerp(-0.082, -0.07, blend),
        THREE.MathUtils.lerp(0.118, 0.168, blend) + lift,
        THREE.MathUtils.lerp(-0.03, -0.115, blend),
      )
      leftHindLegRef.current.rotation.set(THREE.MathUtils.lerp(-1.12, hindSwingL, blend), 0, 0)
      leftHindLegRef.current.scale.setScalar(hindScale)
    }
    if (rightHindLegRef.current) {
      const lift = Math.max(0, -hindSwingR) * 0.018
      const hindScale = THREE.MathUtils.lerp(0.84, 1.0, blend)
      rightHindLegRef.current.position.set(
        THREE.MathUtils.lerp(0.082, 0.07, blend),
        THREE.MathUtils.lerp(0.118, 0.168, blend) + lift,
        THREE.MathUtils.lerp(-0.03, -0.115, blend),
      )
      rightHindLegRef.current.rotation.set(THREE.MathUtils.lerp(-1.12, hindSwingR, blend), 0, 0)
      rightHindLegRef.current.scale.setScalar(hindScale)
    }

    // Head shifts forward over front shoulders while walking, staying upright & expressive
    head.position.set(
      0,
      THREE.MathUtils.lerp(0.255, 0.245, blend),
      THREE.MathUtils.lerp(0.006, 0.162, blend),
    )
    const headIdleRoll = inJail ? 0.04 : Math.sin(t * 1.25 + seed) * (isTurn ? 0.16 : 0.07)
    const headIdleYaw = inJail ? 0 : Math.sin(t * 0.9 + seed) * (isTurn ? 0.18 : 0.08)
    const headTurnLook = THREE.MathUtils.clamp(yawDiff * 2.2, -0.35, 0.35) * blend
    const headWalkBob = Math.sin(stridePhase * 2) * 0.055 * blend
    head.rotation.set(
      headWalkBob,
      headIdleYaw * (1 - blend) + headTurnLook,
      headIdleRoll * (1 - blend) - walkRoll * 0.4,
    )

    const leftTwitch = inJail ? 0 : Math.pow(Math.max(0, Math.sin(t * 3.1 + seed)), 16) * 0.25
    const rightTwitch = inJail ? 0 : Math.pow(Math.max(0, Math.sin(t * 2.7 + seed + 1.4)), 18) * 0.25
    const earDroop = inJail ? 0.22 : 0
    if (leftEarRef.current) {
      leftEarRef.current.rotation.set(0.08 - 0.1 * blend, 0.2, 0.3 + earDroop + leftTwitch)
    }
    if (rightEarRef.current) {
      rightEarRef.current.rotation.set(0.08 - 0.1 * blend, -0.2, -0.3 - earDroop - rightTwitch)
    }

    // Tail rises smoothly onto hindquarters & waves perkily as cat walks
    if (tailRef.current) {
      tailRef.current.position.set(
        0,
        THREE.MathUtils.lerp(0.115, 0.185, blend),
        THREE.MathUtils.lerp(-0.11, -0.175, blend),
      )
      const tailIdleZ = inJail ? 0 : Math.sin(t * 2.4 + seed) * (isTurn ? 0.28 : 0.15)
      const tailIdleX = inJail ? 0.25 : Math.cos(t * 1.8 + seed) * 0.09
      const tailWalkZ = Math.sin(stridePhase) * 0.34 * blend
      const tailWalkX = -0.22 * blend + Math.cos(stridePhase * 2) * 0.1 * blend
      tailRef.current.rotation.set(
        tailIdleX * (1 - blend) + tailWalkX,
        0,
        tailIdleZ * (1 - blend) + tailWalkZ,
      )
    }
  })

  const renderLimb = (legRef: RefObject<THREE.Group | null>, initPos: [number, number, number]) => (
    <group ref={legRef} position={initPos}>
      <mesh position={[0, -0.042, 0]} castShadow>
        <capsuleGeometry args={[0.022, 0.056, 10, 14]} />
        <meshStandardMaterial color={color} roughness={0.42} />
      </mesh>
      <mesh position={[0, -0.078, 0.012]} scale={[0.92, 0.72, 1.22]} castShadow>
        <sphereGeometry args={[0.029, 14, 12]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.5} />
      </mesh>
    </group>
  )

  return (
    <group>
      {/* Sleek pedestal & player-colored rim grounded on tile */}
      <mesh position={[0, 0.032, 0]} castShadow>
        <cylinderGeometry args={[0.195, 0.225, 0.056, 36]} />
        <meshStandardMaterial color="#1e293b" metalness={0.3} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.062, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.197, 0.014, 16, 36]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.22} roughness={0.3} />
      </mesh>

      <group ref={bodyRef}>
        {/* Torso + cream chest/belly (morphs upright sitting <-> horizontal quadrupedal walk) */}
        <group ref={torsoRef} position={[0, 0.155, -0.01]} scale={[0.96, 1.1, 1.02]}>
          <mesh castShadow>
            <sphereGeometry args={[0.14, 32, 24]} />
            <meshStandardMaterial color={color} roughness={0.42} />
          </mesh>
          <mesh position={[0, -0.006, 0.058]} scale={[0.9, 0.88, 0.82]}>
            <sphereGeometry args={[0.102, 24, 18]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.55} />
          </mesh>
        </group>

        {/* 4 articulated legs (2 front, 2 hind) for true quadrupedal walking */}
        {renderLimb(leftFrontLegRef, [-0.07, 0.155, 0.085])}
        {renderLimb(rightFrontLegRef, [0.07, 0.155, 0.085])}
        {renderLimb(leftHindLegRef, [-0.082, 0.118, -0.03])}
        {renderLimb(rightHindLegRef, [0.082, 0.118, -0.03])}

        {/* Red/gold collar & swinging jingle bell following neck */}
        <group ref={collarRef} position={[0, 0.248, 0.008]} rotation={[0.15, 0, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <torusGeometry args={[0.098, 0.016, 14, 32]} />
            <meshStandardMaterial color="#ef4444" roughness={0.35} />
          </mesh>
          <mesh ref={bellRef} position={[0, -0.006, 0.108]} castShadow>
            <sphereGeometry args={[0.03, 18, 16]} />
            <meshStandardMaterial color="#facc15" metalness={0.65} roughness={0.18} />
          </mesh>
        </group>

        {/* Animated kitty head pivoted at neck */}
        <group ref={headRef} position={[0, 0.255, 0.006]}>
          {/* Smooth round head */}
          <mesh position={[0, 0.1, 0]} scale={[1.05, 0.96, 0.98]} castShadow>
            <sphereGeometry args={[0.142, 32, 24]} />
            <meshStandardMaterial color={color} roughness={0.4} />
          </mesh>

          {/* Smooth 24-segment rounded ears with twitching pivots & pink inner triangles */}
          <group ref={leftEarRef} position={[-0.095, 0.23, -0.01]} rotation={[0.08, 0.2, 0.3]}>
            <mesh castShadow>
              <coneGeometry args={[0.056, 0.115, 24]} />
              <meshStandardMaterial color={color} roughness={0.4} />
            </mesh>
            <mesh position={[0.003, -0.005, 0.016]}>
              <coneGeometry args={[0.034, 0.08, 20]} />
              <meshStandardMaterial color="#fbcfe8" roughness={0.55} />
            </mesh>
          </group>
          <group ref={rightEarRef} position={[0.095, 0.23, -0.01]} rotation={[0.08, -0.2, -0.3]}>
            <mesh castShadow>
              <coneGeometry args={[0.056, 0.115, 24]} />
              <meshStandardMaterial color={color} roughness={0.4} />
            </mesh>
            <mesh position={[-0.003, -0.005, 0.016]}>
              <coneGeometry args={[0.034, 0.08, 20]} />
              <meshStandardMaterial color="#fbcfe8" roughness={0.55} />
            </mesh>
          </group>

          {/* Expressive eyes + catchlights, pink nose & rosy cheeks */}
          <mesh position={[-0.056, 0.113, 0.122]}>
            <sphereGeometry args={[0.025, 18, 16]} />
            <meshStandardMaterial color="#0f172a" roughness={0.1} />
          </mesh>
          <mesh position={[0.056, 0.113, 0.122]}>
            <sphereGeometry args={[0.025, 18, 16]} />
            <meshStandardMaterial color="#0f172a" roughness={0.1} />
          </mesh>
          <mesh position={[-0.05, 0.121, 0.143]}>
            <sphereGeometry args={[0.0085, 12, 12]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0.062, 0.121, 0.143]}>
            <sphereGeometry args={[0.0085, 12, 12]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0, 0.083, 0.14]} scale={[1.15, 0.85, 0.8]}>
            <sphereGeometry args={[0.017, 16, 14]} />
            <meshStandardMaterial color="#f472b6" roughness={0.3} />
          </mesh>
          <mesh position={[-0.082, 0.077, 0.112]}>
            <sphereGeometry args={[0.018, 12, 12]} />
            <meshStandardMaterial color="#fda4af" roughness={0.65} />
          </mesh>
          <mesh position={[0.082, 0.077, 0.112]}>
            <sphereGeometry args={[0.018, 12, 12]} />
            <meshStandardMaterial color="#fda4af" roughness={0.65} />
          </mesh>

          {/* Delicate cat whiskers */}
          {[-0.2, 0.15].map((ang, idx) => (
            <group key={idx}>
              <mesh position={[-0.085, 0.077 + idx * 0.012, 0.124]} rotation={[0, -0.2, Math.PI / 2 + ang]}>
                <capsuleGeometry args={[0.0032, 0.065, 6, 8]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.4} />
              </mesh>
              <mesh position={[0.085, 0.077 + idx * 0.012, 0.124]} rotation={[0, 0.2, Math.PI / 2 - ang]}>
                <capsuleGeometry args={[0.0032, 0.065, 6, 8]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.4} />
              </mesh>
            </group>
          ))}
        </group>

        {/* Smooth curved upright swaying tail */}
        <group ref={tailRef} position={[0, 0.115, -0.11]}>
          <mesh position={[0, 0.08, -0.06]} rotation={[0.25, Math.PI / 2, -0.25]} castShadow>
            <torusGeometry args={[0.095, 0.024, 16, 32, Math.PI * 1.15]} />
            <meshStandardMaterial color={color} roughness={0.42} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

function MouseTokenModel({
  color,
  motionRef,
}: {
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  const bodyRef = useRef<THREE.Group>(null)
  const headRef = useRef<THREE.Group>(null)
  const leftEarRef = useRef<THREE.Group>(null)
  const rightEarRef = useRef<THREE.Group>(null)
  const leftArmRef = useRef<THREE.Group>(null)
  const rightArmRef = useRef<THREE.Group>(null)
  const leftFootRef = useRef<THREE.Mesh>(null)
  const rightFootRef = useRef<THREE.Mesh>(null)
  const tieRef = useRef<THREE.Group>(null)
  const briefcaseRef = useRef<THREE.Group>(null)
  const tailRef = useRef<THREE.Group>(null)
  const yawRef = useRef(0.3)

  useFrame((state, delta) => {
    const body = bodyRef.current
    const head = headRef.current
    if (!body || !head) return

    const m = motionRef?.current
    const dt = Math.min(delta, 0.1)
    const t = state.clock.elapsedTime
    const seed = m?.slotSeed ?? 0
    const blend = m?.moveBlend ?? 0
    const isTurn = m?.isCurrentTurn ?? false
    const inJail = m?.inJail ?? false
    const bankrupt = m?.bankrupt ?? false

    if (bankrupt) {
      body.position.set(0, 0.02, 0)
      body.rotation.set(0.35, yawRef.current, 0.5)
      head.rotation.set(0.28, -0.15, 0.18)
      if (tailRef.current) tailRef.current.rotation.set(0.3, 0, 0.2)
      return
    }

    // Smooth yaw heading into movement direction (+Z is corrupt-rat front)
    let yawDiff = 0
    if (m && m.dist > 0.06) {
      const targetYaw = Math.atan2(m.dx, m.dz)
      const alpha = 1 - Math.exp(-14 * dt)
      yawDiff = shortestAngleDiff(yawRef.current, targetYaw) * alpha
      yawRef.current += yawDiff
    } else {
      yawRef.current = lerpAngle(yawRef.current, 0.3, 1 - Math.exp(-4 * dt))
    }

    // Idle shifty sniffing + proud briefcase heft vs fast sneaky hunched-forward scuttle
    const idleAmp = inJail ? 0.3 : isTurn ? 1.3 : 0.75
    const idleBreathY = Math.sin(t * 2.6 + seed) * 0.007 * idleAmp
    const idleSwayRoll = inJail ? 0 : Math.sin(t * 1.5 + seed) * 0.04 * idleAmp

    const stridePhase = t * 14.5 + seed
    const weavePhase = t * 4.8 + seed
    const scuttleYaw = Math.sin(weavePhase) * 0.15 * blend
    const lateralDrift = Math.sin(weavePhase - 0.35) * 0.042 * blend
    const scuttleBounce = Math.abs(Math.sin(stridePhase)) * 0.045 * blend
    const scuttleLean = 0.26 * blend
    const scuttleWaddle = Math.sin(stridePhase) * 0.13 * blend

    body.position.set(
      Math.cos(yawRef.current) * lateralDrift,
      idleBreathY * (1 - blend * 0.5) + scuttleBounce,
      -Math.sin(yawRef.current) * lateralDrift,
    )
    body.rotation.set(
      scuttleLean,
      yawRef.current + scuttleYaw,
      idleSwayRoll * (1 - blend) + scuttleWaddle,
    )

    // Shifty left-right surveillance glances & quick nose sniffs while parked
    const sniffPulse = inJail ? 0 : Math.pow(Math.max(0, Math.sin(t * 3.8 + seed)), 10) * 0.09
    const shiftyLook = inJail ? 0 : Math.sin(t * 1.35 + seed) * (isTurn ? 0.28 : 0.12)
    const headTurnLook = THREE.MathUtils.clamp(yawDiff * 2.2, -0.38, 0.38) * blend
    const headJailDroop = inJail ? 0.16 : 0
    head.rotation.set(
      headJailDroop + sniffPulse * (1 - blend) - scuttleLean * 0.55 + Math.sin(stridePhase * 2) * 0.05 * blend,
      shiftyLook * (1 - blend) + headTurnLook,
      -scuttleWaddle * 0.45,
    )

    const earTwitchL = inJail ? 0 : Math.pow(Math.max(0, Math.sin(t * 3.4 + seed)), 16) * 0.22
    const earTwitchR = inJail ? 0 : Math.pow(Math.max(0, Math.sin(t * 2.9 + seed + 1.2)), 16) * 0.22
    const earDroop = inJail ? 0.25 : 0
    if (leftEarRef.current) {
      leftEarRef.current.rotation.set(0.16, 0.36, 0.22 + earDroop + earTwitchL)
    }
    if (rightEarRef.current) {
      rightEarRef.current.rotation.set(0.16, -0.36, -0.22 - earDroop - earTwitchR)
    }

    // Swinging suit arms & briefcase of cash
    const idleHeft = !inJail && isTurn ? Math.sin(t * 3.2 + seed) * 0.12 : 0
    const armSwing = Math.sin(stridePhase) * 0.55 * blend
    if (leftArmRef.current) {
      leftArmRef.current.rotation.set(-armSwing, 0, -0.14 - 0.1 * blend)
    }
    if (rightArmRef.current) {
      rightArmRef.current.rotation.set(armSwing + idleHeft * (1 - blend), 0, 0.14 + 0.1 * blend)
    }
    if (briefcaseRef.current) {
      briefcaseRef.current.rotation.set(-armSwing * 0.45, 0, Math.sin(stridePhase) * 0.08 * blend)
    }

    // Alternating leather shoe scuttle
    const leftStep = Math.max(0, Math.sin(stridePhase)) * blend
    const rightStep = Math.max(0, -Math.sin(stridePhase)) * blend
    if (leftFootRef.current) {
      leftFootRef.current.position.set(-0.072, 0.072 + leftStep * 0.032, 0.078 + Math.sin(stridePhase) * 0.048 * blend)
    }
    if (rightFootRef.current) {
      rightFootRef.current.position.set(0.072, 0.072 + rightStep * 0.032, 0.078 - Math.sin(stridePhase) * 0.048 * blend)
    }

    // Necktie swing & mischievous pink tail whip
    if (tieRef.current) {
      tieRef.current.rotation.set(
        -0.18 - Math.abs(Math.sin(stridePhase)) * 0.12 * blend,
        0,
        Math.sin(stridePhase) * 0.14 * blend,
      )
    }
    if (tailRef.current) {
      const tailIdleZ = inJail ? 0 : Math.sin(t * 2.2 + seed) * (isTurn ? 0.26 : 0.14)
      const tailIdleX = inJail ? 0.28 : 0
      const tailRunZ = Math.sin(stridePhase) * 0.42 * blend
      const tailRunX = 0.25 * blend + Math.cos(stridePhase * 2) * 0.1 * blend
      tailRef.current.rotation.set(tailIdleX * (1 - blend) + tailRunX, 0, tailIdleZ * (1 - blend) + tailRunZ)
    }
  })

  return (
    <group>
      {/* Sleek pedestal & glowing player-colored base ring grounded on tile */}
      <mesh position={[0, 0.034, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.23, 0.06, 32]} />
        <meshStandardMaterial color="#1e293b" metalness={0.35} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.065, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.202, 0.015, 16, 36]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.28} roughness={0.28} />
      </mesh>

      <group ref={bodyRef}>
        {/* Plump tailored dark business suit torso + crisp white V-shirt chest */}
        <mesh position={[0, 0.155, -0.012]} scale={[0.98, 1.06, 0.98]} castShadow>
          <sphereGeometry args={[0.142, 32, 24]} />
          <meshStandardMaterial color="#1e293b" roughness={0.48} metalness={0.18} />
        </mesh>
        <mesh position={[0, 0.165, 0.056]} scale={[0.74, 0.92, 0.8]} castShadow>
          <sphereGeometry args={[0.098, 24, 18]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.5} />
        </mesh>

        {/* Tailored suit lapels & gold jacket buttons */}
        <mesh position={[-0.044, 0.182, 0.114]} rotation={[0.15, 0.25, -0.35]} castShadow>
          <boxGeometry args={[0.024, 0.095, 0.014]} />
          <meshStandardMaterial color="#0f172a" roughness={0.45} />
        </mesh>
        <mesh position={[0.044, 0.182, 0.114]} rotation={[0.15, -0.25, 0.35]} castShadow>
          <boxGeometry args={[0.024, 0.095, 0.014]} />
          <meshStandardMaterial color="#0f172a" roughness={0.45} />
        </mesh>
        {/* Player-colored luxury pocket square on chest */}
        <mesh position={[-0.072, 0.182, 0.104]} rotation={[0.15, 0.45, 0.15]}>
          <boxGeometry args={[0.024, 0.02, 0.008]} />
          <meshStandardMaterial color={color} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.112, 0.128]}>
          <sphereGeometry args={[0.009, 10, 10]} />
          <meshStandardMaterial color="#facc15" metalness={0.8} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.088, 0.123]}>
          <sphereGeometry args={[0.009, 10, 10]} />
          <meshStandardMaterial color="#facc15" metalness={0.8} roughness={0.2} />
        </mesh>

        {/* Crisp white shirt collar & animated dangling player-colored necktie + gold tie clip */}
        <mesh position={[0, 0.242, 0.008]} rotation={[Math.PI / 2 + 0.14, 0, 0]} castShadow>
          <torusGeometry args={[0.095, 0.015, 14, 32]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.45} />
        </mesh>
        <group ref={tieRef} position={[0, 0.23, 0.112]} rotation={[-0.18, 0, 0]}>
          {/* Tie knot */}
          <mesh position={[0, 0, 0.006]} castShadow>
            <boxGeometry args={[0.028, 0.024, 0.018]} />
            <meshStandardMaterial color={color} roughness={0.32} metalness={0.15} />
          </mesh>
          {/* Main hanging tie blade */}
          <mesh position={[0, -0.056, 0.01]} rotation={[-0.08, 0, 0]} castShadow>
            <boxGeometry args={[0.028, 0.088, 0.01]} />
            <meshStandardMaterial color={color} roughness={0.32} metalness={0.15} />
          </mesh>
          {/* Pointed tip */}
          <mesh position={[0, -0.11, 0.014]} rotation={[Math.PI - 0.08, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[0.02, 0.028, 4]} />
            <meshStandardMaterial color={color} roughness={0.32} metalness={0.15} />
          </mesh>
          {/* Shiny gold tie clip */}
          <mesh position={[0.004, -0.048, 0.018]}>
            <boxGeometry args={[0.026, 0.007, 0.008]} />
            <meshStandardMaterial color="#facc15" metalness={0.85} roughness={0.18} />
          </mesh>
        </group>

        {/* Glossy black dress shoes */}
        <mesh ref={leftFootRef} position={[-0.072, 0.072, 0.078]} scale={[0.9, 0.65, 1.45]} castShadow>
          <sphereGeometry args={[0.036, 16, 12]} />
          <meshStandardMaterial color="#090d16" roughness={0.2} metalness={0.3} />
        </mesh>
        <mesh ref={rightFootRef} position={[0.072, 0.072, 0.078]} scale={[0.9, 0.65, 1.45]} castShadow>
          <sphereGeometry args={[0.036, 16, 12]} />
          <meshStandardMaterial color="#090d16" roughness={0.2} metalness={0.3} />
        </mesh>

        {/* Suit arms + right paw carrying a briefcase overflowing with cash */}
        <group ref={leftArmRef} position={[-0.122, 0.21, 0.028]} rotation={[0, 0, -0.14]}>
          <mesh position={[-0.008, -0.042, 0.018]} rotation={[0.35, 0, 0.1]} castShadow>
            <capsuleGeometry args={[0.021, 0.052, 8, 12]} />
            <meshStandardMaterial color="#1e293b" roughness={0.48} />
          </mesh>
          <mesh position={[-0.012, -0.076, 0.036]} scale={[0.95, 0.85, 1.1]} castShadow>
            <sphereGeometry args={[0.024, 14, 12]} />
            <meshStandardMaterial color="#fbcfe8" roughness={0.55} />
          </mesh>
        </group>
        <group ref={rightArmRef} position={[0.122, 0.21, 0.028]} rotation={[0, 0, 0.14]}>
          <mesh position={[0.008, -0.042, 0.018]} rotation={[0.35, 0, -0.1]} castShadow>
            <capsuleGeometry args={[0.021, 0.052, 8, 12]} />
            <meshStandardMaterial color="#1e293b" roughness={0.48} />
          </mesh>
          <mesh position={[0.012, -0.076, 0.036]} scale={[0.95, 0.85, 1.1]} castShadow>
            <sphereGeometry args={[0.024, 14, 12]} />
            <meshStandardMaterial color="#fbcfe8" roughness={0.55} />
          </mesh>
          {/* Sleek black briefcase with gold locks & green bills peeking out */}
          <group ref={briefcaseRef} position={[0.028, -0.118, 0.042]}>
            <mesh position={[0, 0.038, 0]} rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[0.016, 0.004, 8, 16, Math.PI]} />
              <meshStandardMaterial color="#facc15" metalness={0.8} roughness={0.2} />
            </mesh>
            <mesh castShadow>
              <boxGeometry args={[0.044, 0.072, 0.106]} />
              <meshStandardMaterial color="#0f172a" roughness={0.35} metalness={0.25} />
            </mesh>
            <mesh position={[0.022, 0.02, 0.026]}>
              <boxGeometry args={[0.008, 0.012, 0.016]} />
              <meshStandardMaterial color="#facc15" metalness={0.85} roughness={0.18} />
            </mesh>
            <mesh position={[0.022, 0.02, -0.026]}>
              <boxGeometry args={[0.008, 0.012, 0.016]} />
              <meshStandardMaterial color="#facc15" metalness={0.85} roughness={0.18} />
            </mesh>
            {/* Peeking cash bills */}
            <mesh position={[0, 0.038, 0.02]} rotation={[0.15, 0.1, 0.08]}>
              <boxGeometry args={[0.018, 0.018, 0.036]} />
              <meshStandardMaterial color="#22c55e" roughness={0.5} />
            </mesh>
            <mesh position={[0.004, 0.038, -0.018]} rotation={[-0.12, -0.1, -0.08]}>
              <boxGeometry args={[0.018, 0.018, 0.034]} />
              <meshStandardMaterial color="#16a34a" roughness={0.5} />
            </mesh>
          </group>
        </group>

        {/* Animated corrupt-rat head pivoted at neck [0, 0.245, 0.005] */}
        <group ref={headRef} position={[0, 0.245, 0.005]}>
          {/* Smooth round head & tapered snout */}
          <mesh position={[0, 0.095, -0.015]} scale={[1.04, 0.96, 1.02]} castShadow>
            <sphereGeometry args={[0.128, 32, 24]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.58} />
          </mesh>
          <mesh position={[0, 0.067, 0.097]} scale={[0.92, 0.78, 1.24]} castShadow>
            <sphereGeometry args={[0.072, 24, 18]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.6} />
          </mesh>
          {/* Pink nose tip */}
          <mesh position={[0, 0.079, 0.185]} castShadow>
            <sphereGeometry args={[0.022, 16, 14]} />
            <meshStandardMaterial color="#f472b6" roughness={0.28} />
          </mesh>

          {/* Large iconic round mouse ears with soft pink inner pads */}
          <group ref={leftEarRef} position={[-0.122, 0.207, -0.03]} rotation={[0.16, 0.36, 0.22]}>
            <mesh scale={[1.0, 1.0, 0.32]} castShadow>
              <sphereGeometry args={[0.092, 28, 20]} />
              <meshStandardMaterial color="#94a3b8" roughness={0.58} />
            </mesh>
            <mesh position={[0, -0.004, 0.015]} scale={[0.72, 0.72, 0.28]}>
              <sphereGeometry args={[0.088, 24, 18]} />
              <meshStandardMaterial color="#fbcfe8" roughness={0.55} />
            </mesh>
          </group>
          <group ref={rightEarRef} position={[0.122, 0.207, -0.03]} rotation={[0.16, -0.36, -0.22]}>
            <mesh scale={[1.0, 1.0, 0.32]} castShadow>
              <sphereGeometry args={[0.092, 28, 20]} />
              <meshStandardMaterial color="#94a3b8" roughness={0.58} />
            </mesh>
            <mesh position={[0, -0.004, 0.015]} scale={[0.72, 0.72, 0.28]}>
              <sphereGeometry args={[0.088, 24, 18]} />
              <meshStandardMaterial color="#fbcfe8" roughness={0.55} />
            </mesh>
          </group>

          {/* Glossy eyes, catchlights, shrewd slanted eyebrows & gold monocle */}
          <mesh position={[-0.056, 0.117, 0.093]}>
            <sphereGeometry args={[0.024, 18, 16]} />
            <meshStandardMaterial color="#0f172a" roughness={0.1} />
          </mesh>
          <mesh position={[0.056, 0.117, 0.093]}>
            <sphereGeometry args={[0.024, 18, 16]} />
            <meshStandardMaterial color="#0f172a" roughness={0.1} />
          </mesh>
          <mesh position={[-0.05, 0.125, 0.114]}>
            <sphereGeometry args={[0.008, 12, 12]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0.062, 0.125, 0.114]}>
            <sphereGeometry args={[0.008, 12, 12]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          {/* Shrewd slanted brows */}
          <mesh position={[-0.056, 0.148, 0.098]} rotation={[0.1, 0.2, -0.34]}>
            <capsuleGeometry args={[0.007, 0.034, 8, 10]} />
            <meshStandardMaterial color="#1e293b" roughness={0.7} />
          </mesh>
          <mesh position={[0.056, 0.148, 0.098]} rotation={[0.1, -0.2, 0.34]}>
            <capsuleGeometry args={[0.007, 0.034, 8, 10]} />
            <meshStandardMaterial color="#1e293b" roughness={0.7} />
          </mesh>
          {/* Gold monocle */}
          <mesh position={[0.056, 0.117, 0.115]} rotation={[0, -0.18, 0]}>
            <torusGeometry args={[0.03, 0.0045, 10, 24]} />
            <meshStandardMaterial color="#facc15" metalness={0.85} roughness={0.18} />
          </mesh>

          {/* Rosy cheeks & whiskers */}
          <mesh position={[-0.072, 0.067, 0.105]}>
            <sphereGeometry args={[0.017, 12, 12]} />
            <meshStandardMaterial color="#fda4af" roughness={0.65} />
          </mesh>
          <mesh position={[0.072, 0.067, 0.105]}>
            <sphereGeometry args={[0.017, 12, 12]} />
            <meshStandardMaterial color="#fda4af" roughness={0.65} />
          </mesh>
          {[-0.22, 0, 0.22].map((angle, idx) => (
            <group key={idx}>
              <mesh
                position={[-0.076, 0.071 + idx * 0.006, 0.143]}
                rotation={[0, -0.25, Math.PI / 2 + angle]}
              >
                <capsuleGeometry args={[0.003, 0.068, 6, 8]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.4} />
              </mesh>
              <mesh
                position={[0.076, 0.071 + idx * 0.006, 0.143]}
                rotation={[0, 0.25, Math.PI / 2 - angle]}
              >
                <capsuleGeometry args={[0.003, 0.068, 6, 8]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.4} />
              </mesh>
            </group>
          ))}
        </group>

        {/* Curved smooth pink tail sweeping up behind suit jacket */}
        <group ref={tailRef} position={[0, 0.11, -0.11]}>
          <mesh position={[0, 0.042, -0.068]} rotation={[0.3, Math.PI / 2, -0.2]} castShadow>
            <torusGeometry args={[0.095, 0.014, 14, 32, Math.PI * 1.15]} />
            <meshStandardMaterial color="#f9a8d4" roughness={0.5} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

function CrownTokenModel({
  color,
  motionRef,
}: {
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  const crownDirRef = useRef<THREE.Group>(null)
  const crownRef = useRef<THREE.Group>(null)
  const finialRef = useRef<THREE.Mesh>(null)
  const yawRef = useRef(0.3)
  const spinRef = useRef(0)

  useFrame((state, delta) => {
    const crownDir = crownDirRef.current
    const crown = crownRef.current
    if (!crownDir || !crown) return

    const m = motionRef?.current
    const dt = Math.min(delta, 0.1)
    const t = state.clock.elapsedTime
    const seed = m?.slotSeed ?? 0
    const blend = m?.moveBlend ?? 0
    const isTurn = m?.isCurrentTurn ?? false
    const inJail = m?.inJail ?? false
    const bankrupt = m?.bankrupt ?? false

    if (bankrupt) {
      crownDir.position.set(0, 0, 0)
      crownDir.rotation.set(0, 0, 0)
      crown.position.set(0, -0.02, 0)
      crown.rotation.set(0.32, spinRef.current, 0.46)
      return
    }

    // Align glide tilt direction along travel vector (+Z leans forward)
    if (m && m.dist > 0.06) {
      yawRef.current = lerpAngle(yawRef.current, Math.atan2(m.dx, m.dz), 1 - Math.exp(-12 * dt))
    }

    const swayPhase = t * 4.2 + seed
    const lateralSway = Math.sin(swayPhase) * 0.045 * blend
    crownDir.position.set(
      Math.cos(yawRef.current) * lateralSway,
      0,
      -Math.sin(yawRef.current) * lateralSway,
    )
    crownDir.rotation.set(0.2 * blend, yawRef.current, Math.sin(swayPhase) * 0.1 * blend)

    // Regal hover + turntable spin (faster & higher while gliding across tiles)
    const idleAmp = inJail ? 0.25 : isTurn ? 1.3 : 0.75
    const idleHoverY = (inJail ? 0.005 : 0.028) + Math.sin(t * 2.2 + seed) * 0.018 * idleAmp
    const idleTiltZ = inJail ? 0 : Math.sin(t * 1.4 + seed) * 0.055 * idleAmp
    const glideLift = 0.24 * blend + Math.cos(t * 5.0 + seed) * 0.032 * blend

    spinRef.current = (spinRef.current + dt * ((inJail ? 0.15 : isTurn ? 0.95 : 0.45) + blend * 2.4)) % (Math.PI * 2)
    crown.position.set(0, idleHoverY * (1 - blend * 0.5) + glideLift, 0)
    crown.rotation.set(0, spinRef.current, idleTiltZ * (1 - blend))

    if (finialRef.current) {
      const shimmer = 1 + Math.sin(t * 4.5 + seed) * (isTurn ? 0.14 : 0.07) + blend * 0.12
      finialRef.current.scale.setScalar(shimmer)
    }
  })

  const prongAngles = Array.from({ length: 8 }, (_, i) => (i * Math.PI * 2) / 8)

  return (
    <group>
      {/* Sleek dark & player-colored pedestal grounded on tile */}
      <mesh position={[0, 0.036, 0]} castShadow>
        <cylinderGeometry args={[0.215, 0.245, 0.064, 36]} />
        <meshStandardMaterial color="#1e293b" metalness={0.35} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.068, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.216, 0.015, 16, 40]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.25} roughness={0.28} />
      </mesh>

      <group ref={crownDirRef}>
        <group ref={crownRef}>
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
          <mesh ref={finialRef} position={[0, 0.432, 0]}>
            <sphereGeometry args={[0.032, 20, 18]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive={color}
              emissiveIntensity={0.55}
              roughness={0.1}
            />
          </mesh>
        </group>
      </group>
    </group>
  )
}

function GemTokenModel({
  color,
  motionRef,
}: {
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  const chaliceRef = useRef<THREE.Group>(null)
  const clawsRef = useRef<THREE.Group>(null)
  const diamondRef = useRef<THREE.Group>(null)
  const yawRef = useRef(0.3)
  const spinRef = useRef(0)

  useFrame((state, delta) => {
    const chalice = chaliceRef.current
    const diamond = diamondRef.current
    if (!chalice || !diamond) return

    const m = motionRef?.current
    const dt = Math.min(delta, 0.1)
    const t = state.clock.elapsedTime
    const seed = m?.slotSeed ?? 0
    const blend = m?.moveBlend ?? 0
    const isTurn = m?.isCurrentTurn ?? false
    const inJail = m?.inJail ?? false
    const bankrupt = m?.bankrupt ?? false

    if (bankrupt) {
      chalice.position.set(0, -0.015, 0)
      chalice.rotation.set(0.38, 0, 0.55)
      diamond.position.set(0, 0.25, 0)
      diamond.rotation.set(0.25, spinRef.current, 0.3)
      return
    }

    if (m && m.dist > 0.06) {
      yawRef.current = lerpAngle(yawRef.current, Math.atan2(m.dx, m.dz), 1 - Math.exp(-12 * dt))
    }

    // Chalice glides smoothly with subtle orbital sway; crystal levitates above claws & spins vividly
    const swayPhase = t * 4.5 + seed
    const lateralSway = Math.sin(swayPhase) * 0.048 * blend
    chalice.position.set(
      Math.cos(yawRef.current) * lateralSway,
      0.045 * blend + Math.sin(t * 5.2 + seed) * 0.018 * blend,
      -Math.sin(yawRef.current) * lateralSway,
    )
    chalice.rotation.set(
      Math.cos(yawRef.current) * 0.14 * blend,
      0,
      -Math.sin(yawRef.current) * 0.14 * blend + Math.sin(swayPhase) * 0.08 * blend,
    )

    const idleAmp = inJail ? 0.2 : isTurn ? 1.3 : 0.75
    const crystalLift = inJail ? -0.015 : 0.042 + Math.sin(t * 2.6 + seed) * 0.028 * idleAmp + 0.22 * blend
    const spinRate = (inJail ? 0.2 : isTurn ? 1.85 : 0.85) + blend * 5.5
    spinRef.current = (spinRef.current + dt * spinRate) % (Math.PI * 2)

    diamond.position.set(0, 0.28 + crystalLift, 0)
    diamond.rotation.set(
      (inJail ? 0 : Math.sin(t * 1.9 + seed) * 0.085) + 0.22 * blend,
      spinRef.current,
      inJail ? 0 : Math.cos(t * 1.7 + seed) * 0.085,
    )

    if (clawsRef.current) {
      const clawSpread = inJail ? 0.96 : 1 + Math.sin(t * 2.6 + seed) * (isTurn ? 0.055 : 0.025) + blend * 0.12
      clawsRef.current.scale.set(clawSpread, 1, clawSpread)
    }
  })

  const prongAngles = [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2]

  return (
    <group ref={chaliceRef}>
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
      <group ref={clawsRef}>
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
      </group>

      {/* Levitating spinning multi-facet diamond pivoted at its center */}
      <group ref={diamondRef} position={[0, 0.28, 0]}>
        <mesh position={[0, -0.06, 0]} rotation={[Math.PI, 0, 0]} castShadow>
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
        <mesh position={[0, 0.06, 0]} castShadow>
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
        <mesh position={[0, 0.11, 0]}>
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
    </group>
  )
}

function HatTokenModel({
  color,
  motionRef,
}: {
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  const hatRef = useRef<THREE.Group>(null)
  const featherRef = useRef<THREE.Group>(null)
  const yawRef = useRef(0.3)

  useFrame((state, delta) => {
    const hat = hatRef.current
    if (!hat) return

    const m = motionRef?.current
    const dt = Math.min(delta, 0.1)
    const t = state.clock.elapsedTime
    const seed = m?.slotSeed ?? 0
    const blend = m?.moveBlend ?? 0
    const isTurn = m?.isCurrentTurn ?? false
    const inJail = m?.inJail ?? false
    const bankrupt = m?.bankrupt ?? false

    if (bankrupt) {
      hat.position.set(0, 0.015, 0)
      hat.rotation.set(0.4, yawRef.current, 0.65)
      if (featherRef.current) featherRef.current.rotation.set(0, 0, 0)
      return
    }

    // Face golden buckle (+Z) toward direction of travel smoothly
    let yawDiff = 0
    if (m && m.dist > 0.06) {
      const targetYaw = Math.atan2(m.dx, m.dz)
      const alpha = 1 - Math.exp(-13 * dt)
      yawDiff = shortestAngleDiff(yawRef.current, targetYaw) * alpha
      yawRef.current += yawDiff
    } else {
      yawRef.current = lerpAngle(yawRef.current, 0.3, 1 - Math.exp(-4 * dt))
    }

    // Idle gentle levitation & polite magician "tip o' the hat" nod vs jaunty bounding stride
    const idleAmp = inJail ? 0.25 : isTurn ? 1.25 : 0.7
    const idleHoverY = inJail ? 0.005 : 0.015 + Math.sin(t * 2.3 + seed) * 0.015 * idleAmp
    const tipGreeting = !inJail && isTurn ? Math.pow(Math.max(0, Math.sin(t * 1.5 + seed)), 6) * 0.24 : 0
    const idleSwayZ = inJail ? 0 : Math.sin(t * 1.6 + seed) * 0.045 * idleAmp

    const stridePhase = t * 10.5 + seed
    const weavePhase = t * 4.4 + seed
    const hatArcY = Math.abs(Math.sin(stridePhase)) * 0.11 * blend
    const lateralWeave = Math.sin(weavePhase) * 0.045 * blend
    const jauntyYaw = Math.sin(weavePhase) * 0.18 * blend
    const jauntyRoll = Math.sin(stridePhase) * 0.18 * blend + THREE.MathUtils.clamp(yawDiff * 1.8, -0.3, 0.3) * blend
    const brimDip = (0.16 + Math.cos(stridePhase * 2) * 0.09) * blend

    hat.position.set(
      Math.cos(yawRef.current) * lateralWeave,
      idleHoverY * (1 - blend * 0.5) + hatArcY,
      -Math.sin(yawRef.current) * lateralWeave,
    )
    hat.rotation.set(
      tipGreeting * (1 - blend) + brimDip,
      yawRef.current + jauntyYaw,
      idleSwayZ * (1 - blend) + jauntyRoll,
    )

    if (featherRef.current) {
      const featherWave = inJail ? 0 : Math.sin(t * 4.5 + seed) * 0.1 + Math.sin(stridePhase) * 0.22 * blend
      featherRef.current.rotation.set(0, 0, featherWave)
    }
  })

  return (
    <group>
      {/* Grounded pedestal */}
      <mesh position={[0, 0.028, 0]} castShadow>
        <cylinderGeometry args={[0.23, 0.25, 0.04, 36]} />
        <meshStandardMaterial color="#0f172a" roughness={0.45} />
      </mesh>

      <group ref={hatRef}>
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
        {/* Stylish bouncing golden feather tucked at ribbon */}
        <group ref={featherRef} position={[0.155, 0.148, 0.04]}>
          <mesh position={[0.013, 0.067, 0]} rotation={[0.18, 0, -0.28]} castShadow>
            <capsuleGeometry args={[0.012, 0.12, 10, 14]} />
            <meshStandardMaterial color="#fde047" metalness={0.35} roughness={0.3} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

function PigTokenModel({
  color,
  motionRef,
}: {
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  const pigYawRef = useRef<THREE.Group>(null)
  const pigRollPivotRef = useRef<THREE.Group>(null)
  const headRef = useRef<THREE.Group>(null)
  const leftEarRef = useRef<THREE.Group>(null)
  const rightEarRef = useRef<THREE.Group>(null)
  const leftFrontLegRef = useRef<THREE.Group>(null)
  const rightFrontLegRef = useRef<THREE.Group>(null)
  const leftHindLegRef = useRef<THREE.Group>(null)
  const rightHindLegRef = useRef<THREE.Group>(null)
  const tailRef = useRef<THREE.Group>(null)
  const mudDropRefs = useRef<(THREE.Mesh | null)[]>([null, null, null, null, null, null])
  const yawRef = useRef(0.3)

  useFrame((state, delta) => {
    const pigYaw = pigYawRef.current
    const pigRollPivot = pigRollPivotRef.current
    const head = headRef.current
    if (!pigYaw || !pigRollPivot || !head) return

    const m = motionRef?.current
    const dt = Math.min(delta, 0.1)
    const t = state.clock.elapsedTime
    const seed = m?.slotSeed ?? 0
    const blend = m?.moveBlend ?? 0
    const isTurn = m?.isCurrentTurn ?? false
    const inJail = m?.inJail ?? false
    const bankrupt = m?.bankrupt ?? false

    if (bankrupt) {
      pigYaw.position.set(0, 0, 0)
      pigYaw.rotation.set(0, yawRef.current, 0)
      pigRollPivot.position.set(0, 0.145, 0)
      pigRollPivot.rotation.set(0.18, 0, 1.52)
      head.rotation.set(0.25, 0, 0.15)
      for (const drop of mudDropRefs.current) {
        if (drop) drop.visible = false
      }
      return
    }

    // Smooth yaw heading (+Z is pig snout front)
    let yawDiff = 0
    if (m && m.dist > 0.06) {
      const targetYaw = Math.atan2(m.dx, m.dz)
      const alpha = 1 - Math.exp(-12 * dt)
      yawDiff = shortestAngleDiff(yawRef.current, targetYaw) * alpha
      yawRef.current += yawDiff
    } else {
      yawRef.current = lerpAngle(yawRef.current, 0.3, 1 - Math.exp(-4 * dt))
    }

    // Idle routine (~6.4s cycle): stand cheerfully -> flop down & roll around in mud -> hop back up & shake off
    const cycle = ((t + seed * 1.7) % 6.4 + 6.4) % 6.4
    let rollWeight = 0
    let mudWallowAngle = 0
    let shakeRoll = 0
    if (!inJail) {
      if (cycle >= 1.8 && cycle < 2.35) {
        rollWeight = THREE.MathUtils.smoothstep((cycle - 1.8) / 0.55, 0, 1)
        mudWallowAngle = rollWeight * 2.55
      } else if (cycle >= 2.35 && cycle < 4.75) {
        rollWeight = 1
        mudWallowAngle = 2.65 + Math.sin((cycle - 2.35) * 6.4) * 1.1
      } else if (cycle >= 4.75 && cycle < 5.3) {
        rollWeight = 1 - THREE.MathUtils.smoothstep((cycle - 4.75) / 0.55, 0, 1)
        mudWallowAngle = rollWeight * 2.55
      } else if (cycle >= 5.35 && cycle < 5.95) {
        shakeRoll = Math.sin((cycle - 5.35) * 38) * 0.16 * (1 - (cycle - 5.35) / 0.6)
      }
    }

    const idleRollWeight = rollWeight * (1 - blend)
    const activeWallowZ = mudWallowAngle * (1 - blend)

    // Cheerful, messy scrambling pig trot across tiles (multi-frequency playful chaos, continuous X/Z glide)
    const stridePhase = t * 16.5 + seed
    const weavePhase = t * 5.2 + seed
    const messyYaw = (Math.sin(weavePhase) * 0.24 + Math.sin(t * 8.7 + seed) * 0.11) * blend
    const lateralChaos = (Math.sin(weavePhase - 0.4) * 0.056 + Math.sin(t * 8.7 + seed) * 0.018) * blend
    const trotHopY = Math.abs(Math.sin(stridePhase * 0.65)) * 0.075 * blend
    const trotWaddleZ = Math.sin(stridePhase * 0.72) * 0.24 * blend
    const trotPitchX = (0.08 + Math.cos(stridePhase * 1.3) * 0.11) * blend

    pigYaw.position.set(
      Math.cos(yawRef.current) * lateralChaos,
      trotHopY,
      -Math.sin(yawRef.current) * lateralChaos,
    )
    pigYaw.rotation.set(0, yawRef.current + messyYaw, 0)

    const standBreathY = inJail ? 0.003 : Math.sin(t * 2.8 + seed) * (isTurn ? 0.008 : 0.005)
    const pivotY = THREE.MathUtils.lerp(0.165 + standBreathY, 0.15, idleRollWeight)
    pigRollPivot.position.set(0, pivotY, 0)
    pigRollPivot.rotation.set(
      trotPitchX + Math.sin(t * 9 + seed) * 0.08 * idleRollWeight,
      0,
      activeWallowZ + shakeRoll * (1 - blend) + trotWaddleZ,
    )

    // Cheerful bobbing snout, curious idle sniffs & goofy mud-bath grins
    const sniffPulse = !inJail && rollWeight < 0.1 ? Math.pow(Math.max(0, Math.sin(t * 3.4 + seed)), 10) * 0.14 : 0
    const idleHeadYaw = inJail ? 0 : Math.sin(t * 1.45 + seed) * (isTurn ? 0.22 : 0.1) * (1 - idleRollWeight)
    const wallowHeadWiggle = Math.sin(t * 11 + seed) * 0.22 * idleRollWeight
    const trotHeadBob = Math.sin(t * 12 + seed) * 0.15 * blend
    const headTurnLook = THREE.MathUtils.clamp(yawDiff * 2.0, -0.35, 0.35) * blend
    head.rotation.set(
      (inJail ? 0.14 : sniffPulse) * (1 - blend) + trotHeadBob,
      idleHeadYaw + wallowHeadWiggle + headTurnLook,
      shakeRoll * 1.3 * (1 - blend) - trotWaddleZ * 0.45,
    )

    // Floppy ears slap cheerfully while scrambling or rolling
    const earFlapL = inJail
      ? -0.2
      : Math.sin(t * 18 + seed) * 0.36 * blend + Math.sin(t * 13 + seed) * 0.22 * idleRollWeight + shakeRoll * 1.8
    const earFlapR = inJail
      ? -0.2
      : Math.cos(t * 18 + seed) * 0.36 * blend - Math.sin(t * 13 + seed) * 0.22 * idleRollWeight - shakeRoll * 1.8
    if (leftEarRef.current) leftEarRef.current.rotation.set(0.42 + earFlapL, 0.25, 0.62 + earFlapL * 0.5)
    if (rightEarRef.current) rightEarRef.current.rotation.set(0.42 + earFlapR, -0.25, -0.62 - earFlapR * 0.5)

    // Messy uncoordinated scrambling legs when walking + frantic air-paddling during mud bath
    const legMotions = [
      { ref: leftFrontLegRef.current, phase: stridePhase, kickOff: 0 },
      { ref: rightFrontLegRef.current, phase: stridePhase + 2.45, kickOff: 1.4 },
      { ref: leftHindLegRef.current, phase: stridePhase + 2.9, kickOff: 2.7 },
      { ref: rightHindLegRef.current, phase: stridePhase + 0.55, kickOff: 4.1 },
    ]
    for (const { ref, phase, kickOff } of legMotions) {
      if (!ref) continue
      const walkSwing = Math.sin(phase) * 0.72 * blend
      const mudKick = Math.sin(t * 15 + kickOff + seed) * 0.62 * idleRollWeight
      ref.rotation.set(walkSwing + mudKick, 0, Math.cos(t * 13 + kickOff) * 0.22 * idleRollWeight)
    }

    // Hyperactive curly tail spin!
    if (tailRef.current) {
      tailRef.current.rotation.z += dt * ((inJail ? 0.5 : isTurn ? 6.5 : 3.2) + blend * 12.0 + idleRollWeight * 9.0)
    }

    // Splashing mud droplets around puddle when wallowing or kicking mud in messy sprint
    const splashActivity = Math.max(idleRollWeight, blend)
    for (let i = 0; i < mudDropRefs.current.length; i += 1) {
      const drop = mudDropRefs.current[i]
      if (!drop) continue
      if (inJail || splashActivity < 0.12) {
        drop.visible = false
        continue
      }
      drop.visible = true
      const life = ((t * 2.6 + i * 0.17 + seed) % 1 + 1) % 1
      const ang = i * 1.05 + seed
      const radius = 0.14 + life * 0.14
      const arcY = 0.03 + Math.sin(life * Math.PI) * (0.095 + blend * 0.04)
      drop.position.set(Math.cos(ang) * radius, arcY, Math.sin(ang) * radius)
      drop.scale.setScalar((0.55 + Math.sin(life * Math.PI) * 0.65) * splashActivity)
    }
  })

  const renderTrotter = (legRef: RefObject<THREE.Group | null>, pos: [number, number, number]) => (
    <group ref={legRef} position={pos}>
      <mesh position={[0, -0.034, 0]} castShadow>
        <capsuleGeometry args={[0.023, 0.042, 10, 14]} />
        <meshStandardMaterial color="#fda4af" roughness={0.52} />
      </mesh>
      <mesh position={[0, -0.066, 0.004]} castShadow>
        <cylinderGeometry args={[0.022, 0.026, 0.022, 16]} />
        <meshStandardMaterial color="#451a03" roughness={0.45} />
      </mesh>
    </group>
  )

  return (
    <group>
      {/* Glossy wet brown mud puddle + player-colored puddle rim grounded on tile */}
      <mesh position={[0, 0.016, 0]} castShadow>
        <cylinderGeometry args={[0.245, 0.26, 0.024, 36]} />
        <meshPhysicalMaterial color="#5c3a21" roughness={0.14} metalness={0.1} clearcoat={0.9} />
      </mesh>
      <mesh position={[0, 0.028, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.248, 0.013, 14, 40]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.22} roughness={0.32} />
      </mesh>
      {[
        [-0.18, 0.02, 0.11, 0.055],
        [0.19, 0.02, -0.09, 0.05],
        [-0.12, 0.02, -0.17, 0.046],
        [0.14, 0.02, 0.16, 0.048],
      ].map(([mx, my, mz, mr], idx) => (
        <mesh key={`mud-${idx}`} position={[mx, my, mz]} scale={[1.2, 0.35, 1.0]}>
          <sphereGeometry args={[mr, 14, 10]} />
          <meshPhysicalMaterial color="#451a03" roughness={0.16} clearcoat={0.85} />
        </mesh>
      ))}
      {/* Dynamic flying mud droplets */}
      {[0, 1, 2, 3, 4, 5].map((idx) => (
        <mesh
          key={`drop-${idx}`}
          ref={(el) => {
            mudDropRefs.current[idx] = el
          }}
          position={[0, 0.03, 0]}
        >
          <sphereGeometry args={[0.018, 10, 8]} />
          <meshStandardMaterial color="#5c3a21" roughness={0.25} />
        </mesh>
      ))}

      <group ref={pigYawRef}>
        {/* Pivot centered at torso height [0, 0.165, 0] so belly-up mud rolling rotates cleanly on puddle */}
        <group ref={pigRollPivotRef} position={[0, 0.165, 0]}>
          {/* Plump rosy-pink piglet barrel body + mud patches */}
          <mesh position={[0, 0, -0.01]} scale={[1.02, 0.94, 1.24]} castShadow>
            <sphereGeometry args={[0.135, 32, 24]} />
            <meshStandardMaterial color="#fda4af" roughness={0.48} />
          </mesh>
          <mesh position={[-0.085, -0.04, -0.02]} scale={[0.7, 0.85, 1.1]}>
            <sphereGeometry args={[0.052, 16, 12]} />
            <meshStandardMaterial color="#78350f" roughness={0.35} />
          </mesh>
          <mesh position={[0.075, -0.06, 0.03]} scale={[0.85, 0.65, 0.95]}>
            <sphereGeometry args={[0.046, 16, 12]} />
            <meshStandardMaterial color="#5c3a21" roughness={0.35} />
          </mesh>

          {/* Sporty player-colored neck bandana */}
          <mesh position={[0, 0.032, 0.105]} rotation={[Math.PI / 2 + 0.35, 0, 0]} castShadow>
            <torusGeometry args={[0.095, 0.016, 14, 30]} />
            <meshStandardMaterial color={color} roughness={0.42} />
          </mesh>

          {/* 4 stubby trotters with dark hooves */}
          {renderTrotter(leftFrontLegRef, [-0.076, -0.05, 0.086])}
          {renderTrotter(rightFrontLegRef, [0.076, -0.05, 0.086])}
          {renderTrotter(leftHindLegRef, [-0.078, -0.05, -0.092])}
          {renderTrotter(rightHindLegRef, [0.078, -0.05, -0.092])}

          {/* Piggy head with flat pink oval snout & floppy ears */}
          <group ref={headRef} position={[0, 0.05, 0.125]}>
            <mesh position={[0, 0.02, 0.042]} scale={[1.04, 0.96, 1.0]} castShadow>
              <sphereGeometry args={[0.112, 28, 22]} />
              <meshStandardMaterial color="#fda4af" roughness={0.48} />
            </mesh>
            {/* Flat oval snout + nostrils */}
            <mesh position={[0, 0.004, 0.145]} rotation={[Math.PI / 2, 0, 0]} scale={[1.18, 1.0, 0.82]} castShadow>
              <cylinderGeometry args={[0.046, 0.048, 0.036, 24]} />
              <meshStandardMaterial color="#f472b6" roughness={0.4} />
            </mesh>
            <mesh position={[-0.018, 0.005, 0.164]}>
              <sphereGeometry args={[0.01, 10, 10]} />
              <meshStandardMaterial color="#831843" roughness={0.3} />
            </mesh>
            <mesh position={[0.018, 0.005, 0.164]}>
              <sphereGeometry args={[0.01, 10, 10]} />
              <meshStandardMaterial color="#831843" roughness={0.3} />
            </mesh>

            {/* Bright happy eyes & rosy cheeks */}
            <mesh position={[-0.052, 0.046, 0.125]}>
              <sphereGeometry args={[0.02, 16, 14]} />
              <meshStandardMaterial color="#0f172a" roughness={0.12} />
            </mesh>
            <mesh position={[0.052, 0.046, 0.125]}>
              <sphereGeometry args={[0.02, 16, 14]} />
              <meshStandardMaterial color="#0f172a" roughness={0.12} />
            </mesh>
            <mesh position={[-0.047, 0.053, 0.142]}>
              <sphereGeometry args={[0.007, 10, 10]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
            <mesh position={[0.057, 0.053, 0.142]}>
              <sphereGeometry args={[0.007, 10, 10]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
            <mesh position={[-0.072, 0.006, 0.105]}>
              <sphereGeometry args={[0.016, 12, 12]} />
              <meshStandardMaterial color="#fb7185" roughness={0.6} />
            </mesh>
            <mesh position={[0.072, 0.006, 0.105]}>
              <sphereGeometry args={[0.016, 12, 12]} />
              <meshStandardMaterial color="#fb7185" roughness={0.6} />
            </mesh>

            {/* Floppy pig ears */}
            <group ref={leftEarRef} position={[-0.086, 0.1, 0.025]} rotation={[0.42, 0.25, 0.62]}>
              <mesh scale={[0.9, 1.15, 0.38]} castShadow>
                <sphereGeometry args={[0.048, 18, 14]} />
                <meshStandardMaterial color="#f472b6" roughness={0.5} />
              </mesh>
            </group>
            <group ref={rightEarRef} position={[0.086, 0.1, 0.025]} rotation={[0.42, -0.25, -0.62]}>
              <mesh scale={[0.9, 1.15, 0.38]} castShadow>
                <sphereGeometry args={[0.048, 18, 14]} />
                <meshStandardMaterial color="#f472b6" roughness={0.5} />
              </mesh>
            </group>
          </group>

          {/* Curly corkscrew piglet tail */}
          <group ref={tailRef} position={[0, 0.025, -0.172]}>
            <mesh position={[0.008, 0, -0.016]} rotation={[0.25, 0.2, 0]} castShadow>
              <torusGeometry args={[0.024, 0.009, 12, 22, Math.PI * 1.55]} />
              <meshStandardMaterial color="#f472b6" roughness={0.48} />
            </mesh>
            <mesh position={[-0.006, 0.012, -0.028]} rotation={[-0.2, -0.2, 1.2]}>
              <torusGeometry args={[0.016, 0.007, 10, 18, Math.PI * 1.4]} />
              <meshStandardMaterial color="#f472b6" roughness={0.48} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  )
}

function CapingTokenModel({
  color,
  motionRef,
}: {
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  const bodyRef = useRef<THREE.Group>(null)
  const headRef = useRef<THREE.Group>(null)
  const capingRef = useRef<THREE.Group>(null)
  const leftArmRef = useRef<THREE.Group>(null)
  const rightArmRef = useRef<THREE.Group>(null)
  const leftFootRef = useRef<THREE.Mesh>(null)
  const rightFootRef = useRef<THREE.Mesh>(null)
  const stalkRef = useRef<THREE.Group>(null)
  const sashTailRef = useRef<THREE.Mesh>(null)
  const yawRef = useRef(0.3)

  useFrame((state, delta) => {
    const body = bodyRef.current
    const head = headRef.current
    const caping = capingRef.current
    if (!body || !head || !caping) return

    const m = motionRef?.current
    const dt = Math.min(delta, 0.1)
    const t = state.clock.elapsedTime
    const seed = m?.slotSeed ?? 0
    const blend = m?.moveBlend ?? 0
    const isTurn = m?.isCurrentTurn ?? false
    const inJail = m?.inJail ?? false
    const bankrupt = m?.bankrupt ?? false

    if (bankrupt) {
      body.position.set(0, 0.02, 0)
      body.rotation.set(0.32, yawRef.current, 0.45)
      head.rotation.set(0.26, 0, 0.15)
      caping.position.set(0, 0.135, 0.02)
      caping.rotation.set(0.28, 0, 0.24)
      return
    }

    // Smooth yaw heading (+Z is farmer character front)
    let yawDiff = 0
    if (m && m.dist > 0.06) {
      const targetYaw = Math.atan2(m.dx, m.dz)
      const alpha = 1 - Math.exp(-13 * dt)
      yawDiff = shortestAngleDiff(yawRef.current, targetYaw) * alpha
      yawRef.current += yawDiff
    } else {
      yawRef.current = lerpAngle(yawRef.current, 0.3, 1 - Math.exp(-4 * dt))
    }

    // Idle routine (~6.0s cycle): relaxed stance & casual glances -> lift caping to fan face -> put back on
    const cycle = ((t + seed * 1.3) % 6.0 + 6.0) % 6.0
    let fanWeight = 0
    let fanWave = 0
    if (!inJail && cycle >= 2.2 && cycle < 3.8) {
      const fp = (cycle - 2.2) / 1.6
      fanWeight = Math.sin(fp * Math.PI)
      fanWave = Math.sin((cycle - 2.2) * 14) * 0.16 * fanWeight
    }
    const activeFan = fanWeight * (1 - blend)

    // Walking stride across tiles (smooth continuous X/Z via activeTokenMove)
    const stridePhase = t * 11.2 + seed
    const weavePhase = t * 4.2 + seed
    const walkWeaveYaw = Math.sin(weavePhase) * 0.08 * blend
    const walkBounce = Math.abs(Math.sin(stridePhase)) * 0.065 * blend
    const walkWaddleRoll = Math.sin(stridePhase) * 0.13 * blend
    const walkStepTwist = Math.cos(stridePhase) * 0.11 * blend
    const walkLeanForward = 0.16 * blend

    const idleAmp = inJail ? 0.3 : isTurn ? 1.25 : 0.75
    const idleBreathY = Math.sin(t * 2.3 + seed) * 0.007 * idleAmp
    const idleSwayRoll = inJail ? 0 : Math.sin(t * 1.3 + seed) * 0.035 * idleAmp

    body.position.set(0, idleBreathY * (1 - blend * 0.5) + walkBounce, 0)
    body.rotation.set(
      walkLeanForward,
      yawRef.current + walkWeaveYaw + walkStepTwist,
      idleSwayRoll * (1 - blend) + walkWaddleRoll,
    )

    // Head looks calmly around when idle, peeks into corners while walking, & tilts back slightly while fanning
    const headIdleYaw = inJail ? 0 : Math.sin(t * 1.1 + seed) * (isTurn ? 0.2 : 0.09) * (1 - activeFan)
    const headTurnLook = THREE.MathUtils.clamp(yawDiff * 2.0, -0.35, 0.35) * blend
    const headJailDroop = inJail ? 0.22 : 0
    head.rotation.set(
      headJailDroop * (1 - blend) - 0.14 * activeFan - walkLeanForward * 0.4 + Math.sin(stridePhase * 2) * 0.05 * blend,
      headIdleYaw * (1 - blend) + headTurnLook,
      -walkWaddleRoll * 0.45,
    )

    // Woven bamboo caping: lifts & fans slightly on idle, drops low in jail, bounces playfully on walk
    caping.position.set(0, 0.138 + activeFan * 0.055 + walkBounce * 0.25, activeFan * 0.012)
    caping.rotation.set(
      (inJail ? 0.18 : -0.14) - activeFan * 0.38 + fanWave + Math.cos(stridePhase * 2) * 0.04 * blend,
      0,
      activeFan * 0.22 + Math.sin(stridePhase) * 0.06 * blend,
    )

    // Left arm reaches up to caping brim while fanning, otherwise swings naturally with strides
    if (leftArmRef.current) {
      const leftWalkSwing = Math.sin(stridePhase) * 0.52 * blend
      leftArmRef.current.rotation.set(
        THREE.MathUtils.lerp(leftWalkSwing, -1.45, activeFan),
        0,
        -0.16 - activeFan * 0.18,
      )
    }

    // Right arm carries the mini hoe: taps gently at side in idle, then hoists hoe over shoulder when walking!
    if (rightArmRef.current) {
      const idleHoeTap = !inJail && isTurn ? Math.pow(Math.max(0, Math.sin(t * 2.4 + seed)), 6) * 0.18 : 0
      const walkShoulderSwing = Math.sin(stridePhase) * 0.14 * blend
      rightArmRef.current.rotation.set(
        THREE.MathUtils.lerp(-0.35 - idleHoeTap, -1.78 + walkShoulderSwing, blend),
        0,
        0.14 - 0.18 * blend,
      )
    }

    // Alternating sandal steps when walking
    const leftStep = Math.max(0, Math.sin(stridePhase)) * blend
    const rightStep = Math.max(0, -Math.sin(stridePhase)) * blend
    if (leftFootRef.current) {
      leftFootRef.current.position.set(-0.056, 0.072 + leftStep * 0.032, 0.022 + Math.sin(stridePhase) * 0.055 * blend)
    }
    if (rightFootRef.current) {
      rightFootRef.current.position.set(0.056, 0.072 + rightStep * 0.032, 0.022 - Math.sin(stridePhase) * 0.055 * blend)
    }

    // Mouth grass/rice stalk & trailing shoulder sash sway softly in breeze / stride
    if (stalkRef.current) {
      stalkRef.current.rotation.set(
        0.25 + Math.sin(t * 3.8 + seed) * 0.12 + Math.sin(stridePhase * 2) * 0.14 * blend,
        0,
        -0.35 + Math.cos(t * 3.1 + seed) * 0.1,
      )
    }
    if (sashTailRef.current) {
      sashTailRef.current.rotation.set(
        0.25 + 0.32 * blend + Math.cos(stridePhase) * 0.12 * blend,
        0,
        Math.sin(t * 2.4 + seed) * 0.05 + Math.sin(stridePhase) * 0.15 * blend,
      )
    }
  })

  return (
    <group>
      {/* Earth & paddy-grass pedestal grounded on tile */}
      <mesh position={[0, 0.028, 0]} castShadow>
        <cylinderGeometry args={[0.21, 0.24, 0.052, 32]} />
        <meshStandardMaterial color="#3f2e21" roughness={0.65} />
      </mesh>
      <mesh position={[0, 0.056, 0]}>
        <cylinderGeometry args={[0.205, 0.21, 0.012, 32]} />
        <meshStandardMaterial color="#4d7c0f" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.064, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.212, 0.014, 16, 36]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.25} roughness={0.3} />
      </mesh>

      <group ref={bodyRef}>
        {/* Sandals / feet */}
        <mesh ref={leftFootRef} position={[-0.056, 0.072, 0.022]} castShadow>
          <boxGeometry args={[0.044, 0.02, 0.084]} />
          <meshStandardMaterial color="#78350f" roughness={0.65} />
        </mesh>
        <mesh ref={rightFootRef} position={[0.056, 0.072, 0.022]} castShadow>
          <boxGeometry args={[0.044, 0.02, 0.084]} />
          <meshStandardMaterial color="#78350f" roughness={0.65} />
        </mesh>

        {/* Traditional tunic torso + player-colored belt & shoulder sash */}
        <mesh position={[0, 0.152, 0]} scale={[1.05, 0.9, 0.92]} castShadow>
          <sphereGeometry args={[0.142, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
          <meshStandardMaterial color="#334155" roughness={0.65} />
        </mesh>
        <mesh position={[0, 0.095, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.04, 0.92, 1.0]}>
          <torusGeometry args={[0.138, 0.015, 14, 32]} />
          <meshStandardMaterial color={color} roughness={0.45} />
        </mesh>
        {/* Diagonal player-colored shoulder sash (selempang kain) + trailing hip end */}
        <mesh position={[0, 0.165, 0.004]} rotation={[0.12, 0, 0.68]} scale={[0.88, 1.08, 0.94]} castShadow>
          <torusGeometry args={[0.118, 0.018, 12, 32]} />
          <meshStandardMaterial color={color} roughness={0.48} />
        </mesh>
        <mesh ref={sashTailRef} position={[-0.12, 0.115, -0.055]} rotation={[0.25, 0, 0.18]} castShadow>
          <capsuleGeometry args={[0.016, 0.09, 8, 12]} />
          <meshStandardMaterial color={color} roughness={0.5} />
        </mesh>

        {/* Neck */}
        <mesh position={[0, 0.228, 0]} castShadow>
          <cylinderGeometry args={[0.055, 0.068, 0.06, 20]} />
          <meshStandardMaterial color="#d99b6c" roughness={0.55} />
        </mesh>

        {/* Left & Right Arms (Right hand holds mini farmer hoe!) */}
        <group ref={leftArmRef} position={[-0.138, 0.205, 0.012]} rotation={[0, 0, -0.16]}>
          <mesh position={[-0.008, -0.042, 0.01]} rotation={[0.2, 0, 0.1]} castShadow>
            <capsuleGeometry args={[0.022, 0.056, 8, 12]} />
            <meshStandardMaterial color="#d99b6c" roughness={0.55} />
          </mesh>
        </group>

        <group ref={rightArmRef} position={[0.138, 0.205, 0.012]} rotation={[-0.35, 0, 0.14]}>
          <mesh position={[0.008, -0.042, 0.01]} rotation={[0.2, 0, -0.1]} castShadow>
            <capsuleGeometry args={[0.022, 0.056, 8, 12]} />
            <meshStandardMaterial color="#d99b6c" roughness={0.55} />
          </mesh>
          {/* Mini Bamboo-Handle Hoe (Cangkul) held in right hand */}
          <group position={[0.02, -0.072, 0.022]} rotation={[Math.PI / 2 - 0.15, 0, 0]}>
            <mesh position={[0, 0.09, 0]} castShadow>
              <capsuleGeometry args={[0.01, 0.28, 8, 12]} />
              <meshStandardMaterial color="#a16207" roughness={0.62} />
            </mesh>
            {/* Iron hoe blade collar & angled metal blade at top end */}
            <mesh position={[0, 0.225, 0]} castShadow>
              <cylinderGeometry args={[0.017, 0.017, 0.026, 12]} />
              <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.225, 0.046]} rotation={[0.35, 0, 0]} castShadow>
              <boxGeometry args={[0.058, 0.014, 0.088]} />
              <meshStandardMaterial color="#64748b" metalness={0.78} roughness={0.28} />
            </mesh>
          </group>
        </group>

        {/* Expressive Head + Mouth Rice Stalk + Wide Woven Bamboo Caping */}
        <group ref={headRef} position={[0, 0.26, 0.005]}>
          <mesh position={[0, 0.068, 0]} scale={[0.96, 1.02, 0.98]} castShadow>
            <sphereGeometry args={[0.126, 28, 22]} />
            <meshStandardMaterial color="#d99b6c" roughness={0.54} />
          </mesh>
          {/* Dark hair at nape/temples */}
          <mesh position={[0, 0.09, -0.018]} scale={[0.98, 0.85, 0.96]}>
            <sphereGeometry args={[0.123, 24, 18]} />
            <meshStandardMaterial color="#1e293b" roughness={0.8} />
          </mesh>
          {/* Ears */}
          <mesh position={[-0.12, 0.064, -0.006]} scale={[0.5, 0.9, 0.72]}>
            <sphereGeometry args={[0.026, 14, 12]} />
            <meshStandardMaterial color="#c9885b" roughness={0.56} />
          </mesh>
          <mesh position={[0.12, 0.064, -0.006]} scale={[0.5, 0.9, 0.72]}>
            <sphereGeometry args={[0.026, 14, 12]} />
            <meshStandardMaterial color="#c9885b" roughness={0.56} />
          </mesh>
          {/* Nose & rosy cheeks */}
          <mesh position={[0, 0.058, 0.124]} scale={[0.85, 1.0, 1.0]}>
            <sphereGeometry args={[0.02, 14, 12]} />
            <meshStandardMaterial color="#c9885b" roughness={0.55} />
          </mesh>
          {/* Glossy eyes, catchlights & friendly brows */}
          <mesh position={[-0.044, 0.084, 0.11]}>
            <sphereGeometry args={[0.019, 14, 12]} />
            <meshStandardMaterial color="#0f172a" roughness={0.12} />
          </mesh>
          <mesh position={[0.044, 0.084, 0.11]}>
            <sphereGeometry args={[0.019, 14, 12]} />
            <meshStandardMaterial color="#0f172a" roughness={0.12} />
          </mesh>
          <mesh position={[-0.04, 0.09, 0.126]}>
            <sphereGeometry args={[0.006, 10, 10]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0.048, 0.09, 0.126]}>
            <sphereGeometry args={[0.006, 10, 10]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[-0.045, 0.11, 0.114]} rotation={[0, 0, 1.38]}>
            <capsuleGeometry args={[0.007, 0.028, 6, 10]} />
            <meshStandardMaterial color="#1e293b" roughness={0.75} />
          </mesh>
          <mesh position={[0.045, 0.11, 0.114]} rotation={[0, 0, -1.38]}>
            <capsuleGeometry args={[0.007, 0.028, 6, 10]} />
            <meshStandardMaterial color="#1e293b" roughness={0.75} />
          </mesh>
          {/* Cheerful smile + relaxed golden grass/rice stalk at corner of mouth */}
          <mesh position={[0, 0.024, 0.115]} rotation={[0, 0, Math.PI / 2]}>
            <capsuleGeometry args={[0.0055, 0.028, 8, 12]} />
            <meshStandardMaterial color="#854d0e" roughness={0.55} />
          </mesh>
          <group ref={stalkRef} position={[0.028, 0.024, 0.12]}>
            <mesh position={[0.024, 0.004, 0.036]} rotation={[Math.PI / 2 - 0.1, 0.35, 0]}>
              <capsuleGeometry args={[0.0045, 0.085, 6, 10]} />
              <meshStandardMaterial color="#eab308" roughness={0.55} />
            </mesh>
            <mesh position={[0.048, 0.012, 0.072]} rotation={[Math.PI / 2 - 0.2, 0.35, 0]}>
              <sphereGeometry args={[0.011, 10, 8]} />
              <meshStandardMaterial color="#facc15" roughness={0.45} />
            </mesh>
          </group>

          {/* Iconic Wide Woven Bamboo Conical Caping */}
          <group ref={capingRef} position={[0, 0.138, 0]} rotation={[-0.14, 0, 0]}>
            <mesh position={[0, 0.042, 0]} castShadow>
              <coneGeometry args={[0.295, 0.16, 36]} />
              <meshStandardMaterial color="#d97706" roughness={0.76} />
            </mesh>
            {/* Dark bamboo woven edge rim */}
            <mesh position={[0, -0.036, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <torusGeometry args={[0.292, 0.012, 12, 36]} />
              <meshStandardMaterial color="#78350f" roughness={0.72} />
            </mesh>
            {/* Inner woven bamboo underside */}
            <mesh position={[0, -0.032, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.285, 32]} />
              <meshStandardMaterial color="#b45309" roughness={0.82} side={THREE.DoubleSide} />
            </mesh>
            {/* Player-colored identification ribbon band wrapping caping cone */}
            <mesh position={[0, 0.018, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <torusGeometry args={[0.195, 0.014, 12, 36]} />
              <meshStandardMaterial color={color} roughness={0.45} />
            </mesh>
            {/* Woven top tip knot */}
            <mesh position={[0, 0.124, 0]} castShadow>
              <sphereGeometry args={[0.022, 14, 12]} />
              <meshStandardMaterial color="#78350f" roughness={0.68} />
            </mesh>
            {/* Chin strap */}
            <mesh position={[0, -0.095, 0.022]} rotation={[0.35, Math.PI / 2, 0]}>
              <torusGeometry args={[0.105, 0.0055, 8, 22, Math.PI]} />
              <meshStandardMaterial color="#451a03" roughness={0.7} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  )
}

const COWBOY_SMOKE_WISPS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
const WHIP_SEGS = 22
const WHIP_RADIAL = 6
const HAT_STITCH_ANGLES = Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2)

let cachedStetsonBrimGeo: THREE.BufferGeometry | null = null
function getStetsonBrimGeometry(): THREE.BufferGeometry {
  if (cachedStetsonBrimGeo) return cachedStetsonBrimGeo
  const geo = new THREE.CylinderGeometry(0.088, 0.09, 0.008, 32, 1)
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const ox = x * 0.96
    const oz = z * 1.1
    const nx = ox / 0.086
    const nz = oz / 0.099
    // Smooth classic Stetson brim: sides curl gently up, front & back dip slightly down
    const curlY = 0.02 * nx * nx - 0.006 * nz * nz
    pos.setXYZ(i, ox, y + curlY, oz)
  }
  geo.computeVertexNormals()
  cachedStetsonBrimGeo = geo
  return geo
}

let cachedSmokeTexture: THREE.CanvasTexture | null = null
function getSmokeTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  if (cachedSmokeTexture) return cachedSmokeTexture
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  ctx.clearRect(0, 0, size, size)
  // Soft layered off-center radial clouds for organic wispy cigarette smoke (no bubble/sphere edges)
  const puffs = [
    { x: 64, y: 64, r: 58, a: 0.42 },
    { x: 50, y: 56, r: 38, a: 0.34 },
    { x: 78, y: 70, r: 35, a: 0.3 },
    { x: 60, y: 46, r: 30, a: 0.25 },
    { x: 70, y: 52, r: 26, a: 0.2 },
  ]
  for (const p of puffs) {
    const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r)
    grad.addColorStop(0, `rgba(245, 248, 255, ${p.a})`)
    grad.addColorStop(0.4, `rgba(226, 232, 240, ${p.a * 0.52})`)
    grad.addColorStop(0.75, `rgba(203, 213, 225, ${p.a * 0.14})`)
    grad.addColorStop(1, 'rgba(203, 213, 225, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  cachedSmokeTexture = tex
  return tex
}

function createWhipBufferGeometry(): THREE.BufferGeometry {
  const ringCount = WHIP_SEGS + 1
  const positions = new Float32Array(ringCount * WHIP_RADIAL * 3)
  const normals = new Float32Array(ringCount * WHIP_RADIAL * 3)
  const indices: number[] = []

  for (let i = 0; i < WHIP_SEGS; i++) {
    const r0 = i * WHIP_RADIAL
    const r1 = (i + 1) * WHIP_RADIAL
    for (let j = 0; j < WHIP_RADIAL; j++) {
      const jNext = (j + 1) % WHIP_RADIAL
      const a = r0 + j
      const b = r0 + jNext
      const c = r1 + j
      const d = r1 + jNext
      indices.push(a, c, b, b, c, d)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geo.setIndex(indices)
  return geo
}

// Sculpted Toy Story Sheriff Woody riding Bullseye, smoking a cigarette with soft wispy smoke,
// prancing (jingkrak-jingkrak) & smoothly extending a flexible bullwhip when moving
function CowboyTokenModel({
  color,
  motionRef,
}: {
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  const bodyRef = useRef<THREE.Group>(null)
  const horseTiltRef = useRef<THREE.Group>(null)
  const horseHeadRef = useRef<THREE.Group>(null)
  const tailRef = useRef<THREE.Group>(null)
  const flHipRef = useRef<THREE.Group>(null)
  const frHipRef = useRef<THREE.Group>(null)
  const blHipRef = useRef<THREE.Group>(null)
  const brHipRef = useRef<THREE.Group>(null)
  const flKneeRef = useRef<THREE.Group>(null)
  const frKneeRef = useRef<THREE.Group>(null)
  const blKneeRef = useRef<THREE.Group>(null)
  const brKneeRef = useRef<THREE.Group>(null)
  const riderRef = useRef<THREE.Group>(null)
  const riderHeadRef = useRef<THREE.Group>(null)
  const hatRef = useRef<THREE.Group>(null)
  const whipArmRef = useRef<THREE.Group>(null)
  const whipCrackerRef = useRef<THREE.Mesh>(null)
  const emberMatRef = useRef<THREE.MeshStandardMaterial>(null)
  const smokeSpriteRefs = useRef<(THREE.Sprite | null)[]>([])
  const smokeMatRefs = useRef<(THREE.SpriteMaterial | null)[]>([])

  // Continuous integrated animation phases (prevents frequency-change phase jumps / glitching)
  const yawRef = useRef(0.35)
  const whipPhaseRef = useRef(0)
  const whipLenRef = useRef(0.24)
  const whipActRef = useRef(0)
  const wasMovingRef = useRef(false)
  const launchStrikeRef = useRef(0)
  const tailPhaseRef = useRef(0)
  const smokePhaseRef = useRef(0)

  const smokeTexture = useMemo(() => getSmokeTexture(), [])
  const stetsonBrimGeo = useMemo(() => getStetsonBrimGeometry(), [])
  const whipGeo = useMemo(() => createWhipBufferGeometry(), [])
  const whipScratch = useMemo(
    () => ({
      pts: Array.from({ length: WHIP_SEGS + 1 }, () => new THREE.Vector3()),
      tangent: new THREE.Vector3(),
      up: new THREE.Vector3(),
      normal: new THREE.Vector3(),
      binormal: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      yAxis: new THREE.Vector3(0, 1, 0),
    }),
    [],
  )

  useFrame((state, delta) => {
    const body = bodyRef.current
    if (!body) return

    const m = motionRef?.current
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const seed = m?.slotSeed ?? 0
    const blend = m?.moveBlend ?? 0
    const isTurn = m?.isCurrentTurn ?? false
    const inJail = m?.inJail ?? false
    const bankrupt = m?.bankrupt ?? false

    if (bankrupt) {
      body.position.set(0, 0.085, 0)
      body.rotation.set(0.15, yawRef.current, Math.PI * 0.44)
      if (horseTiltRef.current) horseTiltRef.current.rotation.set(0, 0, 0)
      if (horseHeadRef.current) horseHeadRef.current.rotation.set(0.35, 0, 0)
      if (riderRef.current) riderRef.current.rotation.set(0.18, 0, 0)
      if (whipArmRef.current) whipArmRef.current.rotation.set(0.25, 0, -0.25)
      for (const sp of smokeSpriteRefs.current) {
        if (sp) sp.visible = false
      }
      return
    }

    if (m && m.dist > 0.06) {
      const targetYaw = Math.atan2(m.dx, m.dz)
      yawRef.current = lerpAngle(yawRef.current, targetYaw, 1 - Math.exp(-14 * dt))
    } else {
      yawRef.current = lerpAngle(yawRef.current, 0.35, 1 - Math.exp(-4 * dt))
    }

    // Energetic yet smooth Bullseye jingkrak-jingkrak (rearing & prancing) while moving
    const gallopFreq = 11.5
    const gallopPhase = t * gallopFreq + seed
    const pranceWave = 0.5 - 0.5 * Math.cos(gallopPhase * 2) // smooth [0..1] bounce without sharp corners
    const gallopBounce = (0.02 + pranceWave * 0.095) * blend
    const gallopRearPitch = (-0.22 - pranceWave * 0.24) * blend
    const gallopRoll = Math.sin(gallopPhase) * 0.055 * blend

    // Playful Bullseye rear during player's turn while idle
    const turnCycle = (t * 0.85 + seed) % 3.6
    const yeehaw =
      isTurn && !inJail && blend < 0.15 && turnCycle < 1.15
        ? Math.sin((turnCycle / 1.15) * Math.PI)
        : 0

    const idleBob = Math.sin(t * (inJail ? 1.5 : 2.6) + seed) * (inJail ? 0.004 : 0.008)
    const rearLift = yeehaw * 0.042
    const rearPitch = -yeehaw * 0.3

    body.position.set(0, idleBob * (1 - blend) + gallopBounce + rearLift, 0)
    body.rotation.set(0, yawRef.current, 0)

    if (horseTiltRef.current) {
      horseTiltRef.current.rotation.set(gallopRearPitch + rearPitch, 0, gallopRoll)
    }

    // Articulated hip + knee joints: front legs kick high & prance smoothly (jingkrak-jingkrak)
    const flKick = Math.sin(gallopPhase)
    const frKick = Math.sin(gallopPhase + 0.85)
    const blDrive = Math.sin(gallopPhase + Math.PI + 0.2)
    const brDrive = Math.sin(gallopPhase + Math.PI + 0.8)

    if (flHipRef.current) {
      flHipRef.current.rotation.x =
        (-0.72 - flKick * 0.48) * blend - yeehaw * 0.88 + Math.sin(t * 2.0 + seed) * 0.03 * (1 - blend)
    }
    if (frHipRef.current) {
      frHipRef.current.rotation.x =
        (-0.72 - frKick * 0.48) * blend - yeehaw * 1.0 + Math.cos(t * 2.0 + seed) * 0.03 * (1 - blend)
    }
    if (blHipRef.current) {
      blHipRef.current.rotation.x = (0.15 + blDrive * 0.58) * blend + yeehaw * 0.28
    }
    if (brHipRef.current) {
      brHipRef.current.rotation.x = (0.15 + brDrive * 0.58) * blend + yeehaw * 0.28
    }

    if (flKneeRef.current) {
      flKneeRef.current.rotation.x = (0.68 + Math.max(0, flKick) * 0.58) * blend + yeehaw * 1.02
    }
    if (frKneeRef.current) {
      frKneeRef.current.rotation.x = (0.68 + Math.max(0, frKick) * 0.58) * blend + yeehaw * 1.12
    }
    if (blKneeRef.current) {
      blKneeRef.current.rotation.x = -Math.max(0, -blDrive) * 0.62 * blend - yeehaw * 0.22
    }
    if (brKneeRef.current) {
      brKneeRef.current.rotation.x = -Math.max(0, -brDrive) * 0.62 * blend - yeehaw * 0.22
    }

    // Expressive Bullseye head nod & smooth tail wag (integrated phase)
    if (horseHeadRef.current) {
      const headPitch = inJail
        ? 0.22
        : (0.12 - pranceWave * 0.2) * blend + Math.sin(t * 2.2 + seed) * 0.05 * (1 - blend) - yeehaw * 0.14
      const headYaw = Math.sin(t * 1.5 + seed) * (isTurn ? 0.16 : 0.07) * (1 - blend)
      horseHeadRef.current.rotation.set(headPitch, headYaw, Math.sin(gallopPhase) * 0.06 * blend)
    }

    tailPhaseRef.current += dt * (3.0 + blend * 9.5 + yeehaw * 5.0)
    if (tailRef.current) {
      const tailLift = 0.3 * blend + 0.2 * yeehaw
      const tailSwing = Math.sin(tailPhaseRef.current + seed) * (0.15 + 0.22 * blend)
      tailRef.current.rotation.set(tailLift, tailSwing * 0.55, tailSwing)
    }

    // Sheriff Woody bounces in the saddle & stays balanced as Bullseye rears
    if (riderRef.current) {
      const riderBounceY = pranceWave * 0.018 * blend
      const riderLeanX =
        (inJail ? 0.12 : -0.02) + (0.2 + pranceWave * 0.14) * blend + yeehaw * 0.18
      riderRef.current.position.y = 0.345 + riderBounceY
      riderRef.current.rotation.set(
        riderLeanX,
        0,
        Math.sin(t * 1.9 + seed) * 0.03 * (1 - blend) - gallopRoll * 0.6,
      )
    }

    if (riderHeadRef.current) {
      const lookYaw = inJail ? 0 : Math.sin(t * 1.4 + seed) * (isTurn ? 0.16 : 0.07) * (1 - blend)
      const lookPitch = inJail ? 0.18 : -0.05 * blend - yeehaw * 0.1
      riderHeadRef.current.rotation.set(lookPitch, lookYaw, 0)
    }

    if (hatRef.current) {
      hatRef.current.rotation.set(-0.18 - pranceWave * 0.08 * blend - yeehaw * 0.12, 0, yeehaw * 0.08)
    }

    // Trigger immediate whip-crack strike toward Bullseye right when Woody starts moving!
    const isMovingNow = Boolean(m?.isMoving)
    if (isMovingNow && !wasMovingRef.current) {
      launchStrikeRef.current = 1
      whipPhaseRef.current = 0.25 // align phase to immediate downward slash toward horse
    }
    wasMovingRef.current = isMovingNow
    if (launchStrikeRef.current > 0) {
      launchStrikeRef.current = Math.max(0, launchStrikeRef.current - dt * 2.2)
    }

    // Silky-smooth procedural bullwhip cracking TOWARD the horse (integrated phase, zero glitch!)
    const targetAct = inJail ? 0 : Math.max(blend, yeehaw, launchStrikeRef.current)
    whipActRef.current = THREE.MathUtils.lerp(whipActRef.current, targetAct, 1 - Math.exp(-9 * dt))
    const act = whipActRef.current
    const targetLen = THREE.MathUtils.lerp(0.24, 0.64, act)
    whipLenRef.current = THREE.MathUtils.lerp(whipLenRef.current, targetLen, 1 - Math.exp(-8 * dt))
    const len = whipLenRef.current

    const whipSpeed = inJail ? 1.0 : 2.8 + act * 8.4 + (isTurn ? 1.0 : 0)
    whipPhaseRef.current += dt * whipSpeed
    const wp = whipPhaseRef.current + seed
    const strikeWave = Math.sin(wp) // +1 = downward crack toward horse, -1 = raised wind-up

    if (whipArmRef.current) {
      // Wind-up back/up, then slash forward & inward toward Bullseye's right flank/rump
      const strikeX = THREE.MathUtils.lerp(-1.85, -0.78, 0.5 + 0.5 * strikeWave)
      const raiseX = inJail ? 0.24 : THREE.MathUtils.lerp(-0.68, strikeX, act)
      const strikeZ = THREE.MathUtils.lerp(-0.52, -0.14, 0.5 + 0.5 * strikeWave)
      const swingZ = inJail ? -0.16 : THREE.MathUtils.lerp(-0.28, strikeZ, act)
      const strikeY = THREE.MathUtils.lerp(-0.1, 0.34, 0.5 + 0.5 * strikeWave) * act
      whipArmRef.current.rotation.set(raiseX, strikeY, swingZ)
    }

    // Update continuous tapered whip tube vertices arcing DOWN & INWARD toward Bullseye's side/rump
    const { pts, tangent, up, normal, binormal, quat, yAxis } = whipScratch
    const posAttr = whipGeo.getAttribute('position') as THREE.BufferAttribute
    const normAttr = whipGeo.getAttribute('normal') as THREE.BufferAttribute
    const posArr = posAttr.array as Float32Array
    const normArr = normAttr.array as Float32Array

    const waveAmp = 0.01 + 0.075 * act
    for (let i = 0; i <= WHIP_SEGS; i++) {
      const u = i / WHIP_SEGS
      const u2 = u * u
      // Idle: hangs relaxed downward; Active: whips forward & curves inward (+X) toward Bullseye's flank!
      const baseX = THREE.MathUtils.lerp(-len * 0.14 * u, len * (0.28 * u + 0.12 * u2), act)
      const baseY = THREE.MathUtils.lerp(len * (0.28 * u - 0.85 * u2), len * (0.68 * u - 0.52 * u2), act)
      const baseZ = THREE.MathUtils.lerp(len * 0.16 * u, len * (0.48 * u - 0.14 * u2), act)

      const travel = wp - u * (2.5 + 2.8 * act)
      const wx = Math.sin(travel) * waveAmp * 0.7 * u2
      const wy = Math.cos(travel) * waveAmp * u2
      const wz = Math.sin(travel * 0.5) * waveAmp * 0.35 * u2

      pts[i].set(baseX + wx, 0.056 + baseY + wy, baseZ + wz)
    }

    for (let i = 0; i <= WHIP_SEGS; i++) {
      const u = i / WHIP_SEGS
      const p = pts[i]
      if (i < WHIP_SEGS) {
        tangent.subVectors(pts[i + 1], p).normalize()
      } else {
        tangent.subVectors(p, pts[i - 1]).normalize()
      }
      if (Math.abs(tangent.y) > 0.92) {
        up.set(1, 0, 0)
      } else {
        up.set(0, 1, 0)
      }
      normal.crossVectors(tangent, up).normalize()
      binormal.crossVectors(tangent, normal).normalize()

      const radius = THREE.MathUtils.lerp(0.0085, 0.0022, Math.pow(u, 0.85))
      const baseIdx = i * WHIP_RADIAL * 3

      for (let j = 0; j < WHIP_RADIAL; j++) {
        const angle = (j / WHIP_RADIAL) * Math.PI * 2
        const ca = Math.cos(angle)
        const sa = Math.sin(angle)
        const nx = normal.x * ca + binormal.x * sa
        const ny = normal.y * ca + binormal.y * sa
        const nz = normal.z * ca + binormal.z * sa
        const idx = baseIdx + j * 3
        normArr[idx] = nx
        normArr[idx + 1] = ny
        normArr[idx + 2] = nz
        posArr[idx] = p.x + nx * radius
        posArr[idx + 1] = p.y + ny * radius
        posArr[idx + 2] = p.z + nz * radius
      }
    }
    posAttr.needsUpdate = true
    normAttr.needsUpdate = true

    if (whipCrackerRef.current) {
      const tip = pts[WHIP_SEGS]
      tangent.subVectors(tip, pts[WHIP_SEGS - 1]).normalize()
      whipCrackerRef.current.position.copy(tip).addScaledVector(tangent, 0.012)
      quat.setFromUnitVectors(yAxis, tangent)
      whipCrackerRef.current.quaternion.copy(quat)
    }

    // Cigarette ember puff glow & soft wispy camera-facing smoke sprites (integrated phase, no bubble look!)
    const puffPulse = 0.5 + 0.5 * Math.sin(t * 2.2 + seed)
    if (emberMatRef.current) {
      emberMatRef.current.emissiveIntensity = 0.8 + Math.pow(puffPulse, 3) * 1.4
    }
    smokePhaseRef.current += dt * (0.42 + blend * 0.32)
    const spBase = smokePhaseRef.current + seed * 0.13
    for (let i = 0; i < COWBOY_SMOKE_WISPS.length; i++) {
      const sprite = smokeSpriteRefs.current[i]
      const mat = smokeMatRefs.current[i]
      if (!sprite || !mat) continue
      sprite.visible = true
      const phase = (spBase + i / COWBOY_SMOKE_WISPS.length) % 1
      const riseY = phase * (0.24 + 0.03 * puffPulse)
      const curlX = Math.sin(phase * 4.5 + t * 1.4 + i * 1.1) * (0.012 + phase * 0.028) + phase * 0.018
      const trailZ = -phase * (0.02 + blend * 0.25) + Math.cos(phase * 3.8 + i) * 0.012
      const wispSize = 0.024 + phase * 0.095
      sprite.position.set(curlX, riseY, trailZ)
      sprite.scale.set(wispSize, wispSize * 1.15, 1)
      mat.rotation = phase * 1.6 + i * 0.7
      // Smooth fade in right after ember tip, then wispy dissolve into air
      const fadeIn = Math.min(1, phase * 5.5)
      const fadeOut = Math.pow(1 - phase, 1.4)
      mat.opacity = fadeIn * fadeOut * 0.52
    }
  })

  return (
    <group>
      {/* Desert prairie pedestal */}
      <mesh position={[0, 0.022, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.228, 0.244, 0.044, 28]} />
        <meshStandardMaterial color="#5c3317" roughness={0.62} metalness={0.08} />
      </mesh>
      <mesh position={[0, 0.046, 0]} receiveShadow>
        <cylinderGeometry args={[0.208, 0.216, 0.012, 28]} />
        <meshStandardMaterial color="#d4954a" roughness={0.78} metalness={0.04} />
      </mesh>
      <mesh position={[0, 0.042, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.228, 0.017, 10, 32]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.28}
          roughness={0.25}
          metalness={0.4}
        />
      </mesh>

      <group ref={bodyRef}>
        <group ref={horseTiltRef}>
          {/* Bullseye plump warm chestnut-brown body (clean silhouette matching Toy Story Bullseye) */}
          <mesh position={[0, 0.255, 0.005]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <capsuleGeometry args={[0.075, 0.135, 12, 20]} />
            <meshStandardMaterial color="#b0723b" roughness={0.62} metalness={0.02} />
          </mesh>
          <mesh position={[0, 0.262, 0.068]} scale={[0.98, 1.06, 1.02]} castShadow>
            <sphereGeometry args={[0.079, 18, 16]} />
            <meshStandardMaterial color="#b0723b" roughness={0.62} />
          </mesh>
          <mesh position={[0, 0.256, -0.058]} scale={[0.98, 1.04, 1.02]} castShadow>
            <sphereGeometry args={[0.078, 18, 16]} />
            <meshStandardMaterial color="#b0723b" roughness={0.62} />
          </mesh>

          {/* Classic tan-leather saddle blanket tucked neatly under dark brown Western saddle */}
          <mesh position={[0, 0.302, -0.006]} scale={[1.05, 0.72, 1.08]} castShadow>
            <cylinderGeometry args={[0.08, 0.084, 0.114, 18, 1, false, -Math.PI * 0.56, Math.PI * 1.12]} />
            <meshStandardMaterial color="#8f4a1e" roughness={0.54} metalness={0.05} />
          </mesh>
          {/* Sleek curved dark-brown leather Western saddle */}
          <mesh position={[0, 0.312, -0.006]} scale={[1.06, 0.68, 1.02]} castShadow>
            <cylinderGeometry args={[0.08, 0.083, 0.095, 18, 1, false, -Math.PI * 0.45, Math.PI * 0.9]} />
            <meshStandardMaterial color="#6e3214" roughness={0.48} metalness={0.08} />
          </mesh>
          {/* Saddle pommel horn & cantle back */}
          <mesh position={[0, 0.354, 0.045]} rotation={[0.15, 0, 0]} castShadow>
            <cylinderGeometry args={[0.013, 0.011, 0.036, 10]} />
            <meshStandardMaterial color="#5c260d" roughness={0.44} />
          </mesh>
          <mesh position={[0, 0.37, 0.048]} scale={[1.1, 0.85, 1.1]}>
            <sphereGeometry args={[0.015, 10, 10]} />
            <meshStandardMaterial color="#6e3214" roughness={0.42} />
          </mesh>
          <mesh position={[0, 0.348, -0.056]} rotation={[-0.32, 0, 0]} castShadow>
            <capsuleGeometry args={[0.016, 0.065, 6, 10]} />
            <meshStandardMaterial color="#6e3214" roughness={0.48} />
          </mesh>

          {/* 4 Iconic Bullseye toy legs: straight cylinder upper, pinched knee, bell-bottom lower & chunky dark hooves */}
          {[
            { hip: flHipRef, knee: flKneeRef, pos: [0.048, 0.215, 0.075] as [number, number, number] },
            { hip: frHipRef, knee: frKneeRef, pos: [-0.048, 0.215, 0.075] as [number, number, number] },
            { hip: blHipRef, knee: blKneeRef, pos: [0.048, 0.215, -0.068] as [number, number, number] },
            { hip: brHipRef, knee: brKneeRef, pos: [-0.048, 0.215, -0.068] as [number, number, number] },
          ].map((leg, idx) => (
            <group key={idx} ref={leg.hip} position={leg.pos}>
              {/* Upper leg */}
              <mesh position={[0, -0.04, 0]} castShadow>
                <capsuleGeometry args={[0.022, 0.048, 6, 12]} />
                <meshStandardMaterial color="#b0723b" roughness={0.62} />
              </mesh>
              {/* Pinched toy knee joint */}
              <group ref={leg.knee} position={[0, -0.08, 0]}>
                <mesh>
                  <sphereGeometry args={[0.013, 8, 8]} />
                  <meshStandardMaterial color="#8f5827" roughness={0.65} />
                </mesh>
                {/* Flared bell-bottom lower leg */}
                <mesh position={[0, -0.036, 0]} castShadow>
                  <cylinderGeometry args={[0.014, 0.025, 0.056, 12]} />
                  <meshStandardMaterial color="#b0723b" roughness={0.62} />
                </mesh>
                {/* Thin pale-tan ankle cuff */}
                <mesh position={[0, -0.064, 0.002]}>
                  <cylinderGeometry args={[0.021, 0.023, 0.011, 12]} />
                  <meshStandardMaterial color="#e4c2a3" roughness={0.58} />
                </mesh>
                {/* Chunky rounded dark-chocolate Bullseye dome hoof */}
                <mesh position={[0, -0.082, 0.005]} castShadow>
                  <cylinderGeometry args={[0.021, 0.03, 0.026, 14]} />
                  <meshStandardMaterial color="#4a1f0e" roughness={0.35} metalness={0.08} />
                </mesh>
              </group>
            </group>
          ))}

          {/* Sleek dark-chocolate swept tufted Bullseye tail */}
          <group ref={tailRef} position={[0, 0.28, -0.132]}>
            <mesh position={[0, 0.024, -0.048]} rotation={[-1.08, 0, 0]} castShadow>
              <coneGeometry args={[0.028, 0.125, 10]} />
              <meshStandardMaterial color="#4a2214" roughness={0.55} />
            </mesh>
            <mesh position={[0, 0.046, -0.038]} rotation={[-0.75, 0, 0]} castShadow>
              <coneGeometry args={[0.021, 0.095, 10]} />
              <meshStandardMaterial color="#592918" roughness={0.55} />
            </mesh>
            <mesh position={[0, -0.005, -0.044]} rotation={[-1.48, 0, 0]} castShadow>
              <coneGeometry args={[0.02, 0.092, 10]} />
              <meshStandardMaterial color="#3d1b0f" roughness={0.58} />
            </mesh>
          </group>

          {/* Tall graceful arched Bullseye neck + neat dark-brown mane + iconic big-eyed Bullseye head */}
          <group ref={horseHeadRef} position={[0, 0.28, 0.096]}>
            {/* Smooth tapering upright neck */}
            <mesh position={[0, 0.078, 0.022]} rotation={[0.3, 0, 0]} castShadow>
              <cylinderGeometry args={[0.038, 0.058, 0.165, 16]} />
              <meshStandardMaterial color="#b0723b" roughness={0.62} />
            </mesh>
            {/* Neat curved dark-chocolate mane tufts down back of neck */}
            {[0, 1, 2].map((i) => (
              <mesh
                key={i}
                position={[0, 0.048 + i * 0.038, -0.025 + i * 0.008]}
                rotation={[-0.92, 0, 0]}
                castShadow
              >
                <coneGeometry args={[0.017, 0.052, 8]} />
                <meshStandardMaterial color="#4a2214" roughness={0.56} />
              </mesh>
            ))}

            {/* Bullseye cartoon head (matching Toy Story reference!) */}
            <group position={[0, 0.172, 0.042]} rotation={[0.12, 0, 0]}>
              {/* Smooth rounded forehead cranium */}
              <mesh scale={[0.96, 1.02, 1.0]} castShadow>
                <sphereGeometry args={[0.055, 18, 16]} />
                <meshStandardMaterial color="#b0723b" roughness={0.6} />
              </mesh>

              {/* Playful curved dark-brown forelock tufts between ears */}
              <mesh position={[0, 0.064, 0.006]} rotation={[0.32, 0, 0]} castShadow>
                <coneGeometry args={[0.018, 0.056, 8]} />
                <meshStandardMaterial color="#4a2214" roughness={0.55} />
              </mesh>
              <mesh position={[0.014, 0.058, -0.004]} rotation={[0.25, 0, -0.35]} castShadow>
                <coneGeometry args={[0.014, 0.044, 8]} />
                <meshStandardMaterial color="#592918" roughness={0.55} />
              </mesh>
              <mesh position={[-0.013, 0.056, -0.004]} rotation={[0.25, 0, 0.3]} castShadow>
                <coneGeometry args={[0.013, 0.04, 8]} />
                <meshStandardMaterial color="#3d1b0f" roughness={0.56} />
              </mesh>

              {/* Pointed upright Bullseye ears angled outward with soft tan-cream insides */}
              {[-1, 1].map((side) => (
                <group
                  key={side}
                  position={[side * 0.036, 0.056, -0.012]}
                  rotation={[0.1, side * 0.18, -side * 0.36]}
                >
                  <mesh scale={[0.85, 1.25, 0.65]} castShadow>
                    <capsuleGeometry args={[0.014, 0.026, 6, 10]} />
                    <meshStandardMaterial color="#b0723b" roughness={0.6} />
                  </mesh>
                  <mesh position={[0, 0.002, 0.007]} scale={[0.56, 0.9, 0.35]}>
                    <capsuleGeometry args={[0.012, 0.022, 6, 8]} />
                    <meshStandardMaterial color="#e4c2a3" roughness={0.54} />
                  </mesh>
                </group>
              ))}

              {/* BIG clean glossy white oval Bullseye eyes close together + large round black pupils */}
              {[-1, 1].map((side) => (
                <group key={side} position={[side * 0.021, 0.026, 0.044]} rotation={[0, side * 0.12, 0]}>
                  <mesh scale={[0.92, 1.22, 0.72]}>
                    <sphereGeometry args={[0.025, 16, 14]} />
                    <meshStandardMaterial color="#ffffff" roughness={0.14} />
                  </mesh>
                  <mesh position={[-side * 0.002, -0.003, 0.015]}>
                    <sphereGeometry args={[0.012, 12, 10]} />
                    <meshStandardMaterial color="#111111" roughness={0.08} />
                  </mesh>
                  <mesh position={[side * 0.004, 0.004, 0.025]}>
                    <sphereGeometry args={[0.0042, 6, 6]} />
                    <meshBasicMaterial color="#ffffff" />
                  </mesh>
                </group>
              ))}

              {/* Smooth tapered snout bridge */}
              <mesh position={[0, -0.018, 0.04]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                <cylinderGeometry args={[0.04, 0.048, 0.062, 16]} />
                <meshStandardMaterial color="#b0723b" roughness={0.6} />
              </mesh>

              {/* Bullseye's iconic wide creamy-beige rounded muzzle */}
              <mesh position={[0, -0.016, 0.082]} scale={[1.18, 0.92, 0.92]} castShadow>
                <sphereGeometry args={[0.044, 18, 16]} />
                <meshStandardMaterial color="#e4c2a3" roughness={0.54} />
              </mesh>
              {/* Soft raised nostril bumps on top of muzzle */}
              {[-1, 1].map((side) => (
                <group key={`nostril-${side}`} position={[side * 0.021, 0.006, 0.112]}>
                  <mesh scale={[1.1, 0.85, 0.9]}>
                    <sphereGeometry args={[0.012, 10, 8]} />
                    <meshStandardMaterial color="#e4c2a3" roughness={0.54} />
                  </mesh>
                  <mesh position={[0, -0.001, 0.009]}>
                    <sphereGeometry args={[0.0055, 8, 8]} />
                    <meshStandardMaterial color="#7d4c33" roughness={0.5} />
                  </mesh>
                </group>
              ))}

              {/* Clean closed friendly Bullseye mouth (subtle smile crease, no permanent protruding teeth) */}
              <mesh position={[0, -0.044, 0.084]} rotation={[Math.PI * 0.58, 0, 0]} scale={[1.05, 0.85, 0.7]}>
                <torusGeometry args={[0.031, 0.0032, 6, 16, Math.PI]} />
                <meshStandardMaterial color="#7d4c33" roughness={0.58} />
              </mesh>
              <mesh position={[0, -0.048, 0.08]} scale={[1.05, 0.52, 0.86]}>
                <sphereGeometry args={[0.032, 14, 10]} />
                <meshStandardMaterial color="#e4c2a3" roughness={0.54} />
              </mesh>
            </group>
          </group>

          {/* Sheriff Woody (Toy Story) Rider smoking a cigarette & cracking a smooth extending bullwhip */}
          <group ref={riderRef} position={[0, 0.345, -0.006]}>
            {/* Long blue denim jeans & brown cowboy boots in golden stirrups */}
            {[1, -1].map((side) => (
              <group key={side} position={[side * 0.068, -0.018, 0.014]} rotation={[0.24, 0, side * 0.26]}>
                <mesh position={[0, -0.048, 0]} castShadow>
                  <capsuleGeometry args={[0.02, 0.068, 6, 12]} />
                  <meshStandardMaterial color="#1d4ed8" roughness={0.58} />
                </mesh>
                {/* Brown cowboy boot shaft & toe */}
                <mesh position={[0, -0.104, 0.008]} castShadow>
                  <cylinderGeometry args={[0.021, 0.018, 0.046, 10]} />
                  <meshStandardMaterial color="#7c3614" roughness={0.44} />
                </mesh>
                <mesh position={[0, -0.124, 0.024]} castShadow>
                  <capsuleGeometry args={[0.016, 0.026, 6, 10]} />
                  <meshStandardMaterial color="#7c3614" roughness={0.42} />
                </mesh>
                {/* Golden heel spur */}
                <mesh position={[0, -0.12, -0.014]}>
                  <octahedronGeometry args={[0.0075, 0]} />
                  <meshStandardMaterial color="#fbbf24" roughness={0.22} metalness={0.85} />
                </mesh>
                {/* Leather stirrup strap & golden Western stirrup */}
                <mesh position={[0, -0.075, -0.016]}>
                  <boxGeometry args={[0.008, 0.09, 0.004]} />
                  <meshStandardMaterial color="#6e3214" roughness={0.5} />
                </mesh>
                <mesh position={[0, -0.126, 0.015]} rotation={[0, Math.PI / 2, 0]}>
                  <torusGeometry args={[0.022, 0.0048, 6, 14]} />
                  <meshStandardMaterial color="#d4a024" roughness={0.24} metalness={0.78} />
                </mesh>
              </group>
            ))}

            {/* Woody's golden-yellow plaid shirt torso with red plaid grid & white pearl buttons */}
            <mesh position={[0, 0.068, 0]} castShadow>
              <cylinderGeometry args={[0.045, 0.041, 0.132, 16]} />
              <meshStandardMaterial color="#f4b81a" roughness={0.54} />
            </mesh>
            {/* Red plaid stripes on shirt front */}
            <mesh position={[0, 0.072, 0.044]}>
              <boxGeometry args={[0.008, 0.1, 0.005]} />
              <meshStandardMaterial color="#dc2626" roughness={0.52} />
            </mesh>
            <mesh position={[0, 0.09, 0.044]}>
              <boxGeometry args={[0.052, 0.006, 0.005]} />
              <meshStandardMaterial color="#dc2626" roughness={0.52} />
            </mesh>
            <mesh position={[0, 0.054, 0.044]}>
              <boxGeometry args={[0.052, 0.006, 0.005]} />
              <meshStandardMaterial color="#dc2626" roughness={0.52} />
            </mesh>
            {/* White pearl snap buttons */}
            {[0.088, 0.062, 0.038].map((by, idx) => (
              <mesh key={`btn-${idx}`} position={[0, by, 0.047]}>
                <sphereGeometry args={[0.0055, 8, 8]} />
                <meshStandardMaterial color="#ffffff" roughness={0.2} />
              </mesh>
            ))}

            {/* Warm cream-ivory & black cow-print Western vest */}
            <mesh position={[0.027, 0.07, 0.014]} castShadow>
              <boxGeometry args={[0.034, 0.102, 0.058]} />
              <meshStandardMaterial color="#f3ebd0" roughness={0.6} />
            </mesh>
            <mesh position={[-0.027, 0.07, 0.014]} castShadow>
              <boxGeometry args={[0.034, 0.102, 0.058]} />
              <meshStandardMaterial color="#f3ebd0" roughness={0.6} />
            </mesh>
            <mesh position={[0, 0.07, -0.015]} castShadow>
              <boxGeometry args={[0.084, 0.102, 0.044]} />
              <meshStandardMaterial color="#f3ebd0" roughness={0.6} />
            </mesh>
            {/* Clean flat black cow-hide spots on vest */}
            {[
              [0.027, 0.044, 0.044, 0.012],
              [-0.027, 0.084, 0.044, 0.012],
              [-0.023, 0.042, 0.044, 0.011],
              [0.044, 0.072, 0.01, 0.011],
              [-0.044, 0.056, 0.01, 0.011],
              [-0.018, 0.088, -0.038, 0.013],
              [0.02, 0.05, -0.038, 0.012],
            ].map(([sx, sy, sz, sr], idx) => (
              <mesh key={`spot-${idx}`} position={[sx, sy, sz]} scale={[1.1, 0.9, 0.2]}>
                <sphereGeometry args={[sr, 8, 8]} />
                <meshStandardMaterial color="#171717" roughness={0.65} />
              </mesh>
            ))}

            {/* Shiny Gold 6-point Sheriff Star Badge on Woody's left chest */}
            <group position={[0.027, 0.088, 0.045]}>
              <mesh rotation={[Math.PI / 2, 0, Math.PI / 6]}>
                <cylinderGeometry args={[0.014, 0.014, 0.004, 3]} />
                <meshStandardMaterial
                  color="#fbbf24"
                  emissive="#f59e0b"
                  emissiveIntensity={0.28}
                  roughness={0.2}
                  metalness={0.88}
                />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, -Math.PI / 6]}>
                <cylinderGeometry args={[0.014, 0.014, 0.004, 3]} />
                <meshStandardMaterial
                  color="#fde047"
                  emissive="#f59e0b"
                  emissiveIntensity={0.25}
                  roughness={0.2}
                  metalness={0.88}
                />
              </mesh>
            </group>

            {/* Classic Toy Story Woody white pull-string ring on his back */}
            <mesh position={[0, 0.078, -0.043]} rotation={[0.25, 0, 0]}>
              <torusGeometry args={[0.014, 0.0036, 6, 14]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.35} />
            </mesh>

            {/* Dark brown leather belt, large shiny gold oval buckle & right-hip holster */}
            <mesh position={[0, 0.012, 0]}>
              <cylinderGeometry args={[0.049, 0.049, 0.022, 16]} />
              <meshStandardMaterial color="#5c260d" roughness={0.42} />
            </mesh>
            <mesh position={[0, 0.012, 0.049]} scale={[1.25, 0.9, 0.55]}>
              <sphereGeometry args={[0.017, 12, 10]} />
              <meshStandardMaterial color="#fbbf24" roughness={0.2} metalness={0.88} />
            </mesh>
            <mesh position={[-0.051, -0.014, 0.004]} rotation={[0.1, 0, -0.18]} castShadow>
              <boxGeometry args={[0.017, 0.042, 0.024]} />
              <meshStandardMaterial color="#6e3214" roughness={0.45} />
            </mesh>

            {/* Player-colored cowboy slayer / neckerchief bandana with back knot */}
            <mesh position={[0, 0.126, 0.004]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.041, 0.012, 8, 18]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.18} roughness={0.44} />
            </mesh>
            <mesh position={[0, 0.106, 0.043]} rotation={[-0.25, 0, Math.PI]}>
              <coneGeometry args={[0.028, 0.042, 4]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.18} roughness={0.44} />
            </mesh>
            <mesh position={[0, 0.122, -0.044]} rotation={[0.4, 0, 0]}>
              <sphereGeometry args={[0.013, 8, 8]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.12} roughness={0.48} />
            </mesh>

            {/* Left arm resting forward toward saddle horn */}
            <group position={[0.056, 0.104, 0.004]} rotation={[-0.86, -0.22, 0.12]}>
              <mesh position={[0, -0.044, 0]} castShadow>
                <capsuleGeometry args={[0.015, 0.068, 6, 10]} />
                <meshStandardMaterial color="#f4b81a" roughness={0.54} />
              </mesh>
              {/* Red plaid sleeve band + white cuff */}
              <mesh position={[0, -0.044, 0]}>
                <cylinderGeometry args={[0.0158, 0.0158, 0.008, 10]} />
                <meshStandardMaterial color="#dc2626" roughness={0.52} />
              </mesh>
              <mesh position={[0, -0.074, 0]}>
                <cylinderGeometry args={[0.0165, 0.0165, 0.014, 10]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.45} />
              </mesh>
              <mesh position={[0, -0.09, 0]}>
                <sphereGeometry args={[0.017, 10, 10]} />
                <meshStandardMaterial color="#e8be90" roughness={0.46} />
              </mesh>
            </group>

            {/* Right arm holding silky-smooth procedural extending bullwhip */}
            <group ref={whipArmRef} position={[-0.056, 0.106, 0.004]} rotation={[-0.95, 0, -0.38]}>
              <mesh position={[0, -0.044, 0]} castShadow>
                <capsuleGeometry args={[0.015, 0.068, 6, 10]} />
                <meshStandardMaterial color="#f4b81a" roughness={0.54} />
              </mesh>
              <mesh position={[0, -0.044, 0]}>
                <cylinderGeometry args={[0.0158, 0.0158, 0.008, 10]} />
                <meshStandardMaterial color="#dc2626" roughness={0.52} />
              </mesh>
              <mesh position={[0, -0.074, 0]}>
                <cylinderGeometry args={[0.0165, 0.0165, 0.014, 10]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.45} />
              </mesh>
              <mesh position={[0, -0.09, 0]}>
                <sphereGeometry args={[0.017, 10, 10]} />
                <meshStandardMaterial color="#e8be90" roughness={0.46} />
              </mesh>

              {/* Bullwhip handle + continuous dynamic tubular leather lash + crimson cracker */}
              <group position={[0, -0.094, 0.01]} rotation={[1.25, 0, 0.18]}>
                <mesh position={[0, 0.022, 0]} castShadow>
                  <cylinderGeometry args={[0.0095, 0.012, 0.068, 10]} />
                  <meshStandardMaterial color="#451a03" roughness={0.38} />
                </mesh>
                <mesh position={[0, -0.012, 0]}>
                  <sphereGeometry args={[0.0125, 8, 8]} />
                  <meshStandardMaterial color="#d4a024" roughness={0.28} metalness={0.72} />
                </mesh>
                {/* Continuous procedural bullwhip lash */}
                <mesh geometry={whipGeo} castShadow>
                  <meshStandardMaterial color="#7c2d12" roughness={0.44} />
                </mesh>
                {/* Crimson snapping cracker tip */}
                <mesh ref={whipCrackerRef}>
                  <coneGeometry args={[0.007, 0.028, 8]} />
                  <meshStandardMaterial
                    color="#ef4444"
                    emissive="#ef4444"
                    emissiveIntensity={0.28}
                    roughness={0.35}
                  />
                </mesh>
              </group>
            </group>

            {/* Woody's neck */}
            <mesh position={[0, 0.145, 0.002]}>
              <cylinderGeometry args={[0.022, 0.025, 0.036, 12]} />
              <meshStandardMaterial color="#e8be90" roughness={0.46} />
            </mesh>

            {/* Fierce badass Sheriff Woody head, smoking smirk + wispy smoke & proportional curved Stetson */}
            <group ref={riderHeadRef} position={[0, 0.194, 0.004]}>
              <mesh scale={[0.88, 1.14, 0.94]} castShadow>
                <sphereGeometry args={[0.062, 18, 16]} />
                <meshStandardMaterial color="#e8be90" roughness={0.46} />
              </mesh>
              {/* Small ears */}
              {[-1, 1].map((side) => (
                <mesh key={`ear-${side}`} position={[side * 0.052, 0.002, -0.004]} scale={[0.5, 0.95, 0.7]}>
                  <sphereGeometry args={[0.015, 10, 8]} />
                  <meshStandardMaterial color="#dfb080" roughness={0.48} />
                </mesh>
              ))}
              {/* Sculpted Woody nose */}
              <mesh position={[0, -0.003, 0.058]} scale={[0.72, 1.08, 1.05]}>
                <sphereGeometry args={[0.011, 10, 8]} />
                <meshStandardMaterial color="#dfb080" roughness={0.48} />
              </mesh>
              {/* Neat dark-brown hair sides/back */}
              <mesh position={[0, 0.018, -0.016]} scale={[0.94, 0.98, 0.95]}>
                <sphereGeometry args={[0.059, 14, 12]} />
                <meshStandardMaterial color="#3e1f0e" roughness={0.58} />
              </mesh>
              {/* Fierce (sangar) half-lidded eyes + sharply furrowed V-eyebrows */}
              {[-1, 1].map((side) => (
                <group key={side} position={[side * 0.019, 0.012, 0.05]}>
                  <mesh scale={[0.92, 1.12, 0.7]}>
                    <sphereGeometry args={[0.013, 12, 10]} />
                    <meshStandardMaterial color="#ffffff" roughness={0.14} />
                  </mesh>
                  <mesh position={[0, -0.001, 0.0085]}>
                    <sphereGeometry args={[0.0068, 8, 8]} />
                    <meshStandardMaterial color="#2a1509" roughness={0.12} />
                  </mesh>
                  <mesh position={[side * 0.002, 0.002, 0.0135]}>
                    <sphereGeometry args={[0.0022, 6, 6]} />
                    <meshBasicMaterial color="#ffffff" />
                  </mesh>
                  {/* Squinted badass upper eyelid */}
                  <mesh position={[0, 0.009, 0.0045]} rotation={[0, 0, side * 0.28]}>
                    <boxGeometry args={[0.025, 0.009, 0.011]} />
                    <meshStandardMaterial color="#e0b282" roughness={0.48} />
                  </mesh>
                  {/* Thick furrowed fierce V-eyebrow */}
                  <mesh position={[0, 0.0165, 0.0075]} rotation={[0, 0, side * 0.34]}>
                    <boxGeometry args={[0.025, 0.0062, 0.006]} />
                    <meshStandardMaterial color="#2a1509" roughness={0.62} />
                  </mesh>
                </group>
              ))}
              {/* Cool closed smoking smirk gripping the cigarette (no goofy white teeth blob) */}
              <mesh position={[-0.002, -0.025, 0.056]} rotation={[0, 0, 0.1]}>
                <boxGeometry args={[0.024, 0.0042, 0.004]} />
                <meshStandardMaterial color="#5c3322" roughness={0.55} />
              </mesh>
              {/* Subtle lower lip shadow */}
              <mesh position={[-0.002, -0.031, 0.055]} scale={[1.1, 0.45, 0.5]}>
                <sphereGeometry args={[0.009, 8, 6]} />
                <meshStandardMaterial color="#d4a072" roughness={0.52} />
              </mesh>

              {/* Lit cigarette tucked cleanly at the corner of Woody's closed smirk */}
              <group position={[0.014, -0.024, 0.053]} rotation={[0.14, 0.34, 0]}>
                {/* Orange-tan filter butt */}
                <mesh position={[0, 0, 0.01]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.004, 0.004, 0.02, 8]} />
                  <meshStandardMaterial color="#d9822b" roughness={0.55} />
                </mesh>
                {/* Crisp white cigarette paper */}
                <mesh position={[0, 0, 0.04]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                  <cylinderGeometry args={[0.0038, 0.0038, 0.04, 8]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.5} />
                </mesh>
                {/* Ash ring */}
                <mesh position={[0, 0, 0.062]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.0036, 0.0038, 0.006, 8]} />
                  <meshStandardMaterial color="#94a3b8" roughness={0.75} />
                </mesh>
                {/* Glowing red-orange ember tip */}
                <mesh position={[0, 0, 0.066]}>
                  <sphereGeometry args={[0.004, 8, 8]} />
                  <meshStandardMaterial
                    ref={emberMatRef}
                    color="#ff4500"
                    emissive="#ff5500"
                    emissiveIntensity={1.2}
                    roughness={0.3}
                  />
                </mesh>
              </group>

              {/* Soft wispy camera-facing cigarette smoke sprites emerging directly from ember tip */}
              <group position={[0.036, -0.033, 0.115]}>
                {COWBOY_SMOKE_WISPS.map((idx) => (
                  <sprite
                    key={`smoke-${idx}`}
                    ref={(el) => {
                      smokeSpriteRefs.current[idx] = el
                    }}
                  >
                    <spriteMaterial
                      ref={(el) => {
                        smokeMatRefs.current[idx] = el
                      }}
                      map={smokeTexture ?? undefined}
                      color="#eef2f6"
                      transparent
                      opacity={0.4}
                      depthWrite={false}
                    />
                  </sprite>
                ))}
              </group>

              {/* Proportionally sized Woody Stetson hat with genuine curved brim (no floating horns!) */}
              <group ref={hatRef} position={[0, 0.052, -0.004]} rotation={[-0.14, 0, 0]}>
                {/* Smooth curved cowboy Stetson brim */}
                <mesh geometry={stetsonBrimGeo} castShadow>
                  <meshStandardMaterial color="#9c4e1c" roughness={0.54} metalness={0.04} />
                </mesh>
                {/* Whip-stitch dashes sitting flush along the curved brim edge */}
                {HAT_STITCH_ANGLES.map((ang, sIdx) => {
                  const sx = Math.cos(ang) * 0.083
                  const sz = Math.sin(ang) * 0.095
                  const nx = sx / 0.086
                  const nz = sz / 0.099
                  const sy = 0.0045 + 0.02 * nx * nx - 0.006 * nz * nz
                  return (
                    <mesh key={`stitch-${sIdx}`} position={[sx, sy, sz]} rotation={[0, -ang, 0]}>
                      <boxGeometry args={[0.009, 0.0038, 0.004]} />
                      <meshStandardMaterial color="#5c260d" roughness={0.55} />
                    </mesh>
                  )
                })}
                {/* Snug pinched Stetson crown */}
                <mesh position={[0, 0.031, 0]} scale={[0.9, 1, 1.06]} castShadow>
                  <cylinderGeometry args={[0.042, 0.052, 0.054, 18]} />
                  <meshStandardMaterial color="#9c4e1c" roughness={0.52} />
                </mesh>
                <mesh position={[0.017, 0.057, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <capsuleGeometry args={[0.013, 0.036, 6, 10]} />
                  <meshStandardMaterial color="#9c4e1c" roughness={0.52} />
                </mesh>
                <mesh position={[-0.017, 0.057, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <capsuleGeometry args={[0.013, 0.036, 6, 10]} />
                  <meshStandardMaterial color="#9c4e1c" roughness={0.52} />
                </mesh>
                {/* Classic dark leather hatband */}
                <mesh position={[0, 0.011, 0]} scale={[0.91, 1, 1.08]}>
                  <cylinderGeometry args={[0.0515, 0.0535, 0.013, 18]} />
                  <meshStandardMaterial color="#451a03" roughness={0.42} />
                </mesh>
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}

const BARBIE_SPARKLES = [0, 1, 2, 3, 4, 5]
const BARBIE_PEARL_ANGLES = Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2)

const BARBIE_SKIN_HEX = '#eec7aa'
let cachedBarbieFaceTex: THREE.Texture | null = null
let barbieFaceLoaderStarted = false
const barbieFaceListeners = new Set<(tex: THREE.Texture) => void>()

function useBarbieFaceTexture(): THREE.Texture | null {
  const [tex, setTex] = useState<THREE.Texture | null>(() => cachedBarbieFaceTex)

  useEffect(() => {
    if (cachedBarbieFaceTex) {
      setTex(cachedBarbieFaceTex)
      return
    }
    const onLoaded = (loaded: THREE.Texture) => setTex(loaded)
    barbieFaceListeners.add(onLoaded)

    if (!barbieFaceLoaderStarted) {
      barbieFaceLoaderStarted = true
      const loader = new THREE.TextureLoader()
      loader.load(withAssetVersion('/tokens/barbie-face.webp'), (loaded) => {
        loaded.colorSpace = THREE.SRGBColorSpace
        loaded.wrapS = THREE.ClampToEdgeWrapping
        loaded.wrapT = THREE.ClampToEdgeWrapping
        loaded.needsUpdate = true
        registerManagedTexture(loaded)
        cachedBarbieFaceTex = loaded
        for (const fn of barbieFaceListeners) fn(loaded)
        barbieFaceListeners.clear()
      })
    }

    return () => {
      barbieFaceListeners.delete(onLoaded)
    }
  }, [])

  return tex
}

let cachedBarbieHeadGeo: THREE.SphereGeometry | null = null
function getBarbieHeadGeometry(): THREE.SphereGeometry {
  if (cachedBarbieHeadGeo) return cachedBarbieHeadGeo
  // World-aligned oval doll head: front of face is +Z, left-right is ±X, up-down is ±Y.
  const geo = new THREE.SphereGeometry(0.056, 48, 36)
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i)
    let y = pos.getY(i)
    let z = pos.getZ(i)
    const yn = y / 0.056

    // Refined oval fashion-doll skull with sleek V-jawline
    const templeSlim = yn > 0.08 && yn < 0.55 ? 1 - 0.05 * Math.exp(-Math.pow((yn - 0.28) / 0.22, 2)) : 1
    const jawTaper = yn < -0.05 ? 1 - 0.30 * Math.pow((-yn - 0.05) / 0.95, 1.4) : 1
    const chinDepthTaper = yn < -0.28 ? 1 - 0.24 * Math.pow((-yn - 0.28) / 0.72, 1.35) : 1

    x *= 0.82 * templeSlim * jawTaper
    z *= 0.88 * chinDepthTaper
    y *= 1.04

    // Smoothly flatten the front face plane (+Z) so the CGI face texture looks crisp, pretty & undistorted (no bulging ball!)
    if (z > 0.015) {
      z = 0.015 + (z - 0.015) * 0.42
    }

    pos.setXYZ(i, x, y, z)

    if (z > 0.001) {
      const u = THREE.MathUtils.clamp(0.5 + x / 0.122, 0.02, 0.98)
      const v = THREE.MathUtils.clamp(0.522 + y / 0.130, 0.02, 0.98)
      uv.setXY(i, u, v)
    } else {
      uv.setXY(i, 0.02, 0.98)
    }
  }
  uv.needsUpdate = true
  geo.computeVertexNormals()
  cachedBarbieHeadGeo = geo
  return geo
}

let cachedBarbieSkirtGeo: THREE.LatheGeometry | null = null
function getBarbieSkirtGeometry(): THREE.LatheGeometry {
  if (cachedBarbieSkirtGeo) return cachedBarbieSkirtGeo
  // Strictly bottom-to-top profile (increasing Y) so outward normals are correct!
  const pts: THREE.Vector2[] = []
  const steps = 18
  for (let i = 0; i <= steps; i++) {
    const t = i / steps // 0 = hem (bottom), 1 = waist (top)
    const y = -0.162 * (1 - t) + 0.003 * t
    const inv = 1 - t
    // Flowing A-line silhouette: snug high waist flaring softly into natural satin drape
    const r = 0.025 + 0.076 * Math.pow(inv, 0.86) + 0.009 * Math.sin(inv * Math.PI)
    pts.push(new THREE.Vector2(r, y))
  }
  const geo = new THREE.LatheGeometry(pts, 48)
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const ang = Math.atan2(z, x)
    const t = THREE.MathUtils.clamp((y + 0.162) / 0.165, 0, 1) // 0 at hem, 1 at waist
    const flareWeight = Math.pow(1 - t, 1.15)
    // Soft flowing satin fabric pleats + subtle asymmetric hem ripple
    const pleat =
      (Math.sin(ang * 9 + t * 0.4) * 0.0075 + Math.cos(ang * 5 - 0.5) * 0.0035) * flareWeight
    const r = Math.hypot(x, z)
    if (r > 0.0001) {
      const scale = (r + pleat) / r
      // Slight elliptical hip proportion (wider X than Z near waist)
      const ellipX = 1 + 0.08 * t
      const ellipZ = 1 - 0.1 * t
      const hemWave = Math.sin(ang * 9) * 0.0032 * flareWeight
      pos.setXYZ(i, x * scale * ellipX, y + hemWave, z * scale * ellipZ)
    }
  }
  geo.computeVertexNormals()
  cachedBarbieSkirtGeo = geo
  return geo
}

let cachedBarbieBodiceGeo: THREE.LatheGeometry | null = null
function getBarbieBodiceGeometry(): THREE.LatheGeometry {
  if (cachedBarbieBodiceGeo) return cachedBarbieBodiceGeo
  // Strictly bottom-to-top profile: cinched hourglass waist -> contoured ribcage -> sweetheart neckline
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.025, 0.0),
    new THREE.Vector2(0.0255, 0.022),
    new THREE.Vector2(0.030, 0.048),
    new THREE.Vector2(0.037, 0.074),
    new THREE.Vector2(0.040, 0.096),
    new THREE.Vector2(0.038, 0.114),
    new THREE.Vector2(0.033, 0.125),
    new THREE.Vector2(0.022, 0.132),
  ]
  const geo = new THREE.LatheGeometry(pts, 36)
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i)
    let y = pos.getY(i)
    let z = pos.getZ(i)
    const yn = THREE.MathUtils.clamp(y / 0.132, 0, 1)

    // Natural feminine torso cross-section: wider across shoulders/ribcage (X) than depth (Z)
    x *= 1.12 + 0.14 * yn
    z *= 0.76

    // Graceful sculpted bust contour on front (+Z) and gentle lumbar arch on back (-Z)
    if (z > 0) {
      const bustY = Math.exp(-Math.pow((yn - 0.68) / 0.22, 2))
      const bustSplit = 0.78 + 0.22 * Math.cos(Math.min(Math.PI, Math.abs(x) * 65))
      z += 0.0135 * bustY * bustSplit
      // Subtle sweetheart neckline dip at center-front top
      if (yn > 0.85) {
        y -= 0.008 * Math.exp(-Math.pow(x / 0.018, 2)) * ((yn - 0.85) / 0.15)
      }
    } else {
      // Gentle feminine lower-back curve
      const backArch = Math.exp(-Math.pow((yn - 0.26) / 0.22, 2))
      z += 0.0045 * backArch
    }
    pos.setXYZ(i, x, y, z)
  }
  geo.computeVertexNormals()
  cachedBarbieBodiceGeo = geo
  return geo
}

let cachedBarbieLegGeo: THREE.LatheGeometry | null = null
function getBarbieLegGeometry(): THREE.LatheGeometry {
  if (cachedBarbieLegGeo) return cachedBarbieLegGeo
  // Strictly bottom-to-top anatomical leg: delicate ankle -> sculpted calf -> slim knee -> tapered thigh
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0072, -0.228),
    new THREE.Vector2(0.0082, -0.212),
    new THREE.Vector2(0.0115, -0.184),
    new THREE.Vector2(0.0144, -0.152),
    new THREE.Vector2(0.0132, -0.125),
    new THREE.Vector2(0.0116, -0.104),
    new THREE.Vector2(0.0142, -0.072),
    new THREE.Vector2(0.0172, -0.032),
    new THREE.Vector2(0.0178, -0.006),
    new THREE.Vector2(0.009, 0.004),
  ]
  const geo = new THREE.LatheGeometry(pts, 20)
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    let z = pos.getZ(i)
    // Natural posterior calf curve (-Z) and subtle anterior knee contour (+Z)
    const calfCurve = Math.exp(-Math.pow((y + 0.152) / 0.035, 2))
    const kneeCurve = Math.exp(-Math.pow((y + 0.104) / 0.022, 2))
    z -= 0.0032 * calfCurve
    z += 0.0018 * kneeCurve
    pos.setXYZ(i, x * 0.94, y, z)
  }
  geo.computeVertexNormals()
  cachedBarbieLegGeo = geo
  return geo
}

let cachedBarbieArmGeo: THREE.LatheGeometry | null = null
function getBarbieArmGeometry(): THREE.LatheGeometry {
  if (cachedBarbieArmGeo) return cachedBarbieArmGeo
  // Strictly bottom-to-top slender arm + graceful tapered hand (no ball-hand!)
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0022, -0.122), // delicate fingertips
    new THREE.Vector2(0.0062, -0.111), // tapered fingers
    new THREE.Vector2(0.0074, -0.098), // slender palm
    new THREE.Vector2(0.0062, -0.090), // delicate wrist
    new THREE.Vector2(0.0086, -0.068), // slim forearm
    new THREE.Vector2(0.0082, -0.048), // subtle elbow
    new THREE.Vector2(0.0102, -0.022), // slender upper arm
    new THREE.Vector2(0.0114, -0.004), // smooth deltoid cap
    new THREE.Vector2(0.002, 0.005),
  ]
  const geo = new THREE.LatheGeometry(pts, 16)
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i)
    const y = pos.getY(i)
    let z = pos.getZ(i)
    // Flatten hand slightly so it reads as an elegant slender palm instead of a ball
    if (y < -0.09) {
      const handT = THREE.MathUtils.clamp((-0.09 - y) / 0.032, 0, 1)
      x *= 1 - 0.38 * handT
      z *= 1 + 0.16 * handT
    }
    pos.setXYZ(i, x, y, z)
  }
  geo.computeVertexNormals()
  cachedBarbieArmGeo = geo
  return geo
}

let cachedBarbieShoeGeo: THREE.BufferGeometry | null = null
function getBarbieShoeGeometry(): THREE.BufferGeometry {
  if (cachedBarbieShoeGeo) return cachedBarbieShoeGeo
  // Sleek pointed-toe fashion pump silhouette (no chunky capsule!)
  const shape = new THREE.Shape()
  shape.moveTo(-0.0095, -0.012)
  shape.quadraticCurveTo(-0.011, 0.008, -0.0075, 0.023)
  shape.quadraticCurveTo(0, 0.034, 0.0075, 0.023)
  shape.quadraticCurveTo(0.011, 0.008, 0.0095, -0.012)
  shape.quadraticCurveTo(0, -0.016, -0.0095, -0.012)
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.002,
    bevelSegments: 3,
  })
  geo.rotateX(Math.PI / 2)
  geo.computeVertexNormals()
  cachedBarbieShoeGeo = geo
  return geo
}

let cachedBarbiePurseGeo: THREE.BufferGeometry | null = null
function getBarbiePurseGeometry(): THREE.BufferGeometry {
  if (cachedBarbiePurseGeo) return cachedBarbiePurseGeo
  // Structured trapezoidal designer mini-handbag (sleek, not a squashed sphere or raw box)
  const shape = new THREE.Shape()
  shape.moveTo(-0.018, -0.014)
  shape.lineTo(0.018, -0.014)
  shape.quadraticCurveTo(0.021, -0.014, 0.020, -0.010)
  shape.lineTo(0.015, 0.012)
  shape.quadraticCurveTo(0.014, 0.015, 0.011, 0.015)
  shape.lineTo(-0.011, 0.015)
  shape.quadraticCurveTo(-0.014, 0.015, -0.015, 0.012)
  shape.lineTo(-0.020, -0.010)
  shape.quadraticCurveTo(-0.021, -0.014, -0.018, -0.014)
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.009,
    bevelEnabled: true,
    bevelThickness: 0.0028,
    bevelSize: 0.0022,
    bevelSegments: 3,
  })
  geo.center()
  geo.computeVertexNormals()
  cachedBarbiePurseGeo = geo
  return geo
}

function createTaperedHairRibbonGeo(
  curve: THREE.CatmullRomCurve3,
  tubularSegs: number,
  radialSegs: number,
  rootRx: number,
  rootRz: number,
  tipRx: number,
  tipRz: number,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegs, false)
  const positions: number[] = []
  const indices: number[] = []

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs
    const p = curve.getPointAt(t)
    const N = frames.normals[i]
    const B = frames.binormals[i]
    // Smooth natural taper: fuller near crown/mid-wave, tapering gracefully to fine silky point
    const taper = Math.pow(1 - t, 0.72)
    const rx = tipRx + (rootRx - tipRx) * taper
    const rz = tipRz + (rootRz - tipRz) * taper

    for (let j = 0; j <= radialSegs; j++) {
      const ang = (j / radialSegs) * Math.PI * 2
      const ca = Math.cos(ang) * rx
      const sa = Math.sin(ang) * rz
      const vx = p.x + N.x * ca + B.x * sa
      const vy = p.y + N.y * ca + B.y * sa
      const vz = p.z + N.z * ca + B.z * sa
      positions.push(vx, vy, vz)
    }
  }

  const ringStride = radialSegs + 1
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * ringStride + j
      const b = (i + 1) * ringStride + j
      const c = (i + 1) * ringStride + (j + 1)
      const d = i * ringStride + (j + 1)
      indices.push(a, d, b)
      indices.push(b, d, c)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

let cachedBarbieHairCapGeo: THREE.BufferGeometry | null = null
function getBarbieHairCapGeometry(): THREE.BufferGeometry {
  if (cachedBarbieHairCapGeo) return cachedBarbieHairCapGeo
  // Sculpted wavy crown hair cap with natural center part & fine wave ridges (not a plain ball!)
  const geo = new THREE.SphereGeometry(0.056, 36, 24)
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i)
    let y = pos.getY(i)
    let z = pos.getZ(i)
    const yn = y / 0.056
    const ang = Math.atan2(x, z)
    // Fit snugly over sculpted oval head with volume on crown & back
    x *= 0.92
    y *= 1.08
    z *= 0.98
    // Subtle center-part valley on top & gentle longitudinal silk-strand ripples
    const partGroove = yn > 0.35 ? Math.exp(-Math.pow(x / 0.009, 2)) * 0.0045 * ((yn - 0.35) / 0.65) : 0
    const strandRipple = Math.sin(ang * 14) * 0.0014 * (1 - Math.abs(yn) * 0.5)
    const r = Math.hypot(x, z)
    if (r > 0.0001) {
      const s = (r + strandRipple) / r
      x *= s
      z *= s
    }
    // Keep hair cap strictly behind the flattened front face plane so it never pokes through her eyes/forehead!
    if (z > 0.022 && yn < 0.72) {
      z = 0.022
    }
    y -= partGroove
    pos.setXYZ(i, x, y, z)
  }
  geo.computeVertexNormals()
  cachedBarbieHairCapGeo = geo
  return geo
}

let cachedBarbieHairLocks: { geo: THREE.BufferGeometry; shade: string }[] | null = null
function getBarbieHairLocks(): { geo: THREE.BufferGeometry; shade: string }[] {
  if (cachedBarbieHairLocks) return cachedBarbieHairLocks
  const specs = [
    { x: -0.044, z: 0.002, len: 0.175, curlX: -0.022, waveAmp: 0.011, rx: 0.0115, rz: 0.0075, shade: '#f6d97e' },
    { x: -0.029, z: -0.008, len: 0.205, curlX: -0.014, waveAmp: 0.013, rx: 0.0135, rz: 0.0085, shade: '#fbe7a6' },
    { x: -0.014, z: -0.013, len: 0.222, curlX: -0.006, waveAmp: 0.014, rx: 0.0145, rz: 0.009, shade: '#f6d97e' },
    { x: 0.0, z: -0.015, len: 0.228, curlX: 0.004, waveAmp: 0.014, rx: 0.015, rz: 0.0092, shade: '#fbe7a6' },
    { x: 0.014, z: -0.013, len: 0.222, curlX: 0.008, waveAmp: 0.014, rx: 0.0145, rz: 0.009, shade: '#f6d97e' },
    { x: 0.029, z: -0.008, len: 0.205, curlX: 0.015, waveAmp: 0.013, rx: 0.0135, rz: 0.0085, shade: '#fbe7a6' },
    { x: 0.044, z: 0.002, len: 0.175, curlX: 0.022, waveAmp: 0.011, rx: 0.0115, rz: 0.0075, shade: '#f6d97e' },
  ]
  cachedBarbieHairLocks = specs.map((s, idx) => {
    const dir = idx % 2 === 0 ? 1 : -1
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s.x * 0.78, 0.006, s.z),
      new THREE.Vector3(s.x * 1.04, -s.len * 0.24, s.z - 0.014),
      new THREE.Vector3(s.x * 1.08 + s.waveAmp * dir * 0.7, -s.len * 0.52, s.z - 0.006),
      new THREE.Vector3(s.x * 1.04 - s.waveAmp * dir * 0.65, -s.len * 0.78, s.z - 0.018),
      new THREE.Vector3(s.x + s.curlX, -s.len, s.z - 0.005),
    ])
    return {
      geo: createTaperedHairRibbonGeo(curve, 18, 10, s.rx, s.rz, 0.0018, 0.0014),
      shade: s.shade,
    }
  })
  return cachedBarbieHairLocks
}

let cachedBarbieBangsGeos: { left: THREE.BufferGeometry; right: THREE.BufferGeometry } | null = null
function getBarbieBangsGeos(): { left: THREE.BufferGeometry; right: THREE.BufferGeometry } {
  if (cachedBarbieBangsGeos) return cachedBarbieBangsGeos
  const makeSide = (side: -1 | 1) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.004, 0.052, 0.022),
      new THREE.Vector3(side * 0.024, 0.041, 0.034),
      new THREE.Vector3(side * 0.044, 0.014, 0.026),
      new THREE.Vector3(side * 0.048, -0.024, 0.016),
      new THREE.Vector3(side * 0.043, -0.070, 0.020),
    ])
    return createTaperedHairRibbonGeo(curve, 18, 10, 0.0145, 0.0085, 0.0018, 0.0014)
  }
  cachedBarbieBangsGeos = { left: makeSide(-1), right: makeSide(1) }
  return cachedBarbieBangsGeos
}

// Slender & Gorgeous Fashion Barbie with high-res painted doll face, silky champagne-blonde waves,
// flared A-line mini-dress showing long slim legs & strappy heels, plus cute twirl/wave/skip animations!
function BarbieTokenModel({
  color,
  motionRef,
}: {
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  const bodyRef = useRef<THREE.Group>(null)
  const skirtRef = useRef<THREE.Group>(null)
  const headRef = useRef<THREE.Group>(null)
  const hairFlowRef = useRef<THREE.Group>(null)
  const leftLegRef = useRef<THREE.Group>(null)
  const rightLegRef = useRef<THREE.Group>(null)
  const leftArmRef = useRef<THREE.Group>(null)
  const rightArmRef = useRef<THREE.Group>(null)
  const purseRef = useRef<THREE.Group>(null)
  const mirrorRef = useRef<THREE.Group>(null)
  const makeupStickRef = useRef<THREE.Group>(null)
  const sparkleRefs = useRef<(THREE.Mesh | null)[]>([])

  const yawRef = useRef(0.32)
  const stridePhaseRef = useRef(0)
  const hairPhaseRef = useRef(0)
  const touchUpBlendRef = useRef(0)

  const skirtGeo = useMemo(() => getBarbieSkirtGeometry(), [])
  const bodiceGeo = useMemo(() => getBarbieBodiceGeometry(), [])
  const headGeo = useMemo(() => getBarbieHeadGeometry(), [])
  const legGeo = useMemo(() => getBarbieLegGeometry(), [])
  const armGeo = useMemo(() => getBarbieArmGeometry(), [])
  const shoeGeo = useMemo(() => getBarbieShoeGeometry(), [])
  const purseGeo = useMemo(() => getBarbiePurseGeometry(), [])
  const hairCapGeo = useMemo(() => getBarbieHairCapGeometry(), [])
  const hairLocks = useMemo(() => getBarbieHairLocks(), [])
  const bangsGeos = useMemo(() => getBarbieBangsGeos(), [])
  const faceTexture = useBarbieFaceTexture()

  useFrame((state, delta) => {
    const body = bodyRef.current
    if (!body) return

    const m = motionRef?.current
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const seed = m?.slotSeed ?? 0
    const blend = m?.moveBlend ?? 0
    const isTurn = m?.isCurrentTurn ?? false
    const inJail = m?.inJail ?? false
    const bankrupt = m?.bankrupt ?? false

    if (bankrupt) {
      body.position.set(0, 0.05, 0)
      body.rotation.set(0.28, yawRef.current, Math.PI * 0.44)
      if (headRef.current) headRef.current.rotation.set(0.2, 0, 0)
      if (rightArmRef.current) rightArmRef.current.rotation.set(0.2, 0, -0.22)
      if (mirrorRef.current) mirrorRef.current.visible = false
      if (makeupStickRef.current) makeupStickRef.current.visible = false
      for (const sp of sparkleRefs.current) {
        if (sp) sp.visible = false
      }
      return
    }

    if (m && m.dist > 0.06) {
      const targetYaw = Math.atan2(m.dx, m.dz)
      yawRef.current = lerpAngle(yawRef.current, targetYaw, 1 - Math.exp(-14 * dt))
    } else {
      yawRef.current = lerpAngle(yawRef.current, 0.32, 1 - Math.exp(-4 * dt))
    }

    // Integrated phases for silky-smooth cute skip & flowing hair
    stridePhaseRef.current += dt * (2.6 + blend * 9.8)
    hairPhaseRef.current += dt * (2.5 + blend * 8.2)
    const sp = stridePhaseRef.current + seed
    const hp = hairPhaseRef.current + seed

    // Adorable Barbie cute twirl + cheerful wave pose on her turn (and subtle cute pose in idle!)
    const turnCycle = (t * 0.85 + seed) % 4.0
    const cuteAct =
      isTurn && !inJail && blend < 0.15 && turnCycle < 1.55
        ? Math.sin((turnCycle / 1.55) * Math.PI)
        : 0
    // Smooth playful 360-degree princess twirl during the first half of her cute turn pose!
    const twirlProgress =
      isTurn && !inJail && blend < 0.15 && turnCycle < 0.95
        ? turnCycle / 0.95
        : 0
    const smoothTwirl =
      twirlProgress > 0
        ? (twirlProgress < 0.5
            ? 2 * twirlProgress * twirlProgress
            : 1 - Math.pow(-2 * twirlProgress + 2, 2) / 2) *
          Math.PI *
          2
        : 0

    // Bouncy cute tiptoe skip when walking, gentle graceful hop on cute twirl
    const idleBreath = Math.sin(t * (inJail ? 1.5 : 2.6) + seed) * (inJail ? 0.003 : 0.007)
    const cuteHop = cuteAct * 0.026
    const skipBounce = Math.abs(Math.sin(sp)) * 0.056 * blend
    const hipRoll = Math.sin(sp) * (0.025 * (1 - blend) + 0.12 * blend)
    const hipTwist = Math.cos(sp) * 0.16 * blend
    const walkLeanX = 0.09 * blend

    body.position.set(0, idleBreath * (1 - blend * 0.6) + skipBounce + cuteHop, 0)
    body.rotation.set(walkLeanX, yawRef.current + smoothTwirl + hipTwist, hipRoll)

    if (skirtRef.current) {
      // Flared mini-skirt bounces & swings cutely on skip and flares on twirl!
      skirtRef.current.rotation.set(-0.08 * blend, 0, -Math.sin(sp) * 0.11 * blend)
      const flare = 1 + cuteAct * 0.1 + Math.abs(Math.sin(sp)) * 0.06 * blend
      skirtRef.current.scale.set(flare, 1, flare)
    }

    // Long slim legs doing a cute bouncy catwalk skip
    const legSwing = Math.sin(sp) * 0.62 * blend
    if (leftLegRef.current) {
      leftLegRef.current.rotation.set(legSwing - cuteAct * 0.18, 0, 0)
    }
    if (rightLegRef.current) {
      rightLegRef.current.rotation.set(-legSwing + cuteAct * 0.22, 0, 0)
    }

    // Cute idle makeup touch-up cycle (when standing still: holds compact mirror to face & dabs lipstick/blush!)
    const idleCycle = (t + seed * 1.7) % 5.4
    const inTouchWindow = !inJail && blend < 0.12 && cuteAct < 0.05 && idleCycle > 1.4 && idleCycle < 4.5
    const touchTarget = inTouchWindow ? 1 : 0
    touchUpBlendRef.current = THREE.MathUtils.lerp(
      touchUpBlendRef.current,
      touchTarget,
      1 - Math.exp(-6.5 * dt),
    )
    const touch = touchUpBlendRef.current

    // Left arm carries clutch normally, or raises compact mirror right in front of her face during idle touch-up!
    if (leftArmRef.current) {
      const normalX = -0.36 - legSwing * 0.3
      const normalZ = 0.28 + cuteAct * 0.12
      const mirrorX = -2.02 + Math.sin(t * 2.2 + seed) * 0.04
      const mirrorY = 0.26
      const mirrorZ = -0.28 + Math.cos(t * 2.0 + seed) * 0.04
      leftArmRef.current.rotation.set(
        THREE.MathUtils.lerp(normalX, mirrorX, touch),
        THREE.MathUtils.lerp(0, mirrorY, touch),
        THREE.MathUtils.lerp(normalZ, mirrorZ, touch),
      )
    }
    if (purseRef.current) {
      const purseScale = Math.max(0.001, 1 - touch * 1.25)
      purseRef.current.visible = purseScale > 0.05
      purseRef.current.scale.setScalar(purseScale)
      purseRef.current.rotation.set(
        Math.sin(sp - 0.5) * 0.22 * blend,
        0,
        Math.cos(sp) * 0.14 * blend + Math.sin(t * 2.3 + seed) * 0.05,
      )
    }
    if (mirrorRef.current) {
      mirrorRef.current.visible = touch > 0.05
      mirrorRef.current.scale.setScalar(Math.min(1, touch * 1.15))
    }

    // Right arm waves on turn, swings on skip, or dabs pink lipstick/blush cutely at her face during touch-up!
    if (rightArmRef.current) {
      const waveRaise = cuteAct * -2.3
      const waveFlutter = cuteAct * Math.sin(t * 16 + seed) * 0.3
      const walkArmX = legSwing * 0.5
      const normalX = inJail ? 0.15 : waveRaise + walkArmX * (1 - cuteAct)
      const normalZ = inJail ? -0.18 : -0.26 - cuteAct * 0.34 + waveFlutter

      const dabWave = Math.sin(t * 7.2 + seed)
      const dabX = -2.06 + dabWave * 0.14
      const dabY = -0.18
      const dabZ = 0.36 + Math.cos(t * 7.2 + seed) * 0.1
      rightArmRef.current.rotation.set(
        THREE.MathUtils.lerp(normalX, dabX, touch),
        THREE.MathUtils.lerp(0, dabY, touch),
        THREE.MathUtils.lerp(normalZ, dabZ, touch),
      )
    }
    if (makeupStickRef.current) {
      makeupStickRef.current.visible = touch > 0.05
      makeupStickRef.current.scale.setScalar(Math.min(1, touch * 1.15))
    }

    // Sweet head tilt (checks both cheeks in the mirror during touch-up!) & lively bouncing golden waves
    if (headRef.current) {
      const idleHeadYaw = inJail ? 0 : Math.sin(t * 1.4 + seed) * (isTurn ? 0.18 : 0.09) * (1 - blend)
      const mirrorCheckYaw = 0.14 + Math.sin(t * 2.4 + seed) * 0.16
      const headYaw = THREE.MathUtils.lerp(idleHeadYaw, mirrorCheckYaw, touch)
      const headPitch = inJail ? 0.2 : -0.05 * blend - cuteAct * 0.06 + touch * 0.08
      const headTilt =
        inJail
          ? 0
          : Math.sin(t * 1.9 + seed) * 0.075 * (1 - blend) +
            cuteAct * 0.12 +
            touch * Math.sin(t * 2.4 + seed) * 0.1 -
            hipRoll * 0.45
      headRef.current.rotation.set(headPitch, headYaw, headTilt)
    }

    if (hairFlowRef.current) {
      const hairLift = 0.28 * blend + Math.abs(Math.sin(hp)) * 0.16 * blend + cuteAct * 0.24
      const hairSway = Math.sin(hp) * (0.05 + 0.2 * blend) + cuteAct * 0.14
      hairFlowRef.current.rotation.set(hairLift, hairSway * 0.4, hairSway)
    }

    // Cute twinkling pink & gold sparkles floating around Barbie (extra sparkle during makeup touch-up!)
    const sparklePower = inJail ? 0 : Math.max(blend, cuteAct, touch * 0.72, isTurn ? 0.55 : 0.24)
    for (let i = 0; i < BARBIE_SPARKLES.length; i++) {
      const spMesh = sparkleRefs.current[i]
      if (!spMesh) continue
      const show = sparklePower > 0.08
      spMesh.visible = show
      if (!show) continue
      const ang = t * 2.1 + (i * Math.PI * 2) / BARBIE_SPARKLES.length + seed
      const rad = 0.165 + Math.sin(t * 3.0 + i) * 0.025
      const sy = 0.22 + ((i * 0.1 + t * 0.18) % 0.52)
      const twinkle = (0.45 + 0.55 * Math.sin(t * 7.2 + i * 1.6)) * sparklePower
      spMesh.position.set(Math.cos(ang) * rad, sy, Math.sin(ang) * rad)
      spMesh.scale.setScalar(0.009 + twinkle * 0.011)
      spMesh.rotation.set(t * 2.4, t * 3.1 + i, 0)
    }
  })

  return (
    <group>
      {/* Sleek pearl-white & soft pink Barbie display pedestal */}
      <mesh position={[0, 0.022, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.195, 0.212, 0.044, 32]} />
        <meshStandardMaterial color="#fff5f8" roughness={0.24} metalness={0.14} />
      </mesh>
      <mesh position={[0, 0.045, 0]} receiveShadow>
        <cylinderGeometry args={[0.178, 0.186, 0.01, 32]} />
        <meshStandardMaterial color="#fce7f3" roughness={0.3} metalness={0.1} />
      </mesh>
      <mesh position={[0, 0.041, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.195, 0.014, 10, 36]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.3}
          roughness={0.22}
          metalness={0.35}
        />
      </mesh>

      {/* Cute floating pink & gold sparkles */}
      {BARBIE_SPARKLES.map((idx) => (
        <mesh
          key={`sparkle-${idx}`}
          ref={(el) => {
            sparkleRefs.current[idx] = el
          }}
          visible={false}
        >
          <octahedronGeometry args={[1, 0]} />
          <meshStandardMaterial
            color={idx % 2 === 0 ? '#f9a8d4' : '#fef08a'}
            emissive={idx % 2 === 0 ? '#ec4899' : '#facc15'}
            emissiveIntensity={0.95}
            roughness={0.12}
            metalness={0.55}
          />
        </mesh>
      ))}

      <group ref={bodyRef}>
        {/* Anatomically sculpted slender Barbie legs & sleek pointed stiletto pumps */}
        {[
          { ref: leftLegRef, x: 0.023 },
          { ref: rightLegRef, x: -0.023 },
        ].map((leg, idx) => (
          <group key={idx} ref={leg.ref} position={[leg.x, 0.304, 0]}>
            <mesh geometry={legGeo} castShadow>
              <meshPhysicalMaterial color={BARBIE_SKIN_HEX} roughness={0.34} clearcoat={0.12} />
            </mesh>
            {/* Dainty ankle strap */}
            <mesh position={[0, -0.214, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.0092, 0.0018, 6, 14]} />
              <meshStandardMaterial color={color} roughness={0.22} metalness={0.24} />
            </mesh>
            {/* Sleek pointed-toe high-heel pump */}
            <mesh geometry={shoeGeo} position={[0, -0.225, 0.004]} castShadow>
              <meshPhysicalMaterial
                color={color}
                roughness={0.18}
                metalness={0.18}
                clearcoat={0.75}
              />
            </mesh>
            {/* Fine stiletto heel pin */}
            <mesh position={[0, -0.237, -0.009]} castShadow>
              <cylinderGeometry args={[0.0028, 0.002, 0.024, 8]} />
              <meshStandardMaterial color={color} roughness={0.18} metalness={0.28} />
            </mesh>
          </group>
        ))}

        {/* Flowing Pleated Satin A-Line Dress (DoubleSide so hem underside never disappears on twirl) */}
        <group ref={skirtRef} position={[0, 0.342, 0]}>
          <mesh geometry={skirtGeo} castShadow>
            <meshPhysicalMaterial
              color={color}
              roughness={0.24}
              metalness={0.08}
              clearcoat={0.45}
              clearcoatRoughness={0.2}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>

        {/* Sleek Gold Waist Belt & Tiny Diamond Buckle */}
        <mesh position={[0, 0.344, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.12, 0.82, 1]}>
          <torusGeometry args={[0.0265, 0.0042, 8, 28]} />
          <meshStandardMaterial color="#fbbf24" roughness={0.18} metalness={0.88} />
        </mesh>
        <mesh position={[0, 0.345, 0.025]} rotation={[0, 0, Math.PI / 4]}>
          <octahedronGeometry args={[0.006, 0]} />
          <meshStandardMaterial
            color="#fef08a"
            emissive="#fbbf24"
            emissiveIntensity={0.45}
            roughness={0.12}
            metalness={0.88}
          />
        </mesh>

        {/* Anatomically Sculpted Hourglass Bodice with Sweetheart Neckline */}
        <mesh geometry={bodiceGeo} position={[0, 0.342, 0]} castShadow>
          <meshPhysicalMaterial
            color={color}
            roughness={0.24}
            metalness={0.08}
            clearcoat={0.45}
            clearcoatRoughness={0.2}
          />
        </mesh>

        {/* Smooth Sculpted Upper Chest, Collarbone, Slender Neck & Delicate Pearl Choker */}
        <mesh position={[0, 0.468, -0.002]} scale={[1.38, 0.62, 0.72]} castShadow>
          <sphereGeometry args={[0.032, 20, 14]} />
          <meshPhysicalMaterial color={BARBIE_SKIN_HEX} roughness={0.34} clearcoat={0.12} />
        </mesh>
        <mesh position={[0, 0.495, 0]} castShadow>
          <cylinderGeometry args={[0.0128, 0.0158, 0.044, 18]} />
          <meshPhysicalMaterial color={BARBIE_SKIN_HEX} roughness={0.34} clearcoat={0.12} />
        </mesh>
        {BARBIE_PEARL_ANGLES.map((ang, pIdx) => (
          <mesh
            key={`pearl-${pIdx}`}
            position={[Math.cos(ang) * 0.0185, 0.478, Math.sin(ang) * 0.017]}
          >
            <sphereGeometry args={[0.0028, 8, 8]} />
            <meshStandardMaterial color="#ffffff" roughness={0.12} metalness={0.3} />
          </mesh>
        ))}

        {/* Sculpted Slender Left Arm & Structured Designer Mini-Handbag */}
        <group ref={leftArmRef} position={[0.048, 0.464, 0]} rotation={[-0.36, 0, 0.28]}>
          <mesh geometry={armGeo} castShadow>
            <meshPhysicalMaterial color={BARBIE_SKIN_HEX} roughness={0.34} clearcoat={0.12} />
          </mesh>
          <group ref={purseRef} position={[0.004, -0.108, 0.006]}>
            <mesh position={[0, -0.008, 0]}>
              <torusGeometry args={[0.011, 0.0018, 6, 16, Math.PI]} />
              <meshStandardMaterial color="#fbbf24" roughness={0.2} metalness={0.88} />
            </mesh>
            <mesh geometry={purseGeo} position={[0, -0.025, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
              <meshPhysicalMaterial color="#fff1f5" roughness={0.18} clearcoat={0.7} />
            </mesh>
            <mesh position={[0.008, -0.021, 0]}>
              <octahedronGeometry args={[0.0036, 0]} />
              <meshStandardMaterial color="#fbbf24" roughness={0.18} metalness={0.88} />
            </mesh>
          </group>
          {/* Cute open pink-and-gold Barbie compact mirror (appears & tilts toward face during idle touch-up!) */}
          <group ref={mirrorRef} position={[-0.008, -0.112, -0.012]} rotation={[0.45, -0.35, 0.2]} visible={false}>
            {/* Gold outer compact rim */}
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.026, 0.026, 0.005, 20]} />
              <meshStandardMaterial color="#f59e0b" roughness={0.2} metalness={0.85} />
            </mesh>
            {/* Glam pink compact back lid (facing viewer) + tiny crystal jewel */}
            <mesh position={[0, 0, -0.0028]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.023, 0.023, 0.002, 20]} />
              <meshPhysicalMaterial color="#ec4899" roughness={0.2} clearcoat={0.8} />
            </mesh>
            <mesh position={[0, 0, -0.005]}>
              <octahedronGeometry args={[0.0058, 0]} />
              <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={0.4} roughness={0.12} metalness={0.8} />
            </mesh>
            {/* Shiny reflective mirror glass (facing Barbie's face!) */}
            <mesh position={[0, 0, 0.0028]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.022, 0.022, 0.002, 20]} />
              <meshPhysicalMaterial color="#e0f2fe" roughness={0.04} metalness={0.92} clearcoat={1} />
            </mesh>
            {/* Hinged open powder pan base */}
            <mesh position={[0, -0.026, 0.015]} rotation={[0.75, 0, 0]}>
              <cylinderGeometry args={[0.022, 0.022, 0.005, 18]} />
              <meshStandardMaterial color="#f472b6" roughness={0.32} />
            </mesh>
          </group>
        </group>

        {/* Sculpted Slender Right Arm waving & holding lipstick during idle touch-up */}
        <group ref={rightArmRef} position={[-0.048, 0.464, 0]} rotation={[0, 0, -0.26]}>
          <mesh geometry={armGeo} castShadow>
            <meshPhysicalMaterial color={BARBIE_SKIN_HEX} roughness={0.34} clearcoat={0.12} />
          </mesh>
          {/* Cute golden Barbie lipstick tube with glossy rose-pink tip (for touch-up dabbing!) */}
          <group ref={makeupStickRef} position={[0.006, -0.112, -0.008]} rotation={[-0.65, 0, -0.45]} visible={false}>
            <mesh position={[0, 0.01, 0]}>
              <cylinderGeometry args={[0.0046, 0.0046, 0.02, 10]} />
              <meshStandardMaterial color="#fbbf24" roughness={0.18} metalness={0.88} />
            </mesh>
            <mesh position={[0, 0.023, 0]}>
              <coneGeometry args={[0.004, 0.011, 10]} />
              <meshPhysicalMaterial color="#ec4899" roughness={0.14} clearcoat={0.9} />
            </mesh>
          </group>
        </group>

        {/* Sculpted Realistic Doll Head, Delicate Tiara & Flowing Wavy Champagne-Blonde Hair */}
        <group ref={headRef} position={[0, 0.552, 0.002]}>
          <mesh geometry={headGeo} castShadow>
            <meshPhysicalMaterial
              key={faceTexture ? 'barbie-face-tex' : 'barbie-face-skin'}
              map={faceTexture ?? undefined}
              color={faceTexture ? '#ffffff' : BARBIE_SKIN_HEX}
              roughness={0.34}
              clearcoat={0.14}
              clearcoatRoughness={0.42}
            />
          </mesh>

          {/* Small delicate ears + pearl drop earrings */}
          {[-1, 1].map((side) => (
            <group key={`ear-${side}`} position={[side * 0.044, -0.006, -0.004]}>
              <mesh scale={[0.38, 0.78, 0.58]}>
                <sphereGeometry args={[0.009, 10, 8]} />
                <meshStandardMaterial color="#e5bb9d" roughness={0.36} />
              </mesh>
              <mesh position={[side * 0.002, -0.011, 0.002]}>
                <sphereGeometry args={[0.0038, 8, 8]} />
                <meshStandardMaterial color="#ffffff" roughness={0.12} metalness={0.28} />
              </mesh>
            </group>
          ))}

          {/* Sculpted Center-Parted Wavy Hair Crown + Sweeping Tapered Curtain Bangs (zero plain spheres!) */}
          <mesh geometry={hairCapGeo} position={[0, 0.012, -0.015]} scale={[0.99, 1.01, 1.0]} castShadow>
            <meshPhysicalMaterial color="#f5d576" roughness={0.24} metalness={0.08} clearcoat={0.3} />
          </mesh>
          <mesh geometry={bangsGeos.left} castShadow>
            <meshPhysicalMaterial color="#fbe7a6" roughness={0.22} clearcoat={0.3} />
          </mesh>
          <mesh geometry={bangsGeos.right} castShadow>
            <meshPhysicalMaterial color="#f6d97e" roughness={0.22} clearcoat={0.3} />
          </mesh>

          {/* Delicate Sculpted Princess Tiara */}
          <group position={[0, 0.056, 0.015]} rotation={[-0.22, 0, 0]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.036, 0.0024, 8, 24, Math.PI * 1.15]} />
              <meshStandardMaterial color="#fbbf24" roughness={0.16} metalness={0.92} />
            </mesh>
            <mesh position={[0, 0.013, 0.034]}>
              <octahedronGeometry args={[0.0075, 0]} />
              <meshStandardMaterial
                color="#fbcfe8"
                emissive="#f472b6"
                emissiveIntensity={0.6}
                roughness={0.1}
                metalness={0.5}
              />
            </mesh>
            {[-1, 1].map((side) => (
              <mesh key={`tiara-gem-${side}`} position={[side * 0.016, 0.008, 0.03]}>
                <octahedronGeometry args={[0.0048, 0]} />
                <meshStandardMaterial
                  color="#fef08a"
                  emissive="#fbbf24"
                  emissiveIntensity={0.45}
                  roughness={0.12}
                  metalness={0.78}
                />
              </mesh>
            ))}
          </group>

          {/* Layered S-Wave Tapered Hair Locks cascading gracefully down her back (zero capsules/balls!) */}
          <group ref={hairFlowRef} position={[0, 0.004, -0.042]}>
            {hairLocks.map((lock, idx) => (
              <mesh key={`hair-lock-${idx}`} geometry={lock.geo} castShadow>
                <meshPhysicalMaterial
                  color={lock.shade}
                  roughness={0.23}
                  metalness={0.08}
                  clearcoat={0.28}
                />
              </mesh>
            ))}
          </group>
        </group>
      </group>
    </group>
  )
}

let cachedLionTailGeo: THREE.TubeGeometry | null = null
function getLionTailGeometry(): THREE.TubeGeometry {
  if (cachedLionTailGeo) return cachedLionTailGeo
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0.015),
    new THREE.Vector3(0, -0.012, -0.05),
    new THREE.Vector3(0, 0.01, -0.105),
    new THREE.Vector3(0, 0.052, -0.142),
  ])
  cachedLionTailGeo = new THREE.TubeGeometry(curve, 16, 0.0085, 8, false)
  return cachedLionTailGeo
}

let cachedLionChestManeGeo: THREE.LatheGeometry | null = null
function getLionChestManeGeometry(): THREE.LatheGeometry {
  if (cachedLionChestManeGeo) return cachedLionChestManeGeo
  // Clean teardrop flowing chest mane sitting strictly behind the face & draping down the chest
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.004, -0.145),
    new THREE.Vector2(0.034, -0.128),
    new THREE.Vector2(0.064, -0.092),
    new THREE.Vector2(0.084, -0.038),
    new THREE.Vector2(0.088, 0.015),
    new THREE.Vector2(0.078, 0.058),
    new THREE.Vector2(0.048, 0.08),
    new THREE.Vector2(0.008, 0.086),
  ]
  const geo = new THREE.LatheGeometry(pts, 28)
  geo.computeVertexNormals()
  cachedLionChestManeGeo = geo
  return geo
}

let cachedMonkeyTailGeo: THREE.TubeGeometry | null = null
function getMonkeyTailGeometry(): THREE.TubeGeometry {
  if (cachedMonkeyTailGeo) return cachedMonkeyTailGeo
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0.025),
    new THREE.Vector3(0, -0.005, -0.045),
    new THREE.Vector3(0, 0.035, -0.095),
    new THREE.Vector3(0, 0.105, -0.115),
    new THREE.Vector3(0, 0.148, -0.088),
    new THREE.Vector3(0, 0.135, -0.058),
    new THREE.Vector3(0, 0.108, -0.07),
  ])
  cachedMonkeyTailGeo = new THREE.TubeGeometry(curve, 24, 0.011, 8, false)
  return cachedMonkeyTailGeo
}

let cachedMonkeyTorsoGeo: THREE.LatheGeometry | null = null
function getMonkeyTorsoGeometry(): THREE.LatheGeometry {
  if (cachedMonkeyTorsoGeo) return cachedMonkeyTorsoGeo
  // Single seamless V-tapered warrior ape torso: narrow athletic waist -> broad heroic chest -> traps -> neck!
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.008, 0.0),
    new THREE.Vector2(0.056, 0.012),
    new THREE.Vector2(0.062, 0.036),
    new THREE.Vector2(0.054, 0.066), // tight athletic waist
    new THREE.Vector2(0.066, 0.104), // lats widening
    new THREE.Vector2(0.084, 0.144), // broad heroic chest
    new THREE.Vector2(0.082, 0.166), // upper chest
    new THREE.Vector2(0.064, 0.186), // sloping traps
    new THREE.Vector2(0.044, 0.204), // strong neck
    new THREE.Vector2(0.036, 0.222), // neck top inside head
    new THREE.Vector2(0.006, 0.226),
  ]
  // phiStart = Math.PI puts u = 0.5 dead center on the +Z front chest (no front seam!)
  const geo = new THREE.LatheGeometry(pts, 28, Math.PI, Math.PI * 2)
  geo.computeVertexNormals()
  cachedMonkeyTorsoGeo = geo
  return geo
}

let cachedMonkeyTorsoTex: THREE.CanvasTexture | null = null
function getMonkeyTorsoTexture(): THREE.CanvasTexture {
  if (cachedMonkeyTorsoTex) return cachedMonkeyTorsoTex
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')
  if (ctx) {
    // Base rich dark warrior ape fur
    ctx.fillStyle = '#54341d'
    ctx.fillRect(0, 0, 512, 512)

    // Subtle darker back/side muscle contour shading
    const sideGrad = ctx.createLinearGradient(0, 0, 512, 0)
    sideGrad.addColorStop(0, 'rgba(30, 16, 6, 0.35)')
    sideGrad.addColorStop(0.28, 'rgba(30, 16, 6, 0.0)')
    sideGrad.addColorStop(0.72, 'rgba(30, 16, 6, 0.0)')
    sideGrad.addColorStop(1, 'rgba(30, 16, 6, 0.35)')
    ctx.fillStyle = sideGrad
    ctx.fillRect(0, 0, 512, 512)

    // Sculpted V-shaped tan chest & abs area centered at u = 0.5 (x = 256)
    ctx.save()
    ctx.fillStyle = '#c49363'
    ctx.beginPath()
    ctx.moveTo(192, 148)
    ctx.quadraticCurveTo(256, 128, 320, 148)
    ctx.quadraticCurveTo(332, 215, 304, 288)
    ctx.quadraticCurveTo(294, 348, 282, 392)
    ctx.quadraticCurveTo(256, 405, 230, 392)
    ctx.quadraticCurveTo(218, 348, 208, 288)
    ctx.quadraticCurveTo(180, 215, 192, 148)
    ctx.closePath()
    ctx.fill()

    // Crisp painted pectoral muscle shading (defined chest without bubbly spheres!)
    ctx.strokeStyle = 'rgba(84, 52, 29, 0.52)'
    ctx.lineCap = 'round'
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.moveTo(202, 232)
    ctx.quadraticCurveTo(228, 244, 252, 232)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(310, 232)
    ctx.quadraticCurveTo(284, 244, 260, 232)
    ctx.stroke()

    // Center sternum & subtle sculpted 4-pack abs lines
    ctx.lineWidth = 4
    ctx.strokeStyle = 'rgba(84, 52, 29, 0.38)'
    ctx.beginPath()
    ctx.moveTo(256, 166)
    ctx.lineTo(256, 376)
    ctx.stroke()
    for (const ay of [276, 316, 354]) {
      ctx.beginPath()
      ctx.moveTo(224, ay)
      ctx.quadraticCurveTo(256, ay + 8, 288, ay)
      ctx.stroke()
    }

    // Diagonal crimson battle scar + white stitches flush across the sculpted chest!
    ctx.strokeStyle = '#7f1d1d'
    ctx.lineWidth = 11
    ctx.beginPath()
    ctx.moveTo(216, 202)
    ctx.lineTo(298, 296)
    ctx.stroke()
    ctx.strokeStyle = '#dc2626'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(219, 205)
    ctx.lineTo(295, 293)
    ctx.stroke()
    ctx.strokeStyle = '#f8fafc'
    ctx.lineWidth = 4
    for (const f of [0.24, 0.5, 0.76]) {
      const sx = 216 + (298 - 216) * f
      const sy = 202 + (296 - 202) * f
      ctx.beginPath()
      ctx.moveTo(sx - 10, sy + 8)
      ctx.lineTo(sx + 10, sy - 8)
      ctx.stroke()
    }
    ctx.restore()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  cachedMonkeyTorsoTex = tex
  return tex
}

// Suave, Charismatic Stylized Lion token with glossy crimson-auburn sweeping pompadour & flowing teardrop chest mane,
// warm terracotta-orange feline body, cream-toed paws, proud swagger & mighty roar!
function LionTokenModel({
  color,
  motionRef,
}: {
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  const bodyRef = useRef<THREE.Group>(null)
  const torsoRef = useRef<THREE.Group>(null)
  const headRef = useRef<THREE.Group>(null)
  const jawRef = useRef<THREE.Group>(null)
  const roarRingRef = useRef<THREE.Mesh>(null)
  const tailRef = useRef<THREE.Group>(null)
  const flLegRef = useRef<THREE.Group>(null)
  const frLegRef = useRef<THREE.Group>(null)
  const blLegRef = useRef<THREE.Group>(null)
  const brLegRef = useRef<THREE.Group>(null)

  const yawRef = useRef(0.32)
  const runPhaseRef = useRef(0)
  const tailPhaseRef = useRef(0)
  const tailGeo = useMemo(() => getLionTailGeometry(), [])
  const chestManeGeo = useMemo(() => getLionChestManeGeometry(), [])

  useFrame((state, delta) => {
    const body = bodyRef.current
    if (!body) return

    const m = motionRef?.current
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const seed = m?.slotSeed ?? 0
    const blend = m?.moveBlend ?? 0
    const isTurn = m?.isCurrentTurn ?? false
    const inJail = m?.inJail ?? false
    const bankrupt = m?.bankrupt ?? false

    if (bankrupt) {
      body.position.set(0, 0.06, 0)
      body.rotation.set(0.18, yawRef.current, Math.PI * 0.44)
      if (headRef.current) headRef.current.rotation.set(0.3, 0, 0)
      if (jawRef.current) jawRef.current.rotation.set(0, 0, 0)
      if (roarRingRef.current) roarRingRef.current.visible = false
      return
    }

    if (m && m.dist > 0.06) {
      const targetYaw = Math.atan2(m.dx, m.dz)
      yawRef.current = lerpAngle(yawRef.current, targetYaw, 1 - Math.exp(-14 * dt))
    } else {
      yawRef.current = lerpAngle(yawRef.current, 0.32, 1 - Math.exp(-4 * dt))
    }

    runPhaseRef.current += dt * (2.5 + blend * 10.5)
    tailPhaseRef.current += dt * (2.6 + blend * 7.5)
    const rp = runPhaseRef.current + seed
    const tp = tailPhaseRef.current + seed

    // Charismatic lion roar & proud hair-toss cycle during turn or periodically when idle
    const roarCycle = (t * 0.75 + seed) % 4.4
    const canRoar = !inJail && blend < 0.15 && (isTurn ? roarCycle < 1.35 : roarCycle < 0.95)
    const roar = canRoar ? Math.sin((roarCycle / (isTurn ? 1.35 : 0.95)) * Math.PI) : 0

    const idleBreath = Math.sin(t * (inJail ? 1.4 : 2.3) + seed) * (inJail ? 0.003 : 0.007)
    const boundWave = 0.5 - 0.5 * Math.cos(rp * 2)
    const runBounce = boundWave * 0.075 * blend
    const runPitch = Math.sin(rp) * 0.22 * blend
    const roarRear = -roar * 0.16

    body.position.set(0, idleBreath * (1 - blend) + runBounce + roar * 0.016, 0)
    body.rotation.set(0, yawRef.current, 0)

    if (torsoRef.current) {
      torsoRef.current.rotation.set(runPitch + roarRear, 0, Math.sin(rp * 0.5) * 0.04 * blend)
    }

    const flSwing = Math.sin(rp)
    const frSwing = Math.sin(rp + 0.55)
    const blSwing = Math.sin(rp + Math.PI)
    const brSwing = Math.sin(rp + Math.PI + 0.55)

    // Playful suave front-paw lift during idle pose or bounding big-cat stride when moving
    if (flLegRef.current) flLegRef.current.rotation.x = flSwing * 0.72 * blend - roar * 0.35
    if (frLegRef.current) frLegRef.current.rotation.x = frSwing * 0.72 * blend - roar * 0.12
    if (blLegRef.current) blLegRef.current.rotation.x = blSwing * 0.7 * blend + roar * 0.1
    if (brLegRef.current) brLegRef.current.rotation.x = brSwing * 0.7 * blend + roar * 0.1

    if (headRef.current) {
      const headPitch = inJail ? 0.28 : -roar * 0.22 + Math.cos(rp) * 0.1 * blend
      const headYaw = inJail ? 0 : Math.sin(t * 1.2 + seed) * (isTurn ? 0.22 : 0.1) * (1 - blend) * (1 - roar)
      const headTilt = inJail ? 0 : Math.sin(t * 1.5 + seed) * 0.06 * (1 - blend)
      headRef.current.rotation.set(headPitch, headYaw, headTilt)
    }

    if (jawRef.current) {
      jawRef.current.rotation.x = roar * 0.48 + Math.max(0, Math.sin(rp)) * 0.1 * blend
    }

    if (roarRingRef.current) {
      const showRing = roar > 0.2
      roarRingRef.current.visible = showRing
      if (showRing) {
        const p = (roarCycle * 1.6) % 1
        roarRingRef.current.position.set(0, -0.02, 0.13 + p * 0.14)
        roarRingRef.current.scale.setScalar(0.5 + p * 1.35)
        const mat = roarRingRef.current.material as THREE.MeshBasicMaterial
        mat.opacity = (1 - p) * 0.55 * roar
      }
    }

    if (tailRef.current) {
      const tailSwing = Math.sin(tp) * (0.22 + 0.26 * blend + 0.18 * roar)
      tailRef.current.rotation.set(0.18 * blend + 0.12 * roar, tailSwing * 0.65, tailSwing * 0.5)
    }
  })

  return (
    <group>
      {/* Savanna jungle-stone & gold pedestal */}
      <mesh position={[0, 0.022, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.222, 0.24, 0.044, 30]} />
        <meshStandardMaterial color="#3f2d1d" roughness={0.62} metalness={0.08} />
      </mesh>
      <mesh position={[0, 0.046, 0]} receiveShadow>
        <cylinderGeometry args={[0.204, 0.212, 0.011, 30]} />
        <meshStandardMaterial color="#d6a354" roughness={0.72} metalness={0.05} />
      </mesh>
      <mesh position={[0, 0.042, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.222, 0.016, 10, 34]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.28}
          roughness={0.24}
          metalness={0.4}
        />
      </mesh>

      <group ref={bodyRef}>
        <group ref={torsoRef}>
          {/* Warm terracotta-orange sleek athletic feline body */}
          <mesh position={[0, 0.242, -0.01]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <capsuleGeometry args={[0.062, 0.168, 12, 20]} />
            <meshStandardMaterial color="#df762c" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.25, 0.056]} scale={[0.98, 1.0, 0.92]} castShadow>
            <sphereGeometry args={[0.064, 18, 14]} />
            <meshStandardMaterial color="#df762c" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.244, -0.086]} scale={[0.94, 0.98, 1.04]} castShadow>
            <sphereGeometry args={[0.065, 16, 14]} />
            <meshStandardMaterial color="#df762c" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.205, 0.002]} scale={[0.72, 0.5, 1.3]}>
            <sphereGeometry args={[0.056, 14, 10]} />
            <meshStandardMaterial color="#f5dec0" roughness={0.54} />
          </mesh>

          {/* 4 Sleek terracotta lion legs with cute sculpted cream-toed paws */}
          {[
            { ref: flLegRef, pos: [0.048, 0.21, 0.084] as [number, number, number] },
            { ref: frLegRef, pos: [-0.048, 0.21, 0.084] as [number, number, number] },
            { ref: blLegRef, pos: [0.048, 0.21, -0.086] as [number, number, number] },
            { ref: brLegRef, pos: [-0.048, 0.21, -0.086] as [number, number, number] },
          ].map((leg, idx) => (
            <group key={idx} ref={leg.ref} position={leg.pos}>
              <mesh position={[0, -0.068, 0]} castShadow>
                <capsuleGeometry args={[0.02, 0.102, 8, 12]} />
                <meshStandardMaterial color="#df762c" roughness={0.5} />
              </mesh>
              <mesh position={[0, -0.136, 0.012]} scale={[1.15, 0.62, 1.25]} castShadow>
                <sphereGeometry args={[0.022, 12, 10]} />
                <meshStandardMaterial color="#df762c" roughness={0.5} />
              </mesh>
              {/* 3 cute sculpted cream paw toes */}
              {[-0.012, 0, 0.012].map((tx, tIdx) => (
                <mesh key={`toe-${tIdx}`} position={[tx, -0.141, 0.032]} scale={[0.9, 0.78, 1.1]}>
                  <sphereGeometry args={[0.0085, 8, 6]} />
                  <meshStandardMaterial color="#f5dec0" roughness={0.48} />
                </mesh>
              ))}
            </group>
          ))}

          {/* Seamless continuous curved lion tail + PLAYER-COLORED flame tuft (only tail changes color!) */}
          <group ref={tailRef} position={[0, 0.255, -0.136]}>
            <mesh geometry={tailGeo} castShadow>
              <meshStandardMaterial color="#df762c" roughness={0.5} />
            </mesh>
            <group position={[0, 0.052, -0.142]} rotation={[-0.78, 0, 0]}>
              <mesh castShadow>
                <sphereGeometry args={[0.019, 10, 8]} />
                <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.22} roughness={0.4} />
              </mesh>
              <mesh position={[0, 0.02, 0]} castShadow>
                <coneGeometry args={[0.018, 0.044, 10]} />
                <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.22} roughness={0.38} />
              </mesh>
            </group>
          </group>

          {/* Fierce Handsome Lion Head — orange face 100% clear in front, glossy auburn mane & crest behind! */}
          <group ref={headRef} position={[0, 0.352, 0.128]}>
            {/* Lush teardrop crimson-auburn mane draping cleanly over the chest without clipping */}
            <mesh
              geometry={chestManeGeo}
              position={[0, -0.016, -0.012]}
              rotation={[-0.2, 0, 0]}
              scale={[1.08, 1.02, 0.7]}
              castShadow
            >
              <meshPhysicalMaterial
                color="#a82814"
                roughness={0.36}
                metalness={0.04}
                clearcoat={0.28}
                clearcoatRoughness={0.32}
              />
            </mesh>

            {/* Sleek sculpted swept-back crimson-auburn pompadour hair crest hugging the top of the head */}
            <mesh position={[-0.008, 0.074, 0.002]} rotation={[0.18, 0.12, 0.28]} scale={[0.92, 1.15, 1.25]} castShadow>
              <sphereGeometry args={[0.04, 16, 14]} />
              <meshPhysicalMaterial color="#c43518" roughness={0.3} clearcoat={0.35} />
            </mesh>
            <mesh position={[-0.036, 0.058, 0.018]} rotation={[0.22, -0.2, 0.58]} scale={[0.78, 1.2, 0.85]} castShadow>
              <capsuleGeometry args={[0.022, 0.045, 10, 14]} />
              <meshPhysicalMaterial color="#b82f16" roughness={0.32} clearcoat={0.32} />
            </mesh>
            <mesh position={[0.034, 0.062, -0.006]} rotation={[0.16, 0.2, -0.45]} scale={[0.85, 1.05, 0.95]} castShadow>
              <capsuleGeometry args={[0.022, 0.038, 10, 14]} />
              <meshPhysicalMaterial color="#982210" roughness={0.34} clearcoat={0.28} />
            </mesh>

            {/* Clean warm terracotta-orange lion head positioned proudly IN FRONT of the mane! */}
            <mesh position={[0, 0.004, 0.018]} scale={[0.96, 0.96, 1.02]} castShadow>
              <sphereGeometry args={[0.064, 20, 16]} />
              <meshStandardMaterial color="#e88438" roughness={0.46} />
            </mesh>
            {/* Rounded orange lion ears peeking cleanly on top */}
            {[-1, 1].map((side) => (
              <group key={`ear-${side}`} position={[side * 0.052, 0.058, 0.004]}>
                <mesh castShadow>
                  <sphereGeometry args={[0.019, 12, 10]} />
                  <meshStandardMaterial color="#df762c" roughness={0.5} />
                </mesh>
                <mesh position={[0, 0, 0.01]} scale={[0.6, 0.6, 0.4]}>
                  <sphereGeometry args={[0.015, 10, 8]} />
                  <meshStandardMaterial color="#f5dec0" roughness={0.5} />
                </mesh>
              </group>
            ))}

            {/* FIERCE (SANGAR) glowing amber-gold lion eyes + sharply angled V-brows! */}
            {[-1, 1].map((side) => (
              <group key={`eye-${side}`} position={[side * 0.025, 0.018, 0.072]}>
                <mesh scale={[1.08, 0.92, 0.65]}>
                  <sphereGeometry args={[0.0145, 14, 12]} />
                  <meshStandardMaterial color="#fef08a" emissive="#f59e0b" emissiveIntensity={0.25} roughness={0.12} />
                </mesh>
                <mesh position={[0, -0.001, 0.0085]}>
                  <sphereGeometry args={[0.0078, 10, 8]} />
                  <meshStandardMaterial color="#0f172a" roughness={0.08} />
                </mesh>
                <mesh position={[side * 0.0028, 0.003, 0.014]}>
                  <sphereGeometry args={[0.0026, 6, 6]} />
                  <meshBasicMaterial color="#ffffff" />
                </mesh>
                {/* Fierce slanted upper eyelid + thick angry V-eyebrow */}
                <mesh position={[0, 0.009, 0.004]} rotation={[0, 0, side * 0.3]}>
                  <boxGeometry args={[0.028, 0.009, 0.01]} />
                  <meshStandardMaterial color="#d46b28" roughness={0.48} />
                </mesh>
                <mesh position={[0, 0.0165, 0.007]} rotation={[0, 0, side * 0.36]}>
                  <boxGeometry args={[0.03, 0.0068, 0.007]} />
                  <meshStandardMaterial color="#4a1608" roughness={0.5} />
                </mesh>
              </group>
            ))}

            {/* Sculpted noble lion snout bridge + cream muzzle pads + deep burgundy nose + fangs */}
            <mesh position={[0, 0.002, 0.074]} rotation={[0.2, 0, 0]} scale={[0.82, 0.72, 1.1]} castShadow>
              <sphereGeometry args={[0.025, 14, 12]} />
              <meshStandardMaterial color="#e88438" roughness={0.46} />
            </mesh>
            <mesh position={[0.021, -0.016, 0.086]} scale={[1.15, 0.76, 0.85]} castShadow>
              <sphereGeometry args={[0.022, 14, 10]} />
              <meshStandardMaterial color="#f5dec0" roughness={0.48} />
            </mesh>
            <mesh position={[-0.021, -0.016, 0.086]} scale={[1.15, 0.76, 0.85]} castShadow>
              <sphereGeometry args={[0.022, 14, 10]} />
              <meshStandardMaterial color="#f5dec0" roughness={0.48} />
            </mesh>
            <mesh position={[0, -0.001, 0.106]} rotation={[Math.PI, 0, 0]} scale={[1.3, 0.85, 0.75]}>
              <coneGeometry args={[0.015, 0.017, 3]} />
              <meshStandardMaterial color="#4a0f0f" roughness={0.3} />
            </mesh>
            {[-1, 1].map((side) => (
              <mesh key={`ufang-${side}`} position={[side * 0.016, -0.03, 0.094]} rotation={[Math.PI, 0, 0]}>
                <coneGeometry args={[0.0044, 0.013, 6]} />
                <meshStandardMaterial color="#ffffff" roughness={0.18} />
              </mesh>
            ))}

            {/* Clean sculpted lion lower jaw (tucked neatly under muzzle, no weird floating beard ball!) */}
            <group ref={jawRef} position={[0, -0.028, 0.062]}>
              <mesh position={[0, -0.012, 0.022]} scale={[1.05, 0.65, 0.95]} castShadow>
                <sphereGeometry args={[0.022, 14, 10]} />
                <meshStandardMaterial color="#f5dec0" roughness={0.48} />
              </mesh>
              <mesh position={[0, -0.003, 0.022]} scale={[0.92, 0.35, 0.82]}>
                <sphereGeometry args={[0.019, 10, 8]} />
                <meshStandardMaterial color="#7f1d1d" roughness={0.42} />
              </mesh>
            </group>

            <mesh ref={roarRingRef} position={[0, -0.02, 0.15]} visible={false}>
              <torusGeometry args={[0.055, 0.0065, 8, 24]} />
              <meshBasicMaterial color="#fde047" transparent opacity={0.45} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  )
}

// Reusable Sun Go Kong Magic Staff (Ruyi Jingu Bang / Tongkat Sakti)
function SunGoKongStaffMesh() {
  return (
    <group>
      {/* Glossy crimson-red enchanted shaft */}
      <mesh castShadow>
        <cylinderGeometry args={[0.0115, 0.0115, 0.34, 14]} />
        <meshStandardMaterial color="#b91c1c" roughness={0.26} metalness={0.28} />
      </mesh>
      {/* Center golden grip band */}
      <mesh>
        <cylinderGeometry args={[0.0132, 0.0132, 0.048, 14]} />
        <meshStandardMaterial
          color="#facc15"
          emissive="#f59e0b"
          emissiveIntensity={0.28}
          metalness={0.82}
          roughness={0.18}
        />
      </mesh>
      {/* Ornate gleaming golden end-caps + decorative rings + lotus tips on both ends */}
      {[-1, 1].map((dir) => (
        <group key={`staff-end-${dir}`} position={[0, dir * 0.195, 0]}>
          {/* Gold end sleeve */}
          <mesh castShadow>
            <cylinderGeometry args={[0.0145, 0.0145, 0.072, 14]} />
            <meshStandardMaterial
              color="#facc15"
              emissive="#f59e0b"
              emissiveIntensity={0.35}
              metalness={0.85}
              roughness={0.16}
            />
          </mesh>
          {/* Twin raised ornate gold rings */}
          <mesh position={[0, -dir * 0.032, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.0155, 0.0038, 8, 18]} />
            <meshStandardMaterial color="#fde047" emissive="#f59e0b" emissiveIntensity={0.45} metalness={0.88} roughness={0.14} />
          </mesh>
          <mesh position={[0, dir * 0.022, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.0165, 0.004, 8, 18]} />
            <meshStandardMaterial color="#fde047" emissive="#f59e0b" emissiveIntensity={0.45} metalness={0.88} roughness={0.14} />
          </mesh>
          {/* Rounded golden finial cap */}
          <mesh position={[0, dir * 0.038, 0]} scale={[1.05, 0.85, 1.05]}>
            <sphereGeometry args={[0.0155, 12, 10]} />
            <meshStandardMaterial color="#fef08a" emissive="#f59e0b" emissiveIntensity={0.48} metalness={0.88} roughness={0.14} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

// Fierce Battle-Scarred Monkey Warrior (Monyet Sangar + Tongkat Sakti Sun Go Kong!)
// Carries his glowing crimson-and-gold Ruyi Jingu Bang diagonally across his back,
// draws & twirls the magic staff like Sun Go Kong / beats his scarred chest when idle,
// and sprints on all fours like an authentic primate when moving across the Monopoly board!
function MonkeyTokenModel({
  color,
  motionRef,
}: {
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  const bodyRef = useRef<THREE.Group>(null)
  const torsoRef = useRef<THREE.Group>(null)
  const headRef = useRef<THREE.Group>(null)
  const jawRef = useRef<THREE.Group>(null)
  const leftArmRef = useRef<THREE.Group>(null)
  const rightArmRef = useRef<THREE.Group>(null)
  const leftElbowRef = useRef<THREE.Group>(null)
  const rightElbowRef = useRef<THREE.Group>(null)
  const leftLegRef = useRef<THREE.Group>(null)
  const rightLegRef = useRef<THREE.Group>(null)
  const tailRef = useRef<THREE.Group>(null)
  const backStaffRef = useRef<THREE.Group>(null)
  const handStaffRef = useRef<THREE.Group>(null)
  const handStaffSpinRef = useRef<THREE.Group>(null)
  const staffAuraRef = useRef<THREE.Mesh>(null)

  const yawRef = useRef(0.32)
  const runPhaseRef = useRef(0)
  const tailPhaseRef = useRef(0)
  const staffSpinRef = useRef(0)
  const tailGeo = useMemo(() => getMonkeyTailGeometry(), [])
  const torsoGeo = useMemo(() => getMonkeyTorsoGeometry(), [])
  const torsoTex = useMemo(() => getMonkeyTorsoTexture(), [])

  useFrame((state, delta) => {
    const body = bodyRef.current
    if (!body) return

    const m = motionRef?.current
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const seed = m?.slotSeed ?? 0
    const blend = m?.moveBlend ?? 0
    const isTurn = m?.isCurrentTurn ?? false
    const inJail = m?.inJail ?? false
    const bankrupt = m?.bankrupt ?? false

    if (bankrupt) {
      body.rotation.order = 'YXZ'
      body.position.set(0, 0.05, 0)
      body.rotation.set(0.24, yawRef.current, Math.PI * 0.44)
      if (headRef.current) headRef.current.rotation.set(0.3, 0, 0)
      if (jawRef.current) jawRef.current.rotation.set(0, 0, 0)
      if (backStaffRef.current) backStaffRef.current.visible = true
      if (handStaffRef.current) handStaffRef.current.visible = false
      return
    }

    if (m && m.dist > 0.06) {
      const targetYaw = Math.atan2(m.dx, m.dz)
      yawRef.current = lerpAngle(yawRef.current, targetYaw, 1 - Math.exp(-14 * dt))
    } else {
      yawRef.current = lerpAngle(yawRef.current, 0.32, 1 - Math.exp(-5 * dt))
    }

    runPhaseRef.current += dt * (3.0 + blend * 11.8)
    tailPhaseRef.current += dt * (3.2 + blend * 8.5)
    const rp = runPhaseRef.current + seed
    const tp = tailPhaseRef.current + seed

    // 7.6s fierce idle cycle (disabled in jail or while moving):
    // 0.0 - 1.7s: Fierce chest-beating rage snarl (staff strapped on back)
    // 1.7 - 2.6s: Pause / battle stance
    // 2.6 - 3.2s: Right arm reaches over shoulder to draw Tongkat Sakti
    // 3.2 - 5.9s: Sun Go Kong rapid staff-twirl showcase + glowing golden aura ring!
    // 5.9 - 6.6s: Reach back to stow Tongkat Sakti on back
    // 6.6 - 7.6s: Battle stance ready for next loop
    const idleAct = !inJail && blend < 0.12 ? 1 - THREE.MathUtils.smoothstep(blend, 0.0, 0.12) : 0
    const cycle = (t + seed * 1.7) % 7.6

    const rageWindow = cycle < 1.65 ? Math.sin((cycle / 1.65) * Math.PI) : 0
    const rage = rageWindow * idleAct
    const poundWave = Math.sin(t * 17 + seed)

    const reachDraw =
      (THREE.MathUtils.smoothstep(cycle, 2.55, 2.95) * (1 - THREE.MathUtils.smoothstep(cycle, 3.05, 3.35)) +
        THREE.MathUtils.smoothstep(cycle, 5.85, 6.15) * (1 - THREE.MathUtils.smoothstep(cycle, 6.25, 6.6))) *
      idleAct
    const staffTwirl =
      THREE.MathUtils.smoothstep(cycle, 3.1, 3.45) *
      (1 - THREE.MathUtils.smoothstep(cycle, 5.6, 5.95)) *
      idleAct

    const staffDrawn = idleAct > 0.35 && cycle > 3.0 && cycle < 6.18
    if (backStaffRef.current) backStaffRef.current.visible = !staffDrawn
    if (handStaffRef.current) handStaffRef.current.visible = staffDrawn

    staffSpinRef.current += dt * (1.2 + staffTwirl * 16.5)
    if (handStaffSpinRef.current) {
      handStaffSpinRef.current.rotation.x = staffSpinRef.current
    }
    if (staffAuraRef.current) {
      staffAuraRef.current.visible = staffDrawn && staffTwirl > 0.25
      const auraPulse = 0.92 + Math.sin(t * 18 + seed) * 0.12
      staffAuraRef.current.scale.setScalar(auraPulse * Math.max(0.01, staffTwirl))
    }

    const idleBreath = Math.sin(t * (inJail ? 1.5 : 2.6) + seed) * (inJail ? 0.003 : 0.007)
    const monkeyBound = (0.5 - 0.5 * Math.cos(rp * 2)) * 0.095 * blend
    const crouchDrop = -0.032 * blend
    const rageHop = rage * 0.018 + staffTwirl * 0.012

    body.rotation.order = 'YXZ'
    body.position.set(0, idleBreath * (1 - blend) + crouchDrop + monkeyBound + rageHop, 0)
    body.rotation.set(0, yawRef.current, Math.sin(rp) * 0.09 * blend)

    if (torsoRef.current) {
      const walkPitch = 0.72 * blend + Math.cos(rp) * 0.16 * blend
      const idlePitch = 0.1 * (1 - blend) - rage * 0.22 - staffTwirl * 0.08
      torsoRef.current.rotation.set(idlePitch + walkPitch, staffTwirl * 0.22, 0)
    }

    // Agile primate hind legs
    const legDrive = Math.sin(rp + Math.PI)
    if (leftLegRef.current) {
      leftLegRef.current.rotation.x = (-0.25 + legDrive * 0.78) * blend
    }
    if (rightLegRef.current) {
      rightLegRef.current.rotation.x = (-0.25 + Math.sin(rp + Math.PI + 0.55) * 0.78) * blend
    }

    // Articulated arms: chest-beating, Sun Go Kong staff-draw & spin, and 4-legged primate knuckle-run!
    const lPound = Math.max(0, poundWave)
    const rPound = Math.max(0, -poundWave)

    if (leftArmRef.current) {
      const idleX = -0.16
      const rageX = -0.78 - lPound * 0.28
      const runX = -1.05 + Math.sin(rp) * 0.72
      let ax = THREE.MathUtils.lerp(THREE.MathUtils.lerp(idleX, rageX, rage), runX, blend)
      ax = THREE.MathUtils.lerp(ax, -0.42, staffTwirl)

      const idleZ = 0.2
      const rageZ = 0.52 - lPound * 0.22
      const runZ = 0.12
      let az = THREE.MathUtils.lerp(THREE.MathUtils.lerp(idleZ, rageZ, rage), runZ, blend)
      az = THREE.MathUtils.lerp(az, 0.48, staffTwirl)

      leftArmRef.current.rotation.set(ax, THREE.MathUtils.lerp(0, 0.35 * rage, 1 - blend), az)
    }
    if (leftElbowRef.current) {
      const rageBendX = -1.45 - lPound * 0.35
      const rageBendZ = -0.85 - lPound * 0.35
      const runBendX = -0.22 * blend
      let ex = THREE.MathUtils.lerp(THREE.MathUtils.lerp(-0.18, rageBendX, rage), runBendX, blend)
      ex = THREE.MathUtils.lerp(ex, -0.65, staffTwirl)
      leftElbowRef.current.rotation.set(
        ex,
        0,
        THREE.MathUtils.lerp(THREE.MathUtils.lerp(-0.08, rageBendZ, rage), 0, Math.max(blend, staffTwirl)),
      )
    }

    if (rightArmRef.current) {
      const idleX = -0.16
      const rageX = -0.78 - rPound * 0.28
      const runX = -1.05 + Math.sin(rp + 0.6) * 0.72
      let ax = THREE.MathUtils.lerp(THREE.MathUtils.lerp(idleX, rageX, rage), runX, blend)
      ax = THREE.MathUtils.lerp(ax, -2.55, reachDraw)
      ax = THREE.MathUtils.lerp(ax, -1.18 + Math.sin(t * 7 + seed) * 0.1, staffTwirl)

      const idleZ = -0.2
      const rageZ = -0.52 + rPound * 0.22
      const runZ = -0.12
      let az = THREE.MathUtils.lerp(THREE.MathUtils.lerp(idleZ, rageZ, rage), runZ, blend)
      az = THREE.MathUtils.lerp(az, -0.35, reachDraw)
      az = THREE.MathUtils.lerp(az, -0.45, staffTwirl)

      rightArmRef.current.rotation.set(ax, THREE.MathUtils.lerp(0, -0.35 * rage, 1 - blend), az)
    }
    if (rightElbowRef.current) {
      const rageBendX = -1.45 - rPound * 0.35
      const rageBendZ = 0.85 + rPound * 0.35
      const runBendX = -0.22 * blend
      let ex = THREE.MathUtils.lerp(THREE.MathUtils.lerp(-0.18, rageBendX, rage), runBendX, blend)
      ex = THREE.MathUtils.lerp(ex, -0.85, reachDraw)
      ex = THREE.MathUtils.lerp(ex, -0.35, staffTwirl)
      rightElbowRef.current.rotation.set(
        ex,
        0,
        THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.08, rageBendZ, rage), 0, Math.max(blend, reachDraw, staffTwirl)),
      )
    }

    if (headRef.current) {
      const headPitch = inJail ? 0.26 : -0.58 * blend - rage * 0.12 - staffTwirl * 0.08
      const headYaw = inJail
        ? 0
        : Math.sin(t * (rage > 0.2 ? 6.0 : 1.8) + seed) *
          (rage > 0.2 ? 0.2 : staffTwirl > 0.2 ? 0.16 : isTurn ? 0.18 : 0.09) *
          (1 - blend)
      headRef.current.rotation.set(headPitch, headYaw, 0)
    }

    if (jawRef.current) {
      jawRef.current.rotation.x =
        0.04 + rage * 0.42 + staffTwirl * 0.18 + Math.abs(Math.sin(rp)) * 0.18 * blend
    }

    if (tailRef.current) {
      const tailWhip = Math.sin(tp) * (0.24 + 0.35 * blend + 0.22 * rage + 0.3 * staffTwirl)
      tailRef.current.rotation.set(-0.22 * blend + 0.14 * rage, tailWhip * 0.55, tailWhip * 0.65)
    }
  })

  return (
    <group>
      {/* Clean compact dark-slate warrior pedestal (never blocks other players on the board!) */}
      <mesh position={[0, 0.022, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.214, 0.232, 0.044, 30]} />
        <meshStandardMaterial color="#292524" roughness={0.72} metalness={0.12} />
      </mesh>
      <mesh position={[0, 0.046, 0]} receiveShadow>
        <cylinderGeometry args={[0.196, 0.204, 0.011, 30]} />
        <meshStandardMaterial color="#57534e" roughness={0.8} metalness={0.06} />
      </mesh>
      <mesh position={[0, 0.042, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.214, 0.015, 10, 34]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.3}
          roughness={0.24}
          metalness={0.4}
        />
      </mesh>

      <group ref={bodyRef}>
        {/* Sleek tapered athletic monkey warrior legs (zero stacked spheres!) */}
        {[
          { ref: leftLegRef, x: 0.044 },
          { ref: rightLegRef, x: -0.044 },
        ].map((leg, idx) => (
          <group key={idx} ref={leg.ref} position={[leg.x, 0.212, 0]}>
            {/* Tapered thigh -> lean calf */}
            <mesh position={[0, -0.064, 0]} castShadow>
              <cylinderGeometry args={[0.028, 0.019, 0.132, 12]} />
              <meshStandardMaterial color="#4a2e19" roughness={0.65} />
            </mesh>
            {/* Golden Sun Wukong ankle wrap */}
            <mesh position={[0, -0.116, 0]}>
              <cylinderGeometry args={[0.021, 0.021, 0.018, 12]} />
              <meshStandardMaterial color="#facc15" metalness={0.75} roughness={0.22} />
            </mesh>
            {/* Sculpted rounded primate foot with toes (not boxy!) */}
            <group position={[0, -0.135, 0.014]}>
              <mesh rotation={[Math.PI / 2, 0, 0]} scale={[1.05, 1.0, 0.56]} castShadow>
                <capsuleGeometry args={[0.02, 0.024, 6, 10]} />
                <meshStandardMaterial color="#b38458" roughness={0.56} />
              </mesh>
              {[-0.012, 0, 0.012].map((tx, tIdx) => (
                <mesh key={`mtoe-${tIdx}`} position={[tx, -0.004, 0.024]} scale={[0.9, 0.72, 1.15]}>
                  <sphereGeometry args={[0.0068, 8, 6]} />
                  <meshStandardMaterial color="#c49363" roughness={0.56} />
                </mesh>
              ))}
            </group>
          </group>
        ))}

        {/* Single Seamless Sculpted V-Tapered Warrior Torso (LatheGeometry + Painted Muscles/Scar!) */}
        <group ref={torsoRef} position={[0, 0.192, 0]}>
          <mesh geometry={torsoGeo} scale={[1.08, 1.0, 0.82]} castShadow>
            <meshStandardMaterial map={torsoTex} roughness={0.62} />
          </mesh>

          {/* Sun Go Kong Crimson & Gold Warrior Belt + Front Loincloth Tabard! */}
          <mesh position={[0, 0.052, 0]} scale={[1.1, 1.0, 0.86]} castShadow>
            <cylinderGeometry args={[0.058, 0.06, 0.024, 18]} />
            <meshStandardMaterial color="#991b1b" roughness={0.42} />
          </mesh>
          {/* Gleaming gold belt buckle plaque */}
          <mesh position={[0, 0.052, 0.052]} castShadow>
            <boxGeometry args={[0.036, 0.028, 0.012]} />
            <meshStandardMaterial
              color="#facc15"
              emissive="#f59e0b"
              emissiveIntensity={0.25}
              metalness={0.82}
              roughness={0.18}
            />
          </mesh>
          {/* Sleek crimson-and-gold front warrior tabard draping cleanly over pelvis */}
          <mesh position={[0, 0.012, 0.054]} rotation={[-0.08, 0, 0]} castShadow>
            <boxGeometry args={[0.048, 0.068, 0.008]} />
            <meshStandardMaterial color="#b91c1c" roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.012, 0.056]} rotation={[-0.08, 0, 0]}>
            <boxGeometry args={[0.054, 0.01, 0.008]} />
            <meshStandardMaterial color="#facc15" metalness={0.8} roughness={0.2} />
          </mesh>

          {/* Sun Go Kong's Magic Staff (Ruyi Jingu Bang / Tongkat Sakti) strapped diagonally across his back! */}
          <group ref={backStaffRef} position={[0, 0.128, -0.076]} rotation={[0.08, 0, -0.58]}>
            <SunGoKongStaffMesh />
          </group>
          {/* Sleek diagonal leather back-strap */}
          <mesh position={[0, 0.12, 0.0]} rotation={[0, 0, -0.58]} scale={[1.08, 1.04, 0.86]}>
            <torusGeometry args={[0.082, 0.006, 6, 22]} />
            <meshStandardMaterial color="#3b1d0c" roughness={0.7} />
          </mesh>

          {/* Seamless continuous curled prehensile monkey tail anchored inside lower back! */}
          <group ref={tailRef} position={[0, 0.032, -0.052]}>
            <mesh geometry={tailGeo} castShadow>
              <meshStandardMaterial color="#4a2e19" roughness={0.64} />
            </mesh>
          </group>

          {/* Left Sleek Tapered Warrior Arm + Sharp Golden Sun Wukong Pauldron + Bracer! */}
          <group ref={leftArmRef} position={[0.084, 0.16, 0.004]} rotation={[-0.16, 0, 0.2]}>
            {/* Sharp stylized golden-trimmed shoulder pauldron (replaces round shoulder ball!) */}
            <mesh position={[0.008, 0.012, 0]} rotation={[0, 0, -0.32]} scale={[1.1, 0.55, 1.05]} castShadow>
              <cylinderGeometry args={[0.022, 0.034, 0.034, 8]} />
              <meshStandardMaterial
                color="#facc15"
                emissive="#f59e0b"
                emissiveIntensity={0.2}
                metalness={0.82}
                roughness={0.2}
              />
            </mesh>
            {/* Sleek tapered upper arm */}
            <mesh position={[0, -0.046, 0]} castShadow>
              <cylinderGeometry args={[0.024, 0.02, 0.092, 12]} />
              <meshStandardMaterial color="#4a2e19" roughness={0.65} />
            </mesh>
            {/* Player-colored warrior bicep wrap */}
            <mesh position={[0, -0.044, 0]}>
              <cylinderGeometry args={[0.025, 0.0235, 0.022, 12]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.22} roughness={0.4} />
            </mesh>
            {/* Articulated elbow -> tapered forearm + golden wrist bracer + fist */}
            <group ref={leftElbowRef} position={[0, -0.092, 0]}>
              <mesh position={[0, -0.044, 0]} castShadow>
                <cylinderGeometry args={[0.02, 0.0165, 0.09, 12]} />
                <meshStandardMaterial color="#4a2e19" roughness={0.65} />
              </mesh>
              {/* Golden Sun Wukong wrist bracer */}
              <mesh position={[0, -0.068, 0]} castShadow>
                <cylinderGeometry args={[0.02, 0.0185, 0.026, 10]} />
                <meshStandardMaterial color="#facc15" metalness={0.8} roughness={0.2} />
              </mesh>
              <mesh position={[0, -0.094, 0.005]} castShadow>
                <sphereGeometry args={[0.023, 10, 10]} />
                <meshStandardMaterial color="#b38458" roughness={0.58} />
              </mesh>
            </group>
          </group>

          {/* Right Sleek Tapered Warrior Arm + Sharp Golden Pauldron + Spinning Magic Staff! */}
          <group ref={rightArmRef} position={[-0.084, 0.16, 0.004]} rotation={[-0.16, 0, -0.2]}>
            {/* Sharp stylized golden-trimmed shoulder pauldron */}
            <mesh position={[-0.008, 0.012, 0]} rotation={[0, 0, 0.32]} scale={[1.1, 0.55, 1.05]} castShadow>
              <cylinderGeometry args={[0.022, 0.034, 0.034, 8]} />
              <meshStandardMaterial
                color="#facc15"
                emissive="#f59e0b"
                emissiveIntensity={0.2}
                metalness={0.82}
                roughness={0.2}
              />
            </mesh>
            {/* Sleek tapered upper arm */}
            <mesh position={[0, -0.046, 0]} castShadow>
              <cylinderGeometry args={[0.024, 0.02, 0.092, 12]} />
              <meshStandardMaterial color="#4a2e19" roughness={0.65} />
            </mesh>
            <group ref={rightElbowRef} position={[0, -0.092, 0]}>
              <mesh position={[0, -0.044, 0]} castShadow>
                <cylinderGeometry args={[0.02, 0.0165, 0.09, 12]} />
                <meshStandardMaterial color="#4a2e19" roughness={0.65} />
              </mesh>
              {/* Golden Sun Wukong wrist bracer */}
              <mesh position={[0, -0.068, 0]} castShadow>
                <cylinderGeometry args={[0.02, 0.0185, 0.026, 10]} />
                <meshStandardMaterial color="#facc15" metalness={0.8} roughness={0.2} />
              </mesh>
              <mesh position={[0, -0.094, 0.005]} castShadow>
                <sphereGeometry args={[0.023, 10, 10]} />
                <meshStandardMaterial color="#b38458" roughness={0.58} />
              </mesh>
              {/* Spinning Sun Go Kong Magic Staff + golden spin aura ring when drawn in hand! */}
              <group ref={handStaffRef} position={[-0.018, -0.096, 0.015]} visible={false}>
                <group ref={handStaffSpinRef}>
                  <SunGoKongStaffMesh />
                </group>
                <mesh ref={staffAuraRef} rotation={[0, Math.PI / 2, 0]} visible={false}>
                  <torusGeometry args={[0.205, 0.009, 8, 30]} />
                  <meshBasicMaterial color="#fde047" transparent opacity={0.42} />
                </mesh>
              </group>
            </group>
          </group>

          {/* Fierce Battle-Scarred Monkey Head nestled cleanly on his sculpted V-tapered neck! */}
          <group ref={headRef} position={[0, 0.244, 0.018]}>
            <mesh scale={[1.04, 1.0, 1.02]} castShadow>
              <sphereGeometry args={[0.076, 18, 16]} />
              <meshStandardMaterial color="#54341d" roughness={0.64} />
            </mesh>

            {/* Wide monkey ears (right ear has a battle-scar notch!) */}
            {[-1, 1].map((side) => (
              <group key={`mear-${side}`} position={[side * 0.082, 0.004, -0.004]}>
                <mesh scale={[0.52, 1.0, 0.72]} castShadow>
                  <sphereGeometry args={[0.032, 12, 10]} />
                  <meshStandardMaterial color="#54341d" roughness={0.64} />
                </mesh>
                <mesh position={[0, 0, 0.01]} scale={[0.42, 0.76, 0.4]}>
                  <sphereGeometry args={[0.026, 10, 8]} />
                  <meshStandardMaterial color="#c89b6e" roughness={0.56} />
                </mesh>
                {side === -1 && (
                  <>
                    <mesh position={[-0.008, 0.014, 0.012]} rotation={[0, 0, 0.55]}>
                      <boxGeometry args={[0.016, 0.005, 0.012]} />
                      <meshStandardMaterial color="#991b1b" roughness={0.5} />
                    </mesh>
                    {/* Single gleaming golden warrior hoop earring */}
                    <mesh position={[-0.006, -0.03, 0.006]} rotation={[0, Math.PI / 2, 0]} castShadow>
                      <torusGeometry args={[0.011, 0.0028, 8, 18]} />
                      <meshStandardMaterial
                        color="#facc15"
                        emissive="#f59e0b"
                        emissiveIntensity={0.32}
                        metalness={0.88}
                        roughness={0.14}
                      />
                    </mesh>
                  </>
                )}
              </group>
            ))}

            {/* Torn player-colored warrior headband + streaming bandana tails */}
            <mesh position={[0, 0.044, -0.002]} rotation={[Math.PI / 2 - 0.16, 0, 0]} scale={[1.05, 1.04, 1]}>
              <torusGeometry args={[0.071, 0.013, 8, 24]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.22} roughness={0.4} />
            </mesh>
            <mesh position={[0.018, 0.036, -0.088]} rotation={[-0.55, 0.25, 0.15]}>
              <coneGeometry args={[0.016, 0.068, 4]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.2} roughness={0.42} />
            </mesh>
            <mesh position={[-0.016, 0.028, -0.086]} rotation={[-0.78, -0.25, -0.18]}>
              <coneGeometry args={[0.014, 0.056, 4]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.2} roughness={0.42} />
            </mesh>

            {/* Tan upper face mask */}
            <mesh position={[0, 0.005, 0.054]} scale={[1.18, 0.82, 0.55]}>
              <sphereGeometry args={[0.048, 14, 12]} />
              <meshStandardMaterial color="#c89b6e" roughness={0.56} />
            </mesh>

            {/* Left eye (+X): SCARRED / BLINDED milky-pale eye with 3 deep crimson claw slashes! */}
            <group position={[0.026, 0.012, 0.068]}>
              <mesh scale={[1.0, 0.85, 0.65]}>
                <sphereGeometry args={[0.015, 12, 10]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.25} />
              </mesh>
              <mesh position={[0, 0, 0.0085]}>
                <sphereGeometry args={[0.007, 10, 8]} />
                <meshStandardMaterial color="#94a3b8" roughness={0.3} />
              </mesh>
              {[-0.007, 0, 0.007].map((sOff, cIdx) => (
                <mesh
                  key={`eyescar-${cIdx}`}
                  position={[sOff, -0.004, 0.011]}
                  rotation={[0, 0, -0.35]}
                >
                  <capsuleGeometry args={[0.0024, 0.046 - Math.abs(cIdx - 1) * 0.01, 4, 6]} />
                  <meshStandardMaterial color="#b91c1c" emissive="#7f1d1d" emissiveIntensity={0.25} roughness={0.42} />
                </mesh>
              ))}
            </group>

            {/* Right eye (-X): FIERCE GLOWING AMBER-RED PREDATOR EYE! */}
            <group position={[-0.026, 0.012, 0.068]}>
              <mesh scale={[1.0, 0.88, 0.65]}>
                <sphereGeometry args={[0.015, 12, 10]} />
                <meshStandardMaterial color="#fef3c7" roughness={0.14} />
              </mesh>
              <mesh position={[0, 0, 0.0075]}>
                <sphereGeometry args={[0.0098, 10, 8]} />
                <meshStandardMaterial
                  color="#f59e0b"
                  emissive="#ef4444"
                  emissiveIntensity={0.55}
                  roughness={0.12}
                />
              </mesh>
              <mesh position={[0, 0, 0.0135]}>
                <sphereGeometry args={[0.0048, 8, 8]} />
                <meshStandardMaterial color="#0f172a" roughness={0.08} />
              </mesh>
              <mesh position={[-0.0025, 0.003, 0.0168]}>
                <sphereGeometry args={[0.0022, 6, 6]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
            </group>

            {/* Heavy angry V-shaped furrowed brow ridge */}
            {[-1, 1].map((side) => (
              <mesh
                key={`mbrow-${side}`}
                position={[side * 0.026, 0.027, 0.072]}
                rotation={[0, 0, side * 0.36]}
                castShadow
              >
                <boxGeometry args={[0.036, 0.012, 0.018]} />
                <meshStandardMaterial color="#3b2110" roughness={0.65} />
              </mesh>
            ))}

            {/* Cross-shaped battle scar (X) on right cheek + nose bandage strip */}
            <group position={[-0.044, -0.016, 0.062]} rotation={[0, -0.45, 0]}>
              <mesh rotation={[0, 0, 0.72]}>
                <capsuleGeometry args={[0.0026, 0.022, 4, 6]} />
                <meshStandardMaterial color="#991b1b" roughness={0.45} />
              </mesh>
              <mesh rotation={[0, 0, -0.72]}>
                <capsuleGeometry args={[0.0026, 0.022, 4, 6]} />
                <meshStandardMaterial color="#991b1b" roughness={0.45} />
              </mesh>
            </group>
            <mesh position={[0, -0.004, 0.084]} rotation={[0, 0, 0.22]}>
              <boxGeometry args={[0.026, 0.0085, 0.004]} />
              <meshStandardMaterial color="#f5e6d3" roughness={0.62} />
            </mesh>

            {/* Sculpted expressive monkey upper muzzle, sleek nostrils, inner mouth cavity & neat upper teeth */}
            <mesh position={[0, -0.017, 0.062]} scale={[1.22, 0.56, 0.88]} castShadow>
              <sphereGeometry args={[0.04, 18, 14]} />
              <meshStandardMaterial color="#c89b6e" roughness={0.54} />
            </mesh>
            {/* Subtle upper lip ridge & dark mouth roof cavity */}
            <mesh position={[0, -0.027, 0.072]} scale={[1.12, 0.28, 0.78]}>
              <sphereGeometry args={[0.035, 14, 10]} />
              <meshStandardMaterial color="#b98b5e" roughness={0.56} />
            </mesh>
            <mesh position={[0, -0.031, 0.066]} scale={[0.96, 0.34, 0.72]}>
              <sphereGeometry args={[0.032, 12, 10]} />
              <meshStandardMaterial color="#450a0a" roughness={0.48} />
            </mesh>
            {/* Sleek angled monkey nostrils */}
            {[-1, 1].map((side) => (
              <mesh
                key={`mnos-${side}`}
                position={[side * 0.011, -0.01, 0.095]}
                rotation={[0, side * 0.28, side * -0.22]}
                scale={[1.15, 0.6, 0.65]}
              >
                <sphereGeometry args={[0.0045, 8, 8]} />
                <meshStandardMaterial color="#3b2110" roughness={0.5} />
              </mesh>
            ))}
            {/* Neat curved upper teeth row + tucked sharp canines */}
            <mesh position={[0, -0.031, 0.088]} scale={[1.05, 0.34, 0.42]}>
              <cylinderGeometry args={[0.024, 0.022, 0.018, 12, 1, false, -Math.PI * 0.42, Math.PI * 0.84]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.22} />
            </mesh>
            {[-1, 1].map((side) => (
              <mesh key={`mufang-${side}`} position={[side * 0.019, -0.035, 0.089]} rotation={[Math.PI, 0, side * -0.1]}>
                <coneGeometry args={[0.0042, 0.012, 6]} />
                <meshStandardMaterial color="#ffffff" roughness={0.18} />
              </mesh>
            ))}

            {/* Clean articulated lower jaw with tongue, lower teeth & sculpted chin (closes flush!) */}
            <group ref={jawRef} position={[0, -0.031, 0.048]}>
              {/* Sculpted lower jaw & chin */}
              <mesh position={[0, -0.014, 0.026]} scale={[1.12, 0.52, 0.88]} castShadow>
                <sphereGeometry args={[0.033, 16, 12]} />
                <meshStandardMaterial color="#c89b6e" roughness={0.54} />
              </mesh>
              {/* Dark inner lower mouth + pink tongue */}
              <mesh position={[0, -0.004, 0.024]} scale={[0.92, 0.28, 0.76]}>
                <sphereGeometry args={[0.028, 12, 8]} />
                <meshStandardMaterial color="#450a0a" roughness={0.48} />
              </mesh>
              <mesh position={[0, -0.005, 0.031]} scale={[0.76, 0.24, 0.86]}>
                <sphereGeometry args={[0.02, 10, 8]} />
                <meshStandardMaterial color="#e11d48" roughness={0.38} />
              </mesh>
              {/* Neat lower teeth + tucked lower canines */}
              <mesh position={[0, -0.002, 0.038]} scale={[0.98, 0.28, 0.38]}>
                <cylinderGeometry args={[0.021, 0.022, 0.016, 12, 1, false, -Math.PI * 0.4, Math.PI * 0.8]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.22} />
              </mesh>
              {[-1, 1].map((side) => (
                <mesh key={`mlfang-${side}`} position={[side * 0.016, 0.003, 0.041]} rotation={[0, 0, side * 0.1]}>
                  <coneGeometry args={[0.0038, 0.011, 6]} />
                  <meshStandardMaterial color="#ffffff" roughness={0.18} />
                </mesh>
              ))}
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}

const SUPRA_EXHAUST_WISPS = [0, 1, 2, 3, 4]

let cachedSupraFrontGeo: THREE.ExtrudeGeometry | null = null
function getSupraFrontFairingGeometry(): THREE.ExtrudeGeometry {
  if (cachedSupraFrontGeo) return cachedSupraFrontGeo
  // Razor-slim, vertex-sculpted aerodynamic Honda Supra X 125 front shield & underbone fairing!
  const shape = new THREE.Shape()
  shape.moveTo(0.122, 0.348)
  shape.quadraticCurveTo(0.168, 0.285, 0.146, 0.205)
  shape.quadraticCurveTo(0.132, 0.168, 0.088, 0.16)
  shape.lineTo(0.012, 0.165)
  shape.lineTo(0.012, 0.194)
  shape.quadraticCurveTo(0.068, 0.218, 0.088, 0.288)
  shape.lineTo(0.098, 0.348)
  shape.closePath()

  const depth = 0.036
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.011,
    bevelSize: 0.008,
    bevelSegments: 7,
    curveSegments: 18,
  })
  geo.translate(0, 0, -depth / 2)
  geo.rotateY(-Math.PI / 2)

  // Sculpt true 3D aerodynamic V-taper: narrow sporty nose in front (+Z), sleek slim leg-shield flare, tapered lower belly!
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const frontTaper = THREE.MathUtils.clamp((z - 0.065) / 0.11, 0, 1)
    const lowTaper = THREE.MathUtils.clamp((0.25 - y) / 0.1, 0, 1)
    const topTaper = THREE.MathUtils.clamp((y - 0.3) / 0.06, 0, 1)
    const widthScale = (1.16 - 0.56 * frontTaper) * (1.0 - 0.34 * lowTaper) * (1.0 - 0.22 * topTaper)
    x *= widthScale
    pos.setX(i, x)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
  cachedSupraFrontGeo = geo
  return geo
}

let cachedSupraRearGeo: THREE.ExtrudeGeometry | null = null
function getSupraRearFairingGeometry(): THREE.ExtrudeGeometry {
  if (cachedSupraRearGeo) return cachedSupraRearGeo
  // Razor-slim, sharply tapered sporty Honda Supra X 125 rear tail fairing!
  const shape = new THREE.Shape()
  shape.moveTo(0.015, 0.2)
  shape.lineTo(0.005, 0.258)
  shape.lineTo(-0.184, 0.282)
  shape.quadraticCurveTo(-0.208, 0.274, -0.198, 0.244)
  shape.quadraticCurveTo(-0.115, 0.21, 0.015, 0.2)
  shape.closePath()

  const depth = 0.038
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.011,
    bevelSize: 0.008,
    bevelSegments: 7,
    curveSegments: 16,
  })
  geo.translate(0, 0, -depth / 2)
  geo.rotateY(-Math.PI / 2)

  // Sculpt true 3D aerodynamic tail taper: sleek under the seat, narrowing to a sharp sporty tail at -Z!
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const tailTaper = THREE.MathUtils.clamp((-0.015 - z) / 0.2, 0, 1)
    const bellyTaper = THREE.MathUtils.clamp((0.24 - y) / 0.055, 0, 1)
    x *= (1.12 - 0.64 * tailTaper) * (1.0 - 0.25 * bellyTaper)
    pos.setX(i, x)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
  cachedSupraRearGeo = geo
  return geo
}

const cachedSupraRiderLegGeos: Partial<Record<-1 | 1, THREE.TubeGeometry>> = {}
function getSupraRiderLegGeometry(side: -1 | 1): THREE.TubeGeometry {
  const existing = cachedSupraRiderLegGeos[side]
  if (existing) return existing
  // One continuous, seamless bent denim jeans leg from hip -> smooth knee bend -> ankle (ZERO round joints or caps!)
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.012, 0),
    new THREE.Vector3(side * 0.008, -0.01, 0.036),
    new THREE.Vector3(side * 0.015, -0.038, 0.062),
    new THREE.Vector3(side * 0.017, -0.092, 0.065),
    new THREE.Vector3(side * 0.017, -0.142, 0.072),
  ])
  const geo = new THREE.TubeGeometry(curve, 22, 0.017, 12, false)
  cachedSupraRiderLegGeos[side] = geo
  return geo
}

// Iconic "Supra Geter" sleek underbone motorbike with smooth CAD-sculpted glossy fairing,
// authentic high-frequency Supra body rattle ("geter!"), kribo rider holding an alcohol bottle with tipsy drunk animation,
// spinning 17-inch wheels, exhaust smoke & mini-wheelie! Only the motorbike body panels change with player color.
function SupraGeterTokenModel({
  color,
  motionRef,
}: {
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  const bikeRootRef = useRef<THREE.Group>(null)
  const chassisRef = useRef<THREE.Group>(null)
  const frontWheelRef = useRef<THREE.Group>(null)
  const rearWheelRef = useRef<THREE.Group>(null)
  const riderRef = useRef<THREE.Group>(null)
  const riderHeadRef = useRef<THREE.Group>(null)
  const rightArmRef = useRef<THREE.Group>(null)
  const hairFlowRef = useRef<THREE.Group>(null)
  const dizzyOrbitRef = useRef<THREE.Group>(null)
  const exhaustSpriteRefs = useRef<(THREE.Sprite | null)[]>([])
  const exhaustMatRefs = useRef<(THREE.SpriteMaterial | null)[]>([])

  const yawRef = useRef(0.35)
  const wheelSpinRef = useRef(0)
  const smokePhaseRef = useRef(0)
  const swervePhaseRef = useRef(0)
  const wasMovingRef = useRef(false)
  const launchWheelieRef = useRef(0)

  const smokeTexture = useMemo(() => getSmokeTexture(), [])
  const supraFrontGeo = useMemo(() => getSupraFrontFairingGeometry(), [])
  const supraRearGeo = useMemo(() => getSupraRearFairingGeometry(), [])
  const riderLeftLegGeo = useMemo(() => getSupraRiderLegGeometry(1), [])
  const riderRightLegGeo = useMemo(() => getSupraRiderLegGeometry(-1), [])

  useFrame((state, delta) => {
    const bikeRoot = bikeRootRef.current
    const chassis = chassisRef.current
    if (!bikeRoot || !chassis) return

    const m = motionRef?.current
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const seed = m?.slotSeed ?? 0
    const blend = m?.moveBlend ?? 0
    const isTurn = m?.isCurrentTurn ?? false
    const inJail = m?.inJail ?? false
    const bankrupt = m?.bankrupt ?? false

    if (bankrupt) {
      bikeRoot.position.set(0, 0.04, 0)
      bikeRoot.rotation.set(0.12, yawRef.current, Math.PI * 0.44)
      chassis.position.set(0, 0, 0)
      chassis.rotation.set(0, 0, 0)
      for (const sp of exhaustSpriteRefs.current) {
        if (sp) sp.visible = false
      }
      return
    }

    let yawDiff = 0
    if (m && m.dist > 0.06) {
      const targetYaw = Math.atan2(m.dx, m.dz)
      const alpha = 1 - Math.exp(-14 * dt)
      yawDiff = shortestAngleDiff(yawRef.current, targetYaw) * alpha
      yawRef.current += yawDiff
    } else {
      yawRef.current = lerpAngle(yawRef.current, 0.35, 1 - Math.exp(-4 * dt))
    }

    // Playful mini-wheelie on launch when starting to ride!
    const isMovingNow = Boolean(m?.isMoving)
    if (isMovingNow && !wasMovingRef.current) {
      launchWheelieRef.current = 1
    }
    wasMovingRef.current = isMovingNow
    if (launchWheelRefValid(launchWheelieRef.current)) {
      launchWheelieRef.current = Math.max(0, launchWheelieRef.current - dt * 2.4)
    }

    // Iconic Supra Geter rev/bleyer + mini-wheelie on turn while idle
    const revCycle = (t * 0.85 + seed) % 3.8
    const bleyer =
      isTurn && !inJail && blend < 0.15 && revCycle < 1.15
        ? Math.sin((revCycle / 1.15) * Math.PI)
        : 0

    // Drunk / tipsy drinking cycle ("animasi mabok"):
    // Periodically raises bottle to mouth & tilts head back to gulp, then sways woozily!
    const drinkCycle = (t + seed * 1.3) % 5.6
    const drinkSip =
      !inJail && blend < 0.15 && drinkCycle > 1.2 && drinkCycle < 3.1
        ? Math.sin(((drinkCycle - 1.2) / 1.9) * Math.PI)
        : 0
    const gulpBob = Math.sin(t * 14 + seed) * 0.06 * drinkSip
    const drunkSway = inJail ? 0 : Math.sin(t * 2.1 + seed) * (0.14 + blend * 0.24)
    const drunkHiccup = inJail ? 0 : Math.pow(Math.max(0, Math.sin(t * 1.45 + seed * 2)), 14) * 0.024

    // Integrated drunk zig-zag swerve phase when riding across the Monopoly board!
    swervePhaseRef.current += dt * (2.2 + blend * 5.4)
    const swp = swervePhaseRef.current + seed * 1.7
    const lateralSwerve = Math.sin(swp) * 0.24 * blend // physical left-right zig-zag across the lane!
    const swerveSteerYaw = Math.cos(swp) * 0.44 * blend // bike steers sharply into each drunken swerve!
    const swerveBankRoll = -Math.cos(swp) * 0.34 * blend // leans heavily left/right while swerving!

    // Classic "SUPRA GETER" intense high-frequency engine & fairing rattle (extra intense when riding!)
    const geterAmp = inJail ? 0 : 0.0038 + bleyer * 0.006 + blend * 0.011
    const geterY = Math.sin(t * 62 + seed) * geterAmp
    const geterX = Math.cos(t * 78 + seed * 1.3) * geterAmp * 0.85
    const geterRoll = Math.sin(t * 68 + seed) * (inJail ? 0 : 0.018 + bleyer * 0.026 + blend * 0.058)
    const roadBounce = Math.sin(t * 16 + seed) * 0.016 * blend
    const wheeliePitch = -(bleyer * 0.22 + launchWheelieRef.current * 0.28)
    const cornerLean =
      THREE.MathUtils.clamp(-yawDiff * 3.2, -0.32, 0.32) * blend + swerveBankRoll

    // Apply perpendicular zig-zag swerve offset & drunken steering yaw!
    bikeRoot.position.set(
      Math.cos(yawRef.current) * lateralSwerve,
      0,
      -Math.sin(yawRef.current) * lateralSwerve,
    )
    bikeRoot.rotation.set(0, yawRef.current + swerveSteerYaw, 0)

    chassis.position.set(geterX, geterY + roadBounce + (bleyer + launchWheelieRef.current) * 0.022, 0)
    chassis.rotation.set(wheeliePitch + Math.sin(t * 54 + seed) * 0.022 * blend, 0, cornerLean + geterRoll)

    // Both wheels spin forward smoothly (around local X axis since bike faces +Z)
    if (blend > 0.005) {
      wheelSpinRef.current += dt * (4.0 + blend * 22.0) * blend
    }
    if (frontWheelRef.current) frontWheelRef.current.rotation.x = wheelSpinRef.current
    if (rearWheelRef.current) rearWheelRef.current.rotation.x = wheelSpinRef.current

    // Tipsy drunk rider sways woozily, hiccups, and tilts head back when gulping from his bottle!
    if (riderRef.current) {
      riderRef.current.position.y = 0.305 + drunkHiccup
      riderRef.current.rotation.set(
        0.08 + 0.16 * blend - bleyer * 0.1 - drinkSip * 0.14,
        Math.sin(t * 1.4 + seed) * 0.08 * (1 - blend) - swerveSteerYaw * 0.35,
        drunkSway - cornerLean * 0.35,
      )
    }
    if (riderHeadRef.current) {
      const headYaw = inJail ? 0 : Math.sin(t * 1.6 + seed) * 0.22 * (1 - drinkSip * 0.8) + swerveSteerYaw * 0.4
      const headPitch = inJail
        ? 0.2
        : -drinkSip * 0.48 + gulpBob + Math.sin(t * 2.6 + seed) * 0.1 * (1 - drinkSip) - 0.06 * blend
      const headRoll = inJail ? 0 : Math.cos(t * 1.9 + seed) * 0.2 * (1 - drinkSip * 0.6) - swerveBankRoll * 0.45
      riderHeadRef.current.rotation.set(headPitch, headYaw, headRoll)
    }
    if (rightArmRef.current) {
      // Right arm waves the green alcohol bottle tipsily while swerving, and raises it to drink when idle!
      const waveAmp = 0.14 + blend * 0.32
      const baseX = -0.82 - blend * 0.38 + Math.sin(t * (2.1 + blend * 3.5) + seed) * waveAmp
      const drinkX = -2.28 + gulpBob * 1.5
      const baseZ = -0.34 - blend * 0.22 - Math.cos(swp) * 0.22 * blend
      const drinkZ = 0.36
      rightArmRef.current.rotation.set(
        THREE.MathUtils.lerp(baseX, drinkX, drinkSip),
        THREE.MathUtils.lerp(0.18, 0.58, drinkSip),
        THREE.MathUtils.lerp(baseZ, drinkZ, drinkSip),
      )
    }
    if (dizzyOrbitRef.current) {
      dizzyOrbitRef.current.visible = !inJail
      dizzyOrbitRef.current.rotation.y = t * 2.6 + seed
      dizzyOrbitRef.current.position.y = 0.142 + Math.sin(t * 3.5 + seed) * 0.008
    }
    if (hairFlowRef.current) {
      // Fluffy kribo afro bounces & jiggles hilariously with the Supra Geter vibration and road bumps!
      const afroJiggle = Math.sin(t * (38 + blend * 16) + seed) * (inJail ? 0 : 0.025 + bleyer * 0.045 + blend * 0.03)
      const afroSquash = 1 + Math.sin(t * 24 + seed) * (inJail ? 0 : 0.02 + bleyer * 0.045 + blend * 0.035)
      hairFlowRef.current.rotation.set(blend * 0.08 + afroJiggle, 0, -cornerLean * 0.18 + afroJiggle * 0.6)
      hairFlowRef.current.scale.set(1 / Math.sqrt(afroSquash), afroSquash, 1 / Math.sqrt(afroSquash))
    }

    // Soft wispy Supra exhaust smoke puffing from rear chrome muffler
    smokePhaseRef.current += dt * (0.6 + blend * 0.85 + bleyer * 0.65)
    const spBase = smokePhaseRef.current + seed * 0.19
    const showSmoke = !inJail
    for (let i = 0; i < SUPRA_EXHAUST_WISPS.length; i++) {
      const sp = exhaustSpriteRefs.current[i]
      const mat = exhaustMatRefs.current[i]
      if (!sp || !mat) continue
      sp.visible = showSmoke
      if (!showSmoke) continue
      const phase = (spBase + i / SUPRA_EXHAUST_WISPS.length) % 1
      const backZ = -phase * (0.09 + blend * 0.18 + bleyer * 0.08)
      const riseY = phase * (0.07 + (1 - blend) * 0.06)
      const swayX = Math.sin(phase * 5 + i) * 0.015
      const sz = 0.022 + phase * (0.065 + blend * 0.03)
      sp.position.set(swayX, riseY, backZ)
      sp.scale.set(sz, sz, 1)
      mat.rotation = phase * 1.5 + i
      mat.opacity = Math.min(1, phase * 5) * Math.pow(1 - phase, 1.5) * (0.32 + blend * 0.16 + bleyer * 0.15)
    }
  })

  return (
    <group>
      {/* Asphalt road pedestal with player-colored ring */}
      <mesh position={[0, 0.022, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.236, 0.252, 0.044, 34]} />
        <meshStandardMaterial color="#1e293b" roughness={0.72} metalness={0.1} />
      </mesh>
      <mesh position={[0, 0.045, 0]} receiveShadow>
        <cylinderGeometry args={[0.218, 0.224, 0.01, 34]} />
        <meshStandardMaterial color="#334155" roughness={0.8} />
      </mesh>
      {/* White asphalt road lane dash */}
      <mesh position={[0, 0.051, 0]}>
        <boxGeometry args={[0.026, 0.002, 0.14]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.65} />
      </mesh>
      <mesh position={[0, 0.042, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.236, 0.015, 10, 36]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.28}
          roughness={0.24}
          metalness={0.4}
        />
      </mesh>

      <group ref={bikeRootRef}>
        <group ref={chassisRef}>
          {/* === SMOOTH, SLEEK, GLOSSY HONDA SUPRA GETER (ONLY PAINTED BODY PANELS CHANGE WITH PLAYER COLOR!) === */}

          {/* Large, slim 17-inch bebek wheels (radius 0.092, seated cleanly at y=0.144 -> bottom at y=0.052) */}
          {[
            { ref: frontWheelRef, z: 0.195, hasDisc: true },
            { ref: rearWheelRef, z: -0.165, hasDisc: false },
          ].map((w, wIdx) => (
            <group key={`wheel-${wIdx}`} position={[0, 0.144, w.z]}>
              <group ref={w.ref}>
                {/* Slim black rubber tire */}
                <mesh rotation={[0, Math.PI / 2, 0]} castShadow>
                  <torusGeometry args={[0.076, 0.0155, 16, 32]} />
                  <meshStandardMaterial color="#111827" roughness={0.82} />
                </mesh>
                {/* Sleek dark-gunmetal 5-spoke Supra alloy rim */}
                <mesh rotation={[0, Math.PI / 2, 0]}>
                  <torusGeometry args={[0.062, 0.005, 10, 28]} />
                  <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.25} />
                </mesh>
                {[0, 1, 2, 3, 4].map((sIdx) => (
                  <mesh key={`sp-${sIdx}`} rotation={[(sIdx * Math.PI * 2) / 5, 0, 0]}>
                    <cylinderGeometry args={[0.004, 0.004, 0.122, 8]} />
                    <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.28} />
                  </mesh>
                ))}
                {/* Shiny silver front brake disc */}
                {w.hasDisc && (
                  <mesh position={[0.014, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.036, 0.036, 0.003, 20]} />
                    <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.18} />
                  </mesh>
                )}
                {/* Center axle hub */}
                <mesh rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.015, 0.015, 0.032, 14]} />
                  <meshStandardMaterial color="#94a3b8" metalness={0.82} roughness={0.22} />
                </mesh>
              </group>
            </group>
          ))}

          {/* Smooth angled front telescopic forks connecting axle cleanly inside the steering head */}
          {[-0.018, 0.018].map((fx, fIdx) => (
            <mesh key={`fork-${fIdx}`} position={[fx, 0.228, 0.162]} rotation={[-0.36, 0, 0]} castShadow>
              <cylinderGeometry args={[0.0068, 0.0082, 0.195, 12]} />
              <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.24} />
            </mesh>
          ))}

          {/* Smooth curved aerodynamic front fender arching cleanly OVER the top of the 17-inch wheel */}
          <mesh position={[0, 0.144, 0.195]} rotation={[0, Math.PI / 2, 0.65]} scale={[1.0, 1.0, 1.35]} castShadow>
            <torusGeometry args={[0.098, 0.0145, 12, 24, Math.PI * 0.48]} />
            <meshPhysicalMaterial color="#18181b" roughness={0.22} clearcoat={0.78} />
          </mesh>

          {/* SINGLE SEAMLESS SCULPTED HONDA SUPRA FRONT FAIRING & LEG-SHIELD (ZERO SAUSAGE CAPSULES!) */}
          <mesh geometry={supraFrontGeo} castShadow receiveShadow>
            <meshPhysicalMaterial color={color} roughness={0.18} clearcoat={0.85} clearcoatRoughness={0.12} />
          </mesh>
          {/* Sleek matte-black center front nose trim strip */}
          <mesh position={[0, 0.295, 0.155]} rotation={[-0.26, 0, 0]} scale={[0.75, 1.0, 0.5]}>
            <capsuleGeometry args={[0.01, 0.055, 8, 12]} />
            <meshStandardMaterial color="#18181b" roughness={0.32} />
          </mesh>
          {/* Sleek angled V-shaped turn signal/DRL lights embedded flush on tapered front fairing */}
          {[-1, 1].map((side) => (
            <mesh
              key={`fsig-${side}`}
              position={[side * 0.018, 0.284, 0.156]}
              rotation={[-0.26, side * 0.32, side * 0.26]}
              scale={[1.15, 0.42, 0.42]}
            >
              <capsuleGeometry args={[0.007, 0.012, 8, 10]} />
              <meshStandardMaterial color="#fef3c7" emissive="#fbbf24" emissiveIntensity={0.68} roughness={0.12} />
            </mesh>
          ))}
          {/* Slim rounded front license plate right below headlamp */}
          <mesh position={[0, 0.326, 0.15]} rotation={[-0.24, 0, 0]}>
            <boxGeometry args={[0.036, 0.013, 0.004]} />
            <meshStandardMaterial color="#0f172a" roughness={0.32} />
          </mesh>
          <mesh position={[0, 0.326, 0.1525]} rotation={[-0.24, 0, 0]}>
            <boxGeometry args={[0.026, 0.0045, 0.002]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.4} />
          </mesh>

          {/* Ultra-slim underbone step-through spine connecting front shield straight into rear frame! */}
          <mesh position={[0, 0.174, 0.008]} rotation={[Math.PI / 2 + 0.12, 0, 0]} scale={[0.64, 1.0, 0.88]} castShadow>
            <capsuleGeometry args={[0.028, 0.155, 10, 16]} />
            <meshStandardMaterial color="#18181b" roughness={0.48} metalness={0.3} />
          </mesh>
          <mesh position={[0, 0.148, 0.018]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.028, 0.028, 0.064, 16]} />
            <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.28} />
          </mesh>
          {/* Rider footpeg bar */}
          <mesh position={[0, 0.138, 0.022]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.006, 0.006, 0.155, 10]} />
            <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.35} />
          </mesh>

          {/* SINGLE SEAMLESS SCULPTED TAPERED SUPRA REAR BODY FAIRING */}
          <mesh geometry={supraRearGeo} castShadow receiveShadow>
            <meshPhysicalMaterial color={color} roughness={0.18} clearcoat={0.85} clearcoatRoughness={0.12} />
          </mesh>
          {/* Smooth slim dark lower belly cowling + sleek curved white racing stripes */}
          <mesh position={[0, 0.204, -0.072]} rotation={[Math.PI / 2 + 0.16, 0, 0]} scale={[0.56, 1.0, 0.48]}>
            <capsuleGeometry args={[0.032, 0.125, 10, 16]} />
            <meshStandardMaterial color="#18181b" roughness={0.45} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh
              key={`stripe-${side}`}
              position={[side * 0.028, 0.246, -0.092]}
              rotation={[Math.PI / 2 + 0.15, -side * 0.12, 0]}
              scale={[0.28, 1.0, 0.55]}
            >
              <capsuleGeometry args={[0.005, 0.12, 6, 10]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.22} />
            </mesh>
          ))}

          {/* Twin chrome rear shocks & swingarm */}
          {[-0.032, 0.032].map((sx, sIdx) => (
            <group key={`shock-${sIdx}`}>
              <mesh position={[sx, 0.195, -0.145]} rotation={[0.22, 0, 0]}>
                <cylinderGeometry args={[0.006, 0.006, 0.115, 10]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
              </mesh>
              <mesh position={[sx, 0.148, -0.092]} rotation={[Math.PI / 2, 0, 0]}>
                <capsuleGeometry args={[0.0055, 0.135, 6, 10]} />
                <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.38} />
              </mesh>
            </group>
          ))}

          {/* Ultra-Slim Contoured Black Bebek Seat (Jok Ramping Mulus) + Chrome Rear Grab Rail */}
          <mesh position={[0, 0.284, -0.072]} rotation={[Math.PI / 2 + 0.1, 0, 0]} scale={[0.72, 1.0, 0.58]} castShadow>
            <capsuleGeometry args={[0.036, 0.15, 12, 18]} />
            <meshStandardMaterial color="#18181b" roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.294, -0.185]} rotation={[Math.PI / 2 + 0.15, 0, 0]}>
            <torusGeometry args={[0.028, 0.0065, 10, 22, Math.PI]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
          </mesh>
          {/* Smooth rounded red rear taillight + sleek mudguard */}
          <mesh position={[0, 0.262, -0.205]} rotation={[0.25, 0, 0]} scale={[1.25, 0.68, 0.65]}>
            <sphereGeometry args={[0.02, 14, 10]} />
            <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={0.72} roughness={0.18} />
          </mesh>
          <mesh position={[0, 0.212, -0.212]} rotation={[-0.36, 0, 0]} scale={[0.85, 1.0, 0.25]}>
            <capsuleGeometry args={[0.022, 0.056, 8, 12]} />
            <meshStandardMaterial color="#0f172a" roughness={0.5} />
          </mesh>

          {/* Iconic Slanted Black+Silver Supra Exhaust Muffler (Knalpot) + Exhaust Smoke */}
          <group position={[-0.056, 0.172, -0.125]} rotation={[0.34, 0, 0]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.016, 0.011, 0.21, 16]} />
              <meshStandardMaterial color="#1e293b" metalness={0.65} roughness={0.3} />
            </mesh>
            {/* Smooth rounded chrome heat shield */}
            <mesh position={[-0.011, 0.003, -0.012]} rotation={[Math.PI / 2, 0, 0]} scale={[0.5, 1.0, 0.9]}>
              <capsuleGeometry args={[0.01, 0.105, 8, 12]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.15} />
            </mesh>
            {/* Soft wispy exhaust smoke emitter at tailpipe tip */}
            <group position={[0, 0, -0.115]}>
              {SUPRA_EXHAUST_WISPS.map((idx) => (
                <sprite
                  key={`exsmoke-${idx}`}
                  ref={(el) => {
                    exhaustSpriteRefs.current[idx] = el
                  }}
                >
                  <spriteMaterial
                    ref={(el) => {
                      exhaustMatRefs.current[idx] = el
                    }}
                    map={smokeTexture ?? undefined}
                    color="#cbd5e1"
                    transparent
                    opacity={0.35}
                    depthWrite={false}
                  />
                </sprite>
              ))}
            </group>
          </group>

          {/* Smooth Sculpted Supra Handlebar Cowling (Batok Mulus!), Rounded Headlamp, Grips & Mirrors */}
          <group position={[0, 0.365, 0.11]}>
            <mesh scale={[1.18, 0.72, 0.96]} castShadow>
              <sphereGeometry args={[0.044, 22, 16]} />
              <meshStandardMaterial color="#18181b" roughness={0.28} />
            </mesh>
            <mesh position={[0, 0.014, 0.006]} scale={[1.08, 0.56, 0.88]}>
              <sphereGeometry args={[0.038, 18, 14]} />
              <meshPhysicalMaterial color={color} roughness={0.18} clearcoat={0.85} clearcoatRoughness={0.12} />
            </mesh>
            {/* Smooth curved glowing Supra headlamp */}
            <mesh position={[0, 0.002, 0.036]} scale={[1.45, 0.66, 0.52]}>
              <sphereGeometry args={[0.02, 16, 12]} />
              <meshStandardMaterial color="#fef9c3" emissive="#fef08a" emissiveIntensity={0.92} roughness={0.1} />
            </mesh>
            {/* Handlebar tube + rubber grips + sleek oval mirrors */}
            <mesh position={[0, -0.004, -0.012]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.008, 0.008, 0.21, 12]} />
              <meshStandardMaterial color="#18181b" roughness={0.48} />
            </mesh>
            {[-1, 1].map((side) => (
              <group key={`grip-${side}`}>
                <mesh position={[side * 0.095, -0.004, -0.014]} rotation={[0, 0, Math.PI / 2]}>
                  <capsuleGeometry args={[0.011, 0.032, 6, 10]} />
                  <meshStandardMaterial color="#0f172a" roughness={0.72} />
                </mesh>
                <mesh position={[side * 0.068, 0.042, -0.008]} rotation={[0, 0, -side * 0.36]}>
                  <cylinderGeometry args={[0.0028, 0.0028, 0.062, 8]} />
                  <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.2} />
                </mesh>
                <mesh position={[side * 0.085, 0.072, -0.008]} scale={[1.3, 0.9, 0.42]}>
                  <sphereGeometry args={[0.016, 12, 10]} />
                  <meshStandardMaterial color="#18181b" roughness={0.28} />
                </mesh>
              </group>
            ))}
          </group>

          {/* === RIDER SUPRA GETER (RAMBUT KRIBO, KACAMATA KOTAK, PEGANG BOTOL & ANIMASI MABOK!) === */}
          <group ref={riderRef} position={[0, 0.305, -0.048]}>
            {/* Sleek classic blue denim jeans waistband/pelvis (contrasts cleanly with black tee & seat!) */}
            <mesh position={[0, 0.01, 0.004]} scale={[1.02, 1.0, 0.88]} castShadow>
              <cylinderGeometry args={[0.044, 0.044, 0.038, 16]} />
              <meshStandardMaterial color="#1d4ed8" roughness={0.68} />
            </mesh>

            {/* Continuous 1-piece bent blue denim jeans legs from hip -> knee -> sneaker (ZERO round balls or seams!) */}
            {([-1, 1] as const).map((side) => (
              <group key={`wleg-${side}`} position={[side * 0.034, 0.0, 0.004]}>
                <mesh geometry={side === 1 ? riderLeftLegGeo : riderRightLegGeo} castShadow>
                  <meshStandardMaterial color="#2563eb" roughness={0.68} />
                </mesh>
                {/* Sneaker resting cleanly on footpeg */}
                <mesh position={[side * 0.017, -0.144, 0.074]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                  <capsuleGeometry args={[0.0155, 0.03, 8, 12]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.42} />
                </mesh>
                <mesh position={[side * 0.017, -0.155, 0.074]}>
                  <boxGeometry args={[0.03, 0.006, 0.048]} />
                  <meshStandardMaterial color="#18181b" roughness={0.6} />
                </mesh>
              </group>
            ))}

            {/* Smooth rounded black streaming t-shirt torso */}
            <mesh position={[0, 0.088, 0]} scale={[1.0, 1.0, 0.88]} castShadow>
              <capsuleGeometry args={[0.048, 0.095, 12, 20]} />
              <meshStandardMaterial color="#18181b" roughness={0.58} />
            </mesh>
            <mesh position={[0, 0.16, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.03, 0.0055, 8, 18]} />
              <meshStandardMaterial color="#ef4444" roughness={0.45} />
            </mesh>
            <mesh position={[0, 0.105, 0.043]}>
              <boxGeometry args={[0.044, 0.03, 0.004]} />
              <meshStandardMaterial color="#dc2626" roughness={0.4} />
            </mesh>
            <mesh position={[0, 0.105, 0.046]}>
              <boxGeometry args={[0.03, 0.01, 0.003]} />
              <meshStandardMaterial color="#facc15" roughness={0.32} />
            </mesh>

            {/* Left Arm (+X) steering the Supra handlebar one-handed! */}
            <group position={[0.058, 0.142, 0.01]} rotation={[-1.08, -0.16, 0.16]}>
              <mesh position={[0, -0.028, 0]} castShadow>
                <capsuleGeometry args={[0.0185, 0.034, 8, 12]} />
                <meshStandardMaterial color="#18181b" roughness={0.58} />
              </mesh>
              <mesh position={[0, -0.094, 0]} castShadow>
                <capsuleGeometry args={[0.0145, 0.095, 8, 12]} />
                <meshStandardMaterial color="#e5b48a" roughness={0.48} />
              </mesh>
              <mesh position={[0, -0.15, 0]}>
                <sphereGeometry args={[0.0165, 10, 10]} />
                <meshStandardMaterial color="#e5b48a" roughness={0.48} />
              </mesh>
            </group>

            {/* Right Arm (-X) holding a green glass alcohol bottle & raising it to drink! */}
            <group ref={rightArmRef} position={[-0.058, 0.142, 0.01]} rotation={[-0.82, 0.18, -0.34]}>
              <mesh position={[0, -0.028, 0]} castShadow>
                <capsuleGeometry args={[0.0185, 0.034, 8, 12]} />
                <meshStandardMaterial color="#18181b" roughness={0.58} />
              </mesh>
              <mesh position={[0, -0.094, 0]} castShadow>
                <capsuleGeometry args={[0.0145, 0.095, 8, 12]} />
                <meshStandardMaterial color="#e5b48a" roughness={0.48} />
              </mesh>
              <mesh position={[0, -0.15, 0]}>
                <sphereGeometry args={[0.0165, 10, 10]} />
                <meshStandardMaterial color="#e5b48a" roughness={0.48} />
              </mesh>
              {/* Classic green glass alcohol bottle with vintage cream/red label & amber drink! */}
              <group position={[0, -0.165, 0.016]} rotation={[Math.PI * 0.42, 0, 0.12]}>
                {/* Bottle body */}
                <mesh position={[0, -0.018, 0]} castShadow>
                  <cylinderGeometry args={[0.018, 0.018, 0.068, 14]} />
                  <meshPhysicalMaterial
                    color="#15803d"
                    roughness={0.1}
                    metalness={0.05}
                    clearcoat={1}
                    clearcoatRoughness={0.06}
                  />
                </mesh>
                {/* Tapered bottle shoulder */}
                <mesh position={[0, 0.026, 0]}>
                  <cylinderGeometry args={[0.0085, 0.018, 0.024, 14]} />
                  <meshPhysicalMaterial color="#15803d" roughness={0.1} clearcoat={1} />
                </mesh>
                {/* Slim bottle neck + gold cap lip */}
                <mesh position={[0, 0.052, 0]}>
                  <cylinderGeometry args={[0.0072, 0.0082, 0.032, 12]} />
                  <meshPhysicalMaterial color="#166534" roughness={0.12} clearcoat={1} />
                </mesh>
                <mesh position={[0, 0.069, 0]}>
                  <cylinderGeometry args={[0.0085, 0.0085, 0.006, 12]} />
                  <meshStandardMaterial color="#facc15" metalness={0.75} roughness={0.25} />
                </mesh>
                {/* Vintage cream & crimson bottle label */}
                <mesh position={[0, -0.016, 0]}>
                  <cylinderGeometry args={[0.0186, 0.0186, 0.034, 14]} />
                  <meshStandardMaterial color="#fef3c7" roughness={0.55} />
                </mesh>
                <mesh position={[0, -0.016, 0]}>
                  <cylinderGeometry args={[0.019, 0.019, 0.01, 14]} />
                  <meshStandardMaterial color="#dc2626" roughness={0.4} />
                </mesh>
              </group>
            </group>

            {/* Neck */}
            <mesh position={[0, 0.182, 0.004]}>
              <cylinderGeometry args={[0.021, 0.025, 0.038, 14]} />
              <meshStandardMaterial color="#e5b48a" roughness={0.48} />
            </mesh>

            {/* Expressive Tipsy Head + Flushed Cheeks + Woozy Eyes + Black Glasses + Fluffy Kribo! */}
            <group ref={riderHeadRef} position={[0, 0.238, 0.008]}>
              <mesh scale={[0.94, 1.08, 0.96]} castShadow>
                <sphereGeometry args={[0.062, 22, 18]} />
                <meshStandardMaterial color="#e5b48a" roughness={0.46} />
              </mesh>
              <mesh position={[0, -0.005, 0.059]} scale={[0.76, 0.98, 1.05]}>
                <sphereGeometry args={[0.01, 10, 8]} />
                <meshStandardMaterial color="#d9a377" roughness={0.48} />
              </mesh>

              {/* Rosy flushed tipsy blush on both cheeks! */}
              {[-1, 1].map((side) => (
                <mesh
                  key={`blush-${side}`}
                  position={[side * 0.032, -0.012, 0.052]}
                  rotation={[0, side * 0.42, 0]}
                  scale={[1.15, 0.72, 0.25]}
                >
                  <sphereGeometry args={[0.012, 10, 8]} />
                  <meshStandardMaterial color="#fb7185" transparent opacity={0.55} roughness={0.65} />
                </mesh>
              ))}

              {/* Half-lidded woozy tipsy eyes */}
              {[-1, 1].map((side) => (
                <group key={`weye-${side}`} position={[side * 0.02, 0.008, 0.052]}>
                  <mesh scale={[0.92, 1.08, 0.7]}>
                    <sphereGeometry args={[0.0125, 12, 10]} />
                    <meshStandardMaterial color="#ffffff" roughness={0.14} />
                  </mesh>
                  <mesh position={[side * 0.0015, -0.001, 0.0078]}>
                    <sphereGeometry args={[0.0062, 8, 8]} />
                    <meshStandardMaterial color="#111827" roughness={0.1} />
                  </mesh>
                  <mesh position={[side * 0.002, 0.0025, 0.0125]}>
                    <sphereGeometry args={[0.002, 6, 6]} />
                    <meshBasicMaterial color="#ffffff" />
                  </mesh>
                  {/* Droopy tipsy upper eyelid */}
                  <mesh position={[0, 0.007, 0.004]} rotation={[0, 0, side * 0.14]}>
                    <boxGeometry args={[0.024, 0.009, 0.008]} />
                    <meshStandardMaterial color="#d9a377" roughness={0.5} />
                  </mesh>
                  <mesh position={[0, 0.016, 0.003]} rotation={[0, 0, side * 0.18]}>
                    <boxGeometry args={[0.021, 0.0046, 0.005]} />
                    <meshStandardMaterial color="#4a2710" roughness={0.6} />
                  </mesh>
                </group>
              ))}

              {/* Signature Black Square Glasses */}
              <group position={[0, 0.008, 0.064]}>
                {[-1, 1].map((side) => (
                  <group key={`glass-${side}`} position={[side * 0.021, 0, 0]}>
                    <mesh position={[0, 0.0115, 0]}>
                      <boxGeometry args={[0.03, 0.0038, 0.0045]} />
                      <meshStandardMaterial color="#0f172a" roughness={0.2} />
                    </mesh>
                    <mesh position={[0, -0.0115, 0]}>
                      <boxGeometry args={[0.03, 0.0038, 0.0045]} />
                      <meshStandardMaterial color="#0f172a" roughness={0.2} />
                    </mesh>
                    <mesh position={[-0.0135, 0, 0]}>
                      <boxGeometry args={[0.0038, 0.026, 0.0045]} />
                      <meshStandardMaterial color="#0f172a" roughness={0.2} />
                    </mesh>
                    <mesh position={[0.0135, 0, 0]}>
                      <boxGeometry args={[0.0038, 0.026, 0.0045]} />
                      <meshStandardMaterial color="#0f172a" roughness={0.2} />
                    </mesh>
                    <mesh>
                      <boxGeometry args={[0.023, 0.019, 0.002]} />
                      <meshPhysicalMaterial color="#e0f2fe" transparent opacity={0.26} roughness={0.08} clearcoat={1} />
                    </mesh>
                  </group>
                ))}
                <mesh position={[0, 0.004, 0]}>
                  <boxGeometry args={[0.012, 0.0038, 0.0045]} />
                  <meshStandardMaterial color="#0f172a" roughness={0.2} />
                </mesh>
              </group>

              {/* Clean natural goofy tipsy smile (replaces bulky double-sphere mouth!) */}
              <mesh position={[0, -0.024, 0.054]} rotation={[0.1, 0, Math.PI + 0.12]}>
                <torusGeometry args={[0.0135, 0.0028, 8, 16, Math.PI * 0.85]} />
                <meshStandardMaterial color="#7f1d1d" roughness={0.42} />
              </mesh>
              {/* Subtle rosy lower lip */}
              <mesh position={[0.001, -0.034, 0.055]} scale={[1.1, 0.45, 0.4]}>
                <sphereGeometry args={[0.0075, 10, 8]} />
                <meshStandardMaterial color="#be6a62" roughness={0.48} />
              </mesh>

              {/* Cartoon floating dizzy tipsy bubbles orbiting above his kribo! */}
              <group ref={dizzyOrbitRef} position={[0, 0.142, 0]}>
                {[0, 2.1, 4.2].map((ang, dIdx) => (
                  <mesh
                    key={`dizzy-${dIdx}`}
                    position={[Math.cos(ang) * 0.068, Math.sin(ang * 2) * 0.01, Math.sin(ang) * 0.068]}
                  >
                    <sphereGeometry args={[0.0075 + (dIdx % 2) * 0.003, 8, 8]} />
                    <meshStandardMaterial
                      color="#fde047"
                      emissive="#facc15"
                      emissiveIntensity={0.65}
                      transparent
                      opacity={0.85}
                    />
                  </mesh>
                ))}
              </group>

              {/* === RAMBUT KRIBO (BIG FLUFFY CHESTNUT-BROWN AFRO THAT JIGGLES WITH THE SUPRA GETER!) === */}
              <group ref={hairFlowRef} position={[0, 0.028, -0.012]}>
                {/* Main big fluffy kribo afro core */}
                <mesh position={[0, 0.032, -0.008]} scale={[1.15, 1.02, 1.08]} castShadow>
                  <sphereGeometry args={[0.072, 18, 14]} />
                  <meshStandardMaterial color="#5c3317" roughness={0.86} />
                </mesh>
                {/* Overlapping curly kribo puffs around top, sides, and back (face & glasses 100% clear!) */}
                {[
                  { pos: [0, 0.088, 0.005] as [number, number, number], r: 0.044, col: '#6e3f1f' },
                  { pos: [-0.046, 0.074, 0.018] as [number, number, number], r: 0.04, col: '#5c3317' },
                  { pos: [0.046, 0.074, 0.018] as [number, number, number], r: 0.04, col: '#5c3317' },
                  { pos: [0, 0.066, 0.048] as [number, number, number], r: 0.036, col: '#6e3f1f' },
                  { pos: [-0.068, 0.032, 0.008] as [number, number, number], r: 0.042, col: '#6e3f1f' },
                  { pos: [0.068, 0.032, 0.008] as [number, number, number], r: 0.042, col: '#6e3f1f' },
                  { pos: [-0.066, -0.008, -0.014] as [number, number, number], r: 0.038, col: '#4a2710' },
                  { pos: [0.066, -0.008, -0.014] as [number, number, number], r: 0.038, col: '#4a2710' },
                  { pos: [0, 0.058, -0.056] as [number, number, number], r: 0.048, col: '#4a2710' },
                  { pos: [-0.046, 0.025, -0.052] as [number, number, number], r: 0.042, col: '#5c3317' },
                  { pos: [0.046, 0.025, -0.052] as [number, number, number], r: 0.042, col: '#5c3317' },
                  { pos: [0, -0.01, -0.058] as [number, number, number], r: 0.04, col: '#4a2710' },
                ].map((puff, pIdx) => (
                  <mesh key={`afro-${pIdx}`} position={puff.pos} castShadow>
                    <sphereGeometry args={[puff.r, 12, 10]} />
                    <meshStandardMaterial color={puff.col} roughness={0.88} />
                  </mesh>
                ))}
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}

function launchWheelRefValid(v: number): boolean {
  return v > 0
}


let cachedShinchanHeadGeo: THREE.BufferGeometry | null = null
function getShinchanHeadGeometry(): THREE.BufferGeometry {
  if (cachedShinchanHeadGeo) return cachedShinchanHeadGeo
  // Smooth balanced Nendoroid chibi head: clean rounded dome, soft plump cheeks, smooth chin!
  const geo = new THREE.SphereGeometry(0.124, 40, 32)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const yn = y / 0.124
    const cheekBulge = Math.exp(-Math.pow((yn + 0.18) / 0.7, 2))
    pos.setXYZ(
      i,
      x * (0.98 + cheekBulge * 0.05),
      y * 0.94,
      z * (0.96 + cheekBulge * 0.04),
    )
  }
  geo.computeVertexNormals()
  cachedShinchanHeadGeo = geo
  return geo
}

let cachedShinchanFaceTex: THREE.CanvasTexture | null = null
function getShinchanFaceTexture(): THREE.CanvasTexture {
  if (cachedShinchanFaceTex) return cachedShinchanFaceTex
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  const ctx = c.getContext('2d')!

  // Three.js SphereGeometry with rotation=[0,0,0]:
  // u = 0.25 (cx = 256) is DEAD CENTER FRONT (+Z)!
  // u = 0.75 (x = 768) is BACK (-Z)!
  const cx = 256

  // Smooth warm Nendoroid peach skin base
  ctx.fillStyle = '#fcd5b5'
  ctx.fillRect(0, 0, 1024, 512)

  // Soft warm Nendoroid cheek blush gradient
  for (const bx of [cx - 88, cx + 88]) {
    const blush = ctx.createRadialGradient(bx, 315, 8, bx, 315, 62)
    blush.addColorStop(0, 'rgba(244, 150, 120, 0.3)')
    blush.addColorStop(1, 'rgba(244, 150, 120, 0)')
    ctx.fillStyle = blush
    ctx.fillRect(bx - 70, 245, 140, 140)
  }

  // Smooth jet-black buzz-cut hair with 100% continuous curved hairline (ZERO jagged corners at temples!)
  ctx.fillStyle = '#18181b'
  ctx.fillRect(0, 0, 1024, 322)

  // Single smooth continuous face opening so hairline arches naturally from forehead around temples to ears!
  ctx.fillStyle = '#fcd5b5'
  ctx.beginPath()
  ctx.ellipse(cx, 286, 202, 188, 0, 0, Math.PI * 2)
  ctx.fill()
  // Keep lower chin & neck area fully peach skin all around
  ctx.fillRect(0, 320, 1024, 192)

  // Crisp tall arched eyelid crease lines right above each eye (exact Nendoroid!)
  ctx.strokeStyle = '#18181b'
  ctx.lineWidth = 5.5
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(cx - 56, 232, 34, Math.PI * 1.12, Math.PI * 1.88)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(cx + 56, 232, 34, Math.PI * 1.12, Math.PI * 1.88)
  ctx.stroke()

  // BIG BOLD SHINCHAN NENDOROID EYES: large solid black ovals with bright white circular centers!
  for (const ex of [cx - 54, cx + 54]) {
    ctx.fillStyle = '#111827'
    ctx.beginPath()
    ctx.ellipse(ex, 248, 28, 25, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(ex, 248, 10.5, 0, Math.PI * 2)
    ctx.fill()
  }

  // Expressive open "O" mouth (exact Nendoroid: vertical coral-maroon oval with warm tongue inside!)
  ctx.fillStyle = '#881337'
  ctx.beginPath()
  ctx.ellipse(cx, 336, 22, 28, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#e11d48'
  ctx.beginPath()
  ctx.ellipse(cx, 343, 16, 17, 0, 0, Math.PI * 2)
  ctx.fill()

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  cachedShinchanFaceTex = tex
  return tex
}

let cachedShinchanBrowGeo: THREE.BufferGeometry | null = null
function getShinchanBrowGeometry(): THREE.BufferGeometry {
  if (cachedShinchanBrowGeo) return cachedShinchanBrowGeo
  // Sculpted 3D raised glossy curved caterpillar eyebrow (exact Nendoroid relief!)
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.026, -0.011, -0.006),
    new THREE.Vector3(-0.008, 0.008, 0.004),
    new THREE.Vector3(0.014, 0.006, 0.004),
    new THREE.Vector3(0.026, -0.006, -0.004),
  ])
  cachedShinchanBrowGeo = new THREE.TubeGeometry(curve, 14, 0.0125, 12, false)
  return cachedShinchanBrowGeo
}

let cachedShinchanShirtGeo: THREE.BufferGeometry | null = null
function getShinchanShirtGeometry(): THREE.BufferGeometry {
  if (cachedShinchanShirtGeo) return cachedShinchanShirtGeo
  // Smooth clean flat-hem Nendoroid shirt (no wavy bottom edge)
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.088, 0.0),
    new THREE.Vector2(0.089, 0.014),
    new THREE.Vector2(0.083, 0.068),
    new THREE.Vector2(0.074, 0.115),
    new THREE.Vector2(0.062, 0.142),
    new THREE.Vector2(0.038, 0.15),
    new THREE.Vector2(0.0, 0.15),
  ]
  const geo = new THREE.LatheGeometry(pts, 32)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    pos.setXYZ(i, x * 1.05, y, z * 0.88)
  }
  geo.computeVertexNormals()
  cachedShinchanShirtGeo = geo
  return geo
}

let cachedActionKamenUnderwearTex: THREE.CanvasTexture | null = null
function getActionKamenUnderwearTexture(): THREE.CanvasTexture {
  if (cachedActionKamenUnderwearTex) return cachedActionKamenUnderwearTex
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const ctx = c.getContext('2d')!

  // Soft sky-tinted cotton base + dense full-coverage Action Kamen print (NO big blank white patch!)
  ctx.fillStyle = '#e0f2fe'
  ctx.fillRect(0, 0, 512, 256)

  // Fun Action Kamen polka-star backdrop pattern
  for (let gx = 16; gx < 512; gx += 42) {
    for (let gy = 20; gy < 240; gy += 38) {
      ctx.fillStyle = (gx + gy) % 2 === 0 ? 'rgba(59, 130, 246, 0.25)' : 'rgba(250, 204, 21, 0.35)'
      ctx.beginPath()
      ctx.arc(gx, gy, 7, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Bold elastic waistband stripe at top
  ctx.fillStyle = '#2563eb'
  ctx.fillRect(0, 0, 512, 24)
  ctx.fillStyle = '#facc15'
  ctx.fillRect(0, 24, 512, 6)

  // Draw iconic Action Kamen helmet print repeated around the briefs (especially centered at back u=0.75 -> x=384!)
  const drawActionKamen = (cx: number, cy: number, s = 1) => {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(s, s)

    // Red top crest fin
    ctx.fillStyle = '#dc2626'
    ctx.beginPath()
    ctx.moveTo(-6, -24)
    ctx.quadraticCurveTo(2, -46, 12, -22)
    ctx.closePath()
    ctx.fill()

    // Peach chin & smile below helmet
    ctx.fillStyle = '#f8c89c'
    ctx.beginPath()
    ctx.ellipse(0, 18, 17, 15, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#991b1b'
    ctx.beginPath()
    ctx.ellipse(0, 22, 7.5, 3.8, 0, 0, Math.PI * 2)
    ctx.fill()

    // Iconic blue Action Kamen helmet with pointed side ears!
    ctx.fillStyle = '#3b82f6'
    ctx.beginPath()
    ctx.arc(0, 0, 22, Math.PI, 0)
    ctx.lineTo(22, 12)
    ctx.lineTo(12, 14)
    ctx.lineTo(0, 8)
    ctx.lineTo(-12, 14)
    ctx.lineTo(-22, 12)
    ctx.closePath()
    ctx.fill()
    // Pointed side helmet wings
    ctx.beginPath()
    ctx.moveTo(-18, -8)
    ctx.lineTo(-34, -26)
    ctx.lineTo(-10, -18)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(18, -8)
    ctx.lineTo(36, -16)
    ctx.lineTo(16, -2)
    ctx.closePath()
    ctx.fill()

    // Two tilted bright yellow Action Kamen bug-eyes!
    ctx.fillStyle = '#fde047'
    ctx.strokeStyle = '#1e3a8a'
    ctx.lineWidth = 2.2
    ctx.save()
    ctx.translate(-9, 1)
    ctx.rotate(0.35)
    ctx.beginPath()
    ctx.ellipse(0, 0, 8.5, 5.2, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.restore()

    ctx.save()
    ctx.translate(9, 1)
    ctx.rotate(-0.35)
    ctx.beginPath()
    ctx.ellipse(0, 0, 8.5, 5.2, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.restore()

    ctx.restore()
  }

  // Dense large Action Kamen prints filling the upper & mid back so it DOMINATES when Shinchan nungging!
  drawActionKamen(384, 88, 1.85)  // Giant hero Action Kamen right at upper-center back (-Z)!
  drawActionKamen(290, 96, 1.35)
  drawActionKamen(478, 96, 1.35)
  drawActionKamen(336, 152, 1.25)
  drawActionKamen(432, 152, 1.25)
  drawActionKamen(128, 100, 1.5)  // Front (+Z)
  drawActionKamen(212, 110, 1.2)
  drawActionKamen(44, 110, 1.2)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  cachedActionKamenUnderwearTex = tex
  return tex
}

let cachedRandoseruStrapGeo: THREE.BufferGeometry | null = null
function getRandoseruStrapGeometry(): THREE.BufferGeometry {
  if (cachedRandoseruStrapGeo) return cachedRandoseruStrapGeo
  // Compact, short Japanese Randoseru strap hugging right around the shoulder/armpit (NOT hanging down to the belly!)
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.044, 0.022),     // Top back of backpack
    new THREE.Vector3(0.014, 0.066, 0.068), // Over shoulder top
    new THREE.Vector3(0.02, 0.046, 0.122),  // Upper chest
    new THREE.Vector3(0.026, 0.018, 0.12),  // Curves promptly right under armpit!
    new THREE.Vector3(0.022, -0.012, 0.074), // Under arm back to backpack
    new THREE.Vector3(0.01, -0.032, 0.024), // Lower back attachment
  ])
  const geo = new THREE.TubeGeometry(curve, 24, 0.0056, 10, false)
  geo.scale(1.12, 1.0, 0.96)
  geo.computeVertexNormals()
  cachedRandoseruStrapGeo = geo
  return geo
}

let cachedChocobiTex: THREE.CanvasTexture | null = null
function getChocobiBoxTexture(): THREE.CanvasTexture {
  if (cachedChocobiTex) return cachedChocobiTex
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!

  // Iconic bright green Chocobi hexagonal snack box!
  ctx.fillStyle = '#22c55e'
  ctx.fillRect(0, 0, 256, 256)
  // Top & bottom yellow-pink stripes
  ctx.fillStyle = '#facc15'
  ctx.fillRect(0, 0, 256, 26)
  ctx.fillRect(0, 230, 256, 26)

  // Cute pink Waniyama-san crocodile medallion in center
  ctx.fillStyle = '#f472b6'
  ctx.beginPath()
  ctx.arc(128, 122, 54, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 6
  ctx.stroke()

  // Crocodile eyes & cute smile
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(112, 108, 10, 0, Math.PI * 2)
  ctx.arc(144, 108, 10, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#0f172a'
  ctx.beginPath()
  ctx.arc(112, 108, 5, 0, Math.PI * 2)
  ctx.arc(144, 108, 5, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#831843'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.arc(128, 130, 18, 0.1 * Math.PI, 0.9 * Math.PI)
  ctx.stroke()

  // Iconic bold Chocobi text with dark outline so it's super crisp even at small size!
  ctx.font = '900 38px "Lilita One", "Arial Rounded MT Bold", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = 7
  ctx.strokeStyle = '#14532d'
  ctx.strokeText('CHOCOBI', 128, 204)
  ctx.fillStyle = '#fde047'
  ctx.fillText('CHOCOBI', 128, 204)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.repeat.set(2, 1)
  tex.offset.set(0.5, 0)
  tex.anisotropy = 4
  cachedChocobiTex = tex
  return tex
}

let cachedBuriBubbleTex: THREE.CanvasTexture | null = null
function getBuriBubbleTexture(): THREE.CanvasTexture {
  if (cachedBuriBubbleTex) return cachedBuriBubbleTex
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 224
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 512, 224)

  // Cute anime comic speech bubble with soft drop shadow & tail pointing down to Shinchan
  ctx.save()
  ctx.shadowColor = 'rgba(15, 23, 42, 0.35)'
  ctx.shadowBlur = 14
  ctx.shadowOffsetY = 6
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#18181b'
  ctx.lineWidth = 10
  ctx.lineJoin = 'round'

  ctx.beginPath()
  ctx.roundRect(24, 20, 464, 136, 56)
  ctx.fill()
  ctx.stroke()

  // Speech bubble pointer tail at bottom center
  ctx.shadowBlur = 0
  ctx.beginPath()
  ctx.moveTo(228, 152)
  ctx.lineTo(256, 206)
  ctx.lineTo(286, 152)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  // Seamless white cover over tail top seam
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(222, 144, 70, 14)
  ctx.restore()

  // Playful manga sparkles & musical notes
  ctx.fillStyle = '#f43f5e'
  ctx.font = '900 32px sans-serif'
  ctx.fillText('♪', 48, 72)
  ctx.fillStyle = '#f59e0b'
  ctx.fillText('★', 432, 72)

  // Bold cheeky comic text: "Buri~ Buri~ Buri..."
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 50px "Lilita One", "Comic Sans MS", "Arial Rounded MT Bold", sans-serif'
  ctx.lineWidth = 7
  ctx.strokeStyle = '#18181b'
  ctx.strokeText('Buri~ Buri~ Buri...', 256, 92)
  ctx.fillStyle = '#fb7185'
  ctx.fillText('Buri~ Buri~ Buri...', 256, 92)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  cachedBuriBubbleTex = tex
  return tex
}

let cachedSnackBubbleTex: THREE.CanvasTexture | null = null
function getSnackOfferBubbleTexture(): THREE.CanvasTexture {
  if (cachedSnackBubbleTex) return cachedSnackBubbleTex
  const c = document.createElement('canvas')
  c.width = 560
  c.height = 224
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 560, 224)

  // Cheerful Chocobi-themed anime speech bubble with green-yellow accent & pointer tail
  ctx.save()
  ctx.shadowColor = 'rgba(15, 23, 42, 0.35)'
  ctx.shadowBlur = 14
  ctx.shadowOffsetY = 6
  ctx.fillStyle = '#fffbeb'
  ctx.strokeStyle = '#15803d'
  ctx.lineWidth = 10
  ctx.lineJoin = 'round'

  ctx.beginPath()
  ctx.roundRect(22, 20, 516, 136, 56)
  ctx.fill()
  ctx.stroke()

  ctx.shadowBlur = 0
  ctx.beginPath()
  ctx.moveTo(250, 152)
  ctx.lineTo(280, 206)
  ctx.lineTo(310, 152)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = '#fffbeb'
  ctx.fillRect(244, 144, 72, 14)
  ctx.restore()

  // Cute Chocobi stars on both sides
  ctx.fillStyle = '#facc15'
  ctx.font = '900 32px sans-serif'
  ctx.fillText('★', 44, 72)
  ctx.fillStyle = '#f472b6'
  ctx.fillText('★', 484, 72)

  // Bold friendly comic text: "Mau jajanan ku ga?"
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 48px "Lilita One", "Comic Sans MS", "Arial Rounded MT Bold", sans-serif'
  ctx.lineWidth = 7
  ctx.strokeStyle = '#14532d'
  ctx.strokeText('Mau jajanan ku ga?', 280, 92)
  ctx.fillStyle = '#22c55e'
  ctx.fillText('Mau jajanan ku ga?', 280, 92)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  cachedSnackBubbleTex = tex
  return tex
}

let cachedShinchanSleeveGeo: THREE.BufferGeometry | null = null
function getShinchanSleeveGeometry(): THREE.BufferGeometry {
  if (cachedShinchanSleeveGeo) return cachedShinchanSleeveGeo
  // Smooth Nendoroid long sleeve tapering neatly to the wrist
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.036, -0.022, 0.008),
    new THREE.Vector3(0.072, -0.046, 0.016),
  ])
  cachedShinchanSleeveGeo = new THREE.TubeGeometry(curve, 14, 0.021, 14, false)
  return cachedShinchanSleeveGeo
}

function ShinchanShiroTokenModel({
  color,
  motionRef,
}: {
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  const rootRef = useRef<THREE.Group>(null)
  const shinchanRef = useRef<THREE.Group>(null)
  const upperBodyRef = useRef<THREE.Group>(null)
  const shinHeadRef = useRef<THREE.Group>(null)
  const hipRef = useRef<THREE.Group>(null)
  const armLRef = useRef<THREE.Group>(null)
  const armRRef = useRef<THREE.Group>(null)
  const legLRef = useRef<THREE.Group>(null)
  const legRRef = useRef<THREE.Group>(null)
  const buriBubbleRef = useRef<THREE.Sprite>(null)
  const snackBubbleRef = useRef<THREE.Sprite>(null)
  const balloonRef = useRef<THREE.Group>(null)
  const chocobiRef = useRef<THREE.Group>(null)
  const bootyRef = useRef<THREE.Group>(null)
  const dustGroupRef = useRef<THREE.Group>(null)
  const yawRef = useRef(0.1)

  const shinHeadGeo = useMemo(() => getShinchanHeadGeometry(), [])
  const shinFaceTex = useMemo(() => getShinchanFaceTexture(), [])
  const shinBrowGeo = useMemo(() => getShinchanBrowGeometry(), [])
  const shinShirtGeo = useMemo(() => getShinchanShirtGeometry(), [])
  const shinSleeveGeo = useMemo(() => getShinchanSleeveGeometry(), [])
  const actionKamenTex = useMemo(() => getActionKamenUnderwearTexture(), [])
  const randoseruStrapGeo = useMemo(() => getRandoseruStrapGeometry(), [])
  const chocobiTex = useMemo(() => getChocobiBoxTexture(), [])
  const buriBubbleTex = useMemo(() => getBuriBubbleTexture(), [])
  const snackBubbleTex = useMemo(() => getSnackOfferBubbleTexture(), [])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const motion = motionRef?.current
    const isMoving = Boolean(motion?.isMoving)

    const isSameTileTaunt = !isMoving && Boolean(motion?.hasSameTilePlayer)
    const isOfferingSnack = !isMoving && !isSameTileTaunt && Boolean(motion?.hasNearbyPlayer)

    if (rootRef.current) {
      const targetYaw =
        isMoving && motion && motion.dist > 0.001
          ? Math.atan2(motion.dx, motion.dz)
          : isOfferingSnack && motion?.nearbyTargetYaw !== undefined
            ? motion.nearbyTargetYaw
            : 0.1 + Math.sin(t * 0.65) * 0.1
      yawRef.current = lerpAngle(yawRef.current, targetYaw, Math.min(1, dt * 10))
      rootRef.current.rotation.y = yawRef.current
    }

    if (isMoving) {
      const runFreq = t * 17
      if (shinchanRef.current) {
        shinchanRef.current.position.y = 0.05 + Math.abs(Math.sin(runFreq)) * 0.042
        shinchanRef.current.rotation.y = 0
        shinchanRef.current.rotation.x = 0.14
        shinchanRef.current.rotation.z = Math.sin(runFreq) * 0.08
      }
      if (upperBodyRef.current) {
        upperBodyRef.current.rotation.x = 0
        upperBodyRef.current.rotation.z = 0
      }
      if (hipRef.current) {
        hipRef.current.rotation.x = 0
        hipRef.current.rotation.y = Math.sin(runFreq) * 0.14
        hipRef.current.rotation.z = 0
        hipRef.current.position.x = 0
        hipRef.current.position.y = 0.125
        hipRef.current.position.z = 0
      }
      if (shinHeadRef.current) {
        shinHeadRef.current.rotation.y = 0
        shinHeadRef.current.rotation.x = 0
        shinHeadRef.current.rotation.z = -Math.sin(runFreq) * 0.06
      }
      if (armLRef.current && armRRef.current) {
        armLRef.current.rotation.x = Math.sin(runFreq) * 0.78
        armLRef.current.rotation.z = 0.12
        armRRef.current.rotation.x = -Math.sin(runFreq) * 0.78
        armRRef.current.rotation.z = -0.12
      }
      if (legLRef.current && legRRef.current) {
        legLRef.current.rotation.x = -Math.sin(runFreq) * 0.72
        legRRef.current.rotation.x = Math.sin(runFreq) * 0.72
      }
      if (buriBubbleRef.current) {
        buriBubbleRef.current.visible = false
      }
      if (snackBubbleRef.current) {
        snackBubbleRef.current.visible = false
      }
      if (balloonRef.current) {
        balloonRef.current.visible = false
      }
      if (chocobiRef.current) {
        chocobiRef.current.visible = false
      }
      if (bootyRef.current) {
        bootyRef.current.visible = false
      }
      // Classic anime cartoon dust puffs trailing behind Shinchan's running shoes!
      if (dustGroupRef.current) {
        dustGroupRef.current.visible = true
        const children = dustGroupRef.current.children
        for (let i = 0; i < children.length; i += 1) {
          const puff = children[i] as THREE.Mesh
          const life = (t * 3.2 + i / children.length) % 1
          const side = i % 2 === 0 ? -1 : 1
          puff.position.set(
            side * (0.042 + life * 0.055),
            0.055 + life * 0.13 + Math.sin(life * Math.PI) * 0.03,
            -0.06 - life * 0.34,
          )
          const sc = Math.sin(life * Math.PI) * (0.65 + (i % 3) * 0.22)
          puff.scale.setScalar(Math.max(0.001, sc))
          puff.rotation.set(t * 2 + i, t * 1.5, i)
          const mat = puff.material as THREE.MeshStandardMaterial
          if (mat) {
            mat.opacity = (1 - life) * 0.78
          }
        }
      }
    } else if (isOfferingSnack) {
      // Special Proximity Interaction: Another player is within 1 tile (ahead, behind, or same tile)!
      // Shinchan turns toward them, enthusiastically offers his Chocobi snack box, and pops "Mau jajanan ku ga?"!
      if (dustGroupRef.current) dustGroupRef.current.visible = false
      if (buriBubbleRef.current) buriBubbleRef.current.visible = false
      if (bootyRef.current) bootyRef.current.visible = false
      if (balloonRef.current) balloonRef.current.visible = false

      const offerBob = Math.sin(t * 6.5)
      if (snackBubbleRef.current) {
        snackBubbleRef.current.visible = true
        const pulse = 1 + Math.sin(t * 7.5) * 0.05
        snackBubbleRef.current.scale.set(0.48 * pulse, 0.195 * pulse, 1)
        snackBubbleRef.current.position.set(0, 0.64 + Math.abs(Math.sin(t * 4.5)) * 0.02, 0)
      }
      if (chocobiRef.current) {
        chocobiRef.current.visible = true
        chocobiRef.current.scale.setScalar(1.22)
        chocobiRef.current.rotation.set(0.15, -0.15 + offerBob * 0.2, -0.1)
      }
      if (shinchanRef.current) {
        shinchanRef.current.position.y = 0.05 + Math.abs(Math.sin(t * 5.0)) * 0.014
        shinchanRef.current.rotation.set(0.06, 0, Math.sin(t * 3.5) * 0.04)
      }
      if (upperBodyRef.current) {
        upperBodyRef.current.rotation.set(0.12, 0, 0)
      }
      if (hipRef.current) {
        hipRef.current.position.set(0, 0.125, 0)
        hipRef.current.rotation.set(0, 0, 0)
      }
      if (shinHeadRef.current) {
        shinHeadRef.current.rotation.set(-0.06, 0, Math.sin(t * 4.2) * 0.12)
      }
      if (armRRef.current && armLRef.current) {
        // Right arm extends forward enthusiastically offering the Chocobi box!
        armRRef.current.rotation.x = -1.05 + offerBob * 0.18
        armRRef.current.rotation.z = -0.18 + offerBob * 0.08
        // Left arm waves happily!
        armLRef.current.rotation.x = -0.25
        armLRef.current.rotation.z = -0.52 + Math.sin(t * 8.0) * 0.18
      }
      if (legLRef.current && legRRef.current) {
        legLRef.current.rotation.x = 0
        legRRef.current.rotation.x = 0
      }
    } else {
      if (dustGroupRef.current) {
        dustGroupRef.current.visible = false
      }
      if (snackBubbleRef.current) {
        snackBubbleRef.current.visible = false
      }
      if (chocobiRef.current) {
        chocobiRef.current.scale.setScalar(1)
        chocobiRef.current.rotation.set(0.25, -0.35, -0.18)
      }
      // Idle (7.4s cycle):
      // 0..3.8s: DEEP NUNGGING BURI-BURI! Turns 180°, bends way down sticking booty up + "Buri~ Buri~ Buri..." bubble!
      // 3.8..7.4s: Stands upright holding 1 floating balloon (left) + iconic Chocobi snack box (right)!
      const cycle = t % 7.4
      const isBuriNungging = isSameTileTaunt || cycle < 3.8

      if (balloonRef.current) {
        balloonRef.current.visible = !isBuriNungging
        if (!isBuriNungging) {
          balloonRef.current.rotation.z = 0.14 + Math.sin(t * 2.4) * 0.12
          balloonRef.current.rotation.x = 0.68 + Math.cos(t * 1.9) * 0.08
        }
      }
      if (chocobiRef.current) {
        chocobiRef.current.visible = !isBuriNungging
      }

      if (isBuriNungging) {
        const turnIn = Math.min(1, cycle / 0.55)
        const turnOut = Math.min(1, (3.8 - cycle) / 0.55)
        const b = isSameTileTaunt ? 1 : Math.min(turnIn, turnOut)
        const wiggle = Math.sin(t * 17)

        if (buriBubbleRef.current) {
          const showBubble = b > 0.3
          buriBubbleRef.current.visible = showBubble
          if (showBubble) {
            const pop = Math.min(1, (b - 0.3) / 0.35)
            const pulse = 1 + Math.sin(t * 11) * 0.06
            buriBubbleRef.current.scale.set(0.42 * pop * pulse, 0.185 * pop * pulse, 1)
            buriBubbleRef.current.position.set(
              wiggle * 0.025,
              0.62 + Math.abs(Math.sin(t * 8)) * 0.025,
              0,
            )
          }
        }

        if (shinchanRef.current) {
          shinchanRef.current.position.y = 0.05 + Math.abs(wiggle) * 0.015 * b
          shinchanRef.current.rotation.y = Math.PI * b
          shinchanRef.current.rotation.x = 0
          shinchanRef.current.rotation.z = 0
        }
        if (bootyRef.current) {
          const showBooty = b > 0.25
          bootyRef.current.visible = showBooty
          if (showBooty) {
            const s = Math.min(1, (b - 0.25) / 0.35)
            bootyRef.current.scale.setScalar(s)
          }
        }
        if (hipRef.current) {
          hipRef.current.position.x = wiggle * 0.03 * b
          // Lift hips UP & tilt pelvis back so his booty sticks UP high while nungging (never droopy!)
          hipRef.current.position.y = 0.125 + 0.016 * b
          hipRef.current.position.z = -0.028 * b
          hipRef.current.rotation.x = 0.24 * b
          hipRef.current.rotation.y = wiggle * 0.25 * b
          hipRef.current.rotation.z = wiggle * 0.24 * b
        }
        if (upperBodyRef.current) {
          // Deep nungging bend compensating for the upward pelvic tilt
          upperBodyRef.current.rotation.x = 1.08 * b
          upperBodyRef.current.rotation.z = -wiggle * 0.14 * b
        }
        if (shinHeadRef.current) {
          // Looks back cheekily over/under shoulder while deeply bent over
          shinHeadRef.current.rotation.x = -0.78 * b
          shinHeadRef.current.rotation.y = -0.52 * b
          shinHeadRef.current.rotation.z = wiggle * 0.08 * b
        }
        if (armLRef.current && armRRef.current) {
          armLRef.current.rotation.x = -0.78 * b
          armLRef.current.rotation.z = 0.22 * b + wiggle * 0.12 * b
          armRRef.current.rotation.x = -0.78 * b
          armRRef.current.rotation.z = -0.22 * b + wiggle * 0.12 * b
        }
        if (legLRef.current && legRRef.current) {
          legLRef.current.rotation.x = -0.22 * b
          legRRef.current.rotation.x = -0.22 * b
        }
      } else {
        if (shinchanRef.current) {
          shinchanRef.current.position.y = 0.05 + Math.sin(t * 3.2) * 0.006
          shinchanRef.current.rotation.y = Math.sin(t * 1.2) * 0.08
          shinchanRef.current.rotation.x = 0
          shinchanRef.current.rotation.z = Math.sin(t * 2.0) * 0.03
        }
        if (upperBodyRef.current) {
          upperBodyRef.current.rotation.x = 0
          upperBodyRef.current.rotation.z = 0
        }
        if (hipRef.current) {
          hipRef.current.position.x = 0
          hipRef.current.position.y = 0.125
          hipRef.current.position.z = 0
          hipRef.current.rotation.x = 0
          hipRef.current.rotation.y = 0
          hipRef.current.rotation.z = 0
        }
        if (shinHeadRef.current) {
          shinHeadRef.current.rotation.x = 0
          shinHeadRef.current.rotation.y = Math.sin(t * 1.8) * 0.1
          shinHeadRef.current.rotation.z = Math.sin(t * 2.2) * 0.04
        }
        if (armLRef.current && armRRef.current) {
          // Left hand holds balloon forward; right hand holds iconic Chocobi snack box cheerfully!
          armLRef.current.rotation.z = -0.18 + Math.sin(t * 2.6) * 0.06
          armLRef.current.rotation.x = -0.52
          armRRef.current.rotation.z = 0.16 + Math.sin(t * 3.2) * 0.08
          armRRef.current.rotation.x = -0.35
        }
        if (legLRef.current && legRRef.current) {
          legLRef.current.rotation.x = 0
          legRRef.current.rotation.x = 0
        }
        if (buriBubbleRef.current) {
          buriBubbleRef.current.visible = false
        }
        if (bootyRef.current) {
          bootyRef.current.visible = false
        }
      }
    }
  })

  return (
    <group ref={rootRef} scale={1.26}>
      {/* Comic Speech Bubble "Buri~ Buri~ Buri..." floating above head during nungging dance! */}
      <sprite ref={buriBubbleRef} position={[0, 0.68, 0]} visible={false}>
        <spriteMaterial map={buriBubbleTex} transparent depthWrite={false} />
      </sprite>
      {/* Comic Speech Bubble "Mau jajanan ku ga?" when another player is within 1 tile! */}
      <sprite ref={snackBubbleRef} position={[0, 0.64, 0]} visible={false}>
        <spriteMaterial map={snackBubbleTex} transparent depthWrite={false} />
      </sprite>
      {/* Compact Kasukabe park base disc matched to standard Monopoly board token size */}
      <mesh position={[0, 0.024, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.145, 0.162, 0.048, 24]} />
        <meshStandardMaterial color="#1e293b" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.132, 24]} />
        <meshStandardMaterial color="#4d7c0f" roughness={0.82} />
      </mesh>
      <mesh position={[0, 0.048, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.142, 0.013, 10, 28]} />
        <meshStandardMaterial color={color} roughness={0.3} metalness={0.2} />
      </mesh>

      {/* Cartoon anime dust puffs kicking up behind Shinchan while running on the board! */}
      <group ref={dustGroupRef} visible={false}>
        {[0, 1, 2, 3, 4, 5].map((idx) => (
          <mesh key={idx}>
            <dodecahedronGeometry args={[0.055, 1]} />
            <meshStandardMaterial
              color={idx % 2 === 0 ? '#f8fafc' : '#fef3c7'}
              roughness={0.92}
              transparent
              opacity={0.7}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>

      {/* ==================== SHINCHAN SOLO (CENTERED & BIGGER!) ==================== */}
      <group ref={shinchanRef} position={[0, 0.05, 0]}>
        {/* Hip & Yellow Shorts + Plump Cheeky Booty + Legs + Connected Upper Body (ZERO seam gap!) */}
        <group ref={hipRef} position={[0, 0.125, 0]}>
          <mesh position={[-0.036, -0.012, 0]} castShadow>
            <cylinderGeometry args={[0.043, 0.046, 0.062, 18]} />
            <meshStandardMaterial color="#fef08a" roughness={0.42} />
          </mesh>
          <mesh position={[0.036, -0.012, 0]} castShadow>
            <cylinderGeometry args={[0.043, 0.046, 0.062, 18]} />
            <meshStandardMaterial color="#fef08a" roughness={0.42} />
          </mesh>
          <mesh position={[0, 0.004, 0]} scale={[1.1, 0.85, 0.92]} castShadow>
            <cylinderGeometry args={[0.072, 0.078, 0.048, 20]} />
            <meshStandardMaterial color="#fef08a" roughness={0.42} />
          </mesh>
          {/* Iconic White Action Kamen Briefs (Sempak Shinchan!) — tucked cleanly above shorts crotch (ZERO leak!) */}
          <mesh position={[0, 0.038, -0.006]} scale={[1.04, 0.56, 0.94]}>
            <sphereGeometry args={[0.072, 22, 16]} />
            <meshStandardMaterial map={actionKamenTex} roughness={0.52} />
          </mesh>
          {/* Cartoon Buri-Buri booty cheeks — ONLY visible during the nungging dance! */}
          <group ref={bootyRef} visible={false}>
            <mesh position={[-0.031, 0.022, -0.052]} scale={[1.1, 1.0, 1.04]} castShadow>
              <sphereGeometry args={[0.035, 16, 14]} />
              <meshStandardMaterial color="#fef08a" roughness={0.42} />
            </mesh>
            <mesh position={[0.031, 0.022, -0.052]} scale={[1.1, 1.0, 1.04]} castShadow>
              <sphereGeometry args={[0.035, 16, 14]} />
              <meshStandardMaterial color="#fef08a" roughness={0.42} />
            </mesh>
          </group>

          <group ref={legLRef} position={[-0.038, -0.038, 0]}>
            <mesh position={[0, -0.022, 0]} castShadow>
              <cylinderGeometry args={[0.019, 0.016, 0.046, 14]} />
              <meshStandardMaterial color="#fcd5b5" roughness={0.45} />
            </mesh>
            <mesh position={[0, -0.052, 0]} castShadow>
              <cylinderGeometry args={[0.017, 0.017, 0.026, 14]} />
              <meshStandardMaterial color="#ffffff" roughness={0.45} />
            </mesh>
            <mesh position={[0, -0.072, 0.014]} scale={[1.0, 0.62, 1.52]} castShadow>
              <sphereGeometry args={[0.023, 14, 10]} />
              <meshStandardMaterial color="#facc15" roughness={0.35} />
            </mesh>
          </group>

          <group ref={legRRef} position={[0.038, -0.038, 0]}>
            <mesh position={[0, -0.022, 0]} castShadow>
              <cylinderGeometry args={[0.019, 0.016, 0.046, 14]} />
              <meshStandardMaterial color="#fcd5b5" roughness={0.45} />
            </mesh>
            <mesh position={[0, -0.052, 0]} castShadow>
              <cylinderGeometry args={[0.017, 0.017, 0.026, 14]} />
              <meshStandardMaterial color="#ffffff" roughness={0.45} />
            </mesh>
            <mesh position={[0, -0.072, 0.014]} scale={[1.0, 0.62, 1.52]} castShadow>
              <sphereGeometry args={[0.023, 14, 10]} />
              <meshStandardMaterial color="#facc15" roughness={0.35} />
            </mesh>
          </group>

          {/* Upper Body nested INSIDE hipRef at waist (y = 0.008) so torso & shorts stay 100% locked together! */}
          <group ref={upperBodyRef} position={[0, 0.008, 0]}>
            {/* Smooth Flared Nendoroid Shirt (player color!) */}
            <mesh position={[0, 0, 0]} geometry={shinShirtGeo} castShadow>
              <meshStandardMaterial color={color} roughness={0.4} />
            </mesh>

            {/* ==================== BLACK & NAVY JAPANESE RANDOSERU BACKPACK ==================== */}
            <group position={[0, 0.078, -0.082]}>
              {/* Main glossy black leather Randoseru box */}
              <mesh castShadow>
                <boxGeometry args={[0.104, 0.116, 0.052]} />
                <meshStandardMaterial color="#141418" roughness={0.28} metalness={0.14} />
              </mesh>
              {/* Smooth curved top flap */}
              <mesh position={[0, 0.054, -0.004]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.026, 0.026, 0.106, 16]} />
                <meshStandardMaterial color="#1f2026" roughness={0.26} metalness={0.15} />
              </mesh>
              <mesh position={[0, -0.004, -0.027]} castShadow>
                <boxGeometry args={[0.106, 0.106, 0.01]} />
                <meshStandardMaterial color="#1f2026" roughness={0.26} metalness={0.15} />
              </mesh>
              {/* Subtle blue-navy Randoseru trim piping on sides (matches reference!) */}
              {[-0.053, 0.053].map((sx, idx) => (
                <mesh key={`trim-${idx}`} position={[sx, 0.018, 0.002]}>
                  <boxGeometry args={[0.004, 0.012, 0.046]} />
                  <meshStandardMaterial color="#2563eb" roughness={0.4} />
                </mesh>
              ))}
              {/* Top carrying handle loop */}
              <mesh position={[0, 0.076, 0.012]} rotation={[0.2, 0, 0]}>
                <torusGeometry args={[0.018, 0.0045, 8, 14, Math.PI]} />
                <meshStandardMaterial color="#18181b" roughness={0.35} />
              </mesh>
              {/* Twin silver bottom rivets & silver side hook */}
              {[-0.026, 0.026].map((rx, idx) => (
                <mesh key={`riv-${idx}`} position={[rx, -0.044, -0.033]}>
                  <cylinderGeometry args={[0.0055, 0.0055, 0.005, 10]} />
                  <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.2} />
                </mesh>
              ))}
              <mesh position={[0.055, 0.006, 0.004]}>
                <torusGeometry args={[0.007, 0.0022, 8, 12]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
              </mesh>
              {/* SLEEK BODY-HUGGING SHOULDER STRAPS wrapping neatly over shoulders & down front chest */}
              <mesh position={[-0.042, 0, 0]} geometry={randoseruStrapGeo} scale={[-1, 1, 1]} castShadow>
                <meshStandardMaterial color="#18181b" roughness={0.35} />
              </mesh>
              <mesh position={[0.042, 0, 0]} geometry={randoseruStrapGeo} castShadow>
                <meshStandardMaterial color="#18181b" roughness={0.35} />
              </mesh>
            </group>

            {/* Left Arm + Seamless Shoulder Cap + 1 Floating Balloon (idle only!) */}
            <group ref={armLRef} position={[-0.068, 0.122, 0]}>
              <mesh castShadow>
                <sphereGeometry args={[0.022, 12, 10]} />
                <meshStandardMaterial color={color} roughness={0.4} />
              </mesh>
              <mesh geometry={shinSleeveGeo} scale={[-1, 1, 1]} castShadow>
                <meshStandardMaterial color={color} roughness={0.4} />
              </mesh>
              <mesh position={[-0.082, -0.052, 0.018]} scale={[1.15, 0.95, 0.72]} castShadow>
                <sphereGeometry args={[0.021, 12, 10]} />
                <meshStandardMaterial color="#fcd5b5" roughness={0.45} />
              </mesh>
              {/* 1 Cute Glossy Balloon held clearly in FRONT of Shinchan's head (only visible while standing idle!) */}
              <group ref={balloonRef} position={[-0.084, -0.042, 0.032]} rotation={[-0.36, 0, 0.16]}>
                {/* Thin balloon string */}
                <mesh position={[0, 0.12, 0]}>
                  <cylinderGeometry args={[0.0022, 0.0022, 0.24, 6]} />
                  <meshStandardMaterial color="#e2e8f0" roughness={0.6} />
                </mesh>
                {/* Balloon knot */}
                <mesh position={[0, 0.242, 0]}>
                  <coneGeometry args={[0.01, 0.014, 8]} />
                  <meshStandardMaterial color="#38bdf8" roughness={0.22} />
                </mesh>
                {/* Glossy sky-blue & white-shine balloon body */}
                <mesh position={[0, 0.305, 0]} scale={[0.92, 1.12, 0.92]} castShadow>
                  <sphereGeometry args={[0.064, 18, 16]} />
                  <meshStandardMaterial color="#38bdf8" roughness={0.14} metalness={0.08} />
                </mesh>
                <mesh position={[-0.022, 0.335, 0.042]} scale={[0.55, 1.0, 0.35]} rotation={[0, 0, 0.35]}>
                  <sphereGeometry args={[0.016, 10, 8]} />
                  <meshBasicMaterial color="#ffffff" transparent opacity={0.75} />
                </mesh>
              </group>
            </group>

            {/* Right Arm + Seamless Shoulder Cap + Iconic Chocobi Snack Box (idle only!) */}
            <group ref={armRRef} position={[0.068, 0.122, 0]}>
              <mesh castShadow>
                <sphereGeometry args={[0.022, 12, 10]} />
                <meshStandardMaterial color={color} roughness={0.4} />
              </mesh>
              <mesh geometry={shinSleeveGeo} castShadow>
                <meshStandardMaterial color={color} roughness={0.4} />
              </mesh>
              <mesh position={[0.082, -0.052, 0.018]} scale={[1.15, 0.95, 0.72]} castShadow>
                <sphereGeometry args={[0.021, 12, 10]} />
                <meshStandardMaterial color="#fcd5b5" roughness={0.45} />
              </mesh>
              {/* Iconic green hexagonal Chocobi biscuit box held in Shinchan's right hand! */}
              <group ref={chocobiRef} position={[0.098, -0.038, 0.036]} rotation={[0.25, -0.35, -0.18]}>
                <mesh castShadow>
                  <cylinderGeometry args={[0.032, 0.032, 0.072, 6]} />
                  <meshStandardMaterial map={chocobiTex} roughness={0.38} />
                </mesh>
                <mesh position={[0, 0.037, 0]}>
                  <cylinderGeometry args={[0.032, 0.032, 0.005, 6]} />
                  <meshStandardMaterial color="#facc15" roughness={0.35} />
                </mesh>
              </group>
            </group>

            {/* Proportionally balanced Shinchan head (scaled neatly to match torso) */}
            <group ref={shinHeadRef} position={[0, 0.242, 0.005]} scale={0.86}>
              <mesh geometry={shinHeadGeo} castShadow>
                <meshStandardMaterial map={shinFaceTex} roughness={0.42} />
              </mesh>
              {/* 3D Sculpted Glossy Raised Black Eyebrows */}
              <mesh
                geometry={shinBrowGeo}
                position={[-0.044, 0.068, 0.102]}
                rotation={[0.08, -0.26, 0.14]}
                castShadow
              >
                <meshStandardMaterial color="#111827" roughness={0.22} metalness={0.1} />
              </mesh>
              <mesh
                geometry={shinBrowGeo}
                position={[0.044, 0.068, 0.102]}
                rotation={[0.08, 0.26, -0.14]}
                scale={[-1, 1, 1]}
                castShadow
              >
                <meshStandardMaterial color="#111827" roughness={0.22} metalness={0.1} />
              </mesh>
              {/* Smooth cute ears tucked cleanly on slimmer head sides */}
              <mesh position={[-0.126, -0.014, -0.006]} scale={[0.72, 1.05, 0.65]} castShadow>
                <sphereGeometry args={[0.034, 14, 12]} />
                <meshStandardMaterial color="#fcd5b5" roughness={0.45} />
              </mesh>
              <mesh position={[0.126, -0.014, -0.006]} scale={[0.72, 1.05, 0.65]} castShadow>
                <sphereGeometry args={[0.034, 14, 12]} />
                <meshStandardMaterial color="#fcd5b5" roughness={0.45} />
              </mesh>
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}

export function TokenModel({
  shape,
  color,
  motionRef,
}: {
  shape: TokenShape
  color: string
  motionRef?: MutableRefObject<TokenMotionState>
}) {
  if (shape === 'crown') {
    return <CrownTokenModel color={color} motionRef={motionRef} />
  }

  if (shape === 'rocket') {
    return <RocketTokenModel color={color} motionRef={motionRef} />
  }

  if (shape === 'car') {
    return <CarTokenModel color={color} motionRef={motionRef} />
  }

  if (shape === 'ship') {
    return <ShipTokenModel color={color} motionRef={motionRef} />
  }

  if (shape === 'plane') {
    return <PlaneTokenModel color={color} motionRef={motionRef} />
  }

  if (shape === 'gem') {
    return <GemTokenModel color={color} motionRef={motionRef} />
  }

  if (shape === 'cat') {
    return <CatTokenModel color={color} motionRef={motionRef} />
  }

  if (shape === 'turban') {
    return <TurbanTokenModel color={color} motionRef={motionRef} />
  }

  if (shape === 'mouse') {
    return <MouseTokenModel color={color} motionRef={motionRef} />
  }

  if (shape === 'pig') {
    return <PigTokenModel color={color} motionRef={motionRef} />
  }

  if (shape === 'caping') {
    return <CapingTokenModel color={color} motionRef={motionRef} />
  }

  if (shape === 'cowboy') {
    return <CowboyTokenModel color={color} motionRef={motionRef} />
  }

  if (shape === 'barbie') {
    return <BarbieTokenModel color={color} motionRef={motionRef} />
  }

  if (shape === 'lion') {
    return <LionTokenModel color={color} motionRef={motionRef} />
  }

  if (shape === 'monkey') {
    return <MonkeyTokenModel color={color} motionRef={motionRef} />
  }

  if (shape === 'supra') {
    return <SupraGeterTokenModel color={color} motionRef={motionRef} />
  }

  if (shape === 'shinchan') {
    return <ShinchanShiroTokenModel color={color} motionRef={motionRef} />
  }

  if (shape === 'elephant') {
    return <ElephantTokenModel color={color} motionRef={motionRef} />
  }

  // Default: top hat (sculpted velvet magician top hat with curved brim & golden buckle)
  return <HatTokenModel color={color} motionRef={motionRef} />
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
  const boardPreset = useGameStore((s) => s.game?.config?.boardPreset ?? 'standard_40')
  const boardSize = getBoardSize(boardPreset)
  const emote = useGameStore((s) => s.playerEmotes[player.id])
  const groupRef = useRef<THREE.Group>(null)
  const haloRef = useRef<THREE.Mesh>(null)
  const [targetX, targetZ] = getTokenWorldTarget(visualTileId, slotIndex, boardSize)
  const currentPosRef = useRef(new THREE.Vector3(targetX, 0.25, targetZ))
  const hopProgressRef = useRef(1)
  const lastTargetRef = useRef(`${targetX.toFixed(2)},${targetZ.toFixed(2)}`)
  const wasBankruptRef = useRef(player.bankrupt)
  const bankruptElapsedRef = useRef<number | null>(null)
  const bankruptOriginRef = useRef(new THREE.Vector3(targetX, 0.25, targetZ))
  const bankruptDirRef = useRef(new THREE.Vector2(1, 0))
  const [showBankruptBubble, setShowBankruptBubble] = useState(false)

  useEffect(() => {
    let bubbleTimer: ReturnType<typeof setTimeout> | null = null
    if (!wasBankruptRef.current && player.bankrupt) {
      bankruptElapsedRef.current = 0
      bankruptOriginRef.current.copy(currentPosRef.current)
      const ox = currentPosRef.current.x
      const oz = currentPosRef.current.z
      const len = Math.hypot(ox, oz)
      if (len > 0.1) {
        bankruptDirRef.current.set(ox / len, oz / len)
      } else {
        const ang = slotIndex * 1.15
        bankruptDirRef.current.set(Math.cos(ang), Math.sin(ang))
      }
      setShowBankruptBubble(true)
      bubbleTimer = setTimeout(() => setShowBankruptBubble(false), 1650)
    } else if (wasBankruptRef.current && !player.bankrupt) {
      bankruptElapsedRef.current = null
      setShowBankruptBubble(false)
    }
    wasBankruptRef.current = player.bankrupt
    return () => {
      if (bubbleTimer) clearTimeout(bubbleTimer)
    }
  }, [player.bankrupt, slotIndex])

  const motionRef = useRef<TokenMotionState>({
    dx: 0,
    dz: 0,
    dist: 0,
    isMoving: false,
    moveBlend: 0,
    hopProgress: 1,
    isCurrentTurn,
    inJail: player.inJail,
    bankrupt: player.bankrupt,
    slotSeed: slotIndex * 1.37,
  })

  useFrame((state, delta) => {
    const group = groupRef.current
    if (!group) return

    const dt = Math.min(delta, 0.1)
    const {
      activeTokenMove: activeMove,
      activeAirportFlight: activeFlight,
      game: liveGame,
    } = useGameStore.getState()

    // Dramatic bankruptcy launch animation (tremble -> skyward spin yeet off the board!)
    if (player.bankrupt) {
      const elapsed = bankruptElapsedRef.current
      if (elapsed === null || elapsed >= 2.2) {
        group.visible = false
        return
      }
      const nextT = elapsed + dt
      bankruptElapsedRef.current = nextT
      group.visible = true
      if (haloRef.current) haloRef.current.visible = false

      const orig = bankruptOriginRef.current
      if (nextT < 0.45) {
        const shake = Math.sin(nextT * 58) * 0.14
        const swell = 1 + Math.sin(nextT * 24) * 0.14
        group.position.set(orig.x + shake, 0.25 + Math.abs(shake) * 0.4, orig.z - shake * 0.8)
        group.rotation.set(shake * 1.4, 0, -shake * 2.2)
        group.scale.setScalar(swell)
      } else {
        const u = Math.min(1, (nextT - 0.45) / 1.7)
        const dir = bankruptDirRef.current
        const flyDist = u * 16.5
        const flyY = 0.25 + 11.8 * u - 5.4 * u * u
        group.position.set(orig.x + dir.x * flyDist, flyY, orig.z + dir.y * flyDist)
        group.rotation.set(u * Math.PI * 5.2, u * Math.PI * 6.8, u * Math.PI * 5.8)
        group.scale.setScalar(Math.max(0.04, 1 - Math.pow(u, 2.1)))
      }
      return
    }

    // Hide standard board tokens during Game Over since champions stand on the 3D Victory Podium
    if (liveGame.phase === 'game_over') {
      group.visible = false
      return
    }

    if (activeFlight && activeFlight.playerId === player.id) {
      const f = sampleAirportFlightFrame(activeFlight, performance.now(), boardSize)
      group.visible = f.tokenVisible
      currentPosRef.current.set(f.tokenX, 0.25, f.tokenZ)
      const isMovingInFlight = f.stage === 'boarding' || f.stage === 'disembark'
      const m = motionRef.current
      m.dx = isMovingInFlight ? f.tokenX - group.position.x : 0
      m.dz = isMovingInFlight ? f.tokenZ - group.position.z : 0
      m.dist = Math.hypot(m.dx, m.dz)
      m.isMoving = isMovingInFlight
      m.moveBlend = isMovingInFlight ? 1 : 0
      m.hopProgress = f.progress
      m.isCurrentTurn = isCurrentTurn
      m.inJail = player.inJail
      m.bankrupt = player.bankrupt
      m.slotSeed = slotIndex * 1.37

      group.position.set(f.tokenX, f.tokenY, f.tokenZ)
      group.scale.setScalar(Math.max(0.001, f.tokenScale))
      group.rotation.z = 0
      if (f.progress >= 0.77) {
        const [tx1, tz1] = getTokenWorldTarget(activeFlight.toTileId, slotIndex, boardSize)
        lastTargetRef.current = `${tx1.toFixed(2)},${tz1.toFixed(2)}`
        hopProgressRef.current = 1
      }
      if (haloRef.current) {
        haloRef.current.visible = f.tokenVisible && f.stage === 'approach'
      }
      return
    }

    group.visible = true
    if (haloRef.current) haloRef.current.visible = true

    let dx = 0
    let dz = 0
    let dist = 0
    let isMoving = false
    let hopY = 0

    if (activeMove && activeMove.playerId === player.id && activeMove.steps !== 0) {
      // Linear continuous interpolation across all tiles in the move so speed stays constant without per-tile braking
      const totalSteps = Math.abs(activeMove.steps)
      const dir = activeMove.steps >= 0 ? 1 : -1
      const elapsedMs = Math.max(0, performance.now() - activeMove.startedAt)
      const u = Math.min(totalSteps, elapsedMs / Math.max(1, activeMove.stepMs))
      const idx0 = Math.min(totalSteps - 1, Math.floor(u))
      const idx1 = idx0 + 1
      const frac = Math.min(1, Math.max(0, u - idx0))

      const tile0 = (((activeMove.from + idx0 * dir) % boardSize) + boardSize) % boardSize
      const tile1 = (((activeMove.from + idx1 * dir) % boardSize) + boardSize) % boardSize
      const [x0, z0] = getTokenWorldTarget(tile0, slotIndex, boardSize)
      const [x1, z1] = getTokenWorldTarget(tile1, slotIndex, boardSize)

      currentPosRef.current.x = THREE.MathUtils.lerp(x0, x1, frac)
      currentPosRef.current.z = THREE.MathUtils.lerp(z0, z1, frac)

      if (totalSteps - u > 0.005) {
        dx = x1 - x0
        dz = z1 - z0
        dist = Math.hypot(dx, dz)
        isMoving = true
        hopProgressRef.current = frac
        hopY = Math.sin(frac * Math.PI) * 0.55
      } else {
        hopProgressRef.current = 1
      }
    } else {
      const key = `${targetX.toFixed(2)},${targetZ.toFixed(2)}`
      if (key !== lastTargetRef.current) {
        lastTargetRef.current = key
        hopProgressRef.current = 0
      }

      const lerpSpeed = 1 - Math.exp(-9 * dt)
      currentPosRef.current.x = THREE.MathUtils.lerp(currentPosRef.current.x, targetX, lerpSpeed)
      currentPosRef.current.z = THREE.MathUtils.lerp(currentPosRef.current.z, targetZ, lerpSpeed)

      dx = targetX - currentPosRef.current.x
      dz = targetZ - currentPosRef.current.z
      dist = Math.hypot(dx, dz)
      isMoving = dist > 0.03
      if (isMoving) {
        hopProgressRef.current = Math.min(1, hopProgressRef.current + dt * 4.2)
        hopY = Math.sin(hopProgressRef.current * Math.PI) * 0.55
      } else {
        hopProgressRef.current = 1
      }
    }

    const m = motionRef.current
    m.dx = dx
    m.dz = dz
    m.dist = dist
    m.isMoving = isMoving
    m.moveBlend = THREE.MathUtils.lerp(
      m.moveBlend,
      isMoving ? 1 : 0,
      1 - Math.exp((isMoving ? -10 : -5.5) * dt),
    )
    m.hopProgress = hopProgressRef.current
    m.isCurrentTurn = isCurrentTurn
    m.inJail = player.inJail
    m.bankrupt = player.bankrupt
    m.slotSeed = slotIndex * 1.37

    // Proximity detection for Shinchan:
    // - Same tile (dist === 0) -> taunt with Buri-Buri nungging!
    // - 1 tile ahead or behind (dist === 1) -> turn & offer Chocobi ("Mau jajanan ku ga?")!
    if (player.token === 'shinchan' && !player.bankrupt && !isMoving) {
      const storeState = useGameStore.getState()
      const myTile = storeState.visualPositions[player.id] ?? player.position
      let foundSameTile = false
      let foundAdjacent = false
      let nearestYaw = 0
      let bestWorldDistSq = Infinity
      storeState.game.players.forEach((other, otherIdx) => {
        if (other.id === player.id || other.bankrupt) return
        const otherTile = storeState.visualPositions[other.id] ?? other.position
        const rawDiff = Math.abs(myTile - otherTile)
        const circularDist = Math.min(rawDiff, boardSize - rawDiff)
        if (circularDist === 0) {
          foundSameTile = true
        } else if (circularDist === 1) {
          const [ox, oz] = getTokenWorldTarget(otherTile, otherIdx, boardSize)
          const ndx = ox - currentPosRef.current.x
          const ndz = oz - currentPosRef.current.z
          const d2 = ndx * ndx + ndz * ndz
          if (d2 < bestWorldDistSq) {
            bestWorldDistSq = d2
            foundAdjacent = true
            nearestYaw = d2 > 0.0001 ? Math.atan2(ndx, ndz) : 0
          }
        }
      })
      m.hasSameTilePlayer = foundSameTile
      m.hasNearbyPlayer = !foundSameTile && foundAdjacent
      m.nearbyTargetYaw = nearestYaw
    } else {
      m.hasSameTilePlayer = false
      m.hasNearbyPlayer = false
    }

    const hasCustomMotion = CUSTOM_MOTION_TOKENS.has(player.token)
    const idleBob =
      !hasCustomMotion && isCurrentTurn && !player.bankrupt
        ? Math.sin(state.clock.elapsedTime * 4) * 0.04
        : 0
    const appliedHopY = hasCustomMotion ? 0 : hopY
    group.position.set(currentPosRef.current.x, 0.25 + appliedHopY + idleBob, currentPosRef.current.z)

    if (player.bankrupt) {
      group.scale.setScalar(0.55)
      group.rotation.z = 0.65
    } else {
      group.scale.setScalar(1)
      group.rotation.set(0, 0, 0)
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
      {!player.bankrupt && (
        <MythicPawnAura3D diceSkin={player.diceSkin} isCurrentTurn={isCurrentTurn} />
      )}
      {player.inJail && !player.bankrupt && <JailCage3D />}
      {!CUSTOM_MOTION_TOKENS.has(player.token) && (
        <HopParticles triggerKey={`${visualTileId}`} color={player.color} />
      )}
      <TokenModel shape={player.token} color={player.color} motionRef={motionRef} />
      {showBankruptBubble && (
        <Html
          position={[0, 1.38, 0]}
          center
          zIndexRange={[30, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div className="whitespace-nowrap rounded-2xl border-2 border-rose-200 bg-gradient-to-r from-rose-600 to-red-600 px-3 py-1 font-display text-xs font-black text-white shadow-[0_6px_20px_rgba(244,63,94,0.75)]">
            💀 BANGKRUT!!
          </div>
        </Html>
      )}
      {emote && !player.bankrupt && (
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
