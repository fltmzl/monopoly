import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  Ban,
  Bomb,
  Building2,
  Dices,
  Hammer,
  Landmark,
  Maximize2,
  Minimize2,
  Navigation,
  Plane,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react'
import {
  CHANCE_CARDS,
  COLOR_GROUP_HEX,
  COMMUNITY_CHEST_CARDS,
  getActiveSkill,
  getColorGroupLabel,
  localizeCardForBoard,
  MAX_COMPLEX_INVESTOR_SHARE,
  MAX_PACKET_SNIFFER_USES,
  PICKPOCKET_MAX_DISTANCE,
  canFreeUpgradeTile,
  getBoardSize,
  getBoardTiles,
  getComplexInvestment,
  getCornerTileIds,
  getPickpocketAmount,
  getPickpocketCandidates,
  getTileById,
  isOwnableTile,
  isTeammate,
  isTileProtectedByInvestor,
  matchesTileSearchQuery,
} from '../engine'
import type { ColorGroup, HiddenTrapKind, Tile } from '../engine'
import { isPlayerControlledLocally, useGameStore } from '../store/gameStore'
import { GameButton, GameModal, GamePanel, ModalSearchInput } from './components'

function getTileColor(tile: Tile): string {
  if (tile.group) return COLOR_GROUP_HEX[tile.group]
  if (tile.type === 'railroad') return '#d694ff'
  if (tile.type === 'toll_bridge') return '#0f766e'
  if (tile.type === 'commercial_hub') return '#be185d'
  if (tile.type === 'monument') return '#b45309'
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
  const [selectedTargetGroup, setSelectedTargetGroup] = useState<ColorGroup | null>(null)
  const [selectedChoiceOption, setSelectedChoiceOption] = useState<'safe' | 'risk'>('risk')
  const [selectedTrapKind, setSelectedTrapKind] = useState<HiddenTrapKind>('cash_bomb')
  const [selectedRollParity, setSelectedRollParity] = useState<'odd' | 'even'>('odd')
  const [selectedSplitSteps, setSelectedSplitSteps] = useState<number | null>(null)
  const [minimized, setMinimized] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const deferredSearchQuery = useDeferredValue(searchQuery)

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

  const boardTiles = getBoardTiles(game.config)
  const boardSize = getBoardSize(game.config)
  const { jailTileId, goToJailTileId } = getCornerTileIds(game.config)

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
    return boardTiles.filter(
      (t) =>
        game.owners[t.id] === cardPlayer.id &&
        (game.houses[t.id] ?? 0) < 5 &&
        !isTileProtectedByInvestor(game, t.id),
    )
  }, [boardTiles, cardPlayer, game])

  const oppNonHotelTiles = useMemo(() => {
    if (!cardPlayer) return []
    return boardTiles.filter((t) => {
      const ownerId = game.owners[t.id]
      const owner = game.players.find((p) => p.id === ownerId)
      return (
        Boolean(
          owner &&
            !owner.bankrupt &&
            owner.id !== cardPlayer.id &&
            !isTeammate(game, cardPlayer.id, owner.id),
        ) &&
        (game.houses[t.id] ?? 0) < 5 &&
        !isTileProtectedByInvestor(game, t.id)
      )
    })
  }, [boardTiles, cardPlayer, game])

  const myUpgradeableTiles = useMemo(() => {
    if (!cardPlayer) return []
    const requireEven = Boolean(pendingCard?.requireFullGroupEven)
    return boardTiles.filter((t) =>
      canFreeUpgradeTile(game, cardPlayer.id, t.id, requireEven),
    )
  }, [boardTiles, cardPlayer, game, pendingCard?.requireFullGroupEven])

  const swappableOpponents = useMemo(() => {
    if (!cardPlayer) return []
    return game.players.filter(
      (p) =>
        !p.bankrupt &&
        p.id !== cardPlayer.id &&
        !isTeammate(game, cardPlayer.id, p.id) &&
        !p.inJail,
    )
  }, [cardPlayer, game])

  const pickpocketOpponents = useMemo(() => {
    if (!cardPlayer) return []
    return getPickpocketCandidates(game.players, cardPlayer.id, Boolean(game.config?.teamMode))
  }, [cardPlayer, game.players, game.config?.teamMode])

  const oppHijackableTiles = useMemo(() => {
    if (!cardPlayer) return []
    return boardTiles
      .filter((t) => {
        const ownerId = game.owners[t.id]
        const owner = game.players.find((p) => p.id === ownerId)
        return Boolean(
          owner &&
            !owner.bankrupt &&
            owner.id !== cardPlayer.id &&
            !isTeammate(game, cardPlayer.id, owner.id) &&
            !game.mortgaged[t.id],
        )
      })
      .sort(
        (a, b) =>
          (game.houses[b.id] ?? 0) * 500 + (b.price ?? 0) -
          ((game.houses[a.id] ?? 0) * 500 + (a.price ?? 0)),
      )
  }, [boardTiles, cardPlayer, game])

  const curseableOpponents = useMemo(() => {
    if (!cardPlayer) return []
    return game.players.filter(
      (p) =>
        !p.bankrupt &&
        p.id !== cardPlayer.id &&
        !isTeammate(game, cardPlayer.id, p.id) &&
        !p.cursedLowRoll,
    )
  }, [cardPlayer, game])

  const oppMortgageableTiles = useMemo(() => {
    if (!cardPlayer) return []
    return boardTiles.filter((t) => {
      const ownerId = game.owners[t.id]
      const owner = game.players.find((p) => p.id === ownerId)
      if (
        !owner ||
        owner.bankrupt ||
        owner.id === cardPlayer.id ||
        isTeammate(game, cardPlayer.id, owner.id) ||
        game.mortgaged[t.id]
      ) {
        return false
      }
      if (t.group) {
        return !boardTiles.some((gt) => gt.group === t.group && (game.houses[gt.id] ?? 0) > 0)
      }
      return (game.houses[t.id] ?? 0) === 0
    })
  }, [boardTiles, cardPlayer, game])

  const oppDemolishableTiles = useMemo(() => {
    if (!cardPlayer) return []
    return boardTiles.filter((t) => {
      const ownerId = game.owners[t.id]
      const owner = game.players.find((p) => p.id === ownerId)
      return Boolean(
        owner &&
          !owner.bankrupt &&
          owner.id !== cardPlayer.id &&
          !isTeammate(game, cardPlayer.id, owner.id) &&
          (game.houses[t.id] ?? 0) > 0,
      )
    })
  }, [boardTiles, cardPlayer, game])

  const oppEmbargoGroups = useMemo(() => {
    if (!cardPlayer) return []
    const groups = new Map<ColorGroup, { group: ColorGroup; ownerNames: string[]; totalHouses: number }>()
    for (const t of boardTiles) {
      if (!t.group) continue
      const ownerId = game.owners[t.id]
      const owner = game.players.find((p) => p.id === ownerId)
      if (
        !owner ||
        owner.bankrupt ||
        owner.id === cardPlayer.id ||
        isTeammate(game, cardPlayer.id, owner.id)
      ) {
        continue
      }
      const prev = groups.get(t.group) ?? { group: t.group, ownerNames: [], totalHouses: 0 }
      if (!prev.ownerNames.includes(owner.name)) prev.ownerNames.push(owner.name)
      prev.totalHouses += game.houses[t.id] ?? 0
      groups.set(t.group, prev)
    }
    return Array.from(groups.values()).sort((a, b) => b.totalHouses - a.totalHouses)
  }, [boardTiles, cardPlayer, game.owners, game.players, game.houses])

  const seizableInvestorGroups = useMemo(() => {
    if (!cardPlayer) return []
    const items: {
      group: ColorGroup
      sharePercent: number
      investorName: string
      ownerName: string
      isOwnComplex: boolean
    }[] = []
    for (const [grpStr, inv] of Object.entries(game.complexInvestors ?? {})) {
      if (!inv || inv.sharePercent <= 0) continue
      if (
        inv.investorId === cardPlayer.id ||
        isTeammate(game, cardPlayer.id, inv.investorId)
      ) {
        continue
      }
      const grp = grpStr as ColorGroup
      const groupTiles = boardTiles.filter((t) => t.group === grp)
      const ownerId = groupTiles[0] ? game.owners[groupTiles[0].id] : null
      if (!ownerId || ownerId === inv.investorId) continue
      const allOwnedBySame = groupTiles.every((t) => game.owners[t.id] === ownerId)
      if (!allOwnedBySame) continue
      const investor = game.players.find((p) => p.id === inv.investorId)
      const owner = game.players.find((p) => p.id === ownerId)
      items.push({
        group: grp,
        sharePercent: inv.sharePercent,
        investorName: investor?.name ?? 'Lawan',
        ownerName: owner?.name ?? 'Pemilik',
        isOwnComplex: ownerId === cardPlayer.id || isTeammate(game, cardPlayer.id, ownerId),
      })
    }
    return items.sort((a, b) => b.sharePercent - a.sharePercent)
  }, [boardTiles, cardPlayer, game])

  const charterFlightTiles = useMemo(() => {
    if (!cardPlayer) return []
    return boardTiles.filter((t) => t.id !== goToJailTileId && t.id !== cardPlayer.position)
  }, [boardTiles, cardPlayer, goToJailTileId])

  const placeTrapTiles = useMemo(() => {
    if (!cardPlayer) return []
    const ownTrapIds = new Set(
      (game.hiddenTraps ?? [])
        .filter((tr) => tr.ownerId === cardPlayer.id)
        .map((tr) => tr.tileId),
    )
    return boardTiles.filter(
      (t) => t.id !== jailTileId && t.id !== goToJailTileId && !ownTrapIds.has(t.id),
    )
  }, [boardTiles, cardPlayer, game.hiddenTraps, goToJailTileId, jailTileId])

  useEffect(() => {
    if (!showCardTarget || !pendingCard) {
      setSelectedSourceTileId(null)
      setSelectedTargetTileId(null)
      setSelectedTargetPlayerId(null)
      setSelectedTargetGroup(null)
      setSelectedChoiceOption('risk')
      setSelectedTrapKind('cash_bomb')
      return
    }
    if (pendingCard.kind === 'forced_takeover') {
      setSelectedTargetTileId(oppNonHotelTiles[0]?.id ?? null)
    } else if (pendingCard.kind === 'swap_property') {
      setSelectedSourceTileId(myNonHotelTiles[0]?.id ?? null)
      setSelectedTargetTileId(oppNonHotelTiles[0]?.id ?? null)
    } else if (pendingCard.kind === 'free_upgrade') {
      setSelectedTargetTileId(myUpgradeableTiles[0]?.id ?? null)
    } else if (
      pendingCard.kind === 'swap_position' ||
      pendingCard.kind === 'deport_opponent' ||
      pendingCard.kind === 'yeet_opponent'
    ) {
      setSelectedTargetPlayerId(swappableOpponents[0]?.id ?? null)
    } else if (pendingCard.kind === 'pickpocket') {
      setSelectedTargetPlayerId(pickpocketOpponents.find((c) => c.inRange)?.player.id ?? null)
    } else if (pendingCard.kind === 'hijack_property') {
      setSelectedTargetTileId(oppHijackableTiles[0]?.id ?? null)
    } else if (pendingCard.kind === 'curse_roll') {
      setSelectedTargetPlayerId(curseableOpponents[0]?.id ?? null)
    } else if (pendingCard.kind === 'precision_roll') {
      setSelectedRollParity('odd')
    } else if (pendingCard.kind === 'force_mortgage') {
      setSelectedTargetTileId(oppMortgageableTiles[0]?.id ?? null)
    } else if (pendingCard.kind === 'demolish_house') {
      setSelectedTargetTileId(oppDemolishableTiles[0]?.id ?? null)
    } else if (pendingCard.kind === 'embargo_group') {
      setSelectedTargetGroup(oppEmbargoGroups[0]?.group ?? null)
    } else if (pendingCard.kind === 'seize_investor') {
      setSelectedTargetGroup(seizableInvestorGroups[0]?.group ?? null)
    } else if (pendingCard.kind === 'packet_sniffer') {
      setSelectedTargetTileId(pendingCard.sniffCardIndices?.[0] ?? null)
    } else if (pendingCard.kind === 'skill_spoof') {
      const firstSpoofable = game.players.find(
        (p) =>
          !p.bankrupt &&
          p.id !== cardPlayer?.id &&
          Boolean(p.activeSkill) &&
          p.activeSkill !== 'skill_spoof',
      )
      setSelectedTargetPlayerId(firstSpoofable?.id ?? null)
    } else if (pendingCard.kind === 'packet_split') {
      const sd = pendingCard.splitDice
      setSelectedSplitSteps(sd ? sd[0] + sd[1] : null)
    } else if (pendingCard.kind === 'charter_flight') {
      const firstUnowned = charterFlightTiles.find((t) => isOwnableTile(t) && !game.owners[t.id])
      setSelectedTargetTileId(firstUnowned?.id ?? charterFlightTiles[0]?.id ?? null)
    } else if (pendingCard.kind === 'risk_choice') {
      setSelectedChoiceOption('risk')
    } else if (pendingCard.kind === 'place_trap') {
      setSelectedTrapKind(pendingCard.sourceSkillId === 'deploy_trap' ? 'net_snare' : 'cash_bomb')
      setSelectedTrapKind(
        pendingCard.sourceSkillId === 'deploy_trap'
          ? 'net_snare'
          : pendingCard.sourceSkillId === 'police_trap'
            ? 'jail_trap'
            : 'cash_bomb',
      )
      setSelectedTargetTileId(placeTrapTiles[0]?.id ?? null)
    }
  }, [
    showCardTarget,
    pendingCard,
    oppNonHotelTiles,
    myNonHotelTiles,
    myUpgradeableTiles,
    swappableOpponents,
    pickpocketOpponents,
    oppHijackableTiles,
    curseableOpponents,
    oppMortgageableTiles,
    oppDemolishableTiles,
    oppEmbargoGroups,
    charterFlightTiles,
    placeTrapTiles,
    game.owners,
  ])

  useEffect(() => {
    setMinimized(false)
    setSearchQuery('')
  }, [game.phase, pendingRent?.tileId, pendingCard?.kind, pendingCard?.cardTitle])

  if (showRentDecision && pendingRent && rentPlayer) {
    const tile = getTileById(pendingRent.tileId, game.config)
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
          className="flex max-h-[88dvh] flex-col overflow-hidden border-2 border-amber-300/80 p-4 text-white shadow-2xl short:max-h-[90dvh] short:p-3.5 sm:p-5"
        >
          <div className="mb-3 flex shrink-0 items-start justify-between gap-2 border-b border-white/10 pb-2.5">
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

          <div className="min-h-0 flex-1 overflow-y-auto pr-1">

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
            {(() => {
              const rentInv = tile.group ? getComplexInvestment(game, tile.group) : null
              if (!rentInv) return null
              if (rentInv.investorId === rentPlayer.id && rentInv.sharePercent < MAX_COMPLEX_INVESTOR_SHARE) {
                return (
                  <div className="mt-2.5 rounded-xl border border-amber-300/35 bg-amber-500/10 px-2.5 py-2 text-[11px] leading-snug text-amber-100">
                    <strong>💼 Diskon Saham Investor ({rentInv.sharePercent}%):</strong>{' '}
                    Saham di bawah {MAX_COMPLEX_INVESTOR_SHARE}% tetap bayar rumus{' '}
                    <code className="font-extrabold text-amber-200">
                      (Sewa × 50%) - {rentInv.sharePercent}%
                    </code>{' '}
                    (100% ke Pemilik). Capai 40% saham untuk Gratis $0!
                  </div>
                )
              }
              return (
                <div className="mt-2 text-[10px] font-bold text-amber-200/85">
                  💼 Kompleks ber-investor ({rentInv.sharePercent}% saham • +15% Korporat aktif).
                </div>
              )
            })()}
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
    ) : pendingCard.kind === 'demolish_house' ? (
      <Hammer className="h-5 w-5" />
    ) : pendingCard.kind === 'embargo_group' ? (
      <Ban className="h-5 w-5" />
    ) : pendingCard.kind === 'seize_investor' ? (
      <Landmark className="h-5 w-5" />
    ) : pendingCard.kind === 'deport_opponent' ? (
      <ShieldAlert className="h-5 w-5" />
    ) : pendingCard.kind === 'yeet_opponent' ? (
      <Plane className="h-5 w-5" />
    ) : pendingCard.kind === 'charter_flight' ? (
      <Plane className="h-5 w-5" />
    ) : pendingCard.kind === 'risk_choice' ? (
      <Dices className="h-5 w-5" />
    ) : pendingCard.kind === 'place_trap' ? (
      <Bomb className="h-5 w-5" />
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
    (pendingCard.kind === 'demolish_house' && selectedTargetTileId !== null) ||
    (pendingCard.kind === 'embargo_group' && selectedTargetGroup !== null) ||
    (pendingCard.kind === 'seize_investor' && selectedTargetGroup !== null) ||
    (pendingCard.kind === 'packet_sniffer' &&
      Boolean(pendingCard.sniffRevealed) &&
      selectedTargetTileId !== null) ||
    (pendingCard.kind === 'skill_spoof' && selectedTargetPlayerId !== null) ||
    (pendingCard.kind === 'packet_split' && selectedSplitSteps !== null) ||
    (pendingCard.kind === 'charter_flight' && selectedTargetTileId !== null) ||
    (pendingCard.kind === 'place_trap' && selectedTargetTileId !== null) ||
    (pendingCard.kind === 'hijack_property' && selectedTargetTileId !== null) ||
    ((pendingCard.kind === 'swap_position' ||
      pendingCard.kind === 'deport_opponent' ||
      pendingCard.kind === 'yeet_opponent' ||
      pendingCard.kind === 'pickpocket' ||
      pendingCard.kind === 'curse_roll') &&
      selectedTargetPlayerId !== null) ||
    pendingCard.kind === 'precision_roll' ||
    pendingCard.kind === 'risk_choice'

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
              title={
                pendingCard.sourceSkillId
                  ? 'Batalkan skill tanpa terkena cooldown'
                  : 'Lewati aksi kartu'
              }
              onClick={() =>
                void dispatchAction({ type: 'SKIP_CARD_ACTION', playerId: cardPlayer.id })
              }
            >
              {pendingCard.sourceSkillId ? 'BATALKAN SKILL' : 'LEWATI'}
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
        className="flex max-h-[88dvh] flex-col overflow-hidden border-2 border-amber-300/75 p-3.5 text-white shadow-2xl short:max-h-[90dvh] sm:p-5"
      >
        <div className="mb-3 flex shrink-0 items-start justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-200/70 bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow sm:h-10 sm:w-10">
              {iconByKind}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="break-words font-display text-base leading-snug font-extrabold text-amber-300 sm:text-lg">
                {pendingCard.cardTitle}
              </h2>
              <p className="mt-0.5 break-words text-[11px] leading-snug font-semibold text-slate-300 sm:text-xs">
                {pendingCard.kind === 'forced_takeover'
                  ? 'Pilih 1 properti non-hotel milik lawan untuk langsung kamu ambil alih gratis:'
                  : pendingCard.kind === 'swap_property'
                    ? 'Pilih 1 propertimu dan 1 properti lawan untuk ditukar kepemilikannya:'
                    : pendingCard.kind === 'free_upgrade'
                      ? pendingCard.requireFullGroupEven
                        ? 'Pilih 1 properti di komplek warna lengkapmu (aturan bangun merata) untuk +1 Rumah/Hotel gratis:'
                        : 'Pilih 1 properti milikmu untuk dibangun +1 Rumah/Hotel secara gratis:'
                      : pendingCard.kind === 'force_mortgage'
                        ? 'Pilih 1 properti tak berumah milik lawan untuk dipaksa tergadai (sewa jadi $0):'
                        : pendingCard.kind === 'demolish_house'
                          ? 'Pilih 1 properti berumah/berhotel milik lawan untuk dibongkar -1 level:'
                          : pendingCard.kind === 'embargo_group'
                            ? 'Pilih 1 grup negara milik lawan — seluruh sewanya jadi $0 selama 1 putaran:'
                            : pendingCard.kind === 'seize_investor'
                              ? 'Pilih 1 komplek untuk merebut paksa saham Investor milik lawan (atau mengusir investor dari komplekmu):'
                              : pendingCard.kind === 'packet_sniffer'
                                ? pendingCard.sniffRevealed
                                  ? 'Kamu mengintip 2 kartu teratas — pilih 1 kartu yang ingin kamu pakai sekarang:'
                                  : `Gunakan 1 jatah Packet Sniffer untuk mengintip 2 kartu teratas, atau skip untuk langsung ambil 1 kartu & hemat jatah:`
                                : pendingCard.kind === 'skill_spoof'
                                  ? 'Pilih 1 lawan untuk dikloning dan langsung menjalankan Skill Aktif miliknya:'
                                  : pendingCard.kind === 'packet_split'
                                    ? 'Pilih jumlah langkah yang ingin kamu jalani dari hasil kedua dadu:'
                                    : pendingCard.kind === 'deport_opponent'
                              ? 'Pilih 1 lawan untuk langsung dideportasi masuk Penjara:'
                              : pendingCard.kind === 'yeet_opponent'
                                ? 'Pilih 1 lawan untuk langsung dilempar ke petak acak di papan (Overbooked Flight!):'
                                : pendingCard.kind === 'charter_flight'
                                ? 'Pilih petak tujuan mana saja di papan untuk langsung terbang sekarang:'
                                : pendingCard.kind === 'risk_choice'
                                  ? 'Ambil uang aman atau bertaruh lemparan dadu untuk hadiah berlipat:'
                                  : pendingCard.kind === 'place_trap'
                                    ? pendingCard.sourceSkillId === 'deploy_trap'
                                      ? 'Pilih 1 petak jaring (maks 1 aktif) — lawan yang berhenti di petak ini atau ±1 di sebelahnya akan ketarik masuk!'
                                      : pendingCard.sourceSkillId === 'police_trap'
                                        ? 'Pilih 1 petak untuk memasang jebakan Razia Polisi tersembunyi (maks 1 aktif) — lawan yang mendarat langsung masuk Penjara!'
                                        : 'Pilih efek ranjau & petak rahasia (lawan yang lewat/mendarat langsung terkena!):'
                                    : pendingCard.kind === 'hijack_property'
                                      ? 'Pilih 1 properti milik lawan — selama 1 putaran penuh, semua uang sewanya masuk ke kantongmu!'
                                      : pendingCard.kind === 'curse_roll'
                                        ? 'Pilih 1 lawan — lemparan dadu berikutnya dipaksa kecil (2–5) dan tidak bisa kembar!'
                                        : pendingCard.kind === 'precision_roll'
                                      ? 'Pilih hasil lemparan dadumu berikutnya harus Ganjil atau Genap:'
                                      : pendingCard.kind === 'pickpocket'
                                        ? `Pilih 1 lawan dalam jarak maks ±${PICKPOCKET_MAX_DISTANCE} petak untuk dicopet 10% uang tunainya ($30–$180):`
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

        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto pr-1">

        {(pendingCard.kind === 'forced_takeover' ||
          pendingCard.kind === 'swap_property' ||
          pendingCard.kind === 'free_upgrade' ||
          pendingCard.kind === 'force_mortgage' ||
          pendingCard.kind === 'demolish_house' ||
          pendingCard.kind === 'embargo_group' ||
          pendingCard.kind === 'seize_investor' ||
          pendingCard.kind === 'charter_flight' ||
          pendingCard.kind === 'place_trap') && (
          <ModalSearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder={
              pendingCard.kind === 'embargo_group' || pendingCard.kind === 'seize_investor'
                ? 'Cari negara, komplek warna, atau pemilik/investor...'
                : 'Cari nama properti, komplek/negara, atau pemilik...'
            }
            className="mb-3"
          />
        )}

        {pendingCard.kind === 'forced_takeover' && (
          <div className="mb-4 max-h-64 space-y-1.5 overflow-y-auto pr-1 [contain:layout_paint]">
            {(() => {
              const filtered = oppNonHotelTiles.filter((tile) => {
                const owner = game.players.find((p) => p.id === game.owners[tile.id])
                return matchesTileSearchQuery(tile, deferredSearchQuery, owner?.name)
              })
              if (filtered.length === 0) {
                return (
                  <div className="py-4 text-center text-xs font-semibold text-slate-400">
                    Tidak ada properti yang cocok dengan &ldquo;{searchQuery}&rdquo;.
                  </div>
                )
              }
              return filtered.map((tile) => {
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
                  <span className="flex shrink-0 items-center gap-1.5 text-[11px]" style={{ color: owner?.color }}>
                    {(owner?.takeoverShieldCards ?? 0) > 0 && (
                      <span className="rounded bg-violet-500/30 px-1 py-0.5 text-[9px] text-violet-200">
                        🛡️ Perisai
                      </span>
                    )}
                    {owner?.name}
                  </span>
                </button>
              )
            })
            })()}
          </div>
        )}

        {pendingCard.kind === 'swap_property' && (
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 text-[11px] font-extrabold text-sky-300 uppercase">
                Propertimu
              </div>
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {myNonHotelTiles
                  .filter((tile) => matchesTileSearchQuery(tile, deferredSearchQuery))
                  .map((tile) => {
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
                {oppNonHotelTiles
                  .filter((tile) => {
                    const owner = game.players.find((p) => p.id === game.owners[tile.id])
                    return matchesTileSearchQuery(tile, deferredSearchQuery, owner?.name)
                  })
                  .map((tile) => {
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
          <div className="mb-4 max-h-64 space-y-1.5 overflow-y-auto pr-1 [contain:layout_paint]">
            {(() => {
              const filtered = myUpgradeableTiles.filter((tile) =>
                matchesTileSearchQuery(tile, deferredSearchQuery),
              )
              if (filtered.length === 0) {
                return (
                  <div className="py-4 text-center text-xs font-semibold text-slate-400">
                    Tidak ada komplek/properti yang cocok dengan &ldquo;{searchQuery}&rdquo;.
                  </div>
                )
              }
              return filtered.map((tile) => {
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
            })
            })()}
          </div>
        )}

        {pendingCard.kind === 'swap_position' && (
          <div className="mb-4 max-h-64 space-y-1.5 overflow-y-auto pr-1 [contain:layout_paint]">
            {swappableOpponents.map((opp) => {
              const oppTile = getTileById(opp.position, game.config)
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
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border border-white/60"
                      style={{ backgroundColor: opp.color }}
                    />
                    <span className="truncate">{opp.name}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-sky-200">
                    Posisi: {oppTile.shortName} • ${opp.cash.toLocaleString()}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {pendingCard.kind === 'force_mortgage' && (
          <div className="mb-4 max-h-64 space-y-1.5 overflow-y-auto pr-1 [contain:layout_paint]">
            {oppMortgageableTiles
              .filter((tile) => {
                const owner = game.players.find((p) => p.id === game.owners[tile.id])
                return matchesTileSearchQuery(tile, deferredSearchQuery, owner?.name)
              })
              .map((tile) => {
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
                  <span className="flex shrink-0 items-center gap-1.5 text-[11px]" style={{ color: owner?.color }}>
                    {(owner?.takeoverShieldCards ?? 0) > 0 && (
                      <span className="rounded bg-violet-500/30 px-1 py-0.5 text-[9px] text-violet-200">
                        🛡️ Perisai
                      </span>
                    )}
                    {owner?.name}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {pendingCard.kind === 'demolish_house' && (
          <div className="mb-4 max-h-64 space-y-1.5 overflow-y-auto pr-1 [contain:layout_paint]">
            {oppDemolishableTiles
              .filter((tile) => {
                const owner = game.players.find((p) => p.id === game.owners[tile.id])
                return matchesTileSearchQuery(tile, deferredSearchQuery, owner?.name)
              })
              .map((tile) => {
              const owner = game.players.find((p) => p.id === game.owners[tile.id])
              const lvl = game.houses[tile.id] ?? 0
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
                    <span className="rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] text-rose-200">
                      {lvl >= 5 ? 'Hotel → 4 Rmh' : `${lvl} Rmh → ${lvl - 1}`}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5 text-[11px]" style={{ color: owner?.color }}>
                    {(owner?.takeoverShieldCards ?? 0) > 0 && (
                      <span className="rounded bg-violet-500/30 px-1 py-0.5 text-[9px] text-violet-200">
                        🛡️ Perisai
                      </span>
                    )}
                    {owner?.name}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {pendingCard.kind === 'embargo_group' && (
          <div className="mb-4 max-h-64 space-y-1.5 overflow-y-auto pr-1 [contain:layout_paint]">
            {(() => {
              const q = deferredSearchQuery.trim().toLowerCase()
              const filtered = oppEmbargoGroups.filter((item) => {
                if (!q) return true
                const groupTilesText = boardTiles.filter((t) => t.group === item.group)
                  .map((t) => `${t.name} ${t.shortName}`)
                  .join(' ')
                const haystack =
                  `${item.group} ${getColorGroupLabel(item.group, game.config)} ${item.ownerNames.join(' ')} ${groupTilesText}`.toLowerCase()
                return haystack.includes(q)
              })
              if (filtered.length === 0) {
                return (
                  <div className="py-4 text-center text-xs font-semibold text-slate-400">
                    Tidak ada komplek/negara yang cocok dengan &ldquo;{searchQuery}&rdquo;.
                  </div>
                )
              }
              return filtered.map((item) => {
              const selected = selectedTargetGroup === item.group
              return (
                <button
                  key={item.group}
                  type="button"
                  onClick={() => setSelectedTargetGroup(item.group)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                    selected
                      ? 'border-rose-300 bg-rose-500/20 text-white'
                      : 'border-white/10 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="h-4 w-4 shrink-0 rounded border border-white/60"
                      style={{ backgroundColor: COLOR_GROUP_HEX[item.group] }}
                    />
                    <span>{getColorGroupLabel(item.group, game.config)}</span>
                    {item.totalHouses > 0 && (
                      <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[10px] text-amber-200">
                        {item.totalHouses} Bangunan
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] text-slate-300">{item.ownerNames.join(', ')}</span>
                </button>
              )
            })
            })()}
          </div>
        )}

        {pendingCard.kind === 'seize_investor' && (
          <div className="mb-4 max-h-64 space-y-1.5 overflow-y-auto pr-1 [contain:layout_paint]">
            {(() => {
              const q = deferredSearchQuery.trim().toLowerCase()
              const filtered = seizableInvestorGroups.filter((item) => {
                if (!q) return true
                const haystack =
                  `${item.group} ${getColorGroupLabel(item.group, game.config)} ${item.investorName} ${item.ownerName}`.toLowerCase()
                return haystack.includes(q)
              })
              if (filtered.length === 0) {
                return (
                  <div className="py-4 text-center text-xs font-semibold text-slate-400">
                    Tidak ada saham investor yang cocok dengan &ldquo;{searchQuery}&rdquo;.
                  </div>
                )
              }
              return filtered.map((item) => {
                const selected = selectedTargetGroup === item.group
                return (
                  <button
                    key={item.group}
                    type="button"
                    onClick={() => setSelectedTargetGroup(item.group)}
                    className={`flex w-full cursor-pointer flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                      selected
                        ? 'border-amber-300 bg-amber-500/20 text-white'
                        : 'border-white/10 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                    }`}
                  >
                    <span className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
                      <span
                        className="h-4 w-4 shrink-0 rounded border border-white/60"
                        style={{ backgroundColor: COLOR_GROUP_HEX[item.group] }}
                      />
                      <span className="break-words">
                        {getColorGroupLabel(item.group, game.config)}
                      </span>
                      <span className="shrink-0 rounded bg-emerald-500/25 px-1.5 py-0.5 text-[10px] font-black text-emerald-200">
                        {item.sharePercent}% Saham
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-[10px] text-slate-300">
                      {item.isOwnComplex
                        ? `Usir ${item.investorName}`
                        : `Rebut dari ${item.investorName}`}
                    </span>
                  </button>
                )
              })
            })()}
          </div>
        )}

        {pendingCard.kind === 'packet_sniffer' &&
          pendingCard.sniffDeck &&
          pendingCard.sniffCardIndices &&
          (() => {
            const snifferUsed = cardPlayer.packetSnifferUsesUsed ?? 0
            const snifferRemaining = Math.max(0, MAX_PACKET_SNIFFER_USES - snifferUsed)
            if (!pendingCard.sniffRevealed) {
              return (
                <div className="mb-4 space-y-3">
                  <div className="flex items-center justify-between rounded-2xl border border-amber-300/35 bg-amber-950/25 px-3.5 py-2.5 text-xs font-bold text-amber-200">
                    <span>🕵️ Sisa Jatah Packet Sniffer</span>
                    <span className="rounded-full bg-amber-400/20 px-2.5 py-0.5 font-display text-sm font-black text-amber-300">
                      {snifferRemaining} / {MAX_PACKET_SNIFFER_USES}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={isAnimating}
                      onClick={() =>
                        void dispatchAction({
                          type: 'RESOLVE_CARD_TARGET',
                          playerId: cardPlayer.id,
                          choiceOption: 'sniff_reveal',
                        })
                      }
                      className="flex cursor-pointer flex-col items-start gap-1.5 rounded-2xl border-2 border-amber-300/80 bg-gradient-to-b from-amber-500/25 to-amber-600/15 p-3.5 text-left text-white shadow-[0_0_16px_rgba(251,191,36,0.22)] transition hover:brightness-110 disabled:opacity-50"
                    >
                      <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 uppercase">
                        Pakai 1 Jatah (-1)
                      </span>
                      <div className="font-display text-sm font-extrabold text-amber-200">
                        🕵️ Intip 2 Kartu &amp; Pilih 1
                      </div>
                      <p className="text-[11px] leading-snug font-semibold text-slate-200">
                        Lihat 2 kartu teratas lalu pilih mana yang paling menguntungkan. Sisa jadi{' '}
                        {Math.max(0, snifferRemaining - 1)}/{MAX_PACKET_SNIFFER_USES}.
                      </p>
                    </button>
                    <button
                      type="button"
                      disabled={isAnimating}
                      onClick={() =>
                        void dispatchAction({
                          type: 'RESOLVE_CARD_TARGET',
                          playerId: cardPlayer.id,
                          choiceOption: 'sniff_skip',
                        })
                      }
                      className="flex cursor-pointer flex-col items-start gap-1.5 rounded-2xl border-2 border-white/20 bg-slate-950/75 p-3.5 text-left text-slate-200 transition hover:border-sky-300/60 hover:bg-slate-900 disabled:opacity-50"
                    >
                      <span className="rounded-full bg-sky-500/25 px-2 py-0.5 text-[10px] font-black text-sky-200 uppercase">
                        Hemat Jatah (0)
                      </span>
                      <div className="font-display text-sm font-extrabold text-sky-200">
                        🎴 Skip Intip (Ambil Langsung)
                      </div>
                      <p className="text-[11px] leading-snug font-semibold text-slate-300">
                        Langsung tarik 1 kartu teratas seperti biasa tanpa mengurangi jatah intip.
                      </p>
                    </button>
                  </div>
                </div>
              )
            }
            return (
              <div className="mb-4 space-y-2.5">
                <div className="flex items-center justify-between rounded-xl border border-amber-300/30 bg-amber-950/20 px-3 py-1.5 text-[11px] font-bold text-amber-200">
                  <span>🕵️ Kartu Terintip — Pilih 1</span>
                  <span>
                    Sisa Jatah: {snifferRemaining}/{MAX_PACKET_SNIFFER_USES}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {pendingCard.sniffCardIndices.map((cardIdx, slotIdx) => {
                    const deckCards =
                      pendingCard.sniffDeck === 'chance' ? CHANCE_CARDS : COMMUNITY_CHEST_CARDS
                    const rawCard = deckCards[cardIdx]
                    if (!rawCard) return null
                    const card = localizeCardForBoard(rawCard, game.config)
                    const selected = selectedTargetTileId === cardIdx
                    return (
                      <button
                        key={`sniff-${cardIdx}`}
                        type="button"
                        onClick={() => setSelectedTargetTileId(cardIdx)}
                        className={`flex cursor-pointer flex-col justify-between gap-2 rounded-2xl border-2 p-3 text-left transition ${
                          selected
                            ? 'border-amber-300 bg-amber-500/20 text-white shadow-[0_0_16px_rgba(251,191,36,0.28)]'
                            : 'border-white/15 bg-slate-950/70 text-slate-200 hover:bg-slate-900'
                        }`}
                      >
                        <div>
                          <div className="mb-1 flex items-center justify-between gap-1">
                            <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-black text-sky-200 uppercase">
                              Kartu #{slotIdx + 1}
                            </span>
                            {selected && (
                              <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                                DIPILIH
                              </span>
                            )}
                          </div>
                          <div className="font-display text-sm font-extrabold text-amber-200">
                            {card.title}
                          </div>
                          <p className="mt-1 text-[11px] leading-snug font-semibold text-slate-300">
                            {card.description}
                          </p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })()}

        {pendingCard.kind === 'skill_spoof' && (
          <div className="mb-4 max-h-64 space-y-1.5 overflow-y-auto pr-1 [contain:layout_paint]">
            {game.players
              .filter(
                (p) =>
                  !p.bankrupt &&
                  p.id !== cardPlayer.id &&
                  Boolean(p.activeSkill) &&
                  p.activeSkill !== 'skill_spoof',
              )
              .map((opp) => {
                const sk = getActiveSkill(opp.activeSkill)
                if (!sk) return null
                const selected = selectedTargetPlayerId === opp.id
                return (
                  <button
                    key={`spoof-${opp.id}`}
                    type="button"
                    onClick={() => setSelectedTargetPlayerId(opp.id)}
                    className={`flex w-full cursor-pointer flex-col gap-1 rounded-xl border px-3 py-2.5 text-left transition ${
                      selected
                        ? 'border-amber-300 bg-amber-500/20 text-white'
                        : 'border-white/10 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-xs font-extrabold">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full border border-white/60"
                          style={{ backgroundColor: opp.color }}
                        />
                        <span>{opp.name}</span>
                      </span>
                      <span className="rounded-full border border-fuchsia-400/40 bg-fuchsia-500/20 px-2 py-0.5 text-[10px] font-black text-fuchsia-200">
                        {sk.emoji} {sk.name}
                      </span>
                    </div>
                    <p className="text-[11px] font-semibold text-slate-300">{sk.description}</p>
                  </button>
                )
              })}
          </div>
        )}

        {pendingCard.kind === 'packet_split' && pendingCard.splitDice && (
          <div className="mb-4 space-y-2">
            {Array.from(
              new Set([
                pendingCard.splitDice[0],
                pendingCard.splitDice[1],
                pendingCard.splitDice[0] + pendingCard.splitDice[1],
              ]),
            ).map((steps) => {
              const destId = (cardPlayer.position + steps) % boardSize
              const destTile = getTileById(destId, game.config)
              const destOwnerId = game.owners[destId]
              const destOwner = destOwnerId
                ? game.players.find((p) => p.id === destOwnerId)
                : null
              const selected = selectedSplitSteps === steps
              return (
                <button
                  key={`split-${steps}`}
                  type="button"
                  onClick={() => setSelectedSplitSteps(steps)}
                  className={`flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                    selected
                      ? 'border-amber-300 bg-amber-500/20 text-white'
                      : 'border-white/10 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className="rounded-lg bg-amber-400/20 px-2 py-1 font-display text-xs font-black text-amber-300">
                      🎲 +{steps}
                    </span>
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded border border-white/60"
                      style={{ backgroundColor: getTileColor(destTile) }}
                    />
                    <span className="font-extrabold text-white">{destTile.name}</span>
                  </span>
                  <span className="text-[11px] font-bold text-slate-300">
                    {destOwner
                      ? destOwner.id === cardPlayer.id
                        ? 'Milikmu'
                        : `Milik ${destOwner.name}`
                      : isOwnableTile(destTile)
                        ? `Kosong ($${destTile.price ?? 0})`
                        : 'Petak Khusus'}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {(pendingCard.kind === 'deport_opponent' || pendingCard.kind === 'yeet_opponent') && (
          <div className="mb-4 max-h-64 space-y-1.5 overflow-y-auto pr-1 [contain:layout_paint]">
            {swappableOpponents.map((opp) => {
              const oppTile = getTileById(opp.position, game.config)
              const selected = selectedTargetPlayerId === opp.id
              return (
                <button
                  key={opp.id}
                  type="button"
                  onClick={() => setSelectedTargetPlayerId(opp.id)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                    selected
                      ? 'border-rose-300 bg-rose-500/20 text-white'
                      : 'border-white/10 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                  }`}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border border-white/60"
                      style={{ backgroundColor: opp.color }}
                    />
                    <span className="truncate">{opp.name}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-sky-200">
                    Posisi: {oppTile.shortName} • ${opp.cash.toLocaleString()}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {pendingCard.kind === 'charter_flight' && (
          <div className="mb-4 max-h-64 space-y-1.5 overflow-y-auto pr-1 [contain:layout_paint]">
            {charterFlightTiles
              .filter((tile) => {
                const ownerId = game.owners[tile.id]
                const owner = ownerId ? game.players.find((p) => p.id === ownerId) : null
                return matchesTileSearchQuery(tile, deferredSearchQuery, owner?.name)
              })
              .map((tile) => {
              const ownerId = game.owners[tile.id]
              const owner = ownerId ? game.players.find((p) => p.id === ownerId) : null
              const selected = selectedTargetTileId === tile.id
              const passGo = tile.id < cardPlayer.position
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => setSelectedTargetTileId(tile.id)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                    selected
                      ? 'border-sky-300 bg-sky-500/20 text-white'
                      : 'border-white/10 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm border border-white/50"
                      style={{ backgroundColor: getTileColor(tile) }}
                    />
                    <span className="truncate">
                      #{tile.id} {tile.name}
                    </span>
                    {passGo && (
                      <span className="rounded bg-emerald-500/25 px-1 py-0.5 text-[9px] text-emerald-200">
                        +Lewat MULAI
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-[11px]">
                    {tile.type === 'free_parking' ? (
                      <span className="text-amber-300">Pot ${game.freeParkingPot}</span>
                    ) : isOwnableTile(tile) && !owner ? (
                      <span className="text-emerald-300">Tersedia (${tile.price})</span>
                    ) : owner ? (
                      <span style={{ color: owner.color }}>Milik {owner.name}</span>
                    ) : (
                      <span className="text-slate-400">Petak Khusus</span>
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {pendingCard.kind === 'risk_choice' && (
          <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setSelectedChoiceOption('safe')}
              className={`cursor-pointer rounded-2xl border-2 p-3.5 text-left transition ${
                selectedChoiceOption === 'safe'
                  ? 'border-emerald-300 bg-emerald-500/20 text-white shadow'
                  : 'border-white/15 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
              }`}
            >
              <div className="font-display text-sm font-extrabold text-emerald-300">
                Ambil Aman (+${pendingCard.safeCash ?? 100})
              </div>
              <p className="mt-1 text-[11px] font-semibold text-slate-300">
                Pasti langsung masuk kas tanpa risiko rugi.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setSelectedChoiceOption('risk')}
              className={`cursor-pointer rounded-2xl border-2 p-3.5 text-left transition ${
                selectedChoiceOption === 'risk'
                  ? 'border-amber-300 bg-amber-400/20 text-white shadow'
                  : 'border-white/15 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
              }`}
            >
              <div className="font-display text-sm font-extrabold text-amber-300">
                Taruhan Dadu (+${pendingCard.riskWinCash ?? 350})
              </div>
              <p className="mt-1 text-[11px] font-semibold text-slate-300">
                Dadu {pendingCard.riskMinRoll ?? 4}–6 menang besar, selain itu bayar $
                {pendingCard.riskLoseCash ?? 140}.
              </p>
            </button>
          </div>
        )}

        {pendingCard.kind === 'place_trap' && (
          <div className="mb-4 space-y-3">
            {pendingCard.sourceSkillId === 'deploy_trap' ? (
              <div className="rounded-xl border border-cyan-300/40 bg-cyan-950/45 px-3 py-2.5 text-xs font-semibold text-cyan-100">
                🕸️ <strong>Jaring Taktis (±1 Petak)</strong>: Misal dipasang di petak{' '}
                <strong className="text-amber-300">#5</strong>, lawan yang <em>berhenti</em> di{' '}
                <strong className="text-white">#4</strong>, <strong className="text-white">#5</strong>, atau{' '}
                <strong className="text-white">#6</strong> langsung ketarik ke{' '}
                <strong className="text-amber-300">#5</strong>! Tidak mencegat pemain yang sekadar lewat.
              </div>
            ) : pendingCard.sourceSkillId === 'police_trap' ? (
              <div className="rounded-xl border border-rose-300/40 bg-rose-950/45 px-3 py-2.5 text-xs font-semibold text-rose-100">
                🚓 <strong>Razia Polisi (Maks 1 Aktif)</strong>: Lawan pertama yang mendarat atau melintasi petak ini langsung dijebloskan ke <strong className="text-amber-300">Penjara</strong>!
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(
                  [
                    {
                      kind: 'cash_bomb',
                      title: '💣 Bom Tunai',
                      desc: 'Sedot 25% uang tunai lawan ($40–$350) langsung ke kasmu!',
                    },
                    {
                      kind: 'teleport_owner',
                      title: '🌀 Portal Sewa Paksa',
                      desc: 'Lempar korban langsung ke properti termahalmu (atau mundur 6 petak)!',
                    },
                    {
                      kind: 'steal_card',
                      title: '🃏 Rampas Kartu',
                      desc: 'Curi 1 kartu pegangan lawan (Angel/Perisai/Diskon/Penjara) atau $120!',
                    },
                    {
                      kind: 'jail_trap',
                      title: '🚔 Jebakan Penjara',
                      desc: 'Hentikan langkah lawan & langsung jebloskan masuk Penjara!',
                    },
                  ] as { kind: HiddenTrapKind; title: string; desc: string }[]
                ).map((opt) => (
                  <button
                    key={opt.kind}
                    type="button"
                    onClick={() => setSelectedTrapKind(opt.kind)}
                    className={`cursor-pointer rounded-xl border-2 p-2.5 text-left transition ${
                      selectedTrapKind === opt.kind
                        ? 'border-rose-300 bg-rose-500/25 text-white shadow'
                        : 'border-white/15 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="font-display text-xs font-extrabold text-amber-200">
                      {opt.title}
                    </div>
                    <p className="mt-0.5 text-[10px] leading-snug text-slate-300">{opt.desc}</p>
                  </button>
                ))}
              </div>
            )}

            <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
              {placeTrapTiles
                .filter((tile) => {
                  const ownerId = game.owners[tile.id]
                  const owner = ownerId ? game.players.find((p) => p.id === ownerId) : null
                  return matchesTileSearchQuery(tile, deferredSearchQuery, owner?.name)
                })
                .map((tile) => {
                const ownerId = game.owners[tile.id]
                const owner = ownerId ? game.players.find((p) => p.id === ownerId) : null
                const selected = selectedTargetTileId === tile.id
                const isNetSkill = pendingCard.sourceSkillId === 'deploy_trap'
                const prevId = (tile.id - 1 + boardSize) % boardSize
                const nextId = (tile.id + 1) % boardSize
                const nearbyOpp = game.players.find((p) => {
                  if (p.bankrupt || p.id === cardPlayer.id || p.inJail) return false
                  const ahead = (tile.id - p.position + boardSize) % boardSize
                  return ahead >= 1 && ahead <= 9
                })
                return (
                  <button
                    key={tile.id}
                    type="button"
                    onClick={() => setSelectedTargetTileId(tile.id)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-extrabold transition ${
                      selected
                        ? isNetSkill
                          ? 'border-cyan-300 bg-cyan-500/20 text-white shadow'
                          : 'border-rose-300 bg-rose-500/20 text-white shadow'
                        : 'border-white/10 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-3 w-3 shrink-0 rounded-sm border border-white/50"
                        style={{ backgroundColor: getTileColor(tile) }}
                      />
                      <span className="truncate">
                        #{tile.id} {tile.name}
                      </span>
                      {isNetSkill && (
                        <span className="shrink-0 rounded bg-cyan-500/20 px-1.5 py-0.5 text-[9px] text-cyan-200">
                          Jerat #{prevId},#{tile.id},#{nextId}
                        </span>
                      )}
                      {nearbyOpp && (
                        <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[9px] text-amber-200">
                          Jalur {nearbyOpp.name}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-[11px]">
                      {owner ? (
                        <span style={{ color: owner.color }}>
                          {owner.id === cardPlayer.id ? 'Milikmu' : `Milik ${owner.name}`}
                        </span>
                      ) : (
                        <span className="text-slate-400">{tile.type === 'property' ? 'Properti' : 'Petak Papan'}</span>
                      )}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {pendingCard.kind === 'precision_roll' && (
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(
              [
                {
                  parity: 'odd' as const,
                  title: '🎲 Dadu Ganjil',
                  subtitle: 'Angka: 3, 5, 7, 9, 11',
                  stepsList: [3, 5, 7, 9, 11],
                },
                {
                  parity: 'even' as const,
                  title: '🎲 Dadu Genap',
                  subtitle: 'Angka: 2, 4, 6, 8, 10, 12',
                  stepsList: [2, 4, 6, 8, 10, 12],
                },
              ] as const
            ).map((opt) => {
              const selected = selectedRollParity === opt.parity
              return (
                <button
                  key={opt.parity}
                  type="button"
                  onClick={() => setSelectedRollParity(opt.parity)}
                  className={`flex cursor-pointer flex-col gap-2 rounded-2xl border-2 p-3.5 text-left transition ${
                    selected
                      ? 'border-cyan-300 bg-cyan-500/20 text-white shadow'
                      : 'border-white/10 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                  }`}
                >
                  <div>
                    <div className="font-display text-base font-black text-amber-300">
                      {opt.title}
                    </div>
                    <div className="text-[11px] font-bold text-slate-300">{opt.subtitle}</div>
                  </div>
                  <div className="space-y-1 border-t border-white/10 pt-2">
                    {opt.stepsList.map((steps) => {
                      const dest = getTileById((cardPlayer.position + steps) % boardSize, game.config)
                      const ownerId = game.owners[dest.id]
                      const owner = ownerId ? game.players.find((p) => p.id === ownerId) : null
                      return (
                        <div
                          key={steps}
                          className="flex items-center justify-between gap-2 text-[11px] font-semibold"
                        >
                          <span className="truncate text-slate-200">
                            <span className="font-extrabold text-cyan-300">+{steps}</span> →{' '}
                            {dest.shortName}
                          </span>
                          <span
                            className={`shrink-0 text-[10px] font-bold ${
                              dest.id === goToJailTileId
                                ? 'text-rose-400'
                                : owner && owner.id !== cardPlayer.id
                                  ? 'text-amber-300'
                                  : isOwnableTile(dest) && !owner
                                    ? 'text-emerald-300'
                                    : 'text-slate-400'
                            }`}
                          >
                            {dest.id === goToJailTileId
                              ? 'Penjara'
                              : owner
                                ? owner.id === cardPlayer.id
                                  ? 'Milikmu'
                                  : owner.name
                                : isOwnableTile(dest)
                                  ? `$${dest.price}`
                                  : 'Khusus'}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </button>
              )
            })}
          </div>
        )}

        {pendingCard.kind === 'hijack_property' && (
          <div className="mb-4 max-h-64 space-y-1.5 overflow-y-auto pr-1 [contain:layout_paint]">
            {oppHijackableTiles.map((tile) => {
              const ownerId = game.owners[tile.id]
              const owner = game.players.find((p) => p.id === ownerId)
              const houses = game.houses[tile.id] ?? 0
              const selected = selectedTargetTileId === tile.id
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => setSelectedTargetTileId(tile.id)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                    selected
                      ? 'border-amber-300 bg-amber-400/20 text-white shadow'
                      : 'border-white/10 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm border border-white/50"
                      style={{ backgroundColor: getTileColor(tile) }}
                    />
                    <span className="truncate">
                      #{tile.id} {tile.name}
                    </span>
                    {houses > 0 && (
                      <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-200">
                        {houses >= 5 ? '🏨 Hotel' : `🏠 ${houses}`}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-[11px]" style={{ color: owner?.color }}>
                    Milik {owner?.name ?? 'Lawan'}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {pendingCard.kind === 'curse_roll' && (
          <div className="mb-4 max-h-64 space-y-1.5 overflow-y-auto pr-1 [contain:layout_paint]">
            {curseableOpponents.map((opp) => {
              const selected = selectedTargetPlayerId === opp.id
              return (
                <button
                  key={opp.id}
                  type="button"
                  onClick={() => setSelectedTargetPlayerId(opp.id)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                    selected
                      ? 'border-rose-300 bg-rose-500/20 text-white shadow'
                      : 'border-white/10 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border border-white/60"
                      style={{ backgroundColor: opp.color }}
                    />
                    <span className="truncate">{opp.name}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-slate-300">
                    Petak #{opp.position} • Kas ${opp.cash.toLocaleString()}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {pendingCard.kind === 'pickpocket' && (
          <div className="mb-4 max-h-64 space-y-1.5 overflow-y-auto pr-1 [contain:layout_paint]">
            {pickpocketOpponents.map(({ player: opp, distance, direction, inRange }) => {
              const estLoot = getPickpocketAmount(opp.cash)
              const selected = inRange && selectedTargetPlayerId === opp.id
              const distLabel =
                direction === 'same'
                  ? 'Sepetak'
                  : direction === 'ahead'
                    ? `+${distance} depan`
                    : `-${distance} belakang`
              const outOfRange = distance > PICKPOCKET_MAX_DISTANCE
              return (
                <button
                  key={opp.id}
                  type="button"
                  disabled={!inRange}
                  onClick={() => {
                    if (inRange) setSelectedTargetPlayerId(opp.id)
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                    !inRange
                      ? 'cursor-not-allowed border-white/5 bg-slate-950/35 text-slate-500 opacity-50'
                      : selected
                        ? 'cursor-pointer border-amber-300 bg-amber-400/20 text-white shadow'
                        : 'cursor-pointer border-white/10 bg-slate-950/60 text-slate-200 hover:bg-slate-800/80'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border border-white/60"
                      style={{ backgroundColor: opp.color }}
                    />
                    <span className="truncate">{opp.name}</span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] ${
                        inRange
                          ? 'bg-cyan-500/20 text-cyan-200'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {outOfRange ? `Di luar jangkauan (${distLabel})` : distLabel}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 text-[11px] ${
                      inRange ? 'text-emerald-300' : 'text-slate-500'
                    }`}
                  >
                    {outOfRange
                      ? `Kas $${opp.cash.toLocaleString()}`
                      : opp.cash <= 0
                        ? 'Kas $0'
                        : `Kas $${opp.cash.toLocaleString()} • Copet +$${estLoot}`}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {!(pendingCard.kind === 'packet_sniffer' && !pendingCard.sniffRevealed) && (
          <div
            className={`grid gap-2 sm:flex sm:justify-end ${
              pendingCard.kind !== 'packet_sniffer' && pendingCard.kind !== 'packet_split'
                ? 'grid-cols-2'
                : 'grid-cols-1'
            }`}
          >
            {pendingCard.kind !== 'packet_sniffer' && pendingCard.kind !== 'packet_split' && (
              <GameButton
                variant="slate"
                size="sm"
                className="w-full px-2.5 py-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
                disabled={isAnimating}
                title={
                  pendingCard.sourceSkillId
                    ? 'Batalkan skill tanpa terkena cooldown'
                    : 'Lewati aksi kartu'
                }
                onClick={() =>
                  void dispatchAction({ type: 'SKIP_CARD_ACTION', playerId: cardPlayer.id })
                }
              >
                <span className="truncate">
                  {pendingCard.sourceSkillId ? 'BATALKAN' : 'LEWATI'}
                </span>
              </GameButton>
            )}
            <GameButton
              variant="gold"
              size="sm"
              className="w-full px-2.5 py-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
              disabled={isAnimating || !canConfirm}
              onClick={() =>
                void dispatchAction({
                  type: 'RESOLVE_CARD_TARGET',
                  playerId: cardPlayer.id,
                  sourceTileId: selectedSourceTileId ?? undefined,
                  targetTileId: selectedTargetTileId ?? undefined,
                  targetPlayerId: selectedTargetPlayerId ?? undefined,
                  targetGroup: selectedTargetGroup ?? undefined,
                  choiceOption:
                    pendingCard.kind === 'risk_choice' ? selectedChoiceOption : undefined,
                  trapKind: pendingCard.kind === 'place_trap' ? selectedTrapKind : undefined,
                  targetRollTotal:
                    pendingCard.kind === 'packet_split'
                      ? (selectedSplitSteps ?? undefined)
                      : undefined,
                  targetRollParity:
                    pendingCard.kind === 'precision_roll' ? selectedRollParity : undefined,
                })
              }
            >
              <Sparkles className="h-4 w-4" />
              KONFIRMASI AKSI
            </GameButton>
          </div>
        )}
        </div>
      </GamePanel>
    </GameModal>
  )
}
