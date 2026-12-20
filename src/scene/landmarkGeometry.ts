import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export interface TransformSpec {
  position?: [number, number, number]
  rotation?: [number, number, number]
  scale?: [number, number, number]
}

const _tmpMatrix = new THREE.Matrix4()
const _tmpEuler = new THREE.Euler()
const _tmpQuat = new THREE.Quaternion()
const _tmpPos = new THREE.Vector3()
const _tmpScale = new THREE.Vector3()
const _tmpColor = new THREE.Color()

/**
 * Prepares a primitive BufferGeometry for safe merging:
 * converts to non-indexed, applies optional local transform, ensures `uv` exists,
 * and bakes linear RGB vertex colors if `colorHex` is supplied.
 */
export function bakePart(
  sourceGeo: THREE.BufferGeometry,
  transform?: TransformSpec,
  colorHex?: string,
): THREE.BufferGeometry {
  const nonIndexed = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone()
  sourceGeo.dispose()

  if (transform) {
    const [px, py, pz] = transform.position ?? [0, 0, 0]
    const [rx, ry, rz] = transform.rotation ?? [0, 0, 0]
    const [sx, sy, sz] = transform.scale ?? [1, 1, 1]
    _tmpPos.set(px, py, pz)
    _tmpEuler.set(rx, ry, rz)
    _tmpQuat.setFromEuler(_tmpEuler)
    _tmpScale.set(sx, sy, sz)
    _tmpMatrix.compose(_tmpPos, _tmpQuat, _tmpScale)
    nonIndexed.applyMatrix4(_tmpMatrix)
  }

  const posAttr = nonIndexed.getAttribute('position')
  const count = posAttr.count

  if (!nonIndexed.getAttribute('normal')) {
    nonIndexed.computeVertexNormals()
  }

  if (!nonIndexed.getAttribute('uv')) {
    nonIndexed.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2))
  }

  // Strip unused attributes (e.g. tangent) so all merged parts match strictly
  for (const key of Object.keys(nonIndexed.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv' && key !== 'color') {
      nonIndexed.deleteAttribute(key)
    }
  }

  if (colorHex !== undefined) {
    _tmpColor.set(colorHex)
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i += 1) {
      const idx = i * 3
      colors[idx] = _tmpColor.r
      colors[idx + 1] = _tmpColor.g
      colors[idx + 2] = _tmpColor.b
    }
    nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  } else if (nonIndexed.getAttribute('color')) {
    nonIndexed.deleteAttribute('color')
  }

  return nonIndexed
}

export function mergeBakedParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (parts.length === 1) {
    parts[0].computeBoundingSphere()
    return parts[0]
  }
  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  if (!merged) {
    return new THREE.BoxGeometry(0.01, 0.01, 0.01)
  }
  merged.computeBoundingSphere()
  return merged
}

// ============================================================================
// Monas Hotel Merged Geometries
// ============================================================================

export interface MonasMergedParts {
  marbleShadowGeo: THREE.BufferGeometry
  stoneMatteGeo: THREE.BufferGeometry
  waterGeo: THREE.BufferGeometry
  brazierGeo: THREE.BufferGeometry
  flameTonguesGeo: THREE.BufferGeometry
  flameCenterGeo: THREE.BufferGeometry
  ownerPlinthGeo: THREE.BufferGeometry
  ownerGlowGeo: THREE.BufferGeometry
}

let cachedMonasParts: MonasMergedParts | null = null

