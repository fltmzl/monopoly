import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import { useGameStore } from '../store/gameStore'
import { getBoardSize } from '../engine'
import { sampleAirportFlightFrame } from './AirportFlight3DFX'
import { getTileTransforms, getTokenWorldTarget } from './boardLayout'

const ISO_POSITION = new THREE.Vector3(10.5, 13.0, 11.5)
const ORIGIN_TARGET = new THREE.Vector3(0, 0, 0)
const DICE_TARGET = new THREE.Vector3(0, 0.35, 1.35)
const DICE_CAM_POS = new THREE.Vector3(6.0, 8.8, 7.8)

function getForwardStepDir(tileId: number, boardSize: number): [number, number] {
  const transforms = getTileTransforms(boardSize)
  const cur = transforms[tileId] ?? transforms[0]
  const next = transforms[(tileId + 1) % boardSize] ?? transforms[1]
  const dx = next.x - cur.x
  const dz = next.z - cur.z
  const len = Math.hypot(dx, dz) || 1
  return [dx / len, dz / len]
}

export function CameraRig() {
  const controlsRef = useRef<OrbitControlsImpl>(null)
  const { camera, size } = useThree()
  const cameraMode = useGameStore((s) => s.cameraMode)
  const cameraResetNonce = useGameStore((s) => s.cameraResetNonce)
  const boardPreset = useGameStore((s) => s.game?.config?.boardPreset ?? 'standard_40')
  const boardSize = getBoardSize(boardPreset)
  const boardScale = boardSize >= 56 ? 1.26 : 1
  const rentImpactId = useGameStore((s) => (s.rentImpact?.isHeavy ? s.rentImpact.id : 0))

  const aspect = size.width / Math.max(1, size.height)
  const isPortrait = aspect < 0.95
  const portraitDistScale = isPortrait
    ? Math.min(1.55, Math.max(1.12, 0.95 / Math.max(0.55, aspect)))
    : 1
  const isoDistScale = portraitDistScale * boardScale

  const desiredCamRef = useRef(new THREE.Vector3().copy(ISO_POSITION))
  const desiredTargetRef = useRef(new THREE.Vector3().copy(ORIGIN_TARGET))
  const smoothForwardRef = useRef(new THREE.Vector2(-1, 0))
  const freeResettingRef = useRef(false)
  const portraitInitAppliedRef = useRef(false)
  const shakeRef = useRef(0)
  const prevShakeOffsetRef = useRef(new THREE.Vector3())

  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov = isPortrait
        ? Math.round(Math.min(58, 42 + (1 - Math.max(0.42, aspect)) * 28))
        : 42
      if (Math.abs(camera.fov - targetFov) > 0.5) {
        camera.fov = targetFov
        camera.updateProjectionMatrix()
      }
    }
    if (!portraitInitAppliedRef.current && cameraMode === 'free') {
      portraitInitAppliedRef.current = true
      if (isPortrait || boardScale > 1) {
        camera.position.copy(ISO_POSITION).multiplyScalar(isoDistScale)
        controlsRef.current?.update()
      }
    }
  }, [camera, aspect, isPortrait, isoDistScale, boardScale, cameraMode])

  useEffect(() => {
    if (rentImpactId > 0) {
      shakeRef.current = 1
    }
  }, [rentImpactId])

  useEffect(() => {
    if (cameraMode === 'free' && cameraResetNonce > 0) {
      freeResettingRef.current = true
    } else {
      freeResettingRef.current = false
    }
  }, [cameraMode, cameraResetNonce])

  useFrame((state, delta) => {
    const controls = controlsRef.current
    if (!controls) return

    // Undo previous frame shake impulse before computing mode movement so camera never drifts
    if (prevShakeOffsetRef.current.lengthSq() > 0) {
      camera.position.sub(prevShakeOffsetRef.current)
      prevShakeOffsetRef.current.set(0, 0, 0)
    }

    const applyShakeIfActive = () => {
      if (shakeRef.current <= 0) return
      shakeRef.current = Math.max(0, shakeRef.current - delta * 2.6)
      const amp = shakeRef.current * shakeRef.current * 0.14
      const t = state.clock.elapsedTime
      prevShakeOffsetRef.current.set(
        Math.sin(t * 48) * amp,
        Math.cos(t * 62) * amp * 0.85,
        Math.sin(t * 41 + 1.2) * amp,
      )
      camera.position.add(prevShakeOffsetRef.current)
      controls.update()
    }

    // Cinematic focus on the 3D Victory Podium during game_over
    const livePhase = useGameStore.getState().game.phase
    if (livePhase === 'game_over') {
      const k = Math.min(1, delta * 3.2)
      const swing = Math.sin(state.clock.elapsedTime * 0.38) * 0.52
      const dist = 7.6 * portraitDistScale
      desiredTargetRef.current.set(0, 1.55, 0)
      desiredCamRef.current.set(
        Math.sin(swing) * dist,
        4.4 * portraitDistScale,
        Math.cos(swing) * dist,
      )
      camera.position.lerp(desiredCamRef.current, k)
      controls.target.lerp(desiredTargetRef.current, k)
      controls.update()
      return
    }

    if (cameraMode === 'iso') {
      const k = Math.min(1, delta * 5.5)
      desiredCamRef.current.copy(ISO_POSITION).multiplyScalar(isoDistScale)
      camera.position.lerp(desiredCamRef.current, k)
      controls.target.lerp(ORIGIN_TARGET, k)
      controls.update()
      applyShakeIfActive()
      return
    }

    if (cameraMode === 'action') {
      const { isRollingDice, isAnimating, visualPositions, activeAirportFlight, game } =
        useGameStore.getState()
      const { players, currentPlayerIndex } = game
      const activeBoardSize = getBoardSize(game.config)
      if (activeAirportFlight) {
        const f = sampleAirportFlightFrame(activeAirportFlight, performance.now(), activeBoardSize)
        desiredTargetRef.current.set(
          f.planePos.x * 0.55,
          Math.max(0.35, f.planePos.y * 0.45),
          f.planePos.z * 0.55,
        )
        desiredCamRef.current.set(
          f.planePos.x * 0.55 + 9.2 * portraitDistScale,
          Math.max(10.5, f.planePos.y + 7.2) * portraitDistScale,
          f.planePos.z * 0.55 + 10.5 * portraitDistScale,
        )
      } else if (isRollingDice) {
        desiredTargetRef.current.copy(DICE_TARGET)
        desiredCamRef.current.copy(DICE_CAM_POS).multiplyScalar(portraitDistScale)
      } else {
        const currentPlayer = players[currentPlayerIndex]
        if (currentPlayer) {
          const tileId = visualPositions[currentPlayer.id] ?? currentPlayer.position
          const [wx, wz] = getTokenWorldTarget(tileId, currentPlayerIndex, activeBoardSize)
          const pull = isAnimating ? 0.5 : 0.25
          desiredTargetRef.current.set(wx * pull, 0.25, wz * pull)
          desiredCamRef.current.set(
            wx * pull + (isAnimating ? 7.2 : 9.2) * portraitDistScale,
            (isAnimating ? 9.8 : 11.8) * portraitDistScale,
            wz * pull + (isAnimating ? 8.2 : 10.2) * portraitDistScale,
          )
        } else {
          desiredTargetRef.current.copy(ORIGIN_TARGET)
          desiredCamRef.current.copy(ISO_POSITION).multiplyScalar(isoDistScale)
        }
      }

      const k = Math.min(1, delta * 4.5)
      camera.position.lerp(desiredCamRef.current, k)
      controls.target.lerp(desiredTargetRef.current, k)
      controls.update()
      applyShakeIfActive()
      return
    }

    if (cameraMode === 'tpp') {
      const { isRollingDice, isAnimating, visualPositions, activeAirportFlight, game } =
        useGameStore.getState()
      const { players, currentPlayerIndex } = game
      const activeBoardSize = getBoardSize(game.config)
      const activePlayer = players[currentPlayerIndex]
      if (activeAirportFlight) {
        const f = sampleAirportFlightFrame(activeAirportFlight, performance.now(), activeBoardSize)
        desiredTargetRef.current.set(f.planePos.x, f.planePos.y, f.planePos.z)
        desiredCamRef.current.set(
          f.planePos.x - f.planeForward.x * 4.5,
          f.planePos.y + 2.4,
          f.planePos.z - f.planeForward.z * 4.5,
        )
      } else if (activePlayer) {
        const tileId = visualPositions[activePlayer.id] ?? activePlayer.position
        const [wx, wz] = getTokenWorldTarget(tileId, currentPlayerIndex, activeBoardSize)
        const [rawFx, rawFz] = getForwardStepDir(tileId, activeBoardSize)
        const kDir = Math.min(1, delta * 7.5)
        smoothForwardRef.current.lerp(new THREE.Vector2(rawFx, rawFz), kDir).normalize()
        const fx = smoothForwardRef.current.x
        const fz = smoothForwardRef.current.y

        const inLen = Math.hypot(-wx, -wz) || 1
        const ix = -wx / inLen
        const iz = -wz / inLen

        if (isRollingDice) {
          desiredTargetRef.current.set(wx * 0.4 + fx * 1.3, 0.38, wz * 0.4 + fz * 1.3)
          desiredCamRef.current.set(wx - fx * 3.8 - ix * 1.15, 3.6, wz - fz * 3.8 - iz * 1.15)
        } else {
          const backDist = isAnimating ? 3.2 : 3.55
          const camHeight = isAnimating ? 2.35 : 2.55
          desiredTargetRef.current.set(wx + fx * 2.4 + ix * 1.15, 0.45, wz + fz * 2.4 + iz * 1.15)
          desiredCamRef.current.set(
            wx - fx * backDist - ix * 0.9,
            camHeight,
            wz - fz * backDist - iz * 0.9,
          )
        }
      } else {
        desiredTargetRef.current.copy(ORIGIN_TARGET)
        desiredCamRef.current.copy(ISO_POSITION)
      }

      const k = Math.min(1, delta * 5.2)
      camera.position.lerp(desiredCamRef.current, k)
      controls.target.lerp(desiredTargetRef.current, k)
      controls.update()
      applyShakeIfActive()
      return
    }

    // Free Orbit mode
    if (freeResettingRef.current) {
      const k = Math.min(1, delta * 5.5)
      desiredCamRef.current.copy(ISO_POSITION).multiplyScalar(isoDistScale)
      camera.position.lerp(desiredCamRef.current, k)
      controls.target.lerp(ORIGIN_TARGET, k)
      controls.update()
      if (camera.position.distanceTo(desiredCamRef.current) < 0.08) {
        freeResettingRef.current = false
      }
    }
    applyShakeIfActive()
  })

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      minDistance={cameraMode === 'tpp' ? 2.2 : 7.5}
      maxDistance={(isPortrait ? 38 : 28) * boardScale}
      maxPolarAngle={cameraMode === 'tpp' ? Math.PI / 2.1 : Math.PI / 2.25}
      minPolarAngle={0.25}
      enableRotate={cameraMode === 'free'}
      enablePan={cameraMode === 'free'}
      touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
      onStart={() => {
        freeResettingRef.current = false
      }}
    />
  )
}
