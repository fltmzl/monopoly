import {
  BOARD_SIZE,
  BOARD_TILES,
  GO_SALARY,
  JAIL_BAIL_COST,
  JAIL_TILE_ID,
  STARTING_CASH,
  getTileById,
  isOwnableTile,
} from './boardData'
import type {
  GameAction,
  GameEvent,
  GameState,
  Player,
  PlayerSetupConfig,
  ReducerResult,
  Tile,
} from './types'

const MAX_LOGS = 40

function appendLog(logs: string[], entry: string): string[] {
  const next = [entry, ...logs]
  return next.length > MAX_LOGS ? next.slice(0, MAX_LOGS) : next
}

function rollSingleDie(): number {
  return Math.floor(Math.random() * 6) + 1
}

function countOwnedByType(
  owners: Record<number, string>,
  ownerId: string,
  type: Tile['type'],
): number {
  let count = 0
  for (const tile of BOARD_TILES) {
    if (tile.type === type && owners[tile.id] === ownerId) {
      count += 1
    }
  }
  return count
}

function ownsFullColorGroup(
  owners: Record<number, string>,
  ownerId: string,
  group: Tile['group'],
): boolean {
  if (!group) return false
  const groupTiles = BOARD_TILES.filter((t) => t.group === group)
  return groupTiles.length > 0 && groupTiles.every((t) => owners[t.id] === ownerId)
}

export function calculateTileRent(
  tile: Tile,
  owners: Record<number, string>,
  diceTotal: number,
  houses: Record<number, number> = {},
): number {
  const ownerId = owners[tile.id]
  if (!ownerId) return 0

  if (tile.type === 'property') {
    const level = Math.max(0, Math.min(5, houses[tile.id] ?? 0))
    const base = tile.baseRent ?? 0
    if (level > 0) {
      const levels = tile.rentLevels ?? [
        base,
        base * 4,
        base * 11,
        base * 24,
        base * 35,
        base * 48,
      ]
      return levels[level] ?? base
    }
    return ownsFullColorGroup(owners, ownerId, tile.group) ? base * 2 : base
  }

  if (tile.type === 'railroad') {
    const count = countOwnedByType(owners, ownerId, 'railroad')
    return 25 * Math.pow(2, Math.max(0, count - 1))
  }

  if (tile.type === 'utility') {
    const count = countOwnedByType(owners, ownerId, 'utility')
    return diceTotal * (count >= 2 ? 10 : 4)
  }

  return 0
}

function findNextActivePlayerIndex(players: Player[], fromIndex: number): number {
  const total = players.length
  for (let offset = 1; offset <= total; offset += 1) {
    const candidate = (fromIndex + offset) % total
    if (!players[candidate].bankrupt) {
      return candidate
    }
  }
  return fromIndex
}

function checkWinner(players: Player[]): Player | null {
  const active = players.filter((p) => !p.bankrupt)
  return active.length === 1 ? active[0] : null
}

function settleBankruptcy(
  players: Player[],
  owners: Record<number, string>,
  houses: Record<number, number>,
  bankruptPlayerId: string,
  creditorId?: string,
): { players: Player[]; owners: Record<number, string>; houses: Record<number, number> } {
  const nextPlayers = players.map((p) =>
    p.id === bankruptPlayerId ? { ...p, cash: 0, bankrupt: true } : p,
  )
  const nextOwners: Record<number, string> = {}
  const nextHouses: Record<number, number> = { ...houses }
  for (const [tileIdStr, owner] of Object.entries(owners)) {
    const tileId = Number(tileIdStr)
    if (owner === bankruptPlayerId) {
      if (creditorId) {
        nextOwners[tileId] = creditorId
      } else {
        delete nextHouses[tileId]
      }
      // If no creditor (bank/tax), property becomes unowned again
    } else {
      nextOwners[tileId] = owner
    }
  }
  return { players: nextPlayers, owners: nextOwners, houses: nextHouses }
}

