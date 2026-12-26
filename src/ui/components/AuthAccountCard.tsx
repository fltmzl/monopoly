import { useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertTriangle,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trophy,
  UserPlus,
  X,
} from 'lucide-react'
import { DICE_SKINS, getPlayerTitleMeta, getTitleRecapSummary } from '../../engine'
import { useGameStore } from '../../store/gameStore'
import { GameBadge } from './GameBadge'
import { GameButton } from './GameButton'

export function AuthAccountCard({ compact = false }: { compact?: boolean }) {
  const accountProfile = useGameStore((s) => s.accountProfile)
  const accountLoading = useGameStore((s) => s.accountLoading)
  const accountError = useGameStore((s) => s.accountError)
  const registerAccountByUsername = useGameStore((s) => s.registerAccountByUsername)
  const loginAccountByUsername = useGameStore((s) => s.loginAccountByUsername)
  const updateAccountPassword = useGameStore((s) => s.updateAccountPassword)
  const logoutAccountSession = useGameStore((s) => s.logoutAccountSession)
  const deleteAccountSession = useGameStore((s) => s.deleteAccountSession)
  const clearAccountError = useGameStore((s) => s.clearAccountError)
  const setDiceCollectionOpen = useGameStore((s) => s.setDiceCollectionOpen)

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [usernameInput, setUsernameInput] = useState('')
  const [passwordInput, setPasswordInput] = useState('')
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)

  const [passwordFormOpen, setPasswordFormOpen] = useState(false)
  const [currentPasswordInput, setCurrentPasswordInput] = useState('')
  const [newPasswordInput, setNewPasswordInput] = useState('')
  const [confirmNewPasswordInput, setConfirmNewPasswordInput] = useState('')
  const [passwordSuccessMsg, setPasswordSuccessMsg] = useState<string | null>(null)

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('')

  if (accountProfile) {
    const dominantTitleMeta = getPlayerTitleMeta(accountProfile.dominantTitle)
    const recapItems = getTitleRecapSummary(accountProfile.titleCounts, 3)
    const recapTooltip =
      recapItems.length > 0
        ? `Rekap Gelar: ${recapItems
            .map((r) => {
              const m = getPlayerTitleMeta(r.titleId)
              return m ? `${m.emoji} ${m.label} (${r.count}x)` : ''
            })
            .filter(Boolean)
            .join(' • ')}`
        : undefined
    const deleteUsernameMatches =
      deleteConfirmInput.trim().toLowerCase() === accountProfile.username.toLowerCase()
    const needsPasswordAction = !accountProfile.hasPassword || accountProfile.mustChangePassword
    const showPasswordPanel = needsPasswordAction || passwordFormOpen
    const requiresCurrentPassword =
      accountProfile.hasPassword && !accountProfile.mustChangePassword

    return (
      <div className="space-y-2.5 rounded-2xl border border-emerald-400/45 bg-emerald-950/30 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
              <span className="truncate font-display text-sm font-extrabold text-white">
                @{accountProfile.username}
              </span>
              <GameBadge tone="emerald">TERDAFTAR</GameBadge>
              {dominantTitleMeta ? (
                <span
                  title={recapTooltip ?? dominantTitleMeta.tagline}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] leading-tight font-black tracking-wide ${dominantTitleMeta.badgeClass}`}
                >
                  <span className="inline-flex items-center text-[11px] leading-none">
                    {dominantTitleMeta.emoji}
                  </span>
                  <span>{dominantTitleMeta.label}</span>
                </span>
              ) : (
                <span
                  title="Belum punya gelar tetap — selesaikan 1 match multiplayer untuk dapat gelar!"
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-200/75 bg-gradient-to-r from-sky-500/90 to-indigo-600/90 px-2 py-0.5 text-[10px] leading-tight font-black tracking-wide text-white shadow-[0_0_8px_rgba(56,189,248,0.3)]"
                >
                  <span className="inline-flex items-center text-[11px] leading-none">✨</span>
                  <span>Rookie</span>
                </span>
              )}
            </div>
            {!compact && (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-300">
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Trophy className="h-3 w-3" />
                  {accountProfile.totalWins} Menang
                </span>
                <span>•</span>
                <span>{accountProfile.unlockedDice.length}/{DICE_SKINS.length} Dadu</span>
                {accountProfile.availableGachaTickets > 0 && (
                  <button
                    type="button"
                    onClick={() => setDiceCollectionOpen(true)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 shadow hover:bg-amber-300"
                  >
                    <Sparkles className="h-2.5 w-2.5" />
                    {accountProfile.availableGachaTickets} Gacha Siap!
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!needsPasswordAction && (
              <button
                type="button"
                title="Ganti password akun"
                onClick={() => {
                  clearAccountError()
                  setLocalError(null)
                  setPasswordSuccessMsg(null)
                  setDeleteConfirmOpen(false)
                  setPasswordFormOpen((prev) => !prev)
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-sky-400/35 bg-sky-950/60 px-2.5 py-1.5 text-[11px] font-extrabold text-sky-200 transition hover:border-sky-400/70 hover:bg-sky-900/80"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Password
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setDeleteConfirmOpen(false)
                setDeleteConfirmInput('')
                setPasswordFormOpen(false)
                setPasswordSuccessMsg(null)
                setLocalError(null)
                clearAccountError()
                void logoutAccountSession()
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-white/15 bg-slate-900/90 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-200 transition hover:border-amber-400/50 hover:text-amber-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
            <button
              type="button"
              title="Hapus akun ini secara permanen"
              onClick={() => {
                clearAccountError()
                setLocalError(null)
                setPasswordSuccessMsg(null)
                setPasswordFormOpen(false)
                setDeleteConfirmInput('')
                setDeleteConfirmOpen(true)
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-950/60 px-2.5 py-1.5 text-[11px] font-extrabold text-rose-200 transition hover:border-rose-400/70 hover:bg-rose-900/80"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus
            </button>
          </div>
        </div>

        {passwordSuccessMsg && (
          <div className="flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-950/70 px-3 py-1.5 text-[11px] font-bold text-emerald-200">
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>{passwordSuccessMsg}</span>
          </div>
        )}

        {showPasswordPanel && (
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
                setPasswordSuccessMsg('Password berhasil disimpan! Akunmu sekarang aman.')
              }
            }}
            className="space-y-2 rounded-xl border border-amber-400/45 bg-slate-950/75 p-2.5"
          >
            <div className="flex items-start gap-2 text-[11px] font-bold text-amber-200">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <span>
                {!accountProfile.hasPassword
                  ? 'Akun lamamu belum punya password. Pasang password sekarang supaya tidak bisa dipakai orang lain!'
                  : accountProfile.mustChangePassword
                    ? 'Kamu masuk pakai password sementara dari admin. Wajib buat password barumu sendiri sekarang!'
                    : 'Ganti password akun kamu (minimal 6 karakter).'}
              </span>
            </div>

            {(localError || accountError) && (
              <div className="rounded-lg border border-rose-300/40 bg-rose-950/80 px-2.5 py-1 text-[11px] font-bold text-rose-200">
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
                  className="rounded-xl border border-white/20 bg-slate-900/90 px-2.5 py-1.5 text-xs font-bold text-white outline-none focus:border-amber-300 sm:col-span-2"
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
                className="rounded-xl border border-white/20 bg-slate-900/90 px-2.5 py-1.5 text-xs font-bold text-white outline-none focus:border-amber-300"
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
                className="rounded-xl border border-white/20 bg-slate-900/90 px-2.5 py-1.5 text-xs font-bold text-white outline-none focus:border-amber-300"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold text-slate-300 hover:text-white"
              >
                {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showPassword ? 'Sembunyikan' : 'Lihat password'}
              </button>
              <div className="flex items-center gap-1.5">
                {!needsPasswordAction && (
                  <button
                    type="button"
                    disabled={accountLoading}
                    onClick={() => {
                      setPasswordFormOpen(false)
                      setLocalError(null)
                      clearAccountError()
                    }}
                    className="cursor-pointer rounded-xl border border-white/15 bg-slate-900 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-200 hover:bg-slate-800"
                  >
                    Batal
                  </button>
                )}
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

        {deleteConfirmOpen &&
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
                  <span className="font-black text-white">@{accountProfile.username}</span>?
                  Semua statistik menang, gelar, dan koleksi dadu akan dihapus permanen dari
                  server.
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
      </div>
    )
  }

  return (
    <div className="space-y-2.5 rounded-2xl border border-amber-400/45 bg-slate-900/85 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-display text-sm font-extrabold text-amber-300">
            Akun Leaderboard &amp; Dadu
          </div>
          <p className="text-[11px] font-semibold text-slate-300">
            Dilindungi password agar akunmu tidak bisa dipakai sembarang orang.
          </p>
        </div>

        <div className="flex rounded-xl border border-white/10 bg-slate-950/75 p-0.5 text-[11px] font-extrabold">
          <button
            type="button"
            onClick={() => {
              clearAccountError()
              setLocalError(null)
              setAuthMode('login')
            }}
            className={`cursor-pointer rounded-lg px-2.5 py-1 transition ${
              authMode === 'login'
                ? 'bg-sky-500 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Masuk
          </button>
          <button
            type="button"
            onClick={() => {
              clearAccountError()
              setLocalError(null)
              setAuthMode('register')
            }}
            className={`cursor-pointer rounded-lg px-2.5 py-1 transition ${
              authMode === 'register'
                ? 'bg-emerald-500 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Daftar Baru
          </button>
        </div>
      </div>

      {(localError || accountError) && (
        <div className="rounded-xl border border-rose-400/50 bg-rose-950/55 px-3 py-1.5 text-xs font-bold text-rose-200">
          {localError ?? accountError}
        </div>
      )}

      <form
        onSubmit={async (e) => {
          e.preventDefault()
          setLocalError(null)
          clearAccountError()
          if (!usernameInput.trim() || !passwordInput.trim() || accountLoading) return
          if (authMode === 'register') {
            if (passwordInput.trim().length < 6) {
              setLocalError('Password minimal 6 karakter.')
              return
            }
            if (passwordInput !== confirmPasswordInput) {
              setLocalError('Konfirmasi password tidak cocok.')
              return
            }
            const ok = await registerAccountByUsername(usernameInput, passwordInput)
            if (ok) {
              setPasswordInput('')
              setConfirmPasswordInput('')
            }
          } else {
            const ok = await loginAccountByUsername(usernameInput, passwordInput)
            if (ok) {
              setPasswordInput('')
            }
          }
        }}
        className="space-y-2"
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            type="text"
            maxLength={20}
            autoComplete="username"
            value={usernameInput}
            onChange={(e) => {
              setLocalError(null)
              if (accountError) clearAccountError()
              setUsernameInput(e.target.value)
            }}
            placeholder={
              authMode === 'register'
                ? 'Username baru (3-20 huruf)...'
                : 'Username kamu...'
            }
            className="rounded-xl border border-white/20 bg-slate-950/85 px-3 py-2 font-display text-sm font-bold text-white outline-none focus:border-amber-300"
          />

          <div className="relative flex items-center">
            <input
              type={showPassword ? 'text' : 'password'}
              maxLength={128}
              autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
              value={passwordInput}
              onChange={(e) => {
                setLocalError(null)
                if (accountError) clearAccountError()
                setPasswordInput(e.target.value)
              }}
              placeholder={authMode === 'register' ? 'Buat password (min 6)...' : 'Password...'}
              className="w-full rounded-xl border border-white/20 bg-slate-950/85 py-2 pr-9 pl-3 font-display text-sm font-bold text-white outline-none focus:border-amber-300"
            />
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-2.5 cursor-pointer text-slate-400 hover:text-white"
              title={showPassword ? 'Sembunyikan password' : 'Lihat password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {authMode === 'register' && (
            <input
              type={showPassword ? 'text' : 'password'}
              maxLength={128}
              autoComplete="new-password"
              value={confirmPasswordInput}
              onChange={(e) => {
                setLocalError(null)
                if (accountError) clearAccountError()
                setConfirmPasswordInput(e.target.value)
              }}
              placeholder="Ulangi password..."
              className="rounded-xl border border-white/20 bg-slate-950/85 px-3 py-2 font-display text-sm font-bold text-white outline-none focus:border-amber-300 sm:col-span-2"
            />
          )}
        </div>

        <div className="flex items-center justify-end">
          <GameButton
            type="submit"
            variant={authMode === 'register' ? 'green' : 'blue'}
            size="md"
            disabled={
              !usernameInput.trim() ||
              !passwordInput.trim() ||
              (authMode === 'register' && !confirmPasswordInput.trim()) ||
              accountLoading
            }
          >
            {accountLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : authMode === 'register' ? (
              <UserPlus className="h-4 w-4" />
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            {authMode === 'register' ? 'DAFTAR' : 'MASUK'}
          </GameButton>
        </div>
      </form>
    </div>
  )
}
