import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Info,
  Maximize2,
  Minimize2,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import {
  COLOR_GROUP_HEX,
  getColorGroupLabel,
  MAX_COMPLEX_INVESTOR_SHARE,
  MAX_PLAYER_INVESTED_COMPLEXES,
  calculateTileRent,
  computeInvestorPartialRent,
  computeInvestorPurchaseCost,
  computeMaxAffordableInvestPercent,
  countPlayerInvestments,
  getColorGroupTiles,
  isComplexFullHotel,
  splitAmountByShare,
} from '../engine'
import { isPlayerControlledLocally, useGameStore } from '../store/gameStore'
import { CountryFlag, GameBadge, GameButton, GameModal, GamePanel } from './components'

const PRESET_PERCENTS = [5, 10, 20, 30, 40] as const

export function InvestorOfferModal() {
  const game = useGameStore((s) => s.game)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const isAnimating = useGameStore((s) => s.isAnimating)
  const dispatchAction = useGameStore((s) => s.dispatchAction)

  const [minimized, setMinimized] = useState(false)
  const [selectedPercent, setSelectedPercent] = useState(10)

  const offer = game.pendingInvestmentOffer ?? null
  const currentPlayer = game.players[game.currentPlayerIndex]
  const show = Boolean(
    !isAnimating &&
      game.phase === 'awaiting_investment_decision' &&
      offer &&
      currentPlayer &&
      offer.playerId === currentPlayer.id &&
      isPlayerControlledLocally(playMode, localPlayerId, currentPlayer),
  )

  const premiumRate = offer?.premiumRate ?? 0.25
  const maxAffordable =
    offer && currentPlayer
      ? computeMaxAffordableInvestPercent(
          currentPlayer.cash,
          offer.valuation,
          offer.maxAddPercent,
          premiumRate,
        )
      : 0

  useEffect(() => {
    setMinimized(false)
    if (offer && currentPlayer) {
      const rate = offer.premiumRate ?? 0.25
      const cap = computeMaxAffordableInvestPercent(
        currentPlayer.cash,
        offer.valuation,
        offer.maxAddPercent,
        rate,
      )
      setSelectedPercent(Math.max(1, Math.min(cap, offer.currentSharePercent > 0 ? 15 : 20)))
    }
  }, [offer?.tileId, offer?.group, offer?.currentSharePercent, offer?.maxAddPercent, offer?.premiumRate, show])

  if (!show || !offer || !currentPlayer) return null

  const owner = game.players.find((p) => p.id === offer.ownerId)
  const groupTiles = getColorGroupTiles(offer.group, game.config)
  const groupColor = COLOR_GROUP_HEX[offer.group]
  const groupLabel = getColorGroupLabel(offer.group, game.config)
  const countryCode = groupTiles.find((t) => t.countryCode)?.countryCode
  const isTopUp = offer.currentSharePercent > 0
  const heldComplexCount = countPlayerInvestments(game, currentPlayer.id)
  const slotAfterInvest = isTopUp ? heldComplexCount : heldComplexCount + 1

  const isFullHotel = isComplexFullHotel(game, offer.group)
  const premiPctLabel = Math.round(premiumRate * 100)
  const clampedDelta = Math.max(1, Math.min(offer.maxAddPercent, selectedPercent))
  const baseShareCost = Math.round(offer.valuation * (clampedDelta / 100))
  const totalCost = computeInvestorPurchaseCost(offer.valuation, clampedDelta, premiumRate)
  const premiumCost = Math.max(0, totalCost - baseShareCost)
  const canAfford = clampedDelta <= maxAffordable && currentPlayer.cash >= totalCost
  const remainingCash = currentPlayer.cash - totalCost
  const projectedTotalPercent = offer.currentSharePercent + clampedDelta
  const samplePartialRentOn1000 = computeInvestorPartialRent(1000, projectedTotalPercent)

  const simulatedComplexInvestors = {
    ...(game.complexInvestors ?? {}),
    [offer.group]: {
      group: offer.group,
      investorId: currentPlayer.id,
      sharePercent: projectedTotalPercent,
      totalInvested: totalCost,
      investedAtTurn: game.turnNumber,
    },
  }
  const sampleRents = groupTiles
    .filter((t) => !game.mortgaged[t.id])
    .map((t) =>
      calculateTileRent(
        t,
        game.owners,
        7,
        game.houses,
        game.mortgaged,
        game.rentBoostByPlayer,
        game.embargoedGroups,
        owner?.passiveSkill,
        game.skillRentBoostByPlayer,
        game.rentPhase ?? 1,
        simulatedComplexInvestors,
        undefined,
        {
          config: game.config,
          festivalTileId: game.festivalTileId,
          districtEconomy: game.districtEconomy,
        },
      ),
    )
    .filter((r) => r > 0)
  const minSampleRent = sampleRents.length > 0 ? Math.min(...sampleRents) : 0
  const maxSampleRent = sampleRents.length > 0 ? Math.max(...sampleRents) : 0
  const minSelfPay = computeInvestorPartialRent(minSampleRent, projectedTotalPercent)
  const maxSelfPay = computeInvestorPartialRent(maxSampleRent, projectedTotalPercent)

  const minDiv = sampleRents.length
    ? splitAmountByShare(Math.min(...sampleRents), projectedTotalPercent).investorShare
    : 0
  const maxDiv = sampleRents.length
    ? splitAmountByShare(Math.max(...sampleRents), projectedTotalPercent).investorShare
    : 0

  if (minimized) {
    return (
      <div className="pointer-events-auto fixed inset-x-2 bottom-28 z-30 w-auto sm:inset-x-auto sm:top-1/2 sm:right-5 sm:bottom-auto sm:w-84 sm:-translate-y-1/2">
        <GamePanel glow="gold" className="border-2 border-amber-300/80 p-3.5 text-white shadow-2xl">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className="h-3 w-3 shrink-0 rounded-sm border border-white/60"
                style={{ backgroundColor: groupColor }}
              />
              <span className="truncate font-display text-xs font-extrabold text-amber-300 uppercase">
                {isTopUp ? 'Top-Up' : 'Invest'} {groupLabel}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMinimized(false)}
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-400/20 px-2 py-1 text-[10px] font-extrabold text-amber-200 hover:bg-amber-400/30"
            >
              <Maximize2 className="h-3 w-3" />
              <span>BUKA</span>
            </button>
          </div>
          <div className="mb-2 rounded-xl border border-white/10 bg-slate-950/60 px-2.5 py-1.5 text-[11px] font-bold text-slate-200">
            Pilih +{clampedDelta}% (${totalCost.toLocaleString()}) • Sisa: ${remainingCash.toLocaleString()}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <GameButton
              variant="slate"
              size="sm"
              onClick={() =>
                dispatchAction({
                  type: 'RESPOND_INVESTMENT_OFFER',
                  playerId: currentPlayer.id,
                  sharePercent: 0,
                })
              }
            >
              LEWATI
            </GameButton>
            <GameButton
              variant="gold"
              size="sm"
              disabled={!canAfford}
              onClick={() =>
                dispatchAction({
                  type: 'RESPOND_INVESTMENT_OFFER',
                  playerId: currentPlayer.id,
                  sharePercent: clampedDelta,
                })
              }
            >
              INVEST +{clampedDelta}%
            </GameButton>
          </div>
        </GamePanel>
      </div>
    )
  }

  return (
    <GameModal open maxWidthClass="max-w-lg" zIndexClass="z-40">
      <GamePanel
        glow="gold"
        className="flex max-h-[88dvh] flex-col overflow-hidden border-2 border-amber-300/80 p-4 text-white short:max-h-[90dvh] short:p-3.5 sm:p-5"
      >
        {/* Header Banner */}
        <div className="mb-3 flex shrink-0 items-start justify-between gap-2 border-b border-white/10 pb-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-white/40 text-white shadow"
              style={{ backgroundColor: groupColor }}
            >
              <Briefcase className="h-5 w-5 drop-shadow" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <GameBadge tone="gold" className="text-[10px]">
                  {isTopUp ? '📈 TOP-UP SAHAM INVESTOR' : '💼 PELUANG INVESTOR KOMPLEKS'}
                </GameBadge>
                <GameBadge tone="sky" className="text-[10px]">
                  Slot: {heldComplexCount}/{MAX_PLAYER_INVESTED_COMPLEXES} Kompleks
                </GameBadge>
                {isFullHotel && (
                  <GameBadge tone="rose" className="text-[10px]">
                    🏨 Full Hotel (+{premiPctLabel}% Premi)
                  </GameBadge>
                )}
                {countryCode && <CountryFlag code={countryCode} className="h-3.5 w-5 rounded-sm" />}
              </div>
              <h2 className="mt-0.5 truncate font-display text-base font-extrabold text-white sm:text-lg">
                Kompleks {groupLabel}
              </h2>
              <p className="text-[11px] font-semibold text-slate-300">
                Pemilik saat ini:{' '}
                <span className="font-extrabold" style={{ color: owner?.color ?? '#fff' }}>
                  {owner?.name ?? 'Lawan'}
                </span>
                {isTopUp && (
                  <span className="ml-1.5 text-emerald-300">
                    • Sahammu sekarang: {offer.currentSharePercent}%/{MAX_COMPLEX_INVESTOR_SHARE}%
                  </span>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMinimized(true)}
            title="Perkecil untuk cek papan 3D"
            className="flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-sky-300/35 bg-sky-500/15 px-2.5 py-1.5 text-[10px] font-extrabold text-sky-200 hover:bg-sky-500/25"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>Cek Papan</span>
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">

        {/* Complex Tiles Snapshot */}
        <div className="mb-3 rounded-2xl border border-white/15 bg-slate-950/65 p-2.5">
          <div className="mb-1.5 flex items-center justify-between text-[10px] font-extrabold tracking-wide text-slate-300 uppercase">
            <span>Daftar Petak ({groupTiles.length} Lokasi)</span>
            <span className="text-amber-300">Valuasi Total: ${offer.valuation.toLocaleString()}</span>
          </div>
          <div className="grid gap-1.5 sm:grid-cols-3">
            {groupTiles.map((t) => {
              const lvl = game.houses[t.id] ?? 0
              const isMort = Boolean(game.mortgaged[t.id])
              return (
                <div
                  key={t.id}
                  className="rounded-xl border border-white/10 bg-slate-900/80 px-2.5 py-1.5 text-[11px]"
                >
                  <div className="truncate font-bold text-white">{t.shortName}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] font-semibold">
                    <span className="text-slate-300">${t.price ?? 0}</span>
                    {lvl > 0 && (
                      <span className="rounded bg-emerald-500/20 px-1 text-emerald-300">
                        {lvl >= 5 ? '🏨 Hotel' : `🏠×${lvl}`}
                      </span>
                    )}
                    {isMort && (
                      <span className="rounded bg-rose-500/25 px-1 text-rose-200">Gadai ($0)</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Share Percent Picker */}
        <div className="mb-3 rounded-2xl border border-amber-300/40 bg-slate-900/80 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="font-display text-xs font-extrabold text-amber-200 uppercase">
              {isTopUp ? 'Tambah Porsi Saham' : 'Pilih Porsi Saham (1%–40%)'}
            </span>
            <span className="rounded-lg bg-amber-400/20 px-2 py-0.5 font-display text-xs font-black text-amber-300">
              +{clampedDelta}% {isTopUp ? `(Total ${projectedTotalPercent}%)` : ''}
            </span>
          </div>

          <input
            type="range"
            min={1}
            max={Math.max(1, offer.maxAddPercent)}
            step={1}
            value={clampedDelta}
            onChange={(e) => setSelectedPercent(Number(e.target.value))}
            className="mb-2.5 w-full cursor-pointer accent-amber-400"
          />

          <div className="flex flex-wrap gap-1.5">
            {PRESET_PERCENTS.filter((p) => p <= offer.maxAddPercent).map((pct) => {
              const pCost = computeInvestorPurchaseCost(offer.valuation, pct, premiumRate)
              const affordable = currentPlayer.cash >= pCost
              const active = clampedDelta === pct
              return (
                <button
                  key={pct}
                  type="button"
                  disabled={!affordable}
                  onClick={() => setSelectedPercent(pct)}
                  className={`rounded-xl border px-2.5 py-1 text-[11px] font-extrabold transition ${
                    active
                      ? 'border-amber-300 bg-amber-400 text-slate-950'
                      : affordable
                        ? 'cursor-pointer border-white/15 bg-slate-950/70 text-slate-200 hover:bg-slate-800'
                        : 'cursor-not-allowed border-white/5 bg-slate-950/40 text-slate-500 opacity-50'
                  }`}
                >
                  +{pct}%
                </button>
              )
            })}
            {maxAffordable > 0 && maxAffordable < offer.maxAddPercent && (
              <button
                type="button"
                onClick={() => setSelectedPercent(maxAffordable)}
                className={`cursor-pointer rounded-xl border px-2.5 py-1 text-[11px] font-extrabold transition ${
                  clampedDelta === maxAffordable
                    ? 'border-emerald-300 bg-emerald-400 text-slate-950'
                    : 'border-emerald-400/40 bg-emerald-950/50 text-emerald-200 hover:bg-emerald-900/60'
                }`}
              >
                Maks Mampu (+{maxAffordable}%)
              </button>
            )}
          </div>
        </div>

        {/* Transparent Cost & Dividend Breakdown */}
        <div className="mb-3 space-y-1.5 rounded-2xl border border-white/15 bg-slate-950/70 p-3 text-xs">
          <div className="flex items-center justify-between text-slate-300">
            <span>Nilai Dasar Saham (+{clampedDelta}% × ${offer.valuation.toLocaleString()})</span>
            <span className="font-bold text-white">${baseShareCost.toLocaleString()}</span>
          </div>
          <div className="flex items-center justify-between text-amber-200">
            <span>
              Premi Masuk Wajib (+{premiPctLabel}%{isFullHotel ? ' Full Hotel' : ''}) → ke {owner?.name ?? 'Pemilik'}
            </span>
            <span className="font-bold">+${premiumCost.toLocaleString()}</span>
          </div>
          <div className="rounded-lg bg-slate-900/75 px-2 py-1 text-[10px] font-semibold text-slate-300">
            Rumus Harga: <code>${offer.valuation.toLocaleString()} × {clampedDelta}% × {(1 + premiumRate).toFixed(2)} = ${totalCost.toLocaleString()}</code>
          </div>
          <div className="flex items-center justify-between border-t border-white/10 pt-1.5 font-display text-sm font-extrabold">
            <span className="text-white">Total Harga Masuk</span>
            <span className={canAfford ? 'text-amber-300' : 'text-rose-400'}>
              ${totalCost.toLocaleString()}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span className="text-slate-400">Kasmu Setelah Invest (Saat ini: ${currentPlayer.cash.toLocaleString()})</span>
            <span className={remainingCash < 150 ? 'text-amber-300' : 'text-emerald-300'}>
              ${remainingCash.toLocaleString()}
            </span>
          </div>
          {sampleRents.length > 0 && (
            <div className="mt-1 flex items-center justify-between rounded-xl border border-emerald-400/30 bg-emerald-950/40 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200">
              <span className="flex items-center gap-1">
                <TrendingUp className="h-3.5 w-3.5 text-emerald-300" />
                Proyeksi Dividenmu / Injak Lawan (+15% Korporat):
              </span>
              <span className="font-extrabold text-emerald-300">
                {minDiv === maxDiv
                  ? `+$${minDiv.toLocaleString()}`
                  : `+$${minDiv.toLocaleString()}–$${maxDiv.toLocaleString()}`}
              </span>
            </div>
          )}
          {projectedTotalPercent >= MAX_COMPLEX_INVESTOR_SHARE ? (
            <div className="mt-1 flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-950/50 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
              <span>
                Target 40% Tercapai! Mendarat lagi di kompleks ini 100% GRATIS SEWA ($0).
              </span>
            </div>
          ) : (
            <div className="mt-1 rounded-xl border border-amber-400/40 bg-amber-950/45 px-2.5 py-1.5 text-[10.5px] leading-snug font-bold text-amber-100">
              <div>
                ⚠️ Saham akhir <strong>{projectedTotalPercent}% (&lt; 40%)</strong>: Gratis Sewa $0{' '}
                <strong>hanya aktif di 40%</strong>!
              </div>
              <div className="mt-0.5 text-amber-200/90">
                Rumus bayar saat singgah lagi: <code>(Sewa × 50%) - {projectedTotalPercent}%</code>
                {sampleRents.length > 0 ? (
                  <>
                    {' '}
                    → estimasi bayar{' '}
                    <strong>
                      {minSelfPay === maxSelfPay
                        ? `$${minSelfPay.toLocaleString()}`
                        : `$${minSelfPay.toLocaleString()}–$${maxSelfPay.toLocaleString()}`}
                    </strong>{' '}
                    (dari sewa {minSampleRent === maxSampleRent ? `$${minSampleRent}` : `$${minSampleRent}–$${maxSampleRent}`})
                  </>
                ) : (
                  <> (cth sewa $1.000 → bayar ${samplePartialRentOn1000})</>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Detailed Helpful Rules Box (helps player understand complex investor rules) */}
        <div className="mb-4 rounded-2xl border border-sky-400/35 bg-sky-950/35 p-3 text-[11px] leading-relaxed text-slate-200">
          <div className="mb-1.5 flex items-center gap-1.5 font-display text-xs font-extrabold text-sky-300">
            <Info className="h-3.5 w-3.5 shrink-0" />
            <span>Panduan Penting Kartu Investor</span>
          </div>
          <ul className="space-y-1 text-[10.5px]">
            <li className="flex items-start gap-1.5">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
              <span>
                <strong>Syarat Gratis Sewa ($0 vs Diskon):</strong> Gratis sewa penuh{' '}
                <strong>hanya aktif di 40%</strong>. Bila masih 1%–39%, tetap bayar memakai rumus{' '}
                <code>(Sewa × 50%) - saham%</code> (cth sewa $1.000 dgn 20% = $400) lalu dapat opsi Top-Up.
              </span>
            </li>
            <li className="flex items-start gap-1.5">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span>
                <strong>Korporat +15% &amp; Proteksi:</strong> Sewa kompleks naik +15% (bisa stack),
                kebal <strong>Ambil Alih &amp; Tukar Paksa</strong>, tapi{' '}
                <strong>Bongkar Rumah, Paksa Gadai &amp; Embargo tetap mempan</strong>. Premi masuk
                +25% (<strong>+50% jika sudah Full Hotel</strong>).
              </span>
            </li>
            <li className="flex items-start gap-1.5">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" />
              <span>
                <strong>Bagi Hasil, Patungan &amp; Jual Saham:</strong> Kamu terima {projectedTotalPercent}% sewa lawan &amp; jual rumah, dan wajib patungan {projectedTotalPercent}% bangun/renovasi/sewa terbalik. Bisa{' '}
                <strong>jual sebagian/semua ke Bank (75% valuasi)</strong> di Dompet Kartu atau{' '}
                <strong>Trade wajib full</strong> ke pemain lain.
              </span>
            </li>
            <li className="flex items-start gap-1.5">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300" />
              <span>
                <strong>Batas Portofolio &amp; Dilusi:</strong> Maksimal beli di{' '}
                <strong>{MAX_PLAYER_INVESTED_COMPLEXES} kompleks</strong> per pemain (slotmu setelah
                ini: <strong>{slotAfterInvest}/{MAX_PLAYER_INVESTED_COMPLEXES}</strong>; Top-Up di
                kompleks yg sudah dipegang tetap boleh hingga 40%, dan warisan saham lawan bangkrut
                tetap bisa diterima). Jika kas kurang saat tagihan patungan muncul,{' '}
                <strong>% sahammu otomatis turun (dilusi)</strong>. Petak digadai memberi $0 dividen;
                tidak ada fitur Buyback pemilik.
              </span>
            </li>
          </ul>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2">
          <GameButton
            variant="slate"
            size="md"
            onClick={() =>
              dispatchAction({
                type: 'RESPOND_INVESTMENT_OFFER',
                playerId: currentPlayer.id,
                sharePercent: 0,
              })
            }
          >
            LEWATI
          </GameButton>
          <GameButton
            variant="gold"
            size="md"
            disabled={!canAfford}
            onClick={() =>
              dispatchAction({
                type: 'RESPOND_INVESTMENT_OFFER',
                playerId: currentPlayer.id,
                sharePercent: clampedDelta,
              })
            }
          >
            {isTopUp ? `TOP-UP +${clampedDelta}%` : `INVEST ${clampedDelta}%`} ($
            {totalCost.toLocaleString()})
          </GameButton>
        </div>
        </div>
      </GamePanel>
    </GameModal>
  )
}
