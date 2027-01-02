import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Crown, Gavel, Maximize2, Minimize2, Plane, Sparkles, TrendingDown, TrendingUp } from 'lucide-react'
import {
  COLOR_GROUP_HEX,
  DEFAULT_GAME_CONFIG,
  calculateTileRent,
  getBoardSize,
  getBoardTiles,
  getTileById,
  getTileSideIndex,
  isOwnableTile,
  isTeammate,
  isTileLockedByCountryBuyFirst,
  matchesTileSearchQuery,
} from '../engine'
import { isPlayerControlledLocally, useGameStore } from '../store/gameStore'
import {
  GameBadge,
  GameButton,
  GameModal,
  GamePanel,
  ModalSearchInput,
} from './components'

const SIDE_NAMES: Record<0 | 1 | 2 | 3, string> = {
  0: 'Sisi 1 (Bawah: MULAI → Penjara)',
  1: 'Sisi 2 (Kiri: Penjara → Transit)',
  2: 'Sisi 3 (Atas: Transit → Masuk Penjara)',
  3: 'Sisi 4 (Kanan: Masuk Penjara → MULAI)',
}

export function SpecialTileActionModal() {
  const game = useGameStore((s) => s.game)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const dispatchAction = useGameStore((s) => s.dispatchAction)

  const [selectedTileId, setSelectedTileId] = useState<number | null>(null)
  const [selectedSide, setSelectedSide] = useState<0 | 1 | 2 | 3>(0)
  const [economyMode, setEconomyMode] = useState<'boom' | 'recession'>('boom')
  const [searchQuery, setSearchQuery] = useState('')
  const deferredSearchQuery = useDeferredValue(searchQuery)
  const [minimized, setMinimized] = useState(false)

  const pending = game.pendingSpecialAction
  const config = game.config ?? DEFAULT_GAME_CONFIG
  const boardTiles = getBoardTiles(config)
  const boardSize = getBoardSize(config)

  const actor = pending ? (game.players.find((p) => p.id === pending.playerId) ?? null) : null
  const show = Boolean(
    !isAnimating &&
      game.phase === 'awaiting_special_action' &&
      pending &&
      actor &&
      isPlayerControlledLocally(playMode, localPlayerId, actor),
  )

  const festivalCandidates = useMemo(() => {
    if (!actor || pending?.kind !== 'festival_zone') return []
    return boardTiles.filter((t) => {
      if (!isOwnableTile(t)) return false
      const oid = game.owners[t.id]
      if (!oid) return false
      if (oid !== actor.id && !isTeammate(game, actor.id, oid)) return false
      const ownerName = game.players.find((p) => p.id === oid)?.name
      return matchesTileSearchQuery(t, deferredSearchQuery, ownerName)
    })
  }, [actor, boardTiles, game, pending?.kind, deferredSearchQuery])

  const auctionCandidates = useMemo(() => {
    if (!actor || pending?.kind !== 'global_auction') return []
    return boardTiles.filter((t) => {
      if (!isOwnableTile(t) || game.owners[t.id]) return false
      if (isTileLockedByCountryBuyFirst(t, game.owners, config.countryBuyFirst, config)) {
        return false
      }
      return matchesTileSearchQuery(t, deferredSearchQuery)
    })
  }, [actor, boardTiles, config, game.owners, pending?.kind, deferredSearchQuery])

  const airportCandidates = useMemo(() => {
    if (!actor || pending?.kind !== 'airport_teleport') return []
    return boardTiles.filter(
      (t) =>
        t.type === 'railroad' &&
        t.id !== pending.tileId &&
        game.owners[t.id] === actor.id,
    )
  }, [actor, boardTiles, game.owners, pending?.kind, pending?.tileId])

  const sideStats = useMemo(() => {
    return ([0, 1, 2, 3] as const).map((sideIndex) => {
      const sideTiles = boardTiles.filter(
        (t) => getTileSideIndex(t.id, boardSize) === sideIndex && isOwnableTile(t),
      )
      const ownCount = actor
        ? sideTiles.filter((t) => {
            const oid = game.owners[t.id]
            return oid === actor.id || (oid ? isTeammate(game, actor.id, oid) : false)
          }).length
        : 0
      const oppCount = actor
        ? sideTiles.filter((t) => {
            const oid = game.owners[t.id]
            return Boolean(oid && oid !== actor.id && !isTeammate(game, actor.id, oid))
          }).length
        : 0
      return { sideIndex, ownCount, oppCount, totalOwnable: sideTiles.length }
    })
  }, [actor, boardSize, boardTiles, game])

  useEffect(() => {
    if (!show || !pending) {
      setMinimized(false)
      setSearchQuery('')
      setSelectedTileId(null)
      return
    }
    if (pending.kind === 'festival_zone') {
      setSelectedTileId(festivalCandidates[0]?.id ?? null)
    } else if (pending.kind === 'global_auction') {
      setSelectedTileId(auctionCandidates[0]?.id ?? null)
    } else if (pending.kind === 'airport_teleport') {
      setSelectedTileId(airportCandidates[0]?.id ?? null)
    } else if (pending.kind === 'district_economy') {
      setSelectedSide(0)
      setEconomyMode('boom')
    }
  }, [show, pending?.kind, pending?.tileId])

  if (!show || !pending || !actor) return null

  const sourceTile = getTileById(pending.tileId, config)

  if (minimized) {
    return (
      <div className="pointer-events-auto fixed inset-x-2 bottom-28 z-30 w-auto sm:inset-x-auto sm:top-1/2 sm:right-5 sm:bottom-auto sm:w-84 sm:-translate-y-1/2">
        <GamePanel glow="gold" className="border-2 border-amber-300/75 p-3.5 text-white shadow-2xl">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="truncate font-display text-xs font-extrabold text-amber-300 uppercase">
              {sourceTile.name}
            </span>
            <button
              type="button"
              onClick={() => setMinimized(false)}
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-400/20 px-2 py-1 text-[10px] font-extrabold text-amber-200 hover:bg-amber-400/30"
            >
              <Maximize2 className="h-3 w-3" />
              <span>BUKA</span>
            </button>
          </div>
          <GameButton
            variant="slate"
            size="sm"
            className="w-full"
            onClick={() => void dispatchAction({ type: 'SKIP_SPECIAL_ACTION', playerId: actor.id })}
          >
            LEWATI
          </GameButton>
        </GamePanel>
      </div>
    )
  }

  return (
    <GameModal open={show} maxWidthClass="max-w-lg" zIndexClass="z-40">
      <GamePanel glow="gold" className="flex max-h-[88dvh] flex-col overflow-hidden p-4 short:max-h-[90dvh] short:p-3.5 text-white sm:p-5">
        <div className="mb-3 short:mb-2 flex shrink-0 items-start justify-between gap-2 border-b border-white/10 pb-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="flex h-10 w-10 short:h-8 short:w-8 items-center justify-center rounded-xl border border-amber-200/70 bg-gradient-to-b from-amber-300 to-orange-500 text-slate-950 shadow">
              {pending.kind === 'festival_zone' ? (
                <Sparkles className="h-5 w-5" />
              ) : pending.kind === 'global_auction' ? (
                <Gavel className="h-5 w-5" />
              ) : pending.kind === 'district_economy' ? (
                <TrendingUp className="h-5 w-5" />
              ) : pending.kind === 'airport_teleport' ? (
                <Plane className="h-5 w-5" />
              ) : (
                <Crown className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 className="font-display text-lg short:text-base font-extrabold text-amber-300">
                {pending.kind === 'festival_zone'
                  ? 'Zona Festival (Sewa 1.5×)'
                  : pending.kind === 'global_auction'
                    ? 'Balai Lelang Global'
                    : pending.kind === 'district_economy'
                      ? 'Zona Ekonomi Wilayah'
                      : pending.kind === 'airport_teleport'
                        ? 'Bandara — Penerbangan Langsung'
                        : 'Monumen Dunia — Buyout'}
              </h2>
              <p className="text-[11px] font-semibold text-sky-200">
                {pending.kind === 'festival_zone'
                  ? 'Pilih 1 properti milikmu/tim untuk menjadi Kota Festival (Sewa 1.5× lipat).'
                  : pending.kind === 'global_auction'
                    ? 'Pilih 1 petak kosong di seluruh papan untuk langsung dilelang sekarang!'
                    : pending.kind === 'district_economy'
                      ? 'Tentukan 1 sisi papan & efek ekonomi (+50% Boom atau -50% Resesi) selama 4 putaran.'
                      : pending.kind === 'airport_teleport'
                        ? `Kamu singgah di ${sourceTile.name}. Pilih tetap di sini atau terbang langsung ke bandara lain milikmu!`
                        : 'Kamu mendarat & sudah membayar sewa Monumen! Mau beli alih paksa seharga 1,5× harga sekarang?'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMinimized(true)}
            title="Kecilkan panel untuk melihat papan 3D"
            className="flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-sky-300/40 bg-sky-500/20 px-2 py-1.5 text-[11px] font-extrabold text-sky-200 hover:bg-sky-500/30"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>Cek Papan</span>
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">

        {(pending.kind === 'festival_zone' || pending.kind === 'global_auction') && (
          <div className="space-y-3">
            <ModalSearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Cari nama petak, komplek, atau pemilik..."
            />

            {(() => {
              const list = pending.kind === 'festival_zone' ? festivalCandidates : auctionCandidates
              const activeSelectedId = list.some((t) => t.id === selectedTileId)
                ? selectedTileId
                : (list[0]?.id ?? null)

              if (list.length === 0) {
                return (
                  <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 text-center text-xs font-bold text-slate-300">
                    {pending.kind === 'festival_zone'
                      ? 'Kamu/tim belum memiliki properti untuk dijadikan Kota Festival.'
                      : 'Tidak ada petak kosong yang bisa dilelang saat ini.'}
                  </div>
                )
              }

              return (
                <div className="grid max-h-60 grid-cols-2 gap-1.5 overflow-y-auto pr-1 [contain:layout_paint] sm:grid-cols-3">
                  {list.map((tile) => {
                    const selected = tile.id === activeSelectedId
                    const isCurrentFest = game.festivalTileId === tile.id
                    const dotColor = tile.group
                      ? COLOR_GROUP_HEX[tile.group]
                      : tile.type === 'railroad'
                        ? '#d694ff'
                        : '#0ea5e9'
                    const oid = game.owners[tile.id]
                    const owner = oid ? game.players.find((p) => p.id === oid) : null
                    const estRent = owner
                      ? calculateTileRent(
                          tile,
                          game.owners,
                          7,
                          game.houses,
                          game.mortgaged,
                          game.rentBoostByPlayer,
                          game.embargoedGroups,
                          owner.passiveSkill,
                          game.skillRentBoostByPlayer,
                          game.rentPhase ?? 1,
                          game.complexInvestors,
                          undefined,
                          {
                            config,
                            festivalTileId: tile.id,
                            districtEconomy: game.districtEconomy,
                            monumentPrices: game.monumentPrices,
                          },
                        )
                      : null

                    return (
                      <button
                        key={tile.id}
                        type="button"
                        onClick={() => setSelectedTileId(tile.id)}
                        className={`flex cursor-pointer flex-col items-start rounded-xl border p-2 text-left transition ${
                          selected
                            ? 'border-amber-300 bg-amber-400/20 ring-1 ring-amber-300/60'
                            : 'border-white/10 bg-slate-900/75 hover:border-white/25 hover:bg-slate-800/80'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span className="flex items-center gap-1.5 truncate text-[11px] font-extrabold text-white">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: dotColor }}
                            />
                            <span className="truncate">{tile.shortName}</span>
                          </span>
                          <span className="text-[9px] font-bold text-slate-400">#{tile.id}</span>
                        </div>
                        <div className="mt-1 text-[10px] font-bold text-emerald-300">
                          {pending.kind === 'festival_zone'
                            ? `Sewa 1.5×: ~$${estRent ?? tile.baseRent ?? 0}`
                            : `Harga Dasar: $${tile.price ?? 0}`}
                        </div>
                        {isCurrentFest && (
                          <span className="mt-0.5 rounded bg-amber-400/25 px-1 text-[9px] font-extrabold text-amber-200">
                            Festival Aktif
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              )
            })()}

            <div className="flex items-center justify-end gap-2 pt-1">
              <GameButton
                variant="slate"
                size="md"
                onClick={() =>
                  void dispatchAction({ type: 'SKIP_SPECIAL_ACTION', playerId: actor.id })
                }
              >
                LEWATI
              </GameButton>
              {(() => {
                const list =
                  pending.kind === 'festival_zone' ? festivalCandidates : auctionCandidates
                const activeSelectedId = list.some((t) => t.id === selectedTileId)
                  ? selectedTileId
                  : (list[0]?.id ?? null)
                return (
                  <GameButton
                    variant="gold"
                    size="md"
                    disabled={activeSelectedId === null}
                    onClick={() => {
                      if (activeSelectedId === null) return
                      void dispatchAction({
                        type: 'RESOLVE_SPECIAL_ACTION',
                        playerId: actor.id,
                        targetTileId: activeSelectedId,
                      })
                    }}
                  >
                    {pending.kind === 'festival_zone' ? 'PASANG FESTIVAL 1.5×' : 'MULAI LELANG!'}
                  </GameButton>
                )
              })()}
            </div>
          </div>
        )}

        {pending.kind === 'district_economy' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setEconomyMode('boom')}
                className={`flex cursor-pointer flex-col items-start rounded-2xl border-2 p-3 text-left transition ${
                  economyMode === 'boom'
                    ? 'border-emerald-300 bg-emerald-500/20 text-white'
                    : 'border-white/10 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center gap-1.5 font-display text-xs font-extrabold text-emerald-300">
                  <TrendingUp className="h-4 w-4" />
                  Boom Wisata (+50%)
                </div>
                <div className="mt-1 text-[10px] font-semibold text-slate-300">
                  Cocok dipasang di sisi dengan banyak aset milikmu/tim!
                </div>
              </button>

              <button
                type="button"
                onClick={() => setEconomyMode('recession')}
                className={`flex cursor-pointer flex-col items-start rounded-2xl border-2 p-3 text-left transition ${
                  economyMode === 'recession'
                    ? 'border-rose-300 bg-rose-500/20 text-white'
                    : 'border-white/10 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center gap-1.5 font-display text-xs font-extrabold text-rose-300">
                  <TrendingDown className="h-4 w-4" />
                  Resesi Pasar (-50%)
                </div>
                <div className="mt-1 text-[10px] font-semibold text-slate-300">
                  Cocok untuk memangkas sewa kompleks berbahaya milik lawan!
                </div>
              </button>
            </div>

            <div className="space-y-1.5">
              {sideStats.map(({ sideIndex, ownCount, oppCount, totalOwnable }) => (
                <button
                  key={sideIndex}
                  type="button"
                  onClick={() => setSelectedSide(sideIndex)}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-left transition ${
                    selectedSide === sideIndex
                      ? 'border-amber-300 bg-amber-400/20 text-white'
                      : 'border-white/10 bg-slate-900/70 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <div>
                    <div className="text-xs font-extrabold">{SIDE_NAMES[sideIndex]}</div>
                    <div className="text-[10px] font-semibold text-slate-400">
                      {totalOwnable} aset • Milikmu/Tim: {ownCount} • Lawan: {oppCount}
                    </div>
                  </div>
                  <GameBadge tone={selectedSide === sideIndex ? 'amber' : 'dark'}>
                    Sisi {sideIndex + 1}
                  </GameBadge>
                </button>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <GameButton
                variant="slate"
                size="md"
                onClick={() =>
                  void dispatchAction({ type: 'SKIP_SPECIAL_ACTION', playerId: actor.id })
                }
              >
                LEWATI
              </GameButton>
              <GameButton
                variant="gold"
                size="md"
                onClick={() =>
                  void dispatchAction({
                    type: 'RESOLVE_SPECIAL_ACTION',
                    playerId: actor.id,
                    sideIndex: selectedSide,
                    economyMode,
                  })
                }
              >
                TERAPKAN KE SISI {selectedSide + 1}
              </GameButton>
            </div>
          </div>
        )}

        {pending.kind === 'airport_teleport' && (
          <div className="space-y-3 short:space-y-2">
            {(() => {
              const activeSelectedId = airportCandidates.some((t) => t.id === selectedTileId)
                ? selectedTileId
                : (airportCandidates[0]?.id ?? null)
              const activeTarget = airportCandidates.find((t) => t.id === activeSelectedId) ?? null

              return (
                <>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {airportCandidates.map((tile) => {
                      const selected = tile.id === activeSelectedId
                      const sideIdx = getTileSideIndex(tile.id, boardSize)
                      const isMortgaged = Boolean(game.mortgaged[tile.id])
                      let aheadVacant = 0
                      let aheadOpponent = 0
                      for (let step = 2; step <= 12; step += 1) {
                        const lookTile = getTileById((tile.id + step) % boardSize, config)
                        if (!isOwnableTile(lookTile)) continue
                        const oid = game.owners[lookTile.id]
                        if (!oid) aheadVacant += 1
                        else if (oid !== actor.id && !isTeammate(game, actor.id, oid)) {
                          aheadOpponent += 1
                        }
                      }

                      return (
                        <button
                          key={tile.id}
                          type="button"
                          onClick={() => setSelectedTileId(tile.id)}
                          className={`flex cursor-pointer flex-col items-start rounded-xl border p-3 short:p-2.5 text-left transition ${
                            selected
                              ? 'border-sky-300 bg-sky-500/25 ring-1 ring-sky-300/70'
                              : 'border-white/10 bg-slate-900/75 hover:border-white/25 hover:bg-slate-800/80'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-1.5">
                            <span className="flex items-center gap-1.5 truncate text-xs font-extrabold text-white">
                              <Plane className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                              <span className="truncate">{tile.name}</span>
                            </span>
                            <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold text-slate-300">
                              #{tile.id} • Sisi {sideIdx + 1}
                            </span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-300">
                              {aheadVacant} kosong di depan
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 ${
                                aheadOpponent > 0
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {aheadOpponent} aset lawan
                            </span>
                            {isMortgaged && (
                              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                                Hipotek
                              </span>
                            )}
                          </div>
                        </button>
                      )
                    })}
                  </div>

                  <div className="rounded-xl border border-sky-300/25 bg-sky-950/35 px-3 py-2 text-[11px] font-semibold text-sky-100">
                    Penerbangan langsung memindahkan pion ke bandara tujuan tanpa melewati tol atau ranjau jalanan.
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <GameButton
                      variant="slate"
                      size="md"
                      onClick={() =>
                        void dispatchAction({ type: 'SKIP_SPECIAL_ACTION', playerId: actor.id })
                      }
                    >
                      TETAP DI SINI
                    </GameButton>
                    <GameButton
                      variant="gold"
                      size="md"
                      disabled={activeTarget === null}
                      onClick={() => {
                        if (!activeTarget) return
                        void dispatchAction({
                          type: 'RESOLVE_SPECIAL_ACTION',
                          playerId: actor.id,
                          targetTileId: activeTarget.id,
                        })
                      }}
                    >
                      {activeTarget ? `TERBANG KE ${activeTarget.shortName.toUpperCase()}` : 'TERBANG'}
                    </GameButton>
                  </div>
                </>
              )
            })()}
          </div>
        )}

        {pending.kind === 'monument_buyout' && (
          <div className="space-y-3">
            {(() => {
              const owner = pending.ownerId
                ? game.players.find((p) => p.id === pending.ownerId)
                : null
              const currentMonumentPrice =
                game.monumentPrices?.[sourceTile.id] ?? (sourceTile.price ?? 200)
              const buyoutPrice = pending.buyoutPrice ?? Math.round(currentMonumentPrice * 1.5)
              const canAfford = actor.cash >= buyoutPrice
              return (
                <>
                  <div className="rounded-2xl border border-amber-400/40 bg-slate-900/80 p-3.5 text-xs space-y-1.5">
                    <div className="flex items-center justify-between font-extrabold">
                      <span className="text-slate-300">Monumen</span>
                      <span className="text-amber-300">{sourceTile.name}</span>
                    </div>
                    <div className="flex items-center justify-between font-bold">
                      <span className="text-slate-300">Pemilik Saat Ini</span>
                      <span style={{ color: owner?.color ?? '#fff' }}>{owner?.name ?? '-'}</span>
                    </div>
                    <div className="flex items-center justify-between font-bold">
                      <span className="text-slate-300">Harga &amp; Sewa Saat Ini</span>
                      <span className="text-white">${currentMonumentPrice.toLocaleString()}</span>
                    </div>
                    <div className="flex items-center justify-between font-extrabold">
                      <span className="text-slate-300">Harga Ambil Alih (1,5×)</span>
                      <span className="text-emerald-300">${buyoutPrice.toLocaleString()}</span>
                    </div>
                    <div className="flex items-center justify-between font-bold">
                      <span className="text-slate-300">Kasmu Saat Ini</span>
                      <span className={canAfford ? 'text-white' : 'text-rose-400'}>
                        ${actor.cash.toLocaleString()}
                      </span>
                    </div>
                    <div className="pt-1 text-[10px] font-semibold text-amber-200/85">
                      Jika diambil alih, nilai beli &amp; sewa {sourceTile.shortName} otomatis naik menjadi ${buyoutPrice.toLocaleString()}.
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <GameButton
                      variant="slate"
                      size="md"
                      onClick={() =>
                        void dispatchAction({ type: 'SKIP_SPECIAL_ACTION', playerId: actor.id })
                      }
                    >
                      LEWATI
                    </GameButton>
                    <GameButton
                      variant="gold"
                      size="md"
                      disabled={!canAfford}
                      onClick={() =>
                        void dispatchAction({
                          type: 'RESOLVE_SPECIAL_ACTION',
                          playerId: actor.id,
                          acceptBuyout: true,
                        })
                      }
                    >
                      BELI ALIH (${buyoutPrice.toLocaleString()})
                    </GameButton>
                  </div>
                </>
              )
            })()}
          </div>
        )}
        </div>
      </GamePanel>
    </GameModal>
  )
}
