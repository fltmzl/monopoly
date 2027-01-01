import type { DiceSkinId } from './diceCatalog'
import type { CodingChallenge } from './codingChallenges'

export type ColorGroup =
  | 'brown'
  | 'lightBlue'
  | 'pink'
  | 'orange'
  | 'red'
  | 'yellow'
  | 'green'
  | 'darkBlue'
  | 'teal'
  | 'violet'
  | 'amber'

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
  | 'festival_zone'
  | 'global_auction'
  | 'district_economy'
  | 'toll_bridge'
  | 'commercial_hub'
  | 'monument'

export type TokenShape =
  | 'crown'
  | 'rocket'
  | 'car'
  | 'hat'
  | 'ship'
  | 'plane'
  | 'gem'
  | 'cat'
  | 'turban'
  | 'mouse'
  | 'pig'
  | 'caping'
  | 'cowboy'
  | 'barbie'
  | 'lion'
  | 'monkey'
  | 'supra'
  | 'shinchan'
  | 'elephant'

export type AsianCountryCode =
  | 'vn'
  | 'th'
  | 'my'
  | 'id'
  | 'cn'
  | 'kr'
  | 'jp'
  | 'sg'
  | 'kh'
  | 'in'
  | 'ae'
  | 'jt_brebes'
  | 'jt_pemalang'
  | 'jt_pekalongan'
  | 'jt_cilacap'
  | 'jt_kebumen'
  | 'jt_kudus'
  | 'jt_magelang'
  | 'jt_semarang'
  | 'jt_solo'
  | 'jt_jogja'
  | 'jt_purwokerto'

export type TeamId = 'team_1' | 'team_2' | 'team_3' | 'team_4'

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

export type CardDeckType = 'chance' | 'community_chest'

export interface HeldDeckCard {
  deck: CardDeckType
  cardIndex: number
}

export type HiddenTrapKind = 'cash_bomb' | 'teleport_owner' | 'steal_card' | 'jail_trap' | 'net_snare'

export interface HiddenTrap {
  id: string
  ownerId: string
  tileId: number
  kind: HiddenTrapKind
}

export type PassiveSkillId =
  | 'land_broker'
  | 'master_builder'
  | 'rent_tycoon'
  | 'thick_shield'
  | 'tax_evader'
  | 'passport_vip'
  | 'lucky_double'
  | 'sabotage_ward'
  | 'toll_collector'
  | 'rent_skimmer'
  | 'hush_money'
  | 'loan_shark'
  | 'overclock'
  | 'packet_sniffer'

export type ActiveSkillId =
  | 'precision_roll'
  | 'instant_cash'
  | 'rent_immunity'
  | 'turbo_boost'
  | 'pickpocket'
  | 'deploy_trap'
  | 'freeze_rent'
  | 'quick_upgrade'
  | 'body_swap'
  | 'rent_hijack'
  | 'scapegoat_bill'
  | 'curse_roll'
  | 'police_trap'
  | 'skill_spoof'
  | 'packet_split'