export function createInitialGameState(setups: PlayerSetupConfig[]): GameState {
  if (setups.length < 2 || setups.length > 4) {
    throw new Error('Monopoly supports between 2 and 4 players.')
  }

  const players: Player[] = setups.map((s) => ({
    id: s.id,
    name: s.name,
    isBot: s.isBot,
    color: s.color,
    token: s.token,
    cash: STARTING_CASH,
    position: 0,
    inJail: false,
    jailTurns: 0,
    bankrupt: false,
  }))

  return {
    players,
    currentPlayerIndex: 0,
    phase: 'awaiting_roll',
    turnNumber: 1,
    lastDice: null,
    doublesCount: 0,
    owners: {},
    houses: {},
    pendingPropertyTileId: null,
    winnerId: null,
    logs: [`Permainan dimulai! Giliran ${players[0].name} melempar dadu.`],
  }
}

export function gameReducer(state: GameState, action: GameAction): ReducerResult {
  if (state.phase === 'game_over') {
    return { state, events: [] }
  }

  const currentPlayer = state.players[state.currentPlayerIndex]
  if (!currentPlayer || currentPlayer.bankrupt || currentPlayer.id !== action.playerId) {
    return { state, events: [] }
  }

  switch (action.type) {
    case 'ROLL_DICE':
      return handleRollDice(state, currentPlayer, action.forcedDice)
    case 'PAY_JAIL_BAIL':
      return handlePayJailBail(state, currentPlayer)
    case 'BUY_PROPERTY':
      return handleBuyProperty(state, currentPlayer, action.tileId)
    case 'SKIP_PROPERTY':
      return handleSkipProperty(state, currentPlayer, action.tileId)
    case 'END_TURN':
      return handleEndTurn(state, currentPlayer)
    default:
      return { state, events: [] }
  }
}

function handlePayJailBail(state: GameState, currentPlayer: Player): ReducerResult {
  if (
    state.phase !== 'awaiting_roll' ||
    !currentPlayer.inJail ||
    currentPlayer.cash < JAIL_BAIL_COST
  ) {
    return { state, events: [] }
  }

  const players = state.players.map((p) =>
    p.id === currentPlayer.id
      ? {
          ...p,
          cash: p.cash - JAIL_BAIL_COST,
          inJail: false,
          jailTurns: 0,
        }
      : p,
  )

  const events: GameEvent[] = [
    { type: 'JAIL_BAIL_PAID', playerId: currentPlayer.id, amount: JAIL_BAIL_COST },
    { type: 'FREED_FROM_JAIL', playerId: currentPlayer.id, method: 'bail' },
  ]

  const logs = appendLog(
    state.logs,
    `${currentPlayer.name} membayar denda $${JAIL_BAIL_COST} dan bebas dari Penjara!`,
  )

  return {
    state: {
      ...state,
      players,
      logs,
    },
    events,
  }
}

