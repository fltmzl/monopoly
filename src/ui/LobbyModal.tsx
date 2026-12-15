import { useEffect, useRef, useState } from 'react'
import {
  Bot,
  Check,
  Copy,
  Crown,
  Dices,
  DoorOpen,
  Download,
  Loader2,
  Play,
  QrCode,
  RefreshCw,
  Save,
  Smartphone,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  User,
  Users,
  Wifi,
  X,
} from 'lucide-react'
import {
  DEFAULT_GAME_CONFIG,
  normalizeGameConfig,
  pickUnusedColor,
  type GameConfig,
  type PlayerSetupConfig,
} from '../engine'
import {
  clearHandedOffRoomInfo,
  clearSavedReconnectInfo,
  fetchSavedSessionPayload,
  getHandedOffRoomInfo,
  getSavedReconnectInfo,
} from '../multiplayer/client'
import {
  DEFAULT_PLAYER_PRESETS,
  PLAYER_COLORS,
  TOKEN_OPTIONS,
  useGameStore,
} from '../store/gameStore'
import {
  GameBadge,
  GameButton,
  GameModal,
  GamePanel,
  GamePillButton,
  MatchConfigPanel,
  TokenIcon,
} from './components'

type LobbyTab = 'local' | 'online'

const PLAYER_COUNTS = [2, 3, 4, 5, 6, 7, 8] as const

function ColorPalettePicker({
  selectedColor,
  usedColors,
  onSelect,
}: {
  selectedColor: string
  usedColors: string[]
  onSelect: (color: string) => void
}) {
  const usedSet = new Set(usedColors.map((c) => c.toLowerCase()))
  return (
    <div className="mt-2 flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-slate-950/80 p-2">
      {PLAYER_COLORS.map((hex) => {
        const lower = hex.toLowerCase()
        const isCurrent = selectedColor.toLowerCase() === lower
        const isTaken = !isCurrent && usedSet.has(lower)
        return (
          <button
            key={hex}
            type="button"
            disabled={isTaken}
            title={isTaken ? 'Sudah dipakai pemain lain' : isCurrent ? 'Warna aktif' : 'Pilih warna ini'}
            onClick={() => onSelect(hex)}
            className={`relative flex h-6 w-6 items-center justify-center rounded-lg border-2 transition ${
              isCurrent
                ? 'scale-110 cursor-pointer border-white ring-2 ring-amber-300/70'
                : isTaken
                  ? 'cursor-not-allowed border-white/15 opacity-25'
                  : 'cursor-pointer border-white/40 hover:scale-110 hover:border-white'
            }`}
            style={{ backgroundColor: hex }}
          >
            {isCurrent && <Check className="h-3.5 w-3.5 text-white drop-shadow" />}
            {isTaken && <X className="h-3 w-3 text-white" />}
          </button>
        )
      })}
    </div>
  )
}

