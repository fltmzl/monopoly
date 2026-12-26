import { AnimatePresence, motion } from 'motion/react'
import { Bot, Crown, Flame, User } from 'lucide-react'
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
      {/* Mobile & Short-Landscape Compact Horizontal Strip so 3D board & top/bottom controls never overlap */}
      <div className="pointer-events-auto fixed top-12 right-2 left-2 z-20 flex flex-nowrap gap-1.5 overflow-x-auto pt-1 pb-1.5 hud-short-strip-top hud-short-x short:pt-0.5 short:pb-1 desk:hidden">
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
                type="button"
                onClick={() => setWalletPlayerId(player.id)}
                title={`Peringkat #${rank} • Total Kekayaan: $${Math.max(0, netWorth).toLocaleString()}`}
                className="block cursor-pointer text-left active:scale-95"
              >
                <GamePanel
                  glow={isTurn && !player.bankrupt ? 'gold' : 'none'}
                  className={`flex items-center gap-1.5 rounded-xl px-2 py-1.5 short:px-1.5 short:py-1 ${
                    player.bankrupt
                      ? 'opacity-50 grayscale'
                      : isTurn
                        ? 'ring-2 ring-amber-300'
                        : ''
                  }`}
                >
                  <div className="flex shrink-0 items-center gap-1">
                    <div
                      className={`flex h-6 w-5 shrink-0 flex-col items-center justify-center rounded-md border font-display text-[0.625rem] leading-none font-black ${getRankBadgeStyle(rank, player.bankrupt)}`}
                    >
                      {!player.bankrupt && rank === 1 && (
                        <Crown className="h-2.5 w-2.5 fill-current stroke-[2.5]" />
                      )}
                      <span>{player.bankrupt ? '–' : rank}</span>
                    </div>
                    <div
                      className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/50 text-white shadow-inner short:h-6 short:w-6"
                      style={{ backgroundColor: player.color }}
                    >
                      <TokenIcon shape={player.token} className="h-3.5 w-3.5 short:h-3 short:w-3" />
                      {isTurn && !player.bankrupt && (
                        <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5 rounded-full bg-amber-300 ring-2 ring-slate-950" />
                      )}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="max-w-[4.25rem] truncate font-display text-[0.6875rem] font-bold text-white">
                        {player.name}
                      </span>
                      {teamMode && player.teamId && (
                        <span className="rounded bg-white/15 px-1 text-[0.5rem] font-black text-amber-200 uppercase">
                          T{TEAM_IDS.indexOf(player.teamId) + 1}
                        </span>
                      )}
                      {playMode === 'online' && player.id === localPlayerId && (
                        <span className="rounded bg-emerald-500/80 px-1 text-[0.5rem] font-black text-white uppercase">
                          Kamu
                        </span>
                      )}
                      {player.inJail && !player.bankrupt && (
                        <span className="text-[0.625rem]" title="Penjara">
                          🔒
                        </span>
                      )}
                      {(() => {
                        const tMeta = getPlayerTitleMeta(player.careerTitle)
                        return tMeta ? (
                          <span
                            className="text-[0.625rem]"
                            title={`Gelar Tetap: ${tMeta.label} — ${tMeta.tagline}`}
                          >
                            {tMeta.emoji}
                          </span>
                        ) : null
                      })()}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1">
                      <span
                        className={`rounded-md border px-1.5 py-0.5 font-display text-[0.6875rem] leading-none font-black ${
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
                      <span className="rounded bg-sky-500/20 px-1 text-[0.625rem] font-extrabold text-sky-200">
                        🏠{ownedTiles.length}
                      </span>
                      {investorSharesCount > 0 && !player.bankrupt && (
                        <span
                          className="rounded bg-amber-500/25 px-1 text-[0.625rem] font-extrabold text-amber-200"
                          title={`Memegang saham investor di ${investorSharesCount} komplek`}
                        >
                          💼{investorSharesCount}
                        </span>
                      )}
                      {(player.angelCards ?? 0) > 0 && (
                        <span className="text-[0.625rem]">😇{player.angelCards}</span>
                      )}
                      {(player.buildDiscountCards ?? 0) > 0 && (
                        <span className="text-[0.625rem]">🏷️{player.buildDiscountCards}</span>
                      )}
                      {(player.takeoverShieldCards ?? 0) > 0 && (
                        <span className="text-[0.625rem]">🛡️{player.takeoverShieldCards}</span>
                      )}
                      {isTurn && bonusRolls > 0 && !player.bankrupt && (
                        <span className="rounded bg-cyan-500/30 px-1 text-[0.5625rem] font-black text-cyan-200">
                          +1⚡
                        </span>
                      )}
                      {reverseRentCasterId === player.id && !player.bankrupt && (
                        <span className="rounded bg-purple-500/40 px-1 text-[0.5625rem] font-black text-purple-100">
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

      {/* Desktop Full Side HUD (requires both >=768px wide and >=540px tall) */}
      <div
        className={`pointer-events-none fixed top-3.5 left-3.5 z-20 hidden ${
          compact
            ? 'desk:grid desk:w-[464px] desk:max-w-[calc(100vw-2rem)] desk:grid-cols-2 desk:items-start desk:gap-1.5'
            : 'desk:flex desk:w-[336px] desk:max-w-[calc(100vw-2rem)] desk:flex-col desk:gap-2'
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
              className="pointer-events-auto block w-full cursor-pointer text-left transition hover:brightness-110 active:scale-[0.98]"
            >
              <GamePanel
                glow={isTurn && !player.bankrupt ? 'gold' : 'none'}
                className={`relative flex items-start rounded-2xl transition-all duration-200 ${
                  compact ? 'gap-1.5 px-2 py-1.5' : 'gap-2.5 px-2.5 py-2'
                } ${
                  player.bankrupt
                    ? 'opacity-50 grayscale'
                    : isImpactReceiver
                      ? `${compact ? 'scale-[1.02]' : 'scale-105'} ring-3 ring-emerald-400 shadow-[0_0_22px_rgba(52,211,153,0.75)]`
                      : isImpactPayer
                        ? 'ring-3 ring-rose-500 shadow-[0_0_20px_rgba(244,63,94,0.65)]'
                        : isTurn
                          ? compact
                            ? 'scale-[1.02]'
                            : 'scale-105'
                          : ''
                }`}
              >
                {/* Left Column: Readable Title Badge on top + Rank Medal & Avatar underneath */}
                <div
                  className={`flex shrink-0 flex-col items-center ${
                    compact ? 'w-[84px] gap-1' : 'w-[104px] gap-1.5'
                  }`}
                >
                  {(() => {
                    const tMeta = getPlayerTitleMeta(player.careerTitle)
                    return tMeta ? (
                      <span
                        title={`Gelar Tetap: ${tMeta.label} — ${tMeta.tagline}`}
                        className={`inline-flex w-full items-center justify-center gap-1 rounded-lg border px-2 py-0.5 leading-none font-black tracking-wide ${
                          compact ? 'text-[9px]' : 'text-[10px]'
                        } ${tMeta.badgeClass}`}
                      >
                        <span className="inline-flex shrink-0 items-center justify-center text-[11px] leading-none">
                          {tMeta.emoji}
                        </span>
                        <span className="truncate leading-tight">{tMeta.label}</span>
                      </span>
                    ) : (
                      <span
                        title="Belum punya gelar tetap — selesaikan 1 game untuk dapat gelar!"
                        className={`inline-flex w-full items-center justify-center gap-1 rounded-lg border px-2 py-0.5 leading-none font-black tracking-wide ${
                          compact ? 'text-[9px]' : 'text-[10px]'
                        } ${
                          player.isBot
                            ? 'border-cyan-300/60 bg-gradient-to-r from-teal-600/90 to-cyan-700/90 text-cyan-50 shadow-[0_0_8px_rgba(6,182,212,0.3)]'
                            : 'border-sky-200/75 bg-gradient-to-r from-sky-500/90 to-indigo-600/90 text-white shadow-[0_0_8px_rgba(56,189,248,0.35)]'
                        }`}
                      >
                        <span className="inline-flex shrink-0 items-center justify-center text-[11px] leading-none">
                          {player.isBot ? '🤖' : '✨'}
                        </span>
                        <span className="truncate leading-tight">
                          {player.isBot ? 'Bot AI' : 'Rookie'}
                        </span>
                      </span>
                    )
                  })()}

                  <div className={`flex items-center ${compact ? 'gap-1' : 'gap-2'}`}>
                    {/* Clean integrated Rank Medal Column */}
                    <motion.div
                      key={`${player.id}-rank-${rank}`}
                      initial={{ scale: 1.25 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 480, damping: 22 }}
                      className={`flex shrink-0 flex-col items-center justify-center rounded-xl border font-display leading-none font-black ${
                        compact ? 'h-8 w-6 text-[11px]' : 'h-10 w-7 text-xs'
                      } ${getRankBadgeStyle(rank, player.bankrupt)}`}
                    >
                      {!player.bankrupt && rank === 1 && (
                        <Crown className="mb-0.5 h-3 w-3 fill-current stroke-[2.5]" />
                      )}
                      <span>{player.bankrupt ? '–' : rank}</span>
                    </motion.div>

                    {/* Avatar with circular animated active turn timer ring */}
                    <div
                      className={`relative flex shrink-0 items-center justify-center ${
                        compact ? 'h-9 w-9' : 'h-11 w-11'
                      }`}
                    >
                      {isTurn && !player.bankrupt && (
                        <svg
                          viewBox="0 0 48 48"
                          className={`pointer-events-none absolute -inset-1 -rotate-90 ${
                            compact ? 'h-[44px] w-[44px]' : 'h-[52px] w-[52px]'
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
                        className={`relative flex items-center justify-center rounded-xl border-2 border-white/50 text-white shadow-inner ${
                          compact ? 'h-8 w-8' : 'h-10 w-10'
                        }`}
                        style={{ backgroundColor: player.color }}
                      >
                        <TokenIcon shape={player.token} className={compact ? 'h-4 w-4 drop-shadow' : 'h-5 w-5 drop-shadow'} />
                        <span className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-full border border-slate-900 bg-slate-800 text-[9px]">
                          {player.isBot ? (
                            <Bot className="h-2.5 w-2.5 text-sky-300" />
                          ) : (
                            <User className="h-2.5 w-2.5 text-amber-300" />
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <span
                      className={`min-w-0 flex-1 truncate font-display font-bold text-white game-text-shadow ${
                        compact ? 'text-xs' : 'text-sm'
                      }`}
                    >
                      {player.name}
                    </span>
                    {teamMode && player.teamId && (
                      <GameBadge
                        tone="dark"
                        className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] text-amber-200 uppercase"
                      >
                        {TEAM_LABELS[player.teamId]}
                      </GameBadge>
                    )}
                    {playMode === 'online' && player.id === localPlayerId && (
                      <GameBadge tone="emerald" className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] uppercase">
                        Kamu
                      </GameBadge>
                    )}
                    {isTurn && (
                      <GameBadge tone="gold" className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] uppercase">
                        <Flame className="h-2.5 w-2.5" />
                        Giliran
                      </GameBadge>
                    )}
                    {player.inJail && !player.bankrupt && (
                      <GameBadge tone="rose" className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] uppercase">
                        🔒 Penjara
                      </GameBadge>
                    )}
                    {player.bankrupt && (
                      <GameBadge tone="rose" className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] uppercase">
                        Kalah
                      </GameBadge>
                    )}
                  </div>

                  <div className={compact ? 'mt-0.5 flex flex-wrap items-center gap-1' : 'mt-1 flex flex-wrap items-center gap-1.5'}>
                    <motion.div
                      key={player.cash}
                      initial={{ scale: 1.18 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 360, damping: 20 }}
                    >
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-xl border font-display font-black tracking-tight shadow-sm transition-colors ${
                          compact
                            ? 'px-2 py-0.5 text-xs sm:text-sm'
                            : 'px-2.5 py-0.5 text-sm sm:text-base'
                        } ${
                          player.bankrupt
                            ? 'border-white/10 bg-slate-900/70 text-slate-400'
                            : isCriticalCash
                              ? 'border-rose-300/80 bg-rose-600 text-white shadow-[0_0_12px_rgba(244,63,94,0.6)]'
                              : isLowCash
                                ? 'border-amber-400/70 bg-amber-500/25 text-amber-200'
                                : 'border-amber-300/35 bg-slate-950/85 text-amber-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-2.5 w-2.5 rounded-full ring-1 ${
                            isCriticalCash
                              ? 'animate-ping bg-rose-200 ring-white'
                              : isLowCash
                                ? 'bg-amber-300 ring-amber-100'
                                : 'bg-amber-400 ring-amber-200'
                          }`}
                        />
                        ${player.cash.toLocaleString()}
                      </span>
                    </motion.div>
                    <GameBadge tone="sky" className="rounded-lg px-1.5">
                      🏠 {ownedTiles.length}
                    </GameBadge>
                    {investorSharesCount > 0 && !player.bankrupt && (
                      <GameBadge
                        tone="gold"
                        className="rounded-lg px-1.5"
                        title={`Memegang saham investor di ${investorSharesCount} komplek`}
                      >
                        💼 {investorSharesCount}
                      </GameBadge>
                    )}
                    {phase === 'determining_order' && orderRoll?.rolls[player.id] && (
                      <GameBadge tone="gold" className="rounded-lg px-1.5">
                        🎲 {orderRoll.rolls[player.id].total}
                      </GameBadge>
                    )}
                    {phase !== 'determining_order' &&
                      firstRoundSafe &&
                      (player.laps ?? 0) < 1 &&
                      !player.bankrupt && (
                        <GameBadge tone="sky" className="rounded-lg px-1.5 text-[10px]">
                          Putaran 1
                        </GameBadge>
                      )}
                    {player.jailCards > 0 && (
                      <GameBadge tone="gold" className="rounded-lg px-1.5">
                        🔑 {player.jailCards}
                      </GameBadge>
                    )}
                    {(player.angelCards ?? 0) > 0 && (
                      <GameBadge tone="amber" className="rounded-lg px-1.5">
                        😇 {player.angelCards}
                      </GameBadge>
                    )}
                    {(player.buildDiscountCards ?? 0) > 0 && (
                      <GameBadge tone="emerald" className="rounded-lg px-1.5">
                        🏷️ {player.buildDiscountCards}
                      </GameBadge>
                    )}
                    {(player.takeoverShieldCards ?? 0) > 0 && (
                      <GameBadge tone="sky" className="rounded-lg px-1.5">
                        🛡️ {player.takeoverShieldCards}
                      </GameBadge>
                    )}
                    {rentBoostByPlayer[player.id] && !player.bankrupt && (
                      <GameBadge tone="gold" className="rounded-lg px-1.5 text-[10px] uppercase">
                        2× Sewa
                      </GameBadge>
                    )}
                    {!rentBoostByPlayer[player.id] &&
                      skillRentBoostByPlayer[player.id] &&
                      !player.bankrupt && (
                        <GameBadge tone="gold" className="rounded-lg px-1.5 text-[10px] uppercase">
                          1.5× Sewa
                        </GameBadge>
                      )}
                    {isTurn && bonusRolls > 0 && !player.bankrupt && (
                      <GameBadge tone="sky" className="rounded-lg px-1.5 text-[10px] uppercase">
                        +{bonusRolls} Giliran
                      </GameBadge>
                    )}
                    {reverseRentCasterId === player.id && !player.bankrupt && (
                      <GameBadge tone="amber" className="rounded-lg px-1.5 text-[10px] uppercase">
                        🔁 Sewa Terbalik
                      </GameBadge>
                    )}
                    {player.rentImmunity && !player.bankrupt && (
                      <GameBadge tone="emerald" className="rounded-lg px-1.5 text-[10px] uppercase">
                        🕊️ Kebal
                      </GameBadge>
                    )}
                    {(player.passiveSkill || player.activeSkill) && !player.bankrupt && (
                      <GameBadge
                        tone="dark"
                        className="rounded-lg px-1.5 text-[10px]"
                        title={`Pasif: ${getPassiveSkill(player.passiveSkill)?.name ?? '-'} | Aktif: ${getActiveSkill(player.activeSkill)?.name ?? '-'}${(player.activeSkillCooldown ?? 0) > 0 ? ` (CD ${player.activeSkillCooldown}t)` : ' (Siap)'}`}
                      >
                        {getPassiveSkill(player.passiveSkill)?.emoji ?? ''}
                        {getActiveSkill(player.activeSkill)?.emoji ?? ''}
                        {(player.activeSkillCooldown ?? 0) > 0
                          ? ` ${player.activeSkillCooldown}t`
                          : ''}
                      </GameBadge>
                    )}
                    {ownedTiles.some((t) => Boolean(t.group && embargoedGroups[t.group])) &&
                      !player.bankrupt && (
                        <GameBadge tone="rose" className="rounded-lg px-1.5 text-[10px] uppercase">
                          🚫 Embargo
                        </GameBadge>
                      )}
                  </div>

                  {/* Mini Property Color Ownership Dots */}
                  {ownedTiles.length > 0 && (
                    <div
                      className={
                        compact
                          ? 'mt-1 flex flex-wrap items-center gap-1'
                          : 'mt-1.5 flex max-w-[155px] flex-wrap items-center gap-1'
                      }
                    >
                      {ownedTiles.slice(0, compact ? 10 : 12).map((tile) => {
                        const dotColor = tile.group
                          ? COLOR_GROUP_HEX[tile.group]
                          : tile.type === 'railroad'
                            ? '#d694ff'
                            : '#06b6d4'
                        const complete = teamOwnsFullColorGroup(
                          { owners, players, config },
                          player.id,
                          tile.group,
                        )
                        return (
                          <span
                            key={tile.id}
                            title={tile.name}
                            className={`${compact ? 'h-2 w-2 rounded-[3px]' : 'h-2.5 w-2.5 rounded-[4px]'} border ${
                              complete
                                ? 'border-yellow-300 ring-1 ring-yellow-300/70'
                                : 'border-white/50'
                            }`}
                            style={{ backgroundColor: dotColor }}
                          />
                        )
                      })}
                      {ownedTiles.length > (compact ? 10 : 12) && (
                        <span className="text-[9px] font-extrabold text-amber-200">
                          +{ownedTiles.length - (compact ? 10 : 12)}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </GamePanel>
            </button>

            {/* Floating Cash Delta Popups (+$200 / -$85) */}
            <div className="pointer-events-none absolute -top-2 right-2 z-40 flex flex-col items-end">
              <AnimatePresence>
                {popups.map((pop) => {
                  const isBig = Math.abs(pop.delta) >= 150
                  return (
                    <motion.div
                      key={pop.id}
                      initial={{ opacity: 0, y: 6, scale: 0.7 }}
                      animate={{ opacity: 1, y: -20, scale: isBig ? 1.18 : 1.05 }}
                      exit={{ opacity: 0, y: -38, scale: 0.9 }}
                      transition={{ duration: 0.9, ease: 'easeOut' }}
                      className={`rounded-full border font-display shadow-lg ${
                        isBig ? 'px-3 py-1 text-sm font-black' : 'px-2 py-0.5 text-xs font-extrabold'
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
                  className="pointer-events-none absolute top-1/2 left-full z-40 ml-3 flex -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-2xl border-[3px] border-slate-900 bg-gradient-to-br from-amber-100 via-white to-sky-50 px-4 py-2 font-display text-slate-900 shadow-2xl ring-2 ring-amber-300/80"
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
