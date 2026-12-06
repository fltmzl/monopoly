import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  Building2,
  Landmark,
  Maximize2,
  Minimize2,
  Navigation,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react'
import { BOARD_TILES, COLOR_GROUP_HEX, getTileById } from '../engine'
import type { Tile } from '../engine'
import { isPlayerControlledLocally, useGameStore } from '../store/gameStore'
import { GameButton, GameModal, GamePanel } from './components'

function getTileColor(tile: Tile): string {
  if (tile.group) return COLOR_GROUP_HEX[tile.group]
  if (tile.type === 'railroad') return '#d694ff'
  return '#06b6d4'
}

export function CardTargetModal() {
  const game = useGameStore((s) => s.game)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const drawnCardPopup = useGameStore((s) => s.drawnCardPopup)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const dispatchAction = useGameStore((s) => s.dispatchAction)

  const [selectedSourceTileId, setSelectedSourceTileId] = useState<number | null>(null)
  const [selectedTargetTileId, setSelectedTargetTileId] = useState<number | null>(null)
  const [selectedTargetPlayerId, setSelectedTargetPlayerId] = useState<string | null>(null)
  const [minimized, setMinimized] = useState(false)

  const pendingRent = game.pendingRent
  const rentPlayer = pendingRent
    ? game.players.find((p) => p.id === pendingRent.playerId) ?? null
    : null
  const rentOwner = pendingRent
    ? game.players.find((p) => p.id === pendingRent.ownerId) ?? null
    : null
  const showRentDecision = Boolean(
    !drawnCardPopup &&
      game.phase === 'awaiting_rent_decision' &&
      pendingRent &&
      rentPlayer &&
      isPlayerControlledLocally(playMode, localPlayerId, rentPlayer),
  )

  const pendingCard = game.pendingCardAction
  const cardPlayer = pendingCard
    ? game.players.find((p) => p.id === pendingCard.playerId) ?? null
    : null
  const showCardTarget = Boolean(
    !drawnCardPopup &&
      game.phase === 'awaiting_card_target' &&
      pendingCard &&
      cardPlayer &&
      isPlayerControlledLocally(playMode, localPlayerId, cardPlayer),
  )

  const myNonHotelTiles = useMemo(() => {
    if (!cardPlayer) return []
    return BOARD_TILES.filter(
      (t) => game.owners[t.id] === cardPlayer.id && (game.houses[t.id] ?? 0) < 5,
    )
  }, [cardPlayer, game.owners, game.houses])

  const oppNonHotelTiles = useMemo(() => {
    if (!cardPlayer) return []
    return BOARD_TILES.filter((t) => {
      const ownerId = game.owners[t.id]
      const owner = game.players.find((p) => p.id === ownerId)
      return (
        Boolean(owner && !owner.bankrupt && owner.id !== cardPlayer.id) &&
        (game.houses[t.id] ?? 0) < 5
      )
    })
  }, [cardPlayer, game.owners, game.players, game.houses])

  const myUpgradeableTiles = useMemo(() => {
    if (!cardPlayer) return []
    return BOARD_TILES.filter(
      (t) =>
        game.owners[t.id] === cardPlayer.id &&
        t.type === 'property' &&
        !game.mortgaged[t.id] &&
        (game.houses[t.id] ?? 0) < 5,
    )
  }, [cardPlayer, game.owners, game.mortgaged, game.houses])

  const swappableOpponents = useMemo(() => {
    if (!cardPlayer) return []
    return game.players.filter((p) => !p.bankrupt && p.id !== cardPlayer.id && !p.inJail)
  }, [cardPlayer, game.players])

  const oppMortgageableTiles = useMemo(() => {
    if (!cardPlayer) return []
    return BOARD_TILES.filter((t) => {
      const ownerId = game.owners[t.id]
      const owner = game.players.find((p) => p.id === ownerId)
      if (!owner || owner.bankrupt || owner.id === cardPlayer.id || game.mortgaged[t.id]) {
        return false
      }
      if (t.group) {
        return !BOARD_TILES.some((gt) => gt.group === t.group && (game.houses[gt.id] ?? 0) > 0)
      }
      return (game.houses[t.id] ?? 0) === 0
    })
  }, [cardPlayer, game.owners, game.players, game.mortgaged, game.houses])

  useEffect(() => {
    if (!showCardTarget || !pendingCard) {
      setSelectedSourceTileId(null)
      setSelectedTargetTileId(null)
      setSelectedTargetPlayerId(null)
      return
    }
    if (pendingCard.kind === 'forced_takeover') {
      setSelectedTargetTileId(oppNonHotelTiles[0]?.id ?? null)
    } else if (pendingCard.kind === 'swap_property') {
      setSelectedSourceTileId(myNonHotelTiles[0]?.id ?? null)
      setSelectedTargetTileId(oppNonHotelTiles[0]?.id ?? null)
    } else if (pendingCard.kind === 'free_upgrade') {
      setSelectedTargetTileId(myUpgradeableTiles[0]?.id ?? null)
    } else if (pendingCard.kind === 'swap_position') {
      setSelectedTargetPlayerId(swappableOpponents[0]?.id ?? null)
    } else if (pendingCard.kind === 'force_mortgage') {
      setSelectedTargetTileId(oppMortgageableTiles[0]?.id ?? null)
    }
  }, [
    showCardTarget,
    pendingCard,
    oppNonHotelTiles,
    myNonHotelTiles,
    myUpgradeableTiles,
    swappableOpponents,
    oppMortgageableTiles,
  ])

  useEffect(() => {
    setMinimized(false)
  }, [game.phase, pendingRent?.tileId, pendingCard?.kind, pendingCard?.cardTitle])

  if (showRentDecision && pendingRent && rentPlayer) {
    const tile = getTileById(pendingRent.tileId)
    const canAfford = rentPlayer.cash >= pendingRent.amount

    if (minimized) {
      return (
        <div className="pointer-events-auto fixed inset-x-2 bottom-28 z-30 w-auto sm:inset-x-auto sm:top-1/2 sm:right-5 sm:bottom-auto sm:w-84 sm:-translate-y-1/2">
          <GamePanel
            glow="gold"
            className="border-2 border-amber-300/80 p-3.5 text-white shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 shrink-0 text-amber-300" />
                <span className="truncate font-display text-xs font-extrabold text-amber-300 uppercase">
                  Kartu Angel: {tile.shortName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMinimized(false)}
                title="Perbesar pilihan Kartu Angel"
                className="flex cursor-pointer items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-400/20 px-2 py-1 text-[10px] font-extrabold text-amber-200 hover:bg-amber-400/30"
              >
                <Maximize2 className="h-3 w-3" />
                <span>BUKA</span>
              </button>
            </div>
            <div className="mb-2.5 flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 px-2.5 py-1.5 text-xs font-bold">
              <span className="text-slate-300">Tagihan Sewa:</span>
              <span className="font-display font-black text-rose-300">
                ${pendingRent.amount.toLocaleString()}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <GameButton
                variant="gold"
                size="sm"
                disabled={isAnimating}
                onClick={() =>
                  void dispatchAction({ type: 'USE_ANGEL_CARD', playerId: rentPlayer.id })
                }
              >
                PAKAI ANGEL ($0)
              </GameButton>
              <GameButton
                variant={canAfford ? 'slate' : 'red'}
                size="sm"
                disabled={isAnimating}
                onClick={() =>
                  void dispatchAction({ type: 'PAY_NORMAL_RENT', playerId: rentPlayer.id })
                }
              >
                BAYAR ${pendingRent.amount}
              </GameButton>
            </div>
          </GamePanel>
        </div>
      )
    }

    return (
      <GameModal open maxWidthClass="max-w-md" zIndexClass="z-40">
        <GamePanel
          glow="gold"
          className="border-2 border-amber-300/80 p-5 text-white shadow-2xl"
        >
          <div className="mb-3 flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-200/70 bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-display text-lg font-extrabold text-amber-300">
                  Gunakan Kartu Angel?
                </h2>
                <p className="text-xs font-semibold text-slate-300">
                  Kamu memiliki{' '}
                  <strong className="text-amber-300">{rentPlayer.angelCards} Kartu Angel</strong>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMinimized(true)}
              title="Kecilkan panel ke kanan agar bisa lihat papan 3D dulu"
              className="flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-sky-300/40 bg-sky-500/20 px-2.5 py-1.5 text-[11px] font-extrabold text-sky-200 hover:bg-sky-500/30"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span>Cek Papan</span>
            </button>
          </div>

          <div className="mb-4 rounded-2xl border border-white/15 bg-slate-950/65 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-300">Petak Tujuan:</span>
              <span className="font-display font-extrabold text-white">{tile.name}</span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="font-bold text-slate-300">Pemilik:</span>
              <span className="font-extrabold" style={{ color: rentOwner?.color ?? '#fff' }}>
                {rentOwner?.name ?? 'Lawan'}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="font-bold text-slate-300">Tagihan Sewa:</span>
              <span className="font-display text-base font-black text-rose-300">
                ${pendingRent.amount.toLocaleString()}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="font-bold text-slate-300">Kas Kamu:</span>
              <span
                className={`font-display font-extrabold ${
                  canAfford ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                ${rentPlayer.cash.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <GameButton
              variant="gold"
              size="lg"
              className="w-full"
              disabled={isAnimating}
              onClick={() =>
                void dispatchAction({ type: 'USE_ANGEL_CARD', playerId: rentPlayer.id })
              }
            >
              <ShieldCheck className="h-5 w-5" />
              PAKAI KARTU ANGEL (SEWA $0!)
            </GameButton>

            <GameButton
              variant={canAfford ? 'slate' : 'red'}
              size="md"
              className="w-full"
              disabled={isAnimating}
              onClick={() =>
                void dispatchAction({ type: 'PAY_NORMAL_RENT', playerId: rentPlayer.id })
              }
            >
              {canAfford
                ? `SIMPAN KARTU, BAYAR $${pendingRent.amount.toLocaleString()}`
                : `BAYAR NORMAL ($${pendingRent.amount.toLocaleString()} — Masuk Pelunasan)`}
            </GameButton>
          </div>
        </GamePanel>
      </GameModal>
    )
  }

  if (!showCardTarget || !pendingCard || !cardPlayer) {
    return null
  }

  const iconByKind =
    pendingCard.kind === 'forced_takeover' ? (
      <Zap className="h-5 w-5" />
    ) : pendingCard.kind === 'swap_property' ? (
      <ArrowLeftRight className="h-5 w-5" />
    ) : pendingCard.kind === 'free_upgrade' ? (
      <Building2 className="h-5 w-5" />
    ) : pendingCard.kind === 'force_mortgage' ? (
      <Landmark className="h-5 w-5" />
    ) : (
      <Navigation className="h-5 w-5" />
    )

  const canConfirm =
    (pendingCard.kind === 'forced_takeover' && selectedTargetTileId !== null) ||
    (pendingCard.kind === 'swap_property' &&
      selectedSourceTileId !== null &&
      selectedTargetTileId !== null) ||
    (pendingCard.kind === 'free_upgrade' && selectedTargetTileId !== null) ||
    (pendingCard.kind === 'force_mortgage' && selectedTargetTileId !== null) ||
    (pendingCard.kind === 'swap_position' && selectedTargetPlayerId !== null)

  if (minimized) {
    return (
      <div className="pointer-events-auto fixed inset-x-2 bottom-28 z-30 w-auto sm:inset-x-auto sm:top-1/2 sm:right-5 sm:bottom-auto sm:w-84 sm:-translate-y-1/2">
        <GamePanel
          glow="gold"
          className="border-2 border-amber-300/80 p-3.5 text-white shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="text-amber-300">{iconByKind}</span>
              <span className="truncate font-display text-xs font-extrabold text-amber-300 uppercase">
                {pendingCard.cardTitle}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMinimized(false)}
              title="Perbesar panel pilih target kartu"
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-400/20 px-2 py-1 text-[10px] font-extrabold text-amber-200 hover:bg-amber-400/30"
            >
              <Maximize2 className="h-3 w-3" />
              <span>BUKA</span>
            </button>
          </div>
          <p className="mb-2.5 text-[11px] font-semibold text-slate-300">
            Cek papan sepuasnya, lalu tekan <strong>BUKA</strong> untuk memilih target aksi.
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <GameButton
              variant="slate"
              size="sm"
              disabled={isAnimating}
              onClick={() =>
                void dispatchAction({ type: 'SKIP_CARD_ACTION', playerId: cardPlayer.id })
              }
            >
              LEWATI
            </GameButton>
            <GameButton
              variant="gold"
              size="sm"
              onClick={() => setMinimized(false)}
            >
              PILIH TARGET
            </GameButton>
          </div>
        </GamePanel>
      </div>
    )
  }

  return (
    <GameModal open maxWidthClass="max-w-xl" zIndexClass="z-40">
      <GamePanel
        glow="gold"
        className="max-h-[85vh] overflow-y-auto border-2 border-amber-300/75 p-5 text-white shadow-2xl"
      >
        <div className="mb-3 flex items-start justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200/70 bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow">
              {iconByKind}
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-amber-300">
                {pendingCard.cardTitle}
              </h2>
              <p className="text-xs font-semibold text-slate-300">
                {pendingCard.kind === 'forced_takeover'
                  ? 'Pilih 1 properti non-hotel milik lawan untuk langsung kamu ambil alih gratis:'
                  : pendingCard.kind === 'swap_property'
                    ? 'Pilih 1 propertimu dan 1 properti lawan untuk ditukar kepemilikannya:'
                    : pendingCard.kind === 'free_upgrade'
                      ? 'Pilih 1 properti milikmu untuk dibangun +1 Rumah/Hotel secara gratis:'
                      : pendingCard.kind === 'force_mortgage'
                        ? 'Pilih 1 properti tak berumah milik lawan untuk dipaksa tergadai (sewa jadi $0):'
                        : 'Pilih pemain untuk bertukar posisi petak di papan:'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMinimized(true)}
            title="Kecilkan panel ke kanan agar bisa lihat papan 3D dulu"
            className="flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-sky-300/40 bg-sky-500/20 px-2.5 py-1.5 text-[11px] font-extrabold text-sky-200 hover:bg-sky-500/30"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>Cek Papan</span>
          </button>
        </div>

        {pendingCard.kind === 'forced_takeover' && (
          <div className="mb-4 max-h-64 space-y-1.5 overflow-y-auto pr-1">
            {oppNonHotelTiles.map((tile) => {
              const owner = game.players.find((p) => p.id === game.owners[tile.id])
              const houses = game.houses[tile.id] ?? 0
              const selected = selectedTargetTileId === tile.id
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => setSelectedTargetTileId(tile.id)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                    selected
                      ? 'border-amber-300 bg-amber-400/20 text-white'
                      : 'border-white/10 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm border border-white/50"
                      style={{ backgroundColor: getTileColor(tile) }}
                    />
                    <span className="truncate">{tile.name}</span>
                    {houses > 0 && (
                      <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[10px] text-emerald-200">
                        {houses} Rumah
                      </span>
                    )}
                    {game.mortgaged[tile.id] && (
                      <span className="rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] text-rose-200">
                        Gadai
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-[11px]" style={{ color: owner?.color }}>
                    {owner?.name}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {pendingCard.kind === 'swap_property' && (
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 text-[11px] font-extrabold text-sky-300 uppercase">
                Propertimu
              </div>
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {myNonHotelTiles.map((tile) => {
                  const selected = selectedSourceTileId === tile.id
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      onClick={() => setSelectedSourceTileId(tile.id)}
                      className={`flex w-full cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-xs font-bold transition ${
                        selected
                          ? 'border-sky-300 bg-sky-500/25 text-white'
                          : 'border-white/10 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                      }`}
                    >
                      <span
                        className="h-3 w-3 shrink-0 rounded-sm border border-white/50"
                        style={{ backgroundColor: getTileColor(tile) }}
                      />
                      <span className="truncate">{tile.name}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-extrabold text-amber-300 uppercase">
                Properti Lawan
              </div>
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {oppNonHotelTiles.map((tile) => {
                  const owner = game.players.find((p) => p.id === game.owners[tile.id])
                  const selected = selectedTargetTileId === tile.id
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      onClick={() => setSelectedTargetTileId(tile.id)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left text-xs font-bold transition ${
                        selected
                          ? 'border-amber-300 bg-amber-400/20 text-white'
                          : 'border-white/10 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-sm border border-white/50"
                          style={{ backgroundColor: getTileColor(tile) }}
                        />
                        <span className="truncate">{tile.name}</span>
                      </span>
                      <span className="shrink-0 text-[10px]" style={{ color: owner?.color }}>
                        {owner?.name}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {pendingCard.kind === 'free_upgrade' && (
          <div className="mb-4 max-h-64 space-y-1.5 overflow-y-auto pr-1">
            {myUpgradeableTiles.map((tile) => {
              const houses = game.houses[tile.id] ?? 0
              const nextLabel = houses + 1 >= 5 ? 'Hotel' : `${houses + 1} Rumah`
              const selected = selectedTargetTileId === tile.id
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => setSelectedTargetTileId(tile.id)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                    selected
                      ? 'border-emerald-300 bg-emerald-500/20 text-white'
                      : 'border-white/10 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm border border-white/50"
                      style={{ backgroundColor: getTileColor(tile) }}
                    />
                    <span className="truncate">{tile.name}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-emerald-300">
                    {houses === 0 ? 'Tanah' : `${houses} Rmh`} → {nextLabel}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {pendingCard.kind === 'swap_position' && (
          <div className="mb-4 max-h-64 space-y-1.5 overflow-y-auto pr-1">
            {swappableOpponents.map((opp) => {
              const oppTile = getTileById(opp.position)
              const selected = selectedTargetPlayerId === opp.id
              return (
                <button
                  key={opp.id}
                  type="button"
                  onClick={() => setSelectedTargetPlayerId(opp.id)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                    selected
                      ? 'border-amber-300 bg-amber-400/20 text-white'
                      : 'border-white/10 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border border-white/60"
                      style={{ backgroundColor: opp.color }}
                    />
                    <span>{opp.name}</span>
                  </span>
                  <span className="text-[11px] text-sky-200">
                    Posisi: {oppTile.shortName} • ${opp.cash.toLocaleString()}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {pendingCard.kind === 'force_mortgage' && (
          <div className="mb-4 max-h-64 space-y-1.5 overflow-y-auto pr-1">
            {oppMortgageableTiles.map((tile) => {
              const owner = game.players.find((p) => p.id === game.owners[tile.id])
              const selected = selectedTargetTileId === tile.id
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => setSelectedTargetTileId(tile.id)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                    selected
                      ? 'border-rose-300 bg-rose-500/20 text-white'
                      : 'border-white/10 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm border border-white/50"
                      style={{ backgroundColor: getTileColor(tile) }}
                    />
                    <span className="truncate">{tile.name}</span>
                  </span>
                  <span className="shrink-0 text-[11px]" style={{ color: owner?.color }}>
                    {owner?.name}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <GameButton
            variant="slate"
            size="md"
            disabled={isAnimating}
            onClick={() =>
              void dispatchAction({ type: 'SKIP_CARD_ACTION', playerId: cardPlayer.id })
            }
          >
            LEWATI
          </GameButton>
          <GameButton
            variant="gold"
            size="md"
            disabled={isAnimating || !canConfirm}
            onClick={() =>
              void dispatchAction({
                type: 'RESOLVE_CARD_TARGET',
                playerId: cardPlayer.id,
                sourceTileId: selectedSourceTileId ?? undefined,
                targetTileId: selectedTargetTileId ?? undefined,
                targetPlayerId: selectedTargetPlayerId ?? undefined,
              })
            }
          >
            <Sparkles className="h-4 w-4" />
            KONFIRMASI AKSI
          </GameButton>
        </div>
      </GamePanel>
    </GameModal>
  )
}
