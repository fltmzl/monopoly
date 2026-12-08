import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'

export interface GameModalProps {
  open: boolean
  children: ReactNode
  maxWidthClass?: string
  zIndexClass?: string
  desktopDock?: 'center' | 'left-third'
  onBackdropClick?: () => void
}

export function GameModal({
  open,
  children,
  maxWidthClass = 'max-w-md',
  zIndexClass = 'z-50',
  desktopDock = 'center',
  onBackdropClick,
}: GameModalProps) {
  const isLeftThird = desktopDock === 'left-third'
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => {
            if (e.target === e.currentTarget && onBackdropClick) {
              onBackdropClick()
            }
          }}
          className={`fixed inset-0 ${zIndexClass} flex justify-center overflow-x-hidden overflow-y-auto bg-slate-950/60 p-3 backdrop-blur-xs sm:p-5 ${
            isLeftThird
              ? 'lg:pointer-events-none lg:justify-start lg:bg-transparent lg:backdrop-blur-none'
              : ''
          }`}
        >
          <div
            className={`pointer-events-none my-auto flex w-full justify-center ${
              isLeftThird ? 'lg:w-8/12' : ''
            }`}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.85, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 12 }}
              transition={{ type: 'spring', stiffness: 360, damping: 24 }}
              className={`pointer-events-auto w-full ${maxWidthClass} ${
                isLeftThird
                  ? 'lg:rounded-[30px] lg:border lg:border-slate-700/75 lg:bg-slate-950/80 lg:p-3.5 lg:shadow-[0_24px_60px_rgba(2,6,23,0.85)] lg:backdrop-blur-md'
                  : ''
              }`}
            >
              {children}
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
