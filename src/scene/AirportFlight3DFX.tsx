import { memo, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { getBoardSize } from '../engine'
import { useGameStore, type ActiveAirportFlight } from '../store/gameStore'
import { getTileTransforms, getTokenWorldTarget } from './boardLayout'

export type AirportFlightStage = 'approach' | 'boarding' | 'flight' | 'disembark' | 'depart'

export interface SampledAirportFlightFrame {
  progress: number
  stage: AirportFlightStage
  planePos: THREE.Vector3
  planeForward: THREE.Vector3
  planeRoll: number
  planeScale: number
  gearDeploy: number
  throttle: number
  beaconActive: boolean
  beaconPos: [number, number, number]
  tokenVisible: boolean
  tokenScale: number
  tokenX: number
  tokenY: number
  tokenZ: number
  stuntIntensity: number
}

const WORLD_UP = new THREE.Vector3(0, 1, 0)
const Z_AXIS = new THREE.Vector3(0, 0, 1)

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function easeOutQuad(t: number): number {
  const inv = 1 - clamp01(t)
  return 1 - inv * inv
}

function easeInCubic(t: number): number {
  const c = clamp01(t)
  return c * c * c
}

function easeInOutCubic(t: number): number {
  const c = clamp01(t)
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * clamp01(t)) - 1) / 2
}

/**
 * 256-entry pre-integrated flight velocity LUT for Phase 3:
 * - Smooth runway acceleration from standstill (0 -> 0.22)
 * - Gentle, steady slower-paced sky maneuver plateau (0.22 -> 0.78)
 * - Smooth deceleration into runway flare & touchdown (0.78 -> 1.00)
 */
const FLIGHT_LUT_SIZE = 256
const FLIGHT_PROGRESS_LUT: Float32Array = (() => {
  const lut = new Float32Array(FLIGHT_LUT_SIZE + 1)
  let acc = 0
  lut[0] = 0
  for (let i = 1; i <= FLIGHT_LUT_SIZE; i += 1) {
    const tMid = (i - 0.5) / FLIGHT_LUT_SIZE
    let v = 1
    if (tMid < 0.22) {
      v = 0.06 + 0.94 * easeInOutSine(tMid / 0.22)
    } else if (tMid > 0.78) {
      v = 0.06 + 0.94 * easeInOutSine((1 - tMid) / 0.22)
    } else {
      const midFrac = (tMid - 0.22) / 0.56
      v = 1.0 - 0.34 * Math.pow(Math.sin(Math.PI * midFrac), 2)
    }
    acc += v
    lut[i] = acc
  }
  const total = acc || 1
  for (let i = 0; i <= FLIGHT_LUT_SIZE; i += 1) {
    lut[i] /= total
  }
  return lut
})()

function sampleFlightProgressLUT(t: number): number {
  const c = clamp01(t)
  const scaled = c * FLIGHT_LUT_SIZE
  const idx0 = Math.min(FLIGHT_LUT_SIZE - 1, Math.floor(scaled))
  const frac = scaled - idx0
  return THREE.MathUtils.lerp(FLIGHT_PROGRESS_LUT[idx0], FLIGHT_PROGRESS_LUT[idx0 + 1], frac)
}

interface CircularRouteSegmentLine {
  kind: 'line'
  x0: number
  z0: number
  x1: number
  z1: number
  tx: number
  tz: number
  length: number
  cumStart: number
}

interface CircularRouteSegmentArc {
  kind: 'arc'
  cx: number
  cz: number
  radius: number
  startAngle: number
  sweep: number // positive = clockwise (+theta in X-Z)
  length: number
  cumStart: number
}

type CircularRouteSegment = CircularRouteSegmentLine | CircularRouteSegmentArc

interface CircularRoute {
  segments: CircularRouteSegment[]
  totalLength: number
}

function normalizePositiveAngle(delta: number): number {
  let a = delta % (Math.PI * 2)
  if (a < 0) a += Math.PI * 2
  return a
}

