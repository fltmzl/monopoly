import type RAPIER_NS from '@dimforge/rapier3d-compat'
import * as THREE from 'three'

export interface DiceFramePose {
  p1: [number, number, number]
  q1: [number, number, number, number]
  p2: [number, number, number]
  q2: [number, number, number, number]
}

export interface DiceSimulationResult {
  frames: DiceFramePose[]
  durationMs: number
  visualOffset1: [number, number, number, number]
  visualOffset2: [number, number, number, number]
  impactTimesMs: { timeMs: number; intensity: number }[]
}

const FACE_NORMALS: Record<number, THREE.Vector3> = {
  1: new THREE.Vector3(0, 1, 0),
  6: new THREE.Vector3(0, -1, 0),
  2: new THREE.Vector3(0, 0, 1),
  5: new THREE.Vector3(0, 0, -1),
  3: new THREE.Vector3(1, 0, 0),
  4: new THREE.Vector3(-1, 0, 0),
}

const CARDINAL_AXES = [
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(-1, 0, 0),
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, -1, 0),
  new THREE.Vector3(0, 0, 1),
  new THREE.Vector3(0, 0, -1),
]

let rapierInitPromise: Promise<void> | null = null
let rapierReady = false
let rapierMod: typeof RAPIER_NS | null = null

export function ensureRapierReady(): Promise<void> {
  if (rapierReady) return Promise.resolve()
  if (!rapierInitPromise) {
    rapierInitPromise = import('@dimforge/rapier3d-compat').then(async (mod) => {
      const api = (mod.default ?? mod) as typeof RAPIER_NS
      await api.init()
      rapierMod = api
      rapierReady = true
    })
  }
  return rapierInitPromise
}

