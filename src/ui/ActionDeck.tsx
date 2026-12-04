import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeftRight,
  Bot,
  Box,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Dices,
  FastForward,
  Flame,
  Focus,
  Home,
  KeyRound,
  LockOpen,
  Orbit,
  RotateCcw,
  Save,
  ScrollText,
  Settings,
  User,
  Video,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react'
import { DEFAULT_GAME_CONFIG, getTileById } from '../engine'
import { isPlayerControlledLocally, useGameStore, type CameraMode } from '../store/gameStore'
import { GameBadge, GameButton, GamePanel, GamePillButton } from './components'

const CHARGE_DURATION_MS = 1050

function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
}

function useSpacebarBlocked(disabled: boolean): boolean {
  const settingsModalOpen = useGameStore((s) => s.settingsModalOpen)
  const tradeModalOpen = useGameStore((s) => s.tradeModalOpen)
  const amnestyModalOpen = useGameStore((s) => s.amnestyModalOpen)
  const walletPlayerId = useGameStore((s) => s.walletPlayerId)
  const drawnCardPopup = useGameStore((s) => s.drawnCardPopup)
  const sessionPausedNotice = useGameStore((s) => s.sessionPausedNotice)
  const hasPendingTrade = useGameStore((s) => Boolean(s.game.pendingTrade))
  const hasPendingAmnesty = useGameStore((s) => Boolean(s.game.pendingAmnesty))
  return (
    disabled ||
    settingsModalOpen ||
    tradeModalOpen ||
    amnestyModalOpen ||
    Boolean(walletPlayerId) ||
    Boolean(drawnCardPopup) ||
    Boolean(sessionPausedNotice) ||
    hasPendingTrade ||
    hasPendingAmnesty
  )
}