export type CardEffect =
  | { kind: 'cash'; delta: number }
  | { kind: 'collect_from_all'; amountPerPlayer: number }
  | { kind: 'pay_per_building'; houseCost: number; hotelCost: number }
  | { kind: 'move_to'; tileId: number; collectGo: boolean }
  | { kind: 'move_steps'; steps: number }
  | { kind: 'nearest_railroad' }
  | { kind: 'go_to_jail' }
  | { kind: 'get_out_of_jail_card' }
  | { kind: 'angel_card' }
  | { kind: 'build_discount_card' }
  | { kind: 'takeover_shield_card' }
  | { kind: 'forced_takeover' }
  | { kind: 'swap_property' }
  | { kind: 'tax_leader'; percent: number; minAmount: number }
  | { kind: 'free_upgrade' }
  | { kind: 'swap_position' }
  | { kind: 'free_unmortgage'; fallbackCash: number }
  | { kind: 'rent_boost' }
  | { kind: 'reverse_rent' }
  | { kind: 'place_trap' }
  | { kind: 'force_mortgage' }
  | { kind: 'charter_flight' }
  | { kind: 'demolish_house' }
  | { kind: 'embargo_group' }
  | { kind: 'seize_investor' }
  | { kind: 'deport_opponent' }
  | {
      kind: 'risk_choice'
      safeCash: number
      riskWinCash: number
      riskLoseCash: number
      riskMinRoll: number
    }
  | { kind: 'summon_all'; feePerPlayer: number }
  | { kind: 'extra_turn' }
  | { kind: 'robin_hood'; sharePercent: number }
  | { kind: 'steal_pot_percent'; percent: number; fallbackCash: number }
  | {
      kind: 'cash_per_property'
      amountPerProperty: number
      maxAmount: number
      fallbackCash: number
    }
  | { kind: 'pay_all_players'; amountPerPlayer: number }
  | { kind: 'shuffle_positions' }
  | { kind: 'reverse_dice_walk' }
  | { kind: 'typhoon_downgrade' }
  | { kind: 'rent_mirror'; percent: number; maxAmount: number; fallbackCash: number }
  | { kind: 'transfer_mistake'; percent: number; minAmount: number; finderBonus: number }
  | { kind: 'steal_saved_card'; fallbackCash: number }
  | { kind: 'yeet_opponent' }
  | { kind: 'fly_best_unowned'; fallbackCash: number }
  | { kind: 'double_go_salary_card' }
  | { kind: 'tax_free_refund'; amountPerRicherOpponent: number; fallbackCash: number }
  | { kind: 'coding_bounty'; rewardCash: number; speedBonusCash: number }

export interface GameCard {
  id: string
  deck: CardDeckType
  title: string
  description: string
  effect: CardEffect
}

export type PlayerTitleId =
  | 'tukang_palak'
  | 'penghuni_penjara'
  | 'juragan_tanah'
  | 'raja_kontraktor'
  | 'korban_palak'
  | 'makelar_licik'
  | 'anak_hoki'
  | 'korban_bangkrut'
  | 'sultan_tajir'
  | 'bandar_lelang'
  | 'tukang_sabotase'
  | 'turis_abadi'

export interface PlayerMatchStats {
  rentCollected: number
  rentPaid: number
  timesJailed: number
  propertiesBought: number
  buildingsBuilt: number
  tradesCompleted: number
  auctionsWon: number
  doublesRolled: number
  skillsUsed: number
  bankruptAtTurn: number | null
}

export interface Player {
  id: string
  name: string
  isBot: boolean
  color: string
  teamId?: TeamId | null
  token: TokenShape
  diceSkin?: DiceSkinId
  careerTitle?: PlayerTitleId | null
  cash: number
  position: number
  laps: number
  inJail: boolean
  jailTurns: number
  jailCards: number
  angelCards: number
  buildDiscountCards: number
  takeoverShieldCards: number
  heldJailCards?: HeldDeckCard[]
  heldAngelCards?: HeldDeckCard[]
  heldBuildDiscountCards?: HeldDeckCard[]
  heldTakeoverShieldCards?: HeldDeckCard[]
  passiveSkill?: PassiveSkillId | null
  activeSkill?: ActiveSkillId | null
  activeSkillCooldown?: number
  packetSnifferUsesUsed?: number
  rentImmunity?: boolean
  scapegoatBillActive?: boolean
  cursedLowRoll?: boolean
  packetSplitActive?: boolean
  doubleGoSalary?: boolean
  queuedRollTotal?: number | null
  queuedRollParity?: 'odd' | 'even' | null
  bankrupt: boolean
}

export type TurnPhase =
  | 'choosing_skills'
  | 'determining_order'
  | 'awaiting_roll'
  | 'awaiting_decision'
  | 'awaiting_auction'
  | 'awaiting_free_parking'
  | 'awaiting_card_reveal'
  | 'awaiting_rent_decision'
  | 'awaiting_investment_decision'
  | 'awaiting_card_target'
  | 'awaiting_special_action'
  | 'awaiting_debt_settlement'
  | 'awaiting_end_turn'
  | 'game_over'

export interface PendingDrawnCard {
  card: GameCard
  deck: CardDeckType
  cardIndex: number
  playerId: string
  tileId: number
  diceTotal: number
  allowDoubleRollAgain: boolean
  cardDepth: number
}

export interface PendingRent {
  playerId: string
  ownerId: string
  tileId: number
  amount: number
  nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn'
}