function buildCircularAirRoute(
  fromStand: THREE.Vector3,
  fromTangent: THREE.Vector3,
  fromOutward: THREE.Vector3,
  toStand: THREE.Vector3,
  toTangent: THREE.Vector3,
  toOutward: THREE.Vector3,
  boardSize: number,
): CircularRoute {
  // Straight takeoff & final rollout lengths along the airport edge
  const rollIn = boardSize >= 56 ? 2.6 : 1.9
  const rollOut = boardSize >= 56 ? 2.6 : 1.9
  const rTurn = boardSize >= 56 ? 3.2 : 2.15
  const rOrbit = boardSize >= 56 ? 4.85 : 3.45

  const pLiftX = fromStand.x + fromTangent.x * rollIn
  const pLiftZ = fromStand.z + fromTangent.z * rollIn
  const cInX = pLiftX - fromOutward.x * rTurn
  const cInZ = pLiftZ - fromOutward.z * rTurn

  const pLandX = toStand.x - toTangent.x * rollOut
  const pLandZ = toStand.z - toTangent.z * rollOut
  const cOutX = pLandX - toOutward.x * rTurn
  const cOutZ = pLandZ - toOutward.z * rTurn

  // External bitangent from C_in (radius rTurn) -> Center Orbit O (0, 0, radius rOrbit), both clockwise (+theta)
  const dInX = -cInX
  const dInZ = -cInZ
  const dInLen = Math.max(Math.abs(rTurn - rOrbit) + 0.05, Math.hypot(dInX, dInZ))
  const phiIn = Math.atan2(dInZ, dInX)
  const alphaIn = Math.acos(Math.max(-1, Math.min(1, (rTurn - rOrbit) / dInLen)))
  const thetaBitIn = phiIn - alphaIn

  const a1x = cInX + rTurn * Math.cos(thetaBitIn)
  const a1z = cInZ + rTurn * Math.sin(thetaBitIn)
  const a2x = rOrbit * Math.cos(thetaBitIn)
  const a2z = rOrbit * Math.sin(thetaBitIn)

  // External bitangent from Center Orbit O (0, 0, radius rOrbit) -> C_out (radius rTurn), both clockwise (+theta)
  const dOutX = cOutX
  const dOutZ = cOutZ
  const dOutLen = Math.max(Math.abs(rOrbit - rTurn) + 0.05, Math.hypot(dOutX, dOutZ))
  const phiOut = Math.atan2(dOutZ, dOutX)
  const alphaOut = Math.acos(Math.max(-1, Math.min(1, (rOrbit - rTurn) / dOutLen)))
  const thetaBitOut = phiOut - alphaOut

  const b1x = rOrbit * Math.cos(thetaBitOut)
  const b1z = rOrbit * Math.sin(thetaBitOut)
  const b2x = cOutX + rTurn * Math.cos(thetaBitOut)
  const b2z = cOutZ + rTurn * Math.sin(thetaBitOut)

  const thetaLift = Math.atan2(fromOutward.z, fromOutward.x)
  const thetaLand = Math.atan2(toOutward.z, toOutward.x)

  const arcInSweep = normalizePositiveAngle(thetaBitIn - thetaLift)
  let orbitSweep = normalizePositiveAngle(thetaBitOut - thetaBitIn)
  // Ensure at least ~200° smooth scenic circular orbit over the center of the board
  if (orbitSweep < Math.PI * 1.1) {
    orbitSweep += Math.PI * 2
  }
  const arcOutSweep = normalizePositiveAngle(thetaLand - thetaBitOut)

  const segments: CircularRouteSegment[] = []
  let cum = 0

  const pushLine = (x0: number, z0: number, x1: number, z1: number) => {
    const dx = x1 - x0
    const dz = z1 - z0
    const length = Math.hypot(dx, dz)
    if (length < 0.001) return
    segments.push({
      kind: 'line',
      x0,
      z0,
      x1,
      z1,
      tx: dx / length,
      tz: dz / length,
      length,
      cumStart: cum,
    })
    cum += length
  }

  const pushArc = (cx: number, cz: number, radius: number, startAngle: number, sweep: number) => {
    const length = Math.abs(sweep) * radius
    if (length < 0.001) return
    segments.push({
      kind: 'arc',
      cx,
      cz,
      radius,
      startAngle,
      sweep,
      length,
      cumStart: cum,
    })
    cum += length
  }

  // 1) Straight takeoff runway roll
  pushLine(fromStand.x, fromStand.z, pLiftX, pLiftZ)
  // 2) Smooth constant-radius circular climb turn onto sky tangent
  pushArc(cInX, cInZ, rTurn, thetaLift, arcInSweep)
  // 3) Straight tangent climb bridge onto center sky circle
  pushLine(a1x, a1z, a2x, a2z)
  // 4) True circular sky orbit above the center of the board
  pushArc(0, 0, rOrbit, thetaBitIn, orbitSweep)
  // 5) Straight tangent descent bridge toward landing turn circle
  pushLine(b1x, b1z, b2x, b2z)
  // 6) Smooth constant-radius circular approach turn onto landing runway
  pushArc(cOutX, cOutZ, rTurn, thetaBitOut, arcOutSweep)
  // 7) Straight final approach & touchdown rollout
  pushLine(pLandX, pLandZ, toStand.x, toStand.z)

  return { segments, totalLength: Math.max(0.001, cum) }
}

function sampleCircularAirRoute(
  route: CircularRoute,
  k: number,
  outPos: THREE.Vector3,
  outForward: THREE.Vector3,
): { bankTarget: number } {
  const s = clamp01(k) * route.totalLength
  let seg = route.segments[route.segments.length - 1]
  for (let i = 0; i < route.segments.length; i += 1) {
    const cand = route.segments[i]
    if (s <= cand.cumStart + cand.length || i === route.segments.length - 1) {
      seg = cand
      break
    }
  }
  const localFrac = clamp01((s - seg.cumStart) / Math.max(1e-5, seg.length))

  // Smooth altitude S-curve: long flat runway start/end, high calm cruise during the middle circular orbit
  const altitudeProfile = Math.pow(Math.sin(Math.PI * clamp01(k)), 1.55)
  const y = 0.56 + altitudeProfile * 5.2
  // Smooth pitch slope dy/ds -> dy / totalLength
  const kEps = 0.015
  const yPrev = 0.56 + Math.pow(Math.sin(Math.PI * clamp01(k - kEps)), 1.55) * 5.2
  const yNext = 0.56 + Math.pow(Math.sin(Math.PI * clamp01(k + kEps)), 1.55) * 5.2
  const ds = Math.max(0.01, 2 * kEps * route.totalLength)
  const tanY = (yNext - yPrev) / ds

  if (seg.kind === 'line') {
    const x = THREE.MathUtils.lerp(seg.x0, seg.x1, localFrac)
    const z = THREE.MathUtils.lerp(seg.z0, seg.z1, localFrac)
    outPos.set(x, y, z)
    outForward.set(seg.tx, tanY, seg.tz).normalize()
    return { bankTarget: 0 }
  }

  const theta = seg.startAngle + seg.sweep * localFrac
  const x = seg.cx + seg.radius * Math.cos(theta)
  const z = seg.cz + seg.radius * Math.sin(theta)
  const dirSign = seg.sweep >= 0 ? 1 : -1
  const tx = -Math.sin(theta) * dirSign
  const tz = Math.cos(theta) * dirSign
  outPos.set(x, y, z)
  outForward.set(tx, tanY, tz).normalize()

  // Smoothly roll wings into & out of each circular arc so bank transitions seamlessly with zero snap
  const rollEase = Math.sin(Math.PI * clamp01(localFrac))
  const bankStrength = Math.pow(rollEase, 0.35)
  const bankTarget = clamp01(1.7 / Math.max(1.8, seg.radius)) * 0.55 * dirSign * bankStrength
  return { bankTarget }
}

