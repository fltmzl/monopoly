import { useEffect, useState } from 'react'
import { Bot, Gavel, Maximize2, Minimize2, SkipForward } from 'lucide-react'
import { AUCTION_MIN_STEP, COLOR_GROUP_HEX, getTileById } from '../engine'
import { isPlayerControlledLocally, useGameStore } from '../store/gameStore'
import { CountryFlag, GameBadge, GameButton, GameModal, GamePanel } from './components'

export function AuctionModal() {
  const config = useGameStore((s) => s.game.config)
  const phase = useGameStore((s) => s.game.phase)
  const auction = useGameStore((s) => s.game.auction)
  const players = useGameStore((s) => s.game.players)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const dispatchAction = useGameStore((s) => s.dispatchAction)

  const [minimized, setMinimized] = useState(false)

  const open = Boolean(!isAnimating && phase === 'awaiting_auction' && auction)
  const tile = auction ? getTileById(auction.tileId, config) : null

  useEffect(() => {
    if (!open) setMinimized(false)
  }, [open, auction?.tileId])
  const currentBidder = auction ? players[auction.currentBidderIndex] : null
  const highestBidder =
    auction?.highestBidderId ? players.find((p) => p.id === auction.highestBidderId) : null

  const minBid = auction
    ? auction.highestBidderId
      ? auction.highestBid + AUCTION_MIN_STEP
      : AUCTION_MIN_STEP
    : AUCTION_MIN_STEP

  const accentColor = tile?.group
    ? COLOR_GROUP_HEX[tile.group]
    : tile?.type === 'railroad'
      ? '#d694ff'
      : tile?.type === 'toll_bridge'
        ? '#0f766e'
        : tile?.type === 'commercial_hub'
          ? '#be185d'
          : tile?.type === 'monument'
            ? '#b45309'
            : '#0ea5e9'

  const isHumanBidder = isPlayerControlledLocally(playMode, localPlayerId, currentBidder)

  if (open && minimized && auction && tile && currentBidder) {
    return (
      <div className="pointer-events-auto fixed inset-x-2 bottom-28 z-30 w-auto sm:inset-x-auto sm:top-1/2 sm:right-5 sm:bottom-auto sm:w-84 sm:-translate-y-1/2">
        <GamePanel
          glow="gold"
          className="border-2 border-amber-300/75 p-3.5 text-white shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <Gavel className="h-4 w-4 shrink-0 text-amber-300" />
              <span className="truncate font-display text-xs font-extrabold text-amber-300 uppercase">
                Lelang: {tile.name}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMinimized(false)}
              title="Perbesar panel lelang"
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-400/20 px-2 py-1 text-[10px] font-extrabold text-amber-200 hover:bg-amber-400/30"
            >
              <Maximize2 className="h-3 w-3" />
              <span>BUKA</span>
            </button>
          </div>

          <div className="mb-2.5 flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 px-2.5 py-1.5 text-xs font-bold">
            <span className="text-slate-300">Tawaran Tertinggi:</span>
            <span className="font-display font-black text-emerald-300">
              ${auction.highestBid}
            </span>
          </div>

          {isHumanBidder ? (
            <div className="grid grid-cols-2 gap-1.5">
              <GameButton
                variant="slate"
                size="sm"
                onClick={() =>
                  dispatchAction({
                    type: 'PASS_AUCTION',
                    playerId: currentBidder.id,
                  })
                }
              >
                MUNDUR
              </GameButton>
              <GameButton
                variant="green"
                size="sm"
                disabled={currentBidder.cash < minBid}
                onClick={() =>
                  dispatchAction({
                    type: 'PLACE_BID',
                    playerId: currentBidder.id,
                    amount: minBid,
                  })
                }
              >
                Tawar ${minBid}
              </GameButton>
            </div>
          ) : (
            <div className="text-center text-[11px] font-bold text-sky-200">
              Menunggu {currentBidder.name}...
            </div>
          )}
        </GamePanel>
      </div>
    )
  }

  return (
    <GameModal open={open && tile !== null} maxWidthClass="max-w-md" zIndexClass="z-40">
      {auction && tile && currentBidder && (
        <GamePanel className="flex max-h-[88dvh] flex-col overflow-hidden border-2 border-amber-300/60 p-4 text-white short:max-h-[90dvh] short:p-3.5 sm:p-5">
          <div className="mb-3 flex shrink-0 items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/60 bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow">
                <Gavel className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-black tracking-widest text-amber-300 uppercase">
                  Lelang Properti
                </div>
                <h2 className="truncate font-display text-lg leading-tight font-extrabold text-white">
                  {tile.name}
                </h2>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMinimized(true)}
                title="Kecilkan panel ke kanan agar bisa lihat papan 3D dulu"
                className="flex cursor-pointer items-center gap-1 rounded-xl border border-sky-300/40 bg-sky-500/20 px-2 py-1.5 text-[11px] font-extrabold text-sky-200 hover:bg-sky-500/30"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                <span>Cek Papan</span>
              </button>
              <GameBadge tone="gold" className="hidden text-xs sm:inline-flex">
                Nilai ${tile.price ?? 0}
              </GameBadge>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto pr-1">

          {/* Tile preview strip */}
          <div className="mb-3 flex items-center gap-3 rounded-2xl border border-white/15 bg-slate-950/60 p-2.5">
            <div
              className="h-14 w-20 shrink-0 overflow-hidden rounded-xl border border-white/25"
              style={{ backgroundColor: accentColor }}
            >
              {tile.image && (
                <img src={tile.image} alt={tile.name} className="h-full w-full object-cover" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                {tile.isCountryHub && tile.countryCode && (
                  <CountryFlag code={tile.countryCode} className="h-4 w-6" />
                )}
                <span className="truncate font-display text-sm font-bold text-white">
                  {tile.name}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap gap-2 text-xs font-bold text-slate-300">
                <span>Sewa dasar: ${tile.baseRent ?? 25}</span>
                <span>•</span>
                <span>Min naik: +${AUCTION_MIN_STEP}</span>
              </div>
            </div>
          </div>

          {/* Highest Bid Status */}
          <div className="mb-3 flex items-center justify-between rounded-2xl border border-emerald-400/35 bg-emerald-950/40 px-4 py-2.5">
            <div>
              <div className="text-[10px] font-extrabold tracking-wider text-emerald-300 uppercase">
                Tawaran Tertinggi
              </div>
              <div className="text-xs font-bold text-slate-200">
                {highestBidder ? (
                  <span style={{ color: highestBidder.color }}>{highestBidder.name}</span>
                ) : (
                  'Belum ada penawar'
                )}
              </div>
            </div>
            <div className="font-display text-3xl font-extrabold text-amber-300 game-text-shadow">
              ${auction.highestBid}
            </div>
          </div>

          {/* Bidders List */}
          <div className="mb-4 grid grid-cols-2 gap-1.5">
            {players.map((p, idx) => {
              const passed = p.bankrupt || auction.passedPlayerIds.includes(p.id)
              const activeTurn = idx === auction.currentBidderIndex && !passed
              const isLeader = auction.highestBidderId === p.id
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between rounded-xl border px-2.5 py-1.5 text-xs ${
                    activeTurn
                      ? 'border-amber-300 bg-amber-400/20 ring-1 ring-amber-300/60'
                      : passed
                        ? 'border-white/10 bg-slate-950/40 opacity-45'
                        : 'border-white/15 bg-slate-900/70'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="truncate font-bold">{p.name}</span>
                  </div>
                  <span className="ml-1 shrink-0 text-[10px] font-extrabold">
                    {p.bankrupt
                      ? 'Bangkrut'
                      : passed
                        ? 'Mundur'
                        : isLeader
                          ? 'Memimpin'
                          : `$${p.cash}`}
                  </span>
                </div>
              )
            })}
          </div>

          {/* Bidder Controls */}
          {isHumanBidder ? (
            <div className="space-y-2">
              <div className="text-center text-xs font-extrabold text-amber-200">
                Giliranmu menawar! (Saldo: ${currentBidder.cash.toLocaleString()})
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[minBid, minBid + 20, minBid + 50].map((amt) => (
                  <GameButton
                    key={amt}
                    variant="green"
                    size="sm"
                    disabled={currentBidder.cash < amt}
                    onClick={() =>
                      dispatchAction({
                        type: 'PLACE_BID',
                        playerId: currentBidder.id,
                        amount: amt,
                      })
                    }
                  >
                    Tawar ${amt}
                  </GameButton>
                ))}
              </div>
              <GameButton
                variant="slate"
                size="md"
                className="w-full"
                onClick={() =>
                  dispatchAction({
                    type: 'PASS_AUCTION',
                    playerId: currentBidder.id,
                  })
                }
              >
                <SkipForward className="h-4 w-4" />
                MUNDUR DARI LELANG
              </GameButton>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-sky-400/35 bg-sky-950/40 py-3 text-xs font-extrabold text-sky-200">
              <Bot className="h-4 w-4 animate-bounce text-sky-300" />
              <span>{currentBidder.name} sedang mempertimbangkan penawaran...</span>
            </div>
          )}
          </div>
        </GamePanel>
      )}
    </GameModal>
  )
}