export function getMonasMergedParts(): MonasMergedParts {
  if (cachedMonasParts) return cachedMonasParts

  const marbleParts: THREE.BufferGeometry[] = [
    bakePart(new RoundedBoxGeometry(0.34, 0.034, 0.27, 3, 0.008), { position: [0, 0.051, 0] }, '#f1f5f9'),
    bakePart(new RoundedBoxGeometry(0.26, 0.062, 0.22, 3, 0.008), { position: [0, 0.098, 0] }, '#f8fafc'),
    bakePart(
      new THREE.CylinderGeometry(0.23, 0.122, 0.092, 4),
      { position: [0, 0.168, 0], rotation: [0, Math.PI / 4, 0] },
      '#f8fafc',
    ),
    bakePart(new RoundedBoxGeometry(0.33, 0.026, 0.33, 3, 0.006), { position: [0, 0.222, 0] }, '#ffffff'),
    bakePart(
      new THREE.CylinderGeometry(0.102, 0.124, 0.05, 4),
      { position: [0, 0.268, 0], rotation: [0, Math.PI / 4, 0] },
      '#f1f5f9',
    ),
    bakePart(
      new THREE.CylinderGeometry(0.043, 0.095, 0.81, 4),
      { position: [0, 0.655, 0], rotation: [0, Math.PI / 4, 0] },
      '#ffffff',
    ),
  ]

  const stoneParts: THREE.BufferGeometry[] = [
    bakePart(new RoundedBoxGeometry(0.64, 0.026, 0.305, 3, 0.009), { position: [0, 0.022, 0] }, '#cbd5e1'),
    bakePart(new RoundedBoxGeometry(0.305, 0.012, 0.305, 2, 0.004), { position: [0, 0.24, 0] }, '#e2e8f0'),
    bakePart(new RoundedBoxGeometry(0.108, 0.018, 0.108, 2, 0.005), { position: [0, 1.064, 0] }, '#f1f5f9'),
    bakePart(new RoundedBoxGeometry(0.116, 0.016, 0.116, 2, 0.004), { position: [0, 1.102, 0] }, '#ffffff'),
  ]
  for (const gx of [-0.225, 0.225]) {
    stoneParts.push(
      bakePart(new RoundedBoxGeometry(0.145, 0.012, 0.24, 2, 0.004), { position: [gx, 0.038, 0] }, '#15803d'),
    )
  }
  for (const zSign of [-1, 1]) {
    stoneParts.push(
      bakePart(new THREE.BoxGeometry(0.135, 0.022, 0.048), { position: [0, 0.045, zSign * 0.142] }, '#e2e8f0'),
      bakePart(new THREE.BoxGeometry(0.072, 0.046, 0.01), { position: [0, 0.092, zSign * 0.111] }, '#1e293b'),
    )
  }

  const waterParts = [-0.225, 0.225].map((gx) =>
    bakePart(new THREE.PlaneGeometry(0.09, 0.075), {
      position: [gx, 0.045, 0.05],
      rotation: [-Math.PI / 2, 0, 0],
    }),
  )

  const brazierGeo = bakePart(new THREE.CylinderGeometry(0.036, 0.024, 0.032, 16), {
    position: [0, 1.124, 0],
  })

  const flameCenterGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.026, 0.008),
      new THREE.Vector2(0.044, 0.028),
      new THREE.Vector2(0.049, 0.055),
      new THREE.Vector2(0.04, 0.092),
      new THREE.Vector2(0.025, 0.128),
      new THREE.Vector2(0.012, 0.158),
      new THREE.Vector2(0.004, 0.18),
      new THREE.Vector2(0.0, 0.196),
    ],
    20,
  )

  const tonguePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.015, 0.012),
    new THREE.Vector2(0.018, 0.036),
    new THREE.Vector2(0.011, 0.068),
    new THREE.Vector2(0.0, 0.098),
  ]
  const tongueParts = [0, 1, 2, 3, 4].map((i) => {
    const ang = (i / 5) * Math.PI * 2
    return bakePart(new THREE.LatheGeometry(tonguePts, 12), {
      position: [Math.cos(ang) * 0.024, 1.138, Math.sin(ang) * 0.024],
      rotation: [Math.sin(ang) * 0.24, ang, -Math.cos(ang) * 0.24],
    })
  })

  const ownerPlinthGeo = bakePart(new RoundedBoxGeometry(0.68, 0.018, 0.34, 3, 0.008), {
    position: [0, 0.009, 0],
  })
  const ownerGlowGeo = mergeBakedParts([
    bakePart(new THREE.BoxGeometry(0.285, 0.012, 0.285), { position: [0, 0.198, 0] }),
    bakePart(new THREE.BoxGeometry(0.074, 0.024, 0.074), { position: [0, 1.084, 0] }),
  ])

  cachedMonasParts = {
    marbleShadowGeo: mergeBakedParts(marbleParts),
    stoneMatteGeo: mergeBakedParts(stoneParts),
    waterGeo: mergeBakedParts(waterParts),
    brazierGeo,
    flameTonguesGeo: mergeBakedParts(tongueParts),
    flameCenterGeo,
    ownerPlinthGeo,
    ownerGlowGeo,
  }
  return cachedMonasParts
}

// ============================================================================
// Petronas Twin Towers Merged Geometries
// ============================================================================

export interface PetronasMergedParts {
  facadeShadowGeo: THREE.BufferGeometry
  metalShadowGeo: THREE.BufferGeometry
  stoneMatteGeo: THREE.BufferGeometry
  glassGlowGeo: THREE.BufferGeometry
  ownerPlinthGeo: THREE.BufferGeometry
  ownerGlowGeo: THREE.BufferGeometry
}

let cachedPetronasParts: PetronasMergedParts | null = null

