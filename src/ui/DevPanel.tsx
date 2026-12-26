import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  AlertTriangle,
  Bug,
  Coins,
  Dices,
  Flame,
  Gift,
  Home,
  Lock,
  Navigation,
  Plane,
  Repeat,
  Sparkles,
  Swords,
  Terminal,
  Trophy,
  Wallet,
  X,
} from 'lucide-react'
import {
  COLOR_GROUP_HEX,
  DEFAULT_DICE_SKIN,
  DICE_SKINS,
  formatRentMultiplier,
  getBoardRoundFromPlayers,
  getBoardTiles,
  getCornerTileIds,
  getDiceSkinMeta,
  getRentPhaseFromRound,
  getRentPhaseMultiplier,
  getRentPhaseStartRound,
} from '../engine'
import type { ColorGroup } from '../engine'
import { useGameStore } from '../store/gameStore'
import { DiceMiniSwatch, GameButton, GamePanel, GamePillButton } from './components'

const HOUSE_LEVEL_OPTIONS = [
  { level: 0, label: 'Tanah' },
  { level: 1, label: '1 Rmh' },
  { level: 2, label: '2 Rmh' },
  { level: 3, label: '3 Rmh' },
  { level: 4, label: '4 Rmh' },
  { level: 5, label: 'Hotel' },
]

const GROUP_LABELS: { value: ColorGroup; label: string }[] = [
  { value: 'brown', label: 'Vietnam (Cokelat)' },
  { value: 'lightBlue', label: 'Thailand (Biru Muda)' },
  { value: 'pink', label: 'Malaysia (Pink)' },
  { value: 'orange', label: 'Indonesia (Oranye)' },
  { value: 'red', label: 'Tiongkok (Merah)' },
  { value: 'yellow', label: 'Korea (Kuning)' },
  { value: 'green', label: 'Jepang (Hijau)' },
  { value: 'darkBlue', label: 'Singapura (Biru Tua)' },
]

