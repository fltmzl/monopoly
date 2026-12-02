import type { ReactNode } from 'react'

export type PillTone = 'amber' | 'sky' | 'emerald' | 'rose' | 'slate'

const TONE_CLASSES: Record<PillTone, { active: string; idle: string }> = {
  amber: {
    active: 'border-amber-600 bg-amber-400 text-slate-950',
    idle: 'border-white/20 bg-slate-900/85 text-white hover:bg-slate-800',
  },
  sky: {
    active: 'border-sky-600 bg-sky-500 text-white',
    idle: 'border-white/20 bg-slate-900/85 text-white hover:bg-slate-800',
  },
  emerald: {
    active: 'border-emerald-700 bg-emerald-500 text-white',
    idle: 'border-white/20 bg-slate-900/85 text-emerald-200 hover:bg-slate-800',
  },
  rose: {
    active: 'border-rose-700 bg-rose-500 text-white',
    idle: 'border-white/20 bg-slate-900/85 text-rose-200 hover:bg-rose-950/80',
  },
  slate: {
    active: 'border-slate-950 bg-slate-700 text-white',
    idle: 'border-white/20 bg-slate-900/85 text-slate-200 hover:bg-slate-800',
  },
}

export interface GamePillButtonProps {
  children: ReactNode
  onClick?: () => void
  active?: boolean
  tone?: PillTone
  title?: string
  disabled?: boolean
  className?: string
}

export function GamePillButton({
  children,
  onClick,
  active = false,
  tone = 'slate',
  title,
  disabled = false,
  className = '',
}: GamePillButtonProps) {
  const palette = TONE_CLASSES[tone]
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`pointer-events-auto inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border-2 border-b-4 px-3 py-1.5 font-display text-xs font-bold shadow-[0_3px_0_rgba(15,23,42,0.75)] backdrop-blur-md transition active:translate-y-0.5 disabled:cursor-default disabled:opacity-75 ${
        active ? palette.active : palette.idle
      } ${className}`}
    >
      {children}
    </button>
  )
}
