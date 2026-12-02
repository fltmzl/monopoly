import { useEffect } from 'react'
import { MonopolyScene } from './scene/MonopolyScene'
import { runBotTurnStep, useGameStore } from './store/gameStore'
import { ActionDeck, TopControls } from './ui/ActionDeck'
import { AuctionModal } from './ui/AuctionModal'
import { BuyPropertyModal, TileInspector } from './ui/BuyPropertyModal'
import { CardDrawModal } from './ui/CardDrawModal'
import { DevPanel } from './ui/DevPanel'
import { EventBanner } from './ui/EventBanner'
import { LobbyModal, VictoryModal } from './ui/LobbyModal'
import { PlayerHUD } from './ui/PlayerHUD'
import { PropertyWalletModal } from './ui/PropertyWalletModal'
import { SettingsModal } from './ui/SettingsModal'
import { TradeModal } from './ui/TradeModal'

export function App() {
  const screen = useGameStore((s) => s.screen)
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
    (tradeRecipient && tradeRecipient.isBot && !tradeRecipient.bankrupt) ||
      (phase === 'awaiting_auction' && auctionBidder?.isBot && !auctionBidder.bankrupt) ||
      (!pendingTrade &&
        phase !== 'awaiting_auction' &&
        currentPlayer?.isBot &&
        !currentPlayer.bankrupt),
  )

  // Automatic Bot AI turn / auction / trade response loop
  useEffect(() => {
    if (screen !== 'playing' || isAnimating || drawnCardPopup || phase === 'game_over') return
    if (!botHasPendingAction) return

    const delay = Math.round(580 / animationSpeed)
    const timer = setTimeout(() => {
      void runBotTurnStep()
    }, delay)

    return () => clearTimeout(timer)
  }, [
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

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#102036]">
      <MonopolyScene />

      {screen === 'playing' && (
        <>
          <PlayerHUD />
          <TopControls />
          {import.meta.env.DEV && <DevPanel />}
          <EventBanner />
          <TileInspector />
          <ActionDeck />
          <BuyPropertyModal />
          <AuctionModal />
          <TradeModal />
          <CardDrawModal />
          <PropertyWalletModal />
          <SettingsModal />
          <VictoryModal />
        </>
      )}

      <LobbyModal />
    </main>
  )
}

export default App
