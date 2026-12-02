import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import { useGameStore } from '../store/gameStore'
import { getTokenWorldTarget } from './boardLayout'

const ISO_POSITION = new THREE.Vector3(10.5, 13.0, 11.5)
const ORIGIN_TARGET = new THREE.Vector3(0, 0, 0)
const DICE_TARGET = new THREE.Vector3(0, 0.35, 1.35)
const DICE_CAM_POS = new THREE.Vector3(6.0, 8.8, 7.8)

export function CameraRig() {
  const controlsRef = useRef<OrbitControlsImpl>(null)
  const { camera } = useThree()
  const cameraMode = useGameStore((s) => s.cameraMode)
  const cameraResetNonce = useGameStore((s) => s.cameraResetNonce)
  const isRollingDice = useGameStore((s) => s.isRollingDice)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const players = useGameStore((s) => s.game.players)
  const currentPlayerIndex = useGameStore((s) => s.game.currentPlayerIndex)
  const visualPositions = useGameStore((s) => s.visualPositions)

  const desiredCamRef = useRef(new THREE.Vector3().copy(ISO_POSITION))
  const desiredTargetRef = useRef(new THREE.Vector3().copy(ORIGIN_TARGET))
  const freeResettingRef = useRef(false)

  useEffect(() => {
    if (cameraMode === 'free' && cameraResetNonce > 0) {
      freeResettingRef.current = true
    } else {
      freeResettingRef.current = false
    }
  }, [cameraMode, cameraResetNonce])

  useFrame((_, delta) => {
    const controls = controlsRef.current
    if (!controls) return

    if (cameraMode === 'iso') {
      const k = Math.min(1, delta * 5.5)
      camera.position.lerp(ISO_POSITION, k)
      controls.target.lerp(ORIGIN_TARGET, k)
      controls.update()
      return
    }

    if (cameraMode === 'action') {
      if (isRollingDice) {
        desiredTargetRef.current.copy(DICE_TARGET)
        desiredCamRef.current.copy(DICE_CAM_POS)
      } else {
        const currentPlayer = players[currentPlayerIndex]
        if (currentPlayer) {
          const tileId = visualPositions[currentPlayer.id] ?? currentPlayer.position
          const [wx, wz] = getTokenWorldTarget(tileId, currentPlayerIndex)
          const pull = isAnimating ? 0.5 : 0.25
          desiredTargetRef.current.set(wx * pull, 0.25, wz * pull)
          desiredCamRef.current.set(
            wx * pull + (isAnimating ? 7.2 : 9.2),
            isAnimating ? 9.8 : 11.8,
            wz * pull + (isAnimating ? 8.2 : 10.2),
          )
        } else {
          desiredTargetRef.current.copy(ORIGIN_TARGET)
          desiredCamRef.current.copy(ISO_POSITION)
        }
      }

      const k = Math.min(1, delta * 4.5)
      camera.position.lerp(desiredCamRef.current, k)
      controls.target.lerp(desiredTargetRef.current, k)
      controls.update()
      return
    }

    // Free Orbit mode
    if (freeResettingRef.current) {
      const k = Math.min(1, delta * 5.5)
      camera.position.lerp(ISO_POSITION, k)
      controls.target.lerp(ORIGIN_TARGET, k)
      controls.update()
      if (camera.position.distanceTo(ISO_POSITION) < 0.08) {
        freeResettingRef.current = false
      }
    }
  })

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      minDistance={7.5}
      maxDistance={26}
      maxPolarAngle={Math.PI / 2.25}
      minPolarAngle={0.25}
      enableRotate={cameraMode === 'free'}
      enablePan={cameraMode === 'free'}
      onStart={() => {
        freeResettingRef.current = false
      }}
    />
  )
}
