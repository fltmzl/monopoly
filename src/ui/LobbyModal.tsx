import { useState } from 'react'
import { Bot, Dices, Play, Sparkles, Trophy, User } from 'lucide-react'
import type { PlayerSetupConfig } from '../engine'
import {
  DEFAULT_PLAYER_PRESETS,
  PLAYER_COLORS,
  TOKEN_OPTIONS,
  useGameStore,
} from '../store/gameStore'
import {
  GameBadge,
  GameButton,
  GameModal,
  GamePanel,
  GamePillButton,
  TokenIcon,
} from './components'

export function LobbyModal() {
  const screen = useGameStore((s) => s.screen)
  const startGame = useGameStore((s) => s.startGame)

  const [playerCount, setPlayerCount] = useState<2 | 3 | 4>(4)
  const [setups, setSetups] = useState<PlayerSetupConfig[]>(DEFAULT_PLAYER_PRESETS)

  const activeSetups = setups.slice(0, playerCount)

  const updateSeat = (index: number, patch: Partial<PlayerSetupConfig>) => {
    setSetups((prev) => prev.map((seat, idx) => (idx === index ? { ...seat, ...patch } : seat)))
  }

  return (
    <GameModal open={screen === 'lobby'} maxWidthClass="max-w-lg" zIndexClass="z-50">
      <GamePanel className="p-5 sm:p-6">
        <div className="text-center">
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <GameBadge tone="amber" className="rounded-full px-3 py-1 tracking-widest uppercase">
              <Sparkles className="h-3.5 w-3.5" />
              Edisi Jelajah Asia 3D
            </GameBadge>
          </div>
          <h1 className="mt-2 bg-gradient-to-r from-yellow-300 via-orange-300 to-rose-400 bg-clip-text font-display text-4xl font-extrabold tracking-wide text-transparent drop-shadow-[0_3px_0_rgba(15,23,42,0.9)] sm:text-5xl">
            POLYVILLE 3D
          </h1>
          <p className="mt-1 text-xs font-bold text-sky-200/90">
            Jelajahi negara Asia, koleksi destinasi ikonik, dan kuasai papan!
          </p>
        </div>

        <div className="mt-5 flex items-center justify-between rounded-2xl border border-white/10 bg-slate-950/55 px-4 py-2.5">
          <span className="font-display text-sm font-bold text-white">Jumlah Pemain</span>
          <div className="flex gap-1.5">
            {([2, 3, 4] as const).map((count) => (
              <GamePillButton
                key={count}
                tone="amber"
                active={playerCount === count}
                onClick={() => setPlayerCount(count)}
                className="rounded-xl px-3.5 py-1 text-sm"
              >
                {count}P
              </GamePillButton>
            ))}
          </div>
        </div>

        <div className="mt-3 space-y-2">
          {activeSetups.map((seat, idx) => (
            <div
              key={seat.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-slate-900/75 px-3 py-2"
            >
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  title="Ganti warna"
                  onClick={() => {
                    const nextColor =
                      PLAYER_COLORS[(PLAYER_COLORS.indexOf(seat.color) + 1) % PLAYER_COLORS.length]
                    updateSeat(idx, { color: nextColor })
                  }}
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-2 border-white/50 text-white shadow transition hover:scale-105"
                  style={{ backgroundColor: seat.color }}
                >
                  <TokenIcon shape={seat.token} className="h-4 w-4" />
                </button>

                <input
                  type="text"
                  maxLength={14}
                  value={seat.name}
                  onChange={(e) => updateSeat(idx, { name: e.target.value })}
                  className="w-28 rounded-xl border border-white/15 bg-slate-950/75 px-2.5 py-1 font-display text-sm font-bold text-white outline-none focus:border-amber-400 sm:w-32"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <select
                  value={seat.token}
                  onChange={(e) =>
                    updateSeat(idx, { token: e.target.value as PlayerSetupConfig['token'] })
                  }
                  className="cursor-pointer rounded-xl border border-white/15 bg-slate-800 px-2 py-1 text-xs font-bold text-slate-100 outline-none"
                >
                  {TOKEN_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <GamePillButton
                  disabled={idx === 0}
                  tone={seat.isBot ? 'sky' : 'emerald'}
                  active={false}
                  onClick={() => updateSeat(idx, { isBot: !seat.isBot })}
                  className="rounded-xl px-2.5 py-1"
                >
                  {seat.isBot ? <Bot className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}
                  {seat.isBot ? 'BOT' : 'MANUSIA'}
                </GamePillButton>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 flex justify-center">
          <GameButton
            variant="gold"
            size="lg"
            className="w-full"
            onClick={() =>
              startGame(
                activeSetups.map((s, i) => ({
                  ...s,
                  name: s.name.trim() || `Pemain ${i + 1}`,
                })),
              )
            }
          >
            <Play className="h-5 w-5 fill-current" />
            MAIN SEKARANG!
          </GameButton>
        </div>

        <div className="mt-3 flex items-center justify-center gap-4 text-[11px] font-bold text-slate-300/75">
          <span className="flex items-center gap-1">
            <Dices className="h-3.5 w-3.5 text-amber-300" />
            Kembar = Bonus Lempar
          </span>
          <span>•</span>
          <span>Klik petak 3D untuk info</span>
        </div>
      </GamePanel>
    </GameModal>
  )
}

export function VictoryModal() {
  const game = useGameStore((s) => s.game)
  const startGame = useGameStore((s) => s.startGame)
  const returnToLobby = useGameStore((s) => s.returnToLobby)

  const open = game.phase === 'game_over' && Boolean(game.winnerId)
  const winner = game.players.find((p) => p.id === game.winnerId)
  const sorted = [...game.players].sort((a, b) => {
    if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1
    return b.cash - a.cash
  })

  return (
    <GameModal open={open} maxWidthClass="max-w-sm" zIndexClass="z-50">
      <GamePanel glow="gold" className="p-6 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-amber-200 bg-gradient-to-b from-yellow-300 to-amber-500 text-slate-950 shadow-lg">
          <Trophy className="h-9 w-9" />
        </div>

        <h2 className="mt-3 font-display text-2xl font-extrabold text-amber-300 game-text-stroke">
          {winner?.name} MENANG!
        </h2>
        <p className="mt-1 text-xs font-bold text-sky-200">
          Taipan Tak Terkalahkan di PolyVille!
        </p>

        <div className="mt-4 space-y-1.5 text-left">
          {sorted.map((p, i) => (
            <div
              key={p.id}
              className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900/80 px-3 py-2 text-xs font-bold"
            >
              <div className="flex items-center gap-2">
                <span className="text-amber-300">#{i + 1}</span>
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: p.color }} />
                <span className={p.bankrupt ? 'text-slate-400 line-through' : 'text-white'}>
                  {p.name}
                </span>
              </div>
              <span className={p.bankrupt ? 'text-rose-400' : 'text-emerald-300'}>
                {p.bankrupt ? 'BANGKRUT' : `$${p.cash.toLocaleString()}`}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <GameButton variant="slate" size="md" onClick={returnToLobby}>
            LOBI
          </GameButton>
          <GameButton
            variant="gold"
            size="md"
            onClick={() =>
              startGame(
                game.players.map((p) => ({
                  id: p.id,
                  name: p.name,
                  isBot: p.isBot,
                  color: p.color,
                  token: p.token,
                })),
              )
            }
          >
            MAIN LAGI
          </GameButton>
        </div>
      </GamePanel>
    </GameModal>
  )
}
