import { useState } from 'react'
import { Building2, Hammer, Landmark, Layers, Tag, Undo2 } from 'lucide-react'
import {
  canBuildGroupHouses,
  canBuildHouse,
  canMortgageProperty,
  canSellHouse,
  canUnmortgageProperty,
  isTeammate,
  teamOwnsFullColorGroup,
} from '../../engine'
import type { Tile } from '../../engine'
import { isPlayerControlledLocally, useGameStore } from '../../store/gameStore'
import { GameButton } from './GameButton'

/**
 * Renders Build (single or whole color group) / Sell House & Mortgage controls when the active locally-controlled player owns the tile.
 */
export function PropertyManageButtons({ tile }: { tile: Tile }) {
  const game = useGameStore((s) => s.game)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const dispatchAction = useGameStore((s) => s.dispatchAction)

  const currentPlayer = game.players[game.currentPlayerIndex]
  const discountCards = currentPlayer?.buildDiscountCards ?? 0
  const [preferDiscount, setPreferDiscount] = useState(true)
  const useDiscount = discountCards > 0 && preferDiscount

  const isDebtSettlement = game.phase === 'awaiting_debt_settlement'
  const tileOwnerId = game.owners[tile.id]
  const isOwnTile = tileOwnerId === currentPlayer?.id
  const isTeammateTile = Boolean(
    currentPlayer && tileOwnerId && isTeammate(game, currentPlayer.id, tileOwnerId),
  )
  const canManage = Boolean(
    !isAnimating &&
      isPlayerControlledLocally(playMode, localPlayerId, currentPlayer) &&
      (game.phase === 'awaiting_roll' ||
        game.phase === 'awaiting_end_turn' ||
        isDebtSettlement) &&
      (isOwnTile || isTeammateTile),
  )

  if (!canManage || !currentPlayer) return null
  const tileOwner = tileOwnerId ? game.players.find((p) => p.id === tileOwnerId) : null

  const rawBuildCheck = canBuildHouse(game, currentPlayer.id, tile.id, useDiscount)
  const buildCheck = isDebtSettlement
    ? { ...rawBuildCheck, ok: false, reason: 'Lunasi tagihan dulu sebelum membangun.' }
    : rawBuildCheck
  const buildOwnerCost = buildCheck.ownerCost ?? buildCheck.cost
  const buildInvestorCost = buildCheck.investorCost ?? 0
  const sellCheck = isOwnTile
    ? canSellHouse(game, currentPlayer.id, tile.id)
    : { ok: false, reason: 'Hanya pemilik asli yang bisa menjual bangunan.', refund: 0, nextLevel: 0 }
  const mortgageCheck = isOwnTile
    ? canMortgageProperty(game, currentPlayer.id, tile.id)
    : { ok: false, reason: 'Hanya pemilik asli yang bisa menggadaikan.', amount: 0 }
  const rawUnmortgageCheck = isOwnTile
    ? canUnmortgageProperty(game, currentPlayer.id, tile.id)
    : { ok: false, reason: 'Hanya pemilik asli yang bisa menebus gadai.', cost: 0 }
  const unmortgageCheck = isDebtSettlement
    ? { ...rawUnmortgageCheck, ok: false, reason: 'Lunasi tagihan dulu sebelum menebus gadai.' }
    : rawUnmortgageCheck
  const isMortgaged = Boolean(game.mortgaged[tile.id])
  const currentLevel = game.houses[tile.id] ?? 0

  const isMall = tile.type === 'commercial_hub'
  const maxUpgradeLevel = isMall ? 3 : 5

  const hasFullGroup = Boolean(
    tile.type === 'property' &&
      tile.group &&
      teamOwnsFullColorGroup(game, currentPlayer.id, tile.group),
  )
  const rawGroupBuild = hasFullGroup
    ? canBuildGroupHouses(game, currentPlayer.id, tile.group)
    : null
  const groupBuild =
    rawGroupBuild && isDebtSettlement
      ? { ...rawGroupBuild, ok: false, reason: 'Lunasi tagihan dulu sebelum membangun.' }
      : rawGroupBuild

  const showBuildSection =
    (tile.type === 'property' || isMall) &&
    (buildCheck.ok || sellCheck.ok || currentLevel < maxUpgradeLevel)

  return (
    <div className="space-y-2">
      {isTeammateTile && tileOwner && (
        <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/50 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-200">
          🤝 Properti rekan setim ({tileOwner.name}) — kamu bisa langsung bantu bangun!
        </div>
      )}
      {showBuildSection && (
        <>
          {discountCards > 0 && currentLevel < maxUpgradeLevel && (
            <button
              type="button"
              onClick={() => setPreferDiscount((v) => !v)}
              className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold transition ${
                useDiscount
                  ? 'border-emerald-300/70 bg-emerald-500/20 text-emerald-200'
                  : 'border-white/15 bg-slate-900/70 text-slate-300'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Tag className="h-3.5 w-3.5" />
                Voucher Diskon 50% (Punya {discountCards})
              </span>
              <span className="rounded bg-black/30 px-1.5 py-0.5 text-[10px]">
                {useDiscount ? 'AKTIF' : 'NONAKTIF'}
              </span>
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <GameButton
              variant="green"
              size="sm"
              disabled={!buildCheck.ok}
              title={buildCheck.reason}
              onClick={() =>
                void dispatchAction({
                  type: 'BUILD_HOUSE',
                  playerId: currentPlayer.id,
                  tileId: tile.id,
                  useDiscount,
                })
              }
            >
              {!isMall && currentLevel === 4 ? (
                <Building2 className="h-3.5 w-3.5" />
              ) : isMall ? (
                <Building2 className="h-3.5 w-3.5" />
              ) : (
                <Hammer className="h-3.5 w-3.5" />
              )}
              {isMall
                ? currentLevel >= 3
                  ? 'Max Mall Lv.3'
                  : `${isTeammateTile ? 'Bantu Mall' : 'Upgrade Mall'} Lv.${currentLevel + 1} ($${buildOwnerCost})`
                : currentLevel >= 5
                  ? 'Max Hotel'
                  : currentLevel === 4
                    ? `${isTeammateTile ? 'Bantu Hotel' : 'Bangun Hotel'} ($${buildOwnerCost})`
                    : `${isTeammateTile ? 'Bantu Rumah' : 'Bangun Rumah'} ($${buildOwnerCost})`}
            </GameButton>

            {isOwnTile && (
              <GameButton
                variant="slate"
                size="sm"
                disabled={!sellCheck.ok}
                title={sellCheck.reason}
                onClick={() =>
                  void dispatchAction({
                    type: 'SELL_HOUSE',
                    playerId: currentPlayer.id,
                    tileId: tile.id,
                  })
                }
              >
                <Undo2 className="h-3.5 w-3.5" />
                {isMall
                  ? currentLevel === 0
                    ? 'Jual Mall (0)'
                    : `Turunkan Lv.${currentLevel} (+$${sellCheck.refund})`
                  : currentLevel === 0
                    ? 'Jual Rumah (0)'
                    : currentLevel >= 5
                      ? `Jual Hotel (+$${sellCheck.refund})`
                      : `Jual 1 Rumah (+$${sellCheck.refund})`}
              </GameButton>
            )}
          </div>

          {showBuildSection && (buildInvestorCost > 0 || buildCheck.investorWillDilute || groupBuild?.investorCost || groupBuild?.investorWillDilute) && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-950/35 px-2.5 py-1.5 text-[10px] font-bold text-amber-200">
              {buildInvestorCost > 0 || (groupBuild?.investorCost ?? 0) > 0
                ? `💼 Investor menanggung $${buildInvestorCost || groupBuild?.investorCost || 0} dari biaya bangunan ini.`
                : '📉 Kas investor tidak cukup patungan — jika kamu bangun penuh, saham investor otomatis terdilusi!'}
            </div>
          )}

          {hasFullGroup && tile.group && groupBuild && groupBuild.nextLevel <= 5 && (
            <GameButton
              variant="gold"
              size="sm"
              className="w-full"
              disabled={!groupBuild.ok || groupBuild.tileIds.length === 0}
              title={groupBuild.reason}
              onClick={() =>
                void dispatchAction({
                  type: 'BUILD_GROUP_HOUSES',
                  playerId: currentPlayer.id,
                  group: tile.group!,
                })
              }
            >
              <Layers className="h-3.5 w-3.5" />
              {groupBuild.tileIds.length === 0
                ? 'Komplek Max Hotel'
                : groupBuild.nextLevel >= 5
                  ? `Bangun Hotel Sekomplek (${groupBuild.tileIds.length}× / $${groupBuild.ownerCost ?? groupBuild.totalCost})`
                  : groupBuild.isCatchUp
                    ? `Ratakan Komplek (${groupBuild.tileIds.length}× / $${groupBuild.ownerCost ?? groupBuild.totalCost})`
                    : `Bangun Sekomplek (+1×${groupBuild.tileIds.length} / $${groupBuild.ownerCost ?? groupBuild.totalCost})`}
            </GameButton>
          )}
        </>
      )}

      {isOwnTile && (isMortgaged ? (
        <GameButton
          variant="gold"
          size="sm"
          className="w-full"
          disabled={!unmortgageCheck.ok}
          title={unmortgageCheck.reason}
          onClick={() =>
            void dispatchAction({
              type: 'UNMORTGAGE_PROPERTY',
              playerId: currentPlayer.id,
              tileId: tile.id,
            })
          }
        >
          <Landmark className="h-3.5 w-3.5" />
          {`Tebus Gadai ($${unmortgageCheck.cost})`}
        </GameButton>
      ) : (
        <GameButton
          variant="blue"
          size="sm"
          className="w-full"
          disabled={!mortgageCheck.ok}
          title={mortgageCheck.reason}
          onClick={() =>
            void dispatchAction({
              type: 'MORTGAGE_PROPERTY',
              playerId: currentPlayer.id,
              tileId: tile.id,
            })
          }
        >
          <Landmark className="h-3.5 w-3.5" />
          Gadai Tanah (+${mortgageCheck.amount})
        </GameButton>
      ))}
    </div>
  )
}
