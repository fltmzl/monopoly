import { useEffect } from 'react'
import { MonopolyScene } from './scene/MonopolyScene'
import { getSavedReconnectInfo } from './multiplayer/client'
import { runBotTurnStep, useGameStore } from './store/gameStore'
import { ActionDeck, TopControls } from './ui/ActionDeck'
import { AuctionModal } from './ui/AuctionModal'
import { BuyPropertyModal, TileInspector } from './ui/BuyPropertyModal'
import { CardDrawModal } from './ui/CardDrawModal'
import { ChatEmoteDock } from './ui/ChatEmoteDock'
import { DevPanel } from './ui/DevPanel'
import { EventBanner } from './ui/EventBanner'
import { FreeParkingModal } from './ui/FreeParkingModal'
import { LobbyModal, VictoryModal } from './ui/LobbyModal'
import { PlayerHUD } from './ui/PlayerHUD'
import { PropertyWalletModal } from './ui/PropertyWalletModal'
import { SettingsModal } from './ui/SettingsModal'
import { TradeModal } from './ui/TradeModal'
import { GameButton } from './ui/components'

export function App() {
  const screen = useGameStore((s) => s.screen)
  const playMode = useGameStore((s) => s.playMode)
  const onlineError = useGameStore((s) => s.onlineError)
  const attemptReconnectOnline = useGameStore((s) => s.attemptReconnectOnline)
  const leaveOnlineRoom = useGameStore((s) => s.leaveOnlineRoom)
  const phase = useGameStore((s) => s.game.phase)
  const currentPlayerIndex = useGameStore((s) => s.game.currentPlayerIndex)
  const players = useGameStore((s) => s.game.players)
  const auction = useGameStore((s) => s.game.auction)
  const pendingTrade = useGameStore((s) => s.game.pendingTrade)
  const drawnCardPopup = useGameStore((s) => s.drawnCardPopup)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const animationSpeed = useGameStore((s) => s.animationSpeed)

  const currentPlayer = players[currentPlayerIndex]
  const auctionBidder = auction ? players[auction.currentBidderIndex] : null
  const tradeRecipient = pendingTrade
    ? players.find((p) => p.id === pendingTrade.toPlayerId)
    : null

  const botHasPendingAction = Boolean(
    playMode === 'local' &&
      ((tradeRecipient && tradeRecipient.isBot && !tradeRecipient.bankrupt) ||
        (phase === 'awaiting_auction' && auctionBidder?.isBot && !auctionBidder.bankrupt) ||
        (!pendingTrade &&
          phase !== 'awaiting_auction' &&
          currentPlayer?.isBot &&
          !currentPlayer.bankrupt)),
  )

  // Automatic Bot AI turn / auction / trade response loop (local mode only; online bots run authoritatively on Colyseus)
  useEffect(() => {
    if (
      playMode !== 'local' ||
      screen !== 'playing' ||
      isAnimating ||
      drawnCardPopup ||
      phase === 'game_over'
    ) {
      return
    }
    if (!botHasPendingAction) return

    const delay = Math.round(580 / animationSpeed)
    const timer = setTimeout(() => {
      void runBotTurnStep()
    }, delay)

    return () => clearTimeout(timer)
  }, [
    playMode,
    screen,
    isAnimating,
    drawnCardPopup,
    phase,
    botHasPendingAction,
    currentPlayerIndex,
    auction?.currentBidderIndex,
    auction?.highestBid,
    pendingTrade?.id,
    animationSpeed,
  ])

  const savedReconnect = playMode === 'online' && onlineError ? getSavedReconnectInfo() : null

  // Auto-reconnect into previous online room on browser refresh / accidental reload
  useEffect(() => {
    const saved = getSavedReconnectInfo()
    if (!saved) return
    const state = useGameStore.getState()
    if (state.onlineRoomId || state.onlineConnecting || state.playMode === 'online') return
    void state.attemptReconnectOnline(saved)
  }, [])

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#102036]">
      <MonopolyScene />

      {screen === 'playing' && (
        <>
          <PlayerHUD />
          <TopControls />
          {import.meta.env.DEV && playMode === 'local' && <DevPanel />}
          {playMode === 'online' && <ChatEmoteDock />}
          <EventBanner />
          <TileInspector />
          <ActionDeck />
          <BuyPropertyModal />
          <AuctionModal />
          <FreeParkingModal />
          <TradeModal />
          <CardDrawModal />
          <PropertyWalletModal />
          <SettingsModal />
          <VictoryModal />

          {playMode === 'online' && onlineError && (
            <div className="pointer-events-auto fixed top-16 left-1/2 z-50 flex w-[92vw] max-w-md -translate-x-1/2 flex-col items-center gap-2 rounded-2xl border-2 border-rose-400/70 bg-slate-950/95 p-4 text-center text-white shadow-2xl">
              <p className="text-xs font-bold text-rose-200">{onlineError}</p>
              <div className="flex items-center gap-2">
                {savedReconnect && (
                  <GameButton
                    variant="green"
                    size="sm"
                    onClick={() => void attemptReconnectOnline(savedReconnect)}
                  >
                    SAMBUNG ULANG
                  </GameButton>
                )}
                <GameButton variant="slate" size="sm" onClick={() => void leaveOnlineRoom()}>
                  KEMBALI KE LOBI
                </GameButton>
              </div>
            </div>
          )}
        </>
      )}

      <LobbyModal />
    </main>
  )
}

export default App