export interface ComplexInvestment {
  group: ColorGroup
  investorId: string
  sharePercent: number
  totalInvested: number
  investedAtTurn: number
}

export interface PendingInvestmentOffer {
  playerId: string
  ownerId: string
  group: ColorGroup
  tileId: number
  currentSharePercent: number
  maxAddPercent: number
  valuation: number
  premiumRate: number
  nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn'
}

export type CardTargetKind =
  | 'forced_takeover'
  | 'swap_property'
  | 'free_upgrade'
  | 'swap_position'
  | 'force_mortgage'
  | 'charter_flight'
  | 'demolish_house'
  | 'embargo_group'
  | 'seize_investor'
  | 'deport_opponent'
  | 'yeet_opponent'
  | 'risk_choice'
  | 'place_trap'
  | 'precision_roll'
  | 'pickpocket'
  | 'hijack_property'
  | 'curse_roll'
  | 'packet_sniffer'
  | 'skill_spoof'
  | 'packet_split'

export interface PendingCardAction {
  kind: CardTargetKind
  playerId: string
  cardTitle: string
  sourceSkillId?: ActiveSkillId
  overrideCooldown?: number
  nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn'
  diceTotal?: number
  allowDoubleRollAgain?: boolean
  cardDepth?: number
  safeCash?: number
  riskWinCash?: number
  riskLoseCash?: number
  riskMinRoll?: number
  requireFullGroupEven?: boolean
  sniffDeck?: CardDeckType
  sniffCardIndices?: [number, number]
  sniffTileId?: number
  sniffRevealed?: boolean
  splitDice?: [number, number]
}

export interface PendingDebt {
  playerId: string
  amount: number
  creditorId: string | null
  reasonLabel: string
  tileId: number | null
  taxTileId: number | null
  nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn'
  jailReleaseDiceTotal?: number
  payAllPerPlayer?: number
}

export interface OrderRollEntry {
  dice: [number, number]
  total: number
}

export interface OrderRollState {
  contenderIds: string[]
  rolls: Record<string, OrderRollEntry>
  round: number
}

export interface AuctionState {
  tileId: number
  highestBid: number
  highestBidderId: string | null
  passedPlayerIds: string[]
  currentBidderIndex: number
  nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn'
}

export interface TradeOffer {
  id: string
  fromPlayerId: string
  toPlayerId: string
  offerCash: number
  offerTileIds: number[]
  offerJailCards: number
  offerInvestorGroups?: ColorGroup[]
  requestCash: number
  requestTileIds: number[]
  requestJailCards: number
  requestInvestorGroups?: ColorGroup[]
}

export interface AmnestyOffer {
  id: string
  debtorId: string
  creditorId: string
  responderId: string
  debtAmount: number
  reasonLabel: string
  offerCash: number
  offerTileIds: number[]
}

export type SpecialActionKind =
  | 'festival_zone'
  | 'global_auction'
  | 'district_economy'
  | 'monument_buyout'
  | 'airport_teleport'

export type RpsChoice = 'rock' | 'paper' | 'scissors'
export type DuelMode = 'rps' | 'coding'

export interface PendingCodingChallenge {
  id: string
  kind: 'jail_hack' | 'bounty_card'
  playerId: string
  challenge: CodingChallenge
  startedAt: number
  deadlineAt: number
  nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn'
  rewardCash: number
  speedBonusCash: number
}

export type DuelStake =
  | { kind: 'cash'; amount: number }
  | { kind: 'cash_percent_10' }
  | { kind: 'property'; challengerTileId: number; targetTileId: number }
  | {
      kind: 'property_and_cash'
      challengerTileId: number
      challengerCash: number
      targetTileId: number
      targetCash: number
    }
  | { kind: 'building'; challengerTileId: number; targetTileId: number }

export interface DuelState {
  id: string
  tileId: number
  challengerId: string
  targetId: string
  mode?: DuelMode
  stake: DuelStake
  status: 'proposed' | 'choosing' | 'resolved'
  deadlineAt: number | null
  challengerChoice: RpsChoice | null
  targetChoice: RpsChoice | null
  codingChallenge?: CodingChallenge | null
  challengerAnswerIndex?: number | null
  targetAnswerIndex?: number | null
  winnerId: string | null
  isDraw: boolean
  summaryText?: string
}

