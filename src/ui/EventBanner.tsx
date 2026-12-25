import { useEffect } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useGameStore } from '../store/gameStore'

const TONE_STYLES = {
  gold: 'from-amber-400 via-yellow-400 to-orange-400 border-amber-800 text-slate-950',
  green: 'from-emerald-400 via-green-500 to-teal-500 border-emerald-900 text-white',
  red: 'from-rose-500 via-red-500 to-rose-600 border-rose-950 text-white',
  blue: 'from-sky-400 via-blue-500 to-indigo-500 border-blue-950 text-white',
}

export function EventBanner() {
  const activeBanner = useGameStore((s) => s.activeBanner)
  const clearBanner = useGameStore((s) => s.clearBanner)

  useEffect(() => {
    if (!activeBanner) return
    const timer = setTimeout(() => clearBanner(), activeBanner.durationMs ?? 2500)
    return () => clearTimeout(timer)
  }, [activeBanner, clearBanner])

  return (
    <div className="pointer-events-none fixed inset-x-0 top-28 z-30 flex justify-center px-3 short:top-20 desk:top-5 desk:px-4">
      <AnimatePresence mode="wait">
        {activeBanner && (
          <motion.div
            key={activeBanner.id}
            initial={{ opacity: 0, y: -24, scale: 0.85 }}
            animate={
              activeBanner.emphasis
                ? activeBanner.tone === 'red'
                  ? { opacity: 1, y: 0, scale: 1.04, x: [0, -6, 6, -4, 4, 0] }
                  : { opacity: 1, y: 0, scale: [0.85, 1.09, 1.03] }
                : { opacity: 1, y: 0, scale: 1 }
            }
            exit={{ opacity: 0, y: -16, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            className={`max-w-[92vw] rounded-2xl border-2 border-b-[5px] bg-gradient-to-b px-3.5 py-1.5 text-center shadow-2xl sm:max-w-lg sm:px-5 sm:py-2 ${
              TONE_STYLES[activeBanner.tone]
            } ${activeBanner.emphasis ? 'ring-4 ring-white/45' : ''}`}
          >
            <div
              className={`font-display text-sm font-extrabold tracking-wide uppercase sm:text-lg ${
                activeBanner.tone === 'gold' ? '' : 'game-text-shadow'
              }`}
            >
              {activeBanner.title}
            </div>
            {activeBanner.subtitle && (
              <div
                className={`text-[11px] font-bold sm:text-xs ${
                  activeBanner.tone === 'gold' ? 'text-slate-900/85' : 'text-white/90'
                }`}
              >
                {activeBanner.subtitle}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
