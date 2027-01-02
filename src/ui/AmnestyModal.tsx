import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import {
  Check,
  CheckCircle2,
  Handshake,
  Layers,
  Maximize2,
  Minimize2,
  RefreshCw,
  X,
} from 'lucide-react'
import {
  COLOR_GROUP_HEX,
  getColorGroupLabel,
  getBoardTiles,
  getTileById,
  matchesTileSearchQuery,
  ownsFullColorGroup,
  type ColorGroup,
  type GameState,
  type Tile,
} from '../engine'
import { isPlayerControlledLocally, useGameStore } from '../store/gameStore'
import { GameBadge, GameButton, GameModal, GamePanel, ModalSearchInput } from './components'

function getTileDotColor(tile: Tile): string {
  if (tile.group) return COLOR_GROUP_HEX[tile.group]
  if (tile.type === 'railroad') return '#d694ff'
  if (tile.type === 'toll_bridge') return '#0f766e'
  if (tile.type === 'commercial_hub') return '#be185d'
  if (tile.type === 'monument') return '#b45309'
  return '#06b6d4'
}

function estimateTileDisplayValue(state: GameState, tile: Tile): number {
  const base = tile.price ?? 100
  const baseVal = state.mortgaged[tile.id] ? Math.floor(base * 0.5) : base
  const houseLvl = state.houses[tile.id] ?? 0
  const houseVal = tile.type === 'property' ? houseLvl * (tile.houseCost ?? 100) : 0
  return baseVal + houseVal
}