export interface PendingSpecialAction {
  kind: SpecialActionKind
  playerId: string
  tileId: number
  ownerId?: string
  buyoutPrice?: number
  nextPhaseAfter: 'awaiting_roll' | 'awaiting_end_turn'
}

export interface DistrictEconomyState {
  sideIndex: 0 | 1 | 2 | 3
  mode: 'boom' | 'recession'
  casterId: string
  turnsRemaining: number
}

export type SkillDraftMode = 'pick' | 'random'
export type RentPhasePace = 'fast' | 'medium' | 'eternal'
export type BoardPreset = 'standard_40' | 'mega_56' | 'jateng_56'

export interface GameConfig {
  boardPreset?: BoardPreset
  startingCash: number
  goSalary: number
  jailBailCost: number
  auctionEnabled: boolean
  doubleGoBonus: boolean
  freeParkingJackpot: boolean
  firstRoundSafe: boolean
  rollForOrder: boolean
  countryBuyFirst: boolean
  skillsEnabled?: boolean
  skillDraftMode?: SkillDraftMode
  investorCardsEnabled?: boolean
  rentPhasePace?: RentPhasePace
  teamMode?: boolean
  duelEnabled?: boolean
  codingEnabled?: boolean
}

export interface GameState {
  config: GameConfig
  freeParkingPot: number
  players: Player[]
  currentPlayerIndex: number
  phase: TurnPhase
  orderRoll: OrderRollState | null
  turnNumber: number
  lastDice: [number, number] | null
  doublesCount: number
  owners: Record<number, string>
  houses: Record<number, number>
  mortgaged: Record<number, boolean>
  pendingPropertyTileId: number | null
  auction: AuctionState | null
  pendingTrade: TradeOffer | null
  pendingAmnesty: AmnestyOffer | null
  pendingDuel?: DuelState | null
  duelUsedThisTurn?: boolean
  pendingCodingChallenge?: PendingCodingChallenge | null
  jailHackTriedThisTurn?: boolean
  usedCodingPatterns?: string[]
  pendingDebt: PendingDebt | null
  pendingRent: PendingRent | null
  pendingInvestmentOffer?: PendingInvestmentOffer | null
  pendingCardAction: PendingCardAction | null
  pendingDrawnCard: PendingDrawnCard | null
  pendingSpecialAction?: PendingSpecialAction | null
  festivalTileId?: number | null
  districtEconomy?: DistrictEconomyState | null
  monumentPrices?: Record<number, number>
  complexInvestors?: Partial<Record<ColorGroup, ComplexInvestment>>
  rentBoostByPlayer: Record<string, boolean>
  skillRentBoostByPlayer?: Record<string, boolean>
  embargoedGroups?: Partial<Record<ColorGroup, string>>
  hijackedProperties?: Record<number, string>
  reverseRentCasterId?: string | null
  hiddenTraps?: HiddenTrap[]
  bonusRolls?: number
  rentPhase?: number
  chanceOrder: number[]
  communityChestOrder: number[]
  chanceCursor: number
  communityChestCursor: number
  lastDrawnCard: { card: GameCard; playerId: string } | null
  winnerId: string | null
  winnerTeamId?: TeamId | null
  playerStats?: Record<string, PlayerMatchStats>
  logs: string[]
}

