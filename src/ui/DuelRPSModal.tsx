import { useEffect, useMemo, useState } from 'react'
import { Check, Code2, Coins, Hand, Home, Hotel, Shield, Swords, Terminal, Timer, Trophy, X } from 'lucide-react'
import {
  CODING_CHALLENGE_DURATION_MS,
  DUEL_CHOOSE_DURATION_MS,
  DUEL_MAX_FIXED_CASH,
  DUEL_MAX_PERCENT_CASH,
  getBoardTiles,
  getDuelEligibleOpponents,
  getTileById,
  isTileProtectedByInvestor,
} from '../engine'
import type { DuelMode, DuelStake, RpsChoice } from '../engine'
import { isPlayerControlledLocally, runBotTurnStep, useGameStore } from '../store/gameStore'
import { GameButton, GameModal, GamePanel, TokenIcon } from './components'

const RPS_META: Record<RpsChoice, { emoji: string; label: string }> = {
  rock: { emoji: '✊', label: 'Batu' },
  scissors: { emoji: '✌️', label: 'Gunting' },
  paper: { emoji: '✋', label: 'Kertas' },
}

export function DuelRPSModal() {
  const game = useGameStore((s) => s.game)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const duelComposerOpen = useGameStore((s) => s.duelComposerOpen)
  const setDuelComposerOpen = useGameStore((s) => s.setDuelComposerOpen)
  const dispatchAction = useGameStore((s) => s.dispatchAction)

  const currentPlayer = game.players[game.currentPlayerIndex]
  const pendingDuel = game.pendingDuel ?? null
  const isComposing =
    duelComposerOpen &&
    !pendingDuel &&
    game.phase === 'awaiting_end_turn' &&
    isPlayerControlledLocally(playMode, localPlayerId, currentPlayer)

  const eligibleOpponents = useMemo(
    () => (currentPlayer ? getDuelEligibleOpponents(game, currentPlayer.id) : []),
    [game, currentPlayer],
  )

  const [selectedTargetId, setSelectedTargetId] = useState<string>('')
  const [duelMode, setDuelMode] = useState<DuelMode>('rps')
  const [stakeKind, setStakeKind] = useState<DuelStake['kind']>('cash')
  const [cashAmount, setCashAmount] = useState<number>(100)
  const [challengerExtraCash, setChallengerExtraCash] = useState<number>(100)
  const [targetExtraCash, setTargetExtraCash] = useState<number>(100)
  const [challengerTileId, setChallengerTileId] = useState<number | null>(null)
  const [targetTileId, setTargetTileId] = useState<number | null>(null)
  const [localPassAck, setLocalPassAck] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const codingEnabled = Boolean(game.config.codingEnabled)

  useEffect(() => {
    if (!codingEnabled && duelMode === 'coding') {
      setDuelMode('rps')
    }
  }, [codingEnabled, duelMode])

  useEffect(() => {
    if (!isComposing) return
    const firstOpp = eligibleOpponents[0]
    setSelectedTargetId((prev) =>
      eligibleOpponents.some((o) => o.id === prev) ? prev : (firstOpp?.id ?? ''),
    )
  }, [isComposing, eligibleOpponents])

  const selectedOpponent =
    eligibleOpponents.find((o) => o.id === selectedTargetId) ?? eligibleOpponents[0] ?? null

  const boardTiles = useMemo(() => getBoardTiles(game.config), [game.config])

  const myValidProps = useMemo(() => {
    if (!currentPlayer) return []
    return boardTiles.filter(
      (t) =>
        game.owners[t.id] === currentPlayer.id &&
        !game.mortgaged[t.id] &&
        !isTileProtectedByInvestor(game, t.id),
    )
  }, [boardTiles, currentPlayer, game])

  const oppValidProps = useMemo(() => {
    if (!selectedOpponent) return []
    return boardTiles.filter(
      (t) =>
        game.owners[t.id] === selectedOpponent.id &&
        !game.mortgaged[t.id] &&
        !isTileProtectedByInvestor(game, t.id),
    )
  }, [boardTiles, selectedOpponent, game])

  const myBuiltProps = useMemo(() => {
    if (!currentPlayer) return []
    return boardTiles.filter(
      (t) =>
        game.owners[t.id] === currentPlayer.id &&
        !game.mortgaged[t.id] &&
        (game.houses[t.id] ?? 0) >= 1,
    )
  }, [boardTiles, currentPlayer, game.owners, game.mortgaged, game.houses])

  const oppBuiltProps = useMemo(() => {
    if (!selectedOpponent) return []
    return boardTiles.filter(
      (t) =>
        game.owners[t.id] === selectedOpponent.id &&
        !game.mortgaged[t.id] &&
        (game.houses[t.id] ?? 0) >= 1,
    )
  }, [boardTiles, selectedOpponent, game.owners, game.mortgaged, game.houses])

  useEffect(() => {
    if (!isComposing) return
    if (stakeKind === 'property' || stakeKind === 'property_and_cash') {
      setChallengerTileId(myValidProps[0]?.id ?? null)
      setTargetTileId(oppValidProps[0]?.id ?? null)
    } else if (stakeKind === 'building') {
      setChallengerTileId(myBuiltProps[0]?.id ?? null)
      setTargetTileId(oppBuiltProps[0]?.id ?? null)
    }
  }, [isComposing, stakeKind, myValidProps, oppValidProps, myBuiltProps, oppBuiltProps])

  // Countdown ticker while choosing RPS or Speed Coding
  useEffect(() => {
    if (!pendingDuel || pendingDuel.status !== 'choosing') {
      setLocalPassAck(false)
      return
    }
    setNowMs(Date.now())
    let botCodingTimer: ReturnType<typeof setTimeout> | null = null
    if (playMode === 'local' && pendingDuel.mode === 'coding') {
      const botDelay = 7000 + Math.floor(Math.random() * 4000)
      botCodingTimer = setTimeout(() => {
        void runBotTurnStep()
      }, botDelay)
    }
    const timer = setInterval(() => {
      const t = Date.now()
      setNowMs(t)
      if (
        playMode === 'local' &&
        pendingDuel.deadlineAt &&
        t >= pendingDuel.deadlineAt
      ) {
        clearInterval(timer)
        void dispatchAction({ type: 'TIMEOUT_DUEL' })
      }
    }, 150)
    return () => {
      clearInterval(timer)
      if (botCodingTimer) clearTimeout(botCodingTimer)
    }
  }, [pendingDuel, playMode, dispatchAction])

  const open = Boolean(pendingDuel) || isComposing
  if (!open) return null

  // 1. COMPOSE DUEL CHALLENGE
  if (isComposing && currentPlayer) {
    const canCash =
      Boolean(selectedOpponent) &&
      currentPlayer.cash >= cashAmount &&
      (selectedOpponent?.cash ?? 0) >= cashAmount
    const canPercent10 =
      Boolean(selectedOpponent) &&
      currentPlayer.cash >= 10 &&
      (selectedOpponent?.cash ?? 0) >= 10
    const canProperty =
      myValidProps.length > 0 &&
      oppValidProps.length > 0 &&
      challengerTileId !== null &&
      targetTileId !== null
    const canPropertyAndCash =
      canProperty &&
      (challengerExtraCash > 0 || targetExtraCash > 0) &&
      currentPlayer.cash >= challengerExtraCash &&
      (selectedOpponent?.cash ?? 0) >= targetExtraCash
    const canBuilding =
      myBuiltProps.length > 0 &&
      oppBuiltProps.length > 0 &&
      challengerTileId !== null &&
      targetTileId !== null

    const canSubmit =
      Boolean(selectedOpponent) &&
      ((stakeKind === 'cash' && canCash) ||
        (stakeKind === 'cash_percent_10' && canPercent10) ||
        (stakeKind === 'property' && canProperty) ||
        (stakeKind === 'property_and_cash' && canPropertyAndCash) ||
        (stakeKind === 'building' && canBuilding))

    const submitProposal = () => {
      if (!selectedOpponent || !canSubmit) return
      let stake: DuelStake
      if (stakeKind === 'cash') {
        stake = { kind: 'cash', amount: cashAmount }
      } else if (stakeKind === 'cash_percent_10') {
        stake = { kind: 'cash_percent_10' }
      } else if (stakeKind === 'property') {
        stake = {
          kind: 'property',
          challengerTileId: challengerTileId!,
          targetTileId: targetTileId!,
        }
      } else if (stakeKind === 'property_and_cash') {
        stake = {
          kind: 'property_and_cash',
          challengerTileId: challengerTileId!,
          challengerCash: challengerExtraCash,
          targetTileId: targetTileId!,
          targetCash: targetExtraCash,
        }
      } else {
        stake = {
          kind: 'building',
          challengerTileId: challengerTileId!,
          targetTileId: targetTileId!,
        }
      }
      setDuelComposerOpen(false)
      void dispatchAction({
        type: 'PROPOSE_DUEL',
        playerId: currentPlayer.id,
        targetId: selectedOpponent.id,
        stake,
        mode: duelMode,
      })
    }

    return (
      <GameModal
        open
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        onBackdropClick={() => setDuelComposerOpen(false)}
      >
        <GamePanel glow="gold" className="flex min-h-0 flex-1 flex-col overflow-hidden p-0">
          <div className="flex shrink-0 items-start justify-between gap-2 border-b border-white/10 bg-slate-950/85 px-4 py-3 sm:px-5 sm:py-3.5">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
                <Swords className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="truncate font-display text-base font-extrabold text-white sm:text-lg">
                  Tantang Suit Batu-Gunting-Kertas!
                </h3>
                <p className="truncate text-[11px] font-semibold text-slate-300">
                  Butuh kesepakatan bersama — jika Seri, duel batal aman!
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDuelComposerOpen(false)}
              className="shrink-0 cursor-pointer rounded-xl bg-white/10 p-1.5 text-slate-200 hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-x-hidden overflow-y-auto overscroll-contain p-4 sm:p-5">
            {codingEnabled && (
              <div>
                <div className="mb-1 text-[11px] font-extrabold text-slate-300 uppercase">
                  Mode Adu Duel
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDuelMode('rps')}
                    className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 px-2.5 py-2 text-xs font-extrabold transition ${
                      duelMode === 'rps'
                        ? 'border-amber-300 bg-amber-500/20 text-white'
                        : 'border-white/10 bg-slate-900/70 text-slate-300'
                    }`}
                  >
                    <span>✊</span>
                    <span>Suit (Batu-Gunting-Kertas)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDuelMode('coding')}
                    className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 px-2.5 py-2 text-xs font-extrabold transition ${
                      duelMode === 'coding'
                        ? 'border-emerald-300 bg-emerald-500/20 text-white'
                        : 'border-white/10 bg-slate-900/70 text-slate-300'
                    }`}
                  >
                    <Terminal className="h-4 w-4 text-emerald-300" />
                    <span>Adu Cepat Ngoding</span>
                  </button>
                </div>
              </div>
            )}

            <div>
              <div className="mb-1 text-[11px] font-extrabold text-slate-300 uppercase">
                Lawan di Petak Ini
              </div>
              <div className="flex flex-wrap gap-1.5">
                {eligibleOpponents.map((opp) => {
                  const active = selectedOpponent?.id === opp.id
                  return (
                    <button
                      key={opp.id}
                      type="button"
                      onClick={() => setSelectedTargetId(opp.id)}
                      className={`flex cursor-pointer items-center gap-1.5 rounded-xl border-2 px-2.5 py-1.5 text-xs font-extrabold transition ${
                        active
                          ? 'border-amber-300 bg-amber-500/20 text-white'
                          : 'border-white/10 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded-md text-white"
                        style={{ backgroundColor: opp.color }}
                      >
                        <TokenIcon shape={opp.token} className="h-3.5 w-3.5" />
                      </span>
                      <span>{opp.name}</span>
                      <span className="text-[10px] text-emerald-300">
                        (${opp.cash.toLocaleString()})
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <div className="mb-1 text-[11px] font-extrabold text-slate-300 uppercase">
                Pilih Taruhan Duel
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setStakeKind('cash')}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-xl border-2 px-2.5 py-2 text-left text-xs font-extrabold transition ${
                    stakeKind === 'cash'
                      ? 'border-amber-300 bg-amber-500/20 text-white'
                      : 'border-white/10 bg-slate-900/70 text-slate-300'
                  }`}
                >
                  <Coins className="h-4 w-4 text-amber-300" />
                  <div>
                    <div>Uang Tunai</div>
                    <div className="text-[9px] text-slate-400">Maks ${DUEL_MAX_FIXED_CASH}</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setStakeKind('cash_percent_10')}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-xl border-2 px-2.5 py-2 text-left text-xs font-extrabold transition ${
                    stakeKind === 'cash_percent_10'
                      ? 'border-amber-300 bg-amber-500/20 text-white'
                      : 'border-white/10 bg-slate-900/70 text-slate-300'
                  }`}
                >
                  <Coins className="h-4 w-4 text-emerald-300" />
                  <div>
                    <div>10% Kas Lawan</div>
                    <div className="text-[9px] text-slate-400">Maks ${DUEL_MAX_PERCENT_CASH}</div>
                  </div>
                </button>
                <button
                  type="button"
                  disabled={myValidProps.length === 0 || oppValidProps.length === 0}
                  onClick={() => setStakeKind('property')}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-xl border-2 px-2.5 py-2 text-left text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                    stakeKind === 'property'
                      ? 'border-amber-300 bg-amber-500/20 text-white'
                      : 'border-white/10 bg-slate-900/70 text-slate-300'
                  }`}
                >
                  <Home className="h-4 w-4 text-sky-300" />
                  <div>
                    <div>Tanah / Properti</div>
                    <div className="text-[9px] text-slate-400">Rebut 1 properti</div>
                  </div>
                </button>
                <button
                  type="button"
                  disabled={myBuiltProps.length === 0 || oppBuiltProps.length === 0}
                  onClick={() => setStakeKind('building')}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-xl border-2 px-2.5 py-2 text-left text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                    stakeKind === 'building'
                      ? 'border-amber-300 bg-amber-500/20 text-white'
                      : 'border-white/10 bg-slate-900/70 text-slate-300'
                  }`}
                >
                  <Hotel className="h-4 w-4 text-rose-300" />
                  <div>
                    <div>Rumah / Hotel</div>
                    <div className="text-[9px] text-slate-400">Rebut 1 level bangunan</div>
                  </div>
                </button>
                <button
                  type="button"
                  disabled={myValidProps.length === 0 || oppValidProps.length === 0}
                  onClick={() => setStakeKind('property_and_cash')}
                  className={`col-span-2 flex cursor-pointer items-center gap-1.5 rounded-xl border-2 px-2.5 py-2 text-left text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                    stakeKind === 'property_and_cash'
                      ? 'border-amber-300 bg-amber-500/20 text-white'
                      : 'border-white/10 bg-slate-900/70 text-slate-300'
                  }`}
                >
                  <Coins className="h-4 w-4 text-fuchsia-300" />
                  <div>
                    <div>Kombinasi Properti + Uang</div>
                    <div className="text-[9px] text-slate-400">
                      Pertaruhkan 1 properti + tambahan uang (maks ${DUEL_MAX_FIXED_CASH}) dari masing-masing pihak
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {stakeKind === 'cash' && (
              <div className="flex flex-wrap gap-1.5">
                {[50, 100, 150, 200].map((amt) => {
                  const affordable =
                    currentPlayer.cash >= amt && (selectedOpponent?.cash ?? 0) >= amt
                  return (
                    <button
                      key={amt}
                      type="button"
                      disabled={!affordable}
                      onClick={() => setCashAmount(amt)}
                      className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-black transition disabled:cursor-not-allowed disabled:opacity-40 ${
                        cashAmount === amt
                          ? 'border-amber-300 bg-amber-400 text-slate-950'
                          : 'border-white/15 bg-slate-900 text-white'
                      }`}
                    >
                      ${amt}
                    </button>
                  )
                })}
              </div>
            )}

            {(stakeKind === 'property' || stakeKind === 'property_and_cash') && (
              <div className="space-y-2 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="mb-1 text-[10px] font-bold text-slate-300">Propertimu:</div>
                    <select
                      value={challengerTileId ?? ''}
                      onChange={(e) => setChallengerTileId(Number(e.target.value))}
                      className="w-full rounded-xl border border-white/15 bg-slate-950 px-2 py-1.5 text-xs font-bold text-white"
                    >
                      {myValidProps.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.shortName} (${t.price ?? 0})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div className="mb-1 text-[10px] font-bold text-slate-300">
                      Properti {selectedOpponent?.name}:
                    </div>
                    <select
                      value={targetTileId ?? ''}
                      onChange={(e) => setTargetTileId(Number(e.target.value))}
                      className="w-full rounded-xl border border-white/15 bg-slate-950 px-2 py-1.5 text-xs font-bold text-white"
                    >
                      {oppValidProps.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.shortName} (${t.price ?? 0})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {stakeKind === 'property_and_cash' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="mb-1 text-[10px] font-bold text-amber-200">
                        + Uang Taruhanmu:
                      </div>
                      <select
                        value={challengerExtraCash}
                        onChange={(e) => setChallengerExtraCash(Number(e.target.value))}
                        className="w-full rounded-xl border border-white/15 bg-slate-950 px-2 py-1.5 text-xs font-bold text-white"
                      >
                        {[0, 50, 100, 150, 200].map((amt) => (
                          <option key={`c-${amt}`} value={amt} disabled={currentPlayer.cash < amt}>
                            +${amt}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <div className="mb-1 text-[10px] font-bold text-emerald-200">
                        + Uang {selectedOpponent?.name}:
                      </div>
                      <select
                        value={targetExtraCash}
                        onChange={(e) => setTargetExtraCash(Number(e.target.value))}
                        className="w-full rounded-xl border border-white/15 bg-slate-950 px-2 py-1.5 text-xs font-bold text-white"
                      >
                        {[0, 50, 100, 150, 200].map((amt) => (
                          <option
                            key={`t-${amt}`}
                            value={amt}
                            disabled={(selectedOpponent?.cash ?? 0) < amt}
                          >
                            +${amt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            )}

            {stakeKind === 'building' && (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <div className="mb-1 text-[10px] font-bold text-slate-300">Bangunanmu:</div>
                  <select
                    value={challengerTileId ?? ''}
                    onChange={(e) => setChallengerTileId(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/15 bg-slate-950 px-2 py-1.5 text-xs font-bold text-white"
                  >
                    {myBuiltProps.map((t) => {
                      const lvl = game.houses[t.id] ?? 0
                      return (
                        <option key={t.id} value={t.id}>
                          {t.shortName} ({lvl >= 5 ? 'Hotel' : `${lvl} Rmh`})
                        </option>
                      )
                    })}
                  </select>
                </div>
                <div>
                  <div className="mb-1 text-[10px] font-bold text-slate-300">
                    Bangunan {selectedOpponent?.name}:
                  </div>
                  <select
                    value={targetTileId ?? ''}
                    onChange={(e) => setTargetTileId(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/15 bg-slate-950 px-2 py-1.5 text-xs font-bold text-white"
                  >
                    {oppBuiltProps.map((t) => {
                      const lvl = game.houses[t.id] ?? 0
                      return (
                        <option key={t.id} value={t.id}>
                          {t.shortName} ({lvl >= 5 ? 'Hotel' : `${lvl} Rmh`})
                        </option>
                      )
                    })}
                  </select>
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 flex gap-2">
            <GameButton variant="slate" size="md" className="flex-1" onClick={() => setDuelComposerOpen(false)}>
              BATAL
            </GameButton>
            <GameButton
              variant="gold"
              size="md"
              className="flex-1"
              disabled={!canSubmit}
              onClick={submitProposal}
            >
              <Swords className="h-4 w-4" />
              KIRIM TANTANGAN
            </GameButton>
          </div>
        </GamePanel>
      </GameModal>
    )
  }

  if (!pendingDuel) return null

  const challenger = game.players.find((p) => p.id === pendingDuel.challengerId)
  const target = game.players.find((p) => p.id === pendingDuel.targetId)
  if (!challenger || !target) return null

  const stakeDescription = (() => {
    const s = pendingDuel.stake
    if (s.kind === 'cash') return `Uang Tunai $${s.amount}`
    if (s.kind === 'cash_percent_10') return `10% Kas Yang Kalah (Maks $${DUEL_MAX_PERCENT_CASH})`
    if (s.kind === 'property') {
      const cName = getTileById(s.challengerTileId, game.config).shortName
      const tName = getTileById(s.targetTileId, game.config).shortName
      return `Properti: ${cName} vs ${tName}`
    }
    if (s.kind === 'property_and_cash') {
      const cName = getTileById(s.challengerTileId, game.config).shortName
      const tName = getTileById(s.targetTileId, game.config).shortName
      const cPart = s.challengerCash > 0 ? `${cName} + $${s.challengerCash}` : cName
      const tPart = s.targetCash > 0 ? `${tName} + $${s.targetCash}` : tName
      return `${cPart} vs ${tPart}`
    }
    const cName = getTileById(s.challengerTileId, game.config).shortName
    const tName = getTileById(s.targetTileId, game.config).shortName
    return `1 Bangunan: ${cName} vs ${tName}`
  })()

  const canTargetRespond =
    pendingDuel.status === 'proposed' &&
    isPlayerControlledLocally(playMode, localPlayerId, target)

  const isCodingDuel = pendingDuel.mode === 'coding'
  const totalDurationMs = isCodingDuel ? CODING_CHALLENGE_DURATION_MS : DUEL_CHOOSE_DURATION_MS
  const remainingMs = pendingDuel.deadlineAt
    ? Math.max(0, pendingDuel.deadlineAt - nowMs)
    : totalDurationMs
  const remainingSec = Math.ceil(remainingMs / 1000)
  const progressPct = Math.max(0, Math.min(100, (remainingMs / totalDurationMs) * 100))

  // Determine who needs to pick right now
  const bothLocalHumans =
    playMode === 'local' && !challenger.isBot && !target.isBot
  const activeChooser = (() => {
    if (pendingDuel.status !== 'choosing') return null
    if (playMode === 'online') {
      if (localPlayerId === challenger.id && !pendingDuel.challengerChoice) return challenger
      if (localPlayerId === target.id && !pendingDuel.targetChoice) return target
      return null
    }
    if (bothLocalHumans) {
      if (!pendingDuel.challengerChoice) return challenger
      if (!pendingDuel.targetChoice) return target
      return null
    }
    if (!challenger.isBot && !pendingDuel.challengerChoice) return challenger
    if (!target.isBot && !pendingDuel.targetChoice) return target
    return null
  })()

  const needLocalHandoffPause =
    bothLocalHumans &&
    pendingDuel.status === 'choosing' &&
    Boolean(pendingDuel.challengerChoice) &&
    !pendingDuel.targetChoice &&
    !localPassAck

  const closeWinnerPlayer =
    pendingDuel.status === 'resolved'
      ? game.players.find((p) =>
          isPlayerControlledLocally(playMode, localPlayerId, p) &&
          (p.id === challenger.id || p.id === target.id),
        ) ?? challenger
      : challenger

  return (
    <GameModal open maxWidthClass="max-w-md" zIndexClass="z-50">
      <GamePanel glow="gold" className="max-h-[90dvh] overflow-x-hidden overflow-y-auto p-4 text-center sm:p-5">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-300/60 bg-amber-500/20 text-amber-300">
          <Swords className="h-6 w-6" />
        </div>

        <h3 className="mt-2 font-display text-xl font-extrabold text-amber-300">
          {isCodingDuel ? '💻 DUEL ADU CEPAT NGODING' : 'DUEL SUIT BATU-GUNTING-KERTAS'}
        </h3>
        <div className="mt-1 flex items-center justify-center gap-2 text-xs font-extrabold text-white">
          <span style={{ color: challenger.color }}>{challenger.name}</span>
          <span className="text-slate-400">vs</span>
          <span style={{ color: target.color }}>{target.name}</span>
        </div>

        <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-slate-950/75 px-3 py-1 text-xs font-bold text-amber-200">
          <Coins className="h-3.5 w-3.5" />
          <span>Taruhan: {stakeDescription}</span>
        </div>

        {/* PROPOSED PHASE */}
        {pendingDuel.status === 'proposed' && (
          <div className="mt-4 space-y-3">
            {canTargetRespond ? (
              <>
                <p className="text-xs font-bold text-slate-200">
                  {challenger.name} menantangmu Duel Suit dengan kesepakatan taruhan di atas. Terima?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <GameButton
                    variant="slate"
                    size="md"
                    onClick={() => void dispatchAction({ type: 'REJECT_DUEL', playerId: target.id })}
                  >
                    <Shield className="h-4 w-4" />
                    TOLAK
                  </GameButton>
                  <GameButton
                    variant="green"
                    size="md"
                    onClick={() => void dispatchAction({ type: 'ACCEPT_DUEL', playerId: target.id })}
                  >
                    <Check className="h-4 w-4" />
                    TERIMA DUEL!
                  </GameButton>
                </div>
              </>
            ) : (
              <p className="animate-pulse py-3 text-xs font-bold text-amber-200">
                Menunggu persetujuan {target.name}...
              </p>
            )}
          </div>
        )}

        {/* CHOOSING PHASE (COUNTDOWN) */}
        {pendingDuel.status === 'choosing' && isCodingDuel && pendingDuel.codingChallenge && (
          <div className="mt-4 space-y-3 text-left">
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] font-black text-emerald-200">
                <span className="inline-flex items-center gap-1">
                  <Timer className="h-3.5 w-3.5" />
                  Siapa Cepat &amp; Benar Menang!
                </span>
                <span>{remainingSec} detik</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                <div
                  className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-all duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="text-xs font-extrabold text-amber-200">
              {pendingDuel.codingChallenge.title}
            </div>
            <p className="text-[11px] font-semibold text-slate-200">
              {pendingDuel.codingChallenge.prompt}
            </p>
            <div className="overflow-x-auto rounded-xl border border-emerald-400/30 bg-slate-950/95 p-2.5 font-mono text-[11px] leading-relaxed text-emerald-200">
              <div className="mb-1 flex items-center gap-1 text-[9px] font-bold text-slate-500">
                <Code2 className="h-3 w-3 text-emerald-400" />
                <span>duel.{pendingDuel.codingChallenge.language}</span>
              </div>
              <pre className="whitespace-pre">{pendingDuel.codingChallenge.code}</pre>
            </div>

            {(() => {
              const myDuelPlayer =
                playMode === 'online'
                  ? localPlayerId === challenger.id
                    ? challenger
                    : localPlayerId === target.id
                      ? target
                      : null
                  : !challenger.isBot && (pendingDuel.challengerAnswerIndex ?? null) === null
                    ? challenger
                    : !target.isBot && (pendingDuel.targetAnswerIndex ?? null) === null
                      ? target
                      : null
              const myAlreadyAnswered =
                myDuelPlayer &&
                ((myDuelPlayer.id === challenger.id &&
                  (pendingDuel.challengerAnswerIndex ?? null) !== null) ||
                  (myDuelPlayer.id === target.id &&
                    (pendingDuel.targetAnswerIndex ?? null) !== null))

              if (!myDuelPlayer || myAlreadyAnswered) {
                return (
                  <p className="animate-pulse py-2 text-center text-xs font-bold text-rose-200">
                    {myAlreadyAnswered
                      ? '❌ Jawabanmu salah! Menunggu hasil lawan...'
                      : '💻 Menonton duel adu cepat ngoding...'}
                  </p>
                )
              }

              return (
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {pendingDuel.codingChallenge.options.map((opt, idx) => (
                    <button
                      key={`dc-${idx}`}
                      type="button"
                      onClick={() =>
                        void dispatchAction({
                          type: 'SUBMIT_DUEL_CODING_ANSWER',
                          playerId: myDuelPlayer.id,
                          optionIndex: idx,
                        })
                      }
                      className="flex cursor-pointer items-center gap-2 rounded-xl border-2 border-white/15 bg-slate-900/90 px-2.5 py-2 text-left font-mono text-[11px] font-bold text-white transition hover:border-emerald-300 hover:bg-emerald-500/20 active:scale-[0.98]"
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-emerald-500/25 font-display text-[10px] font-black text-emerald-200">
                        {['A', 'B', 'C', 'D'][idx]}
                      </span>
                      <span className="min-w-0 break-all">{opt}</span>
                    </button>
                  ))}
                </div>
              )
            })()}
          </div>
        )}

        {pendingDuel.status === 'choosing' && !isCodingDuel && (
          <div className="mt-4 space-y-3">
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] font-black text-amber-200">
                <span className="inline-flex items-center gap-1">
                  <Timer className="h-3.5 w-3.5" />
                  Pilih Rahasia
                </span>
                <span>{remainingSec} detik</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {needLocalHandoffPause ? (
              <div className="space-y-3 rounded-2xl border border-sky-400/40 bg-sky-950/35 p-4">
                <p className="text-xs font-bold text-sky-200">
                  Pilihan {challenger.name} sudah dikunci! Serahkan layar ke{' '}
                  <span className="font-black text-white">{target.name}</span> tanpa mengintip.
                </p>
                <GameButton
                  variant="blue"
                  size="md"
                  className="w-full"
                  onClick={() => setLocalPassAck(true)}
                >
                  <Hand className="h-4 w-4" />
                  SAYA {target.name.toUpperCase()} — SIAP PILIH!
                </GameButton>
              </div>
            ) : activeChooser ? (
              <>
                <p className="text-xs font-bold text-slate-200">
                  Giliran <span className="text-amber-300">{activeChooser.name}</span> memilih jurus:
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(['rock', 'scissors', 'paper'] as RpsChoice[]).map((choice) => (
                    <button
                      key={choice}
                      type="button"
                      onClick={() =>
                        void dispatchAction({
                          type: 'SUBMIT_DUEL_CHOICE',
                          playerId: activeChooser.id,
                          choice,
                        })
                      }
                      className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-amber-300/40 bg-slate-900/90 py-3.5 transition hover:scale-105 hover:border-amber-300 hover:bg-amber-500/20 active:scale-95"
                    >
                      <span className="text-3xl">{RPS_META[choice].emoji}</span>
                      <span className="font-display text-xs font-extrabold text-white">
                        {RPS_META[choice].label}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p className="animate-pulse py-3 text-xs font-bold text-sky-200">
                Pilihan terkunci! Menunggu lawan memilih...
              </p>
            )}
          </div>
        )}

        {/* RESOLVED PHASE */}
        {pendingDuel.status === 'resolved' && (
          <div className="mt-4 space-y-3">
            {isCodingDuel && pendingDuel.codingChallenge ? (
              <div className="rounded-2xl border border-emerald-400/30 bg-slate-950/75 p-3 text-left text-[11px]">
                <div className="font-bold text-emerald-300">
                  Jawaban Benar:{' '}
                  <code className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-white">
                    {pendingDuel.codingChallenge.options[pendingDuel.codingChallenge.correctIndex]}
                  </code>
                </div>
                <p className="mt-1 text-slate-300">{pendingDuel.codingChallenge.explanation}</p>
              </div>
            ) : (
              <div className="grid grid-cols-3 items-center gap-2 rounded-2xl border border-white/10 bg-slate-950/75 p-3">
                <div className="flex flex-col items-center">
                  <span className="text-3xl">
                    {pendingDuel.challengerChoice ? RPS_META[pendingDuel.challengerChoice].emoji : '❔'}
                  </span>
                  <span className="mt-1 truncate text-[11px] font-extrabold text-white">
                    {challenger.name}
                  </span>
                </div>
                <div className="font-display text-sm font-black text-amber-300">VS</div>
                <div className="flex flex-col items-center">
                  <span className="text-3xl">
                    {pendingDuel.targetChoice ? RPS_META[pendingDuel.targetChoice].emoji : '❔'}
                  </span>
                  <span className="mt-1 truncate text-[11px] font-extrabold text-white">
                    {target.name}
                  </span>
                </div>
              </div>
            )}

            {pendingDuel.isDraw ? (
              <div className="rounded-xl border border-sky-400/40 bg-sky-950/35 px-3 py-2 text-xs font-extrabold text-sky-200">
                🤝 {pendingDuel.summaryText}
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-400/50 bg-emerald-950/40 px-3 py-2 text-xs font-extrabold text-emerald-200">
                <Trophy className="mr-1 inline h-4 w-4 text-amber-300" />
                {pendingDuel.summaryText}
              </div>
            )}

            <GameButton
              variant="gold"
              size="md"
              className="w-full"
              onClick={() =>
                void dispatchAction({
                  type: 'CLOSE_DUEL_RESULT',
                  playerId: closeWinnerPlayer.id,
                })
              }
            >
              LANJUTKAN PERMAINAN
            </GameButton>
          </div>
        )}
      </GamePanel>
    </GameModal>
  )
}
