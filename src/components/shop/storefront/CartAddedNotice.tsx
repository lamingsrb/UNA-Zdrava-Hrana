'use client'

// Kratko obaveštenje "Dodato u korpu" posle dodavanja artikla, sa dugmetom "Otvori korpu".
// Fokus se ne pomera (kupac nastavlja da razgleda); obaveštenje se samo skloni posle nekoliko
// sekundi, a dok je pokazivač ili fokus na njemu — čeka. Čitač ekrana dobija isti tekst preko
// zasebnog "polite" regiona.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, X } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import { CART_ADDED_EVENT, openCart } from '@/lib/shop/cart-store'
import { formatQty, keepUnits } from '@/lib/shop/format'
import { getRememberedProduct, type RememberedProduct } from './product-registry'

interface Notice {
  key: number
  product: RememberedProduct | null
  quantity: number
}

interface AddedDetail {
  productId: number
  quantity: number
}

const VISIBLE_MS = 3500

function noticeText(notice: Notice): string {
  if (!notice.product) return 'Artikal je dodat u korpu.'
  return `Dodato u korpu: ${notice.product.name}, ${formatQty(notice.quantity, notice.product.unit)}.`
}

/** waiting = porudžbine se trenutno ne primaju, pa korpa samo čuva izbor */
export function CartAddedNotice({ waiting = false }: { waiting?: boolean }) {
  const [notice, setNotice] = useState<Notice | null>(null)
  const [paused, setPaused] = useState(false)
  const [spoken, setSpoken] = useState('')
  const reduce = useReducedMotion()
  const pathname = usePathname()
  const seq = useRef(0)

  useEffect(() => {
    const onAdded = (event: Event) => {
      const detail = (event as CustomEvent<AddedDetail>).detail
      if (!detail || typeof detail.productId !== 'number') return
      seq.current += 1
      const next: Notice = {
        key: seq.current,
        product: getRememberedProduct(detail.productId),
        quantity: detail.quantity,
      }
      setPaused(false)
      setNotice(next)
      setSpoken(noticeText(next))
    }
    window.addEventListener(CART_ADDED_EVENT, onAdded)
    return () => window.removeEventListener(CART_ADDED_EVENT, onAdded)
  }, [])

  useEffect(() => {
    if (!notice || paused) return
    const timer = window.setTimeout(() => setNotice(null), VISIBLE_MS)
    return () => window.clearTimeout(timer)
  }, [notice, paused])

  useEffect(() => {
    setNotice(null)
  }, [pathname])

  const dismiss = () => {
    setNotice(null)
    setPaused(false)
  }

  return (
    <>
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {spoken}
      </div>
      <div className="pointer-events-none fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-[60] flex justify-center lg:inset-x-auto lg:bottom-6 lg:right-6 lg:w-[400px]">
        <AnimatePresence>
          {notice ? (
            <motion.div
              key={notice.key}
              data-testid="cart-added-notice"
              onMouseEnter={() => setPaused(true)}
              onMouseLeave={() => setPaused(false)}
              onFocus={() => setPaused(true)}
              onBlur={() => setPaused(false)}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: 16, scale: 0.97 }}
              transition={reduce ? { duration: 0 } : { type: 'spring', damping: 26, stiffness: 340 }}
              className="pointer-events-auto flex w-full max-w-[420px] items-center gap-3 rounded-[22px] bg-forest-900 py-2 pl-2 pr-1 text-white shadow-lift"
            >
              {notice.product ? (
                <ProductImage
                  imageId={notice.product.imageId}
                  name={notice.product.name}
                  tone={notice.product.categoryTone}
                  icon={notice.product.categoryIcon}
                  unit={notice.product.unit}
                  brand={notice.product.brand}
                  variant="t"
                  compact
                  className="hidden h-11 w-11 shrink-0 rounded-2xl min-[400px]:flex"
                />
              ) : null}
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 font-sans text-xs font-bold text-leaf-200">
                  <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                  {waiting ? 'Sačuvano u korpi' : 'U korpi'}
                </p>
                {notice.product ? (
                  <p className="mt-0.5 truncate font-sans text-sm font-bold">
                    {keepUnits(notice.product.name)}
                    <span className="font-semibold text-cream-100/70">
                      {' '}
                      · {formatQty(notice.quantity, notice.product.unit)}
                    </span>
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => {
                  dismiss()
                  openCart()
                }}
                data-testid="cart-added-open"
                className="inline-flex h-11 shrink-0 items-center rounded-full bg-white px-4 font-sans text-sm font-bold text-forest-900 transition-colors hover:bg-leaf-100"
              >
                Otvori korpu
              </button>
              <button
                type="button"
                onClick={dismiss}
                aria-label="Zatvori obaveštenje"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-cream-100/80 transition-colors hover:bg-cream-50/10 hover:text-cream-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </>
  )
}