function ChargeRollButton({
  label,
  disabled,
  onRoll,
}: {
  label: string
  disabled: boolean
  onRoll: (power: number) => void
}) {
  const spaceBlocked = useSpacebarBlocked(disabled)

  const [isCharging, setIsCharging] = useState(false)
  const [charge, setCharge] = useState(0)
  const startTimeRef = useRef<number>(0)
  const chargeRef = useRef<number>(0)
  const chargingRef = useRef<boolean>(false)
  const chargeSourceRef = useRef<'pointer' | 'keyboard' | null>(null)
  const rafRef = useRef<number | null>(null)

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const startCharge = useCallback(
    (source: 'pointer' | 'keyboard') => {
      if (disabled || chargingRef.current) return
      chargeSourceRef.current = source
      startTimeRef.current = performance.now()
      chargeRef.current = 0.15
      chargingRef.current = true
      setCharge(0.15)
      setIsCharging(true)
    },
    [disabled],
  )

  const cancelCharge = useCallback(() => {
    if (!chargingRef.current) return
    chargingRef.current = false
    chargeSourceRef.current = null
    setIsCharging(false)
    stopRaf()
    chargeRef.current = 0
    setCharge(0)
  }, [stopRaf])

  const finishCharge = useCallback(() => {
    if (!chargingRef.current) return
    chargingRef.current = false
    chargeSourceRef.current = null
    setIsCharging(false)
    stopRaf()
    const elapsed = performance.now() - startTimeRef.current
    const power = elapsed < 140 ? 0.34 : Math.max(0.25, Math.min(1, chargeRef.current))
    chargeRef.current = 0
    setCharge(0)
    onRoll(power)
  }, [onRoll, stopRaf])

  useEffect(() => {
    if (spaceBlocked) {
      cancelCharge()
    }
  }, [spaceBlocked, cancelCharge])

  useEffect(() => {
    if (!isCharging) return
    const tick = () => {
      if (!chargingRef.current) return
      const elapsed = performance.now() - startTimeRef.current
      const next = Math.min(1, 0.15 + (elapsed / CHARGE_DURATION_MS) * 0.85)
      chargeRef.current = next
      setCharge(next)
      if (next < 1) {
        rafRef.current = requestAnimationFrame(tick)
      }
    }
    rafRef.current = requestAnimationFrame(tick)

    const onPointerUp = () => {
      if (chargeSourceRef.current === 'pointer') {
        finishCharge()
      }
    }
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    return () => {
      stopRaf()
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
    }
  }, [isCharging, finishCharge, stopRaf])

  // Global Spacebar hold-to-charge and release-to-roll
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return
      if (spaceBlocked || isEditableEventTarget(e.target)) return
      e.preventDefault()
      if (!e.repeat) {
        startCharge('keyboard')
      }
    }

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return
      if (chargeSourceRef.current !== 'keyboard') return
      e.preventDefault()
      finishCharge()
    }

    const onBlur = () => cancelCharge()

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [spaceBlocked, startCharge, finishCharge, cancelCharge])

  const pct = Math.round(charge * 100)
  const powerColor =
    pct >= 80
      ? 'from-rose-500 via-orange-400 to-yellow-300'
      : pct >= 45
        ? 'from-amber-400 to-yellow-300'
        : 'from-emerald-400 to-teal-300'

  return (
    <div className="relative flex flex-col items-end">
      <AnimatePresence>
        {isCharging && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.92 }}
            className="pointer-events-none mb-2 w-48 rounded-2xl border-2 border-amber-300/70 bg-slate-950/90 p-2 shadow-xl backdrop-blur-sm"
          >
            <div className="mb-1 flex items-center justify-between text-[10px] font-black tracking-wider uppercase">
              <span className="flex items-center gap-1 text-amber-300">
                <Flame className="h-3.5 w-3.5 text-orange-400" />
                {pct >= 98 ? 'MAX POWER!' : 'POWER LEMPARAN'}
              </span>
              <span className="font-display text-xs text-white">{pct}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800 ring-1 ring-white/15">
              <div
                className={`h-full rounded-full bg-gradient-to-r transition-none ${powerColor}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        type="button"
        disabled={disabled}
        onPointerDown={(e) => {
          if (disabled || e.button !== 0) return
          e.preventDefault()
          startCharge('pointer')
        }}
        onKeyDown={(e) => {
          if (disabled) return
          if (e.key === 'Enter') {
            e.preventDefault()
            onRoll(0.45)
          }
        }}
        whileHover={disabled ? undefined : { scale: 1.03, y: -1 }}
        animate={
          isCharging
            ? {
                scale: 0.96,
                y: 3,
                x: pct >= 80 ? [-1.5, 1.5, -1.5, 1.5, 0] : 0,
              }
            : { scale: 1, y: 0, x: 0 }
        }
        transition={
          pct >= 80 && isCharging
            ? { x: { duration: 0.16, repeat: Infinity } }
            : { duration: 0.1 }
        }
        title="Klik atau tekan [Spasi] cepat untuk lempar standar, atau tahan untuk power lemparan lebih kencang!"
        className="game-btn-3d relative inline-flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-amber-700 border-b-[5px] bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-500 px-7 py-3 font-display font-bold tracking-wide text-slate-950 uppercase shadow-[0_6px_0_#92400e,0_10px_20px_rgba(245,158,11,0.35)] select-none disabled:cursor-not-allowed disabled:opacity-45"
      >
        <span className="pointer-events-none absolute inset-x-1 top-0.5 h-1/3 rounded-full bg-white/30" />
        {isCharging && (
          <span
            className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-orange-500/35 to-rose-500/45"
            style={{ width: `${pct}%` }}
          />
        )}
        <span className="relative z-10 flex items-center gap-2 text-lg">
          <Dices className="h-6 w-6" />
          <span>{isCharging ? 'TAHAN...' : label}</span>
        </span>
        {!disabled && !isCharging && (
          <span className="relative z-10 mt-0.5 text-[9px] font-extrabold tracking-widest text-amber-950/75">
            TAHAN KLIK / [SPASI] UNTUK POWER
          </span>
        )}
      </motion.button>
    </div>
  )
}

const CAMERA_MODE_BUTTONS: {
  mode: CameraMode
  label: string
  title: string
  icon: typeof Orbit
  activeClass: string
}[] = [
  {
    mode: 'free',
    label: 'Kamera Bebas',
    title: 'Kamera Bebas (putar & geser manual)',
    icon: Orbit,
    activeClass: 'bg-sky-500 text-white shadow-sm',
  },
  {
    mode: 'tpp',
    label: 'Kamera TPP',
    title: 'Kamera TPP (mengikuti di belakang pion)',
    icon: Video,
    activeClass: 'bg-amber-400 text-slate-950 shadow-sm',
  },
  {
    mode: 'action',
    label: 'Kamera Aksi',
    title: 'Kamera Fokus Aksi (sorot pemain aktif)',
    icon: Focus,
    activeClass: 'bg-emerald-500 text-white shadow-sm',
  },
  {
    mode: 'iso',
    label: 'Kamera Isometrik',
    title: 'Kamera Isometrik (sudut papan penuh)',
    icon: Box,
    activeClass: 'bg-indigo-500 text-white shadow-sm',
  },
]

export function TopControls() {
  const [copiedRoom, setCopiedRoom] = useState(false)
  const turnNumber = useGameStore((s) => s.game.turnNumber)
  const freeParkingJackpot = useGameStore((s) => s.game?.config?.freeParkingJackpot ?? true)
  const freeParkingPot = useGameStore((s) => s.game.freeParkingPot)
  const playMode = useGameStore((s) => s.playMode)
  const onlineRoomId = useGameStore((s) => s.onlineRoomId)
  const animationSpeed = useGameStore((s) => s.animationSpeed)
  const setAnimationSpeed = useGameStore((s) => s.setAnimationSpeed)
  const cameraMode = useGameStore((s) => s.cameraMode)
  const setCameraMode = useGameStore((s) => s.setCameraMode)
  const triggerCameraReset = useGameStore((s) => s.triggerCameraReset)
  const soundMuted = useGameStore((s) => s.soundMuted)
  const toggleSound = useGameStore((s) => s.toggleSound)
  const setSettingsModalOpen = useGameStore((s) => s.setSettingsModalOpen)
  const returnToLobby = useGameStore((s) => s.returnToLobby)
  const leaveOnlineRoom = useGameStore((s) => s.leaveOnlineRoom)
  const pauseAndSaveOnlineGame = useGameStore((s) => s.pauseAndSaveOnlineGame)
  const onlineSessionId = useGameStore((s) => s.onlineSessionId)
  const onlineHostSessionId = useGameStore((s) => s.onlineHostSessionId)
  const isOnlineHost = Boolean(
    playMode === 'online' && onlineSessionId && onlineHostSessionId === onlineSessionId,
  )

  const handleCopyCode = () => {
    if (!onlineRoomId) return
    void navigator.clipboard?.writeText(onlineRoomId)
    setCopiedRoom(true)
    setTimeout(() => setCopiedRoom(false), 1600)
  }

  return (
    <div className="pointer-events-none fixed top-3 right-3 z-20 flex flex-wrap items-center justify-end gap-2 sm:top-4 sm:right-4">
      {playMode === 'online' && onlineRoomId && (
        <GamePillButton
          tone="emerald"
          title="Salin kode room untuk mengajak teman"
          onClick={handleCopyCode}
        >
          <Wifi className="h-3.5 w-3.5 text-emerald-300" />
          <span>ROOM: {onlineRoomId}</span>
          {copiedRoom ? (
            <Check className="h-3.5 w-3.5 text-emerald-200" />
          ) : (
            <Copy className="h-3 w-3 opacity-75" />
          )}
        </GamePillButton>
      )}

      <GamePanel className="pointer-events-auto flex items-center gap-1.5 rounded-2xl px-3 py-1.5 text-xs font-extrabold text-amber-300">
        <span>PUTARAN</span>
        <GameBadge tone="gold" className="rounded-lg px-1.5 py-0.5 text-xs">
          #{turnNumber}
        </GameBadge>
      </GamePanel>

      {freeParkingJackpot && (
        <GamePanel className="pointer-events-auto flex items-center gap-1.5 rounded-2xl px-3 py-1.5 text-xs font-extrabold text-emerald-300">
          <span title="Akumulasi Jackpot di Petak Transit Bebas">🅿️ POT</span>
          <GameBadge tone="emerald" className="rounded-lg px-1.5 py-0.5 text-xs">
            ${freeParkingPot.toLocaleString()}
          </GameBadge>
        </GamePanel>
      )}

      <GamePillButton
        tone="amber"
        active={animationSpeed === 2}
        title="Ubah kecepatan animasi"
        onClick={() => setAnimationSpeed(animationSpeed === 1 ? 2 : 1)}
      >
        <FastForward className="h-3.5 w-3.5" />
        {animationSpeed}x
      </GamePillButton>

      <div
        role="group"
        aria-label="Mode Kamera"
        className="pointer-events-auto inline-flex items-center gap-0.5 rounded-2xl border-2 border-b-4 border-white/20 bg-slate-900/85 p-0.5 shadow-[0_3px_0_rgba(15,23,42,0.75)] backdrop-blur-md"
      >
        {CAMERA_MODE_BUTTONS.map(({ mode, label, title, icon: Icon, activeClass }) => {
          const isActive = cameraMode === mode
          return (
            <button
              key={mode}
              type="button"
              title={title}
              aria-label={label}
              aria-pressed={isActive}
              onClick={() => setCameraMode(mode)}
              className={`inline-flex h-6 w-7 cursor-pointer items-center justify-center rounded-xl transition active:scale-95 ${
                isActive
                  ? activeClass
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          )
        })}
      </div>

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
        tone="slate"
        title="Pengaturan Grafis, Audio & Kecepatan"
        onClick={() => setSettingsModalOpen(true)}
        className="px-2.5"
      >
        <Settings className="h-3.5 w-3.5" />
      </GamePillButton>

      {isOnlineHost && (
        <GamePillButton
          tone="amber"
          title="Simpan progres ke server dan jeda sesi untuk dilanjutkan lain hari"
          onClick={pauseAndSaveOnlineGame}
          className="px-2.5"
        >
          <Save className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">SIMPAN &amp; JEDA</span>
        </GamePillButton>
      )}

      <GamePillButton
        tone="rose"
        title={playMode === 'online' ? 'Keluar dari room online' : 'Kembali ke lobi'}
        onClick={() => {
          if (playMode === 'online') {
            void leaveOnlineRoom()
          } else {
            returnToLobby()
          }
        }}
        className="px-2.5 text-rose-200"
      >
        <Home className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{playMode === 'online' ? 'KELUAR' : 'LOBI'}</span>
      </GamePillButton>
    </div>
  )
}