interface FlightCurvesCache {
  key: string
  approachCurve: THREE.CatmullRomCurve3
  airRoute: CircularRoute
  departCurve: THREE.CatmullRomCurve3
  fromStand: THREE.Vector3
  fromTangent: THREE.Vector3
  fromCabinDoor: THREE.Vector3
  toStand: THREE.Vector3
  toTangent: THREE.Vector3
  toCabinDoor: THREE.Vector3
  fromTokenPos: [number, number]
  toTokenPos: [number, number]
}

let cachedFlightCurves: FlightCurvesCache | null = null

function getOrBuildFlightCurves(flight: ActiveAirportFlight, boardSize: number): FlightCurvesCache {
  const key = `${flight.startedAt}:${flight.fromTileId}:${flight.toTileId}:${flight.slotIndex}:${boardSize}`
  if (cachedFlightCurves && cachedFlightCurves.key === key) {
    return cachedFlightCurves
  }

  const transforms = getTileTransforms(boardSize)
  const tFrom = transforms[flight.fromTileId] ?? transforms[0]
  const tTo = transforms[flight.toTileId] ?? transforms[0]

  const fromTangent = new THREE.Vector3(
    -Math.cos(tFrom.rotationY),
    0,
    Math.sin(tFrom.rotationY),
  ).normalize()
  const fromOutward = new THREE.Vector3(
    Math.sin(tFrom.rotationY),
    0,
    Math.cos(tFrom.rotationY),
  ).normalize()

  const toTangent = new THREE.Vector3(
    -Math.cos(tTo.rotationY),
    0,
    Math.sin(tTo.rotationY),
  ).normalize()
  const toOutward = new THREE.Vector3(
    Math.sin(tTo.rotationY),
    0,
    Math.cos(tTo.rotationY),
  ).normalize()

  const groundY = 0.56
  const fromStand = new THREE.Vector3(tFrom.x, groundY, tFrom.z)
  const toStand = new THREE.Vector3(tTo.x, groundY, tTo.z)

  // Port cabin door (inner side of fuselage)
  const fromCabinDoor = fromStand.clone().addScaledVector(fromOutward, -0.22).setY(0.45)
  const toCabinDoor = toStand.clone().addScaledVector(toOutward, -0.22).setY(0.45)

  // Phase 1: Smooth aligned descent from outside the map down onto origin runway
  const approachStart = fromStand
    .clone()
    .addScaledVector(fromTangent, -14.0)
    .addScaledVector(fromOutward, 4.2)
    .setY(6.0)
  const approachMid1 = fromStand
    .clone()
    .addScaledVector(fromTangent, -8.5)
    .addScaledVector(fromOutward, 1.8)
    .setY(3.1)
  const approachMid2 = fromStand
    .clone()
    .addScaledVector(fromTangent, -4.0)
    .addScaledVector(fromOutward, 0.4)
    .setY(1.35)
  const approachFlare = fromStand
    .clone()
    .addScaledVector(fromTangent, -1.4)
    .setY(0.72)

  const approachCurve = new THREE.CatmullRomCurve3(
    [approachStart, approachMid1, approachMid2, approachFlare, fromStand.clone()],
    false,
    'centripetal',
    0.5,
  )

  // Phase 3: Exact G1-continuous circular Dubins flight route (runway -> turn circle -> tangent -> sky circle -> tangent -> turn circle -> runway)
  const airRoute = buildCircularAirRoute(
    fromStand,
    fromTangent,
    fromOutward,
    toStand,
    toTangent,
    toOutward,
    boardSize,
  )

  // Phase 4: Long runway takeoff roll & gentle climb out off-map
  const departRoll = toStand.clone().addScaledVector(toTangent, 2.9).setY(0.62)
  const departClimb = toStand
    .clone()
    .addScaledVector(toTangent, 6.8)
    .addScaledVector(toOutward, 1.3)
    .setY(2.35)
  const departExit = toStand
    .clone()
    .addScaledVector(toTangent, 14.5)
    .addScaledVector(toOutward, 4.4)
    .setY(6.8)

  const departCurve = new THREE.CatmullRomCurve3(
    [toStand.clone(), departRoll, departClimb, departExit],
    false,
    'centripetal',
    0.5,
  )

  cachedFlightCurves = {
    key,
    approachCurve,
    airRoute,
    departCurve,
    fromStand,
    fromTangent,
    fromCabinDoor,
    toStand,
    toTangent,
    toCabinDoor,
    fromTokenPos: getTokenWorldTarget(flight.fromTileId, flight.slotIndex, boardSize),
    toTokenPos: getTokenWorldTarget(flight.toTileId, flight.slotIndex, boardSize),
  }
  return cachedFlightCurves
}

