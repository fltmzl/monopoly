import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertTriangle,
  BatteryCharging,
  Bell,
  Camera,
  Check,
  Eye,
  EyeOff,
  FastForward,
  Home,
  KeyRound,
  Loader2,
  Monitor,
  Music,
  Settings,
  Shield,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { soundFX } from '../audio/soundEffects'
import { useGameStore } from '../store/gameStore'
import type { CameraMode, GraphicsQuality } from '../store/gameStore'
import { GameButton, GameModal, GamePanel } from './components'

const QUALITY_OPTIONS: { value: GraphicsQuality; label: string; desc: string }[] = [
  { value: 'low', label: 'Rendah', desc: 'Tanpa bayangan & DPR 1x (FPS maksimal)' },
  { value: 'medium', label: 'Sedang', desc: 'Bayangan 1024px & DPR 1.5x (Seimbang)' },
  { value: 'high', label: 'Tinggi', desc: 'Bayangan tajam 2048px & DPR 2x' },
]

const CAMERA_OPTIONS: { value: CameraMode; label: string }[] = [
  { value: 'free', label: 'Bebas' },
  { value: 'tpp', label: 'TPP' },
  { value: 'action', label: 'Fokus Aksi' },
  { value: 'iso', label: 'Isometrik' },
]