export function DevPanel() {
  const [open, setOpen] = useState(false)
  const [d1, setD1] = useState(2)
  const [d2, setD2] = useState(2)
  const [targetTileId, setTargetTileId] = useState(0)
  const [targetGroup, setTargetGroup] = useState<ColorGroup>('orange')
  const [buildingTileId, setBuildingTileId] = useState(1)
  const [applyToWholeGroup, setApplyToWholeGroup] = useState(false)
  const [turnInput, setTurnInput] = useState('10')

  const game = useGameStore((s) => s.game)
  const boardTiles = getBoardTiles(game.config)
  const airportTiles = boardTiles.filter((t) => t.type === 'railroad')
  const [flightFromId, setFlightFromId] = useState<number>(airportTiles[0]?.id ?? 5)
  const [flightToId, setFlightToId] = useState<number>(airportTiles[2]?.id ?? airportTiles[1]?.id ?? 15)
  const propertyTiles = boardTiles.filter((t) => t.type === 'property')
  const { jailTileId } = getCornerTileIds(game.config)
  const playMode = useGameStore((s) => s.playMode)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const dispatchAction = useGameStore((s) => s.dispatchAction)
  const devSetCash = useGameStore((s) => s.devSetCash)
  const devSetPot = useGameStore((s) => s.devSetPot)
  const devTeleportToTile = useGameStore((s) => s.devTeleportToTile)
  const devRollToTile = useGameStore((s) => s.devRollToTile)
  const devGrantColorGroup = useGameStore((s) => s.devGrantColorGroup)
  const devSetPropertyLevel = useGameStore((s) => s.devSetPropertyLevel)
  const devSetGroupLevel = useGameStore((s) => s.devSetGroupLevel)
  const devSetAllPropertiesLevel = useGameStore((s) => s.devSetAllPropertiesLevel)
  const devSimulateDebt = useGameStore((s) => s.devSimulateDebt)
  const devSetTurnNumber = useGameStore((s) => s.devSetTurnNumber)
  const devSimulateWin = useGameStore((s) => s.devSimulateWin)
  const devSetDiceSkin = useGameStore((s) => s.devSetDiceSkin)
  const devGrantAirports = useGameStore((s) => s.devGrantAirports)
  const devTestAirportFlight = useGameStore((s) => s.devTestAirportFlight)
  const devSetupTestDuel = useGameStore((s) => s.devSetupTestDuel)
  const devTriggerJailHack = useGameStore((s) => s.devTriggerJailHack)
  const localPlayerId = useGameStore((s) => s.localPlayerId)

  const rentPhasePace = game.config?.rentPhasePace ?? 'medium'
  const boardRound = getBoardRoundFromPlayers(game.players)
  const rentPhase = game.rentPhase ?? getRentPhaseFromRound(boardRound, rentPhasePace)
  const rentPhaseMultLabel = formatRentMultiplier(getRentPhaseMultiplier(rentPhase))
  const nextPhaseAtTurn = getRentPhaseStartRound(rentPhase + 1, rentPhasePace)
  const turnsUntilNextPhase = Math.max(1, nextPhaseAtTurn - boardRound)

  const selectedBuildingTile = propertyTiles.find((t) => t.id === buildingTileId) ?? propertyTiles[0]
  const currentBuildingLevel = selectedBuildingTile ? (game.houses[selectedBuildingTile.id] ?? 0) : 0

  const currentPlayer = game.players[game.currentPlayerIndex]
  const diceTargetPlayer =
    (playMode === 'online' && localPlayerId
      ? game.players.find((p) => p.id === localPlayerId)
      : currentPlayer) ?? currentPlayer
  const activeDiceSkin = diceTargetPlayer?.diceSkin ?? DEFAULT_DICE_SKIN
  const activeDiceIdx = Math.max(
    0,
    DICE_SKINS.findIndex((s) => s.id === activeDiceSkin),
  )
  const resolvedFlightFromId = airportTiles.some((a) => a.id === flightFromId)
    ? flightFromId
    : (airportTiles[0]?.id ?? 0)
  const resolvedFlightToId = airportTiles.some((a) => a.id === flightToId)
    ? flightToId
    : (airportTiles[airportTiles.length - 1]?.id ?? 0)
  const canRollNow =
    !isAnimating &&
    game.phase === 'awaiting_roll' &&
    Boolean(currentPlayer && !currentPlayer.bankrupt)

  return (
    <div className="pointer-events-none fixed top-[6.25rem] right-2 z-30 flex flex-col items-end gap-2 short:top-[5.25rem] hud-short-right desk:top-16 desk:right-4">
      <GamePillButton
        tone="amber"
        active={open}
        title="Buka Panel Simulasi Dev"
        onClick={() => setOpen((v) => !v)}
      >
        <Bug className="h-3.5 w-3.5" />
        DEV
      </GamePillButton>

      <AnimatePresence>
        {open && currentPlayer && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.95 }}
            className="pointer-events-auto w-76"
          >
            <GamePanel className="max-h-[calc(100vh-5.5rem)] space-y-3 overflow-y-auto rounded-2xl border-amber-300/45 p-3.5 text-xs text-white">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <div>
                  <div className="font-display text-sm font-extrabold text-amber-300">
                    Panel Simulasi Dev
                  </div>
                  <div className="text-[10px] font-bold text-slate-300">
                    Aktif: <span style={{ color: currentPlayer.color }}>{currentPlayer.name}</span>{' '}
                    (#{currentPlayer.position})
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="cursor-pointer rounded-lg bg-white/10 p-1 hover:bg-white/20"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {playMode === 'local' && (
                <>
              {/* Quick Test: Duel & Coding Challenge */}
              <div className="space-y-1.5 rounded-xl border border-emerald-400/35 bg-emerald-950/30 p-2.5">
                <div className="flex items-center gap-1 font-extrabold text-emerald-300 uppercase">
                  <Swords className="h-3.5 w-3.5" />
                  Tes Cepat Duel &amp; Ngoding
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <GameButton
                    variant="gold"
                    size="sm"
                    disabled={isAnimating}
                    onClick={() => {
                      setOpen(false)
                      devSetupTestDuel()
                    }}
                  >
                    <Swords className="h-3.5 w-3.5" />
                    Tes Duel
                  </GameButton>
                  <GameButton
                    variant="green"
                    size="sm"
                    disabled={isAnimating}
                    onClick={() => {
                      setOpen(false)
                      devTriggerJailHack()
                    }}
                  >
                    <Terminal className="h-3.5 w-3.5" />
                    Hack Penjara
                  </GameButton>
                </div>
              </div>

              {/* 0. Turn & Rent Phase Simulator */}
              <div className="space-y-2 rounded-xl border border-amber-300/25 bg-slate-950/65 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 font-extrabold text-amber-300 uppercase">
                    <Repeat className="h-3.5 w-3.5" />
                    Simulasi Putaran START
                  </span>
                  <span className="rounded-md bg-amber-400/20 px-1.5 py-0.5 font-display text-[11px] font-extrabold text-amber-200">
                    #{boardRound} (Lap {currentPlayer.laps})
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-1">
                  {[
                    { label: '+1', next: boardRound + 1 },
                    { label: '+5', next: boardRound + 5 },
                    { label: '+10', next: boardRound + 10 },
                    { label: '#30', next: 30 },
                    { label: '#1', next: 1 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => devSetTurnNumber(preset.next)}
                      className="cursor-pointer rounded-lg border border-amber-300/25 bg-slate-800/90 py-1 text-[10px] font-extrabold text-amber-200 hover:bg-slate-700"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={turnInput}
                    onChange={(e) => setTurnInput(e.target.value)}
                    placeholder="Putaran"
                    className="w-20 rounded-lg border border-white/15 bg-slate-900 px-2 py-1 font-display text-xs font-bold text-white outline-none focus:border-amber-300"
                  />
                  <GameButton
                    variant="gold"
                    size="sm"
                    onClick={() => {
                      const parsed = Number.parseInt(turnInput, 10)
                      devSetTurnNumber(Number.isFinite(parsed) ? parsed : boardRound)
                    }}
                  >
                    Set Putaran
                  </GameButton>
                  <button
                    type="button"
                    title="Tambah +1 lap (melewati MULAI) ke semua pion aktif"
                    onClick={() => devSetTurnNumber(boardRound, true)}
                    className="flex-1 cursor-pointer rounded-lg border border-emerald-400/35 bg-emerald-500/20 px-2 py-1 text-[10px] font-extrabold text-emerald-200 hover:bg-emerald-500/30"
                  >
                    +1 Lap Semua
                  </button>
                </div>

                <div className="border-t border-white/10 pt-2">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 font-extrabold text-sky-200 uppercase">
                      <Flame className="h-3.5 w-3.5 text-amber-300" />
                      Fase Sewa (Doubling)
                    </span>
                    <span className="text-[10px] font-bold text-slate-300">
                      Fase {rentPhase} ({rentPhaseMultLabel}) • {turnsUntilNextPhase} ptr ke #{nextPhaseAtTurn}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1">
                    {[1, 2, 3, 4, 5].map((phaseNum) => {
                      const active = rentPhase === phaseNum
                      const phaseStartTurn = getRentPhaseStartRound(phaseNum, rentPhasePace)
                      return (
                        <button
                          key={phaseNum}
                          type="button"
                          onClick={() => devSetTurnNumber(phaseStartTurn)}
                          title={`Mulai Putaran #${phaseStartTurn}`}
                          className={`cursor-pointer rounded-lg border py-1 text-[10px] font-extrabold transition ${
                            active
                              ? 'border-amber-300 bg-amber-400 text-slate-950 shadow'
                              : 'border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          F{phaseNum} #{phaseStartTurn} ({formatRentMultiplier(getRentPhaseMultiplier(phaseNum))})
                        </button>
                      )
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => devSetTurnNumber(nextPhaseAtTurn - 1)}
                    className="mt-1.5 flex w-full cursor-pointer items-center justify-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/20 py-1 text-[10px] font-extrabold text-rose-200 hover:bg-rose-500/30"
                  >
                    <Flame className="h-3 w-3" />
                    Set Putaran #{nextPhaseAtTurn - 1} (1 Putaran lagi → F{rentPhase + 1})
                  </button>
                </div>
              </div>

              {/* 1. Manual Dice Control */}
              <div className="space-y-2 rounded-xl border border-white/10 bg-slate-950/55 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 font-extrabold text-sky-200 uppercase">
                    <Dices className="h-3.5 w-3.5 text-amber-300" />
                    Kontrol Dadu
                  </span>
                  <div className="flex gap-1">
                    {[
                      [1, 1],
                      [6, 6],
                      [3, 4],
                    ].map(([a, b]) => (
                      <button
                        key={`${a}-${b}`}
                        type="button"
                        onClick={() => {
                          setD1(a)
                          setD2(b)
                        }}
                        className="cursor-pointer rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-slate-700"
                      >
                        {a}+{b}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'Dadu 1', val: d1, set: setD1 },
                    { label: 'Dadu 2', val: d2, set: setD2 },
                  ].map((item) => (
                    <label key={item.label} className="space-y-1">
                      <span className="block text-[10px] font-bold text-slate-400">
                        {item.label}
                      </span>
                      <select
                        value={item.val}
                        onChange={(e) => item.set(Number(e.target.value))}
                        className="w-full cursor-pointer rounded-lg border border-white/15 bg-slate-900 px-2 py-1 font-display text-xs font-bold text-white outline-none"
                      >
                        {[1, 2, 3, 4, 5, 6].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>

                <GameButton
                  variant="gold"
                  size="sm"
                  className="w-full"
                  disabled={!canRollNow}
                  onClick={() =>
                    dispatchAction({
                      type: 'ROLL_DICE',
                      playerId: currentPlayer.id,
                      forcedDice: [d1, d2],
                    })
                  }
                >
                  Lempar ({d1} + {d2} = {d1 + d2})
                </GameButton>
              </div>

              {/* 2. Jump / Roll to Specific Tile */}
              <div className="space-y-2 rounded-xl border border-white/10 bg-slate-950/55 p-2.5">
                <span className="flex items-center gap-1 font-extrabold text-sky-200 uppercase">
                  <Navigation className="h-3.5 w-3.5 text-emerald-300" />
                  Menuju Petak Target
                </span>

                <select
                  value={targetTileId}
                  onChange={(e) => setTargetTileId(Number(e.target.value))}
                  className="w-full cursor-pointer rounded-lg border border-white/15 bg-slate-900 px-2 py-1.5 text-xs font-bold text-white outline-none"
                >
                  {boardTiles.map((t) => (
                    <option key={t.id} value={t.id}>
                      #{t.id} — {t.name}
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-2 gap-1.5">
                  <GameButton
                    variant="green"
                    size="sm"
                    disabled={!canRollNow}
                    onClick={() => void devRollToTile(targetTileId)}
                  >
                    Lempar ke Petak
                  </GameButton>
                  <GameButton
                    variant="slate"
                    size="sm"
                    disabled={isAnimating}
                    onClick={() => devTeleportToTile(currentPlayer.id, targetTileId)}
                  >
                    Teleport
                  </GameButton>
                </div>
              </div>

              {/* 2b. Airport Charter Flight Animation Tester */}
              {airportTiles.length >= 2 && (
                <div className="space-y-1.5 rounded-xl border border-sky-400/30 bg-sky-950/35 p-2.5">
                  <span className="flex items-center gap-1 font-extrabold text-sky-200 uppercase">
                    <Plane className="h-3.5 w-3.5 text-sky-300" />
                    Tes Animasi Pesawat Bandara
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={resolvedFlightFromId}
                      onChange={(e) => setFlightFromId(Number(e.target.value))}
                      className="w-full cursor-pointer rounded-lg border border-white/15 bg-slate-900 px-1.5 py-1 text-[11px] font-bold text-white outline-none"
                    >
                      {airportTiles.map((ap) => (
                        <option key={`from-${ap.id}`} value={ap.id}>
                          Asal: #{ap.id} {ap.shortName}
                        </option>
                      ))}
                    </select>
                    <select
                      value={resolvedFlightToId}
                      onChange={(e) => setFlightToId(Number(e.target.value))}
                      className="w-full cursor-pointer rounded-lg border border-white/15 bg-slate-900 px-1.5 py-1 text-[11px] font-bold text-white outline-none"
                    >
                      {airportTiles.map((ap) => (
                        <option key={`to-${ap.id}`} value={ap.id}>
                          Tujuan: #{ap.id} {ap.shortName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <GameButton
                      variant="blue"
                      size="sm"
                      disabled={isAnimating || resolvedFlightFromId === resolvedFlightToId}
                      onClick={() => void devTestAirportFlight(resolvedFlightFromId, resolvedFlightToId)}
                    >
                      Putar Animasi
                    </GameButton>
                    <GameButton
                      variant="slate"
                      size="sm"
                      disabled={isAnimating}
                      onClick={() => devGrantAirports(currentPlayer.id)}
                    >
                      Klaim Semua Bandara
                    </GameButton>
                  </div>
                </div>
              )}

              {/* 3. Quick Cash & Jail Toggles */}
              <div className="space-y-1.5 rounded-xl border border-white/10 bg-slate-950/55 p-2.5">
                <span className="flex items-center gap-1 font-extrabold text-sky-200 uppercase">
                  <Wallet className="h-3.5 w-3.5 text-amber-300" />
                  Uang & Penjara
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => devSetCash(currentPlayer.id, currentPlayer.cash + 500)}
                    className="cursor-pointer rounded-lg border border-emerald-400/35 bg-emerald-500/20 py-1 text-[11px] font-extrabold text-emerald-200 hover:bg-emerald-500/30"
                  >
                    +$500
                  </button>
                  <button
                    type="button"
                    onClick={() => devSetCash(currentPlayer.id, 30)}
                    className="cursor-pointer rounded-lg border border-rose-400/35 bg-rose-500/20 py-1 text-[11px] font-extrabold text-rose-200 hover:bg-rose-500/30"
                  >
                    Set $30
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      devTeleportToTile(currentPlayer.id, jailTileId, !currentPlayer.inJail)
                    }
                    className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-amber-400/35 bg-amber-500/20 py-1 text-[11px] font-extrabold text-amber-200 hover:bg-amber-500/30"
                  >
                    <Lock className="h-3 w-3" />
                    {currentPlayer.inJail ? 'Bebas' : 'Penjara'}
                  </button>
                </div>
              </div>

              {/* 4. Grant Complete Complex */}
              <div className="space-y-1.5 rounded-xl border border-white/10 bg-slate-950/55 p-2.5">
                <span className="flex items-center gap-1 font-extrabold text-sky-200 uppercase">
                  <Sparkles className="h-3.5 w-3.5 text-yellow-300" />
                  Klaim 1 Komplek (2x Sewa)
                </span>
                <div className="flex gap-1.5">
                  <select
                    value={targetGroup}
                    onChange={(e) => setTargetGroup(e.target.value as ColorGroup)}
                    className="min-w-0 flex-1 cursor-pointer rounded-lg border border-white/15 bg-slate-900 px-2 py-1 text-xs font-bold text-white outline-none"
                    style={{ borderLeft: `6px solid ${COLOR_GROUP_HEX[targetGroup]}` }}
                  >
                    {GROUP_LABELS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                  <GameButton
                    variant="blue"
                    size="sm"
                    onClick={() => devGrantColorGroup(currentPlayer.id, targetGroup)}
                  >
                    Klaim
                  </GameButton>
                </div>
              </div>

              {/* 5. Houses & Hotel Preview Simulator */}
              <div className="space-y-2 rounded-xl border border-white/10 bg-slate-950/55 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 font-extrabold text-sky-200 uppercase">
                    <Home className="h-3.5 w-3.5 text-emerald-300" />
                    Simulasi Rumah & Hotel
                  </span>
                  <label className="flex cursor-pointer items-center gap-1 text-[10px] font-bold text-slate-300">
                    <input
                      type="checkbox"
                      checked={applyToWholeGroup}
                      onChange={(e) => setApplyToWholeGroup(e.target.checked)}
                      className="h-3 w-3 accent-emerald-400"
                    />
                    1 Komplek
                  </label>
                </div>

                <select
                  value={buildingTileId}
                  onChange={(e) => setBuildingTileId(Number(e.target.value))}
                  className="w-full cursor-pointer rounded-lg border border-white/15 bg-slate-900 px-2 py-1 text-xs font-bold text-white outline-none"
                  style={{
                    borderLeft: selectedBuildingTile?.group
                      ? `6px solid ${COLOR_GROUP_HEX[selectedBuildingTile.group]}`
                      : undefined,
                  }}
                >
                  {propertyTiles.map((t) => (
                    <option key={t.id} value={t.id}>
                      #{t.id} — {t.name}
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-3 gap-1.5">
                  {HOUSE_LEVEL_OPTIONS.map((opt) => {
                    const active = currentBuildingLevel === opt.level
                    const isHotelBtn = opt.level === 5
                    return (
                      <button
                        key={opt.level}
                        type="button"
                        onClick={() => {
                          if (!selectedBuildingTile) return
                          if (applyToWholeGroup && selectedBuildingTile.group) {
                            devSetGroupLevel(
                              selectedBuildingTile.group,
                              opt.level,
                              currentPlayer.id,
                            )
                          } else {
                            devSetPropertyLevel(selectedBuildingTile.id, opt.level)
                          }
                        }}
                        className={`cursor-pointer rounded-lg border py-1 text-[11px] font-extrabold transition ${
                          active
                            ? isHotelBtn
                              ? 'border-amber-300 bg-rose-600 text-amber-100 shadow'
                              : 'border-emerald-300 bg-emerald-500 text-slate-950 shadow'
                            : isHotelBtn
                              ? 'border-rose-400/35 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                              : 'border-white/15 bg-slate-900/90 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>

                <div className="grid grid-cols-3 gap-1.5 border-t border-white/10 pt-2">
                  <GameButton
                    variant="gold"
                    size="sm"
                    className="col-span-2"
                    onClick={() => devSetAllPropertiesLevel(5)}
                  >
                    Hotel Semua Komplek (22)
                  </GameButton>
                  <GameButton
                    variant="slate"
                    size="sm"
                    onClick={() => devSetAllPropertiesLevel(0)}
                  >
                    Reset
                  </GameButton>
                </div>
              </div>

              {/* 6. Center Pot Simulator */}
              <div className="space-y-2 rounded-xl border border-white/10 bg-slate-950/55 p-2.5">
                <div className="flex items-center justify-between font-extrabold text-amber-200 uppercase">
                  <span className="flex items-center gap-1">
                    <Coins className="h-3.5 w-3.5 text-yellow-300" />
                    Simulasi Pot Tengah
                  </span>
                  <span className="text-emerald-300">${game.freeParkingPot.toLocaleString()}</span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  <GameButton
                    variant="green"
                    size="sm"
                    onClick={() => devSetPot(game.freeParkingPot + 50)}
                  >
                    +50
                  </GameButton>
                  <GameButton
                    variant="green"
                    size="sm"
                    onClick={() => devSetPot(game.freeParkingPot + 250)}
                  >
                    +250
                  </GameButton>
                  <GameButton
                    variant="gold"
                    size="sm"
                    onClick={() => devSetPot(game.freeParkingPot + 500)}
                  >
                    +500
                  </GameButton>
                  <GameButton variant="blue" size="sm" onClick={() => devSetPot(1500)}>
                    1.5k
                  </GameButton>
                  <GameButton variant="slate" size="sm" onClick={() => devSetPot(0)}>
                    $0
                  </GameButton>
                </div>
              </div>

              {/* 7. Debt / Near-Bankrupt Simulator */}
              <div className="space-y-2 rounded-xl border border-rose-400/35 bg-rose-950/35 p-2.5">
                <div className="flex items-center justify-between font-extrabold text-rose-200 uppercase">
                  <span className="flex items-center gap-1">
                    <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                    Simulasi Hutang / Bangkrut
                  </span>
                </div>
                <p className="text-[10px] leading-snug text-rose-100/80">
                  Buat kondisi kas kurang + punya aset agar bisa tes jual rumah, gadai, trade, atau bangkrut.
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <GameButton
                    variant="gold"
                    size="sm"
                    disabled={isAnimating}
                    onClick={() => {
                      devSimulateDebt('survivable')
                      setOpen(false)
                    }}
                  >
                    Bisa Jual Aset ($180)
                  </GameButton>
                  <GameButton
                    variant="red"
                    size="sm"
                    disabled={isAnimating}
                    onClick={() => {
                      devSimulateDebt('insolvent')
                      setOpen(false)
                    }}
                  >
                    Trade / Bangkrut ($320)
                  </GameButton>
                </div>
              </div>
                </>
              )}

              {/* 8. 11 Dice Skin Tester (Local & Online Dev) */}
              <div className="space-y-2 rounded-xl border border-sky-400/35 bg-slate-950/65 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 font-extrabold text-sky-200 uppercase">
                    <Dices className="h-3.5 w-3.5 text-amber-300" />
                    Test 11 Model Dadu
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        const prev = DICE_SKINS[(activeDiceIdx - 1 + DICE_SKINS.length) % DICE_SKINS.length]
                        devSetDiceSkin(prev.id, diceTargetPlayer?.id)
                      }}
                      className="cursor-pointer rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-slate-700"
                    >
                      ◀
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = DICE_SKINS[(activeDiceIdx + 1) % DICE_SKINS.length]
                        devSetDiceSkin(next.id, diceTargetPlayer?.id)
                      }}
                      className="cursor-pointer rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-slate-700"
                    >
                      ▶
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-slate-900/80 px-2 py-1">
                  <DiceMiniSwatch skinId={activeDiceSkin} className="h-6 w-6" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-extrabold text-white">
                      {getDiceSkinMeta(activeDiceSkin).name}
                    </div>
                    <div className="text-[9px] font-bold text-slate-400">
                      Pemilik: {diceTargetPlayer?.name ?? '-'} ({activeDiceIdx + 1}/{DICE_SKINS.length})
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1">
                  {DICE_SKINS.map((skin) => {
                    const isActive = skin.id === activeDiceSkin
                    return (
                      <button
                        key={skin.id}
                        type="button"
                        onClick={() => devSetDiceSkin(skin.id, diceTargetPlayer?.id)}
                        className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left transition ${
                          isActive
                            ? 'border-amber-300 bg-amber-500/20 text-amber-200'
                            : 'border-white/10 bg-slate-900/75 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        <DiceMiniSwatch skinId={skin.id} className="h-4 w-4 rounded-md" />
                        <span className="truncate text-[10px] font-bold">{skin.name}</span>
                      </button>
                    )
                  })}
                </div>

                <div className="grid grid-cols-3 gap-1.5 border-t border-white/10 pt-2">
                  <GameButton
                    variant="gold"
                    size="sm"
                    className="col-span-2"
                    onClick={() => devSetAllPropertiesLevel(5)}
                  >
                    Hotel Semua Komplek (22)
                  </GameButton>
                  <GameButton
                    variant="slate"
                    size="sm"
                    onClick={() => devSetAllPropertiesLevel(0)}
                  >
                    Reset
                  </GameButton>
                </div>
              </div>

              {/* 9. Instant Victory & Gacha Tester */}
              <div className="space-y-2 rounded-xl border border-amber-300/45 bg-amber-950/35 p-2.5">
                <div className="flex items-center justify-between font-extrabold text-amber-200 uppercase">
                  <span className="flex items-center gap-1">
                    <Trophy className="h-3.5 w-3.5 text-amber-300" />
                    Simulasi Menang &amp; Gacha
                  </span>
                </div>
                {playMode === 'online' ? (
                  <>
                    <p className="text-[10px] leading-snug text-amber-100/80">
                      Menangkan room online sekarang untuk menguji Victory Modal, Gacha Dadu, &amp;
                      Leaderboard.
                    </p>
                    <div className="grid grid-cols-1 gap-1.5">
                      <GameButton
                        variant="gold"
                        size="sm"
                        disabled={isAnimating || game.phase === 'game_over'}
                        onClick={() => {
                          devSimulateWin({ forceSoloGacha: true })
                          setOpen(false)
                        }}
                      >
                        <Gift className="h-3.5 w-3.5" />
                        Menang + Tes Gacha (1/2+ Tab)
                      </GameButton>
                      <GameButton
                        variant="blue"
                        size="sm"
                        disabled={isAnimating || game.phase === 'game_over'}
                        onClick={() => {
                          devSimulateWin({ forceSoloGacha: false })
                          setOpen(false)
                        }}
                      >
                        <Trophy className="h-3.5 w-3.5" />
                        Menang Sesuai Aturan (Wajib 2 Manusia)
                      </GameButton>
                    </div>
                  </>
                ) : (
                  <GameButton
                    variant="gold"
                    size="sm"
                    className="w-full"
                    disabled={isAnimating || game.phase === 'game_over'}
                    onClick={() => {
                      devSimulateWin()
                      setOpen(false)
                    }}
                  >
                    <Trophy className="h-3.5 w-3.5" />
                    Simulasi Menang (Victory Modal)
                  </GameButton>
                )}
              </div>
            </GamePanel>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
