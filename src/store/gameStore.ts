import { create } from 'zustand'
import { soundFX } from '../audio/soundEffects'
import {
  ensureRapierReady,
  simulateRapierDiceRoll,
  type DiceSimulationResult,
} from '../scene/dicePhysics'
import {
  BOARD_SIZE,
  BOARD_TILES,
  JAIL_TILE_ID,
  createInitialGameState,
  decideBotAction,
  gameReducer,
  getTileById,
} from '../engine'
import type {
  ColorGroup,
  GameAction,
  GameCard,
  GameEvent,
  GameState,
  PlayerSetupConfig,
  TokenShape,
} from '../engine'

export type ScreenMode = 'lobby' | 'playing'
export type CameraMode = 'iso' | 'action' | 'free'
export type GraphicsQuality = 'low' | 'medium' | 'high'

export interface GameBanner {
  id: number
  title: string
  subtitle?: string
  tone: 'gold' | 'green' | 'red' | 'blue'
}

export interface CashPopup {
  id: number
  playerId: string
  delta: number
}

export interface PlayerEmote {
  id: number
  text: string
}

export const DEFAULT_PLAYER_PRESETS: PlayerSetupConfig[] = [
  { id: 'p1', name: 'Kamu', isBot: false, color: '#ef4444', token: 'crown' },
  { id: 'p2', name: 'Bot Baron', isBot: true, color: '#38bdf8', token: 'rocket' },
  { id: 'p3', name: 'Bot Mina', isBot: true, color: '#22c55e', token: 'car' },
  { id: 'p4', name: 'Bot Rex', isBot: true, color: '#f59e0b', token: 'hat' },
]

export const TOKEN_OPTIONS: { value: TokenShape; label: string }[] = [
  { value: 'crown', label: 'Mahkota' },
  { value: 'rocket', label: 'Roket' },
  { value: 'car', label: 'Mobil' },
  { value: 'hat', label: 'Topi' },
]

export const PLAYER_COLORS = ['#ef4444', '#38bdf8', '#22c55e', '#f59e0b', '#a855f7', '#ec4899']

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function buildVisualPositions(state: GameState): Record<string, number> {
  const map: Record<string, number> = {}
  for (const player of state.players) {
    map[player.id] = player.position
  }
  return map
}

