import { useEffect } from 'react'
import { MonopolyScene } from './scene/MonopolyScene'
import { runBotTurnStep, useGameStore } from './store/gameStore'
import { ActionDeck, TopControls } from './ui/ActionDeck'
import { BuyPropertyModal, TileInspector } from './ui/BuyPropertyModal'
import { DevPanel } from './ui/DevPanel'
import { EventBanner } from './ui/EventBanner'
import { LobbyModal, VictoryModal } from './ui/LobbyModal'
import { PlayerHUD } from './ui/PlayerHUD'
import { PropertyWalletModal } from './ui/PropertyWalletModal'

export function App() {
  const screen = useGameStore((s) => s.screen)
  const phase = useGameStore((s) => s.game.phase)
  const currentPlayerIndex = useGameStore((s) => s.game.currentPlayerIndex)
  const players = useGameStore((s) => s.game.players)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const animationSpeed = useGameStore((s) => s.animationSpeed)

  const currentPlayer = players[currentPlayerIndex]

  // Automatic Bot AI turn loop
  useEffect(() => {
    if (screen !== 'playing' || isAnimating || phase === 'game_over') return
    if (!currentPlayer || !currentPlayer.isBot || currentPlayer.bankrupt) return

    const delay = Math.round(620 / animationSpeed)
    const timer = setTimeout(() => {
      void runBotTurnStep()
    }, delay)

    return () => clearTimeout(timer)
  }, [screen, isAnimating, phase, currentPlayerIndex, currentPlayer, animationSpeed])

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
          <PropertyWalletModal />
          <VictoryModal />
        </>
      )}

      <LobbyModal />
    </main>
  )
}

export default App
