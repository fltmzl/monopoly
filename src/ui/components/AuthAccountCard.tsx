import { useState } from 'react'
import {
  Check,
  Dices,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  ShieldAlert,
  Sparkles,
  Trophy,
  UserPlus,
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
  const clearAccountError = useGameStore((s) => s.clearAccountError)
  const setDiceCollectionOpen = useGameStore((s) => s.setDiceCollectionOpen)

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [usernameInput, setUsernameInput] = useState('')
  const [passwordInput, setPasswordInput] = useState('')
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)

  const [newPasswordInput, setNewPasswordInput] = useState('')
  const [confirmNewPasswordInput, setConfirmNewPasswordInput] = useState('')
  const [passwordSuccessMsg, setPasswordSuccessMsg] = useState<string | null>(null)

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
    const needsPasswordAction = !accountProfile.hasPassword || accountProfile.mustChangePassword

    return (
      <div className="space-y-2.5 rounded-2xl border border-emerald-400/40 bg-gradient-to-b from-emerald-950/45 to-slate-950/75 p-3 shadow-inner">
        {/* Top Row: Avatar + Username/Title + Logout cleanly pinned right */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/45 bg-gradient-to-br from-emerald-500/25 to-teal-900/50 text-emerald-300 shadow-inner">
              <Lock className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="min-w-0 truncate font-display text-sm font-extrabold text-white">
                  @{accountProfile.username}
                </span>
                <GameBadge tone="emerald" className="shrink-0 px-1.5 py-[1px] text-[9px]">
                  TERDAFTAR
                </GameBadge>
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                {dominantTitleMeta ? (
                  <span
                    title={recapTooltip ?? dominantTitleMeta.tagline}
                    className={`inline-flex max-w-full items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] leading-tight font-black tracking-wide ${dominantTitleMeta.badgeClass}`}
                  >
                    <span className="inline-flex shrink-0 items-center text-[11px] leading-none">
                      {dominantTitleMeta.emoji}
                    </span>
                    <span className="truncate">{dominantTitleMeta.label}</span>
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
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setPasswordSuccessMsg(null)
              setLocalError(null)
              clearAccountError()
              void logoutAccountSession()
            }}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-rose-400/30 bg-rose-950/40 px-2.5 py-1.5 text-[11px] font-extrabold text-rose-200 transition hover:border-rose-400/70 hover:bg-rose-500/25 hover:text-white active:scale-95"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Logout</span>
          </button>
        </div>

        {/* Bottom Row: Balanced 2-Column Stats Bar */}
        {!compact && (
          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/65 px-2.5 py-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300">
                <Trophy className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-xs leading-tight font-black text-amber-300">
                  {accountProfile.totalWins}
                </div>
                <div className="text-[10px] leading-tight font-bold text-slate-400">Menang</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setDiceCollectionOpen(true)}
              title="Buka Koleksi Dadu & Gacha"
              className="flex cursor-pointer items-center gap-2 rounded-xl border border-sky-400/25 bg-slate-950/65 px-2.5 py-2 text-left transition hover:border-sky-300/60 hover:bg-sky-950/35 active:scale-[0.98]"
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-400/15 text-sky-300">
                <Dices className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-xs leading-tight font-black text-white">
                  {accountProfile.unlockedDice.length}/{DICE_SKINS.length}
                </div>
                <div className="text-[10px] leading-tight font-bold text-sky-300/85">Koleksi Dadu</div>
              </div>
            </button>
          </div>
        )}

        {!compact && accountProfile.availableGachaTickets > 0 && (
          <button
            type="button"
            onClick={() => setDiceCollectionOpen(true)}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 px-3 py-1.5 font-display text-[11px] font-black tracking-wide text-slate-950 uppercase shadow-[0_0_14px_rgba(250,204,21,0.35)] transition hover:brightness-105 active:scale-[0.99]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{accountProfile.availableGachaTickets} Tiket Gacha Siap Diputar!</span>
          </button>
        )}

        {passwordSuccessMsg && (
          <div className="flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-950/70 px-3 py-1.5 text-[11px] font-bold text-emerald-200">
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>{passwordSuccessMsg}</span>
          </div>
        )}

        {needsPasswordAction && (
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
                newPassword: newPasswordInput,
              })
              if (ok) {
                setNewPasswordInput('')
                setConfirmNewPasswordInput('')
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
                  : 'Kamu masuk pakai password sementara dari admin. Wajib buat password barumu sendiri sekarang!'}
              </span>
            </div>

            {(localError || accountError) && (
              <div className="rounded-lg border border-rose-300/40 bg-rose-950/80 px-2.5 py-1 text-[11px] font-bold text-rose-200">
                {localError ?? accountError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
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
          </form>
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