function sampleCentralTangent(
  curve: THREE.CatmullRomCurve3,
  k: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const eps = 0.024
  const k0 = Math.max(0, k - eps)
  const k1 = Math.min(1, k + eps)
  const p0 = curve.getPointAt(k0)
  const p1 = curve.getPointAt(k1)
  out.subVectors(p1, p0)
  if (out.lengthSq() < 1e-6) {
    curve.getTangentAt(clamp01(k), out)
  } else {
    out.normalize()
  }
  return out
}

export function sampleAirportFlightFrame(
  flight: ActiveAirportFlight,
  nowMs: number,
  boardSize: number,
): SampledAirportFlightFrame {
  const curves = getOrBuildFlightCurves(flight, boardSize)
  const u = clamp01((nowMs - flight.startedAt) / Math.max(1, flight.durationMs))

  const [fx0, fz0] = curves.fromTokenPos
  const [tx1, tz1] = curves.toTokenPos

  const planePos = new THREE.Vector3()
  const planeForward = new THREE.Vector3()

  // 1) Approach & Land at origin airport (0.00 -> 0.23)
  if (u < 0.23) {
    const raw = clamp01(u / 0.23)
    const k = raw * 0.45 + easeOutQuad(raw) * 0.55
    curves.approachCurve.getPointAt(k, planePos)
    sampleCentralTangent(curves.approachCurve, k, planeForward)
    const flatten = easeInOutSine(clamp01((k - 0.78) / 0.22))
    planeForward.lerp(curves.fromTangent, flatten).normalize()
    const bankRoll = Math.sin(k * Math.PI) * 0.14 * (1 - flatten)
    const bounce = Math.abs(Math.sin(u * 18)) * 0.085

    return {
      progress: u,
      stage: 'approach',
      planePos,
      planeForward,
      planeRoll: bankRoll,
      planeScale: clamp01(u / 0.04) * 0.15 + 0.85,
      gearDeploy: clamp01((k - 0.22) / 0.45),
      throttle: 0.42 + 0.22 * (1 - k),
      beaconActive: k > 0.72,
      beaconPos: [curves.fromStand.x, 0.27, curves.fromStand.z],
      tokenVisible: true,
      tokenScale: 1,
      tokenX: fx0,
      tokenY: 0.25 + bounce,
      tokenZ: fz0,
      stuntIntensity: 0,
    }
  }

  // 2) Boarding at origin airport (0.23 -> 0.34)
  if (u < 0.34) {
    const k = (u - 0.23) / 0.11
    const walkK = easeInOutCubic(k / 0.82)
    const boardScale = k < 0.45 ? 1 : clamp01(1 - (k - 0.45) / 0.45)
    const hop = Math.sin(clamp01(k / 0.82) * Math.PI) * 0.34
    const tokenX = THREE.MathUtils.lerp(fx0, curves.fromCabinDoor.x, walkK)
    const tokenZ = THREE.MathUtils.lerp(fz0, curves.fromCabinDoor.z, walkK)
    const tokenY = THREE.MathUtils.lerp(0.25, curves.fromCabinDoor.y, walkK) + hop

    return {
      progress: u,
      stage: 'boarding',
      planePos: curves.fromStand.clone(),
      planeForward: curves.fromTangent.clone(),
      planeRoll: 0,
      planeScale: 1,
      gearDeploy: 1,
      throttle: 0.22 + 0.35 * clamp01((k - 0.7) / 0.3),
      beaconActive: true,
      beaconPos: [curves.fromStand.x, 0.27, curves.fromStand.z],
      tokenVisible: k < 0.92,
      tokenScale: boardScale,
      tokenX,
      tokenY,
      tokenZ,
      stuntIntensity: 0,
    }
  }

  // 3) Takeoff, Exact Circular Sky Route & Touchdown (0.34 -> 0.77)
  if (u < 0.77) {
    const rawK = clamp01((u - 0.34) / 0.43)
    const k = sampleFlightProgressLUT(rawK)
    const { bankTarget } = sampleCircularAirRoute(curves.airRoute, k, planePos, planeForward)

    const gearDeploy =
      k < 0.14 ? clamp01(1 - (k - 0.05) / 0.09) : k > 0.84 ? clamp01((k - 0.84) / 0.1) : 0
    const stuntMask = Math.sin(Math.PI * clamp01((k - 0.1) / 0.8))

    return {
      progress: u,
      stage: 'flight',
      planePos,
      planeForward,
      planeRoll: bankTarget,
      planeScale: 1,
      gearDeploy,
      throttle: k < 0.82 ? 0.92 : 0.42,
      beaconActive: k > 0.88,
      beaconPos: [curves.toStand.x, 0.27, curves.toStand.z],
      tokenVisible: false,
      tokenScale: 0,
      tokenX: k > 0.8 ? tx1 : fx0,
      tokenY: 0.25,
      tokenZ: k > 0.8 ? tz1 : fz0,
      stuntIntensity: stuntMask,
    }
  }

  // 4a) Disembark at destination airport (0.77 -> 0.87)
  if (u < 0.87) {
    const k = (u - 0.77) / 0.1
    const walkK = easeOutQuad(clamp01((k - 0.08) / 0.85))
    const popScale = easeOutQuad(clamp01(k / 0.45))
    const hop = Math.sin(walkK * Math.PI) * 0.34
    const tokenX = THREE.MathUtils.lerp(curves.toCabinDoor.x, tx1, walkK)
    const tokenZ = THREE.MathUtils.lerp(curves.toCabinDoor.z, tz1, walkK)
    const tokenY = THREE.MathUtils.lerp(curves.toCabinDoor.y, 0.25, walkK) + hop

    return {
      progress: u,
      stage: 'disembark',
      planePos: curves.toStand.clone(),
      planeForward: curves.toTangent.clone(),
      planeRoll: 0,
      planeScale: 1,
      gearDeploy: 1,
      throttle: 0.22 + 0.4 * clamp01((k - 0.75) / 0.25),
      beaconActive: true,
      beaconPos: [curves.toStand.x, 0.27, curves.toStand.z],
      tokenVisible: k > 0.06,
      tokenScale: popScale,
      tokenX,
      tokenY,
      tokenZ,
      stuntIntensity: 0,
    }
  }

  // 4b) Takeoff & gentle climb out off-map (0.87 -> 1.00)
  const rawDepart = clamp01((u - 0.87) / 0.13)
  const k = rawDepart * 0.15 + easeInCubic(rawDepart) * 0.45 + easeInOutSine(rawDepart) * 0.4
  curves.departCurve.getPointAt(k, planePos)
  sampleCentralTangent(curves.departCurve, k, planeForward)
  if (k < 0.14) {
    planeForward.lerp(curves.toTangent, 1 - easeInOutSine(k / 0.14)).normalize()
  }
  const fadeScale = rawDepart > 0.84 ? clamp01(1 - (rawDepart - 0.84) / 0.16) : 1

  return {
    progress: u,
    stage: 'depart',
    planePos,
    planeForward,
    planeRoll: Math.sin(k * Math.PI) * -0.14,
    planeScale: fadeScale,
    gearDeploy: clamp01(1 - k / 0.28),
    throttle: 0.95,
    beaconActive: false,
    beaconPos: [curves.toStand.x, 0.27, curves.toStand.z],
    tokenVisible: true,
    tokenScale: 1,
    tokenX: tx1,
    tokenY: 0.25,
    tokenZ: tz1,
    stuntIntensity: k * 0.35,
  }
}

