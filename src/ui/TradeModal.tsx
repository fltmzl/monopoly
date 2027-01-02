import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { ArrowLeftRight, Briefcase, Check, Eye, KeyRound, Maximize2, Minimize2, RefreshCw, X } from 'lucide-react'
import {
  COLOR_GROUP_HEX,
  getColorGroupLabel,
  MAX_PLAYER_INVESTED_COMPLEXES,
  computeComplexValuation,
  computeInvestorSellRefund,
  getBoardTiles,
  getColorGroupTiles,
  getComplexInvestment,
  getComplexSingleOwner,
  getTileById,
  isTeammate,
  isTileBlockedFromTrade,
  matchesTileSearchQuery,
  type ColorGroup,
  type ComplexInvestment,
  type GameConfig,
  type Player,
  type Tile,
} from '../engine'
import { isPlayerControlledLocally, useGameStore } from '../store/gameStore'
import { GameBadge, GameButton, GameModal, GamePanel, ModalSearchInput } from './components'

function TradeAssetList({
  cash,
  jailCards,
  tileIds,
  investorGroups = [],
  complexInvestors,
  boardConfig,
  cashSign,
  emptyText = 'Tidak ada aset',
}: {
  cash: number
  jailCards: number
  tileIds: number[]
  investorGroups?: ColorGroup[]
  complexInvestors?: Partial<Record<ColorGroup, ComplexInvestment>>
  boardConfig?: Partial<GameConfig> | null
  cashSign: '+' | '-'
  emptyText?: string
}) {
  const hasAny = cash > 0 || jailCards > 0 || tileIds.length > 0 || investorGroups.length > 0
  if (!hasAny) {
    return <div className="text-[11px] font-semibold text-slate-400 italic">{emptyText}</div>
  }
  return (
    <div className="space-y-1">
      {cash > 0 && (
        <div className="font-bold text-white">
          {cashSign} ${cash.toLocaleString()}
        </div>
      )}
      {jailCards > 0 && (
        <div className="font-bold text-amber-200">
          {cashSign} {jailCards} Kartu Bebas Penjara
        </div>
      )}
      {tileIds.map((tid) => {
        const tile = getTileById(tid, boardConfig)
        const dotColor = tile.group
          ? COLOR_GROUP_HEX[tile.group]
          : tile.type === 'railroad'
            ? '#d694ff'
            : tile.type === 'toll_bridge'
              ? '#0f766e'
              : tile.type === 'commercial_hub'
                ? '#be185d'
                : tile.type === 'monument'
                  ? '#b45309'
                  : '#06b6d4'
        return (
          <div key={tid} className="flex items-center gap-1.5 font-bold text-slate-100">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-sm border border-white/40"
              style={{ backgroundColor: dotColor }}
            />
            <span className="truncate">{tile.name}</span>
          </div>
        )
      })}
      {investorGroups.map((grp) => {
        const inv = complexInvestors?.[grp]
        return (
          <div key={`inv-${grp}`} className="flex items-center gap-1.5 font-bold text-amber-200">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-sm border border-amber-200/70"
              style={{ backgroundColor: COLOR_GROUP_HEX[grp] }}
            />
            <Briefcase className="h-3 w-3 shrink-0 text-amber-300" />
            <span className="truncate">
              Saham {getColorGroupLabel(grp, boardConfig) ?? grp} ({inv?.sharePercent ?? '?'}% Full)
            </span>
          </div>
        )
      })}
    </div>
  )
}

function CashInputField({
  value,
  maxCash,
  accentClass,
  onChange,
}: {
  value: number
  maxCash: number
  accentClass: string
  onChange: (next: number) => void
}) {
  const clamped = Math.max(0, Math.min(maxCash, Math.floor(Number.isFinite(value) ? value : 0)))

  return (
    <div className="space-y-1.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-slate-300">Uang Tunai</span>
        <div className="flex items-center gap-1">
          <div className="flex items-center rounded-lg border border-white/20 bg-slate-900 px-2 py-1 focus-within:border-amber-300">
            <span className="mr-1 font-display text-xs font-extrabold text-amber-300">$</span>
            <input
              type="number"
              min={0}
              max={maxCash}
              step={1}
              value={clamped}
              onChange={(e) => {
                const raw = e.target.value
                if (raw === '') {
                  onChange(0)
                  return
                }
                const parsed = Number(raw)
                if (!Number.isNaN(parsed)) {
                  onChange(Math.max(0, Math.min(maxCash, Math.floor(parsed))))
                }
              }}
              className="w-14 bg-transparent text-right font-display text-xs font-extrabold text-white outline-none"
            />
          </div>
          {[50, 100].map((inc) => (
            <button
              key={inc}
              type="button"
              disabled={clamped >= maxCash}
              onClick={() => onChange(Math.min(maxCash, clamped + inc))}
              className="cursor-pointer rounded-lg border border-white/15 bg-slate-800 px-1.5 py-1 text-[10px] font-extrabold text-sky-200 hover:bg-slate-700 disabled:opacity-40"
            >
              +{inc}
            </button>
          ))}
          {clamped > 0 && (
            <button
              type="button"
              onClick={() => onChange(0)}
              className="cursor-pointer rounded-lg border border-rose-400/30 bg-rose-500/15 px-1.5 py-1 text-[10px] font-extrabold text-rose-200 hover:bg-rose-500/25"
            >
              0
            </button>
          )}
        </div>
      </div>

      <input
        type="range"
        min={0}
        max={maxCash}
        step={10}
        value={clamped}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`w-full ${accentClass}`}
      />
    </div>
  )
}