export function getPetronasMergedParts(): PetronasMergedParts {
  if (cachedPetronasParts) return cachedPetronasParts

  const tiers = [
    { y: 0.21, h: 0.34, rBot: 0.118, rTop: 0.11 },
    { y: 0.51, h: 0.26, rBot: 0.102, rTop: 0.094 },
    { y: 0.74, h: 0.2, rBot: 0.084, rTop: 0.076 },
    { y: 0.91, h: 0.14, rBot: 0.066, rTop: 0.058 },
    { y: 1.03, h: 0.1, rBot: 0.048, rTop: 0.038 },
  ]

  const facadeParts: THREE.BufferGeometry[] = []
  const metalParts: THREE.BufferGeometry[] = []
  const ownerGlowParts: THREE.BufferGeometry[] = [
    bakePart(new THREE.BoxGeometry(0.16, 0.012, 0.025), { position: [0, 0.065, 0.056] }),
    bakePart(new THREE.BoxGeometry(0.215, 0.008, 0.071), { position: [0, 0.501, 0] }),
  ]

  for (const x of [-0.155, 0.155]) {
    metalParts.push(
      bakePart(new THREE.CylinderGeometry(0.128, 0.136, 0.032, 16), { position: [x, 0.042, 0] }, '#e2e8f0'),
      bakePart(new THREE.CylinderGeometry(0.016, 0.038, 0.075, 16), { position: [x, 1.11, 0] }, '#f1f5f9'),
      bakePart(new THREE.CylinderGeometry(0.004, 0.014, 0.165, 12), { position: [x, 1.225, 0] }, '#f8fafc'),
    )
    ownerGlowParts.push(
      bakePart(new THREE.SphereGeometry(0.013, 10, 8), { position: [x, 1.312, 0] }),
    )
    for (const tier of tiers) {
      facadeParts.push(
        bakePart(new THREE.CylinderGeometry(tier.rTop, tier.rBot, tier.h, 4), {
          position: [x, tier.y, 0],
        }),
        bakePart(new THREE.CylinderGeometry(tier.rTop, tier.rBot, tier.h, 4), {
          position: [x, tier.y, 0],
          rotation: [0, Math.PI / 4, 0],
        }),
      )
      metalParts.push(
        bakePart(
          new THREE.CylinderGeometry(tier.rTop * 0.96, tier.rTop * 1.02, 0.016, 16),
          { position: [x, tier.y + tier.h / 2, 0] },
          '#f8fafc',
        ),
      )
    }
  }

  metalParts.push(
    bakePart(new THREE.BoxGeometry(0.255, 0.012, 0.152), { position: [0, 0.095, -0.02] }, '#f1f5f9'),
    bakePart(new RoundedBoxGeometry(0.24, 0.044, 0.066, 2, 0.008), { position: [0, 0.515, 0] }, '#e2e8f0'),
  )
  for (const side of [-1, 1]) {
    metalParts.push(
      bakePart(
        new THREE.CylinderGeometry(0.009, 0.012, 0.175, 10),
        { position: [side * 0.068, 0.425, 0], rotation: [0, 0, side * 0.62] },
        '#f1f5f9',
      ),
    )
  }

  const stoneParts: THREE.BufferGeometry[] = [
    bakePart(new RoundedBoxGeometry(0.7, 0.024, 0.325, 3, 0.009), { position: [0, 0.022, 0] }, '#cbd5e1'),
    bakePart(new RoundedBoxGeometry(0.12, 0.01, 0.25, 2, 0.004), { position: [-0.27, 0.036, 0] }, '#16a34a'),
    bakePart(new RoundedBoxGeometry(0.12, 0.01, 0.25, 2, 0.004), { position: [0.27, 0.036, 0] }, '#16a34a'),
  ]

  const glassParts: THREE.BufferGeometry[] = [
    bakePart(
      new THREE.PlaneGeometry(0.24, 0.065),
      { position: [0, 0.036, 0.108], rotation: [-Math.PI / 2, 0, 0] },
      '#38bdf8',
    ),
    bakePart(new RoundedBoxGeometry(0.24, 0.062, 0.14, 2, 0.008), { position: [0, 0.062, -0.02] }, '#bae6fd'),
    bakePart(new THREE.BoxGeometry(0.215, 0.024, 0.07), { position: [0, 0.517, 0] }, '#bae6fd'),
  ]

  const ownerPlinthGeo = bakePart(new RoundedBoxGeometry(0.74, 0.018, 0.36, 3, 0.009), {
    position: [0, 0.009, 0],
  })

  cachedPetronasParts = {
    facadeShadowGeo: mergeBakedParts(facadeParts),
    metalShadowGeo: mergeBakedParts(metalParts),
    stoneMatteGeo: mergeBakedParts(stoneParts),
    glassGlowGeo: mergeBakedParts(glassParts),
    ownerPlinthGeo,
    ownerGlowGeo: mergeBakedParts(ownerGlowParts),
  }
  return cachedPetronasParts
}

// ============================================================================
// Wat Arun Merged Geometries (compresses ~195 meshes down to 6 draw calls!)
// ============================================================================

export interface WatArunMergedParts {
  mosaicShadowGeo: THREE.BufferGeometry
  stoneMatteGeo: THREE.BufferGeometry
  goldMetalGeo: THREE.BufferGeometry
  goldGlowGeo: THREE.BufferGeometry
  ownerPlinthGeo: THREE.BufferGeometry
  ownerDoorGeo: THREE.BufferGeometry
}

let cachedWatArunParts: WatArunMergedParts | null = null

