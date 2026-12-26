import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Handshake,
  Maximize2,
  Minimize2,
  Skull,
  Wallet,
} from 'lucide-react'
import { calculateMaxLiquidationCash } from '../engine'
import { isPlayerControlledLocally, useGameStore } from '../store/gameStore'
import { GameButton, GameModal, GamePanel } from './components'

export function DebtModal() {
  const game = useGameStore((s) => s.game)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const walletPlayerId = useGameStore((s) => s.walletPlayerId)
  const tradeModalOpen = useGameStore((s) => s.tradeModalOpen)
  const amnestyModalOpen = useGameStore((s) => s.amnestyModalOpen)
  const drawnCardPopup = useGameStore((s) => s.drawnCardPopup)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const setWalletPlayerId = useGameStore((s) => s.setWalletPlayerId)
  const setTradeModalOpen = useGameStore((s) => s.setTradeModalOpen)
  const setAmnestyModalOpen = useGameStore((s) => s.setAmnestyModalOpen)
  const dispatchAction = useGameStore((s) => s.dispatchAction)

  const [minimized, setMinimized] = useState(false)
  const [confirmBankrupt, setConfirmBankrupt] = useState(false)

  const debt = game.pendingDebt
  const debtor = debt ? game.players.find((p) => p.id === debt.playerId) ?? null : null
  const creditor =
    debt?.creditorId ? game.players.find((p) => p.id === debt.creditorId) ?? null : null

  const isDebtPhase = game.phase === 'awaiting_debt_settlement' && Boolean(debt && debtor)
  const isLocalDebtor = Boolean(
    isDebtPhase && debtor && isPlayerControlledLocally(playMode, localPlayerId, debtor),
  )

  useEffect(() => {
    setMinimized(false)
    setConfirmBankrupt(false)
  }, [game.phase, debt?.playerId, debt?.amount, debt?.reasonLabel])

  if (!isDebtPhase || !debt || !debtor || !isLocalDebtor) {
    return null
  }

  // Temporarily yield overlay space when player is inside Wallet, Trade, Amnesty, or Card popup
  if (
    walletPlayerId !== null ||
    tradeModalOpen ||
    amnestyModalOpen ||
    Boolean(game.pendingTrade) ||
    Boolean(game.pendingAmnesty) ||
    Boolean(drawnCardPopup)
  ) {
    return null
  }

  const canPayNow = debtor.cash >= debt.amount
  const shortfall = Math.max(0, debt.amount - debtor.cash)
  const maxLiquidation = calculateMaxLiquidationCash(game, debtor.id)

  if (minimized) {
    return (
      <div className="pointer-events-auto fixed inset-x-2 bottom-28 z-30 w-auto sm:inset-x-auto sm:top-1/2 sm:right-5 sm:bottom-auto sm:w-84 sm:-translate-y-1/2">
        <GamePanel
          glow={canPayNow ? 'gold' : 'none'}
          className="border-2 border-rose-400/80 p-3.5 text-white shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
              <span className="truncate font-display text-xs font-extrabold text-rose-300 uppercase">
                Tagihan: ${debt.amount.toLocaleString()}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMinimized(false)}
              title="Perbesar panel tagihan"
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-400/20 px-2 py-1 text-[10px] font-extrabold text-amber-200 hover:bg-amber-400/30"
            >
              <Maximize2 className="h-3 w-3" />
              <span>BUKA</span>
            </button>
          </div>

          <div className="mb-2.5 flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 px-2.5 py-1.5 text-[11px] font-bold">
            <span className="text-slate-300">Kas Saat Ini:</span>
            <span className={canPayNow ? 'text-emerald-300' : 'text-amber-300'}>
              ${debtor.cash.toLocaleString()} / ${debt.amount.toLocaleString()}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <GameButton
              variant="blue"
              size="sm"
              disabled={isAnimating}
              onClick={() => setWalletPlayerId(debtor.id)}
            >
              <Wallet className="h-3.5 w-3.5" />
              JUAL ASET
            </GameButton>
            <GameButton
              variant="slate"
              size="sm"
              disabled={isAnimating}
              onClick={() => setTradeModalOpen(true)}
            >
              <ArrowLeftRight className="h-3.5 w-3.5 text-sky-300" />
              TRADE
            </GameButton>
            {creditor && (
              <GameButton
                variant="gold"
                size="sm"
                className="col-span-2"
                disabled={isAnimating}
                onClick={() => setAmnestyModalOpen(true)}
              >
                <Handshake className="h-3.5 w-3.5" />
                AJUKAN AMNESTI KE {creditor.name.toUpperCase()}
              </GameButton>
            )}
            {canPayNow && (
              <GameButton
                variant="green"
                size="sm"
                className="col-span-2"
                disabled={isAnimating}
                onClick={() =>
                  void dispatchAction({ type: 'PAY_DEBT', playerId: debtor.id })
                }
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                BAYAR TAGIHAN (${debt.amount.toLocaleString()})
              </GameButton>
            )}
          </div>
        </GamePanel>
      </div>
    )
  }

  return (
    <GameModal open maxWidthClass="max-w-lg" zIndexClass="z-40">
      <GamePanel className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain border-2 border-rose-400/75 p-4 text-white sm:p-5">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-300/60 bg-gradient-to-b from-rose-500 to-rose-700 text-white shadow">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-white">
                Pelunasan Tagihan
              </h2>
              <p className="text-xs font-semibold text-rose-200">{debt.reasonLabel}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMinimized(true)}
            title="Kecilkan panel ke kanan agar bisa klik properti di papan"
            className="flex cursor-pointer items-center gap-1 rounded-xl border border-sky-300/40 bg-sky-500/20 px-2.5 py-1.5 text-[11px] font-extrabold text-sky-200 hover:bg-sky-500/30"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>Cek Papan</span>
          </button>
        </div>

        <p className="mb-3 text-xs leading-relaxed font-semibold text-slate-200">
          {creditor ? (
            <>
              Kas <strong style={{ color: debtor.color }}>{debtor.name}</strong> belum cukup
              untuk membayar ke{' '}
              <strong style={{ color: creditor.color }}>{creditor.name}</strong>. Jual bangunan,
              gadai properti, atau lakukan Trade untuk mengumpulkan dana sebelum menyatakan
              bangkrut.
            </>
          ) : (
            <>
              Kas <strong style={{ color: debtor.color }}>{debtor.name}</strong> belum cukup
              untuk membayar tagihan ke Bank. Jual bangunan, gadai properti, atau lakukan Trade
              untuk bertahan dalam permainan.
            </>
          )}
        </p>

        <div className="mb-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-white/15 bg-slate-950/60 p-2.5">
            <div className="text-[10px] font-extrabold text-slate-400 uppercase">Kas Saat Ini</div>
            <div
              className={`mt-0.5 font-display text-base font-extrabold ${
                canPayNow ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              ${debtor.cash.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl border border-rose-400/35 bg-rose-950/35 p-2.5">
            <div className="text-[10px] font-extrabold text-rose-300 uppercase">Tagihan</div>
            <div className="mt-0.5 font-display text-base font-extrabold text-white">
              ${debt.amount.toLocaleString()}
            </div>
          </div>
          <div
            className={`rounded-xl border p-2.5 ${
              canPayNow
                ? 'border-emerald-400/45 bg-emerald-950/40'
                : 'border-amber-400/35 bg-amber-950/30'
            }`}
          >
            <div className="text-[10px] font-extrabold text-slate-300 uppercase">
              {canPayNow ? 'Status' : 'Kurang'}
            </div>
            <div
              className={`mt-0.5 font-display text-base font-extrabold ${
                canPayNow ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {canPayNow ? 'CUKUP!' : `-$${shortfall.toLocaleString()}`}
            </div>
          </div>
        </div>

        <div className="mb-4 rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2 text-[11px] font-semibold text-slate-300">
          {canPayNow ? (
            <span className="text-emerald-300">
              Dana sudah mencukupi! Tekan tombol <strong>Bayar Tagihan</strong> untuk melanjutkan
              giliran.
            </span>
          ) : maxLiquidation >= debt.amount ? (
            <span>
              Potensi dana dari jual bangunan &amp; gadai aset sendiri:{' '}
              <strong className="text-emerald-300">${maxLiquidation.toLocaleString()}</strong>{' '}
              (cukup untuk melunasi).
            </span>
          ) : (
            <span>
              Maksimal dana dari jual/gadai aset sendiri:{' '}
              <strong className="text-amber-300">${maxLiquidation.toLocaleString()}</strong>. Coba{' '}
              <strong>Trade</strong> dengan pemain lain atau pilih <strong>Bangkrut</strong>.
            </span>
          )}
        </div>

        {confirmBankrupt ? (
          <div className="rounded-2xl border-2 border-rose-500/70 bg-rose-950/50 p-3.5">
            <p className="mb-3 text-xs leading-relaxed font-bold text-rose-100">
              Yakin menyatakan bangkrut?{' '}
              {creditor ? (
                <>
                  Semua sisa uang dan propertimu akan diserahkan kepada{' '}
                  <strong>{creditor.name}</strong> dan kamu keluar dari permainan.
                </>
              ) : game.config.teamMode &&
                debtor.teamId &&
                game.players.some(
                  (p) => !p.bankrupt && p.id !== debtor.id && p.teamId === debtor.teamId,
                ) ? (
                <>
                  Properti &amp; kartu simpananmu akan{' '}
                  <strong className="text-emerald-300">diwariskan ke rekan setim</strong> yang masih
                  aktif agar timmu tetap berjuang!
                </>
              ) : (
                <>
                  Semua sisa uang dan propertimu akan diserahkan kepada <strong>Bank</strong> dan
                  kamu keluar dari permainan.
                </>
              )}
            </p>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
              <GameButton
                variant="slate"
                size="sm"
                className="w-full sm:w-auto"
                disabled={isAnimating}
                onClick={() => setConfirmBankrupt(false)}
              >
                BATAL
              </GameButton>
              <GameButton
                variant="red"
                size="sm"
                className="w-full sm:w-auto"
                disabled={isAnimating}
                onClick={() =>
                  void dispatchAction({ type: 'DECLARE_BANKRUPT', playerId: debtor.id })
                }
              >
                <Skull className="h-4 w-4 shrink-0" />
                <span className="truncate">YA, BANGKRUT</span>
              </GameButton>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <GameButton
                variant="blue"
                size="md"
                disabled={isAnimating}
                onClick={() => setWalletPlayerId(debtor.id)}
              >
                <Wallet className="h-4 w-4" />
                JUAL / GADAI ASET
              </GameButton>
              <GameButton
                variant="slate"
                size="md"
                disabled={isAnimating}
                onClick={() => setTradeModalOpen(true)}
              >
                <ArrowLeftRight className="h-4 w-4 text-sky-300" />
                TRADE PEMAIN LAIN
              </GameButton>
            </div>

            {creditor && (
              <GameButton
                variant="gold"
                size="md"
                className="w-full"
                disabled={isAnimating}
                onClick={() => setAmnestyModalOpen(true)}
              >
                <Handshake className="h-4 w-4" />
                AJUKAN AMNESTI (BAYAR KOMPLEK KE {creditor.name.toUpperCase()})
              </GameButton>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <GameButton
                variant="green"
                size="md"
                disabled={isAnimating || !canPayNow}
                onClick={() =>
                  void dispatchAction({ type: 'PAY_DEBT', playerId: debtor.id })
                }
              >
                <CheckCircle2 className="h-4 w-4" />
                BAYAR TAGIHAN (${debt.amount.toLocaleString()})
              </GameButton>
              <GameButton
                variant="red"
                size="md"
                disabled={isAnimating}
                onClick={() => setConfirmBankrupt(true)}
              >
                <Skull className="h-4 w-4" />
                NYATAKAN BANGKRUT
              </GameButton>
            </div>
          </div>
        )}
      </GamePanel>
    </GameModal>
  )
}
