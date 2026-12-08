export interface TileTransform {
  id: number
  x: number
  z: number
  rotationY: number
  isCorner: boolean
  width: number
  depth: number
}

export const CORNER_SIZE = 1.6
export const TILE_WIDTH = 1.0
export const TILE_DEPTH = 1.6
export const BOARD_OUTER_HALF = 6.1
export const BOARD_INNER_HALF = 4.5
const EDGE_COORD = 5.3

export const TILE_TRANSFORMS: TileTransform[] = Array.from({ length: 40 }, (_, id) => {
  if (id === 0) {
    return { id, x: EDGE_COORD, z: EDGE_COORD, rotationY: 0, isCorner: true, width: CORNER_SIZE, depth: CORNER_SIZE }
  }
  if (id >= 1 && id <= 9) {
    return {
      id,
      x: 4.5 - (id - 0.5) * TILE_WIDTH,
      z: EDGE_COORD,
      rotationY: 0,
      isCorner: false,
      width: TILE_WIDTH,
      depth: TILE_DEPTH,
    }
  }
  if (id === 10) {
    return { id, x: -EDGE_COORD, z: EDGE_COORD, rotationY: -Math.PI / 2, isCorner: true, width: CORNER_SIZE, depth: CORNER_SIZE }
  }
  if (id >= 11 && id <= 19) {
    const idx = id - 10
    return {
      id,
      x: -EDGE_COORD,
      z: 4.5 - (idx - 0.5) * TILE_WIDTH,
      rotationY: -Math.PI / 2,
      isCorner: false,
      width: TILE_WIDTH,
      depth: TILE_DEPTH,
    }
  }
  if (id === 20) {
    return { id, x: -EDGE_COORD, z: -EDGE_COORD, rotationY: Math.PI, isCorner: true, width: CORNER_SIZE, depth: CORNER_SIZE }
  }
  if (id >= 21 && id <= 29) {
    const idx = id - 20
    return {
      id,
      x: -4.5 + (idx - 0.5) * TILE_WIDTH,
      z: -EDGE_COORD,
      rotationY: Math.PI,
      isCorner: false,
      width: TILE_WIDTH,
      depth: TILE_DEPTH,
    }
  }
  if (id === 30) {
    return { id, x: EDGE_COORD, z: -EDGE_COORD, rotationY: Math.PI / 2, isCorner: true, width: CORNER_SIZE, depth: CORNER_SIZE }
  }
  const idx = id - 30
  return {
    id,
    x: EDGE_COORD,
    z: -4.5 + (idx - 0.5) * TILE_WIDTH,
    rotationY: Math.PI / 2,
    isCorner: false,
    width: TILE_WIDTH,
    depth: TILE_DEPTH,
  }
})

const SLOT_OFFSETS: [number, number][] = [
  [-0.3, -0.26],
  [0.0, -0.28],
  [0.3, -0.26],
  [-0.32, 0.0],
  [0.32, 0.0],
  [-0.3, 0.26],
  [0.0, 0.28],
  [0.3, 0.26],
]

export const POT_WORLD_POS: [number, number, number] = [0, 0.244, -1.25]
export const BANK_VAULT_WORLD_POS: [number, number, number] = [7.85, -0.18, -0.5]

export function getTokenWorldTarget(tileId: number, slotIndex: number): [number, number] {
  const t = TILE_TRANSFORMS[tileId] ?? TILE_TRANSFORMS[0]
  const [ox, oz] = SLOT_OFFSETS[slotIndex % SLOT_OFFSETS.length]
  const cos = Math.cos(t.rotationY)
  const sin = Math.sin(t.rotationY)
  const wx = t.x + ox * cos + oz * sin
  const wz = t.z - ox * sin + oz * cos
  return [wx, wz]
}