function pickBannerFromEvents(events: GameEvent[], state: GameState): Omit<GameBanner, 'id'> | null {
  const won = events.find((e) => e.type === 'GAME_WON')
  if (won) {
    const winner = state.players.find((p) => p.id === won.winnerId)
    return {
      title: `${winner?.name ?? 'Pemain'} MENANG!`,
      subtitle: 'Juara Monopoli!',
      tone: 'gold',
    }
  }

  const bankrupt = events.find((e) => e.type === 'PLAYER_BANKRUPT')
  if (bankrupt) {
    const loser = state.players.find((p) => p.id === bankrupt.playerId)
    return {
      title: `${loser?.name ?? 'Pemain'} BANGKRUT!`,
      subtitle: 'Keluar dari permainan!',
      tone: 'red',
    }
  }

  const rent = events.find((e) => e.type === 'RENT_PAID')
  if (rent) {
    const fromP = state.players.find((p) => p.id === rent.fromPlayerId)
    const toP = state.players.find((p) => p.id === rent.toPlayerId)
    const tile = getTileById(rent.tileId)
    return {
      title: `SEWA -$${rent.amount}`,
      subtitle: `${fromP?.name} bayar ke ${toP?.name} (${tile.shortName})`,
      tone: 'red',
    }
  }

  const tax = events.find((e) => e.type === 'TAX_PAID')
  if (tax) {
    const tile = getTileById(tax.tileId)
    return {
      title: `PAJAK -$${tax.amount}`,
      subtitle: tile.name,
      tone: 'red',
    }
  }

  const sentToJail = events.find((e) => e.type === 'SENT_TO_JAIL')
  if (sentToJail) {
    const prisoner = state.players.find((p) => p.id === sentToJail.playerId)
    return {
      title: 'MASUK PENJARA!',
      subtitle:
        sentToJail.reason === 'three_doubles'
          ? `${prisoner?.name} kena kembar 3x berturut-turut!`
          : `${prisoner?.name} langsung dilempar ke sel Penjara!`,
      tone: 'red',
    }
  }

  const freed = events.find((e) => e.type === 'FREED_FROM_JAIL')
  if (freed) {
    const p = state.players.find((pl) => pl.id === freed.playerId)
    return {
      title: 'BEBAS DARI PENJARA!',
      subtitle:
        freed.method === 'double'
          ? `${p?.name} berhasil lempar dadu kembar!`
          : `${p?.name} bayar denda $50 & keluar sel!`,
      tone: 'green',
    }
  }

  const passedGo = events.find((e) => e.type === 'PASSED_GO')
  if (passedGo) {
    return {
      title: `LEWAT MULAI +$${passedGo.amount}!`,
      subtitle: 'Bonus gajian diterima!',
      tone: 'green',
    }
  }

  const bought = events.find((e) => e.type === 'PROPERTY_BOUGHT')
  if (bought) {
    const buyer = state.players.find((p) => p.id === bought.playerId)
    const tile = getTileById(bought.tileId)
    return {
      title: `TERJUAL! ${tile.shortName}`,
      subtitle: `${buyer?.name} membeli seharga $${bought.price}`,
      tone: 'green',
    }
  }

  const cardDrawn = events.find((e) => e.type === 'CARD_DRAWN')
  if (cardDrawn) {
    const drawer = state.players.find((p) => p.id === cardDrawn.playerId)
    return {
      title: cardDrawn.card.deck === 'chance' ? `UNDIAN: ${cardDrawn.card.title}` : `PASPOR: ${cardDrawn.card.title}`,
      subtitle: `${drawer?.name}: ${cardDrawn.card.description}`,
      tone: cardDrawn.card.deck === 'chance' ? 'green' : 'gold',
    }
  }

  const houseBuilt = events.find((e) => e.type === 'HOUSE_BUILT')
  if (houseBuilt) {
    const builder = state.players.find((p) => p.id === houseBuilt.playerId)
    const tile = getTileById(houseBuilt.tileId)
    return {
      title: houseBuilt.level >= 5 ? `HOTEL DIBANGUN!` : `BANGUN ${houseBuilt.level} RUMAH!`,
      subtitle: `${builder?.name} upgrade ${tile.shortName} ($${houseBuilt.cost})`,
      tone: 'green',
    }
  }

  const tradeDone = events.find((e) => e.type === 'TRADE_COMPLETED')
  if (tradeDone) {
    const p1 = state.players.find((p) => p.id === tradeDone.trade.fromPlayerId)
    const p2 = state.players.find((p) => p.id === tradeDone.trade.toPlayerId)
    return {
      title: 'TRADE SEPAKAT!',
      subtitle: `${p1?.name} & ${p2?.name} bertukar aset.`,
      tone: 'green',
    }
  }

  const tradeRejected = events.find((e) => e.type === 'TRADE_REJECTED')
  if (tradeRejected) {
    const p2 = state.players.find((p) => p.id === tradeRejected.trade.toPlayerId)
    return {
      title: 'TRADE DITOLAK',
      subtitle: `${p2?.name} menolak tawaran trade.`,
      tone: 'red',
    }
  }

  const auctionEnded = events.find((e) => e.type === 'AUCTION_ENDED')
  if (auctionEnded && !auctionEnded.winnerId) {
    const tile = getTileById(auctionEnded.tileId)
    return {
      title: 'LELANG SELESAI',
      subtitle: `Tidak ada penawar untuk ${tile.shortName}.`,
      tone: 'blue',
    }
  }

  const dice = events.find((e) => e.type === 'DICE_ROLLED')
  if (dice && dice.isDouble) {
    return {
      title: `KEMBAR! (${dice.dice[0]} + ${dice.dice[1]})`,
      subtitle: dice.doublesCount > 0 ? 'Bonus lempar ulang!' : 'Batas 3x kembar!',
      tone: 'gold',
    }
  }

  const notice = events.find((e) => e.type === 'INFO_NOTICE')
  if (notice) {
    const tile = getTileById(notice.tileId)
    return {
      title: tile.name,
      subtitle: notice.message,
      tone: 'blue',
    }
  }

  return null
}

