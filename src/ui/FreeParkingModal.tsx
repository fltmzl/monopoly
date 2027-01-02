import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Coins, Compass, Maximize2, Minimize2, PlaneTakeoff, Sparkles } from 'lucide-react'
import {
  COLOR_GROUP_HEX,
  DEFAULT_GAME_CONFIG,
  calculateTileRent,
  getBoardTiles,
  getCornerTileIds,
  isOwnableTile,
  matchesTileSearchQuery,
} from '../engine'
import { isPlayerControlledLocally, useGameStore } from '../store/gameStore'
import {
  GameBadge,
  GameButton,
  GameModal,
  GamePanel,
  GamePillButton,
  ModalSearchInput,
} from './components'

type TileFilter = 'all' | 'buyable' | 'special'

export function FreeParkingModal() {
  const game = useGameStore((s) => s.game)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const dispatchAction = useGameStore((s) => s.dispatchAction)

  const [mode, setMode] = useState<'choice' | 'teleport'>('choice')
  const [filter, setFilter] = useState<TileFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const deferredSearchQuery = useDeferredValue(searchQuery)
  const [selectedTileId, setSelectedTileId] = useState<number>(0)
  const [minimized, setMinimized] = useState(false)

  const config = game.config ?? DEFAULT_GAME_CONFIG
  const boardTiles = getBoardTiles(config)
  const { freeParkingTileId } = getCornerTileIds(config)
  const currentPlayer = game.players[game.currentPlayerIndex]
  const show = Boolean(
    !isAnimating &&
      game.phase === 'awaiting_free_parking' &&
      isPlayerControlledLocally(playMode, localPlayerId, currentPlayer),
  )

  useEffect(() => {
    if (!show) {
      setMinimized(false)
      setMode('choice')
      setSearchQuery('')
    }
  }, [show])

  const candidates = useMemo(() => {
    return boardTiles.filter((t) => {
      if (t.id === freeParkingTileId) return false
      if (filter === 'buyable' && !(isOwnableTile(t) && !game.owners[t.id])) return false
      if (filter === 'special' && isOwnableTile(t)) return false
      const ownerName = game.owners[t.id]
        ? game.players.find((p) => p.id === game.owners[t.id])?.name
        : undefined
      return matchesTileSearchQuery(t, deferredSearchQuery, ownerName)
    })
  }, [boardTiles, filter, freeParkingTileId, game.owners, game.players, deferredSearchQuery])

  const effectiveTargetId = candidates.some((t) => t.id === selectedTileId)
    ? selectedTileId
    : (candidates[0]?.id ?? 0)
  const selectedTile = boardTiles[effectiveTargetId]

  if (show && minimized && currentPlayer) {
    return (
      <div className="pointer-events-auto fixed inset-x-2 bottom-28 z-30 w-auto sm:inset-x-auto sm:top-1/2 sm:right-5 sm:bottom-auto sm:w-84 sm:-translate-y-1/2">
        <GamePanel
          glow="gold"
          className="border-2 border-amber-300/75 p-3.5 text-white shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <Compass className="h-4 w-4 shrink-0 text-amber-300" />
              <span className="truncate font-display text-xs font-extrabold text-amber-300 uppercase">
                Transit Bebas
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMinimized(false)}
              title="Perbesar panel Transit Bebas"
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-400/20 px-2 py-1 text-[10px] font-extrabold text-amber-200 hover:bg-amber-400/30"
            >
              <Maximize2 className="h-3 w-3" />
              <span>BUKA</span>
            </button>
          </div>

          <div className="mb-2.5 flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 px-2.5 py-1.5 text-xs font-bold">
            <span className="text-slate-300">Pot Tengah:</span>
            <span className="font-display font-black text-emerald-300">
              ${game.freeParkingPot.toLocaleString()}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <GameButton
              variant="green"
              size="sm"
              onClick={() => {
                setMode('choice')
                void dispatchAction({
                  type: 'FREE_PARKING_TAKE_POT',
                  playerId: currentPlayer.id,
                })
              }}
            >
              <Coins className="h-3.5 w-3.5" />
              {game.freeParkingPot > 0
                ? `AMBIL $${game.freeParkingPot.toLocaleString()}`
                : 'SANTAI (+$0)'}
            </GameButton>
            <GameButton
              variant="blue"
              size="sm"
              onClick={() => {
                setMode('teleport')
                setMinimized(false)
              }}
            >
              <PlaneTakeoff className="h-3.5 w-3.5" />
              TELEPORT
            </GameButton>
          </div>
        </GamePanel>
      </div>
    )
  }

  return (
    <GameModal open={show} maxWidthClass="max-w-lg" zIndexClass="z-40">
      {currentPlayer && (
        <GamePanel glow="gold" className="flex max-h-[88dvh] flex-col overflow-hidden p-4 text-white short:max-h-[90dvh] short:p-3.5 sm:p-5">
          <div className="mb-3 flex shrink-0 items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200/70 bg-gradient-to-b from-amber-300 to-orange-500 text-slate-950 shadow">
                <Compass className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate font-display text-lg font-extrabold text-amber-300">
                  Transit Bebas
                </h2>
                <p className="truncate text-[11px] font-semibold text-sky-200">
                  Pilih ambil uang Pot Tengah atau teleport ke petak mana saja!
                </p>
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
              <GameBadge tone="emerald" className="hidden sm:inline-flex">
                POT: ${game.freeParkingPot.toLocaleString()}
              </GameBadge>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto pr-1">

          {mode === 'choice' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {/* Option 1: Take Center Pot */}
              <div className="flex flex-col justify-between rounded-2xl border-2 border-emerald-400/50 bg-emerald-950/35 p-4">
                <div>
                  <div className="flex items-center gap-2 font-display text-sm font-extrabold text-emerald-300">
                    <Coins className="h-4 w-4" />
                    Ambil Uang Pot Tengah
                  </div>
                  <div className="my-3 font-display text-3xl font-black text-amber-300 game-text-stroke">
                    ${game.freeParkingPot.toLocaleString()}
                  </div>
                  <p className="text-[11px] font-semibold text-slate-300">
                    {game.freeParkingPot > 0
                      ? 'Akumulasi pajak, bea cukai, dan denda yang terkumpul di tengah papan.'
                      : 'Pot saat ini masih $0, tapi kamu bisa langsung istirahat aman di sini.'}
                  </p>
                </div>
                <GameButton
                  variant="green"
                  size="md"
                  className="mt-4 w-full"
                  onClick={() => {
                    setMode('choice')
                    void dispatchAction({
                      type: 'FREE_PARKING_TAKE_POT',
                      playerId: currentPlayer.id,
                    })
                  }}
                >
                  <Coins className="h-4 w-4" />
                  {game.freeParkingPot > 0
                    ? `AMBIL $${game.freeParkingPot.toLocaleString()}`
                    : 'SANTAI (+$0)'}
                </GameButton>
              </div>

              {/* Option 2: Teleport to Any Tile */}
              <div className="flex flex-col justify-between rounded-2xl border-2 border-sky-400/50 bg-sky-950/35 p-4">
                <div>
                  <div className="flex items-center gap-2 font-display text-sm font-extrabold text-sky-300">
                    <PlaneTakeoff className="h-4 w-4" />
                    Teleport ke Petak Lain
                  </div>
                  <div className="my-3 flex items-center gap-2 text-2xl font-black text-white">
                    <Sparkles className="h-7 w-7 text-amber-300" />
                    <span className="font-display text-lg">Pilih Destinasi</span>
                  </div>
                  <p className="text-[11px] font-semibold text-slate-300">
                    Terbang langsung ke petak mana saja! Jika melewati MULAI, kamu juga dapat bonus gaji.
                  </p>
                </div>
                <GameButton
                  variant="blue"
                  size="md"
                  className="mt-4 w-full"
                  onClick={() => setMode('teleport')}
                >
                  <PlaneTakeoff className="h-4 w-4" />
                  PILIH PETAK TUJUAN
                </GameButton>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Filter Tabs & Back */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1.5">
                  {(
                    [
                      ['all', 'Semua'],
                      ['buyable', 'Bisa Dibeli'],
                      ['special', 'Khusus'],
                    ] as const
                  ).map(([key, label]) => (
                    <GamePillButton
                      key={key}
                      tone="sky"
                      active={filter === key}
                      onClick={() => setFilter(key)}
                      className="rounded-xl px-3 py-1 text-xs"
                    >
                      {label}
                    </GamePillButton>
                  ))}
                </div>

                <GamePillButton
                  tone="slate"
                  onClick={() => setMode('choice')}
                  className="rounded-xl px-3 py-1 text-xs"
                >
                  ← Kembali
                </GamePillButton>
              </div>

              <ModalSearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Cari petak, komplek/negara, atau pemilik..."
              />

              {/* Tile Selector Grid */}
              <div className="grid max-h-60 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3">
                {candidates.map((tile) => {
                  const selected = tile.id === effectiveTargetId
                  const ownerId = game.owners[tile.id]
                  const owner = ownerId ? game.players.find((p) => p.id === ownerId) : null
                  const isMine = ownerId === currentPlayer.id
                  const passesGo = tile.id < freeParkingTileId
                  const dotColor = tile.group
                    ? COLOR_GROUP_HEX[tile.group]
                    : tile.type === 'railroad'
                      ? '#d694ff'
                      : tile.type === 'utility'
                        ? '#06b6d4'
                        : tile.type === 'toll_bridge'
                          ? '#0f766e'
                          : tile.type === 'commercial_hub'
                            ? '#be185d'
                            : tile.type === 'monument'
                              ? '#b45309'
                              : '#64748b'

                  let subLabel = 'Petak Khusus'
                  let subTone = 'text-slate-400'
                  if (isOwnableTile(tile)) {
                    if (!owner) {
                      subLabel = `Beli $${tile.price}`
                      subTone = 'text-emerald-300'
                    } else if (isMine) {
                      subLabel = 'Milikmu'
                      subTone = 'text-sky-300'
                    } else {
                      const rent = calculateTileRent(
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
                          festivalTileId: game.festivalTileId,
                          districtEconomy: game.districtEconomy,
                          monumentPrices: game.monumentPrices,
                        },
                      )
                      subLabel = `${owner.name} • Sewa ~$${rent}`
                      subTone = 'text-rose-300'
                    }
                  } else if (tile.id === 0) {
                    const goPay = config.doubleGoBonus
                      ? config.goSalary * 2
                      : config.goSalary
                    subLabel = `Bonus +$${goPay}`
                    subTone = 'text-amber-300'
                  } else if (tile.type === 'go_to_jail') {
                    subLabel = 'Masuk Penjara!'
                    subTone = 'text-rose-400'
                  }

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
                      <div className={`mt-1 text-[10px] font-bold ${subTone}`}>{subLabel}</div>
                      {passesGo && tile.id !== 0 && config.goSalary > 0 && (
                        <div className="mt-0.5 text-[9px] font-extrabold text-amber-300">
                          + Lewat MULAI (+${config.goSalary})
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>

              {selectedTile && (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-sky-400/35 bg-slate-950/75 px-3.5 py-2.5">
                  <div className="min-w-0 text-xs">
                    <div className="font-display font-extrabold text-white truncate">
                      Tujuan: {selectedTile.name} (#{selectedTile.id})
                    </div>
                    <div className="text-[10px] font-bold text-sky-300">
                      {selectedTile.id < freeParkingTileId && config.goSalary > 0
                        ? `Melewati MULAI (+$${
                            selectedTile.id === 0 && config.doubleGoBonus
                              ? config.goSalary * 2
                              : config.goSalary
                          })`
                        : 'Terbang searah jarum jam dari Transit Bebas'}
                    </div>
                  </div>
                  <GameButton
                    variant="gold"
                    size="md"
                    onClick={() => {
                      const target = selectedTile.id
                      setMode('choice')
                      void dispatchAction({
                        type: 'FREE_PARKING_TELEPORT',
                        playerId: currentPlayer.id,
                        targetTileId: target,
                      })
                    }}
                  >
                    <PlaneTakeoff className="h-4 w-4" />
                    TERBANG!
                  </GameButton>
                </div>
              )}
            </div>
          )}
          </div>
        </GamePanel>
      )}
    </GameModal>
  )
}
