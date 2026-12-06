import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'

export interface GameModalProps {
  open: boolean
  children: ReactNode
  maxWidthClass?: string
  zIndexClass?: string
  onBackdropClick?: () => void
}

export function GameModal({
  open,
  children,
  maxWidthClass = 'max-w-md',
  zIndexClass = 'z-50',
  onBackdropClick,
}: GameModalProps) {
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
          className={`fixed inset-0 ${zIndexClass} flex items-center justify-center bg-slate-950/60 p-2.5 backdrop-blur-xs sm:p-4`}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.85, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 24 }}
            className={`max-h-[92dvh] w-full overflow-y-auto ${maxWidthClass}`}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
