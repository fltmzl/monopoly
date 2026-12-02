import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Eye, ShieldAlert, Wallet } from 'lucide-react'
import { BOARD_TILES, COLOR_GROUP_HEX, calculateTileRent, getTileById, isOwnableTile } from '../engine'
import { useGameStore } from '../store/gameStore'
import { CountryFlag, DeedCard, GameButton, GameModal, GamePanel } from './components'

export function BuyPropertyModal() {
  const game = useGameStore((s) => s.game)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const dispatchAction = useGameStore((s) => s.dispatchAction)

  const currentPlayer = game.players[game.currentPlayerIndex]
  const show = Boolean(
    !isAnimating &&
      game.phase === 'awaiting_decision' &&
      game.pendingPropertyTileId !== null &&
      currentPlayer &&
      !currentPlayer.isBot,
  )

  const tile =
    game.pendingPropertyTileId !== null ? getTileById(game.pendingPropertyTileId) : null
  const price = tile?.price ?? 0
  const remainingCash = currentPlayer ? currentPlayer.cash - price : 0
  const isLowRemaining = remainingCash < 150

  return (
    <GameModal open={show && tile !== null} maxWidthClass="max-w-xs" zIndexClass="z-40">
      {tile && currentPlayer && (
        <DeedCard
          key={tile.id}
          tile={tile}
          note={
            <GamePanel className="flex items-center justify-between gap-2 rounded-2xl border-amber-300/35 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-300/60 bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow">
                  <Wallet className="h-4 w-4" />
                </div>
                <div className="text-left leading-tight">
                  <div className="text-[10px] font-extrabold tracking-wider text-sky-200 uppercase">
                    Dompetmu
                  </div>
                  <div className="text-[10px] font-bold text-slate-300">
                    {isLowRemaining ? 'Sisa tipis!' : 'Setelah beli'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 font-display text-sm font-extrabold">
                <span className="rounded-lg bg-slate-950/70 px-2 py-0.5 text-slate-300">
                  ${currentPlayer.cash.toLocaleString()}
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-amber-300" />
                <span
                  className={`rounded-lg px-2 py-0.5 shadow-inner ${
                    isLowRemaining
                      ? 'bg-amber-400/20 text-amber-300 ring-1 ring-amber-300/50'
                      : 'bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-400/50'
                  }`}
                >
                  ${remainingCash.toLocaleString()}
                </span>
              </div>
            </GamePanel>
          }
          footer={
            <div className="grid grid-cols-2 gap-2.5">
              <GameButton
                variant="slate"
                size="md"
                onClick={() =>
                  dispatchAction({
                    type: 'SKIP_PROPERTY',
                    playerId: currentPlayer.id,
                    tileId: tile.id,
                  })
                }
              >
                LEWATI
              </GameButton>
              <GameButton
                variant="green"
                size="md"
                onClick={() =>
                  dispatchAction({
                    type: 'BUY_PROPERTY',
                    playerId: currentPlayer.id,
                    tileId: tile.id,
                  })
                }
              >
                BELI ${price}
              </GameButton>
            </div>
          }
        />
      )}
    </GameModal>
  )
}

export function TileInspector() {
  const [inspectingCard, setInspectingCard] = useState(false)
  const selectedTileId = useGameStore((s) => s.selectedTileId)
  const setSelectedTileId = useGameStore((s) => s.setSelectedTileId)
  const owners = useGameStore((s) => s.game.owners)
  const players = useGameStore((s) => s.game.players)
  const displayDice = useGameStore((s) => s.displayDice)

  const tile = selectedTileId !== null ? getTileById(selectedTileId) : null
  const ownerId = tile ? owners[tile.id] : undefined
  const owner = ownerId ? players.find((p) => p.id === ownerId) : null
  const currentRent =
    tile && ownerId
      ? calculateTileRent(tile, owners, displayDice[0] + displayDice[1])
      : tile?.baseRent

  return (
    <>
      <AnimatePresence>
        {tile && (
          <motion.div
            key={tile.id}
            initial={{ opacity: 0, y: 12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10 }}
            className="fixed bottom-24 left-3 z-20 w-60 sm:bottom-28 sm:left-4"
          >
            <GamePanel className="overflow-hidden rounded-2xl p-0 text-xs text-white">
              {tile.image && (
                <div className="relative h-24 w-full overflow-hidden">
                  <img src={tile.image} alt={tile.name} className="h-full w-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-black/30" />
                </div>
              )}
              <div className="p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {tile.isCountryHub && tile.countryCode && (
                      <CountryFlag code={tile.countryCode} className="h-5 w-7" />
                    )}
                    <div>
                      {tile.group && (
                        <span
                          className="mb-1 inline-block h-2 w-10 rounded-full"
                          style={{ backgroundColor: COLOR_GROUP_HEX[tile.group] }}
                        />
                      )}
                      <h3 className="font-display text-sm font-bold text-amber-200">
                        {tile.name}
                      </h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setInspectingCard(false)
                      setSelectedTileId(null)
                    }}
                    className="cursor-pointer rounded-lg bg-white/10 px-1.5 py-0.5 text-[10px] font-bold hover:bg-white/20"
                  >
                    ✕
                  </button>
                </div>

                <div className="mt-2 space-y-1 text-slate-200">
                  {tile.price && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Harga:</span>
                      <span className="font-bold text-amber-300">${tile.price}</span>
                    </div>
                  )}
                  {currentRent !== undefined && tile.price && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Sewa:</span>
                      <span className="font-bold text-emerald-300">
                        {tile.type === 'utility' && !owner ? '4x / 10x Dadu' : `$${currentRent}`}
                      </span>
                    </div>
                  )}
                  {tile.taxAmount && (
                    <div className="flex items-center gap-1 font-bold text-rose-300">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Bayar pajak ${tile.taxAmount}
                    </div>
                  )}
                  {tile.price && (
                    <div className="flex justify-between border-t border-white/10 pt-1">
                      <span className="text-slate-400">Pemilik:</span>
                      {owner ? (
                        <span className="font-bold" style={{ color: owner.color }}>
                          {owner.name}
                        </span>
                      ) : (
                        <span className="font-bold text-sky-300">Tersedia</span>
                      )}
                    </div>
                  )}
                </div>

                {isOwnableTile(tile) && (
                  <div className="mt-2.5">
                    <GameButton
                      variant="blue"
                      size="sm"
                      className="w-full"
                      onClick={() => setInspectingCard(true)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Lihat Kartu Hak Milik
                    </GameButton>
                  </div>
                )}
              </div>
            </GamePanel>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Physical 2-sided Card Preview Modal when inspecting any board tile */}
      <GameModal
        open={Boolean(tile && inspectingCard && isOwnableTile(tile))}
        maxWidthClass="max-w-xs"
        zIndexClass="z-40"
        onBackdropClick={() => setInspectingCard(false)}
      >
        {tile && (
          <DeedCard
            key={`inspect-${tile.id}`}
            tile={tile}
            activeRent={
              ownerId
                ? tile.type === 'utility'
                  ? BOARD_TILES.filter((t) => t.type === 'utility' && owners[t.id] === ownerId)
                      .length >= 2
                    ? '10x Dadu'
                    : '4x Dadu'
                  : currentRent
                : undefined
            }
            note={
              owner ? (
                <span>
                  Dimiliki oleh <strong style={{ color: owner.color }}>{owner.name}</strong>
                </span>
              ) : (
                'Belum dimiliki — tersedia untuk dibeli!'
              )
            }
            footer={
              <GameButton
                variant="slate"
                size="md"
                className="w-full"
                onClick={() => setInspectingCard(false)}
              >
                TUTUP
              </GameButton>
            }
          />
        )}
      </GameModal>
    </>
  )
}
