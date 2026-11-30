'use client'

// Modalni prozor: na telefonu se otvara odozdo (bottom sheet), od sm naviše je centriran.
// Escape i klik van prozora zatvaraju (može da se isključi); fokus ostaje u prozoru dok je otvoren.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { X } from 'lucide-react'
import { useId, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useMounted, useOverlay } from './overlay'
import { useUiTheme, type UiTheme } from './theme'

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl'

const SIZES: Record<ModalSize, string> = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
}

export const OVERLAY_SKIN: Record<
  UiTheme,
  { backdrop: string; surface: string; title: string; description: string; close: string; footer: string; handle: string }
> = {
  dark: {
    backdrop: 'bg-black/60',
    surface: 'bg-forest-900 text-cream-50 ring-1 ring-cream-100/10 shadow-[0_30px_120px_-20px_rgb(0_0_0/0.75)]',
    title: 'text-cream-50',
    description: 'text-cream-200/60',
    close:
      'text-cream-200/60 hover:bg-cream-100/10 hover:text-cream-50 focus-visible:ring-leaf-300 focus-visible:ring-offset-forest-900',
    footer: 'border-cream-100/10 bg-forest-950/40',
    handle: 'bg-cream-100/20',
  },
  light: {
    backdrop: 'bg-forest-950/40',
    surface: 'bg-paper text-ink ring-1 ring-ink/10 shadow-lift',
    title: 'text-ink',
    description: 'text-ink/60',
    close: 'text-ink/50 hover:bg-ink/5 hover:text-ink focus-visible:ring-leaf-600 focus-visible:ring-offset-paper',
    footer: 'border-ink/10 bg-cream-50',
    handle: 'bg-ink/15',
  },
}

export interface ModalProps {
  open: boolean
  onClose: () => void
  title?: ReactNode
  description?: ReactNode
  children?: ReactNode
  /** dugmad na dnu (npr. Otkaži / Sačuvaj) */
  footer?: ReactNode
  size?: ModalSize
  closeOnBackdrop?: boolean
  closeOnEscape?: boolean
  initialFocusRef?: RefObject<HTMLElement>
  hideCloseButton?: boolean
  theme?: UiTheme
  className?: string
}

export function Modal({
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
}: ModalProps) {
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
        <div key="una-modal" className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6">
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
            className={`relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl pb-[env(safe-area-inset-bottom)] focus:outline-none supports-[height:100dvh]:max-h-[92dvh] sm:rounded-3xl sm:pb-0 ${SIZES[size]} ${skin.surface} ${className}`}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 48, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 32, scale: 0.98 }}
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 36, mass: 0.8 }}
          >
            <div aria-hidden="true" className={`mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full sm:hidden ${skin.handle}`} />
            {title || description || !hideCloseButton ? (
              <div className="flex shrink-0 items-start justify-between gap-4 px-5 pb-3 pt-4 sm:px-6 sm:pt-6">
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
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 sm:px-6 sm:pb-6">{children}</div>
            {footer ? (
              <div
                className={`flex shrink-0 flex-wrap items-center justify-end gap-2 border-t px-5 py-4 sm:px-6 ${skin.footer}`}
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
