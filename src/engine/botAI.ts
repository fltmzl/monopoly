import { BOARD_TILES, JAIL_BAIL_COST, getTileById } from './boardData'
import type { GameAction, GameState } from './types'

const SAFETY_CASH_RESERVE = 120

export function decideBotAction(state: GameState): GameAction | null {
  if (state.phase === 'game_over') return null

  const currentPlayer = state.players[state.currentPlayerIndex]
  if (!currentPlayer || !currentPlayer.isBot || currentPlayer.bankrupt) {
    return null
  }

  if (state.phase === 'awaiting_roll') {
    if (currentPlayer.inJail && currentPlayer.cash >= JAIL_BAIL_COST + 200) {
      return { type: 'PAY_JAIL_BAIL', playerId: currentPlayer.id }
    }
    return { type: 'ROLL_DICE', playerId: currentPlayer.id }
  }

  if (state.phase === 'awaiting_decision' && state.pendingPropertyTileId !== null) {
    const tileId = state.pendingPropertyTileId
    const tile = getTileById(tileId)
    const price = tile.price ?? 0

    if (currentPlayer.cash < price) {
      return { type: 'SKIP_PROPERTY', playerId: currentPlayer.id, tileId }
    }

    const ownedCount = Object.values(state.owners).filter(
      (ownerId) => ownerId === currentPlayer.id,
    ).length

    // Check if buying completes a color group
    const completesGroup =
      tile.group !== undefined &&
      BOARD_TILES.filter((t) => t.group === tile.group && t.id !== tile.id).every(
        (t) => state.owners[t.id] === currentPlayer.id,
      )

    const keepsHealthyReserve = currentPlayer.cash - price >= SAFETY_CASH_RESERVE
    const earlyGameExpansion = ownedCount < 3 && currentPlayer.cash >= price

    if (completesGroup || keepsHealthyReserve || earlyGameExpansion) {
      return { type: 'BUY_PROPERTY', playerId: currentPlayer.id, tileId }
    }

    return { type: 'SKIP_PROPERTY', playerId: currentPlayer.id, tileId }
  }

  if (state.phase === 'awaiting_end_turn') {
    return { type: 'END_TURN', playerId: currentPlayer.id }
  }

  return null
}