export function getWatArunMergedParts(): WatArunMergedParts {
  if (cachedWatArunParts) return cachedWatArunParts

  const zRoot = -0.03
  const mosaicParts: THREE.BufferGeometry[] = [
    bakePart(new RoundedBoxGeometry(0.7, 0.024, 0.355, 3, 0.008), { position: [0, 0.024, zRoot] }),
    bakePart(new RoundedBoxGeometry(0.56, 0.032, 0.285, 2, 0.006), { position: [0, 0.052, zRoot] }),
  ]
  const stoneParts: THREE.BufferGeometry[] = []
  const goldMetalParts: THREE.BufferGeometry[] = []
  const goldGlowParts: THREE.BufferGeometry[] = []

  const addPrangTower = (ox: number, oy: number, oz: number, s: number) => {
    const baseSteps = [
      { w: 0.24, h: 0.045, y: 0.022 },
      { w: 0.205, h: 0.048, y: 0.068 },
      { w: 0.172, h: 0.05, y: 0.116 },
      { w: 0.145, h: 0.05, y: 0.164 },
      { w: 0.122, h: 0.046, y: 0.21 },
    ]
    for (const st of baseSteps) {
      mosaicParts.push(
        bakePart(new THREE.BoxGeometry(st.w * s, st.h * s, st.w * s), {
          position: [ox, oy + st.y * s, oz],
        }),
      )
    }

    // Reuan That shrine body
    mosaicParts.push(
      bakePart(new THREE.BoxGeometry(0.118 * s, 0.13 * s, 0.118 * s), {
        position: [ox, oy + 0.295 * s, oz],
      }),
    )

    // 4 Protruding Chofah gables + doorways
    for (const rotY of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const sinR = Math.sin(rotY)
      const cosR = Math.cos(rotY)
      goldMetalParts.push(
        bakePart(
          new THREE.ConeGeometry(0.042 * s, 0.078 * s, 4),
          { position: [ox + sinR * 0.064 * s, oy + 0.305 * s, oz + cosR * 0.064 * s], rotation: [0, rotY, 0] },
          '#f59e0b',
        ),
      )
      stoneParts.push(
        bakePart(
          new THREE.BoxGeometry(0.032 * s, 0.05 * s, 0.012 * s),
          { position: [ox + sinR * 0.062 * s, oy + 0.268 * s, oz + cosR * 0.062 * s], rotation: [0, rotY, 0] },
          '#1e293b',
        ),
      )
    }

    // 4 Shoulder Guardian mini-spires
    for (const [sx, sz] of [
      [-0.056, -0.056],
      [0.056, -0.056],
      [-0.056, 0.056],
      [0.056, 0.056],
    ]) {
      mosaicParts.push(
        bakePart(new THREE.CylinderGeometry(0.011 * s, 0.016 * s, 0.052 * s, 8), {
          position: [ox + sx * s, oy + 0.39 * s, oz + sz * s],
        }),
      )
      goldMetalParts.push(
        bakePart(
          new THREE.ConeGeometry(0.01 * s, 0.022 * s, 8),
          { position: [ox + sx * s, oy + 0.425 * s, oz + sz * s] },
          '#f59e0b',
        ),
      )
    }

    // Yod Prang finger spire segments
    const fingerSegs = [
      { rBot: 0.052, rTop: 0.046, h: 0.075, y: 0.398 },
      { rBot: 0.044, rTop: 0.039, h: 0.085, y: 0.478 },
      { rBot: 0.037, rTop: 0.032, h: 0.09, y: 0.565 },
      { rBot: 0.03, rTop: 0.024, h: 0.085, y: 0.652 },
      { rBot: 0.023, rTop: 0.016, h: 0.06, y: 0.722 },
    ]
    for (const seg of fingerSegs) {
      mosaicParts.push(
        bakePart(new THREE.CylinderGeometry(seg.rTop * s, seg.rBot * s, seg.h * s, 8), {
          position: [ox, oy + seg.y * s, oz],
          rotation: [0, Math.PI / 8, 0],
        }),
      )
      goldMetalParts.push(
        bakePart(
          new THREE.CylinderGeometry(seg.rTop * 1.08 * s, seg.rTop * 1.08 * s, 0.01 * s, 8),
          { position: [ox, oy + (seg.y + seg.h * 0.48) * s, oz] },
          '#f59e0b',
        ),
      )
    }

    // Apex dome + Nopphason Trident Pinnacle
    goldMetalParts.push(
      bakePart(
        new THREE.SphereGeometry(0.016 * s, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        { position: [ox, oy + 0.754 * s, oz] },
        '#f59e0b',
      ),
    )
    goldGlowParts.push(
      bakePart(
        new THREE.CylinderGeometry(0.002 * s, 0.008 * s, 0.065 * s, 8),
        { position: [ox, oy + 0.795 * s, oz] },
        '#fde047',
      ),
      bakePart(
        new THREE.OctahedronGeometry(0.011 * s, 0),
        { position: [ox, oy + 0.832 * s, oz] },
        '#fef08a',
      ),
    )
  }

  // Center + 4 Corner Prangs
  addPrangTower(0, 0.068, zRoot, 1.38)
  for (const [cx, cz] of [
    [-0.175, -0.095],
    [0.175, -0.095],
    [-0.175, 0.095],
    [0.175, 0.095],
  ]) {
    addPrangTower(cx, 0.054, zRoot + cz, 0.68)
  }

  // 2 Outer Flanking Mini Mondop Pavilions
  for (const mx of [-0.295, 0.295]) {
    const mz = zRoot + 0.01
    mosaicParts.push(bakePart(new THREE.BoxGeometry(0.062, 0.064, 0.062), { position: [mx, 0.068, mz] }))
    goldMetalParts.push(
      bakePart(
        new THREE.ConeGeometry(0.048, 0.048, 4),
        { position: [mx, 0.118, mz], rotation: [0, Math.PI / 4, 0] },
        '#f59e0b',
      ),
      bakePart(new THREE.ConeGeometry(0.012, 0.068, 6), { position: [mx, 0.171, mz] }, '#fbbf24'),
    )
  }

  // Front Center Staircase & Entrance Pavilion
  const gateZ = zRoot + 0.16
  for (let st = 0; st < 4; st += 1) {
    stoneParts.push(
      bakePart(
        new THREE.BoxGeometry(0.072, 0.018, 0.024),
        { position: [0, 0.02 + st * 0.016, gateZ + 0.052 - st * 0.016] },
        '#e2dbd0',
      ),
    )
  }
  mosaicParts.push(
    bakePart(new THREE.BoxGeometry(0.125, 0.076, 0.036), { position: [0, 0.092, gateZ - 0.012] }),
  )
  for (const lx of [-0.042, 0.042]) {
    stoneParts.push(
      bakePart(new THREE.BoxGeometry(0.024, 0.046, 0.005), { position: [lx, 0.092, gateZ + 0.008] }, '#0284c7'),
    )
  }
  goldMetalParts.push(
    bakePart(new THREE.ConeGeometry(0.068, 0.058, 4), { position: [0, 0.15, gateZ - 0.004] }, '#f59e0b'),
    bakePart(new THREE.ConeGeometry(0.036, 0.042, 4), { position: [0, 0.184, gateZ - 0.004] }, '#fbbf24'),
  )

  const ownerPlinthGeo = bakePart(new RoundedBoxGeometry(0.74, 0.018, 0.39, 3, 0.009), {
    position: [0, 0.009, zRoot],
  })
  const ownerDoorGeo = bakePart(new THREE.BoxGeometry(0.032, 0.054, 0.005), {
    position: [0, 0.09, gateZ + 0.008],
  })

  cachedWatArunParts = {
    mosaicShadowGeo: mergeBakedParts(mosaicParts),
    stoneMatteGeo: mergeBakedParts(stoneParts),
    goldMetalGeo: mergeBakedParts(goldMetalParts),
    goldGlowGeo: mergeBakedParts(goldGlowParts),
    ownerPlinthGeo,
    ownerDoorGeo,
  }
  return cachedWatArunParts
}

// ============================================================================
// N Seoul Tower Merged Geometries
// ============================================================================

export interface NSeoulMergedParts {
  towerShadowGeo: THREE.BufferGeometry
  parkDecorGeo: THREE.BufferGeometry
  glassPodGeo: THREE.BufferGeometry
  antennaGeo: THREE.BufferGeometry
  ownerPlinthGeo: THREE.BufferGeometry
  ownerGlowGeo: THREE.BufferGeometry
  beaconGeo: THREE.BufferGeometry
}

let cachedNSeoulParts: NSeoulMergedParts | null = null

export function getNSeoulMergedParts(): NSeoulMergedParts {
  if (cachedNSeoulParts) return cachedNSeoulParts

  const towerParts: THREE.BufferGeometry[] = [
    bakePart(new RoundedBoxGeometry(0.7, 0.026, 0.325, 3, 0.009), { position: [0, 0.022, 0] }, '#64748b'),
    bakePart(new THREE.CylinderGeometry(0.145, 0.158, 0.038, 24), { position: [0.03, 0.052, -0.01] }, '#e2e8f0'),
    bakePart(new THREE.CylinderGeometry(0.108, 0.122, 0.032, 24), { position: [0.03, 0.082, -0.01] }, '#f1f5f9'),
    bakePart(new THREE.CylinderGeometry(0.048, 0.06, 0.62, 20), { position: [0.03, 0.405, -0.01] }, '#f8fafc'),
    bakePart(new THREE.BoxGeometry(0.014, 0.6, 0.008), { position: [0.03, 0.405, 0.043] }, '#cbd5e1'),
    bakePart(new THREE.CylinderGeometry(0.138, 0.05, 0.068, 28), { position: [0.03, 0.745, -0.01] }, '#f1f5f9'),
    bakePart(new THREE.CylinderGeometry(0.115, 0.138, 0.04, 28), { position: [0.03, 0.838, -0.01] }, '#f8fafc'),
    bakePart(new THREE.CylinderGeometry(0.078, 0.095, 0.03, 24), { position: [0.03, 0.87, -0.01] }, '#cbd5e1'),
  ]

  const parkDecorParts: THREE.BufferGeometry[] = [
    bakePart(new RoundedBoxGeometry(0.16, 0.014, 0.25, 2, 0.005), { position: [-0.24, 0.038, 0] }, '#15803d'),
    bakePart(new RoundedBoxGeometry(0.16, 0.014, 0.25, 2, 0.005), { position: [0.24, 0.038, 0] }, '#16a34a'),
    // Palgakjeong octagonal pavilion
    bakePart(new THREE.CylinderGeometry(0.072, 0.078, 0.02, 8), { position: [-0.23, 0.054, -0.015] }, '#cbd5e1'),
    bakePart(new THREE.ConeGeometry(0.09, 0.04, 8), { position: [-0.23, 0.112, -0.015] }, '#334155'),
    bakePart(new THREE.ConeGeometry(0.052, 0.032, 8), { position: [-0.23, 0.132, -0.015] }, '#1e293b'),
    bakePart(new THREE.SphereGeometry(0.01, 8, 6), { position: [-0.23, 0.152, -0.015] }, '#fbbf24'),
    // Love Locks railing
    bakePart(new THREE.BoxGeometry(0.28, 0.018, 0.012), { position: [0.03, 0.048, 0.132] }, '#92400e'),
  ]

  // Trees
  for (const tree of [
    { pos: [0.25, 0.058, -0.06] as const, color: '#f472b6', r: 0.034 },
    { pos: [0.21, 0.055, 0.05] as const, color: '#22c55e', r: 0.03 },
    { pos: [0.28, 0.052, 0.04] as const, color: '#f9a8d4', r: 0.026 },
  ]) {
    parkDecorParts.push(
      bakePart(
        new THREE.CylinderGeometry(0.006, 0.008, 0.024, 6),
        { position: [tree.pos[0], tree.pos[1] - 0.01, tree.pos[2]] },
        '#78350f',
      ),
      bakePart(
        new THREE.DodecahedronGeometry(tree.r, 0),
        { position: [tree.pos[0], tree.pos[1] + 0.015, tree.pos[2]] },
        tree.color,
      ),
    )
  }

  // Palgakjeong 4 red pillars
  for (let pIdx = 0; pIdx < 4; pIdx += 1) {
    const ang = (pIdx / 4) * Math.PI * 2 + Math.PI / 4
    parkDecorParts.push(
      bakePart(
        new THREE.CylinderGeometry(0.006, 0.006, 0.044, 6),
        { position: [-0.23 + Math.cos(ang) * 0.048, 0.082, -0.015 + Math.sin(ang) * 0.048] },
        '#b91c1c',
      ),
    )
  }

  // Love Locks colorful padlocks
  const loveLockColors = ['#f43f5e', '#facc15', '#38bdf8', '#ec4899', '#a855f7', '#22c55e']
  loveLockColors.forEach((c, idx) => {
    parkDecorParts.push(
      bakePart(
        new THREE.BoxGeometry(0.014, 0.014, 0.008),
        { position: [0.03 - 0.1 + idx * 0.04, 0.059, 0.136] },
        c,
      ),
    )
  })

  const glassPodGeo = bakePart(new THREE.CylinderGeometry(0.142, 0.142, 0.042, 28), {
    position: [0.03, 0.798, -0.01],
  })

  const antennaGeo = mergeBakedParts([
    bakePart(new THREE.CylinderGeometry(0.022, 0.034, 0.12, 12), { position: [0.03, 0.955, -0.01] }, '#e2e8f0'),
    bakePart(new THREE.CylinderGeometry(0.014, 0.02, 0.1, 12), { position: [0.03, 1.06, -0.01] }, '#ef4444'),
    bakePart(new THREE.CylinderGeometry(0.008, 0.013, 0.125, 10), { position: [0.03, 1.17, -0.01] }, '#f8fafc'),
    bakePart(new THREE.CylinderGeometry(0.003, 0.007, 0.09, 8), { position: [0.03, 1.273, -0.01] }, '#ef4444'),
  ])

  const ownerPlinthGeo = bakePart(new RoundedBoxGeometry(0.74, 0.018, 0.36, 3, 0.009), {
    position: [0, 0.009, 0],
  })
  const ownerGlowGeo = mergeBakedParts([
    bakePart(new THREE.CylinderGeometry(0.148, 0.148, 0.009, 24), { position: [0.03, 0.068, -0.01] }),
    bakePart(new THREE.CylinderGeometry(0.145, 0.145, 0.012, 28), { position: [0.03, 0.778, -0.01] }),
    bakePart(new THREE.CylinderGeometry(0.082, 0.082, 0.01, 24), { position: [0.03, 0.892, -0.01] }),
  ])

  const beaconGeo = new THREE.SphereGeometry(0.015, 10, 8)
  beaconGeo.translate(0.03, 1.325, -0.01)

  cachedNSeoulParts = {
    towerShadowGeo: mergeBakedParts(towerParts),
    parkDecorGeo: mergeBakedParts(parkDecorParts),
    glassPodGeo,
    antennaGeo,
    ownerPlinthGeo,
    ownerGlowGeo,
    beaconGeo,
  }
  return cachedNSeoulParts
}

// ============================================================================
// Generic Regional Hotels Merged Geometries (Pagoda / Resort / ModernTower)
// ============================================================================

export interface PagodaStaticParts {
  staticBodyGeo: THREE.BufferGeometry
  goldTrimGeo: THREE.BufferGeometry
  goldSpireGeo: THREE.BufferGeometry
  ownerRoofsGeo: THREE.BufferGeometry
}

let cachedPagodaStatic: PagodaStaticParts | null = null

export function getPagodaStaticParts(): PagodaStaticParts {
  if (cachedPagodaStatic) return cachedPagodaStatic

  const bodyParts: THREE.BufferGeometry[] = [
    bakePart(new THREE.BoxGeometry(0.7, 0.044, 0.34), { position: [0, 0.022, 0] }, '#f1f5f9'),
    bakePart(new THREE.BoxGeometry(0.18, 0.032, 0.045), { position: [0, 0.018, 0.185] }, '#dc2626'),
    bakePart(new THREE.BoxGeometry(0.18, 0.032, 0.045), { position: [0, 0.018, -0.185] }, '#dc2626'),
  ]
  for (const [px, py, pz] of [
    [-0.27, 0.179, 0.115],
    [0.27, 0.179, 0.115],
    [-0.27, 0.179, -0.115],
    [0.27, 0.179, -0.115],
  ]) {
    bodyParts.push(
      bakePart(new THREE.CylinderGeometry(0.022, 0.026, 0.25, 10), { position: [px, py, pz] }, '#dc2626'),
    )
  }

  const goldTrimGeo = mergeBakedParts([
    bakePart(new THREE.BoxGeometry(0.64, 0.012, 0.29), { position: [0, 0.048, 0] }),
    bakePart(new THREE.BoxGeometry(0.66, 0.018, 0.31), { position: [0, 0.313, 0] }),
    bakePart(new THREE.BoxGeometry(0.5, 0.016, 0.25), { position: [0, 0.578, 0] }),
    bakePart(new THREE.BoxGeometry(0.33, 0.014, 0.19), { position: [0, 0.808, 0] }),
  ])

  const goldSpireGeo = mergeBakedParts([
    bakePart(new THREE.CylinderGeometry(0.01, 0.03, 0.16, 10), { position: [0, 1.005, 0] }),
    bakePart(new THREE.OctahedronGeometry(0.038, 0), { position: [0, 1.09, 0] }),
  ])

  const ownerRoofsGeo = mergeBakedParts([
    bakePart(new THREE.ConeGeometry(Math.SQRT1_2, 0.11, 4), {
      position: [0, 0.377, 0],
      rotation: [0, Math.PI / 4, 0],
      scale: [0.64, 1, 0.3],
    }),
    bakePart(new THREE.ConeGeometry(Math.SQRT1_2, 0.1, 4), {
      position: [0, 0.636, 0],
      rotation: [0, Math.PI / 4, 0],
      scale: [0.48, 1, 0.24],
    }),
    bakePart(new THREE.ConeGeometry(Math.SQRT1_2, 0.12, 4), {
      position: [0, 0.875, 0],
      rotation: [0, Math.PI / 4, 0],
      scale: [0.32, 1, 0.185],
    }),
  ])

  cachedPagodaStatic = {
    staticBodyGeo: mergeBakedParts(bodyParts),
    goldTrimGeo,
    goldSpireGeo,
    ownerRoofsGeo,
  }
  return cachedPagodaStatic
}

export interface ResortStaticParts {
  staticBodyGeo: THREE.BufferGeometry
  goldTrimGeo: THREE.BufferGeometry
  poolGeo: THREE.BufferGeometry
  crownGeo: THREE.BufferGeometry
  ownerPartsGeo: THREE.BufferGeometry
}

let cachedResortStatic: ResortStaticParts | null = null

export function getResortStaticParts(): ResortStaticParts {
  if (cachedResortStatic) return cachedResortStatic

  const bodyParts: THREE.BufferGeometry[] = [
    bakePart(new THREE.BoxGeometry(0.74, 0.044, 0.36), { position: [0, 0.022, 0] }, '#fef3c7'),
    bakePart(new THREE.PlaneGeometry(0.09, 0.1), { position: [0, 0.052, 0.1], rotation: [-Math.PI / 2, 0, 0] }, '#dc2626'),
    bakePart(new THREE.BoxGeometry(0.24, 0.016, 0.21), { position: [-0.22, 0.418, -0.045] }, '#ffffff'),
    bakePart(new THREE.BoxGeometry(0.24, 0.016, 0.21), { position: [0.22, 0.418, -0.045] }, '#ffffff'),
    bakePart(new THREE.BoxGeometry(0.28, 0.018, 0.2), { position: [0, 0.888, -0.045] }, '#ffffff'),
    // Parasols
    bakePart(new THREE.CylinderGeometry(0.008, 0.008, 0.075, 6), { position: [0.12, 0.088, 0.125] }, '#ffffff'),
    bakePart(new THREE.ConeGeometry(0.055, 0.028, 8), { position: [0.12, 0.13, 0.125] }, '#f43f5e'),
    bakePart(new THREE.CylinderGeometry(0.008, 0.008, 0.075, 6), { position: [0.24, 0.088, 0.125] }, '#ffffff'),
    bakePart(new THREE.ConeGeometry(0.055, 0.028, 8), { position: [0.24, 0.13, 0.125] }, '#f59e0b'),
  ]

  const goldTrimGeo = mergeBakedParts([
    bakePart(new THREE.BoxGeometry(0.75, 0.008, 0.37), { position: [0, 0.048, 0] }),
    bakePart(new THREE.BoxGeometry(0.26, 0.01, 0.185), { position: [0, 0.902, -0.045] }),
  ])

  const poolGeo = bakePart(new THREE.PlaneGeometry(0.28, 0.09), {
    position: [-0.14, 0.052, 0.12],
    rotation: [-Math.PI / 2, 0, 0],
  })

  const crownGeo = bakePart(new THREE.OctahedronGeometry(0.052, 0), { position: [0, 1.07, -0.045] })

  const ownerPartsGeo = mergeBakedParts([
    bakePart(new THREE.ConeGeometry(Math.SQRT1_2, 0.09, 4), {
      position: [-0.22, 0.471, -0.045],
      rotation: [0, Math.PI / 4, 0],
      scale: [0.23, 1, 0.2],
    }),
    bakePart(new THREE.ConeGeometry(Math.SQRT1_2, 0.09, 4), {
      position: [0.22, 0.471, -0.045],
      rotation: [0, Math.PI / 4, 0],
      scale: [0.23, 1, 0.2],
    }),
    bakePart(new THREE.ConeGeometry(Math.SQRT1_2, 0.13, 4), {
      position: [0, 0.972, -0.045],
      rotation: [0, Math.PI / 4, 0],
      scale: [0.275, 1, 0.195],
    }),
    bakePart(new THREE.BoxGeometry(0.2, 0.022, 0.06), { position: [0, 0.095, 0.085] }),
    bakePart(new THREE.BoxGeometry(0.2, 0.022, 0.05), { position: [0, 0.095, -0.175] }),
  ])

  cachedResortStatic = {
    staticBodyGeo: mergeBakedParts(bodyParts),
    goldTrimGeo,
    poolGeo,
    crownGeo,
    ownerPartsGeo,
  }
  return cachedResortStatic
}

export interface ModernTowerStaticParts {
  podiumGeo: THREE.BufferGeometry
  goldTrimGeo: THREE.BufferGeometry
  poolGeo: THREE.BufferGeometry
  spiresGeo: THREE.BufferGeometry
  ownerPartsGeo: THREE.BufferGeometry
}

let cachedModernTowerStatic: ModernTowerStaticParts | null = null

export function getModernTowerStaticParts(): ModernTowerStaticParts {
  if (cachedModernTowerStatic) return cachedModernTowerStatic

  const podiumGeo = bakePart(new THREE.BoxGeometry(0.72, 0.05, 0.34), { position: [0, 0.025, 0] })
  const goldTrimGeo = mergeBakedParts([
    bakePart(new THREE.BoxGeometry(0.024, 0.84, 0.01), { position: [-0.19, 0.47, 0.108] }),
    bakePart(new THREE.BoxGeometry(0.024, 0.84, 0.01), { position: [-0.19, 0.47, -0.108] }),
    bakePart(new THREE.BoxGeometry(0.024, 0.84, 0.01), { position: [0.19, 0.47, 0.108] }),
    bakePart(new THREE.BoxGeometry(0.024, 0.84, 0.01), { position: [0.19, 0.47, -0.108] }),
    bakePart(new THREE.BoxGeometry(0.66, 0.016, 0.21), { position: [0, 0.965, 0] }),
  ])
  const poolGeo = bakePart(new THREE.PlaneGeometry(0.42, 0.11), {
    position: [0, 0.976, 0],
    rotation: [-Math.PI / 2, 0, 0],
  })
  const spiresGeo = mergeBakedParts([
    bakePart(new THREE.CylinderGeometry(0.008, 0.024, 0.18, 8), { position: [-0.22, 1.06, 0] }),
    bakePart(new THREE.CylinderGeometry(0.008, 0.024, 0.18, 8), { position: [0.22, 1.06, 0] }),
  ])
  const ownerPartsGeo = mergeBakedParts([
    bakePart(new THREE.BoxGeometry(0.26, 0.024, 0.07), { position: [0, 0.085, 0.13] }),
    bakePart(new THREE.BoxGeometry(0.26, 0.024, 0.07), { position: [0, 0.085, -0.13] }),
    bakePart(new THREE.BoxGeometry(0.7, 0.065, 0.25), { position: [0, 0.925, 0] }),
  ])

  cachedModernTowerStatic = {
    podiumGeo,
    goldTrimGeo,
    poolGeo,
    spiresGeo,
    ownerPartsGeo,
  }
  return cachedModernTowerStatic
}

// ============================================================================
// Shared Landmark Materials & GPU Waving Flag Geometry/Material
// ============================================================================

export const SHARED_LANDMARK_STONE_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.55,
  metalness: 0.08,
})

