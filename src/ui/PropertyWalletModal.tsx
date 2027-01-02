import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import {
  Ban,
  Bomb,
  Briefcase,
  Building2,
  Home,
  KeyRound,
  Repeat,
  Shield,
  ShieldCheck,
  Sparkles,
  Tag,
  UserX,
  Wallet,
  X,
  Zap,
} from 'lucide-react'
import {
  CHANCE_CARDS,
  COLOR_GROUP_HEX,
  getColorGroupLabel,
  COMMUNITY_CHEST_CARDS,
  MAX_COMPLEX_INVESTOR_SHARE,
  MAX_PLAYER_INVESTED_COMPLEXES,
  UTILITY_DICE_MULTIPLIERS,
  calculateTileRent,
  canSellInvestmentShare,
  computeComplexValuation,
  computeInvestorPartialRent,
  computeInvestorSellRefund,
  formatRentMultiplier,
  getActiveSkill,
  getBoardTiles,
  getComplexInvestment,
  getComplexSingleOwner,
  getPassiveSkill,
  getRentPhaseMultiplier,
  getTileById,
  matchesTileSearchQuery,
  teamOwnsFullColorGroup,
} from '../engine'
import type { ColorGroup, ComplexInvestment, GameConfig, GameState, HeldDeckCard, HiddenTrapKind, Player, Tile } from '../engine'
import { canViewPlayerHiddenTraps, isPlayerControlledLocally, useGameStore } from '../store/gameStore'
import {
  CountryFlag,
  DeedCard,
  GameBadge,
  GameButton,
  GameModal,
  GamePanel,
  ModalSearchInput,
  PropertyManageButtons,
  TokenIcon,
} from './components'

function isGroupComplete(
  owners: Record<number, string>,
  ownerId: string,
  group?: ColorGroup,
  config?: Partial<GameConfig> | null,
): boolean {
  if (!group) return false
  const groupTiles = getBoardTiles(config).filter((t) => t.group === group)
  return groupTiles.length > 0 && groupTiles.every((t) => owners[t.id] === ownerId)
}

function resolveHeldCardTitles(held: HeldDeckCard[] | undefined): string[] {
  if (!held || held.length === 0) return []
  return held
    .map((entry) => {
      const list = entry.deck === 'chance' ? CHANCE_CARDS : COMMUNITY_CHEST_CARDS
      return list[entry.cardIndex]?.title
    })
    .filter((t): t is string => Boolean(t))
}