function AmnestyOfferBuilder({
  game,
  debtorName,
  debtorCash,
  debtorTiles,
  debtAmount,
  creditorName,
  selectedTileIds,
  onToggleTile,
  onToggleGroup,
  offerCash,
  onOfferCashChange,
  debtorId,
}: {
  game: GameState
  debtorName: string
  debtorCash: number
  debtorTiles: Tile[]
  debtAmount: number
  creditorName: string
  selectedTileIds: number[]
  onToggleTile: (tileId: number) => void
  onToggleGroup: (tileIds: number[]) => void
  offerCash: number
  onOfferCashChange: (val: number) => void
  debtorId: string
}) {
  const [searchQuery, setSearchQuery] = useState('')
  const deferredSearchQuery = useDeferredValue(searchQuery)
  const filteredDebtorTiles = useMemo(
    () => debtorTiles.filter((tile) => matchesTileSearchQuery(tile, deferredSearchQuery)),
    [debtorTiles, deferredSearchQuery],
  )
  const groupedComplexes = useMemo(() => {
    const boardTiles = getBoardTiles(game.config)
    const groups = new Map<ColorGroup, Tile[]>()
    for (const tile of debtorTiles) {
      if (!tile.group) continue
      const list = groups.get(tile.group) ?? []
      list.push(tile)
      groups.set(tile.group, list)
    }
    return [...groups.entries()].map(([group, tiles]) => ({
      group,
      label: getColorGroupLabel(group, game.config),
      hex: COLOR_GROUP_HEX[group],
      tiles,
      isFullComplex: ownsFullColorGroup(game.owners, debtorId, group, boardTiles),
    }))
  }, [debtorTiles, game.owners, game.config, debtorId])

  const estimatedTotal = useMemo(() => {
    let sum = offerCash
    for (const tid of selectedTileIds) {
      sum += estimateTileDisplayValue(game, getTileById(tid, game.config))
    }
    return sum
  }, [offerCash, selectedTileIds, game])

  const clampedCash = Math.max(
    0,
    Math.min(debtorCash, Math.floor(Number.isFinite(offerCash) ? offerCash : 0)),
  )

  return (
    <div className="space-y-3">
      {/* 1. Shortcut Pilih 1 Komplek Sekaligus */}
      {groupedComplexes.length > 0 && (
        <div className="rounded-2xl border border-amber-400/25 bg-slate-950/60 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold text-amber-300 uppercase">
            <Layers className="h-3.5 w-3.5" />
            Pilih Cepat per Komplek ({debtorName})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {groupedComplexes.map(({ group, label, hex, tiles, isFullComplex }) => {
              const allSelected = tiles.every((t) => selectedTileIds.includes(t.id))
              return (
                <button
                  key={group}
                  type="button"
                  onClick={() => onToggleGroup(tiles.map((t) => t.id))}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                    allSelected
                      ? 'border-amber-300 bg-amber-500/25 text-white shadow'
                      : 'border-white/15 bg-slate-900/80 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-sm border border-white/50"
                    style={{ backgroundColor: hex }}
                  />
                  <span>{label}</span>
                  {isFullComplex && (
                    <span className="rounded bg-emerald-500/25 px-1 py-0.5 text-[9px] font-extrabold text-emerald-300">
                      KOMPLEK UTUH
                    </span>
                  )}
                  {allSelected && <Check className="h-3.5 w-3.5 text-amber-300" />}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* 2. Daftar Properti Milik Penghutang */}
      <div className="rounded-2xl border border-white/15 bg-slate-950/60 p-3">
        <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-slate-300">
          <span>Pilih Properti / Aset Diserahkan ({selectedTileIds.length} dipilih)</span>
          <span className="text-sky-300">Rumah &amp; Hotel ikut pindah utuh ke {creditorName}</span>
        </div>

        {debtorTiles.length > 0 && (
          <ModalSearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Cari properti / komplek..."
            className="mb-2"
          />
        )}

        {debtorTiles.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 py-3 text-center text-xs font-semibold text-slate-400">
            {debtorName} tidak memiliki properti.
          </div>
        ) : filteredDebtorTiles.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 py-3 text-center text-xs font-semibold text-slate-400">
            Tidak ada properti yang cocok dengan &ldquo;{searchQuery}&rdquo;.
          </div>
        ) : (
          <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1 [contain:layout_paint]">
            {filteredDebtorTiles.map((tile) => {
              const selected = selectedTileIds.includes(tile.id)
              const houseLvl = game.houses[tile.id] ?? 0
              const mortgaged = Boolean(game.mortgaged[tile.id])
              const estVal = estimateTileDisplayValue(game, tile)
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => onToggleTile(tile.id)}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-2.5 py-2 text-left text-xs font-bold transition ${
                    selected
                      ? 'border-emerald-400 bg-emerald-500/20 text-white'
                      : 'border-white/10 bg-slate-900/70 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm border border-white/40"
                      style={{ backgroundColor: getTileDotColor(tile) }}
                    />
                    <span className="truncate">{tile.name}</span>
                    {houseLvl > 0 && (
                      <GameBadge tone={houseLvl >= 5 ? 'gold' : 'emerald'} className="text-[9px]">
                        {houseLvl >= 5 ? 'Hotel' : `${houseLvl} Rumah`}
                      </GameBadge>
                    )}
                    {mortgaged && (
                      <GameBadge tone="amber" className="text-[9px]">
                        Gadai
                      </GameBadge>
                    )}
                  </span>

                  <span className="ml-2 flex shrink-0 items-center gap-2 text-[11px]">
                    <span className="text-amber-300">${estVal.toLocaleString()}</span>
                    {selected ? (
                      <Check className="h-4 w-4 text-emerald-300" />
                    ) : (
                      <span className="h-4 w-4 rounded border border-white/25" />
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* 3. Tambahan Uang Tunai */}
      <div className="space-y-1.5 rounded-2xl border border-white/15 bg-slate-950/60 p-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-slate-200">
            Tambahan Kas Tunai (Maks ${debtorCash.toLocaleString()})
          </span>
          <div className="flex items-center gap-1">
            <div className="flex items-center rounded-lg border border-white/20 bg-slate-900 px-2 py-1 focus-within:border-amber-300">
              <span className="mr-1 font-display text-xs font-extrabold text-amber-300">$</span>
              <input
                type="number"
                min={0}
                max={debtorCash}
                step={1}
                value={clampedCash}
                onChange={(e) => {
                  const raw = e.target.value
                  if (raw === '') {
                    onOfferCashChange(0)
                    return
                  }
                  const parsed = Number(raw)
                  if (!Number.isNaN(parsed)) {
                    onOfferCashChange(Math.max(0, Math.min(debtorCash, Math.floor(parsed))))
                  }
                }}
                className="w-18 bg-transparent text-right font-display text-xs font-extrabold text-white outline-none"
              />
            </div>
            {debtorCash > 0 && (
              <button
                type="button"
                onClick={() => onOfferCashChange(debtorCash)}
                className="cursor-pointer rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2 py-1 text-[10px] font-extrabold text-emerald-200 hover:bg-emerald-500/30"
              >
                SEMUA KAS
              </button>
            )}
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={debtorCash}
          step={10}
          value={clampedCash}
          onChange={(e) => onOfferCashChange(Number(e.target.value))}
          className="w-full accent-emerald-400"
        />
      </div>

      {/* 4. Perbandingan Nilai Tawaran vs Tagihan */}
      <div className="flex items-center justify-between rounded-xl border border-amber-400/30 bg-amber-950/25 px-3 py-2 text-xs font-bold">
        <span className="text-slate-200">
          Total Nilai Aset Ditawarkan:{' '}
          <strong className="text-emerald-300">${estimatedTotal.toLocaleString()}</strong>
        </span>
        <span className="text-rose-200">Tagihan: ${debtAmount.toLocaleString()}</span>
      </div>
    </div>
  )
}

export function AmnestyModal() {
  const game = useGameStore((s) => s.game)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const amnestyModalOpen = useGameStore((s) => s.amnestyModalOpen)
  const setAmnestyModalOpen = useGameStore((s) => s.setAmnestyModalOpen)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const dispatchAction = useGameStore((s) => s.dispatchAction)

  const [minimized, setMinimized] = useState(false)
  const [counterMode, setCounterMode] = useState(false)
  const [offerCash, setOfferCash] = useState(0)
  const [offerTileIds, setOfferTileIds] = useState<number[]>([])

  const pendingAmnesty = game.pendingAmnesty
  const debt = game.pendingDebt

  const responder = pendingAmnesty
    ? game.players.find((p) => p.id === pendingAmnesty.responderId) ?? null
    : null
  const amnestyDebtor = pendingAmnesty
    ? game.players.find((p) => p.id === pendingAmnesty.debtorId) ?? null
    : null
  const amnestyCreditor = pendingAmnesty
    ? game.players.find((p) => p.id === pendingAmnesty.creditorId) ?? null
    : null

  const canRespondIncoming = Boolean(
    pendingAmnesty &&
      responder &&
      amnestyDebtor &&
      amnestyCreditor &&
      isPlayerControlledLocally(playMode, localPlayerId, responder),
  )

  const composeDebtor = debt ? game.players.find((p) => p.id === debt.playerId) ?? null : null
  const composeCreditor = debt?.creditorId
    ? game.players.find((p) => p.id === debt.creditorId) ?? null
    : null

  const canCompose = Boolean(
    amnestyModalOpen &&
      !pendingAmnesty &&
      !game.pendingTrade &&
      game.phase === 'awaiting_debt_settlement' &&
      debt &&
      composeDebtor &&
      composeCreditor &&
      isPlayerControlledLocally(playMode, localPlayerId, composeDebtor),
  )

  const activeDebtor = canRespondIncoming ? amnestyDebtor : composeDebtor
  const activeCreditor = canRespondIncoming ? amnestyCreditor : composeCreditor
  const activeDebtAmount = pendingAmnesty?.debtAmount ?? debt?.amount ?? 0
  const activeReasonLabel = pendingAmnesty?.reasonLabel ?? debt?.reasonLabel ?? ''

  const boardTiles = getBoardTiles(game.config)
  const debtorTiles = useMemo(
    () =>
      activeDebtor
        ? boardTiles.filter((t) => game.owners[t.id] === activeDebtor.id)
        : [],
    [activeDebtor, boardTiles, game.owners],
  )

  useEffect(() => {
    setMinimized(false)
    if (pendingAmnesty) {
      setCounterMode(false)
      setOfferCash(pendingAmnesty.offerCash)
      setOfferTileIds(pendingAmnesty.offerTileIds)
    } else if (amnestyModalOpen && composeDebtor) {
      setCounterMode(false)
      setOfferCash(Math.min(composeDebtor.cash, debt?.amount ?? 0))
      setOfferTileIds([])
    }
  }, [pendingAmnesty?.id, amnestyModalOpen])

  if (!canRespondIncoming && !canCompose) {
    return null
  }

  const toggleTile = (tileId: number) => {
    setOfferTileIds((prev) =>
      prev.includes(tileId) ? prev.filter((id) => id !== tileId) : [...prev, tileId],
    )
  }

  const toggleGroup = (tileIds: number[]) => {
    setOfferTileIds((prev) => {
      const allSelected = tileIds.every((id) => prev.includes(id))
      if (allSelected) {
        return prev.filter((id) => !tileIds.includes(id))
      }
      return Array.from(new Set([...prev, ...tileIds]))
    })
  }

  const hasValidOffer = offerCash > 0 || offerTileIds.length > 0

  if (minimized) {
    return (
      <div className="pointer-events-auto fixed inset-x-2 bottom-28 z-40 w-auto sm:inset-x-auto sm:top-1/2 sm:right-5 sm:bottom-auto sm:w-84 sm:-translate-y-1/2">
        <GamePanel glow="gold" className="border-2 border-amber-400/75 p-3.5 text-white shadow-2xl">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <Handshake className="h-4 w-4 shrink-0 text-amber-300" />
              <span className="truncate font-display text-xs font-extrabold text-amber-300 uppercase">
                Amnesti ${activeDebtAmount.toLocaleString()}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMinimized(false)}
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-400/20 px-2 py-1 text-[10px] font-extrabold text-amber-200 hover:bg-amber-400/30"
            >
              <Maximize2 className="h-3 w-3" />
              <span>BUKA</span>
            </button>
          </div>
          <p className="text-[11px] font-semibold text-slate-300">
            Sedang melihat papan untuk negosiasi Amnesti antara{' '}
            <strong style={{ color: activeDebtor?.color }}>{activeDebtor?.name}</strong> &amp;{' '}
            <strong style={{ color: activeCreditor?.color }}>{activeCreditor?.name}</strong>.
          </p>
        </GamePanel>
      </div>
    )
  }

  // VIEW 1: INCOMING AMNESTY PROPOSAL (for Creditor or Countered back to Debtor)
  if (canRespondIncoming && pendingAmnesty && amnestyDebtor && amnestyCreditor && responder) {
    const incomingAssetVal =
      pendingAmnesty.offerCash +
      pendingAmnesty.offerTileIds.reduce(
        (sum, tid) => sum + estimateTileDisplayValue(game, getTileById(tid, game.config)),
        0,
      )
    const isCreditorResponding = responder.id === amnestyCreditor.id

    return (
      <GameModal open maxWidthClass="max-w-lg" zIndexClass="z-40">
        <GamePanel glow="gold" className="flex max-h-[88dvh] flex-col overflow-hidden border-2 border-amber-400/75 p-4 text-white short:max-h-[90dvh] short:p-3.5 sm:p-5">
          <div className="mb-3 flex shrink-0 items-start justify-between gap-2 border-b border-white/10 pb-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-300/60 bg-gradient-to-b from-amber-400 to-orange-600 text-slate-950 shadow">
                <Handshake className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-extrabold text-amber-300">
                  {counterMode ? 'Tawar Balik Amnesti' : 'Penawaran Amnesti Utang'}
                </h2>
                <p className="text-xs font-semibold text-slate-200">
                  {isCreditorResponding ? (
                    <>
                      <strong style={{ color: amnestyDebtor.color }}>{amnestyDebtor.name}</strong>{' '}
                      meminta tagihan{' '}
                      <strong className="text-rose-300">
                        ${pendingAmnesty.debtAmount.toLocaleString()}
                      </strong>{' '}
                      dianggap LUNAS dengan aset berikut:
                    </>
                  ) : (
                    <>
                      <strong style={{ color: amnestyCreditor.color }}>
                        {amnestyCreditor.name}
                      </strong>{' '}
                      mengajukan syarat balik untuk melunasi{' '}
                      <strong className="text-rose-300">
                        ${pendingAmnesty.debtAmount.toLocaleString()}
                      </strong>
                      :
                    </>
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMinimized(true)}
              title="Kecilkan panel ke kanan untuk mengecek properti di papan"
              className="flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-sky-300/40 bg-sky-500/20 px-2.5 py-1.5 text-[11px] font-extrabold text-sky-200 hover:bg-sky-500/30"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span>Cek Papan</span>
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto pr-1">

          <div className="mb-3 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-[11px] font-semibold text-slate-300">
            Tagihan asal: <span className="text-rose-200">{activeReasonLabel}</span>
          </div>

          {counterMode ? (
            <>
              <AmnestyOfferBuilder
                game={game}
                debtorId={amnestyDebtor.id}
                debtorName={amnestyDebtor.name}
                debtorCash={amnestyDebtor.cash}
                debtorTiles={debtorTiles}
                debtAmount={pendingAmnesty.debtAmount}
                creditorName={amnestyCreditor.name}
                selectedTileIds={offerTileIds}
                onToggleTile={toggleTile}
                onToggleGroup={toggleGroup}
                offerCash={offerCash}
                onOfferCashChange={setOfferCash}
              />

              <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
                <GameButton
                  variant="slate"
                  size="sm"
                  className="w-full px-2.5 py-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
                  onClick={() => setCounterMode(false)}
                >
                  KEMBALI
                </GameButton>
                <GameButton
                  variant="gold"
                  size="sm"
                  className="w-full px-2.5 py-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
                  disabled={isAnimating || !hasValidOffer}
                  onClick={() => {
                    void dispatchAction({
                      type: 'COUNTER_AMNESTY',
                      playerId: responder.id,
                      offerCash,
                      offerTileIds,
                    })
                    setCounterMode(false)
                  }}
                >
                  <RefreshCw className="h-4 w-4 shrink-0" />
                  <span className="truncate">KIRIM SYARAT</span>
                </GameButton>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-2xl border border-emerald-400/35 bg-slate-950/65 p-3.5 text-xs">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-display text-sm font-extrabold text-emerald-300">
                    Aset yang Diserahkan {amnestyDebtor.name}
                  </span>
                  <GameBadge tone="gold">
                    Estimasi ${incomingAssetVal.toLocaleString()}
                  </GameBadge>
                </div>

                <div className="space-y-1.5">
                  {pendingAmnesty.offerCash > 0 && (
                    <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900/75 px-2.5 py-1.5 font-bold">
                      <span className="text-slate-200">Uang Tunai Tambahan</span>
                      <span className="text-emerald-300">
                        +${pendingAmnesty.offerCash.toLocaleString()}
                      </span>
                    </div>
                  )}

                  {pendingAmnesty.offerTileIds.map((tid) => {
                    const tile = getTileById(tid, game.config)
                    const houseLvl = game.houses[tid] ?? 0
                    const mortgaged = Boolean(game.mortgaged[tid])
                    return (
                      <div
                        key={tid}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900/75 px-2.5 py-1.5 font-bold"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-3 w-3 shrink-0 rounded-sm border border-white/40"
                            style={{ backgroundColor: getTileDotColor(tile) }}
                          />
                          <span className="truncate text-white">{tile.name}</span>
                          {houseLvl > 0 && (
                            <GameBadge
                              tone={houseLvl >= 5 ? 'gold' : 'emerald'}
                              className="text-[9px]"
                            >
                              {houseLvl >= 5 ? 'Hotel' : `${houseLvl} Rumah`}
                            </GameBadge>
                          )}
                          {mortgaged && (
                            <GameBadge tone="amber" className="text-[9px]">
                              Gadai
                            </GameBadge>
                          )}
                        </span>
                        <span className="ml-2 shrink-0 text-amber-300">
                          ${estimateTileDisplayValue(game, tile).toLocaleString()}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <GameButton
                  variant="red"
                  size="md"
                  disabled={isAnimating}
                  onClick={() =>
                    void dispatchAction({ type: 'REJECT_AMNESTY', playerId: responder.id })
                  }
                >
                  <X className="h-4 w-4" />
                  TOLAK
                </GameButton>
                <GameButton
                  variant="gold"
                  size="md"
                  disabled={isAnimating}
                  onClick={() => {
                    setOfferCash(pendingAmnesty.offerCash)
                    setOfferTileIds(pendingAmnesty.offerTileIds)
                    setCounterMode(true)
                  }}
                >
                  <RefreshCw className="h-4 w-4" />
                  TAWAR BALIK
                </GameButton>
                <GameButton
                  variant="green"
                  size="md"
                  disabled={isAnimating}
                  onClick={() =>
                    void dispatchAction({ type: 'ACCEPT_AMNESTY', playerId: responder.id })
                  }
                >
                  <CheckCircle2 className="h-4 w-4" />
                  TERIMA (LUNAS)
                </GameButton>
              </div>
            </>
          )}
          </div>
        </GamePanel>
      </GameModal>
    )
  }

  // VIEW 2: AMNESTY COMPOSER (Debtor proposing to Creditor)
  if (!composeDebtor || !composeCreditor || !debt) return null

  return (
    <GameModal open maxWidthClass="max-w-lg" zIndexClass="z-40">
      <GamePanel className="flex max-h-[88dvh] flex-col overflow-hidden border-2 border-amber-400/70 p-4 text-white short:max-h-[90dvh] short:p-3.5 sm:p-5">
        <div className="mb-3 flex shrink-0 items-start justify-between gap-2 border-b border-white/10 pb-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-300/60 bg-gradient-to-b from-amber-400 to-orange-600 text-slate-950 shadow">
              <Handshake className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-amber-300">
                Ajukan Amnesti ke {composeCreditor.name}
              </h2>
              <p className="text-xs font-semibold text-slate-300">
                Tawarkan komplek/properti + kas sebagai pengganti tagihan{' '}
                <strong className="text-rose-300">${debt.amount.toLocaleString()}</strong>. Jika{' '}
                {composeCreditor.name} setuju, utang langsung LUNAS!
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMinimized(true)}
            title="Kecilkan panel ke kanan untuk mengecek papan"
            className="flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-sky-300/40 bg-sky-500/20 px-2.5 py-1.5 text-[11px] font-extrabold text-sky-200 hover:bg-sky-500/30"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>Cek Papan</span>
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">

        <AmnestyOfferBuilder
          game={game}
          debtorId={composeDebtor.id}
          debtorName={composeDebtor.name}
          debtorCash={composeDebtor.cash}
          debtorTiles={debtorTiles}
          debtAmount={debt.amount}
          creditorName={composeCreditor.name}
          selectedTileIds={offerTileIds}
          onToggleTile={toggleTile}
          onToggleGroup={toggleGroup}
          offerCash={offerCash}
          onOfferCashChange={setOfferCash}
        />

        <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <GameButton
            variant="slate"
            size="sm"
            className="w-full px-2.5 py-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
            onClick={() => setAmnestyModalOpen(false)}
          >
            BATAL
          </GameButton>
          <GameButton
            variant="gold"
            size="sm"
            className="w-full px-2.5 py-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
            disabled={isAnimating || !hasValidOffer}
            onClick={() => {
              void dispatchAction({
                type: 'PROPOSE_AMNESTY',
                playerId: composeDebtor.id,
                offerCash,
                offerTileIds,
              })
              setAmnestyModalOpen(false)
            }}
          >
            <Handshake className="h-4 w-4 shrink-0" />
            <span className="truncate">AJUKAN AMNESTI</span>
          </GameButton>
        </div>
        </div>
      </GamePanel>
    </GameModal>
  )
}
