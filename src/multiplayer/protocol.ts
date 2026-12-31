import {
  PLAYER_COLORS,
  type DiceSkinId,
  type GameConfig,
  type GameEvent,
  type GameState,
  type PlayerSetupConfig,
  type PlayerTitleId,
  type TeamId,
  type TokenShape,
} from '../engine'

export interface PlayerAccountProfile {
  username: string
  equippedDice: DiceSkinId
  unlockedDice: DiceSkinId[]
  totalWins: number
  totalMatches: number
  gachaDrawsUsed: number
  availableGachaTickets: number
  milestoneClaimsUsed?: number
  availableMilestoneDicePicks?: number
  lastColor: string | null
  lastToken: TokenShape | null
  dominantTitle?: PlayerTitleId | null
  titleCounts?: Partial<Record<PlayerTitleId, number>>
  hasPassword: boolean
  mustChangePassword: boolean
  createdAt: number
  updatedAt: number
}

export interface LeaderboardEntry {
  rank: number
  username: string
  totalWins: number
  totalMatches: number
  equippedDice: DiceSkinId
  unlockedCount: number
  dominantTitle?: PlayerTitleId | null
  lastWinAt: number | null
}

export interface GachaRollResponse {
  alreadyComplete: boolean
  unlockedDiceId: DiceSkinId | null
  profile: PlayerAccountProfile
}

export interface FriendEntry {
  username: string
  equippedDice: DiceSkinId
  totalWins: number
  totalMatches: number
  dominantTitle?: PlayerTitleId | null
  online: boolean
  roomId: string | null
  since: number
}

export interface FriendRequestEntry {
  username: string
  equippedDice: DiceSkinId
  totalWins: number
  createdAt: number
}

export interface RoomInvitePayload {
  id: string
  fromUsername: string
  roomId: string
  boardPreset?: GameConfig['boardPreset']
  createdAt: number
  expiresAt: number
}

export interface FriendsOverviewResponse {
  friends: FriendEntry[]
  incomingRequests: FriendRequestEntry[]
  outgoingRequests: FriendRequestEntry[]
  roomInvites: RoomInvitePayload[]
}

export interface VictoryGachaEntry {
  playerId: string
  username: string
  eligible: boolean
  status: 'ready' | 'revealed' | 'complete'
  unlockedDiceId: DiceSkinId | null
}

export interface VictoryGachaState {
  matchId: string
  winnerPlayerId: string
  winnerUsername: string
  eligible: boolean
  status: 'ready' | 'revealed' | 'complete'
  unlockedDiceId: DiceSkinId | null
  reason?: string
  entries?: VictoryGachaEntry[]
}

export interface RoomSeat {
  seatIndex: number
  playerId: string
  sessionId: string | null
  name: string
  accountUsername?: string | null
  diceSkin?: DiceSkinId
  careerTitle?: PlayerTitleId | null
  isBot: boolean
  color: string
  teamId?: TeamId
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
  mentionedPlayerIds?: string[]
  timestamp: number
}

export type PauseReason = 'manual_host' | 'all_disconnected' | 'autosave'

export interface PublicSavedSeatBinding {
  seatIndex: number
  playerId: string
  name: string
  color: string
  teamId?: TeamId | null
  token: TokenShape
  wasBot: boolean
  cash: number
  propertyCount: number
  bankrupt: boolean
}

export interface SavedSeatBinding extends PublicSavedSeatBinding {
  resumeKey: string | null
}

export interface PendingClaimant {
  sessionId: string
  name: string
  connected: boolean
}

export interface SavedSessionSummary {
  saveId: string
  roomCodeOrigin: string
  hostUsername?: string | null
  boardPreset?: GameConfig['boardPreset']
  turnNumber: number
  phase: GameState['phase']
  pauseReason: PauseReason
  createdAt: number
  updatedAt: number
  players: PublicSavedSeatBinding[]
  activeRoomId?: string
  activeStatus?: 'waiting' | 'playing'
  activePaused?: boolean
}

export interface SavedSessionPayload {
  version: 1
  saveId: string
  roomCodeOrigin: string
  hostUsername?: string | null
  createdAt: number
  updatedAt: number
  pauseReason: PauseReason
  maxPlayers: number
  gameConfig: GameConfig
  gameState: GameState
  seatBindings: SavedSeatBinding[]
  chatMessages: ChatMessage[]
}

export interface RoomSnapshot {
  roomId: string
  actionSeq: number
  status: 'waiting' | 'playing'
  hostSessionId: string | null
  maxPlayers: number
  config: GameConfig
  teamColors?: Record<TeamId, string>
  seats: RoomSeat[]
  game: GameState | null
  chatMessages: ChatMessage[]
  saveId: string | null
  isResumedRoom: boolean
  pausedByHost: boolean
  savedSeatBindings: PublicSavedSeatBinding[]
  pendingClaimants: PendingClaimant[]
  tradeComposingPlayerId: string | null
  victoryGacha: VictoryGachaState | null
  turnRemainingMs?: number | null
  afkTurnPlayerId?: string | null
  spectatorCount?: number
}

export interface LiveRoomPlayerSummary {
  name: string
  color: string
  isBot: boolean
  bankrupt: boolean
}

export interface LiveRoomSummary {
  roomId: string
  boardPreset: GameConfig['boardPreset']
  turnNumber: number
  phase: GameState['phase']
  playerCount: number
  humanCount: number
  spectatorCount: number
  players: LiveRoomPlayerSummary[]
}

export interface RoomWelcomePayload {
  roomId: string
  sessionId: string
  playerId: string
  isSpectator?: boolean
}

export interface RoomSessionPausedPayload {
  saveId: string
  reason: PauseReason
  message: string
}

export interface RoomActionResultPayload {
  seq: number
  state: GameState
  events: GameEvent[]
  rollPower?: number
  turnRemainingMs?: number | null
  afkTurnPlayerId?: string | null
}

export interface RoomHandoffTokenPayload {
  roomId: string
  playerId: string
  handoffToken: string
  expiresAt: number
}

export interface RoomHandedOffPayload {
  roomId: string
  playerId: string
  message: string
}

export interface ClientJoinOptions {
  name?: string
  authToken?: string
  color?: string
  token?: TokenShape
  diceSkin?: DiceSkinId
  maxPlayers?: number
  fillWithBots?: boolean
  config?: Partial<GameConfig>
  resumeKey?: string
  resumeSaveId?: string
  handoffToken?: string
  spectate?: boolean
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

export function seatsToPlayerSetups(
  seats: RoomSeat[],
  teamMode = false,
  teamColors?: Partial<Record<TeamId, string>>,
): PlayerSetupConfig[] {
  return seats
    .filter((s) => s.filled)
    .map((s) => {
      const resolvedTeamId = s.teamId ?? 'team_1'
      const resolvedColor =
        teamMode && teamColors?.[resolvedTeamId] ? teamColors[resolvedTeamId]! : s.color
      return {
        id: s.playerId,
        name: s.name,
        isBot: s.isBot,
        color: resolvedColor,
        teamId: teamMode ? resolvedTeamId : null,
        token: s.token,
        diceSkin: s.diceSkin,
        careerTitle: s.careerTitle ?? null,
      }
    })
}
