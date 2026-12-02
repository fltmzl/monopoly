import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeftRight,
  Bot,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Dices,
  FastForward,
  Home,
  KeyRound,
  LockOpen,
  RotateCcw,
  ScrollText,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { JAIL_BAIL_COST, getTileById } from '../engine'
import { useGameStore } from '../store/gameStore'
import { GameBadge, GameButton, GamePanel, GamePillButton } from './components'

function DieBadge({ value }: { value: number }) {
  const isRed = value === 1 || value === 4
  return (
    <div
      className={`flex h-10 w-10 items-center justify-center rounded-xl border-2 border-slate-300 border-b-4 bg-gradient-to-b from-white to-slate-100 font-display text-lg font-extrabold shadow-md ${
        isRed ? 'text-red-500' : 'text-blue-600'
      }`}
    >
      {value}
    </div>
  )
}

export function TopControls() {
  const turnNumber = useGameStore((s) => s.game.turnNumber)
  const animationSpeed = useGameStore((s) => s.animationSpeed)
  const setAnimationSpeed = useGameStore((s) => s.setAnimationSpeed)
  const cameraMode = useGameStore((s) => s.cameraMode)
  const cycleCameraMode = useGameStore((s) => s.cycleCameraMode)
  const triggerCameraReset = useGameStore((s) => s.triggerCameraReset)
  const soundMuted = useGameStore((s) => s.soundMuted)
  const toggleSound = useGameStore((s) => s.toggleSound)
  const returnToLobby = useGameStore((s) => s.returnToLobby)

  const cameraLabel =
    cameraMode === 'iso'
      ? 'KAMERA ISO'
      : cameraMode === 'action'
        ? 'KAMERA AKSI'
        : 'KAMERA BEBAS'

  return (
    <div className="pointer-events-none fixed top-3 right-3 z-20 flex flex-wrap items-center justify-end gap-2 sm:top-4 sm:right-4">
      <GamePanel className="pointer-events-auto flex items-center gap-1.5 rounded-2xl px-3 py-1.5 text-xs font-extrabold text-amber-300">
        <span>PUTARAN</span>
        <GameBadge tone="gold" className="rounded-lg px-1.5 py-0.5 text-xs">
          #{turnNumber}
        </GameBadge>
      </GamePanel>

      <GamePillButton
        tone="amber"
        active={animationSpeed === 2}
        title="Ubah kecepatan animasi"
        onClick={() => setAnimationSpeed(animationSpeed === 1 ? 2 : 1)}
      >
        <FastForward className="h-3.5 w-3.5" />
        {animationSpeed}x
      </GamePillButton>

      <GamePillButton
        tone={cameraMode === 'action' ? 'emerald' : 'sky'}
        active={cameraMode !== 'iso'}
        title="Ganti kamera: Isometrik → Fokus Aksi → Bebas"
        onClick={cycleCameraMode}
      >
        <Camera className="h-3.5 w-3.5" />
        {cameraLabel}
      </GamePillButton>

      {cameraMode === 'free' && (
        <GamePillButton
          tone="slate"
          title="Reset sudut kamera"
          onClick={triggerCameraReset}
          className="px-2.5"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </GamePillButton>
      )}

      <GamePillButton
        tone={soundMuted ? 'rose' : 'slate'}
        active={soundMuted}
        title={soundMuted ? 'Nyalakan efek suara' : 'Matikan efek suara'}
        onClick={toggleSound}
        className="px-2.5"
      >
        {soundMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
      </GamePillButton>

      <GamePillButton
        tone="rose"
        title="Kembali ke lobi"
        onClick={returnToLobby}
        className="px-2.5 text-rose-200"
      >
        <Home className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">LOBI</span>
      </GamePillButton>
    </div>
  )
}

export function ActionDeck() {
  const [logExpanded, setLogExpanded] = useState(false)
  const game = useGameStore((s) => s.game)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const displayDice = useGameStore((s) => s.displayDice)
  const dispatchAction = useGameStore((s) => s.dispatchAction)
  const setTradeModalOpen = useGameStore((s) => s.setTradeModalOpen)

  const currentPlayer = game.players[game.currentPlayerIndex]
  const isHumanTurn = currentPlayer && !currentPlayer.isBot && !currentPlayer.bankrupt
  const currentTile = currentPlayer ? getTileById(currentPlayer.position) : null
  const recentChronological = [...game.logs.slice(0, logExpanded ? 8 : 4)].reverse()

  return (
    <>
      {/* Bottom-left lightweight floating log feed with upward fade-out */}
      <div className="pointer-events-none fixed bottom-3 left-3 z-20 flex max-w-[270px] flex-col items-start gap-1.5 sm:bottom-4 sm:left-4 sm:max-w-[340px]">
        <div
          className="flex w-full flex-col gap-1"
          style={{
            maskImage: 'linear-gradient(to top, black 55%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to top, black 55%, transparent 100%)',
          }}
        >
          <AnimatePresence initial={false}>
            {recentChronological.map((entry, idx) => {
              const isLatest = idx === recentChronological.length - 1
              return (
                <motion.div
                  key={`${entry}-${idx}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: isLatest ? 1 : Math.max(0.35, 0.5 + idx * 0.12), y: 0 }}
                  className={`rounded-xl border px-2.5 py-1 text-[11px] leading-snug backdrop-blur-xs ${
                    isLatest
                      ? 'border-amber-300/40 bg-slate-950/80 font-bold text-amber-200 shadow-md'
                      : 'border-white/10 bg-slate-950/55 text-slate-200'
                  }`}
                >
                  {entry}
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>

        <button
          type="button"
          onClick={() => setLogExpanded((v) => !v)}
          className="pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/75 px-2.5 py-1 text-[10px] font-extrabold tracking-wider text-sky-200 uppercase backdrop-blur-sm transition hover:bg-slate-900"
        >
          <ScrollText className="h-3 w-3 text-amber-400" />
          <span>{logExpanded ? 'Ringkas' : 'Riwayat'}</span>
          {logExpanded ? (
            <ChevronDown className="h-3 w-3" />
          ) : (
            <ChevronUp className="h-3 w-3" />
          )}
        </button>
      </div>

      {/* Bottom-right chunky arcade action deck */}
      <div className="pointer-events-none fixed right-3 bottom-3 z-20 flex flex-col items-end gap-2.5 sm:right-5 sm:bottom-5">
        <GamePanel className="pointer-events-auto flex items-center gap-2.5 rounded-2xl px-3.5 py-2">
          <div className="text-right">
            <div className="text-[10px] font-extrabold tracking-wider text-sky-300 uppercase">
              {currentPlayer?.name}
            </div>
            <div className="font-display text-xs font-bold text-white">
              Posisi: <span className="text-amber-300">{currentTile?.shortName ?? 'MULAI'}</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <DieBadge value={displayDice[0]} />
            <DieBadge value={displayDice[1]} />
          </div>
        </GamePanel>

        <div className="pointer-events-auto">
          {game.phase === 'game_over' ? null : !isHumanTurn ? (
            <GamePanel className="flex items-center gap-2 rounded-2xl border-sky-400/50 px-5 py-3 font-display text-sm font-bold text-sky-200">
              <Bot className="h-5 w-5 animate-bounce text-sky-400" />
              <span>{currentPlayer?.name} sedang bermain...</span>
            </GamePanel>
          ) : game.phase === 'awaiting_roll' ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {!currentPlayer.inJail && (
                <GameButton
                  size="lg"
                  variant="slate"
                  disabled={isAnimating}
                  onClick={() => setTradeModalOpen(true)}
                >
                  <ArrowLeftRight className="h-5 w-5 text-sky-300" />
                  TRADE
                </GameButton>
              )}
              {currentPlayer.inJail && currentPlayer.jailCards > 0 && (
                <GameButton
                  size="lg"
                  variant="green"
                  disabled={isAnimating}
                  onClick={() =>
                    dispatchAction({ type: 'USE_JAIL_CARD', playerId: currentPlayer.id })
                  }
                >
                  <KeyRound className="h-5 w-5" />
                  PAKAI KARTU BEBAS
                </GameButton>
              )}
              {currentPlayer.inJail && (
                <GameButton
                  size="lg"
                  variant="blue"
                  disabled={isAnimating || currentPlayer.cash < JAIL_BAIL_COST}
                  onClick={() =>
                    dispatchAction({ type: 'PAY_JAIL_BAIL', playerId: currentPlayer.id })
                  }
                >
                  <LockOpen className="h-5 w-5" />
                  BAYAR DENDA ${JAIL_BAIL_COST}
                </GameButton>
              )}
              <GameButton
                size="lg"
                variant="gold"
                disabled={isAnimating}
                onClick={() => dispatchAction({ type: 'ROLL_DICE', playerId: currentPlayer.id })}
              >
                <Dices className="h-6 w-6" />
                {isAnimating
                  ? 'MENGOCOK...'
                  : currentPlayer.inJail
                    ? `COBA KEMBAR (${currentPlayer.jailTurns + 1}/3)`
                    : game.doublesCount > 0
                      ? 'KEMBAR! LEMPAR LAGI'
                      : 'LEMPAR DADU!'}
              </GameButton>
            </div>
          ) : game.phase === 'awaiting_end_turn' ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <GameButton
                size="lg"
                variant="slate"
                disabled={isAnimating}
                onClick={() => setTradeModalOpen(true)}
              >
                <ArrowLeftRight className="h-5 w-5 text-sky-300" />
                TRADE
              </GameButton>
              <GameButton
                size="lg"
                variant="green"
                disabled={isAnimating}
                onClick={() => dispatchAction({ type: 'END_TURN', playerId: currentPlayer.id })}
              >
                <CheckCircle2 className="h-6 w-6" />
                AKHIRI GILIRAN
              </GameButton>
            </div>
          ) : (
            <GamePanel className="rounded-2xl border-amber-300/60 px-4 py-2.5 font-display text-sm font-bold text-amber-200">
              Pilih Beli atau Lewati...
            </GamePanel>
          )}
        </div>
      </div>
    </>
  )
}
