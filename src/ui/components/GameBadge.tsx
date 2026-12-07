import type { ReactNode } from 'react'

export type GameBadgeTone = 'gold' | 'amber' | 'sky' | 'emerald' | 'rose' | 'dark'

const BADGE_CLASSES: Record<GameBadgeTone, string> = {
  gold: 'bg-yellow-400 text-slate-950',
  amber: 'border border-amber-300/40 bg-amber-400/15 text-amber-300',
  sky: 'bg-slate-800/90 text-sky-200 border border-sky-400/20',
  emerald: 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30',
  rose: 'bg-rose-600 text-white',
  dark: 'bg-slate-950/75 text-amber-300 border border-white/10',
}

export interface GameBadgeProps {
  children: ReactNode
  tone?: GameBadgeTone
  title?: string
  className?: string
}

export function GameBadge({ children, tone = 'dark', title, className = '' }: GameBadgeProps) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded-xl px-2 py-0.5 font-display text-[11px] font-bold ${BADGE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  )
}