export function ActionDeck() {
  const [logExpanded, setLogExpanded] = useState(false)
  const game = useGameStore((s) => s.game)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const dispatchAction = useGameStore((s) => s.dispatchAction)
  const setTradeModalOpen = useGameStore((s) => s.setTradeModalOpen)

  const currentPlayer = game.players[game.currentPlayerIndex]
  const isHumanTurn = isPlayerControlledLocally(playMode, localPlayerId, currentPlayer)
  const currentTile = currentPlayer ? getTileById(currentPlayer.position) : null
  const recentChronological = [...game.logs.slice(0, logExpanded ? 8 : 4)].reverse()
  const endTurnSpaceBlocked = useSpacebarBlocked(
    isAnimating || !isHumanTurn || game.phase !== 'awaiting_end_turn' || !currentPlayer,
  )

  useEffect(() => {
    if (endTurnSpaceBlocked || !currentPlayer) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return
      if (e.repeat || isEditableEventTarget(e.target)) return
      e.preventDefault()
      void dispatchAction({ type: 'END_TURN', playerId: currentPlayer.id })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [endTurnSpaceBlocked, currentPlayer, dispatchAction])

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
        {game.phase === 'determining_order' && game.orderRoll && (
          <GamePanel className="pointer-events-auto w-64 rounded-2xl border-amber-300/50 p-3 shadow-xl sm:w-72">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-display text-xs font-extrabold tracking-wide text-amber-300 uppercase">
                Adu Dadu Urutan
              </span>
              <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
                Ronde #{game.orderRoll.round}
              </span>
            </div>
            <div className="space-y-1">
              {game.orderRoll.contenderIds.map((pid) => {
                const p = game.players.find((pl) => pl.id === pid)
                const entry = game.orderRoll?.rolls[pid]
                const isRollingNow = p?.id === currentPlayer?.id
                return (
                  <div
                    key={pid}
                    className={`flex items-center justify-between rounded-xl px-2 py-1 text-xs ${
                      isRollingNow
                        ? 'border border-amber-300/50 bg-amber-400/15 font-extrabold text-white'
                        : 'bg-slate-900/60 font-semibold text-slate-200'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/50"
                        style={{ backgroundColor: p?.color ?? '#94a3b8' }}
                      />
                      <span className="truncate">{p?.name ?? pid}</span>
                    </span>
                    <span className="ml-2 shrink-0 font-display text-xs">
                      {entry ? (
                        <span className="text-amber-300">
                          {entry.dice[0]}+{entry.dice[1]} = {entry.total}
                        </span>
                      ) : isRollingNow ? (
                        <span className="text-sky-300">Giliran!</span>
                      ) : (
                        <span className="text-slate-400">Menunggu</span>
                      )}
                    </span>
                  </div>
                )
              })}
            </div>
          </GamePanel>
        )}

        <GamePanel
          className={`pointer-events-auto flex items-center gap-3 rounded-2xl px-3.5 py-2 ${
            currentPlayer &&
            !currentPlayer.bankrupt &&
            ((game.phase === 'awaiting_debt_settlement' &&
              game.pendingDebt?.playerId === currentPlayer.id) ||
              currentPlayer.cash <= 150)
              ? 'border-rose-400/75'
              : ''
          }`}
        >
          {currentPlayer && (
            <div
              className={`rounded-xl border px-2.5 py-1 font-display text-base font-black tracking-tight shadow-inner sm:text-lg ${
                currentPlayer.bankrupt
                  ? 'border-white/10 bg-slate-900/70 text-slate-400'
                  : (game.phase === 'awaiting_debt_settlement' &&
                        game.pendingDebt?.playerId === currentPlayer.id) ||
                      currentPlayer.cash <= 150
                    ? 'border-rose-300/80 bg-rose-600 text-white shadow-[0_0_12px_rgba(244,63,94,0.55)]'
                    : currentPlayer.cash <= 300
                      ? 'border-amber-400/70 bg-amber-500/25 text-amber-200'
                      : 'border-amber-300/35 bg-slate-950/85 text-amber-300'
              }`}
            >
              ${currentPlayer.cash.toLocaleString()}
            </div>
          )}
          <div className="text-right">
            <div className="text-[10px] font-extrabold tracking-wider text-sky-300 uppercase">
              {currentPlayer?.name}
            </div>
            <div className="font-display text-xs font-bold text-white">
              {game.phase === 'determining_order' ? (
                <span className="text-amber-300">Undi Giliran Pertama</span>
              ) : (
                <>
                  Posisi: <span className="text-amber-300">{currentTile?.shortName ?? 'MULAI'}</span>
                </>
              )}
            </div>
            {game.phase !== 'determining_order' &&
              game.config?.firstRoundSafe &&
              currentPlayer &&
              (currentPlayer.laps ?? 0) < 1 && (
                <div className="text-[10px] font-bold text-sky-300">
                  Putaran 1 Aman: Bebas beli, pajak &amp; efek
                </div>
              )}
          </div>
        </GamePanel>

        <div className="pointer-events-auto">
          {game.phase === 'game_over' ? null : !isHumanTurn ? (
            <GamePanel className="flex items-center gap-2 rounded-2xl border-sky-400/50 px-5 py-3 font-display text-sm font-bold text-sky-200">
              {currentPlayer?.isBot ? (
                <Bot className="h-5 w-5 animate-bounce text-sky-400" />
              ) : (
                <User className="h-5 w-5 animate-pulse text-emerald-300" />
              )}
              <span>
                {currentPlayer?.isBot
                  ? `${currentPlayer.name} sedang bermain...`
                  : game.phase === 'awaiting_debt_settlement' && game.pendingDebt
                    ? `${currentPlayer?.name ?? 'Pemain'} sedang melunasi tagihan $${game.pendingDebt.amount.toLocaleString()}...`
                    : `Menunggu giliran ${currentPlayer?.name ?? 'pemain'}...`}
              </span>
            </GamePanel>
          ) : game.phase === 'determining_order' ? (
            <ChargeRollButton
              disabled={isAnimating}
              label={isAnimating ? 'MENGOCOK...' : 'UNDI GILIRAN!'}
              onRoll={(rollPower) =>
                void dispatchAction(
                  { type: 'ROLL_DICE', playerId: currentPlayer.id },
                  { rollPower },
                )
              }
            />
          ) : game.phase === 'awaiting_roll' ? (
            <div className="flex flex-wrap items-end justify-end gap-2">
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
                  disabled={
                    isAnimating ||
                    currentPlayer.cash <
                      (game.config?.jailBailCost ?? DEFAULT_GAME_CONFIG.jailBailCost)
                  }
                  onClick={() =>
                    dispatchAction({ type: 'PAY_JAIL_BAIL', playerId: currentPlayer.id })
                  }
                >
                  <LockOpen className="h-5 w-5" />
                  BAYAR DENDA ${game.config?.jailBailCost ?? DEFAULT_GAME_CONFIG.jailBailCost}
                </GameButton>
              )}
              <ChargeRollButton
                disabled={isAnimating}
                label={
                  isAnimating
                    ? 'MENGOCOK...'
                    : currentPlayer.inJail
                      ? `COBA KEMBAR (${currentPlayer.jailTurns + 1}/3)`
                      : game.doublesCount > 0
                        ? 'KEMBAR! LEMPAR LAGI'
                        : 'LEMPAR DADU!'
                }
                onRoll={(rollPower) =>
                  void dispatchAction(
                    { type: 'ROLL_DICE', playerId: currentPlayer.id },
                    { rollPower },
                  )
                }
              />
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
                title="Akhiri giliran [Spasi]"
                onClick={() => dispatchAction({ type: 'END_TURN', playerId: currentPlayer.id })}
              >
                <CheckCircle2 className="h-6 w-6" />
                <span>AKHIRI GILIRAN</span>
                <span className="rounded-md bg-black/20 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wider">
                  SPASI
                </span>
              </GameButton>
            </div>
          ) : game.phase === 'awaiting_debt_settlement' && game.pendingDebt ? (
            <GamePanel className="rounded-2xl border-rose-400/70 px-4 py-2.5 font-display text-sm font-bold text-rose-200">
              {game.pendingAmnesty
                ? `Negosiasi Amnesti ($${game.pendingDebt.amount.toLocaleString()})...`
                : `Pelunasan Tagihan $${game.pendingDebt.amount.toLocaleString()} (Jual Aset / Trade / Amnesti)`}
            </GamePanel>
          ) : game.phase === 'awaiting_card_reveal' && game.pendingDrawnCard ? (
            <GameButton
              size="lg"
              variant="gold"
              disabled={isAnimating}
              onClick={() =>
                dispatchAction({ type: 'APPLY_DRAWN_CARD', playerId: currentPlayer.id })
              }
            >
              <CheckCircle2 className="h-5 w-5" />
              LANJUTKAN KARTU ({game.pendingDrawnCard.card.title})
            </GameButton>
          ) : (
            <GamePanel className="rounded-2xl border-amber-300/60 px-4 py-2.5 font-display text-sm font-bold text-amber-200">
              {game.phase === 'awaiting_free_parking'
                ? 'Pilih aksi Transit Bebas...'
                : game.phase === 'awaiting_auction'
                  ? 'Lelang sedang berlangsung...'
                  : game.phase === 'awaiting_card_reveal'
                    ? 'Membuka kartu yang ditarik...'
                    : game.phase === 'awaiting_rent_decision'
                      ? 'Pilih Bayar Sewa atau Kartu Angel...'
                      : game.phase === 'awaiting_card_target'
                        ? 'Pilih target aksi kartu...'
                        : 'Pilih Beli atau Lewati...'}
            </GamePanel>
          )}
        </div>
      </div>
    </>
  )
}
