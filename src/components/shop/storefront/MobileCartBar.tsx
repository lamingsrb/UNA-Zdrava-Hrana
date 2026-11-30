'use client'

// Donja traka na telefonu i tabletu dok korpa nije prazna: broj artikala i dugme koje otvara korpu.
// Ne prikazuje se na strani korpe i porudžbine. Ispod podnožja ostavlja prazan prostor iste boje,
// da traka nikada ne prekrije poslednji red stranice.
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'framer-motion'
import { ArrowRight, ShoppingBag } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { useMounted } from '@/components/admin/ui'
import { openCart, useCartCount } from '@/lib/shop/cart-store'
import { itemsLabel } from '@/lib/shop/format'
import { CART_URL, CHECKOUT_URL } from '@/lib/shop/urls'
import { CART_BUMP_EVENT } from './fly-to-cart'

export function MobileCartBar() {
  const mounted = useMounted()
  const count = useCartCount()
  const pathname = usePathname() || ''
  const reduce = useReducedMotion()
  const controls = useAnimationControls()

  useEffect(() => {
    const onBump = () => {
      if (reduce) return
      void controls.start({ scale: [1, 1.22, 0.92, 1], transition: { duration: 0.45, ease: 'easeOut' } })
    }
    window.addEventListener(CART_BUMP_EVENT, onBump)
    return () => window.removeEventListener(CART_BUMP_EVENT, onBump)
  }, [controls, reduce])

  const hiddenHere = pathname.indexOf(CART_URL) === 0 || pathname.indexOf(CHECKOUT_URL) === 0
  const visible = mounted && count > 0 && !hiddenHere

  return (
    <>
      {visible ? <div aria-hidden="true" className="h-24 bg-forest-950 lg:hidden" /> : null}
      <AnimatePresence>
        {visible ? (
          <motion.div
            key="mobilna-korpa"
            className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:hidden"
            initial={{ y: '130%' }}
            animate={{ y: 0 }}
            exit={{ y: '130%' }}
            transition={reduce ? { duration: 0 } : { type: 'spring', damping: 30, stiffness: 320 }}
          >
            <button
              type="button"
              onClick={openCart}
              aria-haspopup="dialog"
              data-testid="mobile-cart-bar"
              className="mx-auto flex h-14 w-full max-w-lg items-center gap-3 rounded-full bg-forest-900 pl-2 pr-5 text-left text-cream-50 shadow-lift ring-1 ring-cream-50/10 transition-colors hover:bg-forest-800"
            >
              <motion.span
                animate={controls}
                data-cart-target="mobile-bar"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-honey-400 text-forest-950"
              >
                <ShoppingBag className="h-5 w-5" aria-hidden="true" />
              </motion.span>
              <span className="min-w-0 flex-1 truncate font-sans text-[15px] font-bold">
                Korpa · {itemsLabel(count)}
              </span>
              <span className="flex shrink-0 items-center gap-1 font-sans text-sm font-bold text-honey-200">
                Otvori
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  )
}
