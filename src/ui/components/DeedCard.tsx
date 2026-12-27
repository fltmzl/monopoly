import { useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { Building2, Home, RotateCw } from 'lucide-react'
import { withAssetVersion } from '../../assetUrl'
import {
  COLOR_GROUP_HEX,
  RAILROAD_RENT_LEVELS,
  UTILITY_DICE_MULTIPLIERS,
  formatRentMultiplier,
  getRentPhaseMultiplier,
} from '../../engine'
import type { AsianCountryCode, Tile } from '../../engine'

const REGION_LABEL_BY_CODE: Partial<Record<AsianCountryCode, string>> = {
  jt_brebes: 'Brebes',
  jt_pemalang: 'Pemalang',
  jt_pekalongan: 'Pekalongan',
  jt_cilacap: 'Cilacap',
  jt_kebumen: 'Kebumen',
  jt_kudus: 'Kudus',
  jt_magelang: 'Magelang',
  jt_semarang: 'Semarang',
  jt_solo: 'Solo',
  jt_jogja: 'Yogyakarta',
  jt_purwokerto: 'Purwokerto',
  vn: 'Vietnam',
  kh: 'Kamboja',
  th: 'Thailand',
  my: 'Malaysia',
  in: 'India',
  id: 'Indonesia',
  cn: 'Tiongkok',
  kr: 'Korea Selatan',
  jp: 'Jepang',
  ae: 'UEA',
  sg: 'Singapura',
}
import { CountryFlag } from './CountryFlag'

export interface DeedCardProps {
  tile: Tile
  subtitle?: string
  activeRent?: number | string
  currentPrice?: number
  houseLevel?: number
  mortgaged?: boolean
  rentPhase?: number
  defaultFlipped?: boolean
  footer?: ReactNode
  note?: ReactNode
}

function RentTableRow({
  label,
  value,
  badgeNumber,
  active = false,
  isLast = false,
}: {
  label: string
  value: string
  badgeNumber?: number
  active?: boolean
  isLast?: boolean
}) {
  return (
    <div
      className={`flex items-center justify-between py-1.5 text-xs short:py-0.5 short:text-[0.72rem] ${
        active ? '-mx-2 rounded-lg bg-amber-100/90 px-2 ring-1 ring-amber-400/80 short:-mx-1.5 short:px-1.5' : ''
      } ${isLast ? '' : 'border-b border-slate-300/75'}`}
    >
      <div className="flex items-center gap-2 font-bold text-slate-600 short:gap-1.5">
        {badgeNumber !== undefined ? (
          <span
            className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-extrabold text-white short:h-3.5 short:w-3.5 short:text-[0.6rem] ${
              active ? 'bg-amber-600' : 'bg-slate-700'
            }`}
          >
            {badgeNumber}
          </span>
        ) : (
          <span className="w-4 short:w-3.5" />
        )}
        <span className={active ? 'font-extrabold text-slate-900' : ''}>{label}</span>
      </div>
      <div className="flex items-center gap-3 font-display text-sm font-extrabold text-slate-800 short:gap-2 short:text-xs">
        <span className="text-slate-400">:</span>
        <span className={`min-w-[44px] text-right short:min-w-[2.75rem] ${active ? 'text-amber-700' : ''}`}>{value}</span>
      </div>
    </div>
  )
}

export function DeedCard({
  tile,
  subtitle = 'kartu hak milik',
  activeRent,
  currentPrice,
  houseLevel = 0,
  mortgaged = false,
  rentPhase = 1,
  defaultFlipped = false,
  footer,
  note,
}: DeedCardProps) {
  const [isFlipped, setIsFlipped] = useState(defaultFlipped)

  const complexColor = tile.group
    ? COLOR_GROUP_HEX[tile.group]
    : tile.type === 'railroad'
      ? '#d694ff'
      : tile.type === 'toll_bridge'
        ? '#0f766e'
        : tile.type === 'commercial_hub'
          ? '#be185d'
          : tile.type === 'monument'
            ? '#b45309'
            : '#0ea5e9'

  const price = currentPrice ?? (tile.price ?? 0)
  const baseRent = tile.type === 'monument' ? (currentPrice ?? (tile.baseRent ?? 200)) : (tile.baseRent ?? 0)
  const phaseMultiplier = getRentPhaseMultiplier(rentPhase)
  const phaseMultiplierLabel = formatRentMultiplier(phaseMultiplier)
  const isMall = tile.type === 'commercial_hub'
  const maxUpgradeLevel = isMall ? 3 : 5
  const clampedLevel =
    tile.type === 'property' || isMall
      ? Math.max(0, Math.min(maxUpgradeLevel, houseLevel))
      : 0
  const rentLabel =
    tile.type === 'railroad'
      ? 'harga sewa bandara'
      : tile.type === 'utility'
        ? 'tarif sewa utilitas'
        : tile.type === 'toll_bridge'
          ? 'tarif tol lintasan'
          : tile.type === 'monument'
            ? 'harga sewa monumen'
            : isMall
              ? clampedLevel >= 1
                ? `harga sewa mall (lv.${clampedLevel})`
                : 'harga sewa mall'
              : clampedLevel >= 5
                ? 'harga sewa (hotel)'
                : clampedLevel >= 1
                  ? `harga sewa (${clampedLevel} rumah)`
                  : 'harga sewa tanah'

  const scaledBaseRent = Math.floor(baseRent * phaseMultiplier)
  const scaledUtilityOneX = Math.floor(UTILITY_DICE_MULTIPLIERS[0] * phaseMultiplier)
  const scaledUtilityTwoX = Math.floor(UTILITY_DICE_MULTIPLIERS[1] * phaseMultiplier)
  const rentDisplay =
    activeRent !== undefined
      ? typeof activeRent === 'number'
        ? `$${activeRent}`
        : activeRent
      : tile.type === 'utility'
        ? `${scaledUtilityOneX}x Dadu`
        : `$${scaledBaseRent}`

  const isBoosted =
    clampedLevel === 0 &&
    typeof activeRent === 'number' &&
    baseRent > 0 &&
    activeRent >= Math.floor(baseRent * 2 * phaseMultiplier)
  const rawRentLevels = tile.rentLevels ?? [
    tile.baseRent ?? 10,
    (tile.baseRent ?? 10) * 4,
    (tile.baseRent ?? 10) * 11,
    (tile.baseRent ?? 10) * 24,
    (tile.baseRent ?? 10) * 35,
    (tile.baseRent ?? 10) * 48,
  ]
  const rentLevels = rawRentLevels.map((lvl) => Math.floor(lvl * phaseMultiplier))
  const houseCost = tile.houseCost ?? 100
  const mortgage = tile.mortgageValue ?? Math.floor(price / 2)
  const useDarkTextOnFront = tile.group === 'yellow' || tile.type === 'railroad'

  return (
    <div
      className={
        note || footer
          ? 'w-full space-y-3 short:grid short:grid-cols-[20.5rem_1fr] short:items-center short:gap-3.5 short:space-y-0'
          : 'w-full space-y-3'
      }
    >
      {/* Interactive 3D Flippable Physical Card */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setIsFlipped((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setIsFlipped((v) => !v)
          }
        }}
        className="group relative h-[380px] w-full cursor-pointer select-none [perspective:1200px] short:h-[24.5rem] sm:h-[475px]"
      >
        <motion.div
          animate={{ rotateY: isFlipped ? 180 : 0 }}
          transition={{ type: 'spring', stiffness: 250, damping: 22 }}
          style={{ transformStyle: 'preserve-3d', WebkitTransformStyle: 'preserve-3d' }}
          className="relative h-full w-full"
        >
          {/* ================= FRONT FACE (Kartu Hak Milik) ================= */}
          <div
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              transform: 'rotateY(0deg) translateZ(1px)',
              visibility: isFlipped ? 'hidden' : 'visible',
              pointerEvents: isFlipped ? 'none' : 'auto',
            }}
            className={`absolute inset-0 rounded-[26px] bg-white p-2.5 shadow-[0_12px_0_#1e293b,0_25px_50px_rgba(0,0,0,0.6)] transition-opacity duration-150 short:rounded-[20px] short:p-2 ${
              isFlipped ? 'opacity-0' : 'opacity-100'
            }`}
          >
            <div
              className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[18px] short:rounded-[14px]"
              style={{ backgroundColor: complexColor }}
            >
              {/* Landmark Artwork occupying lower 62% blending smoothly into card color */}
              {tile.image && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] overflow-hidden">
                  <img
                    src={withAssetVersion(tile.image)}
                    alt={tile.name}
                    className="h-full w-full object-cover"
                    style={{
                      maskImage: 'linear-gradient(to bottom, transparent 0%, transparent 6%, black 48%)',
                      WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, transparent 6%, black 48%)',
                    }}
                  />
                </div>
              )}

              {/* Top Card Typography (mirrors physical card layout) */}
              <div
                className={`relative z-10 p-4 short:p-3.5 sm:p-5 ${
                  useDarkTextOnFront ? 'text-slate-900' : 'text-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h2
                      className={`font-display text-xl leading-tight font-extrabold tracking-wide short:text-[1.65rem] sm:text-3xl ${
                        useDarkTextOnFront ? '' : 'game-text-shadow'
                      }`}
                    >
                      {tile.name}
                    </h2>
                    <div
                      className={`my-1.5 h-[1.5px] w-28 short:my-1.5 short:w-24 sm:my-2 sm:w-32 ${
                        useDarkTextOnFront ? 'bg-slate-900/35' : 'bg-white/45'
                      }`}
                    />
                    <div
                      className={`text-[11px] font-bold tracking-wide lowercase short:text-xs sm:text-xs ${
                        useDarkTextOnFront ? 'text-slate-800/85' : 'text-white/90'
                      }`}
                    >
                      {rentLabel}
                    </div>
                    <div className="mt-0.5">
                      <span
                        className={`font-display text-3xl leading-none font-extrabold short:text-[2.6rem] sm:text-5xl ${
                          useDarkTextOnFront ? 'text-slate-950' : 'text-white game-text-shadow'
                        }`}
                      >
                        {rentDisplay}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1.5 text-right">
                    <span
                      className={`max-w-[90px] text-[10px] leading-tight font-extrabold lowercase ${
                        useDarkTextOnFront ? 'text-slate-800/80' : 'text-white/90'
                      }`}
                    >
                      {subtitle}
                    </span>
                    {tile.countryCode && (
                      <div className="flex items-center gap-1.5">
                        <CountryFlag
                          code={tile.countryCode}
                          className={tile.countryCode.startsWith('jt_') ? 'h-8 w-8 sm:h-9 sm:w-9' : 'h-5 w-8'}
                        />
                        {REGION_LABEL_BY_CODE[tile.countryCode] && (
                          <span
                            className={`text-[11px] font-black tracking-wide sm:text-xs ${
                              useDarkTextOnFront ? 'text-slate-900' : 'text-white game-text-shadow'
                            }`}
                          >
                            {REGION_LABEL_BY_CODE[tile.countryCode]}
                          </span>
                        )}
                      </div>
                    )}
                    {phaseMultiplier > 1 && (
                      <span className="inline-flex items-center whitespace-nowrap rounded-full border border-amber-300/60 bg-slate-950/75 px-2.5 py-0.5 text-[10px] font-black text-amber-300 shadow-xs backdrop-blur-xs">
                        🔥 Fase {rentPhase} • {phaseMultiplierLabel}
                      </span>
                    )}
                    {mortgaged ? (
                      <span className="inline-flex items-center whitespace-nowrap rounded-full border border-rose-300/60 bg-rose-600/90 px-2.5 py-0.5 text-[10px] font-black tracking-wide text-white uppercase shadow-xs">
                        Tergadai
                      </span>
                    ) : !isMall && clampedLevel >= 5 ? (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-amber-300/60 bg-rose-600/90 px-2.5 py-0.5 text-[10px] font-black text-amber-200 shadow-xs">
                        <Building2 className="h-3 w-3 shrink-0" />
                        <span>Hotel</span>
                      </span>
                    ) : clampedLevel >= 1 ? (
                      <span
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-1 shadow-xs backdrop-blur-xs ${
                          useDarkTextOnFront
                            ? 'border-slate-900/20 bg-slate-900/15'
                            : 'border-white/25 bg-black/25'
                        }`}
                      >
                        {isMall ? (
                          <span className="flex items-center gap-1 text-[10px] font-black text-amber-200">
                            <Building2 className="h-3 w-3 shrink-0" />
                            Lv.{clampedLevel}
                          </span>
                        ) : (
                          Array.from({ length: clampedLevel }).map((_, i) => (
                            <Home
                              key={i}
                              className={`h-3 w-3 shrink-0 ${
                                useDarkTextOnFront
                                  ? 'fill-emerald-600 text-emerald-900'
                                  : 'fill-emerald-400 text-emerald-100'
                              }`}
                            />
                          ))
                        )}
                      </span>
                    ) : isBoosted ? (
                      <span
                        className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-extrabold shadow-xs backdrop-blur-xs ${
                          useDarkTextOnFront
                            ? 'border-amber-700/30 bg-amber-300 text-slate-950'
                            : 'border-amber-200/45 bg-amber-300/95 text-slate-950'
                        }`}
                      >
                        2x Komplek
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* Bottom bar: purchase price tag + flip prompt */}
              <div className="relative z-10 flex items-center justify-between gap-2 p-3 short:p-2.5">
                {price > 0 ? (
                  <span className="inline-flex items-center whitespace-nowrap rounded-full border border-white/25 bg-slate-950/75 px-2.5 py-1 text-[10px] font-extrabold text-amber-300 shadow backdrop-blur-xs short:px-2.5 short:py-0.5 short:text-[0.6875rem]">
                    {tile.type === 'monument' ? `Nilai $${price}` : `Harga Beli $${price}`}
                  </span>
                ) : (
                  <span />
                )}
                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-white/30 bg-slate-950/80 px-2.5 py-1 text-[10px] font-extrabold text-white shadow backdrop-blur-xs transition group-hover:scale-105 short:px-2.5 short:py-0.5 short:text-[0.6875rem]">
                  <RotateCw className="h-3 w-3 text-amber-300" />
                  <span className="short:hidden">Balik Kartu (Sewa)</span>
                  <span className="hidden short:inline">Balik (Sewa)</span>
                </span>
              </div>
            </div>
          </div>

          {/* ================= BACK FACE (Daftar Biaya Sewa) ================= */}
          <div
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              transform: 'rotateY(180deg) translateZ(1px)',
              visibility: isFlipped ? 'visible' : 'hidden',
              pointerEvents: isFlipped ? 'auto' : 'none',
            }}
            className={`absolute inset-0 flex flex-col justify-between overflow-y-auto rounded-[26px] border-4 border-white bg-[#f8fafc] p-5 text-slate-800 shadow-[0_12px_0_#1e293b,0_25px_50px_rgba(0,0,0,0.6)] transition-opacity duration-150 short:rounded-[20px] short:p-3 ${
              isFlipped ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-500 short:hidden">Daftar</div>
                <h3 className="font-display text-2xl leading-none font-extrabold text-slate-700 short:text-lg">
                  Biaya Sewa
                </h3>
                {phaseMultiplier > 1 && (
                  <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 ring-1 ring-amber-400/70">
                    🔥 Fase {rentPhase} (Sewa {phaseMultiplierLabel})
                  </span>
                )}
              </div>
              <div className="flex flex-col items-end gap-1">
                <span
                  className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-xs short:px-2 short:text-[0.625rem]"
                  style={{ backgroundColor: complexColor }}
                >
                  {tile.shortName}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 short:text-[0.625rem]">
                  <RotateCw className="h-2.5 w-2.5" />
                  Depan
                </span>
              </div>
            </div>

            {/* Rent Table Box (single vertical column on all viewports) */}
            <div className="rounded-2xl border-2 border-slate-400/60 bg-white px-3.5 py-1.5 short:rounded-xl short:px-3 short:py-1">
              {tile.type === 'property' ? (
                <>
                  <RentTableRow label="Tanah" value={`$${rentLevels[0]}`} active={clampedLevel === 0} />
                  <RentTableRow label="Rumah" value={`$${rentLevels[1]}`} badgeNumber={1} active={clampedLevel === 1} />
                  <RentTableRow label="Rumah" value={`$${rentLevels[2]}`} badgeNumber={2} active={clampedLevel === 2} />
                  <RentTableRow label="Rumah" value={`$${rentLevels[3]}`} badgeNumber={3} active={clampedLevel === 3} />
                  <RentTableRow label="Rumah" value={`$${rentLevels[4]}`} badgeNumber={4} active={clampedLevel === 4} />
                  <RentTableRow label="Hotel" value={`$${rentLevels[5]}`} active={clampedLevel === 5} isLast />
                </>
              ) : isMall ? (
                <>
                  <RentTableRow label="Mall Dasar" value={`$${rentLevels[0]}`} active={clampedLevel === 0} />
                  <RentTableRow label="Mall Lv.1" value={`$${rentLevels[1]}`} badgeNumber={1} active={clampedLevel === 1} />
                  <RentTableRow label="Mall Lv.2" value={`$${rentLevels[2]}`} badgeNumber={2} active={clampedLevel === 2} />
                  <RentTableRow label="Mall Lv.3" value={`$${rentLevels[3]}`} badgeNumber={3} active={clampedLevel >= 3} isLast />
                </>
              ) : tile.type === 'toll_bridge' ? (
                <>
                  <RentTableRow label="Tarif Tol Tetap" value={`$${scaledBaseRent}`} isLast />
                </>
              ) : tile.type === 'monument' ? (
                <>
                  <RentTableRow label="Sewa Monumen" value={`$${scaledBaseRent}`} />
                  <RentTableRow
                    label="Biaya Ambil Alih (1,5×)"
                    value={`$${Math.round(price * 1.5)}`}
                    isLast
                  />
                </>
              ) : tile.type === 'railroad' ? (
                <>
                  {RAILROAD_RENT_LEVELS.map((amount, idx) => (
                    <RentTableRow
                      key={idx}
                      label="Bandara"
                      value={`$${Math.floor(amount * phaseMultiplier)}`}
                      badgeNumber={idx + 1}
                      isLast={idx === RAILROAD_RENT_LEVELS.length - 1}
                    />
                  ))}
                </>
              ) : (
                <>
                  <RentTableRow label="1 Utilitas" value={`${scaledUtilityOneX}x Dadu`} />
                  <RentTableRow
                    label="2 Utilitas"
                    value={`${scaledUtilityTwoX}x Dadu`}
                    isLast
                  />
                </>
              )}
            </div>

            {/* House & Hotel construction costs */}
            {tile.type === 'property' ? (
              <div className="space-y-0.5 px-1 text-[11px] font-bold text-slate-600 short:flex short:items-center short:justify-between short:space-y-0 short:text-[0.65rem]">
                <div>
                  1 Rumah: <span className="font-extrabold text-slate-900">${houseCost}</span>
                </div>
                <div>
                  1 Hotel:{' '}
                  <span className="font-extrabold text-slate-900">${houseCost} + 4 Rmh</span>
                </div>
              </div>
            ) : isMall ? (
              <div className="space-y-0.5 px-1 text-[11px] font-bold text-slate-600 short:text-[0.65rem]">
                <div>
                  Upgrade Mall (Lv.1–3):{' '}
                  <span className="font-extrabold text-slate-900">${houseCost} / level</span>
                </div>
              </div>
            ) : (
              <div className="px-1 text-[11px] font-bold text-slate-500 short:text-[0.625rem] short:leading-tight">
                {tile.type === 'railroad'
                  ? 'Sewa naik berlipat tiap tambahan bandara yang kamu miliki.'
                  : tile.type === 'toll_bridge'
                    ? 'Setiap pemain yang melintas atau berhenti tepat di sini membayar tarif tol tetap.'
                    : tile.type === 'monument'
                      ? 'Setelah membayar sewa, lawan dapat membeli alih monumen seharga 1,5× harga sekarang (harga & sewa ikut naik).'
                      : 'Sewa dihitung dari angka dadu dikalikan pengali utilitas.'}
              </div>
            )}

            {/* Hipotik Pill + Note Box */}
            <div className="flex items-center gap-2 rounded-2xl border border-slate-400/70 bg-white p-1.5 short:rounded-xl short:p-1">
              <div className="shrink-0 whitespace-nowrap rounded-xl bg-slate-600 px-3 py-1.5 font-display text-xs font-extrabold text-white short:rounded-lg short:px-2 short:py-1 short:text-[0.65rem]">
                Hipotik: ${mortgage}
              </div>
              <div className="text-[9px] leading-tight font-bold text-slate-500 short:text-[0.58rem]">
                <span className="font-extrabold text-slate-700">Note:</span>{' '}
                {tile.type === 'property'
                  ? '1 komplek penuh = sewa 2x lipat.'
                  : isMall
                    ? 'Upgrade Mall hingga Lv.3 untuk maksimalkan sewa.'
                    : tile.type === 'monument'
                      ? 'Monumen kebal terhadap kartu tukar/rampas standar.'
                      : 'Nilai hipotik 50% harga beli properti.'}
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {(note || footer) && (
        <div className="space-y-3 short:flex short:max-h-[24.5rem] short:flex-col short:justify-center short:gap-2.5 short:space-y-0 short:overflow-y-auto short:rounded-2xl short:border short:border-white/15 short:bg-slate-950/80 short:p-3.5 short:shadow-xl short:backdrop-blur-md">
          {note && (
            <div className="text-center text-xs font-bold text-sky-200 short:text-left">
              {note}
            </div>
          )}
          {footer && <div>{footer}</div>}
        </div>
      )}
    </div>
  )
}
