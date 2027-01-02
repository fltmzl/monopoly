import { useEffect, useRef, useState } from 'react'
import { DoorOpen, Eye, RefreshCw } from 'lucide-react'
import { soundFX } from './audio/soundEffects'
import { updateManagedTextureAnisotropy } from './scene/boardTextures'
import { MonopolyScene } from './scene/MonopolyScene'
import { getSavedReconnectInfo } from './multiplayer/client'
import { isPlayerControlledLocally, runBotTurnStep, useGameStore } from './store/gameStore'
import {
  checkRemoteBuildVersion,
  stripVersionQueryParam,
  triggerVersionReload,
} from './versionCheck'
import { ActionDeck, TopControls } from './ui/ActionDeck'
import { TileSearchDock } from './ui/TileSearchDock'
import { AmnestyModal } from './ui/AmnestyModal'
import { AuctionModal } from './ui/AuctionModal'
import { BuyPropertyModal, TileInspector } from './ui/BuyPropertyModal'
import { CardDrawModal } from './ui/CardDrawModal'
import { CardTargetModal } from './ui/CardTargetModal'
import { CodingChallengeModal } from './ui/CodingChallengeModal'
import { ChatEmoteDock } from './ui/ChatEmoteDock'
import { DebtModal } from './ui/DebtModal'
import { DevPanel } from './ui/DevPanel'
import { DiceCollectionModal } from './ui/DiceCollectionModal'
import { DuelRPSModal } from './ui/DuelRPSModal'
import { EventBanner } from './ui/EventBanner'
import { FreeParkingModal } from './ui/FreeParkingModal'
import { FriendsModal } from './ui/FriendsModal'
import { FriendsNotificationOverlay } from './ui/FriendsNotificationOverlay'
import { DeviceHandedOffOverlay, HandoffQRModal } from './ui/HandoffQRModal'
import { HisokaNenImpactOverlay } from './ui/HisokaNenImpactOverlay'
import { InvestorOfferModal } from './ui/InvestorOfferModal'
import { LeaderboardModal } from './ui/LeaderboardModal'
import { LobbyModal, VictoryModal } from './ui/LobbyModal'
import { ManualBookModal } from './ui/ManualBookModal'
import { PlayerHUD } from './ui/PlayerHUD'
import { PropertyWalletModal } from './ui/PropertyWalletModal'
import { RandomSkillRevealModal } from './ui/RandomSkillRevealModal'
import { SettingsModal } from './ui/SettingsModal'
import { SkillDraftModal } from './ui/SkillDraftModal'
import { SpecialTileActionModal } from './ui/SpecialTileActionModal'
import { TradeModal } from './ui/TradeModal'
import { GameButton } from './ui/components'
import { useAutoMobileLandscapeFullscreen } from './ui/useFullscreenControl'

