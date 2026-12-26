import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { RotateCw } from 'lucide-react'
import type { GameCard } from '../engine'
import { useGameStore } from '../store/gameStore'
import { GameButton, GameModal } from './components'

function CardPaperPattern() {
  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.07]"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 320 420"
      preserveAspectRatio="xMidYMid slice"
    >
      <g fill="none" stroke="#0f172a" strokeWidth="3" strokeLinecap="round">
        <path d="M24 62 L52 48 L38 76 Z" />
        <circle cx="272" cy="58" r="14" strokeDasharray="4 4" />
        <path d="M235 165 Q265 145 292 170" />
        <circle cx="48" cy="215" r="10" />
        <path d="M28 335 L58 320 L46 352 Z" />
        <rect x="248" y="310" width="26" height="20" rx="4" transform="rotate(14 261 320)" />
        <path d="M135 385 Q165 370 190 392" strokeDasharray="5 5" />
      </g>
    </svg>
  )
}

function CardPhysicalArtwork({ card }: { card: GameCard }) {
  const kind = card.effect.kind

  // 1. Gold Coins Cascade (cash gain / collect from all / tax leader / free unmortgage / pot / per-property bonus)
  if (
    (kind === 'cash' && card.effect.delta > 0) ||
    kind === 'collect_from_all' ||
    kind === 'tax_leader' ||
    kind === 'free_unmortgage' ||
    kind === 'steal_pot_percent' ||
    kind === 'cash_per_property'
  ) {
    return (
      <svg viewBox="0 0 220 150" className="h-36 w-full drop-shadow-sm">
        <defs>
          <radialGradient id="coinGold" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="55%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#ca8a04" />
          </radialGradient>
        </defs>
        {[
          { cx: 54, cy: 48, rx: 19, ry: 15, rot: -18 },
          { cx: 112, cy: 36, rx: 16, ry: 13, rot: 22 },
          { cx: 168, cy: 52, rx: 21, ry: 17, rot: 14 },
          { cx: 82, cy: 96, rx: 23, ry: 18, rot: -8 },
          { cx: 146, cy: 102, rx: 20, ry: 16, rot: 28 },
          { cx: 188, cy: 112, rx: 15, ry: 12, rot: -25 },
          { cx: 36, cy: 108, rx: 16, ry: 13, rot: 16 },
        ].map((c, i) => (
          <g key={i} transform={`translate(${c.cx} ${c.cy}) rotate(${c.rot})`}>
            <ellipse cx="0" cy="4" rx={c.rx} ry={c.ry} fill="#a16207" />
            <ellipse cx="0" cy="0" rx={c.rx} ry={c.ry} fill="url(#coinGold)" stroke="#fef9c3" strokeWidth="1.8" />
            <ellipse cx="0" cy="0" rx={c.rx * 0.65} ry={c.ry * 0.62} fill="none" stroke="#eab308" strokeWidth="1.5" />
            <text
              x="0"
              y="4"
              textAnchor="middle"
              fontSize="13"
              fontWeight="900"
              fill="#854d0e"
              fontFamily="sans-serif"
            >
              $
            </text>
          </g>
        ))}
      </svg>
    )
  }

  // 1b. Holdable Protection / Discount Cards
  if (
    kind === 'angel_card' ||
    kind === 'takeover_shield_card' ||
    kind === 'build_discount_card'
  ) {
    const badgeColor =
      kind === 'angel_card'
        ? '#0284c7'
        : kind === 'build_discount_card'
          ? '#059669'
          : '#7c3aed'
    const fillColor =
      kind === 'angel_card'
        ? '#38bdf8'
        : kind === 'build_discount_card'
          ? '#34d399'
          : '#a78bfa'
    const emblem =
      kind === 'angel_card' ? '★' : kind === 'build_discount_card' ? '50%' : '🛡️'
    return (
      <svg viewBox="0 0 220 150" className="h-36 w-full drop-shadow-md">
        <path
          d="M110 78 C82 54, 42 42, 22 62 C36 72, 46 82, 30 92 C52 96, 78 96, 110 88 Z"
          fill="#fef08a"
          stroke="#eab308"
          strokeWidth="2.5"
        />
        <path
          d="M110 78 C138 54, 178 42, 198 62 C184 72, 174 82, 190 92 C168 96, 142 96, 110 88 Z"
          fill="#fef08a"
          stroke="#eab308"
          strokeWidth="2.5"
        />
        <ellipse cx="110" cy="24" rx="28" ry="8" fill="none" stroke="#facc15" strokeWidth="5" />
        <path
          d="M78 48 L110 38 L142 48 V84 C142 108, 125 124, 110 132 C95 124, 78 108, 78 84 Z"
          fill={fillColor}
          stroke={badgeColor}
          strokeWidth="3.5"
        />
        <text
          x="110"
          y="92"
          textAnchor="middle"
          fontSize={kind === 'build_discount_card' ? '20' : '25'}
          fontWeight="900"
          fill="#ffffff"
        >
          {emblem}
        </text>
      </svg>
    )
  }

  // 1c. Strategic Sabotage / Twist / Comeback Icons
  if (
    kind === 'forced_takeover' ||
    kind === 'swap_property' ||
    kind === 'free_upgrade' ||
    kind === 'rent_boost' ||
    kind === 'force_mortgage' ||
    kind === 'demolish_house' ||
    kind === 'embargo_group' ||
    kind === 'deport_opponent' ||
    kind === 'risk_choice' ||
    kind === 'summon_all' ||
    kind === 'extra_turn' ||
    kind === 'robin_hood' ||
    kind === 'reverse_rent' ||
    kind === 'place_trap'
  ) {
    const circleFill =
      kind === 'forced_takeover' ||
      kind === 'force_mortgage' ||
      kind === 'demolish_house' ||
      kind === 'embargo_group' ||
      kind === 'deport_opponent' ||
      kind === 'place_trap'
        ? '#ef4444'
        : kind === 'free_upgrade' || kind === 'robin_hood'
          ? '#10b981'
          : kind === 'extra_turn' || kind === 'summon_all'
            ? '#0284c7'
            : kind === 'reverse_rent'
              ? '#9333ea'
              : '#f59e0b'
    const symbol =
      kind === 'forced_takeover'
        ? '⚡'
        : kind === 'free_upgrade'
          ? '+1'
          : kind === 'rent_boost'
            ? '2×'
            : kind === 'force_mortgage'
              ? '💸'
              : kind === 'demolish_house'
                ? '🏚️'
                : kind === 'embargo_group'
                  ? '🚫'
                  : kind === 'deport_opponent'
                    ? '🚔'
                    : kind === 'risk_choice'
                      ? '🎲'
                      : kind === 'summon_all'
                        ? '🧲'
                        : kind === 'extra_turn'
                          ? '+1🎲'
                          : kind === 'robin_hood'
                            ? '⚖️'
                            : kind === 'reverse_rent'
                              ? '🔁'
                              : kind === 'place_trap'
                                ? '💣'
                                : '⇄'
    return (
      <svg viewBox="0 0 220 150" className="h-36 w-full drop-shadow-md">
        <rect x="44" y="42" width="58" height="74" rx="10" fill="#bae6fd" stroke="#0284c7" strokeWidth="3" transform="rotate(-10 73 79)" />
        <rect x="118" y="34" width="58" height="74" rx="10" fill="#fde68a" stroke="#d97706" strokeWidth="3" transform="rotate(10 147 71)" />
        <circle
          cx="110"
          cy="78"
          r="26"
          fill={circleFill}
          stroke="#ffffff"
          strokeWidth="3"
        />
        <text x="110" y="86" textAnchor="middle" fontSize="19" fontWeight="900" fill="#ffffff">
          {symbol}
        </text>
      </svg>
    )
  }

  // 2. Bright Yellow Suitcase + Passport Sticker (Get Out of Jail Card)
  if (kind === 'get_out_of_jail_card') {
    return (
      <svg viewBox="0 0 220 155" className="h-36 w-full drop-shadow-md">
        {/* Pull handle */}
        <path d="M88 30 V14 H132 V30" fill="none" stroke="#1e293b" strokeWidth="6" strokeLinecap="round" />
        {/* Wheels */}
        <circle cx="72" cy="140" r="8" fill="#0f172a" />
        <circle cx="148" cy="140" r="8" fill="#0f172a" />
        {/* Main bright yellow suitcase body */}
        <rect x="52" y="30" width="116" height="106" rx="22" fill="#facc15" stroke="#ca8a04" strokeWidth="3" />
        {/* Ribbed grooves */}
        {[72, 92, 110, 128, 148].map((x) => (
          <line key={x} x1={x} y1="45" x2={x} y2="122" stroke="#eab308" strokeWidth="4" strokeLinecap="round" />
        ))}
        {/* Cute red sticker + gold star stamp */}
        <rect x="66" y="42" width="26" height="22" rx="5" fill="#ef4444" transform="rotate(-10 79 53)" />
        <circle cx="79" cy="53" r="5" fill="#fef08a" />
        <rect x="122" y="88" width="32" height="22" rx="11" fill="#dc2626" stroke="#ffffff" strokeWidth="2.5" />
        <circle cx="138" cy="99" r="5" fill="#ffffff" />
      </svg>
    )
  }

  // 3. Airplane Flight / Travel (move_to, nearest_railroad, move_steps, swap_position, charter_flight)
  if (
    kind === 'move_to' ||
    kind === 'nearest_railroad' ||
    kind === 'move_steps' ||
    kind === 'swap_position' ||
    kind === 'charter_flight'
  ) {
    return (
      <svg viewBox="0 0 220 150" className="h-36 w-full drop-shadow-sm">
        {/* Soft clouds */}
        <g fill="#e0f2fe">
          <circle cx="52" cy="108" r="18" />
          <circle cx="72" cy="102" r="22" />
          <circle cx="94" cy="110" r="15" />
          <circle cx="160" cy="44" r="14" />
          <circle cx="176" cy="40" r="18" />
        </g>
        {/* Dashed flight arc */}
        <path
          d="M28 118 Q95 95 162 48"
          fill="none"
          stroke="#0284c7"
          strokeWidth="4"
          strokeDasharray="8 7"
          strokeLinecap="round"
        />
        {/* Playful cartoon jetliner */}
        <g transform="translate(128 64) rotate(-24)">
          <path d="M-42 6 L-12 10 L-22 32 L-6 32 L14 10 L40 8 Q54 6 54 0 Q54 -6 40 -8 L14 -10 L-6 -32 L-22 -32 L-12 -10 L-42 -6 L-54 -18 L-60 -18 L-52 0 L-60 18 L-54 18 Z" fill="#0ea5e9" stroke="#0369a1" strokeWidth="2.5" />
          <ellipse cx="32" cy="0" rx="9" ry="4" fill="#bae6fd" />
        </g>
      </svg>
    )
  }

  // 4. Jail / Fine / Renovation Warning
  return (
    <svg viewBox="0 0 220 150" className="h-36 w-full drop-shadow-sm">
      {kind === 'go_to_jail' ? (
        <g>
          <rect x="64" y="26" width="92" height="102" rx="14" fill="#e2e8f0" stroke="#334155" strokeWidth="4" />
          {[84, 102, 120, 138].map((x) => (
            <line key={x} x1={x} y1="28" x2={x} y2="126" stroke="#1e293b" strokeWidth="6" />
          ))}
          <rect x="92" y="76" width="36" height="30" rx="6" fill="#f59e0b" stroke="#78350f" strokeWidth="3" />
          <path d="M99 76 V64 A11 11 0 0 1 121 64 V76" fill="none" stroke="#b45309" strokeWidth="5" />
        </g>
      ) : (
        <g>
          <rect x="58" y="42" width="104" height="74" rx="14" fill="#7c3aed" stroke="#4c1d95" strokeWidth="3" />
          <path d="M90 42 V30 H130 V42" fill="none" stroke="#4c1d95" strokeWidth="6" strokeLinecap="round" />
          <circle cx="152" cy="96" r="22" fill="#facc15" stroke="#a16207" strokeWidth="3" />
          <text x="152" y="103" textAnchor="middle" fontSize="22" fontWeight="900" fill="#78350f">
            $
          </text>
        </g>
      )}
    </svg>
  )
}

