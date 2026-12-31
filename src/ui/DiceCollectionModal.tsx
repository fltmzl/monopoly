import { useEffect, useState } from 'react'
import { Check, Dices, Gift, Lock, Sparkles, Trophy, X } from 'lucide-react'
import {
  DICE_SKINS,
  GACHA_DICE_SKINS,
  getDiceSkinMeta,
  type DiceSkinId,
} from '../engine'
import { useGameStore } from '../store/gameStore'
import {
  AuthAccountCard,
  DICE_RARITY_META,
  DiceMiniSwatch,
  DicePreview3D,
  GameBadge,
  GameButton,
  GameModal,
  GamePanel,
} from './components'

export function DiceCollectionModal() {
  const open = useGameStore((s) => s.diceCollectionOpen)
  const setOpen = useGameStore((s) => s.setDiceCollectionOpen)
  const accountProfile = useGameStore((s) => s.accountProfile)
  const equipAccountDiceSkin = useGameStore((s) => s.equipAccountDiceSkin)
  const rollLobbyDiceGacha = useGameStore((s) => s.rollLobbyDiceGacha)
  const claimMilestoneDicePick = useGameStore((s) => s.claimMilestoneDicePick)
  const accountError = useGameStore((s) => s.accountError)

  const [selectedId, setSelectedId] = useState<DiceSkinId>('magic_moon')
  const [rolling, setRolling] = useState(false)
  const [spinPreviewId, setSpinPreviewId] = useState<DiceSkinId>('magic_moon')
  const [lastWonId, setLastWonId] = useState<DiceSkinId | null>(null)
  const [gachaMessage, setGachaMessage] = useState<string | null>(null)
  const [claimingMilestone, setClaimingMilestone] = useState(false)

  useEffect(() => {
    if (accountProfile?.equippedDice && accountProfile.equippedDice !== 'classic_ivory') {
      setSelectedId(accountProfile.equippedDice)
    } else if (open) {
      setSelectedId('magic_moon')
    }
  }, [accountProfile?.equippedDice, open])

  useEffect(() => {
    if (!rolling) return
    let idx = 0
    const interval = setInterval(() => {
      idx = (idx + 1) % GACHA_DICE_SKINS.length
      setSpinPreviewId(GACHA_DICE_SKINS[idx].id)
    }, 110)
    return () => clearInterval(interval)
  }, [rolling])

  const unlockedSet = new Set<DiceSkinId>(accountProfile?.unlockedDice ?? ['classic_ivory'])
  const activePreviewId = rolling ? spinPreviewId : selectedId
  const previewMeta = getDiceSkinMeta(activePreviewId)
  const previewRarity = DICE_RARITY_META[previewMeta.rarity]
  const isUnlocked = unlockedSet.has(previewMeta.id)
  const isEquipped = accountProfile?.equippedDice === previewMeta.id
  const tickets = accountProfile?.availableGachaTickets ?? 0
  const milestonePicks = accountProfile?.availableMilestoneDicePicks ?? 0
  const winsInCurrentCycle = accountProfile ? accountProfile.totalWins % 10 : 0
  const allCollected = unlockedSet.size >= DICE_SKINS.length

  const handleClaimMilestone = async () => {
    if (!accountProfile || rolling || claimingMilestone || milestonePicks < 1 || isUnlocked) return
    setClaimingMilestone(true)
    setGachaMessage(null)
    const updated = await claimMilestoneDicePick(previewMeta.id)
    setClaimingMilestone(false)
    if (!updated) return
    setLastWonId(previewMeta.id)
    setGachaMessage(
      `🏆 Berhasil menukar 10× Win! ${previewMeta.name} (${previewRarity.label}) sekarang milikmu!`,
    )
  }

  const handleRollGacha = async () => {
    if (!accountProfile || rolling || tickets < 1 || allCollected) return
    setRolling(true)
    setLastWonId(null)
    setGachaMessage(null)

    const [res] = await Promise.all([
      rollLobbyDiceGacha(),
      new Promise<void>((r) => setTimeout(r, 1800)),
    ])
    setRolling(false)

    if (!res) return
    if (res.alreadyComplete || !res.unlockedDiceId) {
      setGachaMessage(`Semua ${GACHA_DICE_SKINS.length} Dadu Gacha sudah lengkap di koleksimu!`)
      return
    }
    const wonMeta = getDiceSkinMeta(res.unlockedDiceId)
    setLastWonId(res.unlockedDiceId)
    setSelectedId(res.unlockedDiceId)
    setGachaMessage(`Selamat! Kamu membuka ${wonMeta.name} (${DICE_RARITY_META[wonMeta.rarity].label})!`)
  }

  return (
    <GameModal
      open={open}
      maxWidthClass="max-w-3xl"
      zIndexClass="z-50"
      onBackdropClick={() => !rolling && setOpen(false)}
    >
      <GamePanel className="flex min-h-0 flex-1 flex-col overflow-hidden p-0">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 bg-slate-950/85 px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Dices className="h-5 w-5 shrink-0 text-amber-300" />
              <h2 className="truncate font-display text-lg font-extrabold text-white sm:text-2xl">
                Koleksi &amp; Gacha Dadu 3D
              </h2>
            </div>
            <p className="mt-0.5 text-xs font-semibold text-slate-300">
              1 Dadu Bawaan + {GACHA_DICE_SKINS.length} Dadu Eksklusif • Setiap menang Multiplayer (min. 2 manusia)
              dapat 1× Gacha, dan setiap kelipatan 10× Win bisa pilih bebas 1 dadu!
            </p>
          </div>
          <button
            type="button"
            disabled={rolling}
            onClick={() => setOpen(false)}
            className="shrink-0 cursor-pointer rounded-xl bg-white/10 p-1.5 text-slate-200 hover:bg-white/20 disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-4 sm:px-6 sm:pb-6">
        <div className="mt-3">
          <AuthAccountCard />
        </div>

        {/* 3D Preview + Gacha Action Stage */}
        <div className="mt-3 grid gap-3 rounded-2xl border border-amber-300/30 bg-slate-950/70 p-3.5 sm:grid-cols-[170px_1fr] sm:items-center">
          <div className="mx-auto flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-b from-slate-800/75 to-slate-950/90 p-2">
            <DicePreview3D skinId={activePreviewId} spinFast={rolling} className="h-36 w-36" />
            <span className="mt-1 text-[10px] font-bold text-slate-400">Preview Model 3D</span>
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase ${previewRarity.badgeClass}`}
              >
                {previewRarity.label}
              </span>
              {isEquipped ? (
                <GameBadge tone="emerald">SEDANG DIPAKAI</GameBadge>
              ) : isUnlocked ? (
                <GameBadge tone="sky">TERBUKA</GameBadge>
              ) : (
                <GameBadge tone="dark">TERKUNCI</GameBadge>
              )}
              {lastWonId === previewMeta.id && <GameBadge tone="gold">BARU TERBUKA!</GameBadge>}
            </div>

            <div>
              <h3 className="font-display text-lg font-extrabold text-white">{previewMeta.name}</h3>
              <p className="text-xs leading-relaxed font-semibold text-slate-300">
                {previewMeta.description}
              </p>
            </div>

            {(gachaMessage || accountError) && (
              <div
                className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold ${
                  accountError && !gachaMessage
                    ? 'border-rose-400/50 bg-rose-500/15 text-rose-200'
                    : 'border-amber-300/50 bg-amber-500/15 text-amber-200'
                }`}
              >
                {gachaMessage ?? accountError}
              </div>
            )}

            {accountProfile && !allCollected && (
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px] font-bold ${
                  milestonePicks > 0
                    ? 'border-emerald-400/60 bg-emerald-950/45 text-emerald-100'
                    : 'border-white/10 bg-slate-900/75 text-slate-300'
                }`}
              >
                {milestonePicks > 0 ? (
                  <span>
                    🏆 Punya <strong className="text-amber-300">{milestonePicks}× Tukar Bebas</strong>{' '}
                    (kelipatan 10 Win)! Klik dadu terkunci di bawah lalu tukar!
                  </span>
                ) : (
                  <span>
                    🎯 Tukar Dadu Pilihanmu tiap kelipatan 10 Win Multiplayer:{' '}
                    <strong className="text-amber-300">{winsInCurrentCycle}/10 Win</strong>
                  </span>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {accountProfile && isUnlocked && !isEquipped && (
                <GameButton
                  variant="blue"
                  size="sm"
                  disabled={rolling}
                  onClick={() => void equipAccountDiceSkin(previewMeta.id)}
                >
                  <Check className="h-3.5 w-3.5" />
                  PAKAI DADU INI
                </GameButton>
              )}

              {accountProfile && milestonePicks > 0 && !isUnlocked && (
                <GameButton
                  variant="green"
                  size="sm"
                  disabled={rolling || claimingMilestone}
                  onClick={() => void handleClaimMilestone()}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {claimingMilestone ? 'MENUKAR...' : `TUKAR DADU INI (${milestonePicks}×)`}
                </GameButton>
              )}

              <GameButton
                variant="gold"
                size="sm"
                disabled={!accountProfile || rolling || tickets < 1 || allCollected}
                onClick={() => void handleRollGacha()}
              >
                <Gift className="h-3.5 w-3.5" />
                {rolling
                  ? 'MENGUNDI DADU...'
                  : allCollected
                    ? `KOLEKSI LENGKAP (${DICE_SKINS.length}/${DICE_SKINS.length})`
                    : tickets > 0
                      ? `BUKA GACHA DADU (${tickets} Tiket)`
                      : 'MENANG MULTIPLAYER UNTUK GACHA'}
              </GameButton>

              {accountProfile && (
                <span className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-slate-900 px-2.5 py-1 text-[11px] font-extrabold text-amber-300">
                  <Trophy className="h-3 w-3" />
                  {accountProfile.totalWins} Win • {unlockedSet.size}/{DICE_SKINS.length} Terbuka
                </span>
              )}
            </div>
          </div>
        </div>

        {/* All Dice Grid (1 Starter + Gacha) */}
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between text-xs font-extrabold tracking-wide text-slate-300 uppercase">
            <span>Daftar {DICE_SKINS.length} Dadu (1 Bawaan + {GACHA_DICE_SKINS.length} Gacha)</span>
            <span className="text-amber-300">{unlockedSet.size} / {DICE_SKINS.length} Dimiliki</span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {DICE_SKINS.map((skin) => {
              const owned = unlockedSet.has(skin.id)
              const equipped = accountProfile?.equippedDice === skin.id
              const selected = selectedId === skin.id
              const rarity = DICE_RARITY_META[skin.rarity]
              return (
                <button
                  key={skin.id}
                  type="button"
                  disabled={rolling}
                  onClick={() => setSelectedId(skin.id)}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-2xl border p-2.5 text-left transition ${
                    selected
                      ? 'border-amber-300 bg-amber-500/15 ring-1 ring-amber-300/60'
                      : owned
                        ? `${rarity.borderClass} bg-slate-900/80 hover:bg-slate-800/90`
                        : 'border-white/10 bg-slate-950/60 opacity-75 hover:opacity-100'
                  }`}
                >
                  <div className="relative">
                    <DiceMiniSwatch skinId={skin.id} className="h-10 w-10" />
                    {!owned && (
                      <span className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-full bg-slate-950 text-slate-300 ring-1 ring-white/30">
                        <Lock className="h-2.5 w-2.5" />
                      </span>
                    )}
                    {equipped && (
                      <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white shadow">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-xs font-extrabold text-white">
                      {skin.name}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1">
                      <span
                        className={`rounded-full border px-1.5 py-0.2 text-[9px] font-black uppercase ${rarity.badgeClass}`}
                      >
                        {rarity.label}
                      </span>
                      {skin.unlockMethod === 'gacha' && !owned && (
                        <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-amber-300">
                          <Sparkles className="h-2.5 w-2.5" />
                          Gacha
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
        </div>
      </GamePanel>
    </GameModal>
  )
}
