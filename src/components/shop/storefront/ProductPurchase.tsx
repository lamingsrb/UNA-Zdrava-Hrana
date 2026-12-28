'use client'

// Kupovina na strani proizvoda. Na telefonu je traka zalepljena za dno ekrana (količina i „Dodaj" sa
// iznosom), na širokom ekranu stoji u toku strane. Roba na meru ima i brze količine.
// Dodavanje nikada ne prelazi najveću dozvoljenu količinu (zbir onoga što je u korpi i izbora).
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, ShoppingBag } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { useMounted, useToast } from '@/components/admin/ui'
import { addToCart, getCartQuantity, openCart, useCart } from '@/lib/shop/cart-store'
import { formatQty, formatRsd, roundRsd } from '@/lib/shop/format'
import type { PublicProduct } from '@/lib/shop/types'
import { flyToCart } from './fly-to-cart'
import { rememberProduct } from './product-registry'
import { clampQty, qtyRules } from './qty'
import { QuantityStepper } from './QuantityStepper'

const QUICK_KG = [0.1, 0.25, 0.5, 1]

export function ProductPurchase({ product }: { product: PublicProduct }) {
  const toast = useToast()
  const mounted = useMounted()
  const reduce = useReducedMotion()
  const lines = useCart()
  const rules = useMemo(() => qtyRules(product), [product])
  const [qty, setQty] = useState(rules.min)
  const [added, setAdded] = useState(false)
  const timer = useRef(0)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const line = mounted ? lines.filter((l) => l.productId === product.id)[0] : undefined
  const inCart = line ? line.quantity : 0
  const atLimit = inCart >= rules.max - 1e-9
  const quick = rules.unit === 'kg' ? QUICK_KG.filter((q) => q >= rules.min - 1e-9 && q <= rules.max + 1e-9) : []

  const onAdd = (event: MouseEvent<HTMLButtonElement>) => {
    const source = event.currentTarget
    rememberProduct(product)
    const current = getCartQuantity(product.id)
    const target = clampQty(current + qty, rules)
    const delta = Math.round((target - current) * 1000) / 1000
    if (delta <= 0) {
      toast.warning('Dostigli ste najveću količinu', `Za ovaj artikal možete poručiti najviše ${formatQty(rules.max, rules.unit)}.`)
      return
    }
    addToCart(product.id, delta)
    if (getCartQuantity(product.id) <= current) {
      toast.warning('Korpa je puna', 'U korpi može biti najviše 50 različitih artikala.')
      return
    }
    if (delta < qty - 1e-9) {
      toast.info('Količina je prilagođena', `U korpi je sada ${formatQty(target, rules.unit)}, najviše što može za ovaj artikal.`)
    }
    flyToCart(source)
    setAdded(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setAdded(false), 1600)
  }

  return (
    <div>
      {quick.length > 1 ? (
        <div role="group" aria-label="Brze količine" className="flex gap-2">
          {quick.map((amount) => {
            const on = Math.abs(amount - qty) < 1e-9
            return (
              <button
                key={amount}
                type="button"
                aria-pressed={on}
                onClick={() => setQty(amount)}
                className={`flex min-h-[52px] flex-1 flex-col items-center justify-center rounded-2xl font-sans leading-tight transition-colors ${
                  on ? 'bg-leaf-100 text-leaf-900 ring-2 ring-leaf-600' : 'bg-white text-forest-900 ring-1 ring-forest-900/10 hover:bg-leaf-50'
                }`}
              >
                <span className="text-sm font-extrabold">{formatQty(amount, 'kg')}</span>
                <span className="text-xs font-semibold tabular-nums text-forest-800/65">{formatRsd(roundRsd(product.price * amount))}</span>
              </button>
            )
          })}
        </div>
      ) : null}

      <AnimatePresence initial={false}>
        {inCart > 0 ? (
          <motion.div
            key="u-korpi"
            initial={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: reduce ? 0 : 0.2 }}
            className="overflow-hidden"
          >
            <div className={`flex items-center justify-between gap-3 rounded-2xl bg-leaf-100 pl-4 pr-1.5 ${quick.length > 1 ? 'mt-3' : ''}`}>
              <p className="flex min-w-0 items-center gap-2 font-sans text-sm text-forest-900" data-testid="shop-in-cart">
                <Check className="h-4 w-4 shrink-0 text-leaf-700" strokeWidth={3} aria-hidden="true" />
                <span className="truncate">
                  U korpi: <strong>{formatQty(inCart, rules.unit)}</strong>
                </span>
              </p>
              <button type="button" onClick={openCart} className="h-11 shrink-0 rounded-full px-3 font-sans text-sm font-bold text-leaf-800">
                Otvori korpu
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-forest-900/[0.07] bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl lg:static lg:z-auto lg:mt-4 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        <div className="mx-auto flex max-w-xl items-center gap-2.5 lg:max-w-none">
          <QuantityStepper
            value={qty}
            rules={rules}
            onChange={(next) => setQty(next > 0 ? next : rules.min)}
            label={product.name}
            size="lg"
            testIdPrefix="shop-qty"
            className={`shrink-0 lg:w-[176px] ${rules.unit === 'kg' ? 'w-[164px]' : 'w-[148px]'}`}
          />
          <motion.button
            type="button"
            onClick={onAdd}
            disabled={atLimit}
            whileTap={reduce || atLimit ? undefined : { scale: 0.97 }}
            data-testid="shop-add-to-cart"
            className={`flex h-[52px] min-w-0 flex-1 items-center justify-center gap-2 rounded-full px-4 font-sans text-[15px] font-extrabold transition-colors ${
              atLimit ? 'cursor-not-allowed bg-forest-900/10 text-forest-900/55' : 'bg-leaf-700 text-white hover:bg-leaf-800'
            }`}
          >
            {atLimit ? (
              'Najveća količina'
            ) : added ? (
              <>
                <Check className="h-5 w-5" strokeWidth={3} aria-hidden="true" />
                Dodato
              </>
            ) : (
              <>
                <ShoppingBag className="hidden h-5 w-5 min-[400px]:block" aria-hidden="true" />
                <span className="truncate">
                  Dodaj <span className="tabular-nums">· {formatRsd(roundRsd(product.price * qty))}</span>
                </span>
              </>
            )}
          </motion.button>
        </div>
      </div>
    </div>
  )
}
