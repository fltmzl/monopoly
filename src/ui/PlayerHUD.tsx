import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Bot, ChevronLeft, ChevronRight, Crown, Flame, User } from 'lucide-react'
import {
  COLOR_GROUP_HEX,
  TEAM_IDS,
  TEAM_LABELS,
  getActiveSkill,
  getBoardTiles,
  getPassiveSkill,
  getPlayerTitleMeta,
  teamOwnsFullColorGroup,
} from '../engine'
import type { TeamId } from '../engine'
import { useGameStore } from '../store/gameStore'
import { GameBadge, GamePanel, TokenIcon } from './components'

export function PlayerHUD() {
  const players = useGameStore((s) => s.game.players)
  const config = useGameStore((s) => s.game.config)
  const teamMode = Boolean(config?.teamMode)
  const currentPlayerIndex = useGameStore((s) => s.game.currentPlayerIndex)
  const owners = useGameStore((s) => s.game.owners)
  const houses = useGameStore((s) => s.game.houses)
  const mortgaged = useGameStore((s) => s.game.mortgaged)
  const phase = useGameStore((s) => s.game.phase)
  const pendingDebt = useGameStore((s) => s.game.pendingDebt)
  const rentBoostByPlayer = useGameStore((s) => s.game.rentBoostByPlayer ?? {})
  const skillRentBoostByPlayer = useGameStore((s) => s.game.skillRentBoostByPlayer ?? {})
  const embargoedGroups = useGameStore((s) => s.game.embargoedGroups ?? {})
  const complexInvestors = useGameStore((s) => s.game.complexInvestors ?? {})
  const reverseRentCasterId = useGameStore((s) => s.game.reverseRentCasterId ?? null)
  const bonusRolls = useGameStore((s) => s.game.bonusRolls ?? 0)
  const orderRoll = useGameStore((s) => s.game.orderRoll)
  const firstRoundSafe = useGameStore((s) => s.game?.config?.firstRoundSafe ?? false)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const cashPopups = useGameStore((s) => s.cashPopups)
  const rentImpact = useGameStore((s) => s.rentImpact)
  const playerEmotes = useGameStore((s) => s.playerEmotes)
  const setWalletPlayerId = useGameStore((s) => s.setWalletPlayerId)

  const compact = players.length > 4
  const boardTiles = getBoardTiles(config)
  const mobileStripRef = useRef<HTMLDivElement | null>(null)
  const mobileCardRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)
  const activeTurnPlayerId = phase !== 'game_over' ? players[currentPlayerIndex]?.id : null

  const updateMobileStripScrollState = useCallback(() => {
    const el = mobileStripRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 4)
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }, [])

  useEffect(() => {
    updateMobileStripScrollState()
    const el = mobileStripRef.current
    if (!el) return
    const handleResize = () => updateMobileStripScrollState()
    window.addEventListener('resize', handleResize)
    const timer = window.setTimeout(updateMobileStripScrollState, 120)
    return () => {
      window.removeEventListener('resize', handleResize)
      window.clearTimeout(timer)
    }
  }, [players.length, updateMobileStripScrollState])

  useEffect(() => {
    if (!activeTurnPlayerId) return
    const el = mobileCardRefs.current[activeTurnPlayerId]
    if (!el) return
    const id = window.requestAnimationFrame(() => {
      el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
      window.setTimeout(updateMobileStripScrollState, 320)
    })
    return () => window.cancelAnimationFrame(id)
  }, [activeTurnPlayerId, updateMobileStripScrollState])

  const scrollMobileStripBy = (delta: number) => {
    const el = mobileStripRef.current
    if (!el) return
    el.scrollBy({ left: delta, behavior: 'smooth' })
  }

  const rankedPlayers = players
    .map((player, origIndex) => {
      let netWorth = player.bankrupt ? -1 : player.cash
      if (!player.bankrupt) {
        for (const tile of boardTiles) {
          if (owners[tile.id] === player.id) {
            const tileVal = mortgaged[tile.id]
              ? (tile.mortgageValue ?? Math.floor((tile.price ?? 0) / 2))
              : (tile.price ?? 0)
            netWorth += tileVal + (houses[tile.id] ?? 0) * (tile.houseCost ?? 0)
          }
        }
        for (const inv of Object.values(complexInvestors)) {
          if (inv && inv.investorId === player.id && inv.sharePercent > 0) {
            netWorth += Math.max(0, inv.totalInvested ?? 0)
          }
        }
      }
      return { player, origIndex, netWorth }
    })
    .sort((a, b) => {
      if (a.player.bankrupt !== b.player.bankrupt) return a.player.bankrupt ? 1 : -1
      if (b.netWorth !== a.netWorth) return b.netWorth - a.netWorth
      return a.origIndex - b.origIndex
    })
    .map((entry, sortedIdx) => ({
      ...entry,
      rank: sortedIdx + 1,
    }))

  const getRankBadgeStyle = (rank: number, bankrupt: boolean) => {
    if (bankrupt) return 'border-white/10 bg-slate-900/70 text-slate-500'
    if (rank === 1)
      return 'border-amber-200/90 bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-500 text-slate-950 shadow-[0_0_12px_rgba(251,191,36,0.45)]'
    if (rank === 2)
      return 'border-slate-100/80 bg-gradient-to-b from-slate-100 to-slate-400 text-slate-950'
    if (rank === 3)
      return 'border-orange-200/75 bg-gradient-to-b from-orange-300 to-amber-700 text-white'
    return 'border-white/15 bg-slate-900/80 text-slate-300'
  }

  return (
    <>
      {/* Mobile & Short-Landscape Compact Horizontal Strip with clean floating edge chevrons */}
      <div className="pointer-events-none fixed top-[3.25rem] right-1.5 left-1.5 z-20 pt-0.5 pb-1 hud-short-strip-top hud-short-x short:pt-0.5 short:pb-0.5 desk:hidden">
        <div className="relative">
          {rankedPlayers.length > 3 && canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollMobileStripBy(-140)}
              aria-label="Geser pemain sebelumnya"
              className="pointer-events-auto absolute top-1/2 left-0 z-20 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-amber-300/70 bg-slate-950/95 text-amber-300 shadow-[0_2px_10px_rgba(0,0,0,0.85)] transition active:scale-90"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
          )}

          <div
            ref={mobileStripRef}
            onScroll={updateMobileStripScrollState}
            className="no-scrollbar pointer-events-auto flex w-full flex-nowrap gap-1 overflow-x-auto scroll-smooth"
          >
        {rankedPlayers.map(({ player, origIndex: index, netWorth, rank }) => {
          const isTurn = index === currentPlayerIndex && phase !== 'game_over'
          const ownedTiles = boardTiles.filter((t) => owners[t.id] === player.id)
          const investorSharesCount = Object.values(complexInvestors).filter(
            (inv) => inv && inv.investorId === player.id && inv.sharePercent > 0,
          ).length
          const popups = cashPopups.filter((p) => p.playerId === player.id)
          const emote = playerEmotes[player.id]
          const isInDebt =
            phase === 'awaiting_debt_settlement' && pendingDebt?.playerId === player.id
          const isCriticalCash = !player.bankrupt && (isInDebt || player.cash <= 150)
          const isLowCash = !player.bankrupt && !isCriticalCash && player.cash <= 300

          return (
            <motion.div
              key={`m-${player.id}`}
              layout
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="relative shrink-0"
            >
              <button
                ref={(el) => {
                  mobileCardRefs.current[player.id] = el
                }}
                type="button"
                onClick={(e) => {
                  e.currentTarget.scrollIntoView({
                    behavior: 'smooth',
                    inline: 'center',
                    block: 'nearest',
                  })
                  setWalletPlayerId(player.id)
                }}
                title={`Peringkat #${rank} • Total Kekayaan: $${Math.max(0, netWorth).toLocaleString()}`}
                className="block cursor-pointer text-left active:scale-95"
              >
                <GamePanel
                  glow={isTurn && !player.bankrupt ? 'gold' : 'none'}
                  className={`flex items-center gap-1 rounded-lg px-1.5 py-1 short:px-1 short:py-0.5 ${
                    player.bankrupt
                      ? 'opacity-50 grayscale'
                      : isTurn
                        ? 'ring-2 ring-amber-300'
                        : ''
                  }`}
                >
                  <div className="flex shrink-0 items-center gap-0.5">
                    <div
                      className={`flex h-5 w-4 shrink-0 flex-col items-center justify-center rounded border font-display text-[9px] leading-none font-black ${getRankBadgeStyle(rank, player.bankrupt)}`}
                    >
                      {!player.bankrupt && rank === 1 && (
                        <Crown className="h-2 w-2 fill-current stroke-[2.5]" />
                      )}
                      <span>{player.bankrupt ? '–' : rank}</span>
                    </div>
                    <div
                      className="relative flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md border border-white/50 text-white shadow-inner short:h-5 short:w-5"
                      style={{ backgroundColor: player.color }}
                    >
                      <TokenIcon shape={player.token} className="h-3 w-3 short:h-2.5 short:w-2.5" />
                      {isTurn && !player.bankrupt && (
                        <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2 rounded-full bg-amber-300 ring-1 ring-slate-950" />
                      )}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-0.5">
                      <span className="max-w-[4.75rem] min-w-0 truncate text-[11px] leading-tight font-extrabold tracking-tight text-white">
                        {player.name}
                      </span>
                      {teamMode && player.teamId && (
                        <span className="shrink-0 rounded bg-white/15 px-1 text-[7.5px] leading-tight font-black text-amber-200 uppercase">
                          T{TEAM_IDS.indexOf(player.teamId) + 1}
                        </span>
                      )}
                      {playMode === 'online' && player.id === localPlayerId && (
                        <span className="shrink-0 rounded bg-emerald-500/80 px-1 text-[7.5px] leading-tight font-black text-white uppercase">
                          Kamu
                        </span>
                      )}
                      {player.inJail && !player.bankrupt && (
                        <span className="shrink-0 text-[9px] leading-none" title="Penjara">
                          🔒
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-0.5">
                      <span
                        className={`rounded border px-1 py-[1px] font-display text-[10px] leading-none font-black ${
                          player.bankrupt
                            ? 'border-white/10 bg-slate-900/70 text-slate-400'
                            : isCriticalCash
                              ? 'border-rose-300 bg-rose-600 text-white'
                              : isLowCash
                                ? 'border-amber-400/70 bg-amber-500/25 text-amber-200'
                                : 'border-amber-300/35 bg-slate-950/85 text-amber-300'
                        }`}
                      >
                        ${player.cash.toLocaleString()}
                      </span>
                      <span className="rounded bg-sky-500/20 px-1 text-[9px] leading-tight font-extrabold text-sky-200">
                        🏠{ownedTiles.length}
                      </span>
                      {investorSharesCount > 0 && !player.bankrupt && (
                        <span
                          className="rounded bg-amber-500/25 px-1 text-[9px] leading-tight font-extrabold text-amber-200"
                          title={`Memegang saham investor di ${investorSharesCount} komplek`}
                        >
                          💼{investorSharesCount}
                        </span>
                      )}
                      {(player.angelCards ?? 0) > 0 && (
                        <span className="text-[9px] leading-none">😇{player.angelCards}</span>
                      )}
                      {(player.buildDiscountCards ?? 0) > 0 && (
                        <span className="text-[9px] leading-none">🏷️{player.buildDiscountCards}</span>
                      )}
                      {(player.takeoverShieldCards ?? 0) > 0 && (
                        <span className="text-[9px] leading-none">🛡️{player.takeoverShieldCards}</span>
                      )}
                      {isTurn && bonusRolls > 0 && !player.bankrupt && (
                        <span className="rounded bg-cyan-500/30 px-0.5 text-[8px] font-black text-cyan-200">
                          +1⚡
                        </span>
                      )}
                      {reverseRentCasterId === player.id && !player.bankrupt && (
                        <span className="rounded bg-purple-500/40 px-0.5 text-[8px] font-black text-purple-100">
                          🔁
                        </span>
                      )}
                    </div>
                  </div>
                </GamePanel>
              </button>

              {popups.length > 0 && (
                <div className="pointer-events-none absolute top-full right-1 z-30 mt-0.5 flex flex-col items-end">
                  {popups.slice(-1).map((pop) => (
                    <span
                      key={pop.id}
                      className={`rounded-full border px-1.5 py-0.5 font-display text-[0.625rem] font-black shadow ${
                        pop.delta >= 0
                          ? 'border-emerald-200 bg-emerald-500 text-white'
                          : 'border-rose-200 bg-rose-600 text-white'
                      }`}
                    >
                      {pop.delta >= 0 ? `+$${pop.delta}` : `-$${Math.abs(pop.delta)}`}
                    </span>
                  ))}
                </div>
              )}

              {emote && (
                <div className="pointer-events-none absolute top-full left-0 z-30 mt-1 flex items-center gap-1 whitespace-nowrap rounded-xl border-2 border-slate-900 bg-amber-50 px-2 py-0.5 text-xs font-extrabold text-slate-900 shadow-xl">
                  <span>{emote.text}</span>
                  {emote.caption && (
                    <span className="max-w-[6.875rem] truncate text-[0.625rem]">{emote.caption}</span>
                  )}
                </div>
              )}
            </motion.div>
          )
        })}
          </div>

          {rankedPlayers.length > 3 && canScrollRight && (
            <button
              type="button"
              onClick={() => scrollMobileStripBy(140)}
              aria-label="Geser pemain berikutnya"
              className="pointer-events-auto absolute top-1/2 right-0 z-20 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-amber-300/70 bg-slate-950/95 text-amber-300 shadow-[0_2px_10px_rgba(0,0,0,0.85)] transition active:scale-90"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Desktop Full Side HUD (requires both >=768px wide and >=540px tall) */}
      <div
        className={`pointer-events-none fixed top-2.5 left-2.5 z-20 hidden ${
          compact
            ? 'desk:grid desk:w-[412px] desk:max-w-[calc(100vw-2rem)] desk:grid-cols-2 desk:items-stretch desk:gap-1.5'
            : 'desk:flex desk:w-[244px] desk:max-w-[calc(100vw-2rem)] desk:flex-col desk:gap-1.5'
        }`}
      >
      {rankedPlayers.map(({ player, origIndex: index, netWorth, rank }) => {
        const isTurn = index === currentPlayerIndex && phase !== 'game_over'
        const ownedTiles = boardTiles.filter((t) => owners[t.id] === player.id)
        const investorSharesCount = Object.values(complexInvestors).filter(
          (inv) => inv && inv.investorId === player.id && inv.sharePercent > 0,
        ).length
        const popups = cashPopups.filter((p) => p.playerId === player.id)
        const emote = playerEmotes[player.id]
        const isInDebt =
          phase === 'awaiting_debt_settlement' && pendingDebt?.playerId === player.id
        const isCriticalCash = !player.bankrupt && (isInDebt || player.cash <= 150)
        const isLowCash = !player.bankrupt && !isCriticalCash && player.cash <= 300
        const isImpactReceiver = Boolean(rentImpact && rentImpact.toPlayerId === player.id)
        const isImpactPayer = Boolean(rentImpact && rentImpact.fromPlayerId === player.id)

        return (
          <motion.div
            key={player.id}
            layout
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="relative"
          >
            <button
              type="button"
              onClick={() => setWalletPlayerId(player.id)}
              title={`Peringkat #${rank} • Total Kekayaan (Kas + Aset): $${Math.max(0, netWorth).toLocaleString()} — Klik untuk lihat kartu hak milik`}
              className="pointer-events-auto block h-full w-full cursor-pointer text-left transition hover:brightness-110 active:scale-[0.98]"
            >
              <GamePanel
                glow={isTurn && !player.bankrupt ? 'gold' : 'none'}
                className={`relative flex h-full items-center rounded-xl transition-all duration-200 ${
                  compact ? 'gap-1.5 px-2 py-1.5' : 'gap-2 px-2 py-1.5'
                } ${
                  player.bankrupt
                    ? 'opacity-50 grayscale'
                    : isImpactReceiver
                      ? 'scale-[1.02] ring-2 ring-emerald-400 shadow-[0_0_18px_rgba(52,211,153,0.7)]'
                      : isImpactPayer
                        ? 'ring-2 ring-rose-500 shadow-[0_0_16px_rgba(244,63,94,0.65)]'
                        : isTurn
                          ? 'scale-[1.015]'
                          : ''
                }`}
              >
                {/* Left Column: Avatar + Integrated Rank Pill & Role Icon */}
                <div className="relative flex shrink-0 items-center justify-center">
                  {isTurn && !player.bankrupt && (
                    <svg
                      viewBox="0 0 48 48"
                      className={`pointer-events-none absolute -inset-1 -rotate-90 ${
                        compact ? 'h-[40px] w-[40px]' : 'h-[44px] w-[44px]'
                      }`}
                    >
                      <circle
                        cx="24"
                        cy="24"
                        r="21"
                        fill="none"
                        stroke="rgba(250, 204, 21, 0.25)"
                        strokeWidth="3"
                      />
                      <motion.circle
                        cx="24"
                        cy="24"
                        r="21"
                        fill="none"
                        stroke="#fde047"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeDasharray="132"
                        animate={{ strokeDashoffset: [132, 0, 132] }}
                        transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                      />
                    </svg>
                  )}

                  <div
                    className={`relative flex items-center justify-center rounded-xl border-2 border-white/55 text-white shadow-inner ${
                      compact ? 'h-8 w-8' : 'h-9 w-9'
                    }`}
                    style={{ backgroundColor: player.color }}
                  >
                    <TokenIcon
                      shape={player.token}
                      className={compact ? 'h-4 w-4 drop-shadow' : 'h-4.5 w-4.5 drop-shadow'}
                    />
                    {/* Rank badge pinned cleanly at top-left of avatar */}
                    <motion.span
                      key={`${player.id}-rank-${rank}`}
                      initial={{ scale: 1.2 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 480, damping: 22 }}
                      className={`absolute -top-1.5 -left-1.5 flex items-center justify-center gap-0.5 rounded-md border px-1 font-display text-[9.5px] leading-tight font-black ${getRankBadgeStyle(rank, player.bankrupt)}`}
                    >
                      {!player.bankrupt && rank === 1 && (
                        <Crown className="h-2.5 w-2.5 fill-current stroke-[2.5]" />
                      )}
                      {player.bankrupt ? '–' : rank}
                    </motion.span>
                    {/* Bot / User badge pinned at bottom-right of avatar */}
                    <span
                      title={player.isBot ? 'Bot AI' : 'Pemain'}
                      className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-full border border-slate-900 bg-slate-800"
                    >
                      {player.isBot ? (
                        <Bot className="h-2.5 w-2.5 text-sky-300" />
                      ) : (
                        <User className="h-2.5 w-2.5 text-amber-300" />
                      )}
                    </span>
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  {/* Row 1: Title Icon (left) + Truncated Name + Turn/Jail/Status */}
                  <div className="flex min-w-0 items-center gap-1">
                    {(() => {
                      const tMeta = getPlayerTitleMeta(player.careerTitle)
                      const emoji = tMeta ? tMeta.emoji : player.isBot ? '🤖' : '✨'
                      const label = tMeta ? tMeta.label : player.isBot ? 'Bot AI' : 'Rookie'
                      const desc = tMeta
                        ? tMeta.tagline
                        : player.isBot
                          ? 'Pemain Bot AI'
                          : 'Selesaikan 1 game untuk dapat gelar!'
                      const badgeCls = tMeta
                        ? tMeta.badgeClass
                        : player.isBot
                          ? 'border-cyan-300/60 bg-gradient-to-r from-teal-600/90 to-cyan-700/90 text-cyan-50'
                          : 'border-sky-200/75 bg-gradient-to-r from-sky-500/90 to-indigo-600/90 text-white'
                      return (
                        <span
                          title={`${emoji} ${label} — ${desc}`}
                          className={`group/title relative inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border text-[10px] leading-none shadow-sm ${badgeCls}`}
                        >
                          <span>{emoji}</span>
                          <span className="pointer-events-none invisible absolute top-full left-0 z-50 mt-1.5 whitespace-nowrap rounded-lg border border-white/20 bg-slate-950/95 px-2 py-1 text-left opacity-0 shadow-xl backdrop-blur-md transition-all duration-150 group-hover/title:visible group-hover/title:opacity-100">
                            <span className="block font-display text-[10px] leading-tight font-extrabold text-amber-300">
                              {emoji} {label}
                            </span>
                            <span className="block text-[9px] leading-tight font-semibold text-slate-300">
                              {desc}
                            </span>
                          </span>
                        </span>
                      )
                    })()}
                    <span
                      title={player.name}
                      className={`min-w-0 flex-1 truncate font-display font-bold text-white game-text-shadow ${
                        compact ? 'text-xs' : 'text-[13px]'
                      }`}
                    >
                      {player.name}
                    </span>
                    <div className="ml-auto flex shrink-0 items-center gap-1">
                      {teamMode && player.teamId && (
                        <GameBadge
                          tone="dark"
                          className="rounded-full px-1 py-[1px] text-[8px] text-amber-200 uppercase"
                        >
                          T{TEAM_IDS.indexOf(player.teamId) + 1}
                        </GameBadge>
                      )}
                      {playMode === 'online' && player.id === localPlayerId && (
                        <GameBadge tone="emerald" className="rounded-full px-1.5 py-[1px] text-[8px] uppercase">
                          Kamu
                        </GameBadge>
                      )}
                      {isTurn && (
                        <GameBadge tone="gold" className="rounded-full px-1.5 py-[1px] text-[8px] uppercase">
                          <Flame className="h-2.5 w-2.5" />
                          Giliran
                        </GameBadge>
                      )}
                      {player.inJail && !player.bankrupt && (
                        <span
                          title="Di Penjara"
                          className="rounded-full border border-rose-300/60 bg-rose-600/80 px-1 py-[1px] text-[8px] leading-none font-black text-white"
                        >
                          🔒
                        </span>
                      )}
                      {player.bankrupt && (
                        <GameBadge tone="rose" className="rounded-full px-1 py-[1px] text-[8px] uppercase">
                          Kalah
                        </GameBadge>
                      )}
                    </div>
                  </div>

                  {/* Row 2: Single-line Inline Stats (never wraps or pushes card height) */}
                  <div className="mt-0.5 flex items-center gap-1 overflow-hidden">
                    <motion.div
                      key={player.cash}
                      initial={{ scale: 1.18 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 360, damping: 20 }}
                      className="shrink-0"
                    >
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border font-display font-black tracking-tight shadow-sm transition-colors ${
                          compact ? 'px-1.5 py-[1px] text-[11px]' : 'px-2 py-[1px] text-xs'
                        } ${
                          player.bankrupt
                            ? 'border-white/10 bg-slate-900/70 text-slate-400'
                            : isCriticalCash
                              ? 'border-rose-300/80 bg-rose-600 text-white shadow-[0_0_8px_rgba(244,63,94,0.55)]'
                              : isLowCash
                                ? 'border-amber-400/70 bg-amber-500/25 text-amber-200'
                                : 'border-amber-300/35 bg-slate-950/85 text-amber-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-1.5 w-1.5 rounded-full ${
                            isCriticalCash
                              ? 'animate-ping bg-rose-200'
                              : isLowCash
                                ? 'bg-amber-300'
                                : 'bg-amber-400'
                          }`}
                        />
                        ${player.cash.toLocaleString()}
                      </span>
                    </motion.div>

                    <span
                      title={`${ownedTiles.length} Properti`}
                      className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-sky-500/20 px-1.5 py-[1px] text-[10px] leading-tight font-extrabold text-sky-200"
                    >
                      🏠{ownedTiles.length}
                    </span>

                    {investorSharesCount > 0 && !player.bankrupt && (
                      <span
                        title={`Memegang saham investor di ${investorSharesCount} komplek`}
                        className="inline-flex shrink-0 items-center rounded-md bg-amber-500/20 px-1 py-[1px] text-[10px] leading-tight font-extrabold text-amber-200"
                      >
                        💼{investorSharesCount}
                      </span>
                    )}

                    {phase === 'determining_order' && orderRoll?.rolls[player.id] && (
                      <span className="inline-flex shrink-0 items-center rounded-md bg-amber-400/25 px-1 py-[1px] text-[10px] leading-tight font-extrabold text-amber-200">
                        🎲{orderRoll.rolls[player.id].total}
                      </span>
                    )}

                    {phase !== 'determining_order' &&
                      firstRoundSafe &&
                      (player.laps ?? 0) < 1 &&
                      !player.bankrupt && (
                        <span
                          title="Putaran 1 Aman (Bebas sewa, pajak, & belum boleh beli)"
                          className="inline-flex shrink-0 items-center rounded-md border border-sky-300/30 bg-sky-500/15 px-1 py-[1px] text-[9px] leading-tight font-black text-sky-200"
                        >
                          P1
                        </span>
                      )}

                    {(player.passiveSkill || player.activeSkill) && !player.bankrupt && (
                      <span
                        title={`Pasif: ${getPassiveSkill(player.passiveSkill)?.name ?? '-'} | Aktif: ${getActiveSkill(player.activeSkill)?.name ?? '-'}${(player.activeSkillCooldown ?? 0) > 0 ? ` (CD ${player.activeSkillCooldown}t)` : ' (Siap)'}`}
                        className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-slate-900/80 px-1 py-[1px] text-[10px] leading-tight font-bold text-slate-200"
                      >
                        {getPassiveSkill(player.passiveSkill)?.emoji ?? ''}
                        {getActiveSkill(player.activeSkill)?.emoji ?? ''}
                        {(player.activeSkillCooldown ?? 0) > 0
                          ? ` ${player.activeSkillCooldown}t`
                          : ''}
                      </span>
                    )}

                    {player.jailCards > 0 && (
                      <span title={`${player.jailCards} Kartu Bebas Penjara`} className="shrink-0 text-[10px] leading-none">
                        🔑{player.jailCards}
                      </span>
                    )}
                    {(player.angelCards ?? 0) > 0 && (
                      <span title={`${player.angelCards} Kartu Angel`} className="shrink-0 text-[10px] leading-none">
                        😇{player.angelCards}
                      </span>
                    )}
                    {(player.buildDiscountCards ?? 0) > 0 && (
                      <span title={`${player.buildDiscountCards} Diskon Bangun`} className="shrink-0 text-[10px] leading-none">
                        🏷️{player.buildDiscountCards}
                      </span>
                    )}
                    {(player.takeoverShieldCards ?? 0) > 0 && (
                      <span title={`${player.takeoverShieldCards} Tameng Takeover`} className="shrink-0 text-[10px] leading-none">
                        🛡️{player.takeoverShieldCards}
                      </span>
                    )}
                    {rentBoostByPlayer[player.id] && !player.bankrupt && (
                      <span className="shrink-0 rounded bg-amber-400/25 px-1 text-[8.5px] font-black text-amber-200 uppercase">
                        2×
                      </span>
                    )}
                    {!rentBoostByPlayer[player.id] &&
                      skillRentBoostByPlayer[player.id] &&
                      !player.bankrupt && (
                        <span className="shrink-0 rounded bg-amber-400/25 px-1 text-[8.5px] font-black text-amber-200 uppercase">
                          1.5×
                        </span>
                      )}
                    {isTurn && bonusRolls > 0 && !player.bankrupt && (
                      <span className="shrink-0 rounded bg-cyan-400/25 px-1 text-[8.5px] font-black text-cyan-200">
                        +{bonusRolls}⚡
                      </span>
                    )}
                    {reverseRentCasterId === player.id && !player.bankrupt && (
                      <span title="Sewa Terbalik Aktif" className="shrink-0 text-[10px] leading-none">
                        🔁
                      </span>
                    )}
                    {player.rentImmunity && !player.bankrupt && (
                      <span title="Kebal Sewa" className="shrink-0 text-[10px] leading-none">
                        🕊️
                      </span>
                    )}
                    {ownedTiles.some((t) => Boolean(t.group && embargoedGroups[t.group])) &&
                      !player.bankrupt && (
                        <span title="Ada komplek diembargo" className="shrink-0 text-[10px] leading-none">
                          🚫
                        </span>
                      )}
                  </div>

                  {/* Row 3: Reserved Fixed-Height Complex Slot (always rendered so cards never jump or shift layout) */}
                  <div className="mt-1 flex h-[17px] items-center gap-1 overflow-hidden">
                    {ownedTiles.length === 0 ? (
                      <span className="text-[9px] font-semibold tracking-wide text-slate-400/70">
                        Belum ada komplek
                      </span>
                    ) : (
                      (() => {
                        type GroupPill = {
                          key: string
                          color: string
                          count: number
                          complete: boolean
                          names: string[]
                        }
                        const grouped = new Map<string, GroupPill>()
                        for (const tile of ownedTiles) {
                          const gKey = tile.group ?? (tile.type === 'railroad' ? 'railroad' : 'utility')
                          const color = tile.group
                            ? COLOR_GROUP_HEX[tile.group]
                            : tile.type === 'railroad'
                              ? '#d694ff'
                              : '#06b6d4'
                          const existing = grouped.get(gKey)
                          if (existing) {
                            existing.count += 1
                            existing.names.push(tile.shortName)
                          } else {
                            grouped.set(gKey, {
                              key: gKey,
                              color,
                              count: 1,
                              complete: Boolean(
                                tile.group &&
                                  teamOwnsFullColorGroup(
                                    { owners, players, config },
                                    player.id,
                                    tile.group,
                                  ),
                              ),
                              names: [tile.shortName],
                            })
                          }
                        }
                        const pills = Array.from(grouped.values())
                        const maxPills = compact ? 4 : 5
                        return (
                          <>
                            {pills.slice(0, maxPills).map((gp) => (
                              <span
                                key={gp.key}
                                title={`${gp.names.join(', ')}${gp.complete ? ' (Komplek Penuh 2× Sewa!)' : ''}`}
                                className={`inline-flex shrink-0 items-center gap-1 rounded px-1 py-[1px] text-[8.5px] leading-none font-black ${
                                  gp.complete
                                    ? 'border border-yellow-300/90 bg-yellow-400/15 text-yellow-200 ring-1 ring-yellow-300/40'
                                    : 'border border-white/15 bg-slate-900/70 text-slate-200'
                                }`}
                              >
                                <span
                                  className="h-2 w-2 shrink-0 rounded-[2px] border border-white/40"
                                  style={{ backgroundColor: gp.color }}
                                />
                                <span>{gp.count}</span>
                              </span>
                            ))}
                            {pills.length > maxPills && (
                              <span className="shrink-0 text-[9.5px] font-extrabold text-amber-200">
                                +{pills.length - maxPills}
                              </span>
                            )}
                          </>
                        )
                      })()
                    )}
                  </div>
                </div>
              </GamePanel>
            </button>

            {/* Floating Cash Delta Popups (+$200 / -$85) — positioned to the RIGHT of card so never clipped at top edge */}
            <div
              className={`pointer-events-none absolute left-full z-40 ml-2 flex flex-col items-start gap-1 ${
                emote ? 'top-1' : 'top-1/2 -translate-y-1/2'
              }`}
            >
              <AnimatePresence>
                {popups.map((pop) => {
                  const isBig = Math.abs(pop.delta) >= 150
                  return (
                    <motion.div
                      key={pop.id}
                      initial={{ opacity: 0, x: -8, scale: 0.75 }}
                      animate={{ opacity: 1, x: 4, scale: isBig ? 1.12 : 1.02 }}
                      exit={{ opacity: 0, x: 18, scale: 0.9 }}
                      transition={{ duration: 0.9, ease: 'easeOut' }}
                      className={`whitespace-nowrap rounded-full border font-display shadow-lg ${
                        isBig ? 'px-2.5 py-0.5 text-sm font-black' : 'px-2 py-0.5 text-xs font-extrabold'
                      } ${
                        pop.delta >= 0
                          ? 'border-emerald-200 bg-emerald-500 text-white'
                          : 'border-rose-200 bg-rose-600 text-white'
                      }`}
                    >
                      {pop.delta >= 0 ? `+$${pop.delta}` : `-$${Math.abs(pop.delta)}`}
                    </motion.div>
                  )
                })}
              </AnimatePresence>
            </div>

            {/* Comic Emote & Taunt Reaction Bubble */}
            <AnimatePresence>
              {emote && (
                <motion.div
                  key={emote.id}
                  initial={{ opacity: 0, x: -14, scale: 0.65, rotate: -6 }}
                  animate={{ opacity: 1, x: 0, scale: 1.05, rotate: [0, -3, 3, 0] }}
                  exit={{ opacity: 0, x: 10, scale: 0.8 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 20 }}
                  className={`pointer-events-none absolute left-full z-40 ml-3 flex items-center gap-2 whitespace-nowrap rounded-2xl border-[3px] border-slate-900 bg-gradient-to-br from-amber-100 via-white to-sky-50 px-3.5 py-1.5 font-display text-slate-900 shadow-2xl ring-2 ring-amber-300/80 ${
                    popups.length > 0 ? 'top-[calc(50%+16px)] -translate-y-1/2' : 'top-1/2 -translate-y-1/2'
                  }`}
                >
                  <span className="absolute top-1/2 -left-2 h-3.5 w-3.5 -translate-y-1/2 rotate-45 border-b-[3px] border-l-[3px] border-slate-900 bg-amber-100" />
                  <span className="relative z-10 text-3xl leading-none">{emote.text}</span>
                  {emote.caption && (
                    <span className="relative z-10 max-w-[220px] truncate text-sm font-black text-slate-900">
                      {emote.caption}
                    </span>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )
      })}
      </div>

      {teamMode && phase !== 'game_over' && (() => {
        const teamStats = TEAM_IDS.map((tid) => {
          const members = players.filter((p) => p.teamId === tid)
          if (members.length === 0) return null
          const activeCount = members.filter((p) => !p.bankrupt).length
          let netWorth = 0
          for (const m of members) {
            if (m.bankrupt) continue
            netWorth += m.cash
          }
          for (const t of boardTiles) {
            const ownerId = owners[t.id]
            if (!ownerId) continue
            if (members.some((m) => !m.bankrupt && m.id === ownerId)) {
              netWorth += (t.price ?? 0) + (houses[t.id] ?? 0) * (t.houseCost ?? 0)
            }
          }
          return {
            tid,
            color: members[0].color,
            activeCount,
            totalCount: members.length,
            netWorth,
          }
        }).filter((x): x is { tid: TeamId; color: string; activeCount: number; totalCount: number; netWorth: number } => Boolean(x))

        if (teamStats.length < 2) return null
        return (
          <div className="pointer-events-none fixed bottom-24 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/85 px-2.5 py-1 text-[10px] font-extrabold text-white shadow-lg md:flex">
            {teamStats.map((ts, idx) => (
              <div
                key={ts.tid}
                className={`flex items-center gap-1.5 ${ts.activeCount === 0 ? 'opacity-45 line-through' : ''}`}
              >
                {idx > 0 && <span className="text-slate-500">vs</span>}
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: ts.color }} />
                <span>{TEAM_LABELS[ts.tid]}</span>
                <span className="text-amber-300">${ts.netWorth.toLocaleString()}</span>
              </div>
            ))}
          </div>
        )
      })()}

      {reverseRentCasterId && phase !== 'game_over' && (
        <div className="pointer-events-none fixed top-24 left-1/2 z-20 -translate-x-1/2 md:top-16">
          <div className="flex items-center gap-1.5 rounded-full border border-purple-300/80 bg-purple-950/90 px-3 py-1 font-display text-[11px] font-extrabold text-purple-100 shadow-lg backdrop-blur">
            <span>🔁 SEWA TERBALIK AKTIF</span>
            <span className="hidden text-amber-200 sm:inline">
              — Pemilik properti justru bayar ke tamu!
            </span>
          </div>
        </div>
      )}
    </>
  )
}