export function CardDrawModal() {
  const drawnCardPopup = useGameStore((s) => s.drawnCardPopup)
  const dismissDrawnCard = useGameStore((s) => s.dismissDrawnCard)
  const players = useGameStore((s) => s.game.players)
  const phase = useGameStore((s) => s.game.phase)
  const pendingDrawnCard = useGameStore((s) => s.game.pendingDrawnCard)
  const playMode = useGameStore((s) => s.playMode)
  const localPlayerId = useGameStore((s) => s.localPlayerId)
  const dispatchAction = useGameStore((s) => s.dispatchAction)
  const [isFlipped, setIsFlipped] = useState(false)

  const card = drawnCardPopup?.card ?? null
  const drawer = drawnCardPopup
    ? players.find((p) => p.id === drawnCardPopup.playerId)
    : null
  const isMyCard = playMode !== 'online' || drawnCardPopup?.playerId === localPlayerId
  const isChance = card?.deck === 'chance'

  const handleClose = () => {
    dismissDrawnCard()
    if (
      isMyCard &&
      drawnCardPopup &&
      phase === 'awaiting_card_reveal' &&
      pendingDrawnCard?.playerId === drawnCardPopup.playerId
    ) {
      void dispatchAction({ type: 'APPLY_DRAWN_CARD', playerId: drawnCardPopup.playerId })
    }
  }

  useEffect(() => {
    setIsFlipped(false)
  }, [card?.id, drawnCardPopup?.playerId])

  return (
    <GameModal
      open={Boolean(card)}
      maxWidthClass="max-w-[335px] sm:max-w-[350px]"
      zIndexClass="z-50"
      onBackdropClick={handleClose}
    >
      {card && (
        <div className="w-full space-y-3">
          {/* Physical Flippable Card */}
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
            className="group relative h-[350px] w-full cursor-pointer select-none [perspective:1200px] sm:h-[410px]"
          >
            <motion.div
              initial={{ rotateY: 180, scale: 0.85 }}
              animate={{ rotateY: isFlipped ? 180 : 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 230, damping: 21 }}
              style={{ transformStyle: 'preserve-3d', WebkitTransformStyle: 'preserve-3d' }}
              className="relative h-full w-full"
            >
              {/* FRONT FACE: Real Printed White Physical Card (Image #1 style) */}
              <div
                style={{
                  backfaceVisibility: 'hidden',
                  WebkitBackfaceVisibility: 'hidden',
                  transform: 'rotateY(0deg) translateZ(1px)',
                  visibility: isFlipped ? 'hidden' : 'visible',
                  pointerEvents: isFlipped ? 'none' : 'auto',
                }}
                className={`absolute inset-0 flex flex-col justify-between overflow-hidden rounded-[26px] border-4 border-white bg-[#f8fafc] p-5 text-slate-900 shadow-[0_12px_0_#1e293b,0_25px_50px_rgba(0,0,0,0.65)] transition-opacity duration-150 ${
                  isFlipped ? 'opacity-0' : 'opacity-100'
                }`}
              >
                <CardPaperPattern />

                {/* Top Deck Header + Drawer tag */}
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-[10px] font-black tracking-wider text-white uppercase shadow-xs ${
                      isChance ? 'bg-emerald-600' : 'bg-rose-600'
                    }`}
                  >
                    {isChance ? 'Kartu Undian' : 'Paspor Traveling'}
                  </span>
                  {drawer && (
                    <span className="text-[11px] font-extrabold text-slate-500">
                      {isMyCard ? 'Untuk ' : 'Ditarik '}
                      <strong style={{ color: drawer.color }}>{drawer.name}</strong>
                    </span>
                  )}
                </div>

                {/* Printed Card Illustration */}
                <div className="relative z-10 my-1 flex items-center justify-center">
                  <CardPhysicalArtwork card={card} />
                </div>

                {/* Clean Dark-Ink Printed Text Directly on White Paper */}
                <div className="relative z-10 space-y-1.5 text-center">
                  <h2 className="font-display text-xl leading-tight font-extrabold text-slate-900">
                    {card.title}
                  </h2>
                  <p className="text-sm leading-snug font-semibold text-slate-600">
                    {card.description}
                  </p>
                </div>

                {/* Bottom subtle corner badge matching real printed card */}
                <div className="relative z-10 flex items-center justify-between pt-2 text-[10px] font-bold text-slate-400">
                  <span>Polyville • Jelajah Asia</span>
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <RotateCw className="h-3 w-3" />
                    Balik
                  </span>
                </div>
              </div>

              {/* BACK FACE: Matching 3D Board Card Deck */}
              <div
                style={{
                  backfaceVisibility: 'hidden',
                  WebkitBackfaceVisibility: 'hidden',
                  transform: 'rotateY(180deg) translateZ(1px)',
                  visibility: isFlipped ? 'visible' : 'hidden',
                  pointerEvents: isFlipped ? 'auto' : 'none',
                }}
                className={`absolute inset-0 flex flex-col items-center justify-center rounded-[26px] border-8 border-white p-6 text-center text-white shadow-[0_12px_0_#1e293b,0_25px_50px_rgba(0,0,0,0.65)] transition-opacity duration-150 ${
                  isFlipped ? 'opacity-100' : 'opacity-0'
                } ${
                  isChance
                    ? 'bg-gradient-to-br from-emerald-500 to-emerald-800'
                    : 'bg-gradient-to-br from-rose-500 to-red-800'
                }`}
              >
                <div className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-white/80 bg-white/15 font-display text-3xl font-extrabold shadow-inner">
                  {isChance ? '🎲' : '🛂'}
                </div>
                <div className="mt-4 font-display text-2xl font-extrabold tracking-wide uppercase game-text-shadow">
                  {isChance ? 'Kartu Undian' : 'Paspor Traveling'}
                </div>
                <div className="mt-1 text-xs font-bold text-white/80">
                  Ketuk kartu untuk melihat isi
                </div>
              </div>
            </motion.div>
          </div>

          <GameButton
            variant={isChance ? 'green' : 'gold'}
            size="lg"
            className="w-full"
            onClick={handleClose}
          >
            {isMyCard ? 'LANJUTKAN' : 'TUTUP'}
          </GameButton>
        </div>
      )}
    </GameModal>
  )
}
