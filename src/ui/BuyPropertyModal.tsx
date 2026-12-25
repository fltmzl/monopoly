import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Maximize2, Minimize2, ShieldAlert, Wallet } from 'lucide-react'
import {
  COLOR_GROUP_HEX,
  MAX_COMPLEX_INVESTOR_SHARE,
  UTILITY_DICE_MULTIPLIERS,
  calculateTileRent,
  formatRentMultiplier,
  getBoardTiles,
  getComplexInvestment,
  getEffectivePropertyBuyPrice,
  getRentPhaseMultiplier,
  getTileById,
  isOwnableTile,
  isTeammate,
  isTileLockedByCountryBuyFirst,
  teamOwnsFullColorGroup,
} from '../engine'
import { isPlayerControlledLocally, useGameStore } from '../store/gameStore'
import { CountryFlag, DeedCard, GameButton, GameModal, GamePanel, PropertyManageButtons } from './components'

export function BuyPropertyModal() {
  const game = useGameStore((s) => s.game)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const dispatchAction = useGameStore((s) => s.dispatchAction)

  const [minimized, setMinimized] = useState(false)

  const currentPlayer = game.players[game.currentPlayerIndex]
  const show = Boolean(
    !isAnimating &&
      game.phase === 'awaiting_decision' &&
      game.pendingPropertyTileId !== null &&
      isPlayerControlledLocally(playMode, localPlayerId, currentPlayer),
  )

  useEffect(() => {
    setMinimized(false)
  }, [game.pendingPropertyTileId, show])

  const tile =
    game.pendingPropertyTileId !== null ? getTileById(game.pendingPropertyTileId, game.config) : null
  const price = tile ? getEffectivePropertyBuyPrice(tile, currentPlayer) : 0
  const remainingCash = currentPlayer ? currentPlayer.cash - price : 0
  const isLowRemaining = remainingCash < 150

  if (show && minimized && tile && currentPlayer) {
    return (
      <div className="pointer-events-auto fixed inset-x-2 bottom-28 z-30 w-auto sm:inset-x-auto sm:top-1/2 sm:right-5 sm:bottom-auto sm:w-84 sm:-translate-y-1/2">
        <GamePanel
          glow="gold"
          className="border-2 border-amber-300/75 p-3.5 text-white shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className="h-3 w-3 shrink-0 rounded-sm border border-white/60"
                style={{
                  backgroundColor: tile.group
                    ? COLOR_GROUP_HEX[tile.group]
                    : tile.type === 'railroad'
                      ? '#d694ff'
                      : tile.type === 'toll_bridge'
                        ? '#0f766e'
                        : tile.type === 'commercial_hub'
                          ? '#be185d'
                          : tile.type === 'monument'
                            ? '#b45309'
                            : '#0ea5e9',
                }}
              />
              <span className="truncate font-display text-xs font-extrabold text-amber-300 uppercase">
                {tile.name}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMinimized(false)}
              title="Perbesar kartu hak milik"
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-400/20 px-2 py-1 text-[10px] font-extrabold text-amber-200 hover:bg-amber-400/30"
            >
              <Maximize2 className="h-3 w-3" />
              <span>BUKA</span>
            </button>
          </div>

          <div className="mb-2.5 flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 px-2.5 py-1.5 text-xs font-bold">
            <span className="text-slate-300">Harga: ${price.toLocaleString()}</span>
            <span className={isLowRemaining ? 'text-amber-300' : 'text-emerald-300'}>
              Sisa: ${remainingCash.toLocaleString()}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <GameButton
              variant="slate"
              size="sm"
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
              size="sm"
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
        </GamePanel>
      </div>
    )
  }

  return (
    <GameModal
      open={show && tile !== null}
      maxWidthClass="max-w-[345px] short:max-w-[50rem] sm:max-w-[355px] desk:lg:max-w-[384px]"
      zIndexClass="z-40"
      desktopDock="left-third"
    >
      {tile && currentPlayer && (
        <DeedCard
          key={tile.id}
          tile={tile}
          rentPhase={game.rentPhase ?? 1}
          note={
            <GamePanel className="flex items-center justify-between gap-2 rounded-2xl border-amber-300/35 px-3 py-2.5">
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

              <div className="flex items-center gap-1 font-display text-xs font-extrabold">
                <span className="rounded-lg bg-slate-950/70 px-1.5 py-0.5 text-slate-300">
                  ${currentPlayer.cash.toLocaleString()}
                </span>
                <ArrowRight className="h-3 w-3 text-amber-300" />
                <span
                  className={`rounded-lg px-1.5 py-0.5 shadow-inner ${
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
            <div className="space-y-2">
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
              <button
                type="button"
                onClick={() => setMinimized(true)}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-sky-300/35 bg-sky-500/15 py-1.5 text-[11px] font-extrabold text-sky-200 transition hover:bg-sky-500/25"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                <span>Cek Kondisi Papan Dulu</span>
              </button>
            </div>
          }
        />
      )}
    </GameModal>
  )
}

export function TileInspector() {
  const selectedTileId = useGameStore((s) => s.selectedTileId)
  const hoveredTileId = useGameStore((s) => s.hoveredTileId)
  const setSelectedTileId = useGameStore((s) => s.setSelectedTileId)
  const owners = useGameStore((s) => s.game.owners)
  const houses = useGameStore((s) => s.game.houses)
  const mortgaged = useGameStore((s) => s.game.mortgaged)
  const rentBoostByPlayer = useGameStore((s) => s.game.rentBoostByPlayer ?? {})
  const skillRentBoostByPlayer = useGameStore((s) => s.game.skillRentBoostByPlayer ?? {})
  const complexInvestors = useGameStore((s) => s.game.complexInvestors ?? {})
  const rentPhase = useGameStore((s) => s.game.rentPhase ?? 1)
  const config = useGameStore((s) => s.game.config)
  const festivalTileId = useGameStore((s) => s.game.festivalTileId ?? null)
  const districtEconomy = useGameStore((s) => s.game.districtEconomy ?? null)
  const monumentPrices = useGameStore((s) => s.game.monumentPrices ?? {})
  const boardTiles = getBoardTiles(config)
  const countryBuyFirst = config?.countryBuyFirst ?? true
  const players = useGameStore((s) => s.game.players)
  const currentPlayerIndex = useGameStore((s) => s.game.currentPlayerIndex)
  const currentPlayer = players[currentPlayerIndex]
  const displayDice = useGameStore((s) => s.displayDice)
  const phase = useGameStore((s) => s.game.phase)

  const tile = selectedTileId !== null ? getTileById(selectedTileId, config) : null
  const isOwnableSelected = Boolean(tile && isOwnableTile(tile))
  const hoveredTile =
    hoveredTileId !== null && hoveredTileId !== selectedTileId && phase !== 'awaiting_decision'
      ? getTileById(hoveredTileId, config)
      : null
  const hoveredOwnerId = hoveredTile ? owners[hoveredTile.id] : undefined
  const hoveredOwner = hoveredOwnerId ? players.find((p) => p.id === hoveredOwnerId) : null

  const ownerId = tile ? owners[tile.id] : undefined
  const owner = ownerId ? players.find((p) => p.id === ownerId) : null
  const houseLevel = tile ? (houses[tile.id] ?? 0) : 0
  const isTileMortgaged = tile ? Boolean(mortgaged[tile.id]) : false
  const hoveredHouseLevel = hoveredTile ? (houses[hoveredTile.id] ?? 0) : 0
  const hoveredMortgaged = hoveredTile ? Boolean(mortgaged[hoveredTile.id]) : false
  const selectedBuyFirstBlocker =
    tile && !ownerId ? isTileLockedByCountryBuyFirst(tile, owners, countryBuyFirst, config) : null
  const hoveredBuyFirstBlocker =
    hoveredTile && !hoveredOwnerId
      ? isTileLockedByCountryBuyFirst(hoveredTile, owners, countryBuyFirst, config)
      : null
  const phaseMultiplier = getRentPhaseMultiplier(rentPhase)
  const phaseMultiplierLabel = formatRentMultiplier(phaseMultiplier)
  const tileInvestor =
    tile?.group ? getComplexInvestment({ complexInvestors, owners }, tile.group) : null
  const tileInvestorPlayer = tileInvestor
    ? players.find((p) => p.id === tileInvestor.investorId)
    : null
  const hoveredInvestor =
    hoveredTile?.group ? getComplexInvestment({ complexInvestors, owners }, hoveredTile.group) : null
  const hoveredInvestorPlayer = hoveredInvestor
    ? players.find((p) => p.id === hoveredInvestor.investorId)
    : null
  const currentRent =
    tile && ownerId
      ? calculateTileRent(
          tile,
          owners,
          displayDice[0] + displayDice[1],
          houses,
          mortgaged,
          rentBoostByPlayer,
          undefined,
          owner?.passiveSkill,
          skillRentBoostByPlayer,
          rentPhase,
          complexInvestors,
          Boolean(
            tile.group &&
              ownerId &&
              teamOwnsFullColorGroup({ owners, players, config }, ownerId, tile.group),
          ),
          { config, festivalTileId, districtEconomy, monumentPrices },
        )
      : tile?.baseRent !== undefined
        ? Math.floor(tile.baseRent * phaseMultiplier)
        : undefined

  return (
    <>
      {/* Floating Mini Deed Tooltip on Hover */}
      <AnimatePresence>
        {hoveredTile && (
          <motion.div
            key={`hover-${hoveredTile.id}`}
            initial={{ opacity: 0, y: 8, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.94 }}
            transition={{ duration: 0.14 }}
            className="pointer-events-none fixed bottom-4 left-1/2 z-20 hidden -translate-x-1/2 sm:block"
          >
            <div className="flex items-center gap-3 overflow-hidden rounded-2xl border-[2.5px] border-white/80 bg-white p-1.5 text-slate-900 shadow-[0_8px_0_rgba(15,23,42,0.85),0_16px_30px_rgba(0,0,0,0.5)]">
              <div
                className="flex h-12 w-14 shrink-0 items-center justify-center rounded-xl text-white shadow-inner"
                style={{
                  backgroundColor: hoveredTile.group
                    ? COLOR_GROUP_HEX[hoveredTile.group]
                    : hoveredTile.type === 'railroad'
                      ? '#d694ff'
                      : hoveredTile.type === 'toll_bridge'
                        ? '#0f766e'
                        : hoveredTile.type === 'commercial_hub'
                          ? '#be185d'
                          : hoveredTile.type === 'monument'
                            ? '#b45309'
                            : '#0ea5e9',
                }}
              >
                {hoveredTile.image ? (
                  <img
                    src={hoveredTile.image}
                    alt={hoveredTile.name}
                    className="h-full w-full rounded-xl object-cover"
                  />
                ) : (
                  <span className="font-display text-xs">#{hoveredTile.id}</span>
                )}
              </div>

              <div className="min-w-[155px] pr-2">
                <div className="flex items-center gap-1.5">
                  {hoveredTile.isCountryHub && hoveredTile.countryCode && (
                    <CountryFlag code={hoveredTile.countryCode} className="h-3.5 w-5" />
                  )}
                  <span className="font-display text-sm font-extrabold text-slate-900">
                    {hoveredTile.name}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-2 text-[11px] font-bold text-slate-600">
                  {hoveredTile.price && (
                    <span>
                      Beli: <strong className="text-slate-900">${hoveredTile.price}</strong>
                    </span>
                  )}
                  {hoveredTile.baseRent && (
                    <span>
                      Sewa:{' '}
                      <strong className="text-emerald-700">
                        {hoveredTile.type === 'utility'
                          ? `${Math.floor(UTILITY_DICE_MULTIPLIERS[0] * phaseMultiplier)}x/${Math.floor(UTILITY_DICE_MULTIPLIERS[1] * phaseMultiplier)}x`
                          : `$${
                              hoveredOwnerId
                                ? calculateTileRent(
                                    hoveredTile,
                                    owners,
                                    7,
                                    houses,
                                    mortgaged,
                                    rentBoostByPlayer,
                                    undefined,
                                    hoveredOwner?.passiveSkill,
                                    skillRentBoostByPlayer,
                                    rentPhase,
                                    complexInvestors,
                                    Boolean(
                                      hoveredTile.group &&
                                        hoveredOwnerId &&
                                        teamOwnsFullColorGroup(
                                          { owners, players, config },
                                          hoveredOwnerId,
                                          hoveredTile.group,
                                        ),
                                    ),
                                    { config, festivalTileId, districtEconomy, monumentPrices },
                                  )
                                : Math.floor(hoveredTile.baseRent * phaseMultiplier)
                            }`}
                      </strong>
                      {phaseMultiplier > 1 && (
                        <span className="ml-1 rounded bg-amber-100 px-1 py-0.5 text-[9px] font-black text-amber-800">
                          {phaseMultiplierLabel}
                        </span>
                      )}
                    </span>
                  )}
                  {hoveredMortgaged && (
                    <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-700">
                      Tergadai
                    </span>
                  )}
                  {hoveredHouseLevel > 0 && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                        hoveredHouseLevel >= 5
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {hoveredHouseLevel >= 5 ? 'Hotel' : `${hoveredHouseLevel} Rumah`}
                    </span>
                  )}
                  {hoveredTile.taxAmount && (
                    <span className="text-rose-600">Pajak ${hoveredTile.taxAmount}</span>
                  )}
                </div>
                {hoveredOwner && (
                  <div className="truncate text-[10px] font-extrabold" style={{ color: hoveredOwner.color }}>
                    Pemilik: {hoveredOwner.name}
                    {hoveredInvestor && hoveredInvestorPlayer && (
                      <span className="ml-1.5 text-amber-700">
                        • 💼 Investor {hoveredInvestorPlayer.name} ({hoveredInvestor.sharePercent}%{' '}
                        {hoveredInvestor.sharePercent >= MAX_COMPLEX_INVESTOR_SHARE
                          ? 'Gratis $0'
                          : 'Diskon 50%-Saham'}
                        )
                      </span>
                    )}
                  </div>
                )}
                {hoveredBuyFirstBlocker && (
                  <div className="mt-0.5 text-[10px] font-extrabold text-amber-700">
                    🔒 Buy First: Beli {hoveredBuyFirstBlocker.shortName} dulu
                  </div>
                )}
                {hoveredTile.isCountryHub && countryBuyFirst && (
                  <div className="mt-0.5 text-[10px] font-extrabold text-amber-700">
                    ★ Negara (Buy First Wilayah)
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compact info panel only for non-ownable special tiles (MULAI, Penjara, Pajak, dll) */}
      <AnimatePresence>
        {tile && !isOwnableSelected && (
          <motion.div
            key={tile.id}
            initial={{ opacity: 0, y: 12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10 }}
            className="fixed bottom-28 left-2 z-20 w-56 sm:bottom-28 sm:left-4 sm:w-60"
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
                  <h3 className="font-display text-sm font-bold text-amber-200">{tile.name}</h3>
                  <button
                    type="button"
                    onClick={() => setSelectedTileId(null)}
                    className="cursor-pointer rounded-lg bg-white/10 px-1.5 py-0.5 text-[10px] font-bold hover:bg-white/20"
                  >
                    ✕
                  </button>
                </div>

                {tile.taxAmount && (
                  <div className="mt-2 flex items-center gap-1 font-bold text-rose-300">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Bayar pajak ${tile.taxAmount}
                  </div>
                )}
              </div>
            </GamePanel>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Direct 1-Click Centered 2-Sided Deed Card Modal for any ownable tile */}
      <GameModal
        open={Boolean(tile && isOwnableSelected && phase !== 'awaiting_decision')}
        maxWidthClass="max-w-[345px] short:max-w-[50rem] sm:max-w-[355px] desk:lg:max-w-[384px]"
        zIndexClass="z-40"
        desktopDock="left-third"
        onBackdropClick={() => setSelectedTileId(null)}
      >
        {tile && isOwnableSelected && (
          <DeedCard
            key={`inspect-${tile.id}`}
            tile={tile}
            currentPrice={tile.type === 'monument' ? monumentPrices[tile.id] : undefined}
            houseLevel={houseLevel}
            mortgaged={isTileMortgaged}
            rentPhase={rentPhase}
            activeRent={
              ownerId
                ? isTileMortgaged
                  ? 0
                  : tile.type === 'utility'
                    ? boardTiles.filter((t) => t.type === 'utility' && owners[t.id] === ownerId)
                        .length >= 2
                      ? `${Math.floor(UTILITY_DICE_MULTIPLIERS[1] * phaseMultiplier)}x Dadu`
                      : `${Math.floor(UTILITY_DICE_MULTIPLIERS[0] * phaseMultiplier)}x Dadu`
                    : currentRent
                : undefined
            }
            note={
              <div className="inline-block rounded-xl border border-slate-700/80 bg-slate-950/85 px-3 py-1 shadow-lg backdrop-blur-xs">
                {owner ? (
                  <span>
                    Dimiliki oleh <strong style={{ color: owner.color }}>{owner.name}</strong>
                    {currentPlayer && isTeammate({ players, config }, currentPlayer.id, owner.id) && (
                      <span className="ml-1.5 font-extrabold text-emerald-300">
                        • 🤝 Rekan Setim ($0 Sewa &amp; Bisa Bantu Bangun)
                      </span>
                    )}
                    {isTileMortgaged ? (
                      <span className="ml-1.5 text-rose-300">• Tergadai</span>
                    ) : houseLevel > 0 ? (
                      <span className="ml-1.5 text-amber-300">
                        • {houseLevel >= 5 ? '1 Hotel' : `${houseLevel} Rumah`}
                      </span>
                    ) : null}
                    {tileInvestor && tileInvestorPlayer && (
                      <span className="mt-1 block space-y-0.5 text-[11px] font-extrabold text-amber-300">
                        <span className="block">
                          💼 Investor: {tileInvestorPlayer.name} ({tileInvestor.sharePercent}%) • +15%
                          Korporat • Kebal Takeover/Swap (Bongkar Rumah tetap mempan)
                        </span>
                        <span className="block text-[10px] font-semibold text-amber-100/85">
                          Sewa investor:{' '}
                          {tileInvestor.sharePercent >= MAX_COMPLEX_INVESTOR_SHARE
                            ? 'Gratis $0 (mentok 40%)'
                            : `Rumus (Sewa × 50%) - ${tileInvestor.sharePercent}% (butuh 40% untuk Gratis)`}
                        </span>
                      </span>
                    )}
                  </span>
                ) : selectedBuyFirstBlocker ? (
                  <span className="font-bold text-amber-300">
                    🔒 Terkunci (Buy First): {selectedBuyFirstBlocker.name} harus terbeli lebih dulu!
                  </span>
                ) : (
                  'Belum dimiliki — tersedia untuk dibeli!'
                )}
              </div>
            }
            footer={
              <div className="space-y-2">
                <PropertyManageButtons tile={tile} />
                <GameButton
                  variant="slate"
                  size="md"
                  className="w-full"
                  onClick={() => setSelectedTileId(null)}
                >
                  TUTUP
                </GameButton>
              </div>
            }
          />
        )}
      </GameModal>
    </>
  )
}
