import { Compass, Gift, KeyRound, Plane, ShieldAlert, Sparkles } from 'lucide-react'
import { useGameStore } from '../store/gameStore'
import { GameButton, GameModal, GamePanel } from './components'

export function CardDrawModal() {
  const drawnCardPopup = useGameStore((s) => s.drawnCardPopup)
  const dismissDrawnCard = useGameStore((s) => s.dismissDrawnCard)
  const players = useGameStore((s) => s.game.players)

  const drawer = drawnCardPopup
    ? players.find((p) => p.id === drawnCardPopup.playerId)
    : null
  const card = drawnCardPopup?.card ?? null
  const isChance = card?.deck === 'chance'

  const renderCardIcon = () => {
    if (!card) return null
    switch (card.effect.kind) {
      case 'get_out_of_jail_card':
        return <KeyRound className="h-9 w-9 text-amber-200" />
      case 'go_to_jail':
        return <ShieldAlert className="h-9 w-9 text-rose-200" />
      case 'move_to':
      case 'nearest_railroad':
      case 'move_steps':
        return <Plane className="h-9 w-9 text-sky-200" />
      case 'collect_from_all':
        return <Gift className="h-9 w-9 text-amber-200" />
      default:
        return isChance ? (
          <Sparkles className="h-9 w-9 text-emerald-200" />
        ) : (
          <Compass className="h-9 w-9 text-amber-200" />
        )
    }
  }

  return (
    <GameModal
      open={Boolean(card)}
      maxWidthClass="max-w-sm"
      zIndexClass="z-50"
      onBackdropClick={dismissDrawnCard}
    >
      {card && (
        <GamePanel
          className={`overflow-hidden border-2 p-6 text-center text-white ${
            isChance
              ? 'border-emerald-300/70 bg-gradient-to-b from-emerald-900/95 via-slate-900/95 to-slate-950/95'
              : 'border-rose-300/70 bg-gradient-to-b from-rose-900/95 via-slate-900/95 to-slate-950/95'
          }`}
        >
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/30 px-3 py-1 text-[10px] font-black tracking-widest uppercase">
            {isChance ? 'KARTU UNDIAN' : 'PASPOR TRAVELING'}
          </div>

          <div
            className={`mx-auto mb-4 flex h-18 w-18 items-center justify-center rounded-2xl border-2 border-white/40 shadow-lg ${
              isChance
                ? 'bg-gradient-to-b from-emerald-400 to-emerald-600'
                : 'bg-gradient-to-b from-rose-400 to-rose-600'
            }`}
          >
            {renderCardIcon()}
          </div>

          {drawer && (
            <div className="mb-1 text-xs font-extrabold" style={{ color: drawer.color }}>
              {drawer.name} menarik kartu:
            </div>
          )}

          <h2 className="font-display text-2xl leading-tight font-extrabold text-white game-text-shadow">
            {card.title}
          </h2>

          <p className="mt-2.5 rounded-2xl border border-white/15 bg-slate-950/55 px-4 py-3 text-sm font-semibold text-slate-200">
            {card.description}
          </p>

          <GameButton
            variant={isChance ? 'green' : 'gold'}
            size="lg"
            className="mt-5 w-full"
            onClick={dismissDrawnCard}
          >
            LANJUTKAN
          </GameButton>
        </GamePanel>
      )}
    </GameModal>
  )
}