export const SHARED_LANDMARK_METAL_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.2,
  metalness: 0.78,
})

export const SHARED_LANDMARK_GOLD_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.26,
  metalness: 0.6,
})

export const SHARED_LANDMARK_GOLD_GLOW_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  emissive: '#f59e0b',
  emissiveIntensity: 0.55,
  metalness: 0.85,
  roughness: 0.16,
})

export const SHARED_LANDMARK_CYAN_GLASS_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  emissive: '#0ea5e9',
  emissiveIntensity: 0.34,
  roughness: 0.14,
  metalness: 0.32,
})

// Single shared global time uniform updated once per frame by Board3D's FlagWindClock
export const SHARED_FLAG_WIND_UNIFORM = { value: 0 }

let cachedFlagClothGeo: THREE.BufferGeometry | null = null
let cachedFlagPoleBundle: {
  poleGeo: THREE.BufferGeometry
  orbGeo: THREE.BufferGeometry
  spearNeckGeo: THREE.BufferGeometry
  spearTipGeo: THREE.BufferGeometry
} | null = null

export function getSharedOwnerFlagClothGeo(): THREE.BufferGeometry {
  if (cachedFlagClothGeo) return cachedFlagClothGeo
  const FLAG_W = 0.44
  const FLAG_H = 0.25
  const geom = new THREE.PlaneGeometry(FLAG_W, FLAG_H, 8, 3)
  geom.translate(-FLAG_W / 2, 0, 0)
  const posAttr = geom.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < posAttr.count; i += 1) {
    const x = posAttr.getX(i)
    const y = posAttr.getY(i)
    const u = Math.min(1, Math.max(0, -x / FLAG_W))
    const centerFactor = 1 - Math.min(1, Math.abs(y) / (FLAG_H * 0.5))
    if (u > 0.85) {
      const notch = ((u - 0.85) / 0.15) * centerFactor * 0.065
      posAttr.setX(i, x + notch)
    }
  }
  geom.computeVertexNormals()
  cachedFlagClothGeo = geom
  return cachedFlagClothGeo
}

