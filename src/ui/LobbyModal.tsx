import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Crown,
  Dices,
  DoorOpen,
  Download,
  Eye,
  Gift,
  Home,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Palette,
  Play,
  QrCode,
  Radio,
  RefreshCw,
  Save,
  Settings,
  Shirt,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Upload,
  User,
  Users,
  Wifi,
  X,
} from 'lucide-react'
import {
  DEFAULT_DICE_SKIN,
  DEFAULT_GAME_CONFIG,
  DEFAULT_TEAM_COLORS,
  DICE_SKINS,
  GACHA_DICE_SKINS,
  RENT_PHASE_PACE_LABELS,
  TEAM_IDS,
  TEAM_LABELS,
  computeMatchTitles,
  getDiceSkinMeta,
  getPlayerTitleMeta,
  getPresetEconomyDefaults,
  normalizeGameConfig,
  normalizeTeamId,
  pickUnusedColor,
  type DiceSkinId,
  type GameConfig,
  type PlayerSetupConfig,
  type TeamId,
} from '../engine'
import {
  clearHandedOffRoomInfo,
  clearSavedReconnectInfo,
  fetchSavedSessionPayload,
  getHandedOffRoomInfo,
  getSavedReconnectInfo,
} from '../multiplayer/client'
import { LobbyStage3D, type LobbyStageSeat } from '../scene/LobbyStage3D'
import {
  DEFAULT_PLAYER_PRESETS,
  PLAYER_COLORS,
  TOKEN_OPTIONS,
  useGameStore,
} from '../store/gameStore'
import {
  AuthAccountCard,
  BoardPresetSelector,
  DICE_RARITY_META,
  DiceMiniSwatch,
  DicePreview3D,
  GameBadge,
  GameButton,
  GameModal,
  GamePanel,
  GamePillButton,
  MatchConfigPanel,
  TokenIcon,
} from './components'
import { useFullscreenControl } from './useFullscreenControl'