function handleRollDice(
  state: GameState,
  currentPlayer: Player,
  forcedDice?: [number, number],
): ReducerResult {
  if (state.phase !== 'awaiting_roll') {
    return { state, events: [] }
  }

  const d1 = forcedDice ? forcedDice[0] : rollSingleDie()
  const d2 = forcedDice ? forcedDice[1] : rollSingleDie()
  const dice: [number, number] = [d1, d2]
  const diceTotal = d1 + d2
  const isDouble = d1 === d2

  // Special handling if player starts roll inside Penjara
  if (currentPlayer.inJail) {
    const events: GameEvent[] = [
      {
        type: 'DICE_ROLLED',
        playerId: currentPlayer.id,
        dice,
        isDouble,
        doublesCount: 0,
      },
    ]

    let logs = appendLog(
      state.logs,
      `${currentPlayer.name} (di Penjara) melempar ${d1} + ${d2}${isDouble ? ' — KEMBAR! BEBAS!' : ''}`,
    )

    if (!isDouble) {
      const nextJailTurns = currentPlayer.jailTurns + 1
      if (nextJailTurns < 3) {
        const players = state.players.map((p) =>
          p.id === currentPlayer.id ? { ...p, jailTurns: nextJailTurns } : p,
        )
        const message = `Belum kembar! Tetap di Penjara (${nextJailTurns}/3).`
        events.push({
          type: 'INFO_NOTICE',
          playerId: currentPlayer.id,
          tileId: JAIL_TILE_ID,
          message,
        })
        logs = appendLog(logs, `${currentPlayer.name}: ${message}`)
        return {
          state: {
            ...state,
            players,
            phase: 'awaiting_end_turn',
            lastDice: dice,
            doublesCount: 0,
            logs,
          },
          events,
        }
      }

      // 3rd turn failed -> mandatory $50 bail to leave Jail
      if (currentPlayer.cash < JAIL_BAIL_COST) {
        const paid = currentPlayer.cash
        const settled = settleBankruptcy(state.players, state.owners, state.houses, currentPlayer.id)
        events.push({ type: 'JAIL_BAIL_PAID', playerId: currentPlayer.id, amount: paid })
        events.push({ type: 'PLAYER_BANKRUPT', playerId: currentPlayer.id })
        logs = appendLog(logs, `${currentPlayer.name} tidak sanggup bayar denda Penjara dan BANGKRUT!`)

        const winner = checkWinner(settled.players)
        if (winner) {
          events.push({ type: 'GAME_WON', winnerId: winner.id })
          logs = appendLog(logs, `${winner.name} memenangkan permainan!`)
          return {
            state: {
              ...state,
              players: settled.players,
              owners: settled.owners,
              houses: settled.houses,
              phase: 'game_over',
              winnerId: winner.id,
              lastDice: dice,
              doublesCount: 0,
              logs,
            },
            events,
          }
        }

        const nextIdx = findNextActivePlayerIndex(settled.players, state.currentPlayerIndex)
        const nextPlayer = settled.players[nextIdx]
        const nextTurn = state.turnNumber + 1
        events.push({
          type: 'TURN_ENDED',
          fromPlayerId: currentPlayer.id,
          nextPlayerId: nextPlayer.id,
          turnNumber: nextTurn,
        })
        logs = appendLog(logs, `Giliran ${nextPlayer.name} melempar dadu.`)
        return {
          state: {
            ...state,
            players: settled.players,
            owners: settled.owners,
            houses: settled.houses,
            currentPlayerIndex: nextIdx,
            phase: 'awaiting_roll',
            turnNumber: nextTurn,
            lastDice: dice,
            doublesCount: 0,
            logs,
          },
          events,
        }
      }

      const freedPlayers = state.players.map((p) =>
        p.id === currentPlayer.id
          ? { ...p, cash: p.cash - JAIL_BAIL_COST, inJail: false, jailTurns: 0 }
          : p,
      )
      events.push({ type: 'JAIL_BAIL_PAID', playerId: currentPlayer.id, amount: JAIL_BAIL_COST })
      events.push({ type: 'FREED_FROM_JAIL', playerId: currentPlayer.id, method: 'third_turn' })
      logs = appendLog(
        logs,
        `${currentPlayer.name} membayar denda wajib $${JAIL_BAIL_COST} (giliran ke-3) dan keluar Penjara!`,
      )

      return resolveBoardMovement(
        { ...state, players: freedPlayers, lastDice: dice, doublesCount: 0, logs },
        freedPlayers[state.currentPlayerIndex],
        dice,
        diceTotal,
        false,
        events,
      )
    }

    // Rolled double in Jail -> free immediately and move (no bonus roll)
    const freedPlayers = state.players.map((p) =>
      p.id === currentPlayer.id ? { ...p, inJail: false, jailTurns: 0 } : p,
    )
    events.push({ type: 'FREED_FROM_JAIL', playerId: currentPlayer.id, method: 'double' })
    return resolveBoardMovement(
      { ...state, players: freedPlayers, lastDice: dice, doublesCount: 0, logs },
      freedPlayers[state.currentPlayerIndex],
      dice,
      diceTotal,
      false,
      events,
    )
  }

  const rawDoublesCount = isDouble ? state.doublesCount + 1 : 0
  const hitMaxDoubles = rawDoublesCount >= 3
  const nextDoublesCount = hitMaxDoubles ? 0 : rawDoublesCount

  const events: GameEvent[] = [
    {
      type: 'DICE_ROLLED',
      playerId: currentPlayer.id,
      dice,
      isDouble,
      doublesCount: nextDoublesCount,
    },
  ]

  let logs = appendLog(
    state.logs,
    `${currentPlayer.name} melempar ${d1} + ${d2} (${diceTotal})${isDouble ? ' — KEMBAR!' : ''}`,
  )

  if (hitMaxDoubles) {
    const jailedPlayers = state.players.map((p) =>
      p.id === currentPlayer.id
        ? { ...p, position: JAIL_TILE_ID, inJail: true, jailTurns: 0 }
        : p,
    )
    events.push({
      type: 'SENT_TO_JAIL',
      playerId: currentPlayer.id,
      fromTileId: currentPlayer.position,
      reason: 'three_doubles',
    })
    logs = appendLog(
      logs,
      `${currentPlayer.name} lempar kembar 3x berturut-turut dan langsung masuk Penjara!`,
    )
    return {
      state: {
        ...state,
        players: jailedPlayers,
        phase: 'awaiting_end_turn',
        lastDice: dice,
        doublesCount: 0,
        pendingPropertyTileId: null,
        logs,
      },
      events,
    }
  }

  return resolveBoardMovement(
    { ...state, doublesCount: nextDoublesCount, logs },
    currentPlayer,
    dice,
    diceTotal,
    isDouble,
    events,
  )
}