function WalletInvestmentCard({
  grp,
  inv,
  groupOwner,
  player,
  game,
  canManageNow,
  onSell,
}: {
  grp: ColorGroup
  inv: ComplexInvestment
  groupOwner: Player | undefined
  player: Player
  game: GameState
  canManageNow: boolean
  onSell: (sellPercent: number) => void
}) {
  const [sellPct, setSellPct] = useState(inv.sharePercent)

  const valuation = computeComplexValuation(game, grp)
  const fullRefund = computeInvestorSellRefund(valuation, inv.sharePercent)
  const clampedSell = Math.max(1, Math.min(inv.sharePercent, sellPct))
  const sellCheck = canSellInvestmentShare(game, player.id, grp, clampedSell)
  const remainingAfterSell = inv.sharePercent - clampedSell
  const isFullFreeRent = inv.sharePercent >= MAX_COMPLEX_INVESTOR_SHARE
  const samplePay1000 = computeInvestorPartialRent(1000, inv.sharePercent)
  const willLoseFreeRent = isFullFreeRent && remainingAfterSell > 0 && remainingAfterSell < MAX_COMPLEX_INVESTOR_SHARE

  return (
    <div className="rounded-xl border border-amber-400/45 bg-amber-950/40 p-2.5 sm:col-span-2">
      <div className="flex items-start gap-2.5">
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/30 text-white"
          style={{ backgroundColor: COLOR_GROUP_HEX[grp] }}
        >
          <Briefcase className="h-4 w-4 drop-shadow" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 font-display text-xs font-extrabold text-amber-200">
            <span>
              Saham Investor {inv.sharePercent}% • {getColorGroupLabel(grp, game.config)}
            </span>
            {isFullFreeRent ? (
              <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[9px] text-emerald-200">
                ✅ Gratis Sewa $0 (40%)
              </span>
            ) : (
              <span
                className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[9px] text-amber-200"
                title={`Belum 40%: bayar (Sewa × 50%) - ${inv.sharePercent}%`}
              >
                ⚠️ Diskon (Sewa×50%)-{inv.sharePercent}% (Butuh 40% utk $0)
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[10px] leading-snug text-slate-300">
            Pemilik: <strong style={{ color: groupOwner?.color ?? '#fff' }}>{groupOwner?.name ?? '-'}</strong> • Valuasi: ${valuation.toLocaleString()} • Modal masuk: ${inv.totalInvested.toLocaleString()} • Cair Penuh Bank (75%): <strong className="text-emerald-300">${fullRefund.toLocaleString()}</strong>
          </p>
          <p className="mt-0.5 text-[10px] leading-snug text-slate-400">
            {isFullFreeRent
              ? `Terima ${inv.sharePercent}% dividen sewa (+15% Korporat) & jual rumah; bebas sewa $0 tiap singgah. Kebal Ambil Alih/Tukar Paksa (tetap mempan Bongkar Rumah).`
              : `Terima ${inv.sharePercent}% dividen sewa (+15% Korporat). Saat singgah sendiri bayar rumus (Sewa×50%)-${inv.sharePercent}% (cth $1.000 → $${samplePay1000}) sampai Top-Up 40%.`}
          </p>
        </div>
      </div>

      {canManageNow && (
        <div className="mt-2.5 space-y-2 rounded-xl border border-white/10 bg-slate-950/65 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold">
            <span className="text-sky-200">
              Jual Saham ke Bank (75% Valuasi = <code>${valuation.toLocaleString()} × {clampedSell}% × 0.75</code>)
            </span>
            <span className="font-extrabold text-emerald-300">
              Cair +${sellCheck.refund.toLocaleString()} (Sisa {remainingAfterSell}%)
            </span>
          </div>

          <input
            type="range"
            min={1}
            max={inv.sharePercent}
            step={1}
            value={clampedSell}
            onChange={(e) => setSellPct(Number(e.target.value))}
            className="w-full cursor-pointer accent-emerald-400"
          />

          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap gap-1">
              {[5, 10, 20]
                .filter((p) => p < inv.sharePercent)
                .map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setSellPct(pct)}
                    className={`cursor-pointer rounded-lg border px-2 py-0.5 text-[10px] font-extrabold transition ${
                      clampedSell === pct
                        ? 'border-emerald-300 bg-emerald-400 text-slate-950'
                        : 'border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    -{pct}%
                  </button>
                ))}
              <button
                type="button"
                onClick={() => setSellPct(inv.sharePercent)}
                className={`cursor-pointer rounded-lg border px-2 py-0.5 text-[10px] font-extrabold transition ${
                  clampedSell === inv.sharePercent
                    ? 'border-amber-300 bg-amber-400 text-slate-950'
                    : 'border-amber-400/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                }`}
              >
                Jual Semua ({inv.sharePercent}%)
              </button>
            </div>

            <GameButton
              variant="green"
              size="sm"
              disabled={!sellCheck.ok}
              title={sellCheck.reason}
              onClick={() => onSell(clampedSell)}
            >
              Jual {clampedSell}% (+${sellCheck.refund.toLocaleString()})
            </GameButton>
          </div>

          <div className="text-[10px] font-semibold text-slate-400">
            {remainingAfterSell === 0
              ? `• Menjual semua melepaskan kepemilikan investor (Pemilik kembali 100%, +1 slot ${MAX_PLAYER_INVESTED_COMPLEXES} kompleks terbuka). Untuk jual ke pemain lain dengan harga nego, gunakan Trade (wajib full).`
              : willLoseFreeRent
                ? '⚠️ Menjual sebagian ke bawah 40% akan menonaktifkan Gratis Sewa $0 sampai di-Top-Up ke 40% lagi.'
                : `• Sisa ${remainingAfterSell}% tetap menghasilkan dividen sewa & ikut patungan sesuai porsi baru.`}
          </div>
        </div>
      )}
    </div>
  )
}

export function PropertyWalletModal() {
  const [inspectTile, setInspectTile] = useState<Tile | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const deferredSearchQuery = useDeferredValue(searchQuery)
  const [confirmKickPlayerId, setConfirmKickPlayerId] = useState<string | null>(null)
  const tabBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const game = useGameStore((s) => s.game)
  const dispatchAction = useGameStore((s) => s.dispatchAction)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const walletPlayerId = useGameStore((s) => s.walletPlayerId)
  const setWalletPlayerId = useGameStore((s) => s.setWalletPlayerId)

  useEffect(() => {
    if (!walletPlayerId) return
    const el = tabBtnRefs.current[walletPlayerId]
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
    }
  }, [walletPlayerId])
  const onlineSessionId = useGameStore((s) => s.onlineSessionId)
  const onlineHostSessionId = useGameStore((s) => s.onlineHostSessionId)
  const kickOnlinePlayer = useGameStore((s) => s.kickOnlinePlayer)
  const players = useGameStore((s) => s.game.players)
  const currentPlayerIndex = useGameStore((s) => s.game.currentPlayerIndex)
  const owners = useGameStore((s) => s.game.owners)
  const houses = useGameStore((s) => s.game.houses)
  const mortgaged = useGameStore((s) => s.game.mortgaged)
  const rentBoostByPlayer = useGameStore((s) => s.game.rentBoostByPlayer ?? {})
  const skillRentBoostByPlayer = useGameStore((s) => s.game.skillRentBoostByPlayer ?? {})
  const embargoedGroups = useGameStore((s) => s.game.embargoedGroups ?? {})
  const complexInvestors = useGameStore((s) => s.game.complexInvestors ?? {})
  const rentPhase = useGameStore((s) => s.game.rentPhase ?? 1)
  const config = game.config
  const festivalTileId = game.festivalTileId ?? null
  const districtEconomy = game.districtEconomy ?? null
  const monumentPrices = game.monumentPrices ?? {}
  const boardTiles = getBoardTiles(config)
  const phaseMultiplier = getRentPhaseMultiplier(rentPhase)
  const reverseRentCasterId = useGameStore((s) => s.game.reverseRentCasterId ?? null)
  const hiddenTraps = useGameStore((s) => s.game.hiddenTraps ?? [])
  const bonusRolls = useGameStore((s) => s.game.bonusRolls ?? 0)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const phase = useGameStore((s) => s.game.phase)
  const pendingDebt = useGameStore((s) => s.game.pendingDebt)

  const player = players.find((p) => p.id === walletPlayerId) ?? null
  const isActiveTurnPlayer = Boolean(
    player && players[currentPlayerIndex]?.id === player.id && phase !== 'game_over',
  )
  const canManageInvestorShares = Boolean(
    !isAnimating &&
      player &&
      isActiveTurnPlayer &&
      isPlayerControlledLocally(playMode, localPlayerId, player) &&
      (phase === 'awaiting_roll' ||
        phase === 'awaiting_end_turn' ||
        phase === 'awaiting_debt_settlement'),
  )
  const ownedTiles = useMemo(
    () => (player ? boardTiles.filter((t) => owners[t.id] === player.id) : []),
    [player, boardTiles, owners],
  )

  const completeGroups = useMemo(() => {
    const set = new Set<ColorGroup>()
    if (!player) return set
    for (const tile of ownedTiles) {
      if (
        tile.group &&
        !set.has(tile.group) &&
        isGroupComplete(owners, player.id, tile.group, config)
      ) {
        set.add(tile.group)
      }
    }
    return set
  }, [player, ownedTiles, owners, config])

  const utilityCount = useMemo(
    () => ownedTiles.filter((t) => t.type === 'utility').length,
    [ownedTiles],
  )

  const ownedTileCards = useMemo(() => {
    if (!player) return []
    const filtered = deferredSearchQuery.trim()
      ? ownedTiles.filter((tile) => matchesTileSearchQuery(tile, deferredSearchQuery))
      : ownedTiles
    return filtered.map((tile) => {
      const color = tile.group
        ? COLOR_GROUP_HEX[tile.group]
        : tile.type === 'railroad'
          ? '#d694ff'
          : tile.type === 'toll_bridge'
            ? '#0f766e'
            : tile.type === 'commercial_hub'
              ? '#be185d'
              : tile.type === 'monument'
                ? '#b45309'
                : '#0ea5e9'
      const fullSet = Boolean(tile.group && completeGroups.has(tile.group))
      const level = houses[tile.id] ?? 0
      const isMortgaged = Boolean(mortgaged[tile.id])
      const isEmbargoed = Boolean(tile.group && embargoedGroups[tile.group])
      const tileInv = tile.group
        ? getComplexInvestment({ complexInvestors, owners }, tile.group)
        : null
      const activeRentLabel =
        isMortgaged || isEmbargoed
          ? '$0'
          : tile.type === 'utility'
            ? utilityCount >= 2
              ? `${Math.floor(UTILITY_DICE_MULTIPLIERS[1] * phaseMultiplier)}x Dadu`
              : `${Math.floor(UTILITY_DICE_MULTIPLIERS[0] * phaseMultiplier)}x Dadu`
            : `$${calculateTileRent(
                tile,
                owners,
                7,
                houses,
                mortgaged,
                rentBoostByPlayer,
                embargoedGroups,
                player.passiveSkill,
                skillRentBoostByPlayer,
                rentPhase,
                complexInvestors,
                Boolean(
                  tile.group &&
                    teamOwnsFullColorGroup(
                      { owners, players, config },
                      player.id,
                      tile.group,
                    ),
                ),
                { config, festivalTileId, districtEconomy, monumentPrices },
              )}`
      return {
        tile,
        color,
        fullSet,
        level,
        isMortgaged,
        isEmbargoed,
        tileInv,
        activeRentLabel,
      }
    })
  }, [
    player,
    ownedTiles,
    deferredSearchQuery,
    completeGroups,
    houses,
    mortgaged,
    embargoedGroups,
    complexInvestors,
    owners,
    utilityCount,
    phaseMultiplier,
    rentBoostByPlayer,
    skillRentBoostByPlayer,
    rentPhase,
    players,
    config,
    festivalTileId,
    districtEconomy,
    monumentPrices,
  ])

  const isHostOnline = Boolean(
    playMode === 'online' && onlineSessionId && onlineHostSessionId === onlineSessionId,
  )
  const canHostKickPlayer = Boolean(
    isHostOnline &&
      player &&
      !player.isBot &&
      !player.bankrupt &&
      player.id !== localPlayerId &&
      phase !== 'game_over',
  )

  const closeModal = () => {
    setInspectTile(null)
    setSearchQuery('')
    setConfirmKickPlayerId(null)
    setWalletPlayerId(null)
  }

  return (
    <>
      <GameModal
        open={Boolean(player && !inspectTile)}
        maxWidthClass="max-w-2xl short:max-w-[46rem]"
        zIndexClass="z-40"
        onBackdropClick={closeModal}
      >
        {player && (
          <div className="flex max-h-[88dvh] w-full flex-col items-center gap-2 short:max-h-[90dvh]">
            {/* Floating Dynamic Island: Single-Row Scrollable Player Switcher + Pinned Close X */}
            <div className="flex w-full shrink-0 items-center gap-1.5 rounded-full border-2 border-white/20 bg-slate-950/92 p-1.5 shadow-[0_10px_28px_rgba(2,6,23,0.75)] backdrop-blur-md sm:w-auto sm:max-w-full">
              <div className="flex min-w-0 flex-1 flex-nowrap items-center gap-1 overflow-x-auto px-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {players.map((p) => {
                  const count = boardTiles.filter((t) => owners[t.id] === p.id).length
                  const active = p.id === player.id
                  return (
                    <button
                      key={p.id}
                      ref={(node) => {
                        tabBtnRefs.current[p.id] = node
                      }}
                      type="button"
                      onClick={(e) => {
                        setWalletPlayerId(p.id)
                        e.currentTarget.scrollIntoView({
                          behavior: 'smooth',
                          inline: 'center',
                          block: 'nearest',
                        })
                      }}
                      className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 font-display text-[11px] font-bold whitespace-nowrap transition sm:text-xs ${
                        active
                          ? 'border-amber-200 bg-amber-400 text-slate-950 shadow-[0_0_12px_rgba(251,191,36,0.45)]'
                          : 'border-white/10 bg-slate-900/80 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/60"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="max-w-[92px] truncate sm:max-w-[120px]">{p.name}</span>
                      <span className="shrink-0 opacity-75">({count})</span>
                    </button>
                  )
                })}
              </div>

              <button
                type="button"
                aria-label="Tutup Dompet Kartu"
                onClick={closeModal}
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-slate-800/90 text-slate-200 transition hover:border-rose-300/70 hover:bg-rose-600 hover:text-white active:scale-95"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <GamePanel className="flex min-h-0 w-full flex-1 flex-col overflow-hidden p-3 short:p-3 sm:p-5">
            {/* Active Player Wallet Header */}
            <div className="flex shrink-0 flex-col gap-2.5 rounded-2xl border border-white/15 bg-slate-950/60 px-3 py-2.5 sm:px-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-white/40 text-white shadow sm:h-11 sm:w-11"
                    style={{ backgroundColor: player.color }}
                  >
                    <TokenIcon shape={player.token} className="h-5 w-5 sm:h-6 sm:w-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-display text-base font-extrabold text-white sm:text-lg">
                      Dompet Kartu {player.name}
                    </h2>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-bold text-sky-200 sm:text-xs">
                      <span className="whitespace-nowrap">
                        Uang: ${player.cash.toLocaleString()}
                      </span>
                      <span className="opacity-60">•</span>
                      <span className="whitespace-nowrap">{ownedTiles.length} Properti</span>
                      {completeGroups.size > 0 && (
                        <>
                          <span className="opacity-60">•</span>
                          <span className="whitespace-nowrap text-amber-300">
                            {completeGroups.size} Komplek Penuh (2x Sewa)
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                {canHostKickPlayer && player && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    {confirmKickPlayerId === player.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setConfirmKickPlayerId(null)}
                          className="cursor-pointer rounded-xl border border-white/15 bg-slate-800 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-200 hover:bg-slate-700"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            kickOnlinePlayer(player.id)
                            setConfirmKickPlayerId(null)
                            closeModal()
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-rose-300/60 bg-rose-600 px-3 py-1.5 text-[11px] font-black text-white shadow hover:bg-rose-500"
                        >
                          <UserX className="h-3.5 w-3.5" />
                          Ya, Kick → Bot
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        title="Keluarkan pemain AFK agar sementara dimainkan Bot AI (pemain tetap bisa join kembali kapan saja)"
                        onClick={() => setConfirmKickPlayerId(player.id)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-rose-400/45 bg-rose-950/60 px-2.5 py-1.5 text-[11px] font-extrabold text-rose-200 transition hover:border-rose-400/80 hover:bg-rose-900/80"
                      >
                        <UserX className="h-3.5 w-3.5" />
                        Kick → Bot
                      </button>
                    )}
                  </div>
                )}
              </div>
              {phase === 'awaiting_debt_settlement' &&
                pendingDebt &&
                pendingDebt.playerId === player.id && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold ${
                      player.cash >= pendingDebt.amount
                        ? 'border-emerald-400/50 bg-emerald-950/50 text-emerald-300'
                        : 'border-rose-400/50 bg-rose-950/50 text-rose-200'
                    }`}
                  >
                    <span>Tagihan: ${pendingDebt.amount.toLocaleString()}</span>
                    <span className="text-[11px]">
                      {player.cash >= pendingDebt.amount
                        ? 'Dana Cukup! Tutup untuk Bayar'
                        : `Kurang $${(pendingDebt.amount - player.cash).toLocaleString()} — Klik kartu untuk jual/gadai`}
                    </span>
                  </div>
                )}
            </div>

            {/* Scroll-safe Body: Holdable Cards & Investor Shares shown in full (Priority 1), Property List compact below (Priority 2) */}
            <div className="mt-2.5 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1 [contain:layout_paint]">
            {/* Holdable Cards & Active Buffs Showcase */}
            {(() => {
              const angelCount = player.angelCards ?? 0
              const jailCount = player.jailCards ?? 0
              const discountCount = player.buildDiscountCards ?? 0
              const shieldCount = player.takeoverShieldCards ?? 0
              const hasRentBoost = Boolean(rentBoostByPlayer[player.id] && !player.bankrupt)
              const hasSkillRentBoost = Boolean(
                !hasRentBoost && skillRentBoostByPlayer[player.id] && !player.bankrupt,
              )
              const hasReverseRent = Boolean(reverseRentCasterId === player.id && !player.bankrupt)
              const hasBonusTurn = isActiveTurnPlayer && bonusRolls > 0
              const canSeeTraps = canViewPlayerHiddenTraps(
                playMode,
                localPlayerId,
                players,
                players[currentPlayerIndex]?.id,
                player.id,
              )
              const ownVisibleTraps = canSeeTraps
                ? hiddenTraps.filter((tr) => tr.ownerId === player.id)
                : []
              const trapKindLabels: Record<HiddenTrapKind, string> = {
                cash_bomb: 'Bom Tunai (25%)',
                teleport_owner: 'Portal Sewa Paksa',
                steal_card: 'Rampas Kartu',
                jail_trap: 'Jebakan Penjara',
                net_snare: 'Jaring Taktis (±1)',
              }
              const embargoedOwnedGroups = Array.from(
                new Set(
                  ownedTiles
                    .map((t) => t.group)
                    .filter((g): g is ColorGroup => Boolean(g && embargoedGroups[g])),
                ),
              )
              const passiveSkillDef = getPassiveSkill(player.passiveSkill)
              const activeSkillDef = getActiveSkill(player.activeSkill)
              const skillCooldown = player.activeSkillCooldown ?? 0
              const heldInvestments = (
                Object.entries(complexInvestors) as [
                  ColorGroup,
                  NonNullable<(typeof complexInvestors)[ColorGroup]>,
                ][]
              ).filter(([, inv]) => inv && inv.investorId === player.id && inv.sharePercent > 0)
              const hasAnyCardOrBuff =
                Boolean(passiveSkillDef) ||
                Boolean(activeSkillDef) ||
                angelCount > 0 ||
                jailCount > 0 ||
                discountCount > 0 ||
                shieldCount > 0 ||
                hasRentBoost ||
                hasSkillRentBoost ||
                hasReverseRent ||
                Boolean(player.rentImmunity) ||
                hasBonusTurn ||
                ownVisibleTraps.length > 0 ||
                embargoedOwnedGroups.length > 0 ||
                heldInvestments.length > 0

              const angelTitles = resolveHeldCardTitles(player.heldAngelCards)
              const jailTitles = resolveHeldCardTitles(player.heldJailCards)
              const discountTitles = resolveHeldCardTitles(player.heldBuildDiscountCards)
              const shieldTitles = resolveHeldCardTitles(player.heldTakeoverShieldCards)

              return (
                <div className="rounded-2xl border border-amber-300/20 bg-slate-950/55 p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="font-display text-xs font-extrabold tracking-wide text-amber-200 uppercase">
                      Kartu Pegangan &amp; Efek Aktif
                    </span>
                    <span className="text-[11px] font-bold text-slate-400">
                      {angelCount + jailCount + discountCount + shieldCount} Kartu
                      {heldInvestments.length > 0 ? ` • ${heldInvestments.length} Saham Investor` : ''}
                    </span>
                  </div>

                  {!hasAnyCardOrBuff ? (
                    <p className="text-[11px] font-semibold text-slate-400">
                      Belum memiliki kartu pegangan (Kartu Angel, Bebas Penjara, Voucher Diskon 50%, atau Perisai Anti-Takeover).
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {passiveSkillDef && (
                        <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/40 bg-amber-950/35 p-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/25 text-base">
                            {passiveSkillDef.emoji}
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-xs font-extrabold text-amber-200">
                              Pasif: {passiveSkillDef.name}
                            </div>
                            <p className="text-[10px] leading-snug text-slate-300">
                              {passiveSkillDef.description}
                            </p>
                          </div>
                        </div>
                      )}

                      {activeSkillDef && (
                        <div className="flex items-start gap-2.5 rounded-xl border border-cyan-400/40 bg-cyan-950/35 p-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/25 text-base">
                            {activeSkillDef.emoji}
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-xs font-extrabold text-cyan-200">
                              Aktif: {activeSkillDef.name}{' '}
                              <span className="text-[10px] font-bold text-slate-300">
                                ({skillCooldown > 0 ? `CD ${skillCooldown}t` : 'Siap!'})
                              </span>
                            </div>
                            <p className="text-[10px] leading-snug text-slate-300">
                              {activeSkillDef.description}
                            </p>
                          </div>
                        </div>
                      )}

                      {angelCount > 0 && (
                        <div className="flex items-start gap-2.5 rounded-xl border border-sky-400/40 bg-sky-950/45 p-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/25 text-sky-300">
                            <ShieldCheck className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-display text-xs font-extrabold text-sky-200">
                                Kartu Angel ×{angelCount}
                              </span>
                            </div>
                            <p className="text-[10px] leading-snug text-slate-300">
                              {angelTitles[0]
                                ? `${angelTitles.join(', ')} — Gratis 1× sewa mahal ($0).`
                                : 'Gratis 1× tagihan sewa mahal ($0) saat singgah di properti lawan.'}
                            </p>
                          </div>
                        </div>
                      )}

                      {jailCount > 0 && (
                        <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/40 bg-amber-950/40 p-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/25 text-amber-300">
                            <KeyRound className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-xs font-extrabold text-amber-200">
                              Bebas Penjara ×{jailCount}
                            </div>
                            <p className="text-[10px] leading-snug text-slate-300">
                              {jailTitles[0]
                                ? `${jailTitles.join(', ')} — Keluar gratis atau tukar saat Trade.`
                                : 'Keluar Penjara gratis kapan saja atau tukar saat Trade.'}
                            </p>
                          </div>
                        </div>
                      )}

                      {discountCount > 0 && (
                        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-400/40 bg-emerald-950/45 p-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/25 text-emerald-300">
                            <Tag className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-xs font-extrabold text-emerald-200">
                              Voucher Diskon 50% ×{discountCount}
                            </div>
                            <p className="text-[10px] leading-snug text-slate-300">
                              {discountTitles[0]
                                ? `${discountTitles.join(', ')} — Hemat 50% biaya bangun 1 Rumah/Hotel.`
                                : 'Potong 50% biaya bangun 1 Rumah/Hotel lewat menu properti.'}
                            </p>
                          </div>
                        </div>
                      )}

                      {shieldCount > 0 && (
                        <div className="flex items-start gap-2.5 rounded-xl border border-violet-400/40 bg-violet-950/45 p-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/25 text-violet-300">
                            <Shield className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-xs font-extrabold text-violet-200">
                              Perisai Anti-Takeover ×{shieldCount}
                            </div>
                            <p className="text-[10px] leading-snug text-slate-300">
                              {shieldTitles[0]
                                ? `${shieldTitles.join(', ')} — Otomatis gagalkan 1× sabotase/takeover lawan.`
                                : 'Otomatis gagalkan 1× Ambil Alih, Tukar, Gadai, atau Bongkar lawan.'}
                            </p>
                          </div>
                        </div>
                      )}

                      {hasRentBoost && (
                        <div className="flex items-center gap-2 rounded-xl border border-yellow-300/40 bg-yellow-950/35 px-2.5 py-2 text-[11px] font-extrabold text-yellow-200">
                          <Sparkles className="h-4 w-4 shrink-0 text-yellow-300" />
                          <span>Festival Turis Aktif: Semua properti 2× Sewa!</span>
                        </div>
                      )}

                      {hasSkillRentBoost && (
                        <div className="flex items-center gap-2 rounded-xl border border-yellow-300/40 bg-yellow-950/35 px-2.5 py-2 text-[11px] font-extrabold text-yellow-200">
                          <Sparkles className="h-4 w-4 shrink-0 text-yellow-300" />
                          <span>Overdrive Aktif: Semua properti 1.5× Sewa!</span>
                        </div>
                      )}

                      {hasBonusTurn && (
                        <div className="flex items-center gap-2 rounded-xl border border-cyan-300/40 bg-cyan-950/35 px-2.5 py-2 text-[11px] font-extrabold text-cyan-200">
                          <Zap className="h-4 w-4 shrink-0 text-cyan-300" />
                          <span>Giliran Ekstra Tersimpan: +{bonusRolls}× Lempar Dadu!</span>
                        </div>
                      )}

                      {hasReverseRent && (
                        <div className="flex items-center gap-2 rounded-xl border border-purple-300/45 bg-purple-950/45 px-2.5 py-2 text-[11px] font-extrabold text-purple-200">
                          <Repeat className="h-4 w-4 shrink-0 text-purple-300" />
                          <span>Sewa Terbalik Aktif: Pemilik properti bayar ke tamu (1 putaran)!</span>
                        </div>
                      )}

                      {ownVisibleTraps.map((tr) => {
                        const trapTile = getTileById(tr.tileId, config)
                        return (
                          <div
                            key={tr.id}
                            className="flex items-center gap-2 rounded-xl border border-rose-400/50 bg-rose-950/45 px-2.5 py-2 text-[11px] font-extrabold text-rose-100"
                          >
                            <Bomb className="h-4 w-4 shrink-0 text-rose-300" />
                            <span>
                              Ranjau Rahasia di #{trapTile.id} {trapTile.shortName} (
                              {trapKindLabels[tr.kind]})
                            </span>
                          </div>
                        )
                      })}

                      {embargoedOwnedGroups.map((grp) => (
                        <div
                          key={`emb-${grp}`}
                          className="flex items-center gap-2 rounded-xl border border-rose-400/45 bg-rose-950/45 px-2.5 py-2 text-[11px] font-extrabold text-rose-200"
                        >
                          <Ban className="h-4 w-4 shrink-0 text-rose-300" />
                          <span>Grup {grp.toUpperCase()} sedang Embargo (Sewa $0)!</span>
                        </div>
                      ))}

                      {(Object.entries(complexInvestors) as [ColorGroup, NonNullable<(typeof complexInvestors)[ColorGroup]>][])
                        .filter(([, inv]) => inv && inv.investorId === player.id && inv.sharePercent > 0)
                        .map(([grp, inv]) => {
                          const ownerId = getComplexSingleOwner(owners, grp)
                          const groupOwner = players.find((p) => p.id === ownerId)
                          return (
                            <WalletInvestmentCard
                              key={`inv-held-${grp}`}
                              grp={grp}
                              inv={inv}
                              groupOwner={groupOwner}
                              player={player}
                              game={game}
                              canManageNow={canManageInvestorShares}
                              onSell={(sellPercent) =>
                                void dispatchAction({
                                  type: 'SELL_INVESTMENT_SHARE',
                                  playerId: player.id,
                                  group: grp,
                                  sharePercent: sellPercent,
                                })
                              }
                            />
                          )
                        })}
                    </div>
                  )}
                </div>
              )
            })()}

            {/* Compact Owned Property / Complex Section (Priority 2) */}
            <div className="rounded-2xl border border-white/10 bg-slate-950/40 p-2.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="font-display text-xs font-extrabold tracking-wide text-sky-200 uppercase">
                  Properti &amp; Komplek ({ownedTiles.length})
                </span>
              </div>
              {ownedTiles.length > 0 && (
                <ModalSearchInput
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder="Cari properti atau komplek/negara..."
                  className="mb-2"
                />
              )}

              {/* Owned Cards Grid */}
              <div className="max-h-44 overflow-y-auto pr-1 [contain:layout_paint] sm:max-h-48">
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
              ) : ownedTileCards.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/20 bg-slate-950/35 py-8 text-center text-xs font-semibold text-slate-400">
                  Tidak ada properti yang cocok dengan &ldquo;{deferredSearchQuery}&rdquo;.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {ownedTileCards.map(
                    ({
                      tile,
                      color,
                      fullSet,
                      level,
                      isMortgaged,
                      isEmbargoed,
                      tileInv,
                      activeRentLabel,
                    }) => (
                      <button
                        key={tile.id}
                        type="button"
                        onClick={() => setInspectTile(tile)}
                        className="group relative cursor-pointer overflow-hidden rounded-2xl border-2 border-white/80 bg-white p-1 text-left shadow-md transition hover:-translate-y-0.5 hover:border-yellow-300"
                      >
                        <div
                          className="relative flex h-24 flex-col justify-between overflow-hidden rounded-xl p-1.5 text-white"
                          style={{ backgroundColor: color }}
                        >
                          {tile.image && (
                            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] overflow-hidden">
                              <img
                                src={tile.image}
                                alt={tile.name}
                                loading="lazy"
                                decoding="async"
                                className="h-full w-full object-cover"
                              />
                              <div
                                className="pointer-events-none absolute inset-x-0 top-0 h-6"
                                style={{
                                  background: `linear-gradient(to bottom, ${color} 8%, transparent 100%)`,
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
                            {tileInv && (
                              <span
                                className="rounded bg-amber-400 px-1 py-0.5 text-[9px] font-black text-slate-950 shadow"
                                title={`Ada investor memegang ${tileInv.sharePercent}% saham (+15% Sewa Korporat & Kebal Takeover)`}
                              >
                                💼{tileInv.sharePercent}%
                              </span>
                            )}
                          </div>

                          <div className="relative z-10 flex items-end justify-between gap-1">
                            <span className="rounded-lg bg-slate-950/80 px-2 py-0.5 font-display text-xs font-extrabold text-amber-300">
                              Sewa {activeRentLabel}
                              {phaseMultiplier > 1 && !isMortgaged && !isEmbargoed && (
                                <span className="ml-1 text-[10px] text-rose-300">
                                  ({formatRentMultiplier(phaseMultiplier)})
                                </span>
                              )}
                            </span>
                            {isMortgaged ? (
                              <span className="rounded-md bg-rose-600 px-1.5 py-0.5 text-[9px] font-black text-white shadow">
                                Gadai
                              </span>
                            ) : isEmbargoed ? (
                              <span className="rounded-md bg-rose-700 px-1.5 py-0.5 text-[9px] font-black text-amber-100 shadow">
                                Embargo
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
                    ),
                  )}
                </div>
              )}
              </div>
            </div>
            </div>
            </GamePanel>
          </div>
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
            currentPrice={inspectTile.type === 'monument' ? monumentPrices[inspectTile.id] : undefined}
            houseLevel={houses[inspectTile.id] ?? 0}
            mortgaged={Boolean(mortgaged[inspectTile.id])}
            rentPhase={rentPhase}
            activeRent={
              mortgaged[inspectTile.id] ||
              (inspectTile.group && embargoedGroups[inspectTile.group])
                ? 0
                : inspectTile.type === 'utility'
                  ? boardTiles.filter((t) => t.type === 'utility' && owners[t.id] === player.id)
                      .length >= 2
                    ? `${Math.floor(UTILITY_DICE_MULTIPLIERS[1] * phaseMultiplier)}x Dadu`
                    : `${Math.floor(UTILITY_DICE_MULTIPLIERS[0] * phaseMultiplier)}x Dadu`
                  : calculateTileRent(
                      inspectTile,
                      owners,
                      7,
                      houses,
                      mortgaged,
                      rentBoostByPlayer,
                      embargoedGroups,
                      player.passiveSkill,
                      skillRentBoostByPlayer,
                      rentPhase,
                      complexInvestors,
                      Boolean(
                        inspectTile.group &&
                          teamOwnsFullColorGroup(
                            { owners, players, config },
                            player.id,
                            inspectTile.group,
                          ),
                      ),
                      { config, festivalTileId, districtEconomy, monumentPrices },
                    )
            }
            note={
              (() => {
                const inv = inspectTile.group
                  ? getComplexInvestment({ complexInvestors, owners }, inspectTile.group)
                  : null
                const invPlayer = inv ? players.find((p) => p.id === inv.investorId) : null
                return (
                  <span>
                    Pemilik: <strong style={{ color: player.color }}>{player.name}</strong>
                    {mortgaged[inspectTile.id] && (
                      <span className="ml-1.5 text-rose-300">• Tergadai</span>
                    )}
                    {inv && invPlayer && (
                      <span className="mt-1 block text-[11px] font-extrabold text-amber-300">
                        💼 Investor: {invPlayer.name} ({inv.sharePercent}%) • +15% Korporat &amp; Kebal Takeover
                      </span>
                    )}
                  </span>
                )
              })()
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
