import { useEffect, useState } from 'react'
import { ArrowLeftRight, Check, KeyRound, X } from 'lucide-react'
import { BOARD_TILES, COLOR_GROUP_HEX, getTileById } from '../engine'
import { isPlayerControlledLocally, useGameStore } from '../store/gameStore'
import { GameBadge, GameButton, GameModal, GamePanel } from './components'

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
              className="w-18 bg-transparent text-right font-display text-xs font-extrabold text-white outline-none"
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

export function TradeModal() {
  const tradeModalOpen = useGameStore((s) => s.tradeModalOpen)
  const setTradeModalOpen = useGameStore((s) => s.setTradeModalOpen)
  const game = useGameStore((s) => s.game)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const dispatchAction = useGameStore((s) => s.dispatchAction)

  const currentPlayer = game.players[game.currentPlayerIndex]
  const pendingTrade = game.pendingTrade
  const incomingHumanTrade = Boolean(
    pendingTrade &&
      (() => {
        const toP = game.players.find((p) => p.id === pendingTrade.toPlayerId)
        return isPlayerControlledLocally(playMode, localPlayerId, toP)
      })(),
  )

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

  const effectivePartnerId =
    partnerOptions.some((p) => p.id === partnerId) ? partnerId : (partnerOptions[0]?.id ?? '')
  const partner = partnerOptions.find((p) => p.id === effectivePartnerId) ?? null

  useEffect(() => {
    if (!tradeModalOpen) {
      setOfferCash(0)
      setRequestCash(0)
      setOfferTileIds([])
      setRequestTileIds([])
      setOfferJailCards(0)
      setRequestJailCards(0)
    }
  }, [tradeModalOpen])

  const groupHasBuildings = (tileId: number): boolean => {
    const tile = getTileById(tileId)
    if (tile.group) {
      return BOARD_TILES.some(
        (t) => t.group === tile.group && (game.houses[t.id] ?? 0) > 0,
      )
    }
    return (game.houses[tileId] ?? 0) > 0
  }

  const toggleTile = (list: number[], setList: (v: number[]) => void, tileId: number) => {
    if (list.includes(tileId)) {
      setList(list.filter((id) => id !== tileId))
    } else {
      setList([...list, tileId])
    }
  }

  // Incoming Trade Offer UI (if another player/bot sent a proposal to human)
  if (incomingHumanTrade && pendingTrade) {
    const fromPlayer = game.players.find((p) => p.id === pendingTrade.fromPlayerId)
    const toPlayer = game.players.find((p) => p.id === pendingTrade.toPlayerId)
    return (
      <GameModal open maxWidthClass="max-w-md" zIndexClass="z-50">
        {fromPlayer && toPlayer && (
          <GamePanel className="border-2 border-amber-300/70 p-5 text-white">
            <div className="mb-3 flex items-center gap-2">
              <ArrowLeftRight className="h-5 w-5 text-amber-300" />
              <h2 className="font-display text-lg font-extrabold text-amber-300">
                Tawaran Trade Masuk
              </h2>
            </div>

            <p className="mb-3 text-xs font-bold text-slate-300">
              <strong style={{ color: fromPlayer.color }}>{fromPlayer.name}</strong> mengajak bertukar aset denganmu:
            </p>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/35 p-3">
                <div className="mb-1.5 font-extrabold text-emerald-300 uppercase">Kamu Terima</div>
                {pendingTrade.offerCash > 0 && (
                  <div className="font-bold text-white">+ ${pendingTrade.offerCash}</div>
                )}
                {pendingTrade.offerJailCards > 0 && (
                  <div className="font-bold text-amber-200">
                    + {pendingTrade.offerJailCards} Kartu Bebas Penjara
                  </div>
                )}
                {pendingTrade.offerTileIds.map((tid) => (
                  <div key={tid} className="truncate font-bold text-slate-200">
                    • {getTileById(tid).name}
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-rose-400/35 bg-rose-950/35 p-3">
                <div className="mb-1.5 font-extrabold text-rose-300 uppercase">Kamu Berikan</div>
                {pendingTrade.requestCash > 0 && (
                  <div className="font-bold text-white">- ${pendingTrade.requestCash}</div>
                )}
                {pendingTrade.requestJailCards > 0 && (
                  <div className="font-bold text-amber-200">
                    - {pendingTrade.requestJailCards} Kartu Bebas Penjara
                  </div>
                )}
                {pendingTrade.requestTileIds.map((tid) => (
                  <div key={tid} className="truncate font-bold text-slate-200">
                    • {getTileById(tid).name}
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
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
              <GameButton
                variant="green"
                size="md"
                onClick={() =>
                  dispatchAction({ type: 'ACCEPT_TRADE', playerId: toPlayer.id })
                }
              >
                <Check className="h-4 w-4" />
                TERIMA TRADE
              </GameButton>
            </div>
          </GamePanel>
        )}
      </GameModal>
    )
  }

  const canOpenPropose = Boolean(
    tradeModalOpen &&
      isPlayerControlledLocally(playMode, localPlayerId, currentPlayer) &&
      partner &&
      (game.phase === 'awaiting_roll' || game.phase === 'awaiting_end_turn'),
  )

  const myTiles = currentPlayer
    ? BOARD_TILES.filter((t) => game.owners[t.id] === currentPlayer.id)
    : []
  const partnerTiles = partner
    ? BOARD_TILES.filter((t) => game.owners[t.id] === partner.id)
    : []

  const hasOfferOrRequest =
    offerCash + offerTileIds.length + offerJailCards > 0 ||
    requestCash + requestTileIds.length + requestJailCards > 0

  return (
    <GameModal
      open={canOpenPropose}
      maxWidthClass="max-w-2xl"
      zIndexClass="z-40"
      onBackdropClick={() => setTradeModalOpen(false)}
    >
      {currentPlayer && partner && (
        <GamePanel className="max-h-[85vh] overflow-y-auto p-5 text-white">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-300/60 bg-gradient-to-b from-sky-400 to-blue-600 text-white shadow">
                <ArrowLeftRight className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-extrabold text-white">
                  Negosiasi Trade Aset
                </h2>
                <p className="text-[11px] font-semibold text-slate-300">
                  Properti yang memiliki bangunan di kompleknya tidak dapat ditukar sebelum dijual.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTradeModalOpen(false)}
              className="cursor-pointer rounded-xl border border-white/20 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Partner selector tabs */}
          <div className="mb-4 flex flex-wrap gap-1.5">
            {partnerOptions.map((p) => {
              const selected = p.id === partner.id
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPartnerId(p.id)
                    setRequestTileIds([])
                    setRequestCash(0)
                    setRequestJailCards(0)
                  }}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 font-display text-xs font-bold transition ${
                    selected
                      ? 'border-amber-300 bg-amber-400 text-slate-950 shadow'
                      : 'border-white/15 bg-slate-900/80 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: p.color }}
                  />
                  <span>{p.name}</span>
                  <span className="opacity-75">(${p.cash})</span>
                </button>
              )
            })}
          </div>

          {/* Two-column Trade Builder */}
          <div className="grid gap-3 sm:grid-cols-2">
            {/* Left: Your Offer */}
            <div className="space-y-2.5 rounded-2xl border border-emerald-400/30 bg-slate-950/60 p-3.5">
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-extrabold text-emerald-300">
                  Penawaranmu ({currentPlayer.name})
                </span>
                <GameBadge tone="dark" className="text-[10px]">
                  Saldo ${currentPlayer.cash}
                </GameBadge>
              </div>

              <CashInputField
                value={offerCash}
                maxCash={currentPlayer.cash}
                accentClass="accent-emerald-400"
                onChange={setOfferCash}
              />

              {currentPlayer.jailCards > 0 && (
                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-amber-300/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-bold">
                  <span className="flex items-center gap-1.5 text-amber-200">
                    <KeyRound className="h-3.5 w-3.5" />
                    Kartu Bebas Penjara ({currentPlayer.jailCards})
                  </span>
                  <input
                    type="checkbox"
                    checked={offerJailCards > 0}
                    onChange={(e) => setOfferJailCards(e.target.checked ? 1 : 0)}
                    className="h-4 w-4 accent-amber-400"
                  />
                </label>
              )}

              <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                {myTiles.length === 0 ? (
                  <div className="py-3 text-center text-xs text-slate-500">
                    Tidak punya properti
                  </div>
                ) : (
                  myTiles.map((tile) => {
                    const blocked = groupHasBuildings(tile.id)
                    const checked = offerTileIds.includes(tile.id)
                    const dotColor = tile.group ? COLOR_GROUP_HEX[tile.group] : '#f97316'
                    return (
                      <button
                        key={tile.id}
                        type="button"
                        disabled={blocked}
                        onClick={() => toggleTile(offerTileIds, setOfferTileIds, tile.id)}
                        className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-2.5 py-1.5 text-left text-xs font-bold transition ${
                          blocked
                            ? 'cursor-not-allowed border-white/5 bg-slate-900/40 text-slate-500 opacity-50'
                            : checked
                              ? 'border-emerald-300 bg-emerald-500/25 text-white'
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
                          {game.mortgaged[tile.id] ? 'Gadai' : `$${tile.price ?? 0}`}
                        </span>
                      </button>
                    )
                  })
                )}
              </div>
            </div>

            {/* Right: Request from Partner */}
            <div className="space-y-2.5 rounded-2xl border border-sky-400/30 bg-slate-950/60 p-3.5">
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-extrabold" style={{ color: partner.color }}>
                  Diminta dari {partner.name}
                </span>
                <GameBadge tone="dark" className="text-[10px]">
                  Saldo ${partner.cash}
                </GameBadge>
              </div>

              <CashInputField
                value={requestCash}
                maxCash={partner.cash}
                accentClass="accent-sky-400"
                onChange={setRequestCash}
              />

              {partner.jailCards > 0 && (
                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-amber-300/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-bold">
                  <span className="flex items-center gap-1.5 text-amber-200">
                    <KeyRound className="h-3.5 w-3.5" />
                    Kartu Bebas Penjara ({partner.jailCards})
                  </span>
                  <input
                    type="checkbox"
                    checked={requestJailCards > 0}
                    onChange={(e) => setRequestJailCards(e.target.checked ? 1 : 0)}
                    className="h-4 w-4 accent-amber-400"
                  />
                </label>
              )}

              <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                {partnerTiles.length === 0 ? (
                  <div className="py-3 text-center text-xs text-slate-500">
                    Tidak punya properti
                  </div>
                ) : (
                  partnerTiles.map((tile) => {
                    const blocked = groupHasBuildings(tile.id)
                    const checked = requestTileIds.includes(tile.id)
                    const dotColor = tile.group ? COLOR_GROUP_HEX[tile.group] : '#f97316'
                    return (
                      <button
                        key={tile.id}
                        type="button"
                        disabled={blocked}
                        onClick={() => toggleTile(requestTileIds, setRequestTileIds, tile.id)}
                        className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-2.5 py-1.5 text-left text-xs font-bold transition ${
                          blocked
                            ? 'cursor-not-allowed border-white/5 bg-slate-900/40 text-slate-500 opacity-50'
                            : checked
                              ? 'border-sky-300 bg-sky-500/25 text-white'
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
                          {game.mortgaged[tile.id] ? 'Gadai' : `$${tile.price ?? 0}`}
                        </span>
                      </button>
                    )
                  })
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <GameButton variant="slate" size="md" onClick={() => setTradeModalOpen(false)}>
              BATAL
            </GameButton>
            <GameButton
              variant="gold"
              size="md"
              disabled={!hasOfferOrRequest}
              onClick={() => {
                void dispatchAction({
                  type: 'PROPOSE_TRADE',
                  playerId: currentPlayer.id,
                  toPlayerId: partner.id,
                  offerCash,
                  offerTileIds,
                  offerJailCards,
                  requestCash,
                  requestTileIds,
                  requestJailCards,
                })
                setTradeModalOpen(false)
              }}
            >
              <ArrowLeftRight className="h-4 w-4" />
              KIRIM TAWARAN TRADE
            </GameButton>
          </div>
        </GamePanel>
      )}
    </GameModal>
  )
}
