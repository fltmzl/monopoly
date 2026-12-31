import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { withAssetVersion } from '../assetUrl'
import { soundFX } from '../audio/soundEffects'
import { useGameStore } from '../store/gameStore'

type MythicBurstSkin = 'hisoka' | 'magic_moon' | 'card' | 'killua'

const KILLUA_PORTRAIT_URL = withAssetVersion('/dice-skins/killua/face-1.webp')

const KILLUA_SPEED_STREAKS = [
  { id: 0, y: '10vh', width: '58vw', h: '2px', delay: 0.0, fromLeft: true, color: 'from-transparent via-cyan-200 to-sky-400' },
  { id: 1, y: '20vh', width: '66vw', h: '3px', delay: 0.03, fromLeft: false, color: 'from-transparent via-white to-cyan-300' },
  { id: 2, y: '31vh', width: '54vw', h: '2px', delay: 0.06, fromLeft: true, color: 'from-transparent via-sky-300 to-indigo-400' },
  { id: 3, y: '44vh', width: '70vw', h: '3px', delay: 0.08, fromLeft: false, color: 'from-transparent via-white to-sky-400' },
  { id: 4, y: '58vh', width: '60vw', h: '2px', delay: 0.11, fromLeft: true, color: 'from-transparent via-cyan-100 to-sky-500' },
  { id: 5, y: '70vh', width: '64vw', h: '3px', delay: 0.13, fromLeft: false, color: 'from-transparent via-white to-indigo-400' },
  { id: 6, y: '81vh', width: '52vw', h: '2px', delay: 0.16, fromLeft: true, color: 'from-transparent via-cyan-200 to-sky-400' },
  { id: 7, y: '90vh', width: '48vw', h: '2px', delay: 0.19, fromLeft: false, color: 'from-transparent via-sky-200 to-cyan-300' },
] as const

const KILLUA_SPARK_BURST = [
  { id: 0, sx: '18vw', sy: '14vh', dx: '-12vw', dy: '-8vh', delay: 0.04 },
  { id: 1, sx: '35vw', sy: '16vh', dx: '-8vw', dy: '12vh', delay: 0.07 },
  { id: 2, sx: '52vw', sy: '14vh', dx: '4vw', dy: '15vh', delay: 0.02 },
  { id: 3, sx: '68vw', sy: '16vh', dx: '10vw', dy: '10vh', delay: 0.06 },
  { id: 4, sx: '82vw', sy: '14vh', dx: '14vw', dy: '-6vh', delay: 0.09 },
  { id: 5, sx: '26vw', sy: '18vh', dx: '-16vw', dy: '6vh', delay: 0.11 },
  { id: 6, sx: '74vw', sy: '18vh', dx: '16vw', dy: '8vh', delay: 0.1 },
] as const

const HISOKA_FLYING_CARDS = [
  { id: 0, glyph: '♠', color: '#f8fafc', bg: '#1e0533', startX: '-12vw', startY: '28vh', endX: '108vw', endY: '14vh', rot: 260, delay: 0.02 },
  { id: 1, glyph: '♥', color: '#fb7185', bg: '#2e0622', startX: '110vw', startY: '36vh', endX: '-14vw', endY: '18vh', rot: -240, delay: 0.08 },
  { id: 2, glyph: '♦', color: '#f43f5e', bg: '#2b071e', startX: '-10vw', startY: '72vh', endX: '106vw', endY: '54vh', rot: 310, delay: 0.14 },
  { id: 3, glyph: '♣', color: '#fde047', bg: '#1e0533', startX: '108vw', startY: '68vh', endX: '-12vw', endY: '48vh', rot: -290, delay: 0.18 },
  { id: 4, glyph: '★', color: '#f472b6', bg: '#3b0764', startX: '12vw', startY: '105vh', endX: '88vw', endY: '-10vh', rot: 210, delay: 0.1 },
  { id: 5, glyph: '💧', color: '#38bdf8', bg: '#0c1f3a', startX: '86vw', startY: '105vh', endX: '14vw', endY: '-10vh', rot: -210, delay: 0.16 },
] as const

// Magic Moon: Diagonal Comet-Tail Meteor Shower from upper-right sky -> lower-left
const MAGIC_MOON_METEORS = [
  { id: 0, startX: '92vw', startY: '-8vh', endX: '18vw', endY: '68vh', len: 130, delay: 0.02 },
  { id: 1, startX: '108vw', startY: '10vh', endX: '28vw', endY: '90vh', len: 150, delay: 0.09 },
  { id: 2, startX: '74vw', startY: '-10vh', endX: '-4vw', endY: '66vh', len: 120, delay: 0.15 },
  { id: 3, startX: '112vw', startY: '30vh', endX: '42vw', endY: '105vh', len: 140, delay: 0.22 },
  { id: 4, startX: '56vw', startY: '-12vh', endX: '-12vw', endY: '52vh', len: 110, delay: 0.27 },
  { id: 5, startX: '100vw', startY: '-4vh', endX: '22vw', endY: '76vh', len: 135, delay: 0.34 },
] as const

// Card (VIP Casino): Vertical Gold/Crimson Casino Chip Rain from top -> bottom + Royal Flush Fan
const CASINO_RAIN_CHIPS = [
  { id: 0, x: '8vw', bg: '#dc2626', rim: '#fde047', label: '♠', delay: 0.02, dur: 1.05 },
  { id: 1, x: '20vw', bg: '#111827', rim: '#facc15', label: '$', delay: 0.12, dur: 1.15 },
  { id: 2, x: '34vw', bg: '#b91c1c', rim: '#fef08a', label: '♥', delay: 0.06, dur: 1.1 },
  { id: 3, x: '48vw', bg: '#eab308', rim: '#ffffff', label: '★', delay: 0.16, dur: 1.0 },
  { id: 4, x: '62vw', bg: '#111827', rim: '#facc15', label: '♦', delay: 0.04, dur: 1.18 },
  { id: 5, x: '76vw', bg: '#dc2626', rim: '#fde047', label: '$', delay: 0.14, dur: 1.08 },
  { id: 6, x: '88vw', bg: '#eab308', rim: '#fef08a', label: '♣', delay: 0.08, dur: 1.12 },
] as const

