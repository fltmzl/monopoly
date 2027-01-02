import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeftRight,
  BookOpen,
  Bot,
  Box,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Dices,
  Eye,
  FastForward,
  Flame,
  Focus,
  KeyRound,
  LockOpen,
  Maximize2,
  Menu,
  Minimize2,
  Orbit,
  QrCode,
  RotateCcw,
  Save,
  ScrollText,
  Search,
  Settings,
  Swords,
  Terminal,
  User,
  Video,
  Volume2,
  VolumeX,
  Wifi,
  X,
  Zap,
} from 'lucide-react'
import {
  DEFAULT_GAME_CONFIG,
  canFreeUpgradeTile,
  formatRentMultiplier,
  getActiveSkill,
  getBoardRoundFromPlayers,
  getDuelEligibleOpponents,
  getEffectiveJailBailCost,
  getPendingHumanActorId,
  getPickpocketTargets,
  getRentPhaseFromRound,
  getRentPhaseMultiplier,
  getRentPhaseStartRound,
  getTileById,
  isActorOnBrinkOfBankruptcy,
  isTeammate,
} from '../engine'
import { isPlayerControlledLocally, useGameStore, type CameraMode } from '../store/gameStore'
import { GameBadge, GameButton, GamePanel, GamePillButton } from './components'
import { useFullscreenControl } from './useFullscreenControl'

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
  const handoffModalOpen = useGameStore((s) => s.handoffModalOpen)
  const walletPlayerId = useGameStore((s) => s.walletPlayerId)
  const drawnCardPopup = useGameStore((s) => s.drawnCardPopup)
  const randomSkillRevealOpen = useGameStore((s) => s.randomSkillRevealOpen)
  const sessionPausedNotice = useGameStore((s) => s.sessionPausedNotice)
  const deviceHandedOffNotice = useGameStore((s) => s.deviceHandedOffNotice)
  const hasPendingTrade = useGameStore((s) => Boolean(s.game.pendingTrade))
  const hasPendingAmnesty = useGameStore((s) => Boolean(s.game.pendingAmnesty))
  return (
    disabled ||
    settingsModalOpen ||
    tradeModalOpen ||
    amnestyModalOpen ||
    handoffModalOpen ||
    Boolean(walletPlayerId) ||
    Boolean(drawnCardPopup) ||
    randomSkillRevealOpen ||
    Boolean(sessionPausedNotice) ||
    Boolean(deviceHandedOffNotice) ||
    hasPendingTrade ||
    hasPendingAmnesty
  )
}