function seededRand(seed: number): () => number {
  let s = (seed * 1664525 + 1013904223) >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function computeFaceAlignQuaternion(
  targetValue: number,
  landedBodyQuat: THREE.Quaternion,
): [number, number, number, number] {
  const worldUpInLocal = new THREE.Vector3(0, 1, 0).applyQuaternion(
    landedBodyQuat.clone().invert(),
  )

  let bestAxis = CARDINAL_AXES[2]
  let bestDot = -Infinity
  for (const axis of CARDINAL_AXES) {
    const d = worldUpInLocal.dot(axis)
    if (d > bestDot) {
      bestDot = d
      bestAxis = axis
    }
  }

  const desiredAxis = FACE_NORMALS[targetValue] ?? FACE_NORMALS[1]
  const q = new THREE.Quaternion()
  if (desiredAxis.dot(bestAxis) < -0.99) {
    const ortho =
      Math.abs(desiredAxis.x) < 0.5
        ? new THREE.Vector3(1, 0, 0)
        : new THREE.Vector3(0, 1, 0)
    q.setFromAxisAngle(ortho, Math.PI)
  } else {
    q.setFromUnitVectors(desiredAxis, bestAxis)
  }

  return [q.x, q.y, q.z, q.w]
}

export function simulateRapierDiceRoll(
  targetDice: [number, number],
  rollPower: number,
  seed: number,
): DiceSimulationResult | null {
  if (!rapierReady || !rapierMod) return null
  const RAPIER = rapierMod

  const rand = seededRand(seed + targetDice[0] * 17 + targetDice[1] * 31)
  const power = Math.max(0.2, Math.min(1, rollPower))
  const world = new RAPIER.World({ x: 0, y: -30, z: 0 })
  world.timestep = 1 / 60

  // Fixed courtyard floor & arena walls keeping dice inside central ocean courtyard
  const wallBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
  const restitution = 0.44 + power * 0.14
  const floorCol = RAPIER.ColliderDesc.cuboid(2.6, 0.1, 2.2)
    .setTranslation(0, 0.142, 1.5)
    .setRestitution(restitution)
    .setFriction(0.64)
  world.createCollider(floorCol, wallBody)

  const wallSpecs: [number, number, number, number, number, number][] = [
    [-1.85, 2.0, 1.5, 0.1, 2.2, 2.0],
    [1.85, 2.0, 1.5, 0.1, 2.2, 2.0],
    [0, 2.0, 0.35, 2.0, 2.2, 0.1],
    [0, 2.0, 2.65, 2.0, 2.2, 0.1],
    [0, 4.3, 1.5, 2.2, 0.1, 2.0],
  ]
  for (const [tx, ty, tz, hx, hy, hz] of wallSpecs) {
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        .setTranslation(tx, ty, tz)
        .setRestitution(0.55)
        .setFriction(0.35),
      wallBody,
    )
  }

  const spawnY1 = 1.9 + power * 1.35
  const spawnY2 = 2.05 + power * 1.4
  const velScale = 0.7 + power * 1.75
  const spinScale = 0.75 + power * 1.85

  const makeDieBody = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    ax: number,
    ay: number,
    az: number,
  ) => {
    const desc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setLinvel(vx, vy, vz)
      .setAngvel({ x: ax, y: ay, z: az })
      .setLinearDamping(0.28)
      .setAngularDamping(0.42)
    const body = world.createRigidBody(desc)
    const col = RAPIER.ColliderDesc.cuboid(0.28, 0.28, 0.28)
      .setRestitution(restitution)
      .setFriction(0.62)
      .setDensity(1.5)
    world.createCollider(col, body)
    return body
  }

  const b1 = makeDieBody(
    -0.85 - power * 0.35 + (rand() - 0.5) * 0.25,
    spawnY1,
    1.2 + (rand() - 0.5) * 0.3,
    (2.1 + rand() * 0.8) * velScale,
    0.7 + power * 1.6,
    (0.6 + (rand() - 0.3) * 0.9) * velScale,
    (12 + rand() * 7) * spinScale,
    (9 + rand() * 6) * spinScale,
    (11 + rand() * 6) * spinScale,
  )

  const b2 = makeDieBody(
    0.85 + power * 0.35 + (rand() - 0.5) * 0.25,
    spawnY2,
    1.8 + (rand() - 0.5) * 0.3,
    -(2.1 + rand() * 0.8) * velScale,
    0.9 + power * 1.7,
    -(0.5 + (rand() - 0.3) * 0.9) * velScale,
    -(11 + rand() * 7) * spinScale,
    (10 + rand() * 6) * spinScale,
    -(10 + rand() * 6) * spinScale,
  )

  const frames: DiceFramePose[] = []
  const impactTimesMs: { timeMs: number; intensity: number }[] = []
  const maxSteps = 210
  let prevVy1 = b1.linvel().y
  let prevVy2 = b2.linvel().y
  const tmpQuat = new THREE.Quaternion()
  const tmpVec = new THREE.Vector3()

  const isFlatOnFloor = (body: RAPIER_NS.RigidBody): boolean => {
    const r = body.rotation()
    tmpQuat.set(r.x, r.y, r.z, r.w)
    tmpVec.set(0, 1, 0).applyQuaternion(tmpQuat.invert())
    let best = 0
    for (const axis of CARDINAL_AXES) {
      best = Math.max(best, tmpVec.dot(axis))
    }
    return best > 0.985 && body.translation().y < 0.56
  }

  const speedSq = (v: { x: number; y: number; z: number }) =>
    v.x * v.x + v.y * v.y + v.z * v.z

  for (let step = 0; step < maxSteps; step += 1) {
    const t1 = b1.translation()
    const r1 = b1.rotation()
    const t2 = b2.translation()
    const r2 = b2.rotation()

    frames.push({
      p1: [t1.x, t1.y, t1.z],
      q1: [r1.x, r1.y, r1.z, r1.w],
      p2: [t2.x, t2.y, t2.z],
      q2: [r2.x, r2.y, r2.z, r2.w],
    })

    world.step()

    const v1 = b1.linvel()
    const v2 = b2.linvel()
    if (prevVy1 < -1.6 && v1.y > 0.35) {
      impactTimesMs.push({
        timeMs: Math.round((step + 1) * (1000 / 60)),
        intensity: Math.min(1, Math.abs(prevVy1) / 10),
      })
    }
    if (prevVy2 < -1.6 && v2.y > 0.35) {
      impactTimesMs.push({
        timeMs: Math.round((step + 1) * (1000 / 60)),
        intensity: Math.min(1, Math.abs(prevVy2) / 10),
      })
    }
    prevVy1 = v1.y
    prevVy2 = v2.y

    if (step === 150 && (!isFlatOnFloor(b1) || !isFlatOnFloor(b2))) {
      // Prevent rare balanced/cocked edge states by adding a slight nudge
      if (!isFlatOnFloor(b1)) b1.setLinvel({ x: 0.5, y: 0.4, z: -0.4 }, true)
      if (!isFlatOnFloor(b2)) b2.setLinvel({ x: -0.5, y: 0.4, z: 0.4 }, true)
    }

    if (step >= 26) {
      const settled1 =
        speedSq(v1) < 0.0025 && speedSq(b1.angvel()) < 0.008 && isFlatOnFloor(b1)
      const settled2 =
        speedSq(v2) < 0.0025 && speedSq(b2.angvel()) < 0.008 && isFlatOnFloor(b2)
      if (settled1 && settled2) {
        const ft1 = b1.translation()
        const fr1 = b1.rotation()
        const ft2 = b2.translation()
        const fr2 = b2.rotation()
        frames.push({
          p1: [ft1.x, ft1.y, ft1.z],
          q1: [fr1.x, fr1.y, fr1.z, fr1.w],
          p2: [ft2.x, ft2.y, ft2.z],
          q2: [fr2.x, fr2.y, fr2.z, fr2.w],
        })
        break
      }
    }
  }

  const last = frames[frames.length - 1]
  const landedQ1 = new THREE.Quaternion(last.q1[0], last.q1[1], last.q1[2], last.q1[3])
  const landedQ2 = new THREE.Quaternion(last.q2[0], last.q2[1], last.q2[2], last.q2[3])

  const visualOffset1 = computeFaceAlignQuaternion(targetDice[0], landedQ1)
  const visualOffset2 = computeFaceAlignQuaternion(targetDice[1], landedQ2)

  world.free()

  return {
    frames,
    durationMs: Math.round((frames.length / 60) * 1000),
    visualOffset1,
    visualOffset2,
    impactTimesMs,
  }
}
