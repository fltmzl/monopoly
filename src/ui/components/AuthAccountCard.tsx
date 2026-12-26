import { useState } from 'react'
import { AlertTriangle, Loader2, Lock, LogIn, LogOut, Sparkles, Trash2, Trophy, UserPlus } from 'lucide-react'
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
  const logoutAccountSession = useGameStore((s) => s.logoutAccountSession)
  const deleteAccountSession = useGameStore((s) => s.deleteAccountSession)
  const clearAccountError = useGameStore((s) => s.clearAccountError)
  const setDiceCollectionOpen = useGameStore((s) => s.setDiceCollectionOpen)

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [usernameInput, setUsernameInput] = useState('')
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

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setDeleteConfirmOpen(false)
                setDeleteConfirmInput('')
                clearAccountError()
                void logoutAccountSession()
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-white/15 bg-slate-900/90 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-200 transition hover:border-amber-400/50 hover:text-amber-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              Ganti Akun
            </button>
            <button
              type="button"
              title="Hapus akun ini secara permanen"
              onClick={() => {
                clearAccountError()
                setDeleteConfirmInput('')
                setDeleteConfirmOpen((prev) => !prev)
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-950/60 px-2.5 py-1.5 text-[11px] font-extrabold text-rose-200 transition hover:border-rose-400/70 hover:bg-rose-900/80"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus
            </button>
          </div>
        </div>

        {deleteConfirmOpen && (
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!deleteUsernameMatches || accountLoading) return
              const ok = await deleteAccountSession(deleteConfirmInput)
              if (ok) {
                setDeleteConfirmOpen(false)
                setDeleteConfirmInput('')
              }
            }}
            className="space-y-2 rounded-xl border border-rose-400/50 bg-rose-950/55 p-2.5"
          >
            <div className="flex items-start gap-2 text-[11px] font-bold text-rose-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
              <span>
                Hapus permanen akun <span className="font-black text-white">@{accountProfile.username}</span>?
                Semua statistik menang, gelar, &amp; koleksi dadu akan dihapus dari server.
              </span>
            </div>

            {accountError && (
              <div className="rounded-lg border border-rose-300/40 bg-rose-950/80 px-2.5 py-1 text-[11px] font-bold text-rose-200">
                {accountError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="text"
                maxLength={20}
                value={deleteConfirmInput}
                onChange={(e) => {
                  if (accountError) clearAccountError()
                  setDeleteConfirmInput(e.target.value)
                }}
                placeholder={`Ketik "${accountProfile.username}" untuk hapus...`}
                className="min-w-[150px] flex-1 rounded-xl border border-rose-300/35 bg-slate-950/90 px-2.5 py-1.5 text-xs font-bold text-white outline-none focus:border-rose-400"
              />
              <button
                type="button"
                disabled={accountLoading}
                onClick={() => {
                  setDeleteConfirmOpen(false)
                  setDeleteConfirmInput('')
                  clearAccountError()
                }}
                className="cursor-pointer rounded-xl border border-white/15 bg-slate-900 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={!deleteUsernameMatches || accountLoading}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-rose-300/60 bg-rose-600 px-3 py-1.5 text-[11px] font-black text-white shadow transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-45"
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
            Username bersifat tetap untuk Leaderboard &amp; otomatis tersimpan di perangkat ini.
          </p>
        </div>

        <div className="flex rounded-xl border border-white/10 bg-slate-950/75 p-0.5 text-[11px] font-extrabold">
          <button
            type="button"
            onClick={() => {
              clearAccountError()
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

      {accountError && (
        <div className="rounded-xl border border-rose-400/50 bg-rose-950/55 px-3 py-1.5 text-xs font-bold text-rose-200">
          {accountError}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!usernameInput.trim() || accountLoading) return
          if (authMode === 'register') {
            void registerAccountByUsername(usernameInput)
          } else {
            void loginAccountByUsername(usernameInput)
          }
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <input
          type="text"
          maxLength={20}
          value={usernameInput}
          onChange={(e) => {
            if (accountError) clearAccountError()
            setUsernameInput(e.target.value)
          }}
          placeholder={
            authMode === 'register'
              ? 'Buat username permanen (3-20 huruf)...'
              : 'Masukkan username kamu...'
          }
          className="min-w-[180px] flex-1 rounded-xl border border-white/20 bg-slate-950/85 px-3 py-2 font-display text-sm font-bold text-white outline-none focus:border-amber-300"
        />
        <GameButton
          type="submit"
          variant={authMode === 'register' ? 'green' : 'blue'}
          size="md"
          disabled={!usernameInput.trim() || accountLoading}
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
      </form>
    </div>
  )
}
