import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { Dices, Shield, Sparkles, Swords, Zap } from 'lucide-react'
import { getActiveSkill, getPassiveSkill } from '../engine'
import { soundFX } from '../audio/soundEffects'
import { useGameStore } from '../store/gameStore'
import { GameButton, GameModal, GamePanel, TokenIcon } from './components'

export function RandomSkillRevealModal() {
  const screen = useGameStore((s) => s.screen)
  const game = useGameStore((s) => s.game)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const randomSkillRevealOpen = useGameStore((s) => s.randomSkillRevealOpen)
  const dismissRandomSkillReveal = useGameStore((s) => s.dismissRandomSkillReveal)

  const [selectedHumanId, setSelectedHumanId] = useState<string | null>(null)

  const isRandomMode = Boolean(
    game.config.skillsEnabled && game.config.skillDraftMode === 'random',
  )
  const isOpen = Boolean(randomSkillRevealOpen && screen === 'playing' && isRandomMode)

  const activePlayers = game.players.filter((p) => !p.bankrupt)
  const controllableHumans = activePlayers.filter((p) =>
    playMode === 'online' ? p.id === localPlayerId : !p.isBot,
  )

  useEffect(() => {
    if (!isOpen) return
    soundFX.playCardDraw()
    const firstHuman = controllableHumans[0] ?? activePlayers[0] ?? null
    setSelectedHumanId(firstHuman?.id ?? null)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        dismissRandomSkillReveal()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [isOpen, dismissRandomSkillReveal])

  if (!isOpen) return null

  const spotlightPlayer =
    activePlayers.find((p) => p.id === selectedHumanId) ??
    controllableHumans[0] ??
    activePlayers[0] ??
    null
  if (!spotlightPlayer) return null

  const pDef = getPassiveSkill(spotlightPlayer.passiveSkill)
  const aDef = getActiveSkill(spotlightPlayer.activeSkill)
  const otherPlayers = activePlayers.filter((p) => p.id !== spotlightPlayer.id)

  const ctaLabel =
    game.phase === 'determining_order' ? 'SIAP! ADU DADU URUTAN' : 'SIAP! LEMPAR DADU'

  return (
    <GameModal open maxWidthClass="max-w-xl" zIndexClass="z-50">
      <GamePanel
        glow="gold"
        className="max-h-[90vh] overflow-y-auto border-2 border-amber-300/80 p-3 text-white shadow-2xl sm:p-4"
      >
        {/* Compact Header */}
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-200/80 bg-gradient-to-b from-amber-300 to-orange-500 text-slate-950 shadow">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="font-display text-sm font-extrabold text-amber-200 sm:text-base">
                  Kartu Skill Acak
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-black tracking-wide text-emerald-300 uppercase">
                  <Dices className="h-2.5 w-2.5" />
                  Random
                </span>
              </div>
              <p className="text-[11px] font-semibold text-slate-300">
                Milik{' '}
                <strong style={{ color: spotlightPlayer.color }}>{spotlightPlayer.name}</strong>{' '}
                sebelum tanding dadu dimulai
              </p>
            </div>
          </div>

          {playMode === 'local' && controllableHumans.length > 1 && (
            <div className="flex flex-wrap gap-1">
              {controllableHumans.map((hp) => {
                const isSelected = hp.id === spotlightPlayer.id
                return (
                  <button
                    key={hp.id}
                    type="button"
                    onClick={() => setSelectedHumanId(hp.id)}
                    className={`flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-extrabold transition ${
                      isSelected
                        ? 'border-amber-300 bg-amber-400/25 text-white shadow'
                        : 'border-white/15 bg-slate-900/75 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: hp.color }}
                    />
                    <span className="max-w-[90px] truncate">{hp.name}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* 2 Side-by-Side Compact Skill Cards (2 cols on both mobile & desktop) */}
        <div
          key={spotlightPlayer.id}
          className="grid grid-cols-2 gap-2 sm:gap-3"
          style={{ perspective: 1000 }}
        >
          {/* Card 1: Passive Skill */}
          <motion.div
            initial={{ rotateY: 90, opacity: 0, scale: 0.92 }}
            animate={{ rotateY: 0, opacity: 1, scale: 1 }}
            transition={{ duration: 0.38, delay: 0.04, ease: 'easeOut' }}
            className="relative flex flex-col justify-between overflow-hidden rounded-2xl border-2 border-amber-300/80 bg-gradient-to-br from-amber-950/90 via-slate-900 to-slate-950 p-2.5 shadow-[0_8px_22px_rgba(245,158,11,0.18)] sm:p-3"
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/50 bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black tracking-wide text-amber-200 uppercase">
                  <Shield className="h-2.5 w-2.5" />
                  Pasif
                </span>
                <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-300">
                  Permanen
                </span>
              </div>

              <div className="my-2 flex flex-col items-center sm:my-2.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-300/60 bg-gradient-to-b from-amber-400/25 to-amber-900/40 shadow-inner sm:h-14 sm:w-14">
                  <span className="text-2xl drop-shadow sm:text-3xl" aria-hidden="true">
                    {pDef?.emoji ?? '🛡️'}
                  </span>
                </div>
                <h3 className="mt-1.5 text-center font-display text-xs font-black leading-tight text-amber-200 sm:text-sm">
                  {pDef?.name ?? 'Tanpa Pasif'}
                </h3>
                {pDef?.shortLabel && (
                  <span className="mt-1 rounded-full border border-amber-300/40 bg-amber-500/20 px-2 py-0.5 text-center text-[9px] font-black text-amber-100 sm:text-[10px]">
                    {pDef.shortLabel}
                  </span>
                )}
              </div>

              <p className="rounded-xl border border-white/10 bg-slate-950/70 p-2 text-center text-[10px] leading-snug font-semibold text-slate-200 sm:text-[11px]">
                {pDef?.description ?? 'Tidak ada skill pasif.'}
              </p>
            </div>

            {pDef?.id === 'sabotage_ward' && (
              <div className="mt-1.5 text-center text-[9px] font-bold text-amber-200">
                +$200 &amp; 1 Perisai langsung aktif!
              </div>
            )}
          </motion.div>

          {/* Card 2: Active Skill */}
          <motion.div
            initial={{ rotateY: 90, opacity: 0, scale: 0.92 }}
            animate={{ rotateY: 0, opacity: 1, scale: 1 }}
            transition={{ duration: 0.38, delay: 0.16, ease: 'easeOut' }}
            className="relative flex flex-col justify-between overflow-hidden rounded-2xl border-2 border-cyan-300/80 bg-gradient-to-br from-cyan-950/90 via-slate-900 to-slate-950 p-2.5 shadow-[0_8px_22px_rgba(34,211,238,0.16)] sm:p-3"
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 rounded-full border border-cyan-300/50 bg-cyan-400/20 px-1.5 py-0.5 text-[9px] font-black tracking-wide text-cyan-200 uppercase">
                  <Zap className="h-2.5 w-2.5" />
                  Aktif
                </span>
                <span className="rounded-full bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-cyan-200">
                  CD {aDef?.cooldown ?? 4}t
                </span>
              </div>

              <div className="my-2 flex flex-col items-center sm:my-2.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-300/60 bg-gradient-to-b from-cyan-400/25 to-cyan-900/40 shadow-inner sm:h-14 sm:w-14">
                  <span className="text-2xl drop-shadow sm:text-3xl" aria-hidden="true">
                    {aDef?.emoji ?? '⚡'}
                  </span>
                </div>
                <h3 className="mt-1.5 text-center font-display text-xs font-black leading-tight text-cyan-200 sm:text-sm">
                  {aDef?.name ?? 'Tanpa Aktif'}
                </h3>
                {aDef?.shortLabel && (
                  <span className="mt-1 rounded-full border border-cyan-300/40 bg-cyan-500/20 px-2 py-0.5 text-center text-[9px] font-black text-cyan-100 sm:text-[10px]">
                    {aDef.shortLabel}
                  </span>
                )}
              </div>

              <p className="rounded-xl border border-white/10 bg-slate-950/70 p-2 text-center text-[10px] leading-snug font-semibold text-slate-200 sm:text-[11px]">
                {aDef?.description ?? 'Tidak ada skill aktif.'}
              </p>
            </div>

            <div className="mt-1.5 text-center text-[9px] font-bold text-cyan-200/80">
              Terbuka setelah lewat MULAI
            </div>
          </motion.div>
        </div>

        {/* Compact Other Players' Skills */}
        {otherPlayers.length > 0 && (
          <div className="mt-2.5 rounded-xl border border-white/10 bg-slate-950/65 p-2">
            <div className="mb-1.5 flex items-center gap-1 text-[10px] font-extrabold tracking-wide text-slate-300 uppercase">
              <Swords className="h-3 w-3 text-amber-300" />
              <span>Skill Pemain Lain ({otherPlayers.length})</span>
            </div>
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {otherPlayers.map((op) => {
                const opPassive = getPassiveSkill(op.passiveSkill)
                const opActive = getActiveSkill(op.activeSkill)
                return (
                  <div
                    key={op.id}
                    className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-900/80 px-2 py-1 text-[10px]"
                  >
                    <span
                      className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md text-white"
                      style={{ backgroundColor: op.color }}
                    >
                      <TokenIcon shape={op.token} className="h-2.5 w-2.5" />
                    </span>
                    <span className="max-w-[70px] shrink-0 truncate font-extrabold text-white">
                      {op.name}
                    </span>
                    <span className="truncate font-semibold text-slate-300">
                      {opPassive?.emoji} {opPassive?.name ?? '-'} • {opActive?.emoji}{' '}
                      {opActive?.name ?? '-'}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Compact Footer CTA */}
        <div className="mt-2.5 flex items-center justify-end border-t border-white/10 pt-2.5">
          <GameButton
            variant="gold"
            size="md"
            onClick={dismissRandomSkillReveal}
            className="w-full sm:w-auto"
          >
            <Dices className="h-4 w-4" />
            <span>{ctaLabel}</span>
          </GameButton>
        </div>
      </GamePanel>
    </GameModal>
  )
}
