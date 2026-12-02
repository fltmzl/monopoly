import { AnimatePresence, motion } from 'motion/react'
import { Bot, Flame, User } from 'lucide-react'
import { useGameStore } from '../store/gameStore'
import { GameBadge, GamePanel, TokenIcon } from './components'

export function PlayerHUD() {
  const players = useGameStore((s) => s.game.players)
  const currentPlayerIndex = useGameStore((s) => s.game.currentPlayerIndex)
  const owners = useGameStore((s) => s.game.owners)
  const phase = useGameStore((s) => s.game.phase)
  const cashPopups = useGameStore((s) => s.cashPopups)
  const playerEmotes = useGameStore((s) => s.playerEmotes)
  const setWalletPlayerId = useGameStore((s) => s.setWalletPlayerId)

  const propertyCounts: Record<string, number> = {}
  for (const ownerId of Object.values(owners)) {
    propertyCounts[ownerId] = (propertyCounts[ownerId] ?? 0) + 1
  }

  return (
    <div className="pointer-events-none fixed top-3 left-3 z-20 flex flex-col gap-2 sm:top-4 sm:left-4">
      {players.map((player, index) => {
        const isTurn = index === currentPlayerIndex && phase !== 'game_over'
        const owned = propertyCounts[player.id] ?? 0
        const popups = cashPopups.filter((p) => p.playerId === player.id)
        const emote = playerEmotes[player.id]

        return (
          <div key={player.id} className="relative">
            <button
              type="button"
              onClick={() => setWalletPlayerId(player.id)}
              title={`Lihat kartu hak milik ${player.name}`}
              className="pointer-events-auto block cursor-pointer text-left transition hover:brightness-110 active:scale-[0.98]"
            >
              <GamePanel
                glow={isTurn && !player.bankrupt ? 'gold' : 'none'}
                className={`relative flex items-center gap-2.5 rounded-2xl px-3 py-2 transition-all duration-200 ${
                  player.bankrupt
                    ? 'opacity-50 grayscale'
                    : isTurn
                      ? 'scale-[1.03]'
                      : ''
                }`}
              >
                <div
                  className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-white/40 text-white shadow-inner"
                  style={{ backgroundColor: player.color }}
                >
                  <TokenIcon shape={player.token} className="h-5 w-5 drop-shadow" />
                  <span className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-full border border-slate-900 bg-slate-800 text-[9px]">
                    {player.isBot ? (
                      <Bot className="h-2.5 w-2.5 text-sky-300" />
                    ) : (
                      <User className="h-2.5 w-2.5 text-amber-300" />
                    )}
                  </span>
                </div>

                <div className="min-w-[122px]">
                  <div className="flex items-center gap-1.5">
                    <span className="max-w-[92px] truncate font-display text-sm font-bold text-white game-text-shadow">
                      {player.name}
                    </span>
                    {isTurn && (
                      <GameBadge tone="gold" className="rounded-full px-1.5 py-0.5 text-[9px] uppercase">
                        <Flame className="h-2.5 w-2.5" />
                        Giliran
                      </GameBadge>
                    )}
                    {player.inJail && !player.bankrupt && (
                      <GameBadge tone="rose" className="rounded-full px-1.5 py-0.5 text-[9px] uppercase">
                        🔒 Penjara
                      </GameBadge>
                    )}
                    {player.bankrupt && (
                      <GameBadge tone="rose" className="rounded-full px-1.5 py-0.5 text-[9px] uppercase">
                        Kalah
                      </GameBadge>
                    )}
                  </div>

                  <div className="mt-0.5 flex items-center gap-1.5">
                    <motion.div
                      key={player.cash}
                      initial={{ scale: 1.18 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 360, damping: 20 }}
                    >
                      <GameBadge tone="dark" className="rounded-lg text-xs">
                        <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-400 ring-1 ring-amber-200" />
                        ${player.cash.toLocaleString()}
                      </GameBadge>
                    </motion.div>
                    <GameBadge tone="sky" className="rounded-lg px-1.5">
                      🏠 {owned}
                    </GameBadge>
                  </div>
                </div>
              </GamePanel>
            </button>

            {/* Floating Cash Delta Popups (+$200 / -$85) */}
            <div className="pointer-events-none absolute -top-2 right-2 z-30 flex flex-col items-end">
              <AnimatePresence>
                {popups.map((pop) => (
                  <motion.div
                    key={pop.id}
                    initial={{ opacity: 0, y: 6, scale: 0.7 }}
                    animate={{ opacity: 1, y: -18, scale: 1.05 }}
                    exit={{ opacity: 0, y: -34, scale: 0.9 }}
                    transition={{ duration: 0.85, ease: 'easeOut' }}
                    className={`rounded-full border px-2 py-0.5 font-display text-xs font-extrabold shadow-lg ${
                      pop.delta >= 0
                        ? 'border-emerald-200 bg-emerald-500 text-white'
                        : 'border-rose-200 bg-rose-600 text-white'
                    }`}
                  >
                    {pop.delta >= 0 ? `+$${pop.delta}` : `-$${Math.abs(pop.delta)}`}
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>

            {/* Comic Emote Reaction Bubble */}
            <AnimatePresence>
              {emote && (
                <motion.div
                  key={emote.id}
                  initial={{ opacity: 0, x: -8, scale: 0.75 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 8, scale: 0.85 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                  className="pointer-events-none absolute top-1/2 left-full z-30 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-2xl border-2 border-slate-900 bg-white px-2.5 py-1 font-display text-xs font-extrabold text-slate-900 shadow-lg"
                >
                  <span className="absolute top-1/2 -left-1.5 h-2.5 w-2.5 -translate-y-1/2 rotate-45 border-b-2 border-l-2 border-slate-900 bg-white" />
                  <span className="relative z-10">{emote.text}</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )
      })}
    </div>
  )
}