function resolveBoardMovement(
  state: GameState,
  currentPlayer: Player,
  dice: [number, number],
  diceTotal: number,
  allowDoubleRollAgain: boolean,
  events: GameEvent[],
): ReducerResult {
  let logs = state.logs
  const from = currentPlayer.position
  const rawNext = from + diceTotal
  const to = rawNext % BOARD_SIZE
  const passedGo = rawNext >= BOARD_SIZE

  let players = state.players.map((p) =>
    p.id === currentPlayer.id
      ? {
          ...p,
          position: to,
          cash: passedGo ? p.cash + GO_SALARY : p.cash,
        }
      : p,
  )

  events.push({
    type: 'TOKEN_MOVED',
    playerId: currentPlayer.id,
    from,
    to,
    steps: diceTotal,
    passedGo,
  })

  if (passedGo) {
    events.push({
      type: 'PASSED_GO',
      playerId: currentPlayer.id,
      amount: GO_SALARY,
    })
    logs = appendLog(logs, `${currentPlayer.name} melewati MULAI dan mendapat $${GO_SALARY}!`)
  }

  let owners = state.owners
  let houses = state.houses
  const updatedPlayer = players[state.currentPlayerIndex]
  const landedTile = getTileById(to)
  let nextPhase: GameState['phase'] = allowDoubleRollAgain ? 'awaiting_roll' : 'awaiting_end_turn'
  let pendingPropertyTileId: number | null = null
  let winnerId: string | null = null
  let finalDoublesCount = state.doublesCount

  if (landedTile.type === 'go_to_jail') {
    players = players.map((p) =>
      p.id === updatedPlayer.id
        ? { ...p, position: JAIL_TILE_ID, inJail: true, jailTurns: 0 }
        : p,
    )
    nextPhase = 'awaiting_end_turn'
    finalDoublesCount = 0
    events.push({
      type: 'SENT_TO_JAIL',
      playerId: updatedPlayer.id,
      fromTileId: landedTile.id,
      reason: 'go_to_jail_tile',
    })
    logs = appendLog(
      logs,
      `${updatedPlayer.name} menginjak Masuk Penjara dan langsung dikirim ke Penjara!`,
    )
  } else if (isOwnableTile(landedTile)) {
    const ownerId = owners[landedTile.id]
    if (!ownerId) {
      const price = landedTile.price ?? 0
      if (updatedPlayer.cash >= price) {
        nextPhase = 'awaiting_decision'
        pendingPropertyTileId = landedTile.id
        events.push({
          type: 'PROPERTY_OFFERED',
          playerId: updatedPlayer.id,
          tileId: landedTile.id,
          price,
        })
      } else {
        const message = `Uang tidak cukup ($${price}) untuk membeli ${landedTile.name}.`
        events.push({
          type: 'INFO_NOTICE',
          playerId: updatedPlayer.id,
          tileId: landedTile.id,
          message,
        })
        logs = appendLog(logs, `${updatedPlayer.name} singgah di ${landedTile.name} (${message})`)
      }
    } else if (ownerId === updatedPlayer.id) {
      const message = `Singgah aman di ${landedTile.name} milik sendiri.`
      events.push({
        type: 'INFO_NOTICE',
        playerId: updatedPlayer.id,
        tileId: landedTile.id,
        message,
      })
    } else {
      const rent = calculateTileRent(landedTile, owners, diceTotal, houses)
      const owner = players.find((p) => p.id === ownerId)
      if (owner && !owner.bankrupt) {
        if (updatedPlayer.cash >= rent) {
          players = players.map((p) => {
            if (p.id === updatedPlayer.id) return { ...p, cash: p.cash - rent }
            if (p.id === owner.id) return { ...p, cash: p.cash + rent }
            return p
          })
          events.push({
            type: 'RENT_PAID',
            fromPlayerId: updatedPlayer.id,
            toPlayerId: owner.id,
            tileId: landedTile.id,
            amount: rent,
          })
          logs = appendLog(
            logs,
            `${updatedPlayer.name} membayar sewa $${rent} ke ${owner.name} untuk ${landedTile.name}.`,
          )
        } else {
          const paid = updatedPlayer.cash
          players = players.map((p) =>
            p.id === owner.id ? { ...p, cash: p.cash + paid } : p,
          )
          const settled = settleBankruptcy(players, owners, houses, updatedPlayer.id, owner.id)
          players = settled.players
          owners = settled.owners
          houses = settled.houses

          events.push({
            type: 'RENT_PAID',
            fromPlayerId: updatedPlayer.id,
            toPlayerId: owner.id,
            tileId: landedTile.id,
            amount: paid,
          })
          events.push({
            type: 'PLAYER_BANKRUPT',
            playerId: updatedPlayer.id,
            creditorId: owner.id,
          })
          logs = appendLog(
            logs,
            `${updatedPlayer.name} tidak sanggup membayar sewa $${rent} ke ${owner.name} dan BANGKRUT!`,
          )

          const winner = checkWinner(players)
          if (winner) {
            nextPhase = 'game_over'
            winnerId = winner.id
            events.push({ type: 'GAME_WON', winnerId: winner.id })
            logs = appendLog(logs, `${winner.name} memenangkan permainan!`)
          } else {
            nextPhase = 'awaiting_end_turn'
          }
        }
      }
    }
  } else if (landedTile.type === 'tax') {
    const taxAmount = landedTile.taxAmount ?? 0
    if (updatedPlayer.cash >= taxAmount) {
      players = players.map((p) =>
        p.id === updatedPlayer.id ? { ...p, cash: p.cash - taxAmount } : p,
      )
      events.push({
        type: 'TAX_PAID',
        playerId: updatedPlayer.id,
        tileId: landedTile.id,
        amount: taxAmount,
      })
      logs = appendLog(logs, `${updatedPlayer.name} membayar $${taxAmount} (${landedTile.name}).`)
    } else {
      const paid = updatedPlayer.cash
      const settled = settleBankruptcy(players, owners, houses, updatedPlayer.id)
      players = settled.players
      owners = settled.owners
      houses = settled.houses
      events.push({
        type: 'TAX_PAID',
        playerId: updatedPlayer.id,
        tileId: landedTile.id,
        amount: paid,
      })
      events.push({
        type: 'PLAYER_BANKRUPT',
        playerId: updatedPlayer.id,
      })
      logs = appendLog(logs, `${updatedPlayer.name} BANGKRUT saat membayar ${landedTile.name}!`)

      const winner = checkWinner(players)
      if (winner) {
        nextPhase = 'game_over'
        winnerId = winner.id
        events.push({ type: 'GAME_WON', winnerId: winner.id })
        logs = appendLog(logs, `${winner.name} memenangkan permainan!`)
      } else {
        nextPhase = 'awaiting_end_turn'
      }
    }
  } else if (landedTile.type !== 'go') {
    const noticeByType: Partial<Record<Tile['type'], string>> = {
      jail: 'Penjara (Hanya Lewat) — cuma berkunjung, aman!',
      free_parking: 'Transit Bebas — santai sejenak!',
      chance: 'Petak Kartu Undian (kartu hadir di Fase 2)!',
      community_chest: 'Petak Paspor Traveling (kartu hadir di Fase 2)!',
    }
    const message = noticeByType[landedTile.type] ?? `Singgah di ${landedTile.name}.`
    events.push({
      type: 'INFO_NOTICE',
      playerId: updatedPlayer.id,
      tileId: landedTile.id,
      message,
    })
    logs = appendLog(logs, `${updatedPlayer.name}: ${message}`)
  }

  // If player went bankrupt with other active players still playing, auto-advance turn cleanly
  const currentAfter = players[state.currentPlayerIndex]
  let nextPlayerIndex = state.currentPlayerIndex
  let nextTurnNumber = state.turnNumber

  if (currentAfter.bankrupt && nextPhase !== 'game_over') {
    nextPlayerIndex = findNextActivePlayerIndex(players, state.currentPlayerIndex)
    nextTurnNumber += 1
    nextPhase = 'awaiting_roll'
    finalDoublesCount = 0
    const nextPlayer = players[nextPlayerIndex]
    events.push({
      type: 'TURN_ENDED',
      fromPlayerId: currentAfter.id,
      nextPlayerId: nextPlayer.id,
      turnNumber: nextTurnNumber,
    })
    logs = appendLog(logs, `Giliran ${nextPlayer.name} melempar dadu.`)
  }

  return {
    state: {
      ...state,
      players,
      currentPlayerIndex: nextPlayerIndex,
      phase: nextPhase,
      turnNumber: nextTurnNumber,
      lastDice: dice,
      doublesCount: finalDoublesCount,
      owners,
      houses,
      pendingPropertyTileId,
      winnerId,
      logs,
    },
    events,
  }
}