function deriveEmotesFromEvents(events: GameEvent[]): Record<string, string> {
  const emotes: Record<string, string> = {}

  for (const ev of events) {
    switch (ev.type) {
      case 'PASSED_GO':
        emotes[ev.playerId] = 'Gajian! 🤑'
        break
      case 'DICE_ROLLED':
        if (ev.isDouble) emotes[ev.playerId] = 'Kembar! 😎'
        break
      case 'PROPERTY_BOUGHT':
        emotes[ev.playerId] = 'Laris! 🏠'
        break
      case 'RENT_PAID':
        emotes[ev.fromPlayerId] = ev.amount >= 80 ? 'Aduh mahal! 💸' : 'Bayar sewa 😅'
        emotes[ev.toPlayerId] = 'Cuan masuk! 💰'
        break
      case 'TAX_PAID':
        emotes[ev.playerId] = 'Kena pajak 😬'
        break
      case 'PLAYER_BANKRUPT':
        emotes[ev.playerId] = 'Bangkrut! 💀'
        break
      case 'SENT_TO_JAIL':
        emotes[ev.playerId] = 'Masuk sel! 🚔'
        break
      case 'FREED_FROM_JAIL':
        emotes[ev.playerId] = 'Bebas! 🎉'
        break
      case 'HOUSE_BUILT':
        emotes[ev.playerId] = ev.level >= 5 ? 'Hotel megah! 🏨' : 'Bangun! 🏠'
        break
      case 'CARD_DRAWN':
        emotes[ev.playerId] = ev.card.deck === 'chance' ? 'Undian! 🎲' : 'Paspor! ✈️'
        break
      case 'TRADE_COMPLETED':
        emotes[ev.trade.fromPlayerId] = 'Deal! 🤝'
        emotes[ev.trade.toPlayerId] = 'Deal! 🤝'
        break
      case 'GAME_WON':
        emotes[ev.winnerId] = 'Juara! 🏆'
        break
    }
  }

  return emotes
}

interface GameStoreState {
  screen: ScreenMode
  game: GameState
  visualPositions: Record<string, number>
  isAnimating: boolean
  isRollingDice: boolean
  rollNonce: number
  lastRollPower: number
  activeDiceSim: DiceSimulationResult | null
  displayDice: [number, number]
  animationSpeed: 1 | 2
  graphicsQuality: GraphicsQuality
  cameraMode: CameraMode
  cameraResetNonce: number
  soundMuted: boolean
  bgmMuted: boolean
  settingsModalOpen: boolean
  selectedTileId: number | null
  hoveredTileId: number | null
  walletPlayerId: string | null
  tradeModalOpen: boolean
  drawnCardPopup: { card: GameCard; playerId: string } | null
  pathTrailTileIds: number[]
  activeBanner: GameBanner | null
  cashPopups: CashPopup[]
  playerEmotes: Record<string, PlayerEmote>
  sessionToken: number

  startGame: (setups: PlayerSetupConfig[]) => void
  returnToLobby: () => void
  dispatchAction: (action: GameAction, options?: { rollPower?: number }) => Promise<void>
  setAnimationSpeed: (speed: 1 | 2) => void
  setGraphicsQuality: (quality: GraphicsQuality) => void
  setCameraMode: (mode: CameraMode) => void
  cycleCameraMode: () => void
  triggerCameraReset: () => void
  toggleSound: () => void
  toggleBgm: () => void
  setSettingsModalOpen: (open: boolean) => void
  setSelectedTileId: (tileId: number | null) => void
  setHoveredTileId: (tileId: number | null) => void
  setWalletPlayerId: (playerId: string | null) => void
  setTradeModalOpen: (open: boolean) => void
  dismissDrawnCard: () => void
  clearBanner: () => void

  // Development-only helpers
  devSetCash: (playerId: string, cash: number) => void
  devTeleportToTile: (playerId: string, tileId: number, inJail?: boolean) => void
  devRollToTile: (tileId: number) => Promise<void>
  devGrantColorGroup: (playerId: string, group: ColorGroup) => void
  devSetPropertyLevel: (tileId: number, level: number, ownerId?: string) => void
  devSetGroupLevel: (group: ColorGroup, level: number, ownerId?: string) => void
}