export type GameAction =
  | {
      type: 'SELECT_PLAYER_SKILLS'
      playerId: string
      passiveSkill: PassiveSkillId
      activeSkill: ActiveSkillId
    }
  | {
      type: 'ACTIVATE_ACTIVE_SKILL'
      playerId: string
    }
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
      type: 'USE_JAIL_CARD'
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
      type: 'PLACE_BID'
      playerId: string
      amount: number
    }
  | {
      type: 'PASS_AUCTION'
      playerId: string
    }
  | {
      type: 'BUILD_HOUSE'
      playerId: string
      tileId: number
      useDiscount?: boolean
    }
  | {
      type: 'BUILD_GROUP_HOUSES'
      playerId: string
      group: ColorGroup
    }
  | {
      type: 'SELL_HOUSE'
      playerId: string
      tileId: number
    }
  | {
      type: 'MORTGAGE_PROPERTY'
      playerId: string
      tileId: number
    }
  | {
      type: 'UNMORTGAGE_PROPERTY'
      playerId: string
      tileId: number
    }
  | {
      type: 'PROPOSE_TRADE'
      playerId: string
      toPlayerId: string
      offerCash: number
      offerTileIds: number[]
      offerJailCards: number
      offerInvestorGroups?: ColorGroup[]
      requestCash: number
      requestTileIds: number[]
      requestJailCards: number
      requestInvestorGroups?: ColorGroup[]
    }
  | {
      type: 'COUNTER_TRADE'
      playerId: string
      offerCash: number
      offerTileIds: number[]
      offerJailCards: number
      offerInvestorGroups?: ColorGroup[]
      requestCash: number
      requestTileIds: number[]
      requestJailCards: number
      requestInvestorGroups?: ColorGroup[]
    }
  | {
      type: 'ACCEPT_TRADE'
      playerId: string
    }
  | {
      type: 'REJECT_TRADE'
      playerId: string
    }
  | {
      type: 'PROPOSE_AMNESTY'
      playerId: string
      offerCash: number
      offerTileIds: number[]
    }
  | {
      type: 'COUNTER_AMNESTY'
      playerId: string
      offerCash: number
      offerTileIds: number[]
    }
  | {
      type: 'ACCEPT_AMNESTY'
      playerId: string
    }
  | {
      type: 'REJECT_AMNESTY'
      playerId: string
    }
  | {
      type: 'FREE_PARKING_TAKE_POT'
      playerId: string
    }
  | {
      type: 'FREE_PARKING_TELEPORT'
      playerId: string
      targetTileId: number
    }
  | {
      type: 'PAY_DEBT'
      playerId: string
    }
  | {
      type: 'DECLARE_BANKRUPT'
      playerId: string
    }
  | {
      type: 'USE_ANGEL_CARD'
      playerId: string
    }
  | {
      type: 'PAY_NORMAL_RENT'
      playerId: string
    }
  | {
      type: 'RESPOND_INVESTMENT_OFFER'
      playerId: string
      sharePercent: number
    }
  | {
      type: 'SELL_INVESTMENT_SHARE'
      playerId: string
      group: ColorGroup
      sharePercent: number
    }
  | {
      type: 'RESOLVE_CARD_TARGET'
      playerId: string
      targetTileId?: number
      sourceTileId?: number
      targetPlayerId?: string
      targetGroup?: ColorGroup
      choiceOption?: 'safe' | 'risk' | 'sniff_reveal' | 'sniff_skip'
      forcedRiskRoll?: number
      trapKind?: HiddenTrapKind
      targetRollTotal?: number
      targetRollParity?: 'odd' | 'even'
    }
  | {
      type: 'SKIP_CARD_ACTION'
      playerId: string
    }
  | {
      type: 'APPLY_DRAWN_CARD'
      playerId: string
    }
  | {
      type: 'RESOLVE_SPECIAL_ACTION'
      playerId: string
      targetTileId?: number
      sideIndex?: 0 | 1 | 2 | 3
      economyMode?: 'boom' | 'recession'
      acceptBuyout?: boolean
    }
  | {
      type: 'SKIP_SPECIAL_ACTION'
      playerId: string
    }
  | {
      type: 'PROPOSE_DUEL'
      playerId: string
      targetId: string
      stake: DuelStake
      mode?: DuelMode
    }
  | {
      type: 'ACCEPT_DUEL'
      playerId: string
    }
  | {
      type: 'REJECT_DUEL'
      playerId: string
    }
  | {
      type: 'SUBMIT_DUEL_CHOICE'
      playerId: string
      choice: RpsChoice
    }
  | {
      type: 'SUBMIT_DUEL_CODING_ANSWER'
      playerId: string
      optionIndex: number
    }
  | {
      type: 'TIMEOUT_DUEL'
      playerId?: string
    }
  | {
      type: 'CLOSE_DUEL_RESULT'
      playerId: string
    }
  | {
      type: 'START_JAIL_HACK'
      playerId: string
    }
  | {
      type: 'SUBMIT_CODING_ANSWER'
      playerId: string
      optionIndex: number
    }
  | {
      type: 'TIMEOUT_CODING_CHALLENGE'
      playerId?: string
    }
  | {
      type: 'END_TURN'
      playerId: string
    }

