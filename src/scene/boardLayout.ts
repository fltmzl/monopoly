export interface TileTransform {
  id: number
  x: number
  z: number
  rotationY: number
  isCorner: boolean
  width: number
  depth: number
}

export interface BoardMetrics {
  boardSize: number
  sideLen: number
  sideInnerCount: number
  cornerSize: number
  tileWidth: number
  tileDepth: number
  boardOuterHalf: number
  boardInnerHalf: number
  edgeCoord: number
}

export const CORNER_SIZE = 1.6
export const TILE_WIDTH = 1.0
export const TILE_DEPTH = 1.6
export const BOARD_OUTER_HALF = 6.1
export const BOARD_INNER_HALF = 4.5

export function getBoardMetrics(boardSize = 40): BoardMetrics {
  const safeSize = boardSize >= 56 ? 56 : 40
  const sideLen = safeSize / 4
  const sideInnerCount = sideLen - 1
  const boardInnerHalf = (sideInnerCount * TILE_WIDTH) / 2
  const edgeCoord = boardInnerHalf + CORNER_SIZE / 2
  const boardOuterHalf = boardInnerHalf + CORNER_SIZE
  return {
    boardSize: safeSize,
    sideLen,
    sideInnerCount,
    cornerSize: CORNER_SIZE,
    tileWidth: TILE_WIDTH,
    tileDepth: TILE_DEPTH,
    boardOuterHalf,
    boardInnerHalf,
    edgeCoord,
  }
}

function buildTileTransforms(boardSize: number): TileTransform[] {
  const m = getBoardMetrics(boardSize)
  const { sideLen, boardInnerHalf, edgeCoord, cornerSize, tileWidth, tileDepth } = m
  return Array.from({ length: m.boardSize }, (_, id) => {
    const side = Math.floor(id / sideLen)
    const idx = id % sideLen
    if (idx === 0) {
      if (side === 0) {
        return { id, x: edgeCoord, z: edgeCoord, rotationY: 0, isCorner: true, width: cornerSize, depth: cornerSize }
      }
      if (side === 1) {
        return { id, x: -edgeCoord, z: edgeCoord, rotationY: -Math.PI / 2, isCorner: true, width: cornerSize, depth: cornerSize }
      }
      if (side === 2) {
        return { id, x: -edgeCoord, z: -edgeCoord, rotationY: Math.PI, isCorner: true, width: cornerSize, depth: cornerSize }
      }
      return { id, x: edgeCoord, z: -edgeCoord, rotationY: Math.PI / 2, isCorner: true, width: cornerSize, depth: cornerSize }
    }
    if (side === 0) {
      return {
        id,
        x: boardInnerHalf - (idx - 0.5) * tileWidth,
        z: edgeCoord,
        rotationY: 0,
        isCorner: false,
        width: tileWidth,
        depth: tileDepth,
      }
    }
    if (side === 1) {
      return {
        id,
        x: -edgeCoord,
        z: boardInnerHalf - (idx - 0.5) * tileWidth,
        rotationY: -Math.PI / 2,
        isCorner: false,
        width: tileWidth,
        depth: tileDepth,
      }
    }
    if (side === 2) {
      return {
        id,
        x: -boardInnerHalf + (idx - 0.5) * tileWidth,
        z: -edgeCoord,
        rotationY: Math.PI,
        isCorner: false,
        width: tileWidth,
        depth: tileDepth,
      }
    }
    return {
      id,
      x: edgeCoord,
      z: -boardInnerHalf + (idx - 0.5) * tileWidth,
      rotationY: Math.PI / 2,
      isCorner: false,
      width: tileWidth,
      depth: tileDepth,
    }
  })
}

const TRANSFORMS_CACHE = new Map<number, TileTransform[]>([
  [40, buildTileTransforms(40)],
  [56, buildTileTransforms(56)],
])

export function getTileTransforms(boardSize = 40): TileTransform[] {
  const safe = boardSize >= 56 ? 56 : 40
  let cached = TRANSFORMS_CACHE.get(safe)
  if (!cached) {
    cached = buildTileTransforms(safe)
    TRANSFORMS_CACHE.set(safe, cached)
  }
  return cached
}

export const TILE_TRANSFORMS: TileTransform[] = getTileTransforms(40)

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

export function getBankVaultWorldPos(boardSize = 40): [number, number, number] {
  return boardSize >= 56 ? [9.95, -0.18, -0.5] : BANK_VAULT_WORLD_POS
}

export function getTokenWorldTarget(
  tileId: number,
  slotIndex: number,
  boardSize = 40,
): [number, number] {
  const transforms = getTileTransforms(boardSize)
  const t = transforms[tileId] ?? transforms[0]
  const [ox, oz] = SLOT_OFFSETS[slotIndex % SLOT_OFFSETS.length]
  const cos = Math.cos(t.rotationY)
  const sin = Math.sin(t.rotationY)
  const wx = t.x + ox * cos + oz * sin
  const wz = t.z - ox * sin + oz * cos
  return [wx, wz]
}
