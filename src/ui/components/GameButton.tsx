import type { ReactNode } from 'react'
import { motion } from 'motion/react'

export type GameButtonVariant = 'gold' | 'green' | 'red' | 'blue' | 'slate'
export type GameButtonSize = 'sm' | 'md' | 'lg'

const VARIANT_CLASSES: Record<GameButtonVariant, string> = {
  gold: 'bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-500 border-amber-700 text-slate-950 shadow-[0_6px_0_#92400e,0_10px_20px_rgba(245,158,11,0.35)]',
  green:
    'bg-gradient-to-b from-emerald-400 via-green-500 to-emerald-600 border-emerald-800 text-white shadow-[0_6px_0_#065f46,0_10px_20px_rgba(16,185,129,0.35)]',
  red: 'bg-gradient-to-b from-rose-400 via-rose-500 to-red-600 border-rose-900 text-white shadow-[0_6px_0_#881337,0_10px_20px_rgba(244,63,94,0.35)]',
  blue: 'bg-gradient-to-b from-sky-400 via-sky-500 to-blue-600 border-blue-900 text-white shadow-[0_6px_0_#1e3a8a,0_10px_20px_rgba(14,165,233,0.35)]',
  slate:
    'bg-gradient-to-b from-slate-600 via-slate-700 to-slate-800 border-slate-950 text-white shadow-[0_4px_0_#020617,0_8px_16px_rgba(0,0,0,0.35)]',
}

const SIZE_CLASSES: Record<GameButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs rounded-xl border-b-[3px]',
  md: 'px-5 py-2.5 text-sm rounded-2xl border-b-[4px]',
  lg: 'px-7 py-3.5 text-lg rounded-2xl border-b-[5px]',
}

export interface GameButtonProps {
  children: ReactNode
  onClick?: () => void
  variant?: GameButtonVariant
  size?: GameButtonSize
  disabled?: boolean
  title?: string
  className?: string
  type?: 'button' | 'submit'
}

export function GameButton({
  children,
  onClick,
  variant = 'gold',
  size = 'md',
  disabled = false,
  title,
  className = '',
  type = 'button',
}: GameButtonProps) {
  return (
    <motion.button
      type={type}
      disabled={disabled}
      title={title}
      onClick={onClick}
      whileHover={disabled ? undefined : { scale: 1.03, y: -1 }}
      whileTap={disabled ? undefined : { scale: 0.96, y: 3 }}
      className={`game-btn-3d relative inline-flex cursor-pointer items-center justify-center gap-2 overflow-hidden border-2 font-display font-bold tracking-wide uppercase transition-opacity disabled:cursor-not-allowed disabled:opacity-45 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
    >
      <span className="pointer-events-none absolute inset-x-1 top-0.5 h-1/3 rounded-full bg-white/30" />
      <span className={`relative z-10 flex items-center gap-2 ${variant === 'gold' ? '' : 'game-text-shadow'}`}>
        {children}
      </span>
    </motion.button>
  )
}
