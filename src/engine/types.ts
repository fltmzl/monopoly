export type ColorGroup =
  | 'brown'
  | 'lightBlue'
  | 'pink'
  | 'orange'
  | 'red'
  | 'yellow'
  | 'green'
  | 'darkBlue'

export type TileType =
  | 'go'
  | 'property'
  | 'railroad'
  | 'utility'
  | 'tax'
  | 'chance'
  | 'community_chest'
  | 'jail'
  | 'free_parking'
  | 'go_to_jail'

export type TokenShape = 'crown' | 'rocket' | 'car' | 'hat'

export type AsianCountryCode = 'vn' | 'th' | 'my' | 'id' | 'cn' | 'kr' | 'jp' | 'sg'

export interface Tile {
  id: number
  name: string
  shortName: string
  type: TileType
  group?: ColorGroup
  countryCode?: AsianCountryCode
  isCountryHub?: boolean
  image?: string
  price?: number
  baseRent?: number
  rentLevels?: [number, number, number, number, number, number]
  houseCost?: number
  mortgageValue?: number
  taxAmount?: number
}

export interface Player {
  id: string
  name: string
  isBot: boolean
  color: string
  token: TokenShape
  cash: number
  position: number
  inJail: boolean
  jailTurns: number
  bankrupt: boolean
}

export type TurnPhase =
  | 'awaiting_roll'
  | 'awaiting_decision'
  | 'awaiting_end_turn'
  | 'game_over'

export interface GameState {
  players: Player[]
  currentPlayerIndex: number
  phase: TurnPhase
  turnNumber: number
  lastDice: [number, number] | null
  doublesCount: number
  owners: Record<number, string>
  houses: Record<number, number>
  pendingPropertyTileId: number | null
  winnerId: string | null
  logs: string[]
}

export type GameAction =
  | {
      type: 'ROLL_DICE'
      playerId: string
      forcedDice?: [number, number]
    }
  | {
      type: 'PAY_JAIL_BAIL'
      playerId: string
    }
  | {
      type: 'BUY_PROPERTY'
      playerId: string
      tileId: number
    }
  | {
      type: 'SKIP_PROPERTY'
      playerId: string
      tileId: number
    }
  | {
      type: 'END_TURN'
      playerId: string
    }

export type GameEvent =
  | {
      type: 'DICE_ROLLED'
      playerId: string
      dice: [number, number]
      isDouble: boolean
      doublesCount: number
    }
  | {
      type: 'TOKEN_MOVED'
      playerId: string
      from: number
      to: number
      steps: number
      passedGo: boolean
    }
  | {
      type: 'PASSED_GO'
      playerId: string
      amount: number
    }
  | {
      type: 'PROPERTY_OFFERED'
      playerId: string
      tileId: number
      price: number
    }
  | {
      type: 'PROPERTY_BOUGHT'
      playerId: string
      tileId: number
      price: number
    }
  | {
      type: 'PROPERTY_SKIPPED'
      playerId: string
      tileId: number
    }
  | {
      type: 'RENT_PAID'
      fromPlayerId: string
      toPlayerId: string
      tileId: number
      amount: number
    }
  | {
      type: 'TAX_PAID'
      playerId: string
      tileId: number
      amount: number
    }
  | {
      type: 'PLAYER_BANKRUPT'
      playerId: string
      creditorId?: string
    }
  | {
      type: 'SENT_TO_JAIL'
      playerId: string
      fromTileId: number
      reason: 'go_to_jail_tile' | 'three_doubles'
    }
  | {
      type: 'JAIL_BAIL_PAID'
      playerId: string
      amount: number
    }
  | {
      type: 'FREED_FROM_JAIL'
      playerId: string
      method: 'double' | 'bail' | 'third_turn'
    }
  | {
      type: 'INFO_NOTICE'
      playerId: string
      tileId: number
      message: string
    }
  | {
      type: 'TURN_ENDED'
      fromPlayerId: string
      nextPlayerId: string
      turnNumber: number
    }
  | {
      type: 'GAME_WON'
      winnerId: string
    }

export interface ReducerResult {
  state: GameState
  events: GameEvent[]
}

export interface PlayerSetupConfig {
  id: string
  name: string
  isBot: boolean
  color: string
  token: TokenShape
}