// ---------- Passenger Airliner 3D Shared Geometries (Airbus A320 / 737 Silhouette) ----------

function createPassengerFuselageGeometry(): THREE.LatheGeometry {
  // Revolved along +Y then rotated PI/2 on X so +Y -> +Z (nose forward)
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.98), // tail cone tip
    new THREE.Vector2(0.024, -0.94),
    new THREE.Vector2(0.056, -0.78),
    new THREE.Vector2(0.098, -0.56),
    new THREE.Vector2(0.136, -0.34),
    new THREE.Vector2(0.152, -0.16), // rear cabin
    new THREE.Vector2(0.154, 0.34), // cylindrical cabin
    new THREE.Vector2(0.146, 0.5), // cockpit shoulder
    new THREE.Vector2(0.122, 0.66), // windshield slope
    new THREE.Vector2(0.088, 0.79), // nose taper
    new THREE.Vector2(0.048, 0.89),
    new THREE.Vector2(0.018, 0.94),
    new THREE.Vector2(0.0, 0.96), // rounded radome tip
  ]
  const geo = new THREE.LatheGeometry(profile, 32)
  geo.rotateX(Math.PI / 2)
  geo.computeVertexNormals()
  return geo
}

function createSweptWingGeometry(side: 1 | -1): THREE.ExtrudeGeometry {
  // Wing planform in X-Z (extruded along Y then rotated)
  const s = new THREE.Shape()
  s.moveTo(0, 0.22) // root leading edge
  s.lineTo(side * 0.88, -0.24) // tip leading edge (swept back)
  s.lineTo(side * 0.9, -0.37) // tip trailing edge
  s.lineTo(0, -0.14) // root trailing edge
  s.closePath()

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.012,
    bevelSegments: 2,
  })
  geo.rotateX(Math.PI / 2)
  // Slight upward wing dihedral
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    pos.setY(i, pos.getY(i) + Math.abs(x) * 0.065)
  }
  geo.computeVertexNormals()
  return geo
}

function createTailFinGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape()
  s.moveTo(-0.42, 0) // base forward
  s.lineTo(-0.78, 0.42) // top swept leading edge
  s.lineTo(-0.92, 0.42) // top tip trailing
  s.lineTo(-0.84, 0) // base rear
  s.closePath()

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  })
  geo.translate(0, 0, -0.011)
  geo.rotateY(-Math.PI / 2) // shape X becomes +Z! Wait: let's check: rotateY(-PI/2) maps +X -> +Z, wait -0.42 on X becomes -0.42 on Z!
  geo.computeVertexNormals()
  return geo
}

function createHorizontalStabGeometry(side: 1 | -1): THREE.ExtrudeGeometry {
  const s = new THREE.Shape()
  s.moveTo(0, 0.06)
  s.lineTo(side * 0.34, -0.14)
  s.lineTo(side * 0.35, -0.22)
  s.lineTo(0, -0.1)
  s.closePath()

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
  })
  geo.rotateX(Math.PI / 2)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    pos.setY(i, pos.getY(i) + Math.abs(x) * 0.05)
  }
  geo.computeVertexNormals()
  return geo
}

const AIRLINER_FUSELAGE_GEO = createPassengerFuselageGeometry()
const AIRLINER_WING_L_GEO = createSweptWingGeometry(-1)
const AIRLINER_WING_R_GEO = createSweptWingGeometry(1)
const AIRLINER_TAIL_FIN_GEO = createTailFinGeometry()
const AIRLINER_HSTAB_L_GEO = createHorizontalStabGeometry(-1)
const AIRLINER_HSTAB_R_GEO = createHorizontalStabGeometry(1)

const MAX_CONTRAILS = 40
const CONTRAIL_GEO = new THREE.SphereGeometry(0.075, 8, 8)
const CONTRAIL_MAT = new THREE.MeshBasicMaterial({
  color: '#f0f9ff',
  transparent: true,
  opacity: 0.5,
  depthWrite: false,
})

