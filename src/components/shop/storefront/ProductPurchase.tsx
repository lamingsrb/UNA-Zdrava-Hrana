'use client'

// Kupovina na strani proizvoda: izbor količine, "Dodaj u korpu" i koliko je već u korpi.
// Dodavanje nikada ne prelazi najveću dozvoljenu količinu (zbir onoga što je u korpi i izbora).
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, ShoppingBag } from 'lucide-react'
import { useId, useMemo, useState, type MouseEvent } from 'react'
import { useMounted, useToast } from '@/components/admin/ui'
import { addToCart, getCartQuantity, openCart, useCart } from '@/lib/shop/cart-store'
import { formatQty, formatRsd, roundMoney } from '@/lib/shop/format'
import type { PublicProduct } from '@/lib/shop/types'
import { flyToCart } from './fly-to-cart'
import { rememberProduct } from './product-registry'
import { clampQty, qtyRules } from './qty'
import { QuantityStepper } from './QuantityStepper'

export function ProductPurchase({ product }: { product: PublicProduct }) {
  const toast = useToast()
  const mounted = useMounted()
  const reduce = useReducedMotion()
  const lines = useCart()
  const rules = useMemo(() => qtyRules(product), [product])
  const [qty, setQty] = useState(rules.min)
  const inputId = useId()

  const line = mounted ? lines.filter((l) => l.productId === product.id)[0] : undefined
  const inCart = line ? line.quantity : 0
  const soldOut = product.stockStatus === 'nema'
  const atLimit = inCart >= rules.max - 1e-9

  const onAdd = (event: MouseEvent<HTMLButtonElement>) => {
    const source = event.currentTarget
    rememberProduct(product)
    const current = getCartQuantity(product.id)
    const target = clampQty(current + qty, rules)
    const delta = Math.round((target - current) * 1000) / 1000
    if (delta <= 0) {
      toast.warning(
        'Dostigli ste najveću količinu',
        `Za ovaj artikal možete poručiti najviše ${formatQty(rules.max, rules.unit)}.`,
      )
      return
    }
    addToCart(product.id, delta)
    if (getCartQuantity(product.id) <= current) {
      toast.warning('Korpa je puna', 'U korpi može biti najviše 50 različitih artikala.')
      return
    }
    if (delta < qty - 1e-9) {
      toast.info(
        'Količina je prilagođena',
        `U korpi je sada ${formatQty(target, rules.unit)} — to je najveća količina za ovaj artikal.`,
      )
    }
    flyToCart(source)
  }

  if (soldOut) {
    return (
      <div className="rounded-3xl border border-cream-200 bg-paper p-4 shadow-soft sm:p-5">
        <button
          type="button"
          disabled
          data-testid="shop-add-to-cart"
          className="flex min-h-[56px] w-full cursor-not-allowed items-center justify-center gap-2 rounded-full bg-forest-800/10 px-6 font-sans text-base font-bold text-forest-900/55"
        >
          Trenutno nema na stanju
        </button>
        <p className="mt-3 text-center font-sans text-sm text-forest-800/70">
          Pogledajte slične proizvode ispod ili nas pozovite da proverimo kada stiže.
        </p>
      </div>
    )
  }

  const amount = roundMoney(product.price * qty)

  return (
    <div className="rounded-3xl border border-cream-200 bg-paper p-4 shadow-soft sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div>
          <label htmlFor={inputId} className="block font-sans text-xs font-bold uppercase tracking-widest text-forest-800/70">
            Količina{rules.unit === 'kg' ? ' (kg)' : ''}
          </label>
          <QuantityStepper
            value={qty}
            rules={rules}
            onChange={(next) => setQty(next > 0 ? next : rules.min)}
            label={product.name}
            size="lg"
            testIdPrefix="shop-qty"
            inputId={inputId}
            className="mt-1.5"
          />
        </div>
        <div className="text-right">
          <p className="font-sans text-xs font-semibold text-forest-800/65">Za izabranu količinu</p>
          <p className="font-display text-2xl font-semibold text-forest-900" aria-live="polite">
            {formatRsd(amount)}
          </p>
        </div>
      </div>

      <motion.button
        type="button"
        onClick={onAdd}
        disabled={atLimit}
        whileTap={reduce || atLimit ? undefined : { scale: 0.97 }}
        data-testid="shop-add-to-cart"
        className={`mt-4 flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-full px-6 font-sans text-base font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-600 focus-visible:ring-offset-2 focus-visible:ring-offset-paper ${
          atLimit
            ? 'cursor-not-allowed bg-forest-800/10 text-forest-900/55'
            : 'bg-leaf-700 text-cream-50 shadow-soft hover:bg-leaf-800'
        }`}
      >
        <ShoppingBag className="h-5 w-5" aria-hidden="true" />
        {atLimit ? 'U korpi je najveća količina' : 'Dodaj u korpu'}
      </motion.button>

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
            <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-leaf-50 py-1 pl-3.5 pr-1.5 ring-1 ring-leaf-100">
              <p className="flex min-w-0 items-center gap-2 font-sans text-sm text-forest-900" data-testid="shop-in-cart">
                <Check className="h-4 w-4 shrink-0 text-leaf-700" strokeWidth={3} aria-hidden="true" />
                <span className="truncate">
                  U korpi: <strong>{formatQty(inCart, rules.unit)}</strong>
                </span>
              </p>
              <button
                type="button"
                onClick={openCart}
                className="inline-flex min-h-[44px] shrink-0 items-center rounded-full px-3 font-sans text-sm font-bold text-leaf-700 transition-colors hover:bg-leaf-100"
              >
                Otvori korpu
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