export function getSharedFlagPoleGeos() {
  if (cachedFlagPoleBundle) return cachedFlagPoleBundle
  const POLE_H = 0.68
  const poleGeo = new THREE.CylinderGeometry(0.02, 0.03, POLE_H, 10)
  poleGeo.translate(0, POLE_H / 2, 0)

  const orbGeo = new THREE.SphereGeometry(0.04, 10, 8)
  orbGeo.translate(0, POLE_H + 0.022, 0)

  const spearNeckGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.024, 12)
  spearNeckGeo.translate(0, POLE_H + 0.015, 0)

  const spearTipGeo = new THREE.ConeGeometry(0.044, 0.1, 8)
  spearTipGeo.translate(0, POLE_H + 0.015 + 0.058, 0)

  cachedFlagPoleBundle = { poleGeo, orbGeo, spearNeckGeo, spearTipGeo }
  return cachedFlagPoleBundle
}

export function createWavingFlagMaterial(
  flagTex: THREE.Texture,
  isMortgaged: boolean,
  isMonopolyComplete: boolean,
  seed: number,
): THREE.MeshStandardMaterial {
  const windSpeed = isMortgaged ? 2.6 : isMonopolyComplete ? 7.4 : 6.0
  const ampScale = isMortgaged ? 0.34 : isMonopolyComplete ? 1.18 : 1.0
  const droop = isMortgaged ? -0.065 : 0.018

  const mat = new THREE.MeshStandardMaterial({
    map: flagTex,
    color: '#ffffff',
    emissive: '#ffffff',
    emissiveMap: flagTex,
    emissiveIntensity: isMortgaged ? 0.08 : isMonopolyComplete ? 0.38 : 0.25,
    roughness: 0.38,
    metalness: 0.05,
    side: THREE.DoubleSide,
  })

  mat.customProgramCacheKey = () => 'owner-waving-flag-shader-v1'
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = SHARED_FLAG_WIND_UNIFORM
    shader.uniforms.uFlagParams = { value: new THREE.Vector4(windSpeed, ampScale, seed, droop) }

    shader.vertexShader =
      `uniform float uWindTime;\nuniform vec4 uFlagParams;\n` + shader.vertexShader

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        float u = clamp(-position.x / 0.44, 0.0, 1.0);
        if (u > 0.001) {
          float wSpeed = uFlagParams.x;
          float amp = uFlagParams.y;
          float fSeed = uFlagParams.z;
          float fDroop = uFlagParams.w;
          float wave1 = sin(u * 6.4 - uWindTime * wSpeed + fSeed) * 0.088 * amp * pow(u, 1.08);
          float wave2 = sin(u * 11.8 - uWindTime * (wSpeed * 1.62) + fSeed * 1.37) * 0.024 * amp * u;
          float yBillow = sin(u * 4.3 - uWindTime * (wSpeed * 0.85) + fSeed * 0.8) * 0.03 * amp * u + fDroop * u;
          float xPull = abs(wave1) * 0.14 * u;
          transformed.x += xPull;
          transformed.y += yBillow;
          transformed.z += wave1 + wave2;
        }
      }`,
    )
  }

  return mat
}
