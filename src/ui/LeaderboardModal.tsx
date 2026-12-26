import { Dices, Loader2, RefreshCw, Trophy, X } from 'lucide-react'
import { DICE_SKINS, getDiceSkinMeta, getPlayerTitleMeta } from '../engine'
import { useGameStore } from '../store/gameStore'
import {
  AuthAccountCard,
  DiceMiniSwatch,
  GameBadge,
  GameModal,
  GamePanel,
  GamePillButton,
} from './components'

export function LeaderboardModal() {
  const open = useGameStore((s) => s.leaderboardOpen)
  const setOpen = useGameStore((s) => s.setLeaderboardOpen)
  const entries = useGameStore((s) => s.leaderboardEntries)
  const loading = useGameStore((s) => s.leaderboardLoading)
  const refreshLeaderboard = useGameStore((s) => s.refreshLeaderboard)
  const accountProfile = useGameStore((s) => s.accountProfile)

  const activeUsernameLower = accountProfile?.username.toLowerCase() ?? null

  return (
    <GameModal
      open={open}
      maxWidthClass="max-w-xl"
      zIndexClass="z-50"
      onBackdropClick={() => setOpen(false)}
    >
      <GamePanel className="flex min-h-0 flex-1 flex-col overflow-hidden p-0">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 bg-slate-950/85 px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 shrink-0 text-amber-300" />
              <h2 className="truncate font-display text-lg font-extrabold text-white sm:text-2xl">
                Leaderboard Taipan Multiplayer
              </h2>
            </div>
            <p className="mt-0.5 text-xs font-semibold text-slate-300">
              Peringkat diurutkan berdasarkan Total Menang di mode Multiplayer Online (min. 2 pemain
              manusia).
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <GamePillButton
              tone="sky"
              disabled={loading}
              onClick={() => void refreshLeaderboard()}
              className="px-2.5 py-1 text-[11px]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Segarkan</span>
            </GamePillButton>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="cursor-pointer rounded-xl bg-white/10 p-1.5 text-slate-200 hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-4 sm:px-6 sm:pb-6">
        <div className="mt-3">
          <AuthAccountCard compact />
        </div>

        <div className="mt-3 space-y-2">
          {loading && entries.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs font-bold text-slate-300">
              <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
              Memuat peringkat leaderboard...
            </div>
          ) : entries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-slate-950/45 py-8 text-center text-xs font-semibold text-slate-400">
              Belum ada akun terdaftar atau kemenangan multiplayer yang tercatat.
            </div>
          ) : (
            entries.map((entry) => {
              const isMe = activeUsernameLower === entry.username.toLowerCase()
              const skinMeta = getDiceSkinMeta(entry.equippedDice)
              const titleMeta = getPlayerTitleMeta(entry.dominantTitle)
              const rankDisplay =
                entry.rank === 1
                  ? '🥇'
                  : entry.rank === 2
                    ? '🥈'
                    : entry.rank === 3
                      ? '🥉'
                      : `#${entry.rank}`

              return (
                <div
                  key={entry.username}
                  className={`flex items-center justify-between gap-2.5 rounded-2xl border px-3 py-2.5 ${
                    isMe
                      ? 'border-emerald-400/60 bg-emerald-950/35 ring-1 ring-emerald-400/40'
                      : entry.rank <= 3
                        ? 'border-amber-300/35 bg-slate-900/90'
                        : 'border-white/10 bg-slate-900/65'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-950/80 font-display text-sm font-extrabold text-amber-300">
                      {rankDisplay}
                    </span>

                    <DiceMiniSwatch skinId={entry.equippedDice} className="h-8 w-8" />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate font-display text-sm font-extrabold text-white">
                          @{entry.username}
                        </span>
                        {isMe && <GameBadge tone="emerald">KAMU</GameBadge>}
                        {titleMeta ? (
                          <span
                            title={`Gelar Tetap: ${titleMeta.label} — ${titleMeta.tagline}`}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] leading-tight font-black tracking-wide ${titleMeta.badgeClass}`}
                          >
                            <span className="inline-flex items-center text-[11px] leading-none">
                              {titleMeta.emoji}
                            </span>
                            <span>{titleMeta.label}</span>
                          </span>
                        ) : (
                          <span
                            title="Belum punya gelar tetap — selesaikan 1 match multiplayer untuk dapat gelar!"
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200/75 bg-gradient-to-r from-sky-500/90 to-indigo-600/90 px-2 py-0.5 text-[10px] leading-tight font-black tracking-wide text-white shadow-[0_0_8px_rgba(56,189,248,0.3)]"
                          >
                            <span className="inline-flex items-center text-[11px] leading-none">
                              ✨
                            </span>
                            <span>Rookie</span>
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400">
                        <span>{entry.totalMatches} Main</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1 text-sky-300">
                          <Dices className="h-3 w-3" />
                          {skinMeta.name} ({entry.unlockedCount}/{DICE_SKINS.length})
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <div className="font-display text-base font-extrabold text-amber-300">
                      {entry.totalWins}
                    </div>
                    <div className="text-[10px] font-extrabold text-slate-400 uppercase">Menang</div>
                  </div>
                </div>
              )
            })
          )}
        </div>
        </div>
      </GamePanel>
    </GameModal>
  )
}