function handleBuyProperty(
  state: GameState,
  currentPlayer: Player,
  tileId: number,
): ReducerResult {
  if (state.phase !== 'awaiting_decision' || state.pendingPropertyTileId !== tileId) {
    return { state, events: [] }
  }

  const tile = getTileById(tileId)
  const price = tile.price ?? 0
  if (!isOwnableTile(tile) || state.owners[tileId] || currentPlayer.cash < price) {
    return { state, events: [] }
  }

  const players = state.players.map((p) =>
    p.id === currentPlayer.id ? { ...p, cash: p.cash - price } : p,
  )
  const owners = { ...state.owners, [tileId]: currentPlayer.id }
  const canRollAgain = state.doublesCount > 0
  const nextPhase: GameState['phase'] = canRollAgain ? 'awaiting_roll' : 'awaiting_end_turn'

  const events: GameEvent[] = [
    {
      type: 'PROPERTY_BOUGHT',
      playerId: currentPlayer.id,
      tileId,
      price,
    },
  ]

  const logs = appendLog(
    state.logs,
    `${currentPlayer.name} membeli ${tile.name} seharga $${price}!${
      canRollAgain ? ' (Lempar lagi karena kembar!)' : ''
    }`,
  )

  return {
    state: {
      ...state,
      players,
      owners,
      phase: nextPhase,
      pendingPropertyTileId: null,
      logs,
    },
    events,
  }
}