function TradeAssetColumn({
  title,
  titleColor,
  player,
  recipientId,
  tiles,
  cash,
  onCashChange,
  jailCards,
  onJailCardsChange,
  selectedTileIds,
  onToggleTile,
  investorGroups = [],
  selectedInvestorGroups = [],
  onToggleInvestorGroup,
  owners,
  mortgaged,
  houses,
  complexInvestors,
  groupHasBuildings,
  variant,
}: {
  title: string
  titleColor?: string
  player: Player
  recipientId?: string
  tiles: Tile[]
  cash: number
  onCashChange: (val: number) => void
  jailCards: number
  onJailCardsChange: (val: number) => void
  selectedTileIds: number[]
  onToggleTile: (tileId: number) => void
  investorGroups?: ColorGroup[]
  selectedInvestorGroups?: ColorGroup[]
  onToggleInvestorGroup?: (grp: ColorGroup) => void
  owners: Record<number, string>
  mortgaged: Record<number, boolean>
  houses: Record<number, number>
  complexInvestors?: Partial<Record<ColorGroup, ComplexInvestment>>
  groupHasBuildings: (tileId: number) => boolean
  variant: 'offer' | 'request'
}) {
  const boardConfig = useGameStore((s) => s.game.config)
  const [searchQuery, setSearchQuery] = useState('')
  const deferredSearchQuery = useDeferredValue(searchQuery)
  const isOffer = variant === 'offer'
  const filteredTiles = useMemo(
    () => tiles.filter((tile) => matchesTileSearchQuery(tile, deferredSearchQuery)),
    [tiles, deferredSearchQuery],
  )
  return (
    <div
      className={`space-y-2 rounded-2xl border bg-slate-950/60 p-2.5 sm:p-3 ${
        isOffer ? 'border-emerald-400/30' : 'border-sky-400/30'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`min-w-0 truncate font-display text-sm font-extrabold ${isOffer ? 'text-emerald-300' : ''}`}
          style={!isOffer && titleColor ? { color: titleColor } : undefined}
        >
          {title}
        </span>
        <GameBadge tone="dark" className="shrink-0 text-[10px]">
          Saldo ${player.cash}
        </GameBadge>
      </div>

      <CashInputField
        value={cash}
        maxCash={player.cash}
        accentClass={isOffer ? 'accent-emerald-400' : 'accent-sky-400'}
        onChange={onCashChange}
      />

      {player.jailCards > 0 && (
        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-amber-300/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-bold">
          <span className="flex items-center gap-1.5 text-amber-200">
            <KeyRound className="h-3.5 w-3.5" />
            Kartu Bebas Penjara ({player.jailCards})
          </span>
          <input
            type="checkbox"
            checked={jailCards > 0}
            onChange={(e) => onJailCardsChange(e.target.checked ? 1 : 0)}
            className="h-4 w-4 accent-amber-400"
          />
        </label>
      )}

      {tiles.length > 0 && (
        <ModalSearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Cari properti / komplek..."
        />
      )}

      <div className="max-h-32 space-y-1 overflow-y-auto pr-1 [contain:layout_paint] sm:max-h-36">
        {tiles.length === 0 ? (
          <div className="py-3 text-center text-xs text-slate-500">Tidak punya properti</div>
        ) : filteredTiles.length === 0 ? (
          <div className="py-3 text-center text-xs text-slate-500">
            Tidak ada yang cocok dengan &ldquo;{searchQuery}&rdquo;
          </div>
        ) : (
          filteredTiles.map((tile) => {
            const blocked = groupHasBuildings(tile.id)
            const checked = selectedTileIds.includes(tile.id)
            const inv = tile.group ? complexInvestors?.[tile.group] : undefined
            const dotColor = tile.group
              ? COLOR_GROUP_HEX[tile.group]
              : tile.type === 'railroad'
                ? '#d694ff'
                : '#06b6d4'
            return (
              <button
                key={tile.id}
                type="button"
                disabled={blocked}
                onClick={() => onToggleTile(tile.id)}
                className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-2.5 py-1.5 text-left text-xs font-bold transition ${
                  blocked
                    ? 'cursor-not-allowed border-white/5 bg-slate-900/40 text-slate-500 opacity-50'
                    : checked
                      ? isOffer
                        ? 'border-emerald-300 bg-emerald-500/25 text-white'
                        : 'border-sky-300 bg-sky-500/25 text-white'
                      : 'border-white/10 bg-slate-900/70 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: dotColor }}
                  />
                  <span className="truncate">{tile.name}</span>
                </span>
                <span className="ml-2 shrink-0 text-[10px] text-amber-300">
                  {blocked
                    ? 'Jual Rumah'
                    : inv && inv.sharePercent > 0
                      ? `💼 Set ${inv.sharePercent}% • $${tile.price ?? 0}`
                      : (houses[tile.id] ?? 0) > 0
                        ? `${houses[tile.id] >= 5 ? '🏨' : `🏠×${houses[tile.id]}`} • $${tile.price ?? 0}`
                        : mortgaged[tile.id]
                          ? 'Gadai'
                          : `$${tile.price ?? 0}`}
                </span>
              </button>
            )
          })
        )}
      </div>

      {investorGroups.length > 0 && onToggleInvestorGroup && (
        <div className="space-y-1.5 rounded-xl border border-amber-400/30 bg-amber-950/20 p-2">
          <div className="flex items-center justify-between gap-1 text-[10px] font-extrabold text-amber-300 uppercase">
            <span className="flex items-center gap-1">
              <Briefcase className="h-3 w-3" />
              Kartu Saham Investor
            </span>
            <span className="text-[9px] font-bold text-amber-200/80 normal-case">
              Wajib transfer full
            </span>
          </div>
          {investorGroups.map((grp) => {
            const inv = complexInvestors?.[grp]
            if (!inv) return null
            const checked = selectedInvestorGroups.includes(grp)
            const valuation = computeComplexValuation({ houses }, grp)
            const bankRef = computeInvestorSellRefund(valuation, inv.sharePercent)
            const complexOwnerId = getComplexSingleOwner(owners, grp)
            const mergesToOwner = Boolean(recipientId && complexOwnerId === recipientId)
            return (
              <button
                key={`share-${grp}`}
                type="button"
                onClick={() => onToggleInvestorGroup(grp)}
                className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-2.5 py-1.5 text-left text-xs font-bold transition ${
                  checked
                    ? isOffer
                      ? 'border-emerald-300 bg-emerald-500/25 text-white'
                      : 'border-sky-300 bg-sky-500/25 text-white'
                    : 'border-amber-300/25 bg-slate-900/75 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm border border-white/40"
                    style={{ backgroundColor: COLOR_GROUP_HEX[grp] }}
                  />
                  <span className="truncate">
                    Saham {getColorGroupLabel(grp, boardConfig) ?? grp} ({inv.sharePercent}%)
                  </span>
                </span>
                <span className="ml-2 shrink-0 text-[10px] font-extrabold text-amber-200">
                  {mergesToOwner ? 'Melebur 100%' : `Bank ≈ $${bankRef.toLocaleString()}`}
                </span>
              </button>
            )
          })}
          <p className="text-[10px] leading-snug text-amber-100/75">
            Trade saham wajib penuh 100% porsi. Jika ditukar ke pemilik kompleks, saham otomatis melebur kembali ke 100% pemilik; ke pihak ketiga, penerima maks {MAX_PLAYER_INVESTED_COMPLEXES} slot saham.
          </p>
        </div>
      )}
    </div>
  )
}

export function TradeModal() {
  const tradeModalOpen = useGameStore((s) => s.tradeModalOpen)
  const setTradeModalOpen = useGameStore((s) => s.setTradeModalOpen)
  const game = useGameStore((s) => s.game)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const onlineTradeComposingPlayerId = useGameStore((s) => s.onlineTradeComposingPlayerId)
  const dispatchAction = useGameStore((s) => s.dispatchAction)

  const [incomingMinimized, setIncomingMinimized] = useState(false)
  const [composeMinimized, setComposeMinimized] = useState(false)
  const [counterMode, setCounterMode] = useState(false)

  const currentPlayer = game.players[game.currentPlayerIndex]
  const pendingTrade = game.pendingTrade
  const incomingHumanTrade = Boolean(
    pendingTrade &&
      (() => {
        const toP = game.players.find((p) => p.id === pendingTrade.toPlayerId)
        return isPlayerControlledLocally(playMode, localPlayerId, toP)
      })(),
  )

  useEffect(() => {
    setIncomingMinimized(false)
    setCounterMode(false)
  }, [pendingTrade?.id])

  useEffect(() => {
    if (!tradeModalOpen) {
      setComposeMinimized(false)
    }
  }, [tradeModalOpen])

  const partnerOptions = game.players.filter(
    (p) => !p.bankrupt && p.id !== currentPlayer?.id,
  )

  const [partnerId, setPartnerId] = useState<string>('')
  const [offerCash, setOfferCash] = useState(0)
  const [requestCash, setRequestCash] = useState(0)
  const [offerTileIds, setOfferTileIds] = useState<number[]>([])
  const [requestTileIds, setRequestTileIds] = useState<number[]>([])
  const [offerJailCards, setOfferJailCards] = useState(0)
  const [requestJailCards, setRequestJailCards] = useState(0)
  const [offerInvestorGroups, setOfferInvestorGroups] = useState<ColorGroup[]>([])
  const [requestInvestorGroups, setRequestInvestorGroups] = useState<ColorGroup[]>([])

  const getPlayerInvestorGroups = (playerId: string): ColorGroup[] =>
    Object.entries(game.complexInvestors ?? {})
      .filter(([, inv]) => inv && inv.investorId === playerId && inv.sharePercent > 0)
      .map(([grp]) => grp as ColorGroup)

  const toggleGroup = (list: ColorGroup[], setList: (v: ColorGroup[]) => void, grp: ColorGroup) => {
    setList(list.includes(grp) ? list.filter((g) => g !== grp) : [...list, grp])
  }

  const effectivePartnerId =
    partnerOptions.some((p) => p.id === partnerId) ? partnerId : (partnerOptions[0]?.id ?? '')
  const partner = partnerOptions.find((p) => p.id === effectivePartnerId) ?? null
  const isLocalTurn = isPlayerControlledLocally(playMode, localPlayerId, currentPlayer)
  const isTradeComposePhase =
    game.phase === 'awaiting_roll' ||
    game.phase === 'awaiting_end_turn' ||
    game.phase === 'awaiting_debt_settlement'

  useEffect(() => {
    if (
      tradeModalOpen &&
      (!isLocalTurn || !isTradeComposePhase || Boolean(pendingTrade) || !partner)
    ) {
      setTradeModalOpen(false)
    }
  }, [tradeModalOpen, isLocalTurn, isTradeComposePhase, pendingTrade, partner, setTradeModalOpen])

  useEffect(() => {
    if (!tradeModalOpen) {
      setOfferCash(0)
      setRequestCash(0)
      setOfferTileIds([])
      setRequestTileIds([])
      setOfferJailCards(0)
      setRequestJailCards(0)
      setOfferInvestorGroups([])
      setRequestInvestorGroups([])
    }
  }, [tradeModalOpen])

  const groupHasBuildings = (tileId: number): boolean => isTileBlockedFromTrade(game, tileId)

  const toggleTile = (list: number[], setList: (v: number[]) => void, tileId: number) => {
    const tile = getTileById(tileId, game.config)
    const inv = tile.group ? getComplexInvestment(game, tile.group) : null
    if (inv && tile.group) {
      const groupIds = getColorGroupTiles(tile.group, game.config).map((t) => t.id)
      const isSelected = list.includes(tileId)
      if (isSelected) {
        setList(list.filter((id) => !groupIds.includes(id)))
      } else {
        setList(Array.from(new Set([...list, ...groupIds])))
      }
      return
    }
    if (list.includes(tileId)) {
      setList(list.filter((id) => id !== tileId))
    } else {
      setList([...list, tileId])
    }
  }

  // 1. Incoming Trade Offer UI for recipient (review, minimize to right dock, or counter trade)
  if (incomingHumanTrade && pendingTrade) {
    const fromPlayer = game.players.find((p) => p.id === pendingTrade.fromPlayerId)
    const toPlayer = game.players.find((p) => p.id === pendingTrade.toPlayerId)

    const openCounterBuilder = () => {
      setOfferCash(pendingTrade.requestCash)
      setOfferTileIds(pendingTrade.requestTileIds)
      setOfferJailCards(pendingTrade.requestJailCards)
      setOfferInvestorGroups(pendingTrade.requestInvestorGroups ?? [])
      setRequestCash(pendingTrade.offerCash)
      setRequestTileIds(pendingTrade.offerTileIds)
      setRequestJailCards(pendingTrade.offerJailCards)
      setRequestInvestorGroups(pendingTrade.offerInvestorGroups ?? [])
      setIncomingMinimized(false)
      setCounterMode(true)
    }

    if (counterMode && fromPlayer && toPlayer) {
      const boardTiles = getBoardTiles(game.config)
      const recipientTiles = boardTiles.filter((t) => game.owners[t.id] === toPlayer.id)
      const proposerTiles = boardTiles.filter((t) => game.owners[t.id] === fromPlayer.id)
      const recipientInvGroups = getPlayerInvestorGroups(toPlayer.id)
      const proposerInvGroups = getPlayerInvestorGroups(fromPlayer.id)
      const hasCounterTerms =
        offerCash + offerTileIds.length + offerJailCards + offerInvestorGroups.length > 0 ||
        requestCash + requestTileIds.length + requestJailCards + requestInvestorGroups.length > 0

      return (
        <GameModal open maxWidthClass="max-w-[38rem]" zIndexClass="z-50">
          <GamePanel className="flex min-h-0 flex-1 flex-col overflow-hidden border-2 border-amber-300/70 p-0 text-white">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-slate-950/85 px-3.5 py-2.5 sm:px-4 sm:py-3">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-300/60 bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow">
                  <RefreshCw className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-base font-extrabold text-amber-300 sm:text-lg">
                    Tawar Balik ke {fromPlayer.name}
                  </h2>
                  <p className="truncate text-[10.5px] font-semibold text-slate-300">
                    Sesuaikan aset yang kamu tawarkan &amp; minta lalu kirim kembali.
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setCounterMode(false)
                    setIncomingMinimized(true)
                  }}
                  title="Perkecil untuk mengecek papan 3D"
                  className="flex cursor-pointer items-center gap-1 rounded-xl border border-sky-300/40 bg-sky-500/20 px-2 py-1.5 text-[11px] font-extrabold text-sky-200 transition hover:bg-sky-500/35"
                >
                  <Minimize2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Cek Papan</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCounterMode(false)}
                  className="cursor-pointer rounded-xl border border-white/20 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain p-3.5 sm:p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <TradeAssetColumn
                title={`Penawaranmu (${toPlayer.name})`}
                player={toPlayer}
                recipientId={fromPlayer.id}
                tiles={recipientTiles}
                cash={offerCash}
                onCashChange={setOfferCash}
                jailCards={offerJailCards}
                onJailCardsChange={setOfferJailCards}
                selectedTileIds={offerTileIds}
                onToggleTile={(tid) => toggleTile(offerTileIds, setOfferTileIds, tid)}
                investorGroups={recipientInvGroups}
                selectedInvestorGroups={offerInvestorGroups}
                onToggleInvestorGroup={(grp) =>
                  toggleGroup(offerInvestorGroups, setOfferInvestorGroups, grp)
                }
                owners={game.owners}
                mortgaged={game.mortgaged}
                houses={game.houses}
                complexInvestors={game.complexInvestors}
                groupHasBuildings={groupHasBuildings}
                variant="offer"
              />
              <TradeAssetColumn
                title={`Diminta dari ${fromPlayer.name}`}
                titleColor={fromPlayer.color}
                player={fromPlayer}
                recipientId={toPlayer.id}
                tiles={proposerTiles}
                cash={requestCash}
                onCashChange={setRequestCash}
                jailCards={requestJailCards}
                onJailCardsChange={setRequestJailCards}
                selectedTileIds={requestTileIds}
                onToggleTile={(tid) => toggleTile(requestTileIds, setRequestTileIds, tid)}
                investorGroups={proposerInvGroups}
                selectedInvestorGroups={requestInvestorGroups}
                onToggleInvestorGroup={(grp) =>
                  toggleGroup(requestInvestorGroups, setRequestInvestorGroups, grp)
                }
                owners={game.owners}
                mortgaged={game.mortgaged}
                houses={game.houses}
                complexInvestors={game.complexInvestors}
                groupHasBuildings={groupHasBuildings}
                variant="request"
              />
            </div>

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
                disabled={!hasCounterTerms}
                onClick={() => {
                  void dispatchAction({
                    type: 'COUNTER_TRADE',
                    playerId: toPlayer.id,
                    offerCash,
                    offerTileIds,
                    offerJailCards,
                    offerInvestorGroups,
                    requestCash,
                    requestTileIds,
                    requestJailCards,
                    requestInvestorGroups,
                  })
                  setCounterMode(false)
                }}
              >
                <RefreshCw className="h-4 w-4 shrink-0" />
                <span className="truncate">KIRIM BALIK</span>
              </GameButton>
            </div>
            </div>
          </GamePanel>
        </GameModal>
      )
    }

    if (incomingMinimized && fromPlayer && toPlayer) {
      return (
        <div className="pointer-events-auto fixed inset-x-2 bottom-28 z-30 w-auto sm:inset-x-auto sm:top-1/2 sm:right-5 sm:bottom-auto sm:w-84 sm:-translate-y-1/2">
          <GamePanel
            glow="gold"
            className="border-2 border-amber-300/80 p-3.5 text-white shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <ArrowLeftRight className="h-4 w-4 shrink-0 text-amber-300" />
                <span className="truncate font-display text-xs font-extrabold text-amber-300 uppercase">
                  Trade: {fromPlayer.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIncomingMinimized(false)}
                title="Perbesar detail tawaran trade"
                className="flex cursor-pointer items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-400/20 px-2 py-1 text-[10px] font-extrabold text-amber-200 hover:bg-amber-400/30"
              >
                <Maximize2 className="h-3 w-3" />
                <span>BUKA</span>
              </button>
            </div>

            <div className="mb-2 grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/35 p-2">
                <div className="mb-1 text-[10px] font-extrabold text-emerald-300 uppercase">
                  Terima
                </div>
                <TradeAssetList
                  cash={pendingTrade.offerCash}
                  jailCards={pendingTrade.offerJailCards}
                  tileIds={pendingTrade.offerTileIds}
                  investorGroups={pendingTrade.offerInvestorGroups}
                  complexInvestors={game.complexInvestors}
                  boardConfig={game.config}
                  cashSign="+"
                />
              </div>
              <div className="rounded-xl border border-rose-400/35 bg-rose-950/35 p-2">
                <div className="mb-1 text-[10px] font-extrabold text-rose-300 uppercase">
                  Berikan
                </div>
                <TradeAssetList
                  cash={pendingTrade.requestCash}
                  jailCards={pendingTrade.requestJailCards}
                  tileIds={pendingTrade.requestTileIds}
                  investorGroups={pendingTrade.requestInvestorGroups}
                  complexInvestors={game.complexInvestors}
                  boardConfig={game.config}
                  cashSign="-"
                />
              </div>
            </div>

            <div className="mb-2.5 flex items-center gap-1 text-[10px] font-bold text-sky-200">
              <Eye className="h-3.5 w-3.5 shrink-0 text-sky-300" />
              <span>Bebas geser papan &amp; klik petak untuk cek posisi bidak.</span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <GameButton
                variant="slate"
                size="sm"
                onClick={() => dispatchAction({ type: 'REJECT_TRADE', playerId: toPlayer.id })}
              >
                <X className="h-3.5 w-3.5" />
                TOLAK
              </GameButton>
              <GameButton variant="gold" size="sm" onClick={openCounterBuilder}>
                <RefreshCw className="h-3.5 w-3.5" />
                BALIK
              </GameButton>
              <GameButton
                variant="green"
                size="sm"
                onClick={() => dispatchAction({ type: 'ACCEPT_TRADE', playerId: toPlayer.id })}
              >
                <Check className="h-3.5 w-3.5" />
                TERIMA
              </GameButton>
            </div>
          </GamePanel>
        </div>
      )
    }

    return (
      <GameModal open maxWidthClass="max-w-md" zIndexClass="z-50">
        {fromPlayer && toPlayer && (
          <GamePanel className="flex max-h-[88dvh] flex-col overflow-hidden border-2 border-amber-300/70 p-4 text-white short:max-h-[90dvh] short:p-3.5 sm:p-5">
            <div className="mb-3 flex shrink-0 items-center justify-between gap-2 border-b border-white/10 pb-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <ArrowLeftRight className="h-5 w-5 shrink-0 text-amber-300" />
                <h2 className="truncate font-display text-base font-extrabold text-amber-300 sm:text-lg">
                  Tawaran Trade Masuk
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIncomingMinimized(true)}
                title="Perkecil ke sisi kanan untuk mengecek bidak & properti di papan"
                className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-sky-300/40 bg-sky-500/20 px-2.5 py-1.5 text-[11px] font-extrabold text-sky-200 transition hover:bg-sky-500/35"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                <span>Cek Papan</span>
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto pr-1">

            <p className="mb-3 text-xs font-bold text-slate-300">
              <strong style={{ color: fromPlayer.color }}>{fromPlayer.name}</strong> mengajak bertukar aset denganmu:
            </p>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/35 p-3">
                <div className="mb-1.5 font-extrabold text-emerald-300 uppercase">Kamu Terima</div>
                <TradeAssetList
                  cash={pendingTrade.offerCash}
                  jailCards={pendingTrade.offerJailCards}
                  tileIds={pendingTrade.offerTileIds}
                  investorGroups={pendingTrade.offerInvestorGroups}
                  complexInvestors={game.complexInvestors}
                  boardConfig={game.config}
                  cashSign="+"
                />
              </div>

              <div className="rounded-xl border border-rose-400/35 bg-rose-950/35 p-3">
                <div className="mb-1.5 font-extrabold text-rose-300 uppercase">Kamu Berikan</div>
                <TradeAssetList
                  cash={pendingTrade.requestCash}
                  jailCards={pendingTrade.requestJailCards}
                  tileIds={pendingTrade.requestTileIds}
                  investorGroups={pendingTrade.requestInvestorGroups}
                  complexInvestors={game.complexInvestors}
                  boardConfig={game.config}
                  cashSign="-"
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              <GameButton
                variant="slate"
                size="md"
                onClick={() =>
                  dispatchAction({ type: 'REJECT_TRADE', playerId: toPlayer.id })
                }
              >
                <X className="h-4 w-4" />
                TOLAK
              </GameButton>
              <GameButton variant="gold" size="md" onClick={openCounterBuilder}>
                <RefreshCw className="h-4 w-4" />
                TAWAR BALIK
              </GameButton>
              <GameButton
                variant="green"
                size="md"
                onClick={() =>
                  dispatchAction({ type: 'ACCEPT_TRADE', playerId: toPlayer.id })
                }
              >
                <Check className="h-4 w-4" />
                TERIMA
              </GameButton>
            </div>
            </div>
          </GamePanel>
        )}
      </GameModal>
    )
  }

  // 2. Observer / Proposer floating live card when a Trade Offer has been sent and awaits answer
  if (pendingTrade) {
    const fromPlayer = game.players.find((p) => p.id === pendingTrade.fromPlayerId)
    const toPlayer = game.players.find((p) => p.id === pendingTrade.toPlayerId)
    const canProposerCancel = Boolean(
      fromPlayer && isPlayerControlledLocally(playMode, localPlayerId, fromPlayer),
    )

    if (fromPlayer && toPlayer) {
      return (
        <div className="pointer-events-none fixed top-28 left-1/2 z-30 w-[92vw] max-w-md -translate-x-1/2 md:top-20">
          <GamePanel className="pointer-events-auto border-2 border-sky-400/60 p-3.5 text-white shadow-2xl">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5 font-display text-xs font-extrabold text-sky-300 uppercase">
                <ArrowLeftRight className="h-4 w-4 shrink-0" />
                <span className="truncate">Tawaran Trade Berlangsung</span>
              </div>
              <GameBadge tone="amber" className="max-w-[140px] shrink-0">
                <span className="truncate">Menunggu {toPlayer.name}</span>
              </GameBadge>
            </div>

            <div className="mb-2 text-xs font-bold text-slate-200">
              <strong style={{ color: fromPlayer.color }}>{fromPlayer.name}</strong> menawarkan trade ke{' '}
              <strong style={{ color: toPlayer.color }}>{toPlayer.name}</strong>:
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="min-w-0 rounded-xl border border-emerald-400/30 bg-emerald-950/30 p-2">
                <div className="mb-1 truncate text-[10px] font-extrabold text-emerald-300 uppercase">
                  Dari {fromPlayer.name}
                </div>
                <TradeAssetList
                  cash={pendingTrade.offerCash}
                  jailCards={pendingTrade.offerJailCards}
                  tileIds={pendingTrade.offerTileIds}
                  investorGroups={pendingTrade.offerInvestorGroups}
                  complexInvestors={game.complexInvestors}
                  boardConfig={game.config}
                  cashSign="+"
                />
              </div>
              <div className="min-w-0 rounded-xl border border-sky-400/30 bg-sky-950/30 p-2">
                <div className="mb-1 truncate text-[10px] font-extrabold text-sky-300 uppercase">
                  Dari {toPlayer.name}
                </div>
                <TradeAssetList
                  cash={pendingTrade.requestCash}
                  jailCards={pendingTrade.requestJailCards}
                  tileIds={pendingTrade.requestTileIds}
                  investorGroups={pendingTrade.requestInvestorGroups}
                  complexInvestors={game.complexInvestors}
                  boardConfig={game.config}
                  cashSign="+"
                />
              </div>
            </div>

            {canProposerCancel && (
              <div className="mt-2.5 flex justify-end">
                <GameButton
                  variant="slate"
                  size="sm"
                  onClick={() =>
                    dispatchAction({ type: 'REJECT_TRADE', playerId: fromPlayer.id })
                  }
                >
                  <X className="h-3.5 w-3.5" />
                  BATALKAN TAWARAN
                </GameButton>
              </div>
            )}
          </GamePanel>
        </div>
      )
    }
  }

  const composingPlayer =
    playMode === 'online' &&
    !pendingTrade &&
    onlineTradeComposingPlayerId &&
    onlineTradeComposingPlayerId !== localPlayerId &&
    onlineTradeComposingPlayerId === currentPlayer?.id &&
    isTradeComposePhase
      ? game.players.find((p) => p.id === onlineTradeComposingPlayerId && !p.bankrupt)
      : null

  const canOpenPropose = Boolean(
    tradeModalOpen &&
      !pendingTrade &&
      isLocalTurn &&
      partner &&
      isTradeComposePhase,
  )

  const boardTiles = getBoardTiles(game.config)
  const myTiles = currentPlayer
    ? boardTiles.filter((t) => game.owners[t.id] === currentPlayer.id)
    : []
  const partnerTiles = partner
    ? boardTiles.filter((t) => game.owners[t.id] === partner.id)
    : []
  const myInvGroups = currentPlayer ? getPlayerInvestorGroups(currentPlayer.id) : []
  const partnerInvGroups = partner ? getPlayerInvestorGroups(partner.id) : []

  const hasOfferOrRequest =
    offerCash + offerTileIds.length + offerJailCards + offerInvestorGroups.length > 0 ||
    requestCash + requestTileIds.length + requestJailCards + requestInvestorGroups.length > 0

  return (
    <>
      {composingPlayer && !canOpenPropose && (
        <div className="pointer-events-none fixed top-20 left-1/2 z-30 -translate-x-1/2">
          <GamePanel className="flex items-center gap-2 rounded-full border border-sky-400/60 px-4 py-2 text-xs font-extrabold text-white shadow-xl">
            <span className="h-2.5 w-2.5 animate-ping rounded-full bg-amber-400" />
            <ArrowLeftRight className="h-4 w-4 text-sky-300" />
            <span>
              <strong style={{ color: composingPlayer.color }}>{composingPlayer.name}</strong>{' '}
              sedang menyiapkan tawaran Trade...
            </span>
          </GamePanel>
        </div>
      )}

      {canOpenPropose && composeMinimized && currentPlayer && partner && (
        <div className="pointer-events-auto fixed inset-x-2 bottom-24 z-40 mx-auto w-auto max-w-sm sm:inset-x-auto sm:top-20 sm:right-4 sm:bottom-auto sm:mx-0 sm:w-80">
          <GamePanel
            glow="gold"
            className="border-2 border-sky-400/75 p-3 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <ArrowLeftRight className="h-4 w-4 shrink-0 text-sky-300" />
                <div className="min-w-0">
                  <div className="truncate font-display text-xs font-extrabold text-sky-200">
                    Negosiasi Trade • {partner.name}
                  </div>
                  <div className="truncate text-[10px] font-semibold text-slate-300">
                    Mode cek papan — pilihan asetmu tetap tersimpan
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setComposeMinimized(false)}
                  className="flex cursor-pointer items-center gap-1 rounded-xl border border-amber-300/60 bg-amber-400 px-2.5 py-1.5 text-[10px] font-black text-slate-950 shadow hover:bg-amber-300"
                >
                  <Maximize2 className="h-3 w-3" />
                  <span>BUKA</span>
                </button>
                <button
                  type="button"
                  title="Tutup negosiasi trade"
                  onClick={() => {
                    setComposeMinimized(false)
                    setTradeModalOpen(false)
                  }}
                  className="cursor-pointer rounded-xl border border-white/15 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </GamePanel>
        </div>
      )}

      <GameModal
        open={canOpenPropose && !composeMinimized}
        maxWidthClass="max-w-[38rem]"
        zIndexClass="z-40"
        onBackdropClick={() => setTradeModalOpen(false)}
      >
        {currentPlayer && partner && (
          <GamePanel className="flex min-h-0 flex-1 flex-col overflow-hidden p-0 text-white">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-slate-950/85 px-3.5 py-2.5 sm:px-4 sm:py-3">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-sky-300/60 bg-gradient-to-b from-sky-400 to-blue-600 text-white shadow">
                  <ArrowLeftRight className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-base font-extrabold text-white sm:text-lg">
                    Negosiasi Trade Aset
                  </h2>
                  <p className="truncate text-[10.5px] leading-snug font-semibold text-slate-300">
                    Properti berbangunan harus dijual dulu; komplek ber-investor ditukar 1 set penuh.
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setComposeMinimized(true)}
                  title="Perkecil sementara untuk mengecek papan 3D"
                  className="flex cursor-pointer items-center gap-1 rounded-xl border border-sky-300/40 bg-sky-500/20 px-2.5 py-1.5 text-[11px] font-extrabold text-sky-200 transition hover:bg-sky-500/35"
                >
                  <Minimize2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Cek Papan</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTradeModalOpen(false)}
                  className="cursor-pointer rounded-xl border border-white/20 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain p-3.5 sm:p-4">
            {/* Partner selector tabs */}
            <div className="mb-3 flex flex-wrap gap-1.5">
            {partnerOptions.map((p) => {
              const selected = p.id === partner.id
              const sameTeam = currentPlayer ? isTeammate(game, currentPlayer.id, p.id) : false
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPartnerId(p.id)
                    setRequestTileIds([])
                    setRequestCash(0)
                    setRequestJailCards(0)
                    setRequestInvestorGroups([])
                  }}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 font-display text-xs font-bold transition ${
                    selected
                      ? 'border-amber-300 bg-amber-400 text-slate-950 shadow'
                      : 'border-white/15 bg-slate-900/80 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="max-w-[120px] truncate">{p.name}</span>
                  {sameTeam && (
                    <span
                      className={`rounded px-1 text-[9px] font-black uppercase ${
                        selected ? 'bg-slate-950/20 text-slate-950' : 'bg-emerald-500/25 text-emerald-300'
                      }`}
                    >
                      🤝 Rekan
                    </span>
                  )}
                  <span className="shrink-0 opacity-75">(${p.cash})</span>
                </button>
              )
            })}
          </div>

          {/* Two-column Trade Builder */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <TradeAssetColumn
              title={`Penawaranmu (${currentPlayer.name})`}
              player={currentPlayer}
              recipientId={partner.id}
              tiles={myTiles}
              cash={offerCash}
              onCashChange={setOfferCash}
              jailCards={offerJailCards}
              onJailCardsChange={setOfferJailCards}
              selectedTileIds={offerTileIds}
              onToggleTile={(tid) => toggleTile(offerTileIds, setOfferTileIds, tid)}
              investorGroups={myInvGroups}
              selectedInvestorGroups={offerInvestorGroups}
              onToggleInvestorGroup={(grp) =>
                toggleGroup(offerInvestorGroups, setOfferInvestorGroups, grp)
              }
              owners={game.owners}
              mortgaged={game.mortgaged}
              houses={game.houses}
              complexInvestors={game.complexInvestors}
              groupHasBuildings={groupHasBuildings}
              variant="offer"
            />
            <TradeAssetColumn
              title={`Diminta dari ${partner.name}`}
              titleColor={partner.color}
              player={partner}
              recipientId={currentPlayer.id}
              tiles={partnerTiles}
              cash={requestCash}
              onCashChange={setRequestCash}
              jailCards={requestJailCards}
              onJailCardsChange={setRequestJailCards}
              selectedTileIds={requestTileIds}
              onToggleTile={(tid) => toggleTile(requestTileIds, setRequestTileIds, tid)}
              investorGroups={partnerInvGroups}
              selectedInvestorGroups={requestInvestorGroups}
              onToggleInvestorGroup={(grp) =>
                toggleGroup(requestInvestorGroups, setRequestInvestorGroups, grp)
              }
              owners={game.owners}
              mortgaged={game.mortgaged}
              houses={game.houses}
              complexInvestors={game.complexInvestors}
              groupHasBuildings={groupHasBuildings}
              variant="request"
            />
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <GameButton
              variant="slate"
              size="sm"
              className="w-full px-2.5 py-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
              onClick={() => setTradeModalOpen(false)}
            >
              BATAL
            </GameButton>
            <GameButton
              variant="gold"
              size="sm"
              className="w-full px-2.5 py-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
              disabled={!hasOfferOrRequest}
              onClick={() => {
                void dispatchAction({
                  type: 'PROPOSE_TRADE',
                  playerId: currentPlayer.id,
                  toPlayerId: partner.id,
                  offerCash,
                  offerTileIds,
                  offerJailCards,
                  offerInvestorGroups,
                  requestCash,
                  requestTileIds,
                  requestJailCards,
                  requestInvestorGroups,
                })
                setTradeModalOpen(false)
              }}
            >
              <ArrowLeftRight className="h-4 w-4 shrink-0" />
              <span className="truncate">KIRIM TRADE</span>
            </GameButton>
          </div>
            </div>
        </GamePanel>
      )}
      </GameModal>
    </>
  )
}