const CABIN_WINDOW_ZS = [
  -0.32, -0.24, -0.16, -0.08, 0.0, 0.08, 0.16, 0.24, 0.32, 0.4, 0.48,
]

export const AirportFlight3DFX = memo(function AirportFlight3DFX() {
  const activeFlight = useGameStore((s) => s.activeAirportFlight)
  const boardPreset = useGameStore((s) => s.game.config?.boardPreset ?? 'standard_40')
  const players = useGameStore((s) => s.game.players)
  const boardSize = getBoardSize(boardPreset)

  const planeGroupRef = useRef<THREE.Group>(null)
  const gearRef = useRef<THREE.Group>(null)
  const fanLeftRef = useRef<THREE.Group>(null)
  const fanRightRef = useRef<THREE.Group>(null)
  const flameLeftRef = useRef<THREE.Group>(null)
  const flameRightRef = useRef<THREE.Group>(null)
  const beaconRef = useRef<THREE.Group>(null)
  const portStrobeRef = useRef<THREE.Mesh>(null)
  const starboardStrobeRef = useRef<THREE.Mesh>(null)
  const contrailInstRef = useRef<THREE.InstancedMesh>(null)

  const basisMat = useMemo(() => new THREE.Matrix4(), [])
  const rightVec = useMemo(() => new THREE.Vector3(), [])
  const upVec = useMemo(() => new THREE.Vector3(), [])
  const baseQuat = useMemo(() => new THREE.Quaternion(), [])
  const rollQuat = useMemo(() => new THREE.Quaternion(), [])
  const targetQuat = useMemo(() => new THREE.Quaternion(), [])
  const quatInitializedRef = useRef(false)
  const dummyObj = useMemo(() => new THREE.Object3D(), [])

  const contrailsRef = useRef<{ x: number; y: number; z: number; life: number }[]>([])
  const lastTrailSpawnRef = useRef(0)

  const liveryColor = useMemo(() => {
    if (!activeFlight) return '#dc2626'
    return players.find((p) => p.id === activeFlight.playerId)?.color ?? '#dc2626'
  }, [activeFlight, players])

  useFrame((state, delta) => {
    if (!activeFlight) {
      contrailsRef.current.length = 0
      quatInitializedRef.current = false
      return
    }

    const dt = Math.min(delta, 0.1)
    const nowMs = performance.now()
    const frame = sampleAirportFlightFrame(activeFlight, nowMs, boardSize)
    const plane = planeGroupRef.current
    if (plane) {
      plane.position.copy(frame.planePos)

      const fwd = frame.planeForward
      rightVec.crossVectors(WORLD_UP, fwd)
      if (rightVec.lengthSq() < 0.0001) {
        rightVec.set(1, 0, 0)
      } else {
        rightVec.normalize()
      }
      upVec.crossVectors(fwd, rightVec).normalize()
      basisMat.makeBasis(rightVec, upVec, fwd)
      baseQuat.setFromRotationMatrix(basisMat)
      rollQuat.setFromAxisAngle(Z_AXIS, frame.planeRoll)
      targetQuat.copy(baseQuat).multiply(rollQuat)

      // Smooth rotational damping eliminates any micro-kinks during tight curves
      if (!quatInitializedRef.current) {
        plane.quaternion.copy(targetQuat)
        quatInitializedRef.current = true
      } else {
        plane.quaternion.slerp(targetQuat, 1 - Math.exp(-7.5 * dt))
      }

      plane.scale.setScalar(Math.max(0.001, frame.planeScale * 1.24))
    }

    if (gearRef.current) {
      gearRef.current.visible = frame.gearDeploy > 0.08
      gearRef.current.scale.setScalar(frame.gearDeploy)
    }

    // Spin turbofan front blades
    const fanSpinDelta = dt * (10 + frame.throttle * 26)
    if (fanLeftRef.current) fanLeftRef.current.rotation.z += fanSpinDelta
    if (fanRightRef.current) fanRightRef.current.rotation.z += fanSpinDelta

    const pulse = 0.88 + Math.sin(state.clock.elapsedTime * 32) * 0.14
    const flameLen = (0.28 + frame.throttle * 1.15) * pulse
    const flameRad = 0.65 + frame.throttle * 0.45
    for (const flame of [flameLeftRef.current, flameRightRef.current]) {
      if (!flame) continue
      flame.scale.set(flameRad, flameLen, flameRad)
    }

    if (beaconRef.current) {
      beaconRef.current.visible = frame.beaconActive
      beaconRef.current.position.set(
        frame.beaconPos[0],
        frame.beaconPos[1],
        frame.beaconPos[2],
      )
      const ringPulse = 1 + Math.sin(state.clock.elapsedTime * 7) * 0.09
      beaconRef.current.scale.set(ringPulse, 1, ringPulse)
      beaconRef.current.rotation.y = state.clock.elapsedTime * 1.3
    }

    const strobeOn = Math.sin(state.clock.elapsedTime * 10) > 0.25
    if (portStrobeRef.current) portStrobeRef.current.visible = strobeOn
    if (starboardStrobeRef.current) starboardStrobeRef.current.visible = strobeOn

    // Wingtip contrail spheres during flight & aerial maneuver
    const inst = contrailInstRef.current
    if (inst) {
      const items = contrailsRef.current
      if (frame.throttle > 0.78 && nowMs - lastTrailSpawnRef.current > 45 && plane) {
        lastTrailSpawnRef.current = nowMs
        const wingOffsetL = new THREE.Vector3(-1.08, 0.08, -0.42)
          .applyQuaternion(plane.quaternion)
          .add(frame.planePos)
        const wingOffsetR = new THREE.Vector3(1.08, 0.08, -0.42)
          .applyQuaternion(plane.quaternion)
          .add(frame.planePos)
        items.push({ x: wingOffsetL.x, y: wingOffsetL.y, z: wingOffsetL.z, life: 1 })
        items.push({ x: wingOffsetR.x, y: wingOffsetR.y, z: wingOffsetR.z, life: 1 })
        while (items.length > MAX_CONTRAILS) items.shift()
      }

      for (let i = items.length - 1; i >= 0; i -= 1) {
        items[i].life -= dt * 1.05
        if (items[i].life <= 0) {
          items.splice(i, 1)
        }
      }

      for (let i = 0; i < MAX_CONTRAILS; i += 1) {
        const item = items[i]
        if (!item) {
          dummyObj.position.set(0, -50, 0)
          dummyObj.scale.setScalar(0.001)
        } else {
          dummyObj.position.set(item.x, item.y, item.z)
          dummyObj.scale.setScalar(item.life * (0.65 + frame.stuntIntensity * 0.65))
        }
        dummyObj.updateMatrix()
        inst.setMatrixAt(i, dummyObj.matrix)
      }
      inst.instanceMatrix.needsUpdate = true
    }
  })

  if (!activeFlight) return null

  return (
    <group>
      {/* Airport Ground Boarding Beacon Ring */}
      <group ref={beaconRef} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
          <ringGeometry args={[0.36, 0.48, 28]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.85} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <ringGeometry args={[0.2, 0.27, 24]} />
          <meshBasicMaterial color="#fbbf24" transparent opacity={0.9} />
        </mesh>
      </group>

      {/* Wingtip Contrail Particles */}
      <instancedMesh
        ref={contrailInstRef}
        args={[CONTRAIL_GEO, CONTRAIL_MAT, MAX_CONTRAILS]}
        frustumCulled={false}
        dispose={null}
      />

      {/* Commercial Passenger Airliner (+Z = nose forward, +Y = up, +X = wing span) */}
      <group ref={planeGroupRef}>
        {/* Sleek Lathe Fuselage */}
        <mesh geometry={AIRLINER_FUSELAGE_GEO} castShadow>
          <meshPhysicalMaterial
            color={liveryColor}
            roughness={0.22}
            metalness={0.14}
            clearcoat={0.75}
            clearcoatRoughness={0.18}
          />
        </mesh>

        {/* Side white pinstripes along cabin */}
        {[-1, 1].map((side) => (
          <mesh key={`stripe-${side}`} position={[side * 0.149, -0.024, 0.06]}>
            <boxGeometry args={[0.012, 0.015, 0.96]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.25} />
          </mesh>
        ))}

        {/* Multi-pane dark cockpit windshield (4 panes like commercial airliner) */}
        {[
          { x: 0.036, y: 0.075, z: 0.67, ry: 0.28, rx: 0.42 },
          { x: -0.036, y: 0.075, z: 0.67, ry: -0.28, rx: 0.42 },
          { x: 0.076, y: 0.064, z: 0.62, ry: 0.78, rx: 0.34 },
          { x: -0.076, y: 0.064, z: 0.62, ry: -0.78, rx: 0.34 },
        ].map((pane, idx) => (
          <mesh
            key={`cockpit-${idx}`}
            position={[pane.x, pane.y, pane.z]}
            rotation={[pane.rx, pane.ry, 0]}
          >
            <boxGeometry args={[0.052, 0.036, 0.016]} />
            <meshPhysicalMaterial
              color="#0f172a"
              emissive="#0284c7"
              emissiveIntensity={0.22}
              roughness={0.08}
              metalness={0.35}
              clearcoat={1}
            />
          </mesh>
        ))}

        {/* Forward Passenger Boarding Doors (white outline + livery panel) */}
        {[-1, 1].map((side) => (
          <group key={`door-${side}`} position={[side * 0.15, 0.022, 0.56]}>
            <mesh>
              <boxGeometry args={[0.014, 0.105, 0.058]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.3} />
            </mesh>
            <mesh position={[side * 0.002, 0, 0]}>
              <boxGeometry args={[0.014, 0.088, 0.044]} />
              <meshStandardMaterial color={liveryColor} roughness={0.25} />
            </mesh>
          </group>
        ))}

        {/* Row of White-Rimmed Passenger Cabin Windows */}
        {CABIN_WINDOW_ZS.map((wz, idx) => (
          <group key={`win-${idx}`}>
            <mesh position={[0.151, 0.03, wz]}>
              <boxGeometry args={[0.012, 0.028, 0.022]} />
              <meshStandardMaterial color="#e0f2fe" emissive="#bae6fd" emissiveIntensity={0.45} />
            </mesh>
            <mesh position={[-0.151, 0.03, wz]}>
              <boxGeometry args={[0.012, 0.028, 0.022]} />
              <meshStandardMaterial color="#e0f2fe" emissive="#bae6fd" emissiveIntensity={0.45} />
            </mesh>
          </group>
        ))}

        {/* Metallic Silver Swept Main Wings */}
        <mesh geometry={AIRLINER_WING_L_GEO} position={[-0.08, -0.055, 0.04]} castShadow receiveShadow>
          <meshStandardMaterial color="#cbd5e1" roughness={0.26} metalness={0.42} />
        </mesh>
        <mesh geometry={AIRLINER_WING_R_GEO} position={[0.08, -0.055, 0.04]} castShadow receiveShadow>
          <meshStandardMaterial color="#cbd5e1" roughness={0.26} metalness={0.42} />
        </mesh>

        {/* Wing-root belly fairing */}
        <mesh position={[0, -0.08, 0.0]} scale={[0.95, 0.55, 2.2]}>
          <sphereGeometry args={[0.15, 16, 12]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.3} metalness={0.35} />
        </mesh>

        {/* Angled Sharklet Winglets + Navigation Strobes */}
        <group position={[-0.96, 0.055, -0.26]} rotation={[0, 0, 0.34]}>
          <mesh castShadow>
            <boxGeometry args={[0.022, 0.16, 0.1]} />
            <meshStandardMaterial color={liveryColor} roughness={0.22} />
          </mesh>
          <mesh ref={portStrobeRef} position={[0, 0.085, -0.01]}>
            <sphereGeometry args={[0.026, 8, 8]} />
            <meshBasicMaterial color="#ef4444" />
          </mesh>
        </group>
        <group position={[0.96, 0.055, -0.26]} rotation={[0, 0, -0.34]}>
          <mesh castShadow>
            <boxGeometry args={[0.022, 0.16, 0.1]} />
            <meshStandardMaterial color={liveryColor} roughness={0.22} />
          </mesh>
          <mesh ref={starboardStrobeRef} position={[0, 0.085, -0.01]}>
            <sphereGeometry args={[0.026, 8, 8]} />
            <meshBasicMaterial color="#22c55e" />
          </mesh>
        </group>

        {/* Large Underwing Turbofan Engines (Nacelle + Chrome Intake Lip + Spinning Fan) */}
        {[0.38, -0.38].map((exX, idx) => (
          <group key={exX} position={[exX, -0.105, 0.09]}>
            {/* Underwing engine pylon */}
            <mesh position={[0, 0.075, -0.03]}>
              <boxGeometry args={[0.03, 0.09, 0.16]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.5} roughness={0.3} />
            </mesh>
            {/* Outer fan cowl */}
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.076, 0.068, 0.24, 20]} />
              <meshPhysicalMaterial color={liveryColor} roughness={0.24} metalness={0.18} clearcoat={0.6} />
            </mesh>
            {/* Silver/Chrome front intake lip */}
            <mesh position={[0, 0, 0.12]}>
              <torusGeometry args={[0.072, 0.012, 10, 22]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.16} />
            </mesh>
            {/* Dark intake throat */}
            <mesh position={[0, 0, 0.11]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.062, 0.062, 0.025, 18]} />
              <meshStandardMaterial color="#0f172a" roughness={0.4} />
            </mesh>
            {/* Spinning turbofan blades */}
            <group ref={idx === 0 ? fanLeftRef : fanRightRef} position={[0, 0, 0.118]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <coneGeometry args={[0.018, 0.035, 10]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.7} roughness={0.2} />
              </mesh>
              {[0, 1, 2, 3].map((b) => (
                <mesh key={b} rotation={[0, 0, (b * Math.PI) / 4]}>
                  <boxGeometry args={[0.11, 0.014, 0.006]} />
                  <meshStandardMaterial color="#94a3b8" metalness={0.75} roughness={0.25} />
                </mesh>
              ))}
            </group>
            {/* Exhaust nozzle cone & subtle afterburner glow */}
            <mesh position={[0, 0, -0.13]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.05, 0.038, 0.05, 16]} />
              <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.3} />
            </mesh>
            <group
              ref={idx === 0 ? flameLeftRef : flameRightRef}
              position={[0, 0, -0.16]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <mesh position={[0, 0.065, 0]}>
                <coneGeometry args={[0.038, 0.14, 12]} />
                <meshBasicMaterial color="#fb923c" transparent opacity={0.75} />
              </mesh>
              <mesh position={[0, 0.05, 0]}>
                <coneGeometry args={[0.02, 0.095, 10]} />
                <meshBasicMaterial color="#fef08a" />
              </mesh>
            </group>
          </group>
        ))}

        {/* Swept Vertical Tail Fin + Horizontal Stabilizers */}
        <mesh geometry={AIRLINER_TAIL_FIN_GEO} position={[0, 0.04, 0]} castShadow>
          <meshPhysicalMaterial
            color={liveryColor}
            roughness={0.22}
            metalness={0.15}
            clearcoat={0.7}
          />
        </mesh>
        <mesh geometry={AIRLINER_HSTAB_L_GEO} position={[-0.03, 0.02, -0.78]} castShadow>
          <meshStandardMaterial color="#cbd5e1" roughness={0.26} metalness={0.4} />
        </mesh>
        <mesh geometry={AIRLINER_HSTAB_R_GEO} position={[0.03, 0.02, -0.78]} castShadow>
          <meshStandardMaterial color="#cbd5e1" roughness={0.26} metalness={0.4} />
        </mesh>

        {/* Retractable Tricycle Landing Gear */}
        <group ref={gearRef}>
          {[
            [0, -0.18, 0.56],
            [-0.18, -0.18, -0.04],
            [0.18, -0.18, -0.04],
          ].map(([gx, gy, gz], idx) => (
            <group key={idx} position={[gx, gy, gz]}>
              <mesh position={[0, 0.055, 0]}>
                <cylinderGeometry args={[0.015, 0.015, 0.11, 8]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.3} />
              </mesh>
              <mesh rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.036, 0.036, 0.032, 12]} />
                <meshStandardMaterial color="#0f172a" roughness={0.6} />
              </mesh>
            </group>
          ))}
        </group>
      </group>
    </group>
  )
})
