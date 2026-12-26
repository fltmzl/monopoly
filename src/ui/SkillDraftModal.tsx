import { useEffect, useState } from 'react'
import { Check, Dices, Shield, Sparkles, Zap } from 'lucide-react'
import { ACTIVE_SKILLS, PASSIVE_SKILLS, getActiveSkill, getPassiveSkill } from '../engine'
import type { ActiveSkillId, PassiveSkillId } from '../engine'
import { useGameStore } from '../store/gameStore'
import { GameButton, GameModal, GamePanel, TokenIcon } from './components'

export function SkillDraftModal() {
  const phase = useGameStore((s) => s.game.phase)
  const players = useGameStore((s) => s.game.players)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const dispatchAction = useGameStore((s) => s.dispatchAction)

  const [selectedLocalPid, setSelectedLocalPid] = useState<string | null>(null)
  const [pickedPassive, setPickedPassive] = useState<PassiveSkillId>('land_broker')
  const [pickedActive, setPickedActive] = useState<ActiveSkillId>('precision_roll')

  const isOpen = phase === 'choosing_skills'

  const controllableHumans = players.filter((p) => {
    if (p.bankrupt) return false
    if (playMode === 'online') return p.id === localPlayerId
    return !p.isBot
  })

  useEffect(() => {
    if (!isOpen) return
    const nextUnpicked =
      controllableHumans.find((p) => !p.passiveSkill || !p.activeSkill) ?? controllableHumans[0]
    if (
      nextUnpicked &&
      (!selectedLocalPid ||
        !controllableHumans.some((p) => p.id === selectedLocalPid) ||
        (players.find((p) => p.id === selectedLocalPid)?.passiveSkill &&
          players.find((p) => p.id === selectedLocalPid)?.activeSkill &&
          nextUnpicked.id !== selectedLocalPid))
    ) {
      setSelectedLocalPid(nextUnpicked.id)
    }
  }, [isOpen, players, controllableHumans, selectedLocalPid])

  if (!isOpen) return null

  const activeDraftPlayer =
    controllableHumans.find((p) => p.id === selectedLocalPid) ?? controllableHumans[0] ?? null
  const isLocalAlreadyLocked = Boolean(
    activeDraftPlayer?.passiveSkill && activeDraftPlayer?.activeSkill,
  )

  const handleConfirm = (passiveId: PassiveSkillId, activeId: ActiveSkillId) => {
    if (!activeDraftPlayer || isAnimating) return
    void dispatchAction({
      type: 'SELECT_PLAYER_SKILLS',
      playerId: activeDraftPlayer.id,
      passiveSkill: passiveId,
      activeSkill: activeId,
    })
  }

  const handleRandomPick = () => {
    const pIdx = Math.floor(Math.random() * PASSIVE_SKILLS.length)
    const aIdx = Math.floor(Math.random() * ACTIVE_SKILLS.length)
    const randP = PASSIVE_SKILLS[pIdx].id
    const randA = ACTIVE_SKILLS[aIdx].id
    setPickedPassive(randP)
    setPickedActive(randA)
    handleConfirm(randP, randA)
  }

  return (
    <GameModal open maxWidthClass="max-w-4xl" zIndexClass="z-40">
      <GamePanel
        glow="gold"
        className="max-h-[88dvh] overflow-y-auto border-2 border-amber-300/75 p-4 text-white shadow-2xl short:max-h-[90dvh] short:p-3.5 sm:p-5"
      >
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200/70 bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-amber-300">
                Pilih Skill Sebelum Undi Urutan!
              </h2>
              <p className="text-xs font-semibold text-slate-300">
                Pasangkan <strong>1 Skill Pasif</strong> + <strong>1 Skill Aktif</strong> sesukamu — bebas kembar antar pemain.
              </p>
            </div>
          </div>

          {playMode === 'local' && controllableHumans.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {controllableHumans.map((hp) => {
                const locked = Boolean(hp.passiveSkill && hp.activeSkill)
                const isSelected = activeDraftPlayer?.id === hp.id
                return (
                  <button
                    key={hp.id}
                    type="button"
                    onClick={() => setSelectedLocalPid(hp.id)}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-extrabold transition ${
                      isSelected
                        ? 'border-amber-300 bg-amber-400/25 text-white'
                        : 'border-white/15 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: hp.color }}
                    />
                    <span className="max-w-[120px] truncate">{hp.name}</span>
                    {locked && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-300" />}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Players readiness bar */}
        <div className="mb-3 flex flex-wrap gap-1.5">
          {players
            .filter((p) => !p.bankrupt)
            .map((p) => {
              const pSkill = getPassiveSkill(p.passiveSkill)
              const aSkill = getActiveSkill(p.activeSkill)
              const ready = Boolean(pSkill && aSkill)
              return (
                <div
                  key={p.id}
                  className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold ${
                    ready
                      ? 'border-emerald-400/50 bg-emerald-950/50 text-emerald-200'
                      : 'border-white/15 bg-slate-950/60 text-slate-300'
                  }`}
                >
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded-md text-white"
                    style={{ backgroundColor: p.color }}
                  >
                    <TokenIcon shape={p.token} className="h-3 w-3" />
                  </span>
                  <span className="max-w-[85px] truncate">{p.name}</span>
                  {ready ? (
                    <span className="text-[11px]">
                      {pSkill?.emoji}
                      {aSkill?.emoji} ✓
                    </span>
                  ) : (
                    <span className="text-[10px] text-amber-300">Memilih...</span>
                  )}
                </div>
              )
            })}
        </div>

        {!activeDraftPlayer || isLocalAlreadyLocked ? (
          <div className="rounded-2xl border border-emerald-400/40 bg-emerald-950/35 p-6 text-center">
            <div className="font-display text-base font-extrabold text-emerald-300">
              {activeDraftPlayer
                ? `Skill ${activeDraftPlayer.name} Sudah Terkunci!`
                : 'Menunggu Pemain...'}
            </div>
            {activeDraftPlayer && (
              <div className="mt-2 flex flex-wrap justify-center gap-2 text-xs font-bold text-slate-200">
                <span className="rounded-xl border border-amber-300/40 bg-slate-950/70 px-3 py-1.5">
                  {getPassiveSkill(activeDraftPlayer.passiveSkill)?.emoji}{' '}
                  {getPassiveSkill(activeDraftPlayer.passiveSkill)?.name}
                </span>
                <span className="rounded-xl border border-cyan-300/40 bg-slate-950/70 px-3 py-1.5">
                  {getActiveSkill(activeDraftPlayer.activeSkill)?.emoji}{' '}
                  {getActiveSkill(activeDraftPlayer.activeSkill)?.name}
                </span>
              </div>
            )}
            <p className="mt-2 text-xs text-slate-300">
              Menunggu pemain lain selesai memilih agar adu dadu urutan segera dimulai...
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* 8 Passive Skills */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 font-display text-xs font-extrabold tracking-wide text-amber-300 uppercase">
                  <Shield className="h-4 w-4" />
                  <span>1. Pilih 1 Skill Pasif (Otomatis Sepanjang Game)</span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {PASSIVE_SKILLS.map((sk) => {
                    const selected = pickedPassive === sk.id
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        onClick={() => setPickedPassive(sk.id)}
                        className={`cursor-pointer rounded-xl border-2 p-2.5 text-left transition ${
                          selected
                            ? 'border-amber-300 bg-amber-400/20 text-white shadow'
                            : 'border-white/10 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-display text-xs font-extrabold text-amber-200">
                            {sk.emoji} {sk.name}
                          </span>
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-black text-amber-200">
                            {sk.shortLabel}
                          </span>
                        </div>
                        <p className="mt-1 text-[10px] leading-snug text-slate-300">
                          {sk.description}
                        </p>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* 8 Active Skills */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 font-display text-xs font-extrabold tracking-wide text-cyan-300 uppercase">
                  <Zap className="h-4 w-4" />
                  <span>2. Pilih 1 Skill Aktif (Aktif Setelah Lewat MULAI)</span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {ACTIVE_SKILLS.map((sk) => {
                    const selected = pickedActive === sk.id
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        onClick={() => setPickedActive(sk.id)}
                        className={`cursor-pointer rounded-xl border-2 p-2.5 text-left transition ${
                          selected
                            ? 'border-cyan-300 bg-cyan-500/20 text-white shadow'
                            : 'border-white/10 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-display text-xs font-extrabold text-cyan-200">
                            {sk.emoji} {sk.name}
                          </span>
                          <span className="rounded bg-cyan-500/25 px-1.5 py-0.5 text-[9px] font-black text-cyan-200">
                            CD {sk.cooldown}t
                          </span>
                        </div>
                        <p className="mt-1 text-[10px] leading-snug text-slate-300">
                          {sk.description}
                        </p>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2 border-t border-white/10 pt-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs font-bold text-slate-300">
                Pemain aktif:{' '}
                <strong style={{ color: activeDraftPlayer.color }}>
                  {activeDraftPlayer.name}
                </strong>
              </div>
              <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
                <GameButton
                  variant="slate"
                  size="sm"
                  disabled={isAnimating}
                  onClick={handleRandomPick}
                  className="w-full px-2.5 py-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
                >
                  <Dices className="h-4 w-4 shrink-0" />
                  <span className="truncate">ACAK &amp; KUNCI</span>
                </GameButton>
                <GameButton
                  variant="gold"
                  size="sm"
                  disabled={isAnimating}
                  onClick={() => handleConfirm(pickedPassive, pickedActive)}
                  className="w-full px-2.5 py-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
                >
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span className="truncate">KUNCI SKILL</span>
                </GameButton>
              </div>
            </div>
          </>
        )}
      </GamePanel>
    </GameModal>
  )
}
