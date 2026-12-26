import type { ReactNode } from 'react'

export interface GamePanelProps {
  children: ReactNode
  className?: string
  glow?: 'none' | 'gold'
  blur?: boolean
}

export function GamePanel({
  children,
  className = '',
  glow = 'none',
  blur = false,
}: GamePanelProps) {
  const glowClass =
    glow === 'gold'
      ? 'border-yellow-300 shadow-[0_0_22px_rgba(250,204,21,0.35),0_6px_0_rgba(8,15,30,0.85)]'
      : ''

  return (
    <div
      className={`game-panel rounded-3xl ${blur ? 'backdrop-blur-md' : ''} ${glowClass} ${className}`}
    >
      {children}
    </div>
  )
}