export function LobbyModal() {
  const screen = useGameStore((s) => s.screen)
  const startGame = useGameStore((s) => s.startGame)

  const onlineConnecting = useGameStore((s) => s.onlineConnecting)
  const onlineError = useGameStore((s) => s.onlineError)
  const onlineRoomId = useGameStore((s) => s.onlineRoomId)
  const onlineRoomStatus = useGameStore((s) => s.onlineRoomStatus)
  const onlineHostSessionId = useGameStore((s) => s.onlineHostSessionId)
  const onlineSessionId = useGameStore((s) => s.onlineSessionId)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const onlineSeats = useGameStore((s) => s.onlineSeats)
  const onlineMaxPlayers = useGameStore((s) => s.onlineMaxPlayers)
  const onlineGameConfig = useGameStore((s) => s.onlineGameConfig)
  const onlineIsResumedRoom = useGameStore((s) => s.onlineIsResumedRoom)
  const onlineSavedSeatBindings = useGameStore((s) => s.onlineSavedSeatBindings)
  const onlinePendingClaimants = useGameStore((s) => s.onlinePendingClaimants)
  const savedSessions = useGameStore((s) => s.savedSessions)
  const savedSessionsLoading = useGameStore((s) => s.savedSessionsLoading)
  const gameTurnNumber = useGameStore((s) => s.game.turnNumber)

  const createAndJoinOnlineRoom = useGameStore((s) => s.createAndJoinOnlineRoom)
  const joinOnlineRoomByCode = useGameStore((s) => s.joinOnlineRoomByCode)
  const attemptReconnectOnline = useGameStore((s) => s.attemptReconnectOnline)
  const leaveOnlineRoom = useGameStore((s) => s.leaveOnlineRoom)
  const updateOnlineProfile = useGameStore((s) => s.updateOnlineProfile)
  const toggleOnlineBotSeat = useGameStore((s) => s.toggleOnlineBotSeat)
  const setOnlineMaxPlayers = useGameStore((s) => s.setOnlineMaxPlayers)
  const setOnlineGameConfig = useGameStore((s) => s.setOnlineGameConfig)
  const startOnlineGame = useGameStore((s) => s.startOnlineGame)
  const clearOnlineError = useGameStore((s) => s.clearOnlineError)
  const refreshSavedSessions = useGameStore((s) => s.refreshSavedSessions)
  const importSavedSession = useGameStore((s) => s.importSavedSession)
  const deleteSavedSessionById = useGameStore((s) => s.deleteSavedSessionById)
  const createResumedOnlineRoom = useGameStore((s) => s.createResumedOnlineRoom)
  const claimSavedSeat = useGameStore((s) => s.claimSavedSeat)
  const releaseSavedSeat = useGameStore((s) => s.releaseSavedSeat)
  const resumeOnlineMatch = useGameStore((s) => s.resumeOnlineMatch)
  const openHandoffQrModal = useGameStore((s) => s.openHandoffQrModal)
  const reclaimHandedOffSession = useGameStore((s) => s.reclaimHandedOffSession)
  const dismissDeviceHandedOffNotice = useGameStore((s) => s.dismissDeviceHandedOffNotice)

  const uploadInputRef = useRef<HTMLInputElement | null>(null)
  const [downloadingSaveId, setDownloadingSaveId] = useState<string | null>(null)

  const [tab, setTab] = useState<LobbyTab>(() =>
    getSavedReconnectInfo() || getHandedOffRoomInfo() ? 'online' : 'local',
  )
  const [playerCount, setPlayerCount] = useState<number>(4)
  const [setups, setSetups] = useState<PlayerSetupConfig[]>(DEFAULT_PLAYER_PRESETS)
  const [openColorPicker, setOpenColorPicker] = useState<string | null>(null)
  const [localConfig, setLocalConfig] = useState<GameConfig>({ ...DEFAULT_GAME_CONFIG })
  const updateLocalConfig = (patch: Partial<GameConfig>) =>
    setLocalConfig((prev) => normalizeGameConfig({ ...prev, ...patch }))

  // Online pre-join state
  const [onlineName, setOnlineName] = useState('Kamu')
  const [onlineColor, setOnlineColor] = useState<string>(PLAYER_COLORS[0])
  const [onlineToken, setOnlineToken] = useState<PlayerSetupConfig['token']>('crown')
  const [onlineMaxChoice, setOnlineMaxChoice] = useState<number>(4)
  const [fillWithBots, setFillWithBots] = useState(true)
  const [joinCode, setJoinCode] = useState('')
  const [copiedCode, setCopiedCode] = useState(false)
  const [reconnectDismissed, setReconnectDismissed] = useState(false)
  const [handedOffDismissed, setHandedOffDismissed] = useState(false)

  const savedReconnect = reconnectDismissed ? null : getSavedReconnectInfo()
  const handedOffReturn = handedOffDismissed ? null : getHandedOffRoomInfo()

  const activeSetups = setups.slice(0, playerCount)
  const updateSeat = (index: number, patch: Partial<PlayerSetupConfig>) => {
    setSetups((prev) => prev.map((seat, idx) => (idx === index ? { ...seat, ...patch } : seat)))
  }
  const handleLocalPlayerCount = (count: number) => {
    setPlayerCount(count)
    setOpenColorPicker(null)
    setSetups((prev) => {
      const taken: string[] = []
      return prev.map((seat, idx) => {
        if (idx >= count) return seat
        const unique = pickUnusedColor(taken, seat.color)
        taken.push(unique)
        return unique === seat.color ? seat : { ...seat, color: unique }
      })
    })
  }

  const inWaitingRoom = onlineRoomId !== null
  const isPlayingReclaim = onlineRoomStatus === 'playing' && !localPlayerId
  const showSavedSeatMode = onlineIsResumedRoom || isPlayingReclaim
  const isHost = Boolean(onlineSessionId && onlineHostSessionId === onlineSessionId)
  const visibleSeats = onlineSeats.slice(0, onlineMaxPlayers)
  const filledSeatCount = visibleSeats.filter((s) => s.filled).length

  useEffect(() => {
    if (onlineConnecting || onlineError) {
      setTab('online')
    }
  }, [onlineConnecting, onlineError])

  useEffect(() => {
    if (screen === 'lobby' && tab === 'online' && !onlineRoomId) {
      void refreshSavedSessions()
    }
  }, [screen, tab, onlineRoomId, refreshSavedSessions])

  const handleDownloadSave = async (saveId: string) => {
    setDownloadingSaveId(saveId)
    try {
      const payload = await fetchSavedSessionPayload(saveId)
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `polyville-${saveId}.json`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch {
      // ignore; user sees empty if unreachable
    } finally {
      setDownloadingSaveId(null)
    }
  }

  const handleUploadSaveFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const json = JSON.parse(text) as unknown
      await importSavedSession(json)
    } catch {
      // handled cleanly by store onlineError if invalid JSON
    }
  }

  useEffect(() => {
    if (!onlineRoomId || !localPlayerId) return
    const mySeat = onlineSeats.find((s) => s.playerId === localPlayerId)
    if (mySeat) {
      setOnlineName(mySeat.name)
      setOnlineColor(mySeat.color)
      setOnlineToken(mySeat.token)
    }
  }, [onlineRoomId, localPlayerId])

  const handleCopyRoomCode = () => {
    if (!onlineRoomId) return
    void navigator.clipboard?.writeText(onlineRoomId)
    setCopiedCode(true)
    setTimeout(() => setCopiedCode(false), 1600)
  }

  return (
    <GameModal open={screen === 'lobby'} maxWidthClass="max-w-lg" zIndexClass="z-50">
      <GamePanel className="max-h-[90dvh] overflow-y-auto p-3.5 sm:p-6">
        <div className="text-center">
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <GameBadge tone="amber" className="rounded-full px-3 py-1 tracking-widest uppercase">
              <Sparkles className="h-3.5 w-3.5" />
              Edisi Jelajah Asia 3D
            </GameBadge>
          </div>
          <h1 className="mt-2 bg-gradient-to-r from-yellow-300 via-orange-300 to-rose-400 bg-clip-text font-display text-3xl font-extrabold tracking-wide text-transparent drop-shadow-[0_3px_0_rgba(15,23,42,0.9)] sm:text-5xl">
            POLYVILLE 3D
          </h1>
          <p className="mt-1 text-xs font-bold text-sky-200/90">
            Jelajahi negara Asia, koleksi destinasi ikonik, dan kuasai papan!
          </p>
        </div>

        {/* Mode Switcher (hidden once inside an online room) */}
        {!inWaitingRoom && (
          <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-slate-950/65 p-1.5">
            <button
              type="button"
              onClick={() => {
                clearOnlineError()
                setTab('local')
              }}
              className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 font-display text-xs font-extrabold transition ${
                tab === 'local'
                  ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Users className="h-4 w-4" />
              Lokal / vs Bot
            </button>
            <button
              type="button"
              onClick={() => {
                clearOnlineError()
                setTab('online')
              }}
              className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 font-display text-xs font-extrabold transition ${
                tab === 'online'
                  ? 'bg-gradient-to-b from-emerald-400 to-teal-600 text-white shadow'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Wifi className="h-4 w-4" />
              Multiplayer Online
            </button>
          </div>
        )}

        {/* VIEW 1: LOCAL LOBBY */}
        {!inWaitingRoom && tab === 'local' && (
          <>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-slate-950/55 px-4 py-2.5">
              <span className="font-display text-sm font-bold text-white">Jumlah Pemain</span>
              <div className="flex flex-wrap gap-1">
                {PLAYER_COUNTS.map((count) => (
                  <GamePillButton
                    key={count}
                    tone="amber"
                    active={playerCount === count}
                    onClick={() => handleLocalPlayerCount(count)}
                    className="rounded-xl px-2.5 py-1 text-xs"
                  >
                    {count}P
                  </GamePillButton>
                ))}
              </div>
            </div>

            <div className="mt-3 max-h-60 space-y-2 overflow-y-auto pr-1">
              {activeSetups.map((seat, idx) => {
                const pickerId = `local-${idx}`
                const isPickerOpen = openColorPicker === pickerId
                const usedByOthers = activeSetups
                  .filter((_, i) => i !== idx)
                  .map((s) => s.color)

                return (
                  <div
                    key={seat.id}
                    className="rounded-2xl border border-white/15 bg-slate-900/75 px-3 py-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <button
                          type="button"
                          title="Pilih warna pion (wajib berbeda antar pemain)"
                          onClick={() =>
                            setOpenColorPicker((curr) => (curr === pickerId ? null : pickerId))
                          }
                          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-2 border-white/50 text-white shadow transition hover:scale-105"
                          style={{ backgroundColor: seat.color }}
                        >
                          <TokenIcon shape={seat.token} className="h-4 w-4" />
                        </button>

                        <input
                          type="text"
                          maxLength={20}
                          value={seat.name}
                          onChange={(e) => updateSeat(idx, { name: e.target.value })}
                          className="w-32 rounded-xl border border-white/15 bg-slate-950/75 px-2.5 py-1 font-display text-sm font-bold text-white outline-none focus:border-amber-400 sm:w-40"
                        />
                      </div>

                      <div className="flex items-center gap-1.5">
                        <select
                          value={seat.token}
                          onChange={(e) =>
                            updateSeat(idx, { token: e.target.value as PlayerSetupConfig['token'] })
                          }
                          className="cursor-pointer rounded-xl border border-white/15 bg-slate-800 px-2 py-1 text-xs font-bold text-slate-100 outline-none"
                        >
                          {TOKEN_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>

                        <GamePillButton
                          disabled={idx === 0}
                          tone={seat.isBot ? 'sky' : 'emerald'}
                          active={false}
                          onClick={() => updateSeat(idx, { isBot: !seat.isBot })}
                          className="rounded-xl px-2.5 py-1"
                        >
                          {seat.isBot ? <Bot className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}
                          {seat.isBot ? 'BOT' : 'MANUSIA'}
                        </GamePillButton>
                      </div>
                    </div>

                    {isPickerOpen && (
                      <ColorPalettePicker
                        selectedColor={seat.color}
                        usedColors={usedByOthers}
                        onSelect={(hex) => {
                          updateSeat(idx, { color: hex })
                          setOpenColorPicker(null)
                        }}
                      />
                    )}
                  </div>
                )
              })}
            </div>

            <div className="mt-3">
              <MatchConfigPanel config={localConfig} onChange={updateLocalConfig} />
            </div>

            <div className="mt-4 flex justify-center">
              <GameButton
                variant="gold"
                size="lg"
                className="w-full"
                onClick={() =>
                  startGame(
                    activeSetups.map((s, i) => ({
                      ...s,
                      name: s.name.trim() || `Pemain ${i + 1}`,
                    })),
                    localConfig,
                  )
                }
              >
                <Play className="h-5 w-5 fill-current" />
                MAIN SEKARANG!
              </GameButton>
            </div>
          </>
        )}

        {/* VIEW 2: ONLINE CREATE / JOIN */}
        {!inWaitingRoom && tab === 'online' && (
          <div className="mt-4 space-y-3">
            {onlineConnecting && savedReconnect && (
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-400/50 bg-emerald-950/45 px-4 py-3 text-xs font-extrabold text-emerald-200">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-300" />
                <span>
                  Menyambung kembali ke Room{' '}
                  <span className="font-mono text-amber-300">{savedReconnect.roomId}</span>...
                </span>
              </div>
            )}

            {savedReconnect && !onlineConnecting && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-300/50 bg-amber-950/45 px-3.5 py-2.5 text-xs">
                <div>
                  <div className="font-display font-extrabold text-amber-300">
                    Sesi Room Terakhir Tersedia
                  </div>
                  <div className="font-semibold text-slate-200">
                    Room <span className="font-mono text-white">{savedReconnect.roomId}</span> (
                    {savedReconnect.playerName})
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <GameButton
                    variant="green"
                    size="sm"
                    disabled={onlineConnecting}
                    onClick={() => void attemptReconnectOnline(savedReconnect)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    SAMBUNG
                  </GameButton>
                  <button
                    type="button"
                    title="Abaikan sesi lama"
                    onClick={() => {
                      clearSavedReconnectInfo()
                      setReconnectDismissed(true)
                    }}
                    className="cursor-pointer rounded-lg bg-white/10 p-1 text-slate-300 hover:bg-white/20"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {!savedReconnect && handedOffReturn && !onlineConnecting && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-sky-400/50 bg-sky-950/45 px-3.5 py-2.5 text-xs">
                <div>
                  <div className="font-display font-extrabold text-sky-300">
                    Sesi Aktif di Perangkat Lain
                  </div>
                  <div className="font-semibold text-slate-200">
                    Room <span className="font-mono text-white">{handedOffReturn.roomId}</span> (
                    {handedOffReturn.playerName})
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <GameButton
                    variant="gold"
                    size="sm"
                    disabled={onlineConnecting}
                    onClick={() => void reclaimHandedOffSession(handedOffReturn.roomId)}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    LANJUT DI SINI
                  </GameButton>
                  <button
                    type="button"
                    title="Hapus pengingat pindah perangkat"
                    onClick={() => {
                      clearHandedOffRoomInfo()
                      dismissDeviceHandedOffNotice()
                      setHandedOffDismissed(true)
                    }}
                    className="cursor-pointer rounded-lg bg-white/10 p-1 text-slate-300 hover:bg-white/20"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {onlineError && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-rose-400/60 bg-rose-950/55 px-3.5 py-2 text-xs font-bold text-rose-200">
                <span>{onlineError}</span>
                <button
                  type="button"
                  onClick={clearOnlineError}
                  className="cursor-pointer rounded-lg bg-white/10 p-1 hover:bg-white/20"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Player Profile Bar */}
            <div className="rounded-2xl border border-white/15 bg-slate-900/75 p-3">
              <div className="mb-2 text-[11px] font-extrabold tracking-wider text-sky-300 uppercase">
                Profil Pion Kamu
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    title="Pilih warna pion"
                    onClick={() =>
                      setOpenColorPicker((curr) => (curr === 'online-pre' ? null : 'online-pre'))
                    }
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-2 border-white/50 text-white shadow transition hover:scale-105"
                    style={{ backgroundColor: onlineColor }}
                  >
                    <TokenIcon shape={onlineToken} className="h-4 w-4" />
                  </button>
                  <input
                    type="text"
                    maxLength={20}
                    value={onlineName}
                    onChange={(e) => setOnlineName(e.target.value)}
                    placeholder="Nama kamu..."
                    className="w-36 rounded-xl border border-white/15 bg-slate-950/80 px-2.5 py-1.5 font-display text-sm font-bold text-white outline-none focus:border-emerald-400 sm:w-44"
                  />
                </div>
                <select
                  value={onlineToken}
                  onChange={(e) => setOnlineToken(e.target.value as PlayerSetupConfig['token'])}
                  className="cursor-pointer rounded-xl border border-white/15 bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-slate-100 outline-none"
                >
                  {TOKEN_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              {openColorPicker === 'online-pre' && (
                <ColorPalettePicker
                  selectedColor={onlineColor}
                  usedColors={[]}
                  onSelect={(hex) => {
                    setOnlineColor(hex)
                    setOpenColorPicker(null)
                  }}
                />
              )}
            </div>

            {/* Create Room Card */}
            <div className="space-y-2.5 rounded-2xl border border-emerald-400/35 bg-slate-900/80 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-sm font-extrabold text-emerald-300">
                  Buat Room Baru
                </span>
                <div className="flex flex-wrap gap-1">
                  {PLAYER_COUNTS.map((count) => (
                    <GamePillButton
                      key={count}
                      tone="emerald"
                      active={onlineMaxChoice === count}
                      onClick={() => setOnlineMaxChoice(count)}
                      className="rounded-xl px-2 py-0.5 text-xs"
                    >
                      {count}P
                    </GamePillButton>
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-xs font-bold text-slate-200">
                <span className="flex items-center gap-1.5">
                  <Bot className="h-4 w-4 text-sky-300" />
                  Isi kursi kosong dengan Bot
                </span>
                <input
                  type="checkbox"
                  checked={fillWithBots}
                  onChange={(e) => setFillWithBots(e.target.checked)}
                  className="h-4 w-4 accent-emerald-400"
                />
              </label>

              <MatchConfigPanel config={localConfig} onChange={updateLocalConfig} />

              <GameButton
                variant="green"
                size="md"
                className="w-full"
                disabled={onlineConnecting}
                onClick={() =>
                  void createAndJoinOnlineRoom({
                    name: onlineName.trim() || 'Host',
                    color: onlineColor,
                    token: onlineToken,
                    maxPlayers: onlineMaxChoice,
                    fillWithBots,
                    config: localConfig,
                  })
                }
              >
                {onlineConnecting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Wifi className="h-4 w-4" />
                )}
                BUAT ROOM ONLINE
              </GameButton>
            </div>

            {/* Join Room via Code Card */}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!joinCode.trim() || onlineConnecting) return
                void joinOnlineRoomByCode(joinCode, {
                  name: onlineName.trim() || 'Pemain',
                  color: onlineColor,
                  token: onlineToken,
                })
              }}
              className="space-y-2.5 rounded-2xl border border-sky-400/35 bg-slate-900/80 p-3.5"
            >
              <div className="font-display text-sm font-extrabold text-sky-300">
                Gabung via Kode Room
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="KODE ROOM (CONTOH: AB3K9P)"
                  className="min-w-0 flex-1 rounded-xl border border-white/20 bg-slate-950/85 px-3 py-2 font-mono text-sm font-extrabold tracking-widest text-amber-300 uppercase placeholder:font-sans placeholder:text-[11px] placeholder:tracking-normal placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
                <GameButton
                  type="submit"
                  variant="blue"
                  size="md"
                  disabled={!joinCode.trim() || onlineConnecting}
                >
                  {onlineConnecting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    'GABUNG'
                  )}
                </GameButton>
              </div>
            </form>

            {/* Saved Sessions Card (Pause & Resume Tomorrow) */}
            <div className="space-y-2.5 rounded-2xl border border-amber-400/35 bg-slate-900/80 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 font-display text-sm font-extrabold text-amber-300">
                    <Save className="h-4 w-4" />
                    <span>Sesi Tersimpan (Lanjut Lain Hari)</span>
                  </div>
                  <div className="text-[10px] font-semibold text-slate-400">
                    Otomatis tersimpan tiap aksi, saat Host tekan Simpan &amp; Jeda, atau ketika semua pemain keluar.
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    ref={uploadInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => void handleUploadSaveFile(e)}
                    className="hidden"
                  />
                  <GamePillButton
                    tone="sky"
                    title="Upload file JSON backup sesi"
                    onClick={() => uploadInputRef.current?.click()}
                    className="rounded-xl px-2.5 py-1 text-[11px]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Upload JSON
                  </GamePillButton>
                  <GamePillButton
                    tone="slate"
                    title="Segarkan daftar sesi tersimpan"
                    onClick={() => void refreshSavedSessions()}
                    className="rounded-xl px-2 py-1 text-[11px]"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${savedSessionsLoading ? 'animate-spin' : ''}`} />
                  </GamePillButton>
                </div>
              </div>

              {savedSessionsLoading && savedSessions.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-4 text-xs font-bold text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Memuat sesi tersimpan...
                </div>
              ) : savedSessions.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-slate-950/50 px-3 py-2.5 text-center text-[11px] font-semibold text-slate-400">
                  Belum ada sesi online tersimpan di server.
                </div>
              ) : (
                <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                  {savedSessions.map((save) => (
                    <div
                      key={save.saveId}
                      className="rounded-xl border border-white/15 bg-slate-950/75 p-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-extrabold text-amber-300">
                              #{save.roomCodeOrigin}
                            </span>
                            <GameBadge tone="sky">Putaran #{save.turnNumber}</GameBadge>
                            {save.activeRoomId && !save.activePaused ? (
                              <GameBadge tone="emerald">
                                Sedang Aktif (#{save.activeRoomId})
                              </GameBadge>
                            ) : (
                              <GameBadge
                                tone={
                                  save.pauseReason === 'manual_host'
                                    ? 'emerald'
                                    : save.pauseReason === 'all_disconnected'
                                      ? 'amber'
                                      : 'dark'
                                }
                              >
                                {save.pauseReason === 'manual_host'
                                  ? 'Dijeda Host'
                                  : save.pauseReason === 'all_disconnected'
                                    ? 'Auto-Jeda'
                                    : 'Auto-Save'}
                              </GameBadge>
                            )}
                          </div>
                          <div className="mt-0.5 text-[10px] font-semibold text-slate-400">
                            Terakhir: {new Date(save.updatedAt).toLocaleString('id-ID')}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {save.activeRoomId && !save.activePaused ? (
                            <GameButton
                              variant="blue"
                              size="sm"
                              disabled={onlineConnecting}
                              onClick={() =>
                                void joinOnlineRoomByCode(save.activeRoomId!, {
                                  name: onlineName.trim() || 'Pemain',
                                  color: onlineColor,
                                  token: onlineToken,
                                })
                              }
                            >
                              <Wifi className="h-3.5 w-3.5" />
                              GABUNG ROOM
                            </GameButton>
                          ) : (
                            <GameButton
                              variant="gold"
                              size="sm"
                              disabled={onlineConnecting}
                              onClick={() =>
                                void createResumedOnlineRoom(save.saveId, {
                                  name: onlineName.trim() || 'Host',
                                  color: onlineColor,
                                  token: onlineToken,
                                })
                              }
                            >
                              <Play className="h-3.5 w-3.5 fill-current" />
                              LANJUTKAN
                            </GameButton>
                          )}
                          <button
                            type="button"
                            title="Download backup JSON"
                            disabled={downloadingSaveId === save.saveId}
                            onClick={() => void handleDownloadSave(save.saveId)}
                            className="cursor-pointer rounded-xl border border-white/15 bg-slate-800 p-2 text-sky-300 transition hover:bg-slate-700 disabled:opacity-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Hapus sesi tersimpan"
                            onClick={() => void deleteSavedSessionById(save.saveId)}
                            className="cursor-pointer rounded-xl border border-white/15 bg-slate-800 p-2 text-rose-300 transition hover:bg-rose-950"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {save.players.map((p) => (
                          <span
                            key={p.playerId}
                            className={`inline-flex items-center gap-1 rounded-lg border border-white/10 bg-slate-900 px-2 py-0.5 text-[10px] font-bold ${
                              p.bankrupt ? 'text-slate-500 line-through' : 'text-slate-200'
                            }`}
                          >
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: p.color }}
                            />
                            <span className="max-w-[110px] truncate">{p.name}</span>
                            <span className="shrink-0 text-amber-300">${p.cash}</span>
                            <span className="shrink-0 text-sky-300">🏠{p.propertyCount}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* VIEW 3: ONLINE WAITING ROOM */}
        {inWaitingRoom && (
          <div className="mt-4 space-y-3">
            {/* Room Code Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-emerald-400/50 bg-emerald-950/35 px-4 py-3">
              <div>
                <div className="text-[10px] font-extrabold tracking-widest text-emerald-300 uppercase">
                  Kode Room Online
                </div>
                <div className="font-mono text-2xl font-black tracking-[0.2em] text-amber-300">
                  {onlineRoomId}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {Boolean(localPlayerId) && (
                  <GamePillButton
                    tone="sky"
                    onClick={openHandoffQrModal}
                    title="Scan QR untuk pindah bermain ke HP"
                    className="rounded-xl px-2.5 py-1.5"
                  >
                    <QrCode className="h-4 w-4" />
                    <span className="hidden sm:inline">QR PINDAH HP</span>
                  </GamePillButton>
                )}
                <GamePillButton
                  tone="emerald"
                  onClick={handleCopyRoomCode}
                  title="Salin kode room"
                  className="rounded-xl px-3 py-1.5"
                >
                  {copiedCode ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copiedCode ? 'TERSALIN' : 'SALIN KODE'}
                </GamePillButton>
              </div>
            </div>

            {onlineError && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-rose-400/60 bg-rose-950/55 px-3.5 py-2 text-xs font-bold text-rose-200">
                <span>{onlineError}</span>
                <button
                  type="button"
                  onClick={clearOnlineError}
                  className="cursor-pointer rounded-lg bg-white/10 p-1 hover:bg-white/20"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Host Seat Count Control OR Resumed / Mid-game Reclaim Info Banner */}
            {showSavedSeatMode ? (
              <div className="space-y-2 rounded-2xl border border-amber-400/40 bg-amber-950/25 px-4 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-xs font-extrabold text-amber-300">
                    {isPlayingReclaim
                      ? `AMBIL KURSI TERPUTUS • Putaran #${gameTurnNumber}`
                      : `LANJUTAN SESI • Putaran #${gameTurnNumber}`}
                  </span>
                  <span className="text-[11px] font-bold text-slate-300">
                    {visibleSeats.filter((s) => s.connected).length}/{onlineMaxPlayers} Terhubung
                  </span>
                </div>
                {!localPlayerId && (
                  <p className="text-[11px] font-bold text-amber-200">
                    {isPlayingReclaim
                      ? 'Match sedang berjalan! Klik Ambil Kursi pada karaktermu yang terputus / digantikan Bot sementara.'
                      : 'Browser/perangkat kamu belum terikat otomatis. Klik Ambil Kursi pada karaktermu di bawah!'}
                  </p>
                )}
                {onlinePendingClaimants.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-sky-200">
                    <span>Belum pilih kursi:</span>
                    {onlinePendingClaimants.map((c) => (
                      <GameBadge key={c.sessionId} tone="sky" className="max-w-[140px]">
                        <span className="truncate">{c.name}</span>
                      </GameBadge>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-slate-950/55 px-4 py-2">
                <span className="font-display text-xs font-bold text-white">
                  Maksimal Pemain ({filledSeatCount}/{onlineMaxPlayers} Terisi)
                </span>
                {isHost ? (
                  <div className="flex flex-wrap gap-1">
                    {PLAYER_COUNTS.map((count) => (
                      <GamePillButton
                        key={count}
                        tone="amber"
                        active={onlineMaxPlayers === count}
                        onClick={() => setOnlineMaxPlayers(count)}
                        className="rounded-xl px-2 py-0.5 text-xs"
                      >
                        {count}P
                      </GamePillButton>
                    ))}
                  </div>
                ) : (
                  <GameBadge tone="sky">{onlineMaxPlayers}P</GameBadge>
                )}
              </div>
            )}

            {/* Live Room Seats */}
            <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
              {visibleSeats.map((seat) => {
                const isMe = seat.playerId === localPlayerId
                const isSeatHost = Boolean(seat.sessionId && seat.sessionId === onlineHostSessionId)
                const savedInfo = onlineSavedSeatBindings.find((b) => b.playerId === seat.playerId)
                const usedByOthers = visibleSeats
                  .filter((s) => s.filled && s.playerId !== seat.playerId)
                  .map((s) => s.color)
                const isMyPickerOpen = !showSavedSeatMode && isMe && openColorPicker === 'online-seat'
                const canClaimThisSeat = isPlayingReclaim
                  ? !seat.connected && !(savedInfo?.wasBot ?? seat.isBot)
                  : !seat.sessionId

                return (
                  <div
                    key={seat.playerId}
                    className={`rounded-2xl border px-3 py-2 ${
                      isMe
                        ? 'border-emerald-400/55 bg-emerald-950/25'
                        : 'border-white/15 bg-slate-900/75'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <button
                          type="button"
                          disabled={!isMe || showSavedSeatMode}
                          title={
                            isMe && !showSavedSeatMode
                              ? 'Pilih warna pion kamu'
                              : seat.name
                          }
                          onClick={() => {
                            if (!isMe || showSavedSeatMode) return
                            setOpenColorPicker((curr) =>
                              curr === 'online-seat' ? null : 'online-seat',
                            )
                          }}
                          className={`flex h-9 w-9 items-center justify-center rounded-xl border-2 border-white/50 text-white shadow ${
                            isMe && !showSavedSeatMode
                              ? 'cursor-pointer transition hover:scale-105'
                              : 'opacity-90'
                          }`}
                          style={{ backgroundColor: seat.color }}
                        >
                          <TokenIcon shape={seat.token} className="h-4 w-4" />
                        </button>

                      {isMe && !showSavedSeatMode ? (
                        <input
                          type="text"
                          maxLength={20}
                          value={onlineName}
                          onChange={(e) => {
                            setOnlineName(e.target.value)
                          }}
                          onBlur={() => {
                            if (onlineName.trim()) {
                              updateOnlineProfile({ name: onlineName.trim() })
                            }
                          }}
                          className="w-32 rounded-xl border border-emerald-400/40 bg-slate-950/80 px-2.5 py-1 font-display text-sm font-bold text-white outline-none focus:border-emerald-300 sm:w-40"
                        />
                      ) : (
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
                            <span className="max-w-[160px] truncate">
                              {showSavedSeatMode
                                ? seat.name
                                : seat.filled
                                  ? seat.name
                                  : `Kursi ${seat.seatIndex + 1} Kosong`}
                            </span>
                            {isSeatHost && (
                              <Crown className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-label="Host" />
                            )}
                            {showSavedSeatMode && savedInfo && (
                              <span className="shrink-0 text-[11px] font-extrabold text-amber-300">
                                • ${savedInfo.cash.toLocaleString()} • 🏠{savedInfo.propertyCount}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-bold text-slate-400">
                            {showSavedSeatMode
                              ? isPlayingReclaim
                                ? seat.connected
                                  ? 'Aktif Online'
                                  : savedInfo?.wasBot
                                    ? 'Bot AI Permanen'
                                    : 'Terputus / Digantikan Bot sementara'
                                : seat.sessionId
                                  ? seat.connected
                                    ? 'Terkunci & siap lanjut'
                                    : 'Terputus (menunggu reconnect...)'
                                  : savedInfo?.wasBot
                                    ? 'Bot AI sesi sebelumnya (bisa diambil alih)'
                                    : 'Belum masuk (akan dijalankan Bot sementara jika lanjut)'
                              : seat.isBot
                                ? 'Bot AI Server'
                                : seat.filled
                                  ? seat.connected
                                    ? 'Pemain Online'
                                    : 'Terputus (menunggu reconnect...)'
                                  : 'Menunggu teman bergabung...'}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {showSavedSeatMode ? (
                        <>
                          {isMe && (
                            <GameBadge tone="emerald">
                              {isSeatHost ? 'HOST • KAMU' : 'KAMU'}
                            </GameBadge>
                          )}
                          {canClaimThisSeat && (
                            <GamePillButton
                              tone="amber"
                              onClick={() => claimSavedSeat(seat.playerId)}
                              className="rounded-xl px-2.5 py-1 text-[11px]"
                            >
                              <User className="h-3.5 w-3.5" />
                              Ambil Kursi
                            </GamePillButton>
                          )}
                          {!isPlayingReclaim && seat.sessionId && isHost && !isMe && (
                            <GamePillButton
                              tone="rose"
                              onClick={() => releaseSavedSeat(seat.playerId)}
                              title="Lepas pemain dari kursi ini jika salah pilih"
                              className="rounded-xl px-2 py-1 text-[10px]"
                            >
                              Lepas Kursi
                            </GamePillButton>
                          )}
                        </>
                      ) : (
                        <>
                          {isMe && (
                            <>
                              <select
                                value={seat.token}
                                onChange={(e) => {
                                  const tok = e.target.value as PlayerSetupConfig['token']
                                  setOnlineToken(tok)
                                  updateOnlineProfile({ token: tok })
                                }}
                                className="cursor-pointer rounded-xl border border-white/15 bg-slate-800 px-2 py-1 text-xs font-bold text-slate-100 outline-none"
                              >
                                {TOKEN_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                              <GameBadge tone="emerald">
                                {isSeatHost ? 'HOST • KAMU' : 'KAMU'}
                              </GameBadge>
                            </>
                          )}

                          {!isMe && seat.isBot && (
                            <>
                              <GameBadge tone="sky">
                                <Bot className="h-3 w-3" />
                                BOT
                              </GameBadge>
                              {isHost && seat.seatIndex > 0 && (
                                <GamePillButton
                                  tone="rose"
                                  onClick={() => toggleOnlineBotSeat(seat.seatIndex)}
                                  className="rounded-xl px-2 py-1 text-[10px]"
                                >
                                  Kosongkan
                                </GamePillButton>
                              )}
                            </>
                          )}

                          {!isMe && !seat.isBot && !seat.filled && isHost && seat.seatIndex > 0 && (
                            <GamePillButton
                              tone="sky"
                              onClick={() => toggleOnlineBotSeat(seat.seatIndex)}
                              className="rounded-xl px-2.5 py-1 text-[11px]"
                            >
                              <Bot className="h-3.5 w-3.5" />+ Bot
                            </GamePillButton>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {isMyPickerOpen && (
                    <ColorPalettePicker
                      selectedColor={seat.color}
                      usedColors={usedByOthers}
                      onSelect={(hex) => {
                        setOnlineColor(hex)
                        updateOnlineProfile({ color: hex })
                        setOpenColorPicker(null)
                      }}
                    />
                  )}
                </div>
              )
            })}
            </div>

            {/* Match Rules Config (editable by Host in new room, readOnly in resumed/playing room) */}
            <MatchConfigPanel
              config={onlineGameConfig}
              readOnly={!isHost || showSavedSeatMode}
              onChange={(patch) => setOnlineGameConfig(patch)}
            />

            {/* Bottom Controls */}
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <GameButton
                variant="slate"
                size="md"
                onClick={() => void leaveOnlineRoom()}
                className="sm:w-1/3"
              >
                <DoorOpen className="h-4 w-4" />
                KELUAR
              </GameButton>

              {isPlayingReclaim ? (
                <div className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-amber-400/35 bg-slate-900/80 px-4 py-2.5 text-xs font-extrabold text-amber-200">
                  Pilih salah satu kursi terputus di atas untuk masuk ke match!
                </div>
              ) : isHost ? (
                <GameButton
                  variant="gold"
                  size="md"
                  disabled={
                    onlineIsResumedRoom
                      ? visibleSeats.every((s) => s.sessionId === null)
                      : filledSeatCount < 2
                  }
                  onClick={() => {
                    if (onlineIsResumedRoom) {
                      resumeOnlineMatch()
                    } else {
                      if (onlineName.trim()) {
                        updateOnlineProfile({ name: onlineName.trim() })
                      }
                      startOnlineGame()
                    }
                  }}
                  className="flex-1"
                >
                  <Play className="h-4 w-4 fill-current" />
                  {onlineIsResumedRoom ? 'LANJUTKAN GAME!' : 'MULAI PERTANDINGAN!'}
                </GameButton>
              ) : (
                <div className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-sky-400/35 bg-slate-900/80 px-4 py-2.5 text-xs font-extrabold text-sky-200">
                  <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                  {onlineIsResumedRoom
                    ? 'Menunggu Host melanjutkan permainan...'
                    : 'Menunggu Host memulai permainan...'}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="mt-3 flex items-center justify-center gap-4 text-[11px] font-bold text-slate-300/75">
          <span className="flex items-center gap-1">
            <Dices className="h-3.5 w-3.5 text-amber-300" />
            Kembar = Bonus Lempar
          </span>
          <span>•</span>
          <span>Klik petak 3D untuk info</span>
        </div>
      </GamePanel>
    </GameModal>
  )
}

export function VictoryModal() {
  const game = useGameStore((s) => s.game)
  const playMode = useGameStore((s) => s.playMode)
  const startGame = useGameStore((s) => s.startGame)
  const returnToLobby = useGameStore((s) => s.returnToLobby)
  const leaveOnlineRoom = useGameStore((s) => s.leaveOnlineRoom)

  const open = game.phase === 'game_over' && Boolean(game.winnerId)
  const winner = game.players.find((p) => p.id === game.winnerId)
  const sorted = [...game.players].sort((a, b) => {
    if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1
    return b.cash - a.cash
  })

  return (
    <GameModal open={open} maxWidthClass="max-w-sm" zIndexClass="z-50">
      <GamePanel glow="gold" className="p-6 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-amber-200 bg-gradient-to-b from-yellow-300 to-amber-500 text-slate-950 shadow-lg">
          <Trophy className="h-9 w-9" />
        </div>

        <h2 className="mt-3 font-display text-2xl font-extrabold text-amber-300 game-text-stroke">
          {winner?.name} MENANG!
        </h2>
        <p className="mt-1 text-xs font-bold text-sky-200">
          Taipan Tak Terkalahkan di PolyVille!
        </p>

        <div className="mt-4 space-y-1.5 text-left">
          {sorted.map((p, i) => (
            <div
              key={p.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/80 px-3 py-2 text-xs font-bold"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className="shrink-0 text-amber-300">#{i + 1}</span>
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
                <span className={`truncate ${p.bankrupt ? 'text-slate-400 line-through' : 'text-white'}`}>
                  {p.name}
                </span>
              </div>
              <span className={`shrink-0 ${p.bankrupt ? 'text-rose-400' : 'text-emerald-300'}`}>
                {p.bankrupt ? 'BANGKRUT' : `$${p.cash.toLocaleString()}`}
              </span>
            </div>
          ))}
        </div>

        {playMode === 'online' ? (
          <div className="mt-5">
            <GameButton
              variant="gold"
              size="md"
              className="w-full"
              onClick={() => void leaveOnlineRoom()}
            >
              KEMBALI KE LOBI
            </GameButton>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <GameButton variant="slate" size="md" onClick={returnToLobby}>
              LOBI
            </GameButton>
            <GameButton
              variant="gold"
              size="md"
              onClick={() =>
                startGame(
                  game.players.map((p) => ({
                    id: p.id,
                    name: p.name,
                    isBot: p.isBot,
                    color: p.color,
                    token: p.token,
                  })),
                  game.config,
                )
              }
            >
              MAIN LAGI
            </GameButton>
          </div>
        )}
      </GamePanel>
    </GameModal>
  )
}
