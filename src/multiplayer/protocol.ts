import {
  PLAYER_COLORS,
  type GameConfig,
  type GameEvent,
  type GameState,
  type PlayerSetupConfig,
  type TokenShape,
} from '../engine'

export interface RoomSeat {
  seatIndex: number
  playerId: string
  sessionId: string | null
  name: string
  isBot: boolean
  color: string
  token: TokenShape
  connected: boolean
  filled: boolean
}

export interface ChatMessage {
  id: string
  playerId: string
  senderName: string
  senderColor: string
  text: string
  emote?: string
  timestamp: number
}

export interface RoomSnapshot {
  roomId: string
  status: 'waiting' | 'playing'
  hostSessionId: string | null
  maxPlayers: number
  config: GameConfig
  seats: RoomSeat[]
  game: GameState | null
  chatMessages: ChatMessage[]
}

export interface RoomWelcomePayload {
  roomId: string
  sessionId: string
  playerId: string
}

export interface RoomActionResultPayload {
  seq: number
  state: GameState
  events: GameEvent[]
  rollPower?: number
}

export interface ClientJoinOptions {
  name?: string
  color?: string
  token?: TokenShape
  maxPlayers?: number
  fillWithBots?: boolean
  config?: Partial<GameConfig>
  resumeKey?: string
}

export const DEFAULT_SEAT_COLORS = PLAYER_COLORS.slice(0, 8)
export const DEFAULT_SEAT_TOKENS: TokenShape[] = [
  'crown',
  'rocket',
  'car',
  'hat',
  'ship',
  'plane',
  'gem',
  'cat',
]

export function seatsToPlayerSetups(seats: RoomSeat[]): PlayerSetupConfig[] {
  return seats
    .filter((s) => s.filled)
    .map((s) => ({
      id: s.playerId,
      name: s.name,
      isBot: s.isBot,
      color: s.color,
      token: s.token,
    }))
}