type LobbyTab = 'local' | 'online'
type LobbySection = 'lobby' | 'kostum' | 'aturan' | 'sesi'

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
    <div className="mt-2 flex flex-wrap gap-1.5 rounded-2xl border border-white/15 bg-slate-950/80 p-2.5">
      {PLAYER_COLORS.map((hex) => {
        const lower = hex.toLowerCase()
        const isCurrent = selectedColor.toLowerCase() === lower
        const isTaken = !isCurrent && usedSet.has(lower)
        return (
          <button
            key={hex}
            type="button"
            disabled={isTaken}
            title={
              isTaken
                ? 'Sudah dipakai pemain lain'
                : isCurrent
                  ? 'Warna aktif'
                  : 'Pilih warna ini'
            }
            onClick={() => onSelect(hex)}
            className={`relative flex h-7 w-7 items-center justify-center rounded-full border-2 transition ${
              isCurrent
                ? 'scale-110 cursor-pointer border-white ring-2 ring-amber-300'
                : isTaken
                  ? 'cursor-not-allowed border-white/15 opacity-25'
                  : 'cursor-pointer border-white/50 hover:scale-110 hover:border-white'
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
  const onlineTeamColors = useGameStore((s) => s.onlineTeamColors)
  const onlineIsResumedRoom = useGameStore((s) => s.onlineIsResumedRoom)
  const onlineSavedSeatBindings = useGameStore((s) => s.onlineSavedSeatBindings)
  const onlinePendingClaimants = useGameStore((s) => s.onlinePendingClaimants)
  const savedSessions = useGameStore((s) => s.savedSessions)
  const savedSessionsLoading = useGameStore((s) => s.savedSessionsLoading)
  const liveRooms = useGameStore((s) => s.liveRooms)
  const liveRoomsLoading = useGameStore((s) => s.liveRoomsLoading)
  const gameTurnNumber = useGameStore((s) => s.game.turnNumber)

  const createAndJoinOnlineRoom = useGameStore((s) => s.createAndJoinOnlineRoom)
  const joinOnlineRoomByCode = useGameStore((s) => s.joinOnlineRoomByCode)
  const spectateOnlineRoomByCode = useGameStore((s) => s.spectateOnlineRoomByCode)
  const refreshLiveRooms = useGameStore((s) => s.refreshLiveRooms)
  const attemptReconnectOnline = useGameStore((s) => s.attemptReconnectOnline)
  const leaveOnlineRoom = useGameStore((s) => s.leaveOnlineRoom)
  const updateOnlineProfile = useGameStore((s) => s.updateOnlineProfile)
  const toggleOnlineBotSeat = useGameStore((s) => s.toggleOnlineBotSeat)
  const kickOnlinePlayer = useGameStore((s) => s.kickOnlinePlayer)
  const setOnlineSeatTeam = useGameStore((s) => s.setOnlineSeatTeam)
  const setOnlineTeamColor = useGameStore((s) => s.setOnlineTeamColor)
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
  const accountProfile = useGameStore((s) => s.accountProfile)
  const setDiceCollectionOpen = useGameStore((s) => s.setDiceCollectionOpen)
  const setLeaderboardOpen = useGameStore((s) => s.setLeaderboardOpen)
  const setManualBookOpen = useGameStore((s) => s.setManualBookOpen)
  const setSettingsModalOpen = useGameStore((s) => s.setSettingsModalOpen)
  const setFriendsOpen = useGameStore((s) => s.setFriendsOpen)
  const friendsOnlineCount = useGameStore((s) => s.friendsList.filter((f) => f.online).length)
  const friendsBadgeCount = useGameStore(
    (s) => s.incomingFriendRequests.length + s.incomingRoomInvites.length,
  )
  const equipAccountDiceSkin = useGameStore((s) => s.equipAccountDiceSkin)

  const uploadInputRef = useRef<HTMLInputElement | null>(null)
  const [downloadingSaveId, setDownloadingSaveId] = useState<string | null>(null)

  const [tab, setTab] = useState<LobbyTab>(() =>
    getSavedReconnectInfo() || getHandedOffRoomInfo() ? 'online' : 'local',
  )
  const {
    supported: fsSupported,
    isFullscreen,
    isMobileLandscape,
    enterFullscreen,
    toggleFullscreen,
  } = useFullscreenControl()
  const [section, setSection] = useState<LobbySection>('lobby')
  const [mobilePanelOpen, setMobilePanelOpen] = useState(true)
  const [showAuthPopover, setShowAuthPopover] = useState(false)
  const [playerCount, setPlayerCount] = useState<number>(4)
  const [setups, setSetups] = useState<PlayerSetupConfig[]>(() =>
    DEFAULT_PLAYER_PRESETS.map((s, idx) => ({ ...s, teamId: TEAM_IDS[idx % 2] })),
  )
  const [localTeamColors, setLocalTeamColors] = useState<Record<TeamId, string>>({
    ...DEFAULT_TEAM_COLORS,
  })
  const [selectedSeatIdx, setSelectedSeatIdx] = useState<number>(0)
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

  const activeSetups = useMemo(() => {
    const sliced = setups.slice(0, playerCount)
    if (!localConfig.teamMode) return sliced
    return sliced.map((s, idx) => {
      const tid = normalizeTeamId(s.teamId, idx)
      return {
        ...s,
        teamId: tid,
        color: localTeamColors[tid] ?? s.color,
      }
    })
  }, [setups, playerCount, localConfig.teamMode, localTeamColors])

  const localTeamValid = useMemo(() => {
    if (!localConfig.teamMode) return true
    return new Set(activeSetups.map((s, idx) => normalizeTeamId(s.teamId, idx))).size >= 2
  }, [localConfig.teamMode, activeSetups])

  const updateSeat = (index: number, patch: Partial<PlayerSetupConfig>) => {
    setSetups((prev) => prev.map((seat, idx) => (idx === index ? { ...seat, ...patch } : seat)))
  }
  const handleLocalPlayerCount = (count: number) => {
    setPlayerCount(count)
    setSelectedSeatIdx((curr) => Math.min(curr, count - 1))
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
  const onlineTeamValid = useMemo(() => {
    if (!onlineGameConfig.teamMode) return true
    return (
      new Set(
        visibleSeats
          .filter((s) => s.filled)
          .map((s) => normalizeTeamId(s.teamId, s.seatIndex)),
      ).size >= 2
    )
  }, [onlineGameConfig.teamMode, visibleSeats])

  useEffect(() => {
    if (onlineConnecting || onlineError) {
      setTab('online')
      setSection('lobby')
    }
  }, [onlineConnecting, onlineError])

  useEffect(() => {
    if (screen === 'lobby' && (tab === 'online' || section === 'sesi') && !onlineRoomId) {
      void refreshSavedSessions()
    }
  }, [screen, tab, section, onlineRoomId, accountProfile?.username, refreshSavedSessions])

  useEffect(() => {
    if (screen !== 'lobby' || onlineRoomId) return
    void refreshLiveRooms()
    if (section !== 'sesi') return
    const timer = window.setInterval(() => {
      void refreshLiveRooms()
    }, 15_000)
    return () => window.clearInterval(timer)
  }, [screen, section, onlineRoomId, refreshLiveRooms])

  useEffect(() => {
    if (!onlineRoomId || !localPlayerId) return
    const mySeat = onlineSeats.find((s) => s.playerId === localPlayerId)
    if (mySeat) {
      setOnlineName(mySeat.name)
      setOnlineColor(mySeat.color)
      setOnlineToken(mySeat.token)
    }
  }, [onlineRoomId, localPlayerId])

  // Sync selected seat index cleanly when entering waiting room or resizing room
  useEffect(() => {
    if (inWaitingRoom) {
      const mySeatIdx = visibleSeats.findIndex((s) => s.playerId === localPlayerId)
      if (mySeatIdx >= 0) {
        setSelectedSeatIdx(mySeatIdx)
      } else if (selectedSeatIdx >= visibleSeats.length) {
        setSelectedSeatIdx(0)
      }
    } else if (tab === 'online') {
      setSelectedSeatIdx(0)
    }
  }, [inWaitingRoom, localPlayerId, tab, visibleSeats.length])

  const activeOnlineName = accountProfile?.username ?? onlineName
  const activeOnlineDiceSkin: DiceSkinId = accountProfile?.equippedDice ?? DEFAULT_DICE_SKIN
  const activeDiceMeta = getDiceSkinMeta(activeOnlineDiceSkin)

  const stageSeats = useMemo<LobbyStageSeat[]>(() => {
    if (inWaitingRoom) {
      return visibleSeats.map((seat) => {
        const isMe = seat.playerId === localPlayerId
        const isSeatHost = Boolean(seat.sessionId && seat.sessionId === onlineHostSessionId)
        const savedInfo = onlineSavedSeatBindings.find((b) => b.playerId === seat.playerId)
        const seatTeamId = onlineGameConfig.teamMode
          ? normalizeTeamId(seat.teamId, seat.seatIndex)
          : null
        const resolvedColor =
          seatTeamId && onlineTeamColors[seatTeamId] ? onlineTeamColors[seatTeamId] : seat.color
        return {
          key: seat.playerId,
          seatIndex: seat.seatIndex,
          name: seat.filled ? seat.name : `Kursi ${seat.seatIndex + 1}`,
          color: resolvedColor,
          teamId: seatTeamId,
          token: seat.token,
          diceSkin: isMe ? activeOnlineDiceSkin : seat.diceSkin,
          filled: seat.filled,
          isBot: seat.isBot,
          isHost: isSeatHost,
          isMe,
          connected: seat.connected,
          statusText: isSeatHost ? 'HOST SIAP!' : 'READY!',
          cashLabel:
            showSavedSeatMode && savedInfo ? `$${savedInfo.cash.toLocaleString()}` : undefined,
        }
      })
    }

    if (tab === 'online') {
      return [
        {
          key: 'online-prejoin-hero',
          seatIndex: 0,
          name: activeOnlineName.trim() || 'Kamu',
          color: onlineColor,
          token: onlineToken,
          diceSkin: activeOnlineDiceSkin,
          filled: true,
          isBot: false,
          isHost: true,
          isMe: true,
          connected: true,
          statusText: accountProfile ? 'SIAP ONLINE!' : 'PILIH PION',
        },
      ]
    }

    return activeSetups.map((seat, idx) => ({
      key: seat.id,
      seatIndex: idx,
      name: seat.name.trim() || `Pemain ${idx + 1}`,
      color: seat.color,
      teamId: localConfig.teamMode ? normalizeTeamId(seat.teamId, idx) : null,
      token: seat.token,
      diceSkin: idx === 0 ? activeOnlineDiceSkin : DEFAULT_DICE_SKIN,
      filled: true,
      isBot: seat.isBot,
      isHost: idx === 0,
      isMe: idx === 0,
      connected: true,
      statusText: idx === 0 ? 'HOST SIAP!' : 'READY!',
    }))
  }, [
    inWaitingRoom,
    visibleSeats,
    localPlayerId,
    onlineHostSessionId,
    onlineSavedSeatBindings,
    showSavedSeatMode,
    activeOnlineDiceSkin,
    onlineGameConfig.teamMode,
    onlineTeamColors,
    tab,
    activeOnlineName,
    onlineColor,
    onlineToken,
    accountProfile,
    activeSetups,
    localConfig.teamMode,
  ])

  const clampedSeatIdx = Math.min(selectedSeatIdx, Math.max(0, stageSeats.length - 1))
  const heroCloseUp = section === 'kostum'
  const displayedStageSeats =
    heroCloseUp && stageSeats.length > 1 ? [stageSeats[clampedSeatIdx]] : stageSeats

  const handleCopyRoomCode = () => {
    if (!onlineRoomId) return
    void navigator.clipboard?.writeText(onlineRoomId)
    setCopiedCode(true)
    setTimeout(() => setCopiedCode(false), 1600)
  }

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

  if (screen !== 'lobby') {
    return null
  }

  // Helpers for customizing current selected player across Local / Online Pre-Join / Waiting Room
  const selectedLocalSeat = activeSetups[clampedSeatIdx] ?? activeSetups[0]
  const selectedOnlineSeat = visibleSeats[clampedSeatIdx]
  const activeEditColor =
    tab === 'local' && !inWaitingRoom
      ? selectedLocalSeat.color
      : inWaitingRoom && selectedOnlineSeat
        ? selectedOnlineSeat.color
        : onlineColor
  const activeEditToken =
    tab === 'local' && !inWaitingRoom
      ? selectedLocalSeat.token
      : inWaitingRoom && selectedOnlineSeat
        ? selectedOnlineSeat.token
        : onlineToken

  const canEditSelectedInKostum =
    (tab === 'local' && !inWaitingRoom) ||
    !inWaitingRoom ||
    (Boolean(selectedOnlineSeat) && selectedOnlineSeat.playerId === localPlayerId && !showSavedSeatMode)

  const handleUpdateWardrobeColor = (hex: string) => {
    if (tab === 'local' && !inWaitingRoom) {
      if (localConfig.teamMode) {
        const tid = normalizeTeamId(selectedLocalSeat?.teamId, clampedSeatIdx)
        setLocalTeamColors((prev) => ({ ...prev, [tid]: hex }))
      } else {
        updateSeat(clampedSeatIdx, { color: hex })
      }
    } else if (inWaitingRoom && selectedOnlineSeat?.playerId === localPlayerId && !showSavedSeatMode) {
      if (onlineGameConfig.teamMode) {
        const tid = normalizeTeamId(selectedOnlineSeat.teamId, selectedOnlineSeat.seatIndex)
        setOnlineTeamColor(tid, hex)
      } else {
        setOnlineColor(hex)
        updateOnlineProfile({ color: hex })
      }
    } else {
      setOnlineColor(hex)
    }
  }

  const handleUpdateWardrobeToken = (tok: PlayerSetupConfig['token']) => {
    if (tab === 'local' && !inWaitingRoom) {
      updateSeat(clampedSeatIdx, { token: tok })
    } else if (inWaitingRoom && selectedOnlineSeat?.playerId === localPlayerId && !showSavedSeatMode) {
      setOnlineToken(tok)
      updateOnlineProfile({ token: tok })
    } else {
      setOnlineToken(tok)
    }
  }

  const usedColorsForWardrobe =
    tab === 'local' && !inWaitingRoom
      ? localConfig.teamMode
        ? TEAM_IDS.filter((t) => t !== normalizeTeamId(selectedLocalSeat?.teamId, clampedSeatIdx)).map(
            (t) => localTeamColors[t],
          )
        : activeSetups.filter((_, i) => i !== clampedSeatIdx).map((s) => s.color)
      : inWaitingRoom
        ? onlineGameConfig.teamMode
          ? TEAM_IDS.filter(
              (t) =>
                t !==
                normalizeTeamId(selectedOnlineSeat?.teamId, selectedOnlineSeat?.seatIndex ?? 0),
            ).map((t) => onlineTeamColors[t])
          : visibleSeats
              .filter((s) => s.filled && s.playerId !== localPlayerId)
              .map((s) => s.color)
        : []

  const activeMatchConfig = inWaitingRoom ? onlineGameConfig : localConfig

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col overflow-hidden text-white select-none"
      style={{
        background:
          'radial-gradient(circle at 50% 42%, #7c3aed 0%, #3b82f6 52%, #1e1b4b 100%)',
      }}
    >
      {/* Fall Guys Diagonal Studio Pattern Subtle Overlay */}
      <div
        className="pointer-events-none absolute inset-0 opacity-15"
        style={{
          backgroundImage:
            'repeating-linear-gradient(135deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 14px, transparent 14px, transparent 36px)',
        }}
      />

      {/* Fullscreen Interactive 3D Podium Stage */}
      <LobbyStage3D
        seats={displayedStageSeats}
        selectedSeatIndex={clampedSeatIdx}
        heroCloseUp={heroCloseUp}
        onSelectSeat={(idx) => {
          setSelectedSeatIdx(idx)
          setOpenColorPicker(null)
        }}
      />

      {/* TOP BAR (Fall Guys Profile + Segmented Tabs + Currency & Settings) */}
      <header className="pointer-events-none relative z-30 flex flex-none flex-wrap items-center justify-between gap-1.5 px-2.5 pt-2 lobby-short-safe short:flex-nowrap short:gap-1 short:pt-2 sm:gap-2 sm:px-5 sm:pt-4">
        {/* Top-Left: Profile Crown & Account Banner */}
        <div className="pointer-events-auto flex min-w-0 items-center gap-1.5 sm:gap-2">
          <div className="flex shrink-0 items-center gap-1.5 rounded-2xl border-2 border-amber-300/80 bg-gradient-to-b from-amber-300 to-amber-500 px-2 py-1 text-slate-950 shadow-[0_3px_0_rgba(146,64,14,0.85)] sm:px-2.5 sm:py-1.5">
            <Crown className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
            <div className="leading-none">
              <div className="font-display text-[0.6875rem] font-black sm:text-xs">
                {accountProfile ? `${accountProfile.totalWins} WIN` : 'POLYVILLE'}
              </div>
              <div className="hidden text-[0.5625rem] font-extrabold opacity-80 sm:block short:hidden">JELAJAH ASIA 3D</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAuthPopover((v) => !v)}
            className="flex min-w-0 cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-white/75 bg-sky-500/85 px-2 py-1 text-left shadow-[0_3px_0_rgba(12,74,110,0.8)] backdrop-blur-sm transition hover:brightness-110 sm:gap-2 sm:px-3 sm:py-1.5"
          >
            <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/25 sm:h-6 sm:w-6">
              {accountProfile ? (
                <Lock className="h-3 w-3 text-white sm:h-3.5 sm:w-3.5" />
              ) : (
                <User className="h-3 w-3 text-white sm:h-3.5 sm:w-3.5" />
              )}
            </div>
            <div className="min-w-0 leading-tight">
              <div className="max-w-[4.875rem] truncate font-display text-[0.6875rem] font-extrabold text-white sm:max-w-[7.2rem] sm:text-xs">
                {accountProfile ? `@${accountProfile.username}` : 'Login'}
              </div>
              <div className="hidden text-[0.5625rem] font-bold text-sky-100/90 sm:block short:hidden">
                {accountProfile ? `${accountProfile.totalMatches} Match` : 'Klik simpan skor'}
              </div>
            </div>
          </button>
        </div>

        {/* Top-Center: Fall Guys Pill Navigation (Even 5-column distribution on mobile, compact pill on desktop!) */}
        <nav className="pointer-events-auto order-3 grid w-full grid-cols-5 items-center gap-1 rounded-full border-2 border-slate-900/70 bg-slate-950/85 p-1 shadow-xl backdrop-blur-md short:order-2 short:flex short:w-auto md:order-2 md:flex md:w-auto md:justify-center">
          {[
            { id: 'lobby' as const, label: 'Lobi', shortLabel: 'Lobi', icon: Home, activeBg: 'bg-pink-500 text-white' },
            {
              id: 'kostum' as const,
              label: 'Kostum & Dadu',
              shortLabel: 'Kostum',
              icon: Shirt,
              activeBg: 'bg-sky-400 text-slate-950',
            },
            {
              id: 'aturan' as const,
              label: 'Aturan',
              shortLabel: 'Aturan',
              icon: SlidersHorizontal,
              activeBg: 'bg-amber-400 text-slate-950',
            },
            {
              id: 'sesi' as const,
              label:
                liveRooms.length > 0
                  ? `Live (${liveRooms.length})`
                  : accountProfile && savedSessions.length > 0
                    ? `Sesi (${savedSessions.length})`
                    : 'Live & Sesi',
              shortLabel:
                liveRooms.length > 0
                  ? `Live(${liveRooms.length})`
                  : accountProfile && savedSessions.length > 0
                    ? `Sesi(${savedSessions.length})`
                    : 'Sesi',
              icon: liveRooms.length > 0 ? Eye : Save,
              activeBg: 'bg-emerald-400 text-slate-950',
              hasLiveDot: liveRooms.length > 0,
            },
          ].map((nav) => {
            const Icon = nav.icon
            const isActive = section === nav.id
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => {
                  setSection(nav.id)
                  setMobilePanelOpen(true)
                }}
                className={`relative flex min-w-0 cursor-pointer items-center justify-center gap-1 rounded-full px-1.5 py-1.5 font-display text-[0.65rem] font-extrabold whitespace-nowrap transition sm:gap-1.5 sm:px-3 sm:text-xs ${
                  isActive ? `${nav.activeBg} shadow` : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                {'hasLiveDot' in nav && nav.hasLiveDot && (
                  <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]" />
                )}
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate sm:hidden short:inline">{nav.shortLabel}</span>
                <span className="hidden sm:inline short:hidden">{nav.label}</span>
              </button>
            )
          })}

          <button
            type="button"
            onClick={() => setLeaderboardOpen(true)}
            className="flex min-w-0 cursor-pointer items-center justify-center gap-1 rounded-full px-1.5 py-1.5 font-display text-[0.65rem] font-extrabold whitespace-nowrap text-amber-300 transition hover:bg-white/10 sm:gap-1.5 sm:px-3 sm:text-xs"
          >
            <Trophy className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate sm:hidden short:inline">Rank</span>
            <span className="hidden sm:inline short:hidden">Peringkat</span>
          </button>
        </nav>

        {/* Top-Right: Friends, Dice Gacha Pill, Fullscreen & Settings */}
        <div className="pointer-events-auto order-2 flex shrink-0 items-center gap-1.5 short:order-3 sm:gap-2 md:order-3">
          <button
            type="button"
            title="Teman & Undangan Room"
            onClick={() => setFriendsOpen(true)}
            className="relative flex cursor-pointer items-center gap-1 rounded-full border-2 border-white/60 bg-slate-950/80 px-2.5 py-1 text-[0.6875rem] font-extrabold text-emerald-200 shadow-lg backdrop-blur-sm transition hover:border-emerald-300 hover:text-white sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs"
          >
            <Users className="h-3.5 w-3.5 text-emerald-300 sm:h-4 sm:w-4" />
            <span className="hidden sm:inline short:hidden">Teman</span>
            {accountProfile && friendsOnlineCount > 0 && (
              <span className="rounded-full bg-emerald-500/25 px-1.5 py-0.5 text-[0.5625rem] font-black text-emerald-200">
                {friendsOnlineCount}
              </span>
            )}
            {friendsBadgeCount > 0 && (
              <span className="animate-pulse rounded-full bg-rose-500 px-1.5 py-0.5 text-[0.5625rem] font-black text-white">
                {friendsBadgeCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setDiceCollectionOpen(true)}
            className="flex cursor-pointer items-center gap-1 rounded-full border-2 border-white/60 bg-slate-950/80 px-2.5 py-1 text-[0.6875rem] font-extrabold text-white shadow-lg backdrop-blur-sm transition hover:border-amber-300 sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs"
          >
            <Dices className="h-3.5 w-3.5 text-amber-300 sm:h-4 sm:w-4" />
            <span>{accountProfile ? `${accountProfile.unlockedDice.length}/${DICE_SKINS.length}` : `${DICE_SKINS.length} Dadu`}</span>
            {(accountProfile?.availableGachaTickets ?? 0) > 0 && (
              <span className="animate-pulse rounded-full bg-pink-500 px-1.5 py-0.5 text-[0.5625rem] font-black text-white">
                {accountProfile!.availableGachaTickets}!
              </span>
            )}
          </button>

          <button
            type="button"
            title="Buku Panduan & Aturan Lengkap Monopoly"
            onClick={() => setManualBookOpen(true)}
            className="flex cursor-pointer items-center gap-1 rounded-full border-2 border-white/60 bg-slate-950/80 px-2.5 py-1 text-[0.6875rem] font-extrabold text-sky-200 shadow-lg backdrop-blur-sm transition hover:border-sky-300 hover:text-white sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs"
          >
            <BookOpen className="h-3.5 w-3.5 text-sky-300 sm:h-4 sm:w-4" />
            <span className="hidden sm:inline short:hidden">Panduan</span>
          </button>

          {fsSupported && (
            <button
              type="button"
              title={isFullscreen ? 'Keluar layar penuh' : 'Masuk layar penuh'}
              onClick={() => void toggleFullscreen()}
              className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 shadow-lg transition hover:scale-105 sm:h-9 sm:w-9 ${
                !isFullscreen && isMobileLandscape
                  ? 'border-amber-300 bg-amber-400 text-slate-950'
                  : 'border-white/65 bg-slate-950/80 text-white hover:border-sky-300'
              }`}
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              )}
            </button>
          )}

          <button
            type="button"
            title="Pengaturan Audio & Grafis"
            onClick={() => setSettingsModalOpen(true)}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-white/65 bg-slate-950/80 text-white shadow-lg transition hover:scale-105 hover:border-sky-300 sm:h-9 sm:w-9"
          >
            <Settings className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>
        </div>
      </header>

      {/* Optional Account Login Popover triggered from Top-Left Pill */}
      {showAuthPopover && (
        <div className="pointer-events-auto fixed inset-x-3 top-14 z-50 mx-auto max-h-[82dvh] w-auto max-w-sm overflow-y-auto rounded-3xl border-2 border-white/30 bg-slate-950/95 p-3 shadow-2xl backdrop-blur-md md:inset-x-auto md:top-16 md:left-5 md:mx-0 md:w-96">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-display text-xs font-extrabold tracking-wider text-amber-300 uppercase">
              Akun PolyVille
            </span>
            <button
              type="button"
              onClick={() => setShowAuthPopover(false)}
              className="cursor-pointer rounded-full bg-white/10 p-1 text-slate-300 hover:bg-white/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <AuthAccountCard />
        </div>
      )}

      {/* MAIN INTERACTIVE OVERLAY AREA (Mobile: open 3D stage on top + sheet below; Desktop: left/right cards around open center!) */}
      <div className="pointer-events-none relative z-20 flex min-h-0 flex-1 flex-col justify-end gap-2 px-2.5 pt-1 pb-2.5 lobby-short-safe short:gap-1 short:pb-2 sm:px-5 sm:pt-2 sm:pb-5 desk:justify-between">
        {/* Mobile & Short-Landscape Collapse/Expand Drawer Toggle Pill */}
        {(section === 'lobby' || section === 'kostum') && (
          <div className="pointer-events-auto flex justify-end desk:hidden">
            <button
              type="button"
              onClick={() => setMobilePanelOpen((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-white/40 bg-slate-950/80 px-3 py-1 text-[11px] font-extrabold text-sky-200 shadow-lg backdrop-blur-sm"
            >
              {mobilePanelOpen ? (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>Sembunyikan Panel</span>
                </>
              ) : (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>Atur Pemain &amp; Room</span>
                </>
              )}
            </button>
          </div>
        )}

        <div className="flex min-h-0 flex-col items-stretch justify-end gap-2 short:flex-1 short:flex-row short:items-start short:justify-between short:gap-2 desk:flex-1 desk:flex-row desk:items-start desk:justify-between desk:gap-3">
          {/* LEFT STAGE COLUMN */}
          {section === 'lobby' && (
            <aside
              className={`pointer-events-auto w-full flex-col gap-2 overflow-hidden short:w-[19.5rem] short:max-h-[calc(100dvh-5rem)] short:gap-1.5 desk:flex desk:max-h-[calc(100dvh-10.5rem)] desk:w-[340px] desk:gap-2.5 ${
                mobilePanelOpen ? 'flex max-h-[38dvh] short:max-h-[calc(100dvh-5rem)]' : 'hidden'
              }`}
            >
              {/* Mode Switcher Pill (pinned, never scrolls away!) */}
              {!inWaitingRoom && (
                <div className="grid shrink-0 grid-cols-2 gap-1.5 rounded-2xl border-2 border-white/25 bg-slate-950/75 p-1.5 shadow-xl backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => {
                      clearOnlineError()
                      setTab('local')
                    }}
                    className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 font-display text-xs font-extrabold transition ${
                      tab === 'local'
                        ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow-[0_3px_0_rgba(146,64,14,0.85)]'
                        : 'text-slate-200 hover:bg-white/10'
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
                        ? 'bg-gradient-to-b from-emerald-400 to-teal-600 text-white shadow-[0_3px_0_rgba(6,78,59,0.85)]'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <Wifi className="h-4 w-4" />
                    Online
                  </button>
                </div>
              )}

              {/* Scrollable panel body below Mode Switcher */}
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-0.5 desk:gap-2.5">
              {/* LEFT PANEL A: LOCAL / VS BOT */}
              {!inWaitingRoom && tab === 'local' && (
                <div className="space-y-2.5 rounded-3xl border-2 border-white/25 bg-slate-950/75 p-3.5 shadow-2xl backdrop-blur-md">
                  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                    <span className="font-display text-xs font-extrabold tracking-wide text-amber-300 uppercase">
                      Jumlah Pemain
                    </span>
                    <div className="grid grid-cols-7 gap-1 sm:flex sm:flex-wrap">
                      {PLAYER_COUNTS.map((count) => (
                        <GamePillButton
                          key={count}
                          tone="amber"
                          active={playerCount === count}
                          onClick={() => handleLocalPlayerCount(count)}
                          className="justify-center rounded-xl px-1.5 py-1 text-[11px] sm:px-2 sm:py-0.5"
                        >
                          {count}P
                        </GamePillButton>
                      ))}
                    </div>
                  </div>

                  {/* Quick Mode Toggle: Solo vs Team */}
                  <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/15 bg-slate-900/75 p-1">
                    <button
                      type="button"
                      onClick={() => updateLocalConfig({ teamMode: false })}
                      className={`flex cursor-pointer items-center justify-center gap-1 rounded-xl py-1 text-[11px] font-extrabold transition ${
                        !localConfig.teamMode
                          ? 'bg-amber-400 text-slate-950 shadow'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <User className="h-3 w-3" />
                      Solo (FFA)
                    </button>
                    <button
                      type="button"
                      onClick={() => updateLocalConfig({ teamMode: true })}
                      className={`flex cursor-pointer items-center justify-center gap-1 rounded-xl py-1 text-[11px] font-extrabold transition ${
                        localConfig.teamMode
                          ? 'bg-emerald-400 text-slate-950 shadow'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <Swords className="h-3 w-3" />
                      Mode Team
                    </button>
                  </div>

                  {/* Quick Seat Chips (synced with 3D Podium Click!) */}
                  <div className="flex flex-wrap gap-1.5">
                    {activeSetups.map((seat, idx) => {
                      const active = clampedSeatIdx === idx
                      const seatTeam = localConfig.teamMode
                        ? normalizeTeamId(seat.teamId, idx)
                        : null
                      return (
                        <button
                          key={seat.id}
                          type="button"
                          onClick={() => {
                            setSelectedSeatIdx(idx)
                            setOpenColorPicker(null)
                          }}
                          className={`flex cursor-pointer items-center gap-1.5 rounded-full border-2 px-2.5 py-1 text-[11px] font-extrabold transition ${
                            active
                              ? 'scale-105 border-amber-300 bg-white/15 text-white shadow'
                              : 'border-white/20 bg-slate-900/75 text-slate-300 hover:border-white/50'
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: seat.color }}
                          />
                          {seatTeam && (
                            <span className="rounded bg-white/15 px-1 text-[9px] font-black text-amber-200">
                              T{TEAM_IDS.indexOf(seatTeam) + 1}
                            </span>
                          )}
                          <span className="max-w-[75px] truncate">{seat.name || `P${idx + 1}`}</span>
                        </button>
                      )
                    })}
                  </div>

                  {/* Focused Editor for Clicked 3D Podium Character */}
                  <div className="rounded-2xl border border-white/15 bg-slate-900/80 p-3">
                    <div className="mb-2 flex items-center justify-between text-[11px] font-extrabold text-sky-300 uppercase">
                      <span>Edit Karakter #{clampedSeatIdx + 1}</span>
                      <button
                        type="button"
                        onClick={() => setSection('kostum')}
                        className="inline-flex cursor-pointer items-center gap-0.5 text-[10px] text-pink-300 hover:underline"
                      >
                        Wardrobe <ChevronRight className="h-3 w-3" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        title="Pilih warna pion"
                        onClick={() =>
                          setOpenColorPicker((curr) =>
                            curr === 'local-focus' ? null : 'local-focus',
                          )
                        }
                        className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-2xl border-2 border-white/70 text-white shadow transition hover:scale-105"
                        style={{ backgroundColor: selectedLocalSeat.color }}
                      >
                        <TokenIcon shape={selectedLocalSeat.token} className="h-5 w-5" />
                      </button>

                      <input
                        type="text"
                        maxLength={20}
                        value={selectedLocalSeat.name}
                        onChange={(e) => updateSeat(clampedSeatIdx, { name: e.target.value })}
                        className="min-w-0 flex-1 rounded-xl border border-white/20 bg-slate-950/85 px-2.5 py-2 font-display text-sm font-bold text-white outline-none focus:border-amber-300"
                      />
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <select
                        value={selectedLocalSeat.token}
                        onChange={(e) =>
                          updateSeat(clampedSeatIdx, {
                            token: e.target.value as PlayerSetupConfig['token'],
                          })
                        }
                        className="min-w-0 flex-1 cursor-pointer rounded-xl border border-white/15 bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-slate-100 outline-none"
                      >
                        {TOKEN_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      <GamePillButton
                        disabled={clampedSeatIdx === 0}
                        tone={selectedLocalSeat.isBot ? 'sky' : 'emerald'}
                        active={false}
                        onClick={() =>
                          updateSeat(clampedSeatIdx, { isBot: !selectedLocalSeat.isBot })
                        }
                        className="rounded-xl px-2.5 py-1.5"
                      >
                        {selectedLocalSeat.isBot ? (
                          <Bot className="h-3.5 w-3.5" />
                        ) : (
                          <User className="h-3.5 w-3.5" />
                        )}
                        {selectedLocalSeat.isBot ? 'BOT' : 'MANUSIA'}
                      </GamePillButton>
                    </div>

                    {localConfig.teamMode && (() => {
                      const curTeam = normalizeTeamId(selectedLocalSeat.teamId, clampedSeatIdx)
                      const otherTeamColors = TEAM_IDS.filter((t) => t !== curTeam).map(
                        (t) => localTeamColors[t],
                      )
                      return (
                        <div className="mt-2.5 space-y-1.5 rounded-xl border border-emerald-400/30 bg-slate-950/75 p-2">
                          <div className="flex items-center justify-between text-[10px] font-extrabold text-emerald-300 uppercase">
                            <span>Kubu Tim ({TEAM_LABELS[curTeam]})</span>
                            {!localTeamValid && (
                              <span className="text-rose-300">Minimal 2 tim berbeda!</span>
                            )}
                          </div>
                          <div className="grid grid-cols-4 gap-1">
                            {TEAM_IDS.map((tid, tIdx) => {
                              const picked = curTeam === tid
                              return (
                                <button
                                  key={tid}
                                  type="button"
                                  onClick={() => updateSeat(clampedSeatIdx, { teamId: tid })}
                                  className={`flex cursor-pointer items-center justify-center gap-1 rounded-lg border py-1 text-[10px] font-black transition ${
                                    picked
                                      ? 'border-white bg-white/20 text-white shadow'
                                      : 'border-white/15 bg-slate-900 text-slate-300 hover:bg-slate-800'
                                  }`}
                                >
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: localTeamColors[tid] }}
                                  />
                                  Tim {tIdx + 1}
                                </button>
                              )
                            })}
                          </div>
                          {openColorPicker === 'local-focus' && (
                            <ColorPalettePicker
                              selectedColor={localTeamColors[curTeam]}
                              usedColors={otherTeamColors}
                              onSelect={(hex) => {
                                setLocalTeamColors((prev) => ({ ...prev, [curTeam]: hex }))
                                setOpenColorPicker(null)
                              }}
                            />
                          )}
                        </div>
                      )
                    })()}

                    {!localConfig.teamMode && openColorPicker === 'local-focus' && (
                      <ColorPalettePicker
                        selectedColor={selectedLocalSeat.color}
                        usedColors={activeSetups
                          .filter((_, i) => i !== clampedSeatIdx)
                          .map((s) => s.color)}
                        onSelect={(hex) => {
                          updateSeat(clampedSeatIdx, { color: hex })
                          setOpenColorPicker(null)
                        }}
                      />
                    )}
                  </div>
                </div>
              )}

              {/* LEFT PANEL B: ONLINE PRE-JOIN */}
              {!inWaitingRoom && tab === 'online' && (
                <div className="space-y-2.5">
                  {onlineConnecting && savedReconnect && (
                    <div className="flex items-center justify-center gap-2 rounded-2xl border-2 border-emerald-400/60 bg-emerald-950/85 px-4 py-3 text-xs font-extrabold text-emerald-200 shadow-lg">
                      <Loader2 className="h-4 w-4 animate-spin text-emerald-300" />
                      <span>
                        Menyambung ke Room{' '}
                        <span className="font-mono text-amber-300">{savedReconnect.roomId}</span>...
                      </span>
                    </div>
                  )}

                  {savedReconnect && !onlineConnecting && (
                    <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-amber-300/70 bg-amber-950/85 px-3 py-2.5 text-xs shadow-lg">
                      <div className="min-w-0">
                        <div className="font-display font-extrabold text-amber-300">
                          Sesi Terakhir Ada
                        </div>
                        <div className="truncate font-semibold text-slate-200">
                          #{savedReconnect.roomId} ({savedReconnect.playerName})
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
                    <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-sky-400/70 bg-sky-950/85 px-3 py-2.5 text-xs shadow-lg">
                      <div className="min-w-0">
                        <div className="font-display font-extrabold text-sky-300">
                          Aktif di Perangkat Lain
                        </div>
                        <div className="truncate font-semibold text-slate-200">
                          #{handedOffReturn.roomId} ({handedOffReturn.playerName})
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
                          LANJUT
                        </GameButton>
                        <button
                          type="button"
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
                    <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-rose-400/75 bg-rose-950/90 px-3.5 py-2 text-xs font-bold text-rose-200 shadow-lg">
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

                  {(!accountProfile ||
                    !accountProfile.hasPassword ||
                    accountProfile.mustChangePassword) && <AuthAccountCard />}

                  <div className="space-y-2.5 rounded-3xl border-2 border-white/25 bg-slate-950/78 p-3.5 shadow-2xl backdrop-blur-md short:space-y-1.5 short:p-2.5">
                    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                      <span className="font-display text-xs font-extrabold text-emerald-300 uppercase">
                        Buat Room Baru
                      </span>
                      <div className="grid grid-cols-7 gap-1 sm:flex sm:flex-wrap">
                        {PLAYER_COUNTS.map((count) => (
                          <GamePillButton
                            key={count}
                            tone="emerald"
                            active={onlineMaxChoice === count}
                            onClick={() => setOnlineMaxChoice(count)}
                            className="justify-center rounded-xl px-1.5 py-1 text-[11px] sm:py-0.5"
                          >
                            {count}P
                          </GamePillButton>
                        ))}
                      </div>
                    </div>

                    {/* Quick Mode Toggle: Solo vs Team (Online Pre-Join) */}
                    <div className="space-y-1">
                      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/15 bg-slate-900/75 p-1">
                        <button
                          type="button"
                          onClick={() => updateLocalConfig({ teamMode: false })}
                          className={`flex cursor-pointer items-center justify-center gap-1 rounded-xl py-1 text-[11px] font-extrabold transition ${
                            !localConfig.teamMode
                              ? 'bg-amber-400 text-slate-950 shadow'
                              : 'text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          <User className="h-3 w-3" />
                          Solo (FFA)
                        </button>
                        <button
                          type="button"
                          onClick={() => updateLocalConfig({ teamMode: true })}
                          className={`flex cursor-pointer items-center justify-center gap-1 rounded-xl py-1 text-[11px] font-extrabold transition ${
                            localConfig.teamMode
                              ? 'bg-emerald-400 text-slate-950 shadow'
                              : 'text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          <Swords className="h-3 w-3" />
                          Mode Team
                        </button>
                      </div>
                      {localConfig.teamMode && (
                        <p className="px-1 text-[10px] font-semibold text-emerald-300/90">
                          Pembagian tim &amp; warna tim diatur di Waiting Room setelah room dibuat.
                        </p>
                      )}
                    </div>

                    <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-slate-900/75 px-3 py-2 text-xs font-bold text-slate-200">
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

                    <GameButton
                      variant="green"
                      size="md"
                      className="w-full"
                      disabled={onlineConnecting || !accountProfile}
                      onClick={() =>
                        void createAndJoinOnlineRoom({
                          name: activeOnlineName.trim() || 'Host',
                          color: onlineColor,
                          token: onlineToken,
                          diceSkin: activeOnlineDiceSkin,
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
                      {accountProfile ? 'BUAT ROOM ONLINE' : 'LOGIN USERNAME DULU'}
                    </GameButton>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        if (!joinCode.trim() || onlineConnecting || !accountProfile) return
                        void joinOnlineRoomByCode(joinCode, {
                          name: activeOnlineName.trim() || 'Pemain',
                          color: onlineColor,
                          token: onlineToken,
                          diceSkin: activeOnlineDiceSkin,
                        })
                      }}
                      className="border-t border-white/10 pt-2.5"
                    >
                      <div className="mb-1.5 font-display text-[11px] font-extrabold text-sky-300 uppercase">
                        Gabung Kode Room
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          maxLength={8}
                          value={joinCode}
                          onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                          placeholder="KODE (AB3K9P)"
                          className="min-w-0 flex-1 rounded-xl border border-white/20 bg-slate-900 px-3 py-2 font-mono text-xs font-extrabold tracking-widest text-amber-300 uppercase placeholder:font-sans placeholder:text-[11px] placeholder:tracking-normal placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                        />
                        <GameButton
                          type="submit"
                          variant="blue"
                          size="sm"
                          disabled={!joinCode.trim() || onlineConnecting || !accountProfile}
                        >
                          {onlineConnecting ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            'GABUNG'
                          )}
                        </GameButton>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* LEFT PANEL C: ONLINE WAITING ROOM */}
              {inWaitingRoom && (
                <div className="space-y-2.5 rounded-3xl border-2 border-white/25 bg-slate-950/78 p-3.5 shadow-2xl backdrop-blur-md">
                  {/* Room Code Card */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-emerald-400/60 bg-emerald-950/45 px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="text-[10px] font-extrabold tracking-widest text-emerald-300 uppercase">
                        Kode Room
                      </div>
                      <div className="font-mono text-xl font-black tracking-[0.12em] text-amber-300 sm:text-2xl">
                        {onlineRoomId}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <GamePillButton
                        tone="sky"
                        onClick={() => setFriendsOpen(true)}
                        title="Undang teman ke room ini"
                        className="rounded-xl px-2.5 py-1.5"
                      >
                        <Users className="h-4 w-4" />
                      </GamePillButton>
                      {Boolean(localPlayerId) && (
                        <GamePillButton
                          tone="sky"
                          onClick={openHandoffQrModal}
                          title="Scan QR pindah main ke HP"
                          className="rounded-xl px-2.5 py-1.5"
                        >
                          <QrCode className="h-4 w-4" />
                        </GamePillButton>
                      )}
                      <GamePillButton
                        tone="emerald"
                        onClick={handleCopyRoomCode}
                        className="rounded-xl px-2.5 py-1.5"
                      >
                        {copiedCode ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        <span className="text-[11px]">{copiedCode ? 'OK' : 'SALIN'}</span>
                      </GamePillButton>
                    </div>
                  </div>

                  {onlineError && (
                    <div className="flex items-center justify-between gap-2 rounded-2xl border border-rose-400/60 bg-rose-950/70 px-3 py-2 text-xs font-bold text-rose-200">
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

                  {showSavedSeatMode ? (
                    <div className="space-y-1.5 rounded-2xl border border-amber-400/45 bg-amber-950/35 px-3 py-2 text-xs">
                      <div className="flex items-center justify-between font-display font-extrabold text-amber-300">
                        <span>
                          {isPlayingReclaim
                            ? `RECLAIM • #${gameTurnNumber}`
                            : `LANJUT SESI • #${gameTurnNumber}`}
                        </span>
                        <span className="text-[11px] text-slate-200">
                          {visibleSeats.filter((s) => s.connected).length}/{onlineMaxPlayers} Online
                        </span>
                      </div>
                      {!localPlayerId && (
                        <p className="text-[11px] font-semibold text-amber-100">
                          Klik karakter / kursi di panggung 3D lalu klik Ambil Kursi!
                        </p>
                      )}
                      {onlinePendingClaimants.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold text-sky-200">
                          <span>Menunggu pilih:</span>
                          {onlinePendingClaimants.map((c) => (
                            <GameBadge key={c.sessionId} tone="sky">
                              {c.name}
                            </GameBadge>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-slate-900/75 px-3 py-2">
                      <span className="font-display text-xs font-bold text-white">
                        Kapasitas ({filledSeatCount}/{onlineMaxPlayers})
                      </span>
                      {isHost ? (
                        <div className="flex flex-wrap gap-1">
                          {PLAYER_COUNTS.map((count) => (
                            <GamePillButton
                              key={count}
                              tone="amber"
                              active={onlineMaxPlayers === count}
                              onClick={() => setOnlineMaxPlayers(count)}
                              className="rounded-xl px-2 py-0.5 text-[11px]"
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

                  {/* Quick Mode Toggle: Solo vs Team (Online Waiting Room) */}
                  {!showSavedSeatMode && (
                    isHost ? (
                      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/15 bg-slate-900/75 p-1">
                        <button
                          type="button"
                          onClick={() => setOnlineGameConfig({ teamMode: false })}
                          className={`flex cursor-pointer items-center justify-center gap-1 rounded-xl py-1 text-[11px] font-extrabold transition ${
                            !onlineGameConfig.teamMode
                              ? 'bg-amber-400 text-slate-950 shadow'
                              : 'text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          <User className="h-3 w-3" />
                          Solo (FFA)
                        </button>
                        <button
                          type="button"
                          onClick={() => setOnlineGameConfig({ teamMode: true })}
                          className={`flex cursor-pointer items-center justify-center gap-1 rounded-xl py-1 text-[11px] font-extrabold transition ${
                            onlineGameConfig.teamMode
                              ? 'bg-emerald-400 text-slate-950 shadow'
                              : 'text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          <Swords className="h-3 w-3" />
                          Mode Team
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/75 px-3 py-1.5 text-xs">
                        <span className="font-display font-bold text-slate-300">Format</span>
                        <GameBadge tone={onlineGameConfig.teamMode ? 'emerald' : 'amber'}>
                          {onlineGameConfig.teamMode ? 'Mode Team' : 'Solo (FFA)'}
                        </GameBadge>
                      </div>
                    )
                  )}

                  {/* Quick Seat Chips */}
                  <div className="flex flex-wrap gap-1.5">
                    {visibleSeats.map((seat) => {
                      const active = clampedSeatIdx === seat.seatIndex
                      return (
                        <button
                          key={seat.playerId}
                          type="button"
                          onClick={() => {
                            setSelectedSeatIdx(seat.seatIndex)
                            setOpenColorPicker(null)
                          }}
                          className={`flex cursor-pointer items-center gap-1 rounded-full border-2 px-2 py-0.5 text-[10px] font-extrabold transition ${
                            active
                              ? 'scale-105 border-amber-300 bg-white/20 text-white'
                              : 'border-white/15 bg-slate-900/75 text-slate-300 hover:border-white/50'
                          }`}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: seat.filled ? seat.color : '#64748b' }}
                          />
                          {onlineGameConfig.teamMode && seat.filled && (
                            <span className="rounded bg-white/15 px-1 text-[9px] font-black text-amber-200">
                              T{TEAM_IDS.indexOf(normalizeTeamId(seat.teamId, seat.seatIndex)) + 1}
                            </span>
                          )}
                          <span className="max-w-[70px] truncate">
                            {seat.filled ? seat.name : `Kursi ${seat.seatIndex + 1}`}
                          </span>
                        </button>
                      )
                    })}
                  </div>

                  {/* Selected Seat Inspector in Waiting Room */}
                  {selectedOnlineSeat && (() => {
                    const seat = selectedOnlineSeat
                    const isMe = seat.playerId === localPlayerId
                    const savedInfo = onlineSavedSeatBindings.find((b) => b.playerId === seat.playerId)
                    const canClaimThisSeat = isPlayingReclaim
                      ? !seat.connected && !(savedInfo?.wasBot ?? seat.isBot)
                      : !seat.sessionId
                    const usedByOthers = visibleSeats
                      .filter((s) => s.filled && s.playerId !== seat.playerId)
                      .map((s) => s.color)

                    return (
                      <div className="space-y-2 rounded-2xl border border-white/15 bg-slate-900/85 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <button
                              type="button"
                              disabled={!isMe || showSavedSeatMode}
                              onClick={() => {
                                if (!isMe || showSavedSeatMode) return
                                setOpenColorPicker((c) =>
                                  c === 'online-focus' ? null : 'online-focus',
                                )
                              }}
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-white/60 text-white ${
                                isMe && !showSavedSeatMode
                                  ? 'cursor-pointer hover:scale-105'
                                  : 'opacity-90'
                              }`}
                              style={{ backgroundColor: seat.color }}
                            >
                              <TokenIcon shape={seat.token} className="h-4 w-4" />
                            </button>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate font-display text-sm font-extrabold text-white">
                                  {seat.filled ? seat.name : `Kursi ${seat.seatIndex + 1} Kosong`}
                                </span>
                                {seat.filled &&
                                  seat.careerTitle &&
                                  (() => {
                                    const tMeta = getPlayerTitleMeta(seat.careerTitle)
                                    return tMeta ? (
                                      <span
                                        title={`Gelar Tetap: ${tMeta.tagline}`}
                                        className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[9px] font-black ${tMeta.badgeClass}`}
                                      >
                                        <span>{tMeta.emoji}</span>
                                        <span>{tMeta.label}</span>
                                      </span>
                                    ) : null
                                  })()}
                              </div>
                              <div className="text-[10px] font-bold text-slate-400">
                                {isMe
                                  ? 'Karakter Kamu'
                                  : seat.isBot
                                    ? 'Bot AI Server'
                                    : seat.filled
                                      ? seat.connected
                                        ? 'Pemain Terhubung'
                                        : 'Terputus'
                                      : 'Menunggu Teman'}
                              </div>
                            </div>
                          </div>

                          {showSavedSeatMode && canClaimThisSeat && (
                            <GamePillButton
                              tone="amber"
                              onClick={() => claimSavedSeat(seat.playerId)}
                              className="rounded-xl px-2.5 py-1 text-[11px]"
                            >
                              Ambil Kursi
                            </GamePillButton>
                          )}
                          {showSavedSeatMode && !isPlayingReclaim && seat.sessionId && isHost && !isMe && (
                            <GamePillButton
                              tone="rose"
                              onClick={() => releaseSavedSeat(seat.playerId)}
                              className="rounded-xl px-2 py-1 text-[10px]"
                            >
                              Lepas
                            </GamePillButton>
                          )}
                          {!showSavedSeatMode &&
                            !isMe &&
                            !seat.isBot &&
                            seat.filled &&
                            isHost && (
                              <GamePillButton
                                tone="rose"
                                onClick={() => kickOnlinePlayer(seat.playerId)}
                                className="rounded-xl px-2 py-1 text-[10px]"
                              >
                                Kick
                              </GamePillButton>
                            )}
                          {!showSavedSeatMode && !isMe && seat.isBot && isHost && seat.seatIndex > 0 && (
                            <GamePillButton
                              tone="rose"
                              onClick={() => toggleOnlineBotSeat(seat.seatIndex)}
                              className="rounded-xl px-2 py-1 text-[10px]"
                            >
                              Kosongkan
                            </GamePillButton>
                          )}
                          {!showSavedSeatMode &&
                            !isMe &&
                            !seat.isBot &&
                            !seat.filled &&
                            isHost &&
                            seat.seatIndex > 0 && (
                              <GamePillButton
                                tone="sky"
                                onClick={() => toggleOnlineBotSeat(seat.seatIndex)}
                                className="rounded-xl px-2.5 py-1 text-[11px]"
                              >
                                <Bot className="h-3.5 w-3.5" />+ Bot
                              </GamePillButton>
                            )}
                        </div>

                        {isMe && !showSavedSeatMode && (
                          <div className="space-y-2 border-t border-white/10 pt-2">
                            {!seat.accountUsername && (
                              <input
                                type="text"
                                maxLength={20}
                                value={onlineName}
                                onChange={(e) => setOnlineName(e.target.value)}
                                onBlur={() => {
                                  if (onlineName.trim()) {
                                    updateOnlineProfile({ name: onlineName.trim() })
                                  }
                                }}
                                className="w-full rounded-xl border border-emerald-400/40 bg-slate-950 px-2.5 py-1.5 font-display text-xs font-bold text-white outline-none"
                              />
                            )}
                            <div className="flex flex-wrap items-center gap-1.5">
                              <select
                                value={seat.token}
                                onChange={(e) => {
                                  const tok = e.target.value as PlayerSetupConfig['token']
                                  setOnlineToken(tok)
                                  updateOnlineProfile({ token: tok })
                                }}
                                className="min-w-0 flex-1 cursor-pointer rounded-xl border border-white/15 bg-slate-800 px-2 py-1.5 text-xs font-bold text-slate-100 outline-none"
                              >
                                {TOKEN_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                              {accountProfile && (
                                <select
                                  value={seat.diceSkin ?? activeOnlineDiceSkin}
                                  onChange={(e) =>
                                    void equipAccountDiceSkin(e.target.value as DiceSkinId)
                                  }
                                  className="cursor-pointer rounded-xl border border-amber-300/40 bg-slate-800 px-2 py-1.5 text-xs font-bold text-amber-200 outline-none"
                                >
                                  {accountProfile.unlockedDice.map((id) => (
                                    <option key={id} value={id}>
                                      🎲 {getDiceSkinMeta(id).name}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>

                            {!onlineGameConfig.teamMode && openColorPicker === 'online-focus' && (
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
                        )}

                        {onlineGameConfig.teamMode && !showSavedSeatMode && (isHost || isMe) && (() => {
                          const curTeam = normalizeTeamId(seat.teamId, seat.seatIndex)
                          const otherTeamColors = TEAM_IDS.filter((t) => t !== curTeam).map(
                            (t) => onlineTeamColors[t],
                          )
                          return (
                            <div className="space-y-1.5 rounded-xl border border-emerald-400/30 bg-slate-950/75 p-2">
                              <div className="flex items-center justify-between text-[10px] font-extrabold text-emerald-300 uppercase">
                                <span>Pilih Kubu ({TEAM_LABELS[curTeam]})</span>
                                {!onlineTeamValid && (
                                  <span className="text-rose-300">Minimal 2 tim aktif!</span>
                                )}
                              </div>
                              <div className="grid grid-cols-4 gap-1">
                                {TEAM_IDS.map((tid, tIdx) => {
                                  const picked = curTeam === tid
                                  return (
                                    <button
                                      key={tid}
                                      type="button"
                                      onClick={() => setOnlineSeatTeam(seat.seatIndex, tid)}
                                      className={`flex cursor-pointer items-center justify-center gap-1 rounded-lg border py-1 text-[10px] font-black transition ${
                                        picked
                                          ? 'border-white bg-white/20 text-white shadow'
                                          : 'border-white/15 bg-slate-900 text-slate-300 hover:bg-slate-800'
                                      }`}
                                    >
                                      <span
                                        className="h-2 w-2 rounded-full"
                                        style={{ backgroundColor: onlineTeamColors[tid] }}
                                      />
                                      Tim {tIdx + 1}
                                    </button>
                                  )
                                })}
                              </div>
                              {(isHost || isMe) && (
                                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                  <span className="mr-1 text-[9px] font-bold text-slate-400">
                                    Warna Tim:
                                  </span>
                                  {PLAYER_COLORS.map((hex) => {
                                    const lower = hex.toLowerCase()
                                    const isCurColor =
                                      onlineTeamColors[curTeam].toLowerCase() === lower
                                    const taken = otherTeamColors.some(
                                      (c) => c.toLowerCase() === lower,
                                    )
                                    return (
                                      <button
                                        key={hex}
                                        type="button"
                                        disabled={taken}
                                        onClick={() => setOnlineTeamColor(curTeam, hex)}
                                        className={`h-4 w-4 rounded-full border transition ${
                                          isCurColor
                                            ? 'scale-110 cursor-pointer border-white ring-1 ring-amber-300'
                                            : taken
                                              ? 'cursor-not-allowed border-white/10 opacity-25'
                                              : 'cursor-pointer border-white/50 hover:scale-110'
                                        }`}
                                        style={{ backgroundColor: hex }}
                                      />
                                    )
                                  })}
                                </div>
                              )}
                            </div>
                          )
                        })()}
                      </div>
                    )
                  })()}

                  <GameButton
                    variant="slate"
                    size="sm"
                    onClick={() => void leaveOnlineRoom()}
                    className="w-full"
                  >
                    <DoorOpen className="h-4 w-4" />
                    KELUAR ROOM
                  </GameButton>
                </div>
              )}
              </div>
            </aside>
          )}

          {/* RIGHT STAGE COLUMN (Challenges / Match Summary Card in Lobi mode) */}
          {section === 'lobby' && (
            <aside className="pointer-events-auto hidden w-[275px] flex-col gap-2.5 lg:flex">
              {/* Match Summary Card (Fall Guys Right Card) */}
              <div className="rounded-3xl border-2 border-white/30 bg-sky-600/80 p-3.5 shadow-[0_6px_0_rgba(12,74,110,0.75)] backdrop-blur-md">
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-black tracking-wide text-white uppercase">
                    Aturan Match
                  </span>
                  <button
                    type="button"
                    onClick={() => setSection('aturan')}
                    className="cursor-pointer rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-black text-white transition hover:bg-white/30"
                  >
                    Ubah →
                  </button>
                </div>

                <div className="mt-2.5 space-y-1.5 text-xs font-bold">
                  <div className="flex items-center justify-between rounded-xl bg-slate-950/35 px-2.5 py-1.5">
                    <span className="text-sky-100">Modal / START</span>
                    <span className="text-amber-300">
                      ${activeMatchConfig.startingCash.toLocaleString()} / $
                      {activeMatchConfig.goSalary}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-slate-950/35 px-2.5 py-1.5">
                    <span className="text-sky-100">Format</span>
                    <span className="text-emerald-300 uppercase">
                      {activeMatchConfig.teamMode ? 'Mode Team' : 'Solo (FFA)'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-slate-950/35 px-2.5 py-1.5">
                    <span className="text-sky-100">Mode Skill</span>
                    <span className="text-emerald-300 uppercase">
                      {activeMatchConfig.skillsEnabled === false
                        ? 'Tanpa Skill'
                        : activeMatchConfig.skillDraftMode === 'random'
                          ? 'Random'
                          : 'Pilih Sendiri'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-slate-950/35 px-2.5 py-1.5">
                    <span className="text-sky-100">Fase Sewa</span>
                    <span className="text-amber-200">
                      {RENT_PHASE_PACE_LABELS[activeMatchConfig.rentPhasePace ?? 'medium'].emoji}{' '}
                      {RENT_PHASE_PACE_LABELS[activeMatchConfig.rentPhasePace ?? 'medium'].name}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-slate-950/35 px-2.5 py-1.5">
                    <span className="text-sky-100">Jackpot Parkir</span>
                    <span className="text-pink-200">
                      {activeMatchConfig.freeParkingJackpot ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Active 3D Dice Preview Badge */}
              <div className="flex items-center justify-between gap-2.5 rounded-3xl border-2 border-white/30 bg-slate-950/75 p-3 shadow-xl backdrop-blur-md">
                <div className="flex min-w-0 items-center gap-2.5">
                  <DiceMiniSwatch skinId={activeOnlineDiceSkin} className="h-10 w-10 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-extrabold tracking-wider text-sky-300 uppercase">
                      Dadu Aktif Kamu
                    </div>
                    <div className="truncate font-display text-sm font-extrabold text-white">
                      {activeDiceMeta.name}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDiceCollectionOpen(true)}
                  className="shrink-0 cursor-pointer rounded-xl bg-amber-400 px-2.5 py-1.5 font-display text-[11px] font-black text-slate-950 shadow transition hover:bg-amber-300"
                >
                  Ganti
                </button>
              </div>
            </aside>
          )}

          {/* TAB: KOSTUM & DADU (Live Wardrobe Drawer alongside Hero Pedestal) */}
          {section === 'kostum' && (
            <aside
              className={`pointer-events-auto w-full flex-col gap-3 overflow-y-auto rounded-3xl border-2 border-white/30 bg-slate-950/85 p-3.5 shadow-2xl backdrop-blur-md short:w-[24rem] short:gap-2 short:p-2.5 desk:flex desk:max-h-[calc(100dvh-10.5rem)] desk:w-[370px] desk:p-4 ${
                mobilePanelOpen ? 'flex max-h-[45dvh] short:max-h-[calc(100dvh-5rem)]' : 'hidden'
              }`}
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <Palette className="h-5 w-5 text-pink-400" />
                  <h2 className="font-display text-base font-extrabold text-white">
                    Kostum Pion &amp; Dadu
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSection('lobby')}
                  className="cursor-pointer rounded-full bg-white/10 px-2.5 py-1 text-xs font-extrabold text-slate-200 hover:bg-white/20"
                >
                  Selesai ✓
                </button>
              </div>

              {tab === 'local' && !inWaitingRoom && activeSetups.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {activeSetups.map((seat, idx) => (
                    <button
                      key={seat.id}
                      type="button"
                      onClick={() => setSelectedSeatIdx(idx)}
                      className={`flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${
                        clampedSeatIdx === idx
                          ? 'border-amber-300 bg-amber-400 text-slate-950'
                          : 'border-white/20 bg-slate-900 text-slate-200'
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: seat.color }}
                      />
                      {seat.name || `P${idx + 1}`}
                    </button>
                  ))}
                </div>
              )}

              {!canEditSelectedInKostum && (
                <div className="rounded-xl border border-amber-400/40 bg-amber-950/50 px-3 py-2 text-xs font-bold text-amber-200">
                  Pilih kursimu sendiri untuk mengganti kostum di room online.
                </div>
              )}

              {/* 12 Token Shapes Grid */}
              <div>
                <div className="mb-1.5 text-[11px] font-extrabold tracking-wider text-sky-300 uppercase">
                  Pilih Model Pion ({TOKEN_OPTIONS.length})
                </div>
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-3">
                  {TOKEN_OPTIONS.map((opt) => {
                    const selected = activeEditToken === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={!canEditSelectedInKostum}
                        onClick={() => handleUpdateWardrobeToken(opt.value)}
                        className={`flex cursor-pointer flex-col items-center gap-1 rounded-2xl border-2 px-2 py-2 text-[11px] font-extrabold transition ${
                          selected
                            ? 'border-amber-300 bg-pink-500/35 text-white shadow'
                            : 'border-white/15 bg-slate-900/75 text-slate-200 hover:border-white/40'
                        } disabled:cursor-not-allowed disabled:opacity-50`}
                      >
                        <TokenIcon shape={opt.value} className="h-4 w-4" />
                        <span className="truncate">{opt.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Colors */}
              <div>
                <div className="text-[11px] font-extrabold tracking-wider text-sky-300 uppercase">
                  Warna Pion
                </div>
                <ColorPalettePicker
                  selectedColor={activeEditColor}
                  usedColors={usedColorsForWardrobe}
                  onSelect={(hex) => {
                    if (canEditSelectedInKostum) handleUpdateWardrobeColor(hex)
                  }}
                />
              </div>

              {/* Owned Dice Selector */}
              <div className="rounded-2xl border border-amber-300/35 bg-slate-900/80 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-display text-xs font-extrabold text-amber-300 uppercase">
                    Skin Dadu Kamu
                  </span>
                  <button
                    type="button"
                    onClick={() => setDiceCollectionOpen(true)}
                    className="cursor-pointer rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-black text-slate-950 hover:bg-amber-300"
                  >
                    Buka Koleksi &amp; Gacha →
                  </button>
                </div>

                {accountProfile ? (
                  <div className="flex flex-wrap gap-1.5">
                    {accountProfile.unlockedDice.map((id) => {
                      const meta = getDiceSkinMeta(id)
                      const isEquipped = accountProfile.equippedDice === id
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => void equipAccountDiceSkin(id)}
                          className={`flex cursor-pointer items-center gap-1.5 rounded-xl border-2 px-2 py-1 text-xs font-extrabold transition ${
                            isEquipped
                              ? 'border-amber-300 bg-amber-400/20 text-amber-200'
                              : 'border-white/15 bg-slate-950/75 text-slate-200 hover:border-white/40'
                          }`}
                        >
                          <DiceMiniSwatch skinId={id} className="h-5 w-5" />
                          <span>{meta.name}</span>
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <p className="text-xs font-semibold text-slate-300">
                    Login Username di pojok kiri atas untuk membuka &amp; memakai skin dadu gacha.
                  </p>
                )}
              </div>
            </aside>
          )}

          {/* TAB: ATURAN MATCH */}
          {section === 'aturan' && (
            <aside className="pointer-events-auto max-h-[68dvh] w-full overflow-y-auto rounded-3xl border-2 border-white/30 bg-slate-950/90 p-3.5 shadow-2xl backdrop-blur-md short:mx-auto short:max-h-[calc(100dvh-5.2rem)] short:max-w-[54rem] short:p-3 sm:p-4 desk:mx-0 desk:max-h-[calc(100dvh-10.5rem)] desk:w-[430px]">
              <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2 short:mb-2 short:pb-1.5">
                <span className="font-display text-base font-extrabold text-amber-300">
                  Aturan &amp; Config Match
                </span>
                <button
                  type="button"
                  onClick={() => setSection('lobby')}
                  className="cursor-pointer rounded-full bg-white/10 px-2.5 py-1 text-xs font-extrabold text-slate-200 hover:bg-white/20"
                >
                  Tutup ✕
                </button>
              </div>
              <MatchConfigPanel
                config={activeMatchConfig}
                readOnly={inWaitingRoom ? !isHost || showSavedSeatMode : false}
                onChange={(patch) =>
                  inWaitingRoom ? setOnlineGameConfig(patch) : updateLocalConfig(patch)
                }
              />
            </aside>
          )}

          {/* TAB: LIVE MATCH & SESI TERSIMPAN */}
          {section === 'sesi' && (
            <aside className="pointer-events-auto max-h-[68dvh] w-full space-y-4 overflow-y-auto rounded-3xl border-2 border-white/30 bg-slate-950/90 p-3.5 shadow-2xl backdrop-blur-md short:mx-auto short:max-h-[calc(100dvh-5.2rem)] short:max-w-[54rem] short:p-3 sm:p-4 desk:mx-0 desk:max-h-[calc(100dvh-10.5rem)] desk:w-[460px]">
              {/* SECTION 1: PUBLIC LIVE MATCHES (SPECTATOR / WATCH ONLY — NO LOGIN REQUIRED, STRICT READ-ONLY) */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <div>
                    <div className="flex items-center gap-1.5 font-display text-base font-extrabold text-sky-300">
                      <Radio className="h-4 w-4 animate-pulse text-rose-400" />
                      <span>Pertandingan Live (Tonton)</span>
                    </div>
                    <div className="text-[11px] font-semibold text-slate-300">
                      Tonton match yang sedang berjalan secara langsung (read-only, tanpa perlu login).
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <GamePillButton
                      tone="slate"
                      onClick={() => void refreshLiveRooms()}
                      className="rounded-xl px-2 py-1 text-[11px]"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${liveRoomsLoading ? 'animate-spin' : ''}`}
                      />
                    </GamePillButton>
                    <button
                      type="button"
                      onClick={() => setSection('lobby')}
                      className="cursor-pointer rounded-full bg-white/10 px-2.5 py-1 text-xs font-extrabold text-slate-200 hover:bg-white/20"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                {liveRoomsLoading && liveRooms.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 py-4 text-xs font-bold text-slate-300">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Mencari pertandingan live...
                  </div>
                ) : liveRooms.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 bg-slate-900/65 px-4 py-4 text-center text-xs font-semibold text-slate-400">
                    Belum ada pertandingan online yang sedang berlangsung saat ini.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {liveRooms.map((room) => {
                      const mapLabel =
                        room.boardPreset === 'jateng_56'
                          ? 'Jawa Tengah'
                          : room.boardPreset === 'mega_56'
                            ? 'Tropical 56'
                            : 'Klasik 40'
                      return (
                        <div
                          key={room.roomId}
                          className="rounded-2xl border border-sky-400/30 bg-slate-900/85 p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-black text-rose-300">
                                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" />
                                  LIVE
                                </span>
                                <span className="font-mono text-xs font-extrabold text-sky-200">
                                  #{room.roomId}
                                </span>
                                <GameBadge tone="sky">{mapLabel}</GameBadge>
                                <GameBadge tone="amber">Putaran #{room.turnNumber}</GameBadge>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] font-semibold text-slate-400">
                                <span>{room.playerCount} pemain ({room.humanCount} manusia)</span>
                                <span className="inline-flex items-center gap-1 text-sky-300">
                                  <Eye className="h-3 w-3" />
                                  {room.spectatorCount} menonton
                                </span>
                              </div>
                            </div>

                            <GameButton
                              variant="blue"
                              size="sm"
                              disabled={onlineConnecting}
                              onClick={() => {
                                setSection('lobby')
                                void spectateOnlineRoomByCode(room.roomId)
                              }}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              TONTON
                            </GameButton>
                          </div>

                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {room.players.map((p, idx) => (
                              <span
                                key={`${room.roomId}-${idx}-${p.name}`}
                                className={`inline-flex items-center gap-1 rounded-lg border border-white/10 bg-slate-950 px-2 py-0.5 text-[10px] font-bold ${
                                  p.bankrupt ? 'text-slate-500 line-through' : 'text-slate-200'
                                }`}
                              >
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: p.color }}
                                />
                                <span className="max-w-[100px] truncate">{p.name}</span>
                                {p.isBot && <span className="text-[9px] text-sky-300">BOT</span>}
                              </span>
                            ))}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* SECTION 2: PRIVATE SAVED SESSIONS (STRICT AUTH & HOST/PARTICIPANT PERMISSIONS) */}
              <div className="space-y-2.5 border-t border-white/15 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <div>
                  <div className="flex items-center gap-1.5 font-display text-base font-extrabold text-emerald-300">
                    <Save className="h-4 w-4" />
                    <span>Sesi Tersimpan (Lanjut Lain Hari)</span>
                  </div>
                  <div className="text-[11px] font-semibold text-slate-300">
                    Lanjutkan game multiplayer yang sebelumnya disimpan &amp; dijeda.
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {accountProfile && (
                    <>
                      <input
                        ref={uploadInputRef}
                        type="file"
                        accept=".json,application/json"
                        onChange={(e) => void handleUploadSaveFile(e)}
                        className="hidden"
                      />
                      <GamePillButton
                        tone="sky"
                        onClick={() => uploadInputRef.current?.click()}
                        className="rounded-xl px-2.5 py-1 text-[11px]"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Upload
                      </GamePillButton>
                      <GamePillButton
                        tone="slate"
                        onClick={() => void refreshSavedSessions()}
                        className="rounded-xl px-2 py-1 text-[11px]"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${savedSessionsLoading ? 'animate-spin' : ''}`}
                        />
                      </GamePillButton>
                    </>
                  )}
                </div>
              </div>

              {!accountProfile ? (
                <div className="space-y-3 rounded-2xl border border-amber-400/35 bg-slate-900/80 px-4 py-6 text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-500/15 text-amber-300">
                    <Lock className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <div className="font-display text-sm font-extrabold text-amber-200">
                      Login untuk Melihat Sesi Kamu
                    </div>
                    <p className="text-xs font-semibold text-slate-400">
                      Sesi tersimpan bersifat pribadi dan hanya muncul untuk akun yang ikut bermain di room tersebut.
                    </p>
                  </div>
                  <GameButton
                    variant="gold"
                    size="sm"
                    onClick={() => {
                      setTab('online')
                      setSection('lobby')
                    }}
                  >
                    Masuk ke Akun
                  </GameButton>
                </div>
              ) : savedSessionsLoading && savedSessions.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-6 text-xs font-bold text-slate-300">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Memuat sesi tersimpan...
                </div>
              ) : savedSessions.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-6 text-center text-xs font-semibold text-slate-400">
                  Belum ada sesi tersimpan untuk akun <span className="font-extrabold text-sky-300">@{accountProfile.username}</span>.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {savedSessions.map((save) => {
                    const isSaveHost = Boolean(
                      save.hostUsername &&
                        accountProfile.username.toLowerCase() === save.hostUsername.toLowerCase(),
                    )
                    return (
                    <div
                      key={save.saveId}
                      className="rounded-2xl border border-white/15 bg-slate-900/85 p-3"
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
                                Aktif (#{save.activeRoomId})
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
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-slate-400">
                            <span>{new Date(save.updatedAt).toLocaleString('id-ID')}</span>
                            {save.hostUsername && (
                              <span className="inline-flex items-center gap-0.5 text-amber-300/90">
                                • <Crown className="h-2.5 w-2.5" /> Host: @{save.hostUsername}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {save.activeRoomId && !save.activePaused ? (
                            <GameButton
                              variant="blue"
                              size="sm"
                              disabled={onlineConnecting || !accountProfile}
                              onClick={() => {
                                setSection('lobby')
                                void joinOnlineRoomByCode(save.activeRoomId!, {
                                  name: activeOnlineName.trim() || 'Pemain',
                                  color: onlineColor,
                                  token: onlineToken,
                                  diceSkin: activeOnlineDiceSkin,
                                })
                              }}
                            >
                              GABUNG
                            </GameButton>
                          ) : (
                            <GameButton
                              variant="gold"
                              size="sm"
                              disabled={onlineConnecting || !accountProfile}
                              onClick={() => {
                                setSection('lobby')
                                void createResumedOnlineRoom(save.saveId, {
                                  name: activeOnlineName.trim() || 'Host',
                                  color: onlineColor,
                                  token: onlineToken,
                                  diceSkin: activeOnlineDiceSkin,
                                })
                              }}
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
                            className="cursor-pointer rounded-xl border border-white/15 bg-slate-800 p-2 text-sky-300 hover:bg-slate-700 disabled:opacity-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          {isSaveHost && (
                            <button
                              type="button"
                              title="Hapus sesi (Khusus Host)"
                              onClick={() => void deleteSavedSessionById(save.saveId)}
                              className="cursor-pointer rounded-xl border border-white/15 bg-slate-800 p-2 text-rose-300 hover:bg-rose-950"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {save.players.map((p) => (
                          <span
                            key={p.playerId}
                            className={`inline-flex items-center gap-1 rounded-lg border border-white/10 bg-slate-950 px-2 py-0.5 text-[10px] font-bold ${
                              p.bankrupt ? 'text-slate-500 line-through' : 'text-slate-200'
                            }`}
                          >
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: p.color }}
                            />
                            <span className="max-w-[100px] truncate">{p.name}</span>
                            <span className="shrink-0 text-amber-300">${p.cash}</span>
                            <span className="shrink-0 text-sky-300">🏠{p.propertyCount}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )})}
                </div>
              )}
              </div>
            </aside>
          )}
        </div>

        {/* BOTTOM DOCK (Fall Guys Left Info Strip + Big Iconic Bottom-Right PLAY / READY CTA!) */}
        <footer className="pointer-events-none flex flex-none flex-wrap items-end justify-between gap-2 pt-1 short:pt-0.5 desk:pt-2">
          <div className="pointer-events-auto hidden items-center gap-2 rounded-full border border-white/25 bg-slate-950/70 px-3.5 py-1.5 text-[11px] font-bold text-sky-100 backdrop-blur-md sm:flex short:hidden">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            <span>Klik karakter di panggung 3D untuk edit • Kembar = Bonus Lempar</span>
          </div>

          <div className="pointer-events-auto ml-auto flex w-full flex-col items-stretch gap-1.5 short:w-[20.5rem] short:flex-col short:items-stretch short:gap-1.5 desk:w-[356px] desk:flex-col desk:gap-2">
            {((!inWaitingRoom && tab === 'local') || (inWaitingRoom && !isPlayingReclaim)) && (
              <div className={section === 'lobby' ? 'block' : 'hidden desk:block'}>
                <BoardPresetSelector
                  compact
                  boardPreset={activeMatchConfig.boardPreset ?? 'standard_40'}
                  readOnly={inWaitingRoom ? !isHost || showSavedSeatMode : false}
                  onSelect={(preset) => {
                    const patch = {
                      boardPreset: preset,
                      ...getPresetEconomyDefaults(preset),
                    }
                    if (inWaitingRoom) {
                      setOnlineGameConfig(patch)
                    } else {
                      updateLocalConfig(patch)
                    }
                  }}
                />
              </div>
            )}

            {inWaitingRoom ? (
              isPlayingReclaim ? (
                <div className="w-full rounded-2xl border-2 border-amber-300/75 bg-slate-950/90 px-4 py-2.5 text-center text-xs font-extrabold text-amber-200 shadow-2xl short:w-auto desk:py-3">
                  Klik salah satu kursi terputus lalu pilih Ambil Kursi!
                </div>
              ) : isHost ? (
                <button
                  type="button"
                  disabled={
                    onlineIsResumedRoom
                      ? visibleSeats.every((s) => s.sessionId === null)
                      : filledSeatCount < 2 || !onlineTeamValid
                  }
                  onClick={() => {
                    if (isMobileLandscape && fsSupported && !isFullscreen) {
                      void enterFullscreen()
                    }
                    if (onlineIsResumedRoom) {
                      resumeOnlineMatch()
                    } else {
                      if (onlineName.trim()) {
                        updateOnlineProfile({ name: onlineName.trim() })
                      }
                      startOnlineGame()
                    }
                  }}
                  className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl border-2 border-white bg-gradient-to-b from-yellow-300 via-amber-400 to-orange-500 px-5 py-3 font-display text-base font-black tracking-wide text-slate-950 shadow-[0_5px_0_#b45309,0_12px_26px_rgba(0,0,0,0.45)] transition hover:-translate-y-0.5 hover:brightness-105 active:translate-y-1 disabled:cursor-not-allowed disabled:opacity-50 short:w-auto short:px-5 short:py-2.5 short:text-sm desk:gap-3 desk:px-7 desk:py-3.5 desk:text-lg"
                >
                  <Play className="h-5 w-5 fill-current desk:h-6 desk:w-6" />
                  <span>{onlineIsResumedRoom ? 'LANJUTKAN GAME!' : 'MULAI PERTANDINGAN!'}</span>
                </button>
              ) : (
                <div className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-sky-300/80 bg-sky-600/90 px-5 py-3 font-display text-xs font-black text-white shadow-[0_5px_0_#075985] short:w-auto short:py-2.5 desk:px-6 desk:py-3.5 desk:text-sm">
                  <Loader2 className="h-4 w-4 animate-spin desk:h-5 desk:w-5" />
                  <span>
                    {onlineIsResumedRoom
                      ? 'MENUNGGU HOST LANJUT...'
                      : 'MENUNGGU HOST MULAI...'}
                  </span>
                </div>
              )
            ) : tab === 'online' ? (
              <button
                type="button"
                onClick={() => {
                  setSection(section === 'kostum' ? 'lobby' : 'kostum')
                  setMobilePanelOpen(true)
                }}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-white bg-gradient-to-b from-cyan-400 to-sky-600 px-5 py-3 font-display text-sm font-black tracking-wide text-white shadow-[0_5px_0_#0369a1,0_12px_26px_rgba(0,0,0,0.45)] transition hover:-translate-y-0.5 hover:brightness-105 active:translate-y-1 short:w-auto short:py-2.5 desk:gap-2.5 desk:px-6 desk:py-3.5 desk:text-base"
              >
                <Shirt className="h-4 w-4 desk:h-5 desk:w-5" />
                <span>{section === 'kostum' ? 'KEMBALI KE LOBI' : 'KOSTUM & DADU'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!localTeamValid}
                onClick={() => {
                  if (isMobileLandscape && fsSupported && !isFullscreen) {
                    void enterFullscreen()
                  }
                  startGame(
                    activeSetups.map((s, i) => ({
                      ...s,
                      name: s.name.trim() || `Pemain ${i + 1}`,
                      diceSkin: i === 0 ? activeOnlineDiceSkin : DEFAULT_DICE_SKIN,
                    })),
                    localConfig,
                  )
                }}
                className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl border-2 border-white bg-gradient-to-b from-yellow-300 via-amber-400 to-orange-500 px-6 py-3 font-display text-lg font-black tracking-wide text-slate-950 shadow-[0_5px_0_#b45309,0_12px_26px_rgba(0,0,0,0.45)] transition hover:-translate-y-0.5 hover:brightness-105 active:translate-y-1 disabled:cursor-not-allowed disabled:opacity-50 short:w-auto short:px-5 short:py-2.5 short:text-base desk:gap-3 desk:px-8 desk:py-3.5 desk:text-xl"
              >
                <Play className="h-5 w-5 fill-current desk:h-6 desk:w-6" />
                <span>MAIN SEKARANG!</span>
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  )
}

export function VictoryModal() {
  const game = useGameStore((s) => s.game)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const onlineVictoryGacha = useGameStore((s) => s.onlineVictoryGacha)
  const accountProfile = useGameStore((s) => s.accountProfile)
  const triggerVictoryGachaSpin = useGameStore((s) => s.triggerVictoryGachaSpin)
  const equipAccountDiceSkin = useGameStore((s) => s.equipAccountDiceSkin)
  const startGame = useGameStore((s) => s.startGame)
  const returnToLobby = useGameStore((s) => s.returnToLobby)
  const leaveOnlineRoom = useGameStore((s) => s.leaveOnlineRoom)

  const [spinRevealId, setSpinRevealId] = useState<DiceSkinId | null>(null)
  const [revealDoneForMatchId, setRevealDoneForMatchId] = useState<string | null>(null)
  const [equippedJustNow, setEquippedJustNow] = useState(false)

  useEffect(() => {
    setEquippedJustNow(false)
    setRevealDoneForMatchId(null)
    setSpinRevealId(null)
  }, [onlineVictoryGacha?.matchId])

  const open = game.phase === 'game_over' && Boolean(game.winnerId)
  const [peekingPodium, setPeekingPodium] = useState(false)

  useEffect(() => {
    if (!open) setPeekingPodium(false)
  }, [open])

  const matchTitleAwards = useMemo(
    () => (open ? computeMatchTitles(game) : {}),
    [open, game],
  )
  const winner = game.players.find((p) => p.id === game.winnerId)
  const isTeamWin = Boolean(game.config.teamMode && game.winnerTeamId)
  const winningTeamMembers = isTeamWin
    ? game.players.filter((p) => p.teamId === game.winnerTeamId)
    : winner
      ? [winner]
      : []
  const sorted = [...game.players].sort((a, b) => {
    if (isTeamWin) {
      const aWin = a.teamId === game.winnerTeamId ? 1 : 0
      const bWin = b.teamId === game.winnerTeamId ? 1 : 0
      if (aWin !== bWin) return bWin - aWin
    }
    if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1
    return b.cash - a.cash
  })

  const gachaEntries = onlineVictoryGacha?.entries ?? []
  const myGachaEntry =
    playMode === 'online' && localPlayerId
      ? gachaEntries.find((e) => e.playerId === localPlayerId) ?? null
      : null
  const activeDisplayEntry =
    myGachaEntry ??
    gachaEntries.find((e) => e.status === 'revealed') ??
    gachaEntries[0] ??
    null

  const isWinnerClient = Boolean(
    playMode === 'online' &&
      onlineVictoryGacha &&
      localPlayerId &&
      (myGachaEntry
        ? true
        : localPlayerId === onlineVictoryGacha.winnerPlayerId),
  )
  const effectiveStatus = activeDisplayEntry?.status ?? onlineVictoryGacha?.status ?? 'complete'
  const effectiveUsername =
    activeDisplayEntry?.username ?? onlineVictoryGacha?.winnerUsername ?? ''
  const effectiveUnlockedId =
    activeDisplayEntry?.unlockedDiceId ?? onlineVictoryGacha?.unlockedDiceId ?? null
  const effectiveEligible = activeDisplayEntry?.eligible ?? onlineVictoryGacha?.eligible ?? false

  useEffect(() => {
    if (effectiveStatus !== 'revealed' || !effectiveUnlockedId || !onlineVictoryGacha?.matchId) {
      return
    }
    const key = `${onlineVictoryGacha.matchId}:${effectiveUsername}`
    if (revealDoneForMatchId === key) return

    let idx = 0
    const spinInterval = setInterval(() => {
      idx = (idx + 1) % GACHA_DICE_SKINS.length
      setSpinRevealId(GACHA_DICE_SKINS[idx].id)
    }, 105)

    const finishTimer = setTimeout(() => {
      clearInterval(spinInterval)
      setSpinRevealId(effectiveUnlockedId)
      setRevealDoneForMatchId(key)
    }, 2000)

    return () => {
      clearInterval(spinInterval)
      clearTimeout(finishTimer)
    }
  }, [onlineVictoryGacha?.matchId, effectiveStatus, effectiveUnlockedId, effectiveUsername, revealDoneForMatchId])

  const revealKey = onlineVictoryGacha?.matchId
    ? `${onlineVictoryGacha.matchId}:${effectiveUsername}`
    : ''
  const isRevealing = Boolean(
    effectiveStatus === 'revealed' && effectiveUnlockedId && revealDoneForMatchId !== revealKey,
  )
  const isRevealFinished = Boolean(
    effectiveStatus === 'revealed' && effectiveUnlockedId && revealDoneForMatchId === revealKey,
  )
  const displayGachaSkinId = isRevealing
    ? (spinRevealId ?? GACHA_DICE_SKINS[0].id)
    : effectiveUnlockedId
  const displayGachaMeta = displayGachaSkinId ? getDiceSkinMeta(displayGachaSkinId) : null

  if (open && peekingPodium) {
    return (
      <div className="pointer-events-auto fixed bottom-6 left-1/2 z-50 -translate-x-1/2">
        <GameButton variant="gold" size="md" onClick={() => setPeekingPodium(false)}>
          <Trophy className="h-4 w-4" />
          TAMPILKAN HASIL &amp; MAIN LAGI
        </GameButton>
      </div>
    )
  }

  return (
    <GameModal open={open} maxWidthClass="max-w-md" zIndexClass="z-50">
      <GamePanel glow="gold" className="max-h-[90dvh] overflow-y-auto p-5 text-center sm:p-6">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-amber-200 bg-gradient-to-b from-yellow-300 to-amber-500 text-slate-950 shadow-lg">
          <Trophy className="h-8 w-8" />
        </div>

        <h2 className="mt-2.5 font-display text-2xl font-extrabold text-amber-300 game-text-stroke">
          {isTeamWin && game.winnerTeamId
            ? `${TEAM_LABELS[game.winnerTeamId].toUpperCase()} MENANG!`
            : `${winner?.name} MENANG!`}
        </h2>
        <p className="mt-1 text-xs font-bold text-sky-200">
          {isTeamWin
            ? `Selamat untuk ${winningTeamMembers.map((m) => m.name).join(' & ')}!`
            : 'Taipan Tak Terkalahkan di PolyVille!'}
        </p>

        <div className="mt-3 flex justify-center">
          <GameButton
            variant="blue"
            size="sm"
            onClick={() => setPeekingPodium(true)}
            className="px-4"
          >
            <Sparkles className="h-4 w-4" />
            <span>LIHAT PODIUM JUARA 3D</span>
          </GameButton>
        </div>

        {/* Live End-of-Match Multiplayer Victory Gacha Showcase (Spectated by all!) */}
        {playMode === 'online' && onlineVictoryGacha && (
          <div className="mt-3.5 rounded-2xl border-2 border-amber-300/55 bg-slate-950/75 p-3.5 text-center">
            {onlineVictoryGacha.eligible ? (
              effectiveStatus === 'ready' ? (
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-0.5 text-[11px] font-black text-amber-300 uppercase">
                    <Gift className="h-3.5 w-3.5" />
                    Sesi Gacha Pemenang
                  </div>
                  {isWinnerClient && effectiveEligible ? (
                    <>
                      <p className="text-xs font-bold text-slate-200">
                        Seluruh pemain sedang menyaksikan! Buka Gacha Dadu kemenanganmu sekarang!
                      </p>
                      <GameButton
                        variant="gold"
                        size="md"
                        className="w-full"
                        onClick={triggerVictoryGachaSpin}
                      >
                        <Gift className="h-4 w-4" />
                        BUKA GACHA DADU!
                      </GameButton>
                    </>
                  ) : (
                    <p className="animate-pulse text-xs font-extrabold text-amber-200">
                      👀 Menunggu @{effectiveUsername} membuka Gacha Dadu kemenangan...
                    </p>
                  )}
                </div>
              ) : effectiveStatus === 'complete' ? (
                <div className="text-xs font-extrabold text-emerald-300">
                  🏆 Koleksi {DICE_SKINS.length}/{DICE_SKINS.length} Dadu @{effectiveUsername} sudah lengkap!
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-fuchsia-500/20 px-3 py-0.5 text-[11px] font-black text-amber-300 uppercase">
                    <Sparkles className="h-3.5 w-3.5" />
                    {isRevealing
                      ? `@${effectiveUsername} sedang mengundi dadu...`
                      : `👑 @${effectiveUsername} mendapatkan:`}
                  </div>
                  {displayGachaSkinId && displayGachaMeta && (
                    <div className="flex flex-col items-center">
                      <DicePreview3D
                        skinId={displayGachaSkinId}
                        spinFast={isRevealing}
                        className="h-28 w-28"
                      />
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="font-display text-base font-extrabold text-white">
                          {displayGachaMeta.name}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${
                            DICE_RARITY_META[displayGachaMeta.rarity].badgeClass
                          }`}
                        >
                          {DICE_RARITY_META[displayGachaMeta.rarity].label}
                        </span>
                      </div>
                      {isRevealFinished && isWinnerClient && (
                        <div className="mt-2">
                          <GameButton
                            variant="green"
                            size="sm"
                            disabled={
                              equippedJustNow ||
                              accountProfile?.equippedDice === displayGachaSkinId
                            }
                            onClick={() => {
                              void equipAccountDiceSkin(displayGachaSkinId).then((ok) => {
                                if (ok) setEquippedJustNow(true)
                              })
                            }}
                          >
                            <Check className="h-3.5 w-3.5" />
                            {equippedJustNow ||
                            accountProfile?.equippedDice === displayGachaSkinId
                              ? 'DADU TERPASANG!'
                              : 'PAKAI DADU INI'}
                          </GameButton>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            ) : (
              <p className="text-[11px] font-bold text-slate-300">
                {onlineVictoryGacha.reason ?? 'Pertandingan selesai.'}
              </p>
            )}

            {gachaEntries.length > 1 && (
              <div className="mt-2.5 space-y-1 border-t border-white/10 pt-2 text-left text-[11px]">
                {gachaEntries.map((ent) => {
                  const unlockedMeta = ent.unlockedDiceId
                    ? getDiceSkinMeta(ent.unlockedDiceId)
                    : null
                  return (
                    <div
                      key={ent.playerId}
                      className="flex items-center justify-between rounded-lg bg-slate-900/80 px-2 py-1"
                    >
                      <span className="font-extrabold text-slate-200">@{ent.username}</span>
                      <span className="font-bold text-amber-300">
                        {ent.status === 'ready'
                          ? 'Menunggu spin...'
                          : unlockedMeta
                            ? `🎲 ${unlockedMeta.name}`
                            : 'Koleksi lengkap'}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {playMode === 'local' && (
          <p className="mt-2 text-[11px] font-semibold text-slate-400">
            Mode Lokal / vs Bot: kemenangan tidak dihitung ke Leaderboard &amp; Gacha Multiplayer.
          </p>
        )}

        <div className="mt-4 space-y-2 text-left">
          {sorted.map((p, i) => {
            const award = matchTitleAwards[p.id]
            const matchTitleMeta = getPlayerTitleMeta(award?.titleId)
            const careerTitleMeta = getPlayerTitleMeta(p.careerTitle)
            return (
              <div
                key={p.id}
                className="rounded-xl border border-white/10 bg-slate-900/80 px-3 py-2 text-xs font-bold"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="shrink-0 text-amber-300">#{i + 1}</span>
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
                    {isTeamWin && p.teamId && (
                      <span className="shrink-0 rounded bg-white/10 px-1 text-[9px] font-black text-amber-200">
                        {TEAM_LABELS[p.teamId]}
                      </span>
                    )}
                    <span className={`truncate ${p.bankrupt ? 'text-slate-400 line-through' : 'text-white'}`}>
                      {p.name}
                    </span>
                  </div>
                  <span className={`shrink-0 ${p.bankrupt ? 'text-rose-400' : 'text-emerald-300'}`}>
                    {p.bankrupt ? 'BANGKRUT' : `$${p.cash.toLocaleString()}`}
                  </span>
                </div>
                {(matchTitleMeta || careerTitleMeta) && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-6">
                    {matchTitleMeta && (
                      <span
                        title={matchTitleMeta.tagline}
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black ${matchTitleMeta.badgeClass}`}
                      >
                        <span>{matchTitleMeta.emoji}</span>
                        <span>{matchTitleMeta.label}</span>
                      </span>
                    )}
                    {award?.reason && (
                      <span className="text-[10px] font-semibold text-slate-400">
                        {award.reason}
                      </span>
                    )}
                    {careerTitleMeta && careerTitleMeta.id !== matchTitleMeta?.id && (
                      <span
                        title={`Gelar tetap dari rekap rata-rata main: ${careerTitleMeta.label}`}
                        className="inline-flex items-center gap-0.5 rounded-full border border-white/15 bg-slate-950/70 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-300"
                      >
                        Rekap: {careerTitleMeta.emoji} {careerTitleMeta.label}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )
          })}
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
                    teamId: p.teamId,
                    token: p.token,
                    diceSkin: p.diceSkin,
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