const ROYAL_FLUSH_CARDS = [
  { rank: '10', suit: '♠', color: '#f8fafc', rot: -18, dx: -76 },
  { rank: 'J', suit: '♥', color: '#fb7185', rot: -9, dx: -38 },
  { rank: 'Q', suit: '♦', color: '#f43f5e', rot: 0, dx: 0 },
  { rank: 'K', suit: '♣', color: '#fde047', rot: 9, dx: 38 },
  { rank: 'A', suit: '♠', color: '#facc15', rot: 18, dx: 76 },
] as const

export function HisokaNenImpactOverlay() {
  const screen = useGameStore((s) => s.screen)
  const rollNonce = useGameStore((s) => s.rollNonce)
  const players = useGameStore((s) => s.game.players)
  const currentPlayerIndex = useGameStore((s) => s.game.currentPlayerIndex)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const hisokaCharge = useGameStore((s) => s.hisokaCharge)
  const reportHisokaCharge = useGameStore((s) => s.reportHisokaCharge)

  const [burst, setBurst] = useState<{
    id: number
    skinId: MythicBurstSkin
    isOpponentHit: boolean
    rollerName: string
  } | null>(null)
  const lastHandledNonceRef = useRef<number>(rollNonce)
  const chargePowerRef = useRef<number>(0)
  const chargeSkinRef = useRef<MythicBurstSkin>('hisoka')
  chargePowerRef.current = hisokaCharge?.active ? hisokaCharge.power : 0
  chargeSkinRef.current =
    hisokaCharge?.skinId === 'magic_moon'
      ? 'magic_moon'
      : hisokaCharge?.skinId === 'card'
        ? 'card'
        : hisokaCharge?.skinId === 'killua'
          ? 'killua'
          : 'hisoka'

  // Continuous device vibration + bespoke charge SFX while ANY Mythic player holds power
  useEffect(() => {
    if (screen !== 'playing' || !hisokaCharge?.active) return

    const triggerPulse = () => {
      const p = chargePowerRef.current
      const sk = chargeSkinRef.current
      if (sk === 'magic_moon') {
        soundFX.playMagicMoonChargePulse(p)
      } else if (sk === 'card') {
        soundFX.playCardCasinoChargePulse(p)
      } else if (sk === 'killua') {
        soundFX.playKilluaChargePulse(p)
      } else {
        soundFX.playHisokaChargePulse(p)
      }
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(
            sk === 'killua'
              ? [12, 18, 12, 18, 22]
              : sk === 'card'
                ? [15, 25, 15]
                : Math.round(20 + p * 44),
          )
        } catch {
          // Ignore vibrate restrictions
        }
      }
    }

    triggerPulse()
    const interval = window.setInterval(triggerPulse, 260)
    const safety = window.setTimeout(() => {
      reportHisokaCharge(false, 0)
    }, 4500)

    return () => {
      window.clearInterval(interval)
      window.clearTimeout(safety)
    }
  }, [screen, hisokaCharge?.active, hisokaCharge?.playerId, hisokaCharge?.skinId, reportHisokaCharge])

  // Trigger bespoke release burst across ALL players' screens
  useEffect(() => {
    if (screen !== 'playing') {
      lastHandledNonceRef.current = rollNonce
      setBurst(null)
      return
    }
    if (rollNonce <= 0 || rollNonce === lastHandledNonceRef.current) return
    lastHandledNonceRef.current = rollNonce

    const roller = players[currentPlayerIndex]
    if (
      !roller ||
      (roller.diceSkin !== 'hisoka' &&
        roller.diceSkin !== 'magic_moon' &&
        roller.diceSkin !== 'card' &&
        roller.diceSkin !== 'killua')
    ) {
      return
    }

    const skinId: MythicBurstSkin = roller.diceSkin
    if (skinId === 'magic_moon') {
      soundFX.playMagicMoonBurst()
    } else if (skinId === 'card') {
      soundFX.playCardCasinoBurst()
    } else if (skinId === 'killua') {
      soundFX.playKilluaGodspeedBurst()
    } else {
      soundFX.playHisokaBungeeGum()
    }
    const isOpponentHit = playMode === 'online' ? roller.id !== localPlayerId : false
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(
          skinId === 'killua'
            ? isOpponentHit
              ? [45, 20, 55, 20, 85, 25, 50]
              : [25, 18, 30, 18, 60]
            : skinId === 'magic_moon'
              ? [20, 25, 35]
              : skinId === 'card'
                ? [18, 20, 18, 20, 35]
                : [25, 35, 45],
        )
      } catch {
        // Ignore vibrate restrictions
      }
    }

    setBurst({ id: rollNonce, skinId, isOpponentHit, rollerName: roller.name })

    const timer = window.setTimeout(() => {
      setBurst((prev) => (prev && prev.id === rollNonce ? null : prev))
    }, 2000)
    return () => window.clearTimeout(timer)
  }, [screen, rollNonce, players, currentPlayerIndex])

  const chargePct = hisokaCharge?.active ? Math.round(hisokaCharge.power * 100) : 0
  const chargeSkin: MythicBurstSkin =
    hisokaCharge?.skinId === 'magic_moon'
      ? 'magic_moon'
      : hisokaCharge?.skinId === 'card'
        ? 'card'
        : hisokaCharge?.skinId === 'killua'
          ? 'killua'
          : 'hisoka'
  const isSelfCharging = Boolean(
    hisokaCharge?.active &&
      (playMode === 'online' ? hisokaCharge.playerId === localPlayerId : true),
  )

  return (
    <>
      {/* ============================================================ */}
      {/* 1. LIVE HOLD-TO-CHARGE MYTHIC OVERLAY (3 DISTINCT THEMES!)   */}
      {/* ============================================================ */}
      <AnimatePresence>
        {screen === 'playing' && hisokaCharge?.active && (
          <motion.div
            key={`mythic-charge-${chargeSkin}`}
            initial={{ opacity: 0 }}
            animate={{
              opacity: 1,
              x:
                chargeSkin === 'magic_moon'
                  ? 0
                  : [
                      -(1.5 + hisokaCharge.power * 3.0),
                      1.5 + hisokaCharge.power * 3.0,
                      0,
                    ],
            }}
            exit={{ opacity: 0, transition: { duration: 0.08 } }}
            transition={{
              opacity: { duration: 0.14 },
              x: { duration: 0.15, repeat: Infinity },
            }}
            className="pointer-events-none fixed inset-0 z-[54] overflow-hidden select-none"
          >
            {/* HISOKA CHARGE: Tightening Bungee Gum Web Strands + Neon Magenta Tremor */}
            {chargeSkin === 'hisoka' && (
              <>
                <div
                  className="absolute inset-0"
                  style={{
                    boxShadow: `inset 0 0 ${Math.round(55 + hisokaCharge.power * 80)}px ${Math.round(12 + hisokaCharge.power * 22)}px rgba(236,72,153,${(0.45 + hisokaCharge.power * 0.42).toFixed(2)}), inset 0 0 ${Math.round(24 + hisokaCharge.power * 36)}px 4px rgba(56,189,248,${(0.28 + hisokaCharge.power * 0.35).toFixed(2)})`,
                  }}
                />
                <svg
                  viewBox="0 0 1000 600"
                  preserveAspectRatio="none"
                  className="absolute inset-0 h-full w-full"
                  style={{ opacity: 0.55 + hisokaCharge.power * 0.45 }}
                >
                  <defs>
                    <linearGradient id="hisokaGumGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#f472b6" />
                      <stop offset="50%" stopColor="#ec4899" />
                      <stop offset="100%" stopColor="#38bdf8" />
                    </linearGradient>
                  </defs>
                  <g stroke="url(#hisokaGumGrad)" fill="none" strokeLinecap="round">
                    <path d={`M -10 20 Q ${160 + hisokaCharge.power * 90} ${110 + hisokaCharge.power * 60} ${300 + hisokaCharge.power * 120} -10`} strokeWidth={3 + hisokaCharge.power * 4} />
                    <path d={`M 1010 20 Q ${840 - hisokaCharge.power * 90} ${110 + hisokaCharge.power * 60} ${700 - hisokaCharge.power * 120} -10`} strokeWidth={3 + hisokaCharge.power * 4} />
                    <path d={`M -10 580 Q ${160 + hisokaCharge.power * 90} ${490 - hisokaCharge.power * 60} ${300 + hisokaCharge.power * 120} 610`} strokeWidth={3 + hisokaCharge.power * 4} />
                    <path d={`M 1010 580 Q ${840 - hisokaCharge.power * 90} ${490 - hisokaCharge.power * 60} ${700 - hisokaCharge.power * 120} 610`} strokeWidth={3 + hisokaCharge.power * 4} />
                  </g>
                </svg>
                <motion.span
                  animate={{ scale: [0.9, 1.25, 0.9], rotate: [0, 20, -15, 0] }}
                  transition={{ duration: 0.65, repeat: Infinity }}
                  className="absolute top-6 left-6 text-3xl text-pink-400 drop-shadow-[0_0_16px_rgba(244,114,182,0.95)] sm:text-4xl"
                >
                  ★
                </motion.span>
                <motion.span
                  animate={{ scale: [0.9, 1.25, 0.9], rotate: [0, -20, 15, 0] }}
                  transition={{ duration: 0.65, repeat: Infinity, delay: 0.15 }}
                  className="absolute top-6 right-6 text-3xl text-sky-400 drop-shadow-[0_0_16px_rgba(56,189,248,0.95)] sm:text-4xl"
                >
                  💧
                </motion.span>
              </>
            )}

            {/* MAGIC MOON CHARGE: Waxing Golden Lunar Eclipse Ring in Upper Sky + Twinkling Starfield */}
            {chargeSkin === 'magic_moon' && (
              <>
                <div
                  className="absolute inset-0"
                  style={{
                    boxShadow: `inset 0 0 ${Math.round(65 + hisokaCharge.power * 85)}px ${Math.round(14 + hisokaCharge.power * 24)}px rgba(109,40,217,${(0.45 + hisokaCharge.power * 0.4).toFixed(2)})`,
                    background: `radial-gradient(circle at 82% 16%, rgba(253,224,71,${(0.14 + hisokaCharge.power * 0.2).toFixed(2)}) 0%, transparent 45%)`,
                  }}
                />
                {/* Waxing Celestial Eclipse Ring in upper-right */}
                <motion.div
                  animate={{ rotate: 360, scale: 0.85 + hisokaCharge.power * 0.4 }}
                  transition={{ rotate: { duration: 4.5, repeat: Infinity, ease: 'linear' } }}
                  className="absolute top-8 right-8 flex h-24 w-24 items-center justify-center rounded-full border-2 border-dashed border-amber-300/80 shadow-[0_0_35px_rgba(167,139,250,0.85)] sm:h-28 sm:w-28"
                >
                  <span className="text-4xl drop-shadow-[0_0_18px_rgba(253,224,71,0.95)]">🌙</span>
                </motion.div>
                {/* Twinkling Constellation Stars */}
                {[
                  { top: '12%', left: '10%' },
                  { top: '26%', left: '18%' },
                  { top: '78%', left: '12%' },
                  { top: '76%', right: '14%' },
                ].map((pos, idx) => (
                  <motion.span
                    key={idx}
                    animate={{ opacity: [0.3, 1, 0.3], scale: [0.7, 1.3, 0.7] }}
                    transition={{ duration: 0.8, repeat: Infinity, delay: idx * 0.18 }}
                    style={pos}
                    className="absolute text-2xl text-amber-200 drop-shadow-[0_0_12px_rgba(253,224,71,0.9)]"
                  >
                    ✦
                  </motion.span>
                ))}
              </>
            )}

            {/* CARD (VIP CASINO) CHARGE: Golden Vegas Spotlight Frame + Spinning Suit Medallions */}
            {chargeSkin === 'card' && (
              <>
                <div
                  className="absolute inset-0"
                  style={{
                    boxShadow: `inset 0 0 ${Math.round(55 + hisokaCharge.power * 75)}px ${Math.round(10 + hisokaCharge.power * 20)}px rgba(185,28,28,${(0.45 + hisokaCharge.power * 0.4).toFixed(2)}), inset 0 0 18px 3px rgba(250,204,21,${(0.4 + hisokaCharge.power * 0.45).toFixed(2)})`,
                  }}
                />
                {/* 4 Spinning Royal Suit Corner Medallions */}
                {[
                  { glyph: '♠', cls: 'top-6 left-6 text-amber-300' },
                  { glyph: '♥', cls: 'top-6 right-6 text-rose-400' },
                  { glyph: '♦', cls: 'bottom-20 left-6 text-rose-400' },
                  { glyph: '♣', cls: 'bottom-20 right-6 text-amber-300' },
                ].map((s, idx) => (
                  <motion.div
                    key={idx}
                    animate={{ rotateY: [0, 360], scale: 0.9 + hisokaCharge.power * 0.25 }}
                    transition={{ rotateY: { duration: 0.9, repeat: Infinity, ease: 'linear' } }}
                    className={`absolute flex h-11 w-11 items-center justify-center rounded-full border-2 border-amber-300/85 bg-slate-950/85 text-2xl font-black shadow-[0_0_18px_rgba(250,204,21,0.75)] ${s.cls}`}
                  >
                    {s.glyph}
                  </motion.div>
                ))}
              </>
            )}

            {/* KILLUA (GODSPEED / KANMURU) CHARGE: Dual-Phase Alternating Anime Lightning Storm + Rising Electric Aura + Live Voltage Portrait */}
            {chargeSkin === 'killua' && (
              <>
                <div
                  className="absolute inset-0"
                  style={{
                    boxShadow: `inset 0 0 ${Math.round(80 + hisokaCharge.power * 120)}px ${Math.round(18 + hisokaCharge.power * 32)}px rgba(14,165,233,${(0.5 + hisokaCharge.power * 0.42).toFixed(2)}), inset 0 0 ${Math.round(28 + hisokaCharge.power * 44)}px 6px rgba(224,242,254,${(0.36 + hisokaCharge.power * 0.48).toFixed(2)})`,
                    background: `radial-gradient(circle at 50% 50%, transparent 52%, rgba(7,18,44,${(0.28 + hisokaCharge.power * 0.34).toFixed(2)}) 100%)`,
                  }}
                />
                {/* Phase A crackling forked anime lightning */}
                <motion.svg
                  viewBox="0 0 1000 600"
                  preserveAspectRatio="none"
                  animate={{ opacity: [1, 0, 0.9, 0] }}
                  transition={{ duration: 0.24, repeat: Infinity }}
                  className="absolute inset-0 h-full w-full"
                >
                  <defs>
                    <filter id="killuaGlowChargeA" x="-20%" y="-20%" width="140%" height="140%">
                      <feGaussianBlur stdDeviation="5" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>
                  <g filter="url(#killuaGlowChargeA)" fill="none" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M -10 20 L 82 65 L 55 118 L 165 152 L 132 212 L 245 245 M 82 65 L 155 32 L 228 52 M 165 152 L 238 118" stroke="#38bdf8" strokeWidth={4 + hisokaCharge.power * 4.5} />
                    <path d="M -10 20 L 82 65 L 55 118 L 165 152 L 132 212 L 245 245" stroke="#ffffff" strokeWidth={1.8 + hisokaCharge.power * 1.6} />
                    <path d="M 1010 25 L 915 78 L 948 130 L 835 168 L 870 228 L 760 258 M 915 78 L 842 38 L 775 62 M 835 168 L 768 132" stroke="#38bdf8" strokeWidth={4 + hisokaCharge.power * 4.5} />
                    <path d="M 1010 25 L 915 78 L 948 130 L 835 168 L 870 228 L 760 258" stroke="#ffffff" strokeWidth={1.8 + hisokaCharge.power * 1.6} />
                    <path d="M -10 570 L 92 518 L 62 465 L 178 428 L 145 372 M 92 518 L 172 552 L 248 526" stroke="#6366f1" strokeWidth={3.5 + hisokaCharge.power * 4} />
                    <path d="M -10 570 L 92 518 L 62 465 L 178 428 L 145 372" stroke="#e0f2fe" strokeWidth={1.6 + hisokaCharge.power * 1.4} />
                    <path d="M 1010 565 L 908 512 L 938 460 L 822 422 L 855 368 M 908 512 L 828 548 L 752 520" stroke="#6366f1" strokeWidth={3.5 + hisokaCharge.power * 4} />
                    <path d="M 1010 565 L 908 512 L 938 460 L 822 422 L 855 368" stroke="#e0f2fe" strokeWidth={1.6 + hisokaCharge.power * 1.4} />
                  </g>
                </motion.svg>
                {/* Phase B alternating lightning geometry so arcs visibly jump/mutate at anime framerate! */}
                <motion.svg
                  viewBox="0 0 1000 600"
                  preserveAspectRatio="none"
                  animate={{ opacity: [0, 0.95, 0, 1] }}
                  transition={{ duration: 0.24, repeat: Infinity }}
                  className="absolute inset-0 h-full w-full"
                >
                  <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M -10 95 L 95 72 L 122 135 L 210 108 L 258 175 M 95 72 L 58 18" stroke="#7dd3fc" strokeWidth={3.5 + hisokaCharge.power * 3.5} />
                    <path d="M -10 95 L 95 72 L 122 135 L 210 108 L 258 175" stroke="#ffffff" strokeWidth={1.5 + hisokaCharge.power * 1.2} />
                    <path d="M 1010 100 L 902 78 L 876 142 L 788 114 L 740 182 M 902 78 L 940 20" stroke="#7dd3fc" strokeWidth={3.5 + hisokaCharge.power * 3.5} />
                    <path d="M 1010 100 L 902 78 L 876 142 L 788 114 L 740 182" stroke="#ffffff" strokeWidth={1.5 + hisokaCharge.power * 1.2} />
                    <path d="M 120 610 L 160 530 L 215 548 L 275 480 M 880 610 L 840 528 L 785 546 L 725 478" stroke="#38bdf8" strokeWidth={3 + hisokaCharge.power * 3} />
                    <path d="M 120 610 L 160 530 L 215 548 L 275 480 M 880 610 L 840 528 L 785 546 L 725 478" stroke="#ffffff" strokeWidth={1.4 + hisokaCharge.power * 1.1} />
                  </g>
                </motion.svg>
                {/* Rising Godspeed Electric Aura Glow along bottom edge */}
                <div
                  className="absolute inset-x-0 bottom-0 h-28"
                  style={{
                    background: `linear-gradient(to top, rgba(56,189,248,${(0.28 + hisokaCharge.power * 0.35).toFixed(2)}), rgba(99,102,241,${(0.12 + hisokaCharge.power * 0.16).toFixed(2)}), transparent)`,
                  }}
                />
                {/* Killua Godspeed Portrait Card with live Kanmuru voltage bar */}
                <motion.div
                  animate={{
                    scale: [0.96 + hisokaCharge.power * 0.1, 1.03 + hisokaCharge.power * 0.12, 0.96 + hisokaCharge.power * 0.1],
                    boxShadow: [
                      '0 0 22px rgba(56,189,248,0.8)',
                      '0 0 42px rgba(224,242,254,1)',
                      '0 0 22px rgba(56,189,248,0.8)',
                    ],
                  }}
                  transition={{ duration: 0.24, repeat: Infinity }}
                  className="absolute top-12 right-4 flex items-center gap-2 overflow-hidden rounded-2xl border-2 border-cyan-200 bg-slate-950/92 p-1.5 pr-3 sm:right-6"
                >
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-sky-300/90 sm:h-16 sm:w-16">
                    <img
                      src={KILLUA_PORTRAIT_URL}
                      alt="Killua Godspeed"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-tr from-sky-500/20 via-transparent to-cyan-100/25" />
                  </div>
                  <div className="min-w-[86px]">
                    <div className="font-display text-[10px] font-black tracking-widest text-cyan-200 uppercase">
                      神速 • KANMURU
                    </div>
                    <div className="font-display text-sm font-black text-white">
                      {chargePct}% VOLT
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-sky-400 to-white"
                        style={{ width: `${Math.max(12, chargePct)}%` }}
                      />
                    </div>
                  </div>
                </motion.div>
              </>
            )}

            {/* Ultra-compact top-edge pill for OPPONENTS only */}
            {!isSelfCharging && (
              <div className="absolute top-2 left-1/2 -translate-x-1/2">
                <div
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1 backdrop-blur-md ${
                    chargeSkin === 'killua'
                      ? 'border-sky-300/90 bg-[#071934]/92 shadow-[0_0_20px_rgba(56,189,248,0.8)]'
                      : chargeSkin === 'magic_moon'
                        ? 'border-amber-300/85 bg-[#2e1065]/90 shadow-[0_0_18px_rgba(167,139,250,0.7)]'
                        : chargeSkin === 'card'
                          ? 'border-amber-400/90 bg-[#450a0a]/92 shadow-[0_0_18px_rgba(234,179,8,0.7)]'
                          : 'border-pink-400/85 bg-[#1e0533]/90 shadow-[0_0_18px_rgba(236,72,153,0.65)]'
                  }`}
                >
                  <span className="text-[11px]">
                    {chargeSkin === 'killua'
                      ? '⚡'
                      : chargeSkin === 'magic_moon'
                        ? '🌙'
                        : chargeSkin === 'card'
                          ? '♠'
                          : '★'}
                  </span>
                  <span className="font-display text-[10.5px] font-black tracking-wide text-white uppercase">
                    {hisokaCharge.playerName} •{' '}
                    {chargeSkin === 'killua'
                      ? 'KANMURU (GODSPEED)'
                      : chargeSkin === 'magic_moon'
                        ? 'MAGIC MOON'
                        : chargeSkin === 'card'
                          ? 'VIP ALL-IN'
                          : 'BUNGEE GUM'}{' '}
                    {chargePct}%
                  </span>
                  <span className="text-[11px]">
                    {chargeSkin === 'killua'
                      ? '⚡'
                      : chargeSkin === 'magic_moon'
                        ? '✨'
                        : chargeSkin === 'card'
                          ? '♦'
                          : '💧'}
                  </span>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ============================================================ */}
      {/* 2. RELEASE BURST OVERLAY (3 COMPLETELY DISTINCT ANIMATIONS!) */}
      {/* ============================================================ */}
      <AnimatePresence>
        {burst && (
          <motion.div
            key={`${burst.skinId}-${burst.id}`}
            initial={{ opacity: 0 }}
            animate={
              burst.skinId === 'killua'
                ? {
                    opacity: 1,
                    x: burst.isOpponentHit ? [-10, 10, -8, 8, -4, 4, 0] : [-4, 4, -3, 3, 0],
                    y: burst.isOpponentHit ? [-5, 5, -4, 4, 0] : [0, 0],
                  }
                : { opacity: 1 }
            }
            exit={{ opacity: 0 }}
            transition={{
              opacity: { duration: 0.2 },
              x: { duration: 0.45 },
              y: { duration: 0.45 },
            }}
            className="pointer-events-none fixed inset-0 z-[55] overflow-hidden select-none"
          >
            {/* HISOKA BURST: Bungee Gum Corner Webs + Sideways Razor Playing Cards */}
            {burst.skinId === 'hisoka' && (
              <>
                <motion.div
                  initial={{ opacity: 0, scale: 1.06 }}
                  animate={{ opacity: [0, 0.92, 0.58, 0.72, 0], scale: [1.06, 0.99, 1.01, 1] }}
                  transition={{ duration: 1.95, ease: 'easeOut' }}
                  className="absolute inset-0"
                  style={{
                    boxShadow:
                      'inset 0 0 85px 18px rgba(236,72,153,0.72), inset 0 0 28px 6px rgba(56,189,248,0.45)',
                    background:
                      'radial-gradient(circle at 50% 50%, transparent 56%, rgba(190,24,93,0.28) 100%)',
                  }}
                />
                <motion.svg
                  viewBox="0 0 1000 600"
                  preserveAspectRatio="none"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0, 0.9, 0.65, 0] }}
                  transition={{ duration: 1.8, ease: 'easeOut' }}
                  className="absolute inset-0 h-full w-full"
                >
                  <defs>
                    <linearGradient id="hisokaBurstGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#f472b6" />
                      <stop offset="50%" stopColor="#ec4899" />
                      <stop offset="100%" stopColor="#38bdf8" />
                    </linearGradient>
                  </defs>
                  <g stroke="url(#hisokaBurstGrad)" fill="none" strokeLinecap="round">
                    <path d="M -20 40 Q 170 110 340 -20" strokeWidth="5" opacity="0.85" />
                    <path d="M 1020 50 Q 820 120 670 -20" strokeWidth="5" opacity="0.85" />
                    <path d="M -20 550 Q 160 480 310 620" strokeWidth="5" opacity="0.8" />
                    <path d="M 1020 540 Q 840 475 690 620" strokeWidth="5" opacity="0.8" />
                  </g>
                </motion.svg>
                {HISOKA_FLYING_CARDS.map((item) => (
                  <motion.div
                    key={item.id}
                    initial={{ x: item.startX, y: item.startY, rotate: 0, scale: 0.7, opacity: 0 }}
                    animate={{
                      x: item.endX,
                      y: item.endY,
                      rotate: item.rot,
                      scale: [0.7, 1.15, 0.95],
                      opacity: [0, 1, 1, 0],
                    }}
                    transition={{ duration: 1.25, delay: item.delay, ease: 'easeInOut' }}
                    className="absolute top-0 left-0 flex h-12 w-9 items-center justify-center rounded-lg border-2 border-amber-300/90 font-display text-lg font-black shadow-[0_0_20px_rgba(236,72,153,0.8)]"
                    style={{ backgroundColor: item.bg, color: item.color }}
                  >
                    {item.glyph}
                  </motion.div>
                ))}
              </>
            )}

            {/* MAGIC MOON BURST: Diagonal Comet-Tail Meteor Shower + Golden Lunar Flash */}
            {burst.skinId === 'magic_moon' && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0, 0.85, 0.45, 0] }}
                  transition={{ duration: 1.85, ease: 'easeOut' }}
                  className="absolute inset-0"
                  style={{
                    boxShadow:
                      'inset 0 0 90px 22px rgba(109,40,217,0.68), inset 0 0 32px 6px rgba(253,224,71,0.48)',
                    background:
                      'radial-gradient(circle at 80% 18%, rgba(253,224,71,0.22) 0%, transparent 55%)',
                  }}
                />
                {/* Expanding Celestial Lunar Halo in upper-right sky */}
                <motion.div
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: [0.4, 1.6, 2.2], opacity: [0, 0.9, 0] }}
                  transition={{ duration: 1.4, ease: 'easeOut' }}
                  className="absolute top-6 right-8 flex h-28 w-28 items-center justify-center rounded-full border-2 border-amber-300/80 shadow-[0_0_45px_rgba(253,224,71,0.85)]"
                >
                  <span className="text-4xl">🌙</span>
                </motion.div>
                {/* 6 Diagonal Shooting Stars with Luminous Comet Tails */}
                {MAGIC_MOON_METEORS.map((m) => (
                  <motion.div
                    key={m.id}
                    initial={{ x: m.startX, y: m.startY, opacity: 0 }}
                    animate={{ x: m.endX, y: m.endY, opacity: [0, 1, 1, 0] }}
                    transition={{ duration: 0.95, delay: m.delay, ease: 'easeIn' }}
                    className="absolute top-0 left-0 flex items-center"
                    style={{ transform: 'rotate(-42deg)' }}
                  >
                    <span className="text-xl text-amber-200 drop-shadow-[0_0_12px_rgba(253,224,71,1)]">
                      ✦
                    </span>
                    <div
                      className="h-1 rounded-full bg-gradient-to-r from-amber-200 via-violet-300 to-transparent shadow-[0_0_14px_rgba(253,224,71,0.9)]"
                      style={{ width: `${m.len}px` }}
                    />
                  </motion.div>
                ))}
              </>
            )}

            {/* KILLUA BURST: Anime Sakuga Impact Flash + 4 Forked Narukami Strikes + Diagonal Electric X-Slash + Epic Kanmuru Cut-In */}
            {burst.skinId === 'killua' && (
              <>
                {/* Split-second Anime Impact Frame Flash (Madhouse sakuga style!) */}
                <motion.div
                  initial={{ opacity: 0.72 }}
                  animate={{ opacity: [0.72, 0, 0.35, 0] }}
                  transition={{ duration: 0.32, ease: 'easeOut' }}
                  className="absolute inset-0 bg-gradient-to-br from-cyan-100 via-sky-300 to-indigo-500 mix-blend-screen"
                />
                {/* Intense electric storm border vignette */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0, 0.98, 0.22, 0.88, 0] }}
                  transition={{ duration: 1.65, ease: 'easeOut' }}
                  className="absolute inset-0"
                  style={{
                    boxShadow:
                      'inset 0 0 130px 30px rgba(14,165,233,0.88), inset 0 0 48px 10px rgba(224,242,254,0.75)',
                    background:
                      'radial-gradient(circle at 50% 42%, rgba(224,242,254,0.22) 0%, transparent 50%, rgba(7,25,52,0.42) 100%)',
                  }}
                />
                {/* 4 Multi-Branch Narukami Lightning Strikes + Electric Cross-Slash */}
                <motion.svg
                  viewBox="0 0 1000 600"
                  preserveAspectRatio="none"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0, 1, 0.12, 1, 0.35, 0.85, 0] }}
                  transition={{ duration: 1.45, ease: 'easeOut' }}
                  className="absolute inset-0 h-full w-full"
                >
                  <defs>
                    <filter id="killuaBurstGlow" x="-20%" y="-20%" width="140%" height="140%">
                      <feGaussianBlur stdDeviation="6.5" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>
                  <g filter="url(#killuaBurstGlow)" fill="none" strokeLinecap="round" strokeLinejoin="round">
                    {/* Far-left forked strike */}
                    <path d="M 135 -10 L 98 92 L 165 178 L 88 298 L 152 412 L 85 610 M 98 92 L 35 152 L 12 220 M 165 178 L 238 245 M 88 298 L 28 372" stroke="#38bdf8" strokeWidth="10" />
                    <path d="M 135 -10 L 98 92 L 165 178 L 88 298 L 152 412 L 85 610" stroke="#ffffff" strokeWidth="4" />
                    {/* Far-right forked strike */}
                    <path d="M 865 -10 L 905 96 L 832 184 L 915 305 L 848 418 L 912 610 M 905 96 L 972 162 L 992 232 M 832 184 L 762 252 M 915 305 L 975 382" stroke="#38bdf8" strokeWidth="10" />
                    <path d="M 865 -10 L 905 96 L 832 184 L 915 305 L 848 418 L 912 610" stroke="#ffffff" strokeWidth="4" />
                    {/* Diagonal Godspeed Whirlwind Electric Slash #1 */}
                    <path d="M -20 96 L 230 128 L 460 84 L 710 134 L 1020 92" stroke="#6366f1" strokeWidth="8" opacity="0.92" />
                    <path d="M -20 96 L 230 128 L 460 84 L 710 134 L 1020 92" stroke="#ffffff" strokeWidth="3.2" />
                    {/* Secondary lower electric crackle */}
                    <path d="M -20 520 L 210 492 L 420 538 L 690 488 L 1020 525" stroke="#38bdf8" strokeWidth="6" opacity="0.8" />
                    <path d="M -20 520 L 210 492 L 420 538 L 690 488 L 1020 525" stroke="#e0f2fe" strokeWidth="2.2" />
                  </g>
                </motion.svg>
                {/* 8 Supersonic Godspeed Afterimage Speed Streaks */}
                {KILLUA_SPEED_STREAKS.map((st) => (
                  <motion.div
                    key={st.id}
                    initial={{ x: st.fromLeft ? '-70vw' : '115vw', opacity: 0 }}
                    animate={{ x: st.fromLeft ? '120vw' : '-75vw', opacity: [0, 1, 1, 0] }}
                    transition={{ duration: 0.38, delay: st.delay, ease: 'easeInOut' }}
                    style={{ top: st.y, width: st.width, height: st.h }}
                    className={`absolute left-0 rounded-full bg-gradient-to-r ${st.color} shadow-[0_0_24px_rgba(56,189,248,1)]`}
                  />
                ))}
                {/* Electric Spark Bursts exploding around the Cut-In */}
                {KILLUA_SPARK_BURST.map((sp) => (
                  <motion.div
                    key={sp.id}
                    initial={{ x: sp.sx, y: sp.sy, scale: 0.4, opacity: 0 }}
                    animate={{
                      x: `calc(${sp.sx} + ${sp.dx})`,
                      y: `calc(${sp.sy} + ${sp.dy})`,
                      scale: [0.4, 1.35, 0],
                      opacity: [0, 1, 0],
                    }}
                    transition={{ duration: 0.65, delay: sp.delay, ease: 'easeOut' }}
                    className="absolute top-0 left-0 h-2.5 w-2.5 rotate-45 bg-cyan-100 shadow-[0_0_16px_rgba(56,189,248,1)]"
                  />
                ))}
                {/* EPIC Anime Ultimate Cut-In Banner across upper screen band */}
                <motion.div
                  initial={{ x: '-45vw', opacity: 0, scale: 0.88 }}
                  animate={{ x: ['0vw', '0vw', '38vw'], opacity: [0, 1, 1, 0], scale: [0.92, 1.03, 1, 0.96] }}
                  transition={{ duration: 1.65, times: [0, 0.14, 0.82, 1], ease: 'easeOut' }}
                  className="absolute top-10 left-1/2 -translate-x-1/2"
                >
                  <div className="relative flex -skew-x-12 items-center gap-3 overflow-visible border-y-[3px] border-r-[3px] border-l-[6px] border-cyan-200 bg-gradient-to-r from-[#030712]/96 via-[#0c2d57]/96 to-[#312e81]/94 px-4 py-2 shadow-[0_0_45px_rgba(56,189,248,0.95)] backdrop-blur-md sm:px-6 sm:py-2.5">
                    {/* Blazing accent slash bar */}
                    <div className="pointer-events-none absolute -inset-x-6 top-1/2 h-[2px] -translate-y-1/2 bg-gradient-to-r from-transparent via-cyan-200/70 to-transparent" />
                    <div className="relative -my-3 h-16 w-16 shrink-0 skew-x-12 overflow-hidden rounded-2xl border-2 border-white bg-slate-950 shadow-[0_0_28px_rgba(56,189,248,1)] sm:h-20 sm:w-20">
                      <img
                        src={KILLUA_PORTRAIT_URL}
                        alt="Killua Godspeed"
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-tr from-sky-500/20 via-transparent to-white/25" />
                    </div>
                    <div className="relative z-10 skew-x-12 pr-2">
                      <div className="flex items-center gap-1.5 text-[10px] font-black tracking-[0.22em] text-sky-300 uppercase">
                        <span>⚡ 神速 • HUNTER × HUNTER</span>
                      </div>
                      <div className="font-display text-sm font-black tracking-[0.12em] text-white uppercase drop-shadow-[0_0_14px_rgba(56,189,248,1)] sm:text-lg">
                        {burst.isOpponentHit
                          ? `TERSAMBAR PETIR ${burst.rollerName}!`
                          : 'KANMURU • GODSPEED!'}
                      </div>
                      <div className="text-[10px] font-extrabold tracking-[0.18em] text-cyan-200 uppercase">
                        {burst.isOpponentHit ? 'NARUKAMI ELECTROCUTION!' : 'NARUKAMI THUNDERBOLT'}
                      </div>
                    </div>
                  </div>
                </motion.div>
              </>
            )}

            {/* CARD (VIP CASINO) BURST: Vertical Casino Chip Rain + Bottom Royal Flush Fan */}
            {burst.skinId === 'card' && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0, 0.85, 0.4, 0] }}
                  transition={{ duration: 1.75, ease: 'easeOut' }}
                  className="absolute inset-0"
                  style={{
                    boxShadow:
                      'inset 0 0 80px 18px rgba(185,28,28,0.68), inset 0 0 26px 5px rgba(250,204,21,0.55)',
                  }}
                />
                {/* 7 Casino Poker Chips & Gold Coins raining straight DOWN */}
                {CASINO_RAIN_CHIPS.map((chip) => (
                  <motion.div
                    key={chip.id}
                    initial={{ x: chip.x, y: '-12vh', rotate: 0, opacity: 0 }}
                    animate={{
                      x: chip.x,
                      y: '108vh',
                      rotate: 540,
                      opacity: [0, 1, 1, 0],
                    }}
                    transition={{ duration: chip.dur, delay: chip.delay, ease: 'easeIn' }}
                    className="absolute top-0 left-0 flex h-11 w-11 items-center justify-center rounded-full border-[3px] border-dashed font-display text-base font-black text-white shadow-[0_0_18px_rgba(250,204,21,0.75)]"
                    style={{ backgroundColor: chip.bg, borderColor: chip.rim }}
                  >
                    {chip.label}
                  </motion.div>
                ))}
                {/* Compact Royal Flush Fan sweeping briefly along the bottom edge */}
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2">
                  <div className="relative flex h-16 w-44 items-center justify-center">
                    {ROYAL_FLUSH_CARDS.map((card, idx) => (
                      <motion.div
                        key={card.rank}
                        initial={{ x: 0, y: 40, rotate: 0, scale: 0.5, opacity: 0 }}
                        animate={{
                          x: card.dx,
                          y: [40, 0, 0, 24],
                          rotate: card.rot,
                          scale: [0.5, 1, 1, 0.85],
                          opacity: [0, 1, 1, 0],
                        }}
                        transition={{ duration: 1.45, delay: idx * 0.04, ease: 'easeOut' }}
                        className="absolute flex h-14 w-10 flex-col items-center justify-center rounded-lg border-2 border-amber-300 bg-gradient-to-b from-slate-900 to-slate-950 font-display text-xs font-black shadow-[0_0_16px_rgba(250,204,21,0.65)]"
                        style={{ color: card.color }}
                      >
                        <span className="leading-none">{card.rank}</span>
                        <span className="text-sm leading-none">{card.suit}</span>
                      </motion.div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