export type CashEndpoint =
  | { kind: 'player'; playerId: string }
  | { kind: 'pot' }
  | { kind: 'start' }
  | { kind: 'bank' }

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
      type: 'CARD_DRAWN'
      playerId: string
      card: GameCard
    }
  | {
      type: 'CASH_ADJUSTED'
      playerId: string
      delta: number
      reason: string
    }
  | {
      type: 'CASH_FLOW'
      from: CashEndpoint
      to: CashEndpoint
      amount: number
      reason: string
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
      type: 'AUCTION_STARTED'
      tileId: number
      startingBid: number
    }
  | {
      type: 'AUCTION_BID'
      playerId: string
      tileId: number
      amount: number
    }
  | {
      type: 'AUCTION_ENDED'
      tileId: number
      winnerId: string | null
      amount: number
    }
  | {
      type: 'HOUSE_BUILT'
      playerId: string
      tileId: number
      level: number
      cost: number
    }
  | {
      type: 'HOUSE_SOLD'
      playerId: string
      tileId: number
      level: number
      refund: number
    }
  | {
      type: 'PROPERTY_MORTGAGED'
      playerId: string
      tileId: number
      amount: number
    }
  | {
      type: 'PROPERTY_UNMORTGAGED'
      playerId: string
      tileId: number
      cost: number
    }
  | {
      type: 'TRADE_PROPOSED'
      trade: TradeOffer
    }
  | {
      type: 'TRADE_COUNTERED'
      trade: TradeOffer
    }
  | {
      type: 'TRADE_COMPLETED'
      trade: TradeOffer
    }
  | {
      type: 'TRADE_REJECTED'
      trade: TradeOffer
    }
  | {
      type: 'AMNESTY_PROPOSED'
      amnesty: AmnestyOffer
    }
  | {
      type: 'AMNESTY_COUNTERED'
      amnesty: AmnestyOffer
    }
  | {
      type: 'AMNESTY_ACCEPTED'
      amnesty: AmnestyOffer
    }
  | {
      type: 'AMNESTY_REJECTED'
      amnesty: AmnestyOffer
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
      type: 'DEBT_INCURRED'
      playerId: string
      amount: number
      creditorId: string | null
      reasonLabel: string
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
      reason: 'go_to_jail_tile' | 'three_doubles' | 'card'
    }
  | {
      type: 'JAIL_BAIL_PAID'
      playerId: string
      amount: number
    }
  | {
      type: 'FREED_FROM_JAIL'
      playerId: string
      method: 'double' | 'bail' | 'third_turn' | 'card'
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
      winnerTeamId?: TeamId | null
    }
  | {
      type: 'ANGEL_CARD_USED'
      playerId: string
      ownerId: string
      tileId: number
      savedAmount: number
    }
  | {
      type: 'PROPERTY_TAKEN_OVER'
      fromPlayerId: string
      toPlayerId: string
      tileId: number
      cardTitle: string
    }
  | {
      type: 'PROPERTIES_SWAPPED'
      playerId: string
      targetPlayerId: string
      sourceTileId: number
      targetTileId: number
    }
  | {
      type: 'POSITIONS_SWAPPED'
      playerId: string
      targetPlayerId: string
      playerTileId: number
      targetTileId: number
    }
  | {
      type: 'RENT_BOOST_ACTIVATED'
      playerId: string
      cardTitle: string
    }
  | {
      type: 'PROPERTY_FORCED_MORTGAGED'
      playerId: string
      ownerId: string
      tileId: number
      cardTitle: string
    }
  | {
      type: 'HOUSE_DEMOLISHED'
      playerId: string
      ownerId: string
      tileId: number
      remainingLevel: number
      cardTitle: string
    }
  | {
      type: 'GROUP_EMBARGOED'
      playerId: string
      group: ColorGroup
      cardTitle: string
    }
  | {
      type: 'EXTRA_TURN_GRANTED'
      playerId: string
      cardTitle: string
    }
  | {
      type: 'RISK_CARD_RESOLVED'
      playerId: string
      choiceOption: 'safe' | 'risk'
      roll?: number
      delta: number
      cardTitle: string
    }
  | {
      type: 'SUMMON_ALL_TRIGGERED'
      playerId: string
      tileId: number
      movedCount: number
      totalFee: number
      cardTitle: string
    }
  | {
      type: 'ROBIN_HOOD_TRIGGERED'
      playerId: string
      poolAmount: number
      cardTitle: string
    }
  | {
      type: 'SHIELD_BLOCKED_SABOTAGE'
      defenderId: string
      attackerId: string
      cardTitle: string
    }
  | {
      type: 'BUILD_DISCOUNT_USED'
      playerId: string
      tileId: number
      savedAmount: number
    }
  | {
      type: 'REVERSE_RENT_ACTIVATED'
      playerId: string
      cardTitle: string
    }
  | {
      type: 'TRAP_PLACED'
      playerId: string
      tileId: number
      kind: HiddenTrapKind
      cardTitle: string
    }
  | {
      type: 'TRAP_TRIGGERED'
      victimId: string
      ownerId: string
      tileId: number
      kind: HiddenTrapKind
      cashDelta: number
      stolenCardLabel?: string
      bouncedToTileId?: number
    }
  | {
      type: 'ORDER_ROLL_RECORDED'
      playerId: string
      dice: [number, number]
      total: number
      round: number
    }
  | {
      type: 'ORDER_TIEBREAKER'
      contenderIds: string[]
      highestTotal: number
      round: number
    }
  | {
      type: 'ORDER_DETERMINED'
      winnerId: string
      highestTotal: number
    }
  | {
      type: 'SKILLS_DRAFT_COMPLETED'
      nextPhase: 'determining_order' | 'awaiting_roll'
    }
  | {
      type: 'ACTIVE_SKILL_USED'
      playerId: string
      skillId: ActiveSkillId
      summary: string
    }
  | {
      type: 'RENT_PHASE_ADVANCED'
      phase: number
      multiplier: number
    }
  | {
      type: 'COMPLEX_INVESTED'
      playerId: string
      ownerId: string
      group: ColorGroup
      tileId: number
      addedPercent: number
      totalPercent: number
      cost: number
      isTopUp: boolean
    }
  | {
      type: 'INVESTMENT_DIVIDEND_PAID'
      investorId: string
      ownerId: string
      payerId: string
      group: ColorGroup
      tileId: number
      amount: number
    }
  | {
      type: 'INVESTMENT_DILUTED'
      investorId: string
      ownerId: string
      group: ColorGroup
      oldPercent: number
      newPercent: number
      shortfall: number
      reason: string
    }
  | {
      type: 'INVESTMENT_TRANSFERRED'
      fromInvestorId: string
      toInvestorId: string
      group: ColorGroup
      sharePercent: number
    }
  | {
      type: 'INVESTMENT_FORFEITED'
      investorId: string
      ownerId: string | null
      group: ColorGroup
      sharePercent: number
      reason: string
    }
  | {
      type: 'INVESTMENT_SOLD'
      investorId: string
      ownerId: string | null
      group: ColorGroup
      soldPercent: number
      remainingPercent: number
      refund: number
    }
  | {
      type: 'DUEL_PROPOSED'
      duel: DuelState
    }
  | {
      type: 'DUEL_ACCEPTED'
      duel: DuelState
    }
  | {
      type: 'DUEL_REJECTED'
      duel: DuelState
    }
  | {
      type: 'DUEL_RESOLVED'
      duel: DuelState
    }
  | {
      type: 'FESTIVAL_SET'
      playerId: string
      tileId: number
    }
  | {
      type: 'DISTRICT_ECONOMY_SET'
      playerId: string
      sideIndex: 0 | 1 | 2 | 3
      mode: 'boom' | 'recession'
    }
  | {
      type: 'TOLL_PAID'
      fromPlayerId: string
      toPlayerId: string
      tileId: number
      amount: number
    }
  | {
      type: 'MONUMENT_BOUGHT_OUT'
      buyerId: string
      previousOwnerId: string
      tileId: number
      price: number
    }
  | {
      type: 'AIRPORT_TELEPORTED'
      playerId: string
      fromTileId: number
      toTileId: number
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
  teamId?: TeamId | null
  token: TokenShape
  diceSkin?: DiceSkinId
  careerTitle?: PlayerTitleId | null
}