export function App() {
  useAutoMobileLandscapeFullscreen()
  const screen = useGameStore((s) => s.screen)
  const batterySaver = useGameStore((s) => s.batterySaver)
  const boardPreset = useGameStore((s) => s.game?.config?.boardPreset ?? 'standard_40')
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const isSpectating = useGameStore((s) => s.isSpectating)
  const onlineRoomId = useGameStore((s) => s.onlineRoomId)
  const onlineSpectatorCount = useGameStore((s) => s.onlineSpectatorCount)
  const onlinePausedByHost = useGameStore((s) => s.onlinePausedByHost)
  const onlineError = useGameStore((s) => s.onlineError)
  const sessionPausedNotice = useGameStore((s) => s.sessionPausedNotice)
  const attemptReconnectOnline = useGameStore((s) => s.attemptReconnectOnline)
  const leaveOnlineRoom = useGameStore((s) => s.leaveOnlineRoom)
  const phase = useGameStore((s) => s.game.phase)
  const turnNumber = useGameStore((s) => s.game.turnNumber)
  const currentPlayerIndex = useGameStore((s) => s.game.currentPlayerIndex)
  const players = useGameStore((s) => s.game.players)
  const auction = useGameStore((s) => s.game.auction)
  const pendingTrade = useGameStore((s) => s.game.pendingTrade)
  const pendingAmnesty = useGameStore((s) => s.game.pendingAmnesty)
  const pendingDuel = useGameStore((s) => s.game.pendingDuel)
  const pendingCodingChallenge = useGameStore((s) => s.game.pendingCodingChallenge)
  const drawnCardPopup = useGameStore((s) => s.drawnCardPopup)
  const randomSkillRevealOpen = useGameStore((s) => s.randomSkillRevealOpen)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const animationSpeed = useGameStore((s) => s.animationSpeed)
  const lastTurnAlertKeyRef = useRef<string | null>(null)
  const lastVersionCheckAtRef = useRef<number>(0)
  const [pendingUpdateBuildId, setPendingUpdateBuildId] = useState<string | null>(null)

  const currentPlayer = players[currentPlayerIndex]
  const auctionBidder = auction ? players[auction.currentBidderIndex] : null
  const tradeRecipient = pendingTrade
    ? players.find((p) => p.id === pendingTrade.toPlayerId)
    : null
  const amnestyResponder = pendingAmnesty
    ? players.find((p) => p.id === pendingAmnesty.responderId)
    : null
  const duelChallenger = pendingDuel
    ? players.find((p) => p.id === pendingDuel.challengerId)
    : null
  const duelTarget = pendingDuel
    ? players.find((p) => p.id === pendingDuel.targetId)
    : null
  const codingBotNeedsAction = Boolean(
    pendingCodingChallenge &&
      players.some(
        (p) => p.id === pendingCodingChallenge.playerId && p.isBot && !p.bankrupt,
      ),
  )
  const duelBotNeedsAction = Boolean(
    pendingDuel &&
      ((pendingDuel.status === 'proposed' && duelTarget?.isBot && !duelTarget.bankrupt) ||
        (pendingDuel.status === 'choosing' &&
          pendingDuel.mode !== 'coding' &&
          ((duelChallenger?.isBot && !pendingDuel.challengerChoice) ||
            (duelTarget?.isBot && !pendingDuel.targetChoice))) ||
        (pendingDuel.status === 'choosing' &&
          pendingDuel.mode === 'coding' &&
          ((duelChallenger?.isBot &&
            (pendingDuel.challengerAnswerIndex ?? null) === null &&
            (pendingDuel.targetAnswerIndex ?? null) !== null) ||
            (duelTarget?.isBot &&
              (pendingDuel.targetAnswerIndex ?? null) === null &&
              (pendingDuel.challengerAnswerIndex ?? null) !== null))) ||
        (pendingDuel.status === 'resolved' && duelChallenger?.isBot && duelTarget?.isBot)),
  )

  // Map-specific BGM (Keraton Gamelan on Jawa Tengah) only plays while actively inside a match;
  // leaving/exiting back to the lobby always resets cleanly to the main default soundtrack.
  useEffect(() => {
    const shouldPlayKeraton = screen === 'playing' && boardPreset === 'jateng_56'
    soundFX.setTheme(shouldPlayKeraton ? 'keraton' : 'default')
  }, [screen, boardPreset])

  useEffect(() => {
    document.documentElement.classList.toggle('battery-saver', batterySaver)
    updateManagedTextureAnisotropy(batterySaver)
  }, [batterySaver])

  // Audible chime alert when it becomes the active human player's turn (roll, order roll, auction bid, incoming trade, or amnesty)
  useEffect(() => {
    if (
      screen !== 'playing' ||
      phase === 'game_over' ||
      onlinePausedByHost ||
      Boolean(sessionPausedNotice)
    ) {
      if (screen !== 'playing') {
        lastTurnAlertKeyRef.current = null
      }
      return
    }
    if (isAnimating) return

    let nextAlertKey: string | null = null
    if (pendingTrade && isPlayerControlledLocally(playMode, localPlayerId, tradeRecipient)) {
      nextAlertKey = `trade:${pendingTrade.id}:${pendingTrade.toPlayerId}`
    } else if (
      pendingAmnesty &&
      isPlayerControlledLocally(playMode, localPlayerId, amnestyResponder)
    ) {
      nextAlertKey = `amnesty:${pendingAmnesty.id}:${pendingAmnesty.responderId}`
    } else if (
      phase === 'awaiting_auction' &&
      auction &&
      isPlayerControlledLocally(playMode, localPlayerId, auctionBidder)
    ) {
      nextAlertKey = `auction:${auction.tileId}:${auction.currentBidderIndex}:${auction.passedPlayerIds.length}:${auction.highestBid}`
    } else if (
      (phase === 'determining_order' || phase === 'awaiting_roll') &&
      isPlayerControlledLocally(playMode, localPlayerId, currentPlayer)
    ) {
      nextAlertKey = `turn:${turnNumber}:${currentPlayer.id}:${phase}`
    }

    if (nextAlertKey && nextAlertKey !== lastTurnAlertKeyRef.current) {
      lastTurnAlertKeyRef.current = nextAlertKey
      soundFX.playTurnAlert()
    }
  }, [
    screen,
    playMode,
    localPlayerId,
    onlinePausedByHost,
    sessionPausedNotice,
    isAnimating,
    phase,
    turnNumber,
    currentPlayer,
    auction,
    auctionBidder,
    pendingTrade,
    tradeRecipient,
    pendingAmnesty,
    amnestyResponder,
  ])

  const botHasPendingAction = Boolean(
    playMode === 'local' &&
      ((phase === 'choosing_skills' &&
        players.some((p) => !p.bankrupt && p.isBot && (!p.passiveSkill || !p.activeSkill))) ||
        (tradeRecipient && tradeRecipient.isBot && !tradeRecipient.bankrupt) ||
        (amnestyResponder && amnestyResponder.isBot && !amnestyResponder.bankrupt) ||
        codingBotNeedsAction ||
        duelBotNeedsAction ||
        (phase === 'awaiting_auction' && auctionBidder?.isBot && !auctionBidder.bankrupt) ||
        (!pendingTrade &&
          !pendingAmnesty &&
          !pendingCodingChallenge &&
          !pendingDuel &&
          phase !== 'choosing_skills' &&
          phase !== 'awaiting_auction' &&
          currentPlayer?.isBot &&
          !currentPlayer.bankrupt)),
  )

  // Automatic Bot AI turn / auction / trade / amnesty response loop (local mode only; online bots run authoritatively on Colyseus)
  useEffect(() => {
    if (
      playMode !== 'local' ||
      screen !== 'playing' ||
      isAnimating ||
      drawnCardPopup ||
      randomSkillRevealOpen ||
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
    randomSkillRevealOpen,
    phase,
    botHasPendingAction,
    players,
    currentPlayerIndex,
    auction?.currentBidderIndex,
    auction?.highestBid,
    pendingTrade?.id,
    pendingAmnesty?.id,
    pendingDuel?.id,
    pendingDuel?.status,
    pendingDuel?.challengerChoice,
    pendingDuel?.targetChoice,
    pendingDuel?.challengerAnswerIndex,
    pendingDuel?.targetAnswerIndex,
    pendingCodingChallenge?.id,
    animationSpeed,
  ])

  const savedReconnect = playMode === 'online' && onlineError ? getSavedReconnectInfo() : null

  // Auto-restore persistent account session + QR handoff / room reconnect on startup
  useEffect(() => {
    stripVersionQueryParam()
    const state = useGameStore.getState()
    void state.restoreAccountSession()
    if (state.onlineRoomId || state.onlineConnecting || state.playMode === 'online') return

    if (typeof window !== 'undefined' && window.location.search) {
      const params = new URLSearchParams(window.location.search)
      const handoffRoom = params.get('handoffRoom')?.trim()
      const handoffToken = params.get('handoffToken')?.trim()
      if (handoffRoom && handoffToken) {
        params.delete('handoffRoom')
        params.delete('handoffToken')
        const nextQuery = params.toString()
        const cleanUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`
        window.history.replaceState({}, '', cleanUrl)
        void state.joinOnlineRoomByHandoff(handoffRoom, handoffToken)
        return
      }
    }

    const saved = getSavedReconnectInfo()
    if (!saved) return
    void state.attemptReconnectOnline(saved)
  }, [])

  // Auto-check server/build version on launch, tab focus, return to lobby, and periodically
  useEffect(() => {
    let active = true

    const runVersionCheck = async (force = false) => {
      const now = Date.now()
      if (!force && now - lastVersionCheckAtRef.current < 5_000) return
      lastVersionCheckAtRef.current = now

      const result = await checkRemoteBuildVersion()
      if (!active) return
      if (result.status !== 'outdated') {
        if (result.status === 'match') {
          setPendingUpdateBuildId(null)
        }
        return
      }

      const currentScreen = useGameStore.getState().screen
      if (currentScreen !== 'playing') {
        const reloaded = triggerVersionReload(result.remoteBuildId)
        if (!reloaded) {
          setPendingUpdateBuildId(result.remoteBuildId)
        }
      } else {
        setPendingUpdateBuildId(result.remoteBuildId)
      }
    }

    void runVersionCheck(true)

    const onFocus = () => {
      void runVersionCheck(false)
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void runVersionCheck(false)
      }
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibilityChange)
    const interval = window.setInterval(() => {
      void runVersionCheck(false)
    }, 45_000)

    return () => {
      active = false
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.clearInterval(interval)
    }
  }, [screen])

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#102036]">
      {screen === 'playing' && <MonopolyScene />}

      {screen === 'playing' && (
        <>
          <PlayerHUD />
          <TopControls />
          <TileSearchDock />
          {import.meta.env.DEV && <DevPanel />}
          {playMode === 'online' && !isSpectating && <ChatEmoteDock />}
          <EventBanner />
          <TileInspector />
          {!isSpectating && <ActionDeck />}
          {playMode === 'online' && isSpectating && (
            <div className="pointer-events-auto fixed bottom-3 left-1/2 z-40 flex max-w-[94vw] -translate-x-1/2 items-center gap-2.5 rounded-full border-2 border-sky-400/70 bg-slate-950/92 px-3.5 py-2 text-xs font-extrabold text-white shadow-2xl backdrop-blur-md">
              <span className="flex items-center gap-1.5 text-sky-200">
                <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]" />
                <Eye className="h-3.5 w-3.5 text-sky-300" />
                <span>MENONTON LIVE</span>
              </span>
              {onlineRoomId && (
                <span className="hidden rounded-full bg-white/10 px-2 py-0.5 font-mono text-[10px] text-amber-300 sm:inline">
                  #{onlineRoomId}
                </span>
              )}
              <span className="hidden text-[11px] font-bold text-slate-300 sm:inline">
                • {onlineSpectatorCount} penonton
              </span>
              <button
                type="button"
                onClick={() => void leaveOnlineRoom()}
                className="flex cursor-pointer items-center gap-1 rounded-full bg-rose-500/90 px-3 py-1 text-[11px] font-extrabold text-white shadow transition hover:bg-rose-400"
              >
                <DoorOpen className="h-3.5 w-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          )}
          <BuyPropertyModal />
          <AuctionModal />
          <FreeParkingModal />
          <SpecialTileActionModal />
          <TradeModal />
          <DebtModal />
          <AmnestyModal />
          <DuelRPSModal />
          <CodingChallengeModal />
          <CardDrawModal />
          <CardTargetModal />
          <InvestorOfferModal />
          <PropertyWalletModal />
          <SkillDraftModal />
          <RandomSkillRevealModal />
          <VictoryModal />

          {playMode === 'online' && onlineError && !sessionPausedNotice && (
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

      {playMode === 'online' && sessionPausedNotice && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="flex w-full max-w-md flex-col items-center gap-3 rounded-3xl border-2 border-amber-400/70 bg-slate-900 p-6 text-center text-white shadow-2xl">
            <div className="rounded-full bg-amber-400/20 px-3 py-1 font-display text-xs font-extrabold tracking-wider text-amber-300 uppercase">
              Sesi Tersimpan
            </div>
            <h3 className="font-display text-lg font-extrabold text-white">
              Permainan Dijeda untuk Lain Hari
            </h3>
            <p className="text-xs leading-relaxed font-semibold text-slate-300">
              {sessionPausedNotice.message}
            </p>
            {sessionPausedNotice.saveId && (
              <div className="rounded-xl border border-white/10 bg-slate-950/80 px-3 py-1 font-mono text-[11px] font-bold text-amber-300">
                ID Sesi: {sessionPausedNotice.saveId}
              </div>
            )}
            <GameButton
              variant="gold"
              size="md"
              className="mt-1 w-full"
              onClick={() => void leaveOnlineRoom()}
            >
              KEMBALI KE LOBI
            </GameButton>
          </div>
        </div>
      )}

      <LobbyModal />
      <SettingsModal />
      <DiceCollectionModal />
      <LeaderboardModal />
      <ManualBookModal />
      <FriendsModal />
      <FriendsNotificationOverlay />
      <HandoffQRModal />
      <DeviceHandedOffOverlay />
      <HisokaNenImpactOverlay />

      {pendingUpdateBuildId && (
        <div className="pointer-events-auto fixed bottom-4 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-2.5 rounded-full border-2 border-amber-300/80 bg-slate-950/95 px-3.5 py-2 text-xs font-extrabold text-white shadow-2xl backdrop-blur-sm">
          <span className="h-2.5 w-2.5 animate-ping rounded-full bg-emerald-400" />
          <span className="text-amber-200">Versi game terbaru tersedia!</span>
          <button
            type="button"
            onClick={() => triggerVersionReload(pendingUpdateBuildId, { force: true })}
            className="flex cursor-pointer items-center gap-1 rounded-full bg-gradient-to-b from-emerald-400 to-emerald-600 px-3 py-1 text-[11px] font-extrabold text-slate-950 shadow hover:brightness-110"
          >
            <RefreshCw className="h-3 w-3" />
            Perbarui
          </button>
        </div>
      )}
    </main>
  )
}

export default App