export function SettingsModal() {
  const open = useGameStore((s) => s.settingsModalOpen)
  const setOpen = useGameStore((s) => s.setSettingsModalOpen)
  const graphicsQuality = useGameStore((s) => s.graphicsQuality)
  const setGraphicsQuality = useGameStore((s) => s.setGraphicsQuality)
  const batterySaver = useGameStore((s) => s.batterySaver)
  const setBatterySaver = useGameStore((s) => s.setBatterySaver)
  const animationSpeed = useGameStore((s) => s.animationSpeed)
  const setAnimationSpeed = useGameStore((s) => s.setAnimationSpeed)
  const cameraMode = useGameStore((s) => s.cameraMode)
  const setCameraMode = useGameStore((s) => s.setCameraMode)
  const soundMuted = useGameStore((s) => s.soundMuted)
  const toggleSound = useGameStore((s) => s.toggleSound)
  const bgmMuted = useGameStore((s) => s.bgmMuted)
  const toggleBgm = useGameStore((s) => s.toggleBgm)
  const screen = useGameStore((s) => s.screen)
  const playMode = useGameStore((s) => s.playMode)
  const returnToLobby = useGameStore((s) => s.returnToLobby)
  const leaveOnlineRoom = useGameStore((s) => s.leaveOnlineRoom)

  const accountProfile = useGameStore((s) => s.accountProfile)
  const accountLoading = useGameStore((s) => s.accountLoading)
  const accountError = useGameStore((s) => s.accountError)
  const updateAccountPassword = useGameStore((s) => s.updateAccountPassword)
  const deleteAccountSession = useGameStore((s) => s.deleteAccountSession)
  const clearAccountError = useGameStore((s) => s.clearAccountError)

  const [passwordFormOpen, setPasswordFormOpen] = useState(false)
  const [currentPasswordInput, setCurrentPasswordInput] = useState('')
  const [newPasswordInput, setNewPasswordInput] = useState('')
  const [confirmNewPasswordInput, setConfirmNewPasswordInput] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const [passwordSuccessMsg, setPasswordSuccessMsg] = useState<string | null>(null)

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('')

  useEffect(() => {
    if (!open) {
      setPasswordFormOpen(false)
      setCurrentPasswordInput('')
      setNewPasswordInput('')
      setConfirmNewPasswordInput('')
      setShowPassword(false)
      setLocalError(null)
      setPasswordSuccessMsg(null)
      setDeleteConfirmOpen(false)
      setDeleteConfirmInput('')
      clearAccountError()
    }
  }, [open, clearAccountError])

  const showLobbyAccountControls = screen === 'lobby' && Boolean(accountProfile)
  const requiresCurrentPassword = Boolean(
    accountProfile?.hasPassword && !accountProfile?.mustChangePassword,
  )
  const deleteUsernameMatches = Boolean(
    accountProfile &&
      deleteConfirmInput.trim().toLowerCase() === accountProfile.username.toLowerCase(),
  )

  return (
    <>
      <GameModal
        open={open}
        maxWidthClass="max-w-md short:max-w-[44rem]"
        zIndexClass="z-50"
        onBackdropClick={() => {
          if (!deleteConfirmOpen) setOpen(false)
        }}
      >
        <GamePanel className="flex min-h-0 flex-1 flex-col overflow-hidden p-0 text-white">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-slate-950/85 px-4 py-3 sm:px-5 sm:py-3.5 short:px-3.5 short:py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/60 bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow short:h-8 short:w-8">
                <Settings className="h-5 w-5 short:h-4 short:w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate font-display text-base font-extrabold text-white sm:text-lg short:text-base">
                  Pengaturan Game
                </h2>
                <p className="truncate text-[0.6875rem] font-semibold text-slate-300">
                  Sesuaikan grafis, kecepatan animasi, dan audio.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="shrink-0 cursor-pointer rounded-xl border border-white/20 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto overscroll-contain p-4 sm:p-5 short:space-y-2.5 short:p-3.5">

          <div className="space-y-4 short:grid short:grid-cols-2 short:gap-2.5 short:space-y-0">
            {/* Graphics Quality */}
            <div className="space-y-2 rounded-2xl border border-white/10 bg-slate-950/60 p-3.5 short:p-2.5">
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold tracking-wider text-sky-200 uppercase">
                <div className="flex items-center gap-1.5">
                  <Monitor className="h-4 w-4 text-sky-300" />
                  <span>Kualitas Grafis 3D</span>
                </div>
                {batterySaver && (
                  <span className="rounded-full border border-emerald-400/50 bg-emerald-500/20 px-2 py-0.5 text-[9.5px] font-black text-emerald-200">
                    ⚡ Mode Hemat Aktif
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2 short:gap-1.5">
                {QUALITY_OPTIONS.map((opt) => {
                  const active = !batterySaver && graphicsQuality === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        if (batterySaver) setBatterySaver(false)
                        setGraphicsQuality(opt.value)
                      }}
                      className={`cursor-pointer rounded-xl border-2 px-2 py-2 font-display text-xs font-bold transition short:py-1.5 ${
                        active
                          ? 'border-amber-300 bg-amber-400 text-slate-950 shadow'
                          : batterySaver
                            ? 'border-white/10 bg-slate-900/60 text-slate-400 hover:border-white/25 hover:text-slate-200'
                            : 'border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
              <p className="text-[0.6875rem] font-semibold text-slate-400">
                {batterySaver
                  ? 'Mode Hemat aktif: 30 FPS, DPR 1x, tanpa bayangan & blur kaca. Klik Rendah/Sedang/Tinggi untuk kembali ke mode normal.'
                  : QUALITY_OPTIONS.find((q) => q.value === graphicsQuality)?.desc}
              </p>

              {/* Mode Hemat Baterai (30 FPS + Kurangi Blur & Partikel) */}
              <div className="mt-2 flex items-center justify-between gap-2.5 rounded-xl border border-emerald-400/30 bg-emerald-950/30 px-2.5 py-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-emerald-200">
                    <BatteryCharging className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                    <span>Mode Hemat Baterai (30 FPS)</span>
                  </div>
                  <p className="mt-0.5 text-[10px] leading-snug font-semibold text-slate-300">
                    Otomatis aktif di HP. Batasi 30 FPS, matikan blur kaca &amp; kurangi partikel agar device lebih adem.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={batterySaver}
                  onClick={() => setBatterySaver(!batterySaver)}
                  className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full border transition ${
                    batterySaver
                      ? 'border-emerald-300 bg-emerald-500'
                      : 'border-white/20 bg-slate-800'
                  }`}
                >
                  <span
                    className={`block h-4.5 w-4.5 rounded-full bg-white shadow transition-transform ${
                      batterySaver ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Animation Speed & Camera */}
            <div className="grid grid-cols-2 gap-3 short:gap-2">
              <div className="space-y-2 rounded-2xl border border-white/10 bg-slate-950/60 p-3 short:p-2.5">
                <div className="flex items-center gap-1.5 text-[0.6875rem] font-extrabold text-amber-200 uppercase">
                  <FastForward className="h-3.5 w-3.5 text-amber-300" />
                  <span>Kecepatan</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 short:grid-cols-1">
                  {([1, 2] as const).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setAnimationSpeed(spd)}
                      className={`cursor-pointer rounded-xl border py-1.5 font-display text-xs font-extrabold transition short:py-1 ${
                        animationSpeed === spd
                          ? 'border-emerald-300 bg-emerald-500 text-slate-950 shadow'
                          : 'border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      {spd}x {spd === 2 ? 'Cepat' : 'Normal'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 rounded-2xl border border-white/10 bg-slate-950/60 p-3 short:p-2.5">
                <div className="flex items-center gap-1.5 text-[0.6875rem] font-extrabold text-sky-200 uppercase">
                  <Camera className="h-3.5 w-3.5 text-sky-300" />
                  <span>Kamera</span>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {CAMERA_OPTIONS.map((cam) => (
                    <button
                      key={cam.value}
                      type="button"
                      onClick={() => setCameraMode(cam.value)}
                      className={`cursor-pointer rounded-lg border py-1.5 text-[0.625rem] font-extrabold transition short:py-1 ${
                        cameraMode === cam.value
                          ? 'border-sky-300 bg-sky-400 text-slate-950 shadow'
                          : 'border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Audio Controls */}
            <div className="space-y-2 rounded-2xl border border-white/10 bg-slate-950/60 p-3.5 short:col-span-2 short:flex short:items-center short:justify-between short:gap-3 short:space-y-0 short:p-2.5">
              <div className="shrink-0 text-xs font-extrabold tracking-wider text-emerald-200 uppercase">
                Audio &amp; Musik
              </div>
              <div className="grid grid-cols-2 gap-2 short:flex-1">
                <button
                  type="button"
                  onClick={toggleBgm}
                  className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition short:py-1.5 ${
                    !bgmMuted
                      ? 'border-emerald-300/70 bg-emerald-500/20 text-emerald-200'
                      : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                  }`}
                >
                  <Music className="h-4 w-4" />
                  <span>Musik BGM: {bgmMuted ? 'Mati' : 'Nyala'}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleSound}
                  className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition short:py-1.5 ${
                    !soundMuted
                      ? 'border-sky-300/70 bg-sky-500/20 text-sky-200'
                      : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                  }`}
                >
                  {soundMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  <span>Efek SFX: {soundMuted ? 'Mati' : 'Nyala'}</span>
                </button>
              </div>
              {screen === 'lobby' && (
                <div className="grid grid-cols-2 gap-2 pt-1 short:w-full">
                  <button
                    type="button"
                    onClick={() => soundFX.playMentionPingPreview('default')}
                    className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-extrabold text-amber-200 transition hover:bg-amber-500/25 active:scale-95"
                  >
                    <Bell className="h-3.5 w-3.5 shrink-0" />
                    <span>Tes Notif Biasa</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => soundFX.playMentionPingPreview('keraton')}
                    className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-emerald-300/40 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-200 transition hover:bg-emerald-500/25 active:scale-95"
                  >
                    <Bell className="h-3.5 w-3.5 shrink-0" />
                    <span>Tes Notif Jateng</span>
                  </button>
                </div>
              )}
            </div>

            {/* Account Security (Lobby Only) */}
            {showLobbyAccountControls && accountProfile && (
              <div className="space-y-2.5 rounded-2xl border border-white/10 bg-slate-950/60 p-3.5 short:col-span-2 short:p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold tracking-wider text-amber-200 uppercase">
                    <Shield className="h-4 w-4 text-amber-300" />
                    <span>Keamanan Akun</span>
                  </div>
                  <span className="font-mono text-[11px] font-extrabold text-slate-300">
                    @{accountProfile.username}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      clearAccountError()
                      setLocalError(null)
                      setPasswordSuccessMsg(null)
                      setPasswordFormOpen((prev) => !prev)
                    }}
                    className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition short:py-1.5 ${
                      passwordFormOpen
                        ? 'border-sky-300 bg-sky-500/25 text-sky-100'
                        : 'border-sky-400/40 bg-sky-950/45 text-sky-200 hover:border-sky-300/70 hover:bg-sky-900/60'
                    }`}
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>Ganti Password</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      clearAccountError()
                      setLocalError(null)
                      setPasswordSuccessMsg(null)
                      setPasswordFormOpen(false)
                      setDeleteConfirmInput('')
                      setDeleteConfirmOpen(true)
                    }}
                    className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 border-rose-400/40 bg-rose-950/45 px-3 py-2 text-xs font-extrabold text-rose-200 transition hover:border-rose-300/70 hover:bg-rose-900/60 short:py-1.5"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>Hapus Akun</span>
                  </button>
                </div>

                {passwordSuccessMsg && (
                  <div className="flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-950/70 px-3 py-1.5 text-[11px] font-bold text-emerald-200">
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    <span>{passwordSuccessMsg}</span>
                  </div>
                )}

                {passwordFormOpen && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault()
                      setLocalError(null)
                      setPasswordSuccessMsg(null)
                      clearAccountError()
                      if (newPasswordInput.trim().length < 6) {
                        setLocalError('Password baru minimal 6 karakter.')
                        return
                      }
                      if (newPasswordInput !== confirmNewPasswordInput) {
                        setLocalError('Konfirmasi password baru tidak cocok.')
                        return
                      }
                      const ok = await updateAccountPassword({
                        currentPassword: requiresCurrentPassword ? currentPasswordInput : undefined,
                        newPassword: newPasswordInput,
                      })
                      if (ok) {
                        setCurrentPasswordInput('')
                        setNewPasswordInput('')
                        setConfirmNewPasswordInput('')
                        setPasswordFormOpen(false)
                        setPasswordSuccessMsg('Password berhasil diperbarui!')
                      }
                    }}
                    className="space-y-2 rounded-xl border border-sky-400/35 bg-slate-900/90 p-3"
                  >
                    {(localError || accountError) && (
                      <div className="rounded-lg border border-rose-300/40 bg-rose-950/80 px-2.5 py-1.5 text-[11px] font-bold text-rose-200">
                        {localError ?? accountError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {requiresCurrentPassword && (
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={currentPasswordInput}
                          onChange={(e) => {
                            setLocalError(null)
                            if (accountError) clearAccountError()
                            setCurrentPasswordInput(e.target.value)
                          }}
                          placeholder="Password saat ini..."
                          required
                          className="rounded-xl border border-white/20 bg-slate-950/90 px-2.5 py-1.5 text-xs font-bold text-white outline-none focus:border-sky-300 sm:col-span-2"
                        />
                      )}
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={newPasswordInput}
                        onChange={(e) => {
                          setLocalError(null)
                          if (accountError) clearAccountError()
                          setNewPasswordInput(e.target.value)
                        }}
                        placeholder="Password baru (min 6)..."
                        minLength={6}
                        required
                        className="rounded-xl border border-white/20 bg-slate-950/90 px-2.5 py-1.5 text-xs font-bold text-white outline-none focus:border-sky-300"
                      />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={confirmNewPasswordInput}
                        onChange={(e) => {
                          setLocalError(null)
                          if (accountError) clearAccountError()
                          setConfirmNewPasswordInput(e.target.value)
                        }}
                        placeholder="Ulangi password baru..."
                        minLength={6}
                        required
                        className="rounded-xl border border-white/20 bg-slate-950/90 px-2.5 py-1.5 text-xs font-bold text-white outline-none focus:border-sky-300"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold text-slate-300 hover:text-white"
                      >
                        {showPassword ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                        {showPassword ? 'Sembunyikan' : 'Lihat password'}
                      </button>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={accountLoading}
                          onClick={() => {
                            setPasswordFormOpen(false)
                            setLocalError(null)
                            clearAccountError()
                          }}
                          className="cursor-pointer rounded-xl border border-white/15 bg-slate-800 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-200 hover:bg-slate-700"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          disabled={accountLoading || !newPasswordInput || !confirmNewPasswordInput}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-emerald-300/60 bg-emerald-600 px-3 py-1.5 text-[11px] font-black text-white shadow transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          {accountLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <KeyRound className="h-3.5 w-3.5" />
                          )}
                          Simpan Password
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>

          <div
            className={
              screen === 'playing'
                ? 'space-y-2.5 short:grid short:grid-cols-2 short:gap-2.5 short:space-y-0'
                : ''
            }
          >
            <GameButton variant="slate" size="md" className="w-full" onClick={() => setOpen(false)}>
              TUTUP PENGATURAN
            </GameButton>

            {screen === 'playing' && (
              <div className="border-t border-white/10 pt-3 short:border-t-0 short:pt-0">
                <GameButton
                  variant="red"
                  size="md"
                  className="w-full"
                  onClick={() => {
                    setOpen(false)
                    if (playMode === 'online') {
                      void leaveOnlineRoom()
                    } else {
                      returnToLobby()
                    }
                  }}
                >
                  <Home className="h-4 w-4" />
                  <span>{playMode === 'online' ? 'KELUAR DARI ROOM' : 'KEMBALI KE LOBI'}</span>
                </GameButton>
              </div>
            )}
          </div>
          </div>
        </GamePanel>
      </GameModal>

      {deleteConfirmOpen &&
        showLobbyAccountControls &&
        accountProfile &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
            onClick={() => {
              if (accountLoading) return
              setDeleteConfirmOpen(false)
              setDeleteConfirmInput('')
              clearAccountError()
            }}
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={async (e) => {
                e.preventDefault()
                if (!deleteUsernameMatches || accountLoading) return
                const ok = await deleteAccountSession(deleteConfirmInput)
                if (ok) {
                  setDeleteConfirmOpen(false)
                  setDeleteConfirmInput('')
                  setOpen(false)
                }
              }}
              className="w-full max-w-md space-y-3.5 rounded-3xl border-2 border-rose-400/60 bg-slate-900 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-rose-400/40 bg-rose-500/20 text-rose-300">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-extrabold text-rose-200">
                      Konfirmasi Hapus Akun
                    </h3>
                    <p className="text-[11px] font-bold text-slate-400">
                      Tindakan ini permanen &amp; tidak bisa dibatalkan
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={accountLoading}
                  onClick={() => {
                    setDeleteConfirmOpen(false)
                    setDeleteConfirmInput('')
                    clearAccountError()
                  }}
                  className="cursor-pointer rounded-full bg-white/10 p-1.5 text-slate-300 hover:bg-white/20 hover:text-white disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="rounded-2xl border border-rose-400/30 bg-rose-950/45 px-3.5 py-2.5 text-xs leading-relaxed font-semibold text-rose-100">
                Kamu yakin ingin menghapus akun{' '}
                <span className="font-black text-white">@{accountProfile.username}</span>? Semua
                statistik menang, gelar, dan koleksi dadu akan dihapus permanen dari server.
              </div>

              {accountError && (
                <div className="rounded-xl border border-rose-300/45 bg-rose-950/80 px-3 py-2 text-xs font-bold text-rose-200">
                  {accountError}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-[11px] font-extrabold text-slate-300">
                  Ketik <span className="font-mono text-amber-300">{accountProfile.username}</span>{' '}
                  untuk konfirmasi:
                </label>
                <input
                  type="text"
                  autoFocus
                  maxLength={20}
                  value={deleteConfirmInput}
                  onChange={(e) => {
                    if (accountError) clearAccountError()
                    setDeleteConfirmInput(e.target.value)
                  }}
                  placeholder={`Ketik "${accountProfile.username}"...`}
                  className="w-full rounded-xl border border-rose-300/40 bg-slate-950/90 px-3 py-2 text-sm font-bold text-white outline-none focus:border-rose-400"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={accountLoading}
                  onClick={() => {
                    setDeleteConfirmOpen(false)
                    setDeleteConfirmInput('')
                    clearAccountError()
                  }}
                  className="cursor-pointer rounded-xl border border-white/15 bg-slate-800 px-3.5 py-2 text-xs font-extrabold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={!deleteUsernameMatches || accountLoading}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-300/60 bg-rose-600 px-4 py-2 text-xs font-black text-white shadow-lg transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {accountLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  Hapus Permanen
                </button>
              </div>
            </form>
          </div>,
          document.body,
        )}
    </>
  )
}