function handleSkipProperty(
  state: GameState,
  currentPlayer: Player,
  tileId: number,
): ReducerResult {
  if (state.phase !== 'awaiting_decision' || state.pendingPropertyTileId !== tileId) {
    return { state, events: [] }
  }

  const tile = getTileById(tileId)
  const canRollAgain = state.doublesCount > 0
  const nextPhase: GameState['phase'] = canRollAgain ? 'awaiting_roll' : 'awaiting_end_turn'

  const events: GameEvent[] = [
    {
      type: 'PROPERTY_SKIPPED',
      playerId: currentPlayer.id,
      tileId,
    },
  ]

  const logs = appendLog(
    state.logs,
    `${currentPlayer.name} melewati pembelian ${tile.name}.${
      canRollAgain ? ' (Lempar lagi karena kembar!)' : ''
    }`,
  )

  return {
    state: {
      ...state,
      phase: nextPhase,
      pendingPropertyTileId: null,
      logs,
    },
    events,
  }
}

function handleEndTurn(state: GameState, currentPlayer: Player): ReducerResult {
  if (state.phase !== 'awaiting_end_turn') {
    return { state, events: [] }
  }

  const nextIndex = findNextActivePlayerIndex(state.players, state.currentPlayerIndex)
  const nextPlayer = state.players[nextIndex]
  const nextTurnNumber = state.turnNumber + 1

  const events: GameEvent[] = [
    {
      type: 'TURN_ENDED',
      fromPlayerId: currentPlayer.id,
      nextPlayerId: nextPlayer.id,
      turnNumber: nextTurnNumber,
    },
  ]

  const logs = appendLog(state.logs, `Giliran ${nextPlayer.name} melempar dadu.`)

  return {
    state: {
      ...state,
      currentPlayerIndex: nextIndex,
      phase: 'awaiting_roll',
      turnNumber: nextTurnNumber,
      doublesCount: 0,
      pendingPropertyTileId: null,
      logs,
    },
    events,
  }
}
