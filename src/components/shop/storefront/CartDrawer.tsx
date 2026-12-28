'use client'

// Fioka korpe. Otvara se samo na događaj "una:open-cart" (dugme korpe u traci, mobilna traka,
// obaveštenje o dodavanju) i zatvara se pri prelasku na drugu stranu.
// Na telefonu klizi odozdo kao list, a od tableta naviše sa desne strane.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { X } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useOverlay } from '@/components/admin/ui'
import { OPEN_CART_EVENT, useCartCount } from '@/lib/shop/cart-store'
import { itemsLabel } from '@/lib/shop/format'
import { CartView } from './CartView'
import { useBackToClose } from './use-back-to-close'
import { useMediaQuery, WIDE_QUERY } from './use-media-query'

export function CartDrawer() {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  const reduce = useReducedMotion()
  const wide = useMediaQuery(WIDE_QUERY)
  const count = useCartCount()
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()

  const close = useCallback(() => setOpen(false), [])
  useOverlay(open, { onClose: close, containerRef: panelRef })
  const release = useBackToClose(open, close)
  // prelazak na drugu stranu iz korpe: link zamenjuje dodatni unos u istoriji
  const leave = useCallback(() => {
    release()
    setOpen(false)
  }, [release])

  useEffect(() => {
    const onOpen = () => setOpen(true)
    window.addEventListener(OPEN_CART_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_CART_EVENT, onOpen)
  }, [])

  useEffect(() => {
    setOpen(false)
  }, [pathname])

  const spring = { type: 'spring' as const, damping: 34, stiffness: 340 }
  const panelMotion = reduce
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0 } }
    : wide
      ? { initial: { x: '100%' }, animate: { x: 0 }, exit: { x: '100%' }, transition: spring }
      : { initial: { y: '100%' }, animate: { y: 0 }, exit: { y: '100%' }, transition: spring }

  return (
    <AnimatePresence>
      {open ? (
        <div key="korpa" className="fixed inset-0 z-[70] flex items-end sm:items-stretch sm:justify-end">
          <motion.div
            aria-hidden="true"
            className="absolute inset-0 bg-forest-950/45 backdrop-blur-[2px]"
            onClick={close}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.22 }}
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            data-testid="cart-drawer"
            {...panelMotion}
            className="relative flex h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-canvas shadow-lift focus:outline-none sm:h-full sm:w-[440px] sm:rounded-l-[28px] sm:rounded-tr-none"
          >
            <span aria-hidden="true" className="mx-auto mt-2.5 h-1.5 w-12 shrink-0 rounded-full bg-forest-900/15 sm:hidden" />
            <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-2 pt-2 sm:px-5 sm:pb-3 sm:pt-5">
              <div className="flex min-w-0 items-baseline gap-2.5">
                <h2 id={titleId} className="font-display text-2xl font-semibold text-forest-900">
                  Korpa
                </h2>
                {count > 0 ? (
                  <span className="font-sans text-sm font-semibold text-forest-800/65">{itemsLabel(count)}</span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={close}
                data-autofocus
                aria-label="Zatvori korpu"
                data-testid="cart-drawer-close"
                className="-mr-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-forest-900 transition-colors hover:bg-forest-900/5"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <CartView variant="drawer" onNavigate={leave} onClose={close} />
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  )
}
