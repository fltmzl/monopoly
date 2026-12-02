import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Bug, Dices, Lock, Navigation, Sparkles, Wallet, X } from 'lucide-react'
import { BOARD_TILES, COLOR_GROUP_HEX, JAIL_TILE_ID } from '../engine'
import type { ColorGroup } from '../engine'
import { useGameStore } from '../store/gameStore'
import { GameButton, GamePanel, GamePillButton } from './components'

const GROUP_LABELS: { value: ColorGroup; label: string }[] = [
  { value: 'brown', label: 'Vietnam (Cokelat)' },
  { value: 'lightBlue', label: 'Thailand (Biru Muda)' },
  { value: 'pink', label: 'Malaysia (Pink)' },
  { value: 'orange', label: 'Indonesia (Oranye)' },
  { value: 'red', label: 'Tiongkok (Merah)' },
  { value: 'yellow', label: 'Korea (Kuning)' },
  { value: 'green', label: 'Jepang (Hijau)' },
  { value: 'darkBlue', label: 'Singapura (Biru Tua)' },
]

export function DevPanel() {
  const [open, setOpen] = useState(false)
  const [d1, setD1] = useState(2)
  const [d2, setD2] = useState(2)
  const [targetTileId, setTargetTileId] = useState(30)
  const [targetGroup, setTargetGroup] = useState<ColorGroup>('orange')

  const game = useGameStore((s) => s.game)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const dispatchAction = useGameStore((s) => s.dispatchAction)
  const devSetCash = useGameStore((s) => s.devSetCash)
  const devTeleportToTile = useGameStore((s) => s.devTeleportToTile)
  const devRollToTile = useGameStore((s) => s.devRollToTile)
  const devGrantColorGroup = useGameStore((s) => s.devGrantColorGroup)

  const currentPlayer = game.players[game.currentPlayerIndex]
  const canRollNow =
    !isAnimating &&
    game.phase === 'awaiting_roll' &&
    Boolean(currentPlayer && !currentPlayer.bankrupt)

  return (
    <div className="pointer-events-none fixed top-14 right-3 z-30 flex flex-col items-end gap-2 sm:top-16 sm:right-4">
      <GamePillButton
        tone="amber"
        active={open}
        title="Buka Panel Simulasi Dev"
        onClick={() => setOpen((v) => !v)}
      >
        <Bug className="h-3.5 w-3.5" />
        DEV
      </GamePillButton>

      <AnimatePresence>
        {open && currentPlayer && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.95 }}
            className="pointer-events-auto w-76"
          >
            <GamePanel className="space-y-3 rounded-2xl border-amber-300/45 p-3.5 text-xs text-white">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <div>
                  <div className="font-display text-sm font-extrabold text-amber-300">
                    Panel Simulasi Dev
                  </div>
                  <div className="text-[10px] font-bold text-slate-300">
                    Aktif: <span style={{ color: currentPlayer.color }}>{currentPlayer.name}</span>{' '}
                    (#{currentPlayer.position})
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="cursor-pointer rounded-lg bg-white/10 p-1 hover:bg-white/20"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* 1. Manual Dice Control */}
              <div className="space-y-2 rounded-xl border border-white/10 bg-slate-950/55 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 font-extrabold text-sky-200 uppercase">
                    <Dices className="h-3.5 w-3.5 text-amber-300" />
                    Kontrol Dadu
                  </span>
                  <div className="flex gap-1">
                    {[
                      [1, 1],
                      [6, 6],
                      [3, 4],
                    ].map(([a, b]) => (
                      <button
                        key={`${a}-${b}`}
                        type="button"
                        onClick={() => {
                          setD1(a)
                          setD2(b)
                        }}
                        className="cursor-pointer rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-slate-700"
                      >
                        {a}+{b}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'Dadu 1', val: d1, set: setD1 },
                    { label: 'Dadu 2', val: d2, set: setD2 },
                  ].map((item) => (
                    <label key={item.label} className="space-y-1">
                      <span className="block text-[10px] font-bold text-slate-400">
                        {item.label}
                      </span>
                      <select
                        value={item.val}
                        onChange={(e) => item.set(Number(e.target.value))}
                        className="w-full cursor-pointer rounded-lg border border-white/15 bg-slate-900 px-2 py-1 font-display text-xs font-bold text-white outline-none"
                      >
                        {[1, 2, 3, 4, 5, 6].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>

                <GameButton
                  variant="gold"
                  size="sm"
                  className="w-full"
                  disabled={!canRollNow}
                  onClick={() =>
                    dispatchAction({
                      type: 'ROLL_DICE',
                      playerId: currentPlayer.id,
                      forcedDice: [d1, d2],
                    })
                  }
                >
                  Lempar ({d1} + {d2} = {d1 + d2})
                </GameButton>
              </div>

              {/* 2. Jump / Roll to Specific Tile */}
              <div className="space-y-2 rounded-xl border border-white/10 bg-slate-950/55 p-2.5">
                <span className="flex items-center gap-1 font-extrabold text-sky-200 uppercase">
                  <Navigation className="h-3.5 w-3.5 text-emerald-300" />
                  Menuju Petak Target
                </span>

                <select
                  value={targetTileId}
                  onChange={(e) => setTargetTileId(Number(e.target.value))}
                  className="w-full cursor-pointer rounded-lg border border-white/15 bg-slate-900 px-2 py-1.5 text-xs font-bold text-white outline-none"
                >
                  {BOARD_TILES.map((t) => (
                    <option key={t.id} value={t.id}>
                      #{t.id} — {t.name}
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-2 gap-1.5">
                  <GameButton
                    variant="green"
                    size="sm"
                    disabled={!canRollNow}
                    onClick={() => void devRollToTile(targetTileId)}
                  >
                    Lempar ke Petak
                  </GameButton>
                  <GameButton
                    variant="slate"
                    size="sm"
                    disabled={isAnimating}
                    onClick={() => devTeleportToTile(currentPlayer.id, targetTileId)}
                  >
                    Teleport
                  </GameButton>
                </div>
              </div>

              {/* 3. Quick Cash & Jail Toggles */}
              <div className="space-y-1.5 rounded-xl border border-white/10 bg-slate-950/55 p-2.5">
                <span className="flex items-center gap-1 font-extrabold text-sky-200 uppercase">
                  <Wallet className="h-3.5 w-3.5 text-amber-300" />
                  Uang & Penjara
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => devSetCash(currentPlayer.id, currentPlayer.cash + 500)}
                    className="cursor-pointer rounded-lg border border-emerald-400/35 bg-emerald-500/20 py-1 text-[11px] font-extrabold text-emerald-200 hover:bg-emerald-500/30"
                  >
                    +$500
                  </button>
                  <button
                    type="button"
                    onClick={() => devSetCash(currentPlayer.id, 30)}
                    className="cursor-pointer rounded-lg border border-rose-400/35 bg-rose-500/20 py-1 text-[11px] font-extrabold text-rose-200 hover:bg-rose-500/30"
                  >
                    Set $30
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      devTeleportToTile(currentPlayer.id, JAIL_TILE_ID, !currentPlayer.inJail)
                    }
                    className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-amber-400/35 bg-amber-500/20 py-1 text-[11px] font-extrabold text-amber-200 hover:bg-amber-500/30"
                  >
                    <Lock className="h-3 w-3" />
                    {currentPlayer.inJail ? 'Bebas' : 'Penjara'}
                  </button>
                </div>
              </div>

              {/* 4. Grant Complete Complex */}
              <div className="space-y-1.5 rounded-xl border border-white/10 bg-slate-950/55 p-2.5">
                <span className="flex items-center gap-1 font-extrabold text-sky-200 uppercase">
                  <Sparkles className="h-3.5 w-3.5 text-yellow-300" />
                  Klaim 1 Komplek (2x Sewa)
                </span>
                <div className="flex gap-1.5">
                  <select
                    value={targetGroup}
                    onChange={(e) => setTargetGroup(e.target.value as ColorGroup)}
                    className="min-w-0 flex-1 cursor-pointer rounded-lg border border-white/15 bg-slate-900 px-2 py-1 text-xs font-bold text-white outline-none"
                    style={{ borderLeft: `6px solid ${COLOR_GROUP_HEX[targetGroup]}` }}
                  >
                    {GROUP_LABELS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                  <GameButton
                    variant="blue"
                    size="sm"
                    onClick={() => devGrantColorGroup(currentPlayer.id, targetGroup)}
                  >
                    Klaim
                  </GameButton>
                </div>
              </div>
            </GamePanel>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
