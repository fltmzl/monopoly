import { useState } from 'react'
import { Building2, Home, Sparkles, Wallet, X } from 'lucide-react'
import {
  BOARD_TILES,
  COLOR_GROUP_HEX,
  calculateTileRent,
} from '../engine'
import type { ColorGroup, Tile } from '../engine'
import { useGameStore } from '../store/gameStore'
import {
  CountryFlag,
  DeedCard,
  GameBadge,
  GameButton,
  GameModal,
  GamePanel,
  PropertyManageButtons,
  TokenIcon,
} from './components'

function isGroupComplete(owners: Record<number, string>, ownerId: string, group?: ColorGroup): boolean {
  if (!group) return false
  const groupTiles = BOARD_TILES.filter((t) => t.group === group)
  return groupTiles.length > 0 && groupTiles.every((t) => owners[t.id] === ownerId)
}

export function PropertyWalletModal() {
  const [inspectTile, setInspectTile] = useState<Tile | null>(null)
  const walletPlayerId = useGameStore((s) => s.walletPlayerId)
  const setWalletPlayerId = useGameStore((s) => s.setWalletPlayerId)
  const players = useGameStore((s) => s.game.players)
  const owners = useGameStore((s) => s.game.owners)
  const houses = useGameStore((s) => s.game.houses)
  const mortgaged = useGameStore((s) => s.game.mortgaged)
  const rentBoostByPlayer = useGameStore((s) => s.game.rentBoostByPlayer ?? {})
  const phase = useGameStore((s) => s.game.phase)
  const pendingDebt = useGameStore((s) => s.game.pendingDebt)

  const player = players.find((p) => p.id === walletPlayerId) ?? null
  const ownedTiles = player
    ? BOARD_TILES.filter((t) => owners[t.id] === player.id)
    : []

  const completeGroups = new Set<ColorGroup>()
  if (player) {
    for (const tile of ownedTiles) {
      if (tile.group && isGroupComplete(owners, player.id, tile.group)) {
        completeGroups.add(tile.group)
      }
    }
  }

  const closeModal = () => {
    setInspectTile(null)
    setWalletPlayerId(null)
  }

  return (
    <>
      <GameModal
        open={Boolean(player && !inspectTile)}
        maxWidthClass="max-w-xl"
        zIndexClass="z-40"
        onBackdropClick={closeModal}
      >
        {player && (
          <GamePanel className="overflow-hidden p-5">
            {/* Player Switcher Tabs */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {players.map((p) => {
                  const count = BOARD_TILES.filter((t) => owners[t.id] === p.id).length
                  const active = p.id === player.id
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setWalletPlayerId(p.id)}
                      className={`flex cursor-pointer items-center gap-1.5 rounded-xl border-2 px-2.5 py-1 font-display text-xs font-bold transition ${
                        active
                          ? 'border-amber-300 bg-amber-400 text-slate-950 shadow'
                          : 'border-white/15 bg-slate-900/80 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-white/60"
                        style={{ backgroundColor: p.color }}
                      />
                      <span>{p.name}</span>
                      <span className="opacity-75">({count})</span>
                    </button>
                  )
                })}
              </div>

              <button
                type="button"
                onClick={closeModal}
                className="cursor-pointer rounded-xl border border-white/20 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Active Player Wallet Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-slate-950/60 px-4 py-3">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-white/40 text-white shadow"
                  style={{ backgroundColor: player.color }}
                >
                  <TokenIcon shape={player.token} className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-lg font-extrabold text-white">
                      Dompet Kartu {player.name}
                    </h2>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-xs font-bold text-sky-200">
                    <span>Uang: ${player.cash.toLocaleString()}</span>
                    <span>•</span>
                    <span>{ownedTiles.length} Properti</span>
                    {completeGroups.size > 0 && (
                      <>
                        <span>•</span>
                        <span className="text-amber-300">
                          {completeGroups.size} Komplek Penuh (2x Sewa)
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
              {phase === 'awaiting_debt_settlement' &&
                pendingDebt &&
                pendingDebt.playerId === player.id && (
                  <div
                    className={`rounded-xl border px-3 py-1.5 text-right text-xs font-extrabold ${
                      player.cash >= pendingDebt.amount
                        ? 'border-emerald-400/50 bg-emerald-950/50 text-emerald-300'
                        : 'border-rose-400/50 bg-rose-950/50 text-rose-200'
                    }`}
                  >
                    <div>Tagihan: ${pendingDebt.amount.toLocaleString()}</div>
                    <div className="text-[10px]">
                      {player.cash >= pendingDebt.amount
                        ? 'Dana Cukup! Tutup untuk Bayar'
                        : `Kurang $${(pendingDebt.amount - player.cash).toLocaleString()} — Klik kartu untuk jual/gadai`}
                    </div>
                  </div>
                )}
            </div>

            {/* Owned Cards Grid */}
            <div className="mt-4 max-h-[55vh] overflow-y-auto pr-1">
              {ownedTiles.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-slate-950/35 py-10 text-center">
                  <Wallet className="h-9 w-9 text-slate-500" />
                  <p className="mt-2 font-display text-sm font-bold text-slate-300">
                    Belum ada Kartu Hak Milik
                  </p>
                  <p className="text-xs text-slate-400">
                    Beli negara, tempat ikonik, atau bandara saat mendarat!
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {ownedTiles.map((tile) => {
                    const color = tile.group
                      ? COLOR_GROUP_HEX[tile.group]
                      : tile.type === 'railroad'
                        ? '#d694ff'
                        : '#0ea5e9'
                    const fullSet = isGroupComplete(owners, player.id, tile.group)
                    const utilityCount = BOARD_TILES.filter(
                      (t) => t.type === 'utility' && owners[t.id] === player.id,
                    ).length
                    const level = houses[tile.id] ?? 0
                    const isMortgaged = Boolean(mortgaged[tile.id])
                    const activeRentLabel = isMortgaged
                      ? '$0'
                      : tile.type === 'utility'
                        ? utilityCount >= 2
                          ? '10x Dadu'
                          : '4x Dadu'
                        : `$${calculateTileRent(tile, owners, 7, houses, mortgaged, rentBoostByPlayer)}`

                    return (
                      <button
                        key={tile.id}
                        type="button"
                        onClick={() => setInspectTile(tile)}
                        className="group relative cursor-pointer overflow-hidden rounded-2xl border-2 border-white/80 bg-white p-1 text-left shadow-md transition hover:-translate-y-0.5 hover:border-yellow-300"
                      >
                        <div
                          className="relative flex h-32 flex-col justify-between overflow-hidden rounded-xl p-2 text-white"
                          style={{ backgroundColor: color }}
                        >
                          {tile.image && (
                            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] overflow-hidden">
                              <img
                                src={tile.image}
                                alt={tile.name}
                                className="h-full w-full object-cover"
                                style={{
                                  maskImage:
                                    'linear-gradient(to bottom, transparent 0%, transparent 6%, black 52%)',
                                  WebkitMaskImage:
                                    'linear-gradient(to bottom, transparent 0%, transparent 6%, black 52%)',
                                }}
                              />
                            </div>
                          )}

                          <div className="relative z-10 flex items-start justify-between gap-1">
                            <span
                              className={`font-display text-xs leading-tight font-extrabold ${
                                tile.group === 'yellow' || tile.type === 'railroad'
                                  ? 'text-slate-900'
                                  : 'text-white game-text-shadow'
                              }`}
                            >
                              {tile.name}
                            </span>
                            {tile.isCountryHub && tile.countryCode && (
                              <CountryFlag code={tile.countryCode} className="h-3.5 w-5" />
                            )}
                          </div>

                          <div className="relative z-10 flex items-end justify-between gap-1">
                            <span className="rounded-lg bg-slate-950/80 px-2 py-0.5 font-display text-xs font-extrabold text-amber-300">
                              Sewa {activeRentLabel}
                            </span>
                            {isMortgaged ? (
                              <span className="rounded-md bg-rose-600 px-1.5 py-0.5 text-[9px] font-black text-white shadow">
                                Gadai
                              </span>
                            ) : level >= 5 ? (
                              <span className="inline-flex items-center gap-0.5 rounded-md bg-rose-600 px-1.5 py-0.5 text-[9px] font-black text-amber-200 shadow">
                                <Building2 className="h-2.5 w-2.5" />
                                Hotel
                              </span>
                            ) : level >= 1 ? (
                              <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[9px] font-black text-white shadow">
                                <Home className="h-2.5 w-2.5" />
                                {level}
                              </span>
                            ) : (
                              fullSet && (
                                <GameBadge
                                  tone="gold"
                                  className="px-1.5 py-0.5 text-[9px] uppercase"
                                >
                                  <Sparkles className="h-2.5 w-2.5" />
                                  2x
                                </GameBadge>
                              )
                            )}
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </GamePanel>
        )}
      </GameModal>

      {/* Full 2-Sided Card Preview from Wallet */}
      <GameModal
        open={Boolean(player && inspectTile)}
        maxWidthClass="max-w-[345px] sm:max-w-[355px]"
        zIndexClass="z-50"
        onBackdropClick={() => setInspectTile(null)}
      >
        {player && inspectTile && (
          <DeedCard
            key={`wallet-${inspectTile.id}`}
            tile={inspectTile}
            houseLevel={houses[inspectTile.id] ?? 0}
            mortgaged={Boolean(mortgaged[inspectTile.id])}
            activeRent={
              mortgaged[inspectTile.id]
                ? 0
                : inspectTile.type === 'utility'
                  ? BOARD_TILES.filter((t) => t.type === 'utility' && owners[t.id] === player.id)
                      .length >= 2
                    ? '10x Dadu'
                    : '4x Dadu'
                  : calculateTileRent(inspectTile, owners, 7, houses, mortgaged, rentBoostByPlayer)
            }
            note={
              <span>
                Pemilik: <strong style={{ color: player.color }}>{player.name}</strong>
                {mortgaged[inspectTile.id] && (
                  <span className="ml-1.5 text-rose-300">• Tergadai</span>
                )}
              </span>
            }
            footer={
              <div className="space-y-2">
                <PropertyManageButtons tile={inspectTile} />
                <GameButton
                  variant="slate"
                  size="md"
                  className="w-full"
                  onClick={() => setInspectTile(null)}
                >
                  KEMBALI KE DOMPET
                </GameButton>
              </div>
            }
          />
        )}
      </GameModal>
    </>
  )
}
