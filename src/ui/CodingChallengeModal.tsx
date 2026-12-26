import { useEffect, useState } from 'react'
import { Code2, Terminal, Timer } from 'lucide-react'
import { CODING_CHALLENGE_DURATION_MS } from '../engine'
import { isPlayerControlledLocally, useGameStore } from '../store/gameStore'
import { GameModal, GamePanel } from './components'

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const

export function CodingChallengeModal() {
  const pending = useGameStore((s) => s.game.pendingCodingChallenge ?? null)
  const players = useGameStore((s) => s.game.players)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const dispatchAction = useGameStore((s) => s.dispatchAction)

  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (!pending) return
    setNowMs(Date.now())
    const timer = setInterval(() => {
      const t = Date.now()
      setNowMs(t)
      if (playMode === 'local' && pending.deadlineAt && t >= pending.deadlineAt) {
        clearInterval(timer)
        void dispatchAction({ type: 'TIMEOUT_CODING_CHALLENGE' })
      }
    }, 150)
    return () => clearInterval(timer)
  }, [pending, playMode, dispatchAction])

  if (!pending) return null

  const actor = players.find((p) => p.id === pending.playerId)
  const canAnswer = isPlayerControlledLocally(playMode, localPlayerId, actor)
  const remainingMs = Math.max(0, pending.deadlineAt - nowMs)
  const remainingSec = Math.ceil(remainingMs / 1000)
  const progressPct = Math.max(
    0,
    Math.min(100, (remainingMs / CODING_CHALLENGE_DURATION_MS) * 100),
  )
  const isJailHack = pending.kind === 'jail_hack'

  return (
    <GameModal open maxWidthClass="max-w-lg" zIndexClass="z-50">
      <GamePanel
        glow="gold"
        className="max-h-[90dvh] overflow-x-hidden overflow-y-auto border-2 border-emerald-400/70 p-4 text-white shadow-2xl sm:p-5"
      >
        <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-300/60 bg-emerald-500/20 text-emerald-300">
              <Terminal className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-black tracking-wider text-emerald-300 uppercase">
                {isJailHack ? '🔓 Terminal Bypass Penjara' : '💼 Proyek Kilat Bug Bounty'}
              </div>
              <h3 className="break-words font-display text-base font-extrabold text-amber-300 sm:text-lg">
                {pending.challenge.title}
              </h3>
            </div>
          </div>
          <div className="shrink-0 rounded-xl border border-amber-300/40 bg-slate-950/85 px-2.5 py-1 text-right">
            <div className="flex items-center gap-1 font-mono text-xs font-black text-amber-300">
              <Timer className="h-3.5 w-3.5" />
              <span>{remainingSec}s</span>
            </div>
          </div>
        </div>

        {/* Countdown bar */}
        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-950">
          <div
            className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-all duration-150"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <p className="mt-3 text-xs leading-snug font-bold text-slate-200">
          {pending.challenge.prompt}
        </p>

        {/* Terminal Code Block */}
        <div className="mt-2.5 overflow-x-auto rounded-2xl border border-emerald-400/30 bg-slate-950/95 p-3 font-mono text-xs leading-relaxed text-emerald-200 shadow-inner">
          <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold text-slate-500">
            <Code2 className="h-3 w-3 text-emerald-400" />
            <span>script.{pending.challenge.language}</span>
          </div>
          <pre className="whitespace-pre">{pending.challenge.code}</pre>
        </div>

        {canAnswer ? (
          <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {pending.challenge.options.map((opt, idx) => (
              <button
                key={`opt-${idx}`}
                type="button"
                onClick={() =>
                  void dispatchAction({
                    type: 'SUBMIT_CODING_ANSWER',
                    playerId: pending.playerId,
                    optionIndex: idx,
                  })
                }
                className="flex cursor-pointer items-center gap-2 rounded-xl border-2 border-white/15 bg-slate-900/90 px-3 py-2.5 text-left font-mono text-xs font-bold text-white transition hover:border-emerald-300 hover:bg-emerald-500/20 active:scale-[0.98]"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/25 font-display text-xs font-black text-emerald-200">
                  {OPTION_LETTERS[idx]}
                </span>
                <span className="min-w-0 break-all">{opt}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-white/10 bg-slate-950/60 py-3 text-center text-xs font-bold text-emerald-200 animate-pulse">
            💻 {actor?.name ?? 'Pemain'} sedang meretas kode...
          </div>
        )}

        <div className="mt-3 text-center text-[10px] font-semibold text-slate-400">
          {isJailHack
            ? 'Jawab benar dalam 20 detik untuk langsung bebas gratis dari Penjara!'
            : `Benar: +$${pending.rewardCash} (+$${pending.speedBonusCash} bonus kilat jika < 8 detik!)`}
        </div>
      </GamePanel>
    </GameModal>
  )
}