function ChargeRollButton({
  label,
  disabled,
  disableSpaceShortcut = false,
  mythicTheme = null,
  onRoll,
}: {
  label: string
  disabled: boolean
  disableSpaceShortcut?: boolean
  mythicTheme?: 'hisoka' | 'magic_moon' | 'card' | 'killua' | null
  onRoll: (power: number) => void
}) {
  const isHisokaDice = mythicTheme === 'hisoka'
  const isMagicMoonDice = mythicTheme === 'magic_moon'
  const isCardDice = mythicTheme === 'card'
  const isKilluaDice = mythicTheme === 'killua'
  const hasMythicCharge = isHisokaDice || isMagicMoonDice || isCardDice || isKilluaDice
  const spaceBlocked = useSpacebarBlocked(disabled || disableSpaceShortcut)
  const reportHisokaCharge = useGameStore((s) => s.reportHisokaCharge)

  const [isCharging, setIsCharging] = useState(false)
  const [highPower, setHighPower] = useState(false)
  const startTimeRef = useRef<number>(0)
  const chargeRef = useRef<number>(0)
  const highPowerRef = useRef<boolean>(false)
  const chargingRef = useRef<boolean>(false)
  const rollSubmittedRef = useRef<boolean>(false)
  const chargeSourceRef = useRef<'pointer' | 'keyboard' | null>(null)
  const rafRef = useRef<number | null>(null)
  const popupBarRef = useRef<HTMLDivElement | null>(null)
  const popupPctRef = useRef<HTMLSpanElement | null>(null)
  const popupTitleRef = useRef<HTMLSpanElement | null>(null)
  const buttonFillRef = useRef<HTMLSpanElement | null>(null)
  const buttonLabelRef = useRef<HTMLSpanElement | null>(null)
  const lastHisokaBroadcastAtRef = useRef<number>(0)

  const syncChargeDom = useCallback(
    (value: number) => {
      const clamped = Math.max(0, Math.min(1, value))
      const pct = Math.round(clamped * 100)
      const scaleValue = `scaleX(${clamped})`
      if (popupBarRef.current) {
        popupBarRef.current.style.transform = scaleValue
        if (!hasMythicCharge) {
          popupBarRef.current.style.backgroundImage =
            pct >= 80
              ? 'linear-gradient(to right, #f43f5e, #fb923c, #fde047)'
              : pct >= 45
                ? 'linear-gradient(to right, #fbbf24, #fde047)'
                : 'linear-gradient(to right, #34d399, #5eead4)'
        }
      }
      if (buttonFillRef.current) {
        buttonFillRef.current.style.transform = scaleValue
      }
      if (popupPctRef.current) {
        popupPctRef.current.textContent = `${pct}%`
      }
      if (popupTitleRef.current) {
        popupTitleRef.current.textContent = isHisokaDice
          ? pct >= 98
            ? 'MAX NEN! 🃏'
            : 'NEN BUNGEE GUM'
          : isKilluaDice
            ? pct >= 98
              ? 'NARUKAMI MAX! ⚡'
              : 'KANMURU GODSPEED'
            : isMagicMoonDice
              ? pct >= 98
                ? 'MAX LUNAR! ✨'
                : 'LUNAR MAGIC'
              : isCardDice
                ? pct >= 98
                  ? 'ROYAL FLUSH!'
                  : 'VIP ALL-IN'
                : pct >= 98
                  ? 'MAX POWER!'
                  : 'POWER LEMPARAN'
      }
      if (buttonLabelRef.current) {
        buttonLabelRef.current.textContent = isHisokaDice
          ? `CHARGE NEN ${pct}%`
          : isKilluaDice
            ? `GODSPEED ${pct}%`
            : isMagicMoonDice
              ? `LUNAR ${pct}%`
              : isCardDice
                ? `ALL-IN ${pct}%`
                : `TAHAN ${pct}%`
      }
      const nextHigh = pct >= 80
      if (nextHigh !== highPowerRef.current) {
        highPowerRef.current = nextHigh
        setHighPower(nextHigh)
      }
    },
    [hasMythicCharge, isHisokaDice, isKilluaDice, isMagicMoonDice, isCardDice],
  )

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const startCharge = useCallback(
    (source: 'pointer' | 'keyboard') => {
      if (disabled || chargingRef.current || rollSubmittedRef.current) return
      chargeSourceRef.current = source
      startTimeRef.current = performance.now()
      chargeRef.current = 0.15
      highPowerRef.current = false
      chargingRef.current = true
      setHighPower(false)
      setIsCharging(true)
      if (hasMythicCharge) {
        lastHisokaBroadcastAtRef.current = performance.now()
        reportHisokaCharge(true, 0.15)
      }
    },
    [disabled, hasMythicCharge, reportHisokaCharge],
  )

  const cancelCharge = useCallback(() => {
    if (!chargingRef.current) return
    chargingRef.current = false
    chargeSourceRef.current = null
    highPowerRef.current = false
    setHighPower(false)
    setIsCharging(false)
    stopRaf()
    chargeRef.current = 0
    if (hasMythicCharge) {
      reportHisokaCharge(false, 0)
    }
  }, [stopRaf, hasMythicCharge, reportHisokaCharge])

  const finishCharge = useCallback(() => {
    if (!chargingRef.current) return
    chargingRef.current = false
    chargeSourceRef.current = null
    highPowerRef.current = false
    setHighPower(false)
    setIsCharging(false)
    stopRaf()
    const elapsed = performance.now() - startTimeRef.current
    const power = elapsed < 140 ? 0.34 : Math.max(0.25, Math.min(1, chargeRef.current))
    chargeRef.current = 0
    if (hasMythicCharge) {
      reportHisokaCharge(false, 0)
    }
    if (disabled || rollSubmittedRef.current) return
    rollSubmittedRef.current = true
    onRoll(power)
  }, [disabled, onRoll, stopRaf, hasMythicCharge, reportHisokaCharge])

  useEffect(() => {
    if (!disabled) {
      rollSubmittedRef.current = false
    }
  }, [disabled])

  useEffect(() => {
    if (spaceBlocked) {
      cancelCharge()
    }
  }, [spaceBlocked, cancelCharge])

  useEffect(() => {
    if (!isCharging) return
    syncChargeDom(chargeRef.current)
    const tick = () => {
      if (!chargingRef.current) return
      const now = performance.now()
      const elapsed = now - startTimeRef.current
      const next = Math.min(1, 0.15 + (elapsed / CHARGE_DURATION_MS) * 0.85)
      chargeRef.current = next
      syncChargeDom(next)
      if (hasMythicCharge && now - lastHisokaBroadcastAtRef.current >= 120) {
        lastHisokaBroadcastAtRef.current = now
        reportHisokaCharge(true, next)
      }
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
  }, [isCharging, finishCharge, stopRaf, syncChargeDom, hasMythicCharge, reportHisokaCharge])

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

  const mythicBarGradient = isHisokaDice
    ? 'from-fuchsia-600 via-pink-400 to-sky-400'
    : isKilluaDice
      ? 'from-indigo-600 via-sky-400 to-cyan-100'
      : isMagicMoonDice
        ? 'from-violet-600 via-purple-400 to-amber-300'
        : isCardDice
          ? 'from-red-700 via-amber-400 to-yellow-200'
          : ''

  return (
    <div className="relative flex flex-col items-end">
      <AnimatePresence>
        {isCharging && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.92 }}
            className={`pointer-events-none absolute right-0 bottom-full z-40 mb-2 w-52 rounded-2xl border-2 bg-slate-950/95 p-2 shadow-xl ${
              isHisokaDice
                ? 'border-pink-400/85 shadow-[0_0_24px_rgba(236,72,153,0.65)]'
                : isKilluaDice
                  ? 'border-sky-300/90 shadow-[0_0_26px_rgba(56,189,248,0.75)]'
                  : isMagicMoonDice
                    ? 'border-violet-400/85 shadow-[0_0_24px_rgba(167,139,250,0.65)]'
                    : isCardDice
                      ? 'border-amber-400/90 shadow-[0_0_24px_rgba(234,179,8,0.65)]'
                      : 'border-amber-300/70'
            }`}
          >
            <div className="mb-1 flex items-center justify-between text-[0.625rem] font-black tracking-wider uppercase">
              <span
                className={`flex items-center gap-1 ${
                  isHisokaDice
                    ? 'text-pink-300'
                    : isKilluaDice
                      ? 'text-sky-200'
                      : isMagicMoonDice
                        ? 'text-violet-200'
                        : 'text-amber-300'
                }`}
              >
                {isHisokaDice ? (
                  <>
                    <span className="text-pink-400">★</span>
                    <span ref={popupTitleRef}>NEN BUNGEE GUM</span>
                    <span className="text-sky-400">💧</span>
                  </>
                ) : isKilluaDice ? (
                  <>
                    <span className="text-sky-300">⚡</span>
                    <span ref={popupTitleRef}>KANMURU GODSPEED</span>
                    <span className="text-cyan-200">⚡</span>
                  </>
                ) : isMagicMoonDice ? (
                  <>
                    <span>🌙</span>
                    <span ref={popupTitleRef}>LUNAR MAGIC</span>
                    <span>✨</span>
                  </>
                ) : isCardDice ? (
                  <>
                    <span className="text-red-400">♥</span>
                    <span ref={popupTitleRef}>VIP ALL-IN</span>
                    <span className="text-amber-300">♠</span>
                  </>
                ) : (
                  <>
                    <Flame className="h-3.5 w-3.5 text-orange-400" />
                    <span ref={popupTitleRef}>POWER LEMPARAN</span>
                  </>
                )}
              </span>
              <span ref={popupPctRef} className="font-display text-xs text-white">
                15%
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800 ring-1 ring-white/15">
              <div
                ref={popupBarRef}
                className={`h-full w-full origin-left rounded-full will-change-transform ${
                  hasMythicCharge ? `bg-gradient-to-r ${mythicBarGradient}` : ''
                }`}
                style={{
                  transform: 'scaleX(0.15)',
                  ...(hasMythicCharge
                    ? undefined
                    : { backgroundImage: 'linear-gradient(to right, #34d399, #5eead4)' }),
                }}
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
          if (e.code === 'Space' || e.key === ' ') {
            e.preventDefault()
            return
          }
          if (disabled || rollSubmittedRef.current) return
          if (e.key === 'Enter') {
            e.preventDefault()
            rollSubmittedRef.current = true
            onRoll(0.45)
          }
        }}
        whileHover={disabled ? undefined : { scale: 1.03, y: -1 }}
        animate={
          isCharging
            ? {
                scale: 0.96,
                y: 2,
                x: hasMythicCharge || highPower ? [-2, 2, -2, 2, 0] : 0,
              }
            : { scale: 1, y: 0, x: 0 }
        }
        transition={
          (hasMythicCharge || highPower) && isCharging
            ? { x: { duration: 0.14, repeat: Infinity } }
            : { duration: 0.1 }
        }
        title={
          isHisokaDice
            ? 'Tahan klik / [Spasi] untuk menahan aura Nen Bungee Gum Hisoka!'
            : isKilluaDice
              ? 'Tahan klik / [Spasi] untuk mengisi listrik Kanmuru (Godspeed) Killua!'
              : isMagicMoonDice
                ? 'Tahan klik / [Spasi] untuk mengumpulkan energi Magic Moon!'
                : isCardDice
                  ? 'Tahan klik / [Spasi] untuk All-In VIP Royal Flush!'
                  : 'Klik atau tekan [Spasi] cepat untuk lempar standar, atau tahan untuk power lemparan lebih kencang!'
        }
        className={`game-btn-3d relative inline-flex w-full cursor-pointer touch-none flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-b-[5px] px-5 py-2.5 font-display font-bold tracking-wide uppercase select-none disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto sm:px-7 sm:py-3 short:w-auto short:px-4 short:py-1.5 ${
          isHisokaDice
            ? 'border-pink-400/90 border-b-[#500724] bg-gradient-to-b from-[#6b0f5e] via-[#be185d] to-[#701a4a] text-pink-50 shadow-[0_6px_0_#3b0724,0_0_24px_rgba(236,72,153,0.62)]'
            : isKilluaDice
              ? 'border-sky-300/95 border-b-[#082f49] bg-gradient-to-b from-[#0c4a6e] via-[#0284c7] to-[#1e1b4b] text-sky-50 shadow-[0_6px_0_#082f49,0_0_26px_rgba(56,189,248,0.72)]'
              : isMagicMoonDice
                ? 'border-amber-300/90 border-b-[#1e1b4b] bg-gradient-to-b from-[#3b0764] via-[#6d28d9] to-[#4c1d95] text-amber-100 shadow-[0_6px_0_#1e1b4b,0_0_24px_rgba(167,139,250,0.65)]'
                : isCardDice
                  ? 'border-amber-400/95 border-b-[#450a0a] bg-gradient-to-b from-[#1f2937] via-[#991b1b] to-[#450a0a] text-amber-200 shadow-[0_6px_0_#2b0606,0_0_24px_rgba(234,179,8,0.58)]'
                  : 'border-amber-700 bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-500 text-slate-950 shadow-[0_6px_0_#92400e,0_10px_20px_rgba(245,158,11,0.35)]'
        }`}
      >
        <span
          className={`pointer-events-none absolute inset-x-1 top-0.5 h-1/3 rounded-full ${
            isHisokaDice
              ? 'bg-pink-200/20'
              : isKilluaDice
                ? 'bg-cyan-200/25'
                : isMagicMoonDice
                  ? 'bg-violet-200/25'
                  : isCardDice
                    ? 'bg-amber-200/20'
                    : 'bg-white/30'
          }`}
        />
        {isCharging && (
          <span
            ref={buttonFillRef}
            className={`pointer-events-none absolute inset-0 origin-left bg-gradient-to-r will-change-transform ${
              isHisokaDice
                ? 'from-fuchsia-500/45 via-pink-400/50 to-sky-400/45'
                : isKilluaDice
                  ? 'from-indigo-500/45 via-sky-400/55 to-cyan-100/50'
                  : isMagicMoonDice
                    ? 'from-violet-500/45 via-purple-400/50 to-amber-300/45'
                    : isCardDice
                      ? 'from-red-600/45 via-amber-400/50 to-yellow-200/45'
                      : 'from-orange-500/35 to-rose-500/45'
            }`}
            style={{ transform: 'scaleX(0.15)' }}
          />
        )}
        <span className="relative z-10 flex items-center gap-2 text-base sm:text-lg short:text-sm">
          {isHisokaDice ? (
            <>
              <span className="text-pink-300 drop-shadow-[0_0_6px_rgba(244,114,182,0.9)]">★</span>
              <span ref={buttonLabelRef}>{isCharging ? 'CHARGE NEN 15%' : label}</span>
              <span className="text-sky-300 drop-shadow-[0_0_6px_rgba(56,189,248,0.9)]">💧</span>
            </>
          ) : isKilluaDice ? (
            <>
              <span className="text-cyan-200 drop-shadow-[0_0_8px_rgba(56,189,248,1)]">⚡</span>
              <span ref={buttonLabelRef}>{isCharging ? 'GODSPEED 15%' : label}</span>
              <span className="text-sky-300 drop-shadow-[0_0_8px_rgba(125,211,252,1)]">⚡</span>
            </>
          ) : isMagicMoonDice ? (
            <>
              <span className="drop-shadow-[0_0_6px_rgba(253,224,71,0.9)]">🌙</span>
              <span ref={buttonLabelRef}>{isCharging ? 'LUNAR 15%' : label}</span>
              <span className="drop-shadow-[0_0_6px_rgba(196,181,253,0.9)]">✨</span>
            </>
          ) : isCardDice ? (
            <>
              <span className="text-red-400 drop-shadow-[0_0_6px_rgba(248,113,113,0.9)]">♥</span>
              <span ref={buttonLabelRef}>{isCharging ? 'ALL-IN 15%' : label}</span>
              <span className="text-amber-300 drop-shadow-[0_0_6px_rgba(250,204,21,0.9)]">♠</span>
            </>
          ) : (
            <>
              <Dices className="h-5 w-5 sm:h-6 sm:w-6 short:h-4 short:w-4" />
              <span ref={buttonLabelRef}>{isCharging ? 'TAHAN 15%' : label}</span>
            </>
          )}
        </span>
        {!disabled && (
          <span
            className={`relative z-10 mt-0.5 text-[9px] font-extrabold tracking-widest short:hidden ${
              isHisokaDice
                ? 'text-pink-200/90'
                : isKilluaDice
                  ? 'text-cyan-200/95'
                  : isMagicMoonDice
                    ? 'text-amber-200/90'
                    : isCardDice
                      ? 'text-amber-200/90'
                      : 'text-amber-950/75'
            } ${isCharging ? 'opacity-0' : 'opacity-100'}`}
          >
            {isHisokaDice ? (
              <>
                <span className="desk:hidden">TAHAN UNTUK CHARGE BUNGEE GUM</span>
                <span className="hidden desk:inline">TAHAN KLIK / [SPASI] UNTUK CHARGE NEN</span>
              </>
            ) : isKilluaDice ? (
              <>
                <span className="desk:hidden">TAHAN UNTUK CHARGE KANMURU</span>
                <span className="hidden desk:inline">TAHAN KLIK / [SPASI] UNTUK GODSPEED</span>
              </>
            ) : isMagicMoonDice ? (
              <>
                <span className="desk:hidden">TAHAN UNTUK CHARGE MAGIC MOON</span>
                <span className="hidden desk:inline">TAHAN KLIK / [SPASI] UNTUK CHARGE BULAN</span>
              </>
            ) : isCardDice ? (
              <>
                <span className="desk:hidden">TAHAN UNTUK ALL-IN CASINO</span>
                <span className="hidden desk:inline">TAHAN KLIK / [SPASI] UNTUK ALL-IN VIP</span>
              </>
            ) : disableSpaceShortcut ? (
              <span>KLIK &amp; TAHAN MANUAL UNTUK LEMPAR LAGI</span>
            ) : (
              <>
                <span className="desk:hidden">TEKAN &amp; TAHAN UNTUK POWER</span>
                <span className="hidden desk:inline">TAHAN KLIK / [SPASI] UNTUK POWER</span>
              </>
            )}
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [confirmPause, setConfirmPause] = useState(false)
  const turnNumber = useGameStore((s) => s.game.turnNumber)
  const players = useGameStore((s) => s.game.players)
  const playerCount = players.length
  const rentPhasePace = useGameStore((s) => s.game?.config?.rentPhasePace ?? 'medium')
  const storeRentPhase = useGameStore((s) => s.game.rentPhase)
  const freeParkingJackpot = useGameStore((s) => s.game?.config?.freeParkingJackpot ?? true)
  const freeParkingPot = useGameStore((s) => s.game.freeParkingPot)
  const playMode = useGameStore((s) => s.playMode)
  const onlineRoomId = useGameStore((s) => s.onlineRoomId)
  const onlineSpectatorCount = useGameStore((s) => s.onlineSpectatorCount)
  const animationSpeed = useGameStore((s) => s.animationSpeed)
  const setAnimationSpeed = useGameStore((s) => s.setAnimationSpeed)
  const cameraMode = useGameStore((s) => s.cameraMode)
  const setCameraMode = useGameStore((s) => s.setCameraMode)
  const triggerCameraReset = useGameStore((s) => s.triggerCameraReset)
  const soundMuted = useGameStore((s) => s.soundMuted)
  const bgmMuted = useGameStore((s) => s.bgmMuted)
  const toggleSound = useGameStore((s) => s.toggleSound)
  const toggleBgm = useGameStore((s) => s.toggleBgm)
  const allAudioMuted = soundMuted && bgmMuted
  const toggleAllAudio = () => {
    const nextMuted = !allAudioMuted
    if (soundMuted !== nextMuted) toggleSound()
    if (bgmMuted !== nextMuted) toggleBgm()
  }
  const setSettingsModalOpen = useGameStore((s) => s.setSettingsModalOpen)
  const setManualBookOpen = useGameStore((s) => s.setManualBookOpen)
  const tileSearchOpen = useGameStore((s) => s.tileSearchOpen)
  const setTileSearchOpen = useGameStore((s) => s.setTileSearchOpen)
  const tileSearchActive = useGameStore(
    (s) => s.tileSearchQuery.trim().length > 0 || s.tileSearchFilter === 'mortgaged',
  )
  const openHandoffQrModal = useGameStore((s) => s.openHandoffQrModal)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const pauseAndSaveOnlineGame = useGameStore((s) => s.pauseAndSaveOnlineGame)
  const onlineSessionId = useGameStore((s) => s.onlineSessionId)
  const onlineHostSessionId = useGameStore((s) => s.onlineHostSessionId)
  const isOnlineHost = Boolean(
    playMode === 'online' && onlineSessionId && onlineHostSessionId === onlineSessionId,
  )
  const {
    supported: fsSupported,
    isFullscreen,
    isMobileLandscape,
    toggleFullscreen,
  } = useFullscreenControl()

  useEffect(() => {
    if (!confirmPause) return
    const timer = setTimeout(() => setConfirmPause(false), 4000)
    return () => clearTimeout(timer)
  }, [confirmPause])

  const boardRound = getBoardRoundFromPlayers(players)
  const rentPhase = storeRentPhase ?? getRentPhaseFromRound(boardRound, rentPhasePace)
  const rentPhaseMultiplier = getRentPhaseMultiplier(rentPhase)
  const rentMultiplierLabel = formatRentMultiplier(rentPhaseMultiplier)
  const nextPhaseAtRound = getRentPhaseStartRound(rentPhase + 1, rentPhasePace)
  const roundsUntilNextPhase = Math.max(1, nextPhaseAtRound - boardRound)
  const isEscalatedPhase = rentPhase >= 2

  const handleCopyCode = () => {
    if (!onlineRoomId) return
    void navigator.clipboard?.writeText(onlineRoomId)
    setCopiedRoom(true)
    setTimeout(() => setCopiedRoom(false), 1600)
  }

  return (
    <>
      {/* Mobile & Short-Landscape Compact Top Strip */}
      <div className="pointer-events-none fixed top-2 right-2 z-30 flex flex-col items-end gap-1.5 hud-short-top hud-short-right desk:hidden">
        <div className="pointer-events-auto flex items-center gap-1">
          {playMode === 'online' && onlineRoomId && (
            <GamePillButton
              tone="emerald"
              title="Salin kode room"
              onClick={handleCopyCode}
              className="px-2 py-1 text-[0.6875rem]"
            >
              <Wifi className="h-3 w-3 text-emerald-300" />
              <span className="font-mono">{onlineRoomId}</span>
              {copiedRoom && <Check className="h-3 w-3 text-emerald-200" />}
            </GamePillButton>
          )}

          {playMode === 'online' && onlineSpectatorCount > 0 && (
            <GamePanel className="flex items-center gap-1 rounded-xl border-sky-400/50 bg-sky-950/85 px-2 py-1 text-[0.6875rem] font-extrabold text-sky-200">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" />
              <Eye className="h-3 w-3 text-sky-300" />
              <span title={`${onlineSpectatorCount} penonton sedang menyaksikan permainan`}>
                {onlineSpectatorCount}
              </span>
            </GamePanel>
          )}

          <GamePanel className="flex items-center gap-1 rounded-xl px-2 py-1 text-[0.6875rem] font-extrabold text-amber-300">
            <span
              title={`Putaran START ke-#${boardRound} (dihitung dari pemain aktif paling tertinggal • Giliran #${turnNumber})`}
            >
              #{boardRound}
            </span>
          </GamePanel>

          <GamePanel
            className={`flex items-center gap-1 rounded-xl px-2 py-1 text-[0.6875rem] font-extrabold ${
              rentPhase >= 3
                ? 'border-rose-400/50 bg-rose-950/85 text-rose-200'
                : isEscalatedPhase
                  ? 'border-amber-400/55 bg-amber-950/85 text-amber-200'
                  : 'text-sky-200'
            }`}
          >
            <Flame className={`h-3 w-3 ${isEscalatedPhase ? 'text-amber-300' : 'text-sky-300'}`} />
            <span
              title={`Fase ${rentPhase} • Sewa ${rentMultiplierLabel} • Fase ${rentPhase + 1} di Putaran START #${nextPhaseAtRound}`}
            >
              F{rentPhase}
            </span>
            <span className="rounded bg-black/35 px-1 text-amber-300">{rentMultiplierLabel}</span>
            <span className="text-[0.625rem] opacity-85">{roundsUntilNextPhase}p</span>
          </GamePanel>

          {freeParkingJackpot && (
            <GamePanel className="flex items-center gap-1 rounded-xl px-2 py-1 text-[0.6875rem] font-extrabold text-emerald-300">
              <span>🅿️</span>
              <span>${freeParkingPot.toLocaleString()}</span>
            </GamePanel>
          )}

          <GamePillButton
            tone={tileSearchActive ? 'amber' : 'slate'}
            active={tileSearchOpen || tileSearchActive}
            title="Cari Petak di Peta"
            onClick={() => {
              setMobileMenuOpen(false)
              setTileSearchOpen(!tileSearchOpen)
            }}
            className="px-2 py-1"
          >
            <Search className="h-3.5 w-3.5" />
          </GamePillButton>

          {fsSupported && (
            <GamePillButton
              tone={!isFullscreen && isMobileLandscape ? 'amber' : 'slate'}
              active={isFullscreen}
              title={isFullscreen ? 'Keluar layar penuh' : 'Masuk layar penuh'}
              onClick={() => void toggleFullscreen()}
              className="px-2 py-1"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </GamePillButton>
          )}

          <GamePillButton
            tone="slate"
            active={mobileMenuOpen}
            title="Menu Kamera, Audio & Aksi"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="px-2 py-1"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </GamePillButton>
        </div>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.95 }}
              className="pointer-events-auto w-60 short:max-h-[72dvh] short:w-64 short:overflow-y-auto"
            >
              <GamePanel className="space-y-2 border-2 border-white/25 p-3 text-xs text-white shadow-2xl">
                <div>
                  <div className="mb-1 text-[10px] font-extrabold text-sky-300 uppercase">
                    Mode Kamera
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {CAMERA_MODE_BUTTONS.map(({ mode, label, icon: Icon, activeClass }) => {
                      const isActive = cameraMode === mode
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setCameraMode(mode)}
                          className={`flex cursor-pointer items-center gap-1.5 rounded-xl px-2 py-1.5 text-[11px] font-bold transition ${
                            isActive
                              ? activeClass
                              : 'bg-slate-900/80 text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{label.replace('Kamera ', '')}</span>
                        </button>
                      )
                    })}
                  </div>
                  {cameraMode === 'free' && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerCameraReset()
                        setMobileMenuOpen(false)
                      }}
                      className="mt-1 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-slate-900 px-2 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-slate-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reset Sudut Kamera</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <GamePillButton
                    tone="amber"
                    active={animationSpeed === 2}
                    onClick={() => setAnimationSpeed(animationSpeed === 1 ? 2 : 1)}
                    className="justify-center py-1.5"
                  >
                    <FastForward className="h-3.5 w-3.5" />
                    <span>{animationSpeed}x Speed</span>
                  </GamePillButton>

                  <GamePillButton
                    tone={allAudioMuted ? 'rose' : 'slate'}
                    active={allAudioMuted}
                    onClick={toggleAllAudio}
                    className="justify-center py-1.5"
                  >
                    {allAudioMuted ? (
                      <VolumeX className="h-3.5 w-3.5" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}
                    <span>{allAudioMuted ? 'Muted' : 'Suara'}</span>
                  </GamePillButton>
                </div>

                <div className="space-y-1.5 border-t border-white/10 pt-2">
                  <GamePillButton
                    tone="sky"
                    onClick={() => {
                      setMobileMenuOpen(false)
                      setManualBookOpen(true)
                    }}
                    className="w-full justify-center py-1.5"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Buku Panduan Lengkap</span>
                  </GamePillButton>

                  <GamePillButton
                    tone="slate"
                    onClick={() => {
                      setMobileMenuOpen(false)
                      setSettingsModalOpen(true)
                    }}
                    className="w-full justify-center py-1.5"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    <span>Pengaturan &amp; Keluar</span>
                  </GamePillButton>

                  {playMode === 'online' && Boolean(localPlayerId) && (
                    <GamePillButton
                      tone="sky"
                      onClick={() => {
                        setMobileMenuOpen(false)
                        openHandoffQrModal()
                      }}
                      className="w-full justify-center py-1.5"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      <span>Pindah Perangkat (QR)</span>
                    </GamePillButton>
                  )}

                  {isOnlineHost && (
                    <GamePillButton
                      tone={confirmPause ? 'rose' : 'amber'}
                      active={confirmPause}
                      onClick={() => {
                        if (!confirmPause) {
                          setConfirmPause(true)
                          return
                        }
                        setConfirmPause(false)
                        setMobileMenuOpen(false)
                        pauseAndSaveOnlineGame()
                      }}
                      className="w-full justify-center py-1.5"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{confirmPause ? 'Klik Lagi: JEDA & SIMPAN!' : 'Simpan & Jeda Sesi'}</span>
                    </GamePillButton>
                  )}
                </div>
              </GamePanel>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Desktop Compact Top Controls */}
      <div
        className={`pointer-events-none fixed top-4 right-4 z-20 hidden flex-wrap items-center justify-end gap-2 desk:flex ${
          playerCount > 4 ? 'desk:max-w-[calc(100vw-432px)]' : 'desk:max-w-[calc(100vw-320px)]'
        }`}
      >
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

        {playMode === 'online' && onlineSpectatorCount > 0 && (
          <GamePanel className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border-sky-400/50 bg-sky-950/85 px-3 py-1.5 text-xs font-extrabold text-sky-200">
            <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]" />
            <Eye className="h-3.5 w-3.5 text-sky-300" />
            <span title={`${onlineSpectatorCount} penonton sedang menyaksikan permainan`}>
              {onlineSpectatorCount} Menonton
            </span>
          </GamePanel>
        )}

        <GamePanel className="pointer-events-auto flex items-center gap-1.5 rounded-2xl px-3 py-1.5 text-xs font-extrabold text-amber-300">
          <span
            title={`Semua pemain aktif minimal berada di putaran START ke-#${boardRound} (Total giliran: #${turnNumber})`}
          >
            PUTARAN
          </span>
          <GameBadge tone="gold" className="rounded-lg px-1.5 py-0.5 text-xs">
            #{boardRound}
          </GameBadge>
        </GamePanel>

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
          tone={tileSearchActive ? 'amber' : 'sky'}
          active={tileSearchOpen || tileSearchActive}
          title="Cari petak di semua peta (Ctrl+K)"
          onClick={() => setTileSearchOpen(!tileSearchOpen)}
          className="px-2.5"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">CARI PETAK</span>
        </GamePillButton>

        <GamePillButton
          tone="sky"
          title="Buku Panduan & Aturan Lengkap Monopoly"
          onClick={() => setManualBookOpen(true)}
          className="px-2.5"
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">PANDUAN</span>
        </GamePillButton>

        {playMode === 'online' && Boolean(localPlayerId) && (
          <GamePillButton
            tone="sky"
            title="Scan QR untuk pindah bermain di HP lalu lanjut lagi di Desktop"
            onClick={openHandoffQrModal}
            className="px-2.5"
          >
            <QrCode className="h-3.5 w-3.5" />
            <span>PINDAH HP</span>
          </GamePillButton>
        )}

        {isOnlineHost && (
          <GamePillButton
            tone={confirmPause ? 'rose' : 'amber'}
            active={confirmPause}
            title={
              confirmPause
                ? 'Klik sekali lagi untuk menjeda & menyimpan sesi permainan'
                : 'Simpan progres ke server dan jeda sesi untuk dilanjutkan lain hari'
            }
            onClick={() => {
              if (!confirmPause) {
                setConfirmPause(true)
                return
              }
              setConfirmPause(false)
              pauseAndSaveOnlineGame()
            }}
            className="px-2.5"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{confirmPause ? 'KONFIRMASI JEDA?' : 'SIMPAN & JEDA'}</span>
          </GamePillButton>
        )}

        {fsSupported && (
          <GamePillButton
            tone="slate"
            active={isFullscreen}
            title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
            onClick={() => void toggleFullscreen()}
            className="px-2.5"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </GamePillButton>
        )}

        <GamePillButton
          tone="slate"
          title="Pengaturan Grafis, Kamera, Audio & Keluar Room"
          onClick={() => setSettingsModalOpen(true)}
          className="px-2.5"
        >
          <Settings className="h-3.5 w-3.5" />
        </GamePillButton>
      </div>
    </>
  )
}

function AfkCountdownPill({
  deadlineAt,
  afkPlayerName,
  hidden,
}: {
  deadlineAt: number | null
  afkPlayerName: string | null
  hidden: boolean
}) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (hidden || deadlineAt === null) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [deadlineAt, hidden])

  if (hidden) return null

  if (afkPlayerName) {
    return (
      <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border border-amber-300/60 bg-amber-950/90 px-2.5 py-1 text-[11px] font-extrabold text-amber-200 shadow-lg backdrop-blur-sm">
        <Bot className="h-3.5 w-3.5 animate-pulse text-amber-300" />
        <span>AFK: {afkPlayerName} jalan otomatis (tanpa beli)</span>
      </div>
    )
  }

  if (deadlineAt === null) return null
  const secs = Math.max(0, Math.ceil((deadlineAt - now) / 1000))
  // Hide countdown while user is actively thinking/moving; only show after >=10s of genuine inactivity
  if (secs > 20) return null
  const urgent = secs <= 10

  return (
    <div
      className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-extrabold shadow-md backdrop-blur-sm transition-colors ${
        urgent
          ? 'animate-pulse border-rose-400/80 bg-rose-950/90 text-rose-200'
          : 'border-white/20 bg-slate-950/85 text-sky-200'
      }`}
      title="Tidak ada aktivitas — jika terus diam hingga 30 detik, giliran berjalan otomatis"
    >
      <Clock className={`h-3.5 w-3.5 ${urgent ? 'text-rose-300' : 'text-amber-300'}`} />
      <span>{urgent ? `AFK • Auto-jalan ${secs}d` : `AFK • Batas aksi ${secs}d`}</span>
    </div>
  )
}

export function ActionDeck() {
  const [logExpanded, setLogExpanded] = useState(false)
  const game = useGameStore((s) => s.game)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const onlinePendingAction = useGameStore((s) => s.onlinePendingAction)
  const isBusy = isAnimating || onlinePendingAction
  const afkDeadlineAt = useGameStore((s) => s.afkDeadlineAt)
  const afkTurnPlayerId = useGameStore((s) => s.afkTurnPlayerId)
  const dispatchAction = useGameStore((s) => s.dispatchAction)
  const setTradeModalOpen = useGameStore((s) => s.setTradeModalOpen)
  const setDuelComposerOpen = useGameStore((s) => s.setDuelComposerOpen)
  const reportOnlineActivity = useGameStore((s) => s.reportOnlineActivity)

  // Reset AFK inactivity timer whenever the pending online human interacts (mouse/touch/keyboard/scroll)
  useEffect(() => {
    if (playMode !== 'online' || !localPlayerId) return
    const pingIfPending = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      const st = useGameStore.getState()
      if (st.playMode !== 'online' || st.screen !== 'playing' || st.onlinePausedByHost) return
      const pendingActor = getPendingHumanActorId(st.game)
      if (pendingActor && pendingActor === st.localPlayerId) {
        st.reportOnlineActivity()
      }
    }
    const events: (keyof WindowEventMap)[] = [
      'mousemove',
      'pointerdown',
      'keydown',
      'wheel',
      'touchstart',
      'touchmove',
    ]
    for (const ev of events) {
      window.addEventListener(ev, pingIfPending, { passive: true })
    }
    document.addEventListener('visibilitychange', pingIfPending)
    return () => {
      for (const ev of events) {
        window.removeEventListener(ev, pingIfPending)
      }
      document.removeEventListener('visibilitychange', pingIfPending)
    }
  }, [playMode, localPlayerId, reportOnlineActivity])

  const currentPlayer = game.players[game.currentPlayerIndex]
  const isHumanTurn = isPlayerControlledLocally(playMode, localPlayerId, currentPlayer)
  const currentTile = currentPlayer ? getTileById(currentPlayer.position, game.config) : null
  const recentChronological = [...game.logs.slice(0, logExpanded ? 8 : 4)].reverse()
  // Auto-end turn in local mode right after being sent to jail so gameplay flows smoothly
  useEffect(() => {
    if (
      playMode !== 'local' ||
      isBusy ||
      !isHumanTurn ||
      game.phase !== 'awaiting_end_turn' ||
      !currentPlayer?.inJail ||
      currentPlayer.bankrupt
    ) {
      return
    }
    const timer = window.setTimeout(() => {
      void dispatchAction({ type: 'END_TURN', playerId: currentPlayer.id })
    }, 900)
    return () => window.clearTimeout(timer)
  }, [
    playMode,
    isBusy,
    isHumanTurn,
    game.phase,
    currentPlayer?.id,
    currentPlayer?.inJail,
    currentPlayer?.bankrupt,
    dispatchAction,
  ])

  const endTurnSpaceBlocked = useSpacebarBlocked(
    isBusy || !isHumanTurn || game.phase !== 'awaiting_end_turn' || !currentPlayer,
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

  const orderRollPanel =
    game.phase === 'determining_order' && game.orderRoll ? (
      <GamePanel className="pointer-events-auto w-full rounded-2xl border-amber-300/50 p-2.5 shadow-xl short:max-w-xs short:self-end short:p-2 sm:p-3 desk:w-72">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="font-display text-xs font-extrabold tracking-wide text-amber-300 uppercase">
            Adu Dadu Urutan
          </span>
          <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
            Ronde #{game.orderRoll.round}
          </span>
        </div>
        <div className="max-h-28 space-y-1 overflow-y-auto short:max-h-20 desk:max-h-none">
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
    ) : null

  const activeTurnPanel = (
    <GamePanel
      className={`pointer-events-auto flex items-center gap-2 rounded-2xl px-2.5 py-1.5 sm:gap-3 sm:px-3.5 sm:py-2 ${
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
          className={`rounded-xl border px-2 py-0.5 font-display text-sm font-black tracking-tight shadow-inner sm:px-2.5 sm:py-1 sm:text-lg ${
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
      <div className="min-w-0 text-right">
        <div className="truncate text-[0.625rem] font-extrabold tracking-wider text-sky-300 uppercase">
          {currentPlayer?.name}
        </div>
        <div className="truncate font-display text-[0.6875rem] font-bold text-white sm:text-xs">
          {game.phase === 'determining_order' ? (
            <span className="text-amber-300">Undi Giliran</span>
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
            <div className="hidden text-[0.625rem] font-bold text-sky-300 sm:block short:hidden">
              Putaran 1 Aman: Bebas beli, pajak &amp; efek
            </div>
          )}
      </div>
    </GamePanel>
  )

  const bailCost = currentPlayer
    ? getEffectiveJailBailCost(game.config ?? DEFAULT_GAME_CONFIG, currentPlayer)
    : (game.config?.jailBailCost ?? DEFAULT_GAME_CONFIG.jailBailCost)

  const activeSkillDef = currentPlayer ? getActiveSkill(currentPlayer.activeSkill) : null
  const afkPlayerObj = afkTurnPlayerId
    ? game.players.find((p) => p.id === afkTurnPlayerId) ?? null
    : null
  const pendingHumanId = getPendingHumanActorId(game)
  const isBrinkOfBankruptcy = Boolean(
    pendingHumanId && isActorOnBrinkOfBankruptcy(game, pendingHumanId),
  )
  const activeSkillCooldown = currentPlayer?.activeSkillCooldown ?? 0
  const activeSkillNeedsFirstLap = Boolean(currentPlayer && currentPlayer.laps < 1)
  const hasPickpocketTarget = Boolean(
    currentPlayer &&
      getPickpocketTargets(game.players, currentPlayer.id, Boolean(game.config?.teamMode)).length > 0,
  )
  const canUseActiveSkill = Boolean(
    activeSkillDef &&
      !activeSkillNeedsFirstLap &&
      activeSkillCooldown === 0 &&
      currentPlayer &&
      (activeSkillDef.id === 'precision_roll'
        ? !currentPlayer.inJail &&
          currentPlayer.queuedRollParity == null &&
          currentPlayer.queuedRollTotal == null
        : activeSkillDef.id === 'packet_split'
          ? !currentPlayer.inJail && !currentPlayer.packetSplitActive
          : activeSkillDef.id === 'skill_spoof'
            ? game.players.some(
                (p) =>
                  !p.bankrupt &&
                  p.id !== currentPlayer.id &&
                  Boolean(p.activeSkill) &&
                  p.activeSkill !== 'skill_spoof',
              )
            : activeSkillDef.id === 'pickpocket'
          ? hasPickpocketTarget
          : activeSkillDef.id === 'freeze_rent'
            ? Object.entries(game.owners).some(([tid, o]) => {
                const owner = game.players.find((p) => p.id === o)
                return Boolean(
                  owner &&
                    !owner.bankrupt &&
                    o !== currentPlayer.id &&
                    !isTeammate(game, currentPlayer.id, o) &&
                    getTileById(Number(tid), game.config).group,
                )
              })
            : activeSkillDef.id === 'quick_upgrade'
              ? Object.entries(game.owners).some(
                  ([tidStr, o]) =>
                    (o === currentPlayer.id || isTeammate(game, currentPlayer.id, o)) &&
                    canFreeUpgradeTile(game, currentPlayer.id, Number(tidStr), true),
                )
              : activeSkillDef.id === 'body_swap'
                ? !currentPlayer.inJail &&
                  game.players.some(
                    (p) =>
                      !p.bankrupt &&
                      !p.inJail &&
                      p.id !== currentPlayer.id &&
                      !isTeammate(game, currentPlayer.id, p.id),
                  )
                : activeSkillDef.id === 'rent_hijack'
                  ? Object.entries(game.owners).some(([tidStr, o]) => {
                      const owner = game.players.find((p) => p.id === o)
                      return Boolean(
                        owner &&
                          !owner.bankrupt &&
                          o !== currentPlayer.id &&
                          !isTeammate(game, currentPlayer.id, o) &&
                          !game.mortgaged[Number(tidStr)],
                      )
                    })
                  : activeSkillDef.id === 'curse_roll'
                    ? game.players.some(
                        (p) =>
                          !p.bankrupt &&
                          p.id !== currentPlayer.id &&
                          !isTeammate(game, currentPlayer.id, p.id) &&
                          !p.cursedLowRoll,
                      )
                    : true),
  )

  const actionControls =
    game.phase === 'game_over' || game.phase === 'choosing_skills' ? null : !isHumanTurn ? (
      <GamePanel className="flex items-center justify-center gap-2 rounded-2xl border-sky-400/50 px-4 py-2.5 font-display text-xs font-bold text-sky-200 sm:px-5 sm:py-3 sm:text-sm">
        {currentPlayer?.isBot ? (
          <Bot className="h-4 w-4 shrink-0 animate-bounce text-sky-400 sm:h-5 sm:w-5" />
        ) : (
          <User className="h-4 w-4 shrink-0 animate-pulse text-emerald-300 sm:h-5 sm:w-5" />
        )}
        <span className="truncate">
          {currentPlayer?.isBot
            ? `${currentPlayer.name} sedang bermain...`
            : game.phase === 'awaiting_debt_settlement' && game.pendingDebt
              ? `${currentPlayer?.name ?? 'Pemain'} melunasi $${game.pendingDebt.amount.toLocaleString()}...`
              : `Menunggu ${currentPlayer?.name ?? 'pemain'}...`}
        </span>
      </GamePanel>
    ) : game.phase === 'determining_order' ? (
      <ChargeRollButton
        disabled={isBusy}
        mythicTheme={
          currentPlayer?.diceSkin === 'hisoka' ||
          currentPlayer?.diceSkin === 'killua' ||
          currentPlayer?.diceSkin === 'magic_moon' ||
          currentPlayer?.diceSkin === 'card'
            ? currentPlayer.diceSkin
            : null
        }
        label={
          isBusy
            ? 'MENGOCOK...'
            : currentPlayer?.diceSkin === 'hisoka'
              ? 'BUNGEE UNDI!'
              : currentPlayer?.diceSkin === 'killua'
                ? 'GODSPEED UNDI!'
                : currentPlayer?.diceSkin === 'magic_moon'
                  ? 'LUNAR UNDI!'
                  : currentPlayer?.diceSkin === 'card'
                    ? 'ROYAL UNDI!'
                    : 'UNDI GILIRAN!'
        }
        onRoll={(rollPower) =>
          void dispatchAction({ type: 'ROLL_DICE', playerId: currentPlayer.id }, { rollPower })
        }
      />
    ) : game.phase === 'awaiting_roll' ? (
      <div className="flex w-full flex-wrap items-end justify-end gap-1.5 sm:w-auto sm:gap-2">
        {!currentPlayer.inJail && (
          <GameButton
            size="md"
            variant="slate"
            disabled={isBusy}
            onClick={() => setTradeModalOpen(true)}
            className="min-h-11 short:min-h-8 short:px-3 short:py-1.5 short:text-xs sm:px-5 sm:py-3 sm:text-base"
          >
            <ArrowLeftRight className="h-4 w-4 text-sky-300 sm:h-5 sm:w-5" />
            TRADE
          </GameButton>
        )}
        {currentPlayer.inJail && currentPlayer.jailCards > 0 && (
          <GameButton
            size="md"
            variant="green"
            disabled={isBusy}
            onClick={() => dispatchAction({ type: 'USE_JAIL_CARD', playerId: currentPlayer.id })}
            className="min-h-11 short:min-h-8 short:px-3 short:py-1.5 short:text-xs sm:px-5 sm:py-3 sm:text-base"
          >
            <KeyRound className="h-4 w-4 sm:h-5 sm:w-5" />
            KARTU BEBAS
          </GameButton>
        )}
        {currentPlayer.inJail && (
          <GameButton
            size="md"
            variant="blue"
            disabled={isBusy || currentPlayer.cash < bailCost}
            onClick={() => dispatchAction({ type: 'PAY_JAIL_BAIL', playerId: currentPlayer.id })}
            className="min-h-11 short:min-h-8 short:px-3 short:py-1.5 short:text-xs sm:px-5 sm:py-3 sm:text-base"
          >
            <LockOpen className="h-4 w-4 sm:h-5 sm:w-5" />
            DENDA ${bailCost}
          </GameButton>
        )}
        {currentPlayer.inJail && Boolean(game.config.codingEnabled) && !game.jailHackTriedThisTurn && (
          <GameButton
            size="md"
            variant="gold"
            disabled={isBusy}
            title="Selesaikan 1 tantangan ngoding dalam 20 detik untuk bebas gratis dari Penjara!"
            onClick={() => dispatchAction({ type: 'START_JAIL_HACK', playerId: currentPlayer.id })}
            className="min-h-11 short:min-h-8 short:px-3 short:py-1.5 short:text-xs sm:px-5 sm:py-3 sm:text-base"
          >
            <Terminal className="h-4 w-4 sm:h-5 sm:w-5" />
            HACK PENJARA
          </GameButton>
        )}
        {activeSkillDef && (
          <GameButton
            size="md"
            variant={canUseActiveSkill ? 'gold' : 'slate'}
            disabled={isBusy || !canUseActiveSkill}
            title={
              activeSkillNeedsFirstLap
                ? `${activeSkillDef.name} — Terbuka setelah melewati petak MULAI (1 putaran papan)`
                : activeSkillCooldown > 0
                  ? `${activeSkillDef.name} (Cooldown ${activeSkillCooldown} giliran)`
                  : activeSkillDef.id === 'pickpocket' && !hasPickpocketTarget
                    ? `${activeSkillDef.name} — Tidak ada lawan berkas dalam jarak ±4 petak`
                    : activeSkillDef.description
            }
            onClick={() =>
              void dispatchAction({ type: 'ACTIVATE_ACTIVE_SKILL', playerId: currentPlayer.id })
            }
            className="min-h-11 short:min-h-8 short:px-3 short:py-1.5 short:text-xs sm:px-4 sm:py-3 sm:text-sm"
          >
            <Zap className="h-4 w-4 sm:h-5 sm:w-5" />
            <span>
              {activeSkillDef.emoji} {activeSkillDef.name}
              {activeSkillNeedsFirstLap
                ? ' (Lewat MULAI)'
                : activeSkillCooldown > 0
                  ? ` (${activeSkillCooldown}t)`
                  : ''}
            </span>
          </GameButton>
        )}
        {(currentPlayer.queuedRollParity != null || currentPlayer.queuedRollTotal != null) && (
          <GameBadge tone="sky" className="px-2.5 py-1 text-xs">
            🎯{' '}
            {currentPlayer.queuedRollParity
              ? `Dadu: ${currentPlayer.queuedRollParity === 'odd' ? 'Ganjil' : 'Genap'}`
              : `Dadu Presisi: ${currentPlayer.queuedRollTotal}`}
          </GameBadge>
        )}
        {currentPlayer.scapegoatBillActive && (
          <GameBadge tone="amber" className="px-2.5 py-1 text-xs">
            💸 Lempar Tagihan 50% Aktif
          </GameBadge>
        )}
        {currentPlayer.cursedLowRoll && (
          <GameBadge tone="rose" className="px-2.5 py-1 text-xs">
            🎲 Dadu Terkutuk (2–5)
          </GameBadge>
        )}
        {currentPlayer.rentImmunity && (
          <GameBadge tone="emerald" className="px-2.5 py-1 text-xs">
            🕊️ Kebal Sewa
          </GameBadge>
        )}
        <div className="min-w-[10rem] flex-1 short:min-w-0 short:flex-initial sm:flex-initial">
          <ChargeRollButton
            key={`roll-${game.turnNumber}-${game.doublesCount}`}
            disabled={isBusy}
            mythicTheme={
              currentPlayer?.diceSkin === 'hisoka' ||
              currentPlayer?.diceSkin === 'killua' ||
              currentPlayer?.diceSkin === 'magic_moon' ||
              currentPlayer?.diceSkin === 'card'
                ? currentPlayer.diceSkin
                : null
            }
            label={
              isBusy
                ? 'MENGOCOK...'
                : currentPlayer.inJail
                  ? `COBA KEMBAR (${currentPlayer.jailTurns + 1}/3)`
                  : game.doublesCount > 0
                    ? 'KEMBAR! LEMPAR LAGI'
                    : currentPlayer?.diceSkin === 'hisoka'
                      ? 'BUNGEE GUM!'
                      : currentPlayer?.diceSkin === 'killua'
                        ? 'KANMURU!'
                        : currentPlayer?.diceSkin === 'magic_moon'
                          ? 'MAGIC MOON!'
                          : currentPlayer?.diceSkin === 'card'
                            ? 'ROYAL FLUSH!'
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
      </div>
    ) : game.phase === 'awaiting_end_turn' ? (
      <div className="flex w-full flex-wrap items-center justify-end gap-1.5 sm:w-auto sm:gap-2">
        {!game.duelUsedThisTurn &&
          currentPlayer &&
          getDuelEligibleOpponents(game, currentPlayer.id).length > 0 && (
            <GameButton
              size="md"
              variant="gold"
              disabled={isBusy}
              onClick={() => setDuelComposerOpen(true)}
              className="min-h-11 short:min-h-8 short:px-3 short:py-1.5 short:text-xs sm:px-5 sm:py-3 sm:text-base"
            >
              <Swords className="h-4 w-4 sm:h-5 sm:w-5" />
              SUIT!
            </GameButton>
          )}
        <GameButton
          size="md"
          variant="slate"
          disabled={isBusy}
          onClick={() => setTradeModalOpen(true)}
          className="min-h-11 short:min-h-8 short:px-3 short:py-1.5 short:text-xs sm:px-5 sm:py-3 sm:text-base"
        >
          <ArrowLeftRight className="h-4 w-4 text-sky-300 sm:h-5 sm:w-5" />
          TRADE
        </GameButton>
        <GameButton
          size="md"
          variant="green"
          disabled={isBusy}
          title="Akhiri giliran [Spasi]"
          onClick={() => dispatchAction({ type: 'END_TURN', playerId: currentPlayer.id })}
          className="min-h-11 flex-1 short:min-h-8 short:flex-initial short:px-3.5 short:py-1.5 short:text-xs sm:flex-initial sm:px-6 sm:py-3 sm:text-base"
        >
          <CheckCircle2 className="h-5 w-5 short:h-4 short:w-4 sm:h-6 sm:w-6" />
          <span>AKHIRI GILIRAN</span>
          <span className="hidden rounded-md bg-black/20 px-1.5 py-0.5 text-[0.625rem] font-extrabold tracking-wider desk:inline">
            SPASI
          </span>
        </GameButton>
      </div>
    ) : game.phase === 'awaiting_debt_settlement' && game.pendingDebt ? (
      <GamePanel className="rounded-2xl border-rose-400/70 px-3.5 py-2 font-display text-xs font-bold text-rose-200 sm:px-4 sm:py-2.5 sm:text-sm">
        {game.pendingAmnesty
          ? `Negosiasi Amnesti ($${game.pendingDebt.amount.toLocaleString()})...`
          : `Pelunasan Tagihan $${game.pendingDebt.amount.toLocaleString()} (Jual / Trade / Amnesti)`}
      </GamePanel>
    ) : game.phase === 'awaiting_card_reveal' && game.pendingDrawnCard ? (
      <GameButton
        size="md"
        variant="gold"
        disabled={isBusy}
        onClick={() => dispatchAction({ type: 'APPLY_DRAWN_CARD', playerId: currentPlayer.id })}
        className="min-h-11 w-full short:min-h-8 short:w-auto short:px-4 short:py-1.5 short:text-xs sm:w-auto sm:px-6 sm:py-3 sm:text-base"
      >
        <CheckCircle2 className="h-5 w-5" />
        LANJUTKAN KARTU ({game.pendingDrawnCard.card.title})
      </GameButton>
    ) : (
      <GamePanel className="rounded-2xl border-amber-300/60 px-3.5 py-2 font-display text-xs font-bold text-amber-200 sm:px-4 sm:py-2.5 sm:text-sm">
        {game.phase === 'awaiting_free_parking'
          ? 'Pilih aksi Transit Bebas...'
          : game.phase === 'awaiting_auction'
            ? 'Lelang sedang berlangsung...'
            : game.phase === 'awaiting_card_reveal'
              ? 'Membuka kartu yang ditarik...'
              : game.phase === 'awaiting_rent_decision'
                ? 'Pilih Bayar Sewa atau Kartu Angel...'
                : game.phase === 'awaiting_investment_decision'
                  ? 'Pilih Penawaran Investor Kompleks...'
                  : game.phase === 'awaiting_card_target'
                  ? 'Pilih target aksi kartu...'
                  : 'Pilih Beli atau Lewati...'}
      </GamePanel>
    )

  return (
    <>
      {/* Mobile & Short-Landscape Unified Non-Overlapping Bottom Dock */}
      <div className="pointer-events-none fixed inset-x-2 bottom-2 z-20 flex flex-col gap-1.5 pb-[env(safe-area-inset-bottom)] hud-short-bottom hud-short-x short:pb-0 desk:hidden">
        <AnimatePresence>
          {logExpanded && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="pointer-events-auto max-h-36 space-y-1 overflow-y-auto rounded-2xl border border-white/15 bg-slate-950/90 p-2 shadow-2xl backdrop-blur-md short:hidden"
            >
              {recentChronological.map((entry, idx) => (
                <div
                  key={`m-${entry}-${idx}`}
                  className={`rounded-lg px-2 py-1 text-[11px] leading-snug ${
                    idx === recentChronological.length - 1
                      ? 'bg-amber-400/15 font-bold text-amber-200'
                      : 'text-slate-300'
                  }`}
                >
                  {entry}
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {orderRollPanel}

        <div className="flex justify-end">
          <AfkCountdownPill
            deadlineAt={afkDeadlineAt}
            afkPlayerName={afkPlayerObj?.name ?? null}
            hidden={
              playMode !== 'online' || isBusy || game.phase === 'game_over' || isBrinkOfBankruptcy
            }
          />
        </div>

        {/* Portrait: 2 stacked rows with Riwayat; Landscape (short): no Riwayat, activeTurnPanel takes bottom-left */}
        <div className="flex flex-col gap-1.5 short:flex-row short:items-center short:justify-between short:gap-2">
          <div className="flex items-end justify-between gap-2 short:min-w-0 short:flex-1 short:items-center short:justify-start">
            <button
              type="button"
              onClick={() => setLogExpanded((v) => !v)}
              className="pointer-events-auto inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-white/20 bg-slate-950/85 px-2.5 py-1.5 text-[0.625rem] font-extrabold tracking-wider text-sky-200 uppercase backdrop-blur-sm short:hidden"
            >
              <ScrollText className="h-3.5 w-3.5 text-amber-400" />
              <span>{logExpanded ? 'Tutup' : 'Riwayat'}</span>
              {logExpanded ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronUp className="h-3 w-3" />
              )}
            </button>

            <div className="flex min-w-0 flex-1 justify-end short:flex-initial short:justify-start">
              {activeTurnPanel}
            </div>
          </div>

          <div className="pointer-events-auto w-full short:w-auto short:shrink-0">
            {actionControls}
          </div>
        </div>
      </div>

      {/* Desktop Bottom-Left Log Feed */}
      <div className="pointer-events-none fixed bottom-4 left-4 z-20 hidden max-w-[340px] flex-col items-start gap-1.5 desk:flex">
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

      {/* Desktop Bottom-Right Action Deck */}
      <div className="pointer-events-none fixed right-5 bottom-5 z-20 hidden flex-col items-end gap-2.5 desk:flex">
        {orderRollPanel}
        <AfkCountdownPill
          deadlineAt={afkDeadlineAt}
          afkPlayerName={afkPlayerObj?.name ?? null}
          hidden={
            playMode !== 'online' || isBusy || game.phase === 'game_over' || isBrinkOfBankruptcy
          }
        />
        {activeTurnPanel}
        <div className="pointer-events-auto">{actionControls}</div>
      </div>
    </>
  )
}