const initialGame = createInitialGameState(DEFAULT_PLAYER_PRESETS)

let bannerCounter = 1
let popupCounter = 1
let emoteCounter = 1

export const useGameStore = create<GameStoreState>((set, get) => ({
  screen: 'lobby',
  game: initialGame,
  visualPositions: buildVisualPositions(initialGame),
  isAnimating: false,
  isRollingDice: false,
  rollNonce: 0,
  lastRollPower: 0.45,
  activeDiceSim: null,
  displayDice: [3, 4],
  animationSpeed: 1,
  graphicsQuality: 'high',
  cameraMode: 'iso',
  cameraResetNonce: 0,
  soundMuted: false,
  bgmMuted: false,
  settingsModalOpen: false,
  selectedTileId: null,
  hoveredTileId: null,
  walletPlayerId: null,
  tradeModalOpen: false,
  drawnCardPopup: null,
  pathTrailTileIds: [],
  activeBanner: null,
  cashPopups: [],
  playerEmotes: {},
  sessionToken: 1,

  startGame: (setups) => {
    const nextGame = createInitialGameState(setups)
    if (!get().bgmMuted) {
      soundFX.startBgm()
    }
    set((state) => ({
      screen: 'playing',
      game: nextGame,
      visualPositions: buildVisualPositions(nextGame),
      isAnimating: false,
      isRollingDice: false,
      displayDice: [1, 1],
      selectedTileId: null,
      hoveredTileId: null,
      walletPlayerId: null,
      tradeModalOpen: false,
      drawnCardPopup: null,
      activeDiceSim: null,
      pathTrailTileIds: [],
      cashPopups: [],
      playerEmotes: {},
      activeBanner: {
        id: ++bannerCounter,
        title: 'PERTANDINGAN DIMULAI!',
        subtitle: `${nextGame.players[0].name} jalan duluan!`,
        tone: 'gold',
      },
      sessionToken: state.sessionToken + 1,
    }))
  },

  returnToLobby: () => {
    set((state) => ({
      screen: 'lobby',
      isAnimating: false,
      isRollingDice: false,
      activeBanner: null,
      selectedTileId: null,
      hoveredTileId: null,
      walletPlayerId: null,
      tradeModalOpen: false,
      drawnCardPopup: null,
      activeDiceSim: null,
      pathTrailTileIds: [],
      cashPopups: [],
      playerEmotes: {},
      sessionToken: state.sessionToken + 1,
    }))
  },

  dispatchAction: async (action, options) => {
    const state = get()
    if (state.isAnimating) return

    const prevGame = state.game
    const result = gameReducer(prevGame, action)
    if (result.state === prevGame && result.events.length === 0) return

    const activeToken = state.sessionToken

    if (action.type === 'ROLL_DICE') {
      const diceEvent = result.events.find((e) => e.type === 'DICE_ROLLED')
      const moveEvents = result.events.filter((e) => e.type === 'TOKEN_MOVED')
      const actor = state.game.players.find((p) => p.id === action.playerId)
      const rollPower = Math.max(
        0.2,
        Math.min(1, options?.rollPower ?? (actor?.isBot ? 0.5 : 0.38)),
      )
      const nextNonce = get().rollNonce + 1
      const targetDice: [number, number] = diceEvent ? diceEvent.dice : state.displayDice

      // Run deterministic off-screen Rapier simulation (~1ms) so dice tumble & stop 100% naturally
      await ensureRapierReady()
      if (get().sessionToken !== activeToken) return
      const sim = simulateRapierDiceRoll(targetDice, rollPower, nextNonce)

      soundFX.playDiceRoll()
      set({
        isAnimating: true,
        isRollingDice: true,
        rollNonce: nextNonce,
        lastRollPower: rollPower,
        activeDiceSim: sim,
        selectedTileId: null,
        pathTrailTileIds: [],
        displayDice: targetDice,
      })

      const speed = get().animationSpeed
      const rollMs = Math.round((sim ? sim.durationMs + 140 : 620 + rollPower * 700) / speed)
      if (sim) {
        for (const imp of sim.impactTimesMs.slice(0, 8)) {
          setTimeout(() => {
            if (get().sessionToken === activeToken && get().isRollingDice) {
              soundFX.playDiceImpact(imp.intensity)
            }
          }, Math.round(imp.timeMs / speed))
        }
      }

      await sleep(rollMs)
      if (get().sessionToken !== activeToken) return

      set({ isRollingDice: false })
      if (diceEvent?.isDouble) {
        soundFX.playDouble()
      }

      for (const moveEvent of moveEvents) {
        const stepDelay = Math.round(165 / get().animationSpeed)
        const dir = moveEvent.steps >= 0 ? 1 : -1
        const count = Math.abs(moveEvent.steps)
        for (let step = 1; step <= count; step += 1) {
          if (get().sessionToken !== activeToken) return
          const intermediatePos =
            (((moveEvent.from + step * dir) % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE
          soundFX.playHop(step - 1)
          set((prev) => ({
            visualPositions: {
              ...prev.visualPositions,
              [moveEvent.playerId]: intermediatePos,
            },
            pathTrailTileIds: [...prev.pathTrailTileIds, intermediatePos],
          }))
          await sleep(stepDelay)
        }
      }

      const jailedEvent = result.events.find((e) => e.type === 'SENT_TO_JAIL')
      if (jailedEvent) {
        await sleep(Math.round(320 / get().animationSpeed))
        if (get().sessionToken !== activeToken) return
        soundFX.playCoinLoss()
        set((prev) => ({
          visualPositions: {
            ...prev.visualPositions,
            [jailedEvent.playerId]: JAIL_TILE_ID,
          },
        }))
        await sleep(Math.round(260 / get().animationSpeed))
      }

      if (get().sessionToken !== activeToken) return
    }

    // Sound triggers for committed outcome events
    const builtEv = result.events.find(
      (e): e is Extract<GameEvent, { type: 'HOUSE_BUILT' }> => e.type === 'HOUSE_BUILT',
    )
    if (result.events.some((e) => e.type === 'GAME_WON')) {
      soundFX.playWin()
    } else if (builtEv) {
      soundFX.playBuildHouse(builtEv.level >= 5)
    } else if (result.events.some((e) => e.type === 'CARD_DRAWN')) {
      soundFX.playCardDraw()
    } else if (result.events.some((e) => e.type === 'AUCTION_BID')) {
      soundFX.playAuctionBid()
    } else if (result.events.some((e) => e.type === 'TRADE_REJECTED')) {
      soundFX.playUiDeny()
    } else if (
      result.events.some(
        (e) => e.type === 'PROPERTY_BOUGHT' || e.type === 'TRADE_COMPLETED',
      )
    ) {
      soundFX.playBuyProperty()
    } else if (
      result.events.some(
        (e) =>
          e.type === 'RENT_PAID' ||
          e.type === 'TAX_PAID' ||
          e.type === 'JAIL_BAIL_PAID' ||
          e.type === 'PROPERTY_UNMORTGAGED',
      )
    ) {
      soundFX.playCoinLoss()
    } else if (
      result.events.some(
        (e) =>
          e.type === 'PASSED_GO' ||
          e.type === 'FREED_FROM_JAIL' ||
          e.type === 'HOUSE_SOLD' ||
          e.type === 'PROPERTY_MORTGAGED',
      )
    ) {
      soundFX.playCoinGain()
    } else {
      const adj = result.events.find((e) => e.type === 'CASH_ADJUSTED')
      if (adj) {
        if (adj.delta >= 0) soundFX.playCoinGain()
        else soundFX.playCoinLoss()
      }
    }

    const humanCardDrawn = result.events.find(
      (e): e is Extract<GameEvent, { type: 'CARD_DRAWN' }> => {
        if (e.type !== 'CARD_DRAWN') return false
        const drawer = result.state.players.find((p) => p.id === e.playerId)
        return Boolean(drawer && !drawer.isBot)
      },
    )

    // Compute per-player cash deltas for floating popups
    const newPopups: CashPopup[] = []
    for (const nextP of result.state.players) {
      const oldP = prevGame.players.find((p) => p.id === nextP.id)
      if (oldP && nextP.cash !== oldP.cash) {
        newPopups.push({
          id: ++popupCounter,
          playerId: nextP.id,
          delta: nextP.cash - oldP.cash,
        })
      }
    }

    // Compute emotes for affected players
    const emoteMap = deriveEmotesFromEvents(result.events)
    const nextEmotes: Record<string, PlayerEmote> = { ...get().playerEmotes }
    const createdEmoteIds: Record<string, number> = {}
    for (const [playerId, text] of Object.entries(emoteMap)) {
      const id = ++emoteCounter
      nextEmotes[playerId] = { id, text }
      createdEmoteIds[playerId] = id
    }

    const bannerData = pickBannerFromEvents(result.events, result.state)

    set((curr) => ({
      game: result.state,
      visualPositions: buildVisualPositions(result.state),
      isAnimating: false,
      isRollingDice: false,
      drawnCardPopup: humanCardDrawn
        ? { card: humanCardDrawn.card, playerId: humanCardDrawn.playerId }
        : curr.drawnCardPopup,
      activeBanner: bannerData ? { id: ++bannerCounter, ...bannerData } : curr.activeBanner,
      cashPopups: newPopups.length > 0 ? [...curr.cashPopups, ...newPopups] : curr.cashPopups,
      playerEmotes: nextEmotes,
    }))

    if (get().pathTrailTileIds.length > 0) {
      setTimeout(() => {
        if (get().sessionToken === activeToken && !get().isAnimating) {
          set({ pathTrailTileIds: [] })
        }
      }, 450)
    }

    if (newPopups.length > 0) {
      const ids = new Set(newPopups.map((p) => p.id))
      setTimeout(() => {
        set((curr) => ({
          cashPopups: curr.cashPopups.filter((p) => !ids.has(p.id)),
        }))
      }, 1700)
    }

    if (Object.keys(createdEmoteIds).length > 0) {
      setTimeout(() => {
        set((curr) => {
          const updated = { ...curr.playerEmotes }
          for (const [pid, eid] of Object.entries(createdEmoteIds)) {
            if (updated[pid]?.id === eid) {
              delete updated[pid]
            }
          }
          return { playerEmotes: updated }
        })
      }, 2400)
    }
  },

  setAnimationSpeed: (speed) => set({ animationSpeed: speed }),
  setGraphicsQuality: (quality) => set({ graphicsQuality: quality }),
  setCameraMode: (mode) => set({ cameraMode: mode }),
  cycleCameraMode: () =>
    set((s) => {
      const order: CameraMode[] = ['iso', 'action', 'free']
      const next = order[(order.indexOf(s.cameraMode) + 1) % order.length]
      return { cameraMode: next }
    }),
  triggerCameraReset: () => set((s) => ({ cameraResetNonce: s.cameraResetNonce + 1 })),
  toggleSound: () =>
    set((s) => {
      const next = !s.soundMuted
      soundFX.setMuted(next)
      return { soundMuted: next }
    }),
  toggleBgm: () =>
    set((s) => {
      const next = !s.bgmMuted
      soundFX.setBgmMuted(next)
      return { bgmMuted: next }
    }),
  setSettingsModalOpen: (open) => set({ settingsModalOpen: open }),
  setSelectedTileId: (tileId) => set({ selectedTileId: tileId }),
  setHoveredTileId: (tileId) => set({ hoveredTileId: tileId }),
  setWalletPlayerId: (playerId) => set({ walletPlayerId: playerId }),
  setTradeModalOpen: (open) => set({ tradeModalOpen: open }),
  dismissDrawnCard: () => set({ drawnCardPopup: null }),
  clearBanner: () => set({ activeBanner: null }),

  devSetCash: (playerId, cash) =>
    set((s) => ({
      game: {
        ...s.game,
        players: s.game.players.map((p) =>
          p.id === playerId ? { ...p, cash: Math.max(0, cash), bankrupt: false } : p,
        ),
      },
    })),

  devTeleportToTile: (playerId, tileId, inJail) =>
    set((s) => {
      const clamped = ((tileId % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE
      const nextPlayers = s.game.players.map((p) =>
        p.id === playerId
          ? {
              ...p,
              position: clamped,
              inJail: inJail !== undefined ? inJail : p.inJail,
              jailTurns: inJail ? 0 : p.jailTurns,
            }
          : p,
      )
      return {
        game: {
          ...s.game,
          players: nextPlayers,
        },
        visualPositions: {
          ...s.visualPositions,
          [playerId]: clamped,
        },
      }
    }),

  devRollToTile: async (tileId) => {
    const state = get()
    if (state.isAnimating || state.game.phase !== 'awaiting_roll') return
    const currentPlayer = state.game.players[state.game.currentPlayerIndex]
    if (!currentPlayer || currentPlayer.bankrupt) return

    // If player is in jail or target is <2 or >12 steps away, stage 4 steps before target (non-double 1+3)
    const steps = (tileId - currentPlayer.position + BOARD_SIZE) % BOARD_SIZE
    let forcedDice: [number, number]

    if (!currentPlayer.inJail && steps >= 2 && steps <= 12) {
      const d1 = Math.min(6, Math.ceil(steps / 2))
      const d2 = steps - d1
      // Avoid accidental doubles if not needed by shifting 1 when possible
      forcedDice = d1 === d2 && d1 < 6 && d2 > 1 ? [d1 + 1, d2 - 1] : [d1, d2]
    } else {
      const stagedPos = (tileId - 4 + BOARD_SIZE) % BOARD_SIZE
      get().devTeleportToTile(currentPlayer.id, stagedPos, false)
      forcedDice = [1, 3]
    }

    await get().dispatchAction({
      type: 'ROLL_DICE',
      playerId: currentPlayer.id,
      forcedDice,
    })
  },

  devGrantColorGroup: (playerId, group) =>
    set((s) => {
      const nextOwners = { ...s.game.owners }
      for (const tile of BOARD_TILES) {
        if (tile.group === group) {
          nextOwners[tile.id] = playerId
        }
      }
      return {
        game: {
          ...s.game,
          owners: nextOwners,
        },
      }
    }),

  devSetPropertyLevel: (tileId, level, ownerId) =>
    set((s) => {
      const tile = getTileById(tileId)
      if (tile.type !== 'property') return s
      const clamped = Math.max(0, Math.min(5, Math.round(level)))
      const fallbackOwner = ownerId ?? s.game.players[s.game.currentPlayerIndex]?.id
      const nextOwners = { ...s.game.owners }
      const nextHouses = { ...s.game.houses }

      if (clamped > 0 && !nextOwners[tileId] && fallbackOwner) {
        nextOwners[tileId] = fallbackOwner
      } else if (ownerId) {
        nextOwners[tileId] = ownerId
      }

      if (clamped === 0) {
        delete nextHouses[tileId]
      } else {
        nextHouses[tileId] = clamped
      }

      return {
        game: {
          ...s.game,
          owners: nextOwners,
          houses: nextHouses,
        },
      }
    }),

  devSetGroupLevel: (group, level, ownerId) =>
    set((s) => {
      const clamped = Math.max(0, Math.min(5, Math.round(level)))
      const fallbackOwner = ownerId ?? s.game.players[s.game.currentPlayerIndex]?.id
      const nextOwners = { ...s.game.owners }
      const nextHouses = { ...s.game.houses }

      for (const tile of BOARD_TILES) {
        if (tile.group === group) {
          if (clamped > 0 && fallbackOwner) {
            nextOwners[tile.id] = fallbackOwner
          }
          if (clamped === 0) {
            delete nextHouses[tile.id]
          } else {
            nextHouses[tile.id] = clamped
          }
        }
      }

      return {
        game: {
          ...s.game,
          owners: nextOwners,
          houses: nextHouses,
        },
      }
    }),
}))

if (import.meta.env.DEV && typeof window !== 'undefined') {
  ;(window as unknown as { __POLYVILLE_STORE__?: typeof useGameStore }).__POLYVILLE_STORE__ =
    useGameStore
}

export function runBotTurnStep(): Promise<void> {
  const { screen, game, isAnimating, drawnCardPopup, dispatchAction } = useGameStore.getState()
  if (screen !== 'playing' || isAnimating || drawnCardPopup) return Promise.resolve()
  const action = decideBotAction(game)
  if (!action) return Promise.resolve()
  return dispatchAction(action)
}
