'use client'

// Bočni panel koji klizi sa desne strane (detalji porudžbine, izmena proizvoda).
// Na telefonu zauzima ceo ekran po širini.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { X } from 'lucide-react'
import { useId, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { OVERLAY_SKIN } from './Modal'
import { useMounted, useOverlay } from './overlay'
import { useUiTheme, type UiTheme } from './theme'

export type DrawerSize = 'sm' | 'md' | 'lg'

const SIZES: Record<DrawerSize, string> = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-2xl',
}

export interface DrawerProps {
  open: boolean
  onClose: () => void
  title?: ReactNode
  description?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  size?: DrawerSize
  closeOnBackdrop?: boolean
  closeOnEscape?: boolean
  initialFocusRef?: RefObject<HTMLElement>
  hideCloseButton?: boolean
  theme?: UiTheme
  className?: string
}

export function Drawer({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  closeOnBackdrop = true,
  closeOnEscape = true,
  initialFocusRef,
  hideCloseButton = false,
  theme,
  className = '',
}: DrawerProps) {
  const mounted = useMounted()
  const ctxTheme = useUiTheme()
  const skin = OVERLAY_SKIN[theme || ctxTheme]
  const containerRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  const reduce = useReducedMotion()

  useOverlay(open, { onClose, containerRef, initialFocusRef, closeOnEscape })

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {open ? (
        <div key="una-drawer" className="fixed inset-0 z-[80] flex justify-end">
          <motion.div
            aria-hidden="true"
            className={`absolute inset-0 backdrop-blur-sm ${skin.backdrop}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.2 }}
            onClick={closeOnBackdrop ? onClose : undefined}
          />
          <motion.div
            ref={containerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            aria-describedby={description ? descriptionId : undefined}
            tabIndex={-1}
            className={`relative flex h-full w-full flex-col overflow-hidden focus:outline-none sm:rounded-l-3xl ${SIZES[size]} ${skin.surface} ${className}`}
            initial={reduce ? { opacity: 0 } : { x: '100%' }}
            animate={reduce ? { opacity: 1 } : { x: 0 }}
            exit={reduce ? { opacity: 0 } : { x: '100%' }}
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 40 }}
          >
            {title || description || !hideCloseButton ? (
              <div className="flex shrink-0 items-start justify-between gap-4 px-5 pb-3 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6 sm:pt-6">
                <div className="min-w-0">
                  {title ? (
                    <h2 id={titleId} className={`font-display text-xl leading-snug ${skin.title}`}>
                      {title}
                    </h2>
                  ) : null}
                  {description ? (
                    <div id={descriptionId} className={`mt-1 text-sm leading-relaxed ${skin.description}`}>
                      {description}
                    </div>
                  ) : null}
                </div>
                {!hideCloseButton ? (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Zatvori"
                    className={`-mr-1.5 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${skin.close}`}
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            ) : null}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 sm:px-6">{children}</div>
            {footer ? (
              <div
                className={`flex shrink-0 flex-wrap items-center justify-end gap-2 border-t px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 ${skin.footer}`}
              >
                {footer}
              </div>
            ) : null}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}
